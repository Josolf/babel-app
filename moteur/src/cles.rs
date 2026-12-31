//! Les clés d'une archive : un trousseau, enfermé une fois par appareil et une fois sous la phrase de secours.
use crate::chiffre::{alea, base64, hexa, mac, Cle};
use crate::erreur::{Erreur, Res};
use age::secrecy::ExposeSecret;

/// Une période de vie de l'archive. Retirer un appareil en ouvre une nouvelle : il ne lira pas la suite.
#[derive(Clone)]
pub struct Epoque { pub secret: String, pub cle: Cle, noms: [u8; 32] }

impl Epoque {
    fn new(secret: &str) -> Self { Self { secret: secret.into(), cle: Cle::new(secret), noms: mac(secret.as_bytes(), &[b"babel/2/noms"]) } }
    /// Le nom d'un contenu : le même contenu porte le même nom, et le nom n'apprend rien à qui n'a pas la clé.
    pub fn nom(&self, contenu: &[u8]) -> String { hexa(&mac(&self.noms, &[b"contenu\0", contenu])[..20]) }
    /// Le nom d'une version de fiche se déduit de son identifiant et de son jeton : le catalogue n'a pas à le garder.
    pub fn nom_fiche(&self, id: &str, jeton: &str) -> String { hexa(&mac(&self.noms, &[b"fiche\0", id.as_bytes(), b"\0", jeton.as_bytes()])[..20]) }
}

#[derive(Clone)]
pub struct Trousseau { pub archive: String, pub epoques: Vec<Epoque> }

const EN_TETE: &str = "# Babel 2 : trousseau d'une archive. Voir docs/ARCHIVE.md. A garder secret.";

impl Trousseau {
    pub fn creer() -> Self { let mut t = Self { archive: hexa(&alea::<8>()), epoques: vec![] }; t.nouvelle_epoque(); t }
    pub fn nouvelle_epoque(&mut self) { self.epoques.push(Epoque::new(&base64(&alea::<33>()))); }
    pub fn derniere(&self) -> &Epoque { self.epoques.last().expect("jamais vide") }

    pub fn ecrire(&self) -> String {
        let mut s = format!("{EN_TETE}\narchive {}\n", self.archive);
        for e in &self.epoques { s += &format!("cle {}\n", e.secret); }
        s
    }
    pub fn lire(texte: &str) -> Res<Self> {
        let (mut archive, mut epoques) = (None, vec![]);
        for l in texte.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')) {
            match l.split_once(' ') {
                Some(("archive", a)) if archive_valide(a) => archive = Some(a.to_string()),
                Some(("cle", c)) if c.len() == 44 && c.bytes().all(|x| x.is_ascii_alphanumeric() || x == b'-' || x == b'_') => epoques.push(Epoque::new(c)),
                _ => return Err(Erreur::abime()),
            }
        }
        match archive { Some(archive) if !epoques.is_empty() => Ok(Self { archive, epoques }), _ => Err(Erreur::abime()) }
    }
    /// Un trousseau relu doit prolonger celui qu'on a déjà : sinon, quelqu'un l'a remplacé.
    pub fn prolonge(&self, ancien: &Self) -> bool {
        self.archive == ancien.archive && self.epoques.len() >= ancien.epoques.len() && self.epoques.iter().zip(&ancien.epoques).all(|(a, b)| a.secret == b.secret)
    }

    /// Un objet, quelle que soit la période où il a été écrit. Rend aussi cette période.
    pub fn ouvrir(&self, objet: &[u8]) -> Res<(Vec<u8>, &Epoque)> {
        self.epoques.iter().rev().find_map(|e| e.cle.dechiffrer(objet).ok().map(|v| (v, e))).ok_or_else(Erreur::abime)
    }
    /// Un objet nommé d'après son contenu : refusé si le nom ne correspond pas, donc s'il a été échangé avec un autre.
    pub fn ouvrir_nomme(&self, nom: &str, objet: &[u8]) -> Res<Vec<u8>> {
        let (v, e) = self.ouvrir(objet)?;
        if e.nom(&v) == nom { Ok(v) } else { Err(Erreur::abime()) }
    }
}
pub fn archive_valide(a: &str) -> bool { a.len() == 16 && a.bytes().all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c)) }

/// La clé d'un appareil, ou celle de la phrase de secours. Elle ne sert qu'à recevoir le trousseau.
/// Type « post-quantique » d'age : un fichier copié aujourd'hui ne s'ouvrira pas demain avec un ordinateur quantique.
pub struct Identite(age::pq::Identity);

impl Identite {
    pub fn creer() -> Self { Self(age::pq::Identity::generate()) }
    pub fn lire(s: &str) -> Res<Self> { s.trim().parse().map(Self).map_err(|_| Erreur::abime()) }
    pub fn ecrire(&self) -> String { self.0.to_string().expose_secret().to_string() }
    pub fn publique(&self) -> String { self.0.to_public().to_string() }
    pub fn ouvrir(&self, objet: &[u8]) -> Res<String> { crate::chiffre::texte(age::decrypt(&self.0, objet).map_err(|_| Erreur::abime())?) }
}
/// Enferme un texte pour une seule clé publique. Du texte lisible par `age --decrypt -i`.
pub fn enfermer(publique: &str, texte: &str) -> Res<Vec<u8>> {
    let r: age::pq::Recipient = publique.parse().map_err(|_| Erreur::abime())?;
    Ok(age::encrypt_and_armor(&r, texte.as_bytes()).map_err(|e| Erreur::autre("systeme").de(e))?.into_bytes())
}

/// La phrase de secours : huit mots tirés au hasard parmi 2 048, soit 88 bits. Jamais choisie à la main.
pub mod phrase {
    use super::*;
    pub const MOTS: usize = 8;
    /// 2^16 : environ 0,2 seconde et 64 Mo par essai, sur un PC. Un milliard d'essais par seconde n'y suffiraient pas.
    const EFFORT: u8 = 16;
    const LISTE: &str = include_str!("mots-fr.txt");

    pub fn creer() -> String {
        let l: Vec<&str> = LISTE.lines().collect();
        assert_eq!(l.len(), 2048);
        alea::<{ MOTS * 2 }>().chunks(2).map(|c| l[(u16::from_le_bytes([c[0], c[1]]) % 2048) as usize]).collect::<Vec<_>>().join(" ")
    }
    fn simple(mot: &str) -> String {
        mot.to_lowercase().chars().filter_map(|c| Some(match c {
            'à' | 'â' | 'ä' => 'a', 'é' | 'è' | 'ê' | 'ë' => 'e', 'î' | 'ï' => 'i', 'ô' | 'ö' => 'o', 'ù' | 'û' | 'ü' => 'u', 'ç' => 'c',
            c if c.is_ascii_lowercase() => c, _ => return None })).collect()
    }
    /// Accents, majuscules, numéros, tirets et retours à la ligne ne comptent pas ; quatre lettres suffisent à reconnaître un mot.
    /// En cas d'erreur, `valeur` donne le mot inconnu.
    pub fn normaliser(saisie: &str) -> Res<String> {
        let mots: Vec<String> = saisie.split(|c: char| !c.is_alphabetic()).map(simple).filter(|m| !m.is_empty()).collect();
        if mots.len() != MOTS { return Err(Erreur::new("saisie", "phraseLongueur").de(mots.len())); }
        let l: Vec<&str> = LISTE.lines().collect();
        let mut v = vec![];
        for m in &mots {
            let trouve = l.iter().find(|x| **x == m).or_else(|| l.iter().find(|x| m.len() >= 4 && x[..4.min(x.len())] == m[..4] && (x.starts_with(m.as_str()) || m.len() == 4)));
            v.push(*trouve.ok_or_else(|| Erreur::new("saisie", "phraseMotInconnu").de(m))?);
        }
        Ok(v.join(" "))
    }
    pub fn cle(phrase: &str) -> Cle { Cle::avec(phrase, EFFORT, EFFORT + 3) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trousseau() {
        let mut t = Trousseau::creer();
        let o1 = t.derniere().cle.chiffrer(b"avant").unwrap();
        let ancien = t.clone();
        t.nouvelle_epoque();
        let relu = Trousseau::lire(&t.ecrire()).unwrap();
        assert!(relu.prolonge(&ancien) && !ancien.prolonge(&relu) && !Trousseau::creer().prolonge(&ancien));
        assert_eq!(relu.ouvrir(&o1).unwrap().0, b"avant");
        let o2 = t.derniere().cle.chiffrer(b"apres").unwrap();
        assert!(ancien.ouvrir(&o2).is_err(), "un appareil retiré ne lit pas la suite");
        assert_eq!(relu.ouvrir_nomme(&t.derniere().nom(b"apres"), &o2).unwrap(), b"apres");
        assert!(relu.ouvrir_nomme(&t.derniere().nom(b"autre"), &o2).is_err());
        for x in ["", "archive 0123456789abcdef", "cle abc", "archive ../../x\ncle a"] { assert!(Trousseau::lire(x).is_err()); }
    }

    #[test]
    fn identites() {
        let (a, b) = (Identite::creer(), Identite::creer());
        let o = enfermer(&a.publique(), "bonjour").unwrap();
        assert_eq!(Identite::lire(&a.ecrire()).unwrap().ouvrir(&o).unwrap(), "bonjour");
        assert!(b.ouvrir(&o).is_err());
        assert!(enfermer("age1xyz", "x").is_err());
    }

    #[test]
    fn phrases() {
        let p = phrase::creer();
        assert_eq!(p.split(' ').count(), 8);
        assert_ne!(p, phrase::creer());
        let numerotee: String = p.split(' ').enumerate().map(|(i, m)| format!("{}. {}\n", i + 1, m.to_uppercase())).collect();
        assert_eq!(phrase::normaliser(&numerotee).unwrap(), p);
        let courte: Vec<&str> = p.split(' ').map(|m| &m[..4.min(m.len())]).collect();
        assert_eq!(phrase::normaliser(&courte.join("-")).unwrap(), p);
        assert_eq!(phrase::normaliser("un deux").unwrap_err().code, "phraseLongueur");
        assert_eq!(phrase::normaliser("académie zzzz achat achat achat achat achat achat").unwrap_err().valeur.unwrap(), "zzzz");
        assert_eq!(phrase::normaliser("Académie achat achat achat achat achat achat achat").unwrap().split(' ').next(), Some("academie"));
        let k = phrase::cle(&p);
        assert_eq!(phrase::cle(&p).dechiffrer_texte(&k.chiffrer_texte("secret").unwrap()).unwrap(), "secret");
    }
}
