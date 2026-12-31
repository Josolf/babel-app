//! babel : l'archive chiffrée, sans l'app. Un seul fichier, rien à installer.
mod lieu;
use babel_moteur::api::{Monde, Moteur};
use babel_moteur::archive::{Archive, Changement, Hote, PieceVoulue, SourcePiece, Vue};
use babel_moteur::cache::Cache;
use babel_moteur::erreur::{Erreur, Res};
use babel_moteur::etat::{id_valide, iso, maintenant, rayon_valide, Carte};
use babel_moteur::lieu::dossier::Dossier;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::io::{BufRead, IsTerminal, Write};
use std::path::{Path, PathBuf};
use std::sync::Arc;

const AIDE: &str = "babel : lire et remplir une bibliothèque Babel chiffrée

  babel ouvrir <compte/depot>         Ajouter cet ordinateur, avec un code affiché par un autre appareil ou les huit mots
  babel rayons                        Les rayons et leur nombre de fiches
  babel lister [rayon]                Les fiches, sous-rayons compris
  babel chercher <mots>               Titre, résumé, étiquettes ; ajouter --partout pour lire aussi les textes
  babel lire <fiche>                  Le texte d'une fiche et ses fichiers
  babel prendre <fiche> [fichier]     Enregistrer un fichier joint, ou tous, dans le dossier courant (ou --vers <dossier>)
  babel ajouter --rayon <rayon> --titre <titre> --resume <phrase>
                [--texte <fichier.md>] [--lien <https://…>] [--etiquettes a,b] [--fichier <chemin>]...
  babel verifier                      Relire et déchiffrer toute l'archive
  babel exporter <dossier>            Tout écrire en clair : dossiers, textes, images, fichiers et pages à lire
  babel fermer                        Oublier la clé sur cet ordinateur

  --copie <dossier>    Lire une copie de l'archive rangée dans un dossier, avec les huit mots. Rien n'est modifié ni gardé.
  --json               Des réponses pour un autre programme

Le jeton de GitHub vient de la variable BABEL_JETON, sinon de GitHub CLI. BABEL_PHRASE peut donner les huit mots.";

struct Muet;
impl Monde for Muet {
    fn avancer(&self, _: &str, _: u64, _: u64) {}
    fn choisi(&self, chemin: &str) -> Res<PathBuf> { Ok(chemin.into()) }
}
/// L'erreur en français. Les phrases viennent de noyau/textes, comme dans l'app.
fn phrase(e: &Erreur) -> String {
    let m: BTreeMap<String, String> = serde_json::from_str(include_str!("messages.json")).unwrap_or_default();
    m.get(e.code).map_or_else(|| e.code.into(), |s| s.replace("{}", e.valeur.as_deref().unwrap_or("")).trim().into())
}
type Fini<T = ()> = Result<T, String>;
fn dit<T>(r: Res<T>) -> Fini<T> { r.map_err(|e| phrase(&e)) }

#[derive(Default)]
struct Demande { mots: Vec<String>, options: BTreeMap<String, Vec<String>> }
impl Demande {
    fn lire(l: impl Iterator<Item = String>) -> Fini<Self> {
        let (mut d, mut l) = (Self::default(), l);
        while let Some(x) = l.next() {
            match x.strip_prefix("--") {
                Some(o @ ("json" | "partout" | "aide")) => { d.options.entry(o.into()).or_default(); }
                Some(o @ ("rayon" | "titre" | "resume" | "texte" | "lien" | "etiquettes" | "fichier" | "vers" | "copie" | "nom")) => { let v = l.next().ok_or(format!("Il manque la valeur de --{o}."))?; d.options.entry(o.into()).or_default().push(v); }
                Some(o) => return Err(format!("Option inconnue : --{o}. « babel » seul montre l'aide.")),
                None => d.mots.push(x),
            }
        }
        Ok(d)
    }
    fn a(&self, o: &str) -> bool { self.options.contains_key(o) }
    fn une(&self, o: &str) -> Option<&str> { self.options.get(o)?.last().map(String::as_str) }
    fn voulue(&self, o: &str) -> Fini<&str> { self.une(o).filter(|v| !v.trim().is_empty()).ok_or(format!("Il manque --{o}.")) }
    fn mot(&self, i: usize, quoi: &str) -> Fini<&str> { self.mots.get(i).map(String::as_str).ok_or(format!("Il manque {quoi}.")) }
}

fn demander(question: &str) -> Fini<String> {
    eprint!("{question} ");
    let _ = std::io::stderr().flush();
    let mut s = String::new();
    std::io::stdin().lock().read_line(&mut s).map_err(|e| e.to_string())?;
    if s.trim().is_empty() { Err("Rien n'a été tapé.".into()) } else { Ok(s.trim().into()) }
}
fn huit_mots() -> Fini<String> { std::env::var("BABEL_PHRASE").ok().filter(|p| !p.trim().is_empty()).map_or_else(|| demander("Les huit mots :"), Ok) }

/// Les données de l'outil, à part de celles de l'app : sa clé est la sienne, et se retire comme celle d'un autre appareil.
fn donnees() -> Fini<PathBuf> {
    if let Some(d) = std::env::var_os("BABEL_CLI_DONNEES") { return Ok(d.into()); }
    let base = if cfg!(windows) { std::env::var_os("LOCALAPPDATA").map(PathBuf::from) } else { std::env::var_os("XDG_DATA_HOME").map(PathBuf::from).or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share"))) };
    Ok(base.ok_or("Aucun dossier de données sur ce système.")?.join("babel-cli"))
}
fn hote(d: &Path, coffre: Arc<dyn babel_moteur::archive::Coffre>) -> Hote { Hote { coffre, donnees: d.into(), cache: Arc::new(Cache::new(d.join("cache"), 100 << 20)), travail: d.join("travail") } }
fn moteur(depot: &str) -> Fini<Moteur> {
    let d = donnees()?;
    Ok(Moteur::new(hote(&d, Arc::new(lieu::Cles(d.clone()))), Arc::new(Muet), Arc::new(dit(lieu::Reseau::new(depot))?), depot))
}
fn depot_retenu() -> Fini<String> { std::fs::read_to_string(donnees()?.join("depot")).map(|s| s.trim().into()).map_err(|_| "Aucune bibliothèque ouverte ici. Commencer par : babel ouvrir <compte/depot>".into()) }

/// Le dossier d'une lecture sans trace, effacé à la fin.
struct Passage(PathBuf);
impl Drop for Passage { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); } }

fn archive(d: &Demande) -> Fini<(Arc<Archive>, Option<Passage>)> {
    if let Some(c) = d.une("copie") {
        if !Path::new(c).join("catalogue.json").is_file() { return Err(format!("« {c} » ne contient pas d'archive Babel.")); }
        let p = Passage(std::env::temp_dir().join(format!("babel-{}", std::process::id())));
        let a = dit(Archive::ouvrir_phrase(Box::new(Dossier::new(c)), hote(&p.0, Arc::new(lieu::Aucune)), &huit_mots()?, None))?;
        return Ok((Arc::new(a), Some(p)));
    }
    let m = moteur(&depot_retenu()?)?;
    let e = dit(m.appeler("etat", &Value::Null))?;
    if e["ouverte"] != true { return Err("La bibliothèque n'est plus ouverte ici. La rouvrir avec : babel ouvrir <compte/depot>".into()); }
    Ok((dit(m.archive())?, None))
}
fn charger(a: &Archive) -> Fini<Arc<Vue>> {
    let v = dit(a.charger(false))?;
    if v.hors_ligne { eprintln!("Hors ligne : ce qui suit date de la dernière lecture."); }
    if v.recul.is_some() { return Err(phrase(&Erreur::autre("archiveReculee"))); }
    Ok(v)
}

fn sobre(s: &str) -> String {
    s.to_lowercase().chars().map(|c| match c { 'à' | 'â' | 'ä' | 'á' | 'ã' => 'a', 'ç' => 'c', 'é' | 'è' | 'ê' | 'ë' => 'e', 'î' | 'ï' | 'í' => 'i', 'ô' | 'ö' | 'ó' | 'õ' => 'o', 'ù' | 'û' | 'ü' | 'ú' => 'u', 'ÿ' => 'y', 'ñ' => 'n', '’' => '\'', c => c }).collect::<String>().replace('œ', "oe").replace('æ', "ae")
}
fn info<'a>(c: &'a Carte, cle: &str) -> &'a str { c.infos.get(cle).and_then(Value::as_str).unwrap_or_default() }
fn montrer(l: &[&Carte], d: &Demande) {
    if d.a("json") { println!("{}", json!(l)); return; }
    for c in l { println!("{}\n    {}/{}\n    {}", info(c, "titre"), c.rayon, c.id, info(c, "resume")); }
    eprintln!("{} fiche{}", l.len(), if l.len() > 1 { "s" } else { "" });
}
/// Désignée par son identifiant, son chemin complet, ou son titre exact.
fn trouver<'a>(v: &'a Vue, quoi: &str) -> Fini<&'a Carte> {
    let id = quoi.trim_end_matches('/').rsplit('/').next().unwrap_or(quoi);
    v.contenu.fiches.get(id).or_else(|| v.contenu.fiches.values().find(|c| sobre(info(c, "titre")) == sobre(quoi))).ok_or(format!("Aucune fiche « {quoi} ». babel chercher aide à la retrouver."))
}
fn suivre(quoi: &'static str) -> impl Fn(u64, u64) -> bool + Sync {
    let ecran = std::io::stderr().is_terminal();
    move |fait, total| { if ecran && total > 0 { eprint!("\r{quoi} : {fait} sur {total}   "); if fait == total { eprintln!(); } } true }
}
/// Le contenu d'une fiche ne pilote pas le terminal : les signes de commande sont montrés, pas exécutés.
fn affichable(s: &str) -> String { s.chars().map(|c| if c.is_control() && c != '\n' && c != '\t' { '·' } else { c }).collect() }

fn ouvrir(d: &Demande) -> Fini {
    let depot = d.mot(1, "le dépôt, sous la forme compte/depot")?;
    let m = moteur(depot)?;
    let e = dit(m.appeler("etat", &Value::Null))?;
    if e["genre"] != "chiffree" { return Err("Ce dépôt ne contient pas d'archive chiffrée. Elle se crée depuis l'app.".into()); }
    if e["ouverte"] != true {
        let nom = d.une("nom").map(String::from).or_else(|| std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).ok()).map_or("Ligne de commande".into(), |n| format!("{n}, ligne de commande"));
        let s = match std::env::var("BABEL_PHRASE") { Ok(p) if !p.trim().is_empty() => p, _ => demander("Dans l'app : Réglages, Appareils, Ajouter un appareil. Taper ici le code affiché, ou les huit mots :")? };
        if s.split_whitespace().count() >= 8 { dit(m.appeler("ouvrir.phrase", &json!({ "phrase": s, "nom": nom })))?; } else {
            let code: String = s.chars().filter(char::is_ascii_alphanumeric).collect::<String>().to_uppercase();
            let r = dit(m.appeler("demande.envoyer", &json!({ "code": code, "nom": nom })))?;
            eprintln!("Vérifier que l'autre appareil affiche aussi {}, puis y accepter.", r["chiffres"].as_str().unwrap_or(""));
            let mut essais = 0;
            while dit(m.appeler("demande.finir", &Value::Null))? != true { essais += 1; if essais > 100 { return Err(phrase(&Erreur::autre("codeExpire"))); } std::thread::sleep(std::time::Duration::from_secs(3)); }
        }
    }
    let f = donnees()?.join("depot");
    std::fs::create_dir_all(f.parent().expect("dans les données")).and_then(|_| std::fs::write(f, depot)).map_err(|e| e.to_string())?;
    println!("La bibliothèque est ouverte sur cet ordinateur.");
    Ok(())
}

/// « Détartrer la cafetière » devient « detartrer-la-cafetiere ».
fn identifiant(titre: &str) -> String {
    let s: String = sobre(titre).chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    let mut s = s.split('-').filter(|x| !x.is_empty()).collect::<Vec<_>>().join("-");
    s.truncate(60);
    s.trim_end_matches('-').into()
}
/// L'en-tête d'une fiche. Un texte entre guillemets JSON est aussi du YAML : aucun titre ne peut casser l'en-tête.
fn composer(infos: &Map<String, Value>, guide: &str) -> String {
    let mut s = String::from("---\n");
    for k in ["titre", "resume", "etiquettes", "source", "ajoute_le"] { if let Some(v) = infos.get(k) { s += &format!("{k}: {v}\n"); } }
    s + "etat: actif\npartage: prive\n---\n\n" + guide.trim() + "\n"
}
fn ajouter(d: &Demande) -> Fini {
    let (rayon, titre, resume) = (d.voulue("rayon")?.trim(), d.voulue("titre")?.trim(), d.voulue("resume")?.trim());
    if !rayon_valide(rayon) { return Err("Le rayon s'écrit en minuscules sans accent : notes, ou jeux/mods.".into()); }
    if resume.chars().count() > 200 { return Err("Le résumé dépasse 200 signes.".into()); }
    let guide = match d.une("texte") { Some(f) => std::fs::read_to_string(f).map_err(|e| format!("{f} : {e}"))?, None => String::new() };
    if guide.trim_start().starts_with("---") { return Err("Le texte a déjà un en-tête. Le retirer : l'outil écrit le sien.".into()); }
    let mut infos = Map::from_iter([("titre".to_string(), json!(titre)), ("resume".into(), json!(resume))]);
    let etiquettes: Vec<&str> = d.une("etiquettes").unwrap_or("").split(',').map(str::trim).filter(|x| !x.is_empty()).collect();
    if !etiquettes.is_empty() { infos.insert("etiquettes".into(), json!(etiquettes)); }
    let fichiers = d.options.get("fichier").cloned().unwrap_or_default();
    infos.insert("source".into(), match d.une("lien") {
        Some(u) if !u.starts_with("https://") || u.contains(char::is_whitespace) => return Err("Le lien doit commencer par https://.".into()),
        Some(u) => json!({ "type": "lien", "url": u }),
        None if !fichiers.is_empty() => json!({ "type": "fichiers" }),
        None => json!({ "type": "aucune" }),
    });
    infos.insert("ajoute_le".into(), json!(&iso(maintenant())[..10]));
    let mut pieces = vec![];
    for f in &fichiers {
        let nom = Path::new(f).file_name().map(|n| n.to_string_lossy().into_owned()).filter(|_| Path::new(f).is_file()).ok_or(format!("Fichier introuvable : {f}"))?;
        pieces.push(PieceVoulue { nom: format!("fichiers/{nom}"), source: SourcePiece::Fichier(f.into()) });
    }
    if d.a("copie") { return Err("Une copie se lit seulement. Rien n'a été ajouté.".into()); }
    let (a, _p) = archive(d)?;
    let v = charger(&a)?;
    let base = Some(identifiant(titre)).filter(|i| id_valide(i)).unwrap_or("fiche".into());
    let id = (1..).map(|n| if n == 1 { base.clone() } else { format!("{base}-{n}") }).find(|i| !v.contenu.fiches.contains_key(i)).expect("un nom reste libre");
    let texte = composer(&infos, &guide);
    dit(a.publier(vec![Changement::Fiche { id: id.clone(), rayon: rayon.into(), base: None, infos, texte, pieces }], &suivre("Envoi")))?;
    println!("{rayon}/{id}");
    Ok(())
}

fn prendre(d: &Demande) -> Fini {
    let (a, _p) = archive(d)?;
    let v = charger(&a)?;
    let c = trouver(&v, d.mot(1, "la fiche")?)?;
    let f = dit(a.fiche(&c.id, &c.jeton))?;
    let voulu = d.mots.get(2);
    let l: Vec<_> = f.pieces.iter().filter(|p| voulu.is_none_or(|n| p.nom == *n || p.nom.rsplit('/').next() == Some(n))).collect();
    if l.is_empty() { return Err(match voulu { Some(n) => format!("« {n} » n'est pas dans cette fiche."), None => "Cette fiche n'a pas de fichier.".into() }); }
    let vers = PathBuf::from(d.une("vers").unwrap_or("."));
    std::fs::create_dir_all(&vers).map_err(|e| e.to_string())?;
    for p in l {
        let q = vers.join(babel_moteur::export::nom_sur(p.nom.rsplit('/').next().unwrap_or(&p.nom)));
        if q.exists() { return Err(format!("{} existe déjà. Rien n'a été remplacé.", q.display())); }
        dit(a.enregistrer(&c.id, &c.jeton, &p.nom, &q, &suivre("Réception")))?;
        println!("{}", q.display());
    }
    Ok(())
}

fn faire(d: &Demande) -> Fini {
    let Some(quoi) = d.mots.first().filter(|_| !d.a("aide")) else { println!("{AIDE}"); return Ok(()) };
    match quoi.as_str() {
        "aide" => println!("{AIDE}"),
        "ouvrir" => ouvrir(d)?,
        "ajouter" => ajouter(d)?,
        "prendre" => prendre(d)?,
        "fermer" => { let m = moteur(&depot_retenu()?)?; let _ = m.appeler("etat", &Value::Null); dit(m.appeler("fermer", &Value::Null))?; let _ = std::fs::remove_dir_all(donnees()?); println!("La clé et les copies ont quitté cet ordinateur. Penser à retirer l'appareil depuis l'app."); }
        "rayons" | "lister" | "chercher" | "lire" | "verifier" | "exporter" => {
            // Une demande mal écrite se voit avant d'attendre le réseau.
            if quoi == "chercher" { d.mot(1, "ce qu'il faut chercher")?; }
            if quoi == "lire" { d.mot(1, "la fiche")?; }
            if quoi == "exporter" { d.mot(1, "le dossier où écrire")?; }
            let (a, _p) = archive(d)?;
            let v = charger(&a)?;
            let f = &v.contenu.fiches;
            match quoi.as_str() {
                "rayons" => {
                    let mut n = BTreeMap::<&str, usize>::new();
                    for c in f.values() { for i in c.rayon.match_indices('/').map(|(i, _)| i).chain([c.rayon.len()]) { *n.entry(&c.rayon[..i]).or_default() += 1; } }
                    if d.a("json") { println!("{}", json!(n)); } else { for (r, n) in n { println!("{n:>6}  {r}"); } }
                }
                "lister" => {
                    let r = d.mots.get(1).map(|r| r.trim_matches('/'));
                    let mut l: Vec<&Carte> = f.values().filter(|c| r.is_none_or(|r| c.rayon == r || c.rayon.strip_prefix(r).is_some_and(|x| x.starts_with('/')))).collect();
                    l.sort_by_key(|c| (c.rayon.clone(), sobre(info(c, "titre"))));
                    montrer(&l, d);
                }
                "chercher" => {
                    let mots: Vec<String> = d.mots[1..].iter().flat_map(|m| m.split_whitespace()).map(sobre).collect();
                    let mut l = vec![];
                    for c in f.values() {
                        let t = sobre(info(c, "titre"));
                        let mut tout = format!("{t}\n{}\n{}\n{}/{}", sobre(info(c, "resume")), sobre(&c.infos.get("etiquettes").map(Value::to_string).unwrap_or_default()), c.rayon, c.id);
                        if d.a("partout") && !mots.iter().all(|m| tout.contains(m)) { tout += &sobre(&dit(a.fiche(&c.id, &c.jeton))?.texte); }
                        if mots.iter().all(|m| tout.contains(m)) { l.push((mots.iter().filter(|m| !t.contains(*m)).count(), t, c)); }
                    }
                    l.sort_by(|a, b| (a.0, &a.1).cmp(&(b.0, &b.1)));
                    montrer(&l.iter().map(|x| x.2).collect::<Vec<_>>(), d);
                }
                "lire" => {
                    let c = trouver(&v, &d.mots[1])?;
                    let x = dit(a.fiche(&c.id, &c.jeton))?;
                    if d.a("json") { println!("{}", json!({ "id": c.id, "rayon": c.rayon, "infos": c.infos, "texte": x.texte, "fichiers": x.pieces.iter().map(|p| json!({ "nom": p.nom, "taille": p.taille })).collect::<Vec<_>>() })); }
                    else { println!("{}", affichable(&x.texte)); for p in &x.pieces { println!("{} ({} octets)", affichable(&p.nom), p.taille); } }
                }
                "verifier" => {
                    let l = dit(a.verifier(&suivre("Vérification")))?;
                    for (id, e) in &l { println!("{id} : {}", phrase(e)); }
                    if !l.is_empty() { return Err(format!("{} fiche(s) à regarder.", l.len())); }
                    println!("{} fiches lisibles et intactes.", f.len());
                }
                _ => {
                    let dans = Path::new(&d.mots[1]);
                    std::fs::create_dir_all(dans).map_err(|e| e.to_string())?;
                    let b = dit(babel_moteur::export::exporter(&a, dans, &suivre("Export")))?;
                    eprintln!("{} fiches et {} fichiers, en clair : ce dossier se lit sans mot de passe.", b.fiches, b.fichiers);
                    println!("{}", b.dossier.display());
                }
            }
        }
        x => return Err(format!("Commande inconnue : {x}. « babel » seul montre l'aide.")),
    }
    Ok(())
}
fn main() {
    if let Err(e) = Demande::lire(std::env::args().skip(1)).and_then(|d| faire(&d)) { eprintln!("{e}"); std::process::exit(1); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fiche_bien_ecrite() {
        assert_eq!(identifiant("Détartrer la cafetière : œuf & co"), "detartrer-la-cafetiere-oeuf-co");
        let i = Map::from_iter([("titre".to_string(), json!("Un \"titre\" : piégé\n---")), ("source".into(), json!({ "type": "aucune" }))]);
        assert_eq!(composer(&i, " Texte.\n\n"), "---\ntitre: \"Un \\\"titre\\\" : piégé\\n---\"\nsource: {\"type\":\"aucune\"}\netat: actif\npartage: prive\n---\n\nTexte.\n");
    }
    #[test]
    fn options_lues() {
        let d = Demande::lire(["ajouter", "--fichier", "a", "--fichier", "b", "--json"].map(String::from).into_iter()).unwrap();
        assert!(d.a("json") && d.options["fichier"] == ["a", "b"] && d.mots == ["ajouter"]);
        assert!(Demande::lire(["--rien".to_string()].into_iter()).is_err() && Demande::lire(["--vers".to_string()].into_iter()).is_err());
    }
}
