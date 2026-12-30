use serde::Serialize;

/// Une erreur que l'interface sait expliquer.
#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Erreur {
    pub genre: &'static str,
    pub message: String,
}

pub type Res<T> = Result<T, Erreur>;

impl Erreur {
    pub fn new(genre: &'static str, message: impl Into<String>) -> Self {
        Self { genre, message: message.into() }
    }
    pub fn autre(message: impl Into<String>) -> Self {
        Self::new("autre", message)
    }
}

impl From<reqwest::Error> for Erreur {
    fn from(e: reqwest::Error) -> Self {
        // `without_url` : une adresse signée ne doit jamais finir dans un message.
        let e = e.without_url();
        if e.is_connect() || e.is_timeout() || e.is_request() || e.is_body() {
            Self::new("hors_ligne", "GitHub est injoignable.")
        } else {
            Self::autre(e.to_string())
        }
    }
}
impl From<std::io::Error> for Erreur {
    fn from(e: std::io::Error) -> Self {
        Self::new("disque", e.to_string())
    }
}
impl From<serde_json::Error> for Erreur {
    fn from(e: serde_json::Error) -> Self {
        Self::autre(e.to_string())
    }
}
