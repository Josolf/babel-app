import { simplifier } from './recherche.ts';

/** Les décors disponibles, et les mots qui les font choisir tout seuls. Images : app/decor/, puis app/src/images/salles/. */
export const SALLES = {
  'logiciels': { nom: 'Poste de travail', mots: 'bureau windows navigateur ecran moniteur productivite' },
  'mes-outils': { nom: 'Forge', mots: 'atelier bricolage outillage forge' },
  'modeles-3d': { nom: 'Impression 3D', mots: '3d impression imprimante filament stl 3mf slicer openscad elegoo bambu' },
  'configurations': { nom: 'Salle des machines', mots: 'reglages reglage profil pilote drivers' },
  'scripts': { nom: 'Alcôve du code', mots: 'code programmation developpement ide editeur git terminal powershell bash python javascript rust node compilateur' },
  'procedures': { nom: 'Salle des cartes', mots: 'carte plan orientation gps itineraire' },
  'archives': { nom: 'Grande bibliothèque', mots: 'livre livres lecture ebook epub documentation notes sauvegarde archivage backup zip compression pdf' },
  'jeux': { nom: 'Salle d’arcade', mots: 'jeu jeux gaming manette steam emulateur emulation console moonlight sunshine arcade' },
  'cartes': { nom: 'Table de duel', mots: 'yugioh proxy proxies tcg deck decks magic pokemon duel' },
  'musique': { nom: 'Studio de musique', mots: 'musique audio son micro deezer spotify mp3 vinyle instrument' },
  'cinema': { nom: 'Cinéma', mots: 'film films video videos serie series streaming youtube stremio tv television lecteur' },
  'photo': { nom: 'Chambre noire', mots: 'photo photos image images capture retouche appareil galerie' },
  'dessin': { nom: 'Atelier de dessin', mots: 'dessin graphisme design illustration icone icones police theme couleurs wallpaper personnalisation pixel' },
  'reseau': { nom: 'Salle des serveurs', mots: 'reseau serveur serveurs homelab proxmox docker lxc vpn dns wifi ssh hebergement adguard tailscale switch ethernet nas' },
  'securite': { nom: 'Coffre-fort', mots: 'securite mot-de-passe passe chiffrement bitwarden antivirus 2fa cle cybersecurite' },
  'electronique': { nom: 'Banc d’électronique', mots: 'electronique arduino esp32 raspberry soudure circuit usb materiel firmware' },
  'robots': { nom: 'Atelier des robots', mots: 'ia robot bot ollama llm claude chatgpt automate intelligence discord' },
  'espace': { nom: 'Observatoire', mots: 'espace astronomie etoiles planete telescope science' },
  'labo': { nom: 'Laboratoire', mots: 'chimie laboratoire experience prototype analyse debogage' },
  'horloge': { nom: 'Grande horloge', mots: 'temps heure horloge minuteur planification agenda calendrier automatisation tache autoclicker clic' },
  'courrier': { nom: 'Bureau de poste', mots: 'courrier mail email messagerie message notification notifications partage transfert localsend synchronisation cloud' },
  'tresor': { nom: 'Trésorerie', mots: 'argent budget finance finances comptabilite facture achat prix banque' },
  'salon': { nom: 'Salon', mots: 'maison domotique salon meuble decoration support stand' },
  'cuisine': { nom: 'Cuisine', mots: 'cuisine recette recettes repas courses' },
  'serre': { nom: 'Serre', mots: 'jardin plante plantes nature arrosage meteo ecologie' },
  'garage': { nom: 'Garage', mots: 'voiture auto moto velo garage mecanique vehicule' },
  'voyage': { nom: 'Dirigeable', mots: 'voyage voyages transport avion vacances emploi stage stages' },
  'ocean': { nom: 'Sous-marin', mots: 'ocean mer poisson aquarium plongee bateau' },
  'sport': { nom: 'Salle de sport', mots: 'sport musculation entrainement course fitness performance benchmark' },
  'sante': { nom: 'Infirmerie', mots: 'sante medecine reparation depannage diagnostic restauration' },
  'mobile': { nom: 'Boutique mobile', mots: 'mobile telephone smartphone apk launcher iphone samsung tablette' },
  'usine': { nom: 'Chaîne de montage', mots: 'usine compilation build ci cd deploiement production conteneur conteneurs' },
  'controle': { nom: 'Tour de contrôle', mots: 'supervision surveillance monitoring statistiques tableau-de-bord mesure beszel grafana dashboard' },
  'vaisseau': { nom: 'Passerelle de vaisseau', mots: 'vaisseau lancement lanceur futur simulation vr' },
  'energie': { nom: 'Centrale électrique', mots: 'energie batterie alimentation electricite puissance overclocking consommation' },
  'ecole': { nom: 'Salle de classe', mots: 'ecole cours apprentissage formation etude etudes tutoriel tuto langue langues maths revision projet-scolaire' },
  'detective': { nom: 'Bureau du détective', mots: 'enquete recherche journal journaux logs indice osint trouver fouille' },
  'direct': { nom: 'Plateau de direct', mots: 'direct stream diffusion twitch obs enregistrement webcam montage' },
  'magie': { nom: 'Antre du sorcier', mots: 'magie astuce astuces hack mod mods modding registre sorcier' },
  'mine': { nom: 'Mine de cristaux', mots: 'mine extraction donnees data scraping crypto minage collecte minecraft' },
  'chateau': { nom: 'Salle du trône', mots: 'chateau roi medieval rpg administration administrateur royaume histoire fantasy' },
  'cafe': { nom: 'Café', mots: 'cafe pause detente bar boisson discussion bureautique' },
  'marche': { nom: 'Marché', mots: 'marche boutique magasin vente commerce store paquet paquets gestionnaire-de-paquets winget' },
  'camping': { nom: 'Campement', mots: 'camping randonnee montagne foret aventure bivouac nuit' },
  'gare': { nom: 'Quai de gare', mots: 'gare rail horaire horaires migration trajet sncf metro' },
  'couture': { nom: 'Atelier de couture', mots: 'couture tissu vetement vetements mode costume cosplay deguisement' },
  'animaux': { nom: 'Coin des animaux', mots: 'animal animaux chat chats chien chiens veterinaire' },
  'fete': { nom: 'Salle des fêtes', mots: 'fete anniversaire cadeau cadeaux noel surprise soundboard' },
  'imprimerie': { nom: 'Imprimerie', mots: 'imprimerie papier affiche scanner scan impression-papier mise-en-page word flyer' },
  'buanderie': { nom: 'Buanderie', mots: 'nettoyage debloat cache menage lessive desinstallation desinstaller' },
} as const;

export type Salle = keyof typeof SALLES;
export const LISTE_SALLES = Object.keys(SALLES) as Salle[];
export const estSalle = (s: string): s is Salle => Object.hasOwn(SALLES, s);

const MOTS = LISTE_SALLES.map((s) => [s, new Set<string>(SALLES[s].mots.split(' '))] as const);

const SALLES_DES_RAYONS: Record<string, Salle> = { sites: 'voyage', listes: 'archives', tutoriels: 'ecole', notes: 'courrier', ressources: 'tresor' };

/** La salle d'une catégorie : la sienne, celle dont les mots lui ressemblent, ou la grande bibliothèque. */
export function salleDeCategorie(c: string): Salle {
  if (estSalle(c)) return c;
  if (SALLES_DES_RAYONS[c]) return SALLES_DES_RAYONS[c];
  const mots = c.split('-');
  for (const [s, connus] of MOTS) if (mots.some((m) => connus.has(m))) return s;
  return 'archives';
}

/** La salle choisie dans la fiche, sinon celle dont parlent ses étiquettes et son titre, sinon celle de sa catégorie. */
export function salleDe(e: { categorie: string; titre: string; resume: string; etiquettes: string[]; salle?: string }): Salle {
  if (e.salle && estSalle(e.salle)) return e.salle;
  const lots: [Set<string>, number][] = [[new Set(e.etiquettes.flatMap((t) => [simplifier(t).replace(/ /g, '-'), ...simplifier(t).split(' ')])), 3], [new Set(simplifier(e.titre).split(' ')), 3], [new Set(simplifier(e.resume).split(' ')), 1]];
  let choix = salleDeCategorie(e.categorie), mieux = 2;
  for (const [s, mots] of MOTS) {
    let n = s === e.categorie ? 1 : 0;
    for (const [l, poids] of lots) for (const m of l) if (mots.has(m)) n += poids;
    if (n > mieux) { mieux = n; choix = s; }
  }
  return choix;
}
