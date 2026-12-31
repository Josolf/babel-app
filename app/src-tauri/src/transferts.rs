//! Téléchargements et envois de fichiers, au fil de l'eau : rien de gros ne passe par la mémoire ni par l'interface.
use crate::erreur::{Erreur, Res};
use crate::github::{erreur_statut, Github};
use crate::regles;
use babel_moteur::api::Moteur;
use babel_moteur::cache::Cache;
use futures_util::StreamExt;
use reqwest::Method;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use tokio::io::AsyncWriteExt;

#[derive(Deserialize, Debug, Clone)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Origine {
    /// Un petit fichier de l'archive, ou d'un dépôt cité.
    Blob { sha: String, #[serde(default)] depot: Option<String> },
    /// Un fichier d'une Release, de l'archive ou d'un autre dépôt.
    Release { depot: String, fichier: u64 },
    /// Le code source d'un dépôt, en ZIP.
    Source { depot: String },
    /// Un fichier de l'archive chiffrée, petit ou gros.
    Archive { id: String, jeton: String, nom: String },
}

#[derive(Serialize, Clone)]
pub struct Avancement { pub id: String, pub recu: u64, pub total: Option<u64> }

pub type Suivi = Arc<dyn Fn(u64, Option<u64>) + Send + Sync>;

/// Premier nom libre : « outil.zip », puis « outil (1).zip ».
pub fn libre(dossier: &Path, nom: &str) -> PathBuf {
    let p = dossier.join(nom);
    if !p.exists() { return p; }
    let (base, ext) = nom.rsplit_once('.').map(|(b, e)| (b.to_string(), format!(".{e}"))).unwrap_or((nom.to_string(), String::new()));
    (1..).map(|i| dossier.join(format!("{base} ({i}){ext}"))).find(|p| !p.exists()).unwrap()
}

/// Supprime le fichier partiel si on sort avant la fin, erreur ou annulation comprises.
struct Partiel(PathBuf, bool);
impl Drop for Partiel {
    fn drop(&mut self) { if !self.1 { let _ = std::fs::remove_file(&self.0); } }
}

#[allow(clippy::too_many_arguments)]
pub async fn telecharger(gh: &Github, moteur: &Arc<Moteur>, origine: &Origine, dossier: &Path, nom: &str, attendu: Option<&str>, taille: Option<u64>, stop: &Arc<AtomicBool>, suivi: Suivi) -> Res<PathBuf> {
    if !regles::nom_valide(nom) { return Err(Erreur::new("interdit", "nomFichierRefuse")); }
    if let Origine::Archive { id, jeton, nom: piece } = origine {
        tokio::fs::create_dir_all(dossier).await?;
        let tmp = libre(dossier, &format!("{nom}.babel-part"));
        let mut partiel = Partiel(tmp.clone(), false);
        let (id, jeton, piece, vers, moteur) = (id.clone(), jeton.clone(), piece.clone(), tmp.clone(), moteur.clone());
        let stop = stop.clone();
        crate::archive::faire(&moteur, move |m| m.archive()?.enregistrer(&id, &jeton, &piece, &vers, &|n, t| { suivi(n, Some(t)); !stop.load(Ordering::Relaxed) })).await?;
        let fin = libre(dossier, nom);
        tokio::fs::rename(&tmp, &fin).await?;
        partiel.1 = true;
        return Ok(fin);
    }
    let (url, accept) = match origine {
        Origine::Blob { sha, depot } if regles::sha_valide(sha) && depot.as_deref().is_none_or(regles::depot_valide) => (format!("{}/repos/{}/git/blobs/{sha}", gh.api, depot.clone().unwrap_or_else(|| gh.depot())), "application/vnd.github.raw+json"),
        Origine::Release { depot, fichier } if regles::depot_valide(depot) => (format!("{}/repos/{depot}/releases/assets/{fichier}", gh.api), "application/octet-stream"),
        Origine::Source { depot } if regles::depot_valide(depot) => (format!("{}/repos/{depot}/zipball", gh.api), "application/vnd.github+json"),
        _ => return Err(Erreur::new("interdit", "demandeRefusee")),
    };
    let rep = gh.requete(Method::GET, &url, accept).send().await?;
    if !rep.status().is_success() { return Err(erreur_statut(rep.status().as_u16())); }
    let total = rep.content_length().or(taille);
    tokio::fs::create_dir_all(dossier).await?;
    let tmp = libre(dossier, &format!("{nom}.babel-part"));
    let mut f = tokio::fs::File::create(&tmp).await?;
    let mut partiel = Partiel(tmp.clone(), false);
    let (mut recu, mut somme, mut flux) = (0u64, Sha256::new(), rep.bytes_stream());
    while let Some(m) = flux.next().await {
        if stop.load(Ordering::Relaxed) { drop(f); return Err(Erreur::new("annule", "telechargementAnnule")); }
        let m = match m { Ok(m) => m, Err(_) => { drop(f); return Err(Erreur::new("hors_ligne", "telechargementCoupe")); } };
        f.write_all(&m).await?;
        somme.update(&m);
        recu += m.len() as u64;
        suivi(recu, total);
    }
    f.flush().await?;
    drop(f);
    if total.is_some_and(|t| t != recu) || taille.is_some_and(|t| t != recu) {
        return Err(Erreur::new("corrompu", "fichierIncomplet"));
    }
    if attendu.is_some_and(|a| a.trim_start_matches("sha256:") != hex::encode(somme.finalize())) {
        return Err(Erreur::new("corrompu", "empreinteFausse"));
    }
    let fin = libre(dossier, nom);
    tokio::fs::rename(&tmp, &fin).await?;
    partiel.1 = true;
    Ok(fin)
}

#[derive(Serialize, Debug)]
pub struct Envoye { pub id: u64, pub nom: String, pub taille: u64, pub sha256: String }

/// GitHub renomme ce qu'il n'accepte pas : autant choisir un nom sûr nous-mêmes.
pub fn nom_release(nom: &str) -> String {
    let n: String = nom.chars().map(|c| match c {
        'à' | 'â' | 'ä' => 'a', 'é' | 'è' | 'ê' | 'ë' => 'e', 'î' | 'ï' => 'i', 'ô' | 'ö' => 'o', 'ù' | 'û' | 'ü' => 'u', 'ç' => 'c',
        c if c.is_ascii_alphanumeric() || "-_.".contains(c) => c, _ => '-' }).collect();
    let n = n.trim_matches(|c| c == '.' || c == '-').to_string();
    if n.is_empty() { "fichier".into() } else { n }
}

#[allow(clippy::too_many_arguments)]
pub async fn envoyer(gh: &Github, depot: &str, release: u64, fichier: &Path, nom: &str, stop: Arc<AtomicBool>, suivi: Suivi) -> Res<Envoye> {
    let nom = nom_release(nom);
    let taille = tokio::fs::metadata(fichier).await?.len();
    if taille >= 2 * 1024 * 1024 * 1024 { return Err(Erreur::new("trop_gros", "plusDe2Go")); }
    let f = tokio::fs::File::open(fichier).await?;
    let (envoye, somme) = (Arc::new(AtomicU64::new(0)), Arc::new(std::sync::Mutex::new(Sha256::new())));
    let s2 = somme.clone();
    let flux = tokio_util::io::ReaderStream::with_capacity(f, 256 * 1024).map(move |m| {
        if stop.load(Ordering::Relaxed) { return Err(std::io::Error::other("annule")); }
        if let Ok(b) = &m {
            s2.lock().unwrap().update(b);
            suivi(envoye.fetch_add(b.len() as u64, Ordering::Relaxed) + b.len() as u64, Some(taille));
        }
        m
    });
    let url = format!("{}/repos/{}/releases/{release}/assets?name={nom}", gh.envoi, depot);
    let rep = gh.requete(Method::POST, &url, "application/vnd.github+json")
        .header("Content-Type", "application/octet-stream").header("Content-Length", taille)
        .timeout(std::time::Duration::from_secs(6 * 3600))
        .body(reqwest::Body::wrap_stream(flux)).send().await
        .map_err(|_| Erreur::new("hors_ligne", "envoiCoupe"))?;
    let statut = rep.status().as_u16();
    if statut == 422 { return Err(Erreur::new("existe", "fichierExiste").de(nom)); }
    if statut != 201 { return Err(erreur_statut(statut)); }
    let v: serde_json::Value = rep.json().await?;
    let sha256 = hex::encode(somme.lock().unwrap().clone().finalize());
    if v["digest"].as_str().is_some_and(|d| d != format!("sha256:{sha256}")) || v["size"].as_u64() != Some(taille) {
        return Err(Erreur::new("corrompu", "envoiIncomplet"));
    }
    Ok(Envoye { id: v["id"].as_u64().unwrap_or(0), nom: v["name"].as_str().unwrap_or(&nom).to_string(), taille, sha256 })
}

#[derive(Deserialize, Debug)]
pub struct Piece { pub nom: String, pub origine: Origine, #[serde(default)] pub sha256: Option<String> }

/// Une fiche en ZIP : la page web, ses images et ses fichiers.
#[allow(clippy::too_many_arguments)]
pub async fn exporter(gh: &Github, moteur: &Arc<Moteur>, cache: &Cache, page: &str, pieces: &[Piece], dossier: &Path, nom: &str, stop: &Arc<AtomicBool>, suivi: Suivi) -> Res<PathBuf> {
    if !regles::nom_valide(nom) { return Err(Erreur::new("interdit", "nomFichierRefuse")); }
    let travail = cache.dossier().with_file_name(format!("export-{}", crate::github::maintenant()));
    tokio::fs::create_dir_all(&travail).await?;
    struct Menage(PathBuf);
    impl Drop for Menage { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); } }
    let _menage = Menage(travail.clone());
    let mut prets = vec![];
    for (i, p) in pieces.iter().enumerate() {
        if p.nom.split('/').any(|s| !regles::nom_valide(s)) { return Err(Erreur::new("interdit", "nomFichierRefuse")); }
        let muet: Suivi = Arc::new(|_, _| {});
        prets.push((p.nom.clone(), telecharger(gh, moteur, &p.origine, &travail, &format!("piece-{i}"), p.sha256.as_deref(), None, stop, muet).await?));
        suivi(i as u64 + 1, Some(pieces.len() as u64));
    }
    let fin = libre(dossier, nom);
    let (page, cible) = (page.to_string(), fin.clone());
    tokio::task::spawn_blocking(move || -> Res<()> {
        let tmp = cible.with_extension("zip.babel-part");
        let mut partiel = Partiel(tmp.clone(), false);
        let zip_err = |e: zip::result::ZipError| Erreur::autre("systeme").de(e);
        let mut z = zip::ZipWriter::new(std::fs::File::create(&tmp)?);
        let o = zip::write::SimpleFileOptions::default().large_file(true);
        z.start_file("Ouvrir-moi.html", o).map_err(zip_err)?;
        std::io::Write::write_all(&mut z, page.as_bytes())?;
        for (nom, chemin) in prets {
            z.start_file(nom, o).map_err(zip_err)?;
            std::io::copy(&mut std::fs::File::open(chemin)?, &mut z)?;
        }
        z.finish().map_err(zip_err)?;
        std::fs::rename(&tmp, &cible)?;
        partiel.1 = true;
        Ok(())
    }).await.map_err(|e| Erreur::autre("systeme").de(e))??;
    Ok(fin)
}
