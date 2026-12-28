// APACHE · A-10 — HUD inferior, instrumentos y minimapa
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ HUD INFERIOR
// → spec.md §13.1 Panel inferior
// Panel único abajo: instrumentos (altitud, velocidad, brújula y horizonte) en un canvas 2D,
// esquema del armamento y de daños y cámara del blanco (cockpit.js), minimapa centrado en la
// aeronave y avisos (toast) arriba.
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

// --- instrumentos: cinta de altitud, altímetro, velocímetro y brújula ---
$('inst').width = 552; // el mismo panel en las tres: altitud, velocidad, brújula, viento, combustible, horizonte, gases y tren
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

  // blindados: elevación del cañón y torreta con el telémetro en lugar de la altitud (armor.js)
  if (GROUND) drawArmorGauges(ctx, h);
  else {
    // altitud: cinta vertical con marcas (cada 20 m; 40 m en el A-10, 100 m en el F-14) y flecha de ascenso/descenso
    const tx = 14,
      top = 8,
      bot = h - 8,
      frac = Math.min(1, alt / P.maxAlt),
      y = bot - (bot - top) * frac,
      low = alt < 4 && alt > (P.landAlt ?? P.minAlt) + 0.3;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(tx - 5, top, 10, bot - top);
    ctx.fillStyle = low ? C.red : C.yel;
    ctx.fillRect(tx - 5, y, 10, bot - y);
    ctx.fillStyle = C.dim;
    const step = P.maxAlt > 500 ? 100 : P.maxAlt > 150 ? 40 : 20; // menos marcas cuanto más alta la escala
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

    // altímetro analógico clásico. Esfera de 0 a 9 (decenas de metros) con marcas cada 2 m; la
    // aguja larga da una vuelta cada 100 m y la corta (ancha, con punta) una cada 1000 m; dentro, ALT.
    // Va a la derecha de la cinta (con la cifra y la flecha de ascenso). En rojo pegado al suelo.
    const ax = 102,
      ay = h / 2,
      ar = 37,
      ac = low ? C.red : C.yel;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.fill();
    arc(ctx, ax, ay, ar, 0, Math.PI * 2, 'rgba(255,255,255,.25)', 1.5);
    for (let i = 0; i < 50; i++) {
      const a = (i * Math.PI) / 25,
        len = i % 5 ? 3 : 6;
      ctx.fillStyle = i % 5 ? C.dim : C.txt;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(a);
      ctx.fillRect(-0.6, -ar + 2, 1.2, len);
      ctx.restore();
    }
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.fillStyle = C.txt;
    for (let n = 0; n < 10; n++) {
      const a = (n * Math.PI) / 5;
      ctx.fillText(n, ax + Math.sin(a) * (ar - 14), ay - Math.cos(a) * (ar - 14) + 0.5);
    }
    ctx.font = '7px ui-monospace, monospace';
    ctx.fillStyle = C.dim;
    ctx.fillText('ALT', ax, ay + 12);
    // agujas: la corta (miles) debajo, la larga (centenas) encima
    const hand = (a, len, width, tip) => {
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-width, 4);
      ctx.lineTo(-width, -len + tip);
      ctx.lineTo(0, -len);
      ctx.lineTo(width, -len + tip);
      ctx.lineTo(width, 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = ac;
      ctx.fill();
      ctx.restore();
    };
    const am = Math.max(0, alt);
    hand(((am % 1000) / 1000) * Math.PI * 2, ar - 18, 2.4, 6);
    hand(((am % 100) / 100) * Math.PI * 2, ar - 4, 1, 4);
    ctx.fillStyle = C.txt;
    ctx.beginPath();
    ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // velocidad: arco de 270° con aguja
  const sx = 184,
    sy = h / 2 + 2,
    r = 38,
    a0 = Math.PI * 0.75,
    sweep = Math.PI * 1.5;
  const sf = Math.min(1, speed / (P.maxSpeed * (1 + AB_BOOST) * KMH));
  arc(ctx, sx, sy, r, a0, a0 + sweep, 'rgba(0,0,0,.45)', 7);
  arc(ctx, sx, sy, r, a0, a0 + sweep * sf, C.yel, 7);
  ctx.fillStyle = C.dim;
  for (let i = 0; i <= 6; i++) {
    const a = a0 + (sweep * i) / 6;
    ctx.fillRect(sx + Math.cos(a) * (r - 10) - 1, sy + Math.sin(a) * (r - 10) - 1, 2, 2);
  }
  // aviones: marcas de despegue (amarilla) y de aterrizaje (verde) en el arco
  if (PLANE)
    for (const [v, col] of [
      [ROTATE_SPEED, C.yel],
      [LAND_SPEED, C.grn],
    ]) {
      const a = a0 + sweep * Math.min(1, v / (P.maxSpeed * (1 + AB_BOOST)));
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * (r - 4), sy + Math.sin(a) * (r - 4));
      ctx.lineTo(sx + Math.cos(a) * (r + 4), sy + Math.sin(a) * (r + 4));
      ctx.stroke();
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

  drawWindGauge(ctx, 320, h); // viento, junto a la brújula (sensors.js)
  drawFuelGauge(ctx, 358, h); // combustible, en el mismo sitio en las tres aeronaves (sensors.js)
  drawHorizon(ctx, 440, h / 2, 36);
  drawThrottle(ctx, 484, h); // gases y postquemador (sensors.js)
  drawGearPanel(ctx, 516, h); // tren de aterrizaje (sensors.js)

  // brújula: rosa con norte arriba (o girando con la cámara orientada) y flecha del rumbo
  const cx = 277,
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

// --- minimapa: norte arriba, centrado en la aeronave; por defecto, el cuadrado de AREA m que la rodea; M lo
// amplía 5 veces (cada vez a la mitad de lado) y vuelve a él; la base siempre señalada ---
// → spec.md §13.1 Panel inferior
const mmc = hiDPI($('minimap')),
  MM = mmc.w,
  MAP_ZOOMS = [AREA, AREA / 2, AREA / 4, AREA / 8, AREA / 16, AREA / 32];
let mapZoomIdx = 0,
  VIEW = MAP_ZOOMS[0],
  mmScale = MM / VIEW,
  mmCx = 0, // centro del minimapa: la aeronave
  mmCz = 0;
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
  drawRelief(
    g,
    x => (x + W) * k,
    z => (z + W) * k,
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
  g.strokeStyle = MAP_ROAD;
  g.lineWidth = 16 * k;
  g.beginPath();
  for (let z = ROAD_Z[0]; ; z = Math.min(ROAD_Z[1], z + 20)) {
    g[z > ROAD_Z[0] ? 'lineTo' : 'moveTo']((roadX(z) + W) * k, (z + W) * k);
    if (z >= ROAD_Z[1]) break;
  }
  g.stroke();
  g.beginPath();
  g.lineWidth = 11 * k; // (las secundarias)
  for (const [x0, z0, x1, z1] of roadSegs) {
    g.moveTo((x0 + W) * k, (z0 + W) * k);
    g.lineTo((x1 + W) * k, (z1 + W) * k);
  }
  g.stroke();
  if (!SC.carrier) {
    g.fillStyle = '#9a978c';
    g.fillRect((BASE.x - 46 + W) * k, (BASE.z - 40 + W) * k, 92 * k, 80 * k);
  }
  g.fillStyle = '#d9cfb6';
  for (const o of obstacles)
    ((g.fillStyle = o.tree ? SC.mmTree : o.ship ? '#9aa3aa' : o.rock ? SC.rock : '#d9cfb6'),
      g.fillRect((o.x - o.hw + W) * k, (o.z - o.hd + W) * k, Math.max(1, o.hw * 2 * k), Math.max(1, o.hd * 2 * k)));
  // la base enemiga (§3.6): su recinto y su pista
  g.fillStyle = '#3f3e3b';
  g.fillRect((ERW.x - ERW.hx + W) * k, (ERW.z - ERW.hz + W) * k, ERW.hx * 2 * k, ERW.hz * 2 * k);
  g.strokeStyle = C.red;
  g.lineWidth = 2;
  g.strokeRect((EBASE.x - EBASE.hx + W) * k, (EBASE.z - EBASE.hz + W) * k, EBASE.hx * 2 * k, EBASE.hz * 2 * k);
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
// el mapa de fondo, también a la mitad, la cuarta parte…: cada vista copia del más pequeño que aún
// tenga detalle (copiar los 2000 px enteros en cada fotograma cuesta mucho)
const mmMips = [{ c: mmBase, res: BASE_RES }];
while (mmMips.at(-1).c.width > 200) {
  const prev = mmMips.at(-1),
    c = document.createElement('canvas');
  c.width = c.height = prev.c.width / 2;
  c.getContext('2d').drawImage(prev.c, 0, 0, c.width, c.height);
  mmMips.push({ c, res: prev.res / 2 });
}
// Iconos de los objetivos (los mismos de la ficha) como imágenes, por color, para los mapas
const MAPCOL = { pri: '#ff5a4a', sec: '#ffb84a', host: '#6fe3ff', dead: '#3a3a3a' };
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
// el fondo del mapa de lado view centrado en (cx, cz), en size px: el del frente (mmMips) y, fuera de él,
// sus cuadros (drawMapTiles, terrain.js)
function drawMapBg(g, cx, cz, view, size, dpr = 1) {
  const W = WORLD / 2;
  g.fillStyle = SC.mm;
  g.fillRect(0, 0, size, size);
  drawMapTiles(g, cx, cz, view, size);
  const need = size * dpr,
    mip = mmMips.findLast(m => view * m.res >= need) ?? mmMips[0];
  g.drawImage(
    mip.c,
    (cx - view / 2 + W) * mip.res,
    (cz - view / 2 + W) * mip.res,
    view * mip.res,
    view * mip.res,
    0,
    0,
    size,
    size,
  );
}
const toMM = (x, z) => [(x - mmCx) * mmScale + MM / 2, (z - mmCz) * mmScale + MM / 2];
function drawMinimap() {
  VIEW = MAP_ZOOMS[mapZoomIdx];
  mmScale = MM / VIEW;
  const full = mapZoomIdx === 0;
  mmCx = S.pos.x;
  mmCz = S.pos.z;
  const [ax, ay] = toMM(S.pos.x, S.pos.z); // la aeronave en el minimapa
  const ctx = mmc.ctx;
  drawMapBg(ctx, mmCx, mmCz, VIEW, MM, Math.min(devicePixelRatio || 1, 2));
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
    const col =
      t.kind === 'rehén'
        ? blink
          ? '#ffffff'
          : MAPCOL.host
        : primaryOf(MISSION, t.kind, t.grp)
          ? MAPCOL.pri
          : MAPCOL.sec;
    if (t.kind === 'soldado' || t.kind === 'rehén') {
      ctx.fillStyle = col;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    } else drawIcon(ctx, t.kind, col, x, y, full ? 9 : 13); // vehículos y edificios: su icono
    if (t === lockTarget && blink) {
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
    }
  }
  // bases avanzadas (outposts.js) y puentes caídos (routes.js)
  for (const f of fobs) {
    const [x, y] = toMM(f.x, f.z);
    if (x > -4 && y > -4 && x < MM + 4 && y < MM + 9) drawFobFlag(ctx, x, y, f.own);
  }
  for (const b of bridges) {
    if (b.up) continue;
    const [x, y] = toMM(b.x, b.z);
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3);
    ctx.lineTo(x + 3, y + 3);
    ctx.moveTo(x + 3, y - 3);
    ctx.lineTo(x - 3, y + 3);
    ctx.stroke();
  }
  // el punto de referencia (M en tu mapa, mapwin.js): anillo turquesa (en el borde si queda fuera)
  if (waypoint && !S.dead) {
    let [wx, wy] = toMM(waypoint.x, waypoint.z);
    const dx = wx - ax,
      dy = wy - ay,
      dl = Math.hypot(dx, dy);
    if (dl > MM / 2 - 6) ((wx = ax + (dx / dl) * (MM / 2 - 6)), (wy = ay + (dy / dl) * (MM / 2 - 6)));
    ctx.strokeStyle = WP_COL;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx, wy, 4, 0, 7);
    ctx.stroke();
  }
  // el objetivo designado (Tab, o N en el mapa: mapwin.js): cuadrado magenta (en el borde si queda fuera)
  const dg = S.dead ? null : desigUnit();
  if (dg) {
    let [gx, gy] = toMM(dg.group.position.x, dg.group.position.z);
    const dx = gx - ax,
      dy = gy - ay,
      dl = Math.hypot(dx, dy);
    if (dl > MM / 2 - 6) ((gx = ax + (dx / dl) * (MM / 2 - 6)), (gy = ay + (dy / dl) * (MM / 2 - 6)));
    ctx.strokeStyle = DESIG_COL;
    ctx.lineWidth = 2;
    ctx.strokeRect(gx - 5, gy - 5, 10, 10);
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
  // la pareja (wingman.js) y el apoyo (support.js): puntos azules
  for (const wp of [wingMarkPos(), ...supportsUp().map(u => u.pos), ...cmdUp().map(u => u.pos)]) {
    if (!wp) continue;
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
  // la aeronave: en el centro
  ctx.save();
  ctx.translate(ax, ay);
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
  drawWind(ctx, MM); // viento (sensors.js)
  ctx.font = '8px ui-monospace, monospace';
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  ctx.fillText(`${full ? '' : `×${AREA / VIEW} `}${fmtDist(VIEW)} · ${keyLabel('mapZoom')}`, 4, MM - 4);
}

// --- avisos arriba: solo cuando hace falta ---
// → spec.md §13.2 Avisos (toast)
const toast = $('toast');
let toastLast = '';
function drawToast() {
  const sel = safeSel
    ? { id: 'none', name: '' }
    : gunSel
      ? { id: 'gun', name: 'MUNICIÓN DE CAÑÓN' }
      : ROCKETS[rocketSel];
  let msg = '',
    color = C.yel;
  if (S.dead && !S.away) {
    msg = S.ditched ? 'ATERRIZAJE DE EMERGENCIA · TRIPULACIÓN A SALVO' : GROUND ? 'DESTRUIDO' : 'DERRIBADO';
    color = S.ditched ? C.grn : C.red;
  } else if (samIncoming()) {
    // (blindados: humo)
    msg = GROUND
      ? ammo.flare > 0
        ? `¡MISIL! · ${keyLabel('flares')} HUMO`
        : '¡MISIL! · SIN HUMO · CÚBRETE'
      : ammo.flare > 0
        ? `¡MISIL! · ${keyLabel('flares')} BENGALAS`
        : '¡MISIL! · SIN BENGALAS · ESQUIVA';
    color = C.red;
  } else if (spike.lvl > 1) {
    // te han fijado: va a lanzar (enemies.js, spike), con lo que lo rompe
    msg = spike.t.fighter
      ? `¡CAZA TE FIJA! · ROMPE O TONEL (${keyLabel('strafeL')}/${keyLabel('strafeR')})`
      : '¡SAM TE FIJA! · VUELA BAJO O CÚBRETE';
    color = C.red;
  } else if (bh.alive && bh.fireT > 0) {
    msg = `¡BLACK HAWK BAJO FUEGO! · BLINDAJE ${Math.max(0, Math.round((bh.hp / BH_HP) * 100))}%`;
    color = C.red;
  } else if (msgT > 0) {
    msg = msgText;
    color = msgColor;
  } else if (bhStatus()) {
    msg = bhStatus();
    color = bh.state === 'holding' ? C.yel : C.grn;
  } else if (landingStatus()) {
    msg = landingStatus();
    color = allies.fireT > 0 ? C.red : C.grn;
  } else if (gearWarning()) {
    msg = `¡TREN ARRIBA! · ${keyLabel('gear')} BAJA EL TREN`;
    color = C.red;
  } else if (PLANE && S.onGround && S.speed < ROTATE_SPEED && !rearming) {
    msg =
      S.speed < 1
        ? `EN PISTA · ${keyLabel('up')} ACELERA · ${keyLabel('back')} DESPEGA${canSwap() ? ` · ${keyLabel('swap')} CAMBIA DE AERONAVE` : ''}`
        : `RODANDO · DESPEGUE A ${(ROTATE_SPEED * KMH) | 0} km/h`;
    color = C.yel;
  } else if (PLANE && overRunway && !S.onGround && S.pos.y - RW.y < 20 && S.speed > LAND_SPEED) {
    msg = `DEMASIADO RÁPIDO · ATERRIZA A MENOS DE ${(LAND_SPEED * KMH) | 0} km/h (F)`;
    color = C.yel;
  } else if (S.autorot) {
    msg = 'AUTORROTACIÓN · POSA EL APACHE DESPACIO EN LLANO';
    color = C.red;
  } else if (PLANE && S.fuel <= 0 && !S.onGround) {
    msg = `SIN COMBUSTIBLE · PLANEA HASTA LA PISTA${gear.down ? '' : ` · ${keyLabel('gear')} BAJA EL TREN`}`;
    color = C.red;
  } else if (GROUND && S.fuel <= 0) {
    msg = `SIN COMBUSTIBLE · MOTOR PARADO${canSwap() ? ` · ${keyLabel('swap')} PIDE RELEVO` : ''}`;
    color = C.red;
  } else if (S.fuel < FUEL_CRIT && !atBase) {
    msg = 'COMBUSTIBLE MÍNIMO · VUELVE A LA BASE';
    color = C.red;
  } else if (S.fuel < FUEL_LOW && !atBase) {
    msg = 'COMBUSTIBLE BAJO · VUELVE A LA BASE';
    color = C.yel;
  } else if (S.armor < 30) {
    msg = 'BLINDAJE CRÍTICO · MOTOR DAÑADO · VUELVE A LA BASE';
    color = C.red;
  } else if (S.armor < 50) {
    msg = 'MOTOR DAÑADO · MENOS POTENCIA';
    color = C.yel;
  } else if (spike.lvl) {
    msg = spike.t.fighter ? 'RADAR · UN CAZA TE SIGUE' : 'RADAR · UN SAM TE SIGUE';
    color = C.yel;
  } else if (bandit) {
    msg = 'BANDIDO EN COMBATE';
    color = C.red;
  } else if (threat) {
    msg = GROUND ? 'BAJO FUEGO ENEMIGO' : 'AMENAZA ANTIAÉREA';
    color = C.red;
  } else if (atBase && baseUnderAttack()) {
    msg = 'BASE BAJO ATAQUE · NO SE PUEDE REARMAR';
    color = C.red;
  } else if (atFob && !rearming && fobFoes(onFobPad() ?? S.pos, FOB_FOES)) {
    msg = 'AVANZADA BAJO ATAQUE · NO SE PUEDE REARMAR';
    color = C.red;
  } else if (rearming) {
    msg = `REARMANDO${canSwap() ? ` · ${keyLabel('swap')} CAMBIA DE AERONAVE` : ''}`;
    color = C.grn;
  } else if (atBase && canSwap()) {
    msg = `EN BASE · ${keyLabel('swap')} CAMBIA DE AERONAVE`;
    color = C.grn;
  } else if (GROUND && AIRCRAFT === 'm2' && !gunSel && sel.id === 'tow' && Math.abs(S.speed) > 0.5) {
    msg = 'TOW · DETENTE PARA LANZAR';
    color = C.yel;
  } else if (PLANE && !S.onGround && gear.down && !onApproach() && !isTouch()) {
    msg = `TREN ABAJO · ${keyLabel('gear')} SUBE EL TREN`;
    color = C.yel;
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
  if (document.body.classList.contains('touch')) {
    // (isTouch, de menus.js, aún no existe cuando esto se ejecuta al cargar)
    // móvil: sin panel (línea de datos, drawMobileHud); los mandos bajan hasta justo encima de ella
    for (const [k, v] of [
      ['--panelH', '40px'], // por encima de la línea de datos
      ['--panelR', '16px'],
      ['--panelL', '18px'],
    ])
      document.body.style.setProperty(k, v);
    return;
  }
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

// ---- móvil: solo una línea de datos ----
// → spec.md §15.3 Pantalla táctil
// En pantallas táctiles no hay panel: abajo y centrada, una línea con la velocidad, la altura, el
// combustible (con la autonomía) y la integridad (ámbar y rojo como en el panel); tocarla abre la ventana del mapa. El arma
// elegida y su munición van rotuladas en el botón FUEGO.
const mhudEl = $('mhud'),
  fireBtn = document.querySelector('#touch .fire');
let mhudLast = '';
// nombre corto del arma elegida (botón FUEGO y ventana del mapa)
const weaponShort = () => (safeSel ? tr('SIN ARMA') : gunSel ? tr('CAÑÓN') : tr(ROCKETS[rocketSel].name.split(' ')[0]));
function drawMobileHud(alt, speed) {
  const fuel = Math.ceil(Math.max(0, S.fuel) * 100),
    integ = Math.max(0, Math.round(S.armor)),
    fc = S.fuel < FUEL_CRIT ? 'red' : S.fuel < FUEL_LOW ? 'amb' : '',
    ic = integ <= 30 ? 'red' : integ <= 60 ? 'amb' : '';
  const html =
    `<span>${speed | 0}<small>km/h</small></span><span>${alt | 0}<small>m</small></span>` +
    `<span class="${fc}"><small>${tr('COMB')}</small>${fuel}%<small>${fuelTimeText()}</small></span><span class="${ic}"><small>INT</small>${integ}%</span>`;
  if (html !== mhudLast) mhudEl.innerHTML = mhudLast = html;
  const w = safeSel ? weaponShort() : `${weaponShort()} ${Math.floor(ammo[gunSel ? 'gun' : ROCKETS[rocketSel].id])}`;
  if (fireBtn.dataset.wpn !== w) fireBtn.dataset.wpn = w;
}

// el panel se redibuja a unos 30 fps (los avisos, en cada fotograma): sus lienzos 2D no necesitan más
// → spec.md §18 Rendimiento
let panelLast = 0;
function drawPanel(alt, speed, hdg) {
  drawToast();
  const now = performance.now();
  if (now - panelLast < 30) return;
  panelLast = now;
  if (isTouch()) return drawMobileHud(alt, speed);
  drawWeaponMap();
  drawTgp();
  drawRwr();
  drawRadar();
  drawInstruments(alt, speed, hdg);
  drawMinimap();
}
