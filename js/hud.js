// APACHE · A-10 — HUD inferior, instrumentos y minimapa
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ HUD INFERIOR
// → requirements.md §13.1 Panel inferior
// Panel único abajo: instrumentos (altitud, velocidad, brújula, blindaje) en un canvas 2D,
// fichas de armas en HTML, minimapa centrado en la aeronave y avisos (toast) arriba.
// fitPanel() lo escala para que nunca se salga de la ventana.
const $ = id => document.getElementById(id);
const C = { yel: '#ffd76a', dim: 'rgba(255,255,255,.22)', txt: '#e9e4cf', red: '#ff5a4a', grn: '#8fe07a' };

// lienzo nítido en pantallas HiDPI
function hiDPI(canvas) {
  const w = canvas.width,
    h = canvas.height,
    r = Math.min(devicePixelRatio || 1, 2);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  canvas.width = w * r;
  canvas.height = h * r;
  const ctx = canvas.getContext('2d');
  ctx.scale(r, r);
  return { ctx, w, h };
}

// --- iconos (SVG) ---
const rocketSvg = (cx, w, top, bot) =>
  `<path d="M${cx - w / 2} ${top + w * 1.5} Q${cx} ${top - 1} ${cx + w / 2} ${top + w * 1.5} V${bot} H${cx - w / 2} Z"/>` +
  `<path d="M${cx - w / 2} ${bot - 6} L${cx - w / 2 - 4} ${bot + 1} H${cx - w / 2} Z M${cx + w / 2} ${bot - 6} L${cx + w / 2 + 4} ${bot + 1} H${cx + w / 2} Z"/>`;
const ICONS = {
  gun: [4, 12, 20].map(x => `<path d="M${x} 32 V15 Q${x + 3} 3 ${x + 6} 15 V32 Z"/>`).join(''),
  hydra: rocketSvg(9, 4, 3, 31) + rocketSvg(21, 4, 3, 31),
  hellfire: rocketSvg(15, 7, 2, 31) + '<path d="M11.5 13 l-4 6 h4z M18.5 13 l4 6 h-4z"/>',
  // aire-aire: con aletas delanteras (Sidewinder), medianas (Sparrow) o grandes (Phoenix)
  aim9: rocketSvg(15, 3, 2, 31) + '<path d="M12 9 l-3 4 h3z M18 9 l3 4 h-3z M11.5 26 l-4 6 h4z M18.5 26 l4 6 h-4z"/>',
  aim7:
    rocketSvg(15, 4, 2.2, 31) +
    '<path d="M11.5 14 l-4 6 h4z M18.5 14 l4 6 h-4z M11.5 26 l-3 5 h3z M18.5 26 l3 5 h-3z"/>',
  aim54: rocketSvg(15, 3, 3, 31) + '<path d="M11 12 l-5 8 h5z M19 12 l5 8 h-5z M11 25 l-5 7 h5z M19 25 l5 7 h-5z"/>',
  bomb: '<path d="M15 2 Q21.5 7 21.5 15 V23 Q21.5 28 15 29 Q8.5 28 8.5 23 V15 Q8.5 7 15 2Z"/><path d="M9.5 27 L6 34 H24 L20.5 27Z"/>',
  flare:
    '<circle cx="15" cy="8" r="5"/><path d="M15 13 L8 33 M15 13 L15 34 M15 13 L22 33" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  cluster:
    rocketSvg(10, 5, 9, 32) +
    '<circle cx="21" cy="5" r="2"/><circle cx="26" cy="11" r="2"/><circle cx="19" cy="13" r="2"/><circle cx="25" cy="19" r="2"/>',
};

// --- fichas de armas ---
const tiles = {};
for (const [k, key] of [['gun', '0'], ...ROCKETS.map((r, i) => [r.id, String(i + 1)]), ['flare', 'X']]) {
  const el = document.createElement('div');
  el.className = 'tile';
  el.innerHTML = `<span class="key">${key}</span><svg viewBox="0 0 30 36">${ICONS[k]}</svg><span class="n"></span><span class="bar"><i></i></span>`;
  $('weapons').appendChild(el);
  // tocar (o pulsar) la ficha elige esa arma; la de bengalas las lanza
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    unlockAudio();
    if (!paused) act(k === 'flare' ? 'KeyX' : `Digit${key}`);
  });
  tiles[k] = { el, n: el.querySelector('.n'), bar: el.querySelector('.bar i'), last: '' };
}
function drawWeaponsHud() {
  const sel = gunSel ? 'gun' : ROCKETS[rocketSel].id;
  for (const k in tiles) {
    const t = tiles[k],
      left = Math.floor(ammo[k]);
    const firing = k === 'flare' ? flareCd > 0.2 : k === sel && held('Space') && left > 0;
    const cls = [
      'tile',
      k === sel && 'sel',
      (k === 'hellfire' || k.startsWith('aim')) && k === sel && lockTarget && 'lock',
      left <= 0 && 'empty',
      firing && 'firing',
      rearming && 'rearm',
    ]
      .filter(Boolean)
      .join(' ');
    if (cls !== t.last) {
      t.el.className = cls;
      t.last = cls;
    }
    t.n.textContent = left;
    t.bar.style.width = `${(ammo[k] / AMMO_MAX[k]) * 100}%`;
  }
}

// --- instrumentos: cinta de altitud, velocímetro y brújula ---
$('inst').width = PLANE ? 372 : 292; // los aviones llevan además el horizonte artificial
const inst = hiDPI($('inst'));
// horizonte artificial (aviones): cielo y tierra que giran con el alabeo y se desplazan con el
// cabeceo, escala de alabeo arriba (0°, ±30°, ±60°) con su índice y el símbolo fijo del avión
function drawHorizon(ctx, x, y, r) {
  const roll = THREE.MathUtils.euclideanModulo(S.roll + Math.PI, Math.PI * 2) - Math.PI, // el tonel da la vuelta
    pitchPx = THREE.MathUtils.clamp(S.pitch * 70, -r * 0.7, r * 0.7);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(roll); // alabeo a la izquierda (positivo): el horizonte gira en sentido horario
  ctx.fillStyle = '#3f7fb8';
  ctx.fillRect(-r * 2, -r * 2 + pitchPx, r * 4, r * 2);
  ctx.fillStyle = '#7a5a32';
  ctx.fillRect(-r * 2, pitchPx, r * 4, r * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r * 2, pitchPx - 1, r * 4, 2);
  // escalera de cabeceo cada 10°
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (const k of [-2, -1, 1, 2]) ctx.fillRect(-(k % 2 ? 7 : 12), pitchPx - k * 12, k % 2 ? 14 : 24, 1);
  ctx.restore();
  // escala de alabeo fija arriba y el índice que gira con el horizonte
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = C.txt;
  for (const d of [-60, -30, 0, 30, 60]) {
    ctx.save();
    ctx.rotate((d * Math.PI) / 180);
    ctx.fillRect(-1, -r + 1, 2, d ? 5 : 7);
    ctx.restore();
  }
  ctx.rotate(roll);
  ctx.fillStyle = C.yel;
  ctx.beginPath();
  ctx.moveTo(0, -r + 9);
  ctx.lineTo(-4, -r + 15);
  ctx.lineTo(4, -r + 15);
  ctx.fill();
  ctx.restore();
  // avión fijo y aro
  ctx.strokeStyle = C.yel;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.lineTo(x - 8, y);
  ctx.lineTo(x - 4, y + 4);
  ctx.moveTo(x + 20, y);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x + 4, y + 4);
  ctx.stroke();
  ctx.fillStyle = C.yel;
  ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  arc(ctx, x, y, r, 0, Math.PI * 2, 'rgba(0,0,0,.6)', 3);
}
function arc(ctx, x, y, r, a0, a1, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.stroke();
}
function drawInstruments(alt, speed, hdg) {
  const { ctx, w, h } = inst;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // altitud: cinta vertical con marcas cada 10 m y flecha de ascenso/descenso
  const tx = 14,
    top = 8,
    bot = h - 8,
    frac = Math.min(1, alt / P.maxAlt),
    y = bot - (bot - top) * frac;
  const low = alt < 4 && alt > P.minAlt + 0.3;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(tx - 5, top, 10, bot - top);
  ctx.fillStyle = low ? C.red : C.yel;
  ctx.fillRect(tx - 5, y, 10, bot - y);
  ctx.fillStyle = C.dim;
  const step = P.maxAlt > 500 ? 100 : P.maxAlt > 120 ? 40 : 10; // F-14: menos marcas en una escala más alta
  for (let m = 0; m <= P.maxAlt; m += step) {
    const yy = bot - ((bot - top) * m) / P.maxAlt;
    ctx.fillRect(tx + 6, yy, m % (step * 2) ? 3 : 6, 1);
  }
  ctx.fillStyle = low ? C.red : C.yel;
  ctx.beginPath();
  ctx.moveTo(tx + 7, y);
  ctx.lineTo(tx + 13, y - 4);
  ctx.lineTo(tx + 13, y + 4);
  ctx.fill();
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(alt.toFixed(0), tx + 16, THREE.MathUtils.clamp(y, top + 6, bot - 6));
  if (Math.abs(S.vy) > 0.6) {
    const up = S.vy > 0,
      ay = THREE.MathUtils.clamp(y, top + 6, bot - 6) + (up ? -14 : 14);
    ctx.beginPath();
    ctx.moveTo(tx + 22, ay + (up ? -4 : 4));
    ctx.lineTo(tx + 18, ay + (up ? 2 : -2));
    ctx.lineTo(tx + 26, ay + (up ? 2 : -2));
    ctx.fill();
  }

  // velocidad: arco de 270° con aguja
  const sx = 112,
    sy = h / 2 + 2,
    r = 38,
    a0 = Math.PI * 0.75,
    sweep = Math.PI * 1.5;
  const sf = Math.min(1, speed / (P.maxSpeed * 3.6));
  arc(ctx, sx, sy, r, a0, a0 + sweep, 'rgba(0,0,0,.45)', 7);
  arc(ctx, sx, sy, r, a0, a0 + sweep * sf, C.yel, 7);
  ctx.fillStyle = C.dim;
  for (let i = 0; i <= 6; i++) {
    const a = a0 + (sweep * i) / 6;
    ctx.fillRect(sx + Math.cos(a) * (r - 10) - 1, sy + Math.sin(a) * (r - 10) - 1, 2, 2);
  }
  const na = a0 + sweep * sf;
  ctx.strokeStyle = C.txt;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + Math.cos(na) * 8, sy + Math.sin(na) * 8);
  ctx.lineTo(sx + Math.cos(na) * (r - 6), sy + Math.sin(na) * (r - 6));
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = C.yel;
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.fillText(speed.toFixed(0), sx, sy + 18);
  ctx.fillStyle = C.dim;
  ctx.font = '9px ui-monospace, monospace';
  ctx.fillText('km/h', sx, sy + 31);

  if (PLANE) drawHorizon(ctx, 292, h / 2, 36);

  // blindaje: escudo y barra por segmentos (verde → amarillo → rojo)
  {
    const ax = PLANE ? 348 : 268,
      atop = 26,
      abot = h - 6,
      segs = 10,
      frac = Math.max(0, S.armor) / 100;
    const col = frac > 0.6 ? C.grn : frac > 0.3 ? C.yel : C.red;
    const show = frac > 0.3 || Math.sin(performance.now() / 120) > -0.3;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(ax + 8, 4);
    ctx.lineTo(ax + 16, 7);
    ctx.lineTo(ax + 15, 14);
    ctx.quadraticCurveTo(ax + 13, 19, ax + 8, 21);
    ctx.quadraticCurveTo(ax + 3, 19, ax + 1, 14);
    ctx.lineTo(ax, 7);
    ctx.closePath();
    ctx.fill();
    const segH = (abot - atop) / segs,
      lit = Math.ceil(frac * segs - 0.001);
    for (let i = 0; i < segs; i++) {
      ctx.fillStyle = i < lit && show ? col : 'rgba(0,0,0,.45)';
      ctx.fillRect(ax + 1, abot - (i + 1) * segH + 1, 14, segH - 2);
    }
  }

  // brújula: rosa con norte arriba (o girando con la cámara orientada) y flecha del rumbo
  const cx = 205,
    cy = h / 2,
    cr = 36,
    rot = camMode ? camYaw : 0;
  arc(ctx, cx, cy, cr, 0, Math.PI * 2, 'rgba(0,0,0,.45)', 6);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    ctx.fillStyle = i % 9 ? C.dim : C.txt;
    const len = i % 9 ? 3 : 6;
    ctx.save();
    ctx.rotate(a);
    ctx.fillRect(-0.75, -cr + 2, 1.5, len);
    ctx.restore();
  }
  ctx.font = 'bold 10px ui-monospace, monospace';
  [
    ['N', 0, C.red],
    ['E', 1, C.txt],
    ['S', 2, C.txt],
    ['O', 3, C.txt],
  ].forEach(([l, k, col]) => {
    const a = (k * Math.PI) / 2;
    ctx.fillStyle = col;
    ctx.fillText(l, Math.sin(a) * (cr - 15), -Math.cos(a) * (cr - 15));
  });
  const pp = prefPoint();
  if (pp) {
    // marca azul en la rosa: el rumbo hacia el objetivo preferente
    ctx.save();
    ctx.rotate((pp.brg * Math.PI) / 180);
    ctx.strokeStyle = PREF_COL; // aguja desde el centro hasta el aro
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -cr + 9);
    ctx.stroke();
    ctx.fillStyle = PREF_COL; // y punta grande sobre el aro, con borde oscuro
    ctx.strokeStyle = 'rgba(0,0,0,.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -cr + 12);
    ctx.lineTo(7, -cr - 2);
    ctx.lineTo(-7, -cr - 2);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  ctx.rotate(-S.yaw);
  ctx.fillStyle = C.yel;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(6, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// --- minimapa: centrado en el Apache, norte arriba, 360 m de lado; la base siempre señalada ---
// → requirements.md §13.1 Panel inferior
const mmc = hiDPI($('minimap')),
  MM = mmc.w,
  MAP_ZOOMS = [180, 360, 720];
let mapZoomIdx = 1,
  VIEW = MAP_ZOOMS[1],
  mmScale = MM / VIEW;
const BASE_RES = 0.5; // píxeles por metro del mapa de fondo
const mmBase = document.createElement('canvas');
mmBase.width = mmBase.height = WORLD * BASE_RES;
{
  const g = mmBase.getContext('2d'),
    k = BASE_RES,
    W = WORLD / 2;
  g.fillStyle = SC.mm;
  g.fillRect(0, 0, WORLD * k, WORLD * k);
  if (SC.island)
    drawIsland(
      g,
      x => (x + W) * k,
      z => (z + W) * k,
      SC,
    );
  g.fillStyle = g.strokeStyle = '#4f8a96';
  if (WATER.river) {
    g.lineWidth = 26 * k;
    g.beginPath();
    WATER.river.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x + W) * k, (z + W) * k));
    g.stroke();
  }
  g.fillStyle = '#d6e6ee';
  for (const [x, z, rx, rz] of WATER.lakes) {
    g.beginPath();
    g.ellipse((x + W) * k, (z + W) * k, rx * k, rz * k, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = '#4a4844';
  g.fillRect((ROAD_X - 4 + W) * k, (ROAD_START + W) * k, 8 * k, (ROAD_END - ROAD_START) * k);
  if (!SC.carrier) {
    g.fillStyle = '#9a978c';
    g.fillRect((BASE.x - 46 + W) * k, (BASE.z - 40 + W) * k, 92 * k, 80 * k);
  }
  g.fillStyle = '#d9cfb6';
  for (const o of obstacles)
    ((g.fillStyle = o.tree ? SC.mmTree : o.ship ? '#9aa3aa' : '#d9cfb6'),
      g.fillRect((o.x - o.hw + W) * k, (o.z - o.hd + W) * k, Math.max(1, o.hw * 2 * k), Math.max(1, o.hd * 2 * k)));
  // la pista, encima (en el portaaviones va sobre la cubierta)
  g.fillStyle = '#3f3e3b';
  g.fillRect((RW.x - RW.w / 2 + W) * k, (RW.z - RW.len / 2 + W) * k, RW.w * k, RW.len * k);
  g.strokeStyle = C.grn;
  g.lineWidth = 2;
  if (SC.carrier)
    g.strokeRect(
      (CARRIER.x - CARRIER.beam / 2 + W) * k,
      (CARRIER.z - CARRIER.len / 2 + W) * k,
      CARRIER.beam * k,
      CARRIER.len * k,
    );
  else g.strokeRect((BASE.x - 46 + W) * k, (BASE.z - 40 + W) * k, 92 * k, 80 * k);
}
// Iconos de los objetivos (los mismos de la ficha) como imágenes, por color, para los mapas
const MAPCOL = { pri: '#ff5a4a', sec: '#ffb84a', host: '#6fe3ff', dead: '#3a3a3a' };
const PRIMARY_KINDS = new Set(
  MISSION
    ? objectivesOf(MISSION, AIRCRAFT)
        .filter(o => o.primary)
        .flatMap(o => o.kinds)
    : [],
);
const iconCache = new Map();
function iconImg(kind, color) {
  const key = kind + color;
  if (!iconCache.has(key)) {
    const img = new Image();
    img.src =
      'data:image/svg+xml,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 28 18" width="56" height="36"><g fill="${color}" stroke="#000" stroke-width="1.2" paint-order="stroke">${OBJ_ICON[kind]}</g></svg>`,
      );
    iconCache.set(key, img);
  }
  return iconCache.get(key);
}
// dibuja el icono centrado en (x, y) con w px de ancho; false si aún no ha cargado
function drawIcon(g, kind, color, x, y, w) {
  const img = iconImg(kind, color);
  if (!img.complete || !img.naturalWidth) return false;
  g.drawImage(img, x - w / 2, y - (w * 9) / 28, w, (w * 18) / 28);
  return true;
}
const toMM = (x, z) => [(x - S.pos.x) * mmScale + MM / 2, (z - S.pos.z) * mmScale + MM / 2];
function drawMinimap() {
  VIEW = MAP_ZOOMS[mapZoomIdx];
  mmScale = MM / VIEW;
  const ctx = mmc.ctx,
    W = WORLD / 2;
  ctx.fillStyle = '#5a4b30';
  ctx.fillRect(0, 0, MM, MM);
  ctx.drawImage(
    mmBase,
    (S.pos.x - VIEW / 2 + W) * BASE_RES,
    (S.pos.z - VIEW / 2 + W) * BASE_RES,
    VIEW * BASE_RES,
    VIEW * BASE_RES,
    0,
    0,
    MM,
    MM,
  );
  const blink = Math.sin(performance.now() / 130) > 0;
  for (const t of targets) {
    if (!t.group.visible || (!t.alive && t.kind === 'rehén')) continue;
    const [x, y] = toMM(t.group.position.x, t.group.position.z);
    if (x < -4 || y < -4 || x > MM + 4 || y > MM + 4) continue;
    if (!t.alive) {
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      continue;
    }
    if (t.kind === 'civil') {
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      continue;
    }
    const col =
      t.kind === 'rehén' ? (blink ? '#ffffff' : MAPCOL.host) : PRIMARY_KINDS.has(t.kind) ? MAPCOL.pri : MAPCOL.sec;
    if (t.kind === 'soldado' || t.kind === 'rehén') {
      ctx.fillStyle = col;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    } else drawIcon(ctx, t.kind, col, x, y, 13); // vehículos y edificios: su icono
    if (t === lockTarget && blink) {
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
    }
  }
  // objetivo preferente: línea azul hacia él (hasta el borde si queda fuera) con rumbo y distancia
  checkPref();
  const pp = prefPoint();
  if (pp && !S.dead) {
    let [qx, qy] = toMM(pp.x, pp.z);
    const ddx = qx - MM / 2,
      ddy = qy - MM / 2,
      dl = Math.hypot(ddx, ddy),
      inside = dl < MM / 2 - 8;
    if (!inside) ((qx = MM / 2 + (ddx / dl) * (MM / 2 - 8)), (qy = MM / 2 + (ddy / dl) * (MM / 2 - 8)));
    ctx.strokeStyle = PREF_COL;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(MM / 2, MM / 2);
    ctx.lineTo(qx, qy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(qx, qy, inside ? 6 : 3.5, 0, 7);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = 'bold 8px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = PREF_COL;
    ctx.fillText(`${Math.round(pp.brg).toString().padStart(3, '0')}° ${fmtDist(pp.dist)}`, MM - 3, MM - 14);
    ctx.textAlign = 'left';
  }
  // Black Hawk aliado: rombo blanco (solo en misiones con rehenes)
  if (bh.alive && bh.state !== 'base') {
    const [x, y] = toMM(bh.pos.x, bh.pos.z);
    if (x > -4 && y > -4 && x < MM + 4 && y < MM + 4) {
      ctx.fillStyle = '#e8f4ff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y - 4.5);
      ctx.lineTo(x + 4.5, y);
      ctx.lineTo(x, y + 4.5);
      ctx.lineTo(x - 4.5, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  // desembarco: lanchas y tropas propias en verde
  if (LANDING) {
    ctx.fillStyle = C.grn;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    for (const a of allyMarks()) {
      const [x, y] = toMM(a.x, a.z);
      if (x < -4 || y < -4 || x > MM + 4 || y > MM + 4) continue;
      const r = a.boat ? 3.5 : a.tank ? 3 : 1.6;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      if (a.boat || a.tank) ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    }
  }
  // aeronaves propias que vuelven solas a la base (ferry.js): punto amarillo
  ctx.fillStyle = C.yel;
  ctx.strokeStyle = '#000';
  for (const f of ferries) {
    const [x, y] = toMM(f.pos.x, f.pos.z);
    if (x < -4 || y < -4 || x > MM + 4 || y > MM + 4) continue;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, 7);
    ctx.fill();
    ctx.stroke();
  }
  // la pareja (wingman.js): punto azul
  const wp = wingMarkPos();
  if (wp) {
    const [x, y] = toMM(wp.x, wp.z);
    if (x > -4 && y > -4 && x < MM + 4 && y < MM + 4) {
      ctx.fillStyle = '#7fd8ff';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
  }
  // base: si queda fuera, una flecha verde en el borde señala hacia ella
  const [bx, by] = toMM(BASE.x, BASE.z);
  const inside = bx > 6 && by > 6 && bx < MM - 6 && by < MM - 6;
  if (!inside) {
    const a = Math.atan2(by - MM / 2, bx - MM / 2),
      r = MM / 2 - 7;
    const ex = MM / 2 + Math.cos(a) * r,
      ey = MM / 2 + Math.sin(a) * r;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(a);
    ctx.fillStyle = C.grn;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Apache en el centro
  ctx.save();
  ctx.translate(MM / 2, MM / 2);
  ctx.rotate(-S.yaw);
  ctx.fillStyle = C.yel;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.lineTo(4, 4.5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-4, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('N', MM / 2, 9);
  ctx.textAlign = 'left';
  ctx.font = '8px ui-monospace, monospace';
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  ctx.fillText(`${VIEW} m · ${keyLabel('mapZoom')}`, 4, MM - 4);
}

// --- avisos arriba: solo cuando hace falta ---
// → requirements.md §13.2 Avisos (toast)
const toast = $('toast');
let toastLast = '';
function drawToast() {
  const sel = gunSel ? { id: 'gun', name: 'MUNICIÓN DE CAÑÓN' } : ROCKETS[rocketSel];
  let msg = '',
    color = C.yel;
  if (S.dead) {
    msg = S.ditched ? 'ATERRIZAJE DE EMERGENCIA · TRIPULACIÓN A SALVO' : 'DERRIBADO';
    color = S.ditched ? C.grn : C.red;
  } else if (samIncoming()) {
    msg = ammo.flare > 0 ? `¡MISIL! · ${keyLabel('flares')} BENGALAS` : '¡MISIL! · SIN BENGALAS · ESQUIVA';
    color = C.red;
  } else if (bh.alive && bh.fireT > 0) {
    msg = `¡BLACK HAWK BAJO FUEGO! · BLINDAJE ${Math.max(0, Math.round((bh.hp / BH_HP) * 100))}%`;
    color = C.red;
  } else if (msgT > 0) {
    msg = msgText;
    color = msgColor;
  } else if (relayMsg()) {
    msg = relayMsg();
    color = C.yel;
  } else if (bhStatus()) {
    msg = bhStatus();
    color = bh.state === 'holding' ? C.yel : C.grn;
  } else if (landingStatus()) {
    msg = landingStatus();
    color = allies.fireT > 0 ? C.red : C.grn;
  } else if (PLANE && outOfZone) {
    msg = 'FUERA DE ZONA · VIRANDO';
    color = C.yel;
  } else if (PLANE && S.onGround && S.speed < ROTATE_SPEED && !rearming) {
    msg =
      S.speed < 1
        ? `EN PISTA · ${keyLabel('up')} ACELERA · ${keyLabel('back')} DESPEGA${canSwap() ? ` · ${keyLabel('swap')} CAMBIA A ${otherName()}` : ''}`
        : `RODANDO · DESPEGUE A ${(ROTATE_SPEED * 3.6) | 0} km/h`;
    color = C.yel;
  } else if (PLANE && overRunway && !S.onGround && S.pos.y - RW.y < 20 && S.speed > LAND_SPEED) {
    msg = `DEMASIADO RÁPIDO · ATERRIZA A MENOS DE ${(LAND_SPEED * 3.6) | 0} km/h (F)`;
    color = C.yel;
  } else if (S.autorot) {
    msg = 'AUTORROTACIÓN · POSA EL APACHE DESPACIO EN LLANO';
    color = C.red;
  } else if (S.armor < 30) {
    msg = 'BLINDAJE CRÍTICO · MOTOR DAÑADO · VUELVE A LA BASE';
    color = C.red;
  } else if (S.armor < 50) {
    msg = 'MOTOR DAÑADO · MENOS POTENCIA';
    color = C.yel;
  } else if (bandit) {
    msg = 'BANDIDO EN COMBATE';
    color = C.red;
  } else if (threat) {
    msg = 'AMENAZA ANTIAÉREA';
    color = C.red;
  } else if (atBase && baseUnderAttack()) {
    msg = 'BASE BAJO ATAQUE · NO SE PUEDE REARMAR';
    color = C.red;
  } else if (rearming) {
    msg = `REARMANDO${canSwap() ? ` · ${keyLabel('swap')} CAMBIA A ${otherName()}` : ''}`;
    color = C.grn;
  } else if (atBase && canSwap()) {
    msg = `EN BASE · ${keyLabel('swap')} CAMBIA A ${otherName()}`;
    color = C.grn;
  } else if (ammo[sel.id] <= 0 && ammo.gun <= 0) {
    msg = 'SIN MUNICIÓN · VUELVE A LA BASE';
    color = C.red;
  } else if (ammo[sel.id] <= 0) {
    msg = `SIN ${sel.name}`;
    color = C.red;
  }
  const key = msg + color;
  if (key === toastLast) return;
  toastLast = key;
  toast.classList.toggle('show', !!msg);
  if (msg) {
    toast.textContent = trMsg(msg);
    toast.style.color = color;
  }
}

// --- el panel se encoge para caber siempre en la ventana ---
const panelEl = $('panel');
function fitPanel() {
  panelEl.style.transform = 'translateX(-50%)';
  const s = Math.min(1, (innerWidth - 16) / panelEl.offsetWidth, (innerHeight * 0.26) / panelEl.offsetHeight);
  panelEl.style.transform = `translateX(-50%) scale(${s})`;
  document.body.style.setProperty('--panelH', `${Math.ceil(panelEl.offsetHeight * s) + 10}px`);
  // bordes del panel: los controles táctiles van encima (stick y altura sobre el minimapa, fuego a la izquierda)
  const r = panelEl.getBoundingClientRect();
  document.body.style.setProperty('--panelR', `${Math.max(8, Math.round(innerWidth - r.right))}px`);
  document.body.style.setProperty('--panelL', `${Math.max(8, Math.round(r.left))}px`);
}
addEventListener('resize', fitPanel);
fitPanel();

function drawPanel(alt, speed, hdg) {
  drawWeaponsHud();
  drawInstruments(alt, speed, hdg);
  drawMinimap();
  drawToast();
}
