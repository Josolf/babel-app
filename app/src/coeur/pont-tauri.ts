import { t } from '../../../noyau/textes.ts';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Avancement, Pont } from './pont.ts';

const extension = (nom: string) => nom.split('.').pop()!.toLowerCase();

export const pontTauri: Pont = {
  api: (methode, chemin, corps, cacheDabord) => invoke('api', { methode, chemin, corps: corps ?? null, cacheDabord: cacheDabord ?? false }),
  texte: (sha, depot) => invoke('texte', { sha, depot: depot ?? null }),
  connexion: () => invoke('connexion'),
  connecter: (jeton, depot) => invoke('connecter', { jeton, depot: depot ?? null }),
  creerDepot: (nom, publique) => invoke('creer_depot', { nom, public: publique, description: publique ? t.pont.descriptionPartage : t.pont.descriptionArchive }),
  deconnecter: (garder) => invoke('deconnecter', { garder: !!garder }),
  telecharger: (d) => invoke('telecharger', { sha256: null, taille: null, ...d }),
  annuler: (id) => invoke('annuler', { id }),
  montrer: (chemin) => invoke('montrer', { chemin }),
  ouvrir: (url) => invoke('ouvrir', { url }),
  choisirFichiers: () => invoke('choisir_fichiers', { titre: t.edition.ajouterFichiersFiche }),
  lireChoisi: (chemin) => invoke('lire_choisi', { chemin }),
  lireMorceau: async (chemin, debut, fin) => new Uint8Array(await invoke<ArrayBuffer>('lire_morceau', { chemin, debut, fin })),
  envoyer: (d) => invoke('envoyer', d),
  copier: (d) => invoke('copier', d),
  exporter: (d) => invoke('exporter', d),
  pdf: (nom) => invoke('pdf', { nom }),
  wingetInstalles: () => invoke('winget_installes'),
  wingetInstaller: (ids) => invoke('winget_installer', { ids }),
  brouillons: () => invoke('brouillons'),
  brouillonEcrire: (id, contenu) => invoke('brouillon_ecrire', { id, contenu }),
  brouillonSupprimer: (id) => invoke('brouillon_supprimer', { id }),
  cacheTaille: () => invoke('cache_taille'),
  cacheVider: () => invoke('cache_vider'),
  acces: () => invoke('acces'),
  majChercher: () => invoke('maj_chercher'),
  majTelecharger: () => invoke('maj_telecharger'),
  majInstaller: () => invoke('maj_installer'),
  urlImage: (sha, nom, depot) => `http://babel.localhost/${depot ? `${depot}/` : ''}${sha}.${extension(nom)}`,
  moteur: (nom, donnees) => invoke('moteur', { nom, donnees: donnees ?? {} }),
  exporterClair: (titre, suivi) => invoke('exporter_clair', { titre, suivi }),
  recuperer: (d) => invoke('recuperer', { sha256: null, ...d }),
  urlArchive: (jeton, id, nom) => `http://babel.localhost/a/${[jeton, id, ...nom.split('/')].map(encodeURIComponent).join('/')}`,
  changerDepot: (depot) => invoke('changer_depot', { depot }),
  suivre: (f) => { const fin = listen<Avancement>('avancement', (e) => f(e.payload)); return () => { void fin.then((x) => x()); }; },
};
