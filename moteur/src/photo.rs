//! Une photo en AVIF : moitié moins lourde qu'en WebP, à qualité égale à l'œil. L'interface compare ensuite, et garde la plus nette.
use crate::erreur::{Erreur, Res};
use rgb::FromSlice;

/// `rvb` : trois octets par point, déjà réduits par l'interface, sans aucune métadonnée.
pub fn avif(rvb: &[u8], largeur: usize) -> Res<Vec<u8>> {
    if largeur == 0 || rvb.is_empty() || rvb.len() % (largeur * 3) != 0 || rvb.len() > 1920 * 1920 * 3 { return Err(Erreur::new("interdit", "demandeRefusee")); }
    // Un cran plus rapide sur téléphone, où chaque cœur va moins vite.
    let vitesse = if cfg!(target_os = "android") { 8 } else { 6 };
    let image = ravif::Img::new(rvb.as_rgb(), largeur, rvb.len() / 3 / largeur);
    Ok(ravif::Encoder::new().with_quality(60.0).with_speed(vitesse).encode_rgb(image).map_err(|e| Erreur::autre("systeme").de(e))?.avif_file)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn avif_lisible_et_leger() {
        let v: Vec<u8> = (0..320 * 200).flat_map(|i| { let (x, y) = (i % 320, i / 320); [(x * 255 / 320) as u8, (y * 255 / 200) as u8, 90] }).collect();
        let a = avif(&v, 320).unwrap();
        assert!(&a[4..12] == b"ftypavif" && a.len() < 6000, "{} octets", a.len());
        assert!(avif(&v, 0).is_err() && avif(&v[1..], 320).is_err() && avif(&[], 3).is_err());
    }
}
