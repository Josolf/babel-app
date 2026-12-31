//! Ce que l'app demande au moteur : un nom, des données en JSON, une réponse en JSON. Le même contrat sur Windows et Android.
use crate::archive::*;
use crate::erreur::{Erreur, Res};
use crate::etat::{Carte, Contenu, Fiche};
use crate::lieu::github::{Github, Transport};
use crate::lieu::{dossier::Dossier, Lieu};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};

/// Le système autour du moteur.
pub trait Monde: Send + Sync {
    fn avancer(&self, id: &str, fait: u64, total: u64);
    /// Un fichier cité par l'interface. Seuls ceux que la personne a choisis sont acceptés.
    fn choisi(&self, chemin: &str) -> Res<PathBuf>;
}

pub struct Moteur {
    pub hote: Hote,
    monde: Arc<dyn Monde>,
    transport: Arc<dyn Transport>,
    depot: RwLock<String>,
    archive: RwLock<Option<Arc<Archive>>>,
    creation: Mutex<Option<(Creation, Vec<usize>)>>,
    jumelage: Mutex<Option<Arc<Jumelage>>>,
    demande: Mutex<Option<Arc<Demande>>>,
    arrets: Mutex<HashMap<String, Arc<AtomicBool>>>,
    /// Le dernier état donné à l'interface : la fois suivante, seules les différences partent.
    donne: Mutex<Option<(String, Arc<Contenu>)>>,
}

fn lire<T: for<'a> Deserialize<'a>>(d: &Value) -> Res<T> { T::deserialize(d).map_err(|_| Erreur::new("interdit", "demandeRefusee")) }
fn mot<'a>(d: &'a Value, cle: &str) -> Res<&'a str> { d[cle].as_str().ok_or_else(|| Erreur::new("interdit", "demandeRefusee")) }
fn fermee() -> Erreur { Erreur::new("ferme", "archiveFermee") }

impl Moteur {
    pub fn new(hote: Hote, monde: Arc<dyn Monde>, transport: Arc<dyn Transport>, depot: &str) -> Self {
        // Un arrêt brutal a pu laisser un fichier chiffré en attente d'envoi.
        let _ = std::fs::remove_dir_all(&hote.travail);
        Self { hote, monde, transport, depot: RwLock::new(depot.into()), archive: RwLock::new(None), creation: Mutex::new(None), jumelage: Mutex::new(None), demande: Mutex::new(None), arrets: Default::default(), donne: Mutex::new(None) }
    }
    /// L'app s'est connectée à un autre dépôt.
    pub fn changer_depot(&self, depot: &str) {
        *self.depot.write().unwrap() = depot.into();
        *self.archive.write().unwrap() = None;
        *self.donne.lock().unwrap() = None;
        (*self.creation.lock().unwrap(), *self.jumelage.lock().unwrap(), *self.demande.lock().unwrap()) = (None, None, None);
    }
    fn lieu(&self) -> Box<dyn Lieu> { Box::new(Github::new(self.transport.clone(), &self.depot.read().unwrap())) }
    pub fn archive(&self) -> Res<Arc<Archive>> { self.archive.read().unwrap().clone().ok_or_else(fermee) }
    pub fn arreter(&self, id: &str) { if let Some(a) = self.arrets.lock().unwrap().get(id) { a.store(true, Ordering::Relaxed); } }
    /// Un travail long, suivi et annulable sous ce nom.
    pub fn suivre<T>(&self, id: &str, faire: impl FnOnce(&(dyn Fn(u64, u64) -> bool + Sync)) -> Res<T>) -> Res<T> {
        let arret = Arc::new(AtomicBool::new(false));
        self.arrets.lock().unwrap().insert(id.into(), arret.clone());
        let r = faire(&|fait, total| { self.monde.avancer(id, fait, total); !arret.load(Ordering::Relaxed) });
        self.arrets.lock().unwrap().remove(id);
        r
    }

    // ---- Quelle archive pour ce dépôt ? Retenu sur l'appareil, pour démarrer sans réseau. ----
    fn memoire(&self) -> PathBuf { self.hote.donnees.join("lieux.json") }
    fn lieux(&self) -> BTreeMap<String, String> { std::fs::read(self.memoire()).ok().and_then(|v| serde_json::from_slice(&v).ok()).unwrap_or_default() }
    fn retenir(&self, archive: Option<&str>) -> Res<()> {
        let mut l = self.lieux();
        let d = self.depot.read().unwrap().clone();
        match archive { Some(a) => { l.insert(d, a.into()); } None => { l.remove(&d); } }
        std::fs::create_dir_all(&self.hote.donnees)?;
        Ok(std::fs::write(self.memoire(), serde_json::to_vec(&l)?)?)
    }
    fn adopter(&self, a: Archive) -> Res<()> {
        self.retenir(Some(&a.identifiant()))?;
        *self.donne.lock().unwrap() = None;
        *self.archive.write().unwrap() = Some(Arc::new(a));
        Ok(())
    }

    /// L'état pour l'interface. `connu` : la dernière révision qu'elle a reçue.
    fn rendre(&self, a: &Archive, v: &Vue, connu: Option<&str>) -> Value {
        let mut donne = self.donne.lock().unwrap();
        let avant = donne.as_ref().filter(|(r, _)| connu == Some(r)).map(|(_, c)| c.clone());
        let fiches: Vec<&Carte> = v.contenu.fiches.values().filter(|c| avant.as_ref().is_none_or(|x| x.fiches.get(&c.id) != Some(c))).collect();
        let parties: Vec<&String> = avant.iter().flat_map(|x| x.fiches.keys().filter(|id| !v.contenu.fiches.contains_key(*id))).collect();
        let r = json!({
            "revision": v.revision, "numero": v.tete.numero, "modifiee": v.tete.date, "date": v.date, "hors_ligne": v.hors_ligne, "recul": v.recul,
            "moi": a.appareil(), "appareils": v.appareils.iter().map(|x| json!({ "id": x.id, "nom": x.nom, "ajoute": x.ajoute, "secours": x.secours })).collect::<Vec<_>>(),
            "complet": avant.is_none(), "fiches": fiches, "parties": parties,
            "corbeille": v.contenu.corbeille.values().collect::<Vec<_>>(), "rayons": v.contenu.rayons, "petits": v.contenu.petits,
        });
        *donne = Some((v.revision.clone(), v.contenu.clone()));
        r
    }
    /// Une fiche pour l'interface, sans les clés de ses gros fichiers.
    fn montrer(f: &Fiche) -> Value {
        json!({ "id": f.id, "jeton": f.jeton, "date": f.date, "appareil": f.appareil, "texte": f.texte, "infos": f.infos, "avant": f.avant,
            "pieces": f.pieces.iter().map(|p| json!({ "nom": p.nom, "taille": p.taille, "gros": p.gros.is_some() })).collect::<Vec<_>>() })
    }
    /// Les fichiers à envoyer passent par la liste de ceux que la personne a choisis.
    fn verifier_sources(&self, l: &mut [Changement]) -> Res<()> {
        for c in l { if let Changement::Fiche { pieces, .. } = c { for p in pieces { if let SourcePiece::Fichier(f) = &mut p.source { *f = self.monde.choisi(&f.to_string_lossy())?; } } } }
        Ok(())
    }

    pub fn appeler(&self, nom: &str, d: &Value) -> Res<Value> {
        let connu = d["connu"].as_str();
        let suivi = d["suivi"].as_str().unwrap_or("archive");
        Ok(match nom {
            // « chiffree » : une archive de ce moteur. « autre » : une bibliothèque d'avant, un dépôt vide, ou autre chose.
            "etat" => {
                if self.archive.read().unwrap().is_some() { return Ok(json!({ "genre": "chiffree", "ouverte": true })); }
                let connue = self.lieux().get(&*self.depot.read().unwrap()).cloned().filter(|a| Archive::a_la_cle(&self.hote, a));
                if let Some(id) = connue {
                    *self.archive.write().unwrap() = Some(Arc::new(Archive::ouvrir(self.lieu(), self.hote.clone(), &id)?));
                    return Ok(json!({ "genre": "chiffree", "ouverte": true }));
                }
                match reconnaitre(&*self.lieu())? {
                    Some(id) if Archive::a_la_cle(&self.hote, &id) => { self.adopter(Archive::ouvrir(self.lieu(), self.hote.clone(), &id)?)?; json!({ "genre": "chiffree", "ouverte": true }) }
                    Some(_) => json!({ "genre": "chiffree", "ouverte": false }),
                    None => json!({ "genre": "autre", "ouverte": false }),
                }
            }
            "creer.preparer" | "phrase.preparer" => {
                let (c, mut rangs) = (Creation::preparer(), (1..=8).collect::<Vec<usize>>());
                // Trois rangs au hasard, dans l'ordre de la phrase.
                for x in crate::chiffre::alea::<5>() { rangs.remove(x as usize % rangs.len()); }
                let r = json!({ "phrase": c.phrase, "rangs": rangs });
                *self.creation.lock().unwrap() = Some((c, rangs));
                r
            }
            "creer.publier" | "phrase.changer" => {
                let mots: BTreeMap<usize, String> = lire(&d["mots"])?;
                let mut garde = self.creation.lock().unwrap();
                let Some((c, rangs)) = garde.as_ref() else { return Err(Erreur::new("annule", "codeExpire")) };
                if !rangs.iter().all(|r| mots.contains_key(r)) || !c.verifier(&mots) { return Err(Erreur::new("saisie", "motsFaux")); }
                let copie = garde.as_ref().map(|(c, _)| c.copie()).expect("présente");
                if nom == "phrase.changer" {
                    let a = self.archive()?;
                    let v = a.changer_phrase(copie)?;
                    *garde = None;
                    return Ok(self.rendre(&a, &v, connu));
                }
                // Gardée si l'envoi échoue : la phrase déjà notée reste la bonne.
                self.adopter(copie.publier(self.lieu(), self.hote.clone(), mot(d, "nom")?)?)?;
                *garde = None;
                Value::Null
            }
            "ouvrir.phrase" => { self.adopter(Archive::ouvrir_phrase(self.lieu(), self.hote.clone(), mot(d, "phrase")?, Some(mot(d, "nom")?))?)?; Value::Null }
            "fermer" => {
                if let Some(a) = self.archive.write().unwrap().take() { a.oublier()?; }
                self.retenir(None)?;
                *self.donne.lock().unwrap() = None;
                Value::Null
            }
            "charger" => { let a = self.archive()?; let v = a.charger(d["cache"] == true)?; self.rendre(&a, &v, connu) }
            "accepter" => { let a = self.archive()?; let v = a.accepter_recul()?; self.rendre(&a, &v, connu) }
            "fiche" => Self::montrer(&*self.archive()?.fiche(mot(d, "id")?, mot(d, "jeton")?)?),
            "empreinte" => { let a = self.archive()?; json!(self.suivre(suivi, |s| a.empreinte(mot(d, "id")?, mot(d, "jeton")?, mot(d, "nom")?, s))?) }
            "publier" => {
                let mut l: Vec<Changement> = lire(&d["changements"])?;
                self.verifier_sources(&mut l)?;
                let a = self.archive()?;
                let v = self.suivre(suivi, |s| a.publier(l, s))?;
                self.rendre(&a, &v, connu)
            }
            "annuler" => { self.arreter(mot(d, "id")?); Value::Null }

            "jumelage.creer" => {
                self.archive()?;
                let j = Arc::new(Jumelage::creer());
                let depot = self.depot.read().unwrap().clone();
                let r = json!({ "code": j.code, "depot": depot, "fin": j.fin, "qr": carre(&format!("BABEL:2:{}:{depot}", j.code))? });
                *self.jumelage.lock().unwrap() = Some(j);
                r
            }
            "jumelage.attendre" => { let j = self.jumelage.lock().unwrap().clone().ok_or_else(|| Erreur::new("annule", "codeExpire"))?; self.archive()?.jumelage_attendre(&j)?.map_or(Value::Null, |(nom, chiffres)| json!({ "nom": nom, "chiffres": chiffres })) }
            "jumelage.accepter" => {
                let j = self.jumelage.lock().unwrap().take().ok_or_else(|| Erreur::new("annule", "codeExpire"))?;
                let a = self.archive()?;
                let v = a.jumelage_accepter(&j).inspect_err(|_| *self.jumelage.lock().unwrap() = Some(j.clone()))?;
                self.rendre(&a, &v, connu)
            }
            "jumelage.annuler" => { *self.jumelage.lock().unwrap() = None; Value::Null }
            "demande.envoyer" => {
                let x = Demande::envoyer(&*self.lieu(), mot(d, "code")?, mot(d, "nom")?)?;
                let r = json!({ "chiffres": x.verification });
                *self.demande.lock().unwrap() = Some(Arc::new(x));
                r
            }
            "demande.finir" => {
                let x = self.demande.lock().unwrap().clone().ok_or_else(|| Erreur::new("annule", "codeExpire"))?;
                match x.finir(self.lieu(), self.hote.clone())? { Some(a) => { self.adopter(a)?; *self.demande.lock().unwrap() = None; json!(true) } None => json!(false) }
            }
            "photo" => json!(crate::lieu::github::base64(&crate::photo::avif(&debase64(mot(d, "rvb")?)?, d["largeur"].as_u64().unwrap_or(0) as usize)?)?),
            // Une photo en niveaux de gris, un octet par point.
            "qr.lire" => json!(lire_carre(&debase64(mot(d, "gris")?)?, d["largeur"].as_u64().unwrap_or(0) as usize)?),

            "appareils.retirer" => { let a = self.archive()?; let v = a.retirer_appareil(mot(d, "id")?)?; self.rendre(&a, &v, connu) }
            "appareils.renommer" => { let a = self.archive()?; let v = a.renommer_appareil(mot(d, "id")?, mot(d, "nom")?)?; self.rendre(&a, &v, connu) }

            "menage" => json!(self.archive()?.menage()?),
            "rechiffrer" => { let a = self.archive()?; let v = self.suivre(suivi, |s| a.rechiffrer(s))?; a.menage()?; self.rendre(&a, &v, connu) }
            "verifier" => { let a = self.archive()?; json!(self.suivre(suivi, |s| a.verifier(s))?.into_iter().map(|(id, e)| json!({ "id": id, "code": e.code })).collect::<Vec<_>>()) }
            // La copie vient toujours d'abord, relue en entier : sans elle, l'historique reste.
            "alleger" => {
                let a = self.archive()?;
                let ou = self.hote.donnees.join("copies").join(format!("{}-{}", a.identifiant(), crate::etat::maintenant()));
                self.suivre(suivi, |s| a.copier_vers(&Dossier::new(&ou), s))?;
                let v = a.alleger()?;
                a.menage()?;
                self.rendre(&a, &v, connu)
            }
            _ => return Err(Erreur::new("interdit", "demandeRefusee")),
        })
    }

    // ---- Pour le système seulement, jamais appelé depuis l'interface ----

    /// « <jeton>/<identifiant>/<chemin du fichier> », déjà décodé.
    pub fn image(&self, adresse: &str) -> Res<Vec<u8>> {
        let mut p = adresse.splitn(3, '/');
        let (Some(j), Some(id), Some(nom)) = (p.next(), p.next(), p.next()) else { return Err(Erreur::new("interdit", "demandeRefusee")) };
        self.archive()?.piece(id, j, nom)
    }
    pub fn enregistrer(&self, id: &str, jeton: &str, nom: &str, vers: &Path, suivi: &str) -> Res<()> { let a = self.archive()?; self.suivre(suivi, |s| a.enregistrer(id, jeton, nom, vers, s)) }
}

/// Un QR, une chaîne de 0 et de 1 par ligne.
fn carre(texte: &str) -> Res<Vec<String>> {
    let q = qrcodegen::QrCode::encode_text(&texte.to_uppercase(), qrcodegen::QrCodeEcc::Medium).map_err(|_| Erreur::autre("systeme"))?;
    Ok((0..q.size()).map(|y| (0..q.size()).map(|x| if q.get_module(x, y) { '1' } else { '0' }).collect()).collect())
}
/// Le code et le dépôt d'un QR de Babel. `None` : aucun QR de Babel sur la photo.
fn lire_carre(gris: &[u8], largeur: usize) -> Res<Option<(String, String)>> {
    if largeur == 0 || gris.len() % largeur != 0 || gris.len() > 16 << 20 { return Err(Erreur::new("interdit", "demandeRefusee")); }
    let mut i = rqrr::PreparedImage::prepare_from_greyscale(largeur, gris.len() / largeur, |x, y| gris[y * largeur + x]);
    Ok(i.detect_grids().iter().filter_map(|g| g.decode().ok()).find_map(|(_, t)| {
        let (code, depot) = t.strip_prefix("BABEL:2:")?.split_once(':')?;
        // GitHub ne distingue pas les majuscules dans un nom de dépôt.
        Some((code.to_string(), depot.to_lowercase()))
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn qr_aller_retour() {
        let q = carre("BABEL:2:0123456789ABCDEF:camille/ma-biblio_2").unwrap();
        // Une photo : 6 points par case, un bord blanc, un peu de gris.
        let (n, c) = (q.len() + 8, 6);
        let g: Vec<u8> = (0..n * c * n * c).map(|i| { let (x, y) = (i % (n * c) / c, i / (n * c) / c); if x >= 4 && y >= 4 && q.get(y - 4).and_then(|l| l.as_bytes().get(x - 4)) == Some(&b'1') { 40 } else { 210 } }).collect();
        assert_eq!(lire_carre(&g, n * c).unwrap(), Some(("0123456789ABCDEF".into(), "camille/ma-biblio_2".into())));
        assert_eq!(lire_carre(&vec![200; 10_000], 100).unwrap(), None);
        assert!(lire_carre(&g, 0).is_err() && lire_carre(&g, 7).is_err());
    }
}
