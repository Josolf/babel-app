// Construit l'installateur Windows et l'APK Android, puis, avec --publier, les met en ligne dans une Release.
// Avant : changer « version » dans src-tauri/tauri.conf.json. Usage : npm run livrer [-- --publier]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ici = import.meta.dirname, sortie = join(ici, 'dist-livraison'), publier = process.argv.includes('--publier');
const { version } = JSON.parse(readFileSync(join(ici, 'src-tauri/tauri.conf.json'), 'utf8'));
const notes = readFileSync(join(ici, '../docs/VERSIONS.md'), 'utf8').replaceAll('\r', '').split(/^## /m).find((s) => s.startsWith(`${version}\n`))?.slice(version.length).trim();
if (publier && !notes) throw new Error(`Décrire la version ${version} dans docs/VERSIONS.md : nouveautés et défauts connus.`);
// Sans cela, le programme garde les chemins du PC, donc le nom du compte Windows.
const CARGO_ENCODED_RUSTFLAGS = [`--remap-path-prefix=${homedir()}\\.cargo=cargo`, `--remap-path-prefix=${join(ici, '..')}=babel`, `--remap-path-prefix=${homedir()}=pc`, '-Clink-arg=/PDBALTPATH:%_PDB%'].join('\x1f');
const lancer = (c, dossier = ici, plus = {}) => execFileSync(c, { cwd: dossier, stdio: 'inherit', shell: true, env: { ...process.env, CARGO_ENCODED_RUSTFLAGS, ...plus } });
mkdirSync(sortie, { recursive: true });

// La clé qui signe les mises à jour Windows reste hors du dépôt. Sans elle, les versions installées refuseraient celle-ci.
const cleMaj = join(homedir(), '.babel/maj.key'), config = join(sortie, 'signature.json');
if (!existsSync(cleMaj)) throw new Error('La clé de signature des mises à jour est absente : ~/.babel/maj.key.');
writeFileSync(config, JSON.stringify({ bundle: { createUpdaterArtifacts: true } }));
lancer(`npx tauri build --config "${config}"`, ici, { TAURI_SIGNING_PRIVATE_KEY: cleMaj, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' });
rmSync(config);
const exe = readFileSync(join(ici, 'src-tauri/target/release/babel.exe'));
if (exe.includes(homedir()) || exe.includes(Buffer.from(homedir(), 'utf16le'))) throw new Error('Le programme contient encore un chemin personnel.');
const android = join(ici, 'android'), local = join(android, 'local.properties');
if (!existsSync(join(homedir(), '.babel/keystore.properties'))) throw new Error("La clé de signature Android est absente de ~/.babel : l'APK ne pourrait pas remplacer la version installée.");
if (!existsSync(local)) writeFileSync(local, `sdk.dir=${(process.env.ANDROID_HOME ?? join(process.env.LOCALAPPDATA, 'Android/Sdk')).replaceAll('\\', '/')}\n`);
lancer('.\\gradlew.bat assembleRelease --console=plain -q', android);

lancer('cargo build --release', join(ici, '../cli'));
const outil = join(ici, '../cli/target/release/babel.exe'), o = readFileSync(outil); if (o.includes(homedir()) || o.includes(Buffer.from(homedir(), 'utf16le'))) throw new Error('La ligne de commande contient encore un chemin personnel.');

const fichiers = [[join(ici, `src-tauri/target/release/bundle/nsis/Babel_${version}_x64-setup.exe`), 'Babel-Setup.exe'], [join(android, 'app/build/outputs/apk/release/app-release.apk'), 'Babel.apk'], [outil, 'babel-cli.exe']]
  .map(([de, nom]) => { copyFileSync(de, join(sortie, nom)); return join(sortie, nom); });
// Ce que les apps installées lisent pour savoir qu'une version existe : Windows vérifie la signature, Android l'empreinte puis la signature de l'APK.
const en = (nom) => `https://github.com/Josolf/babel-app/releases/download/v${version}/${nom}`, [, apk] = fichiers, octets = readFileSync(apk);
writeFileSync(join(sortie, 'latest.json'), `${JSON.stringify({
  version, notes: notes ?? '', pub_date: new Date().toISOString(),
  platforms: { 'windows-x86_64': { url: en('Babel-Setup.exe'), signature: readFileSync(join(ici, `src-tauri/target/release/bundle/nsis/Babel_${version}_x64-setup.exe.sig`), 'utf8').trim() } },
  android: { url: en('Babel.apk'), sha256: createHash('sha256').update(octets).digest('hex'), taille: octets.length },
}, null, 1)}\n`);
fichiers.push(join(sortie, 'latest.json'));
console.log(`Babel ${version} est dans ${sortie}`);
if (publier) {
  writeFileSync(join(sortie, 'notes.md'), notes);
  lancer(`gh release create v${version} ${fichiers.map((f) => `"${f}"`).join(' ')} --title "Babel ${version}" --notes-file "${join(sortie, 'notes.md')}" --latest`);
}
