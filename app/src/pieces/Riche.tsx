import { Fragment, type ReactNode } from 'react';

/** Une phrase entière, avec des parties mises en forme : « Ouvrir [la page] ». Chaque partie passe par la fonction de même rang. */
export const Riche = ({ de, avec }: { de: string; avec: ((s: string) => ReactNode)[] }) => <>{de.split(/\[([^\]]*)\]/).map((s, i) => <Fragment key={i}>{i % 2 ? avec[(i - 1) / 2]?.(s) ?? s : s}</Fragment>)}</>;
