// Relaciona requirements.md con el código (npm run refs).
// → requirements.md §20 Herramientas de desarrollo
// Lee los comentarios «→ requirements.md §N Título» de js/*.js, sw.js, tools/ e index.html y escribe bajo
// cada sección de requirements.md una línea «> Código:» con los ficheros y, entre paréntesis, la función o
// constante que sigue a cada comentario. Avisa si un comentario cita una sección que no existe o con un
// título distinto del de requirements.md. Con --check no escribe: sale con error si algo no cuadra.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const REQ = 'requirements.md';
const check = process.argv.includes('--check');
const files = execFileSync('git', ['ls-files', 'js', 'sw.js', 'tools', 'index.html'], { encoding: 'utf8' })
  .split('\n')
  .filter(f => /\.(js|mjs|html)$/.test(f));

// nombres más útiles que la primera declaración tras el comentario (null: no se muestra)
const RENAME = {
  'js/aircraft.js:A10_LIVERY': null,
  'js/aircraft.js:F14_DECALS': 'buildF14',
  'js/weapons.js:DEG': 'predictGun',
};

const HEAD = /^#{2,3} (\d+(?:\.\d+)?)\.? (.*)$/;
const md = readFileSync(REQ, 'utf8')
  .split('\n')
  .reduce((out, l) => {
    if (l.startsWith('> Código:')) {
      if (out.at(-1) === '') out.pop(); // la línea en blanco que se añadió delante
    } else out.push(l);
    return out;
  }, []);
const titles = new Map(
  md
    .map(l => l.match(HEAD))
    .filter(Boolean)
    .map(m => [m[1], m[2].trim()]),
);

let problems = 0;
const refs = new Map(); // sección → Map(fichero → Set(nombres))
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (!l.includes('requirements.md §')) return;
    // nombre: la primera línea de código tras el comentario, si es una declaración (no en la cabecera)
    let name = null;
    if (i > 8)
      for (const nl of lines.slice(i + 1, i + 20)) {
        if (/^\s*\/\//.test(nl) || !nl.trim()) continue;
        const m = nl.match(/^\s*(?:async\s+)?(?:function\*?\s+(\w+)|(?:const|let|var|class)\s+(\w+))/);
        if (m) name = m[1] ?? m[2];
        break;
      }
    const key = `${f}:${name}`;
    if (key in RENAME) name = RENAME[key];
    for (const part of l.split('§').slice(1)) {
      const m = part.match(/^(\d+(?:\.\d+)?) ?(.*?)\s*(?:·.*|-->.*)?$/);
      if (!m) continue;
      const [, num, title] = m;
      if (!titles.has(num)) {
        console.error(`${f}:${i + 1}: §${num} no existe en ${REQ}`);
        problems++;
        continue;
      }
      if (title && title !== titles.get(num)) {
        console.error(`${f}:${i + 1}: §${num} «${title}» ≠ «${titles.get(num)}»`);
        problems++;
      }
      if (!refs.has(num)) refs.set(num, new Map());
      const byFile = refs.get(num);
      if (!byFile.has(f)) byFile.set(f, new Set());
      if (name) byFile.get(f).add(name);
    }
  });
}

const fmt = byFile =>
  [...byFile]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([f, names]) => `\`${f}\`` + (names.size ? ` (${[...names].map(n => `\`${n}\``).join(', ')})` : ''))
    .join(', ');
const out = [];
for (const l of md) {
  out.push(l);
  const m = l.match(HEAD);
  if (m && refs.has(m[1])) out.push('', `> Código: ${fmt(refs.get(m[1]))}`);
}
const text = out.join('\n');
const without = [...titles.keys()].filter(n => !refs.has(n));
if (check) {
  if (text !== readFileSync(REQ, 'utf8')) {
    console.error(`${REQ} no está al día: npm run refs`);
    problems++;
  }
} else writeFileSync(REQ, text);
console.log(`${refs.size} secciones con código; sin referencia directa: §${without.join(', §')}`);
process.exit(problems ? 1 : 0);
