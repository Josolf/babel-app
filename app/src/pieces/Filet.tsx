import { Component, type ReactNode } from 'react';
import { t } from '../../../noyau/textes.ts';

/** Une page qui casse ne vide pas l'écran : elle le dit, et le reste de l'app marche encore. L'erreur va au journal technique. */
export class Filet extends Component<{ children: ReactNode }, { rate: boolean }> {
  state = { rate: false };
  static getDerivedStateFromError() { return { rate: true }; }
  componentDidCatch(e: Error) { reportError(e); }
  render() {
    if (!this.state.rate) return this.props.children;
    return <main className="vide"><h1>{t.app.pageCassee}</h1><p role="alert">{t.app.pageCasseeAide}</p>
      <div className="actions centre"><button type="button" className="bouton fort" onClick={() => this.setState({ rate: false })}>{t.app.reessayer}</button><a className="bouton" href="#/reglages">{t.app.reglages}</a></div></main>;
  }
}
