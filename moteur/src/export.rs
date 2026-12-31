//! Toute l'archive en clair, dans un dossier ordinaire : lisible sans Babel, avec un éditeur de texte ou un navigateur.
use crate::archive::{en_parallele, Archive};
use crate::erreur::{Erreur, Res};
use crate::etat::{grand, iso, maintenant, Carte};
use crate::lieu::Suivi;
use pulldown_cmark::{html, CowStr, Event, Options, Parser, Tag, TagEnd};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

pub struct Bilan { pub dossier: PathBuf, pub fiches: usize, pub fichiers: usize }

/// Windows refuse les chemins de plus de 260 signes dans beaucoup de programmes.
const CHEMIN_MAX: usize = 240;

/// Un nom que tous les systèmes acceptent : ni signe interdit, ni nom réservé par Windows, ni point final.
pub fn nom_sur(nom: &str) -> String {
    let mut s: String = nom.chars().map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '_' } else { c }).collect();
    s.truncate(s.trim_end_matches(['.', ' ']).len());
    let tete = s.split('.').next().unwrap_or("").trim().to_ascii_lowercase();
    let numero = |d: &str| tete.strip_prefix(d).is_some_and(|n| n.len() == 1 && n.as_bytes()[0].is_ascii_digit() && n != "0");
    if s.is_empty() || ["con", "prn", "aux", "nul"].contains(&tete.as_str()) || numero("com") || numero("lpt") { s.insert(0, '_'); }
    s
}
fn court(s: &str) -> String { crate::etat::empreinte(s.as_bytes())[..8].into() }
/// Raccourcit un nom de fichier sans toucher à son extension. Quatre signes de son empreinte évitent deux noms égaux.
fn raccourcir(nom: &str, max: usize) -> String {
    if nom.encode_utf16().count() <= max { return nom.into(); }
    let ext = nom.rfind('.').filter(|i| nom.len() - i <= 12).map_or("", |i| &nom[i..]);
    let mut debut: String = nom.chars().take(max.saturating_sub(ext.len() + 9).max(1)).collect();
    while debut.encode_utf16().count() + ext.len() + 9 > max && debut.pop().is_some() {}
    format!("{debut}~{}{ext}", court(nom))
}

/// Le dossier de chaque fiche. Un rayon trop profond est rangé sous son premier niveau, avec une marque courte.
fn dossiers(cartes: &[&Carte], place: usize) -> HashMap<String, String> {
    cartes.iter().map(|c| {
        let entier = c.rayon.split('/').chain([c.id.as_str()]).map(nom_sur).collect::<Vec<_>>().join("/");
        let d = if entier.len() + 60 <= place { entier } else { format!("{}/~{}/{}", nom_sur(&raccourcir(grand(&c.rayon), 24)), court(&c.rayon), nom_sur(&raccourcir(&c.id, 40))) };
        (c.id.clone(), d)
    }).collect()
}
fn encoder(chemin: &str) -> String { chemin.bytes().map(|b| if b.is_ascii_alphanumeric() || b"/-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn decoder(s: &str) -> String {
    let (b, mut v, mut i) = (s.as_bytes(), vec![], 0);
    while i < b.len() {
        match (b[i] == b'%').then(|| s.get(i + 1..i + 3).and_then(|h| u8::from_str_radix(h, 16).ok())).flatten() { Some(x) => { v.push(x); i += 3; } None => { v.push(b[i]); i += 1; } }
    }
    String::from_utf8(v).unwrap_or_else(|_| s.into())
}

/// La fiche où mène un lien, écrit « fiche:mon-id » ou « ../mon-id/README.md ». La même règle que dans l'app.
fn fiche_visee(cible: &str) -> Option<&str> {
    let net = cible.split('#').next()?;
    if let Some(id) = net.strip_prefix("fiche:") { return Some(id); }
    let mut reste = net;
    while let Some(r) = reste.strip_prefix("../") { reste = r; }
    if reste.len() == net.len() { return None; }
    reste.strip_suffix("README.md").unwrap_or(reste).trim_end_matches('/').rsplit('/').next().filter(|x| crate::etat::id_valide(x))
}
/// Un lien d'une fiche, une fois en dossiers. `page` : vers la page à lire plutôt que vers le texte.
fn cible(lien: &str, ici: &str, ou: &HashMap<String, String>, renommes: &HashMap<String, String>, page: bool) -> Option<String> {
    if let Some(d) = fiche_visee(lien).and_then(|id| ou.get(id)) { return Some(format!("{}{}/{}", "../".repeat(ici.split('/').count()), encoder(d), if page { "index.html" } else { "README.md" })); }
    renommes.get(decoder(lien.trim_start_matches("./")).as_str()).map(|n| encoder(n))
}
/// Le texte d'une fiche, ses liens ajustés aux dossiers. Tout le reste est rendu à l'octet près.
fn ajuster(texte: &str, nouveau: impl Fn(&str) -> Option<String>) -> String {
    let (mut r, mut reste) = (String::with_capacity(texte.len()), texte);
    while let Some(i) = reste.find("](") {
        let (avant, apres) = reste.split_at(i + 2);
        r.push_str(avant);
        let (ouvre, dedans) = apres.strip_prefix('<').map_or(("", apres), |x| ("<", x));
        let fin = dedans.find(|c: char| if ouvre.is_empty() { c == ')' || c.is_whitespace() } else { c == '>' }).unwrap_or(dedans.len());
        r.push_str(ouvre);
        r.push_str(&nouveau(&dedans[..fin]).unwrap_or_else(|| dedans[..fin].into()));
        reste = &dedans[fin..];
    }
    r + reste
}

fn echapper(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;") }
/// Le guide en HTML. Le HTML écrit dans une fiche est montré, pas exécuté ; une image distante devient un lien.
fn en_html(guide: &str, nouveau: impl Fn(&str) -> Option<String>) -> String {
    let adresse = |u: CowStr| -> String {
        let u = nouveau(&u).unwrap_or_else(|| u.to_string());
        let genre = u.split(['/', '#', '?']).next().unwrap_or("").split_once(':').map(|(g, _)| g.to_ascii_lowercase());
        if genre.is_none_or(|g| ["http", "https", "mailto"].contains(&g.as_str())) { u } else { "#".into() }
    };
    let mut distantes = 0;
    let l = Parser::new_ext(guide, Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH | Options::ENABLE_TASKLISTS).filter_map(|e| Some(match e {
        Event::Html(x) | Event::InlineHtml(x) => { if x.trim_start().starts_with("<!--") { return None; } Event::Text(x) }
        Event::Start(Tag::Link { link_type, dest_url, title, id }) => Event::Start(Tag::Link { link_type, dest_url: adresse(dest_url).into(), title, id }),
        Event::Start(Tag::Image { link_type, dest_url, title, id }) => {
            if dest_url.contains(':') || distantes > 0 { distantes += 1; Event::Start(Tag::Link { link_type, dest_url: adresse(dest_url).into(), title, id }) } else { Event::Start(Tag::Image { link_type, dest_url: adresse(dest_url).into(), title, id }) }
        }
        Event::End(TagEnd::Image) if distantes > 0 => { distantes -= 1; Event::End(TagEnd::Link) }
        e => e,
    }));
    let mut s = String::new();
    html::push_html(&mut s, l);
    s
}
const STYLE: &str = "body{margin:0 auto;max-width:46rem;padding:2rem 1.2rem;font:1.05rem/1.6 system-ui,sans-serif;background:#1a1626;color:#f2ead8}a{color:#e8a33d}img{max-width:100%}pre{overflow:auto;padding:.8rem;background:#0002}code{font-size:.92em}table{border-collapse:collapse}td,th{border:1px solid #8888;padding:.3rem .6rem}h1,h2,h3{line-height:1.25}.resume{font-size:1.15rem}li{margin:.25rem 0}@media(prefers-color-scheme:light),print{body{background:#fff;color:#221d2e}a{color:#8a4b00}}";
fn page(titre: &str, corps: &str) -> String {
    format!("<!doctype html>\n<html lang=\"fr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'\"><title>{}</title><style>{STYLE}</style>\n{corps}\n</html>\n", echapper(titre))
}
fn mot<'a>(c: &'a Carte, cle: &str) -> &'a str { c.infos.get(cle).and_then(Value::as_str).unwrap_or_default() }
fn titre(c: &Carte) -> &str { Some(mot(c, "titre")).filter(|t| !t.is_empty()).unwrap_or(&c.id) }
/// Le nom d'un rayon : celui choisi par la personne, sinon celui du dossier.
fn nom_rayon(r: &str, rayons: &BTreeMap<String, Value>) -> String {
    if let Some(n) = rayons.get(r).and_then(|v| v["nom"].as_str()).filter(|n| !n.is_empty()) { return n.into(); }
    match r { "procedures" => return "Procédures".into(), "modeles-3d" => return "Modèles 3D".into(), _ => {} }
    let s = r.rsplit('/').next().unwrap_or(r).replace('-', " ");
    let mut c = s.chars();
    c.next().map(|x| x.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
}
fn sans_entete(texte: &str) -> &str {
    let t = texte.trim_start_matches('\u{feff}');
    t.strip_prefix("---").and_then(|r| r.find("\n---").map(|i| r[i + 4..].trim_start_matches('\r').trim_start_matches('\n'))).unwrap_or(t)
}

/// Écrit l'archive dans un nouveau dossier, rangé dans `dans`. Rien n'apparaît sous son nom final tant que tout n'est pas écrit.
pub fn exporter(a: &Archive, dans: &Path, suivi: Suivi) -> Res<Bilan> {
    let v = a.charger(false)?;
    let nom = format!("Babel en clair {}", &iso(maintenant())[..10]);
    let vers = (1..).map(|n| dans.join(if n == 1 { nom.clone() } else { format!("{nom} ({n})") })).find(|p| !p.exists() && !en_cours(p).exists()).expect("un nom reste libre");
    let tmp = en_cours(&vers);
    let r = ecrire(a, &v.contenu, &tmp, suivi).and_then(|(fiches, fichiers)| { std::fs::rename(&tmp, &vers)?; Ok(Bilan { dossier: vers, fiches, fichiers }) });
    if r.is_err() { let _ = std::fs::remove_dir_all(&tmp); }
    r
}
fn en_cours(p: &Path) -> PathBuf { let mut s = p.as_os_str().to_owned(); s.push(".partiel"); s.into() }

fn ecrire(a: &Archive, contenu: &crate::etat::Contenu, vers: &Path, suivi: Suivi) -> Res<(usize, usize)> {
    std::fs::create_dir_all(vers)?;
    let absolu = std::path::absolute(vers)?.to_string_lossy().encode_utf16().count();
    let place = CHEMIN_MAX.saturating_sub(absolu + 1).max(100);
    let cartes: Vec<&Carte> = contenu.fiches.values().collect();
    let ou = dossiers(&cartes, place);
    let (fait, fichiers) = (AtomicUsize::new(0), AtomicUsize::new(0));
    en_parallele(&cartes, |c| {
        let f = a.fiche(&c.id, &c.jeton)?;
        let (ici, mut pris, mut renommes) = (&ou[&c.id], HashSet::new(), HashMap::new());
        let d = vers.join(ici);
        std::fs::create_dir_all(&d)?;
        let mut jointes = vec![];
        for p in &f.pieces {
            let mut l = p.nom.split('/').map(nom_sur).collect::<Vec<_>>().join("/");
            if ici.len() + 1 + l.encode_utf16().count() > place { let (dossier, n) = l.rsplit_once('/').unwrap_or(("", &l)); l = format!("{}/{}", dossier.split('/').next().unwrap_or(""), raccourcir(n, place.saturating_sub(ici.len() + 12).max(24))); }
            // « Photo.png » et « photo.png » ne peuvent pas cohabiter sous Windows.
            if !pris.insert(l.to_lowercase()) { let i = l.rfind('/').map_or(0, |i| i + 1); l.insert_str(i, &format!("{}-", court(&p.nom))); pris.insert(l.to_lowercase()); }
            std::fs::create_dir_all(d.join(&l).parent().expect("dans la fiche"))?;
            a.enregistrer(&c.id, &c.jeton, &p.nom, &d.join(&l), &|_, _| suivi(fait.load(Ordering::Relaxed) as u64, cartes.len() as u64))?;
            fichiers.fetch_add(1, Ordering::Relaxed);
            if !p.nom.starts_with("images/") { jointes.push(l.clone()); }
            if l != p.nom { renommes.insert(p.nom.clone(), l); }
        }
        std::fs::write(d.join("README.md"), ajuster(&f.texte, |x| cible(x, ici, &ou, &renommes, false)))?;
        let source = &c.infos.get("source").cloned().unwrap_or_default();
        let lien = source["url"].as_str().or(source["lien"].as_str()).map(String::from).or(source["depot"].as_str().map(|d| format!("https://github.com/{d}"))).filter(|u| u.starts_with("https://"));
        let mut corps = format!("<p><a href=\"{}index.html\">Toutes les fiches</a></p>\n<h1>{}</h1>\n<p class=\"resume\">{}</p>\n", "../".repeat(ici.split('/').count()), echapper(titre(c)), echapper(mot(c, "resume")));
        if let Some(u) = lien { corps += &format!("<p><a href=\"{0}\">{0}</a></p>\n", echapper(&u)); }
        corps += &en_html(sans_entete(&f.texte), |x| cible(x, ici, &ou, &renommes, true));
        if !jointes.is_empty() { corps += "<h2>Fichiers</h2>\n<ul>"; for j in &jointes { corps += &format!("<li><a href=\"{}\">{}</a></li>", encoder(j), echapper(j.split_once('/').map_or(j.as_str(), |x| x.1))); } corps += "</ul>\n"; }
        std::fs::write(d.join("index.html"), page(titre(c), &corps))?;
        if suivi(fait.fetch_add(1, Ordering::Relaxed) as u64 + 1, cartes.len() as u64) { Ok(()) } else { Err(Erreur::new("annule", "telechargementAnnule")) }
    })?;
    // La table des matières, par rayon, et de quoi reprendre les données dans un autre programme.
    let mut par: BTreeMap<&str, Vec<&Carte>> = BTreeMap::new();
    for c in &cartes { par.entry(&c.rayon).or_default().push(c); }
    let mut corps = format!("<h1>Babel</h1>\n<p class=\"resume\">{} fiches, en clair, le {}.</p>\n", cartes.len(), &iso(maintenant())[..10]);
    for (r, l) in &mut par {
        l.sort_by_key(|c| titre(c).to_lowercase());
        let chemin: Vec<String> = r.match_indices('/').map(|(i, _)| &r[..i]).chain([*r]).map(|x| echapper(&nom_rayon(x, &contenu.rayons))).collect();
        corps += &format!("<h2>{}</h2>\n<ul>", chemin.join(" / "));
        for c in l { corps += &format!("<li><a href=\"{}/index.html\">{}</a><br>{}</li>", encoder(&ou[&c.id]), echapper(titre(c)), echapper(mot(c, "resume"))); }
        corps += "</ul>\n";
    }
    std::fs::write(vers.join("index.html"), page("Babel", &corps))?;
    let fiches: Vec<Value> = cartes.iter().map(|c| json!({ "id": c.id, "rayon": c.rayon, "dossier": ou[&c.id], "modifiee": iso(c.date), "infos": c.infos })).collect();
    std::fs::write(vers.join("babel.json"), serde_json::to_vec_pretty(&json!({ "version": 1, "fiches": fiches, "rayons": contenu.rayons, "petites_donnees": contenu.petits }))?)?;
    Ok((cartes.len(), fichiers.into_inner()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn noms_acceptes_partout() {
        for (a, b) in [("nul", "_nul"), ("CON.txt", "_CON.txt"), ("com1", "_com1"), ("com0", "com0"), ("comique", "comique"), ("a?.png", "a_.png"), ("fin. ", "fin"), ("...", "_"), ("é t.pdf", "é t.pdf")] { assert_eq!(nom_sur(a), b); }
        let l = raccourcir(&format!("{}.pdf", "é".repeat(200)), 60);
        assert!(l.ends_with(".pdf") && l.encode_utf16().count() <= 60, "{l}");
    }
    #[test]
    fn liens_ajustes_sans_toucher_au_reste() {
        let ou = HashMap::from([("b".to_string(), "jeux/mods/b".to_string())]);
        let ren = HashMap::from([("images/a?.png".to_string(), "images/a_.png".to_string())]);
        let f = |x: &str| cible(x, "notes/a", &ou, &ren, false);
        assert_eq!(ajuster("[x](../b/README.md) ![](images/a%3F.png) [y](https://z.fr) [z](fiche:b) [w](../inconnue/) `a](`", f), "[x](../../jeux/mods/b/README.md) ![](images/a_.png) [y](https://z.fr) [z](../../jeux/mods/b/README.md) [w](../inconnue/) `a](`");
        assert_eq!(fiche_visee("../../notes/b/README.md#x"), Some("b"));
        assert_eq!(fiche_visee("fichiers/b"), None);
    }
    #[test]
    fn page_sans_danger() {
        let h = en_html("<script>alert(1)</script>\n\n[a](javascript:alert(1)) ![b](https://x.fr/i.png) <img src=x onerror=y> **gras**\n\n<!-- caché -->", |_| None);
        assert!(!h.contains("<script") && !h.contains("javascript:") && !h.contains("<img") && !h.contains("caché") && h.contains("<strong>gras</strong>") && h.contains("href=\"https://x.fr/i.png\""), "{h}");
    }
    #[test]
    fn rayon_trop_profond_raccourci() {
        let mut c = Carte { id: "a".repeat(80), rayon: vec!["b".repeat(60); 5].join("/"), jeton: "x".into(), date: 1, infos: Default::default() };
        let d = dossiers(&[&c], 180)[&c.id].clone();
        assert!(d.len() < 100 && d.starts_with('b'), "{d}");
        c.rayon = "notes/con".into();
        c.id = "a".into();
        assert_eq!(dossiers(&[&c], 180)["a"], "notes/_con/a");
    }
}
