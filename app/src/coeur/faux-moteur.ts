/** Le contrat du moteur chiffré, en mémoire et sans chiffrement : pour les essais des écrans et la démonstration. */
import { lireFiche } from '../../../noyau/fiche.ts';
import type { Catalogue, InfosCategorie } from '../../../noyau/types.ts';
import { infosDe, type Appareil, type Changement } from './archive.ts';
import { depuisBase64 } from './images.ts';

interface Piece { nom: string; taille: number; octets: Uint8Array | null }
interface Version { id: string; jeton: string; date: number; appareil: string; texte: string; infos: object; pieces: Piece[]; avant: { jeton: string; date: number; appareil: string }[] }
interface Carte { id: string; rayon: string; jeton: string; date: number; infos: object }
const MOTS = 'abeille bouton cerise dragon encre fusée guitare horloge'.split(' ');
const non = (genre: string, code: string) => ({ genre, code });
const secondes = () => Math.floor(Date.now() / 1000);

export class FauxMoteur {
  genre: 'chiffree' | 'autre' = 'autre'; ouverte = false; numero = 0; recul: [number, number] | null = null;
  fiches = new Map<string, Carte>(); versions = new Map<string, Version>(); corbeille = new Map<string, { carte: Carte; date: number }>();
  rayons: Record<string, InfosCategorie> = {}; petits: Record<string, unknown> = {};
  appareils: Appareil[] = [{ id: 'pc', nom: 'Mon PC', ajoute: 1_798_000_000, secours: false }, { id: 'secours', nom: '', ajoute: 1_798_000_000, secours: true }];
  /** Les fichiers que la personne a choisis : chemin → contenu. */
  choisis = new Map<string, { taille: number; octets: Uint8Array | null }>();
  journal: string[] = [];
  avant: (nom: string) => void | Promise<void> = () => {};
  /** L'autre appareil a-t-il répondu ? */
  repondu = false;
  #n = 0; #images = new Map<string, string>();

  #jeton() { return `J${(++this.#n).toString(36).padStart(7, '0')}`; }
  #rendre() {
    return structuredClone({ revision: String(this.numero), numero: this.numero, modifiee: secondes(), date: secondes(), hors_ligne: false, recul: this.recul, moi: 'pc', appareils: this.appareils,
      complet: true, fiches: [...this.fiches.values()], parties: [], corbeille: [...this.corbeille.values()], rayons: this.rayons, petits: this.petits });
  }
  /** La bibliothèque d'exemple, comme si elle avait déjà été recopiée. */
  remplir(fichiers: Record<string, Uint8Array>) {
    const cat = JSON.parse(new TextDecoder().decode(fichiers['catalogue.json'])) as Catalogue;
    for (const e of cat.entrees) {
      const base = `${e.categorie}/${e.id}/`, texte = new TextDecoder().decode(fichiers[`${base}README.md`]).replace(/\r\n/g, '\n');
      const pieces = Object.entries(fichiers).filter(([c]) => c.startsWith(base) && !c.endsWith('/README.md')).map(([c, o]) => ({ nom: c.slice(base.length), taille: o.length, octets: o }));
      const r = lireFiche(e.categorie, e.id, texte, pieces.map((p) => ({ chemin: p.nom, taille: p.taille })), { sansLimite: true });
      this.#ranger(e.id, e.categorie, infosDe(r.entree ?? e), texte, pieces);
    }
    this.rayons = cat.categories ?? {}; this.genre = 'chiffree'; this.numero = 1;
  }
  #ranger(id: string, rayon: string, infos: object, texte: string, pieces: Piece[]) {
    const la = this.fiches.get(id), v = la && this.versions.get(la.jeton), jeton = this.#jeton(), date = secondes();
    this.versions.set(jeton, { id, jeton, date, appareil: 'pc', texte, infos, pieces, avant: v ? [{ jeton: v.jeton, date: v.date, appareil: v.appareil }, ...v.avant] : [] });
    this.fiches.set(id, { id, rayon, jeton, date, infos });
  }
  piece(id: string, jeton: string, nom: string) { const p = this.versions.get(jeton)?.pieces.find((x) => x.nom === nom); if (!p || this.versions.get(jeton)!.id !== id) throw non('introuvable', 'introuvable'); return p; }
  url(jeton: string, id: string, nom: string): string {
    const c = `${jeton}/${id}/${nom}`;
    if (!this.#images.has(c)) { let o: Uint8Array | null = null; try { o = this.piece(id, jeton, nom).octets; } catch { /* image manquante */ } this.#images.set(c, o ? URL.createObjectURL(new Blob([o as BlobPart], { type: `image/${nom.split('.').pop()!.replace('jpg', 'jpeg')}` })) : 'data:,'); }
    return this.#images.get(c)!;
  }

  #changer(l: Changement[]) {
    for (const c of l) if (c.type === 'fiche') {
      const la = this.fiches.get(c.id);
      if (!c.base && la) throw { ...non('existe', 'ficheExiste'), valeur: c.id };
      if (c.base && la?.jeton !== c.base) throw non('conflit', 'ficheModifiee');
    }
    for (const c of l) switch (c.type) {
      case 'fiche': {
        const pieces = c.pieces.map(({ nom, source: s }): Piece => {
          if ('garder' in s) return { ...this.piece(c.id, s.garder.jeton ?? c.base!, s.garder.nom), nom };
          if ('base64' in s) { const octets = depuisBase64(s.base64); return { nom, taille: octets.length, octets }; }
          const f = this.choisis.get(s.fichier); if (!f) throw non('a_rechoisir', 'aRechoisir');
          return { nom, ...f };
        });
        this.#ranger(c.id, c.rayon, c.infos, c.texte, pieces); break;
      }
      case 'deplacer': this.fiches.set(c.id, { ...this.fiches.get(c.id)!, rayon: c.rayon }); break;
      case 'retirer': { const carte = this.fiches.get(c.id)!; this.corbeille.set(carte.jeton, { carte, date: secondes() }); this.fiches.delete(c.id); break; }
      case 'remettre': { const { carte } = this.corbeille.get(c.jeton)!, id = c.id ?? carte.id; if (this.fiches.has(id)) throw { ...non('existe', 'ficheExiste'), valeur: id }; this.versions.get(c.jeton)!.id = id; this.fiches.set(id, { ...carte, id, rayon: c.rayon ?? carte.rayon }); this.corbeille.delete(c.jeton); break; }
      case 'oublier': this.corbeille.delete(c.jeton); break;
      case 'rayon': if (c.valeur) this.rayons[c.rayon] = c.valeur; else delete this.rayons[c.rayon]; break;
      case 'petit': if (c.valeur === null) delete this.petits[c.cle]; else this.petits[c.cle] = c.valeur;
    }
    this.numero++;
  }

  async appeler(nom: string, d: any = {}): Promise<unknown> {
    this.journal.push(nom === 'publier' ? `publier ${d.changements.map((c: Changement) => c.type).join(' ')}` : nom);
    await this.avant(nom);
    if (nom === 'etat') return { genre: this.genre, ouverte: this.ouverte };
    if (nom === 'creer.preparer' || nom === 'phrase.preparer') return { phrase: MOTS.join(' '), rangs: [2, 5, 7] };
    if (nom === 'creer.publier' || nom === 'phrase.changer') {
      if (![2, 5, 7].every((r) => d.mots[r]?.trim().toLowerCase() === MOTS[r - 1])) throw non('saisie', 'motsFaux');
      if (nom === 'creer.publier') { this.genre = 'chiffree'; this.ouverte = true; this.appareils[0]!.nom = d.nom; this.numero = 1; return null; }
      return this.#rendre();
    }
    if (nom === 'ouvrir.phrase') { if (d.phrase.trim().toLowerCase().split(/\s+/).join(' ') !== MOTS.join(' ')) throw non('saisie', 'phraseFausse'); this.ouverte = true; return null; }
    if (nom === 'demande.envoyer') return { chiffres: '4821' };
    if (nom === 'demande.finir') { if (this.repondu) this.ouverte = true; return this.repondu; }
    if (nom === 'qr.lire') return ['0123456789ABCDEF', 'camille/babel'];
    if (!this.ouverte) throw non('ferme', 'archiveFermee');
    switch (nom) {
      case 'charger': return this.#rendre();
      case 'accepter': this.recul = null; return this.#rendre();
      case 'fiche': { const v = this.versions.get(d.jeton); if (!v || v.id !== d.id) throw non('introuvable', 'introuvable'); return { ...v, pieces: v.pieces.map((p) => ({ nom: p.nom, taille: p.taille, gros: p.taille > 1e6 })) }; }
      case 'empreinte': return [...new Uint8Array(await crypto.subtle.digest('SHA-256', this.piece(d.id, d.jeton, d.nom).octets as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join('');
      case 'publier': this.#changer(d.changements); return this.#rendre();
      case 'jumelage.creer': return { code: '0123456789ABCDEF', depot: 'camille/babel', fin: secondes() + 300, qr: Array.from({ length: 29 }, (_, y) => Array.from({ length: 29 }, (_, x) => ((x * 7 + y * 13 + x * y) % 3 ? '0' : '1')).join('')) };
      case 'jumelage.attendre': return this.repondu ? { nom: 'Mon téléphone', chiffres: '4821' } : null;
      case 'jumelage.accepter': this.appareils = [...this.appareils, { id: 'tel', nom: 'Mon téléphone', ajoute: secondes(), secours: false }]; this.numero++; return this.#rendre();
      case 'jumelage.annuler': case 'annuler': return null;
      case 'appareils.renommer': this.appareils = this.appareils.map((a) => (a.id === d.id ? { ...a, nom: d.nom } : a)); this.numero++; return this.#rendre();
      case 'appareils.retirer': this.appareils = this.appareils.filter((a) => a.id !== d.id); this.numero++; return this.#rendre();
      case 'rechiffrer': case 'alleger': this.numero++; return this.#rendre();
      case 'verifier': return [];
      case 'menage': return 0;
      default: throw non('interdit', 'demandeRefusee');
    }
  }
}
