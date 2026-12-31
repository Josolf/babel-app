use crate::cache::Cache;
use crate::erreur::{Erreur, Res};
use crate::regles;
use reqwest::{header, Client, Method, RequestBuilder};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::RwLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub struct Github {
    pub client: Client,
    pub jeton: RwLock<Option<String>>,
    pub depot: RwLock<String>,
    /// Dépôt public où vont les fiches partagées par un lien.
    pub partage: RwLock<String>,
    /// https://api.github.com, sauf pendant les tests.
    pub api: String,
    pub envoi: String,
    pub acces: RwLock<Acces>,
}

/// Lu dans les réponses de GitHub, sans demande de plus. `droits` n'existe que pour les jetons au compte entier.
#[derive(Serialize, Default, Clone, Debug, PartialEq)]
pub struct Acces { pub droits: Option<String>, pub expire: Option<String> }

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Reponse {
    pub statut: u16,
    pub corps: Value,
    /// La réponse vient du cache faute de réseau.
    #[serde(default)]
    pub hors_ligne: bool,
    /// Date de la réponse, en secondes.
    pub date: u64,
    #[serde(default)]
    pub reprise: Option<u64>,
    #[serde(default)]
    pub reste: Option<u64>,
}

#[derive(Serialize, Deserialize)]
struct EnCache { etag: Option<String>, corps: Value, date: u64 }

pub fn maintenant() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

impl Github {
    pub fn new(depot: String, api: &str, envoi: &str) -> Self {
        let client = Client::builder()
            .user_agent("babel-app")
            .connect_timeout(Duration::from_secs(10))
            .read_timeout(Duration::from_secs(30))
            .build()
            .expect("client HTTP");
        Self { client, jeton: RwLock::new(None), partage: RwLock::new(format!("{depot}-partage")), depot: RwLock::new(depot), api: api.into(), envoi: envoi.into(), acces: Default::default() }
    }

    pub fn depot(&self) -> String { self.depot.read().unwrap().clone() }

    /// L'archive, ou le dépôt de partage.
    pub fn cible(&self, partage: bool) -> String { if partage { self.partage.read().unwrap().clone() } else { self.depot() } }

    pub fn requete(&self, m: Method, url: &str, accept: &str) -> RequestBuilder {
        let mut r = self.client.request(m, url).header(header::ACCEPT, accept).header("X-GitHub-Api-Version", "2022-11-28");
        if let Some(j) = self.jeton.read().unwrap().as_deref() {
            if let Ok(mut v) = header::HeaderValue::from_str(&format!("Bearer {j}")) {
                v.set_sensitive(true);
                r = r.header(header::AUTHORIZATION, v);
            }
        }
        r
    }

    pub fn noter_acces(&self, h: &header::HeaderMap) {
        let lire = |n: &str| h.get(n).and_then(|v| v.to_str().ok()).map(String::from);
        let (droits, expire) = (lire("x-oauth-scopes"), lire("github-authentication-token-expiration"));
        if droits.is_none() && expire.is_none() { return; }
        let mut a = self.acces.write().unwrap();
        if droits.is_some() { a.droits = droits; }
        if expire.is_some() { a.expire = expire; }
    }

    pub async fn appeler(&self, cache: &Cache, methode: &str, chemin: &str, corps: Option<Value>, cache_dabord: bool) -> Res<Reponse> {
        regles::autoriser(methode, chemin, &[self.cible(false), self.cible(true)], corps.as_ref())?;
        let url = format!("{}/{chemin}", self.api);
        let m = Method::from_bytes(methode.as_bytes()).map_err(|_| Erreur::autre("demandeRefusee"))?;
        let lecture = methode == "GET";
        let cle = format!("api:{chemin}");
        let garde: Option<EnCache> = if lecture { cache.lire(&cle).and_then(|v| serde_json::from_slice(&v).ok()) } else { None };
        // Affichage immédiat au démarrage ; l'interface redemande ensuite la version fraîche.
        if cache_dabord {
            return garde.map(|g| Reponse { statut: 200, corps: g.corps, hors_ligne: false, date: g.date, reprise: None, reste: None })
                .ok_or_else(|| Erreur::new("absent", "rienEnCache"));
        }
        let mut r = self.requete(m, &url, "application/vnd.github+json");
        if let Some(e) = garde.as_ref().and_then(|g| g.etag.as_deref()) { r = r.header(header::IF_NONE_MATCH, e); }
        if let Some(c) = &corps { r = r.json(c); }
        let rep = match r.send().await {
            Ok(r) => r,
            Err(e) => return match garde {
                Some(g) => Ok(Reponse { statut: 200, corps: g.corps, hors_ligne: true, date: g.date, reprise: None, reste: None }),
                None => Err(e.into()),
            },
        };
        self.noter_acces(rep.headers());
        let statut = rep.status().as_u16();
        let entier = |n: &str| rep.headers().get(n).and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok());
        let reste = entier("x-ratelimit-remaining");
        let reprise = entier("x-ratelimit-reset").or_else(|| entier("retry-after").map(|s| maintenant() + s));
        let etag = rep.headers().get(header::ETAG).and_then(|v| v.to_str().ok()).map(String::from);
        if statut == 304 {
            if let Some(g) = garde { return Ok(Reponse { statut: 200, corps: g.corps, hors_ligne: false, date: maintenant(), reprise, reste }); }
        }
        let octets = rep.bytes().await?;
        let corps: Value = serde_json::from_slice(&octets).unwrap_or(Value::Null);
        let date = maintenant();
        if lecture && statut == 200 {
            let _ = cache.ecrire(&cle, &serde_json::to_vec(&EnCache { etag, corps: corps.clone(), date })?);
        }
        Ok(Reponse { statut, corps, hors_ligne: false, date, reprise, reste })
    }

    /// Un blob, de l'archive ou d'un dépôt cité. Son empreinte ne change jamais : une fois en cache, plus aucune requête.
    pub async fn blob(&self, cache: &Cache, depot: Option<&str>, sha: &str) -> Res<Vec<u8>> {
        if !regles::sha_valide(sha) || depot.is_some_and(|d| !regles::depot_valide(d)) { return Err(Erreur::new("interdit", "demandeRefusee")); }
        let cle = format!("blob:{sha}");
        if let Some(v) = cache.lire(&cle) { return Ok(v); }
        let url = format!("{}/repos/{}/git/blobs/{sha}", self.api, depot.map(String::from).unwrap_or_else(|| self.depot()));
        let rep = self.requete(Method::GET, &url, "application/vnd.github.raw+json").send().await?;
        if !rep.status().is_success() { return Err(erreur_statut(rep.status().as_u16())); }
        let v = rep.bytes().await?.to_vec();
        let _ = cache.ecrire(&cle, &v);
        Ok(v)
    }
}

pub fn erreur_statut(s: u16) -> Erreur {
    match s {
        401 => Erreur::new("jeton", "jetonExpire"),
        403 | 429 => Erreur::new("refuse", "githubRefuse"),
        404 => Erreur::new("introuvable", "introuvable"),
        _ => Erreur::autre("githubARepondu").de(s),
    }
}
