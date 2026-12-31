import { empreinte } from './depot.ts';
import type { PontApi, Reponse } from './pont.ts';

/** Un GitHub en mémoire, limité à ce que Babel utilise. Sert aux tests et à la démonstration. */
export class FauxGithub implements PontApi {
  depot: string;
  blobs = new Map<string, Uint8Array>();
  arbres = new Map<string, Map<string, string>>();
  commits = new Map<string, { tree: string; parents: string[]; message: string }>();
  tete = '';
  releases: { id: number; tag_name: string; draft: boolean; assets: { id: number; name: string; size: number; digest: string }[] }[] = [];
  autres = new Map<string, unknown>();
  /** Appelé avant chaque demande : lever une erreur, ou rendre une réponse à la place. */
  avant: (methode: string, chemin: string) => Reponse | void | Promise<Reponse | void> = () => {};
  journal: string[] = [];
  #n = 0;

  constructor(depot = 'camille/babel') { this.depot = depot; }

  static async avec(fichiers: Record<string, string | Uint8Array>, depot?: string) {
    const g = new FauxGithub(depot);
    const arbre = new Map<string, string>();
    for (const [c, v] of Object.entries(fichiers)) arbre.set(c, await g.poser(v));
    g.#commit(arbre, 'Départ');
    return g;
  }

  async poser(v: string | Uint8Array): Promise<string> {
    const o = typeof v === 'string' ? new TextEncoder().encode(v) : v;
    let sha: string;
    if (typeof v === 'string') sha = await empreinte(v);
    else sha = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new Uint8Array([...new TextEncoder().encode(`blob ${o.length}\0`), ...o])))].map((x) => x.toString(16).padStart(2, '0')).join('');
    this.blobs.set(sha, o);
    return sha;
  }

  #sha(p: string) { return p + (++this.#n).toString(16).padStart(39, '0'); }
  #commit(arbre: Map<string, string>, message: string) {
    const t = this.#sha('a'), c = this.#sha('c');
    this.arbres.set(t, arbre);
    this.commits.set(c, { tree: t, parents: this.tete ? [this.tete] : [], message });
    this.tete = c;
  }
  get fichiers() { return this.arbres.get(this.commits.get(this.tete)!.tree)!; }
  lire(chemin: string) { const s = this.fichiers.get(chemin); return s === undefined ? undefined : new TextDecoder().decode(this.blobs.get(s)); }
  get messages() { const m = []; for (let c = this.tete; c; c = this.commits.get(c)!.parents[0] ?? '') m.push(this.commits.get(c)!.message); return m; }
  /** Quelqu'un d'autre envoie une modification. */
  async ailleurs(modifs: Record<string, string>) {
    const a = new Map(this.fichiers);
    for (const [c, v] of Object.entries(modifs)) a.set(c, await this.poser(v));
    this.#commit(a, 'Ailleurs');
  }

  async texte(sha: string) { const b = this.blobs.get(sha); if (!b) throw { genre: 'introuvable', message: 'Introuvable' }; return new TextDecoder().decode(b); }

  async api(methode: string, chemin: string, corps?: any): Promise<Reponse> {
    this.journal.push(`${methode} ${chemin}`);
    const ok = (c: unknown, statut = 200): Reponse => ({ statut, corps: structuredClone(c), hors_ligne: false, date: Math.floor(Date.now() / 1000) });
    const force = await this.avant(methode, chemin);
    if (force) return force;
    const b = `repos/${this.depot}`;
    const arbre = (sha: string) => {
      const a = this.arbres.get(sha);
      return a ? ok({ sha, truncated: false, tree: [...a].map(([path, s]) => ({ path, type: 'blob', sha: s, size: this.blobs.get(s)!.length })) }) : ok({}, 404);
    };
    let m;
    if (methode === 'GET') {
      if (this.autres.has(chemin)) return ok(this.autres.get(chemin));
      if (chemin === `${b}/git/trees/main?recursive=1`) return arbre(this.commits.get(this.tete)!.tree);
      if ((m = /\/git\/trees\/([^?]+)\?recursive=1$/.exec(chemin)) && chemin.startsWith(b)) return arbre(m[1]!);
      if (chemin === `${b}/git/ref/heads/main`) return ok({ object: { sha: this.tete } });
      if ((m = /\/git\/commits\/(.+)$/.exec(chemin)) && chemin.startsWith(b)) return ok({ tree: { sha: this.commits.get(m[1]!)!.tree } });
      if ((m = /\/git\/blobs\/(.+)$/.exec(chemin)) && chemin.startsWith(b) && this.blobs.has(m[1]!)) return ok({ content: btoa([...this.blobs.get(m[1]!)!].map((x) => String.fromCharCode(x)).join('')), encoding: 'base64' });
      if ((m = /\/releases\/tags\/(.+)$/.exec(chemin)) && chemin.startsWith(b)) { const r = this.releases.find((x) => x.tag_name === m![1]); return r ? ok(r) : ok({ message: 'Not Found' }, 404); }
      return ok({ message: 'Not Found' }, 404);
    }
    if (chemin === `${b}/git/blobs`) return ok({ sha: await this.poser(Uint8Array.from(atob(corps.content), (c) => c.charCodeAt(0))) }, 201);
    if (chemin === `${b}/git/trees`) {
      const a = new Map(this.arbres.get(corps.base_tree));
      for (const e of corps.tree) {
        if (e.sha === null) { if (!a.delete(e.path)) return ok({ message: 'GitRPC::BadObjectState' }, 422); }
        else a.set(e.path, e.sha ?? await this.poser(e.content));
      }
      const sha = this.#sha('a'); this.arbres.set(sha, a); return ok({ sha }, 201);
    }
    if (chemin === `${b}/git/commits`) { const sha = this.#sha('c'); this.commits.set(sha, corps); return ok({ sha }, 201); }
    if (chemin === `${b}/git/refs/heads/main`) {
      if (this.commits.get(corps.sha)!.parents[0] !== this.tete) return ok({ message: 'Update is not a fast forward' }, 422);
      this.tete = corps.sha; return ok({});
    }
    if (methode === 'POST' && chemin === `${b}/releases`) { const r = { id: ++this.#n, tag_name: corps.tag_name, draft: false, assets: [] }; this.releases.push(r); return ok(r, 201); }
    if (methode === 'DELETE' && (m = /\/releases\/assets\/(\d+)$/.exec(chemin))) { for (const r of this.releases) r.assets = r.assets.filter((x) => x.id !== Number(m![1])); return ok(null, 204); }
    if (methode === 'DELETE' && (m = /\/releases\/(\d+)$/.exec(chemin))) { this.releases = this.releases.filter((x) => x.id !== Number(m![1])); return ok(null, 204); }
    return ok({ message: 'Not Found' }, 404);
  }
}
