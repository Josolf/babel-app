//! Le cache sur disque, plafonné : ce qui n'a pas servi depuis le plus longtemps part d'abord. Il garde les objets tels que reçus, chiffrés.
use crate::erreur::Res;
use crate::etat::empreinte;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;

pub const PLAFOND: u64 = 300 * 1024 * 1024;

pub struct Cache {
    dossier: PathBuf,
    plafond: u64,
    /// Taille connue ; `None` tant que le dossier n'a pas été mesuré.
    taille: Mutex<Option<u64>>,
}

impl Cache {
    pub fn new(dossier: PathBuf, plafond: u64) -> Self {
        Self { dossier, plafond, taille: Mutex::new(None) }
    }

    fn chemin(&self, cle: &str) -> PathBuf {
        self.dossier.join(empreinte(cle.as_bytes()))
    }

    pub fn lire(&self, cle: &str) -> Option<Vec<u8>> {
        let p = self.chemin(cle);
        let v = fs::read(&p).ok()?;
        // Marque la lecture, pour que le tri par ancienneté suive l'usage.
        if let Ok(f) = fs::File::options().write(true).open(&p) { let _ = f.set_modified(SystemTime::now()); }
        Some(v)
    }

    pub fn ecrire(&self, cle: &str, contenu: &[u8]) -> Res<()> {
        if contenu.len() as u64 > self.plafond / 4 { return Ok(()); }
        fs::create_dir_all(&self.dossier)?;
        let p = self.chemin(cle);
        let mut taille = self.taille.lock().unwrap();
        let avant = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
        let total = match *taille { Some(t) => t, None => self.fichiers().iter().map(|f| f.1).sum() };
        let tmp = p.with_extension("part");
        fs::write(&tmp, contenu)?;
        fs::rename(&tmp, &p)?;
        let mut total = total.saturating_sub(avant) + contenu.len() as u64;
        if total > self.plafond {
            let mut f = self.fichiers();
            f.sort_by_key(|x| x.2);
            total = f.iter().map(|x| x.1).sum();
            for (chemin, t, _) in f {
                if total <= self.plafond * 9 / 10 { break; }
                if chemin != p && fs::remove_file(&chemin).is_ok() { total -= t; }
            }
        }
        *taille = Some(total);
        Ok(())
    }

    fn fichiers(&self) -> Vec<(PathBuf, u64, SystemTime)> {
        let Ok(d) = fs::read_dir(&self.dossier) else { return vec![] };
        d.flatten().filter_map(|e| { let m = e.metadata().ok()?; m.is_file().then(|| (e.path(), m.len(), m.modified().unwrap_or(SystemTime::UNIX_EPOCH))) }).collect()
    }

    pub fn taille(&self) -> u64 {
        let t = self.fichiers().iter().map(|f| f.1).sum();
        *self.taille.lock().unwrap() = Some(t);
        t
    }

    pub fn vider(&self) -> Res<()> {
        let mut t = self.taille.lock().unwrap();
        for (p, _, _) in self.fichiers() { fs::remove_file(p)?; }
        *t = Some(0);
        Ok(())
    }

    pub fn dossier(&self) -> &Path { &self.dossier }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn d7_plafond_et_anciennete() {
        let d = tempfile::tempdir().unwrap();
        let c = Cache::new(d.path().join("c"), 1000);
        for i in 0..4 { c.ecrire(&format!("k{i}"), &[i; 240]).unwrap(); std::thread::sleep(Duration::from_millis(15)); }
        assert_eq!(c.taille(), 960);
        assert_eq!(c.lire("k0").unwrap(), vec![0; 240]); // relu : devient récent
        std::thread::sleep(Duration::from_millis(15));
        c.ecrire("k4", &[4; 240]).unwrap();
        assert!(c.taille() <= 900);
        assert!(c.lire("k1").is_none(), "le plus ancien est parti");
        assert!(c.lire("k0").is_some() && c.lire("k4").is_some());
        c.ecrire("trop-gros", &[0; 500]).unwrap();
        assert!(c.lire("trop-gros").is_none());
        c.ecrire("k4", &[5; 10]).unwrap();
        assert_eq!(c.lire("k4").unwrap(), vec![5; 10]);
        c.vider().unwrap();
        assert_eq!(c.taille(), 0);
    }
}
