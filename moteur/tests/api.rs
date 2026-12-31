mod commun;
use babel_moteur::api::{Moteur, Monde};
use babel_moteur::erreur::{Erreur, Res};
use commun::*;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;

struct Systeme(PathBuf);
impl Monde for Systeme {
    fn avancer(&self, _: &str, _: u64, _: u64) {}
    fn choisi(&self, c: &str) -> Res<PathBuf> { if c == "permis.bin" { Ok(self.0.join(c)) } else { Err(Erreur::new("a_rechoisir", "aRechoisir")) } }
}
fn moteur(g: &FauxGithub, p: &Poste) -> Moteur { Moteur::new(p.hote.clone(), Arc::new(Systeme(p.dir.path().into())), Arc::new(g.clone()), "camille/babel-essai") }
fn creer_par_app(m: &Moteur) -> String {
    let c = m.appeler("creer.preparer", &json!({})).unwrap();
    let (phrase, rangs) = (c["phrase"].as_str().unwrap().to_string(), c["rangs"].as_array().unwrap().clone());
    let l: Vec<&str> = phrase.split(' ').collect();
    assert_eq!((l.len(), rangs.len()), (8, 3));
    let mut mots = json!({});
    assert_eq!(m.appeler("creer.publier", &json!({ "mots": mots, "nom": "PC" })).unwrap_err().code, "motsFaux");
    for r in &rangs { mots[r.to_string()] = json!(l[r.as_u64().unwrap() as usize - 1]); }
    let mut faux = mots.clone();
    faux[rangs[0].to_string()] = json!("zzz");
    assert_eq!(m.appeler("creer.publier", &json!({ "mots": faux, "nom": "PC" })).unwrap_err().code, "motsFaux");
    m.appeler("creer.publier", &json!({ "mots": mots, "nom": "PC" })).unwrap();
    phrase
}
fn fiche(id: &str, base: Value, texte: &str, pieces: Value) -> Value { json!({ "type": "fiche", "id": id, "rayon": "notes", "base": base, "infos": { "titre": texte }, "texte": texte, "pieces": pieces }) }

#[test]
fn du_premier_lancement_au_deuxieme_appareil() {
    let (g, pc, tel) = (FauxGithub::default(), Poste::new(), Poste::new());
    let m = moteur(&g, &pc);
    assert_eq!(m.appeler("etat", &json!({})).unwrap(), json!({ "genre": "autre", "ouverte": false }));
    assert_eq!(m.appeler("charger", &json!({})).unwrap_err().genre, "ferme");
    let phrase = creer_par_app(&m);
    let e = m.appeler("charger", &json!({})).unwrap();
    assert_eq!((e["complet"].clone(), e["fiches"].clone()), (json!(true), json!([])));
    std::fs::write(pc.dir.path().join("permis.bin"), vec![7; 1_200_000]).unwrap();
    let e = m.appeler("publier", &json!({ "connu": e["revision"], "changements": [fiche("a", Value::Null, "A", json!([{ "nom": "images/é 1.webp", "source": { "base64": "AAEC" } }, { "nom": "fichiers/gros.bin", "source": { "fichier": "permis.bin" } }])), fiche("b", Value::Null, "B", json!([]))] })).unwrap();
    assert_eq!((e["complet"].clone(), e["fiches"].as_array().unwrap().len()), (json!(false), 2));
    // Un fichier que la personne n'a pas choisi ne part jamais.
    assert_eq!(m.appeler("publier", &json!({ "changements": [fiche("c", Value::Null, "C", json!([{ "nom": "fichiers/x", "source": { "fichier": "C:/secret.txt" } }]))] })).unwrap_err().genre, "a_rechoisir");
    let j = e["fiches"][0]["jeton"].as_str().unwrap().to_string();
    let f = m.appeler("fiche", &json!({ "id": "a", "jeton": j })).unwrap();
    assert_eq!(f["pieces"], json!([{ "nom": "images/é 1.webp", "taille": 3, "gros": false }, { "nom": "fichiers/gros.bin", "taille": 1_200_000, "gros": true }]));
    assert_eq!(m.image(&format!("{j}/a/images/é 1.webp")).unwrap(), [0, 1, 2]);
    assert!(m.image("x").is_err() && m.image(&format!("{j}/b/images/é 1.webp")).is_err());
    for (n, v) in [("images/é 1.webp", vec![0, 1, 2]), ("fichiers/gros.bin", vec![7; 1_200_000])] { assert_eq!(m.appeler("empreinte", &json!({ "id": "a", "jeton": j, "nom": n })).unwrap(), babel_moteur::etat::empreinte(&v)); }
    // Rien de changé : rien à redire. Une fiche retirée : seulement son nom.
    let e2 = m.appeler("charger", &json!({ "connu": e["revision"] })).unwrap();
    assert_eq!((e2["complet"].clone(), e2["fiches"].clone(), e2["parties"].clone()), (json!(false), json!([]), json!([])));
    let e3 = m.appeler("publier", &json!({ "connu": e2["revision"], "changements": [{ "type": "retirer", "id": "b" }] })).unwrap();
    assert_eq!((e3["parties"].clone(), e3["fiches"].clone(), e3["corbeille"].as_array().unwrap().len()), (json!(["b"]), json!([]), 1));

    // Le téléphone, par le code affiché sur le PC.
    let t = moteur(&g, &tel);
    assert_eq!(t.appeler("etat", &json!({})).unwrap(), json!({ "genre": "chiffree", "ouverte": false }));
    let j = m.appeler("jumelage.creer", &json!({})).unwrap();
    assert_eq!(m.appeler("jumelage.attendre", &json!({})).unwrap(), Value::Null);
    let d = t.appeler("demande.envoyer", &json!({ "code": j["code"], "nom": "Téléphone" })).unwrap();
    assert_eq!(t.appeler("demande.finir", &json!({})).unwrap(), json!(false));
    assert_eq!(m.appeler("jumelage.attendre", &json!({})).unwrap(), json!({ "nom": "Téléphone", "chiffres": d["chiffres"] }));
    m.appeler("jumelage.accepter", &json!({})).unwrap();
    assert_eq!(t.appeler("demande.finir", &json!({})).unwrap(), json!(true));
    assert_eq!(t.appeler("charger", &json!({})).unwrap()["fiches"][0]["infos"]["titre"], "A");

    // Redémarrer sans réseau.
    g.0.lock().unwrap().coupe = true;
    let t = moteur(&g, &tel);
    assert_eq!(t.appeler("etat", &json!({})).unwrap(), json!({ "genre": "chiffree", "ouverte": true }));
    assert_eq!(t.appeler("charger", &json!({ "cache": true })).unwrap()["fiches"].as_array().unwrap().len(), 1);
    assert_eq!(t.appeler("charger", &json!({})).unwrap()["hors_ligne"], true);
    g.0.lock().unwrap().coupe = false;
    // Se déconnecter efface la clé et les copies ; la phrase rouvre tout.
    t.appeler("fermer", &json!({})).unwrap();
    assert_eq!(t.appeler("etat", &json!({})).unwrap(), json!({ "genre": "chiffree", "ouverte": false }));
    assert!(std::fs::read_dir(tel.hote.donnees.join("archives")).unwrap().next().is_none());
    t.appeler("ouvrir.phrase", &json!({ "phrase": phrase, "nom": "Téléphone" })).unwrap();
    assert_eq!(t.appeler("verifier", &json!({})).unwrap(), json!([]));
    t.appeler("alleger", &json!({})).unwrap();
    assert!(m.appeler("charger", &json!({})).unwrap()["recul"].is_null());
    for x in ["", "enregistrer", "Etat", "../etat"] { assert_eq!(m.appeler(x, &json!({})).unwrap_err().genre, "interdit"); }
}
