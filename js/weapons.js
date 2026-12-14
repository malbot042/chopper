// APACHE · A-10 — Armas: cañón, cohetes, misiles y bombas
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ARMAS
// en el A-10 el misil guiado (Maverick) usa la lógica del Hellfire; los del F-14 son aire-aire
const ROCKETS = F14
  ? [
      { id: 'aim9', name: 'AIM-9 SIDEWINDER', cooldown: 0.6 },
      { id: 'aim7', name: 'AIM-7 SPARROW', cooldown: 1.0 },
      { id: 'aim54', name: 'AIM-54 PHOENIX', cooldown: 1.5 },
    ]
  : PLANE
    ? [
        { id: 'hydra', name: 'HYDRA 70', cooldown: 0.09 },
        { id: 'hellfire', name: 'MAVERICK', cooldown: 0.8 },
        { id: 'bomb', name: 'MK-82', cooldown: 0.35 },
      ]
    : [
        { id: 'hydra', name: 'HYDRA 70', cooldown: 0.11 },
        { id: 'hellfire', name: 'HELLFIRE', cooldown: 0.9 },
        { id: 'cluster', name: 'RACIMO', cooldown: 1.0 },
      ];
const AMMO_MAX = F14
  ? { gun: 675, aim9: 4, aim7: 4, aim54: 2, flare: 30 }
  : PLANE
    ? { gun: 1150, hydra: 28, hellfire: 6, bomb: 10, flare: 30 }
    : { gun: 1200, hydra: 38, hellfire: 8, cluster: 6, flare: 20 };
// GAU-8: proyectiles explosivos de 30 mm, con metralla al impactar (splash: radio y daño)
const GUN = F14
  ? { rate: 40, dmg: 6, muzzle: [-0.5, 0.1, -5.0], hitR: 0.9, splashR: 1.5, splash: 4 } // M61 Vulcan de 20 mm
  : PLANE
    ? { rate: 30, dmg: 11, muzzle: [0, -0.42, -5.2], hitR: 0.7, splashR: 3.2, splash: 12 }
    : { rate: 14, dmg: 7, muzzle: [0, -0.95, -3.25], hitR: 0.5, splashR: 2.4, splash: 11 }; // M230 de 30 mm, también explosivo
// misiles aire-aire del F-14: alcance de fijación (m), cono (rad), velocidad máxima (m/s), giro (1/s),
// vida (s) y daño. Se guían solos al blanco fijado; los cazas enemigos pueden desviarlos con bengalas.
const AAM = {
  aim9: { range: 700, cone: 0.5, max: 190, turn: 6.5, life: 5, dmg: 260 },
  aim7: { range: 1200, cone: 0.3, max: 210, turn: 4, life: 8, dmg: 320 },
  aim54: { range: 1900, cone: 0.18, max: 230, turn: 2.6, life: 13, dmg: 420 },
};
const ammo = { ...AMMO_MAX };
// arma seleccionada: gunSel = cañón; si no, ROCKETS[rocketSel]. Espacio dispara la seleccionada.
let gunSel = true,
  rocketSel = 0,
  gunCd = 0,
  rocketCd = 0,
  podSide = 1,
  shake = 0,
  kills = 0,
  lockTarget = null,
  rearming = false,
  rearmAcc = 0,
  atBase = false;
// i: 0 cañón, 1..3 armas del soporte
function selectWeapon(i) {
  if (i === 0 ? gunSel : !gunSel && rocketSel === i - 1) return;
  gunSel = i === 0;
  if (i > 0) rocketSel = i - 1;
  beep(660, 0.06, 'square', 0.04, 880);
}

// geometrías y materiales compartidos
const tracerGeo = new THREE.BoxGeometry(0.1, 0.1, 2.2);
const tracerMat = new THREE.MeshBasicMaterial({ color: '#fff1a0' });
const rocketGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6).rotateX(Math.PI / 2);
const missileGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.7, 8).rotateX(Math.PI / 2);
const bombletGeo = new THREE.SphereGeometry(0.18, 6, 4);
const bombGeo = new THREE.CapsuleGeometry(0.2, 0.9, 4, 8).rotateX(Math.PI / 2);
const rocketMat = new THREE.MeshStandardMaterial({ color: '#dcd8c8', roughness: 0.5, metalness: 0.3 });
const glowGeo = new THREE.SphereGeometry(0.22, 6, 4);
const glowMat = new THREE.MeshBasicMaterial({ color: '#ffc060' });

const bullets = Array.from({ length: 90 }, () => {
  const m = new THREE.Mesh(tracerGeo, tracerMat);
  m.visible = false;
  scene.add(m);
  return { m, vel: new THREE.Vector3(), life: 0 };
});
const rockets = [];

// retícula de la ametralladora y de los cohetes, en el suelo
const reticleMat = new THREE.MeshBasicMaterial({
  color: '#fff36a',
  transparent: true,
  opacity: 0.95,
  depthTest: false,
});
const outlineMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.55, depthTest: false });
for (const m of [reticleMat, outlineMat])
  Object.assign(m, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const RS = PLANE ? 1.8 : 1.15; // el A-10 vuela más alto: retículas mayores
const gunReticle = new THREE.Mesh(new THREE.RingGeometry(0.85 * RS, 1.2 * RS, 32), reticleMat);
const rocketReticle = new THREE.Mesh(new THREE.RingGeometry(1.55 * RS, 1.95 * RS, 4), reticleMat.clone());
rocketReticle.material.opacity = 0.8;
gunReticle.add(new THREE.Mesh(new THREE.CircleGeometry(0.22 * RS, 12), reticleMat)); // punto central
for (const [m, r0, r1, seg] of [
  [gunReticle, 0.62, 1.45, 32],
  [rocketReticle, 1.3, 2.25, 4],
]) {
  const o = new THREE.Mesh(new THREE.RingGeometry(r0 * RS, r1 * RS, seg), outlineMat);
  o.renderOrder = 9;
  o.position.z = -0.01;
  m.add(o);
}
gunReticle.children[0].renderOrder = 11;
const lockRing = new THREE.Mesh(
  new THREE.RingGeometry(3.4, 3.9, 4),
  new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.9, depthTest: false }),
);
for (const m of [gunReticle, rocketReticle, lockRing]) {
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 10;
  scene.add(m);
}

// luz del fogonazo de las explosiones
const flash = new THREE.PointLight('#ffb060', 0, 0, 1.6);
scene.add(flash);
// cráteres
const craterMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.45, depthWrite: false });
const craters = Array.from({ length: 80 }, () => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), craterMat);
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  scene.add(m);
  return m;
});
let craterNext = 0;

// Puntería. Cada arma dispara en una dirección que depende solo de la aeronave (rumbo y ángulo de picado),
// y la retícula se coloca donde de verdad impactará, simulando la misma trayectoria que el proyectil
// (predictGun / predictRocket): así la retícula es exacta.
//  · Vistas cenitales: el picado apunta a un punto a cierta distancia por delante, que crece con la altitud.
//  · Persecución: un picado suave, menor que el ángulo con que la cámara ve la aeronave (≈20° Apache,
//    ≈17° A-10); así el impacto cae en el suelo por delante de la aeronave en pantalla, nunca tapado por ella.
const DEG = Math.PI / 180;
const aimAheadDist = gun =>
  gun ? (PLANE ? 34 + S.pos.y * 0.8 : 16 + S.pos.y * 0.55) : PLANE ? 50 + S.pos.y * 0.9 : 26 + S.pos.y * 0.6;
function aimDir(from, gun, out) {
  if (F14)
    return out
      .copy(fwd)
      .setY(Math.sin(S.pitch) * 2)
      .normalize(); // caza: por donde apunta el morro
  if (camMode !== 2) {
    const d = aimAheadDist(gun);
    return out
      .set(S.pos.x + fwd.x * d, 0, S.pos.z + fwd.z * d)
      .sub(from)
      .normalize();
  }
  const h = Math.max(0, S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0));
  const dive =
    (PLANE ? THREE.MathUtils.clamp(5 + h * 0.08, 5, 9) : THREE.MathUtils.clamp(6 + h * 0.1, 6, 11)) - (gun ? 0 : 1);
  const c = Math.cos(dive * DEG);
  return out.set(fwd.x * c, -Math.sin(dive * DEG), fwd.z * c);
}
const BULLET_SPEED = F14 ? 280 : 160,
  BULLET_LIFE = 1.6,
  BULLET_DROP = 6,
  SIM_DT = 1 / 120;
const _sp = new THREE.Vector3(),
  _sv = new THREE.Vector3();
// dónde toca el suelo (o un obstáculo) la ráfaga; null si cae fuera de alcance
function predictGun(out) {
  const p = body.localToWorld(_sp.set(...GUN.muzzle));
  const v = aimDir(p, true, _sv).multiplyScalar(BULLET_SPEED).add(S.vel);
  for (let t = 0; t < BULLET_LIFE; t += SIM_DT) {
    v.y -= BULLET_DROP * SIM_DT;
    p.addScaledVector(v, SIM_DT);
    const gh = groundHeightAt(p.x, p.z, 0);
    if (p.y <= gh) return out.set(p.x, gh, p.z);
  }
  return null;
}
// F-14: punto de la ráfaga en el aire, a t segundos de vuelo (misma caída que en weaponsStep)
function predictGunAt(t, out) {
  const p = body.localToWorld(out.set(...GUN.muzzle));
  const v = aimDir(p, true, _sv).multiplyScalar(BULLET_SPEED).add(S.vel);
  return p.addScaledVector(v, t).setY(p.y - 0.5 * BULLET_DROP * t * t);
}
// F-14: caza más cercano a la línea de tiro (para la mira de adelanto) y dónde estará cuando lleguen
// las balas; hit: dentro de la ayuda de puntería de fireGun, la ráfaga va a por él
const PIPPER_RANGE = 900,
  PIPPER_CONE = 0.35,
  PIPPER_FREE = 350; // m por delante a los que flota la mira sin blanco
function gunAirTarget(out) {
  const muzzle = body.localToWorld(_sp.set(...GUN.muzzle));
  aimDir(muzzle, true, _sv);
  let best = null,
    bestA = PIPPER_CONE,
    bestD = 0;
  for (const t of targets) {
    if (!t.alive || !t.air) continue;
    const d = muzzle.distanceTo(t.group.position);
    if (d > PIPPER_RANGE) continue;
    const a = _w.copy(t.group.position).sub(muzzle).normalize().angleTo(_sv);
    if (a < bestA) ((bestA = a), (best = t), (bestD = d));
  }
  if (!best) return null;
  const tt = bestD / BULLET_SPEED;
  out.set(
    best.group.position.x + best.vx * tt,
    best.group.position.y + (best.vy ?? 0) * tt,
    best.group.position.z + best.vz * tt,
  );
  return { t: best, hit: bestA < 0.12 && bestD < 450 };
}
// lo mismo para los cohetes (misma aceleración y caída que en weaponsStep)
function predictRocket(out) {
  const p = body.localToWorld(_sp.set(0, PLANE ? -0.8 : -0.38, PLANE ? -0.25 : -0.35));
  const dir = aimDir(p, false, _sv);
  let speed = 25 + Math.max(0, S.vel.dot(fwd));
  for (let t = 0; t < 7; t += SIM_DT) {
    speed = Math.min(130, speed + 170 * SIM_DT);
    dir.y -= 0.05 * SIM_DT;
    dir.normalize();
    p.addScaledVector(dir, speed * SIM_DT).addScaledVector(wind, WIND_DRIFT * SIM_DT);
    const gh = groundHeightAt(p.x, p.z, 0);
    if (p.y <= gh) return out.set(p.x, gh, p.z);
  }
  return null;
}

function fireGun() {
  const b = bullets.find(b => b.life <= 0);
  if (!b) return;
  heli.updateMatrixWorld();
  const muzzle = body.localToWorld(_p.set(...GUN.muzzle));
  aimDir(muzzle, true, _v);
  // ayuda contra helicópteros: si hay uno cerca de la línea de tiro, la ráfaga va a por él
  let best = null,
    bestA = F14 ? 0.12 : 0.2;
  for (const t of targets) {
    if (!t.alive || !t.air) continue;
    const d = muzzle.distanceTo(t.group.position);
    if (d > (F14 ? 450 : 320)) continue;
    const a = _w.copy(t.group.position).sub(muzzle).normalize().angleTo(_v);
    if (a < bestA) ((bestA = a), (best = t));
  }
  if (best) {
    const tt = muzzle.distanceTo(best.group.position) / BULLET_SPEED;
    _v.set(
      best.group.position.x + best.vx * tt,
      best.group.position.y + (best.vy ?? 0) * tt + 3 * tt * tt,
      best.group.position.z + best.vz * tt,
    )
      .sub(muzzle)
      .normalize();
  }
  _v.x += rv(0.018);
  _v.y += rv(0.012);
  _v.z += rv(0.018);
  b.m.position.copy(muzzle);
  b.vel.copy(_v.normalize()).multiplyScalar(BULLET_SPEED).add(S.vel);
  b.life = BULLET_LIFE;
  b.m.visible = true;
  ammo.gun--;
  emit(fire, muzzle, S.vel, 0.05, 1.4, 0.4, 0.9, [1, 0.85, 0.4]); // fogonazo
  noise(0.07, 0.09, 2400, 600);
}

function launch(type, pos, dir, speed, target = null) {
  const geo =
    type === 'hellfire' || AAM[type]
      ? missileGeo
      : type === 'bomblet'
        ? bombletGeo
        : type === 'bomb'
          ? bombGeo
          : rocketGeo;
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(geo, rocketMat));
  if (type !== 'bomblet' && type !== 'bomb') {
    const g = new THREE.Mesh(glowGeo, glowMat);
    g.position.z = type === 'hellfire' || AAM[type] ? 0.95 : 0.65;
    obj.add(g);
  }
  obj.position.copy(pos);
  scene.add(obj);
  const r = {
    type,
    obj,
    pos: obj.position,
    dir: dir.clone(),
    speed,
    vel: dir.clone().multiplyScalar(speed),
    age: 0,
    target,
  };
  rockets.push(r);
  return r;
}

function fireRocket() {
  const type = ROCKETS[rocketSel].id;
  if (ammo[type] <= 0) {
    if (rocketCd <= 0) {
      beep(180, 0.12, 'square', 0.05);
      rocketCd = 0.3;
    }
    return;
  }
  heli.updateMatrixWorld();
  podSide = -podSide;
  const pod = body.localToWorld(
    F14
      ? new THREE.Vector3(podSide * (type === 'aim9' ? 1.9 : 0.55), -0.45, -0.4)
      : PLANE
        ? new THREE.Vector3(podSide * { hydra: 4.6, hellfire: 3.6, bomb: 2.6 }[type], -0.8, -0.25)
        : type === 'hellfire'
          ? new THREE.Vector3(podSide * 1.05, -0.42, -0.4)
          : new THREE.Vector3(podSide * 1.6, -0.38, -0.35),
  );
  if (type === 'bomb') {
    // la bomba cae con la inercia del avión
    const b = launch('bomb', pod, fwd, S.speed);
    b.vel.copy(S.vel).add(_v.set(0, -2, 0));
    ammo.bomb--;
    rocketCd = ROCKETS[rocketSel].cooldown;
    noise(0.15, 0.1, 900, 300);
    return;
  }
  const dir = aimDir(pod, false, new THREE.Vector3());
  const vf = S.vel.dot(fwd);
  // aire-aire: sale en la dirección del avión (con su velocidad) hacia el blanco fijado, si lo hay
  if (AAM[type]) dir.copy(fwd).setY(Math.sin(S.pitch)).normalize();
  launch(
    type,
    pod,
    dir,
    AAM[type] ? S.speed + 20 : 25 + Math.max(0, vf),
    type === 'hellfire' || AAM[type] ? lockTarget : null,
  );
  ammo[type]--;
  rocketCd = ROCKETS[rocketSel].cooldown;
  for (let i = 0; i < 6; i++)
    emit(smoke, pod, _v.set(rv(2), rv(1), rv(2)).add(S.vel), 0.8, 0.8, 2.5, 0.5, [0.8, 0.8, 0.78]);
  noise(type === 'hellfire' || AAM[type] ? 0.7 : 0.35, 0.18, 3000, 400);
  if (type === 'hellfire' || AAM[type]) beep(220, 0.4, 'sawtooth', 0.03, 110);
}

function explode(p, power, doDamage = true) {
  if (doDamage) checkCollateral(p); // nuestras armas: ¿dentro de un pueblo?
  const n = Math.round(30 * power);
  for (let i = 0; i < n; i++) {
    randomDir(_v).multiplyScalar((4 + Math.random() * 8) * power);
    _v.y = Math.abs(_v.y) * 0.8 + 1;
    emit(
      fire,
      p,
      _v,
      0.35 + Math.random() * 0.4,
      (2 + Math.random() * 2) * power,
      0.6,
      1,
      [1, 0.85, 0.45],
      [0.9, 0.25, 0.05],
      -2,
      4,
    );
  }
  for (let i = 0; i < n * 0.7; i++) {
    randomDir(_v).multiplyScalar(3 * power);
    _v.y = Math.abs(_v.y) + 2 + Math.random() * 3;
    const g = 0.18 + Math.random() * 0.15;
    emit(
      smoke,
      p,
      _v,
      1.8 + Math.random() * 1.8,
      1.5 * power,
      (5 + Math.random() * 3) * power,
      0.55,
      [g, g * 0.95, g * 0.9],
      [g + 0.25, g + 0.22, g + 0.18],
      -0.6,
      1.5,
    );
  }
  for (let i = 0; i < 25 * power; i++) {
    randomDir(_v).multiplyScalar(15 + Math.random() * 18);
    _v.y = Math.abs(_v.y) + 4;
    emit(fire, p, _v, 0.4 + Math.random() * 0.5, 0.35, 0.2, 1, [1, 0.9, 0.6], [1, 0.4, 0.1], 25, 1);
  }
  flash.position.set(p.x, p.y + 3, p.z);
  flash.intensity = Math.max(flash.intensity, 2500 * power);
  const gh = groundHeightAt(p.x, p.z, 0);
  if (p.y < gh + 1.5) {
    const c = craters[(craterNext = (craterNext + 1) % craters.length)];
    c.visible = true;
    c.position.set(p.x, gh + 0.03 + craterNext * 0.0004, p.z);
    c.scale.setScalar(1.2 * power + Math.random() * 0.5);
  }
  const dist = p.distanceTo(S.pos);
  shake = Math.max(shake, THREE.MathUtils.clamp(0.9 * power * (1 - dist / 90), 0, 1.2));
  noise(
    0.9 * Math.min(1.5, power),
    0.45 * Math.min(1, power) * THREE.MathUtils.clamp(1.4 - dist / 120, 0.25, 1),
    1400,
    60,
  );
  if (doDamage) damageArea(p, 2.5 + 2.2 * power, 60 * power);
}

// F-14: blanco aéreo más centrado dentro del alcance y del cono del misil elegido (en 3D)
function findAirLock(type) {
  const m = AAM[type];
  let best = null,
    bestScore = Infinity;
  for (const t of targets) {
    if (!t.alive || !t.air) continue;
    _w.copy(t.group.position).sub(S.pos);
    const d = _w.length();
    if (d > m.range || d < 30) continue;
    const ang = Math.acos(THREE.MathUtils.clamp((_w.x * fwd.x + _w.z * fwd.z) / Math.hypot(_w.x, _w.z), -1, 1));
    const elev = Math.abs(Math.atan2(_w.y, Math.hypot(_w.x, _w.z)));
    if (ang > m.cone || elev > 0.6) continue;
    const score = d * (1 + ang * 4);
    if (score < bestScore) ((bestScore = score), (best = t));
  }
  return best;
}
function findLock() {
  if (F14) return gunSel ? null : findAirLock(ROCKETS[rocketSel].id);
  let best = null,
    bestScore = Infinity;
  for (const t of targets) {
    if (!t.alive || t.kind === 'soldado' || t.kind === 'rehén' || t.kind === 'civil') continue;
    const dx = t.group.position.x - S.pos.x,
      dz = t.group.position.z - S.pos.z,
      d = Math.hypot(dx, dz);
    const pref = t.site === prefSite; // el preferente se fija antes, más lejos y más de lado
    if (d > (PLANE ? 280 : 150) * (pref ? 1.3 : 1) || d < 8) continue;
    const ang = Math.acos(THREE.MathUtils.clamp((dx * fwd.x + dz * fwd.z) / d, -1, 1));
    if (ang > (pref ? 0.8 : 0.55)) continue;
    const score = d * (1 + ang * 3) * (pref ? 0.1 : 1);
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

// Convoy: avanza por su ruta de ida y vuelta; al llegar a un extremo todos dan la vuelta a la vez
let simTick = 0;
function convoyStep(t, dt) {
  const c = t.convoy,
    [x0, z0, ux, uz, len] = c.route;
  if (c.tick !== simTick) {
    c.tick = simTick;
    if (c.turn > 0) c.turn -= dt;
    else {
      c.s += t.speed * c.dir * dt;
      if (c.s > len - 18 || c.s < 18) {
        c.s = THREE.MathUtils.clamp(c.s, 18, len - 18);
        c.dir *= -1;
        c.turn = 2.6;
      }
    }
  }
  const d = c.s + t.ro;
  t.group.position.x = (x0 + ux * d) * MX;
  t.group.position.z = z0 + uz * d;
  const want = Math.atan2(-ux * MX * c.dir, -uz * c.dir);
  t.group.rotation.y = angleTo(t.group.rotation.y, want, 1.3 * dt);
}

function weaponsStep(dt) {
  gunCd -= dt;
  rocketCd -= dt;
  if (!S.dead && gunSel && held('Space') && gunCd <= 0 && ammo.gun > 0) {
    fireGun();
    gunCd = 1 / GUN.rate;
  }
  if (!S.dead && !gunSel && held('Space') && rocketCd <= 0) fireRocket();

  // camiones que circulan por la carretera
  simTick++;
  for (const t of targets) {
    if (!t.alive || !t.speed || t.fighter) continue; // los cazas vuelan solos (fighters.js)
    if (t.mover) {
      moverStep(t, dt); // refuerzos en marcha (events.js)
      continue;
    }
    if (t.convoy) {
      convoyStep(t, dt);
      continue;
    }
    t.group.position.z += t.speed * dt;
    if (t.group.position.z > ENEMY_MAX_Z) t.group.position.z = -HALF + 10; // no entran en la base
    if (t.group.position.z < -HALF + 10) t.group.position.z = ENEMY_MAX_Z;
  }

  // balas
  for (const b of bullets) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const p = b.m.position;
    b.vel.y -= BULLET_DROP * dt;
    p.addScaledVector(b.vel, dt);
    b.m.lookAt(p.x + b.vel.x, p.y + b.vel.y, p.z + b.vel.z);
    const t = hitTarget(p, GUN.hitR);
    const gh = groundHeightAt(p.x, p.z, 0);
    if (t || p.y <= gh) {
      if (t) {
        damage(t, GUN.dmg);
        for (let i = 0; i < 4; i++)
          emit(fire, p, randomDir(_v).multiplyScalar(10), 0.25, 0.3, 0.1, 1, [1, 0.9, 0.5], [1, 0.4, 0.1], 20);
        if (Math.random() < 0.3) noise(0.05, 0.05, 5000, 2000);
      } else {
        p.y = gh + 0.1;
        for (let i = 0; i < 2; i++)
          emit(smoke, p, _v.set(rv(1.5), 1.5 + Math.random() * 2, rv(1.5)), 0.7, 0.5, 1.8, 0.5, [0.78, 0.68, 0.5]);
        emit(fire, p, _v.set(0, 0, 0), PLANE ? 0.12 : 0.06, PLANE ? 2.2 : 0.9, 0.3, 0.8, [1, 0.8, 0.4]);
        damageArea(p, GUN.splashR, GUN.splash);
      }
      b.life = 0;
    }
    if (b.life <= 0) b.m.visible = false;
  }

  // cohetes, misiles y submuniciones
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.age += dt;
    if (r.type === 'bomblet' || r.type === 'bomb') {
      r.vel.y -= 22 * dt;
      r.pos.addScaledVector(r.vel, dt).addScaledVector(wind, WIND_DRIFT * dt); // el viento arrastra
      if (r.type === 'bomb') r.obj.lookAt(r.pos.x + r.vel.x, r.pos.y + r.vel.y, r.pos.z + r.vel.z);
    } else {
      if (AAM[r.type]) {
        // aire-aire: acelera hasta su máxima y gira hacia el punto de intercepción del blanco
        const m = AAM[r.type];
        r.speed = Math.min(m.max, r.speed + 120 * dt);
        if (r.target?.alive && r.age > 0.15) {
          const tp = r.target.group.position,
            tt = tp.distanceTo(r.pos) / r.speed;
          _v.set(tp.x + (r.target.vx ?? 0) * tt, tp.y + (r.target.vy ?? 0) * tt, tp.z + (r.target.vz ?? 0) * tt)
            .sub(r.pos)
            .normalize();
          r.dir.lerp(_v, Math.min(1, m.turn * dt)).normalize();
        }
      } else if (r.type === 'hellfire') {
        r.speed = Math.max(r.speed, Math.min(95, r.speed + 60 * dt));
        if (r.target?.alive && r.age > 0.2) {
          const aim = _v
            .copy(r.target.group.position)
            .setY(r.target.air ? r.target.group.position.y : 1)
            .sub(r.pos)
            .normalize();
          r.dir.lerp(aim, Math.min(1, 4.5 * dt)).normalize();
        } else if (r.age > 0.2) r.dir.y -= 0.04 * dt;
      } else {
        r.speed = Math.min(130, r.speed + 170 * dt);
        r.dir.y -= 0.05 * dt;
        r.dir.normalize();
      }
      r.vel.copy(r.dir).multiplyScalar(r.speed);
      r.pos.addScaledVector(r.vel, dt);
      if (r.type !== 'hellfire') r.pos.addScaledVector(wind, WIND_DRIFT * dt); // los guiados se corrigen solos
      r.obj.lookAt(r.pos.x + r.dir.x, r.pos.y + r.dir.y, r.pos.z + r.dir.z);
      // estela
      _p.copy(r.pos).addScaledVector(r.dir, -0.8);
      const g = 0.75 + Math.random() * 0.15;
      if (Math.random() < 0.7)
        emit(smoke, _p, _v.set(rv(0.6), rv(0.6) + 0.4, rv(0.6)), 1.2 + Math.random(), 0.5, 2.2, 0.4, [g, g, g * 0.97]);
      emit(fire, _p, _v.copy(r.dir).multiplyScalar(-8), 0.07, 0.8, 0.3, 1, [1, 0.8, 0.4], [1, 0.4, 0.1]);
    }
    // el racimo se abre sobre el objetivo
    const ground = groundHeightAt(r.pos.x, r.pos.z, 0);
    if (r.type === 'cluster' && r.age > 0.35 && (r.pos.y - ground < 9 || r.age > 1.1)) {
      for (let k = 0; k < 14; k++) {
        const v = r.vel
          .clone()
          .multiplyScalar(0.35)
          .add(_v.set(rv(9), 2 + Math.random() * 4, rv(9)));
        const b = launch('bomblet', r.pos, v.clone().normalize(), v.length());
        b.vel.copy(v);
      }
      for (let k = 0; k < 10; k++) emit(fire, r.pos, randomDir(_v).multiplyScalar(6), 0.2, 1.5, 0.4, 1, [1, 0.9, 0.5]);
      noise(0.2, 0.15, 3000, 800);
      scene.remove(r.obj);
      rockets.splice(i, 1);
      continue;
    }
    // espoleta de proximidad de los aire-aire: estalla a pocos metros del blanco
    const near = AAM[r.type] && r.target?.alive && r.target.group.position.distanceTo(r.pos) < 7 ? r.target : null;
    let t = near ?? hitTarget(r.pos, 0.4);
    if (t && AAM[r.type] && !t.air) t = null; // aire-aire: no sirven contra blancos de tierra
    if (t || r.pos.y <= ground + 0.05 || r.age > (AAM[r.type]?.life ?? 7)) {
      if (t && AAM[r.type]) damage(t, AAM[r.type].dmg);
      if (t && (r.type === 'hellfire' || r.type === 'bomb')) damage(t, 400); // impacto directo: destruye un tanque
      explode(r.pos, { hellfire: 1.8, bomblet: 0.65, bomb: 2.6, aim54: 1.4 }[r.type] ?? 1, !AAM[r.type]); // los aire-aire solo dañan al caza alcanzado: ni metralla ni daño en tierra
      scene.remove(r.obj);
      rockets.splice(i, 1);
    }
  }

  // rearme en el helipuerto
  const onPad =
    !S.dead &&
    (PLANE
      ? S.onGround && S.speed < 1 && onRunwayAt(S.pos.x, S.pos.z)
      : Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < 7 && S.pos.y < P.minAlt + 0.6 && S.vel.length() < 3);
  atBase = onPad;
  rearming = onPad && !baseUnderAttack() && (S.armor < 100 || Object.keys(AMMO_MAX).some(k => ammo[k] < AMMO_MAX[k]));
  if (rearming) {
    S.armor = Math.min(100, S.armor + (PLANE ? 45 : 20) * dt); // y reparación
    rearmAcc += dt;
    ammo.gun = Math.min(AMMO_MAX.gun, ammo.gun + (PLANE ? 900 : 500) * dt);
    if (rearmAcc > (PLANE ? 0.07 : 0.15)) {
      rearmAcc = 0;
      for (const id of [...ROCKETS.map(r => r.id), 'flare']) if (ammo[id] < AMMO_MAX[id]) ammo[id]++;
      beep(520, 0.05, 'triangle', 0.03, 700);
    }
  }
}

const hitEl = document.getElementById('hit');
// efectos que se mueven cada frame (no cambian reglas)
function updateFX(dt) {
  stepParticles(fire, dt);
  stepParticles(smoke, dt);
  flash.intensity *= Math.exp(-dt * 9);
  shake = Math.max(0, shake - dt * 1.5);

  // golpe recibido: viñeta roja
  hitFlash = Math.max(0, hitFlash - dt * 1.8);
  hitEl.style.opacity = hitFlash;

  // restos ardiendo
  for (const t of targets) {
    if (t.alive || !(t.burn > 0)) continue;
    t.burn = Math.max(1.5, t.burn - dt); // siempre queda una columna de humo
    t.smokeAcc += dt * t.burn * 2.5;
    while (t.smokeAcc > 1) {
      t.smokeAcc -= 1;
      _p.copy(t.group.position).add(_v.set(rv(t.r * 0.5), (t.fireY ?? 1.5) * t.group.scale.y + 0.4, rv(t.r * 0.5)));
      const g = 0.12 + Math.random() * 0.1;
      emit(
        smoke,
        _p,
        _v.set(rv(0.8) + 1.2, 3 + Math.random() * 2, rv(0.8) - 0.6),
        3 + Math.random() * 2,
        1.5,
        7,
        0.45,
        [g, g, g],
        [g + 0.3, g + 0.3, g + 0.28],
      );
      if (t.burn > 3)
        emit(
          fire,
          _p,
          _v.set(rv(0.5), 2 + Math.random() * 2, rv(0.5)),
          0.5,
          1.6,
          0.4,
          0.9,
          [1, 0.7, 0.3],
          [0.8, 0.2, 0.05],
        );
    }
  }

  // retículas en el suelo
  // retículas: punto de impacto real de la ráfaga y del arma seleccionada (ocultas si queda fuera de alcance)
  heli.updateMatrixWorld();
  const gunHit = predictGun(_p);
  gunReticle.visible = !!gunHit && !S.dead;
  if (gunHit) gunReticle.position.copy(_p);
  let rocketHit = true;
  if (ROCKETS[rocketSel].id === 'bomb') {
    // caída libre: t = √(2h/g)
    const tf = (2 + Math.sqrt(4 + 44 * Math.max(0, S.pos.y - 0.8))) / 22;
    _p.set(S.pos.x + (S.vel.x + wind.x * WIND_DRIFT) * tf, 0, S.pos.z + (S.vel.z + wind.z * WIND_DRIFT) * tf);
    _p.y = groundHeightAt(_p.x, _p.z, 0);
  } else rocketHit = !!predictRocket(_p);
  rocketReticle.position.copy(_p);
  // las retículas van siempre proyectadas en el suelo; en persecución, que se ven en rasante y lejos,
  // se agrandan con la distancia a la cámara para seguir distinguiéndose
  for (const r of [gunReticle, rocketReticle]) {
    r.position.y += 0.15; // sobre el suelo sin parpadeo
    r.material.depthTest = camMode === 2; // en persecución la aeronave las tapa, no al revés
    outlineMat.depthTest = camMode === 2;
    r.rotation.set(-Math.PI / 2, 0, r === rocketReticle ? -S.yaw : 0);
    r.scale.setScalar(
      camMode === 2 ? THREE.MathUtils.clamp(camera.position.distanceTo(r.position) / (PLANE ? 85 : 60), 1, 2.6) : 1,
    );
  }
  // F-14: la mira del cañón va en el aire, no en el suelo: sobre el punto de adelanto del caza más
  // cercano a la línea de tiro (roja si la ráfaga va a acertar) o, sin blanco, flotando por delante
  if (F14) {
    const air = gunAirTarget(_p);
    if (!air) predictGunAt(PIPPER_FREE / BULLET_SPEED, _p);
    gunReticle.visible = !S.dead;
    gunReticle.position.copy(_p);
    gunReticle.quaternion.copy(camera.quaternion);
    gunReticle.material.depthTest = outlineMat.depthTest = false;
    reticleMat.color.set(air?.hit ? '#ff4a3a' : '#fff36a');
    gunReticle.scale.setScalar(THREE.MathUtils.clamp(camera.position.distanceTo(_p) / 85, 1, 14));
  }
  const selId = ROCKETS[rocketSel].id,
    isHellfire = !gunSel && (selId === 'hellfire' || !!AAM[selId]); // guiados: Hellfire/Maverick y aire-aire
  const newLock = isHellfire && ammo[selId] > 0 ? findLock() : null;
  if (newLock && !lockTarget) beep(1200, 0.05, 'sine', 0.05); // al fijar, no en cada cambio de blanco
  lockTarget = newLock;
  rocketReticle.visible = !gunSel && !isHellfire && rocketHit && !S.dead; // solo la del arma elegida
  gunReticle.visible &&= gunSel;
  lockRing.visible = !!lockTarget;
  if (lockTarget) {
    const air = lockTarget.air;
    lockRing.position.set(
      lockTarget.group.position.x,
      air ? lockTarget.group.position.y : 0.15,
      lockTarget.group.position.z,
    );
    // sobre un blanco aéreo, el aro mira a la cámara
    if (air) lockRing.quaternion.copy(camera.quaternion);
    else lockRing.rotation.set(-Math.PI / 2, 0, lockRing.rotation.z);
    lockRing.rotation.z += dt * 2;
    lockRing.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.06);
  }

  // rotor: el sonido sube con el esfuerzo
  if (rotorFilter)
    // reactores: el mismo timbre en el A-10 y el F-14 (sin pasar del tono de la velocidad máxima del A-10)
    rotorFilter.frequency.value = PLANE
      ? 260 + Math.min(S.speed, 70) * 9
      : 180 + S.vel.length() * 4 + Math.abs(S.vy) * 10;
}
