// APACHE · A-10 — Cuadro de mandos: esquema de daños, disposición del armamento y cámara del blanco
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ESQUEMA DE LA AERONAVE
// → spec.md §5.4 Daños y derribo
// Vista en planta de cada aeronave en coordenadas de su modelo (x a la derecha, z hacia atrás; el morro
// hacia −z): zonas que reciben daño y estaciones de armas. La usa el esquema del armamento, que
// muestra a la vez las armas y el daño de cada zona.
const sqr = (x0, z0, x1, z1) => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
const mirrorX = pts => pts.map(([x, z]) => [-x, z]);
const oval = (cx, cz, rx, rz, n = 16) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz];
  });
// zonas en orden de dibujo (lo de abajo primero); w: peso de un impacto sin dirección conocida
const SCHEMES = {
  a10: {
    zones: [
      {
        id: 'wl',
        name: 'ALA IZQ.',
        w: 3,
        polys: [
          mirrorX([
            [0.7, -1.4],
            [6.2, -0.85],
            [6.2, 0.3],
            [0.7, 0.65],
          ]),
        ],
      },
      {
        id: 'wr',
        name: 'ALA DCHA.',
        w: 3,
        polys: [
          [
            [0.7, -1.4],
            [6.2, -0.85],
            [6.2, 0.3],
            [0.7, 0.65],
          ],
        ],
      },
      {
        id: 'tail',
        name: 'COLA',
        w: 1.5,
        polys: [sqr(-2.45, 4.5, 2.45, 5.6), sqr(-2.45, 4.4, -2.15, 5.8), sqr(2.15, 4.4, 2.45, 5.8)],
      },
      {
        id: 'fus',
        name: 'FUSELAJE',
        w: 3,
        polys: [
          [
            [-0.75, -1.8],
            [0.75, -1.8],
            [0.75, 3.0],
            [0.35, 5.4],
            [-0.35, 5.4],
            [-0.75, 3.0],
          ],
        ],
      },
      {
        id: 'nose',
        name: 'CABINA',
        w: 1.5,
        polys: [
          [
            [-0.4, -5.0],
            [0.4, -5.0],
            [0.75, -4.2],
            [0.75, -1.8],
            [-0.75, -1.8],
            [-0.75, -4.2],
          ],
        ],
      },
      { id: 'el', name: 'MOTOR IZQ.', w: 1.5, polys: [oval(-1.2, 2.45, 0.56, 1.35)] },
      { id: 'er', name: 'MOTOR DCHO.', w: 1.5, polys: [oval(1.2, 2.45, 0.56, 1.35)] },
    ],
    stations: {
      gun: [[0, -5.3]],
      hydra: [
        [-4.6, -0.3],
        [4.6, -0.3],
      ],
      hellfire: [
        [-3.6, -0.3],
        [3.6, -0.3],
      ],
      bomb: [
        [-2.6, -0.3],
        [2.6, -0.3],
      ],
      flare: [
        [-0.5, 4.7],
        [0.5, 4.7],
      ],
    },
  },
  f14: {
    zones: [
      {
        id: 'wl',
        name: 'ALA IZQ.',
        w: 3,
        polys: [
          mirrorX([
            [1.9, -0.6],
            [7.4, 2.6],
            [7.5, 3.2],
            [1.9, 1.5],
          ]),
        ],
      },
      {
        id: 'wr',
        name: 'ALA DCHA.',
        w: 3,
        polys: [
          [
            [1.9, -0.6],
            [7.4, 2.6],
            [7.5, 3.2],
            [1.9, 1.5],
          ],
        ],
      },
      {
        id: 'tail',
        name: 'COLA',
        w: 1.5,
        polys: [
          [
            [1.6, 3.4],
            [4.3, 5.7],
            [4.3, 6.3],
            [1.6, 5.9],
          ],
          mirrorX([
            [1.6, 3.4],
            [4.3, 5.7],
            [4.3, 6.3],
            [1.6, 5.9],
          ]),
        ],
      },
      {
        id: 'fus',
        name: 'FUSELAJE',
        w: 3,
        polys: [
          [
            [-0.6, -3.2],
            [-2.0, -0.9],
            [-2.0, 4.4],
            [2.0, 4.4],
            [2.0, -0.9],
            [0.6, -3.2],
          ],
        ],
      },
      {
        id: 'nose',
        name: 'CABINA',
        w: 1.5,
        polys: [
          [
            [0, -7.9],
            [0.42, -6.2],
            [0.62, -2.4],
            [-0.62, -2.4],
            [-0.42, -6.2],
          ],
        ],
      },
      {
        id: 'el',
        name: 'MOTOR IZQ.',
        w: 1.5,
        polys: [
          mirrorX([
            [0.82, -2.42],
            [1.78, -2.42],
            [1.8, 4.6],
            [1.68, 5.45],
            [0.92, 5.45],
            [0.8, 4.6],
          ]),
        ],
      },
      {
        id: 'er',
        name: 'MOTOR DCHO.',
        w: 1.5,
        polys: [
          [
            [0.82, -2.42],
            [1.78, -2.42],
            [1.8, 4.6],
            [1.68, 5.45],
            [0.92, 5.45],
            [0.8, 4.6],
          ],
        ],
      },
    ],
    stations: {
      gun: [[-0.5, -5.0]],
      aim9: [
        [-2.2, -0.3],
        [2.2, -0.3],
      ],
      aim7: [
        [-0.45, -1.5],
        [0.45, -1.5],
      ],
      aim54: [
        [-0.45, 1.0],
        [0.45, 1.0],
      ],
      flare: [
        [-0.7, 4.9],
        [0.7, 4.9],
      ],
    },
  },
  apache: {
    zones: [
      { id: 'rotor', name: 'ROTOR', w: 1.5, ring: [0, 0.1, 4.7] },
      { id: 'wl', name: 'ALA IZQ.', w: 1.2, polys: [sqr(-2.05, -0.06, -0.45, 0.56)] },
      { id: 'wr', name: 'ALA DCHA.', w: 1.2, polys: [sqr(0.45, -0.06, 2.05, 0.56)] },
      {
        id: 'tail',
        name: 'COLA',
        w: 2,
        polys: [
          [
            [-0.38, 2.4],
            [0.38, 2.4],
            [0.2, 7.7],
            [-0.2, 7.7],
          ],
          sqr(-1.0, 6.6, 1.0, 7.1),
          sqr(-0.8, 7.25, -0.62, 8.2),
        ],
      },
      {
        id: 'fus',
        name: 'FUSELAJE',
        w: 2.5,
        polys: [
          [
            [-0.5, -1.6],
            [0.5, -1.6],
            [0.55, 2.4],
            [-0.55, 2.4],
          ],
        ],
      },
      {
        id: 'nose',
        name: 'CABINA',
        w: 1.5,
        polys: [
          [
            [-0.25, -3.95],
            [0.25, -3.95],
            [0.48, -3.0],
            [0.5, -1.6],
            [-0.5, -1.6],
            [-0.48, -3.0],
          ],
        ],
      },
      { id: 'el', name: 'MOTOR IZQ.', w: 1.2, polys: [oval(-0.8, 0.9, 0.34, 0.9)] },
      { id: 'er', name: 'MOTOR DCHO.', w: 1.2, polys: [oval(0.8, 0.9, 0.34, 0.9)] },
    ],
    stations: {
      gun: [[0, -3.7]],
      hydra: [
        [-1.6, 0.3],
        [1.6, 0.3],
      ],
      hellfire: [
        [-1.05, 0.2],
        [1.05, 0.2],
      ],
      cluster: [
        [-2.0, 0.25],
        [2.0, 0.25],
      ],
      flare: [
        [-0.32, 3.0],
        [0.32, 3.0],
      ],
    },
  },
};
// blindados: vistos desde arriba, el casco con las dos cadenas, la torreta, el conductor delante y el motor
// detrás (el M2, con el TOW al costado izquierdo de la torreta)
function armorScheme(len, wid, tz, tr, m2) {
  const hl = len / 2,
    hw = wid / 2;
  return {
    zones: [
      { id: 'tl', name: 'CADENA IZQ.', w: 1.5, polys: [sqr(-hw, -hl, -hw + 0.5, hl)] },
      { id: 'tr', name: 'CADENA DCHA.', w: 1.5, polys: [sqr(hw - 0.5, -hl, hw, hl)] },
      { id: 'fus', name: 'CASCO', w: 3, polys: [sqr(-hw + 0.5, -hl + 0.9, hw - 0.5, hl - 1.2)] },
      { id: 'nose', name: 'CONDUCTOR', w: 1, polys: [sqr(-hw + 0.5, -hl, hw - 0.5, -hl + 0.9)] },
      { id: 'eng', name: 'MOTOR', w: 1.5, polys: [sqr(-hw + 0.5, hl - 1.2, hw - 0.5, hl)] },
      { id: 'tur', name: 'TORRETA', w: 2, polys: [oval(m2 ? 0.2 : 0, tz, tr, tr * (m2 ? 0.9 : 1.15))] },
    ],
    stations: m2
      ? {
          gun: [[0.25, tz - 2.6]],
          ap25: [[0.25, tz - 2.1]],
          tow: [[-0.8, tz]],
          coax: [[0.45, tz - 1.2]],
          flare: [
            [-0.4, tz - 0.8],
            [0.8, tz - 0.8],
          ],
        }
      : {
          gun: [[0.2, tz - 1.9]],
          apfsds: [[0, tz - 3.6]],
          heat: [[0, tz - 2.8]],
          m2hb: [[0.6, tz - 0.2]],
          flare: [
            [-1.0, tz - 0.9],
            [1.0, tz - 0.9],
          ],
        },
  };
}
SCHEMES.m1a1 = armorScheme(5.4, 2.5, 0.3, 1.15, false);
SCHEMES.m2 = armorScheme(4.6, 2.4, -0.1, 0.85, true);
// límites del esquema y centro de cada zona (de todos: se cambia de vehículo en plena partida)
for (const sch of Object.values(SCHEMES)) {
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const z of sch.zones) {
    const pts = z.ring ? oval(...z.ring, z.ring[2]) : z.polys.flat();
    z.c = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    for (const [x, zz] of pts)
      ((x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, zz)), (z1 = Math.max(z1, zz)));
  }
  Object.assign(sch, { x0, x1, z0, z1, span: x1 - x0, len: z1 - z0 });
}
// encaja el esquema en una caja (x, y, w, h): escala y función modelo → lienzo
function fitScheme(x, y, w, h) {
  const k = Math.min(w / SCHEME.span, h / SCHEME.len),
    ox = x + w / 2 - ((SCHEME.x0 + SCHEME.x1) / 2) * k,
    oy = y + h / 2 - ((SCHEME.z0 + SCHEME.z1) / 2) * k;
  return { k, at: (px, pz) => [ox + px * k, oy + pz * k] };
}
function zonePath(ctx, z, f) {
  ctx.beginPath();
  if (z.ring) {
    const [cx, cy] = f.at(z.ring[0], z.ring[1]);
    ctx.arc(cx, cy, z.ring[2] * f.k, 0, Math.PI * 2);
    return;
  }
  for (const poly of z.polys) {
    poly.forEach(([px, pz], i) => ctx[i ? 'lineTo' : 'moveTo'](...f.at(px, pz)));
    ctx.closePath();
  }
}

// ---- Daños por zonas ----
// → spec.md §5.4 Daños y derribo
// Cada impacto daña la zona de la aeronave por la que entra (según de dónde viene la bala o el misil,
// con algo de dispersión; sin dirección, una al azar según su tamaño). La integridad es el blindaje.
// Una zona destruida pasa el daño sobrante al fuselaje. Al reparar, todas mejoran a la vez.
const ZONE_HP = 35;
// el esquema del vehículo que llevas y el daño de cada zona (al cambiar, resetDamage lo pone según su blindaje)
let SCHEME;
const zoneDmg = {},
  zoneHit = {};
onVehicle(() => {
  SCHEME = SCHEMES[AIRCRAFT] ?? SCHEMES.apache;
  for (const id of Object.keys(zoneDmg)) (delete zoneDmg[id], delete zoneHit[id]);
  for (const z of SCHEME.zones) zoneDmg[z.id] = zoneHit[z.id] = 0;
});
function damageZone(dmg, from, keep) {
  let zone = null;
  const L = SCHEME.len / 2;
  const ring = SCHEME.zones.find(z => z.ring); // el rotor del Apache, por encima de todo
  if (from && ring && Math.random() < 0.18) zone = ring;
  else if (from) {
    // del mundo al modelo (sin cabeceo ni alabeo): el morro mira hacia −z
    const dx = from.x - S.pos.x,
      dz = from.z - S.pos.z,
      c = Math.cos(S.yaw),
      s = Math.sin(S.yaw);
    let lx = dx * c - dz * s,
      lz = dx * s + dz * c;
    const n = Math.hypot(lx, lz) || 1;
    lx = (lx / n) * L * 0.8 + rv(L * 0.7);
    lz = (lz / n) * L * 0.8 + rv(L * 0.7);
    let best = Infinity;
    for (const z of SCHEME.zones) {
      const d = Math.hypot(z.c[0] - lx, z.c[1] - lz) / Math.sqrt(z.w);
      if (d < best) ((best = d), (zone = z));
    }
  } else {
    let r = Math.random() * SCHEME.zones.reduce((a, z) => a + z.w, 0);
    zone = SCHEME.zones.find(z => (r -= z.w) <= 0) ?? SCHEME.zones[0];
  }
  zoneHit[zone.id] = 1;
  if (!keep) return;
  const k = dmg / ZONE_HP,
    room = 1 - zoneDmg[zone.id];
  zoneDmg[zone.id] = Math.min(1, zoneDmg[zone.id] + k);
  if (k > room && zone.id !== 'fus') zoneDmg.fus = Math.min(1, zoneDmg.fus + (k - room) * 0.6);
}
// reparación en la base: amount es el blindaje recuperado en este paso (ya sumado a S.armor)
function repairDamage(amount) {
  const f = Math.min(1, amount / Math.max(1e-6, 100 - S.armor + amount));
  for (const id in zoneDmg) zoneDmg[id] *= 1 - f;
}
// al reaparecer o al cambiar de aeronave: el daño repartido según el blindaje que trae
function resetDamage() {
  const d = Math.max(0, 100 - S.armor) / 100;
  for (const id in zoneDmg) ((zoneDmg[id] = d * 0.6), (zoneHit[id] = 0));
}
// color de una zona: verde → amarillo → rojo según el daño
const zoneColor = d => (d >= 1 ? '#ff3b30' : `hsl(${Math.round(110 * (1 - d))}, 85%, ${55 - d * 8}%)`);

// daño por zonas sobre la silueta del esquema del armamento (f: fitScheme)
// → spec.md §13.1 Panel inferior
function drawDamageZones(ctx, f) {
  const blink = Math.sin(performance.now() / 110) > 0;
  if (S.armor >= 100) for (const id in zoneDmg) zoneDmg[id] = 0;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const z of SCHEME.zones) {
    const d = zoneDmg[z.id],
      hit = (zoneHit[z.id] = Math.max(0, zoneHit[z.id] - 1 / 15)), // destello al recibir (~0,5 s: el panel va a 30 fps)
      col = hit > 0 && blink ? '#ffffff' : zoneColor(d);
    zonePath(ctx, z, f);
    if (z.ring) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = col;
      ctx.globalAlpha = d >= 1 && !blink ? 0.3 : 0.8;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = d >= 1 && !blink ? 0.12 : 0.3 + d * 0.25;
    ctx.fillStyle = col;
    ctx.fill('evenodd');
    ctx.globalAlpha = d >= 1 && !blink ? 0.4 : 0.9;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}
// integridad (el blindaje, en %) bajo la silueta, parpadeando por debajo del 30 %
function drawIntegrity(ctx, cx, y) {
  const integ = Math.max(0, Math.round(S.armor)),
    col = integ > 60 ? C.grn : integ > 30 ? C.yel : C.red,
    blink = Math.sin(performance.now() / 110) > 0;
  ctx.textBaseline = 'middle';
  ctx.font = '8px ui-monospace, monospace';
  const label = `${tr('INTEGRIDAD')} `,
    num = `${integ}%`,
    lw = ctx.measureText(label).width;
  ctx.font = 'bold 10px ui-monospace, monospace';
  const x0 = cx - (lw + ctx.measureText(num).width) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = integ > 30 || blink ? col : 'rgba(0,0,0,.45)';
  ctx.fillText(num, x0 + lw, y);
  ctx.font = '8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(label, x0, y);
}

// ================================================================ DISPOSICIÓN DEL ARMAMENTO
// → spec.md §13.1 Panel inferior
// Esquema en planta con cada arma en su sitio de la aeronave (cañón en el morro, soportes bajo las
// alas, bengalas en la cola), sobre la silueta coloreada por el daño de cada zona y con la integridad
// debajo; a los lados, la ficha de cada arma: tecla, nombre, cantidad y barra, unida con una
// línea a su estación. Las mismas teclas (1 cañón, 2 3 4, X; 0 ninguna); tocar una ficha o una estación la elige.
const WM = hiDPI($('wpnMap'));
const gunName = () =>
  F14 ? 'M61' : PLANE ? 'GAU-8' : AIRCRAFT === 'm1a1' ? 'M240' : AIRCRAFT === 'm2' ? 'M242' : 'M230';
// fichas: lado (−1 izquierda, 1 derecha) y fila
const wmEntries = () => [
  { id: 'gun', key: 'gun', act: 'Digit1', name: gunName(), side: -1, y: 3 },
  { id: ROCKETS[0].id, key: 'w1', act: 'Digit2', name: ROCKETS[0].name.split(' ')[0], side: -1, y: 35 },
  { id: 'flare', key: 'flares', act: 'KeyX', name: GROUND ? 'HUMO' : 'BENGALAS', side: -1, y: 67 },
  { id: ROCKETS[1].id, key: 'w2', act: 'Digit3', name: ROCKETS[1].name.split(' ')[0], side: 1, y: 19 },
  { id: ROCKETS[2].id, key: 'w3', act: 'Digit4', name: ROCKETS[2].name.split(' ')[0], side: 1, y: 51 },
];
const WM_BOX = { w: 92, h: 27 },
  WM_SIL = { x: WM_BOX.w + 6, w: WM.w - 2 * (WM_BOX.w + 6) };
let WM_ENTRIES, wmFit;
onVehicle(() => {
  WM_ENTRIES = wmEntries();
  wmFit = fitScheme(WM_SIL.x, 2, WM_SIL.w, WM.h - 16); // abajo, la integridad
});
// tamaño de cada arma en el esquema (unidades del modelo): largo y ancho
const STATION_SIZE = {
  gun: [1.1, 0.2],
  hydra: [1.3, 0.5],
  hellfire: [1.4, 0.3],
  bomb: [1.2, 0.42],
  cluster: [1.0, 0.36],
  aim9: [1.5, 0.2],
  aim7: [1.5, 0.24],
  aim54: [1.9, 0.3],
  flare: [0.4, 0.4],
  apfsds: [1.3, 0.16],
  heat: [0.9, 0.2],
  m2hb: [0.7, 0.14],
  ap25: [1.0, 0.14],
  tow: [1.3, 0.34],
  coax: [0.6, 0.1],
};
function entryState(e) {
  const sel = safeSel ? null : gunSel ? 'gun' : ROCKETS[rocketSel].id,
    left = Math.floor(ammo[e.id]);
  return {
    sel: e.id === sel,
    lock: e.id === sel && (e.id === 'hellfire' || e.id === 'tow' || e.id.startsWith('aim')) && !!lockTarget,
    empty: left <= 0,
    firing: e.id === 'flare' ? flareCd > 0.2 : e.id === sel && held('Space') && left > 0,
    left,
  };
}
function drawWeaponMap() {
  const { ctx, w, h } = WM;
  ctx.clearRect(0, 0, w, h);
  // silueta de la aeronave con el daño de cada zona, y la integridad debajo
  drawDamageZones(ctx, wmFit);
  drawIntegrity(ctx, WM_SIL.x + WM_SIL.w / 2, h - 6);
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 160);
  for (const e of WM_ENTRIES) {
    const st = entryState(e),
      col = st.lock ? C.red : st.sel ? C.yel : rearming ? C.grn : C.txt,
      pts = SCHEME.stations[e.id] ?? [];
    // las armas en sus estaciones
    const [L, W] = STATION_SIZE[e.id] ?? [1, 0.3];
    for (const [px, pz] of pts) {
      const [sx, sy] = wmFit.at(px, pz),
        lw = Math.max(3, W * wmFit.k),
        lh = Math.max(5, L * wmFit.k);
      ctx.globalAlpha = st.empty ? 0.3 : st.sel ? pulse : 0.85;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(sx - lw / 2, sy - lh / 2, lw, lh, Math.min(lw, lh) / 2);
      if (st.empty) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(0,0,0,.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // ficha a un lado, con la línea a la estación de ese lado
    const bx = e.side < 0 ? 0 : w - WM_BOX.w,
      by = e.y;
    e.box = [bx, by, WM_BOX.w, WM_BOX.h];
    const tgt = pts.length ? pts.reduce((a, p) => (p[0] * e.side > a[0] * e.side ? p : a)) : null;
    if (tgt) {
      const [sx, sy] = wmFit.at(...tgt),
        ex = e.side < 0 ? bx + WM_BOX.w : bx,
        ey = by + WM_BOX.h / 2,
        kx = ex - e.side * 6;
      ctx.strokeStyle = st.sel ? col : 'rgba(233,228,207,.3)';
      ctx.lineWidth = st.sel ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(kx, ey);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 1.6, 0, 7);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
    }
    ctx.globalAlpha = st.empty ? 0.4 : 1;
    ctx.fillStyle = st.firing
      ? 'rgba(255,230,150,.28)'
      : st.lock
        ? 'rgba(255,90,74,.2)'
        : st.sel
          ? 'rgba(255,215,106,.14)'
          : 'rgba(0,0,0,.28)';
    ctx.strokeStyle = st.lock ? C.red : st.sel ? C.yel : rearming ? C.grn : 'rgba(255,255,255,.16)';
    ctx.lineWidth = st.sel || st.lock ? 1.5 : 1;
    ctx.beginPath();
    ctx.roundRect(bx + 0.5, by + 0.5, WM_BOX.w - 1, WM_BOX.h - 1, 5);
    ctx.fill();
    ctx.stroke();
    // tecla, nombre, cantidad y barra de munición
    const k = keyLabel(e.key).slice(0, 3);
    ctx.font = 'bold 9px ui-monospace, monospace';
    const kw = Math.max(11, ctx.measureText(k).width + 5);
    ctx.fillStyle = st.sel || st.lock ? col : 'rgba(255,255,255,.14)';
    ctx.fillRect(bx + 4, by + 4, kw, 11);
    ctx.fillStyle = st.sel || st.lock ? '#0b0f0a' : C.txt;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k, bx + 4 + kw / 2, by + 10);
    ctx.textAlign = 'left';
    ctx.fillStyle = col;
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.fillText(tr(e.name).slice(0, 10), bx + kw + 8, by + 10);
    ctx.textAlign = 'right';
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillText(st.left, bx + WM_BOX.w - 5, by + 20);
    const barW = WM_BOX.w - 40;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(bx + 5, by + 19, barW, 3);
    ctx.fillStyle = col;
    ctx.fillRect(bx + 5, by + 19, barW * Math.max(0, ammo[e.id] / AMMO_MAX[e.id]), 3);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
}
// tocar una ficha o su estación elige el arma; la de bengalas las lanza
$('wpnMap').addEventListener('pointerdown', ev => {
  ev.preventDefault();
  unlockAudio();
  if (paused) return;
  const r = ev.currentTarget.getBoundingClientRect(),
    x = ((ev.clientX - r.left) * WM.w) / r.width,
    y = ((ev.clientY - r.top) * WM.h) / r.height;
  let pick = WM_ENTRIES.find(
    e => e.box && x >= e.box[0] && x <= e.box[0] + e.box[2] && y >= e.box[1] && y <= e.box[1] + e.box[3],
  );
  if (!pick) {
    let best = 14;
    for (const e of WM_ENTRIES)
      for (const p of SCHEME.stations[e.id] ?? []) {
        const [sx, sy] = wmFit.at(...p),
          d = Math.hypot(sx - x, sy - y);
        if (d < best) ((best = d), (pick = e));
      }
  }
  if (pick) act(pick.act);
});

// ================================================================ CÁMARA DEL BLANCO
// → spec.md §13.1 Panel inferior
// Una cámara de designación (como un pod de puntería) enfoca el blanco del radar: el fijado por el
// guiado o, si no hay, el más cercano y centrado por delante (el F-14 solo ve blancos
// aéreos). Se dibuja con la misma escena en un hueco del panel (renderTgp, tras el
// fotograma), con zoom según la distancia, y encima la simbología: modo (TV, IR o NVG) y aumento,
// TRK o LOCK, coordenadas, tipo, distancia y rumbo, velocidad y rumbo de marcha, y altura.
const tgpEl = $('tgp'),
  TG = hiDPI($('tgpHud')),
  tgpCam = new THREE.PerspectiveCamera(20, TG.w / TG.h, 1, 3000);
let TGP_RANGE;
onVehicle(() => (TGP_RANGE = F14 ? 2600 : PLANE ? 1600 : GROUND ? 1400 : 1000));
const tgp = { t: null, pickT: 0, acqT: 0, look: new THREE.Vector3(), pt: new THREE.Vector3(), fov: 30 };
const tgpTrack = { pos: new THREE.Vector3(), time: 0, spd: 0, crs: 0 };
const TGP_COL = '#cfeec0';
const tgpSees = t => t.alive && t.group.visible !== false && t.kind !== 'rehén' && (!F14 || t.air);
function tgpPick() {
  if (lockTarget?.alive) return lockTarget;
  let best = null,
    bs = Infinity;
  for (const t of targets) {
    if (!tgpSees(t) || !canSee(t)) continue; // (ni tras una loma, lo duro o el bosque)
    const p = t.group.position,
      dx = p.x - S.pos.x,
      dz = p.z - S.pos.z,
      d = Math.hypot(dx, dz, p.y - S.pos.y);
    if (d > TGP_RANGE) continue;
    const ang = angleDiff(Math.atan2(-dx, -dz), GROUND ? S.tyaw : S.yaw); // blindados: hacia la torreta
    if (ang > 1.25) continue;
    let sc = d * (1 + ang * 1.5);
    if (t.kind === 'soldado') sc *= 1.8;
    if (t === tgp.t) sc *= 0.7; // no saltar de un blanco a otro sin motivo
    if (t === desigT) sc *= 0.5; // el objetivo designado (Tab o N en el mapa: mapwin.js), antes
    if (sc < bs) ((bs = sc), (best = t));
  }
  return best;
}
function tgpText(ctx, text, x, y, color, align = 'left') {
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.8)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
// simbología y estado de la cámara (una vez por fotograma, desde drawPanel)
let tgpLast = performance.now();
function drawTgp() {
  const { ctx, w, h } = TG,
    dt = Math.min(0.1, (performance.now() - tgpLast) / 1000);
  tgpLast = performance.now();
  ctx.clearRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  if (
    (tgp.pickT -= dt) <= 0 ||
    (lockTarget && lockTarget !== tgp.t) ||
    (tgp.t && (!tgp.t.alive || S.dead || (tgp.t !== lockTarget && !canSee(tgp.t))))
  ) {
    tgp.pickT = 0.25;
    const t = S.dead ? null : tgpPick();
    if (t !== tgp.t) {
      tgp.t = t;
      tgp.acqT = t ? 0.6 : 0;
      if (t) {
        tgpTrack.pos.copy(t.group.position);
        tgpTrack.time = performance.now();
        tgpTrack.spd = 0;
      }
    }
  }
  const t = tgp.t;
  if (!t) {
    // sin blanco: imagen apagada con ruido y la retícula atenuada
    ctx.fillStyle = '#0a0f0b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(207,238,192,.08)';
    for (let i = 0; i < 70; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1);
    crosshair(ctx, w, h, 'rgba(207,238,192,.25)');
    ctx.font = 'bold 10px ui-monospace, monospace';
    tgpText(ctx, S.dead ? tr('SIN SEÑAL') : tr('SIN BLANCO'), w / 2, h / 2 + 22, 'rgba(207,238,192,.6)', 'center');
    ctx.font = '9px ui-monospace, monospace';
    tgpText(ctx, `RADAR ${fmtDist(TGP_RANGE)}`, 5, 8, 'rgba(207,238,192,.45)');
    return;
  }
  // seguimiento: punto de mira, velocidad y rumbo de marcha del blanco
  tgp.pt.copy(targetCenter(t));
  const now = performance.now(),
    gp = t.group.position,
    el = (now - tgpTrack.time) / 1000;
  if (el > 0.2) {
    const dx = gp.x - tgpTrack.pos.x,
      dz = gp.z - tgpTrack.pos.z,
      v = Math.hypot(dx, dz, gp.y - tgpTrack.pos.y) / el;
    tgpTrack.spd = tgpTrack.spd ? tgpTrack.spd * 0.5 + v * 0.5 : v;
    if (Math.hypot(dx, dz) > 0.05) tgpTrack.crs = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    tgpTrack.pos.copy(gp);
    tgpTrack.time = now;
  }
  const dist = S.pos.distanceTo(tgp.pt),
    size = t.air ? 16 : Math.max(2.5, (t.r ?? 2) * 2.2),
    want = THREE.MathUtils.clamp((2 * Math.atan((size * 0.8) / Math.max(dist, 1)) * 180) / Math.PI, 0.4, 40);
  // la cámara gira y amplía hacia el blanco con suavidad (al cambiar de blanco se ve el barrido)
  if (tgp.acqT === 0.6) tgp.look.copy(S.pos).addScaledVector(fwd, 60);
  tgp.acqT = Math.max(0, tgp.acqT - dt);
  tgp.look.x = THREE.MathUtils.damp(tgp.look.x, tgp.pt.x, 7, dt);
  tgp.look.y = THREE.MathUtils.damp(tgp.look.y, tgp.pt.y, 7, dt);
  tgp.look.z = THREE.MathUtils.damp(tgp.look.z, tgp.pt.z, 7, dt);
  tgp.fov = THREE.MathUtils.damp(tgp.fov, want, 3, dt);

  // retícula, recuadro del blanco y textos
  const locked = t === lockTarget,
    col = locked ? '#ff5a4a' : TGP_COL;
  ctx.fillStyle = 'rgba(0,0,0,.08)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1); // líneas de barrido
  crosshair(ctx, w, h, 'rgba(207,238,192,.7)');
  const half = Math.min(h * 0.45, ((size / 2 / (dist * Math.tan((tgp.fov * Math.PI) / 360))) * h) / 2),
    bh = Math.max(8, half),
    c = 5;
  if (tgp.acqT <= 0 || Math.sin(now / 60) > 0) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const x = w / 2 + sx * bh,
        y = h / 2 + sy * bh;
      ctx.moveTo(x, y - sy * c);
      ctx.lineTo(x, y);
      ctx.lineTo(x - sx * c, y);
    }
    ctx.stroke();
  }
  const mode = flir.mode ? 'IR' : flir.nvg ? 'NVG' : 'TV',
    // (coordenadas de cuatro cifras, como en una cuadrícula militar: se repiten cada 10 km)
    E = Math.round(THREE.MathUtils.euclideanModulo(gp.x + 5000, 10000)),
    N = Math.round(THREE.MathUtils.euclideanModulo(5000 - gp.z, 10000)),
    dx = gp.x - S.pos.x,
    dz = gp.z - S.pos.z,
    brg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360),
    alt = Math.max(0, Math.round(gp.y - groundHeightAt(gp.x, gp.z, 0))),
    kmh = Math.round(tgpTrack.spd * KMH); // a la misma escala que el velocímetro (flight.js)
  ctx.font = 'bold 9px ui-monospace, monospace';
  tgpText(ctx, `${mode} ×${Math.max(1, Math.round(30 / tgp.fov))}`, 5, 8, TGP_COL);
  tgpText(ctx, tgp.acqT > 0 ? tr('ADQUIRIENDO') : locked ? 'LOCK' : 'TRK', w - 5, 8, col, 'right');
  ctx.font = '8px ui-monospace, monospace';
  tgpText(
    ctx,
    `E${String(E).padStart(4, '0')} N${String(N).padStart(4, '0')}`,
    w / 2,
    8,
    'rgba(207,238,192,.75)',
    'center',
  );
  // banda de datos abajo
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(0, h - 23, w, 23);
  ctx.font = 'bold 9px ui-monospace, monospace';
  tgpText(ctx, tr(t.kind.toUpperCase()).slice(0, 12), 5, h - 16, col);
  tgpText(ctx, `${fmtDist(dist)} ${String(brg).padStart(3, '0')}°`, w - 5, h - 16, TGP_COL, 'right');
  tgpText(
    ctx,
    `${kmh} km/h${kmh > 3 ? ` ${String(Math.round(tgpTrack.crs)).padStart(3, '0')}°` : ''}`,
    5,
    h - 6,
    TGP_COL,
  );
  tgpText(ctx, `ALT ${alt} m`, w - 5, h - 6, TGP_COL, 'right');
  drawRangeCue(ctx, w, h, t, dist); // alcance del arma elegida (sensors.js)
}
function crosshair(ctx, w, h, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const cx = w / 2,
    cy = h / 2,
    g = 7;
  ctx.moveTo(cx - 28, cy);
  ctx.lineTo(cx - g, cy);
  ctx.moveTo(cx + g, cy);
  ctx.lineTo(cx + 28, cy);
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx, cy - g);
  ctx.moveTo(cx, cy + g);
  ctx.lineTo(cx, cy + 22);
  ctx.stroke();
}
// la imagen de la cámara: la escena desde la aeronave hacia el blanco, en el hueco del panel
// Rendimiento: la escena se dibuja en una textura pequeña (TGP_RT) solo unas veces por segundo
// (TGP_HZ según la calidad) y cada fotograma solo se copia al hueco con un rectángulo, que no cuesta
// casi nada. La posición del hueco en pantalla se guarda y se refresca cada medio segundo.
const _tgpFog = { near: 0, far: 0 };
const TGP_HZ = [8, 15, 24], // BAJA, MEDIA, ALTA
  tgpRT = new THREE.WebGLRenderTarget(TG.w, TG.h),
  tgpBlit = new THREE.Scene(),
  tgpBlitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
tgpBlit.add(
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: tgpRT.texture, depthTest: false, depthWrite: false }),
  ),
);
const tgpRender = { last: 0, t: null, rect: null, rectT: 0 };
addEventListener('resize', () => (tgpRender.rectT = 0));
function renderTgp() {
  if (!tgp.t || S.dead || mapOpen || document.body.classList.contains('at-title')) return;
  const now = performance.now();
  if (now >= tgpRender.rectT) {
    tgpRender.rect = tgpEl.getBoundingClientRect();
    tgpRender.rectT = now + 500;
  }
  const r = tgpRender.rect;
  if (r.width < 4 || r.height < 4) return;
  // 1) la escena en la textura, a su ritmo (en seguida si el blanco es nuevo)
  if (now - tgpRender.last >= 1000 / TGP_HZ[settings.quality] || tgpRender.t !== tgp.t) {
    tgpRender.last = now;
    tgpRender.t = tgp.t;
    tgpCam.position.set(S.pos.x, S.pos.y - 1.2, S.pos.z).addScaledVector(fwd, 2);
    // nunca bajo el suelo: posado (el Apache, a 1,1 m del suelo) quedaba enterrada y no se veía el blanco
    tgpCam.position.y = Math.max(tgpCam.position.y, terrainH(tgpCam.position.x, tgpCam.position.z) + 1.5);
    const dist = tgpCam.position.distanceTo(tgp.look);
    tgpCam.fov = tgp.fov;
    tgpCam.aspect = TG.w / TG.h;
    tgpCam.near = THREE.MathUtils.clamp(dist * 0.05, 0.5, 8);
    tgpCam.far = dist + 900;
    tgpCam.updateProjectionMatrix();
    tgpCam.lookAt(tgp.look);
    // el sensor ve más lejos que la niebla: se aparta lo que dista el blanco
    const fog = scene.fog;
    if (fog) {
      _tgpFog.near = fog.near;
      _tgpFog.far = fog.far;
      fog.near += dist;
      fog.far += dist;
    }
    const shadows = renderer.shadowMap.autoUpdate,
      vis = heli.visible;
    renderer.shadowMap.autoUpdate = false; // las sombras del fotograma ya están calculadas
    heli.visible = false; // la cámara va bajo el morro: la propia aeronave no se ve
    const cl = contourLines.visible;
    contourLines.visible = false; // (las curvas de nivel, solo en los mapas)
    renderer.setRenderTarget(tgpRT);
    renderer.render(scene, tgpCam);
    renderer.setRenderTarget(null);
    heli.visible = vis;
    contourLines.visible = cl;
    renderer.shadowMap.autoUpdate = shadows;
    if (fog) {
      fog.near = _tgpFog.near;
      fog.far = _tgpFog.far;
    }
  }
  // 2) la textura, copiada al hueco del panel
  const y = innerHeight - r.bottom;
  renderer.setScissorTest(true);
  renderer.setViewport(r.left, y, r.width, r.height);
  renderer.setScissor(r.left, y, r.width, r.height);
  renderer.render(tgpBlit, tgpBlitCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
}

// el fondo del panel deja un hueco donde va la imagen de la cámara (la escena 3D se ve a través)
function cutPanelHole() {
  const p = $('panel'),
    W = p.offsetWidth,
    H = p.offsetHeight,
    x = tgpEl.offsetLeft,
    y = tgpEl.offsetTop,
    w = tgpEl.offsetWidth,
    h = tgpEl.offsetHeight;
  if (!W) return; // oculto
  tgpRender.rectT = 0;
  $('panelBg').style.clipPath = `path(evenodd, "M0 0 H${W} V${H} H0 Z M${x} ${y} h${w} v${h} h${-w} Z")`;
}
// se recalcula cuando el panel cambia de tamaño o aparece (en el título está oculto)
new ResizeObserver(cutPanelHole).observe($('panel'));
cutPanelHole();
