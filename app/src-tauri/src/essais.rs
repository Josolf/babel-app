//! Batterie D, côté Rust : un faux GitHub local, avec coupures et réponses piégées.
use crate::cache::Cache;
use crate::github::Github;
use crate::transferts::{self, Origine, Suivi};
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

type Demande = (String, Vec<u8>);

/// Un serveur qui rend la réponse brute choisie par `f` à chaque demande.
async fn serveur(f: impl Fn(usize, &str) -> Vec<u8> + Send + Sync + 'static) -> (String, Arc<Mutex<Vec<Demande>>>) {
    let ecoute = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", ecoute.local_addr().unwrap());
    let vues: Arc<Mutex<Vec<Demande>>> = Default::default();
    let (v, n, f) = (vues.clone(), Arc::new(AtomicUsize::new(0)), Arc::new(f));
    tokio::spawn(async move {
        while let Ok((mut s, _)) = ecoute.accept().await {
            let (v, n, f) = (v.clone(), n.clone(), f.clone());
            tokio::spawn(async move {
                let mut t = Vec::new();
                let mut b = [0u8; 65536];
                let fin = loop {
                    let k = s.read(&mut b).await.unwrap_or(0);
                    if k == 0 { return; }
                    t.extend_from_slice(&b[..k]);
                    if let Some(i) = t.windows(4).position(|w| w == b"\r\n\r\n") { break i + 4; }
                };
                let entete = String::from_utf8_lossy(&t[..fin]).to_lowercase();
                let long = entete.lines().find_map(|l| l.strip_prefix("content-length: ")).and_then(|x| x.trim().parse::<usize>().ok()).unwrap_or(0);
                while t.len() < fin + long { let k = s.read(&mut b).await.unwrap_or(0); if k == 0 { return; } t.extend_from_slice(&b[..k]); }
                v.lock().unwrap().push((entete.clone(), t[fin..].to_vec()));
                let _ = s.write_all(&f(n.fetch_add(1, Ordering::SeqCst), &entete)).await;
                let _ = s.shutdown().await;
            });
        }
    });
    (url, vues)
}

fn rep(statut: &str, entetes: &str, corps: &[u8]) -> Vec<u8> {
    [format!("HTTP/1.1 {statut}\r\nContent-Length: {}\r\nConnection: close\r\n{entetes}\r\n", corps.len()).as_bytes(), corps].concat()
}
fn gh(url: &str) -> Github {
    let g = Github::new("camille/babel".into(), url, url);
    *g.jeton.write().unwrap() = Some("jeton-tres-secret".into());
    g
}
fn muet() -> Suivi { Arc::new(|_, _| {}) }
fn restes(d: &std::path::Path) -> Vec<String> { std::fs::read_dir(d).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect() }

#[tokio::test]
async fn d2_une_image_deja_vue_n_est_pas_redemandee() {
    let (url, vues) = serveur(|_, _| rep("200 OK", "", b"image")).await;
    let d = tempfile::tempdir().unwrap();
    let c = Cache::new(d.path().join("c"), 1 << 20);
    let sha = "ab".repeat(20);
    for _ in 0..3 { assert_eq!(gh(&url).blob(&c, None, &sha).await.unwrap(), b"image"); }
    assert_eq!(vues.lock().unwrap().len(), 1);
    assert!(gh(&url).blob(&c, None, "../../etc").await.is_err());
}

#[tokio::test]
async fn d3_etag_puis_hors_connexion() {
    let (url, vues) = serveur(|n, e| if n == 0 { rep("200 OK", "ETag: \"v1\"\r\n", br#"{"a":1}"#) } else { assert!(e.contains("if-none-match: \"v1\"")); rep("304 Not Modified", "", b"") }).await;
    let d = tempfile::tempdir().unwrap();
    let c = Cache::new(d.path().join("c"), 1 << 20);
    let g = gh(&url);
    for _ in 0..2 {
        let r = g.appeler(&c, "GET", "repos/camille/babel/git/trees/main?recursive=1", None, false).await.unwrap();
        assert_eq!((r.statut, r.hors_ligne, r.corps["a"].as_i64()), (200, false, Some(1)));
    }
    assert_eq!(vues.lock().unwrap().len(), 2);
    assert_eq!(g.appeler(&c, "GET", "repos/camille/babel/git/trees/main?recursive=1", None, true).await.unwrap().corps["a"], 1);
    assert_eq!(vues.lock().unwrap().len(), 2, "lecture du cache sans demande");
    let coupe = gh("http://127.0.0.1:9"); // rien n'écoute
    let r = coupe.appeler(&c, "GET", "repos/camille/babel/git/trees/main?recursive=1", None, false).await.unwrap();
    assert!(r.hors_ligne && r.corps["a"] == 1);
    assert_eq!(coupe.appeler(&c, "GET", "repos/a/jamais-vu", None, false).await.unwrap_err().genre, "hors_ligne");
    assert_eq!(coupe.appeler(&c, "POST", "repos/camille/babel/git/blobs", None, false).await.unwrap_err().genre, "hors_ligne");
}

#[tokio::test]
async fn d4_statuts_transmis() {
    let (url, _) = serveur(|n, _| match n { 0 => rep("401 Unauthorized", "", b"{}"), 1 => rep("403 Forbidden", "x-ratelimit-remaining: 0\r\nx-ratelimit-reset: 99\r\n", b"{}"), _ => rep("500 Oups", "", b"<html>") }).await;
    let d = tempfile::tempdir().unwrap();
    let c = Cache::new(d.path().join("c"), 1 << 20);
    let g = gh(&url);
    let mut r = vec![];
    for _ in 0..3 { let x = g.appeler(&c, "GET", "repos/a/b", None, false).await.unwrap(); r.push((x.statut, x.reste, x.reprise)); }
    assert_eq!(r, vec![(401, None, None), (403, Some(0), Some(99)), (500, None, None)]);
    assert_eq!(c.taille(), 0, "une erreur n'entre pas dans le cache");
}

#[tokio::test]
async fn d5_coupure_corruption_et_annulation_ne_laissent_rien() {
    let (url, _) = serveur(|n, _| match n {
        0 => { let mut v = rep("200 OK", "", &[7u8; 50_000]); v.truncate(20_000); v } // coupé en route
        1 | 2 => rep("200 OK", "", b"contenu"),
        3 => rep("404 Not Found", "", b""),
        _ => rep("200 OK", "", b"contenu"),
    }).await;
    let d = tempfile::tempdir().unwrap();
    let g = gh(&url);
    let o = Origine::Release { depot: "camille/babel".into(), fichier: 1 };
    let bon = hex::encode(Sha256::digest(b"contenu"));
    let non = AtomicBool::new(false);
    let go = |sha: Option<String>, taille: Option<u64>| { let (g, o, d, non) = (&g, &o, d.path(), &non); async move { transferts::telecharger(g, o, d, "outil.zip", sha.as_deref(), taille, non, muet()).await } };
    assert_eq!(go(None, None).await.unwrap_err().genre, "hors_ligne");
    assert_eq!(go(Some("00".repeat(32)), None).await.unwrap_err().genre, "corrompu");
    assert_eq!(go(None, Some(9)).await.unwrap_err().genre, "corrompu");
    assert_eq!(go(None, None).await.unwrap_err().genre, "introuvable");
    let stop = AtomicBool::new(true);
    assert_eq!(transferts::telecharger(&g, &o, d.path(), "outil.zip", None, None, &stop, muet()).await.unwrap_err().genre, "annule");
    assert!(restes(d.path()).is_empty(), "{:?}", restes(d.path()));
    let p = go(Some(format!("sha256:{bon}")), Some(7)).await.unwrap();
    assert_eq!(p.file_name().unwrap(), "outil.zip");
    assert_eq!(go(Some(bon), None).await.unwrap().file_name().unwrap(), "outil (1).zip", "un fichier existant n'est jamais écrasé");
    assert!(transferts::telecharger(&g, &o, d.path(), "..\\x.exe", None, None, &non, muet()).await.is_err());
}

#[tokio::test]
async fn b6_le_jeton_ne_suit_pas_les_redirections_et_n_est_pas_sur_le_disque() {
    let (ailleurs, vues) = serveur(|_, _| rep("200 OK", "", b"contenu")).await;
    let port = ailleurs.rsplit(':').next().unwrap().to_string();
    let (url, _) = serveur(move |_, e| { assert!(e.contains("bearer jeton-tres-secret")); rep("302 Found", &format!("Location: http://localhost:{port}/x\r\n"), b"") }).await;
    let d = tempfile::tempdir().unwrap();
    let g = gh(&url);
    let o = Origine::Release { depot: "a/b".into(), fichier: 1 };
    transferts::telecharger(&g, &o, d.path(), "a.zip", None, None, &AtomicBool::new(false), muet()).await.unwrap();
    assert!(!vues.lock().unwrap()[0].0.contains("jeton-tres-secret"), "jeton envoyé à un autre serveur");
    let e = gh("http://127.0.0.1:9");
    let c = Cache::new(d.path().join("c"), 1 << 20);
    let x = e.appeler(&c, "GET", "repos/a/b", None, false).await.unwrap_err();
    assert!(!format!("{x:?}").contains("secret"));
}

#[tokio::test]
async fn envoi_et_export() {
    let sha = hex::encode(Sha256::digest(b"gros fichier"));
    let s2 = sha.clone();
    let (url, vues) = serveur(move |_, e| {
        if e.starts_with("post") { rep("201 Created", "", format!(r#"{{"id":5,"name":"mon-ete.zip","size":12,"digest":"sha256:{s2}"}}"#).as_bytes()) } else { rep("200 OK", "", b"img") }
    }).await;
    let d = tempfile::tempdir().unwrap();
    let f = d.path().join("source.bin");
    std::fs::write(&f, b"gros fichier").unwrap();
    let r = transferts::envoyer(&gh(&url), "camille/babel", 3, &f, "mon été.zip", Default::default(), muet()).await.unwrap();
    assert_eq!((r.id, r.nom.as_str(), r.taille, r.sha256.as_str()), (5, "mon-ete.zip", 12, sha.as_str()));
    { let v = vues.lock().unwrap(); assert!(v[0].0.contains("/releases/3/assets?name=mon-ete.zip")); assert_eq!(v[0].1, b"gros fichier"); }
    let c = Cache::new(d.path().join("cache").join("c"), 1 << 20);
    let pieces: Vec<transferts::Piece> = serde_json::from_str(&format!(r#"[{{"nom":"images/01-a.webp","origine":{{"type":"blob","sha":"{}"}}}}]"#, "ab".repeat(20))).unwrap();
    let sortie = d.path().join("sortie");
    std::fs::create_dir_all(&sortie).unwrap();
    let p = transferts::exporter(&gh(&url), &c, "<h1>é</h1>", &pieces, &sortie, "fiche.zip", &AtomicBool::new(false), muet()).await.unwrap();
    let mut z = zip::ZipArchive::new(std::fs::File::open(p).unwrap()).unwrap();
    let mut noms: Vec<_> = z.file_names().map(|n| n.unwrap().into_owned()).collect(); noms.sort();
    assert_eq!(noms, ["Ouvrir-moi.html", "images/01-a.webp"]);
    let mut t = String::new(); std::io::Read::read_to_string(&mut z.by_name("Ouvrir-moi.html").unwrap(), &mut t).unwrap();
    assert_eq!(t, "<h1>é</h1>");
    assert_eq!(restes(&sortie), ["fiche.zip"]);
    let mauvais: Vec<transferts::Piece> = serde_json::from_str(r#"[{"nom":"../x","origine":{"type":"source","depot":"a/b"}}]"#).unwrap();
    assert!(transferts::exporter(&gh(&url), &c, "", &mauvais, &sortie, "b.zip", &AtomicBool::new(false), muet()).await.is_err());
}
