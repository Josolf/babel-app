mod commun;
use babel_moteur::archive::*;
use babel_moteur::erreur::Res;
use babel_moteur::lieu::dossier::Dossier;
use commun::*;
use serde_json::{json, Value};
use std::time::Duration;

fn jeton(a: &Archive, id: &str) -> String { a.vue().unwrap().contenu.fiches[id].jeton.clone() }
fn texte(a: &Archive, id: &str) -> String { a.fiche(id, &jeton(a, id)).unwrap().texte.clone() }
fn genre<T>(r: Res<T>) -> &'static str { r.err().expect("un refus était attendu").genre }

#[test]
fn creer_ecrire_relire() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    a.publier(vec![page("velo", None, "Réparer le vélo", vec![("images/01.webp", vec![7; 3000]), ("fichiers/plan.pdf", vec![9; 200_000])])], &muet).unwrap();
    let j = jeton(&a, "velo");
    assert_eq!(a.piece("velo", &j, "images/01.webp").unwrap(), vec![7; 3000]);
    // Un deuxième appareil, avec la phrase.
    let tel = Poste::new();
    let b = Archive::ouvrir_phrase(lieu(&g), tel.hote.clone(), &ph.to_uppercase(), Some("Téléphone")).unwrap();
    assert_eq!(texte(&b, "velo"), "Réparer le vélo");
    assert_eq!(b.piece("velo", &j, "fichiers/plan.pdf").unwrap(), vec![9; 200_000]);
    assert_eq!(a.charger(false).unwrap().appareils.iter().map(|x| x.nom.as_str()).collect::<Vec<_>>(), ["PC d'essai", "", "Téléphone"]);
    // Rouvrir sans réseau : la fiche déjà lue et la liste sont là.
    g.0.lock().unwrap().coupe = true;
    let c = Archive::ouvrir(lieu(&g), tel.hote.clone(), &a.identifiant()).unwrap();
    assert!(c.charger(true).unwrap().contenu.fiches.contains_key("velo"));
    assert!(c.charger(false).unwrap().hors_ligne);
    assert_eq!(texte(&c, "velo"), "Réparer le vélo");
    assert_eq!(genre(c.publier(vec![page("x", None, "x", vec![])], &muet)), "hors_ligne");
    // Une mauvaise phrase, un appareil sans clé.
    g.0.lock().unwrap().coupe = false;
    assert_eq!(genre(Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &babel_moteur::cles::phrase::creer(), None)), "saisie");
    assert_eq!(genre(Archive::ouvrir(lieu(&g), Poste::new().hote.clone(), &a.identifiant())), "ferme");
    // On ne crée pas une archive par-dessus une autre.
    assert_eq!(genre(Creation::preparer().publier(lieu(&g), Poste::new().hote.clone(), "x")), "existe");
}

#[test]
fn rien_change_presque_aucune_demande() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, _) = creer(lieu(&g), &pc);
    a.charger(false).unwrap();
    g.0.lock().unwrap().journal.clear();
    a.charger(false).unwrap();
    assert_eq!(g.0.lock().unwrap().journal, ["GET git/ref/heads/main"]);
    g.0.lock().unwrap().journal.clear();
    a.publier(vec![page("a", None, "a", vec![])], &muet).unwrap();
    // Vérifier l'état, puis arbre, commit, référence : rien de plus.
    assert_eq!(g.0.lock().unwrap().journal, ["GET git/ref/heads/main", "POST git/trees", "POST git/commits", "PATCH git/refs/heads/main"]);
}

#[test]
fn g22_deux_appareils_en_meme_temps() {
    let (g, pc, tel) = (FauxGithub::default(), Poste::new(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    a.publier(vec![page("velo", None, "v1", vec![])], &muet).unwrap();
    let b = Archive::ouvrir_phrase(lieu(&g), tel.hote.clone(), &ph, Some("Téléphone")).unwrap();
    let j = jeton(&b, "velo");
    // Deux fiches différentes : les deux passent.
    a.publier(vec![page("a", None, "depuis le PC", vec![])], &muet).unwrap();
    b.publier(vec![page("b", None, "depuis le téléphone", vec![])], &muet).unwrap();
    assert_eq!(a.charger(false).unwrap().contenu.fiches.len(), 3);
    // La même fiche : le second est arrêté, et reçoit de quoi montrer l'autre version.
    a.publier(vec![page("velo", Some(&j), "v2 du PC", vec![])], &muet).unwrap();
    let e = b.publier(vec![page("velo", Some(&j), "v2 du téléphone", vec![])], &muet).unwrap_err();
    assert_eq!((e.genre, e.code), ("conflit", "ficheModifiee"));
    assert_eq!(b.fiche("velo", &e.valeur.unwrap()).unwrap().texte, "v2 du PC");
    assert_eq!(texte(&b, "velo"), "v2 du PC");
    // Même nom créé des deux côtés, fiche supprimée ailleurs.
    assert_eq!(genre(b.publier(vec![page("a", None, "encore", vec![])], &muet)), "existe");
    a.publier(vec![Changement::Retirer { id: "b".into(), base: None }], &muet).unwrap();
    let jb = jeton(&b, "b");
    assert_eq!(genre(b.publier(vec![page("b", Some(&jb), "trop tard", vec![])], &muet)), "introuvable");
    // Beaucoup d'écritures croisées : aucune ne se perd.
    std::thread::scope(|s| for (x, p) in [(&a, "pc"), (&b, "tel")] { s.spawn(move || for i in 0..12 { x.publier(vec![page(&format!("{p}-{i}"), None, "x", vec![])], &muet).unwrap(); }); });
    assert_eq!(a.charger(false).unwrap().contenu, b.charger(false).unwrap().contenu);
    assert_eq!(a.vue().unwrap().contenu.fiches.len(), 2 + 24);
}

#[test]
fn coupure_a_chaque_demande() {
    for panne in [Panne::Avant, Panne::Apres] {
        for n in 0..12 {
            let (g, pc) = (FauxGithub::default(), Poste::new());
            let (a, ph) = creer(lieu(&g), &pc);
            a.publier(vec![page("velo", None, "v1", vec![])], &muet).unwrap();
            let j = jeton(&a, "velo");
            g.0.lock().unwrap().panne = Some((n, panne));
            let r = a.publier(vec![page("velo", Some(&j), "v2", vec![("images/a.webp", (0..200_000u32).map(|i| ((i * 7919) >> 3) as u8).collect())])], &muet);
            g.0.lock().unwrap().panne = None;
            // Vu d'un appareil neuf : l'ancienne version ou la nouvelle, jamais un mélange, et toujours ce qu'on a annoncé.
            let b = Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None).unwrap();
            b.charger(false).unwrap();
            assert_eq!(texte(&b, "velo"), if r.is_ok() { "v2" } else { "v1" }, "{panne:?} à la demande {n}");
            assert!(b.verifier(&muet).unwrap().is_empty());
            // Et l'app repart sans aide.
            if r.is_err() { a.publier(vec![page("velo", Some(&j), "v2", vec![])], &muet).unwrap(); assert_eq!(texte(&a, "velo"), "v2"); }
        }
    }
}

#[test]
fn creation_coupee() {
    for panne in [Panne::Avant, Panne::Apres] { for n in 0..9 {
        let (g, pc) = (FauxGithub::default(), Poste::new());
        g.0.lock().unwrap().panne = Some((n, panne));
        let c = Creation::preparer();
        let ph = c.phrase.clone();
        let r = c.publier(lieu(&g), pc.hote.clone(), "PC");
        g.0.lock().unwrap().panne = None;
        match r {
            Ok(_) => { Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None).unwrap().charger(false).unwrap(); }
            Err(_) => { creer(lieu(&g), &pc); }
        }
    } }
}

#[test]
fn historique_corbeille_et_noms_repris() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, _) = creer(lieu(&g), &pc);
    a.publier(vec![page("velo", None, "v1", vec![("images/01.webp", vec![1; 500])])], &muet).unwrap();
    for (n, img) in [("v2", vec![2; 500]), ("v3", vec![3; 500]), ("v4", vec![1; 500])] { let j = jeton(&a, "velo"); a.publier(vec![page("velo", Some(&j), n, vec![("images/01.webp", img)])], &muet).unwrap(); }
    let f = a.fiche("velo", &jeton(&a, "velo")).unwrap();
    let vues: Vec<_> = f.avant.iter().map(|x| { let v = a.fiche("velo", &x.jeton).unwrap(); (v.texte.clone(), a.piece("velo", &x.jeton, "images/01.webp").unwrap()[0]) }).collect();
    assert_eq!(vues, [("v3".into(), 3), ("v2".into(), 2), ("v1".to_string(), 1)]);
    // Revenir à v2, avec son image : une nouvelle version, rien n'est perdu.
    let v2 = f.avant[1].jeton.clone();
    a.publier(vec![Changement::Fiche { id: "velo".into(), rayon: "notes".into(), base: Some(jeton(&a, "velo")), infos: infos("v2"), texte: "v2".into(), pieces: vec![PieceVoulue { nom: "images/01.webp".into(), source: SourcePiece::Garder { nom: "images/01.webp".into(), jeton: Some(v2) } }] }], &muet).unwrap();
    assert_eq!(a.piece("velo", &jeton(&a, "velo"), "images/01.webp").unwrap()[0], 2);
    assert_eq!(a.fiche("velo", &jeton(&a, "velo")).unwrap().avant.len(), 4);
    // Corbeille, puis nom repris par une autre fiche.
    let supprime = jeton(&a, "velo");
    a.publier(vec![Changement::Retirer { id: "velo".into(), base: Some(supprime.clone()) }], &muet).unwrap();
    a.publier(vec![page("velo", None, "un autre vélo", vec![])], &muet).unwrap();
    assert_eq!(genre(a.publier(vec![Changement::Remettre { jeton: supprime.clone(), id: None, rayon: None }], &muet)), "existe");
    a.publier(vec![Changement::Remettre { jeton: supprime.clone(), id: Some("velo-2".into()), rayon: None }], &muet).unwrap();
    assert_eq!((texte(&a, "velo-2"), texte(&a, "velo")), ("v2".into(), "un autre vélo".into()));
    assert_eq!(a.piece("velo-2", &jeton(&a, "velo-2"), "images/01.webp").unwrap(), vec![2; 500]);
    assert!(a.vue().unwrap().contenu.corbeille.is_empty());
    // Réglage : ne garder que deux versions.
    a.publier(vec![Changement::Petit { cle: "reglages/historique".into(), valeur: Some(json!({ "versions": 2, "jours": 30 })) }], &muet).unwrap();
    for n in ["a", "b", "c", "d"] { let j = jeton(&a, "velo"); a.publier(vec![page("velo", Some(&j), n, vec![])], &muet).unwrap(); }
    assert_eq!(a.fiche("velo", &jeton(&a, "velo")).unwrap().avant.len(), 2);
    // Déplacer ne crée pas de version.
    let j = jeton(&a, "velo");
    a.publier(vec![Changement::Deplacer { id: "velo".into(), rayon: "sport/velo/route".into() }], &muet).unwrap();
    assert_eq!((jeton(&a, "velo"), a.vue().unwrap().contenu.fiches["velo"].rayon.as_str()), (j, "sport/velo/route"));
}

#[test]
fn journal_fondu_et_meme_etat_partout() {
    let (g, pc, tel) = (FauxGithub::default(), Poste::new(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    let b = Archive::ouvrir_phrase(lieu(&g), tel.hote.clone(), &ph, Some("Téléphone")).unwrap();
    let mut fondus = 0;
    for i in 0..230 {
        let v = match i % 5 {
            4 => a.publier(vec![Changement::Retirer { id: format!("f{}", i - 1), base: None }], &muet),
            3 => a.publier(vec![page(&format!("f{i}"), None, "x", vec![]), Changement::Petit { cle: "coche".into(), valeur: Some(json!(i)) }], &muet),
            _ => a.publier(vec![page(&format!("f{i}"), None, "x", vec![])], &muet),
        }.unwrap();
        assert!(v.tete.journal.len() <= 16 && v.tete.segments.len() <= 12);
        if v.tete.segments.is_empty() && v.tete.journal.is_empty() { fondus += 1; }
        if i % 40 == 0 { assert_eq!(b.charger(false).unwrap().contenu, v.contenu); }
    }
    assert!(fondus >= 1, "le journal a été fondu");
    let neuf = Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None).unwrap();
    g.0.lock().unwrap().journal.clear();
    assert_eq!(neuf.charger(false).unwrap().contenu, a.vue().unwrap().contenu);
    assert!(g.0.lock().unwrap().journal.len() <= 20);
    // En masse : un seul envoi, directement dans les catalogues.
    a.publier((0..300).map(|i| page(&format!("m{i}"), None, "x", vec![])).collect(), &muet).unwrap();
    assert_eq!(b.charger(false).unwrap().contenu, a.vue().unwrap().contenu);
}

#[test]
fn retour_en_arriere_et_remplacement() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, _) = creer(lieu(&g), &pc);
    a.publier(vec![page("velo", None, "v1", vec![])], &muet).unwrap();
    let ancien = g.0.lock().unwrap().fichiers();
    let j = jeton(&a, "velo");
    a.publier(vec![page("velo", Some(&j), "v2", vec![])], &muet).unwrap();
    let recent = g.0.lock().unwrap().fichiers();
    // Quelqu'un remet l'état d'avant, avec un nouveau commit.
    g.0.lock().unwrap().commettre(ancien.clone());
    let v = a.charger(false).unwrap();
    assert!(v.recul.is_some_and(|(connu, recu)| connu == recu + 1));
    assert_eq!(texte(&a, "velo"), "v2", "on continue à voir ce qu'on connaît");
    let j = jeton(&a, "velo");
    assert_eq!(genre(a.publier(vec![page("velo", Some(&j), "v3", vec![])], &muet)), "recul");
    // Même après un redémarrage.
    let a2 = Archive::ouvrir(lieu(&g), pc.hote.clone(), &a.identifiant()).unwrap();
    assert!(a2.charger(false).unwrap().recul.is_some());
    // Accepté par la personne : on repart de là.
    assert_eq!(a2.accepter_recul().unwrap().recul, None);
    assert_eq!(texte(&a2, "velo"), "v1");
    // Deux objets valables échangés, un objet modifié, un objet absent.
    let g2 = FauxGithub::default();
    let (c, ph) = creer(lieu(&g2), &pc);
    c.publier(vec![page("a", None, "A", vec![("images/i.webp", vec![1; 900])]), page("b", None, "B", vec![("images/i.webp", vec![2; 900])])], &muet).unwrap();
    let objets: Vec<String> = g2.0.lock().unwrap().fichiers().keys().filter(|c| c.starts_with("objets/")).cloned().collect();
    let bon = g2.0.lock().unwrap().fichiers();
    let lire = || { let n = Archive::ouvrir_phrase(lieu(&g2), Poste::new().hote.clone(), &ph, None).unwrap(); n.charger(false).and_then(|_| n.verifier(&muet)).map(|l| l.is_empty()) };
    assert_eq!(lire(), Ok(true));
    for (i, x) in objets.iter().enumerate() { for y in &objets[i + 1..] {
        let mut m = bon.clone();
        m.insert(x.clone(), bon[y].clone());
        m.insert(y.clone(), bon[x].clone());
        g2.0.lock().unwrap().commettre(m);
        assert_ne!(lire(), Ok(true), "{x} échangé avec {y}");
    } }
    for x in &objets { let mut m = bon.clone(); m.remove(x); g2.0.lock().unwrap().commettre(m); assert_ne!(lire(), Ok(true)); }
    let etrangers = g.0.lock().unwrap().blobs.clone();
    g2.0.lock().unwrap().blobs.extend(etrangers);
    g2.0.lock().unwrap().commettre(recent);
    assert!(c.charger(false).is_err(), "une autre archive à la place de la sienne");
}

#[test]
fn appareils() {
    let (g, pc, tel) = (FauxGithub::default(), Poste::new(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    a.publier(vec![page("velo", None, "avant", vec![("images/i.webp", vec![4; 100])])], &muet).unwrap();
    // Jumelage par code.
    let j = Jumelage::creer();
    assert_eq!(a.jumelage_attendre(&j).unwrap(), None);
    assert_eq!(genre(Demande::envoyer(&*lieu(&g), "ABC", "x")), "saisie");
    let d = Demande::envoyer(&*lieu(&g), &j.code.to_lowercase(), "Téléphone").unwrap();
    assert!(d.finir(lieu(&g), tel.hote.clone()).unwrap().is_none(), "rien avant l'accord");
    let (nom, chiffres) = a.jumelage_attendre(&j).unwrap().unwrap();
    assert_eq!((nom.as_str(), &chiffres), ("Téléphone", &d.verification));
    a.jumelage_accepter(&j).unwrap();
    let b = d.finir(lieu(&g), tel.hote.clone()).unwrap().unwrap();
    assert_eq!(texte(&b, "velo"), "avant");
    assert!(!g.0.lock().unwrap().fichiers().keys().any(|c| c.starts_with("jumelage/")));
    // Un code inventé ne correspond à aucune demande ; un code dépassé ne sert plus.
    let mut vieux = Jumelage::creer();
    vieux.fin = 1;
    assert_eq!(genre(a.jumelage_attendre(&vieux)), "annule");
    // Retirer le téléphone : il ne lit plus la suite, même s'il voit encore les fichiers.
    let id = b.appareil().to_string();
    a.retirer_appareil(&id).unwrap();
    a.publier(vec![page("secret", None, "après", vec![])], &muet).unwrap();
    assert_eq!(genre(b.charger(false)), "ferme");
    assert!(b.fiche("secret", &jeton(&a, "secret")).is_err());
    assert_eq!(texte(&a, "velo"), "avant");
    let jv = jeton(&a, "velo");
    a.publier(vec![page("velo", Some(&jv), "modifié", vec![])], &muet).unwrap();
    assert_eq!(a.fiche("velo", &a.fiche("velo", &jeton(&a, "velo")).unwrap().avant[0].jeton).unwrap().texte, "avant");
    // La phrase marche toujours, un appareil redémarré aussi.
    let c = Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, Some("Autre PC")).unwrap();
    assert_eq!((texte(&c, "secret"), texte(&c, "velo")), ("après".into(), "modifié".into()));
    let a = Archive::ouvrir(lieu(&g), pc.hote.clone(), &a.identifiant()).unwrap();
    a.charger(false).unwrap();
    // Nouvelle phrase : l'ancienne ne sert plus ; l'autre PC suit tout seul.
    let n = Creation::preparer();
    let ph2 = n.phrase.clone();
    a.changer_phrase(n).unwrap();
    a.publier(vec![page("plus-tard", None, "encore", vec![])], &muet).unwrap();
    assert_eq!(genre(Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None)), "saisie");
    assert!(Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph2, None).unwrap().charger(false).is_ok());
    assert!(c.charger(false).unwrap().contenu.fiches.contains_key("plus-tard"));
    assert!(a.retirer_appareil(a.appareil()).is_err() && a.retirer_appareil("secours").is_err());
}

#[test]
fn nouvelle_cle_puis_arret_brutal() {
    // La publication a eu lieu, mais l'app s'arrête avant d'avoir rangé la nouvelle clé.
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    let b = Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, Some("B")).unwrap();
    let ancien = pc.hote.coffre.lire(&format!("archive-{}", a.identifiant())).unwrap();
    a.retirer_appareil(b.appareil()).unwrap();
    pc.hote.coffre.ecrire(&format!("archive-{}", a.identifiant()), &ancien).unwrap();
    let a = Archive::ouvrir(lieu(&g), pc.hote.clone(), &a.identifiant()).unwrap();
    a.publier(vec![page("x", None, "x", vec![])], &muet).unwrap();
    assert!(Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None).unwrap().charger(false).unwrap().contenu.fiches.contains_key("x"));
}

#[test]
fn gros_fichiers() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    let v: Vec<u8> = (0..3_000_000u32).map(|i| (i.wrapping_mul(2_654_435_761) >> 13) as u8).collect();
    let p = pc.dir.path().join("video.mp4");
    std::fs::write(&p, &v).unwrap();
    let ch = |base: Option<String>, source| Changement::Fiche { id: "film".into(), rayon: "notes".into(), base, infos: infos("film"), texte: "film".into(), pieces: vec![PieceVoulue { nom: "fichiers/video.mp4".into(), source }] };
    a.publier(vec![ch(None, SourcePiece::Fichier(p))], &muet).unwrap();
    let j = jeton(&a, "film");
    assert_eq!(a.morceau("film", &j, "fichiers/video.mp4", 1_999_990, 100).unwrap(), &v[1_999_990..2_000_090]);
    a.publier(vec![ch(Some(j.clone()), SourcePiece::Garder { nom: "fichiers/video.mp4".into(), jeton: None })], &muet).unwrap();
    assert_eq!(g.0.lock().unwrap().releases[0].2.len(), 1, "un fichier gardé n'est pas renvoyé");
    let vers = pc.dir.path().join("rendu.mp4");
    let b = Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None).unwrap();
    b.charger(false).unwrap();
    b.enregistrer("film", &jeton(&b, "film"), "fichiers/video.mp4", &vers, &muet).unwrap();
    assert!(std::fs::read(&vers).unwrap() == v);
    std::fs::remove_file(&vers).unwrap();
    assert_eq!(genre(b.enregistrer("film", &jeton(&b, "film"), "fichiers/video.mp4", &vers, &|n, _| n < 1_000_000)), "annule");
    assert!(!vers.exists() && std::fs::read_dir(pc.dir.path().join("travail")).unwrap().next().is_none(), "rien ne traîne");
    // Supprimé puis oublié : le ménage l'efface vraiment.
    assert_eq!(a.menage().unwrap(), Some(0));
    let j = jeton(&a, "film");
    a.publier(vec![Changement::Retirer { id: "film".into(), base: None }], &muet).unwrap();
    assert_eq!(a.menage().unwrap(), Some(0), "encore dans la corbeille");
    a.publier(vec![Changement::Oublier { jeton: j }], &muet).unwrap();
    assert!(a.menage().unwrap().unwrap() > 3_000_000 && g.0.lock().unwrap().releases[0].2.is_empty());
}

#[test]
fn tout_rechiffrer() {
    let (pc, perdu) = (Poste::new(), Poste::new());
    let racine = pc.dir.path().join("lieu");
    let ouvrir = || { let mut d = Dossier::new(&racine); d.repit = Duration::ZERO; Box::new(d) };
    let (a, ph) = creer(ouvrir(), &pc);
    let b = Archive::ouvrir_phrase(ouvrir(), perdu.hote.clone(), &ph, Some("Perdu")).unwrap();
    let gros = pc.dir.path().join("gros.bin");
    std::fs::write(&gros, vec![5; 1_500_000]).unwrap();
    a.publier(vec![page("velo", None, "v1", vec![("images/i.webp", vec![1; 900])]), Changement::Fiche { id: "g".into(), rayon: "notes".into(), base: None, infos: infos("g"), texte: "g".into(), pieces: vec![PieceVoulue { nom: "fichiers/gros.bin".into(), source: SourcePiece::Fichier(gros) }] }], &muet).unwrap();
    let j = jeton(&a, "velo");
    a.publier(vec![page("velo", Some(&j), "v2", vec![("images/i.webp", vec![2; 900])])], &muet).unwrap();
    a.publier(vec![Changement::Retirer { id: "velo".into(), base: None }], &muet).unwrap();
    a.publier(vec![page("velo", None, "un autre", vec![])], &muet).unwrap();
    let ancienne_cle = perdu.hote.coffre.lire(&format!("archive-{}", a.identifiant())).unwrap();
    a.retirer_appareil(b.appareil()).unwrap();
    a.rechiffrer(&muet).unwrap();
    a.menage().unwrap();
    // Plus un seul objet du lieu ne s'ouvre avec la clé de l'appareil perdu.
    let secret: Value = serde_json::from_str(&ancienne_cle).unwrap();
    let t = babel_moteur::cles::Trousseau::lire(secret["trousseau"].as_str().unwrap()).unwrap();
    let mut n = 0;
    for d in std::fs::read_dir(racine.join("objets")).unwrap().flatten() { for f in std::fs::read_dir(d.path()).unwrap().flatten() { n += 1; assert!(t.ouvrir(&std::fs::read(f.path()).unwrap()).is_err()); } }
    assert!(n >= 6);
    // Et rien n'est perdu : corbeille, versions, images, gros fichier.
    let c = Archive::ouvrir_phrase(ouvrir(), Poste::new().hote.clone(), &ph, Some("Neuf")).unwrap();
    assert_eq!(texte(&c, "velo"), "un autre");
    let r = c.vue().unwrap().contenu.corbeille.keys().next().unwrap().clone();
    c.publier(vec![Changement::Remettre { jeton: r, id: Some("retour".into()), rayon: None }], &muet).unwrap();
    assert_eq!((texte(&c, "retour"), c.piece("retour", &jeton(&c, "retour"), "images/i.webp").unwrap()[0]), ("v2".into(), 2));
    let r = pc.dir.path().join("r");
    c.enregistrer("g", &jeton(&c, "g"), "fichiers/gros.bin", &r, &muet).unwrap();
    assert!(std::fs::read(r).unwrap() == vec![5; 1_500_000]);
}

#[test]
fn modele_3d() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, _) = creer(lieu(&g), &pc);
    let mut stl = vec![b' '; 80];
    stl.extend(500u32.to_le_bytes());
    for i in 0..500u32 { for k in 0..12 { stl.extend((((i + k) % 90) as f32 * 0.37).to_le_bytes()); } stl.extend([0, 0]); }
    a.publier(vec![page("objet", None, "x", vec![("fichiers/Piece.STL", stl.clone()), ("fichiers/texte.stl", b"solid x\nendsolid x\n".to_vec())])], &muet).unwrap();
    let f = a.fiche("objet", &jeton(&a, "objet")).unwrap();
    assert_eq!(f.pieces.iter().map(|p| (p.maille, p.taille)).collect::<Vec<_>>(), [(true, stl.len() as u64), (false, 19)]);
    assert!(a.piece("objet", &f.jeton, "fichiers/Piece.STL").unwrap() == stl);
}

#[test]
fn dossier_copie_et_allegement() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    let gros = pc.dir.path().join("gros.bin");
    std::fs::write(&gros, vec![5; 2_000_000]).unwrap();
    a.publier(vec![page("a", None, "1", vec![("images/i.webp", vec![1; 5000])]), Changement::Fiche { id: "g".into(), rayon: "notes".into(), base: None, infos: infos("g"), texte: "g".into(), pieces: vec![PieceVoulue { nom: "fichiers/gros.bin".into(), source: SourcePiece::Fichier(gros) }] }], &muet).unwrap();
    for n in ["2", "3"] { let j = jeton(&a, "a"); a.publier(vec![page("a", Some(&j), n, vec![])], &muet).unwrap(); }
    // La copie se rouvre seule, sans GitHub, avec la phrase.
    let copie = pc.dir.path().join("copie");
    a.copier_vers(&Dossier::new(&copie), &muet).unwrap();
    g.0.lock().unwrap().coupe = true;
    let c = Archive::ouvrir_phrase(Box::new(Dossier::new(&copie)), Poste::new().hote.clone(), &ph, None).unwrap();
    assert_eq!(c.charger(false).unwrap().contenu, a.vue().unwrap().contenu);
    assert!(c.verifier(&muet).unwrap().is_empty());
    let r = pc.dir.path().join("r");
    c.enregistrer("g", &jeton(&c, "g"), "fichiers/gros.bin", &r, &muet).unwrap();
    assert!(std::fs::read(r).unwrap() == vec![5; 2_000_000]);
    assert_eq!(genre(c.publier(vec![page("z", None, "z", vec![])], &muet)), "interdit");
    // Une archive vit aussi entièrement dans un dossier, avec un vrai ménage.
    let mut d = Dossier::new(&copie);
    d.repit = Duration::ZERO;
    let d = Archive::ouvrir_phrase(Box::new(d), Poste::new().hote.clone(), &ph, Some("D")).unwrap();
    d.publier(vec![Changement::Petit { cle: "reglages/historique".into(), valeur: Some(json!({ "versions": 0, "jours": 30 })) }], &muet).unwrap();
    let j = jeton(&d, "a");
    d.publier(vec![page("a", Some(&j), "4", vec![])], &muet).unwrap();
    assert!(d.menage().unwrap().unwrap() > 0);
    assert!(d.verifier(&muet).unwrap().is_empty());
    assert_eq!(texte(&d, "a"), "4");
    g.0.lock().unwrap().coupe = false;
    // Alléger GitHub : l'historique disparaît, pas les fiches.
    let avant = a.vue().unwrap().contenu.clone();
    a.alleger().unwrap();
    let s = g.0.lock().unwrap();
    assert!(s.commits[s.tete.as_ref().unwrap()].1.is_empty());
    drop(s);
    let n = Archive::ouvrir_phrase(lieu(&g), Poste::new().hote.clone(), &ph, None).unwrap();
    assert_eq!(n.charger(false).unwrap().contenu, avant);
    assert!(n.verifier(&muet).unwrap().is_empty());
    let j = jeton(&a, "a");
    a.publier(vec![page("a", Some(&j), "après", vec![])], &muet).unwrap();
}

#[test]
fn g12_rien_de_lisible_nulle_part() {
    let (g, pc) = (FauxGithub::default(), Poste::new());
    let (a, ph) = creer(lieu(&g), &pc);
    let temoins = ["Zibeline", "cadenas-violet", "Chouquette"];
    let gros = pc.dir.path().join("Chouquette.bin");
    std::fs::write(&gros, "Zibeline ".repeat(200_000)).unwrap();
    a.publier(vec![Changement::Fiche { id: "cadenas-violet".into(), rayon: "notes".into(), base: None, infos: infos("Zibeline"), texte: "Zibeline et compagnie".into(),
        pieces: vec![PieceVoulue { nom: "images/Chouquette.webp".into(), source: SourcePiece::Octets(b"Zibeline".to_vec()) }, PieceVoulue { nom: "fichiers/Chouquette.bin".into(), source: SourcePiece::Fichier(gros.clone()) }] },
        Changement::Rayon { rayon: "cadenas-violet".into(), valeur: Some(json!({ "nom": "Chouquette" })) }, Changement::Petit { cle: "cadenas-violet".into(), valeur: Some(json!("Zibeline")) }], &muet).unwrap();
    std::fs::remove_file(gros).unwrap();
    a.piece("cadenas-violet", &jeton(&a, "cadenas-violet"), "images/Chouquette.webp").unwrap();
    let b = Archive::ouvrir_phrase(lieu(&g), pc.hote.clone(), &ph, Some("Zibeline")).unwrap();
    b.charger(false).unwrap();
    let mut tout: Vec<(String, Vec<u8>)> = vec![];
    let s = g.0.lock().unwrap();
    tout.extend(s.blobs.iter().map(|(k, v)| (format!("blob {k}"), v.clone())));
    tout.extend(s.vu.iter().map(|v| ("réseau".into(), v.clone())));
    tout.extend(s.arbres.values().flat_map(|a| a.keys()).map(|c| ("chemin".into(), c.clone().into_bytes())));
    tout.extend(s.releases.iter().flat_map(|r| &r.2).flat_map(|a| [("nom".to_string(), a.1.clone().into_bytes()), ("release".into(), a.2.clone())]));
    fn dossier(p: &std::path::Path, tout: &mut Vec<(String, Vec<u8>)>) { for f in std::fs::read_dir(p).unwrap().flatten() { tout.push(("nom local".into(), f.file_name().to_string_lossy().into_owned().into_bytes())); if f.path().is_dir() { dossier(&f.path(), tout) } else { tout.push((f.path().display().to_string(), std::fs::read(f.path()).unwrap())) } } }
    dossier(pc.dir.path(), &mut tout);
    let mots: Vec<&str> = ph.split(' ').collect();
    let secrets = [mots[..3].join(" "), "AGE-SECRET-KEY".into(), "cle ".into()];
    for (ou, v) in &tout { for m in temoins.iter().map(|s| s.to_string()).chain(secrets.iter().cloned()) { assert!(!v.windows(m.len()).any(|w| w.eq_ignore_ascii_case(m.as_bytes())), "« {m} » lisible dans {ou}"); } }
    assert!(tout.len() > 30);
}

/// G13 : l'outil officiel rouvre tout, sans une ligne de Babel. BABEL_AGE : le dossier de « age » 1.4 ou plus.
#[test]
fn g13_outil_officiel() {
    let Ok(age) = std::env::var("BABEL_AGE") else { eprintln!("BABEL_AGE absent : essai sauté"); return };
    use std::process::Command;
    let pc = Poste::new();
    let racine = pc.dir.path().join("archive");
    let (a, ph) = creer(Box::new(Dossier::new(&racine)), &pc);
    a.publier(vec![page("velo", None, "Réparer le vélo", vec![("images/i.webp", vec![3; 700])])], &muet).unwrap();
    let ouvrir = |phrase: &str, f: &str| {
        let chemin = format!("{age};{}", std::env::var("PATH").unwrap());
        let r = Command::new(format!("{age}/age")).args(["-d", "-j", "batchpass"]).arg(racine.join(f)).env("PATH", chemin).env("AGE_PASSPHRASE", phrase).output().unwrap();
        assert!(r.status.success(), "{f} : {}", String::from_utf8_lossy(&r.stderr));
        r.stdout
    };
    let secours = pc.dir.path().join("secours.txt");
    std::fs::write(&secours, ouvrir(&ph, "cles/phrase.age")).unwrap();
    let r = Command::new(format!("{age}/age")).arg("-d").arg("-i").arg(&secours).arg(racine.join("cles/secours.age")).output().unwrap();
    let t = String::from_utf8(r.stdout).unwrap();
    let cle = t.lines().find_map(|l| l.strip_prefix("cle ")).expect("trousseau lisible");
    let dezip = |v: Vec<u8>| zstd::decode_all(&v[..]).unwrap();
    let tete: Value = serde_json::from_slice(&dezip(ouvrir(cle, "tete.age"))).unwrap();
    assert_eq!(tete["journal"][0]["c"]["infos"]["titre"], "Réparer le vélo");
    let mut trouve = false;
    for d in std::fs::read_dir(racine.join("objets")).unwrap().flatten() { for f in std::fs::read_dir(d.path()).unwrap().flatten() {
        let v = dezip(ouvrir(cle, &format!("objets/{}/{}", d.file_name().to_string_lossy(), f.file_name().to_string_lossy())));
        trouve |= serde_json::from_slice::<Value>(&v).is_ok_and(|v| v["texte"] == "Réparer le vélo");
    } }
    assert!(trouve);
}

/// docs/ARCHIVE.md suffit pour écrire un autre lecteur : celui de outils/ n'a pas une ligne du moteur, et trouve les mêmes octets.
#[test]
fn lecteur_independant() {
    let Ok(age) = std::env::var("BABEL_AGE") else { eprintln!("BABEL_AGE absent : essai sauté"); return };
    let (d, pc) = (tempfile::tempdir().unwrap(), Poste::new());
    let (a, ph) = creer(Box::new(Dossier::new(d.path())), &pc);
    let mut stl = vec![b' '; 80]; stl.extend(40u32.to_le_bytes());
    for t in 0..40u32 { for k in 0..12 { stl.extend(((((t / 2) * 7 + k * 3) % 11) as f32).to_le_bytes()); } stl.extend((t as u16 % 3).to_le_bytes()); }
    let gros: Vec<u8> = (0..1_500_000u32).map(|i| (i.wrapping_mul(2_654_435_761) >> 13) as u8).collect();
    a.publier((0..40).map(|i| page(&format!("fiche-{i}"), None, &format!("Fiche {i}"), vec![])).collect(), &muet).unwrap();
    a.menage().unwrap();
    let f = |c: Changement, t: &str| { let Changement::Fiche { id, rayon, base, pieces, .. } = c else { unreachable!() }; Changement::Fiche { id, rayon, base, infos: json!({ "titre": t }).as_object().unwrap().clone(), texte: format!("---\ntitre: {t}\n---\n\nœuvre"), pieces } };
    a.publier(vec![f(page("l-oeuvre-d-ete", None, "", vec![("fichiers/piece.stl", stl.clone()), ("images/01.webp", vec![7; 5000])]), "L'œuvre d'été !")], &muet).unwrap();
    for i in 0..20 { a.publier(vec![Changement::Deplacer { id: format!("fiche-{i}"), rayon: "jeux/mods".into() }], &muet).unwrap(); }
    a.publier(vec![Changement::Retirer { id: "fiche-39".into(), base: None }], &muet).unwrap();
    // Un appareil retiré : la suite est écrite avec une autre clé.
    let tel = Archive::ouvrir_phrase(Box::new(Dossier::new(d.path())), Poste::new().hote.clone(), &ph, Some("Téléphone")).unwrap();
    let id = tel.charger(false).unwrap().appareils.last().unwrap().id.clone();
    a.charger(false).unwrap(); a.retirer_appareil(&id).unwrap();
    let tmp = tempfile::tempdir().unwrap(); let chemin = tmp.path().join("gros.bin"); std::fs::write(&chemin, &gros).unwrap();
    let mut c = page("apres", None, "Après le retrait", vec![]); if let Changement::Fiche { pieces, .. } = &mut c { pieces.push(PieceVoulue { nom: "fichiers/gros.bin".into(), source: SourcePiece::Fichier(chemin) }); }
    a.publier(vec![c], &muet).unwrap();
    assert!(jeton(&a, "apres").ends_with("~1"));

    let s = std::process::Command::new("node").arg("../outils/lire-archive.mjs").arg(d.path()).arg("--tout").env("AGE", format!("{age}/age.exe")).env("BABEL_PHRASE", &ph).output().unwrap();
    assert!(s.status.success(), "{}", String::from_utf8_lossy(&s.stderr));
    let lues: Vec<Value> = serde_json::from_slice(&s.stdout).unwrap();
    let v = a.charger(false).unwrap();
    assert_eq!(lues.len(), v.contenu.fiches.len());
    let h = |o: &[u8]| babel_moteur::etat::empreinte(o);
    for l in &lues {
        let id = l["id"].as_str().unwrap(); let c = &v.contenu.fiches[id];
        assert_eq!(l["rayon"], c.rayon); assert_eq!(l["texte"], h(texte(&a, id).as_bytes()), "{id}");
    }
    let de = |id: &str| lues.iter().find(|l| l["id"] == id).unwrap()["pieces"].clone();
    assert_eq!(de("l-oeuvre-d-ete"), json!({ "fichiers/piece.stl": h(&stl), "images/01.webp": h(&[7; 5000]) }));
    assert_eq!(de("apres"), json!({ "fichiers/gros.bin": h(&gros) }));
}

/// Tout ce qui a été confié à l'archive se relit sans elle : textes, liens, fichiers, et noms que Windows refuse.
#[cfg(feature = "export")]
#[test]
fn export_en_clair() {
    let (d, pc, sortie) = (tempfile::tempdir().unwrap(), Poste::new(), tempfile::tempdir().unwrap());
    let (a, ph) = creer(Box::new(Dossier::new(d.path())), &pc);
    let profond = vec!["rayon-au-nom-long"; 12].join("/");
    let fiche = |id: &str, rayon: &str, texte: &str, pieces: Vec<(&str, Vec<u8>)>| { let mut c = page(id, None, texte, pieces); if let Changement::Fiche { rayon: r, infos, .. } = &mut c { *r = rayon.into(); infos.insert("titre".into(), json!(format!("Titre de {id} <b>"))); } c };
    let guide = "---\ntitre: Vélo\n---\n\n# Réparer\n\nVoir [l'autre](../con/README.md), ![](images/01.webp) et [le plan](fichiers/LPT1.pdf).\n\n<script>alert(1)</script>\n";
    a.publier(vec![
        fiche("velo", "notes", guide, vec![("images/01.webp", vec![7; 3000]), ("fichiers/LPT1.pdf", vec![9; 2_000_000]), ("fichiers/Nul.txt", vec![1]), ("fichiers/nul.txt", vec![2])]),
        fiche("con", "jeux/aux", "Un texte.", vec![]),
        fiche("perdue", &profond, "Tout au fond.", vec![(&format!("fichiers/{}.txt", "é".repeat(90)), vec![3])]),
    ], &muet).unwrap();
    a.publier(vec![Changement::Rayon { rayon: "jeux/aux".into(), valeur: Some(json!({ "nom": "Jeux d'à côté" })) }], &muet).unwrap();
    // Avec la phrase seule, sur un autre poste, sans rien écrire dans l'archive.
    let avant = std::fs::read(d.path().join("tete.age")).unwrap();
    let b = Archive::ouvrir_phrase(Box::new(Dossier::new(d.path())), Poste::new().hote.clone(), &ph, None).unwrap();
    let r = babel_moteur::export::exporter(&b, sortie.path(), &muet).unwrap();
    assert_eq!((r.fiches, r.fichiers), (3, 5));
    assert_eq!(std::fs::read(d.path().join("tete.age")).unwrap(), avant);
    let lire = |c: &str| std::fs::read_to_string(r.dossier.join(c)).unwrap_or_else(|e| panic!("{c} : {e}"));
    let t = lire("notes/velo/README.md");
    assert!(t.contains("(../../jeux/_aux/_con/README.md)") && t.contains("(images/01.webp)") && t.contains("(fichiers/_LPT1.pdf)") && t.contains("<script>"), "{t}");
    assert_eq!(std::fs::read(r.dossier.join("notes/velo/fichiers/_LPT1.pdf")).unwrap(), vec![9; 2_000_000]);
    let h = lire("notes/velo/index.html");
    assert!(h.contains("../../jeux/_aux/_con/index.html") && !h.contains("<script") && h.contains("Titre de velo &lt;b&gt;") && !h.contains("titre: Vélo"), "{h}");
    assert_eq!(std::fs::read_dir(r.dossier.join("notes/velo/fichiers")).unwrap().count(), 3);
    let i = lire("index.html");
    assert!(i.contains("Jeux d'à côté") && i.contains("jeux/_aux/_con/index.html"), "{i}");
    let j: Value = serde_json::from_str(&lire("babel.json")).unwrap();
    let p = j["fiches"].as_array().unwrap().iter().find(|x| x["id"] == "perdue").unwrap();
    assert_eq!(p["rayon"], profond);
    assert_eq!(lire(&format!("{}/README.md", p["dossier"].as_str().unwrap())), "Tout au fond.");
    fn voir(d: &std::path::Path, l: &mut Vec<usize>) { for f in std::fs::read_dir(d).unwrap() { let p = f.unwrap().path(); l.push(p.to_string_lossy().encode_utf16().count()); if p.is_dir() { voir(&p, l); } } }
    let mut l = vec![]; voir(&r.dossier, &mut l);
    assert!(l.iter().all(|n| *n <= 260), "{:?}", l.iter().max());
    // Un deuxième export ne touche pas au premier ; un export annulé ne laisse rien.
    assert_ne!(babel_moteur::export::exporter(&b, sortie.path(), &muet).unwrap().dossier, r.dossier);
    assert_eq!(genre(babel_moteur::export::exporter(&b, sortie.path(), &|_, _| false)), "annule");
    assert_eq!(std::fs::read_dir(sortie.path()).unwrap().count(), 2);
}
