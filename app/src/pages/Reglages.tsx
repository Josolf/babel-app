import { useEffect, useState } from 'react';
import { useBabel } from '../contexte.tsx';
import { Entree } from '../pieces/Decor.tsx';
import { ChoixTour } from '../pieces/Tour.tsx';
import { jour, octets } from '../coeur/format.ts';
import { lienPublic, listePartagee, type Partagee } from '../coeur/partage.ts';
import { souci } from '../coeur/pont.ts';

export type Theme = 'auto' | 'clair' | 'sombre';
export const lireTheme = (): Theme => (localStorage.getItem('babel.theme') as Theme) ?? 'sombre';
export function poserTheme(t: Theme) { localStorage.setItem('babel.theme', t); if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; habiller(t); }
/** Accorde le cadre de la fenêtre, ou les barres du téléphone, au thème choisi. */
function habiller(t: Theme) {
  if ('__TAURI_INTERNALS__' in window) void import('@tauri-apps/api/window').then((w) => w.getCurrentWindow().setTheme(t === 'auto' ? null : t === 'clair' ? 'light' : 'dark')).catch(() => {});
  if ('Android' in window) (window.Android as { appeler(id: number, nom: string, d: string): void }).appeler(0, 'theme', JSON.stringify({ sombre: t === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : t === 'sombre' }));
}

export function Reglages() {
  const { pont, connexion, reconnecter, avis, etat, rafraichir, chargement } = useBabel();
  const [theme, setTheme] = useState(lireTheme);
  const [cache, setCache] = useState<number | null>(null);
  const [partagees, setPartagees] = useState<Partagee[]>([]);
  const [brouillons, setBrouillons] = useState<{ cle: string; date: number; fiche: { entete: { titre: string } } }[]>([]);
  useEffect(() => {
    pont.cacheTaille().then(setCache, () => {});
    pont.brouillons().then(setBrouillons, () => {});
    listePartagee(pont, connexion.partage).then(setPartagees, () => {});
  }, [pont, connexion.partage]);
  const essayer = async (f: () => Promise<void>) => { try { await f(); } catch (x) { avis(souci(x).message, 'erreur'); } };
  return (
    <main className="reglages">
      <Entree salle="configurations"><h1>Réglages</h1></Entree>
      <section><h2>Apparence</h2><div className="onglets">{(['sombre', 'clair', 'auto'] as Theme[]).map((t) => <button type="button" key={t} aria-pressed={theme === t} onClick={() => { poserTheme(t); setTheme(t); }}>{{ auto: pont.telephone ? 'Comme le téléphone' : 'Comme Windows', clair: 'Claire', sombre: 'Sombre' }[t]}</button>)}</div>
        <ChoixTour />
      </section>
      {brouillons.length > 0 && <section><h2>Brouillons</h2><ul>{brouillons.map((b) => <li key={b.cle}><a href={b.cle === 'nouveau' ? '#/nouveau' : `#/modifier/${b.cle}`}>{b.fiche.entete.titre || 'Sans titre'}</a>, du {jour(b.date)}</li>)}</ul></section>}
      {partagees.length > 0 && <section><h2>Fiches publiques</h2><ul>{partagees.map((p) => <li key={p.id}><a href={`#/fiche/${p.id}`}>{p.titre}</a> <button type="button" className="texte" onClick={() => void navigator.clipboard.writeText(lienPublic(connexion.partage, p.id)).then(() => avis('Lien copié.'))}>Copier le lien</button></li>)}</ul></section>}
      <section>
        <h2>Archive</h2>
        <p>Dépôt <button type="button" className="texte" onClick={() => void essayer(() => pont.ouvrir(`https://github.com/${connexion.depot}`))}>{connexion.depot}</button>{etat && `, ${etat.catalogue.entrees.length} fiches, lu le ${new Date(etat.date * 1000).toLocaleString('fr', { dateStyle: 'long', timeStyle: 'short' })}`}.</p>
        <div className="actions"><button type="button" className="bouton" disabled={chargement} onClick={() => void rafraichir()}>{chargement ? 'Actualisation…' : 'Actualiser'}</button><button type="button" className="bouton" onClick={() => void essayer(async () => { await pont.deconnecter(); await reconnecter(); })}>Se déconnecter</button></div>
        <p className="aide">{connexion.origine === 'gh' ? 'Connecté avec la session GitHub CLI de ce PC.' : pont.telephone ? "Connecté avec un jeton, chiffré sur ce téléphone. La déconnexion l'efface." : "Connecté avec un jeton, gardé dans le Gestionnaire d'identification de Windows. La déconnexion l'efface de ce PC."}</p>
      </section>
      <section>
        <h2>Lecture hors ligne</h2>
        <p>Les fiches déjà ouvertes restent lisibles sans connexion. Elles occupent {cache === null ? '…' : octets(cache)}, 300 Mo au plus.</p>
        <button type="button" className="bouton" onClick={() => void essayer(async () => { await pont.cacheVider(); setCache(await pont.cacheTaille()); avis('Copies hors ligne effacées.'); })}>Effacer ces copies</button>
      </section>
    </main>
  );
}
