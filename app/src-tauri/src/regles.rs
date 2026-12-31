//! Ce que l'interface a le droit de demander. Tout le reste est refusé ici, quoi que contienne une fiche.
use crate::erreur::{Erreur, Res};

fn mot(s: &str, permis: &str) -> bool {
    !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || permis.contains(c))
}

pub fn depot_valide(d: &str) -> bool {
    matches!(d.split('/').collect::<Vec<_>>()[..], [p, n] if mot(p, "-") && mot(n, "-_.") && n != "." && n != "..")
}

pub fn sha_valide(s: &str) -> bool {
    s.len() == 40 && s.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

pub fn winget_valide(s: &str) -> bool {
    mot(s, ".+_-") && s.len() <= 128 && s.as_bytes()[0].is_ascii_alphanumeric()
}

/// Un nom de fichier sûr sous Windows, sans dossier.
pub fn nom_valide(s: &str) -> bool {
    let base = s.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserve = matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (base.len() == 4 && (base.starts_with("COM") || base.starts_with("LPT")) && base.as_bytes()[3].is_ascii_digit());
    !s.is_empty() && s.len() <= 200 && !reserve && !s.ends_with(['.', ' ']) && !s.starts_with(' ')
        && !s.chars().any(|c| c.is_control() || "\\/:*?\"<>|".contains(c))
}

/// Le type d'une image servie à la page. Jamais une page ni un script.
fn type_servi(ext: &str) -> Option<&'static str> {
    Some(match ext { "webp" => "image/webp", "avif" => "image/avif", "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "gif" => "image/gif", "svg" => "image/svg+xml", "stl" | "3mf" => "application/octet-stream", _ => return None })
}

/// L'adresse d'une image : « <empreinte>.<extension> », précédée de « <proprietaire>/<depot>/ » pour un autre dépôt.
pub fn adresse_image(chemin: &str) -> Option<(Option<&str>, &str, &'static str)> {
    let (depot, fichier) = match chemin.rsplit_once('/') { Some((d, f)) => (Some(d), f), None => (None, chemin) };
    let (sha, ext) = fichier.split_once('.')?;
    let mime = type_servi(ext)?;
    (sha_valide(sha) && depot.is_none_or(depot_valide)).then_some((depot, sha, mime))
}

/// Une image de l'archive chiffrée : « a/<jeton>/<identifiant>/<fichier> », encodée comme une adresse. Rend l'adresse décodée et le type.
pub fn adresse_archive(chemin: &str) -> Option<(String, &'static str)> {
    let mut octets = vec![];
    let mut c = chemin.strip_prefix("a/")?.bytes();
    while let Some(b) = c.next() {
        octets.push(if b == b'%' { u8::from_str_radix(std::str::from_utf8(&[c.next()?, c.next()?]).ok()?, 16).ok()? } else { b });
    }
    let a = String::from_utf8(octets).ok()?;
    let mime = type_servi(&a.rsplit_once('.')?.1.to_ascii_lowercase())?;
    (!a.chars().any(|c| c.is_control() || c == '\\') && !a.split('/').any(|p| p.is_empty() || p == "..")).then_some((a, mime))
}

/// Lecture : n'importe quel dépôt visible avec le jeton. Écriture : seulement l'archive et le dépôt de partage, seulement ce que Babel utilise.
pub fn autoriser(methode: &str, chemin: &str, ecriture: &[String], corps: Option<&serde_json::Value>) -> Res<()> {
    let refus = || Erreur::new("interdit", "demandeRefusee");
    let (route, requete) = chemin.split_once('?').unwrap_or((chemin, ""));
    let propre = |s: &str| !s.contains("..") && !s.contains("//") && !s.chars().any(|c| c.is_control() || c.is_whitespace() || "\\#%@".contains(c));
    if !propre(route) || !propre(requete) { return Err(refus()); }
    let parts: Vec<&str> = route.split('/').collect();
    if parts.len() < 3 || parts[0] != "repos" || !depot_valide(&format!("{}/{}", parts[1], parts[2])) { return Err(refus()); }
    if methode == "GET" { return Ok(()); }
    if !ecriture.contains(&format!("{}/{}", parts[1], parts[2])) || !requete.is_empty() { return Err(refus()); }
    let nombre = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit());
    let ok = match (methode, &parts[3..]) {
        ("POST", ["git", "blobs" | "trees" | "commits"]) | ("POST", ["releases"]) => true,
        // Le premier commit d'un dépôt vide ; sans « sha », GitHub refuse d'écraser un fichier existant.
        ("PUT", ["contents", "README.md"]) => corps.is_some_and(|c| c.get("sha").is_none()),
        ("PATCH", ["git", "refs", "heads", "main"]) => corps.and_then(|c| c.get("force")).is_none_or(|f| f == &serde_json::Value::Bool(false)),
        ("DELETE", ["releases", n]) | ("DELETE", ["releases", "assets", n]) => nombre(n),
        _ => false,
    };
    if ok { Ok(()) } else { Err(refus()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn lecture_et_ecriture() {
        #[allow(non_snake_case)]
        let D = &["camille/babel".to_string(), "camille/babel-partage".to_string()];
        assert!(autoriser("POST", "repos/camille/babel-partage/git/trees", D, None).is_ok());
        for c in ["repos/camille/babel/git/trees/main?recursive=1", "repos/a/b", "repos/a/b/releases/latest"] {
            assert!(autoriser("GET", c, D, None).is_ok(), "{c}");
        }
        for c in ["user", "repos/a", "repos/../user", "repos/a/b/../../../user", "https://x.y/repos/a/b", "repos/a/b/%2e%2e", "repos/a/b\\c", "orgs/a/b/c"] {
            assert!(autoriser("GET", c, D, None).is_err(), "{c}");
        }
        assert!(autoriser("POST", "repos/camille/babel/git/blobs", D, None).is_ok());
        assert!(autoriser("PATCH", "repos/camille/babel/git/refs/heads/main", D, Some(&json!({"sha":"x","force":false}))).is_ok());
        assert!(autoriser("DELETE", "repos/camille/babel/releases/12", D, None).is_ok());
        for (m, c) in [("POST", "repos/camille/veilleuse/git/blobs"), ("DELETE", "repos/camille/babel"), ("PATCH", "repos/camille/babel"),
            ("PATCH", "repos/camille/babel/git/refs/heads/autre"), ("POST", "repos/camille/babel/hooks"), ("PUT", "repos/camille/babel/collaborators/x"), ("DELETE", "repos/camille/babel/git/refs/heads/main")] {
            assert!(autoriser(m, c, D, None).is_err(), "{m} {c}");
        }
        assert!(autoriser("PATCH", "repos/camille/babel/git/refs/heads/main", D, Some(&json!({"force":true}))).is_err());
        assert!(autoriser("PUT", "repos/camille/babel/contents/README.md", D, Some(&json!({"content":""}))).is_ok());
        assert!(autoriser("PUT", "repos/camille/babel/contents/README.md", D, Some(&json!({"sha":"x"}))).is_err());
    }

    #[test]
    fn adresses_piegees() {
        let sha = "a1".repeat(20);
        for l in include_str!("../../../tests/pieges/adresses.txt").lines().filter(|l| !l.starts_with('#')) {
            assert!(adresse_image(&l.replace('Ø', &sha)).is_none(), "{l}");
        }
        assert_eq!(adresse_archive("a/Ab~1/velo/images/%C3%A9%201.webp"), Some(("Ab~1/velo/images/é 1.webp".into(), "image/webp")));
        for l in ["a/x/y/../z.webp", "a/x/y/%2e%2e/z.webp", "a/x//z.webp", "a/x/y/z.html", "a/x/y/z", "b/x/y/z.webp", "a/x/%ff.webp", "a/x/%0a.webp", "a/x/%", "a/x/a%5Cb.webp"] { assert!(adresse_archive(l).is_none(), "{l}"); }
        assert!(adresse_image(&format!("{sha}.webp")).is_some() && adresse_image(&format!("a/b/{sha}.svg")).is_some());
    }

    #[test]
    fn noms() {
        for n in ["outil.zip", "Été 2026 (1).pdf", "a"] { assert!(nom_valide(n), "{n}"); }
        for n in ["", "../a", "a/b", "a\\b", "c:a", "NUL", "nul.txt", "com1.log", "fin.", " a", "a\u{0}"] { assert!(!nom_valide(n), "{n}"); }
        assert!(winget_valide("7zip.7zip") && winget_valide("Notepad++.Notepad++"));
        for n in ["", "a b", "a;b", "-e", "a&b", "a\"b"] { assert!(!winget_valide(n), "{n}"); }
        assert!(depot_valide("a/b.c_d-e") && !depot_valide("a/b/c") && !depot_valide("a/..") && !depot_valide("a"));
        assert!(sha_valide(&"a1".repeat(20)) && !sha_valide("xyz") && !sha_valide(&"A1".repeat(20)));
    }
}
