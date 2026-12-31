// Bibliothèques utilisées par Babel, comparées aux failles connues sur osv.dev : node outils/bibliotheques.mjs
// Demande Rust. Aucun module à installer. Seuls des noms et des versions, déjà publics, sont envoyés.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const racine = join(import.meta.dirname, '..'), lire = (c) => readFileSync(join(racine, c), 'utf8').replaceAll('\r', ''), paquets = new Map();
const noter = (ecosystem, name, version, ou) => paquets.set(`${ecosystem}:${name}@${version}`, { package: { ecosystem, name }, version, ou });

for (const [c, p] of Object.entries(JSON.parse(lire('package-lock.json')).packages)) if (c.includes('node_modules/') && p.version && !p.link) noter('npm', p.name ?? c.split('node_modules/').at(-1), p.version, p.dev ? 'fabrication' : 'app');
// Cargo.lock cite aussi des bibliothèques pour Linux et Mac, que Babel ne contient pas : « cargo tree » garde celles de chaque système.
for (const [dossier, cible, ou] of [['app/src-tauri', 'x86_64-pc-windows-msvc', 'app Windows'], ['app/android/moteur', 'aarch64-linux-android', 'app Android'], ['cli', 'x86_64-pc-windows-msvc', 'ligne de commande']]) {
  const arbre = execFileSync('cargo', ['tree', '--locked', '--target', cible, '--prefix', 'none', '--format', '{p}'], { cwd: join(racine, dossier), encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  for (const m of arbre.matchAll(/^(\S+) v(\S+)(?: \(\*\)| \(proc-macro\))*$/gm)) if (!paquets.has(`crates.io:${m[1]}@${m[2]}`)) noter('crates.io', m[1], m[2], ou);
}
const gradle = lire('app/android/build.gradle.kts'), version = (id) => new RegExp(`${id.replaceAll('.', '\\.')}"\\) version "([^"]+)"`).exec(gradle)?.[1];
const kotlin = version('org.jetbrains.kotlin.android'), agp = version('com.android.application');
if (!kotlin || !agp) throw new Error('Versions Android illisibles dans build.gradle.kts.');
noter('Maven', 'org.jetbrains.kotlin:kotlin-stdlib', kotlin, 'app Android'); noter('Maven', 'org.jetbrains.kotlin:kotlin-gradle-plugin', kotlin, 'fabrication'); noter('Maven', 'com.android.tools.build:gradle', agp, 'fabrication');
for (const m of lire('app/android/app/build.gradle.kts').matchAll(/implementation\("([^:"]+:[^:"]+):([^"]+)"\)/g)) noter('Maven', m[1], m[2], 'app Android');

const demander = async (url, corps) => { const r = await fetch(url, { ...(corps ? { method: 'POST', body: JSON.stringify(corps) } : {}), signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`osv.dev répond ${r.status}`); return r.json(); };
const tous = [...paquets.values()], trouves = [];
for (let i = 0; i < tous.length; i += 500) {
  const l = tous.slice(i, i + 500), { results } = await demander('https://api.osv.dev/v1/querybatch', { queries: l.map(({ package: p, version: v }) => ({ package: p, version: v })) });
  if (results.length !== l.length) throw new Error('Réponse incomplète de osv.dev.');
  results.forEach((r, n) => { for (const v of r.vulns ?? []) trouves.push([l[n], v.id]); });
}
const failles = [], avis = [];
for (const [p, id] of trouves) {
  const d = await demander(`https://api.osv.dev/v1/vulns/${id}`); if (d.withdrawn) continue;
  // RustSec signale aussi les bibliothèques qui ne sont plus entretenues : à savoir, sans être une faille.
  const simple = (d.affected ?? []).every((a) => /^(unmaintained|notice)$/.test(a.database_specific?.informational ?? ''));
  (simple ? avis : failles).push(`- ${p.package.name} ${p.version} (${p.ou}) : ${d.summary ?? id} https://osv.dev/vulnerability/${id}`);
}
console.log(`${tous.length} bibliothèques contrôlées, ${failles.length} faille(s) connue(s).`);
if (failles.length) console.log(`\n${[...new Set(failles)].join('\n')}`);
if (avis.length) console.log(`\nPour information :\n${[...new Set(avis)].join('\n')}`);
process.exitCode = failles.length ? 1 : 0;
