//! Un objet : compressé avec zstd, arrondi, puis chiffré avec age. Rien d'autre, et rien d'inventé.
//! `age --decrypt objet | zstd --decompress` redonne le contenu, sans Babel.
use crate::erreur::{Erreur, Res};
use age::secrecy::SecretString;
use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use std::io::{Read, Seek, Write};
use std::sync::Arc;

/// Au-delà, le contenu est refusé : une archive saine n'a pas d'objet aussi gros hors des gros fichiers.
const LIMITE: u64 = 256 << 20;
/// Le premier octet d'un bloc que zstd saute : sert à arrondir les tailles.
const SAUT: u32 = 0x184D2A50;

pub fn alea<const N: usize>() -> [u8; N] {
    let mut o = [0; N];
    getrandom::fill(&mut o).expect("hasard du système");
    o
}

const BASE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/// Base 64 pour adresses, sans remplissage. `octets` : un multiple de 3 pour ne perdre aucun bit.
pub fn base64(octets: &[u8]) -> String {
    let mut s = String::new();
    for m in octets.chunks(3) {
        let n = (m[0] as u32) << 16 | (*m.get(1).unwrap_or(&0) as u32) << 8 | *m.get(2).unwrap_or(&0) as u32;
        for i in 0..=m.len() { s.push(BASE[(n >> (18 - 6 * i) & 63) as usize] as char); }
    }
    s
}
pub fn hexa(o: &[u8]) -> String { o.iter().map(|x| format!("{x:02x}")).collect() }

pub fn mac(cle: &[u8], morceaux: &[&[u8]]) -> [u8; 32] {
    let mut m = Hmac::<Sha256>::new_from_slice(cle).expect("toute longueur convient");
    for x in morceaux { m.update(x); }
    m.finalize().into_bytes().into()
}

/// La taille arrondie d'un contenu : au plus 12 % de plus, et presque rien à apprendre de la taille d'un objet (« Padmé »).
pub fn arrondi(n: u64) -> u64 {
    if n <= 256 { return 256; }
    let e = 63 - n.leading_zeros() as u64;
    let s = 64 - e.leading_zeros() as u64;
    let masque = (1u64 << (e - s)) - 1;
    (n + masque) & !masque
}

fn compresser(v: &[u8]) -> Res<Vec<u8>> {
    // Une image ou une archive est déjà compressée : ne pas y passer deux secondes pour rien.
    let essai = &v[..v.len().min(64 << 10)];
    let dense = v.len() > 4096 && zstd::bulk::compress(essai, 1)?.len() * 100 > essai.len() * 97;
    let niveau = if dense { 1 } else if v.len() > 8 << 20 { 9 } else { 19 };
    Ok(zstd::bulk::compress(v, niveau)?)
}

fn emballer(v: &[u8]) -> Res<Vec<u8>> {
    let mut z = compresser(v)?;
    let n = z.len() as u64;
    let mut but = arrondi(n);
    // Un bloc à sauter fait au moins 8 octets.
    if but != n && but - n < 8 { but = arrondi(n + 8); }
    if but != n {
        let reste = (but - n - 8) as u32;
        z.extend(SAUT.to_le_bytes());
        z.extend(reste.to_le_bytes());
        z.resize(but as usize, 0);
    }
    Ok(z)
}

fn deballer(z: &[u8]) -> Res<Vec<u8>> {
    let mut v = vec![];
    zstd::Decoder::new(z)?.take(LIMITE + 1).read_to_end(&mut v).map_err(|_| Erreur::abime())?;
    if v.len() as u64 > LIMITE { return Err(Erreur::abime()); }
    Ok(v)
}

/// Une clé secrète partagée par les appareils, au format « phrase de passe » d'age. Elle est tirée au hasard sur 256 bits :
/// l'étirement, utile aux phrases humaines, est donc réglé au minimum.
#[derive(Clone)]
pub struct Cle { recette: Arc<age::scrypt::Recipient>, identite: Arc<age::scrypt::Identity> }

impl Cle {
    pub fn new(texte: &str) -> Self { Self::avec(texte, 1, 1) }
    /// Pour une phrase retenue par une personne : `effort` double le travail de qui voudrait la deviner, à chaque cran.
    pub fn avec(texte: &str, effort: u8, effort_max: u8) -> Self {
        let s = SecretString::from(texte.to_string());
        let mut recette = age::scrypt::Recipient::new(s.clone());
        recette.set_work_factor(effort);
        let mut identite = age::scrypt::Identity::new(s);
        identite.set_max_work_factor(effort_max);
        Self { recette: Arc::new(recette), identite: Arc::new(identite) }
    }
    pub fn chiffrer(&self, clair: &[u8]) -> Res<Vec<u8>> { age::encrypt(&*self.recette, &emballer(clair)?).map_err(|e| Erreur::autre("systeme").de(e)) }
    pub fn dechiffrer(&self, objet: &[u8]) -> Res<Vec<u8>> { deballer(&age::decrypt(&*self.identite, objet).map_err(|_| Erreur::abime())?) }
    /// Sans compression, pour un petit fichier que l'outil age doit rendre directement lisible.
    pub fn chiffrer_texte(&self, clair: &str) -> Res<Vec<u8>> { Ok(age::encrypt_and_armor(&*self.recette, clair.as_bytes()).map_err(|e| Erreur::autre("systeme").de(e))?.into_bytes()) }
    pub fn dechiffrer_texte(&self, objet: &[u8]) -> Res<String> { texte(age::decrypt(&*self.identite, objet).map_err(|_| Erreur::abime())?) }

    /// Un gros fichier, au fil de l'eau. Pas de compression : on peut ainsi en lire un morceau sans le reste.
    pub fn chiffrer_flux(&self, clair: &mut dyn Read, taille: u64, vers: &mut dyn Write, mut suivi: impl FnMut(u64) -> bool) -> Res<()> {
        let e = age::Encryptor::with_recipients(std::iter::once(&*self.recette as _)).map_err(|e| Erreur::autre("systeme").de(e))?;
        let mut s = e.wrap_output(vers)?;
        let (mut tampon, mut lu) = (vec![0; 1 << 16], 0u64);
        loop {
            let n = clair.read(&mut tampon)?;
            if n == 0 { break; }
            s.write_all(&tampon[..n])?;
            lu += n as u64;
            if !suivi(lu) { return Err(Erreur::new("annule", "envoiAnnule")); }
        }
        if lu != taille { return Err(Erreur::new("corrompu", "fichierIncomplet")); }
        std::io::copy(&mut std::io::repeat(0).take(arrondi(taille) - taille), &mut s)?;
        s.finish()?;
        Ok(())
    }
    pub fn dechiffrer_flux(&self, objet: impl Read, taille: u64, vers: &mut dyn Write, mut suivi: impl FnMut(u64) -> bool) -> Res<()> {
        let d = age::Decryptor::new(objet).map_err(|_| Erreur::abime())?;
        let mut r = d.decrypt(std::iter::once(&*self.identite as _)).map_err(|_| Erreur::abime())?;
        let (mut tampon, mut lu) = (vec![0; 1 << 16], 0u64);
        loop {
            let n = r.read(&mut tampon).map_err(|_| Erreur::abime())?;
            if n == 0 { break; }
            let utile = (taille - lu.min(taille)).min(n as u64) as usize;
            vers.write_all(&tampon[..utile])?;
            lu += n as u64;
            if !suivi(lu.min(taille)) { return Err(Erreur::new("annule", "telechargementAnnule")); }
        }
        // Lire jusqu'au bout, remplissage compris : c'est ce qui prouve que rien n'a été coupé.
        if lu != arrondi(taille) { return Err(Erreur::abime()); }
        Ok(())
    }
    /// D'une clé à une autre, sans que le contenu passe en clair sur le disque.
    pub fn rechiffrer_flux(&self, neuve: &Cle, objet: impl Read, taille: u64, vers: &mut dyn Write) -> Res<()> {
        let d = age::Decryptor::new(objet).map_err(|_| Erreur::abime())?;
        let mut r = d.decrypt(std::iter::once(&*self.identite as _)).map_err(|_| Erreur::abime())?;
        let e = age::Encryptor::with_recipients(std::iter::once(&*neuve.recette as _)).map_err(|e| Erreur::autre("systeme").de(e))?;
        let mut s = e.wrap_output(vers)?;
        if std::io::copy(&mut r, &mut s).map_err(|_| Erreur::abime())? != arrondi(taille) { return Err(Erreur::abime()); }
        s.finish()?;
        Ok(())
    }
    /// Un morceau d'un gros fichier. `objet` sait se déplacer : seuls les blocs utiles sont lus.
    pub fn dechiffrer_morceau(&self, objet: impl Read + Seek, taille: u64, debut: u64, longueur: u64) -> Res<Vec<u8>> {
        let d = age::Decryptor::new(objet).map_err(|_| Erreur::abime())?;
        let mut r = d.decrypt(std::iter::once(&*self.identite as _)).map_err(|_| Erreur::abime())?;
        let debut = debut.min(taille);
        r.seek(std::io::SeekFrom::Start(debut)).map_err(|_| Erreur::abime())?;
        let mut v = vec![];
        r.take(longueur.min(taille - debut)).read_to_end(&mut v).map_err(|_| Erreur::abime())?;
        Ok(v)
    }
}
pub fn texte(v: Vec<u8>) -> Res<String> { String::from_utf8(v).map_err(|_| Erreur::abime()) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aller_retour_et_tailles() {
        let c = Cle::new("un secret");
        let mut vus = std::collections::HashSet::new();
        for n in (0..700).chain([4095, 4097, 70_000, 1_000_000]) {
            // Du texte, puis du bruit : rien ne se compresse dans le second.
            let bruit: Vec<u8> = (0..n).map(|i| mac(b"x", &[&(i as u64).to_le_bytes()])[0]).collect();
            for v in [vec![b'a'; n], bruit] {
                let o = c.chiffrer(&v).unwrap();
                assert_eq!(c.dechiffrer(&o).unwrap(), v);
                vus.insert(o.len());
            }
        }
        assert!(vus.len() < 45, "les tailles restent peu nombreuses : {}", vus.len());
        for n in [257u64, 1000, 12_345, 9_999_999] { let a = arrondi(n); assert!(a >= n && a as f64 <= n as f64 * 1.12 && arrondi(a) == a, "{n} {a}"); }
    }

    #[test]
    fn rien_ne_passe_abime() {
        let c = Cle::new("un secret");
        let o = c.chiffrer(b"bonjour").unwrap();
        for i in 0..o.len() { let mut x = o.clone(); x[i] ^= 1; assert!(c.dechiffrer(&x).is_err(), "octet {i}"); }
        for i in 0..o.len() { assert!(c.dechiffrer(&o[..i]).is_err()); }
        assert!(Cle::new("un autre").dechiffrer(&o).is_err());
        assert_ne!(o, c.chiffrer(b"bonjour").unwrap(), "deux envois du même contenu ne se ressemblent pas");
    }

    #[test]
    fn gros_fichier() {
        let c = Cle::new("gros");
        let v: Vec<u8> = (0..300_000u32).map(|i| (i % 251) as u8).collect();
        let mut o = vec![];
        c.chiffrer_flux(&mut &v[..], v.len() as u64, &mut o, |_| true).unwrap();
        let mut r = vec![];
        c.dechiffrer_flux(&o[..], v.len() as u64, &mut r, |_| true).unwrap();
        assert!(r == v);
        assert_eq!(c.dechiffrer_morceau(std::io::Cursor::new(&o), v.len() as u64, 199_990, 20).unwrap(), &v[199_990..200_010]);
        assert_eq!(c.dechiffrer_morceau(std::io::Cursor::new(&o), v.len() as u64, 299_990, 2000).unwrap(), &v[299_990..]);
        for coupe in [o.len() - 1, o.len() / 2, 100] { assert!(c.dechiffrer_flux(&o[..coupe], v.len() as u64, &mut vec![], |_| true).is_err()); }
        assert!(c.chiffrer_flux(&mut &v[..], 5, &mut vec![], |_| true).is_err());
        assert_eq!(c.chiffrer_flux(&mut &v[..], v.len() as u64, &mut vec![], |_| false).unwrap_err().genre, "annule");
    }
}
