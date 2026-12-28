// APACHE · A-10 — Bases avanzadas y objetivos de fuera del frente
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ BASES AVANZADAS
// → spec.md §8.8 Bases avanzadas
// Junto a FOB_N pueblos entre las dos bases, un helipuerto con depósito y bandera. Se toma quedándote cerca
// (o con tropas o blindados propios) FOB_HOLD s sin enemigos armados a menos de FOB_FOES m; en ella rearman, a la
// mitad de velocidad que en la base, el Apache y los blindados. El enemigo la recupera si llega a ella y no
// hay nadie propio que la defienda
const FOB_N = 2,
  FOB_R = 45, // m a los que cuentas como presente
  FOB_FOES = 180,
  FOB_HOLD = 8,
  FOB_LOSE = 12,
  fobs = [];
let fobT = 0,
  atFob = false; // rearmando en una avanzada (weaponsStep)
const fobFlags = {
  no: new THREE.MeshStandardMaterial({ color: '#c9c6ba', roughness: 0.9, side: THREE.DoubleSide }),
  own: new THREE.MeshStandardMaterial({ color: '#3a6fb0', roughness: 0.9, side: THREE.DoubleSide }),
};
// un sitio llano y libre junto al pueblo t
function fobSpot(t, R) {
  const cx = t.x * MX;
  for (let i = 0; i < 80; i++) {
    const a = R() * Math.PI * 2,
      k = Math.min((t.hw + 22) / Math.abs(Math.sin(a) || 1e-6), (t.hd + 22) / Math.abs(Math.cos(a) || 1e-6)) + i * 0.6,
      x = cx + Math.sin(a) * k,
      z = t.z + Math.cos(a) * k;
    if (Math.abs(x) > WORLD / 2 - 60 || Math.abs(z) > WORLD / 2 - 60) continue;
    if (inWater(x, z, 24) || roadDist(x, z) < 18 || trackDist(x, z) < 15 || inTown(x * MX, z, 14)) continue;
    if (obstacleAt(x, z, 13) || nearBase(x, z, 120)) continue;
    const h = [
      [0, 0],
      [11, 0],
      [-11, 0],
      [0, 11],
      [0, -11],
    ].map(([dx, dz]) => terrainH(x + dx, z + dz));
    if (Math.max(...h) - Math.min(...h) > 0.25) continue;
    return { x, z, y: Math.max(...h) };
  }
  return null;
}
function makeFob(t, at) {
  const G = new THREE.Group(),
    own = fobFlags.no;
  const flat = (geo, mat, y) => {
    const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mat);
    m.position.y = y;
    m.receiveShadow = true;
    G.add(m);
  };
  flat(
    new THREE.PlaneGeometry(22, 22),
    layer(new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: 1 }), 5),
    0.05,
  );
  flat(new THREE.CircleGeometry(7, 32), layer(new THREE.MeshStandardMaterial({ color: '#4d4d4a' }), 6), 0.07);
  flat(new THREE.RingGeometry(6, 6.5, 32), layer(new THREE.MeshBasicMaterial({ color: '#f2d24a' }), 7), 0.08);
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) box(1.8, 0.8, 0.9, canvasMat, i * 1.9, 0.4, s * 10.4, G); // sacos
  for (let i = 0; i < 4; i++) cyl(0.35, 0.35, 1, 10, drumMat, 9.4, 0.5, -3 + i * 0.9, G); // bidones
  for (let i = 0; i < 3; i++) box(1.3, 0.9, 1, stowMat, -9.4, 0.45, -2 + i * 1.2, G); // cajas
  box(0.12, 8, 0.12, trackMat, 9.6, 4, 8, G);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), own);
  flag.position.set(10.9, 7.2, 8);
  G.add(flag);
  mergeStatic(G, new Set([flag]));
  G.position.set(at.x, at.y, at.z);
  scene.add(G);
  fobs.push({ ...at, town: t, own: false, hold: 0, lose: 0, flag });
}
if (MISSION && !MISSION.free) {
  // los pueblos (sin los de las bases) más cercanos al punto medio entre ellas, separados entre sí
  const R = mulberry32(MAP_SEED ^ 0xf0b),
    mx = (BASE.x + EBASE.x) / 2,
    mz = (BASE.z + EBASE.z) / 2;
  const list = TOWNS.filter(t => t !== BASE0.city && t !== EBASE0.city)
    .map(t => ({ t, d: Math.hypot(t.x * MX - mx, t.z - mz) }))
    .sort((a, b) => a.d - b.d);
  for (const { t } of list) {
    if (fobs.length >= FOB_N) break;
    if (fobs.some(f => Math.hypot(f.x - t.x * MX, f.z - t.z) < 500)) continue;
    const at = fobSpot(t, R);
    if (at && Math.hypot(at.x - EBASE.x, at.z - EBASE.z) > 700) makeFob(t, at);
  }
}
const fobNear = (x, z, r) => fobs.find(f => Math.hypot(f.x - x, f.z - z) < r);
const fobFoes = (f, r) =>
  targets.some(
    t =>
      t.alive && !t.fighter && ARMED.has(t.kind) && Math.hypot(t.group.position.x - f.x, t.group.position.z - f.z) < r,
  );
// ¿posado en el helipuerto de una avanzada tuya (o parado en él, con un blindado)?
function onFobPad() {
  if (S.dead || PLANE) return null;
  const f = fobNear(S.pos.x, S.pos.z, 8);
  if (!f?.own) return null;
  const still = GROUND ? Math.abs(S.speed) < 0.5 : S.pos.y < f.y + (P.landAlt ?? P.minAlt) + 0.6 && S.vel.length() < 3;
  return still ? f : null;
}
function fobStep(dt) {
  if (!fobs.length || (fobT -= dt) > 0) return;
  fobT = 0.25;
  for (const f of fobs) {
    const near = p => p && Math.hypot(p.x - f.x, p.z - f.z) < FOB_R,
      you = !S.dead && !PLANE && near(S.pos) && S.pos.y - f.y < 15,
      troops =
        allies.units.some(u => u.alive && near(u.pos)) ||
        (CMD && squad.some(u => u.ground && u.state === 'out' && near(u.pos))),
      foes = fobFoes(f, FOB_FOES);
    if (!f.own) {
      if (!(you || troops) || foes) {
        if (you && foes && f.warn !== true) flashMsg('AVANZADA · DESPEJA LA ZONA PARA TOMARLA', C.yel, 2.5);
        f.warn = you && foes;
        f.hold = 0;
        continue;
      }
      f.hold += 0.25;
      if (f.hold < FOB_HOLD) {
        if (you) flashMsg(`TOMANDO LA AVANZADA · ${Math.round((f.hold / FOB_HOLD) * 100)} %`, C.yel, 0.6);
        continue;
      }
      Object.assign(f, { own: true, hold: 0, lose: 0 });
      f.flag.material = fobFlags.own;
      flashMsg('AVANZADA TOMADA · REARMA EN ELLA EL APACHE Y LOS BLINDADOS', C.grn, 4);
      [523, 659, 784].forEach((q, i) => setTimeout(() => beep(q, 0.2, 'triangle', 0.045), i * 110));
    } else {
      f.lose = !you && !troops && fobFoes(f, 70) ? f.lose + 0.25 : 0;
      if (f.lose < FOB_LOSE) continue;
      Object.assign(f, { own: false, lose: 0 });
      f.flag.material = fobFlags.no;
      flashMsg('EL ENEMIGO HA RECUPERADO UNA AVANZADA', C.red, 4);
      beep(330, 0.3, 'sawtooth', 0.045);
    }
  }
}
// en los mapas: un banderín, azul si es tuya. g: lienzo; (x, y): el pie del mástil
function drawFobFlag(g, x, y, own, k = 1) {
  g.fillStyle = own ? '#5aa6ff' : '#e8e6dc';
  g.strokeStyle = '#000';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 9 * k);
  g.lineTo(x + 7 * k, y - 6.5 * k);
  g.lineTo(x + 1.5 * k, y - 4 * k);
  g.lineTo(x + 1.5 * k, y);
  g.closePath();
  g.fill();
  g.stroke();
}

// ================================================================ OBJETIVOS DE FUERA DEL FRENTE
// → spec.md §9.7 Objetivos de fuera del frente
// Junto a algunas ciudades de fuera (salen de la semilla), un convoy en ruta a la ciudad vecina, un puesto
// antiaéreo o un depósito. Aparecen a menos de EXTRA_IN m de ti y se quitan a más de EXTRA_OUT (los que dejas a
// medias vuelven enteros). No cuentan para los objetivos: destruir uno trae un envío (blindaje, combustible y
// munición) y retrasa el siguiente evento enemigo
const EXTRA_P = 0.5,
  EXTRA_IN = 1700,
  EXTRA_OUT = 2700,
  EXTRA_DELAY = 45,
  EXTRA_BASE = 900, // m a las bases: más cerca no hay
  EXTRA_NAME = { convoy: 'CONVOY', puesto: 'PUESTO ANTIAÉREO', deposito: 'DEPÓSITO' },
  extras = new Map(); // «i,j» → { site, kind, x, z }
const extrasDone = new Set();
let extraT = 0;
function extraSpots(i, j) {
  const t = outerTown(i, j);
  if (!t) return null;
  const far = (x, z) =>
    Math.hypot(x - BASE.x, z - BASE.z) > EXTRA_BASE && Math.hypot(x - EBASE.x, z - EBASE.z) > EXTRA_BASE;
  const R = mulberry32(MAP_SEED ^ 0xe57a ^ Math.imul(i, 0x1f123bb5) ^ Math.imul(j, 0x5f356495));
  R();
  if (R() > EXTRA_P) return null;
  const k = R(),
    road = outerRoads(i, j);
  const kind = k < 0.4 && road.length > 12 ? 'convoy' : k < 0.7 ? 'puesto' : 'deposito';
  if (kind === 'convoy')
    return (
      far(road[0][0], road[0][1]) && far(road.at(-1)[2], road.at(-1)[3]) && { kind, x: road[0][0], z: road[0][1], road }
    );
  for (let n = 0; n < 40; n++) {
    const s = R() < 0.5 ? -1 : 1,
      side = R() < 0.5,
      x = t.x * MX + (side ? s * (t.hw + 50 + R() * 40) : (R() * 2 - 1) * t.hw),
      z = t.z + (side ? (R() * 2 - 1) * t.hd : s * (t.hd + 50 + R() * 40));
    if (
      !far(x, z) ||
      inFront(x, z) ||
      inWater(x, z, 30) ||
      roadDist(x, z) < 30 ||
      trackDist(x, z) < 26 ||
      obstacleAt(x, z, 4)
    )
      continue;
    return { kind, x, z };
  }
  return null;
}
function spawnExtra(key, e) {
  const site = nextSite++,
    put = (make, dx, dz, more = {}) =>
      spawnSpec({ make, x: e.x + dx, z: e.z + dz, rot: Math.random() * 6.28, grp: 'extra', site, ...more });
  if (e.kind === 'convoy') {
    // de ida, por la carretera hasta la otra ciudad: el primer recorrido (los tramos seguidos)
    const via = [{ x: e.road[0][0], z: e.road[0][1] }];
    for (const [x0, z0, x1, z1] of e.road) {
      if (Math.hypot(x0 - via.at(-1).x, z0 - via.at(-1).z) > 1) break;
      via.push({ x: x1, z: z1 });
    }
    // en fila, cada uno unos puntos por detrás del anterior
    ['aa', 'truck', 'truck', 'truck'].forEach((make, i) => {
      const at = Math.min(3 - i, via.length - 2),
        p = via[at],
        q = via[at + 1],
        [t] = spawnSpec({
          make,
          x: p.x,
          z: p.z,
          rot: Math.atan2(-(q.x - p.x), -(q.z - p.z)),
          grp: 'extra',
          site,
        });
      const goal = via[Math.max(at + 1, via.length - 1 - i)];
      Object.assign(t, { mover: { ...goal }, via: via.slice(at + 1, via.length - i), fixed: true, speed: 4.5 });
    });
  } else if (e.kind === 'puesto') {
    put('aa', -13, 0);
    put('aa', 13, 4);
    put('squad', 0, 14, { n: settings.diff ? 5 : 3 });
    if (settings.diff === 2) put('sam', 0, -18);
  } else {
    for (let i = 0; i < 3; i++) put('truck', (i - 1) * 9, 0, { rot: 0 });
    put('tank', 0, 18);
    put('squad', -14, 10, { n: 4 });
  }
  extras.set(key, { site, kind: e.kind, x: e.x, z: e.z });
}
function extraDone(key, e) {
  extras.delete(key);
  extrasDone.add(key);
  events.t += EXTRA_DELAY;
  S.armor = Math.min(100, S.armor + 40);
  repairDamage(40);
  S.fuel = Math.min(1, S.fuel + 0.4);
  for (const k in AMMO_MAX) ammo[k] = Math.min(AMMO_MAX[k], ammo[k] + Math.ceil(AMMO_MAX[k] / 2));
  if (GROUND) S.towMag = Math.min(2, ammo.tow ?? 2);
  flashMsg(`${EXTRA_NAME[e.kind]} DESTRUIDO · ENVÍO: BLINDAJE, COMBUSTIBLE Y MUNICIÓN`, C.grn, 5);
  [659, 784, 988].forEach((q, i) => setTimeout(() => beep(q, 0.2, 'triangle', 0.045), i * 110));
}
function extrasStep(dt) {
  if (!MISSION || MISSION.free || missionDone || SC.island || (extraT -= dt) > 0) return;
  extraT = 1;
  if (S.dead) return;
  for (const [key, e] of extras) {
    const list = targets.filter(t => t.site === e.site),
      live = list.filter(t => t.alive);
    if (!live.length) extraDone(key, e);
    else if (live.every(t => Math.hypot(t.group.position.x - S.pos.x, t.group.position.z - S.pos.z) > EXTRA_OUT)) {
      extras.delete(key);
      removeTargets(list);
    }
  }
  if (F14) return; // (sin armas para blancos de tierra)
  const ci = Math.floor((S.pos.x * MX) / CITY_G),
    cj = Math.floor(S.pos.z / CITY_G);
  for (let i = ci - 2; i <= ci + 2; i++)
    for (let j = cj - 2; j <= cj + 2; j++) {
      const key = `${i},${j}`,
        t = outerTown(i, j);
      if (!t || extras.has(key) || extrasDone.has(key)) continue;
      if (Math.hypot(t.x * MX - S.pos.x, t.z - S.pos.z) > EXTRA_IN) continue;
      const e = extraSpots(i, j);
      if (!e) {
        extrasDone.add(key); // (en esta no hay nada)
        continue;
      }
      spawnExtra(key, e);
      flashMsg(
        `${EXTRA_NAME[e.kind]} ENEMIGO A ${fmtDist(Math.hypot(e.x - S.pos.x, e.z - S.pos.z))} · OPCIONAL`,
        C.yel,
        4,
      );
      return; // (de uno en uno)
    }
}
