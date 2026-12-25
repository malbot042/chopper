// El teclado del modo Mando para la documentación: lee js/cmdkeys.js (los mismos datos que dibuja la AYUDA del
// juego) y escribe docs/teclado-mando.svg (en español) y docs/keyboard-command.svg (en inglés), con las teclas
// en el color de su grupo y lo que hacen con Mayús arriba. Uso: npm run teclado; con --check no escribe
// nada y falla si no están al día o si docs/HOWTO.md no recoge algún mensaje de la consola (lo pasa
// npm run check).
// → requirements.md §20 Herramientas de desarrollo
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('js/cmdkeys.js', 'utf8');
const { CMD_KB_GROUPS, CMD_KB_ROWS, CMD_KB_NAV, CMD_KB_CAP_EN, CMD_KB_HINTS } = new Function(
  `${src}; return { CMD_KB_GROUPS, CMD_KB_ROWS, CMD_KB_NAV, CMD_KB_CAP_EN, CMD_KB_HINTS };`,
)();

const U = 64, // una tecla, en px
  G = 5, // separación
  H = 58, // alto de una tecla
  PAD = 16;
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function svg(en) {
  const L = en ? 1 : 0,
    cap = k => (en && CMD_KB_CAP_EN[k]) || k,
    out = [];
  // una fila de teclas desde (x0, y)
  const row = (keys, x0, y) => {
    let x = x0;
    for (const c of keys) {
      const w = (c.gap ?? c.w ?? 1) * U - G;
      if (!c.gap) {
        const col = c.g ? CMD_KB_GROUPS[c.g].color : '#3a423a';
        out.push(
          `<rect x="${x}" y="${y}" width="${w}" height="${H}" rx="6" fill="${c.g ? col : '#11160f'}" fill-opacity="${c.g ? 0.14 : 1}" stroke="${col}"/>`,
          `<rect x="${x}" y="${y + H - 3}" width="${w}" height="3" rx="1.5" fill="${col}"/>`,
          `<text x="${x + 6}" y="${y + 16}" font-size="14" font-weight="${c.g ? 'bold' : 'normal'}" fill="${c.g ? '#fff' : '#5d665c'}">${esc(cap(c.k))}</text>`,
        );
        if (c.s?.[L]) out.push(`<text x="${x + 6}" y="${y + 29}" font-size="9" fill="#ff9f5a">${esc(c.s[L])}</text>`);
        if (c.t) {
          // el rótulo, en una o dos líneas; si una palabra no cabe, con letra más pequeña
          const words = c.t[L].split(' '),
            lines = [''],
            max = Math.floor((w - 10) / 6.2);
          for (const wd of words) {
            const cur = lines[lines.length - 1];
            if (cur && (cur + ' ' + wd).length > max) lines.push(wd);
            else lines[lines.length - 1] = cur ? cur + ' ' + wd : wd;
          }
          const fs = Math.min(10, Math.floor(((w - 10) / Math.max(...lines.map(l => l.length)) / 0.62) * 10) / 10);
          lines.forEach((ln, i) =>
            out.push(
              `<text x="${x + 6}" y="${y + H - 9 - (lines.length - 1 - i) * 11}" font-size="${fs}" fill="${CMD_KB_GROUPS[c.g].color}">${esc(ln)}</text>`,
            ),
          );
        }
      }
      x += (c.gap ?? c.w ?? 1) * U;
    }
  };
  const top = PAD + 30;
  CMD_KB_ROWS.forEach((r, i) => row(r, PAD, top + i * (H + G)));
  const navX = PAD + 15 * U + U * 0.5,
    navY = top + (CMD_KB_ROWS.length - CMD_KB_NAV.length) * (H + G);
  CMD_KB_NAV.forEach((r, i) => row(r, navX, navY + i * (H + G)));
  const W = navX + 3 * U + PAD,
    legendY = top + CMD_KB_ROWS.length * (H + G) + 18;
  // la leyenda: los grupos y Mayús
  let lx = PAD;
  const legend = [
    ...Object.values(CMD_KB_GROUPS).map(g => [g.name[L], g.color]),
    [en ? 'WITH SHIFT' : 'CON MAYÚS', '#ff9f5a'],
  ];
  for (const [name, col] of legend) {
    out.push(
      `<rect x="${lx}" y="${legendY - 10}" width="12" height="12" rx="2" fill="${col}"/>`,
      `<text x="${lx + 18}" y="${legendY}" font-size="12" fill="#dfe7df">${esc(name)}</text>`,
    );
    lx += 30 + name.length * 8;
  }
  const Ht = legendY + PAD;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Ht}" width="${W}" height="${Ht}" font-family="Consolas, Menlo, monospace">\n` +
    `<rect width="${W}" height="${Ht}" rx="12" fill="#0b0f0a"/>\n` +
    `<text x="${PAD}" y="${PAD + 14}" font-size="16" font-weight="bold" letter-spacing="2" fill="#7fd8ff">${en ? 'COMMAND MODE · KEYBOARD' : 'MODO MANDO · TECLADO'}</text>\n` +
    out.join('\n') +
    '\n</svg>\n'
  );
}

const files = { 'docs/teclado-mando.svg': svg(false), 'docs/keyboard-command.svg': svg(true) };
let stale = 0;
for (const [f, txt] of Object.entries(files)) {
  if (process.argv.includes('--check')) {
    let cur = '';
    try {
      cur = readFileSync(f, 'utf8');
    } catch {
      /* no existe */
    }
    if (cur !== txt) {
      console.error(`${f} no está al día: npm run teclado`);
      stale++;
    }
  } else {
    writeFileSync(f, txt);
    console.log(`${f}`);
  }
}
// la guía (escrita a mano) tiene que recoger cada mensaje de la consola tal cual
const howto = readFileSync('docs/HOWTO.md', 'utf8');
for (const h of CMD_KB_HINTS)
  if (!howto.includes(h.t[0])) {
    console.error(`docs/HOWTO.md no recoge el mensaje «${h.t[0]}» (${h.when[0]})`);
    stale++;
  }
if (stale) process.exit(1);
if (process.argv.includes('--check')) console.log('✓ teclado del Mando al día');
