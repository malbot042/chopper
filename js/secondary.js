// APACHE · A-10 — Objetivos secundarios, rehenes y base propia
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ OBJETIVOS SECUNDARIOS, REHENES Y BASE PROPIA
// → spec.md §7.1 Unidades de tierra · §8.1 Black Hawk (UH-60), en las misiones de rescate · §3.3 Base propia (en tierra)
const PRIMARY = ['tanque', 'camión', 'antiaéreo', 'soldado'];
const SECONDARY = ['edificio', 'refinería', 'radar'];
const roleOf = kind => (PRIMARY.includes(kind) ? 'primary' : SECONDARY.includes(kind) ? 'secondary' : 'hostage');
const wallMat = new THREE.MeshStandardMaterial({ color: '#9b8a66', roughness: 0.95 });
const roofMat = new THREE.MeshStandardMaterial({ color: '#5d5644', roughness: 0.9 });
const steelMat = new THREE.MeshStandardMaterial({ color: '#a8a69c', roughness: 0.5, metalness: 0.5 });
const rustMat = new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.8, metalness: 0.3 });
const flagMat = new THREE.MeshStandardMaterial({ color: '#b3302a', roughness: 0.8, side: THREE.DoubleSide });
const shirtMat = new THREE.MeshStandardMaterial({ color: '#e8e4d8', roughness: 1 });
const jeansMat = new THREE.MeshStandardMaterial({ color: '#3d4f6e', roughness: 1 });

function solid(t, hw, hd) {
  // el edificio también es un obstáculo para el vuelo
  t.obstacle = { x: t.group.position.x, z: t.group.position.z, hw, hd, h: t.h };
  obstacles.push(t.obstacle);
  return t;
}
// Cuartel enemigo: nave con tejado, puerta, sacos terreros y bandera
function makeBarracks(x, z) {
  x *= MX;
  const g = new THREE.Group();
  box(11, 4.2, 7, wallMat, 0, 2.1, 0, g);
  box(11.2, 0.45, 7.2, roofMat, 0, 0.22, 0, g); // zócalo
  box(11.8, 0.5, 7.8, roofMat, 0, 4.45, 0, g);
  box(2.6, 3.0, 0.3, roofMat, 0, 1.5, -3.55, g); // marco de la puerta
  box(2.2, 2.6, 0.12, trackMat, 0, 1.3, -3.66, g); // puerta
  box(3.2, 0.15, 1.3, roofMat, 0, 3.2, -4.1, g); // tejadillo
  box(0.4, 0.2, 0.15, lampMat, 0, 3.0, -3.75, g); // farol
  for (const sz of [-1, 1])
    for (const dx of [-4, -2.5, 2.5, 4]) {
      if (sz > 0 || Math.abs(dx) > 2) {
        box(1.1, 0.9, 0.12, glassMat, dx, 2.6, sz * 3.55, g); // ventanas
        box(1.3, 0.12, 0.25, roofMat, dx, 2.08, sz * 3.6, g); // alféizar
      }
    }
  for (const sx of [-1, 1]) for (const dz of [-1.5, 1.5]) box(0.12, 0.9, 1.1, glassMat, sx * 5.55, 2.6, dz, g);
  box(1.6, 0.9, 1.2, steelMat, -3, 5.15, 1.2, g); // aire acondicionado
  cyl(0.35, 0.35, 1.4, 8, roofMat, 3.2, 5.3, -1.6, g); // chimenea
  box(0.08, 2.6, 0.08, trackMat, -4.6, 6.0, -2.4, g); // mástil de radio
  for (const y of [5.6, 6.4, 7.1]) box(1.2, 0.04, 0.04, trackMat, -4.6, y, -2.4, g);
  for (let i = -3; i <= 3; i++) box(1.1, 0.6, 0.7, canvasMat, i * 1.15, 0.3, -5.2, g); // sacos
  for (let i = -2; i <= 2; i++) box(1.1, 0.5, 0.7, canvasMat, i * 1.15 + 0.5, 0.85, -5.2, g);
  for (let i = 0; i < 4; i++) cyl(0.32, 0.32, 0.95, 10, drumMat, 6.3 + (i % 2) * 0.7, 0.48, 1 + (i >> 1) * 0.7, g); // bidones
  for (let i = 0; i < 3; i++) box(1.2, 0.8, 0.9, stowMat, -6.4, 0.4 + (i === 2 ? 0.8 : 0), -1 + (i % 2) * 1.0, g); // cajas
  box(0.12, 4, 0.12, trackMat, 4.8, 6.6, 2.8, g);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), flagMat);
  flag.position.set(5.75, 8, 2.8);
  g.add(flag);
  const t = addTarget(g, x, z, 0, { kind: 'edificio', hp: 280, r: 4.6, h: 4.8, burnTime: 16, boom: 2, flag });
  return solid(t, 5.9, 3.9);
}
// Refinería: tres depósitos y una columna de destilación unidos por tuberías
function makeRefinery(cx, cz) {
  cx *= MX;
  const parts = [];
  for (const [dx, dz] of [
    [-9, -6],
    [-9, 4],
    [0, -8],
  ]) {
    const g = new THREE.Group();
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 5, 24), steelMat);
    tank.position.y = 2.5;
    g.add(tank);
    const top = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
    top.position.y = 5;
    top.scale.y = 0.25;
    g.add(top);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 0.5, 24), rustMat);
    band.position.y = 3.6;
    g.add(band);
    cyl(3.7, 3.9, 0.35, 24, concreteMat, 0, 0.17, 0, g); // cimiento
    const rail = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.05, 4, 32), trackMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 5.75;
    g.add(rail);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      box(0.05, 0.55, 0.05, trackMat, Math.cos(a) * 2.85, 5.5, Math.sin(a) * 2.85, g);
    }
    for (const dx of [-0.3, 0.3]) box(0.06, 5.6, 0.06, trackMat, dx, 2.9, -3.12, g); // escalera
    for (let y = 0.4; y < 5.6; y += 0.45) box(0.6, 0.04, 0.04, trackMat, 0, y, -3.12, g);
    cyl(0.3, 0.3, 1.2, 8, rustMat, 2.6, 0.7, 1.6, g, 'x'); // tubería de salida y válvula
    cyl(0.35, 0.35, 0.12, 8, flagMat, 3.25, 1.2, 1.6, g);
    parts.push(
      solid(
        addTarget(g, cx + dx, cz + dz, 0, {
          kind: 'refinería',
          hp: 120,
          r: 3,
          h: 5.4,
          burnTime: 30,
          boom: 2.6,
          fireY: 5,
        }),
        3,
        3,
      ),
    );
  }
  const col = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 15, 16), rustMat);
  c.position.y = 7.5;
  col.add(c);
  for (const y of [4, 8, 12]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 16), trackMat);
    ring.position.y = y;
    col.add(ring);
  }
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4, 8), trackMat);
  stack.position.set(1.8, 13, 0);
  col.add(stack);
  for (const y of [4, 8, 12]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.04, 4, 20), trackMat);
    r.rotation.x = Math.PI / 2;
    r.position.y = y + 0.6;
    col.add(r);
  }
  for (const dx of [-0.25, 0.25]) box(0.06, 14, 0.06, trackMat, dx, 7, -1.25, col); // escalera
  for (let y = 0.5; y < 14; y += 0.5) box(0.5, 0.04, 0.04, trackMat, 0, y, -1.25, col);
  cyl(1.9, 2.1, 0.3, 16, concreteMat, 0, 0.15, 0, col);
  box(1.2, 1.6, 2.4, steelMat, -2.2, 0.8, 0, col); // bomba
  box(0.3, 0.25, 0.3, redLampMat, 0, 15.15, 0, col); // baliza
  parts.push(
    solid(
      addTarget(col, cx + 6, cz + 2, 0, {
        kind: 'refinería',
        hp: 150,
        r: 1.8,
        h: 15,
        burnTime: 30,
        boom: 2.2,
        fireY: 12,
        flare: true,
      }),
      1.5,
      1.5,
    ),
  );
  // tuberías (decorado)
  for (const p of parts.slice(0, 3)) {
    const a = p.group.position,
      b = col.position;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, len, 8), rustMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    pipe.position.set((a.x + b.x) / 2, 0.8, (a.z + b.z) / 2);
    pipe.castShadow = true;
    scene.add(pipe);
  }
}
// Estación de radar: torre de celosía con antena parabólica giratoria y caseta
function makeRadar(x, z) {
  x *= MX;
  const g = new THREE.Group();
  for (const [dx, dz] of [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ]) {
    const leg = box(0.25, 9, 0.25, trackMat, dx * 0.8, 4.5, dz * 0.8, g);
    leg.rotation.set(dz * 0.06, 0, -dx * 0.06);
  }
  for (const y of [3, 6]) box(2.6, 0.15, 2.6, trackMat, 0, y, 0, g);
  box(3.2, 0.3, 3.2, roofMat, 0, 9, 0, g);
  const dish = new THREE.Group();
  dish.position.y = 9.6;
  g.add(dish);
  const d = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 10, 0, Math.PI * 2, 0, 0.9), steelMat);
  d.material = steelMat;
  d.rotation.x = -Math.PI / 2 - 0.35;
  d.position.set(0, 1.6, 1.2);
  d.scale.z = 0.6;
  dish.add(d);
  box(0.15, 0.15, 2.4, trackMat, 0, 1.6, -0.4, dish);
  cyl(0.18, 0.12, 0.6, 8, trackMat, 0, 1.6, -1.8, dish, 'z'); // bocina de la antena
  box(0.9, 0.9, 0.6, roofMat, 0, 0.5, 1.9, dish); // contrapeso
  cyl(0.5, 0.6, 0.5, 10, trackMat, 0, 0.25, 0, dish); // pedestal giratorio
  box(0.25, 0.2, 0.25, redLampMat, 1.5, 9.3, 1.5, g); // baliza
  for (const y of [3, 6])
    for (const s of [-1, 1]) {
      // cruces de la celosía
      const b1 = box(0.1, 3.6, 0.1, trackMat, s * 1.15, y - 1.5, 0, g);
      b1.rotation.x = 0.7;
      const b2 = box(0.1, 3.6, 0.1, trackMat, 0, y - 1.5, s * 1.15, g);
      b2.rotation.z = 0.7;
    }
  for (let y = 0.4; y < 9; y += 0.5) box(0.5, 0.04, 0.04, trackMat, 0, y, -1.2, g); // escalera
  for (const dx of [-0.25, 0.25]) box(0.05, 9, 0.05, trackMat, dx, 4.5, -1.2, g);
  box(4, 2.6, 3, wallMat, 5, 1.3, 0, g);
  box(4.3, 0.3, 3.3, roofMat, 5, 2.7, 0, g);
  box(1, 2, 0.1, trackMat, 4, 1, -1.55, g); // puerta
  box(1.2, 0.7, 0.1, glassMat, 6, 1.7, -1.55, g); // ventana
  box(1.1, 0.7, 0.8, steelMat, 6, 3.2, 0.4, g); // aire acondicionado
  box(1.8, 1.2, 1.1, stowMat, 5, 0.6, 2.4, g); // generador
  cyl(0.07, 0.07, 1.2, 6, trackMat, 5.7, 1.6, 2.6, g); // escape del generador
  for (let i = 0; i < 3; i++) cyl(0.32, 0.32, 0.95, 10, drumMat, 7.6, 0.48, -0.8 + i * 0.7, g);
  const t = addTarget(g, x, z, 0, { kind: 'radar', hp: 160, r: 3, h: 10, burnTime: 14, boom: 2, dish, fireY: 9 });
  return solid(t, 2, 2);
}
// Rehén: civil con las manos en alto; corre a subir cuando te posas cerca
// marcador verde bajo cada rehén por rescatar (desaparece al subir a bordo o si muere)
const hostageMarkMat = new THREE.MeshBasicMaterial({
  color: '#5dff7a',
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
});
const hostageFillMat = new THREE.MeshBasicMaterial({
  color: '#5dff7a',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});
function makeHostage(x, z) {
  x *= MX;
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(1.3);
  g.add(body); // como los soldados: visibles desde el aire
  const mark = new THREE.Mesh(soldierMarkGeo, hostageMarkMat);
  mark.rotation.x = -Math.PI / 2;
  mark.position.y = 0.06;
  mark.renderOrder = 8;
  g.add(mark);
  mark.add(new THREE.Mesh(soldierFillGeo, hostageFillMat));
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.13, 0.85, 0);
    body.add(leg);
    box(0.17, 0.85, 0.2, jeansMat, 0, -0.42, 0, leg);
    legs.push(leg);
  }
  box(0.5, 0.7, 0.3, shirtMat, 0, 1.2, 0, body);
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.32, 1.5, 0);
    body.add(arm);
    box(0.13, 0.6, 0.15, shirtMat, 0, 0.3, 0, arm);
    arm.rotation.z = s * 0.3;
    arms.push(arm);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
  head.position.y = 1.68;
  body.add(head);
  return addTarget(g, x, z, Math.random() * 6.28, {
    kind: 'rehén',
    hp: 4,
    r: 0.6,
    h: 2.2,
    legs,
    arms,
    mark,
    state: 'waiting',
    walk: Math.random() * 6,
  });
}

// Complejo A: cuartel con rehenes y guardia · Complejo B igual · puesto de mando · refinería · radar
const convoys = {};
// despliegue de la misión (ver layoutMission): cada objetivo guarda su grupo, su sitio y su posición inicial
for (const e of LAYOUT.entries) {
  const n0 = targets.length;
  ({
    tank: () => makeTank(e.x, e.z, e.rot),
    sam: () => makeSAM(e.x, e.z, e.rot),
    heli: () => makeHeli(e.x, e.z, e.rot),
    truck: () => makeTruck(e.x, e.z, e.rot, e.speed),
    aa: () => makeAA(e.x, e.z, e.rot),
    squad: () => makeSquad(e.x, e.z, e.n),
    barracks: () => makeBarracks(e.x, e.z),
    refinery: () => makeRefinery(e.x, e.z),
    radar: () => makeRadar(e.x, e.z),
    hostages: () => {
      for (let i = 0; i < e.n; i++) makeHostage(e.x + rv(3), e.z + rv(3));
    },
  })[e.type]();
  for (let i = n0; i < targets.length; i++)
    Object.assign(targets[i], { grp: e.grp, site: e.site, home: targets[i].group.position.clone() });
  if (e.route) {
    // convoy en marcha: todos los camiones del sitio comparten la posición en la ruta
    convoys[e.site] ??= { route: e.route, s: e.route[4] / 2, dir: 1, turn: 0, tick: -1 };
    Object.assign(targets[n0], { convoy: convoys[e.site], ro: e.ro, speed: 7 });
  }
}

// ---- fortificaciones ----
// → spec.md §3.2 Escenarios
// Los complejos enemigos tienen forma: sacos terreros (muros de 7 × 1,6 × 1,2 m) del lado de la base
// propia (el sur) y, en los complejos de los rehenes y el puesto de mando, un búnker de
// hormigón. Son cobertura dura (paran los disparos y cortan la vista) y no son objetivo; la infantería
// se cubre tras los sacos y los tanques tras el búnker (tactics.js). Siempre los mismos con la misma
// semilla (sobreviven al relevo).
const FORT_GRPS = new Set([
    'sam',
    'aa',
    'radar',
    'tanksN',
    'tanksW',
    'squads',
    'compoundA',
    'compoundB',
    'hq',
    'beach',
    'escort',
  ]),
  BUNKER_GRPS = new Set(['compoundA', 'compoundB', 'hq']),
  sandMat = new THREE.MeshStandardMaterial({ color: '#a8946a', roughness: 1, flatShading: true }),
  fortConcreteMat = new THREE.MeshStandardMaterial({ color: '#8b8a82', roughness: 0.95 }),
  slitMat = new THREE.MeshStandardMaterial({ color: '#1d1d1b', roughness: 1 });
{
  const R = mulberry32((MISSION ? LAYOUT_SEED : 7) ^ 0xf047);
  // ¿cabe una caja de medio ancho hw y medio fondo hd en (x, z)? (sin agua, obstáculos ni unidades)
  const fits = (x, z, hw, hd) =>
    !inWater(x, z, Math.max(hw, hd)) &&
    !obstacleAt(x, z, Math.max(hw, hd) + 1) &&
    !inTown(x * MX, z, 4) &&
    !LAYOUT.entries.some(e => Math.abs(e.x * MX - x) < hw + 5 && Math.abs(e.z - z) < hd + 5);
  const g = new THREE.Group();
  for (const site of LAYOUT.sites) {
    if (!FORT_GRPS.has(site.grp)) continue;
    const cx = site.x * MX,
      cz = site.z;
    // tres muros (cuatro en los complejos grandes) en arco por el sur, a 16–24 m del centro
    const n = BUNKER_GRPS.has(site.grp) ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.55 + (R() - 0.5) * 0.25,
        d = 16 + R() * 8,
        x = cx + Math.sin(a) * d,
        z = cz + Math.cos(a) * d,
        along = Math.abs(Math.sin(a)) > 0.6, // a los lados, el muro va de norte a sur
        hw = along ? 0.6 : 3.5,
        hd = along ? 3.5 : 0.6;
      if (!fits(x, z, hw, hd)) continue;
      box(hw * 2, 1.6, hd * 2, sandMat, x, 0.8, z, g);
      obstacles.push({ x, z, hw, hd, h: 1.6, fort: true });
    }
    if (BUNKER_GRPS.has(site.grp)) {
      for (let k = 0; k < 6; k++) {
        const a = (R() - 0.5) * 1.6,
          d = 26 + R() * 10,
          x = cx + Math.sin(a) * d,
          z = cz + Math.cos(a) * d;
        if (!fits(x, z, 3.5, 2.5)) continue;
        box(7, 2.6, 5, fortConcreteMat, x, 1.3, z, g);
        box(5, 0.35, 0.1, slitMat, x, 1.9, z + 2.52, g); // la tronera, hacia el sur
        obstacles.push({ x, z, hw: 3.5, hd: 2.5, h: 2.6, fort: true });
        break;
      }
    }
  }
  mergeStatic(g, new Set());
  g.traverse(o => o.isMesh && (o.castShadow = o.receiveShadow = true));
  scene.add(g);
}

// ---- rescate ----
// → spec.md §8.1 Black Hawk (UH-60), en las misiones de rescate
// Los rehenes los recoge el Black Hawk aliado (js/blackhawk.js): cuando aterriza junto a ellos,
// corren a la puerta y suben a bordo.
let rescued = 0,
  msgText = '',
  msgColor = '',
  msgT = 0;
// say: false para no decirlo por radio (p. ej. si ya se dijo antes de recargar)
function flashMsg(text, color, seconds = 3, say = true) {
  msgText = text;
  msgColor = color;
  msgT = seconds;
  if (say && seconds >= 2) radio(text, color === C.red);
}
const radarUp = () => targets.some(t => t.kind === 'radar' && t.alive);

function hostagesStep(dt) {
  msgT -= dt;
  let running = 0;
  const loading = bh.state === 'loading';
  for (const t of targets) {
    if (t.kind !== 'rehén' || !t.alive) continue;
    const gp = t.group.position,
      dx = bh.pos.x - gp.x,
      dz = bh.pos.z - gp.z,
      dist = Math.hypot(dx, dz);
    if (t.state === 'waiting') {
      t.walk += dt * 6; // agita los brazos
      t.arms[0].rotation.z = -2.6 + Math.sin(t.walk) * 0.35;
      t.arms[1].rotation.z = 2.6 - Math.sin(t.walk) * 0.35;
      if (loading && t.site === bh.site) t.state = 'running';
    }
    if (t.state === 'running') {
      if (!loading) {
        t.state = 'waiting';
        continue;
      }
      running++;
      gp.x += (dx / dist) * 3.2 * dt;
      gp.z += (dz / dist) * 3.2 * dt;
      t.group.rotation.y = Math.atan2(-dx, -dz);
      t.walk += dt * 12;
      t.legs[0].rotation.x = Math.sin(t.walk) * 0.7;
      t.legs[1].rotation.x = -Math.sin(t.walk) * 0.7;
      t.arms[0].rotation.z = -0.3;
      t.arms[1].rotation.z = 0.3;
      if (dist < 2.6) {
        t.state = 'aboard';
        t.group.visible = false;
        bh.aboard.push(t);
        beep(660 + bh.aboard.length * 60, 0.08, 'triangle', 0.05);
      }
    }
  }
  return running;
}

// ---------------------------------------------------------------- base propia: lejos del frente, amurallada
// → spec.md §3.3 Base propia (en tierra)
const BASE_HX = 46,
  BASE_HZ = 40;
// → spec.md §3.6 Base enemiga
// La misma para los dos bandos: se construye alrededor del origen y se pone en at, girada q cuartos de
// vuelta y con su bandera (flagCol)
function makeBase(at, q, flagCol) {
  const G = new THREE.Group(),
    obs = [],
    bx = 0,
    bz = 0;
  const concrete = layer(new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: 1 }), 5); // (sobre la tierra de la isla)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(BASE_HX * 2 - 4, BASE_HZ * 2 - 4), concrete);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(bx, 0.03, bz);
  apron.receiveShadow = true;
  G.add(apron);
  // helipuerto con la H
  const pad = new THREE.Mesh(
    new THREE.CircleGeometry(7, 40),
    layer(new THREE.MeshStandardMaterial({ color: '#4d4d4a' }), 6),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(bx, 0.05, bz);
  pad.receiveShadow = true;
  G.add(pad);
  const markMat = layer(new THREE.MeshBasicMaterial({ color: '#f2d24a' }), 7),
    white = layer(new THREE.MeshBasicMaterial({ color: '#e8e6dc' }), 7);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6, 6.5, 40), markMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(bx, 0.06, bz);
  G.add(ring);
  for (const [w, d, x] of [
    [0.7, 5, -1.6],
    [0.7, 5, 1.6],
    [3.2, 0.7, 0],
  ]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), white);
    m.rotation.x = -Math.PI / 2;
    m.position.set(bx + x, 0.06, bz);
    G.add(m);
  }
  // muro perimetral de barreras Hesco, con la puerta al norte, hacia la carretera
  const hesco = new THREE.MeshStandardMaterial({ color: '#b9a679', roughness: 1 });
  const cells = [],
    seg = 2.2;
  function wall(x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(len / seg));
    for (let i = 0; i <= n; i++) cells.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
    obs.push({
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      hw: Math.abs(x1 - x0) / 2 + 1.1,
      hd: Math.abs(z1 - z0) / 2 + 1.1,
      h: 2.1,
    });
  }
  wall(bx - BASE_HX, bz - BASE_HZ, bx - 7, bz - BASE_HZ);
  wall(bx + 7, bz - BASE_HZ, bx + BASE_HX, bz - BASE_HZ);
  wall(bx - BASE_HX, bz + BASE_HZ, bx + BASE_HX, bz + BASE_HZ);
  wall(bx - BASE_HX, bz - BASE_HZ, bx - BASE_HX, bz + BASE_HZ);
  wall(bx + BASE_HX, bz - BASE_HZ, bx + BASE_HX, bz + BASE_HZ);
  const hescoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(seg, 2.1, seg), hesco, cells.length);
  const m4 = new THREE.Matrix4();
  cells.forEach(([x, z], i) => hescoMesh.setMatrixAt(i, m4.makeTranslation(x, 1.05, z)));
  hescoMesh.castShadow = hescoMesh.receiveShadow = true;
  G.add(hescoMesh);
  // torres de vigilancia en las esquinas y a los lados de la puerta
  const towerMat = new THREE.MeshStandardMaterial({ color: '#6f6450', roughness: 0.9 });
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]
    .map(([sx, sz]) => [bx + sx * (BASE_HX - 2), bz + sz * (BASE_HZ - 2)])
    .concat([
      [bx - 10, bz - BASE_HZ + 2],
      [bx + 10, bz - BASE_HZ + 2],
    ])) {
    const g = new THREE.Group();
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      box(0.25, 6, 0.25, towerMat, dx, 3, dz, g);
    box(3, 1.6, 3, towerMat, 0, 6.8, 0, g);
    box(3.7, 0.3, 3.7, roofMat ?? towerMat, 0, 7.9, 0, g);
    g.position.set(x, 0, z);
    g.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    G.add(g);
    obs.push({ x, z, hw: 1.8, hd: 1.8, h: 8.1 });
  }
  // hangar abovedado
  const hangarMat = new THREE.MeshStandardMaterial({ color: '#7d7a62', roughness: 0.9, side: THREE.DoubleSide });
  const hangar = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 7, 16, 20, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
    hangarMat,
  );
  hangar.position.set(bx + 27, 0, bz + 20);
  hangar.castShadow = hangar.receiveShadow = true;
  G.add(hangar);
  box(14, 7, 0.3, hangarMat, bx + 27, 3.5, bz + 28, G);
  obs.push({ x: bx + 27, z: bz + 20, hw: 7, hd: 8, h: 7 });
  // tiendas de campaña, combustible, cajas de munición y bandera
  const tentMat = new THREE.MeshStandardMaterial({ color: '#5e6446', roughness: 1, flatShading: true });
  for (const [x, z] of [
    [-30, -22],
    [-30, -12],
    [-30, -2],
    [-20, -22],
  ]) {
    const t = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 7, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2),
      tentMat,
    );
    t.position.set(bx + x, 1.3, bz + z);
    t.castShadow = t.receiveShadow = true;
    G.add(t);
    obs.push({ x: bx + x, z: bz + z, hw: 3.5, hd: 2.3, h: 2.8 });
  }
  const rubber = new THREE.MeshStandardMaterial({ color: '#2d2f2a', roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 3, 6, 12).rotateZ(Math.PI / 2), rubber);
    b.scale.y = 0.4;
    b.position.set(bx + 22 + i * 5, 0.65, bz - 24);
    b.castShadow = true;
    G.add(b);
  }
  const crateMat = new THREE.MeshStandardMaterial({ color: '#6b5a3a', roughness: 1 });
  for (let i = 0; i < 9; i++)
    box(
      1.4,
      0.9,
      1,
      crateMat,
      bx + 18 + (i % 3) * 1.5,
      0.45 + Math.floor(i / 6) * 0.9,
      bz - 10 + (Math.floor(i / 3) % 2) * 1.1,
      G,
    ).castShadow = true;
  box(0.12, 9, 0.12, trackMat ?? towerMat, bx, 4.5, bz + 30, G);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.5),
    new THREE.MeshStandardMaterial({ color: flagCol, side: THREE.DoubleSide }),
  );
  flag.position.set(bx + 1.25, 8.2, bz + 30);
  G.add(flag);
  // las piezas fijas, en una malla por material (menos llamadas de dibujo)
  mergeStatic(G, new Set([hescoMesh, flag]));
  G.traverse(o => o.isMesh && (o.castShadow = o.receiveShadow = true));
  placeTurned(G, obs, at, q);
}
// (en el Pacífico la propia es el portaaviones: carrier.js)
if (!SC.carrier) makeBase(BASE, 0, '#3a6fb0');
makeBase(EBASE, EBASE.q, '#b3261e');

for (const t of targets) t.role = roleOf(t.kind);
let hostRunning = 0;
