import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const racine = resolve(import.meta.dirname, '..'), fiches = resolve(process.env.BABEL_RACINE ?? join(racine, 'exemple'));

/** En développement seulement : sert la bibliothèque d'exemple à la démonstration, ou celle de BABEL_RACINE. */
const demo: Plugin = {
  name: 'demo-babel',
  apply: 'serve',
  configureServer(s) {
    s.middlewares.use('/demo/depot.json', (_, rep) => {
      const liste = execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files', '-z', '-co', '--exclude-standard'], { cwd: fiches, encoding: 'utf8' }).split('\0')
        .filter((c) => /^(README\.md|catalogue\.json|categories\.yaml)$/.test(c) || /^(?!\.|docs\/|noyau\/|modeles-de-fiche\/)[^/]+\//.test(c));
      const tout = Object.fromEntries([...new Set(liste)].flatMap((c) => { try { return [[c, readFileSync(join(fiches, c)).toString('base64')]]; } catch { return []; } }));
      rep.setHeader('Content-Type', 'application/json');
      rep.end(JSON.stringify(tout));
    });
  },
};

// BABEL_VERSION : pour essayer une mise à jour, sans toucher au fichier.
const version = process.env.BABEL_VERSION ?? JSON.parse(readFileSync(join(import.meta.dirname, 'src-tauri/tauri.conf.json'), 'utf8')).version;

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [react(), demo],
  clearScreen: false,
  optimizeDeps: { include: ['three', 'three/examples/jsm/controls/OrbitControls.js', 'three/examples/jsm/loaders/3MFLoader.js', 'three/examples/jsm/loaders/STLLoader.js'] },
  server: { port: 1430, strictPort: true, fs: { allow: [racine] }, watch: { ignored: ['**/src-tauri/**'] } },
  build: { target: 'chrome120', chunkSizeWarningLimit: 1200 },
});
