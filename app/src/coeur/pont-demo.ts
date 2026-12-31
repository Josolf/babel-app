import type { Entree } from '../../../noyau/types.ts';
import { FauxGithub } from './faux-github.ts';
import { FauxMoteur } from './faux-moteur.ts';
import { versBase64 } from './images.ts';
import { Souci, type Avancement, type Connexion, type Pont } from './pont.ts';

/** Un fichier choisi : celui que l'essai a préparé, ou du texte ordinaire. */
const contenu = (chemin: string) => new Uint8Array((window as any).__choix?.[chemin.slice(3)] ?? new TextEncoder().encode('petit'));

/**
 * Le même contrat que Rust, dans un simple navigateur, sur une copie en mémoire du dossier local.
 * ?scenario= vide | nouveau | chiffree | chiffree-fermee | depot-vide | horsligne | jeton | limite | cinqcents | large | expire | maj | maj-refusee | maj-autorisation
 */
type Demo = Pont & { faux: FauxGithub; journal: string[]; coffre: FauxMoteur };
export async function creerPontDemo(): Promise<Demo> {
  const scenario = new URLSearchParams(location.search).get('scenario') ?? '';
  const brut = await (await fetch('/demo/depot.json')).json() as Record<string, string>;
  const octets = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  const fichiers = Object.fromEntries(Object.entries(brut).map(([c, b]) => [c, octets(b)]));
  if (scenario === 'cinqcents') {
    const cat = JSON.parse(new TextDecoder().decode(fichiers['catalogue.json']!));
    const m = cat.entrees as Entree[];
    cat.entrees = Array.from({ length: 500 }, (_, i) => ({ ...m[i % m.length]!, id: i < m.length ? m[i]!.id : `fiche-${i}`, titre: i < m.length ? m[i]!.titre : `${m[i % m.length]!.titre} ${i}`, voir_aussi: [], liens: [] }));
    for (const e of cat.entrees as Entree[]) fichiers[`${e.categorie}/${e.id}/README.md`] ??= fichiers[`${m[0]!.categorie}/${m[0]!.id}/README.md`]!;
    delete cat.empreintes; for (const e of cat.entrees) { e.images = []; e.fichiers = []; }
    for (const c of Object.keys(fichiers)) if (/\/(images|fichiers)\//.test(c)) delete fichiers[c];
    fichiers['catalogue.json'] = new TextEncoder().encode(JSON.stringify(cat));
  }
  const faux = await FauxGithub.avec(fichiers);
  if (scenario === 'nouveau') faux.depot = 'alice/ailleurs';
  // Chaque dépôt a son moteur : passer à l'archive chiffrée change de dépôt.
  const moteurs = new Map<string, FauxMoteur>(), moteurDe = (d: string) => { let m = moteurs.get(d); if (!m) moteurs.set(d, m = new FauxMoteur()); return m; };
  let depot = 'camille/babel';
  if (scenario.startsWith('chiffree')) { const m = moteurDe(depot); m.remplir(fichiers); m.ouverte = scenario === 'chiffree'; }
  const publique = await FauxGithub.avec({ 'README.md': '# Partage\n' }, 'camille/babel-partage');
  let partageExiste = false;
  const images = new Map<string, string>();
  const journal: string[] = [];
  const suiveurs = new Set<(a: Avancement) => void>();
  const annules = new Set<string>();
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const secousse = async (id: string, total: number) => {
    for (let i = 1; i <= 10; i++) {
      await pause(40);
      if (annules.delete(id)) throw { genre: 'annule', code: 'telechargementAnnule' };
      for (const s of suiveurs) s({ id, recu: Math.round(total * i / 10), total });
    }
  };
  const d = (x: Record<string, unknown>) => { for (const [c, v] of Object.entries(x)) faux.autres.set(c, v); };
  d({ 'repos/camille/veilleuse': { full_name: 'camille/veilleuse', description: 'Warmer screen at night', private: true, stargazers_count: 0, pushed_at: '2026-12-23T10:00:00Z', topics: ['screen'], license: null, name: 'veilleuse' } });
  d({ 'repos/exemple/outil': { full_name: 'exemple/outil', name: 'outil-pratique', description: 'Range les fichiers tout seul.', private: false, topics: ['fichiers'], license: { spdx_id: 'MIT' }, stargazers_count: 12, pushed_at: '2026-11-01T10:00:00Z' } });
  d({ 'repos/camille/veilleuse/releases/latest': { id: 1, tag_name: 'v0.2.0', name: 'Veilleuse 0.2', published_at: '2026-12-23T10:00:00Z', assets: [{ id: 7, name: 'Veilleuse-Setup.exe', size: 12_400_000, digest: null }] } });
  // Le README et une image de « camille/veilleuse », comme si le dépôt répondait.
  const image = [...faux.fichiers].find(([c]) => c.startsWith('modeles-3d/') && c.includes('/images/'))?.[1] ?? '';
  d({
    'repos/camille/veilleuse/readme': { path: 'README.md', content: btoa(String.fromCharCode(...new TextEncoder().encode(README_DEMO))) },
    'repos/camille/veilleuse/git/trees/HEAD?recursive=1': { truncated: false, tree: ['accueil', 'menu'].map((n) => ({ path: `docs/images/${n}.webp`, type: 'blob', sha: image, size: 1000 })) },
  });
  let connecte = scenario !== 'vide' && scenario !== 'nouveau';
  const brouillons = new Map<string, unknown>(Object.entries(JSON.parse(sessionStorage.getItem('brouillons') ?? '{}')));
  const sauver = () => sessionStorage.setItem('brouillons', JSON.stringify(Object.fromEntries(brouillons)));
  faux.avant = (m, c) => {
    if (scenario === 'depot-vide' && c.includes('/git/trees/main')) return { statut: 409, corps: {}, hors_ligne: false, date: 0 };
    if (scenario === 'jeton') return { statut: 401, corps: {}, hors_ligne: false, date: 0 };
    if (scenario === 'limite') return { statut: 403, corps: {}, hors_ligne: false, date: 0, reste: 0, reprise: Math.floor(Date.now() / 1000) + 1800 };
    if ((scenario === 'horsligne' || sessionStorage.getItem('coupe')) && !(m === 'GET' && c.includes('/git/trees/main'))) throw { genre: 'hors_ligne', code: 'injoignable' };
  };
  (window as any).__publique = publique;
  const pont: Demo = {
    faux, journal, get coffre() { return moteurDe(depot); },
    async api(m, c, corps, cacheDabord) {
      if (cacheDabord) throw { genre: 'absent', code: 'rienEnCache' };
      if (c.startsWith('repos/camille/babel-partage')) {
        if (!partageExiste) return { statut: 404, corps: {}, hors_ligne: false, date: 0 };
        if (c === 'repos/camille/babel-partage') return { statut: 200, corps: { private: false }, hors_ligne: false, date: 0 };
        return publique.api(m, c, corps);
      }
      const r = await faux.api(m, c, corps);
      return scenario === 'horsligne' ? { ...r, hors_ligne: true, date: Math.floor(Date.now() / 1000) - 86_400 } : r;
    },
    texte: async (sha, d = depot) => { if (d.endsWith('-partage')) return publique.texte(sha); if (d !== faux.depot && !d.startsWith('exemple/') && d !== 'camille/veilleuse' && d !== 'alice/ailleurs') throw { genre: 'introuvable', code: 'introuvable' }; return faux.texte(sha); },
    async connexion(): Promise<Connexion> { return { depot, partage: 'camille/babel-partage', connecte, origine: connecte ? 'jeton' : null, gh: scenario !== 'nouveau' && !this.telephone }; },
    async connecter(jeton, depot) {
      await pause(150);
      if (jeton === 'mauvais') throw { genre: 'jeton', code: 'jetonExpire' };
      if (scenario === 'nouveau' && !depot) throw { genre: 'depot_absent', code: 'depotAbsent', valeur: 'alice/babel' };
      connecte = true;
    },
    moteur: (nom, d) => moteurDe(depot).appeler(nom, structuredClone(d)) as Promise<never>,
    async exporterClair(_, suivi) { journal.push('exporterClair'); await secousse(suivi, 18); return { chemin: 'C:/demo/Babel en clair', fiches: 18, fichiers: 11 }; },
    async recuperer(r) {
      journal.push(`recuperer ${r.nom}`); await secousse(r.id, 1e6);
      const chemin = `C:\\Temp\\${r.nom}`, taille = r.origine.type === 'release' ? faux.releases.flatMap((x) => x.assets).find((a) => a.id === (r.origine as { fichier: number }).fichier)?.size ?? 1e6 : 1e6;
      moteurDe(depot).choisis.set(chemin, { taille, octets: null });
      return { chemin, nom: r.nom, taille };
    },
    urlArchive: (jeton, id, nom) => moteurDe(depot).url(jeton, id, nom),
    async changerDepot(d) { journal.push(`depot ${d}`); depot = d; },
    async creerDepot(nom, pub) { if (!pub && scenario === 'creation') return `camille/${nom}`; if (pub && scenario !== 'refus') { partageExiste = true; journal.push(`depot public ${nom}`); return `camille/${nom}`; } throw { genre: 'refuse', code: 'jetonSansCreation' }; },
    async deconnecter() { connecte = false; },
    async telecharger(t) { journal.push(`telecharger ${t.nom}`); await secousse(t.id, t.taille ?? 1e6); return `C:\\Téléchargements\\${t.nom}`; },
    async annuler(id) { annules.add(id); },
    async montrer(c) { journal.push(`montrer ${c}`); },
    async ouvrir(u) { journal.push(`ouvrir ${u}`); },
    async choisirFichiers() {
      const choix = (window as any).__choix as Record<string, number[]> | undefined;
      const l = choix ? Object.entries(choix).map(([nom, o]) => ({ chemin: `C:\\${nom}`, nom, taille: o.length })) : [{ chemin: 'C:\\petit.txt', nom: 'petit.txt', taille: 5 }, { chemin: 'C:\\gros outil.zip', nom: 'gros outil.zip', taille: 40_000_000 }];
      for (const f of l) moteurDe(depot).choisis.set(f.chemin, { taille: f.taille, octets: f.taille < 5e6 ? contenu(f.chemin) : null });
      return l;
    },
    async lireChoisi(c) { return versBase64(contenu(c)); },
    async lireMorceau(c, a, z) { return contenu(c).slice(a, z); },
    async envoyer(e) { journal.push(`envoyer ${e.nom}`); await secousse(e.id, 40_000_000); const nom = e.nom.replace(/ /g, '-'); faux.releases.find((r) => r.id === e.release)!.assets.push({ id: Date.now(), name: nom, size: 40_000_000, digest: '' }); return { id: 1, nom, taille: 40_000_000, sha256: 'a'.repeat(64) }; },
    async copier(e) { journal.push(`copier ${e.nom}`); await secousse(e.id, 1e6); return { id: 1, nom: e.nom, taille: 1e6, sha256: 'b'.repeat(64) }; },
    async exporter(e) { journal.push(`exporter ${e.nom} ${e.pieces.length}`); (window as any).__page = e.page; await secousse(e.id, e.pieces.length); return `C:\\Téléchargements\\${e.nom}`; },
    async pdf(n) { journal.push(`pdf ${n}`); (window as any).__impression = document.querySelector('.impression')?.outerHTML; return `C:\\Téléchargements\\${n}`; },
    async wingetInstalles() { await pause(200); return [{ id: '7zip.7zip', nom: '7-Zip 25.01 (x64)' }, { id: 'VideoLAN.VLC', nom: 'VLC media player' }]; },
    async wingetInstaller(ids) { journal.push(`winget ${ids.join(' ')}`); },
    async brouillons() { return [...brouillons.values()]; },
    async brouillonEcrire(id, c) { brouillons.set(id, structuredClone(c)); sauver(); },
    async brouillonSupprimer(id) { brouillons.delete(id); sauver(); },
    async cacheTaille() { return 12_345_678; },
    async cacheVider() { journal.push('cache vidé'); },
    async acces() { return scenario === 'large' ? { droits: 'gist, repo, workflow', expire: null } : { droits: null, expire: scenario === 'expire' ? new Date(Date.now() + 5 * 86_400_000).toISOString().replace('T', ' ').replace(/\..*/, ' UTC') : null }; },
    async majChercher() { journal.push('maj chercher'); return scenario.startsWith('maj') ? { version: '99.0.0', notes: '### Nouveautés\n\n- Une **première** chose' } : null; },
    async majTelecharger() { journal.push('maj telecharger'); await secousse('maj', 4e6); if (scenario === 'maj-refusee') throw { genre: 'corrompu', code: 'majRefusee' }; },
    async majInstaller() { journal.push('maj installer'); if (scenario === 'maj-autorisation' && journal.filter((x) => x === 'maj installer').length === 1) throw { genre: 'autorisation', code: 'majAutorisation' }; await new Promise(() => {}); },
    telephone: new URLSearchParams(location.search).has('telephone'),
    urlImage(sha, nom) {
      if (!images.has(sha)) { const b = faux.blobs.get(sha); if (!b) throw new Souci('introuvable', nom); images.set(sha, URL.createObjectURL(new Blob([b as BlobPart], { type: `image/${nom.split('.').pop() === 'jpg' ? 'jpeg' : nom.split('.').pop()}` }))); }
      return images.get(sha)!;
    },
    suivre(f) { suiveurs.add(f); return () => suiveurs.delete(f); },
  };
  (window as any).__pont = pont;
  return pont;
}

export const README_DEMO = `<p align="center"><img src="docs/images/accueil.webp" width="600" alt="L’écran le soir" onerror="window.__pirate=1"></p>

L’écran suit le soleil, sans réglage.

## Installation

1. Télécharger la [dernière version](https://github.com/camille/veilleuse/releases).
2. Lancer l'installateur, puis lire [la suite](docs/SUITE.md) ou l'[utilisation](#utilisation).

![Le menu](docs/images/menu.webp)
![Badge](https://img.shields.io/badge/x.svg)

<script>window.__pirate = 1</script>

## Utilisation

| Bouton | Effet |
|---|---|
| **Nuit** | Teinte chaude |
`;
