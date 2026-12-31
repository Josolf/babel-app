mod archive;
mod erreur;
mod github;
mod jeton;
mod maj;
mod regles;
mod systeme;
mod transferts;

use babel_moteur::api::Moteur;
use babel_moteur::cache::{self, Cache};
use base64::Engine;
use erreur::{Erreur, Res};
use github::{erreur_statut, Acces, Github, Reponse};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use transferts::{Avancement, Envoye, Origine, Piece, Suivi};

/// Avant la première connexion ; ensuite « <compte>/babel » par défaut.
const DEPOT: &str = "vous/babel";

#[derive(Serialize, Deserialize, Clone)]
struct Reglages {
    depot: String,
    /// « jeton » (Gestionnaire d'identification) ou « gh » (session de GitHub CLI).
    #[serde(default)]
    origine: Option<String>,
}

struct Etat {
    gh: Arc<Github>,
    /// Partagé avec le moteur : un seul plafond pour les deux.
    cache: Arc<Cache>,
    moteur: Arc<Moteur>,
    reglages: Mutex<Reglages>,
    donnees: PathBuf,
    en_cours: Mutex<HashMap<String, Arc<AtomicBool>>>,
    /// Seuls les fichiers choisis dans la fenêtre d'ouverture peuvent être lus ou envoyés.
    choisis: archive::Choisis,
    /// Seuls les fichiers enregistrés par Babel peuvent être montrés dans l'Explorateur.
    enregistres: Mutex<HashSet<PathBuf>>,
}

impl Etat {
    fn sauver_reglages(&self) -> Res<()> {
        std::fs::create_dir_all(&self.donnees)?;
        std::fs::write(self.donnees.join("reglages.json"), serde_json::to_vec_pretty(&*self.reglages.lock().unwrap())?)?;
        Ok(())
    }
    fn debut(&self, id: &str) -> Arc<AtomicBool> {
        let s = Arc::new(AtomicBool::new(false));
        self.en_cours.lock().unwrap().insert(id.into(), s.clone());
        s
    }
    fn fin(&self, id: &str) { self.en_cours.lock().unwrap().remove(id); }
}

pub(crate) fn suivi(app: &AppHandle, id: &str) -> Suivi {
    let (app, id, dernier) = (app.clone(), id.to_string(), Mutex::new(std::time::Instant::now() - std::time::Duration::from_secs(1)));
    Arc::new(move |recu, total| {
        let mut d = dernier.lock().unwrap();
        if d.elapsed().as_millis() < 100 && Some(recu) != total { return; }
        *d = std::time::Instant::now();
        let _ = app.emit("avancement", Avancement { id: id.clone(), recu, total });
    })
}

#[derive(Serialize)]
struct Connexion { depot: String, partage: String, connecte: bool, origine: Option<String>, gh: bool }

#[tauri::command]
async fn connexion(e: State<'_, Etat>) -> Res<Connexion> {
    let r = e.reglages.lock().unwrap().clone();
    if e.gh.jeton.read().unwrap().is_none() {
        let j = match r.origine.as_deref() { Some("jeton") => jeton::lire(), Some("gh") => jeton::depuis_gh().await, _ => None };
        *e.gh.jeton.write().unwrap() = j;
    }
    let connecte = e.gh.jeton.read().unwrap().is_some();
    let gh = if connecte { false } else { jeton::depuis_gh().await.is_some() };
    Ok(Connexion { partage: e.gh.cible(true), depot: r.depot, connecte, origine: r.origine.filter(|_| connecte), gh })
}

/// `jeton` absent : reprendre la session de GitHub CLI.
#[tauri::command]
async fn connecter(e: State<'_, Etat>, jeton: Option<String>, depot: Option<String>) -> Res<()> {
    let depot = depot.map(|d| d.trim().to_string()).filter(|d| !d.is_empty());
    if depot.as_deref().is_some_and(|d| !regles::depot_valide(d)) { return Err(Erreur::new("saisie", "formeDepot")); }
    let (valeur, origine) = match jeton {
        Some(j) => (j.trim().to_string(), "jeton"),
        None => (jeton::depuis_gh().await.ok_or_else(|| Erreur::new("saisie", "sansSessionGh"))?, "gh"),
    };
    if valeur.is_empty() || !valeur.chars().all(|c| c.is_ascii_graphic()) { return Err(Erreur::new("saisie", "jetonInvalide")); }
    let ancien = e.gh.jeton.write().unwrap().replace(valeur.clone());
    let essai = async {
        let lire = |c: String| e.gh.requete(reqwest::Method::GET, &format!("{}/{c}", e.gh.api), "application/vnd.github+json").send();
        let r = lire("user".into()).await?;
        *e.gh.acces.write().unwrap() = Acces::default();
        e.gh.noter_acces(r.headers());
        if r.status().as_u16() != 200 { return Err(erreur_statut(r.status().as_u16())); }
        let compte = r.json::<Value>().await?["login"].as_str().unwrap_or_default().to_string();
        let depot = depot.unwrap_or_else(|| format!("{compte}/babel"));
        match lire(format!("repos/{depot}")).await?.status().as_u16() {
            200 => Ok(depot),
            404 => Err(Erreur::new("depot_absent", "depotAbsent").de(depot)),
            s => Err(erreur_statut(s)),
        }
    }.await;
    // Un dépôt absent n'est pas un mauvais jeton : on le garde pour pouvoir créer le dépôt.
    let depot = match essai {
        Ok(d) => d,
        Err(x) => { *e.gh.jeton.write().unwrap() = if x.genre == "depot_absent" { Some(valeur) } else { ancien }; return Err(x); }
    };
    if origine == "jeton" { jeton::ranger(&valeur)?; } else { jeton::oublier()?; }
    adopter_depot(&e, depot, origine.into())
}
fn adopter_depot(e: &Etat, depot: String, origine: String) -> Res<()> {
    *e.gh.partage.write().unwrap() = format!("{depot}-partage");
    let change = std::mem::replace(&mut *e.gh.depot.write().unwrap(), depot.clone()) != depot;
    if change { e.cache.vider()?; e.moteur.changer_depot(&depot); }
    *e.reglages.lock().unwrap() = Reglages { depot, origine: Some(origine) };
    e.sauver_reglages()
}
/// Un autre dépôt, avec le jeton déjà donné.
#[tauri::command]
async fn changer_depot(e: State<'_, Etat>, depot: String) -> Res<()> {
    if !regles::depot_valide(&depot) { return Err(Erreur::new("saisie", "formeDepot")); }
    match e.gh.requete(reqwest::Method::GET, &format!("{}/repos/{depot}", e.gh.api), "application/vnd.github+json").send().await?.status().as_u16() {
        200 => {}
        404 => return Err(Erreur::new("depot_absent", "depotAbsent").de(depot)),
        s => return Err(erreur_statut(s)),
    }
    let origine = e.reglages.lock().unwrap().origine.clone().unwrap_or_else(|| "jeton".into());
    adopter_depot(&e, depot, origine)
}

/// Crée un dépôt sur le compte connecté. Un jeton limité n'en a pas le droit : l'interface propose alors la page de GitHub.
#[tauri::command]
async fn creer_depot(e: State<'_, Etat>, nom: String, public: bool, description: String) -> Res<String> {
    if !regles::depot_valide(&format!("a/{nom}")) { return Err(Erreur::new("saisie", "nomDepotRefuse")); }
    let corps = serde_json::json!({ "name": nom, "private": !public, "auto_init": true, "description": description });
    let r = e.gh.requete(reqwest::Method::POST, &format!("{}/user/repos", e.gh.api), "application/vnd.github+json").json(&corps).send().await?;
    match r.status().as_u16() {
        201 => Ok(r.json::<Value>().await?["full_name"].as_str().unwrap_or_default().to_string()),
        422 => Err(Erreur::new("existe", "depotExiste").de(nom)),
        403 | 404 => Err(Erreur::new("refuse", "jetonSansCreation")),
        s => Err(erreur_statut(s)),
    }
}

#[tauri::command]
async fn deconnecter(e: State<'_, Etat>, garder: Option<bool>) -> Res<()> {
    // La clé de l'archive et ses copies quittent aussi l'appareil, sauf pour remplacer un jeton expiré.
    let garder = garder.unwrap_or(false);
    if !garder { archive::faire(&e.moteur, |m| m.appeler("fermer", &Value::Null)).await?; }
    jeton::oublier()?;
    *e.gh.jeton.write().unwrap() = None;
    *e.gh.acces.write().unwrap() = Acces::default();
    e.reglages.lock().unwrap().origine = None;
    if !garder { e.cache.vider()?; }
    e.sauver_reglages()
}

/// Toute l'archive en clair, dans un dossier choisi. Rend ce dossier, ou rien si la personne a annulé.
#[tauri::command]
async fn exporter_clair(app: AppHandle, e: State<'_, Etat>, titre: String, suivi: String) -> Res<Option<Value>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().set_title(titre).pick_folder(move |f| { let _ = tx.send(f); });
    let Some(dans) = rx.await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    let b = archive::faire(&e.moteur, move |m| { let a = m.archive()?; m.suivre(&suivi, |s| babel_moteur::export::exporter(&a, &dans, s)) }).await?;
    e.enregistres.lock().unwrap().insert(b.dossier.clone());
    Ok(Some(serde_json::json!({ "chemin": b.dossier, "fiches": b.fiches, "fichiers": b.fichiers })))
}

/// Une demande au moteur de l'archive chiffrée. Le moteur refuse les noms qu'il ne connaît pas.
#[tauri::command]
async fn moteur(e: State<'_, Etat>, nom: String, donnees: Value) -> Res<Value> {
    archive::faire(&e.moteur, move |m| {
        let r = m.appeler(&nom, &donnees)?;
        // Rangés, les fichiers venus de GitHub n'ont plus à rester en clair sur le disque.
        if nom == "publier" { let _ = std::fs::remove_dir_all(m.hote.travail.join("recus")); }
        Ok(r)
    }).await
}

/// Garde un fichier de GitHub le temps de le ranger dans l'archive. Rend un chemin à donner au moteur.
#[tauri::command]
async fn recuperer(app: AppHandle, e: State<'_, Etat>, id: String, origine: Origine, nom: String, sha256: Option<String>) -> Res<Choisi> {
    let travail = e.moteur.hote.travail.join("recus");
    let stop = e.debut(&id);
    let r = transferts::telecharger(&e.gh, &e.moteur, &origine, &travail, &nom, sha256.as_deref(), None, &stop, suivi(&app, &id)).await;
    e.fin(&id);
    let p = r?;
    e.choisis.lock().unwrap().insert(p.clone());
    Ok(Choisi { taille: std::fs::metadata(&p)?.len(), chemin: p.to_string_lossy().into_owned(), nom })
}

#[tauri::command]
async fn api(e: State<'_, Etat>, methode: String, chemin: String, corps: Option<Value>, cache_dabord: Option<bool>) -> Res<Reponse> {
    // Une archive chiffrée ne s'écrit que par le moteur : rien ne peut y partir en clair.
    let ecriture = if e.moteur.archive().is_ok() { vec![e.gh.cible(true)] } else { vec![e.gh.cible(false), e.gh.cible(true)] };
    e.gh.appeler(&e.cache, &ecriture, &methode, &chemin, corps, cache_dabord.unwrap_or(false)).await
}

#[tauri::command]
async fn texte(e: State<'_, Etat>, sha: String, depot: Option<String>) -> Res<String> {
    String::from_utf8(e.gh.blob(&e.cache, depot.as_deref(), &sha).await?).map_err(|_| Erreur::autre("pasDuTexte"))
}

#[tauri::command]
async fn telecharger(app: AppHandle, e: State<'_, Etat>, id: String, origine: Origine, nom: String, sha256: Option<String>, taille: Option<u64>) -> Res<String> {
    let dossier = app.path().download_dir().map_err(|_| Erreur::new("disque", "sansTelechargements"))?;
    let stop = e.debut(&id);
    let r = transferts::telecharger(&e.gh, &e.moteur, &origine, &dossier, &nom, sha256.as_deref(), taille, &stop, suivi(&app, &id)).await;
    e.fin(&id);
    let p = r?;
    e.enregistres.lock().unwrap().insert(p.clone());
    Ok(p.to_string_lossy().into_owned())
}

#[tauri::command]
fn annuler(e: State<'_, Etat>, id: String) {
    e.moteur.arreter(&id);
    if let Some(s) = e.en_cours.lock().unwrap().get(&id) { s.store(true, Ordering::Relaxed); }
}

#[tauri::command]
fn montrer(app: AppHandle, e: State<'_, Etat>, chemin: String) -> Res<()> {
    let p = PathBuf::from(chemin);
    if !e.enregistres.lock().unwrap().contains(&p) { return Err(Erreur::new("interdit", "pasDeBabel")); }
    app.opener().reveal_item_in_dir(p).map_err(|x| Erreur::autre("systeme").de(x))
}

#[tauri::command]
fn ouvrir(app: AppHandle, url: String) -> Res<()> {
    let u = reqwest::Url::parse(&url).map_err(|_| Erreur::new("interdit", "adresseRefusee"))?;
    if u.scheme() != "https" && u.scheme() != "http" { return Err(Erreur::new("interdit", "adresseRefusee")); }
    app.opener().open_url(u.as_str(), None::<&str>).map_err(|x| Erreur::autre("systeme").de(x))
}

#[derive(Serialize)]
struct Choisi { chemin: String, nom: String, taille: u64 }

#[tauri::command]
async fn choisir_fichiers(app: AppHandle, e: State<'_, Etat>, titre: String) -> Res<Vec<Choisi>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().set_title(titre).pick_files(move |f| { let _ = tx.send(f); });
    let mut v = vec![];
    for f in rx.await.ok().flatten().unwrap_or_default() {
        let Ok(p) = f.into_path() else { continue };
        let taille = std::fs::metadata(&p)?.len();
        v.push(Choisi { nom: p.file_name().unwrap_or_default().to_string_lossy().into_owned(), chemin: p.to_string_lossy().into_owned(), taille });
        e.choisis.lock().unwrap().insert(p);
    }
    Ok(v)
}

fn choisi(e: &Etat, chemin: &str) -> Res<PathBuf> {
    let p = PathBuf::from(chemin);
    if e.choisis.lock().unwrap().contains(&p) { Ok(p) } else { Err(Erreur::new("a_rechoisir", "aRechoisir")) }
}

/// Un morceau d'un fichier choisi, pour le contrôler sans le charger en entier.
#[tauri::command]
async fn lire_morceau(e: State<'_, Etat>, chemin: String, debut: u64, fin: u64) -> Res<tauri::ipc::Response> {
    use std::io::{Read, Seek, SeekFrom};
    let p = choisi(&e, &chemin)?;
    if fin.saturating_sub(debut) > 8 * 1024 * 1024 { return Err(Erreur::new("trop_gros", "demandeRefusee")); }
    let mut f = std::fs::File::open(p)?;
    f.seek(SeekFrom::Start(debut))?;
    let mut v = Vec::new();
    f.take(fin.saturating_sub(debut)).read_to_end(&mut v)?;
    Ok(tauri::ipc::Response::new(v))
}

#[tauri::command]
fn lire_choisi(e: State<'_, Etat>, chemin: String) -> Res<String> {
    let p = choisi(&e, &chemin)?;
    if std::fs::metadata(&p)?.len() > 5 * 1024 * 1024 { return Err(Erreur::new("trop_gros", "plusDe5Mo")); }
    Ok(base64::engine::general_purpose::STANDARD.encode(std::fs::read(p)?))
}

#[tauri::command]
async fn envoyer(app: AppHandle, e: State<'_, Etat>, id: String, release: u64, chemin: String, nom: String, partage: bool) -> Res<Envoye> {
    let p = choisi(&e, &chemin)?;
    let stop = e.debut(&id);
    let r = transferts::envoyer(&e.gh, &e.gh.cible(partage), release, &p, &nom, stop, suivi(&app, &id)).await;
    e.fin(&id);
    r
}

/// Copie de secours ou partage : le fichier passe d'un dépôt à une Release, sans rester sur le PC.
#[tauri::command]
async fn copier(app: AppHandle, e: State<'_, Etat>, id: String, origine: Origine, nom: String, release: u64, partage: bool) -> Res<Envoye> {
    let travail = e.cache.dossier().with_file_name(format!("copie-{}", github::maintenant()));
    let stop = e.debut(&id);
    let r = async {
        let p = transferts::telecharger(&e.gh, &e.moteur, &origine, &travail, "copie", None, None, &stop, suivi(&app, &id)).await?;
        transferts::envoyer(&e.gh, &e.gh.cible(partage), release, &p, &nom, stop.clone(), suivi(&app, &id)).await
    }.await;
    e.fin(&id);
    let _ = std::fs::remove_dir_all(&travail);
    r
}

#[tauri::command]
async fn exporter(app: AppHandle, e: State<'_, Etat>, id: String, page: String, pieces: Vec<Piece>, nom: String) -> Res<String> {
    let dossier = app.path().download_dir().map_err(|_| Erreur::new("disque", "sansTelechargements"))?;
    let stop = e.debut(&id);
    let r = transferts::exporter(&e.gh, &e.moteur, &e.cache, &page, &pieces, &dossier, &nom, &stop, suivi(&app, &id)).await;
    e.fin(&id);
    let p = r?;
    e.enregistres.lock().unwrap().insert(p.clone());
    Ok(p.to_string_lossy().into_owned())
}

/// Enregistre la page affichée en PDF. L'interface ne montre alors que la fiche, mise en page pour l'impression.
#[tauri::command]
async fn pdf(app: AppHandle, fenetre: tauri::WebviewWindow, e: State<'_, Etat>, nom: String) -> Res<String> {
    if !regles::nom_valide(&nom) { return Err(Erreur::new("interdit", "nomFichierRefuse")); }
    let dossier = app.path().download_dir().map_err(|_| Erreur::new("disque", "sansTelechargements"))?;
    let fin = transferts::libre(&dossier, &nom);
    systeme::imprimer(&fenetre, &fin).await?;
    e.enregistres.lock().unwrap().insert(fin.clone());
    Ok(fin.to_string_lossy().into_owned())
}

#[tauri::command]
async fn winget_installes() -> Res<Vec<systeme::Paquet>> { systeme::installes().await }

#[tauri::command]
fn winget_installer(ids: Vec<String>) -> Res<()> { systeme::installer(&ids) }

fn brouillon(e: &Etat, id: &str) -> Res<PathBuf> {
    if id.is_empty() || id.len() > 80 || !id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') { return Err(Erreur::new("interdit", "brouillonRefuse")); }
    Ok(e.donnees.join("brouillons").join(format!("{id}.json")))
}

#[tauri::command]
fn brouillon_ecrire(e: State<'_, Etat>, id: String, contenu: Value) -> Res<()> {
    let p = brouillon(&e, &id)?;
    std::fs::create_dir_all(p.parent().unwrap())?;
    let tmp = p.with_extension("part");
    std::fs::write(&tmp, serde_json::to_vec(&contenu)?)?;
    std::fs::rename(tmp, p)?;
    Ok(())
}

#[tauri::command]
fn brouillon_supprimer(e: State<'_, Etat>, id: String) -> Res<()> {
    match std::fs::remove_file(brouillon(&e, &id)?) {
        Err(x) if x.kind() != std::io::ErrorKind::NotFound => Err(x.into()),
        _ => Ok(()),
    }
}

#[tauri::command]
fn brouillons(e: State<'_, Etat>) -> Vec<Value> {
    let Ok(d) = std::fs::read_dir(e.donnees.join("brouillons")) else { return vec![] };
    d.flatten().filter(|f| f.path().extension().is_some_and(|x| x == "json")).filter_map(|f| serde_json::from_slice(&std::fs::read(f.path()).ok()?).ok()).collect()
}

/// Ce que GitHub dit du jeton : ses droits et sa date de fin.
#[tauri::command]
fn acces(e: State<'_, Etat>) -> Acces { e.gh.acces.read().unwrap().clone() }

#[tauri::command]
fn cache_taille(e: State<'_, Etat>) -> u64 { e.cache.taille() }

#[tauri::command]
fn cache_vider(e: State<'_, Etat>) -> Res<()> { Ok(e.cache.vider()?) }

pub fn run() {
    let mut app = tauri::Builder::default();
    // Une seule fenêtre, sauf pour les essais : ils font se parler deux appareils sur le même PC.
    if std::env::var_os("BABEL_DONNEES").is_none() {
        app = app.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(f) = app.get_webview_window("main") { let _ = f.unminimize(); let _ = f.set_focus(); }
        }));
    }
    app
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            // BABEL_DONNEES : un dossier à part, pour les essais.
            let essai = std::env::var_os("BABEL_DONNEES").map(PathBuf::from);
            let donnees = match &essai { Some(d) => d.clone(), None => app.path().app_data_dir()? };
            let cache = match &essai { Some(d) => d.join("cache"), None => app.path().app_cache_dir()?.join("cache") };
            let reglages = std::fs::read(donnees.join("reglages.json")).ok().and_then(|v| serde_json::from_slice::<Reglages>(&v).ok())
                .filter(|r| regles::depot_valide(&r.depot)).unwrap_or(Reglages { depot: DEPOT.into(), origine: None });
            app.manage(maj::Prete::default());
            let gh = Arc::new(Github::new(reglages.depot.clone(), "https://api.github.com", "https://uploads.github.com"));
            let (travail, cache, choisis) = (cache.with_file_name("travail"), Arc::new(Cache::new(cache, cache::PLAFOND)), archive::Choisis::default());
            app.manage(Etat {
                moteur: archive::moteur(app.handle(), gh.clone(), cache.clone(), donnees.clone(), travail, choisis.clone()),
                gh, cache, reglages: Mutex::new(reglages), donnees,
                en_cours: Default::default(), choisis, enregistres: Default::default(),
            });
            Ok(())
        })
        // Les images : http://babel.localhost/<empreinte>.<extension>, ou /<proprietaire>/<depot>/<empreinte>.<extension>
        // Celles de l'archive chiffrée : /a/<jeton>/<identifiant>/<fichier>. Déchiffrées en mémoire, jamais gardées par la page.
        .register_asynchronous_uri_scheme_protocol("babel", |ctx, req, rep| {
            let app = ctx.app_handle().clone();
            let chemin = req.uri().path().trim_start_matches('/').to_string();
            tauri::async_runtime::spawn(async move {
                let e = app.state::<Etat>();
                let vide = |s: u16| tauri::http::Response::builder().status(s).body(Vec::new()).unwrap();
                let servir = |v: Vec<u8>, mime: &str, garder: &str| tauri::http::Response::builder().header("Content-Type", mime).header("Cache-Control", garder).header("X-Content-Type-Options", "nosniff").header("Access-Control-Allow-Origin", "*").header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'").body(v).unwrap();
                if let Some((adresse, mime)) = regles::adresse_archive(&chemin) {
                    return rep.respond(archive::faire(&e.moteur, move |m| m.image(&adresse)).await.map_or_else(|_| vide(404), |v| servir(v, mime, "no-store")));
                }
                let Some((depot, sha, mime)) = regles::adresse_image(&chemin) else { return rep.respond(vide(400)) };
                rep.respond(match e.gh.blob(&e.cache, depot, sha).await {
                    Ok(v) => servir(v, mime, "max-age=31536000, immutable"),
                    Err(_) => vide(404),
                });
            });
        })
        .invoke_handler(tauri::generate_handler![
            connexion, connecter, changer_depot, creer_depot, deconnecter, pdf, moteur, exporter_clair, recuperer, api, texte, telecharger, annuler, montrer, ouvrir, choisir_fichiers, lire_choisi, lire_morceau, envoyer, copier, exporter,
            winget_installes, winget_installer, brouillon_ecrire, brouillon_supprimer, brouillons, cache_taille, cache_vider, acces, maj::maj_chercher, maj::maj_telecharger, maj::maj_installer
        ])
        .run(tauri::generate_context!())
        .expect("Babel n'a pas pu démarrer");
}

#[cfg(test)]
mod essais;
