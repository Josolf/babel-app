//! Le jeton GitHub : rangé dans le Gestionnaire d'identification de Windows, jamais rendu à l'interface.
use crate::erreur::{Erreur, Res};

/// Un essai, dans son dossier à part, a aussi son coin à lui : il ne lit ni n'efface jamais les clés de la vraie app.
pub fn service() -> String { std::env::var_os("BABEL_DONNEES").map_or("Babel".into(), |d| format!("Babel, essai {}", std::path::Path::new(&d).file_name().unwrap_or_default().to_string_lossy())) }
const COMPTE: &str = "github";

fn entree() -> Res<keyring::Entry> {
    keyring::Entry::new(&service(), COMPTE).map_err(|e| Erreur::autre("gestionnaire").de(e))
}

pub fn lire() -> Option<String> {
    entree().ok()?.get_password().ok()
}

pub fn ranger(jeton: &str) -> Res<()> {
    entree()?.set_password(jeton).map_err(|e| Erreur::autre("gestionnaire").de(e))
}

pub fn oublier() -> Res<()> {
    match entree()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(Erreur::autre("gestionnaire").de(e)),
    }
}

/// Le jeton de GitHub CLI, si l'outil est installé et connecté.
pub async fn depuis_gh() -> Option<String> {
    let mut c = tokio::process::Command::new("gh");
    c.args(["auth", "token", "--hostname", "github.com"]);
    #[cfg(windows)]
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    let s = c.output().await.ok()?;
    let j = String::from_utf8(s.stdout).ok()?.trim().to_string();
    (s.status.success() && !j.is_empty()).then_some(j)
}
