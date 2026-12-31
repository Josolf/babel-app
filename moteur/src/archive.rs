//! L'archive ouverte sur cet appareil : charger, lire, publier, gérer les clés.
use crate::cache::Cache;
use crate::chiffre::{alea, base64, hexa, mac, Cle};
use crate::cles::{enfermer, phrase, Identite, Trousseau};
use crate::erreur::{Erreur, Res};
use crate::etat::*;
use crate::lieu::{chemin_cle, chemin_objet, Lieu, Publie, Suivi, TETE};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};

/// Le coffre-fort du système : Gestionnaire d'identification de Windows, Keystore d'Android.
pub trait Coffre: Send + Sync {
    fn lire(&self, nom: &str) -> Option<String>;
    fn ecrire(&self, nom: &str, valeur: &str) -> Res<()>;
    fn oublier(&self, nom: &str) -> Res<()>;
}

/// Ce que l'app fournit au moteur.
#[derive(Clone)]
pub struct Hote {
    pub coffre: Arc<dyn Coffre>,
    /// Dossier de l'app : ce qu'il faut pour démarrer sans réseau y reste, chiffré.
    pub donnees: PathBuf,
    pub cache: Arc<Cache>,
    /// Pour chiffrer un gros fichier avant l'envoi. Jamais de contenu en clair ici.
    pub travail: PathBuf,
}

/// Seuils de l'historique et de la corbeille, réglables dans l'archive elle-même.
const REGLAGE_HISTORIQUE: &str = "reglages/historique";
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
pub struct Garde { pub versions: usize, pub jours: u64 }
impl Default for Garde { fn default() -> Self { Self { versions: 20, jours: 30 } } }

/// Un état de l'archive, prêt à afficher.
#[derive(Clone, Debug)]
pub struct Vue {
    pub tete: Tete,
    pub revision: String,
    /// Partagé : confirmer que rien n'a changé ne recopie pas 10 000 fiches.
    pub contenu: Arc<Contenu>,
    pub appareils: Vec<Appareil>,
    /// Quand cet état a été confirmé par le lieu.
    pub date: u64,
    pub hors_ligne: bool,
    /// Le lieu a présenté un état plus ancien que celui déjà vu ici : (numéro connu, numéro reçu).
    pub recul: Option<(u64, u64)>,
}
impl Vue {
    pub fn garde(&self) -> Garde { self.contenu.petits.get(REGLAGE_HISTORIQUE).and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default() }
}

/// Ce que cet appareil a vu en dernier. Gardé à part : c'est ce qui trahit un retour en arrière.
#[derive(Serialize, Deserialize, Clone)]
struct Vu { revision: String, numero: u64, /// De la tête déchiffrée : le même contenu peut être posé en binaire ou en texte.
    empreinte: String }
#[derive(Serialize, Deserialize)]
struct Secret { appareil: String, identite: String, trousseau: String }

/// Une demande de changement. `base` : la version de départ, pour ne jamais écraser celle de quelqu'un d'autre.
#[derive(Deserialize, Debug, Clone)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Changement {
    Fiche { id: String, rayon: String, #[serde(default)] base: Option<String>, infos: Map<String, Value>, texte: String, #[serde(default)] pieces: Vec<PieceVoulue> },
    /// Changer de rayon ne touche ni au texte, ni à l'historique, ni aux liens.
    Deplacer { id: String, rayon: String },
    Retirer { id: String, #[serde(default)] base: Option<String> },
    /// Sort une fiche de la corbeille, sous son nom ou un autre s'il a été repris.
    Remettre { jeton: String, #[serde(default)] id: Option<String>, #[serde(default)] rayon: Option<String> },
    Oublier { jeton: String },
    Rayon { rayon: String, valeur: Option<Value> },
    Petit { cle: String, valeur: Option<Value> },
}
#[derive(Deserialize, Debug, Clone)]
pub struct PieceVoulue {
    pub nom: String,
    pub source: SourcePiece,
}
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "lowercase")]
pub enum SourcePiece {
    /// Déjà dans la fiche, sous ce nom, dans la version `base` ou dans une version désignée.
    Garder { nom: String, #[serde(default)] jeton: Option<String> },
    #[serde(skip)]
    Octets(Vec<u8>),
    /// En base 64, depuis l'interface.
    Base64(String),
    /// Un fichier choisi par la personne. Au-delà de 1 Mo, il est rangé à part, au fil de l'eau.
    Fichier(PathBuf),
}
/// Au-delà, un fichier joint devient un « gros fichier ».
pub const GROS: u64 = 1 << 20;

pub struct Archive {
    lieu: Box<dyn Lieu>,
    hote: Hote,
    dossier: PathBuf,
    trousseau: RwLock<Trousseau>,
    appareil: String,
    /// Absente quand l'archive a été ouverte par la phrase, sans inscrire l'appareil.
    identite: Option<Identite>,
    vue: RwLock<Option<Arc<Vue>>>,
    fiches: Mutex<HashMap<String, Arc<Fiche>>>,
    ecriture: Mutex<()>,
    /// Un seul état à la fois se met en place : une lecture lente ne remplace pas ce qui vient d'être publié.
    mise_en_place: Mutex<()>,
}

pub fn en_parallele<T: Sync, R: Send>(l: &[T], f: impl Fn(&T) -> Res<R> + Sync) -> Res<Vec<R>> {
    if l.len() < 2 { return l.iter().map(f).collect(); }
    let (n, rendus) = (AtomicUsize::new(0), Mutex::new((0..l.len()).map(|_| None).collect::<Vec<Option<Res<R>>>>()));
    std::thread::scope(|s| {
        for _ in 0..l.len().min(8) {
            s.spawn(|| loop {
                let i = n.fetch_add(1, Ordering::Relaxed);
                if i >= l.len() { break; }
                let r = f(&l[i]);
                // Une première erreur suffit : inutile de lancer la suite.
                if r.is_err() { n.store(l.len(), Ordering::Relaxed); }
                rendus.lock().unwrap()[i] = Some(r);
            });
        }
    });
    let v = rendus.into_inner().unwrap();
    if let Some(e) = v.iter().find_map(|r| r.as_ref().and_then(|r| r.as_ref().err())) { return Err(e.clone()); }
    Ok(v.into_iter().map(|r| r.expect("traité").unwrap_or_else(|_| unreachable!())).collect())
}

/// Un jeton dit aussi de quelle période de clés il date : « Ab3_x9Qz », puis « Ab3_x9Qz~1 » après un changement de clé.
fn jeton(t: &Trousseau) -> String { let n = t.epoques.len() - 1; format!("{}{}", base64(&alea::<6>()), if n > 0 { format!("~{n}") } else { String::new() }) }
fn nom_fiche(t: &Trousseau, id: &str, jeton: &str) -> Res<String> {
    let n: usize = match jeton.split_once('~') { Some((_, n)) => n.parse().map_err(|_| Erreur::abime())?, None => 0 };
    Ok(t.epoques.get(n).ok_or_else(Erreur::abime)?.nom_fiche(id, jeton))
}
fn json<T: Serialize>(v: &T) -> Vec<u8> { serde_json::to_vec(v).expect("toujours possible") }
fn relire<T: for<'a> Deserialize<'a>>(v: &[u8]) -> Res<T> { serde_json::from_slice(v).map_err(|_| Erreur::abime()) }
fn nom_appareil(n: &str) -> String { let n: String = n.trim().chars().filter(|c| !c.is_control()).take(40).collect(); if n.is_empty() { "?".into() } else { n } }

const LISEZMOI: &str = "# Babel\n\nCette bibliothèque est chiffrée. Elle s'ouvre avec [Babel](https://github.com/Josolf/babel-app), sur un appareil autorisé ou avec la phrase de secours.\n\nSon format est public : [docs/ARCHIVE.md](https://github.com/Josolf/babel-app/blob/main/docs/ARCHIVE.md). Avec la phrase, elle se relit même sans Babel.\n\nNe rien modifier ici à la main.\n";

/// Une archive à créer, tant que la phrase n'a pas été notée puis vérifiée.
pub struct Creation { pub phrase: String, trousseau: Trousseau, secours: Identite }
impl Creation {
    pub fn preparer() -> Self { Self { phrase: phrase::creer(), trousseau: Trousseau::creer(), secours: Identite::creer() } }
    pub fn copie(&self) -> Self { Self { phrase: self.phrase.clone(), trousseau: self.trousseau.clone(), secours: Identite::lire(&self.secours.ecrire()).expect("déjà lue") } }
    /// Trois mots, désignés par leur rang à partir de 1, doivent être retapés.
    pub fn verifier(&self, mots: &BTreeMap<usize, String>) -> bool {
        let l: Vec<&str> = self.phrase.split(' ').collect();
        mots.len() >= 3 && mots.iter().all(|(i, m)| l.get(i.wrapping_sub(1)).is_some_and(|x| *x == m.trim().to_lowercase()))
    }
    pub fn publier(self, lieu: Box<dyn Lieu>, hote: Hote, nom: &str) -> Res<Archive> {
        match lieu.tete(None) { Ok(_) => return Err(Erreur::new("existe", "archiveExiste")), Err(e) if e.code == "archiveAbsente" => {}, Err(e) if e.genre == "hors_ligne" && e.code == "lieuInjoignable" => {}, Err(e) => return Err(e) }
        let (moi, id, t) = (Identite::creer(), hexa(&alea::<4>()), self.trousseau);
        let appareils = vec![
            Appareil { id: id.clone(), nom: nom_appareil(nom), cle: moi.publique(), ajoute: maintenant(), secours: false },
            Appareil { id: "secours".into(), nom: String::new(), cle: self.secours.publique(), ajoute: maintenant(), secours: true },
        ];
        let a = Archive::assembler(lieu, hote, t, id, Some(moi));
        let mut ajouts = a.enveloppes(&appareils)?;
        ajouts.push(("cles/phrase.age".into(), phrase::cle(&self.phrase).chiffrer_texte(&format!("# Babel 2 : cle de la phrase de secours. Elle ouvre cles/secours.age.\n{}\n", self.secours.ecrire()))?));
        ajouts.push(("catalogue.json".into(), format!("{}\n", serde_json::json!({ "version": VERSION, "archive": a.trousseau.read().unwrap().archive })).into_bytes()));
        ajouts.push(("README.md".into(), LISEZMOI.into()));
        let base = Tete { version: VERSION, archive: a.trousseau.read().unwrap().archive.clone(), numero: 0, date: 0, appareil: a.appareil.clone(), catalogues: BTreeMap::new(), divers: None, appareils: String::new(), segments: vec![], journal: vec![] };
        // D'abord la clé dans le coffre de l'appareil : une coupure ici ne laisse qu'une clé inutile, jamais une archive sans clé.
        a.garder_cles()?;
        let vide = Vue { tete: base, revision: String::new(), contenu: Default::default(), appareils: vec![], date: 0, hors_ligne: false, recul: None };
        match a.pousser(&vide, None, vec![], &appareils, ajouts, vec![], vec![], false) {
            Ok(Some(_)) => Ok(a),
            Ok(None) => { a.oublier()?; Err(Erreur::new("existe", "archiveExiste")) }
            Err(e) => { a.oublier()?; Err(e) }
        }
    }
}

/// L'archive posée dans un lieu : son identifiant, écrit en clair. `None` : une bibliothèque d'avant, ou autre chose.
pub fn reconnaitre(lieu: &dyn Lieu) -> Res<Option<String>> {
    let v: Value = match lieu.lire("catalogue.json") { Ok(o) => serde_json::from_slice(&o).unwrap_or(Value::Null), Err(e) if e.genre == "introuvable" => return Ok(None), Err(e) => return Err(e) };
    match v["version"].as_u64() {
        Some(n) if n == VERSION as u64 => Ok(v["archive"].as_str().filter(|a| crate::cles::archive_valide(a)).map(String::from)),
        Some(n) if n > VERSION as u64 => Err(Erreur::new("version", "archivePlusRecente")),
        _ => Ok(None),
    }
}

fn nom_secret(archive: &str) -> String { format!("archive-{archive}") }

impl Archive {
    fn assembler(lieu: Box<dyn Lieu>, hote: Hote, trousseau: Trousseau, appareil: String, identite: Option<Identite>) -> Self {
        let dossier = hote.donnees.join("archives").join(&trousseau.archive);
        Self { lieu, hote, dossier, trousseau: RwLock::new(trousseau), appareil, identite, vue: RwLock::new(None), fiches: Default::default(), ecriture: Mutex::new(()), mise_en_place: Mutex::new(()) }
    }
    /// Avec la clé rangée sur cet appareil. `ferme` s'il n'en a pas.
    pub fn ouvrir(lieu: Box<dyn Lieu>, hote: Hote, archive: &str) -> Res<Self> {
        let s = hote.coffre.lire(&nom_secret(archive)).ok_or_else(|| Erreur::new("ferme", "archiveFermee"))?;
        let s: Secret = relire(s.as_bytes())?;
        let t = Trousseau::lire(&s.trousseau)?;
        if t.archive != archive { return Err(Erreur::abime()); }
        Ok(Self::assembler(lieu, hote, t, s.appareil, Some(Identite::lire(&s.identite)?)))
    }
    pub fn a_la_cle(hote: &Hote, archive: &str) -> bool { hote.coffre.lire(&nom_secret(archive)).is_some() }
    /// Avec la phrase de secours. `inscrire` : ajouter cet appareil, sous ce nom ; sinon, lecture seule.
    pub fn ouvrir_phrase(lieu: Box<dyn Lieu>, hote: Hote, saisie: &str, inscrire: Option<&str>) -> Res<Self> {
        let p = phrase::normaliser(saisie)?;
        let secours = phrase::cle(&p).dechiffrer_texte(&lieu.lire("cles/phrase.age")?).map_err(|_| Erreur::new("saisie", "phraseFausse"))?;
        let secours = Identite::lire(secours.lines().find(|l| l.starts_with("AGE-SECRET-KEY-")).ok_or_else(Erreur::abime)?)?;
        let t = Trousseau::lire(&secours.ouvrir(&lieu.lire(&chemin_cle("secours"))?)?)?;
        let Some(nom) = inscrire else { return Ok(Self::assembler(lieu, hote, t, String::new(), None)) };
        let (moi, id) = (Identite::creer(), hexa(&alea::<4>()));
        let nouvel = Appareil { id: id.clone(), nom: nom_appareil(nom), cle: moi.publique(), ajoute: maintenant(), secours: false };
        let a = Self::assembler(lieu, hote, t, id, Some(moi));
        a.charger(false)?;
        a.garder_cles()?;
        a.changer_appareils(|l| { l.push(nouvel.clone()); Ok(()) }, false, vec![], vec![]).inspect_err(|_| { let _ = a.oublier(); })?;
        Ok(a)
    }
    pub fn identifiant(&self) -> String { self.trousseau.read().unwrap().archive.clone() }
    pub fn appareil(&self) -> &str { &self.appareil }

    fn garder_cles(&self) -> Res<()> {
        let Some(i) = &self.identite else { return Ok(()) };
        let t = self.trousseau.read().unwrap();
        self.hote.coffre.ecrire(&nom_secret(&t.archive), &String::from_utf8(json(&Secret { appareil: self.appareil.clone(), identite: i.ecrire(), trousseau: t.ecrire() })).expect("JSON"))
    }
    /// Retire de cet appareil la clé et tout ce qui était gardé. L'archive elle-même ne change pas.
    pub fn oublier(&self) -> Res<()> {
        self.hote.coffre.oublier(&nom_secret(&self.identifiant()))?;
        *self.vue.write().unwrap() = None;
        self.fiches.lock().unwrap().clear();
        match std::fs::remove_dir_all(&self.dossier) { Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()), _ => Ok(()) }
    }

    // ---- Lire ----

    fn local(&self, nom: &str) -> PathBuf { self.dossier.join("objets").join(nom) }
    fn ranger(&self, chemin: &Path, octets: &[u8]) -> Res<()> {
        std::fs::create_dir_all(chemin.parent().expect("dans le dossier"))?;
        let tmp = chemin.with_extension("part");
        std::fs::write(&tmp, octets)?;
        std::fs::rename(tmp, chemin)?;
        Ok(())
    }
    fn vu(&self) -> Option<Vu> { serde_json::from_slice(&std::fs::read(self.dossier.join("vu.json")).ok()?).ok() }

    /// Déchiffre une tête. Si la clé a changé depuis, va chercher la nouvelle, laissée pour cet appareil.
    fn lire_tete(&self, octets: &[u8]) -> Res<Tete> {
        // Seule la dernière clé compte : un appareil retiré connaît encore les précédentes.
        let essai = { let t = self.trousseau.read().unwrap(); t.derniere().cle.dechiffrer(octets).ok().map(|v| (v, t.archive.clone())) };
        if let Some((v, a)) = essai { return Tete::lire(&v, &a); }
        let i = self.identite.as_ref().ok_or_else(Erreur::abime)?;
        let paquet = self.lieu.lire(&chemin_cle(&self.appareil)).map_err(|e| if e.genre == "introuvable" { Erreur::new("ferme", "appareilRetire") } else { e })?;
        let neuf = Trousseau::lire(&i.ouvrir(&paquet)?)?;
        if !neuf.prolonge(&self.trousseau.read().unwrap()) { return Err(Erreur::abime()); }
        let t = Tete::lire(&neuf.derniere().cle.dechiffrer(octets)?, &neuf.archive)?;
        *self.trousseau.write().unwrap() = neuf;
        self.garder_cles()?;
        Ok(t)
    }
    /// Un objet de l'état, gardé sur l'appareil tant que la tête en a besoin.
    fn objet_etat(&self, nom: &str) -> Res<Vec<u8>> {
        let p = self.local(nom);
        if let Ok(v) = std::fs::read(&p).map_err(Erreur::from).and_then(|o| self.trousseau.read().unwrap().ouvrir_nomme(nom, &o)) { return Ok(v); }
        let o = self.lieu.lire(&chemin_objet(nom)).map_err(manque)?;
        let v = self.trousseau.read().unwrap().ouvrir_nomme(nom, &o)?;
        self.ranger(&p, &o)?;
        Ok(v)
    }
    fn assembler_vue(&self, tete: Tete, revision: String, date: u64, hors_ligne: bool) -> Res<Vue> {
        let noms: Vec<&String> = tete.objets().collect();
        let lus: HashMap<&String, Vec<u8>> = en_parallele(&noms, |n| Ok((*n, self.objet_etat(n)?)))?.into_iter().collect();
        let mut c = Contenu::default();
        for n in tete.catalogues.values() { for x in relire::<Table>(&lus[n])?.cartes()? { c.fiches.insert(x.id.clone(), x); } }
        if let Some(n) = &tete.divers {
            let d: Divers = relire(&lus[n])?;
            (c.corbeille, c.rayons, c.petits) = (d.corbeille.into_iter().map(|r| (r.carte.jeton.clone(), r)).collect(), d.rayons, d.petits);
        }
        for n in &tete.segments { for op in relire::<Vec<Op>>(&lus[n])? { c.rejouer(op); } }
        for op in &tete.journal { c.rejouer(op.clone()); }
        let appareils = relire(&lus[&tete.appareils])?;
        Ok(Vue { tete, revision, contenu: Arc::new(c), appareils, date, hors_ligne, recul: None })
    }
    /// L'état gardé sur l'appareil, sans réseau.
    fn charger_local(&self) -> Option<Vue> {
        let vu = self.vu()?;
        let o = std::fs::read(self.dossier.join(TETE)).ok()?;
        let t = { let t = self.trousseau.read().unwrap(); Tete::lire(&t.derniere().cle.dechiffrer(&o).ok()?, &t.archive).ok()? };
        if empreinte(&json(&t)) != vu.empreinte { return None; }
        // Sans réseau, tout doit déjà être là : une pièce manquante, et l'on repart du lieu.
        if !t.objets().all(|n| self.local(n).is_file()) { return None; }
        let date = std::fs::metadata(self.dossier.join("vu.json")).ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
        self.assembler_vue(t, vu.revision, date, false).ok()
    }
    fn retenir(&self, v: Vue, octets: &[u8]) -> Res<Arc<Vue>> {
        self.ranger(&self.dossier.join(TETE), octets)?;
        self.ranger(&self.dossier.join("vu.json"), &json(&Vu { revision: v.revision.clone(), numero: v.tete.numero, empreinte: empreinte(&json(&v.tete)) }))?;
        let utiles: HashSet<String> = v.tete.objets().cloned().collect();
        for f in std::fs::read_dir(self.dossier.join("objets")).into_iter().flatten().flatten() {
            if !utiles.contains(&*f.file_name().to_string_lossy()) { let _ = std::fs::remove_file(f.path()); }
        }
        let v = Arc::new(v);
        *self.vue.write().unwrap() = Some(v.clone());
        Ok(v)
    }
    pub fn vue(&self) -> Option<Arc<Vue>> { self.vue.read().unwrap().clone() }

    /// `cache_dabord` : seulement ce qui est déjà sur l'appareil, pour afficher tout de suite.
    pub fn charger(&self, cache_dabord: bool) -> Res<Arc<Vue>> {
        let _seul = self.mise_en_place.lock().unwrap();
        let connue = match self.vue() { Some(v) => Some(v), None => self.charger_local().map(|v| { let v = Arc::new(v); *self.vue.write().unwrap() = Some(v.clone()); v }) };
        if cache_dabord { return connue.ok_or_else(|| Erreur::new("absent", "rienEnCache")); }
        for essai in 0.. {
            let l = match self.lieu.tete(connue.as_ref().map(|v| v.revision.as_str())) {
                Ok(l) => l,
                Err(e) if e.genre == "hors_ligne" => return connue.map(|v| Arc::new(Vue { hors_ligne: true, ..(*v).clone() })).ok_or(e),
                Err(e) => return Err(e),
            };
            let Some(l) = l else {
                let v = Arc::new(Vue { date: maintenant(), hors_ligne: false, recul: None, ..(*connue.expect("une révision était connue")).clone() });
                *self.vue.write().unwrap() = Some(v.clone());
                return Ok(v);
            };
            let t = self.lire_tete(&l.octets)?;
            if let Some(vu) = self.vu() {
                if t.numero < vu.numero || (t.numero == vu.numero && empreinte(&json(&t)) != vu.empreinte) {
                    // GitHub met parfois une seconde ou deux à montrer partout ce qui vient d'être écrit.
                    if essai < 2 { std::thread::sleep(std::time::Duration::from_millis(1500)); continue; }
                    let recul = Some((vu.numero, t.numero));
                    return match connue { Some(v) => { let v = Arc::new(Vue { recul, ..(*v).clone() }); *self.vue.write().unwrap() = Some(v.clone()); Ok(v) }, None => Err(Erreur::new("recul", "archiveReculee").de(t.date)) };
                }
            }
            return match self.assembler_vue(t, l.revision, maintenant(), false) {
                Ok(v) => self.retenir(v, &l.octets),
                Err(e) if e.genre == "hors_ligne" => connue.map(|v| Arc::new(Vue { hors_ligne: true, ..(*v).clone() })).ok_or(e),
                Err(e) => Err(e),
            };
        }
        unreachable!()
    }
    /// La personne sait pourquoi l'archive est revenue en arrière, par exemple après avoir remis une copie : repartir de là.
    pub fn accepter_recul(&self) -> Res<Arc<Vue>> {
        *self.vue.write().unwrap() = None;
        let _ = std::fs::remove_file(self.dossier.join("vu.json"));
        self.charger(false)
    }

    /// Une version d'une fiche, en entier.
    pub fn fiche(&self, id: &str, jeton: &str) -> Res<Arc<Fiche>> {
        let nom = nom_fiche(&self.trousseau.read().unwrap(), id, jeton)?;
        if let Some(f) = self.fiches.lock().unwrap().get(&nom) { return Ok(f.clone()); }
        let v = self.objet(&nom, |o| Ok(self.trousseau.read().unwrap().ouvrir(o)?.0))?;
        let f: Fiche = relire(&v)?;
        // Le nom ne prouve rien à lui seul : c'est ce qui est écrit dedans qui compte.
        if f.id != id || f.jeton != jeton { return Err(Erreur::abime()); }
        let f = Arc::new(f);
        let mut m = self.fiches.lock().unwrap();
        if m.len() > 400 { m.clear(); }
        m.insert(nom, f.clone());
        Ok(f)
    }
    /// Un objet, depuis le cache ou le lieu. Le cache garde le chiffré ; un objet abîmé en cache est redemandé.
    fn objet(&self, nom: &str, ouvrir: impl Fn(&[u8]) -> Res<Vec<u8>>) -> Res<Vec<u8>> {
        let cle = format!("objet:{nom}");
        if let Some(v) = self.hote.cache.lire(&cle).and_then(|o| ouvrir(&o).ok()) { return Ok(v); }
        let o = self.lieu.lire(&chemin_objet(nom)).map_err(manque)?;
        let v = ouvrir(&o)?;
        let _ = self.hote.cache.ecrire(&cle, &o);
        Ok(v)
    }
    fn piece_de(&self, id: &str, jeton: &str, nom: &str) -> Res<Piece> {
        self.fiche(id, jeton)?.pieces.iter().find(|p| p.nom == nom).cloned().ok_or_else(|| Erreur::new("introuvable", "introuvable"))
    }
    fn brut(&self, p: &Piece) -> Res<Vec<u8>> {
        let v = self.objet(&p.objet, |o| self.trousseau.read().unwrap().ouvrir_nomme(&p.objet, o))?;
        if p.maille { crate::maille::ouvrir(&v) } else { Ok(v) }
    }
    /// Une image ou un petit fichier.
    pub fn piece(&self, id: &str, jeton: &str, nom: &str) -> Res<Vec<u8>> {
        let p = self.piece_de(id, jeton, nom)?;
        if p.gros.is_some() { return Err(Erreur::new("trop_gros", "plusDe5Mo")); }
        self.brut(&p)
    }
    /// Le SHA-256 d'un fichier joint, relu en entier : de quoi prouver qu'il est identique à l'original.
    pub fn empreinte(&self, id: &str, jeton: &str, nom: &str, suivi: Suivi) -> Res<String> {
        use sha2::Digest;
        let p = self.piece_de(id, jeton, nom)?;
        let Some(g) = &p.gros else { return Ok(crate::etat::empreinte(&self.brut(&p)?)) };
        struct Calcul(sha2::Sha256);
        impl std::io::Write for Calcul { fn write(&mut self, b: &[u8]) -> std::io::Result<usize> { self.0.update(b); Ok(b.len()) } fn flush(&mut self) -> std::io::Result<()> { Ok(()) } }
        let (tmp, mut c) = (self.travail()?, Calcul(sha2::Sha256::new()));
        self.lieu.lire_gros(&p.objet, g.adresse.as_deref(), &tmp.0, suivi)?;
        Cle::new(&g.cle).dechiffrer_flux(std::io::BufReader::new(std::fs::File::open(&tmp.0)?), p.taille, &mut c, |_| true)?;
        Ok(crate::chiffre::hexa(&c.0.finalize()))
    }
    /// Un fichier joint, gros ou petit, écrit en clair dans `vers` à la demande de la personne.
    pub fn enregistrer(&self, id: &str, jeton: &str, nom: &str, vers: &Path, suivi: Suivi) -> Res<()> {
        let p = self.piece_de(id, jeton, nom)?;
        let Some(g) = &p.gros else {
            let v = self.brut(&p)?;
            suivi(v.len() as u64, v.len() as u64);
            return Ok(std::fs::write(vers, v)?);
        };
        let tmp = self.travail()?;
        self.lieu.lire_gros(&p.objet, g.adresse.as_deref(), &tmp.0, suivi)?;
        let mut s = std::io::BufWriter::new(std::fs::File::create(vers)?);
        let r = Cle::new(&g.cle).dechiffrer_flux(std::io::BufReader::new(std::fs::File::open(&tmp.0)?), p.taille, &mut s, |n| suivi(n, p.taille));
        if let Err(e) = r.and_then(|_| Ok(std::io::Write::flush(&mut s)?)) { drop(s); let _ = std::fs::remove_file(vers); return Err(e); }
        Ok(())
    }
    /// Une partie d'un gros fichier, pour lire une vidéo sans tout recevoir.
    pub fn morceau(&self, id: &str, jeton: &str, nom: &str, debut: u64, longueur: u64) -> Res<Vec<u8>> {
        let p = self.piece_de(id, jeton, nom)?;
        match &p.gros {
            None => { let v = self.brut(&p)?; let d = (debut as usize).min(v.len()); Ok(v[d..(d + longueur as usize).min(v.len())].to_vec()) }
            Some(g) => Cle::new(&g.cle).dechiffrer_morceau(std::io::BufReader::with_capacity(1 << 16, Distant { a: self, p: &p, g, position: 0, taille: None }), p.taille, debut, longueur),
        }
    }
    fn travail(&self) -> Res<Temporaire> { std::fs::create_dir_all(&self.hote.travail)?; Ok(Temporaire(self.hote.travail.join(format!("{}.age", hexa(&alea::<8>()))))) }

    // ---- Écrire ----

    /// Prépare une pièce : la chiffre et la dépose, sans que rien ne se voie encore.
    fn preparer(&self, id: &str, base: Option<&Fiche>, v: &PieceVoulue, poses: &mut Vec<String>, suivi: Suivi) -> Res<Piece> {
        if !nom_piece_valide(&v.nom) { return Err(Erreur::new("interdit", "nomFichierRefuse")); }
        let petit = |octets: &[u8], poses: &mut Vec<String>| -> Res<Piece> {
            // Un modèle 3D se range sans ses répétitions. `taille` reste celle du fichier d'origine.
            let maille = if v.nom.to_lowercase().ends_with(".stl") { crate::maille::ranger(octets) } else { None };
            let (taille, octets) = (octets.len() as u64, maille.as_deref().unwrap_or(octets));
            let (nom, o) = { let t = self.trousseau.read().unwrap(); let e = t.derniere(); let nom = e.nom(octets); if base.is_some_and(|b| b.pieces.iter().any(|p| p.objet == nom)) { (nom, None) } else { let o = e.cle.chiffrer(octets)?; (nom, Some(o)) } };
            if let Some(o) = o {
                let c = chemin_objet(&nom);
                if !poses.contains(&c) { self.lieu.poser(&c, &o)?; let _ = self.hote.cache.ecrire(&format!("objet:{nom}"), &o); poses.push(c); }
            }
            Ok(Piece { nom: v.nom.clone(), taille, objet: nom, gros: None, maille: maille.is_some() })
        };
        match &v.source {
            SourcePiece::Garder { nom, jeton } => {
                let f = match jeton { Some(j) => Some(self.fiche(id, j)?), None => None };
                let p = f.as_deref().or(base).and_then(|b| b.pieces.iter().find(|p| &p.nom == nom)).ok_or_else(|| Erreur::new("introuvable", "introuvable"))?;
                Ok(Piece { nom: v.nom.clone(), ..p.clone() })
            }
            SourcePiece::Octets(o) => petit(o, poses),
            SourcePiece::Base64(s) => petit(&debase64(s)?, poses),
            SourcePiece::Fichier(chemin) => {
                let taille = std::fs::metadata(chemin)?.len();
                if taille <= GROS { return petit(&std::fs::read(chemin)?, poses); }
                // Un gros modèle devient souvent un petit fichier une fois rangé.
                if taille <= 64 << 20 && v.nom.to_lowercase().ends_with(".stl") {
                    let o = std::fs::read(chemin)?;
                    if crate::maille::ranger(&o).is_some_and(|m| zstd::bulk::compress(&m, 3).is_ok_and(|z| z.len() as u64 <= GROS)) { return petit(&o, poses); }
                }
                let (cle, nom, tmp) = (base64(&alea::<33>()), hexa(&alea::<20>()), self.travail()?);
                {
                    let mut s = std::io::BufWriter::new(std::fs::File::create(&tmp.0)?);
                    Cle::new(&cle).chiffrer_flux(&mut std::fs::File::open(chemin)?, taille, &mut s, |_| suivi(0, taille))?;
                    std::io::Write::flush(&mut s)?;
                }
                let adresse = self.lieu.poser_gros(&nom, &tmp.0, suivi)?;
                Ok(Piece { nom: v.nom.clone(), taille, objet: nom, gros: Some(Gros { cle, adresse }), maille: false })
            }
        }
    }

    /// Publie des changements, tous ensemble ou aucun. Si quelqu'un a écrit entre-temps, ils sont rejoués sur l'état le plus
    /// récent ; si c'est la même fiche qui a changé, rien n'est écrit et l'erreur « conflit » porte le jeton de l'autre version.
    pub fn publier(&self, changements: Vec<Changement>, suivi: Suivi) -> Res<Arc<Vue>> {
        let _verrou = self.ecriture.lock().unwrap();
        // Préparé une seule fois : une nouvelle tentative ne renvoie ni les images ni les fichiers.
        let mut poses = vec![];
        let mut pretes: Vec<Option<(String, Vec<Piece>)>> = vec![];
        for c in &changements {
            pretes.push(match c {
                Changement::Fiche { id, rayon, base, pieces, .. } => {
                    if !id_valide(id) || !rayon_valide(rayon) { return Err(Erreur::new("interdit", "demandeRefusee")); }
                    let b = match base { Some(j) => Some(self.fiche(id, j)?), None => None };
                    let l = pieces.iter().map(|p| self.preparer(id, b.as_deref(), p, &mut poses, suivi)).collect::<Res<Vec<_>>>()?;
                    Some((jeton(&self.trousseau.read().unwrap()), l))
                }
                Changement::Deplacer { rayon, .. } if !rayon_valide(rayon) => return Err(Erreur::new("interdit", "demandeRefusee")),
                Changement::Remettre { .. } => Some((jeton(&self.trousseau.read().unwrap()), vec![])),
                _ => None,
            });
        }
        self.rejouer(|v| {
            let (mut ops, mut ajouts, mut c) = (vec![], vec![], (*v.contenu).clone());
            let garde = v.garde();
            for (ch, prete) in changements.iter().zip(&pretes) {
                self.traduire(&c, garde, ch, prete.as_ref(), &mut ajouts)?.into_iter().for_each(|op| { c.rejouer(op.clone()); ops.push(op); });
            }
            // Ce qui a passé son temps dans la corbeille en sort.
            let limite = maintenant().saturating_sub(garde.jours * 86_400);
            ops.extend(c.corbeille.values().filter(|r| r.date < limite).map(|r| Op::Oublier { j: r.carte.jeton.clone() }));
            Ok((ops, ajouts))
        }, &poses)
    }

    /// Ce qu'un changement demandé devient dans le journal, avec les objets à écrire.
    fn traduire(&self, c: &Contenu, garde: Garde, ch: &Changement, prete: Option<&(String, Vec<Piece>)>, ajouts: &mut Vec<(String, Vec<u8>)>) -> Res<Vec<Op>> {
        let conflit = |autre: Option<&Carte>| match autre { Some(x) => Erreur::new("conflit", "ficheModifiee").de(&x.jeton), None => Erreur::new("introuvable", "ficheAbsente") };
        let t = maintenant();
        Ok(match ch {
            Changement::Fiche { id, rayon, base, infos, texte, .. } => {
                let (jeton, pieces) = prete.expect("préparée");
                let actuelle = c.fiches.get(id);
                match (base, actuelle) {
                    (None, Some(_)) => return Err(Erreur::new("existe", "ficheExiste").de(id)),
                    (Some(b), a) if a.map(|x| &x.jeton) != Some(b) => return Err(conflit(a)),
                    _ => {}
                }
                let mut avant = vec![];
                if let Some(b) = base {
                    let f = self.fiche(id, b)?;
                    // Une version compte ses jours à partir du moment où elle a été remplacée.
                    let mut remplacee = t;
                    for x in std::iter::once(Version { jeton: f.jeton.clone(), date: f.date, appareil: f.appareil.clone() }).chain(f.avant.iter().cloned()) {
                        if avant.len() >= garde.versions || remplacee + garde.jours * 86_400 < t { break; }
                        remplacee = x.date;
                        avant.push(x);
                    }
                }
                let f = Fiche { id: id.clone(), jeton: jeton.clone(), date: t, appareil: self.appareil.clone(), texte: texte.clone(), pieces: pieces.clone(), avant, infos: infos.clone() };
                self.objet_fiche(&f, ajouts)?;
                vec![Op::Fiche { c: Carte { id: id.clone(), rayon: rayon.clone(), jeton: jeton.clone(), date: t, infos: infos.clone() } }]
            }
            Changement::Deplacer { id, rayon } => {
                let a = c.fiches.get(id).ok_or_else(|| conflit(None))?;
                vec![Op::Fiche { c: Carte { rayon: rayon.clone(), ..a.clone() } }]
            }
            Changement::Retirer { id, base } => {
                let a = c.fiches.get(id).ok_or_else(|| conflit(None))?;
                if base.as_ref().is_some_and(|b| b != &a.jeton) { return Err(conflit(Some(a))); }
                vec![Op::Retirer { id: id.clone(), d: t }]
            }
            Changement::Remettre { jeton, id, rayon } => {
                let r = c.corbeille.get(jeton).ok_or_else(|| Erreur::new("introuvable", "ficheAbsente"))?;
                let voulu = id.as_ref().unwrap_or(&r.carte.id);
                if !id_valide(voulu) || rayon.as_ref().is_some_and(|x| !rayon_valide(x)) { return Err(Erreur::new("interdit", "demandeRefusee")); }
                if c.fiches.contains_key(voulu) { return Err(Erreur::new("existe", "ficheExiste").de(voulu)); }
                let mut carte = r.carte.clone();
                if let Some(x) = rayon { carte.rayon = x.clone(); }
                if voulu != &r.carte.id {
                    // Le nom d'un objet dépend de l'identifiant : la page est réécrite, ses images et ses fichiers sont repris tels quels.
                    let f = self.fiche(&r.carte.id, jeton)?;
                    let (neuf, _) = prete.expect("préparée");
                    self.objet_fiche(&Fiche { id: voulu.clone(), jeton: neuf.clone(), avant: vec![], ..(*f).clone() }, ajouts)?;
                    (carte.id, carte.jeton) = (voulu.clone(), neuf.clone());
                }
                vec![Op::Oublier { j: jeton.clone() }, Op::Fiche { c: carte }]
            }
            Changement::Oublier { jeton } => vec![Op::Oublier { j: jeton.clone() }],
            Changement::Rayon { rayon, valeur } => { if !rayon_valide(rayon) { return Err(Erreur::new("interdit", "demandeRefusee")); } vec![Op::Rayon { r: rayon.clone(), v: valeur.clone() }] }
            Changement::Petit { cle, valeur } => vec![Op::Petit { k: cle.clone(), v: valeur.clone() }],
        })
    }
    fn objet_fiche(&self, f: &Fiche, ajouts: &mut Vec<(String, Vec<u8>)>) -> Res<()> {
        let t = self.trousseau.read().unwrap();
        ajouts.push((chemin_objet(&nom_fiche(&t, &f.id, &f.jeton)?), t.derniere().cle.chiffrer(&json(f))?));
        Ok(())
    }

    /// La boucle de publication : partir du dernier état, écrire, et recommencer si quelqu'un a été plus rapide.
    fn rejouer(&self, faire: impl Fn(&Vue) -> Res<(Vec<Op>, Vec<(String, Vec<u8>)>)>, poses: &[String]) -> Res<Arc<Vue>> {
        for essai in 0..12 {
            patienter(essai);
            let v = self.charger(false)?;
            self.peut_ecrire(&v)?;
            let (ops, ajouts) = faire(&v)?;
            if ops.is_empty() { return Ok(v); }
            if let Some(v) = self.pousser(&v, Some(&v.revision), ops, &v.appareils, ajouts, vec![], poses.to_vec(), false)? { return Ok(v); }
        }
        Err(Erreur::new("conflit", "tropDeMonde"))
    }
    fn peut_ecrire(&self, v: &Vue) -> Res<()> {
        if self.identite.is_none() { return Err(Erreur::new("interdit", "lectureSeule")); }
        if v.hors_ligne { return Err(Erreur::new("hors_ligne", "injoignable")); }
        if let Some((_, recu)) = v.recul { return Err(Erreur::new("recul", "archiveReculee").de(recu)); }
        Ok(())
    }

    /// Écrit la tête suivante. `None` si quelqu'un a publié entre-temps. `tout` : réécrire aussi les catalogues, avec la dernière clé.
    #[allow(clippy::too_many_arguments)]
    fn pousser(&self, v: &Vue, base: Option<&str>, ops: Vec<Op>, appareils: &[Appareil], mut ajouts: Vec<(String, Vec<u8>)>, retraits: Vec<String>, poses: Vec<String>, tout: bool) -> Res<Option<Arc<Vue>>> {
        let _seul = self.mise_en_place.lock().unwrap();
        let trousseau = self.trousseau.read().unwrap().clone();
        let e = trousseau.derniere();
        let mut objets = vec![];
        let mut objet = |clair: Vec<u8>| -> Res<String> {
            let nom = e.nom(&clair);
            // Déjà là, sous le même nom : un catalogue qui n'a pas changé n'est pas renvoyé.
            if v.tete.objets().all(|n| n != &nom) { objets.push((nom.clone(), e.cle.chiffrer(&clair)?)); }
            Ok(nom)
        };
        let mut contenu = v.contenu.clone();
        if !ops.is_empty() { let c = Arc::make_mut(&mut contenu); for op in &ops { c.rejouer(op.clone()); } }
        let mut t = Tete { numero: v.tete.numero + 1, date: maintenant(), appareil: self.appareil.clone(), ..v.tete.clone() };
        let en_masse = ops.len() > JOURNAL * 4;
        t.journal.extend(ops);
        if !en_masse { while t.journal.len() > JOURNAL { let l: Vec<Op> = t.journal.drain(..JOURNAL).collect(); t.segments.push(objet(json(&l))?); } }
        if en_masse || tout || t.segments.len() > SEGMENTS {
            t.catalogues = contenu.grands_rayons().into_iter().map(|r| Ok((r.to_string(), objet(json(&contenu.du_rayon(r)))?))).collect::<Res<_>>()?;
            t.divers = Some(objet(json(&contenu.divers()))?);
            t.segments.clear();
            t.journal.clear();
        }
        t.appareils = objet(json(&appareils))?;
        let tete = e.cle.chiffrer(&json(&t))?;
        // Les fiches écrites ici seront sans doute relues bientôt.
        for (c, o) in &ajouts { if let Some(n) = c.strip_prefix("objets/").and_then(|n| n.strip_suffix(".age")) { let _ = self.hote.cache.ecrire(&format!("objet:{}", n.replace('/', "")), o); } }
        ajouts.extend(objets.iter().map(|(n, o)| (chemin_objet(n), o.clone())));
        match self.lieu.publier(base, &poses, &ajouts, &retraits, &tete)? {
            Publie::Depasse => Ok(None),
            Publie::Fait(revision) => {
                for (n, o) in &objets { self.ranger(&self.local(n), o)?; }
                self.retenir(Vue { tete: t, revision, contenu, appareils: appareils.to_vec(), date: maintenant(), hors_ligne: false, recul: None }, &tete).map(Some)
            }
        }
    }

    // ---- Appareils et clés ----

    /// Le trousseau, enfermé une fois pour chaque appareil.
    fn enveloppes(&self, l: &[Appareil]) -> Res<Vec<(String, Vec<u8>)>> {
        let t = self.trousseau.read().unwrap().ecrire();
        l.iter().map(|a| Ok((chemin_cle(&a.id), enfermer(&a.cle, &t)?))).collect()
    }
    /// Change la liste des appareils. `nouvelle_cle` : ce qui sera écrit ensuite ne s'ouvrira plus avec l'ancienne.
    fn changer_appareils(&self, changer: impl Fn(&mut Vec<Appareil>) -> Res<()>, nouvelle_cle: bool, plus: Vec<(String, Vec<u8>)>, retraits: Vec<String>) -> Res<Arc<Vue>> {
        let _verrou = self.ecriture.lock().unwrap();
        for essai in 0..12 {
            patienter(essai);
            let v = self.charger(false)?;
            self.peut_ecrire(&v)?;
            let mut l = v.appareils.clone();
            changer(&mut l)?;
            let ancien = self.trousseau.read().unwrap().clone();
            // La nouvelle clé part dans une enveloppe pour chacun, cet appareil compris : si l'app s'arrête juste après
            // la publication, il la retrouvera là.
            if nouvelle_cle { self.trousseau.write().unwrap().nouvelle_epoque(); }
            let mut retraits = retraits.clone();
            retraits.extend(v.appareils.iter().filter(|a| !l.iter().any(|b| b.id == a.id)).map(|a| chemin_cle(&a.id)));
            // Sans nouvelle clé, seuls les nouveaux venus ont besoin d'une enveloppe.
            let a_ecrire: Vec<Appareil> = l.iter().filter(|a| nouvelle_cle || !v.appareils.contains(a)).cloned().collect();
            let mut ajouts = self.enveloppes(&a_ecrire)?;
            ajouts.extend(plus.clone());
            match self.pousser(&v, Some(&v.revision), vec![], &l, ajouts, retraits, vec![], nouvelle_cle) {
                Ok(Some(v)) => { self.garder_cles()?; return Ok(v); }
                r => { *self.trousseau.write().unwrap() = ancien; r?; }
            }
        }
        Err(Erreur::new("conflit", "tropDeMonde"))
    }
    /// L'appareil retiré ne lira plus rien de ce qui sera écrit. Ce qu'il a déjà pu lire reste à sa portée : voir `rechiffrer`.
    pub fn retirer_appareil(&self, id: &str) -> Res<Arc<Vue>> {
        if id == self.appareil || id == "secours" { return Err(Erreur::new("interdit", "demandeRefusee")); }
        self.changer_appareils(|l| { let n = l.len(); l.retain(|a| a.id != id); if l.len() == n { Err(Erreur::new("introuvable", "introuvable")) } else { Ok(()) } }, true, vec![], vec![])
    }
    pub fn renommer_appareil(&self, id: &str, nom: &str) -> Res<Arc<Vue>> {
        self.changer_appareils(|l| { l.iter_mut().find(|a| a.id == id && !a.secours).ok_or_else(|| Erreur::new("introuvable", "introuvable"))?.nom = nom_appareil(nom); Ok(()) }, false, vec![], vec![])
    }
    /// Une nouvelle phrase de secours, si l'ancienne a pu être vue. L'ancienne n'ouvrira pas ce qui sera écrit ensuite.
    pub fn changer_phrase(&self, c: Creation) -> Res<Arc<Vue>> {
        let paquet = phrase::cle(&c.phrase).chiffrer_texte(&format!("# Babel 2 : cle de la phrase de secours. Elle ouvre cles/secours.age.\n{}\n", c.secours.ecrire()))?;
        let cle = c.secours.publique();
        self.changer_appareils(|l| { let a = l.iter_mut().find(|a| a.secours).ok_or_else(Erreur::abime)?; (a.cle, a.ajoute) = (cle.clone(), maintenant()); Ok(()) }, true, vec![("cles/phrase.age".into(), paquet)], vec![])
    }

    // ---- Entretien ----

    /// Toutes les fiches de l'archive : en rayon, versions gardées et corbeille comprises.
    fn toutes(&self, v: &Vue) -> Res<Vec<Arc<Fiche>>> {
        let l: Vec<&Carte> = v.contenu.fiches.values().chain(v.contenu.corbeille.values().map(|r| &r.carte)).collect();
        let tetes = en_parallele(&l, |c| self.fiche(&c.id, &c.jeton))?;
        let anciennes: Vec<(String, String)> = tetes.iter().flat_map(|f| f.avant.iter().map(|x| (f.id.clone(), x.jeton.clone()))).collect();
        // Une version trop ancienne a pu être effacée : elle ne compte plus.
        let plus = en_parallele(&anciennes, |(id, j)| match self.fiche(id, j) { Ok(f) => Ok(Some(f)), Err(e) if e.code == "objetManquant" => Ok(None), Err(e) => Err(e) })?;
        Ok(tetes.into_iter().chain(plus.into_iter().flatten()).collect())
    }
    /// Le nom de chaque objet dont l'archive a besoin.
    pub fn utiles(&self, v: &Vue) -> Res<HashSet<String>> {
        let mut s: HashSet<String> = v.tete.objets().cloned().collect();
        let t = self.trousseau.read().unwrap().clone();
        for f in self.toutes(v)? { s.insert(nom_fiche(&t, &f.id, &f.jeton)?); s.extend(f.pieces.iter().map(|p| p.objet.clone())); }
        Ok(s)
    }
    /// Efface pour de bon ce que plus rien n'utilise. Rend les octets libérés.
    pub fn menage(&self) -> Res<Option<u64>> {
        let _verrou = self.ecriture.lock().unwrap();
        let v = self.charger(false)?;
        self.peut_ecrire(&v)?;
        let u = self.utiles(&v)?;
        self.lieu.menage(&|n| u.contains(n))
    }
    /// Copie l'archive telle quelle, chiffrée, dans un autre lieu, puis relit tout ce qui a été écrit.
    pub fn copier_vers(&self, vers: &dyn Lieu, suivi: Suivi) -> Res<u64> {
        let v = self.charger(false)?;
        let toutes = self.toutes(&v)?;
        let gros: HashMap<String, Piece> = toutes.iter().flat_map(|f| f.pieces.iter().filter(|p| p.gros.is_some()).map(|p| (p.objet.clone(), p.clone()))).collect();
        let mut noms: Vec<String> = self.utiles(&v)?.into_iter().collect();
        noms.sort();
        let (total, fait) = (noms.len() as u64, AtomicUsize::new(0));
        let muet: Suivi = &|_, _| true;
        en_parallele(&noms, |n| {
            if let Some(p) = gros.get(n) {
                let g = p.gros.as_ref().expect("gros");
                let (tmp, retour) = (self.travail()?, self.travail()?);
                self.lieu.lire_gros(n, g.adresse.as_deref(), &tmp.0, muet)?;
                vers.poser_gros(n, &tmp.0, muet)?;
                vers.lire_gros(n, None, &retour.0, muet)?;
                Cle::new(&g.cle).dechiffrer_flux(std::io::BufReader::new(std::fs::File::open(&retour.0)?), p.taille, &mut std::io::sink(), |_| true)?;
            } else {
                let c = chemin_objet(n);
                let o = self.hote.cache.lire(&format!("objet:{n}")).filter(|o| self.trousseau.read().unwrap().ouvrir(o).is_ok()).map(Ok).unwrap_or_else(|| self.lieu.lire(&c)).map_err(manque)?;
                vers.poser(&c, &o)?;
                self.trousseau.read().unwrap().ouvrir(&vers.lire(&c)?)?;
            }
            if suivi(fait.fetch_add(1, Ordering::Relaxed) as u64 + 1, total) { Ok(()) } else { Err(Erreur::new("annule", "envoiAnnule")) }
        })?;
        let mut ajouts = vec![];
        for c in v.appareils.iter().map(|a| chemin_cle(&a.id)).chain(["cles/phrase.age".into(), "catalogue.json".into(), "README.md".into()]) { ajouts.push((c.clone(), self.lieu.lire(&c)?)); }
        let tete = std::fs::read(self.dossier.join(TETE))?;
        let base = match vers.tete(None) { Ok(l) => l.map(|l| l.revision), Err(e) if e.code == "archiveAbsente" || e.code == "lieuInjoignable" => None, Err(e) => return Err(e) };
        match vers.publier(base.as_deref(), &[], &ajouts, &[], &tete)? { Publie::Fait(_) => Ok(total), Publie::Depasse => Err(Erreur::new("conflit", "tropDeMonde")) }
    }
    /// Réécrit tout avec la dernière clé : fiches, versions, corbeille, images et gros fichiers. Long, et seulement sur demande,
    /// après avoir retiré un appareil perdu. Le ménage efface ensuite les objets d'avant.
    pub fn rechiffrer(&self, suivi: Suivi) -> Res<Arc<Vue>> {
        let _verrou = self.ecriture.lock().unwrap();
        let v = self.charger(false)?;
        self.peut_ecrire(&v)?;
        let toutes = self.toutes(&v)?;
        // Le même contenu garde le même nouvel objet, et chaque version son nouveau jeton.
        let t = self.trousseau.read().unwrap().clone();
        let jetons: HashMap<(String, String), String> = toutes.iter().map(|f| ((f.id.clone(), f.jeton.clone()), jeton(&t))).collect();
        let pieces: BTreeMap<String, Piece> = toutes.iter().flat_map(|f| f.pieces.iter().map(|p| (p.objet.clone(), p.clone()))).collect();
        let (pieces, fait) = (pieces.into_values().collect::<Vec<_>>(), AtomicUsize::new(0));
        let total = pieces.len() as u64 + 1;
        let refaites = en_parallele(&pieces, |p| {
            let neuve = match &p.gros {
                None => {
                    let clair = self.objet(&p.objet, |o| t.ouvrir_nomme(&p.objet, o))?;
                    let (nom, e) = (t.derniere().nom(&clair), t.derniere());
                    if nom != p.objet { self.lieu.poser(&chemin_objet(&nom), &e.cle.chiffrer(&clair)?)?; }
                    Piece { objet: nom, ..p.clone() }
                }
                Some(g) => {
                    let (recu, envoi) = (self.travail()?, self.travail()?);
                    let muet: Suivi = &|_, _| true;
                    self.lieu.lire_gros(&p.objet, g.adresse.as_deref(), &recu.0, muet)?;
                    let (cle, nom) = (base64(&alea::<33>()), hexa(&alea::<20>()));
                    {
                        let mut s = std::io::BufWriter::new(std::fs::File::create(&envoi.0)?);
                        Cle::new(&g.cle).rechiffrer_flux(&Cle::new(&cle), std::io::BufReader::new(std::fs::File::open(&recu.0)?), p.taille, &mut s)?;
                        std::io::Write::flush(&mut s)?;
                    }
                    let adresse = self.lieu.poser_gros(&nom, &envoi.0, muet)?;
                    Piece { objet: nom, gros: Some(Gros { cle, adresse }), ..p.clone() }
                }
            };
            if suivi(fait.fetch_add(1, Ordering::Relaxed) as u64 + 1, total) { Ok((p.objet.clone(), neuve)) } else { Err(Erreur::new("annule", "envoiAnnule")) }
        })?;
        let poses: Vec<String> = refaites.iter().filter(|(a, n)| n.gros.is_none() && &n.objet != a).map(|(_, n)| chemin_objet(&n.objet)).collect::<HashSet<_>>().into_iter().collect();
        let refaites: HashMap<String, Piece> = refaites.into_iter().collect();
        let mut ajouts = vec![];
        for f in &toutes {
            let mut n = (**f).clone();
            n.jeton = jetons[&(f.id.clone(), f.jeton.clone())].clone();
            n.avant = f.avant.iter().filter_map(|x| Some(Version { jeton: jetons.get(&(f.id.clone(), x.jeton.clone()))?.clone(), ..x.clone() })).collect();
            for p in &mut n.pieces { let r = &refaites[&p.objet]; (p.objet, p.gros) = (r.objet.clone(), r.gros.clone()); }
            self.objet_fiche(&n, &mut ajouts)?;
        }
        let neuve = |c: &Carte| Carte { jeton: jetons[&(c.id.clone(), c.jeton.clone())].clone(), ..c.clone() };
        // La corbeille d'abord : une fiche en rayon qui a repris le même nom reprend ensuite sa place.
        let mut ops: Vec<Op> = v.contenu.corbeille.values().flat_map(|r| [Op::Oublier { j: r.carte.jeton.clone() }, Op::Fiche { c: neuve(&r.carte) }, Op::Retirer { id: r.carte.id.clone(), d: r.date }]).collect();
        ops.extend(v.contenu.fiches.values().map(|c| Op::Fiche { c: neuve(c) }));
        let v = self.pousser(&v, Some(&v.revision), ops, &v.appareils, ajouts, vec![], poses, true)?.ok_or_else(|| Erreur::new("conflit", "tropDeMonde"))?;
        suivi(total, total);
        Ok(v)
    }
    /// Abandonne l'historique du lieu. L'appelant a déjà fait, avec `copier_vers`, une copie vérifiée, et demandé confirmation.
    pub fn alleger(&self) -> Res<Arc<Vue>> {
        let _verrou = self.ecriture.lock().unwrap();
        let v = self.charger(false)?;
        self.peut_ecrire(&v)?;
        let u = self.utiles(&v)?;
        match self.lieu.alleger(&v.revision, &|n| u.contains(n))? {
            Publie::Fait(revision) => { let o = std::fs::read(self.dossier.join(TETE))?; self.retenir(Vue { revision, ..(*v).clone() }, &o) }
            Publie::Depasse => Err(Erreur::new("conflit", "tropDeMonde")),
        }
    }
    /// Relit tout : chaque fiche, chaque image, chaque petit fichier. Rend les noms de fiches dont quelque chose manque ou est abîmé.
    pub fn verifier(&self, suivi: Suivi) -> Res<Vec<(String, Erreur)>> {
        let v = self.charger(false)?;
        let l: Vec<&Carte> = v.contenu.fiches.values().collect();
        let fait = AtomicUsize::new(0);
        let r = en_parallele(&l, |c| {
            let essai = self.fiche(&c.id, &c.jeton).and_then(|f| f.pieces.iter().filter(|p| p.gros.is_none()).try_for_each(|p| self.brut(p).map(|_| ())));
            if !suivi(fait.fetch_add(1, Ordering::Relaxed) as u64 + 1, l.len() as u64) { return Err(Erreur::new("annule", "envoiAnnule")); }
            match essai { Err(e) if e.genre == "hors_ligne" => Err(e), Err(e) => Ok(Some((c.id.clone(), e))), Ok(()) => Ok(None) }
        })?;
        Ok(r.into_iter().flatten().collect())
    }
}

/// Un objet annoncé par l'archive mais absent du lieu : ce n'est pas une adresse fausse, c'est une perte.
fn manque(e: Erreur) -> Erreur { if e.genre == "introuvable" { Erreur::new("introuvable", "objetManquant") } else { e } }

/// Une attente au hasard, de plus en plus longue : deux appareils qui se gênent finissent par se décaler.
fn patienter(essai: u32) {
    if essai == 0 { return; }
    let hasard = u16::from_le_bytes(alea::<2>()) as u64;
    std::thread::sleep(std::time::Duration::from_millis(hasard % (60 << essai.min(5)) + 10));
}

struct Temporaire(PathBuf);
impl Drop for Temporaire { fn drop(&mut self) { let _ = std::fs::remove_file(&self.0); } }

pub fn debase64(s: &str) -> Res<Vec<u8>> {
    let (mut v, mut n, mut bits) = (Vec::with_capacity(s.len() / 4 * 3), 0u32, 0);
    for c in s.bytes().filter(|c| !c.is_ascii_whitespace() && *c != b'=') {
        let x = match c { b'A'..=b'Z' => c - b'A', b'a'..=b'z' => c - b'a' + 26, b'0'..=b'9' => c - b'0' + 52, b'+' | b'-' => 62, b'/' | b'_' => 63, _ => return Err(Erreur::new("interdit", "demandeRefusee")) };
        n = n << 6 | x as u32;
        bits += 6;
        if bits >= 8 { bits -= 8; v.push((n >> bits) as u8); }
    }
    Ok(v)
}

/// Un gros fichier resté dans son lieu, lu par morceaux de 256 Ko à la demande.
struct Distant<'a> { a: &'a Archive, p: &'a Piece, g: &'a Gros, position: u64, taille: Option<u64> }
impl std::io::Read for Distant<'_> {
    fn read(&mut self, t: &mut [u8]) -> std::io::Result<usize> {
        if t.is_empty() || self.taille.is_some_and(|n| self.position >= n) { return Ok(0); }
        let v = self.a.lieu.morceau_gros(&self.p.objet, self.g.adresse.as_deref(), self.position, self.position + t.len() as u64 - 1).map_err(|e| std::io::Error::other(e.code))?;
        let n = v.len().min(t.len());
        t[..n].copy_from_slice(&v[..n]);
        self.position += n as u64;
        Ok(n)
    }
}
impl std::io::Seek for Distant<'_> {
    fn seek(&mut self, ou: std::io::SeekFrom) -> std::io::Result<u64> {
        self.position = match ou {
            std::io::SeekFrom::Start(n) => n,
            std::io::SeekFrom::Current(n) => self.position.checked_add_signed(n).ok_or(std::io::ErrorKind::InvalidInput)?,
            std::io::SeekFrom::End(_) => return Err(std::io::ErrorKind::Unsupported.into()),
        };
        Ok(self.position)
    }
}

// ---- Ajouter un appareil ----

/// Le code d'ajout : 80 bits, valable cinq minutes, et inutile ensuite. Il ne donne pas l'accès : il prouve que la demande
/// vient bien de l'appareil qu'on a sous les yeux. L'accès n'est donné qu'après un accord sur l'appareil déjà connecté.
pub struct Jumelage { pub code: String, pub fin: u64, demande: Mutex<Option<Demandeur>> }
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Demandeur { pub id: String, pub nom: String, pub cle: String }
const ALPHABET: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
fn lire_code(c: &str) -> Res<String> {
    let c: String = c.to_uppercase().chars().filter(|c| c.is_ascii_alphanumeric()).map(|c| match c { 'O' => '0', 'I' | 'L' => '1', c => c }).collect();
    if c.len() == 16 && c.bytes().all(|x| ALPHABET.contains(&x)) { Ok(c) } else { Err(Erreur::new("saisie", "codeFaux")) }
}
fn chemin_demande(code: &str) -> String { format!("jumelage/{}.age", hexa(&mac(code.as_bytes(), &[b"babel/2/jumelage"])[..8])) }
/// Quatre chiffres montrés sur les deux appareils, qui doivent être les mêmes.
pub fn verification(code: &str, d: &Demandeur) -> String { let m = mac(code.as_bytes(), &[d.id.as_bytes(), b"\0", d.cle.as_bytes()]); format!("{:04}", u32::from_le_bytes([m[0], m[1], m[2], m[3]]) % 10_000) }

impl Jumelage {
    pub fn creer() -> Self { Self { code: alea::<16>().iter().map(|x| ALPHABET[(x % 32) as usize] as char).collect(), fin: maintenant() + 300, demande: Mutex::new(None) } }
}
impl Archive {
    /// Sur l'appareil déjà connecté : la demande est-elle arrivée ? Rend le nom de l'appareil et les quatre chiffres.
    pub fn jumelage_attendre(&self, j: &Jumelage) -> Res<Option<(String, String)>> {
        if maintenant() > j.fin { return Err(Erreur::new("annule", "codeExpire")); }
        let o = match self.lieu.lire(&chemin_demande(&j.code)) { Ok(o) => o, Err(e) if e.genre == "introuvable" => return Ok(None), Err(e) => return Err(e) };
        let d: Demandeur = relire(&Cle::new(&j.code).dechiffrer(&o)?)?;
        if !id_valide(&d.id) || d.id == "secours" || d.id == "phrase" { return Err(Erreur::abime()); }
        // La première demande reçue est la seule regardée : la remplacer ensuite ne sert à rien.
        let mut g = j.demande.lock().unwrap();
        let d = g.get_or_insert(d);
        Ok(Some((nom_appareil(&d.nom), verification(&j.code, d))))
    }
    /// La personne a comparé les chiffres et dit oui.
    pub fn jumelage_accepter(&self, j: &Jumelage) -> Res<Arc<Vue>> {
        let d = j.demande.lock().unwrap().clone().ok_or_else(|| Erreur::new("annule", "codeExpire"))?;
        if maintenant() > j.fin + 60 { return Err(Erreur::new("annule", "codeExpire")); }
        let neuf = Appareil { id: d.id, nom: nom_appareil(&d.nom), cle: d.cle, ajoute: maintenant(), secours: false };
        self.changer_appareils(|l| { if l.iter().any(|a| a.id == neuf.id) { return Err(Erreur::new("existe", "demandeRefusee")); } l.push(neuf.clone()); Ok(()) }, false, vec![], vec![chemin_demande(&j.code)])
    }
}
/// Sur le nouvel appareil.
pub struct Demande { identite: Identite, moi: Demandeur, archive: String, pub verification: String }
impl Demande {
    pub fn envoyer(lieu: &dyn Lieu, code: &str, nom: &str) -> Res<Self> {
        let code = lire_code(code)?;
        let archive = reconnaitre(lieu)?.ok_or_else(|| Erreur::new("introuvable", "archiveAbsente"))?;
        let identite = Identite::creer();
        let moi = Demandeur { id: hexa(&alea::<4>()), nom: nom_appareil(nom), cle: identite.publique() };
        lieu.deposer(&chemin_demande(&code), &Cle::new(&code).chiffrer(&json(&moi))?)?;
        Ok(Self { verification: verification(&code, &moi), identite, moi, archive })
    }
    /// `None` tant que l'autre appareil n'a pas accepté.
    pub fn finir(&self, lieu: Box<dyn Lieu>, hote: Hote) -> Res<Option<Archive>> {
        let o = match lieu.lire(&chemin_cle(&self.moi.id)) { Ok(o) => o, Err(e) if e.genre == "introuvable" => return Ok(None), Err(e) => return Err(e) };
        let t = Trousseau::lire(&self.identite.ouvrir(&o)?)?;
        if t.archive != self.archive { return Err(Erreur::abime()); }
        let a = Archive::assembler(lieu, hote, t, self.moi.id.clone(), Some(Identite::lire(&self.identite.ecrire())?));
        a.charger(false)?;
        a.garder_cles()?;
        Ok(Some(a))
    }
}
