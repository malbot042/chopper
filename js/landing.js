// APACHE · A-10 — Tropas propias: tanques e infantería que avanzan (y, en el Pacífico, sus lanchas)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ TROPAS PROPIAS
// → requirements.md §8.2 Tropas propias (todas las misiones de la lista)
// En las misiones de la lista (troops) una columna propia de tres tanques con su infantería espera
// su turno. En tierra, formada al norte de la base; en la última fase (la del Apache) avanza por tierra
// (por el puente, si hay río) hasta la base enemiga, que toma, o hasta los rehenes, que saca el Black
// Hawk. En el Pacífico llega por mar:
// en las misiones con objetivo de desembarco (O.landing) tres lanchas esperan junto al portaaviones.
// Al llegar la fase del desembarco salen hacia la playa, cada una con un tanque y una escuadra; las
// defensas de la playa les disparan, así que hay que cubrirlas (el A-10). En la arena bajan la rampa,
// las tropas toman la cabeza de playa y combaten lo que tengan a tiro. En la fase siguiente avanzan
// hacia la base enemiga (grupo fortress) y la toman cuando llegan y no queda ningún enemigo armado
// cerca (O.capture), o hacia los rehenes; el Apache las apoya.
//  · El enemigo les dispara (alliesThreats) con las mismas balas que a ti, dirigidas a ellas.
//  · Sus disparos solo dañan al blanco al que apuntan y sus bajas no cuentan como tuyas (baseKill).
//  · Una lancha hundida antes de desembarcar se repone al cabo de un rato; si caen todas las tropas
//    antes de tomar el puesto de mando, sale otra oleada del portaaviones. Así la misión no se atasca.
// Tus armas no les hacen daño (no están en targets).
const LANDING = !!MISSION?.troops; // hay tropas propias
const SEA = LANDING && !!SC.carrier; // y llegan por mar
const BOATS_PER_WAVE = 3,
  BOAT_SPEED = 7,
  BOAT_HP = 160,
  BOAT_REPLACE = 30, // s hasta que sale una lancha nueva por otra hundida
  WAVE_RESPAWN = 35, // s hasta que sale otra oleada si caen todas las tropas
  LAUNCH_DELAY = 10, // s desde que empieza la fase del desembarco hasta que salen las lanchas
  CAPTURE_R = 45, // un aliado a esta distancia del puesto de mando, sin enemigos armados cerca: tomado
  ALLY = {
    tank: { hp: 220, speed: 5, range: 200, cd: 6, dmg: 30, shell: true, bullet: 120, spread: 0.02, hy: 1.4 },
    soldier: { hp: 12, speed: 2.8, range: 95, cd: 2, dmg: 2, shell: false, bullet: 140, spread: 0.06, hy: 1.0 },
  };
const LANES = !LANDING ? [] : SEA ? [-110, 0, 110].map(dx => CARRIER.x + dx) : [-26, 0, 26].map(dx => BASE.x + dx);
const STAGE_Z = BASE.z - 150; // en tierra, donde forma la columna antes de avanzar
// lo que el enemigo dispara a las tropas y a las lanchas
const ALLY_FIRE = {
  tanque: { range: 240, cd: 5.5, dmg: 25, speed: 95, spread: 0.02, y: 2.2, shell: true },
  antiaéreo: { range: 260, cd: 1.4, dmg: 4, speed: 150, spread: 0.05, y: 2.6 },
  helicóptero: { range: 220, cd: 1.6, dmg: 5, speed: 140, spread: 0.05, y: -0.8 },
  soldado: { range: 110, cd: 2.4, dmg: 2, speed: 110, spread: 0.07, y: 1.3 },
};
// a qué disparan las tropas propias
const ALLY_TARGETS = new Set(['tanque', 'camión', 'antiaéreo', 'sam', 'soldado']);

const allyGreen = new THREE.MeshStandardMaterial({ color: '#56653f', roughness: 0.8, metalness: 0.2 });
const allyUniform = new THREE.MeshStandardMaterial({ color: '#58693f', roughness: 1 });
const allyHelmet = new THREE.MeshStandardMaterial({ color: '#4a5838', roughness: 0.9 });
const boatMat = new THREE.MeshStandardMaterial({ color: '#7b8389', roughness: 0.7, metalness: 0.2 });
const allyTracerMat = new THREE.MeshBasicMaterial({ color: '#d9ff7a' });
const allyRingMat = new THREE.MeshBasicMaterial({
  color: '#8fe07a',
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
});
const allyRingGeos = {};
// aro verde bajo cada unidad propia (los enemigos lo llevan rojo)
function allyRing(r, parent) {
  const w = PLANE ? 0.9 : 0.6,
    key = r.toFixed(1);
  allyRingGeos[key] ??= new THREE.RingGeometry(r, r + w, 32);
  const m = new THREE.Mesh(allyRingGeos[key], allyRingMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.08;
  m.renderOrder = 8;
  parent.add(m);
  return m;
}

// ---- modelos ----
function allyTankModel() {
  const g = new THREE.Group();
  box(2.6, 0.8, 5.0, allyGreen, 0, 0.9, 0, g); // casco
  box(2.6, 0.4, 0.9, allyGreen, 0, 0.85, -2.6, g).rotation.x = -0.5;
  tracks(g, 1.45, 5.2, 0.9, allyGreen);
  const turret = new THREE.Group();
  turret.position.y = 1.3;
  g.add(turret);
  box(2.2, 0.6, 2.6, allyGreen, 0, 0.3, 0.2, turret);
  box(1.9, 0.45, 0.9, allyGreen, 0, 0.3, 1.8, turret); // cesta
  box(0.5, 0.3, 0.5, allyGreen, 0.6, 0.75, 0.3, turret); // visor
  cyl(0.12, 0.14, 3.6, 8, trackMat, 0, 0.35, -2.8, turret, 'z'); // cañón
  mergeStatic(g, new Set());
  allyRing(3.2, g);
  return { g, turret };
}
function allySoldierModel() {
  const g = new THREE.Group(),
    body = new THREE.Group();
  body.scale.setScalar(1.35);
  g.add(body);
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.13, 0.85, 0);
    body.add(leg);
    box(0.17, 0.85, 0.2, allyUniform, 0, -0.42, 0, leg);
    legs.push(leg);
  }
  box(0.5, 0.65, 0.3, allyUniform, 0, 1.18, 0, body);
  box(0.54, 0.34, 0.36, allyHelmet, 0, 1.28, 0, body);
  for (const s of [-1, 1]) box(0.13, 0.55, 0.15, allyUniform, s * 0.33, 1.2, -0.12, body).rotation.x = -0.9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  head.position.y = 1.65;
  body.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), allyHelmet);
  helmet.position.y = 1.68;
  body.add(helmet);
  box(0.06, 0.09, 0.85, trackMat, 0.12, 1.3, -0.42, body); // fusil
  allyRing(PLANE ? 2.0 : 1.3, g);
  return { g, body, legs };
}
// lancha de desembarco: casco plano, bordas, rampa a proa y puente a popa por estribor
function boatModel() {
  const g = new THREE.Group();
  box(8, 1.6, 20, boatMat, 0, 0.5, 0, g);
  for (const s of [-1, 1]) box(0.4, 1.4, 18, boatMat, s * 3.8, 1.8, 0.6, g); // bordas
  box(5, 1.2, 6, canvasMat, 0, 1.8, -1, g); // carga bajo lona
  box(3, 2.2, 3, boatMat, 2.2, 2.4, 7.8, g); // puente
  box(2.8, 0.5, 0.1, glassMat, 2.2, 3.0, 6.25, g);
  mergeStatic(g, new Set());
  const ramp = new THREE.Group();
  ramp.position.set(0, 1.2, -10);
  g.add(ramp);
  box(7.2, 2.2, 0.3, boatMat, 0, 1.1, 0, ramp);
  allyRing(11, g);
  return { g, ramp };
}

// ---- estado ----
const allies = {
  boats: [],
  units: [],
  unloaded: 0, // lanchas que han desembarcado (para el objetivo; con las repuestas)
  captured: false,
  launched: false, // las lanchas ya han salido hacia la playa (en tierra: la columna, hacia el frente)
  adv: false, // en tierra: ya ha empezado el avance
  goT: -1, // cuenta atrás hasta que salen (-1: aún no)
  waveT: 0, // cuenta atrás de la oleada de reserva (0: ninguna)
  replace: [], // lanchas por reponer: { lane, t }
  fireT: 0, // tropas bajo fuego (s desde el último impacto)
};
const _al = new THREE.Vector3(),
  _al2 = new THREE.Vector3();
// la costa y la cabeza de playa de cada carril (cada lancha va por el suyo)
const laneCoast = SEA ? LANES.map(x => coastZ(x)) : [];
const beachhead = lane =>
  SEA
    ? { x: LANES[lane], z: laneCoast[lane] - 70 }
    : { x: LANES[lane], z: allies.launched ? ENEMY_MAX_Z + 70 : STAGE_Z }; // en tierra, junto a la base o al frente
// la base enemiga: el puesto de mando del grupo fortress
const hqTarget = () => (MISSION?.rescue ? null : targets.find(t => t.grp === 'fortress' && t.kind === 'edificio'));
// el avance: las tropas salen de la cabeza de playa (o de junto a la base) hacia su objetivo enseguida
const advancing = () => true;
// adónde avanzan: la base enemiga o, en el rescate, los rehenes que esperan más cerca de la base propia
function advanceGoal() {
  if (!MISSION.rescue) {
    const hq = hqTarget();
    return hq && { x: hq.group.position.x, z: hq.group.position.z };
  }
  let best = null;
  for (const p of pendingSites())
    if (!best || Math.hypot(p.x - BASE.x, p.z - BASE.z) < Math.hypot(best.x - BASE.x, best.z - BASE.z)) best = p;
  return best && { x: best.x, z: best.z };
}
// de la columna de la misión (no guarnición ni relevo de una posición, positions.js)
const inColumn = u => !u.hold && !u.relief;
// el río se cruza por el puente de la carretera
const onBridge = (x, z) => SC.river && Math.abs(x - ROAD_X) < 3.6 && Math.abs(z - riverZ(ROAD_X)) < 17;
const blockedWater = (x, z) => inWater(x, z) && !onBridge(x, z);
// en tierra, la columna entera: un tanque y cuatro soldados por carril
function landColumn() {
  for (let l = 0; l < LANES.length; l++)
    for (const [type, ox, oz] of CARGO)
      makeUnit(type, l, ox + rv(2), oz + rv(2), LANES[l] + ox + rv(2), STAGE_Z + oz + rv(2) + 40);
}

function makeBoat(lane, state = 'wait', x = LANES[lane], z = CARRIER.z - CARRIER.len / 2 - 40 - (lane === 1 ? 18 : 0)) {
  const m = boatModel();
  m.g.position.set(x, 0, z);
  scene.add(m.g);
  const b = {
    ...m,
    lane,
    state,
    pos: m.g.position,
    vel: new THREE.Vector3(),
    hp: BOAT_HP,
    t: 0,
    bob: Math.random() * 6,
  };
  b.wrap = allyWrap(b, 1.4);
  allies.boats.push(b);
  return b;
}
// destino de cada unidad: un hueco en formación (ox, oz) alrededor de la cabeza de playa o del puesto de mando
function makeUnit(type, lane, ox, oz, x, z, hp) {
  const m = type === 'tank' ? allyTankModel() : allySoldierModel();
  m.g.position.set(x, 0, z);
  m.g.rotation.y = 0;
  scene.add(m.g);
  const u = {
    ...m,
    type,
    lane,
    ox,
    oz,
    pos: m.g.position,
    vel: new THREE.Vector3(),
    hp: hp ?? ALLY[type].hp,
    alive: true,
    cd: 1 + Math.random() * 2,
    tgt: null,
    scanT: Math.random() * 0.4,
    walk: 0,
    burn: 0,
  };
  u.wrap = allyWrap(u, ALLY[type].hy);
  allies.units.push(u);
  return u;
}
// blanco para enemyShoot (enemies.js): la bala solo puede dar a quien va dirigida
function allyWrap(a, hy) {
  return {
    pos: a.pos,
    vel: a.vel,
    hy,
    get alive() {
      return a.state ? a.state === 'go' || a.state === 'unload' : a.alive;
    },
    hit: d => allyHit(a, d),
  };
}
// y el mismo envoltorio para los enemigos a los que disparan las tropas propias (no cuentan como tuyos)
function enemyWrap(t) {
  return (t.allyWrap ??= {
    pos: t.group.position,
    vel: new THREE.Vector3(),
    hy: Math.min(1.6, t.h * 0.5),
    get alive() {
      return t.alive;
    },
    hit: d => {
      baseKill = true;
      damage(t, d);
      baseKill = false;
    },
  });
}

function allyHit(a, dmg) {
  if (a.state ? a.state === 'sunk' : !a.alive) return;
  a.hp -= dmg;
  allies.fireT = 2;
  emit(fire, _al.copy(a.pos).setY(1.5), _al2.set(0, 2, 0), 0.25, 0.6, 0.2, 1, [1, 0.9, 0.5], [1, 0.4, 0.1]);
  if (a.hp > 0) return;
  if (a.state) {
    // lancha hundida: con su carga, si aún la llevaba; sale otra por el mismo carril
    const loaded = a.state === 'go';
    a.state = 'sunk';
    a.t = 0;
    explode(a.pos.clone().setY(1.5), 2, false);
    if (loaded) {
      allies.replace.push({ lane: a.lane, t: BOAT_REPLACE });
      flashMsg('¡LANCHA DE DESEMBARCO HUNDIDA! · SALE OTRA DEL PORTAAVIONES', C.red, 4);
    }
    return;
  }
  a.alive = false;
  if (a.type === 'tank') {
    explode(a.pos.clone().setY(1.2), 1.6, false);
    a.g.traverse(o => o.isMesh && o.material !== allyRingMat && (o.material = charred));
    a.turret.rotation.set(rv(0.4), rv(1.5), rv(0.3));
    a.turret.position.y += 0.5;
    a.burn = 12;
    flashMsg('TANQUE PROPIO DESTRUIDO', C.red, 2.5);
  } else {
    a.g.rotation.x = Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
    a.g.position.y = 0.18;
    a.body.traverse(o => o.isMesh && (o.material = deadMat));
  }
  a.g.children.find(o => o.material === allyRingMat).visible = false;
}

// ---- oleadas ----
// carga de una lancha al desembarcar: un tanque delante y cuatro soldados detrás
const CARGO = [
  ['tank', 0, 0],
  ['soldier', -8, 12],
  ['soldier', 8, 12],
  ['soldier', -4, 20],
  ['soldier', 4, 20],
];
function unloadBoat(b) {
  for (const [type, ox, oz] of CARGO)
    makeUnit(type, b.lane, ox + rv(2), oz + rv(2), b.pos.x + ox * 0.4 + rv(1.5), b.pos.z - 13 - oz * 0.2);
  allies.unloaded++;
  if (allies.unloaded === BOATS_PER_WAVE) flashMsg('TROPAS EN TIERRA · CABEZA DE PLAYA ESTABLECIDA', C.grn, 4);
  else flashMsg('UNA LANCHA HA DESEMBARCADO', C.grn, 2.5);
  beep(659, 0.2, 'triangle', 0.04);
}
function launchWave() {
  allies.launched = true;
  for (const b of allies.boats) if (b.state === 'wait') b.state = 'go';
  flashMsg('LAS LANCHAS DE DESEMBARCO SALEN HACIA LA PLAYA · CÚBRELAS', C.yel, 4);
  [392, 523].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.045), i * 140));
}

function alliesStep(dt) {
  if (!LANDING) {
    // sin tropas propias en la misión: solo las guarniciones de las posiciones (positions.js)
    for (const u of allies.units) unitStep(u, dt, null);
    alliesThreats(dt);
    return;
  }
  allies.fireT -= dt;
  // en tierra, la columna se acerca al frente y avanza al empezar
  if (!SEA && !missionDone) {
    if (!allies.launched) {
      allies.launched = true;
      flashMsg('LA COLUMNA PROPIA SE ACERCA AL FRENTE', C.yel, 3);
    }
    if (!allies.adv && advancing()) {
      allies.adv = true;
      flashMsg('LAS TROPAS AVANZAN · APÓYALAS', C.yel, 4);
      [392, 523].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.045), i * 140));
    }
  }
  // salida: enseguida
  if (SEA && !allies.launched && !missionDone) {
    if (allies.goT < 0) {
      allies.goT = LAUNCH_DELAY;
      flashMsg('LANCHAS DE DESEMBARCO LISTAS · SALEN EN BREVE', C.yel, 3);
    }
    if (allies.goT >= 0 && (allies.goT -= dt) <= 0) launchWave();
  }
  // lanchas por reponer
  for (let i = allies.replace.length - 1; i >= 0; i--) {
    const r = allies.replace[i];
    if ((r.t -= dt) > 0) continue;
    allies.replace.splice(i, 1);
    if (!allies.captured) makeBoat(r.lane, 'go');
  }
  // oleada de reserva si caen todas las tropas antes de tomar el puesto de mando
  const busy = allies.boats.some(b => b.state === 'go' || b.state === 'unload') || allies.replace.length;
  if (allies.launched && !allies.captured && !busy && !allies.units.some(u => u.alive && inColumn(u))) {
    if (!allies.waveT) {
      allies.waveT = WAVE_RESPAWN;
      flashMsg('SIN TROPAS EN TIERRA · NUEVA OLEADA EN PREPARACIÓN', C.red, 4);
    } else if ((allies.waveT -= dt) <= 0) {
      allies.waveT = 0;
      if (SEA) {
        for (let l = 0; l < LANES.length; l++) makeBoat(l, 'go');
        flashMsg('NUEVA OLEADA DE DESEMBARCO EN CAMINO', C.yel, 4);
      } else {
        landColumn();
        flashMsg('NUEVA COLUMNA EN CAMINO', C.yel, 4);
      }
    }
  }
  for (const b of allies.boats) boatStep(b, dt);
  const adv = advancing(),
    hq = hqTarget(),
    goal = adv ? advanceGoal() : null;
  for (const u of allies.units) unitStep(u, dt, goal);
  alliesThreats(dt);
  // base enemiga tomada: un aliado junto al puesto de mando y ningún enemigo armado cerca
  // (con la guerra de posiciones, la toma la decide positions.js: allí cuentan las tropas, §8.8)
  if (!allies.captured && adv && hq && !POS_ON) {
    const hp = hq.group.position;
    if (
      allies.units.some(u => u.alive && Math.hypot(u.pos.x - hp.x, u.pos.z - hp.z) < CAPTURE_R) &&
      !hostileNear(hp.x, hp.z)
    ) {
      allies.captured = true;
      flashMsg('BASE ENEMIGA TOMADA', C.grn, 4);
      [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.05), i * 100));
    }
  }
}

function boatStep(b, dt) {
  b.bob += dt;
  b.t += dt;
  if (b.state === 'sunk') {
    // se hunde y desaparece
    b.pos.y -= dt * 0.8;
    b.g.rotation.z = Math.min(0.5, b.g.rotation.z + dt * 0.1);
    if (b.t < 4 && Math.random() < 0.3)
      emit(smoke, _al.copy(b.pos).setY(1), _al2.set(rv(1), 3, rv(1)), 2, 1.5, 4, 0.5, [0.2, 0.2, 0.2]);
    if (b.pos.y < -4) b.g.visible = false;
    return;
  }
  b.pos.y = Math.sin(b.bob * 1.3) * 0.15;
  b.g.rotation.x = Math.sin(b.bob * 0.9) * 0.02;
  if (b.state === 'go') {
    const tz = laneCoast[b.lane] + 11,
      dz = tz - b.pos.z,
      dx = LANES[b.lane] - b.pos.x;
    const d = Math.hypot(dx, dz);
    if (d < 1) {
      b.state = 'unload';
      b.t = 0;
      b.vel.set(0, 0, 0);
    } else {
      const sp = Math.min(BOAT_SPEED, d * 0.5 + 1);
      b.vel.set((dx / d) * sp, 0, (dz / d) * sp);
      b.pos.addScaledVector(b.vel, dt);
      b.g.rotation.y = angleTo(b.g.rotation.y, Math.atan2(-dx, -dz), dt);
      if (Math.random() < 0.25)
        emit(
          smoke,
          _al.copy(b.pos).add(_al2.set(rv(3), 0.3, 10)),
          _al2.set(rv(1), 0.5, 2),
          1.5,
          1.2,
          3,
          0.4,
          [0.92, 0.95, 0.96],
        );
    }
  } else if (b.state === 'unload') {
    b.ramp.rotation.x = THREE.MathUtils.damp(b.ramp.rotation.x, -1.3, 3, dt);
    if (b.t > 1.2 && !b.done) {
      b.done = true;
      unloadBoat(b);
    }
    if (b.t > 5) b.state = 'back';
  } else if (b.state === 'back') {
    b.ramp.rotation.x = THREE.MathUtils.damp(b.ramp.rotation.x, 0, 3, dt);
    b.vel.set(0, 0, BOAT_SPEED * Math.min(1, b.t / 6));
    b.pos.addScaledVector(b.vel, dt);
    if (b.pos.z > CARRIER.z - CARRIER.len / 2 - 60) b.g.visible = false;
  }
}

// las tropas: se mueven a su hueco y disparan a lo que tengan a tiro
const BLOCKED = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8];
function unitStep(u, dt, goal) {
  if (!u.alive) {
    if (u.burn > 0 && (u.burn -= dt) > 0 && Math.random() < 0.3)
      emit(smoke, _al.copy(u.pos).setY(1.5), _al2.set(rv(0.8) + 1, 3, rv(0.8)), 3, 1.4, 5, 0.45, [0.2, 0.2, 0.2]);
    return;
  }
  const A = ALLY[u.type],
    sp = A.speed * (SEA ? 1 : 1.5); // en tierra, el camino es largo: a paso ligero
  u.cd -= dt;
  // blanco: el enemigo más cercano a tiro (se revisa cada 0,4 s)
  if ((u.scanT -= dt) <= 0) {
    u.scanT = 0.4;
    u.tgt = null;
    let best = A.range;
    for (const t of targets) {
      if (!t.alive || t.air || !ALLY_TARGETS.has(t.kind)) continue;
      const d = Math.hypot(t.group.position.x - u.pos.x, t.group.position.z - u.pos.z);
      if (d < best) ((best = d), (u.tgt = t));
    }
  }
  if (u.tgt && !u.tgt.alive) u.tgt = null;
  let moving = false;
  if (u.tgt) {
    // combate parado: el tanque gira la torreta, el soldado se encara
    const gp = u.tgt.group.position,
      yaw = Math.atan2(-(gp.x - u.pos.x), -(gp.z - u.pos.z));
    if (u.type === 'tank') u.turret.rotation.y = angleTo(u.turret.rotation.y, yaw - u.g.rotation.y, 1.2 * dt);
    else u.g.rotation.y = angleTo(u.g.rotation.y, yaw, 4 * dt);
    const aimed = u.type === 'tank' ? angleDiff(u.turret.rotation.y + u.g.rotation.y, yaw) < 0.1 : true;
    if (u.cd <= 0 && aimed) {
      u.cd = A.cd * (0.8 + Math.random() * 0.4);
      if (u.type === 'tank') {
        u.g.updateMatrixWorld(true);
        u.turret.localToWorld(_al.set(0, 0.35, -4.7));
        for (let i = 0; i < 6; i++)
          emit(smoke, _al, _al2.set(rv(2), 1 + Math.random(), rv(2)), 1.2, 1, 3, 0.5, [0.7, 0.68, 0.62]);
        if (u.pos.distanceTo(S.pos) < 300) noise(0.4, 0.12, 900, 80);
      } else _al.copy(u.pos).setY(1.4);
      enemyShoot(_al, A.bullet, A.spread, A.dmg, A.shell, enemyWrap(u.tgt), allyTracerMat);
    }
  } else {
    // a su hueco: en la cabeza de playa (o junto a la base) o, en el avance, al sur de su objetivo
    let gx, gz;
    if (u.hold) {
      // de guarnición en una posición (positions.js): a su sitio en ella
      gx = u.hold.x + u.ox;
      gz = u.hold.z + u.oz;
    } else if (u.dest) {
      // relevo en camino (positions.js): detrás de la unidad a la que sigue o esperando cerca de la posición
      gx = u.dest.x + u.ox;
      gz = u.dest.z + u.oz;
    } else if (goal) {
      gx = goal.x + (u.lane - 1) * 22 + u.ox * 0.6;
      gz = goal.z + 26 + u.oz * 0.6;
    } else {
      const bh = beachhead(u.lane);
      gx = bh.x + u.ox;
      gz = bh.z + u.oz;
    }
    // con el río por medio, primero al puente y por él, en fila
    // (bridgeWay, armor.js; cada una algo a un lado, según su sitio en la columna)
    const bw = bridgeWay(u.pos.x, u.pos.z, gx, gz);
    if (bw) {
      gx = bw.x + THREE.MathUtils.clamp(u.ox * 0.15, -1.5, 1.5);
      gz = bw.z;
    }
    const dx = gx - u.pos.x,
      dz = gz - u.pos.z,
      d = Math.hypot(dx, dz);
    // → requirements.md §8.7 Coordinación del bando propio
    // bajo fuego, en el avance, por turnos de 6 s: los carriles pares avanzan mientras los impares se paran
    // a cubrirlos, y al revés
    const cover = goal && inColumn(u) && allies.fireT > 0 && (Math.floor(missionTime / 6) + u.lane) % 2 === 1;
    if (d > 3 && !cover) {
      // rodea edificios y no se mete en el agua (los árboles los atraviesa)
      const base = Math.atan2(-dx, -dz);
      for (const k of BLOCKED) {
        const h = base + k,
          nx = u.pos.x - Math.sin(h) * sp * dt * 8,
          nz = u.pos.z - Math.cos(h) * sp * dt * 8;
        const o = obstacleAt(nx, nz, u.type === 'tank' ? 2.5 : 0.6);
        if (
          (o && !o.tree) ||
          blockedWater(nx, nz) ||
          blockedWater(u.pos.x - Math.sin(h) * 0.5, u.pos.z - Math.cos(h) * 0.5)
        )
          continue;
        u.vel.set(-Math.sin(h) * sp, 0, -Math.cos(h) * sp);
        u.pos.addScaledVector(u.vel, dt);
        u.g.rotation.y = angleTo(u.g.rotation.y, h, (u.type === 'tank' ? 1.2 : 5) * dt);
        if (u.type === 'tank') u.turret.rotation.y = angleTo(u.turret.rotation.y, 0, 0.8 * dt);
        moving = true;
        break;
      }
    }
  }
  if (!moving) u.vel.set(0, 0, 0);
  if (u.type === 'soldier') {
    if (moving) {
      u.walk += dt * 8;
      u.legs[0].rotation.x = Math.sin(u.walk) * 0.5;
      u.legs[1].rotation.x = -Math.sin(u.walk) * 0.5;
    } else for (const leg of u.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
  }
}

// fuego enemigo contra las lanchas y las tropas (aparte del que te dispara a ti)
function alliesThreats(dt) {
  if (!allies.launched && !allies.units.length) return; // (las guarniciones, aunque no haya tropas)
  const list = [
    ...allies.boats.filter(b => b.state === 'go' || b.state === 'unload'),
    ...allies.units.filter(u => u.alive),
  ];
  if (!list.length) return;
  for (const t of targets) {
    if (!t.alive || t.fighter) continue;
    const f = ALLY_FIRE[t.kind];
    if (!f || holdFire(t) || (t.alCd = (t.alCd ?? Math.random() * f.cd) - dt) > 0) continue;
    const gp = t.group.position;
    let best = null,
      bestD = f.range;
    for (const a of list) {
      const d = Math.hypot(a.pos.x - gp.x, a.pos.z - gp.z);
      if (d < bestD) ((bestD = d), (best = a));
    }
    if (!best) {
      t.alCd = 0.5;
      continue;
    }
    t.alCd = f.cd * (0.8 + Math.random() * 0.5) * D().rate;
    if (t.turret && t.kind === 'tanque')
      t.turret.rotation.y = Math.atan2(-(best.pos.x - gp.x), -(best.pos.z - gp.z)) - t.group.rotation.y;
    _al.copy(gp);
    _al.y += f.y;
    enemyShoot(_al, f.speed, f.spread * D().acc, f.dmg, !!f.shell, best.wrap);
  }
}

// ---- estado para el HUD, los mapas y el relevo de aeronave ----
function landingStatus() {
  if (!LANDING || allies.captured || missionDone) return '';
  const fire = allies.fireT > 0 ? ' · ¡BAJO FUEGO!' : '';
  if (allies.boats.some(b => b.state === 'go')) return `LANCHAS DE DESEMBARCO EN CAMINO · CÚBRELAS${fire}`;
  if (!allies.units.some(u => u.alive && inColumn(u))) return '';
  return advancing()
    ? MISSION.rescue
      ? `TROPAS AVANZANDO HACIA LOS REHENES · APÓYALAS${fire}`
      : `TROPAS AVANZANDO HACIA LA BASE ENEMIGA · APÓYALAS${fire}`
    : SEA
      ? `TROPAS EN LA PLAYA · DESTRUYE LAS DEFENSAS${fire}`
      : '';
}
// lo visible de las fuerzas propias para los mapas: [{x, z, boat}]
const allyMarks = () => [
  ...allies.boats.filter(b => b.g.visible && b.state !== 'sunk').map(b => ({ x: b.pos.x, z: b.pos.z, boat: true })),
  ...allies.units.filter(u => u.alive).map(u => ({ x: u.pos.x, z: u.pos.z, tank: u.type === 'tank' })),
];
function alliesState() {
  return {
    unloaded: allies.unloaded,
    captured: allies.captured,
    launched: allies.launched,
    adv: allies.adv,
    goT: allies.goT,
    waveT: allies.waveT,
    replace: allies.replace,
    // las que aún llevan la carga (una que estaba bajando la rampa vuelve a desembarcar)
    boats: allies.boats
      .filter(b => b.state === 'wait' || b.state === 'go' || (b.state === 'unload' && !b.done))
      .map(b => ({ lane: b.lane, state: b.state === 'wait' ? 'wait' : 'go', x: b.pos.x, z: b.pos.z, hp: b.hp })),
    units: allies.units
      .filter(u => u.alive)
      .map(u => ({
        type: u.type,
        lane: u.lane,
        ox: u.ox,
        oz: u.oz,
        x: u.pos.x,
        z: u.pos.z,
        hp: u.hp,
        hold: u.hold ?? null,
        post: u.post ?? null,
        postKind: u.postKind ?? null,
        relief: u.relief ?? null,
      })),
  };
}
function alliesRestore(st) {
  for (const b of allies.boats) scene.remove(b.g);
  for (const u of allies.units) scene.remove(u.g);
  allies.boats = [];
  allies.units = [];
  if (LANDING) {
    Object.assign(allies, {
      unloaded: st.unloaded,
      captured: st.captured,
      launched: st.launched,
      adv: st.adv,
      goT: st.goT,
      waveT: st.waveT,
      replace: st.replace,
    });
    for (const b of st.boats) makeBoat(b.lane, b.state, b.x, b.z).hp = b.hp;
  }
  // (las guarniciones de las posiciones, también sin tropas en la misión)
  for (const u of st.units)
    Object.assign(makeUnit(u.type, u.lane, u.ox, u.oz, u.x, u.z, u.hp), {
      hold: u.hold,
      post: u.post,
      postKind: u.postKind,
      relief: u.relief,
    });
}

// las lanchas esperan junto al portaaviones desde el principio; en tierra, la columna junto a la base
if (SEA) for (let l = 0; l < LANES.length; l++) makeBoat(l);
else if (LANDING) landColumn();
