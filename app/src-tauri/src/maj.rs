//! Mise à jour de l'app : chercher, télécharger, installer. Rien ne s'enchaîne sans un clic.
//! La signature et le numéro de version sont vérifiés par le module de Tauri, avec la clé publique de tauri.conf.json.
use crate::erreur::{Erreur, Res};
use crate::suivi;
use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

/// La version téléchargée et vérifiée, gardée en mémoire jusqu'à son installation.
#[derive(Default)]
pub struct Prete(Mutex<Option<(Update, Vec<u8>)>>);

#[derive(Serialize)]
pub struct Nouvelle { version: String, notes: String }

fn erreur(e: Error) -> Erreur {
    match e {
        Error::Reqwest(e) if e.is_body() || e.is_decode() => Erreur::new("hors_ligne", "telechargementCoupe"),
        Error::Reqwest(_) | Error::Network(_) => Erreur::new("hors_ligne", "injoignable"),
        Error::ReleaseNotFound | Error::Serialization(_) | Error::TargetNotFound(_) | Error::TargetsNotFound(_) => Erreur::autre("majIllisible"),
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) | Error::SignedVersionMismatch { .. } | Error::MissingSignedVersion => Erreur::new("corrompu", "majRefusee"),
        e => Erreur::autre("majRatee").de(e),
    }
}

async fn trouver(app: &AppHandle) -> Res<Option<Update>> {
    app.updater_builder()
        .configure_client(|c| c.connect_timeout(Duration::from_secs(10)).read_timeout(Duration::from_secs(30)))
        .build().map_err(erreur)?
        .check().await.map_err(erreur)
}

#[tauri::command]
pub async fn maj_chercher(app: AppHandle) -> Res<Option<Nouvelle>> {
    Ok(trouver(&app).await?.map(|u| Nouvelle { version: u.version, notes: u.body.unwrap_or_default() }))
}

#[tauri::command]
pub async fn maj_telecharger(app: AppHandle, prete: State<'_, Prete>) -> Res<()> {
    let u = trouver(&app).await?.ok_or_else(|| Erreur::autre("majIllisible"))?;
    let (avancer, mut recu) = (suivi(&app, "maj"), 0u64);
    let octets = u.download(|n, total| { recu += n as u64; avancer(recu, total); }, || {}).await.map_err(erreur)?;
    *prete.0.lock().unwrap() = Some((u, octets));
    Ok(())
}

/// L'installateur prend la suite : l'app se ferme ici, et se rouvre à jour.
#[tauri::command]
pub fn maj_installer(prete: State<'_, Prete>) -> Res<()> {
    let garde = prete.0.lock().unwrap();
    let (u, octets) = garde.as_ref().ok_or_else(|| Erreur::autre("majIllisible"))?;
    u.install(octets).map_err(erreur)
}
