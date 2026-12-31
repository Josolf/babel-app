#![allow(dead_code)]
//! Un faux GitHub en mémoire, qui sait tomber en panne au moment voulu, et un faux coffre-fort.
use babel_moteur::archive::{Archive, Changement, Coffre, Creation, Hote, PieceVoulue, SourcePiece};
use babel_moteur::cache::Cache;
use babel_moteur::erreur::{Erreur, Res};
use babel_moteur::etat::empreinte;
use babel_moteur::lieu::github::{Corps, Demande, Github, Reponse, Transport};
use babel_moteur::lieu::Lieu;
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Panne { /// La demande n'arrive pas.
    Avant, /// Elle arrive et fait son effet, mais la réponse se perd.
    Apres }

#[derive(Default)]
pub struct Serveur {
    pub blobs: HashMap<String, Vec<u8>>,
    pub arbres: HashMap<String, BTreeMap<String, String>>,
    pub commits: HashMap<String, (String, Vec<String>)>,
    pub tete: Option<String>,
    pub releases: Vec<(u64, String, Vec<(u64, String, Vec<u8>)>)>,
    pub journal: Vec<String>,
    /// Tout ce qui est passé sur le réseau.
    pub vu: Vec<Vec<u8>>,
    pub coupe: bool,
    pub panne: Option<(usize, Panne)>,
    n: u64,
}
#[derive(Clone, Default)]
pub struct FauxGithub(pub Arc<Mutex<Serveur>>);

fn b64(o: &[u8]) -> Vec<u8> { babel_moteur::archive::debase64(std::str::from_utf8(o).unwrap()).unwrap() }

impl Serveur {
    fn blob(&mut self, o: Vec<u8>) -> String { let s = empreinte(&o)[..40].to_string(); self.blobs.insert(s.clone(), o); s }
    fn suivant(&mut self) -> u64 { self.n += 1; self.n }
    pub fn fichiers(&self) -> BTreeMap<String, String> { self.tete.as_ref().map(|t| self.arbres[&self.commits[t].0].clone()).unwrap_or_default() }
    pub fn lire(&self, c: &str) -> Option<Vec<u8>> { self.fichiers().get(c).map(|s| self.blobs[s].clone()) }
    pub fn commettre(&mut self, a: BTreeMap<String, String>) {
        let (t, c) = (format!("{:040x}", self.suivant()), format!("{:040x}", self.suivant()));
        self.arbres.insert(t.clone(), a);
        self.commits.insert(c.clone(), (t, self.tete.iter().cloned().collect()));
        self.tete = Some(c);
    }
    fn repondre(&mut self, d: &Demande) -> (u16, Value) {
        let suite = d.adresse.strip_prefix("repos/camille/babel-essai/").expect("adresse");
        let (route, _) = suite.split_once('?').unwrap_or((suite, ""));
        let corps: Value = if let Corps::Json(v) = &d.corps { serde_json::from_slice(v).unwrap() } else { Value::Null };
        let rate = |s: u16| (s, json!({ "message": "non" }));
        match (d.methode, route) {
            ("GET", "git/ref/heads/main") => match &self.tete { Some(t) => (200, json!({ "object": { "sha": t } })), None => rate(409) },
            ("GET", r) if r.starts_with("git/commits/") => (200, json!({ "tree": { "sha": self.commits[&r[12..]].0 } })),
            ("GET", r) if r.starts_with("git/trees/") => (200, json!({ "truncated": false, "tree": self.arbres[&r[10..]].iter().map(|(p, s)| json!({ "path": p, "type": "blob", "sha": s })).collect::<Vec<_>>() })),
            ("PUT", r) if r.starts_with("contents/") => {
                let mut a = self.fichiers();
                if a.contains_key(&r[9..]) { return rate(422); }
                let b = self.blob(b64(corps["content"].as_str().unwrap().as_bytes()));
                a.insert(r[9..].into(), b);
                self.commettre(a);
                (201, json!({ "commit": { "sha": self.tete } }))
            }
            ("POST", "git/blobs") => { let s = self.blob(b64(corps["content"].as_str().unwrap().as_bytes())); (201, json!({ "sha": s })) }
            ("POST", "git/trees") => {
                let mut a = corps["base_tree"].as_str().map(|b| self.arbres[b].clone()).unwrap_or_default();
                for e in corps["tree"].as_array().unwrap() {
                    let p = e["path"].as_str().unwrap().to_string();
                    if let Some(c) = e["content"].as_str() { let s = self.blob(c.as_bytes().to_vec()); a.insert(p, s); }
                    else if let Some(s) = e["sha"].as_str() { assert!(self.blobs.contains_key(s)); a.insert(p, s.into()); }
                    else if a.remove(&p).is_none() { return rate(422); }
                }
                let s = format!("{:040x}", self.suivant());
                self.arbres.insert(s.clone(), a);
                (201, json!({ "sha": s }))
            }
            ("POST", "git/commits") => {
                let s = format!("{:040x}", self.suivant());
                self.commits.insert(s.clone(), (corps["tree"].as_str().unwrap().into(), corps["parents"].as_array().unwrap().iter().map(|x| x.as_str().unwrap().into()).collect()));
                (201, json!({ "sha": s }))
            }
            ("PATCH", "git/refs/heads/main") => {
                let s = corps["sha"].as_str().unwrap().to_string();
                if corps["force"] != true && self.commits[&s].1.first() != self.tete.as_ref() { return (422, json!({ "message": "Update is not a fast forward" })); }
                self.tete = Some(s);
                (200, json!({}))
            }
            ("GET", r) if r.starts_with("releases/tags/") => match self.releases.iter().find(|x| x.1 == r[14..]) { Some(x) => (200, json!({ "id": x.0, "assets": x.2.iter().map(|a| json!({ "id": a.0 })).collect::<Vec<_>>() })), None => rate(404) },
            ("POST", "releases") => { let i = self.suivant(); self.releases.push((i, corps["tag_name"].as_str().unwrap().into(), vec![])); (201, json!({ "id": i, "assets": [] })) }
            ("GET", r) if r.ends_with("/assets") => { let id: u64 = r.split('/').nth(1).unwrap().parse().unwrap(); (200, self.releases.iter().find(|x| x.0 == id).unwrap().2.iter().map(|a| json!({ "id": a.0, "name": a.1, "size": a.2.len(), "created_at": "2020-01-01T00:00:00Z" })).collect()) }
            ("DELETE", r) if r.starts_with("releases/assets/") => { let id: u64 = r[16..].parse().unwrap(); for x in &mut self.releases { x.2.retain(|a| a.0 != id); } (204, Value::Null) }
            x => panic!("route inconnue : {x:?}"),
        }
    }
}
impl Transport for FauxGithub {
    fn demander(&self, d: &Demande) -> Res<Reponse> {
        let mut s = self.0.lock().unwrap();
        s.journal.push(format!("{} {}", d.methode, d.adresse.trim_start_matches("repos/camille/babel-essai/")));
        let injoignable = || Erreur::new("hors_ligne", "injoignable");
        if s.coupe { return Err(injoignable()); }
        let panne = match &mut s.panne { Some((0, p)) => { let p = *p; s.panne = None; Some(p) } Some((n, _)) => { *n -= 1; None } None => None };
        if panne == Some(Panne::Avant) { return Err(injoignable()); }
        if let Corps::Json(v) = &d.corps { s.vu.push(v.clone()); }
        s.vu.push(d.adresse.clone().into_bytes());
        let suite = d.adresse.strip_prefix("repos/camille/babel-essai/").unwrap().to_string();
        let mut r = Reponse::default();
        if d.methode == "GET" && suite.starts_with("contents/") {
            let c = suite[9..].split('?').next().unwrap();
            match s.lire(c) { Some(o) => { r.statut = 200; r.corps = o; } None => r.statut = 404 }
        } else if d.methode == "GET" && suite.starts_with("releases/assets/") {
            let id: u64 = suite[16..].parse().unwrap();
            match s.releases.iter().flat_map(|x| &x.2).find(|a| a.0 == id) {
                None => r.statut = 404,
                Some(a) => {
                    let o = match d.etendue { Some((x, y)) => a.2[(x as usize).min(a.2.len())..(y as usize + 1).min(a.2.len())].to_vec(), None => a.2.clone() };
                    r.statut = 200;
                    match d.vers { Some(p) => std::fs::write(p, o).unwrap(), None => r.corps = o }
                }
            }
        } else if let Corps::Fichier(p) = &d.corps {
            let o = std::fs::read(p).unwrap();
            let (id, nom) = (suite.split('/').nth(1).unwrap().parse::<u64>().unwrap(), suite.split("name=").nth(1).unwrap().to_string());
            let i = s.suivant();
            r.statut = 201;
            r.corps = serde_json::to_vec(&json!({ "id": i, "size": o.len() })).unwrap();
            s.vu.push(o.clone());
            s.releases.iter_mut().find(|x| x.0 == id).unwrap().2.push((i, nom, o));
        } else {
            let (st, c) = s.repondre(d);
            (r.statut, r.corps) = (st, serde_json::to_vec(&c).unwrap());
            if suite == "git/ref/heads/main" && st == 200 { r.etag = s.tete.clone(); if d.etag.is_some() && d.etag == s.tete { r.statut = 304; r.corps.clear(); } }
        }
        if panne == Some(Panne::Apres) { return Err(injoignable()); }
        Ok(r)
    }
}

#[derive(Default)]
pub struct FauxCoffre(Mutex<HashMap<String, String>>);
impl Coffre for FauxCoffre {
    fn lire(&self, n: &str) -> Option<String> { self.0.lock().unwrap().get(n).cloned() }
    fn ecrire(&self, n: &str, v: &str) -> Res<()> { assert!(v.len() < 2500, "le coffre-fort de Windows refuse plus de 2 560 octets : {}", v.len()); self.0.lock().unwrap().insert(n.into(), v.into()); Ok(()) }
    fn oublier(&self, n: &str) -> Res<()> { self.0.lock().unwrap().remove(n); Ok(()) }
}

/// Un appareil d'essai : son coffre, ses dossiers.
pub struct Poste { pub dir: tempfile::TempDir, pub hote: Hote }
impl Poste {
    pub fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let p: PathBuf = dir.path().into();
        Self { hote: Hote { coffre: Arc::new(FauxCoffre::default()), donnees: p.join("donnees"), cache: Arc::new(Cache::new(p.join("cache"), 50 << 20)), travail: p.join("travail") }, dir }
    }
}
pub fn lieu(g: &FauxGithub) -> Box<dyn Lieu> { Box::new(Github::new(Arc::new(g.clone()), "camille/babel-essai")) }
pub fn creer(l: Box<dyn Lieu>, p: &Poste) -> (Archive, String) { let c = Creation::preparer(); let ph = c.phrase.clone(); (c.publier(l, p.hote.clone(), "PC d'essai").unwrap(), ph) }
pub fn infos(titre: &str) -> Map<String, Value> { json!({ "titre": titre }).as_object().unwrap().clone() }
pub fn page(id: &str, base: Option<&str>, texte: &str, pieces: Vec<(&str, Vec<u8>)>) -> Changement {
    Changement::Fiche { id: id.into(), rayon: "notes".into(), base: base.map(String::from), infos: infos(texte), texte: texte.into(), pieces: pieces.into_iter().map(|(n, o)| PieceVoulue { nom: n.into(), source: SourcePiece::Octets(o) }).collect() }
}
pub fn muet(_: u64, _: u64) -> bool { true }
