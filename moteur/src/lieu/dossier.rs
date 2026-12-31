//! Un dossier : le PC, un disque externe, ou la copie d'une archive venue d'ailleurs.
use super::{chemin_objet, copier, Lieu, Lue, Publie, Suivi, TETE};
use crate::erreur::{Erreur, Res};
use crate::etat::empreinte;
use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub struct Dossier {
    racine: PathBuf,
    /// Un objet plus récent n'est jamais effacé : il peut appartenir à une publication en cours sur un autre appareil.
    pub repit: Duration,
}

/// Un verrou oublié par une app coupée n'est plus respecté après ce délai.
const VERROU_MORT: Duration = Duration::from_secs(120);
struct Verrou(PathBuf);
impl Drop for Verrou { fn drop(&mut self) { let _ = fs::remove_file(&self.0); } }

impl Dossier {
    pub fn new(racine: impl Into<PathBuf>) -> Self { Self { racine: racine.into(), repit: Duration::from_secs(3600) } }
    fn chemin(&self, c: &str) -> Res<PathBuf> {
        if c.is_empty() || c.split('/').any(|p| p.is_empty() || p.starts_with('.') || p.contains(['\\', ':'])) { return Err(Erreur::new("interdit", "demandeRefusee")); }
        Ok(self.racine.join(c))
    }
    /// Écrit à côté, force l'écriture sur le disque, puis met en place : une coupure laisse l'ancien fichier entier.
    fn ecrire(&self, c: &str, octets: &[u8]) -> Res<()> {
        let p = self.chemin(c)?;
        fs::create_dir_all(p.parent().expect("dans la racine"))?;
        let tmp = p.with_extension(format!("part{}", std::process::id()));
        let mut f = fs::File::create(&tmp)?;
        f.write_all(octets)?;
        f.sync_all()?;
        drop(f);
        fs::rename(tmp, p)?;
        Ok(())
    }
    fn verrou(&self) -> Res<Verrou> {
        fs::create_dir_all(&self.racine)?;
        let p = self.racine.join("ecriture.verrou");
        for _ in 0..200 {
            match fs::File::options().write(true).create_new(true).open(&p) {
                Ok(_) => return Ok(Verrou(p)),
                Err(e) if matches!(e.kind(), std::io::ErrorKind::AlreadyExists | std::io::ErrorKind::PermissionDenied) => {
                    if fs::metadata(&p).and_then(|m| m.modified()).is_ok_and(|d| SystemTime::now().duration_since(d).is_ok_and(|x| x > VERROU_MORT)) { let _ = fs::remove_file(&p); }
                    std::thread::sleep(Duration::from_millis(25));
                }
                Err(e) => return Err(e.into()),
            }
        }
        Err(Erreur::new("disque", "dossierOccupe"))
    }
    fn revision(&self) -> Res<Option<Lue>> {
        match fs::read(self.racine.join(TETE)) {
            Ok(octets) => Ok(Some(Lue { revision: empreinte(&octets), octets })),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.into()),
        }
    }
}

impl Lieu for Dossier {
    fn tete(&self, connue: Option<&str>) -> Res<Option<Lue>> {
        if !self.racine.is_dir() { return Err(Erreur::new("hors_ligne", "lieuInjoignable")); }
        let l = self.revision()?.ok_or_else(|| Erreur::new("introuvable", "archiveAbsente"))?;
        Ok((connue != Some(&l.revision)).then_some(l))
    }
    fn lire(&self, c: &str) -> Res<Vec<u8>> {
        fs::read(self.chemin(c)?).map_err(|e| if e.kind() == std::io::ErrorKind::NotFound { Erreur::new("introuvable", "introuvable") } else { e.into() })
    }
    fn poser(&self, c: &str, octets: &[u8]) -> Res<()> { self.ecrire(c, octets) }
    fn publier(&self, base: Option<&str>, _: &[String], ajouts: &[(String, Vec<u8>)], retraits: &[String], tete: &[u8]) -> Res<Publie> {
        let _v = self.verrou()?;
        if self.revision()?.map(|l| l.revision).as_deref() != base { return Ok(Publie::Depasse); }
        // D'abord ce dont la tête a besoin, la tête en dernier.
        for (c, o) in ajouts { self.ecrire(c, o)?; }
        self.ecrire(TETE, tete)?;
        for c in retraits { let _ = fs::remove_file(self.chemin(c)?); }
        Ok(Publie::Fait(empreinte(tete)))
    }
    fn deposer(&self, c: &str, octets: &[u8]) -> Res<()> { self.ecrire(c, octets) }
    fn poser_gros(&self, nom: &str, fichier: &Path, suivi: Suivi) -> Res<Option<String>> {
        let p = self.chemin(&chemin_objet(nom))?;
        fs::create_dir_all(p.parent().expect("dans la racine"))?;
        let tmp = p.with_extension("part");
        let mut f = fs::File::open(fichier)?;
        let total = f.metadata()?.len();
        let mut s = fs::File::create(&tmp)?;
        if let Err(e) = copier(&mut f, &mut s, total, suivi) { drop(s); let _ = fs::remove_file(tmp); return Err(e); }
        s.sync_all()?;
        drop(s);
        fs::rename(tmp, p)?;
        Ok(None)
    }
    fn lire_gros(&self, nom: &str, _: Option<&str>, vers: &Path, suivi: Suivi) -> Res<()> {
        let mut f = fs::File::open(self.chemin(&chemin_objet(nom))?).map_err(|_| Erreur::new("introuvable", "introuvable"))?;
        let total = f.metadata()?.len();
        copier(&mut f, &mut fs::File::create(vers)?, total, suivi)?;
        Ok(())
    }
    fn morceau_gros(&self, nom: &str, _: Option<&str>, debut: u64, fin: u64) -> Res<Vec<u8>> {
        let mut f = fs::File::open(self.chemin(&chemin_objet(nom))?).map_err(|_| Erreur::new("introuvable", "introuvable"))?;
        f.seek(SeekFrom::Start(debut))?;
        let mut v = vec![];
        f.take(fin.saturating_sub(debut) + 1).read_to_end(&mut v)?;
        Ok(v)
    }
    fn menage(&self, garder: &dyn Fn(&str) -> bool) -> Res<Option<u64>> {
        let _v = self.verrou()?;
        let mut libere = 0;
        let Ok(dossiers) = fs::read_dir(self.racine.join("objets")) else { return Ok(Some(0)) };
        for d in dossiers.flatten() {
            let Ok(l) = fs::read_dir(d.path()) else { continue };
            for f in l.flatten() {
                let (nom, m) = (format!("{}{}", d.file_name().to_string_lossy(), f.file_name().to_string_lossy()), f.metadata()?);
                let neuf = m.modified().is_ok_and(|t| SystemTime::now().duration_since(t).is_ok_and(|x| x < self.repit));
                if neuf || nom.strip_suffix(".age").is_some_and(garder) { continue; }
                if fs::remove_file(f.path()).is_ok() { libere += m.len(); }
            }
        }
        Ok(Some(libere))
    }
}
