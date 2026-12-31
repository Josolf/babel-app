//! Le passage entre l'app Android et le moteur. Tout voyage en octets : du JSON, suivi au besoin d'un contenu.
//! Côté Kotlin : Moteur.kt. Trois appels vers Rust, un seul dans l'autre sens.
use babel_moteur::api::{Monde, Moteur};
use babel_moteur::archive::{Coffre, Hote};
use babel_moteur::cache::Cache;
use babel_moteur::erreur::{Erreur, Res};
use babel_moteur::lieu::github::{Corps, Demande, Reponse, Transport};
use babel_moteur::lieu::Suivi;
use jni::objects::{Global, JByteArray, JClass, JObject, JValue};
use jni::sys::{jboolean, jlong};
use jni::{jni_sig, jni_str, EnvUnowned, JavaVM, Outcome};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};

static MOTEUR: RwLock<Option<Arc<Moteur>>> = RwLock::new(None);
fn moteur() -> Res<Arc<Moteur>> { MOTEUR.read().unwrap().clone().ok_or_else(|| Erreur::autre("systeme")) }

/// Les genres et codes venus de Kotlin : une vingtaine de mots en tout, gardés une fois chacun.
fn fixe(mot: &str) -> &'static str {
    static MOTS: Mutex<Option<HashSet<&'static str>>> = Mutex::new(None);
    let mut l = MOTS.lock().unwrap();
    let l = l.get_or_insert_default();
    if let Some(m) = l.get(mot) { return m; }
    if l.len() > 200 { return "systeme"; }
    let m: &'static str = Box::leak(mot.into());
    l.insert(m);
    m
}
fn systeme(e: impl ToString) -> Erreur { Erreur::autre("systeme").de(e) }

/// L'app Android, vue d'ici.
struct Android { vm: JavaVM, monde: Global<JObject<'static>> }
impl Android {
    /// Rend l'en-tête et le contenu : quatre octets de longueur, le JSON, puis le reste.
    fn demander(&self, entete: Value, corps: Option<&[u8]>, suivi: Option<Suivi>) -> Res<(Value, Vec<u8>)> {
        // Kotlin rend ce nombre à `suivre` pendant l'appel, sur le même fil : la référence vit encore.
        let adresse = suivi.as_ref().map_or(0, |s| s as *const Suivi as jlong);
        let v = self.vm.attach_current_thread(|env| -> jni::errors::Result<Vec<u8>> {
            let e = env.byte_array_from_slice(&serde_json::to_vec(&entete).unwrap_or_default())?;
            let c = match corps { Some(c) => JObject::from(env.byte_array_from_slice(c)?), None => JObject::null() };
            let r = env.call_method(&self.monde, jni_str!("rappeler"), jni_sig!("([B[BJ)[B"), &[JValue::Object(&e), JValue::Object(&c), JValue::Long(adresse)])?.l()?;
            let r = env.cast_local::<JByteArray>(r)?;
            env.convert_byte_array(&r)
        }).map_err(systeme)?;
        let n = v.first_chunk::<4>().map_or(usize::MAX, |n| u32::from_be_bytes(*n) as usize);
        let entete: Value = serde_json::from_slice(v.get(4..4usize.saturating_add(n)).ok_or_else(|| systeme("reponse"))?)?;
        if let Some(g) = entete["genre"].as_str() {
            return Err(Erreur { genre: fixe(g), code: fixe(entete["code"].as_str().unwrap_or("systeme")), valeur: entete["valeur"].as_str().map(String::from) });
        }
        Ok((entete, v[4 + n..].to_vec()))
    }
    fn simple(&self, entete: Value) -> Res<Value> { Ok(self.demander(entete, None, None)?.0) }
}
impl Transport for Android {
    fn demander(&self, d: &Demande) -> Res<Reponse> {
        let fichier = if let Corps::Fichier(p) = d.corps { Some(p.to_string_lossy()) } else { None };
        let (r, corps) = Android::demander(self, json!({
            "quoi": "reseau", "methode": d.methode, "adresse": d.adresse, "envoi": d.envoi, "accepte": d.accepte, "etag": d.etag, "fichier": fichier,
            "etendue": d.etendue.map(|(a, z)| format!("bytes={a}-{z}")), "vers": d.vers.map(|p| p.to_string_lossy()),
        }), if let Corps::Json(v) = &d.corps { Some(v) } else { None }, d.suivi)?;
        Ok(Reponse { statut: r["statut"].as_u64().unwrap_or(0) as u16, etag: r["etag"].as_str().map(String::from), corps, reste: r["reste"].as_u64(), reprise: r["reprise"].as_u64(), attendre: r["attendre"].as_u64() })
    }
}
impl Coffre for Android {
    fn lire(&self, nom: &str) -> Option<String> { self.simple(json!({ "quoi": "coffre.lire", "nom": nom })).ok()?["valeur_lue"].as_str().map(String::from) }
    fn ecrire(&self, nom: &str, valeur: &str) -> Res<()> { self.simple(json!({ "quoi": "coffre.ecrire", "nom": nom, "contenu": valeur })).map(|_| ()) }
    fn oublier(&self, nom: &str) -> Res<()> { self.simple(json!({ "quoi": "coffre.oublier", "nom": nom })).map(|_| ()) }
}
impl Monde for Android {
    fn avancer(&self, id: &str, fait: u64, total: u64) { let _ = self.simple(json!({ "quoi": "avancer", "id": id, "fait": fait, "total": total })); }
    fn choisi(&self, chemin: &str) -> Res<PathBuf> { Ok(self.simple(json!({ "quoi": "choisi", "chemin": chemin }))?["chemin"].as_str().ok_or_else(|| systeme("chemin"))?.into()) }
}

/// Les publications en cours : les copies des fichiers choisis partent avec la dernière.
static PUBLIE: AtomicUsize = AtomicUsize::new(0);
struct Copies(PathBuf);
impl Copies { fn new(m: &Moteur) -> Self { PUBLIE.fetch_add(1, Ordering::SeqCst); Self(m.hote.travail.join("choisis")) } }
impl Drop for Copies { fn drop(&mut self) { if PUBLIE.fetch_sub(1, Ordering::SeqCst) == 1 { let _ = std::fs::remove_dir_all(&self.0); } } }

fn faire(d: &Value) -> Res<Value> {
    let m = moteur()?;
    let mot = |c: &str| d[c].as_str().unwrap_or_default();
    Ok(match mot("quoi") {
        // Ce que demande l'interface. Le moteur refuse les noms qu'il ne connaît pas.
        "" => { let _copies = (mot("nom") == "publier").then(|| Copies::new(&m)); m.appeler(mot("nom"), &d["donnees"])? }
        "enregistrer" => { m.enregistrer(mot("id"), mot("jeton"), mot("nom"), Path::new(mot("vers")), mot("suivi"))?; Value::Null }
        "arreter" => { m.arreter(mot("id")); Value::Null }
        "depot" => { m.changer_depot(mot("depot")); Value::Null }
        "ouverte" => json!(m.archive().is_ok()),
        "cache.taille" => json!(m.hote.cache.taille()),
        "cache.vider" => { m.hote.cache.vider()?; Value::Null }
        _ => return Err(Erreur::new("interdit", "demandeRefusee")),
    })
}
fn rendre(r: Res<Value>) -> Vec<u8> { serde_json::to_vec(&match r { Ok(v) => json!({ "bon": v }), Err(e) => json!(e) }).unwrap_or_default() }

fn ouvrir(vm: JavaVM, monde: Global<JObject<'static>>, d: &Value) {
    let a = Arc::new(Android { vm, monde });
    let dossier = |c: &str| PathBuf::from(d[c].as_str().unwrap_or_default());
    let hote = Hote { coffre: a.clone(), donnees: dossier("donnees"), cache: Arc::new(Cache::new(dossier("cache"), d["plafond"].as_u64().unwrap_or(0))), travail: dossier("travail") };
    *MOTEUR.write().unwrap() = Some(Arc::new(Moteur::new(hote, a.clone(), a, d["depot"].as_str().unwrap_or_default())));
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_io_github_josolf_babel_Moteur_ouvrir<'l>(mut e: EnvUnowned<'l>, _: JClass<'l>, monde: JObject<'l>, reglages: JByteArray<'l>) {
    e.with_env(|env| -> jni::errors::Result<()> {
        let d = serde_json::from_slice(&env.convert_byte_array(&reglages)?).unwrap_or_default();
        ouvrir(env.get_java_vm()?, env.new_global_ref(monde)?, &d);
        Ok(())
    }).resolve::<jni::errors::ThrowRuntimeExAndDefault>()
}

/// Rend toujours une réponse, même si le moteur a rencontré un cas imprévu.
#[unsafe(no_mangle)]
pub extern "system" fn Java_io_github_josolf_babel_Moteur_appeler<'l>(mut e: EnvUnowned<'l>, _: JClass<'l>, demande: JByteArray<'l>) -> JByteArray<'l> {
    let r = match e.with_env(|env| env.convert_byte_array(&demande)).into_outcome() {
        Outcome::Ok(v) => std::panic::catch_unwind(|| serde_json::from_slice(&v).map_err(Erreur::from).and_then(|d| faire(&d))).unwrap_or_else(|_| Err(systeme("moteur"))),
        _ => Err(systeme("demande")),
    };
    e.with_env(|env| env.byte_array_from_slice(&rendre(r))).resolve::<jni::errors::ThrowRuntimeExAndDefault>()
}

/// Une image ou un modèle de l'archive, déchiffré. Rien si l'adresse ne mène nulle part.
#[unsafe(no_mangle)]
pub extern "system" fn Java_io_github_josolf_babel_Moteur_image<'l>(mut e: EnvUnowned<'l>, _: JClass<'l>, adresse: JByteArray<'l>) -> JByteArray<'l> {
    e.with_env(|env| -> jni::errors::Result<JByteArray<'l>> {
        let a = String::from_utf8(env.convert_byte_array(&adresse)?).unwrap_or_default();
        match moteur().and_then(|m| m.image(&a)) { Ok(v) => env.byte_array_from_slice(&v), Err(_) => Ok(JByteArray::null()) }
    }).resolve::<jni::errors::ThrowRuntimeExAndDefault>()
}

/// Où en est un transfert. `false` : l'arrêter. `suivi` est le nombre reçu par `rappeler`, valable pendant cet appel seulement.
#[unsafe(no_mangle)]
pub extern "system" fn Java_io_github_josolf_babel_Moteur_suivre(_: EnvUnowned, _: JClass, suivi: jlong, fait: jlong, total: jlong) -> jboolean {
    if suivi == 0 { return true.into(); }
    let s = unsafe { &*(suivi as *const Suivi) };
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| s(fait.max(0) as u64, total.max(0) as u64))).unwrap_or(false).into()
}
