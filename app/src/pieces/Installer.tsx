import { useCallback, useEffect, useState } from 'react';
import { t } from '../../../noyau/textes.ts';
import type { Etape } from '../../../noyau/types.ts';
import { useBabel } from '../contexte.tsx';
import { souci, type Paquet } from '../coeur/pont.ts';

/** Quels logiciels cités par des étapes sont déjà sur ce PC, et de quoi installer les autres. */
export function useInstalles(etapes: Etape[]) {
  const { etat, pont, avis } = useBabel(), [installes, setInstalles] = useState<Paquet[] | null>(null), [recherche, setRecherche] = useState(false);
  const parId = new Map(etat!.catalogue.entrees.map((e) => [e.id, e] as const)), toutes = etapes.flatMap((e) => e.fiches), utile = !pont.telephone && toutes.some((f) => parId.get(f)?.source.type === 'winget');
  const examiner = useCallback(async () => {
    setRecherche(true);
    try { setInstalles(await pont.wingetInstalles()); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setRecherche(false); }
  }, [pont, avis]);
  useEffect(() => { if (utile) void examiner(); }, [utile, examiner]);
  const present = (f: string) => { const s = parId.get(f)?.source; return s?.type === 'winget' && !!installes?.some((i) => i.id.toLowerCase() === s.id.toLowerCase()); };
  const manquants = installes ? toutes.flatMap((f) => { const e = parId.get(f); return e?.source.type === 'winget' && !present(f) ? [{ id: e.source.id, titre: e.titre }] : []; }) : [];
  return { present, manquants, examiner, recherche, utile };
}

/** L'avancement d'une liste d'étapes, et l'installation de ce qui manque. */
export function Avancee({ faites, total, i }: { faites: number; total: number; i: ReturnType<typeof useInstalles> }) {
  const { pont, avis } = useBabel(), [confirme, setConfirme] = useState(false);
  return <>
    <div className="progression"><progress value={faites} max={total} aria-label={t.parcours.progression} /><span>{t.parcours.surFaites(faites, total)}</span></div>
    {i.utile && <div className="actions">
      {!!i.manquants.length && !confirme && <button type="button" className="bouton fort" onClick={() => setConfirme(true)}>{t.parcours.installerLogicielsManquants(i.manquants.length)}</button>}
      <button type="button" className="bouton" disabled={i.recherche} onClick={() => void i.examiner()}>{i.recherche ? t.parcours.rechercheLogicielsInstalles : t.parcours.verifierANouveau}</button>
    </div>}
    {confirme && <div className="confirmer"><p>{t.parcours.wingetVaInstallerAccepterLeurs(i.manquants.map((m) => m.titre).join(', '))}</p><div className="actions"><button type="button" className="bouton fort" onClick={() => { setConfirme(false); void pont.wingetInstaller(i.manquants.map((m) => m.id)).then(() => avis(t.parcours.installationContinueDansFenetrePowershell), (x) => avis(souci(x).message, 'erreur')); }}>{t.parcours.installer}</button><button type="button" className="bouton" onClick={() => setConfirme(false)}>{t.parcours.annuler}</button></div></div>}
  </>;
}
