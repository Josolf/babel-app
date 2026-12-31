//! Un lieu : là où l'archive est posée. Il ne reçoit que du chiffré, et n'a jamais les clés.
use crate::erreur::Res;
use std::io::{Read, Write};
use std::path::Path;

pub mod dossier;
pub mod github;

pub const TETE: &str = "tete.age";
pub fn chemin_objet(nom: &str) -> String { format!("objets/{}/{}.age", &nom[..2], &nom[2..]) }
pub fn chemin_cle(id: &str) -> String { format!("cles/{id}.age") }

/// L'état publié, avec de quoi reconnaître qu'il n'a pas changé.
pub struct Lue { pub octets: Vec<u8>, pub revision: String }
pub enum Publie { Fait(String), /// Quelqu'un a écrit entre-temps : rien n'a été changé.
    Depasse }
/// Suit un transfert ; rendre `false` l'arrête.
pub type Suivi<'a> = &'a (dyn Fn(u64, u64) -> bool + Sync);

pub trait Lieu: Send + Sync {
    /// `None` si la tête est toujours celle de `connue`.
    fn tete(&self, connue: Option<&str>) -> Res<Option<Lue>>;
    /// Un fichier du lieu. `introuvable` s'il n'existe pas.
    fn lire(&self, chemin: &str) -> Res<Vec<u8>>;
    /// Dépose des objets à l'avance. Sans effet visible tant que rien n'est publié.
    fn poser(&self, chemin: &str, octets: &[u8]) -> Res<()>;
    /// Publie d'un coup la nouvelle tête, les objets déposés et les fichiers qui l'accompagnent, si la tête est encore à `base`.
    fn publier(&self, base: Option<&str>, poses: &[String], ajouts: &[(String, Vec<u8>)], retraits: &[String], tete: &[u8]) -> Res<Publie>;
    /// Dépose un petit fichier tout de suite, sans toucher à la tête : sert à ajouter un appareil.
    fn deposer(&self, chemin: &str, octets: &[u8]) -> Res<()>;
    /// Un gros fichier déjà chiffré. Rend son adresse dans ce lieu, s'il en faut une pour le retrouver vite.
    fn poser_gros(&self, nom: &str, fichier: &Path, suivi: Suivi) -> Res<Option<String>>;
    fn lire_gros(&self, nom: &str, adresse: Option<&str>, vers: &Path, suivi: Suivi) -> Res<()>;
    /// Une partie d'un gros fichier, bornes comprises comme en HTTP.
    fn morceau_gros(&self, nom: &str, adresse: Option<&str>, debut: u64, fin: u64) -> Res<Vec<u8>>;
    /// Efface pour de bon ce dont plus rien ne dépend. Rend le nombre d'octets libérés, si le lieu sait vraiment effacer.
    fn menage(&self, garder: &dyn Fn(&str) -> bool) -> Res<Option<u64>>;
    /// Repart sans l'historique du lieu, s'il en garde un. Irréversible.
    fn alleger(&self, _base: &str, _garder: &dyn Fn(&str) -> bool) -> Res<Publie> { Err(crate::erreur::Erreur::new("interdit", "sansHistorique")) }
}

/// Un flux compté, pour suivre un transfert.
pub fn copier(de: &mut dyn Read, vers: &mut dyn Write, total: u64, suivi: Suivi) -> Res<u64> {
    let (mut t, mut n) = (vec![0; 1 << 16], 0u64);
    loop {
        let x = de.read(&mut t)?;
        if x == 0 { return Ok(n); }
        vers.write_all(&t[..x])?;
        n += x as u64;
        if !suivi(n, total) { return Err(crate::erreur::Erreur::new("annule", "telechargementAnnule")); }
    }
}
