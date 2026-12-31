//! Mesures sur 10 000 fiches inventées, aux longueurs de vraies fiches (titre et résumé : 80 caractères en moyenne) : cargo run --release --example mesure
use babel_moteur::archive::{Archive, Changement, Coffre, Creation, Hote, PieceVoulue, SourcePiece};
use babel_moteur::cache::Cache;
use babel_moteur::erreur::Res;
use babel_moteur::lieu::dossier::Dossier;
use serde_json::json;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Instant;

#[derive(Default)]
struct Memoire(Mutex<Option<String>>);
impl Coffre for Memoire {
    fn lire(&self, _: &str) -> Option<String> { self.0.lock().unwrap().clone() }
    fn ecrire(&self, _: &str, v: &str) -> Res<()> { *self.0.lock().unwrap() = Some(v.into()); Ok(()) }
    fn oublier(&self, _: &str) -> Res<()> { *self.0.lock().unwrap() = None; Ok(()) }
}
fn poids(p: &Path) -> (u64, u64) { std::fs::read_dir(p).into_iter().flatten().flatten().fold((0, 0), |(n, t), f| { let m = f.metadata().unwrap(); if m.is_dir() { let (a, b) = poids(&f.path()); (n + a, t + b) } else { (n + 1, t + m.len()) } }) }

fn main() {
    let combien: usize = std::env::args().nth(1).and_then(|x| x.parse().ok()).unwrap_or(10_000);
    // Un dossier en deuxième : l'archive y reste, pour l'essayer dans l'app.
    let garder = std::env::args().nth(2);
    let dir = garder.as_ref().map(std::path::PathBuf::from).unwrap_or_else(|| std::env::temp_dir().join(format!("babel-mesure-{}", std::process::id())));
    let hote = |n: &str| Hote { coffre: Arc::new(Memoire::default()), donnees: dir.join(n).join("d"), cache: Arc::new(Cache::new(dir.join(n).join("c"), 300 << 20)), travail: dir.join(n).join("t") };
    let mots: Vec<&str> = include_str!("../src/mots-fr.txt").lines().collect();
    let mut g = 88_172_645_463_325_252u64;
    let mut tirer = |n: usize| { g ^= g << 13; g ^= g >> 7; g ^= g << 17; (g % n as u64) as usize };
    let mut phrase = |n: usize| (0..n).map(|_| { let x = tirer(2048); mots[x * x / 2048] }).collect::<Vec<_>>().join(" ");
    let rayons = ["logiciels", "tutoriels", "jeux/mods/minecraft", "jeux/astuces", "cuisine/desserts", "notes", "sites", "procedures", "maison/entretien", "modeles-3d"];
    let fiche = |i: usize, base: Option<String>, phrase: &mut dyn FnMut(usize) -> String| {
        let (titre, resume) = (phrase(2), phrase(8));
        Changement::Fiche { id: format!("{}-{i}", titre.replace(' ', "-")), rayon: rayons[i % 10].into(), base,
            infos: json!({ "titre": titre, "resume": resume, "etiquettes": [mots[i % 60], mots[i % 37]], "source": { "type": "aucune" }, "ajoute_le": "2026-12-31", "images": 2 }).as_object().unwrap().clone(),
            texte: format!("---\ntitre: {titre}\nresume: {resume}\n---\n\n{}", phrase(150)), pieces: vec![] }
    };
    let c = Creation::preparer();
    let ph = c.phrase.clone();
    let a = c.publier(Box::new(Dossier::new(dir.join("lieu"))), hote("a"), "PC").unwrap();
    let t = Instant::now();
    for l in (0..combien).collect::<Vec<_>>().chunks(1000) { a.publier(l.iter().map(|i| fiche(*i, None, &mut phrase)).collect(), &|_, _| true).unwrap(); }
    println!("écrire {combien} fiches : {:?}", t.elapsed());
    a.menage().unwrap();
    let v = a.vue().unwrap();
    let etat: u64 = v.tete.objets().map(|n| std::fs::metadata(dir.join("lieu").join(babel_moteur::lieu::chemin_objet(n))).unwrap().len()).sum::<u64>() + std::fs::metadata(dir.join("lieu/tete.age")).unwrap().len();
    println!("premier démarrage : {} Ko pour connaître toute la bibliothèque", etat / 1024);
    let (n, total) = poids(&dir.join("lieu"));
    println!("archive : {n} fichiers, {:.1} Mo", total as f64 / 1048576.);
    let id = a.identifiant();
    let b = Archive::ouvrir_phrase(Box::new(Dossier::new(dir.join("lieu"))), hote("b"), &ph, Some("Téléphone")).unwrap();
    let h = hote("b");
    drop(b);
    let _ = (id, h);
    let t = Instant::now();
    let r = Archive::ouvrir_phrase(Box::new(Dossier::new(dir.join("lieu"))), hote("c"), &ph, None).unwrap();
    println!("phrase de secours : {:?}", t.elapsed());
    let t = Instant::now();
    r.charger(false).unwrap();
    println!("premier chargement : {:?}", t.elapsed());
    let t = Instant::now();
    r.charger(false).unwrap();
    println!("rien n'a changé : {:?}", t.elapsed());
    let (_, avant) = poids(&dir.join("lieu"));
    let (mut plus, t) = (0i64, Instant::now());
    let ids: Vec<(String, String)> = a.charger(false).unwrap().contenu.fiches.values().take(100).map(|c| (c.id.clone(), c.jeton.clone())).collect();
    for (id, j) in &ids {
        let Changement::Fiche { infos, texte, rayon, .. } = fiche(3, None, &mut phrase) else { unreachable!() };
        a.publier(vec![Changement::Fiche { id: id.clone(), rayon, base: Some(j.clone()), infos, texte, pieces: vec![] }], &|_, _| true).unwrap();
        // Dans l'historique de git, chaque tête compte.
        plus += std::fs::metadata(dir.join("lieu/tete.age")).unwrap().len() as i64;
    }
    println!("100 modifications : {:?}, + {} Ko dans l'historique", t.elapsed(), (poids(&dir.join("lieu")).1 as i64 - avant as i64 + plus) / 1024);
    let image: Vec<u8> = (0..400_000u32).map(|i| (i.wrapping_mul(2_654_435_761) >> 11) as u8).collect();
    let t = Instant::now();
    a.publier(vec![Changement::Fiche { id: "image".into(), rayon: "notes".into(), base: None, infos: Default::default(), texte: "x".into(), pieces: vec![PieceVoulue { nom: "images/a.webp".into(), source: SourcePiece::Octets(image) }] }], &|_, _| true).unwrap();
    let j = a.vue().unwrap().contenu.fiches["image"].jeton.clone();
    print!("image de 400 Ko : écrire {:?}", t.elapsed());
    let t = Instant::now();
    a.piece("image", &j, "images/a.webp").unwrap();
    println!(", relire {:?}", t.elapsed());
    if garder.is_some() { println!("phrase : {ph}"); } else { std::fs::remove_dir_all(dir).unwrap(); }
}
