// Pone al día sw.js: la lista FILES (lo que index.html carga, más iconos y manifiesto) y VERSION,
// un hash del contenido de esos ficheros. Así, cada commit que cambia el juego cambia la versión
// y el service worker descarga la nueva en la siguiente visita. Lo ejecuta .githooks/pre-commit
// (o a mano: node tools/sw-version.mjs). Usa lo que hay en el índice de git (lo que se va a
// commitear) y, para lo que no esté en git, el fichero del disco.
// → requirements.md §20 Herramientas de desarrollo
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
const local = u => !/^(https?:|data:|\/\/|#)/.test(u);
const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map(m => m[1]).filter(local);
const files = [
  ...new Set([
    'index.html',
    ...refs,
    'manifest.webmanifest',
    ...readdirSync('icons')
      .sort()
      .map(f => `icons/${f}`),
  ]),
];

const blob = f => {
  try {
    return execFileSync('git', ['show', `:${f}`], { maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return readFileSync(f);
  }
};
const h = createHash('sha256');
for (const f of files) h.update(f).update('\0').update(blob(f)).update('\0');
const version = `apache-a10-${h.digest('hex').slice(0, 10)}`;

const sw = readFileSync('sw.js', 'utf8');
const out = sw
  .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
  .replace(/const FILES = \[[^\]]*\];/, `const FILES = [\n  './',\n${files.map(f => `  '${f}',\n`).join('')}];`);
if (out !== sw) {
  writeFileSync('sw.js', out);
  console.log(`sw.js → ${version} (${files.length + 1} ficheros)`);
}
