use serde::Serialize;

/// Une erreur que l'interface sait expliquer. `code` est une entrée de « natif » dans noyau/textes/ :
/// la phrase s'écrit là-bas, dans la langue de l'app. `valeur` la complète (un nom, un nombre, le détail du système).
#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Erreur {
    pub genre: &'static str,
    pub code: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub valeur: Option<String>,
}

pub type Res<T> = Result<T, Erreur>;

impl Erreur {
    pub fn new(genre: &'static str, code: &'static str) -> Self { Self { genre, code, valeur: None } }
    pub fn autre(code: &'static str) -> Self { Self::new("autre", code) }
    pub fn de(self, valeur: impl ToString) -> Self { Self { valeur: Some(valeur.to_string()), ..self } }
    /// Un contenu qui n'est pas celui qu'on attendait : abîmé, remplacé, ou écrit avec une autre clé.
    pub fn abime() -> Self { Self::new("corrompu", "archiveAbimee") }
}

impl From<std::io::Error> for Erreur {
    fn from(e: std::io::Error) -> Self { Self::new("disque", "disque").de(e) }
}
impl From<serde_json::Error> for Erreur {
    fn from(e: serde_json::Error) -> Self { Self::autre("systeme").de(e) }
}
