//! winget et l'ouverture de liens. Aucun texte libre n'atteint une ligne de commande.
use crate::erreur::{Erreur, Res};
use crate::regles::winget_valide;
use serde::Serialize;

#[derive(Serialize)]
pub struct Paquet { pub id: String, pub nom: String }

async fn winget(args: &[&str]) -> Res<String> {
    let mut c = tokio::process::Command::new("winget");
    c.args(args);
    #[cfg(windows)]
    c.creation_flags(0x0800_0000);
    let s = c.output().await.map_err(|_| Erreur::new("winget", "winget est absent de ce PC."))?;
    Ok(String::from_utf8_lossy(&s.stdout).into_owned())
}

/// Les logiciels installés que winget sait réinstaller.
pub async fn installes() -> Res<Vec<Paquet>> {
    let f = std::env::temp_dir().join(format!("babel-winget-{}.json", std::process::id()));
    winget(&["export", "-o", &f.to_string_lossy(), "--source", "winget", "--accept-source-agreements", "--disable-interactivity"]).await?;
    let texte = tokio::fs::read_to_string(&f).await.map_err(|_| Erreur::new("winget", "winget n'a pas pu lister les logiciels."))?;
    let _ = tokio::fs::remove_file(&f).await;
    let v: serde_json::Value = serde_json::from_str(texte.trim_start_matches('\u{feff}'))?;
    let table = winget(&["list", "--source", "winget", "--accept-source-agreements", "--disable-interactivity"]).await.unwrap_or_default();
    let mut paquets: Vec<Paquet> = v["Sources"].as_array().into_iter().flatten()
        .flat_map(|s| s["Packages"].as_array().cloned().unwrap_or_default())
        .filter_map(|p| p["PackageIdentifier"].as_str().map(String::from))
        .map(|id| Paquet { nom: nom_dans(&table, &id).unwrap_or_else(|| id.clone()), id }).collect();
    paquets.sort_by_key(|p| p.nom.to_lowercase());
    Ok(paquets)
}

/// Le nom est ce qui précède l'identifiant sur sa ligne.
fn nom_dans(table: &str, id: &str) -> Option<String> {
    table.lines().find_map(|l| {
        let i = l.find(&format!(" {id} "))?;
        let n = l[..i].trim().trim_end_matches('…').trim();
        (!n.is_empty()).then(|| n.to_string())
    })
}

/// Ouvre une fenêtre PowerShell visible : l'installation reste sous les yeux de l'utilisateur.
pub fn installer(ids: &[String]) -> Res<()> {
    if ids.is_empty() || ids.iter().any(|i| !winget_valide(i)) { return Err(Erreur::new("interdit", "Identifiant winget refusé.")); }
    let accord = if ids.len() > 1 { " --accept-package-agreements --accept-source-agreements" } else { "" };
    let liste = ids.iter().map(|i| format!("'{i}'")).collect::<Vec<_>>().join(",");
    let commande = format!("foreach ($p in {liste}) {{ Write-Host \"`n== $p\" -ForegroundColor Yellow; winget install --id $p -e --source winget{accord} }}; Write-Host \"`nTermine. Cette fenetre peut etre fermee.\"");
    let mut c = std::process::Command::new("powershell.exe");
    c.args(["-NoProfile", "-NoExit", "-Command", &commande]);
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0000_0010); } // CREATE_NEW_CONSOLE
    c.spawn().map_err(|_| Erreur::new("winget", "PowerShell n'a pas pu s'ouvrir."))?;
    Ok(())
}

#[cfg(windows)]
pub async fn imprimer(fenetre: &tauri::WebviewWindow, fichier: &std::path::Path) -> Res<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_7};
    use webview2_com::PrintToPdfCompletedHandler;
    use windows_core::{Interface, HSTRING};
    let rate = || Erreur::autre("Le PDF n'a pas pu être créé.");
    let (tx, rx) = tokio::sync::oneshot::channel::<bool>();
    let tx = std::sync::Arc::new(std::sync::Mutex::new(Some(tx)));
    let chemin = HSTRING::from(fichier.as_os_str());
    fenetre.with_webview(move |w| {
        let fin = tx.clone();
        let lance = || -> windows_core::Result<()> {
            // SAFETY : objets COM de WebView2, utilisés sur le fil de l'interface comme l'exige with_webview.
            unsafe {
                let page: ICoreWebView2_7 = w.controller().CoreWebView2()?.cast()?;
                let r = w.environment().cast::<ICoreWebView2Environment6>()?.CreatePrintSettings()?;
                r.SetPageWidth(8.27)?;
                r.SetPageHeight(11.69)?;
                r.SetShouldPrintBackgrounds(true)?;
                r.SetShouldPrintHeaderAndFooter(false)?;
                page.PrintToPdf(&chemin, &r, &PrintToPdfCompletedHandler::create(Box::new(move |code, ok| {
                    if let Some(t) = fin.lock().unwrap().take() { let _ = t.send(code.is_ok() && ok); }
                    Ok(())
                })))
            }
        };
        if lance().is_err() { if let Some(t) = tx.lock().unwrap().take() { let _ = t.send(false); } }
    }).map_err(|_| rate())?;
    if rx.await.unwrap_or(false) { Ok(()) } else { Err(rate()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nom_lu_dans_la_table() {
        let t = "Nom          ID                Version\n-----\n7-Zip 25.01 (x64)   7zip.7zip   25.01\nÉditeur très lo…  A.B  1.0\n";
        assert_eq!(nom_dans(t, "7zip.7zip").unwrap(), "7-Zip 25.01 (x64)");
        assert_eq!(nom_dans(t, "A.B").unwrap(), "Éditeur très lo");
        assert!(nom_dans(t, "zip.7z").is_none());
    }
    #[test]
    fn identifiants_refuses() {
        assert!(installer(&["a'; calc".into()]).is_err());
        assert!(installer(&[]).is_err());
    }
}
