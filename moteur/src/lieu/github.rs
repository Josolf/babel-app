//! Un dépôt GitHub, privé de préférence. Les demandes passent par l'app, qui seule connaît le jeton.
use super::{Lieu, Lue, Publie, Suivi, TETE};
use crate::erreur::{Erreur, Res};
use crate::etat::{iso, maintenant};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Write;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub enum Corps<'a> { Rien, Json(Vec<u8>), Fichier(&'a Path) }
/// Une demande à GitHub. `adresse` commence par « repos/ » : l'app y ajoute le serveur et le jeton.
pub struct Demande<'a> {
    pub methode: &'static str,
    pub adresse: String,
    /// Vers le serveur d'envoi des Releases plutôt que l'API.
    pub envoi: bool,
    pub accepte: &'static str,
    pub etag: Option<String>,
    pub corps: Corps<'a>,
    /// Octets voulus, bornes comprises.
    pub etendue: Option<(u64, u64)>,
    /// Écrire la réponse dans ce fichier au lieu de la rendre.
    pub vers: Option<&'a Path>,
    pub suivi: Option<Suivi<'a>>,
}
#[derive(Default, Debug)]
pub struct Reponse {
    pub statut: u16,
    pub etag: Option<String>,
    pub corps: Vec<u8>,
    /// Demandes encore permises, et heure de remise à zéro.
    pub reste: Option<u64>,
    pub reprise: Option<u64>,
    /// Secondes à attendre, si GitHub le demande.
    pub attendre: Option<u64>,
}
pub trait Transport: Send + Sync { fn demander(&self, d: &Demande) -> Res<Reponse>; }

const JSON: &str = "application/vnd.github+json";
const BRUT: &str = "application/vnd.github.raw+json";
/// En dessous, un objet part dans la même demande que la publication, écrit en texte.
const LEGER: usize = 100 << 10;
/// GitHub accepte 1 000 fichiers par Release.
const PAR_RELEASE: usize = 900;

enum Pose { Texte(String), Blob(String) }
#[derive(Default)]
struct Connu { etag: Option<String>, revision: Option<String>, arbre: HashMap<String, String>, poses: HashMap<String, Pose> }

pub struct Github { t: Arc<dyn Transport>, depot: String, connu: Mutex<Connu> }

/// Le format texte d'age, que git et l'outil age lisent tel quel.
fn armure(octets: &[u8]) -> Res<String> {
    let mut w = age::armor::ArmoredWriter::wrap_output(vec![], age::armor::Format::AsciiArmor)?;
    w.write_all(octets)?;
    String::from_utf8(w.finish()?).map_err(|_| Erreur::abime())
}
pub fn base64(octets: &[u8]) -> Res<String> { Ok(armure(octets)?.lines().filter(|l| !l.starts_with('-')).collect()) }

fn erreur(r: &Reponse) -> Erreur {
    let detail = || serde_json::from_slice::<Value>(&r.corps).ok().and_then(|v| v["message"].as_str().map(String::from)).unwrap_or_default();
    match r.statut {
        401 => Erreur::new("jeton", "jetonExpire"),
        403 | 429 if r.reste == Some(0) || r.statut == 429 || detail().to_lowercase().contains("rate limit") => Erreur::new("limite", "githubLimite").de(r.reprise.unwrap_or(0)),
        403 => Erreur::new("refuse", "githubRefuse"),
        404 => Erreur::new("introuvable", "introuvable"),
        409 | 422 => Erreur::new("conflit", "githubRefuseModification").de(detail()),
        s => Erreur::autre("githubARepondu").de(s),
    }
}

impl Github {
    pub fn new(t: Arc<dyn Transport>, depot: &str) -> Self { Self { t, depot: depot.into(), connu: Default::default() } }

    fn demande<'a>(&self, methode: &'static str, suite: &str, corps: Corps<'a>) -> Demande<'a> {
        Demande { methode, adresse: format!("repos/{}/{suite}", self.depot), envoi: false, accepte: JSON, etag: None, corps, etendue: None, vers: None, suivi: None }
    }
    /// GitHub demande parfois de ralentir pendant un gros envoi : attendre, puis reprendre là où l'on en était.
    fn envoyer(&self, d: &Demande) -> Res<Reponse> {
        for essai in 0.. {
            let r = self.t.demander(d)?;
            match (r.statut, r.attendre) {
                (403 | 429, Some(s)) if s <= 120 && essai < 5 && r.reste != Some(0) => std::thread::sleep(Duration::from_secs(s.max(1))),
                _ => return Ok(r),
            }
        }
        unreachable!()
    }
    fn json(&self, methode: &'static str, suite: &str, corps: Option<Value>) -> Res<Value> {
        let r = self.envoyer(&self.demande(methode, suite, match corps { Some(c) => Corps::Json(serde_json::to_vec(&c)?), None => Corps::Rien }))?;
        if !(200..300).contains(&r.statut) { return Err(erreur(&r)); }
        Ok(if r.corps.is_empty() { Value::Null } else { serde_json::from_slice(&r.corps).map_err(|_| Erreur::autre("githubARepondu").de(r.statut))? })
    }
    fn texte(v: &Value) -> Res<String> { v.as_str().map(String::from).ok_or_else(|| Erreur::autre("githubARepondu")) }
    fn brut(&self, chemin: &str, reference: &str) -> Res<Vec<u8>> {
        let mut d = self.demande("GET", &format!("contents/{chemin}?ref={reference}"), Corps::Rien);
        d.accepte = BRUT;
        let r = self.envoyer(&d)?;
        if r.statut == 200 { Ok(r.corps) } else { Err(erreur(&r)) }
    }
    /// Le commit de tête. `None` : inchangé depuis la dernière demande, ce qui ne compte pas dans la limite de GitHub.
    fn pointe(&self) -> Res<Option<String>> {
        let mut d = self.demande("GET", "git/ref/heads/main", Corps::Rien);
        d.etag = self.connu.lock().unwrap().etag.clone();
        let r = self.envoyer(&d)?;
        match r.statut {
            304 => return Ok(None),
            // Un dépôt sans aucun commit.
            404 | 409 => return Err(Erreur::new("introuvable", "archiveAbsente")),
            200 => {}
            _ => return Err(erreur(&r)),
        }
        let sha = Self::texte(&serde_json::from_slice::<Value>(&r.corps)?["object"]["sha"])?;
        self.connu.lock().unwrap().etag = r.etag;
        Ok(Some(sha))
    }
    fn arbre(&self, commit: &str) -> Res<String> {
        if let Some(a) = self.connu.lock().unwrap().arbre.get(commit) { return Ok(a.clone()); }
        Self::texte(&self.json("GET", &format!("git/commits/{commit}"), None)?["tree"]["sha"])
    }
    fn blob(&self, octets: &[u8]) -> Res<String> { Self::texte(&self.json("POST", "git/blobs", Some(json!({ "content": base64(octets)?, "encoding": "base64" })))?["sha"]) }

    /// Le premier commit d'un dépôt vide, que les autres routes ne savent pas faire.
    fn premier(&self) -> Res<String> {
        let r = self.json("PUT", "contents/README.md", Some(json!({ "message": "Babel", "content": base64(b"# Babel\n")?, "branch": "main" })))?;
        Self::texte(&r["commit"]["sha"])
    }

    fn release(&self, n: usize) -> Res<Option<Value>> {
        match self.json("GET", &format!("releases/tags/objets-{n}"), None) { Ok(v) => Ok(Some(v)), Err(e) if e.genre == "introuvable" => Ok(None), Err(e) => Err(e) }
    }
    /// Tous les fichiers d'une Release : GitHub n'en montre que cent à la fois.
    fn fichiers(&self, release: &Value) -> Res<Vec<Value>> {
        let (id, mut v) = (release["id"].as_u64().unwrap_or(0), vec![]);
        for page in 1.. {
            let l = self.json("GET", &format!("releases/{id}/assets?per_page=100&page={page}"), None)?;
            let l = l.as_array().cloned().unwrap_or_default();
            let fini = l.len() < 100;
            v.extend(l);
            if fini { break; }
        }
        Ok(v)
    }
    fn adresse(&self, nom: &str) -> Res<String> {
        let cherche = format!("{nom}.age");
        for n in 1.. {
            let Some(r) = self.release(n)? else { break };
            if let Some(a) = self.fichiers(&r)?.iter().find(|a| a["name"] == cherche.as_str()) { return Ok(a["id"].as_u64().unwrap_or(0).to_string()); }
        }
        Err(Erreur::new("introuvable", "introuvable"))
    }
    fn gros(&self, nom: &str, adresse: Option<&str>, etendue: Option<(u64, u64)>, vers: Option<&Path>, suivi: Option<Suivi>) -> Res<Reponse> {
        let demander = |a: &str| {
            if !a.bytes().all(|c| c.is_ascii_digit()) { return Err(Erreur::abime()); }
            let mut d = self.demande("GET", &format!("releases/assets/{a}"), Corps::Rien);
            (d.accepte, d.etendue, d.vers, d.suivi) = ("application/octet-stream", etendue, vers, suivi);
            let r = self.envoyer(&d)?;
            if matches!(r.statut, 200 | 206) { Ok(r) } else { Err(erreur(&r)) }
        };
        match adresse.map(demander) {
            Some(Err(e)) if e.genre != "introuvable" => Err(e),
            Some(Ok(r)) => Ok(r),
            // Adresse absente ou périmée, par exemple après une migration : retrouver le fichier par son nom.
            _ => demander(&self.adresse(nom)?),
        }
    }

    fn retenir(&self, commit: &str, arbre: String) {
        let mut c = self.connu.lock().unwrap();
        c.etag = None;
        c.revision = Some(commit.into());
        c.arbre = HashMap::from([(commit.to_string(), arbre)]);
    }
}

impl Lieu for Github {
    fn tete(&self, connue: Option<&str>) -> Res<Option<Lue>> {
        // « Inchangé » se rapporte à la dernière demande faite ici, pas forcément à ce que l'appelant connaît.
        let revision = match self.pointe()? {
            Some(s) => { self.connu.lock().unwrap().revision = Some(s.clone()); s }
            None => match self.connu.lock().unwrap().revision.clone() { Some(s) => s, None => return Err(Erreur::autre("githubARepondu").de(304)) },
        };
        if connue == Some(&revision) { return Ok(None); }
        let octets = self.brut(TETE, &revision).map_err(|e| if e.genre == "introuvable" { Erreur::new("introuvable", "archiveAbsente") } else { e })?;
        Ok(Some(Lue { octets, revision }))
    }
    fn lire(&self, chemin: &str) -> Res<Vec<u8>> { self.brut(chemin, "main") }
    fn poser(&self, chemin: &str, octets: &[u8]) -> Res<()> {
        if self.connu.lock().unwrap().poses.contains_key(chemin) { return Ok(()); }
        let p = if octets.len() <= LEGER { Pose::Texte(armure(octets)?) } else { Pose::Blob(self.blob(octets)?) };
        self.connu.lock().unwrap().poses.insert(chemin.into(), p);
        Ok(())
    }
    fn publier(&self, base: Option<&str>, poses: &[String], ajouts: &[(String, Vec<u8>)], retraits: &[String], tete: &[u8]) -> Res<Publie> {
        let parent = match base {
            Some(b) => b.to_string(),
            None => {
                self.connu.lock().unwrap().etag = None;
                match self.pointe() {
                    Ok(p) => p.ok_or_else(|| Erreur::autre("githubARepondu").de(304))?,
                    Err(e) if e.code == "archiveAbsente" => self.premier()?,
                    Err(e) => return Err(e),
                }
            }
        };
        let mut arbre = self.arbre(&parent)?;
        let feuille = |c: &str, p: &Pose| match p {
            Pose::Texte(t) => json!({ "path": c, "mode": "100644", "type": "blob", "content": t }),
            Pose::Blob(s) => json!({ "path": c, "mode": "100644", "type": "blob", "sha": s }),
        };
        let mut l: Vec<(usize, Value)> = vec![];
        {
            let c = self.connu.lock().unwrap();
            for p in poses {
                let x = c.poses.get(p).ok_or_else(|| Erreur::autre("systeme").de("objet non déposé"))?;
                l.push((match x { Pose::Texte(t) => t.len(), Pose::Blob(_) => 0 }, feuille(p, x)));
            }
        }
        for (c, o) in ajouts.iter().map(|(c, o)| (c.as_str(), o.as_slice())).chain([(TETE, tete)]) {
            // Les fichiers de présentation sont déjà du texte ; le reste est chiffré.
            let p = match std::str::from_utf8(o) { Ok(t) => Pose::Texte(t.into()), Err(_) if o.len() <= LEGER => Pose::Texte(armure(o)?), Err(_) => Pose::Blob(self.blob(o)?) };
            l.push((match &p { Pose::Texte(t) => t.len(), Pose::Blob(_) => 0 }, feuille(c, &p)));
        }
        for c in retraits { l.push((0, json!({ "path": c, "mode": "100644", "type": "blob", "sha": null }))); }
        // Une très grosse publication part en plusieurs demandes, mais ne se voit qu'à la fin, d'un coup.
        let mut paquet = vec![]; let mut poids = 0;
        let mut envoyer = |p: &mut Vec<Value>| -> Res<()> {
            if !p.is_empty() { arbre = Self::texte(&self.json("POST", "git/trees", Some(json!({ "base_tree": arbre, "tree": std::mem::take(p) })))?["sha"])?; }
            Ok(())
        };
        for (n, v) in l {
            if poids + n > 4 << 20 || paquet.len() >= 500 { envoyer(&mut paquet)?; poids = 0; }
            poids += n; paquet.push(v);
        }
        envoyer(&mut paquet)?;
        // Un message toujours pareil : il ne dit rien de ce qui a changé.
        let commit = Self::texte(&self.json("POST", "git/commits", Some(json!({ "message": "Babel", "tree": arbre, "parents": [parent] })))?["sha"])?;
        match self.json("PATCH", "git/refs/heads/main", Some(json!({ "sha": commit, "force": false }))) {
            Ok(_) => {}
            Err(e) if e.genre == "conflit" => { self.connu.lock().unwrap().etag = None; return Ok(Publie::Depasse); }
            // La réponse s'est perdue : la publication a peut-être eu lieu.
            Err(e) => {
                self.connu.lock().unwrap().etag = None;
                if !matches!(self.pointe(), Ok(Some(s)) if s == commit) { return Err(e); }
            }
        }
        self.retenir(&commit, arbre);
        self.connu.lock().unwrap().poses.retain(|c, _| !poses.contains(c));
        Ok(Publie::Fait(commit))
    }

    fn deposer(&self, chemin: &str, octets: &[u8]) -> Res<()> {
        self.connu.lock().unwrap().etag = None;
        self.json("PUT", &format!("contents/{chemin}"), Some(json!({ "message": "Babel", "content": base64(octets)?, "branch": "main" }))).map(|_| ())
    }
    fn poser_gros(&self, nom: &str, fichier: &Path, suivi: Suivi) -> Res<Option<String>> {
        if std::fs::metadata(fichier)?.len() >= 2 << 30 { return Err(Erreur::new("trop_gros", "plusDe2Go")); }
        for n in 1.. {
            let r = match self.release(n)? {
                Some(r) if r["assets"].as_array().is_some_and(|a| a.len() >= PAR_RELEASE) => continue,
                Some(r) => r,
                None => self.json("POST", "releases", Some(json!({ "tag_name": format!("objets-{n}"), "name": format!("objets-{n}"), "make_latest": "false" })))?,
            };
            let mut d = self.demande("POST", &format!("releases/{}/assets?name={nom}.age", r["id"].as_u64().unwrap_or(0)), Corps::Fichier(fichier));
            (d.envoi, d.suivi) = (true, Some(suivi));
            let r = self.envoyer(&d)?;
            if r.statut != 201 { return Err(erreur(&r)); }
            let v: Value = serde_json::from_slice(&r.corps)?;
            if v["size"].as_u64() != Some(std::fs::metadata(fichier)?.len()) { return Err(Erreur::new("corrompu", "envoiIncomplet")); }
            return Ok(v["id"].as_u64().map(|i| i.to_string()));
        }
        unreachable!()
    }
    fn lire_gros(&self, nom: &str, adresse: Option<&str>, vers: &Path, suivi: Suivi) -> Res<()> { self.gros(nom, adresse, None, Some(vers), Some(suivi)).map(|_| ()) }
    fn morceau_gros(&self, nom: &str, adresse: Option<&str>, debut: u64, fin: u64) -> Res<Vec<u8>> { Ok(self.gros(nom, adresse, Some((debut, fin)), None, None)?.corps) }

    /// Les gros fichiers des Releases s'effacent vraiment. Le reste vit dans l'historique de git : voir `alleger`.
    fn menage(&self, garder: &dyn Fn(&str) -> bool) -> Res<Option<u64>> {
        let (mut libere, limite) = (0, iso(maintenant().saturating_sub(3600)));
        for n in 1.. {
            let Some(r) = self.release(n)? else { break };
            for a in self.fichiers(&r)? {
                let nom = a["name"].as_str().unwrap_or_default().trim_end_matches(".age");
                // Un fichier de moins d'une heure peut appartenir à une publication en cours.
                if garder(nom) || a["created_at"].as_str().is_none_or(|d| d > limite.as_str()) { continue; }
                self.json("DELETE", &format!("releases/assets/{}", a["id"].as_u64().unwrap_or(0)), None)?;
                libere += a["size"].as_u64().unwrap_or(0);
            }
        }
        Ok(Some(libere))
    }
    /// Repart d'un historique neuf, qui ne garde que `garder`. **Irréversible** : l'appelant a fait et vérifié une copie.
    fn alleger(&self, base: &str, garder: &dyn Fn(&str) -> bool) -> Res<Publie> {
        let mut arbre = self.arbre(base)?;
        let liste = self.json("GET", &format!("git/trees/{arbre}?recursive=1"), None)?;
        if liste["truncated"] == true { return Err(Erreur::autre("archiveTropGrande")); }
        let trop: Vec<Value> = liste["tree"].as_array().into_iter().flatten().filter_map(|n| {
            let c = n["path"].as_str()?;
            let nom = c.strip_prefix("objets/")?.strip_suffix(".age")?.replace('/', "");
            (n["type"] == "blob" && !garder(&nom)).then(|| json!({ "path": c, "mode": "100644", "type": "blob", "sha": null }))
        }).collect();
        for l in trop.chunks(500) { arbre = Self::texte(&self.json("POST", "git/trees", Some(json!({ "base_tree": arbre, "tree": l })))?["sha"])?; }
        let commit = Self::texte(&self.json("POST", "git/commits", Some(json!({ "message": "Babel", "tree": arbre, "parents": [] })))?["sha"])?;
        // Personne ne doit avoir publié pendant la préparation.
        self.connu.lock().unwrap().etag = None;
        if self.pointe()?.as_deref() != Some(base) { return Ok(Publie::Depasse); }
        self.json("PATCH", "git/refs/heads/main", Some(json!({ "sha": commit, "force": true })))?;
        self.retenir(&commit, arbre);
        Ok(Publie::Fait(commit))
    }
}
