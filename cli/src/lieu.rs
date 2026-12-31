//! Ce que l'ordinateur apporte au moteur : le réseau et un endroit sûr pour la clé.
use babel_moteur::archive::Coffre;
use babel_moteur::erreur::{Erreur, Res};
use babel_moteur::lieu::github::{Corps, Demande, Reponse, Transport};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::time::Duration;

/// Le jeton de GitHub : dans BABEL_JETON, sinon celui de GitHub CLI. Il n'est écrit nulle part.
pub fn jeton() -> Res<String> {
    if let Ok(j) = std::env::var("BABEL_JETON") { if !j.trim().is_empty() { return Ok(j.trim().into()); } }
    let r = std::process::Command::new("gh").args(["auth", "token"]).output().ok().filter(|r| r.status.success()).ok_or_else(|| Erreur::new("jeton", "connexionRequise"))?;
    Ok(String::from_utf8_lossy(&r.stdout).trim().into())
}

pub struct Reseau { agent: ureq::Agent, jeton: String, depot: String }
impl Reseau {
    pub fn new(depot: &str) -> Res<Self> {
        let tls = ureq::tls::TlsConfig::builder().provider(ureq::tls::TlsProvider::NativeTls).root_certs(ureq::tls::RootCerts::PlatformVerifier).build();
        // Les redirections restent à notre charge : le jeton ne part que vers GitHub.
        let c = ureq::Agent::config_builder().tls_config(tls).https_only(true).http_status_as_error(false).max_redirects(0).max_redirects_will_error(false)
            .timeout_connect(Some(Duration::from_secs(10))).timeout_recv_response(Some(Duration::from_secs(60))).user_agent("babel-cli").build();
        Ok(Self { agent: c.into(), jeton: jeton()?, depot: depot.into() })
    }
}
fn coupe(_: impl std::fmt::Debug) -> Erreur { Erreur::new("hors_ligne", "injoignable") }
/// Prévient le moteur à chaque morceau envoyé.
struct Suivi<'a> { f: std::fs::File, fait: u64, total: u64, suivi: Option<babel_moteur::lieu::Suivi<'a>> }
impl Read for Suivi<'_> {
    fn read(&mut self, b: &mut [u8]) -> std::io::Result<usize> {
        let n = self.f.read(b)?;
        self.fait += n as u64;
        if self.suivi.is_some_and(|s| !s(self.fait, self.total)) { return Err(std::io::Error::other("annule")); }
        Ok(n)
    }
}
impl Transport for Reseau {
    fn demander(&self, d: &Demande) -> Res<Reponse> {
        if !d.adresse.starts_with(&format!("repos/{}/", self.depot)) || d.adresse.contains("..") { return Err(Erreur::new("interdit", "demandeRefusee")); }
        let mut url = format!("https://{}.github.com/{}", if d.envoi { "uploads" } else { "api" }, d.adresse);
        let mut chez_github = true;
        for _ in 0..6 {
            let mut q = ureq::http::Request::builder().method(d.methode).uri(&url).header("accept", d.accepte);
            if chez_github {
                q = q.header("authorization", format!("Bearer {}", self.jeton)).header("x-github-api-version", "2022-11-28");
                if let Some(e) = &d.etag { q = q.header("if-none-match", e); }
            }
            if let Some((a, z)) = d.etendue { q = q.header("range", format!("bytes={a}-{z}")); }
            let refuse = |_| Erreur::new("interdit", "demandeRefusee");
            let r = match &d.corps {
                Corps::Rien => self.agent.run(q.body(()).map_err(refuse)?),
                Corps::Json(v) => self.agent.run(q.header("content-type", "application/json").body(&v[..]).map_err(refuse)?),
                Corps::Fichier(p) => {
                    let f = std::fs::File::open(p)?;
                    let total = f.metadata()?.len();
                    let mut s = Suivi { f, fait: 0, total, suivi: d.suivi };
                    self.agent.run(q.header("content-type", "application/octet-stream").header("content-length", total).body(ureq::SendBody::from_reader(&mut s)).map_err(refuse)?)
                }
            }.map_err(coupe)?;
            let mot = |n: &str| r.headers().get(n).and_then(|v| v.to_str().ok()).map(String::from);
            if [301, 302, 303, 307, 308].contains(&r.status().as_u16()) {
                url = mot("location").filter(|u| u.starts_with("https://")).ok_or_else(|| Erreur::autre("redirection"))?;
                chez_github = url.starts_with("https://api.github.com/");
                continue;
            }
            let entier = |n: &str| mot(n).and_then(|v| v.parse::<u64>().ok());
            let (statut, taille) = (r.status(), entier("content-length"));
            let mut fini = Reponse { statut: statut.as_u16(), etag: mot("etag"), corps: vec![], reste: entier("x-ratelimit-remaining"), reprise: entier("x-ratelimit-reset"), attendre: entier("retry-after") };
            let mut l = r.into_body().into_reader();
            match d.vers.filter(|_| statut.is_success()) {
                None => { l.read_to_end(&mut fini.corps).map_err(coupe)?; }
                Some(p) => {
                    let (mut f, mut b, mut recu) = (std::fs::File::create(p)?, vec![0; 256 << 10], 0);
                    loop {
                        let n = l.read(&mut b).map_err(coupe)?;
                        if n == 0 { break; }
                        f.write_all(&b[..n])?;
                        recu += n as u64;
                        if d.suivi.is_some_and(|s| !s(recu, taille.unwrap_or(recu))) { return Err(Erreur::new("annule", "telechargementAnnule")); }
                    }
                    if taille.is_some_and(|t| t != recu) { return Err(Erreur::new("corrompu", "fichierIncomplet")); }
                }
            }
            return Ok(fini);
        }
        Err(Erreur::autre("redirection"))
    }
}

/// Sous Windows, le Gestionnaire d'identification. Ailleurs, un fichier lisible par ce seul compte.
#[cfg(windows)]
pub struct Cles(pub PathBuf);
#[cfg(windows)]
impl Cles {
    // Un dossier de données à part a aussi ses clés à part.
    fn entree(&self, nom: &str) -> Res<keyring::Entry> { keyring::Entry::new(&format!("Babel, ligne de commande {}", &babel_moteur::etat::empreinte(self.0.to_string_lossy().as_bytes())[..8]), nom).map_err(|e| Erreur::autre("gestionnaire").de(e)) }
}
#[cfg(windows)]
impl Coffre for Cles {
    fn lire(&self, nom: &str) -> Option<String> { String::from_utf8(self.entree(nom).ok()?.get_secret().ok()?).ok() }
    fn ecrire(&self, nom: &str, valeur: &str) -> Res<()> { self.entree(nom)?.set_secret(valeur.as_bytes()).map_err(|e| Erreur::autre("gestionnaire").de(e)) }
    fn oublier(&self, nom: &str) -> Res<()> { match self.entree(nom)?.delete_credential() { Ok(()) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(Erreur::autre("gestionnaire").de(e)) } }
}
#[cfg(not(windows))]
pub struct Cles(pub PathBuf);
#[cfg(not(windows))]
impl Cles { fn fichier(&self, nom: &str) -> PathBuf { self.0.join(format!("{}.cle", &babel_moteur::etat::empreinte(nom.as_bytes())[..16])) } }
#[cfg(not(windows))]
impl Coffre for Cles {
    fn lire(&self, nom: &str) -> Option<String> { std::fs::read_to_string(self.fichier(nom)).ok() }
    fn ecrire(&self, nom: &str, valeur: &str) -> Res<()> {
        use std::os::unix::fs::OpenOptionsExt;
        std::fs::create_dir_all(&self.0)?;
        let _ = std::fs::remove_file(self.fichier(nom));
        Ok(std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(self.fichier(nom))?.write_all(valeur.as_bytes())?)
    }
    fn oublier(&self, nom: &str) -> Res<()> { match std::fs::remove_file(self.fichier(nom)) { Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()), _ => Ok(()) } }
}
/// Pour une copie locale lue avec la phrase : rien n'est gardé.
pub struct Aucune;
impl Coffre for Aucune {
    fn lire(&self, _: &str) -> Option<String> { None }
    fn ecrire(&self, _: &str, _: &str) -> Res<()> { Ok(()) }
    fn oublier(&self, _: &str) -> Res<()> { Ok(()) }
}
