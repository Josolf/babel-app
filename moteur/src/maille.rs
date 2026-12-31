//! Un modèle STL binaire, rangé sans ses répétitions. `ouvrir(ranger(stl))` redonne le fichier d'origine, au bit près :
//! c'est vérifié à chaque ajout, et l'original est gardé à la moindre différence.
//!
//! Le format, en petit-boutiste :
//!   « MAILLE1\n », les 80 octets d'en-tête du STL, u32 triangles, u32 sommets, u32 normales, u8 attributs (0 : tous nuls)
//!   sommets, puis normales : 3 nombres de 4 octets chacun, les octets de même rang ensemble
//!   3 numéros de sommet par triangle, puis 1 numéro de normale, écrits « plus grand numéro attendu − numéro », même rangement
//!   attributs, s'ils ne sont pas tous nuls : 2 octets par triangle
use crate::erreur::{Erreur, Res};
use std::collections::HashMap;

const MAGIE: &[u8; 8] = b"MAILLE1\n";
const TETE: usize = 8 + 80 + 13;

pub fn est_stl_binaire(v: &[u8]) -> bool { v.len() > 84 && u32_de(v, 80) as usize as u64 * 50 + 84 == v.len() as u64 }
pub fn est_maille(v: &[u8]) -> bool { v.starts_with(MAGIE) }
fn u32_de(v: &[u8], i: usize) -> u32 { u32::from_le_bytes(v[i..i + 4].try_into().expect("4 octets")) }

/// Numérote les triplets dans leur ordre d'apparition.
struct Table { numeros: HashMap<[u8; 12], u32>, valeurs: Vec<[u8; 12]> }
impl Table {
    fn new() -> Self { Self { numeros: HashMap::new(), valeurs: vec![] } }
    /// L'écart entre le prochain numéro libre et celui-ci : 0 pour un nouveau, petit pour un voisin récent.
    fn ecart(&mut self, v: [u8; 12]) -> u32 {
        let libre = self.valeurs.len() as u32;
        let n = *self.numeros.entry(v).or_insert(libre);
        if n == libre { self.valeurs.push(v); }
        libre - n
    }
}
/// Les premiers octets de chaque nombre, puis les deuxièmes...
fn plans(nombres: impl Iterator<Item = [u8; 4]> + Clone, sortie: &mut Vec<u8>) { for k in 0..4 { sortie.extend(nombres.clone().map(|n| n[k])); } }
fn axes(l: &[[u8; 12]], sortie: &mut Vec<u8>) { for a in 0..3 { plans(l.iter().map(move |v| v[a * 4..a * 4 + 4].try_into().expect("4 octets")), sortie); } }

/// `None` : ce n'est pas un STL binaire, ou il n'y aurait rien à gagner. Garder l'original.
pub fn ranger(stl: &[u8]) -> Option<Vec<u8>> {
    if !est_stl_binaire(stl) { return None; }
    let (mut sommets, mut normales) = (Table::new(), Table::new());
    let (mut coins, mut faces, mut attributs) = ([vec![], vec![], vec![]], vec![], vec![]);
    for t in stl[84..].chunks_exact(50) {
        faces.push(normales.ecart(t[..12].try_into().ok()?).to_le_bytes());
        for (k, c) in coins.iter_mut().enumerate() { c.push(sommets.ecart(t[12 + k * 12..24 + k * 12].try_into().ok()?).to_le_bytes()); }
        attributs.extend(&t[48..50]);
    }
    let nuls = attributs.iter().all(|x: &u8| *x == 0);
    let mut s = Vec::with_capacity(stl.len() / 2);
    s.extend(MAGIE);
    s.extend(&stl[..80]);
    for n in [faces.len(), sommets.valeurs.len(), normales.valeurs.len()] { s.extend((n as u32).to_le_bytes()); }
    s.push(!nuls as u8);
    axes(&sommets.valeurs, &mut s);
    axes(&normales.valeurs, &mut s);
    for c in coins.iter().chain([&faces]) { plans(c.iter().copied(), &mut s); }
    if !nuls { s.extend(attributs); }
    (ouvrir(&s).ok()? == stl).then_some(s)
}

pub fn ouvrir(m: &[u8]) -> Res<Vec<u8>> {
    if !est_maille(m) || m.len() < TETE { return Err(Erreur::abime()); }
    let (t, ns, nn, attributs) = (u32_de(m, 88) as usize, u32_de(m, 92) as usize, u32_de(m, 96) as usize, m[100]);
    // En 64 bits : une taille mensongère ne déborde pas sur un téléphone 32 bits.
    let voulu = TETE as u64 + (ns as u64 + nn as u64) * 12 + t as u64 * if attributs == 0 { 16 } else { 18 };
    if voulu != m.len() as u64 { return Err(Erreur::abime()); }
    let mut p = TETE;
    let mut nombres = |n: usize| { let v = &m[p..p + n * 4]; p += n * 4; move |i: usize| [v[i], v[n + i], v[2 * n + i], v[3 * n + i]] };
    let (sx, sy, sz) = (nombres(ns), nombres(ns), nombres(ns));
    let (nx, ny, nz) = (nombres(nn), nombres(nn), nombres(nn));
    let (a, b, c, f) = (nombres(t), nombres(t), nombres(t), nombres(t));
    let att = &m[p..];
    let mut s = Vec::with_capacity(84 + t * 50);
    s.extend(&m[8..88]);
    s.extend((t as u32).to_le_bytes());
    let (mut libre_s, mut libre_n) = (0u32, 0u32);
    let numero = |ecart: [u8; 4], libre: &mut u32, total: usize| -> Res<usize> {
        let e = u32::from_le_bytes(ecart);
        let n = libre.checked_sub(e).ok_or_else(Erreur::abime)?;
        if e == 0 { *libre += 1; }
        if (n as usize) < total { Ok(n as usize) } else { Err(Erreur::abime()) }
    };
    for i in 0..t {
        let n = numero(f(i), &mut libre_n, nn)?;
        s.extend([nx(n), ny(n), nz(n)].concat());
        for x in [a(i), b(i), c(i)] { let k = numero(x, &mut libre_s, ns)?; s.extend([sx(k), sy(k), sz(k)].concat()); }
        s.extend(if attributs == 0 { &[0, 0][..] } else { &att[i * 2..i * 2 + 2] });
    }
    Ok(s)
}

#[cfg(test)]
mod tests {
    use super::*;
    /// Une sphère à facettes, comme en écrit un logiciel de modélisation.
    fn sphere(n: u32, attribut: u16) -> Vec<u8> {
        let p = |i: u32, j: u32| { let (a, b) = (i as f32 / n as f32 * std::f32::consts::PI, (j % n) as f32 / n as f32 * std::f32::consts::TAU); [a.sin() * b.cos() * 20., a.sin() * b.sin() * 20., a.cos() * 20.] };
        let mut v = vec![b' '; 80];
        v.extend((n * n * 2).to_le_bytes());
        for i in 0..n { for j in 0..n { for t in [[p(i, j), p(i + 1, j), p(i, j + 1)], [p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]] {
            let (u, w) = ([0, 1, 2].map(|k| t[1][k] - t[0][k]), [0, 1, 2].map(|k| t[2][k] - t[0][k]));
            for x in [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]].iter().chain(t.iter().flatten()) { v.extend(x.to_le_bytes()); }
            v.extend(attribut.to_le_bytes());
        } } }
        v
    }
    #[test]
    fn identique_au_bit_pres() {
        for (n, a) in [(1, 0), (40, 0), (40, 7)] {
            let s = sphere(n, a);
            let m = ranger(&s).unwrap();
            assert!(ouvrir(&m).unwrap() == s);
        }
        let s = sphere(60, 0);
        let z = |v: &[u8]| zstd::bulk::compress(v, 19).unwrap().len();
        assert!(z(&ranger(&s).unwrap()) * 10 < z(&s) * 8, "{} contre {}", z(&ranger(&s).unwrap()), z(&s));
    }
    #[test]
    fn autre_chose_reste_tel_quel() {
        assert!(ranger(b"solid cube\nendsolid cube\n").is_none() && ranger(&[]).is_none() && ranger(&sphere(3, 0)[1..]).is_none());
        let m = ranger(&sphere(5, 0)).unwrap();
        for i in 0..m.len() { let mut x = m.clone(); x[i] ^= 0xff; let _ = ouvrir(&x); assert!(ouvrir(&m[..i]).is_err()); }
    }
}
