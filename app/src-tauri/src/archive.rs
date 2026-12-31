//! Ce que Windows apporte au moteur de l'archive chiffrée : le réseau, le coffre-fort et les fichiers choisis.
use crate::erreur::{Erreur, Res};
use crate::github::Github;
use babel_moteur::api::{Monde, Moteur};
use babel_moteur::archive::{Coffre, Hote};
use babel_moteur::cache::Cache;
use babel_moteur::erreur as m;
use babel_moteur::lieu::github::{Corps, Demande, Reponse, Transport};
use futures_util::StreamExt;
use reqwest::{header, Method};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

impl From<m::Erreur> for Erreur {
    fn from(e: m::Erreur) -> Self { Self { genre: e.genre, code: e.code, valeur: e.valeur } }
}
impl From<Erreur> for m::Erreur {
    fn from(e: Erreur) -> Self { Self { genre: e.genre, code: e.code, valeur: e.valeur } }
}

/// Une entrée du Gestionnaire d'identification par archive : ouvrir l'une n'ouvre pas les autres.
struct Gestionnaire;
fn entree(nom: &str) -> m::Res<keyring::Entry> { keyring::Entry::new(&crate::jeton::service(), nom).map_err(|e| m::Erreur::autre("gestionnaire").de(e)) }
impl Coffre for Gestionnaire {
    fn lire(&self, nom: &str) -> Option<String> { String::from_utf8(entree(nom).ok()?.get_secret().ok()?).ok() }
    fn ecrire(&self, nom: &str, valeur: &str) -> m::Res<()> { entree(nom)?.set_secret(valeur.as_bytes()).map_err(|e| m::Erreur::autre("gestionnaire").de(e)) }
    fn oublier(&self, nom: &str) -> m::Res<()> {
        match entree(nom)?.delete_credential() { Ok(()) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(m::Erreur::autre("gestionnaire").de(e)) }
    }
}

pub struct Reseau { pub gh: Arc<Github>, pub executeur: tokio::runtime::Handle }
impl Transport for Reseau {
    fn demander(&self, d: &Demande) -> m::Res<Reponse> {
        // Le moteur n'a affaire qu'à l'archive, quoi qu'il arrive.
        if !d.adresse.starts_with(&format!("repos/{}/", self.gh.depot())) || d.adresse.contains("..") { return Err(m::Erreur::new("interdit", "demandeRefusee")); }
        Ok(self.executeur.block_on(self.envoyer(d))?)
    }
}
impl Reseau {
    async fn envoyer(&self, d: &Demande<'_>) -> Res<Reponse> {
        let gh = &self.gh;
        let url = format!("{}/{}", if d.envoi { &gh.envoi } else { &gh.api }, d.adresse);
        let methode = Method::from_bytes(d.methode.as_bytes()).map_err(|_| Erreur::autre("demandeRefusee"))?;
        let mut r = gh.requete(methode, &url, d.accepte);
        if let Some(e) = &d.etag { r = r.header(header::IF_NONE_MATCH, e); }
        if let Some((a, z)) = d.etendue { r = r.header(header::RANGE, format!("bytes={a}-{z}")); }
        let arret = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<u64>();
        let mut taille_envoi = 0;
        r = match &d.corps {
            Corps::Rien => r,
            Corps::Json(v) => r.header(header::CONTENT_TYPE, "application/json").body(v.clone()),
            Corps::Fichier(p) => {
                let f = tokio::fs::File::open(p).await?;
                taille_envoi = f.metadata().await?.len();
                let (a, mut fait) = (arret.clone(), 0);
                let flux = tokio_util::io::ReaderStream::with_capacity(f, 256 * 1024).map(move |x| {
                    if a.load(std::sync::atomic::Ordering::Relaxed) { return Err(std::io::Error::other("annule")); }
                    if let Ok(b) = &x { fait += b.len() as u64; let _ = tx.send(fait); }
                    x
                });
                r.header(header::CONTENT_TYPE, "application/octet-stream").header(header::CONTENT_LENGTH, taille_envoi)
                    .timeout(std::time::Duration::from_secs(6 * 3600)).body(reqwest::Body::wrap_stream(flux))
            }
        };
        let envoi = r.send();
        tokio::pin!(envoi);
        let rep = loop {
            tokio::select! {
                x = &mut envoi => break x,
                Some(n) = rx.recv() => if d.suivi.is_some_and(|s| !s(n, taille_envoi)) { arret.store(true, std::sync::atomic::Ordering::Relaxed); },
            }
        };
        let annule = || Erreur::new("annule", if taille_envoi > 0 { "envoiAnnule" } else { "telechargementAnnule" });
        if arret.load(std::sync::atomic::Ordering::Relaxed) { return Err(annule()); }
        let rep = rep?;
        gh.noter_acces(rep.headers());
        let entier = |n: &str| rep.headers().get(n).and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok());
        let mut fini = Reponse {
            statut: rep.status().as_u16(), etag: rep.headers().get(header::ETAG).and_then(|v| v.to_str().ok()).map(String::from), corps: vec![],
            reste: entier("x-ratelimit-remaining"), reprise: entier("x-ratelimit-reset"), attendre: entier("retry-after"),
        };
        match d.vers.filter(|_| rep.status().is_success()) {
            None => fini.corps = rep.bytes().await?.to_vec(),
            Some(p) => {
                let (total, mut recu, mut flux) = (rep.content_length(), 0, rep.bytes_stream());
                let mut f = tokio::fs::File::create(p).await?;
                while let Some(x) = flux.next().await {
                    let x = x.map_err(|_| Erreur::new("hors_ligne", "telechargementCoupe"))?;
                    f.write_all(&x).await?;
                    recu += x.len() as u64;
                    if d.suivi.is_some_and(|s| !s(recu, total.unwrap_or(recu))) { return Err(annule()); }
                }
                f.flush().await?;
                if total.is_some_and(|t| t != recu) { return Err(Erreur::new("corrompu", "fichierIncomplet")); }
            }
        }
        Ok(fini)
    }
}

/// Les fichiers choisis dans la fenêtre d'ouverture, et eux seuls, peuvent être lus ou envoyés.
pub type Choisis = Arc<Mutex<HashSet<PathBuf>>>;
struct Fenetre { app: AppHandle, choisis: Choisis, dernier: Mutex<std::time::Instant> }
impl Monde for Fenetre {
    fn avancer(&self, id: &str, recu: u64, total: u64) {
        let mut d = self.dernier.lock().unwrap();
        if d.elapsed().as_millis() < 100 && recu != total { return; }
        *d = std::time::Instant::now();
        let _ = self.app.emit("avancement", crate::transferts::Avancement { id: id.into(), recu, total: Some(total) });
    }
    fn choisi(&self, chemin: &str) -> m::Res<PathBuf> {
        let p = PathBuf::from(chemin);
        if self.choisis.lock().unwrap().contains(&p) { Ok(p) } else { Err(m::Erreur::new("a_rechoisir", "aRechoisir")) }
    }
}

pub fn moteur(app: &AppHandle, gh: Arc<Github>, cache: Arc<Cache>, donnees: PathBuf, travail: PathBuf, choisis: Choisis) -> Arc<Moteur> {
    let depot = gh.depot();
    let reseau = Reseau { gh, executeur: tauri::async_runtime::handle().inner().clone() };
    let fenetre = Fenetre { app: app.clone(), choisis, dernier: Mutex::new(std::time::Instant::now()) };
    Arc::new(Moteur::new(Hote { coffre: Arc::new(Gestionnaire), donnees, cache, travail }, Arc::new(fenetre), Arc::new(reseau), &depot))
}

/// Le moteur attend le réseau et calcule : jamais sur le fil de la fenêtre.
pub async fn faire<T: Send + 'static>(m: &Arc<Moteur>, f: impl FnOnce(&Moteur) -> m::Res<T> + Send + 'static) -> Res<T> {
    let m = m.clone();
    Ok(tokio::task::spawn_blocking(move || f(&m)).await.map_err(|e| Erreur::autre("systeme").de(e))??)
}
