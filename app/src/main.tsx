import { t } from '../../noyau/textes.ts';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/400-italic.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/alegreya-sans/800.css';
import './style.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { creerPontAndroid } from './coeur/pont-android.ts';
import { pontTauri } from './coeur/pont-tauri.ts';
import { lireTheme, poserTheme } from './pages/Reglages.tsx';

poserTheme(lireTheme());
const pont = '__TAURI_INTERNALS__' in window ? pontTauri : 'Android' in window ? creerPontAndroid(window.Android as never) : import.meta.env.DEV ? await (await import('./coeur/pont-demo.ts')).creerPontDemo() : null;
createRoot(document.getElementById('racine')!).render(pont ? <App pont={pont} /> : <p>{t.app.babelOuvreAvecSonApplication}</p>);
