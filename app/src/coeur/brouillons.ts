/** Les saisies en cours, à enregistrer avant que l'app se ferme ou passe en arrière-plan. */
const saisies = new Set<() => Promise<void>>();

/** Rend de quoi retirer la saisie, une fois la page quittée. */
export function suivreSaisie(garder: () => Promise<void>): () => void { saisies.add(garder); return () => { saisies.delete(garder); }; }
export const garderBrouillons = async () => { await Promise.all([...saisies].map((f) => f())); };

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void garderBrouillons(); });
addEventListener('pagehide', () => { void garderBrouillons(); });
