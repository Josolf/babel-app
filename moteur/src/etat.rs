//! Ce que contient l'archive : un catalogue par grand rayon, et un journal des changements faits depuis.
use crate::chiffre::hexa;
use crate::erreur::{Erreur, Res};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{BTreeMap, BTreeSet};

/// Changements gardés dans la tête elle-même, avant d'en faire un segment.
pub const JOURNAL: usize = 16;
/// Segments avant de fondre le journal dans les catalogues : environ 200 changements.
pub const SEGMENTS: usize = 12;

/// Une fiche dans le catalogue : de quoi l'afficher et la chercher, sans son texte.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Carte {
    pub id: String,
    /// Son rayon, sous-rayons compris : « jeux/mods/minecraft ».
    pub rayon: String,
    /// Désigne une version précise de la fiche. Il change à chaque modification.
    pub jeton: String,
    pub date: u64,
    /// Titre, résumé, étiquettes... Le moteur les garde sans les lire.
    pub infos: Map<String, Value>,
}

/// Une fiche supprimée, gardée quelque temps.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Retiree { pub carte: Carte, pub date: u64 }

/// Un changement, tel qu'il est écrit dans le journal. Rejoué dans l'ordre, il redonne le même état partout.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(tag = "o", rename_all = "lowercase")]
pub enum Op {
    /// La fiche est, désormais, celle-ci.
    Fiche { c: Carte },
    /// Vers la corbeille.
    Retirer { id: String, d: u64 },
    /// Hors de la corbeille, pour de bon ou parce qu'elle a été remise. Désignée par son jeton : son nom a pu être repris.
    Oublier { j: String },
    /// Nom et description d'un rayon ajouté. `null` : l'oublier.
    Rayon { r: String, v: Option<Value> },
    /// Une petite donnée partagée entre les appareils : case cochée, favori, réglage. `null` : l'oublier.
    Petit { k: String, v: Option<Value> },
}

/// Le contenu de l'archive, une fois le journal rejoué.
#[derive(Default, Clone, Debug, PartialEq)]
pub struct Contenu {
    pub fiches: BTreeMap<String, Carte>,
    pub corbeille: BTreeMap<String, Retiree>,
    pub rayons: BTreeMap<String, Value>,
    pub petits: BTreeMap<String, Value>,
}

/// Tout ce qui n'est pas une fiche en rayon, dans un objet à part.
#[derive(Serialize, Deserialize, Default)]
pub struct Divers { pub corbeille: Vec<Retiree>, pub rayons: BTreeMap<String, Value>, pub petits: BTreeMap<String, Value> }

impl Contenu {
    pub fn rejouer(&mut self, op: Op) {
        match op {
            Op::Fiche { c } => { self.fiches.insert(c.id.clone(), c); }
            Op::Retirer { id, d } => if let Some(carte) = self.fiches.remove(&id) { self.corbeille.insert(carte.jeton.clone(), Retiree { carte, date: d }); },
            Op::Oublier { j } => { self.corbeille.remove(&j); }
            Op::Rayon { r, v } => poser(&mut self.rayons, r, v),
            Op::Petit { k, v } => poser(&mut self.petits, k, v),
        }
    }
    pub fn divers(&self) -> Divers { Divers { corbeille: self.corbeille.values().cloned().collect(), rayons: self.rayons.clone(), petits: self.petits.clone() } }
    pub fn grands_rayons(&self) -> BTreeSet<&str> { self.fiches.values().map(|c| grand(&c.rayon)).collect() }
    pub fn du_rayon(&self, grand_rayon: &str) -> Table { Table::nouvelle(self.fiches.values().filter(|c| grand(&c.rayon) == grand_rayon)) }
}

/// Le catalogue d'un grand rayon, rangé par colonnes : toutes les adresses, puis tous les titres... Ce qui se ressemble est
/// côte à côte et se compresse mieux. La ligne n de chaque colonne décrit la fiche n.
#[derive(Serialize, Deserialize, Default)]
pub struct Table {
    /// L'adresse, ou seulement sa fin si elle commence comme le titre : `` pour `velo`, `-2` pour `velo-2`.
    id: Vec<String>,
    rayon: Vec<String>,
    jeton: Vec<String>,
    date: Vec<u64>,
    /// Une colonne par information. `null` : la fiche n'a pas cette information.
    infos: BTreeMap<String, Vec<Value>>,
}
impl Table {
    fn nouvelle<'a>(cartes: impl Iterator<Item = &'a Carte>) -> Self {
        let mut t = Table::default();
        for (n, c) in cartes.enumerate() {
            let debut = adresse_du_titre(&c.infos);
            t.id.push(match c.id.strip_prefix(&debut) { Some(fin) if !debut.is_empty() && (fin.is_empty() || fin.starts_with('-')) => fin.into(), _ => c.id.clone() });
            t.rayon.push(c.rayon.clone());
            t.jeton.push(c.jeton.clone());
            t.date.push(c.date);
            for (k, v) in &c.infos {
                let colonne = t.infos.entry(k.clone()).or_default();
                colonne.resize(n, Value::Null);
                colonne.push(v.clone());
            }
        }
        for colonne in t.infos.values_mut() { colonne.resize(t.id.len(), Value::Null); }
        t
    }
    pub fn cartes(self) -> Res<Vec<Carte>> {
        let n = self.id.len();
        if self.rayon.len() != n || self.jeton.len() != n || self.date.len() != n || self.infos.values().any(|c| c.len() != n) { return Err(Erreur::abime()); }
        let mut infos: Vec<Map<String, Value>> = vec![Map::new(); n];
        for (k, colonne) in self.infos { for (i, v) in colonne.into_iter().enumerate() { if !v.is_null() { infos[i].insert(k.clone(), v); } } }
        // Une adresse entière n'est jamais vide et ne commence jamais par un tiret.
        let id = self.id.into_iter().zip(&infos).map(|(id, i)| if id.is_empty() || id.starts_with('-') { adresse_du_titre(i) + &id } else { id }).collect::<Vec<_>>();
        if id.iter().any(|x| !id_valide(x)) { return Err(Erreur::abime()); }
        Ok(id.into_iter().zip(self.rayon).zip(self.jeton).zip(self.date).zip(infos).map(|((((id, rayon), jeton), date), infos)| Carte { id, rayon, jeton, date, infos }).collect())
    }
}
fn adresse_du_titre(infos: &Map<String, Value>) -> String { infos.get("titre").and_then(Value::as_str).map(adresse).unwrap_or_default() }
/// L'adresse tirée d'un titre. Cette règle fait partie du format : la changer rendrait des catalogues illisibles.
pub fn adresse(titre: &str) -> String {
    let mut s = String::new();
    for c in titre.chars().flat_map(char::to_lowercase) {
        let c = match c {
            'a'..='z' | '0'..='9' => c,
            'à' | 'â' | 'ä' | 'á' | 'ã' => 'a', 'ç' => 'c', 'é' | 'è' | 'ê' | 'ë' => 'e', 'î' | 'ï' | 'í' => 'i', 'ñ' => 'n',
            'ô' | 'ö' | 'ó' | 'õ' => 'o', 'ù' | 'û' | 'ü' | 'ú' => 'u', 'ÿ' => 'y',
            'œ' => { s.push('o'); 'e' }
            'æ' => { s.push('a'); 'e' }
            _ => '-',
        };
        if c != '-' || !(s.is_empty() || s.ends_with('-')) { s.push(c); }
    }
    s.truncate(60);
    s.trim_end_matches('-').into()
}
fn poser(m: &mut BTreeMap<String, Value>, cle: String, v: Option<Value>) { match v { Some(v) => { m.insert(cle, v); } None => { m.remove(&cle); } } }
pub fn grand(rayon: &str) -> &str { rayon.split('/').next().unwrap_or(rayon) }

/// Le point d'entrée de l'archive : tout le reste se trouve à partir d'elle. Un seul fichier, remplacé d'un coup.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Tete {
    /// Version du format. Une app plus ancienne s'arrête là et demande sa mise à jour.
    pub version: u32,
    pub archive: String,
    /// Augmente de un à chaque publication : un retour en arrière se voit.
    pub numero: u64,
    pub date: u64,
    /// L'appareil qui a publié.
    pub appareil: String,
    /// Grand rayon -> nom de son catalogue.
    pub catalogues: BTreeMap<String, String>,
    pub divers: Option<String>,
    /// La liste des appareils, avec leur clé publique.
    pub appareils: String,
    /// Le journal, du plus ancien au plus récent : des objets de 16 changements, puis les derniers, ici même.
    pub segments: Vec<String>,
    pub journal: Vec<Op>,
}
pub const VERSION: u32 = 2;

impl Tete {
    pub fn lire(clair: &[u8], archive: &str) -> Res<Self> {
        let v: Value = serde_json::from_slice(clair).map_err(|_| Erreur::abime())?;
        if v["version"].as_u64().is_some_and(|n| n > VERSION as u64) { return Err(Erreur::new("version", "archivePlusRecente")); }
        let t: Self = serde_json::from_value(v).map_err(|_| Erreur::abime())?;
        if t.archive != archive { return Err(Erreur::abime()); }
        Ok(t)
    }
    /// Les objets qu'il faut pour connaître l'état : à garder sur l'appareil.
    pub fn objets(&self) -> impl Iterator<Item = &String> { self.catalogues.values().chain(&self.divers).chain([&self.appareils]).chain(&self.segments) }
}

/// Une fiche en entier : son objet. Le nom de l'objet se déduit de `id` et `jeton`, qui sont aussi à l'intérieur pour le vérifier.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Fiche {
    pub id: String,
    pub jeton: String,
    pub date: u64,
    pub appareil: String,
    /// La page, telle qu'écrite : en-tête et guide.
    pub texte: String,
    #[serde(default)]
    pub pieces: Vec<Piece>,
    /// Les versions précédentes, de la plus récente à la plus ancienne.
    #[serde(default)]
    pub avant: Vec<Version>,
    /// La carte de cette version : de quoi la remettre en place telle quelle.
    pub infos: Map<String, Value>,
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Version { pub jeton: String, pub date: u64, pub appareil: String }

/// Une image ou un fichier joint.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Piece {
    /// « images/01-accueil.webp » ou « fichiers/outil.zip ».
    pub nom: String,
    pub taille: u64,
    pub objet: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gros: Option<Gros>,
    /// Un modèle 3D rangé en maille compacte : à retraduire en STL.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub maille: bool,
}
/// Un gros fichier a sa propre clé : un morceau se vérifie seul, et deux fichiers ne peuvent pas être échangés.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Gros { pub cle: String, #[serde(default, skip_serializing_if = "Option::is_none")] pub adresse: Option<String> }

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Appareil {
    pub id: String,
    pub nom: String,
    pub cle: String,
    pub ajoute: u64,
    /// La phrase de secours a aussi une clé, sous l'identifiant « secours ».
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub secours: bool,
}

/// Un identifiant ou un rayon ne sert jamais d'adresse sur le disque, mais autant refuser ce qui surprendrait un export.
pub fn id_valide(s: &str) -> bool { !s.is_empty() && s.len() <= 80 && !s.starts_with('-') && !s.ends_with('-') && s.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-') }
pub fn rayon_valide(s: &str) -> bool { s.len() <= 300 && s.split('/').count() <= 12 && s.split('/').all(id_valide) }
pub fn nom_piece_valide(n: &str) -> bool {
    let Some((dossier, reste)) = n.split_once('/') else { return false };
    matches!(dossier, "images" | "fichiers" | "secours") && n.len() <= 300 && reste.split('/').all(|p| !p.is_empty() && p != "." && p != ".." && !p.chars().any(|c| c.is_control() || "\\:*?\"<>|".contains(c)))
}
pub fn empreinte(octets: &[u8]) -> String { use sha2::Digest; hexa(&sha2::Sha256::digest(octets)) }

pub fn maintenant() -> u64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }
/// « 2026-12-31T08:00:00Z », comme GitHub écrit ses dates.
pub fn iso(t: u64) -> String {
    let (j, s) = ((t / 86_400) as i64 + 719_468, t % 86_400);
    let (ere, reste) = (j.div_euclid(146_097), j.rem_euclid(146_097));
    let an = (reste - reste / 1460 + reste / 36_524 - reste / 146_096) / 365;
    let jour = reste - (365 * an + an / 4 - an / 100);
    let m = (5 * jour + 2) / 153;
    let (d, m) = (jour - (153 * m + 2) / 5 + 1, if m < 10 { m + 3 } else { m - 9 });
    format!("{:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", an + ere * 400 + (m <= 2) as i64, s / 3600, s / 60 % 60, s % 60)
}

#[cfg(test)]
mod tests {
    use super::*;
    pub fn carte(id: &str, rayon: &str, jeton: &str) -> Carte { Carte { id: id.into(), rayon: rayon.into(), jeton: jeton.into(), date: 1, infos: Map::new() } }

    #[test]
    fn rejeu() {
        let mut c = Contenu::default();
        c.rejouer(Op::Fiche { c: carte("a", "jeux/mods", "1") });
        c.rejouer(Op::Fiche { c: carte("a", "jeux", "2") });
        c.rejouer(Op::Retirer { id: "a".into(), d: 9 });
        // Le même nom, repris par une autre fiche : la première reste dans la corbeille.
        c.rejouer(Op::Fiche { c: carte("a", "notes", "3") });
        c.rejouer(Op::Retirer { id: "a".into(), d: 10 });
        assert_eq!(c.corbeille.keys().collect::<Vec<_>>(), ["2", "3"]);
        c.rejouer(Op::Oublier { j: "2".into() });
        c.rejouer(Op::Retirer { id: "absente".into(), d: 1 });
        assert_eq!((c.corbeille.len(), c.fiches.len()), (1, 0));
        c.rejouer(Op::Petit { k: "x".into(), v: Some(Value::Bool(true)) });
        c.rejouer(Op::Petit { k: "x".into(), v: None });
        assert!(c.petits.is_empty());
    }
    #[test]
    fn noms() {
        assert!(rayon_valide("jeux/mods/minecraft") && !rayon_valide("jeux//x") && !rayon_valide("/jeux") && !rayon_valide("../x") && !rayon_valide("Jeux"));
        assert!(nom_piece_valide("images/01.webp") && nom_piece_valide("fichiers/a/Été (1).pdf"));
        for n in ["01.webp", "images/", "images/../x", "autre/x", "fichiers/a\\b", "fichiers/c:x", "images/\n"] { assert!(!nom_piece_valide(n), "{n}"); }
    }
    #[test]
    fn colonnes() {
        let c = |id: &str, v: Value| Carte { id: id.into(), rayon: "notes/a".into(), jeton: id.repeat(2), date: 3, infos: v.as_object().unwrap().clone() };
        let l = [c("a", serde_json::json!({ "titre": "A" })), c("b", serde_json::json!({})), c("c", serde_json::json!({ "titre": "C", "tags": [1] })), c("d", serde_json::json!({}))];
        let t: Table = serde_json::from_str(&serde_json::to_string(&Table::nouvelle(l.iter())).unwrap()).unwrap();
        assert_eq!(t.cartes().unwrap(), l);
        assert!(serde_json::from_str::<Table>(r#"{"id":["a"],"rayon":[],"jeton":["b"],"date":[1],"infos":{}}"#).unwrap().cartes().is_err());
    }
    #[test]
    fn adresse_deduite_du_titre() {
        for (t, a) in [("Réparer le vélo", "reparer-le-velo"), ("  L'œuf : \"Ça\" ! ", "l-oeuf-ca"), ("日本", ""), ("ÉTÉ—2027", "ete-2027"), ("İ", "i")] { assert_eq!(adresse(t), a, "{t}"); }
        assert_eq!(adresse(&"mot ".repeat(40)).len(), 59);
        let c = |id: &str, titre: Value| Carte { id: id.into(), rayon: "notes".into(), jeton: "x".into(), date: 1, infos: serde_json::json!({ "titre": titre }).as_object().unwrap().clone() };
        let l = [c("velo", "Vélo".into()), c("velo-2", "Vélo".into()), c("velos", "Vélo".into()), c("autre", "Vélo".into()), c("x", "日本".into()), c("y", Value::Null), c("a", 3.into())];
        let t = Table::nouvelle(l.iter());
        assert_eq!(t.id, ["", "-2", "velos", "autre", "x", "y", "a"]);
        let relu = t.cartes().unwrap();
        for (a, b) in relu.iter().zip(&l) { assert_eq!((&a.id, &a.rayon), (&b.id, &b.rayon)); }
        // Une adresse vide sans titre qui l'explique est refusée.
        assert!(serde_json::from_str::<Table>(r#"{"id":[""],"rayon":["n"],"jeton":["b"],"date":[1],"infos":{}}"#).unwrap().cartes().is_err());
    }
    #[test]
    fn dates() { assert_eq!((iso(0).as_str(), iso(951_782_400).as_str(), iso(1_798_704_000).as_str()), ("1970-01-01T00:00:00Z", "2000-02-29T00:00:00Z", "2026-12-31T08:00:00Z")); }
    #[test]
    fn version_plus_recente() { assert_eq!(Tete::lire(br#"{"version":3}"#, "x").unwrap_err().genre, "version"); }
}
