// Construit l'installateur Windows et l'APK Android, puis, avec --publier, les met en ligne dans une Release.
// Avant : changer « version » dans src-tauri/tauri.conf.json. Usage : npm run livrer [-- --publier]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ici = import.meta.dirname, sortie = join(ici, 'dist-livraison'), publier = process.argv.includes('--publier');
const { version } = JSON.parse(readFileSync(join(ici, 'src-tauri/tauri.conf.json'), 'utf8'));
const notes = readFileSync(join(ici, '../docs/VERSIONS.md'), 'utf8').replaceAll('\r', '').split(/^## /m).find((s) => s.startsWith(`${version}\n`))?.slice(version.length).trim();
if (publier && !notes) throw new Error(`Décrire la version ${version} dans docs/VERSIONS.md : nouveautés et défauts connus.`);
// Sans cela, le programme garde les chemins du PC, donc le nom du compte Windows.
const CARGO_ENCODED_RUSTFLAGS = [`--remap-path-prefix=${homedir()}\\.cargo=cargo`, `--remap-path-prefix=${join(ici, '..')}=babel`, `--remap-path-prefix=${homedir()}=pc`, '-Clink-arg=/PDBALTPATH:%_PDB%'].join('\x1f');
const lancer = (c, dossier = ici) => execFileSync(c, { cwd: dossier, stdio: 'inherit', shell: true, env: { ...process.env, CARGO_ENCODED_RUSTFLAGS } });

lancer('npx tauri build');
const exe = readFileSync(join(ici, 'src-tauri/target/release/babel.exe'));
if (exe.includes(homedir()) || exe.includes(Buffer.from(homedir(), 'utf16le'))) throw new Error('Le programme contient encore un chemin personnel.');
const android = join(ici, 'android'), local = join(android, 'local.properties');
if (!existsSync(join(homedir(), '.babel/keystore.properties'))) throw new Error("La clé de signature Android est absente de ~/.babel : l'APK ne pourrait pas remplacer la version installée.");
if (!existsSync(local)) writeFileSync(local, `sdk.dir=${(process.env.ANDROID_HOME ?? join(process.env.LOCALAPPDATA, 'Android/Sdk')).replaceAll('\\', '/')}\n`);
lancer('.\\gradlew.bat assembleRelease --console=plain -q', android);

mkdirSync(sortie, { recursive: true });
const fichiers = [[join(ici, `src-tauri/target/release/bundle/nsis/Babel_${version}_x64-setup.exe`), 'Babel-Setup.exe'], [join(android, 'app/build/outputs/apk/release/app-release.apk'), 'Babel.apk']]
  .map(([de, nom]) => { copyFileSync(de, join(sortie, nom)); return join(sortie, nom); });
console.log(`Babel ${version} est dans ${sortie}`);
if (publier) {
  writeFileSync(join(sortie, 'notes.md'), notes);
  lancer(`gh release create v${version} ${fichiers.map((f) => `"${f}"`).join(' ')} --title "Babel ${version}" --notes-file "${join(sortie, 'notes.md')}" --latest`);
}
