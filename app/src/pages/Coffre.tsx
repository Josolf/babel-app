import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { t } from '../../../noyau/textes.ts';
import { jour } from '../coeur/format.ts';
import { chargerImage, versBase64 } from '../coeur/images.ts';
import { souci, type Connexion, type Pont } from '../coeur/pont.ts';
import { MaTour } from '../pieces/Tour.tsx';

interface Proposee { phrase: string; rangs: number[] }

/** Montre huit mots, puis en redemande trois. `valider` reçoit les mots retapés. */
export function Phrase({ pont, depot, commande, valider, renoncer, bouton, occupe }: { pont: Pont; depot: string; commande: 'creer.preparer' | 'phrase.preparer'; valider: (mots: Record<number, string>) => Promise<void>; renoncer: () => void; bouton: [string, string]; occupe: boolean }) {
  const [p, setP] = useState<Proposee | null>(null), [verifie, setVerifie] = useState(false), [mots, setMots] = useState<Record<number, string>>({}), [erreur, setErreur] = useState(''), [papier, setPapier] = useState(false);
  useEffect(() => { pont.moteur(commande).then(setP, (x) => setErreur(souci(x).message)); }, [pont, commande]);
  if (!p) return erreur ? <p className="erreur" role="alert">{erreur}</p> : null;
  const liste = p.phrase.split(' ');
  if (!verifie) return <>
    <h2>{t.coffre.huitMots}</h2>
    <ol className="phrase">{liste.map((m, i) => <li key={i}>{m}</li>)}</ol>
    <p>{t.coffre.lesNoter}</p>
    <div className="actions">
      <button type="button" className="bouton fort" onClick={() => setVerifie(true)}>{t.coffre.lesAiNotes}</button>
      {!pont.telephone && <button type="button" className="bouton" onClick={() => { flushSync(() => setPapier(true)); window.print(); setPapier(false); }}>{t.coffre.imprimer}</button>}
      <button type="button" className="bouton" onClick={renoncer}>{t.coffre.annuler}</button>
    </div>
    {papier && createPortal(<div className="impression papier"><h1>{t.coffre.titrePapier}</h1><p>{t.coffre.papierDe(depot, jour(Date.now()))}</p><ol className="phrase">{liste.map((m, i) => <li key={i}>{m}</li>)}</ol><p>{t.coffre.conseilPapier}</p></div>, document.body)}
  </>;
  return <form onSubmit={(e) => { e.preventDefault(); setErreur(''); valider(mots).catch((x) => setErreur(souci(x).message)); }}>
    <h2>{t.coffre.verifier}</h2>
    <p>{t.coffre.lireSurPapier}</p>
    <div className="trois">{p.rangs.map((r, i) => <label key={r}>{t.coffre.motNumero(r)}{' '}<input value={mots[r] ?? ''} autoFocus={!i} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setMots({ ...mots, [r]: e.target.value })} /></label>)}</div>
    {erreur && <p className="erreur" role="alert">{erreur}</p>}
    <div className="actions"><button type="submit" className="bouton fort" disabled={occupe || !p.rangs.every((r) => mots[r]?.trim())}>{occupe ? bouton[1] : bouton[0]}</button><button type="button" className="bouton" disabled={occupe} onClick={() => setVerifie(false)}>{t.coffre.revoir}</button></div>
  </form>;
}

interface Page { pont: Pont; connexion: Connexion; fini: () => Promise<void>; changer: () => void }
const nomParDefaut = (pont: Pont) => (pont.telephone ? t.coffre.monTelephone : t.coffre.monPc);
const NomAppareil = ({ nom, setNom }: { nom: string; setNom: (s: string) => void }) => <label>{t.coffre.nomAppareil}{' '}<input value={nom} maxLength={40} onChange={(e) => setNom(e.target.value)} /><small>{t.coffre.aideNom}</small></label>;

/** Un dépôt vide devient une archive chiffrée. */
export function CreerCoffre({ pont, connexion, fini, changer }: Page) {
  const [pret, setPret] = useState(false), [nom, setNom] = useState(nomParDefaut(pont)), [occupe, setOccupe] = useState(false);
  return (
    <main className="connexion"><MaTour /><div>
      <h1>{t.coffre.creerMonBabel}</h1>
      {!pret ? <>
        <p>{t.coffre.depotVide(connexion.depot)}</p>
        <NomAppareil nom={nom} setNom={setNom} />
        <p>{t.coffre.unePhraseServira}</p>
        <div className="actions"><button type="button" className="bouton fort" disabled={!nom.trim()} onClick={() => setPret(true)}>{t.coffre.commencer}</button><button type="button" className="bouton" onClick={changer}>{t.app.changerCompteOuDepot}</button></div>
      </> : <Phrase pont={pont} depot={connexion.depot} commande="creer.preparer" bouton={[t.coffre.creerMonBabel, t.coffre.creation]} occupe={occupe} renoncer={() => setPret(false)}
        valider={async (mots) => { setOccupe(true); try { await pont.moteur('creer.publier', { mots, nom: nom.trim() }); await fini(); } finally { setOccupe(false); } }} />}
    </div></main>
  );
}

const espacer = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1-');

/** Une archive déjà chiffrée, vue depuis un appareil qui n'en a pas la clé. */
export function OuvrirCoffre({ pont, connexion, fini, changer }: Page) {
  const [nom, setNom] = useState(nomParDefaut(pont)), [code, setCode] = useState(''), [phrase, setPhrase] = useState(''), [chiffres, setChiffres] = useState(''), [occupe, setOccupe] = useState(''), [erreur, setErreur] = useState('');
  const choix = useRef<HTMLInputElement>(null);
  const essayer = async (quoi: string, f: () => Promise<void>) => { setErreur(''); setOccupe(quoi); try { await f(); } catch (x) { setErreur(souci(x).message); } finally { setOccupe(''); } };
  const demander = useCallback(async (c: string) => { setErreur(''); const r = await pont.moteur('demande.envoyer', { code: c.replace(/-/g, ''), nom: nom.trim() }) as { chiffres: string }; setChiffres(r.chiffres); }, [pont, nom]);

  // L'autre appareil accepte à son rythme : une question toutes les trois secondes, cinq minutes au plus.
  useEffect(() => {
    if (!chiffres) return;
    let vivant = true, n = 0;
    const revoir = async () => {
      try { if (await pont.moteur('demande.finir')) return void (vivant && await fini()); if (++n > 100) throw { genre: 'annule', code: 'codeExpire' }; }
      catch (x) { if (vivant && souci(x).genre !== 'hors_ligne') { setErreur(souci(x).message); setChiffres(''); return; } }
      if (vivant) minuterie = setTimeout(() => void revoir(), 3000);
    };
    let minuterie = setTimeout(() => void revoir(), 3000);
    return () => { vivant = false; clearTimeout(minuterie); };
  }, [chiffres, pont, fini]);

  const lireQr = (f: File | undefined) => f && essayer('qr', async () => {
    const { gris, largeur } = await enGris(f), r = await pont.moteur('qr.lire', { gris, largeur }) as [string, string] | null;
    if (!r) return setErreur(t.coffre.qrIllisible);
    if (r[1] !== connexion.depot.toLowerCase()) return setErreur(t.coffre.qrAutreDepot(r[1]));
    setCode(espacer(r[0])); await demander(r[0]);
  });
  if (chiffres) return (
    <main className="connexion"><MaTour /><div>
      <h1>{t.coffre.attente}</h1>
      <p>{t.coffre.memesChiffres}</p>
      <p className="chiffres" aria-live="polite">{chiffres}</p>
      <div className="actions"><button type="button" className="bouton" onClick={() => setChiffres('')}>{t.coffre.annuler}</button></div>
    </div></main>
  );
  return (
    <main className="connexion"><MaTour /><div>
      <h1>{t.coffre.ouvrirMonBabel}</h1>
      <p>{t.coffre.chiffreeIci(connexion.depot)}</p>
      <NomAppareil nom={nom} setNom={setNom} />
      <section>
        <h2>{t.coffre.avecAutreAppareil}</h2>
        <p>{t.coffre.surAutreAppareil}</p>
        <input ref={choix} type="file" accept="image/*" hidden {...(pont.telephone ? { capture: 'environment' } : {})} onChange={(e) => { void lireQr(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className={`bouton${pont.telephone ? ' fort' : ''}`} disabled={!!occupe || !nom.trim()} onClick={() => choix.current?.click()}>{pont.telephone ? t.coffre.photographierQr : t.coffre.lireQr}</button>
        <form className="ligne" onSubmit={(e) => { e.preventDefault(); void essayer('code', () => demander(code)); }}>
          <label>{t.coffre.codeAffiche}{' '}<input className="code-saisi" value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" onChange={(e) => setCode(espacer(e.target.value))} /></label>
          <button type="submit" className="bouton" disabled={!!occupe || code.length < 19 || !nom.trim()}>{t.coffre.demander}</button>
        </form>
      </section>
      <section>
        <h2>{t.coffre.avecPhrase}</h2>
        <form onSubmit={(e) => { e.preventDefault(); void essayer('phrase', async () => { await pont.moteur('ouvrir.phrase', { phrase, nom: nom.trim() }); setPhrase(''); await fini(); }); }}>
          <label>{t.coffre.mesHuitMots}{' '}<input value={phrase} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setPhrase(e.target.value)} /></label>
          <button type="submit" className="bouton" disabled={!!occupe || phrase.trim().split(/\s+/).length < 8 || !nom.trim()}>{occupe === 'phrase' ? t.coffre.ouverture : t.coffre.ouvrir}</button>
        </form>
      </section>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <p><button type="button" className="texte" onClick={changer}>{t.app.changerCompteOuDepot}</button></p>
    </div></main>
  );
}

/** Une photo réduite, en niveaux de gris : tout ce qu'il faut pour lire un QR. */
async function enGris(f: Blob): Promise<{ gris: string; largeur: number }> {
  const c = await chargerImage(f, 1200), { data, width } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height), g = new Uint8Array(data.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 151 + data[i * 4 + 2]! * 28) >> 8;
  return { gris: versBase64(g), largeur: width };
}
