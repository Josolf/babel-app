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
    pub fn new(genre: &'static str, code: &'static str) -> Self {
        Self { genre, code, valeur: None }
    }
    pub fn autre(code: &'static str) -> Self {
        Self::new("autre", code)
    }
    pub fn de(self, valeur: impl ToString) -> Self {
        Self { valeur: Some(valeur.to_string()), ..self }
    }
}

impl From<reqwest::Error> for Erreur {
    fn from(e: reqwest::Error) -> Self {
        // `without_url` : une adresse signée ne doit jamais finir dans un message.
        let e = e.without_url();
        if e.is_connect() || e.is_timeout() || e.is_request() || e.is_body() { Self::new("hors_ligne", "injoignable") } else { Self::autre("systeme").de(e) }
    }
}
impl From<std::io::Error> for Erreur {
    fn from(e: std::io::Error) -> Self { Self::new("disque", "disque").de(e) }
}
impl From<serde_json::Error> for Erreur {
    fn from(e: serde_json::Error) -> Self { Self::autre("systeme").de(e) }
}
