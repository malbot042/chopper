// Pone al día sw.js: la lista FILES (lo que index.html carga, más iconos y manifiesto) y VERSION,
// un hash del contenido de esos ficheros. Así, cada commit que cambia el juego cambia la versión
// y el service worker descarga la nueva en la siguiente visita. Lo ejecuta .githooks/pre-commit
// (o a mano: node tools/sw-version.mjs). Usa lo que hay en el índice de git (lo que se va a
// commitear) y, para lo que no esté en git, el fichero del disco.
// También escribe js/release.js (RELEASE: versión, número de compilación y fecha; lo muestra
// ACERCA DE, menus.js) cuando cambia la versión. js/release.js no entra en el hash: cambia justo
// cuando cambia el hash.
// → spec.md §20 Herramientas de desarrollo
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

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
const RELEASE_JS = 'js/release.js';
for (const f of files) if (f !== RELEASE_JS) h.update(f).update('\0').update(blob(f)).update('\0');
const version = `apache-a10-${h.digest('hex').slice(0, 10)}`;

// la versión publicada: el número es el del commit que se va a hacer (los de la rama, más este)
const rel = existsSync(RELEASE_JS) ? readFileSync(RELEASE_JS, 'utf8') : '';
if (!rel.includes(`'${version}'`)) {
  // y el commit sobre el que se hace (un commit no puede llevar su propio id: es el hash de su contenido)
  let build = 1,
    parent = '';
  try {
    const git = a => String(execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] })).trim();
    build = Number(git(['rev-list', '--count', 'HEAD'])) + 1;
    parent = git(['rev-parse', '--short=7', 'HEAD']);
  } catch {
    // (sin commits todavía)
  }
  const date = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  writeFileSync(
    RELEASE_JS,
    `// Lo escribe tools/sw-version.mjs (hook pre-commit) al cambiar la versión: no se edita a mano.\n` +
      `// La muestra ACERCA DE (menus.js). → spec.md §16 Menús y opciones\n` +
      `const RELEASE = { version: '${version}', build: ${build}, date: '${date}', parent: '${parent}' };\n`,
  );
  console.log(`${RELEASE_JS} → compilación ${build}, ${date}`);
}

const sw = readFileSync('sw.js', 'utf8');
const out = sw
  .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
  .replace(/const FILES = \[[^\]]*\];/, `const FILES = [\n  './',\n${files.map(f => `  '${f}',\n`).join('')}];`);
if (out !== sw) {
  writeFileSync('sw.js', out);
  console.log(`sw.js → ${version} (${files.length + 1} ficheros)`);
}
