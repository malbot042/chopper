// APACHE · A-10 — Armas: cañón, cohetes, misiles y bombas
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ARMAS
// → spec.md §6.1 Arsenal
// en el A-10 el misil guiado (Maverick) usa la lógica del Hellfire; los del F-14 son aire-aire
// → spec.md §6.3 Armas de los blindados
// blindados: el M1A1 lleva el cañón de 120 mm con dos municiones (que comparten la recarga, cd: 'main'),
// la M2 de 12,7 mm y la coaxial; el M2 Bradley, el Bushmaster de 25 mm (explosiva y perforante), el TOW
// y la coaxial. mg: ametralladora (balas, como el cañón); shell: proyectil del cañón principal
const ARMOR_WPNS = {
  m1a1: [
    { id: 'apfsds', name: 'APFSDS M829', cooldown: 4, cd: 'main', shell: true },
    { id: 'heat', name: 'HEAT M830', cooldown: 4, cd: 'main', shell: true },
    { id: 'm2hb', name: 'M2 12,7 MM', cooldown: 0.14, mg: true },
  ],
  m2: [
    { id: 'ap25', name: 'APDS 25 MM', cooldown: 0.25, mg: true },
    { id: 'tow', name: 'TOW', cooldown: 1.5 },
    { id: 'coax', name: 'M240C 7,62', cooldown: 0.1, mg: true },
  ],
};
const vehRockets = () =>
  GROUND
    ? ARMOR_WPNS[AIRCRAFT]
    : F14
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
// (en los blindados, flare son las salvas de humo)
const vehAmmoMax = () =>
  GROUND
    ? AIRCRAFT === 'm1a1'
      ? { gun: 2400, apfsds: 22, heat: 18, m2hb: 900, flare: 6 }
      : { gun: 600, ap25: 300, tow: 7, coax: 1600, flare: 6 }
    : F14
      ? { gun: 675, aim9: 4, aim7: 4, aim54: 2, flare: 30 }
      : PLANE
        ? { gun: 1150, hydra: 28, hellfire: 6, bomb: 10, flare: 30 }
        : { gun: 1200, hydra: 38, hellfire: 8, cluster: 6, flare: 20 };
// GAU-8: proyectiles explosivos de 30 mm, con metralla al impactar (splash: radio y daño)
// blindados: speed, drop y life, la balística de cada bala; armorK, el daño contra los tanques (las
// ametralladoras apenas les hacen nada)
const vehGun = () =>
  GROUND
    ? AIRCRAFT === 'm1a1'
      ? { rate: 10, dmg: 2.5, hitR: 0.4, splashR: 0.8, splash: 1.5, speed: 280, drop: 6, life: 2, armorK: 0.1 } // coaxial M240
      : { rate: 4, dmg: 12, hitR: 0.6, splashR: 2.2, splash: 8, speed: 260, drop: 5, life: 3, armorK: 0.35 } // M242 Bushmaster, explosiva
    : F14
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
// las demás balas de los blindados (armas del soporte con mg) y los proyectiles del cañón principal
// (dmg: impacto directo; boom: potencia de la explosión; ap: perforante, la mitad contra edificios;
// heat: carga hueca, ×0,7 contra tanques)
const MG = {
  m2hb: { dmg: 6, hitR: 0.5, splashR: 0.8, splash: 2, speed: 260, drop: 6, life: 2.5, armorK: 0.25 },
  ap25: { dmg: 24, hitR: 0.6, splashR: 0, splash: 0, speed: 330, drop: 4, life: 3, armorK: 1, ap: true },
  coax: { dmg: 2.5, hitR: 0.4, splashR: 0.8, splash: 1.5, speed: 280, drop: 6, life: 2, armorK: 0.1 },
};
const SHELL = {
  apfsds: { speed: 420, drop: 3, life: 3.2, dmg: 320, boom: 0.45, ap: true },
  heat: { speed: 280, drop: 5, life: 3.6, dmg: 220, boom: 1.4, heat: true },
};
const GUIDED = new Set(['hellfire', 'tow']); // guiados contra tierra (Hellfire, Maverick y TOW)
// → spec.md §6.1 Arsenal
// alcances en proporción (real, a la escala del juego): cañón ~300 m < cohetes 800 m < guiados 1000 m
// (1500 m con la mira del TADS). El Hellfire/Maverick vuela 120 m/s y 14 s para llegar a todos
const GUIDED_RANGE = 1000,
  GUIDED_SPEED = 120,
  GUIDED_LIFE = 14;
// las del vehículo que llevas; ammo, la munición que le queda (al cambiar de vehículo, la que traiga: objectives.js)
let ROCKETS, AMMO_MAX, GUN;
const ammo = {};
// → spec.md §6.1 Arsenal
// arma seleccionada: safeSel = ninguna (0: seguro, no dispara); si no, gunSel = cañón (1) o
// ROCKETS[rocketSel] (2, 3, 4). Espacio dispara la seleccionada.
let safeSel = false,
  gunSel = true, // (vuelven al cañón al cambiar de vehículo: onVehicle, abajo)
  rocketSel = 0,
  gunCd = 0,
  rocketCd = 0,
  podSide = 1,
  shake = 0,
  kills = 0,
  playerFire = false, // el daño que se hace ahora es de tus armas (weaponsStep)
  lockTarget = null,
  rearming = false,
  rearmAcc = 0,
  readyT = 0, // aviones: tiempo parados en pista sin nada que rearmar
  atBase = false;
const wpnCd = {}; // blindados: recarga de cada arma (el cañón principal, compartida: cd 'main')
onVehicle(() => {
  ROCKETS = vehRockets();
  AMMO_MAX = vehAmmoMax();
  GUN = vehGun();
  for (const k of Object.keys(ammo)) delete ammo[k];
  Object.assign(ammo, AMMO_MAX);
  safeSel = false;
  gunSel = true;
  rocketSel = 0;
  lockTarget = null;
  for (const k of Object.keys(wpnCd)) delete wpnCd[k];
});
// i: 0 sin arma, 1 cañón, 2..4 armas del soporte
function selectWeapon(i) {
  if (i > ROCKETS.length + 1) return;
  if (i === 0 ? safeSel : !safeSel && (i === 1 ? gunSel : !gunSel && rocketSel === i - 2)) return;
  safeSel = i === 0;
  if (i === 0) {
    lockTarget = null;
    flashMsg('SIN ARMA', C.yel, 1);
    beep(440, 0.06, 'square', 0.04, 330);
    return;
  }
  gunSel = i === 1;
  if (i > 1) rocketSel = i - 2;
  beep(660, 0.06, 'square', 0.04, 880);
}

// geometrías y materiales compartidos
const tracerGeo = new THREE.BoxGeometry(0.1, 0.1, 2.2);
const tracerMat = new THREE.MeshBasicMaterial({ color: '#fff1a0' });
const rocketGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6).rotateX(Math.PI / 2);
const mainShellGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6).rotateX(Math.PI / 2); // proyectil de 120 mm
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

// Puntería: puntos de impacto reales de la ráfaga (gun) y del arma no guiada elegida (wpn: cohetes,
// racimo o bomba), null si quedan fuera de alcance; guided: Hellfire/Maverick o aire-aire. Se
// calculan en weaponsStep y las miras las dibuja el HUD 2D (airhud.js) en las tres aeronaves.
const aim = { gun: null, wpn: null, bomb: false, guided: false };
const _aimG = new THREE.Vector3(),
  _aimW = new THREE.Vector3();

// luz del fogonazo de las explosiones
const flash = new THREE.PointLight('#ffb060', 0, 0, 1.6);
scene.add(flash);
// cráteres
const craterMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.45, depthWrite: false });
const craters = Array.from({ length: 160 }, () => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), craterMat);
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  scene.add(m);
  return m;
});
let craterNext = 0;

// → spec.md §6.1 Arsenal · §13.3 HUD de puntería (las tres aeronaves)
// Puntería. Cada arma dispara en una dirección que depende solo de la aeronave (rumbo y ángulo de picado),
// y la retícula se coloca donde de verdad impactará, simulando la misma trayectoria que el proyectil
// (predictGun / predictRocket): así la retícula es exacta.
//  · Vistas cenitales: el picado apunta a un punto a cierta distancia por delante, que crece con la altitud.
//  · Persecución: un picado suave, menor que el ángulo con que la cámara ve la aeronave (≈20° Apache,
//    ≈17° A-10); así el impacto cae en el suelo por delante de la aeronave en pantalla, nunca tapado por ella.
const DEG = Math.PI / 180;
// (h: la altura sobre el suelo, no sobre y = 0: el relieve sube y baja)
const aimAheadDist = (gun, h) => (gun ? (PLANE ? 34 + h * 0.8 : 16 + h * 0.55) : PLANE ? 50 + h * 0.9 : 26 + h * 0.6);
const A10_GUN_REACH = 300; // m: a lo más lejos que cae la ráfaga del A-10 en vuelo nivelado
function aimDir(from, gun, out) {
  // blindados: por donde apunta el cañón (rumbo de la torreta y elevación)
  if (GROUND) {
    const c = Math.cos(S.gunEl);
    return out.set(fwd.x * c, Math.sin(S.gunEl), fwd.z * c);
  }
  if (tadsOn()) return tadsAimDir(from, gun, out); // Apache con la mira del TADS (tads.js)
  if (mechAiming()) return mechAimDir(from, gun, out); // en mech, a la mira de las flechas (mech.js)
  const st = slavedTarget(gun);
  if (st)
    return aimAtPoint(from, _slp.set(st.group.position.x, st.group.position.y + 0.8, st.group.position.z), gun, out);
  if (F14)
    return out
      .copy(fwd)
      .setY(Math.sin(S.pitch) * 2)
      .normalize(); // caza: por donde apunta el morro
  const h = Math.max(0, S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0));
  if (camMode < 2) {
    // (vistas cenitales: a un punto del suelo por delante, sobre el relieve; persecución y cabina, al
    // frente y algo abajo)
    const d = aimAheadDist(gun, h),
      x = S.pos.x + fwd.x * d,
      z = S.pos.z + fwd.z * d;
    return out.set(x, terrainH(x, z), z).sub(from).normalize();
  }
  let dive =
    (PLANE ? THREE.MathUtils.clamp(5 + h * 0.08, 5, 9) : THREE.MathUtils.clamp(6 + h * 0.1, 6, 11)) - (gun ? 0 : 1);
  // A-10: el cañón va fijo en el morro: al picar, la ráfaga baja con él (S.pitch, negativo al bajar), y en
  // vuelo nivelado, alto, cae a menos de A10_GUN_REACH m (si no, pasaba por encima de todo)
  if (PLANE && gun) dive = Math.max(dive, Math.atan(h / A10_GUN_REACH) / DEG) - S.pitch / DEG;
  const c = Math.cos(dive * DEG);
  return out.set(fwd.x * c, -Math.sin(dive * DEG), fwd.z * c);
}
// → spec.md §6.1 Arsenal
// ordenador de tiro: los cohetes (Apache y A-10, en sus soportes) y el cañón del Apache (en su torreta) se
// apuntan solos al blanco de tierra designado (Tab; mapwin.js) o, si no, al que sigue la cámara del blanco
// (cockpit.js): el cañón, a menos de SLAVE_GUN rad del morro; los cohetes, a menos de SLAVE_ROCKET rad y
// SLAVE_MAX m (hay que encararlo). Al dispararse no se corrigen: no son guiados
const SLAVE_GUN = 1.9,
  SLAVE_ROCKET = 0.12,
  SLAVE_MAX = 800;
const _slp = new THREE.Vector3(),
  _cv = new THREE.Vector3();
// el punto sobre el que se abre el racimo: el de la mira del TADS o el blanco al que se apunta solo (o null)
function clusterBurst(out) {
  if (tadsOn()) return tadsPoint(out);
  const t = slavedTarget(false);
  return t ? out.copy(t.group.position) : null;
}
function slavedTarget(gun) {
  if (F14 || GROUND || S.dead || (PLANE && gun)) return null; // (el cañón del A-10 va fijo en el morro)
  for (const t of [desigT, tgp.t]) {
    if (!t?.alive || t.air || !canSee(t)) continue; // (tapado: no se apunta a la loma)
    const dx = t.group.position.x - S.pos.x,
      dz = t.group.position.z - S.pos.z,
      a = Math.abs(THREE.MathUtils.euclideanModulo(Math.atan2(-dx, -dz) - S.yaw + Math.PI, Math.PI * 2) - Math.PI);
    if (a < (gun ? SLAVE_GUN : SLAVE_ROCKET) && (gun || Math.hypot(dx, dz) < SLAVE_MAX)) return t;
  }
  return null;
}
// dirección para dar en el punto p desde from: el cañón, con la caída y la velocidad propia compensadas; los
// cohetes (y el racimo), con su caída y el viento: se simula su trayectoria (simRocket) y se corrige la
// puntería con lo que se desvían a la distancia del blanco, tres pasadas
const _apa = new THREE.Vector3(),
  _aph = new THREE.Vector3(),
  _apq = new THREE.Vector3(),
  _apd = new THREE.Vector3();
function aimAtPoint(from, p, gun, out) {
  if (gun) {
    const t = p.distanceTo(from) / BULLET_SPEED;
    _apa.copy(p).addScaledVector(S.vel, -t); // las balas llevan la velocidad del helicóptero
    _apa.y += 0.5 * BULLET_DROP * t * t;
    return out.copy(_apa).sub(from).normalize();
  }
  const range = Math.hypot(p.x - from.x, p.z - from.z),
    at = _apa.copy(p);
  for (let i = 0; i < 3; i++) {
    out.copy(at).sub(from).normalize();
    const hit = simRocket(_apq.copy(from), _apd.copy(out), false, null, _aph, range);
    if (!hit) break; // (no llega tan lejos)
    at.add(hit.sub(p).negate());
  }
  return out.copy(at).sub(from).normalize();
}
// → spec.md §13.4 Otros elementos
// alcance del arma elegida, en metros (para tu mapa: command.js, drawMapMarks): cañón, lo que vuelan sus
// balas; cohetes, los de la puntería automática; guiados y aire-aire, a cuánto fijan; la bomba, a cuánto
// caería ahora (cambia con la altura y la velocidad)
function weaponReach() {
  if (safeSel) return null;
  const id = gunSel ? 'gun' : ROCKETS[rocketSel].id;
  if (AAM[id]) return AAM[id].range;
  if (GROUND) {
    const B = shotBallistics();
    return GUIDED.has(id) ? 500 : Math.round(Math.min(2500, B.speed * B.life));
  }
  if (id === 'gun') return F14 ? 450 : Math.round(BULLET_SPEED * BULLET_LIFE);
  if (GUIDED.has(id)) return tadsOn() ? 1500 : GUIDED_RANGE;
  if (id === 'hydra' || id === 'cluster') return SLAVE_MAX;
  // la bomba: donde caería ahora (desde tu altura y a tu velocidad)
  if (id === 'bomb' && aim.wpn) return Math.round(Math.hypot(aim.wpn.x - S.pos.x, aim.wpn.z - S.pos.z));
  return null;
}
const weaponName = () => (safeSel ? 'SIN ARMA' : gunSel ? gunName() : ROCKETS[rocketSel].name);
let BULLET_SPEED, BULLET_LIFE;
onVehicle(() => {
  BULLET_SPEED = F14 ? 280 : 160;
  BULLET_LIFE = F14 ? 1.6 : 1.9; // (Apache y A-10: ~300 m)
});
const BULLET_DROP = 6,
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
    const gh = GUN.splash ? groundHeightAt(p.x, p.z, 0) : hardHeightAt(p.x, p.z);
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
  // hit: dentro de la ayuda de puntería de fireGun (más estrecha y larga en el F-14)
  return { t: best, hit: F14 ? bestA < 0.12 && bestD < 450 : bestA < 0.2 && bestD < 320 };
}
// lo mismo para los cohetes (misma aceleración y caída que en weaponsStep); el racimo, dónde cae el centro de
// sus submuniciones (con la mira del TADS se abre sobre el punto medido: tads.js)
const rocketSpeed0 = () => 25 + Math.max(0, S.vel.dot(fwd)); // m/s al salir (fireRocket)
function predictRocket(out) {
  const m = mechPod(), // (en mech, del antebrazo izquierdo)
    p = m ? _sp.copy(m) : body.localToWorld(_sp.set(0, PLANE ? -0.8 : -0.38, PLANE ? -0.25 : -0.35));
  const cluster = ROCKETS[rocketSel].id === 'cluster';
  return simRocket(p, aimDir(p, false, _sv), cluster, cluster ? clusterBurst(_bs) : null, out);
}
// simula un cohete desde p (se mueve) en la dirección dir (se cambia) hasta el suelo. cluster: se abre como
// en weaponsStep (clusterOpens; burst, el punto sobre el que abrirse) y da dónde cae el centro del racimo.
// range: da dónde está al llegar a esa distancia horizontal de donde salió, aunque pase bajo el suelo (para la
// puntería del TADS: lo que cae o deriva a la distancia del blanco)
const _sr = new THREE.Vector3();
function simRocket(p, dir, cluster, burst, out, range = 0) {
  const x0 = p.x,
    z0 = p.z;
  let speed = rocketSpeed0();
  for (let t = 0; t < 7; t += SIM_DT) {
    speed = Math.min(130, speed + 170 * SIM_DT);
    dir.y -= 0.05 * SIM_DT;
    dir.normalize();
    p.addScaledVector(dir, speed * SIM_DT).addScaledVector(wind, WIND_DRIFT * SIM_DT);
    if (range && Math.hypot(p.x - x0, p.z - z0) >= range) return out.copy(p);
    if (cluster && clusterOpens(p, _sr.copy(dir).multiplyScalar(speed), t + SIM_DT, burst)) {
      const c = clusterThrow(p, _sr, burst);
      return out.set(p.x + c.x, 0, p.z + c.z).setY(groundHeightAt(p.x + c.x, p.z + c.z, 0));
    }
    const gh = range ? -Infinity : groundHeightAt(p.x, p.z, 0);
    if (p.y <= gh) return out.set(p.x, gh, p.z);
  }
  return null;
}
// → spec.md §6.1 Arsenal
// Racimo: las submuniciones salen con el 35 % de la velocidad del cohete, 2–6 m/s hacia arriba (4 de media)
// y ±9 m/s a los lados, y caen a 22 m/s² con el viento. clusterThrow: dónde cae su centro respecto a donde
// se abre (x, z) y en cuánto (t). Sin burst se abre por delante (a 9 m del suelo o a los 1,1 s); con burst
// (la mira del TADS), cuando su centro caería ya sobre ese punto (o a 3 m del suelo).
const CLUSTER_K = 0.35,
  CLUSTER_UP = 4;
function clusterThrow(pos, vel, burst = null) {
  const h = Math.max(0, pos.y - (burst ? burst.y : groundHeightAt(pos.x, pos.z, 0))),
    vy = vel.y * CLUSTER_K + CLUSTER_UP,
    t = (vy + Math.sqrt(vy * vy + 44 * h)) / 22;
  return { t, x: (vel.x * CLUSTER_K + wind.x * WIND_DRIFT) * t, z: (vel.z * CLUSTER_K + wind.z * WIND_DRIFT) * t };
}
function clusterOpens(pos, vel, age, burst) {
  if (age <= 0.35) return false;
  const agl = pos.y - groundHeightAt(pos.x, pos.z, 0);
  if (!burst) return agl < 9 || age > 1.1;
  if (agl < 3) return true;
  const c = clusterThrow(pos, vel, burst);
  return Math.hypot(burst.x - pos.x, burst.z - pos.z) <= Math.hypot(c.x, c.z);
}

const _bs = new THREE.Vector3(),
  _bv = new THREE.Vector3();
// → spec.md §6.3 Armas de los blindados
// blindados: dónde da el disparo del arma de balística B (las balas, las ametralladoras o el proyectil del
// cañón): en el primer blanco que encuentre por el camino o en el suelo; null si se pierde
function predictShot(B, out) {
  const p = muzzleWorld(_bs),
    v = aimDir(p, true, _bv).multiplyScalar(B.speed).add(S.vel),
    dt = 1 / 60;
  for (let t = 0; t < B.life; t += dt) {
    v.y -= B.drop * dt;
    p.addScaledVector(v, dt);
    if (hitTarget(p, 0.2)) return out.copy(p);
    const gh = hardHeightAt(p.x, p.z); // (atraviesa el follaje, como el disparo)
    if (p.y <= gh) return out.set(p.x, gh, p.z);
  }
  return null;
}
// la balística del arma elegida (para la computadora de tiro, armor.js); el TOW va recto
function shotBallistics() {
  if (gunSel) return GUN;
  const id = ROCKETS[rocketSel].id;
  return SHELL[id] ?? MG[id] ?? { speed: 400, drop: 0.01, life: 6 };
}
// una bala de un blindado (B: su balística), desde la boca; contra un helicóptero cerca de la línea de
// tiro, la ráfaga va a su punto de adelanto
function fireBullet(B, from) {
  const b = bullets.find(b => b.life <= 0);
  if (!b) return;
  aimDir(from, true, _v);
  let best = null,
    bestA = 0.25;
  for (const t of targets) {
    if (!t.alive || !t.air) continue;
    const dx = t.group.position.x - from.x,
      dz = t.group.position.z - from.z,
      d = Math.hypot(dx, dz);
    if (d > 380) continue;
    const a = angleDiff(Math.atan2(-dx, -dz), S.tyaw);
    if (a < bestA) ((bestA = a), (best = t));
  }
  if (best) {
    const tt = from.distanceTo(best.group.position) / B.speed;
    _v.set(
      best.group.position.x + best.vx * tt,
      best.group.position.y + (best.vy ?? 0) * tt + 0.5 * B.drop * tt * tt,
      best.group.position.z + best.vz * tt,
    )
      .sub(from)
      .normalize();
  }
  _v.x += rv(0.008);
  _v.y += rv(0.006);
  _v.z += rv(0.008);
  b.m.position.copy(from);
  b.vel.copy(_v.normalize()).multiplyScalar(B.speed).add(S.vel);
  b.life = B.life;
  b.spec = B;
  b.hitCounted = false;
  b.m.visible = true;
  trainShot();
  emit(fire, from, S.vel, 0.05, B.dmg > 8 ? 1.6 : 0.9, 0.3, 0.9, [1, 0.85, 0.4]);
  noise(0.06, B.dmg > 8 ? 0.11 : 0.06, B.dmg > 8 ? 1500 : 3200, 500);
}
// blindados: dispara el arma del soporte elegida (cañón principal, ametralladora o TOW)
let towSaid = 0;
function fireArmor() {
  const w = ROCKETS[rocketSel],
    key = w.cd ?? w.id;
  if ((wpnCd[key] ?? 0) > 0) return;
  if (ammo[w.id] <= 0) {
    beep(180, 0.12, 'square', 0.05);
    wpnCd[key] = 0.3;
    return;
  }
  // en mech (mech.js): la salva de los lanzamisiles de hombro del M1A1, en lugar del HEAT
  if (mechFire(w)) {
    ammo[w.id]--;
    trainShot();
    wpnCd[key] = w.cooldown;
    return;
  }
  const muzzle = muzzleWorld(new THREE.Vector3());
  if (w.mg) {
    if (mechMuzzle(w.id, muzzle)) {
      // en mech, la ametralladora va en el brazo izquierdo (mech.js)
    } else if (w.id === 'm2hb') {
      // la M2 va en la cúpula del jefe
      heli.updateMatrixWorld(true);
      AV.userData.turret.localToWorld(muzzle.set(0.6, 0.94, -1.0));
    }
    fireBullet(MG[w.id], muzzle);
  } else if (w.id === 'tow') {
    // el TOW: con el vehículo parado y el lanzador arriba; dos listos y luego hay que recargar
    const now = performance.now();
    // (en mech, en el hombro: se lanza también andando, mech.js)
    if ((Math.abs(S.speed) > 0.5 && !mechOn()) || S.towUp < 0.95 || S.towMag <= 0) {
      if (now - towSaid > 1500) {
        towSaid = now;
        flashMsg(S.towMag <= 0 ? 'RECARGANDO EL TOW' : 'DETENTE PARA LANZAR EL TOW', C.yel, 1.2, false);
        beep(300, 0.1, 'square', 0.04);
      }
      wpnCd[key] = 0.3;
      return;
    }
    heli.updateMatrixWorld(true);
    const pos = AV.userData.tow.localToWorld(new THREE.Vector3(0, 0.1 * (S.towMag === 2 ? 1 : -1), -1.3));
    launch('tow', pos, aimDir(pos, false, new THREE.Vector3()).setY(0.08).normalize(), 30, lockTarget);
    S.towMag--;
    if (S.towMag <= 0 && ammo.tow > 1) S.towReload = 10;
    for (let i = 0; i < 10; i++)
      emit(smoke, pos, _v.set(rv(2), rv(1), rv(2)).addScaledVector(fwd, 3), 1, 0.8, 3, 0.5, [0.85, 0.85, 0.82]);
    noise(0.6, 0.16, 2500, 300);
    beep(220, 0.4, 'sawtooth', 0.03, 110);
  } else {
    // cañón principal: proyectil, fogonazo, polvo alrededor del casco, retroceso y estampido
    const B = SHELL[w.id],
      r = launch(w.id, muzzle, aimDir(muzzle, false, new THREE.Vector3()), B.speed);
    r.vel.add(S.vel);
    S.recoil = 1;
    shake = Math.max(shake, 0.35);
    for (let i = 0; i < 14; i++)
      emit(
        fire,
        muzzle,
        _v
          .copy(fwd)
          .multiplyScalar(6 + Math.random() * 14)
          .add(_w.set(rv(2), rv(1.5), rv(2))),
        0.12,
        2.4,
        0.6,
        1,
        [1, 0.85, 0.45],
        [1, 0.4, 0.1],
      );
    for (let i = 0; i < 16; i++)
      emit(
        smoke,
        muzzle,
        _v
          .copy(fwd)
          .multiplyScalar(4 * Math.random())
          .add(_w.set(rv(3), rv(1.5) + 0.5, rv(3))),
        1.8,
        1.2,
        4.5,
        0.55,
        [0.78, 0.76, 0.7],
      );
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28;
      emit(
        smoke,
        _w.set(S.pos.x + Math.cos(a) * 3, 0.4, S.pos.z + Math.sin(a) * 3),
        _v.set(Math.cos(a) * 5, 0.6, Math.sin(a) * 5),
        1.4,
        1.2,
        4,
        0.4,
        [0.78, 0.7, 0.55],
      );
    }
    noise(0.9, 0.5, 900, 40);
  }
  ammo[w.id]--;
  if (!w.mg) trainShot();
  wpnCd[key] = w.cooldown;
}

function fireGun() {
  if (GROUND) {
    fireBullet(GUN, muzzleWorld(_p));
    ammo.gun--;
    return;
  }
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
  const sp = tadsOn() ? TADS_SPREAD : mechAiming() ? 0.5 : 1; // (con el TADS o en mech, más agrupada)
  _v.x += rv(0.018 * sp);
  _v.y += rv(0.012 * sp);
  _v.z += rv(0.018 * sp);
  b.m.position.copy(muzzle);
  b.vel.copy(_v.normalize()).multiplyScalar(BULLET_SPEED).add(S.vel);
  b.life = BULLET_LIFE;
  b.hitCounted = false; // las balas se reutilizan (marcador del entrenamiento)
  b.m.visible = true;
  ammo.gun--;
  trainShot(); // marcador del entrenamiento (freeflight.js)
  emit(fire, muzzle, S.vel, 0.05, 1.4, 0.4, 0.9, [1, 0.85, 0.4]); // fogonazo
  noise(0.07, 0.09, 2400, 600);
}

function launch(type, pos, dir, speed, target = null) {
  const geo =
    GUIDED.has(type) || AAM[type]
      ? missileGeo
      : SHELL[type]
        ? mainShellGeo
        : type === 'bomblet'
          ? bombletGeo
          : type === 'bomb'
            ? bombGeo
            : rocketGeo;
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(geo, rocketMat));
  if (type !== 'bomblet' && type !== 'bomb') {
    const g = new THREE.Mesh(glowGeo, glowMat);
    g.position.z = GUIDED.has(type) || AAM[type] ? 0.95 : SHELL[type] ? 0.3 : 0.65;
    obj.add(g);
  }
  obj.position.copy(pos);
  scene.add(obj);
  if (target) tankSmoke(target); // un tanque fijado puede lanzar humo (tactics.js)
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
  // (en mech, del lanzador del brazo izquierdo: mech.js)
  const pod =
    mechPod() ??
    body.localToWorld(
      F14
        ? new THREE.Vector3(podSide * (type === 'aim9' ? 1.9 : 0.55), -0.45, -0.4)
        : PLANE
          ? new THREE.Vector3(podSide * { hydra: 4.6, hellfire: 3.6, bomb: 2.6 }[type], -0.8, -0.25)
          : type === 'hellfire'
            ? new THREE.Vector3(podSide * 1.05, -0.42, -0.4)
            : new THREE.Vector3(podSide * 1.6, -0.38, -0.35),
    );
  if (type === 'bomb') {
    // la bomba cae con la inercia del avión; en mech, se lanza en parábola a la mira (mech.js)
    const b = launch('bomb', pod, fwd, S.speed);
    if (mechAiming()) mechLob(pod, b.vel);
    else b.vel.copy(S.vel).add(_v.set(0, -2, 0));
    ammo.bomb--;
    trainShot();
    rocketCd = ROCKETS[rocketSel].cooldown;
    noise(0.15, 0.1, 900, 300);
    return;
  }
  const dir = aimDir(pod, false, new THREE.Vector3());
  // ordenador de tiro: sin blanco, los dos soportes convergen en el punto de impacto del rombo (el del
  // soporte central, predictRocket), para que cada pareja caiga junta
  if (type === 'hydra' && aim.wpn && !GROUND && !F14 && !mechAiming() && !tadsOn() && !slavedTarget(false))
    aimAtPoint(pod, _cv.copy(aim.wpn), false, dir);
  // aire-aire: sale en la dirección del avión (con su velocidad) hacia el blanco fijado, si lo hay
  if (AAM[type] && !mechAiming()) dir.copy(fwd).setY(Math.sin(S.pitch)).normalize();
  const r = launch(
    type,
    pod,
    dir,
    AAM[type] ? S.speed + 20 : rocketSpeed0(),
    type === 'hellfire' || AAM[type] ? lockTarget : null,
  );
  // en mech, el racimo se lanza en parábola y se abre sobre la mira (mech.js)
  if (type === 'cluster' && mechAiming()) {
    r.lob = true;
    mechLob(pod, r.vel, 10);
  } else if (type === 'cluster') r.burst = clusterBurst(new THREE.Vector3()); // se abre sobre él
  ammo[type]--;
  trainShot();
  rocketCd = ROCKETS[rocketSel].cooldown;
  for (let i = 0; i < 6; i++)
    emit(smoke, pod, _v.set(rv(2), rv(1), rv(2)).add(S.vel), 0.8, 0.8, 2.5, 0.5, [0.8, 0.8, 0.78]);
  noise(type === 'hellfire' || AAM[type] ? 0.7 : 0.35, 0.18, 3000, 400);
  if (type === 'hellfire' || AAM[type]) beep(220, 0.4, 'sawtooth', 0.03, 110);
}

function explode(p, power, doDamage = true) {
  if (doDamage) checkCollateral(p); // nuestras armas: ¿dentro de un pueblo?
  // → spec.md §3.2 Escenarios
  // cerca del suelo (o en las copas), tumba quemados los árboles de alrededor (terrain.js)
  if (power >= 0.5 && p.y - hardHeightAt(p.x, p.z) < 12) fellTreesAt(p.x, p.z, 2 + 3 * power, true);
  // y daña los edificios de las ciudades (terrain.js) y los puentes (routes.js)
  if (doDamage && power >= 0.6) (hitBuildings(p, power), hitBridges(p, power));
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
  return doDamage ? damageArea(p, 2.5 + 2.2 * power, 60 * power) : 0; // cuántos blancos alcanza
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
    const score = d * (1 + ang * 4) * (t === desigT ? 0.5 : 1); // (el designado, antes: mapwin.js)
    if (score < bestScore) ((bestScore = score), (best = t));
  }
  return best;
}
function findLock() {
  if (safeSel) return null;
  // en mech, el blanco más cercano a la mira (mech.js)
  if (mechAiming() && !tadsOn())
    return gunSel ? null : mechLock(AAM[ROCKETS[rocketSel].id] ? ROCKETS[rocketSel].id : null);
  if (F14) return gunSel ? null : findAirLock(ROCKETS[rocketSel].id);
  if (tadsOn()) return tadsLock(); // el del centro de la mira del TADS (tads.js)
  let best = null,
    bestScore = Infinity;
  for (const t of targets) {
    if (!t.alive || t.kind === 'soldado' || t.kind === 'rehén') continue;
    const dx = t.group.position.x - S.pos.x,
      dz = t.group.position.z - S.pos.z,
      d = Math.hypot(dx, dz);
    if (d > (GROUND ? 500 : GUIDED_RANGE) || d < 8) continue; // blindados: el alcance del TOW
    if (!t.group.visible || !canSee(t)) continue; // (ni tras una loma)
    const ang = Math.acos(THREE.MathUtils.clamp((dx * fwd.x + dz * fwd.z) / d, -1, 1));
    if (ang > 0.55) continue;
    const score = d * (1 + ang * 3) * (t === desigT ? 0.5 : 1); // (el designado, antes: mapwin.js)
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

// → spec.md §7.1 Unidades de tierra
// Convoy: avanza por su ruta de ida y vuelta; al llegar a un extremo todos dan la vuelta a la vez.
// Alertado (c.hot, tactics.js) acelera ×1,6 y separa los vehículos al doble de distancia.
let simTick = 0;
function convoyStep(t, dt) {
  const c = t.convoy,
    [x0, z0, ux, uz, len] = c.route;
  if (c.tick !== simTick) {
    c.tick = simTick;
    c.spread = THREE.MathUtils.damp(c.spread ?? 1, c.hot ? 2 : 1, 0.5, dt);
    c.k = THREE.MathUtils.damp(c.k ?? 1, c.hot ? 1.6 : 1, 1, dt);
    if (c.turn > 0) c.turn -= dt;
    else {
      c.s += t.speed * c.k * c.dir * dt;
      if (c.s > len - 18 || c.s < 18) {
        c.s = THREE.MathUtils.clamp(c.s, 18, len - 18);
        c.dir *= -1;
        c.turn = 2.6;
      }
    }
  }
  const d = THREE.MathUtils.clamp(c.s + t.ro * c.spread, 4, len - 4);
  t.group.position.x = (x0 + ux * d) * MX;
  t.group.position.z = z0 + uz * d;
  const want = Math.atan2(-ux * MX * c.dir, -uz * c.dir);
  t.group.rotation.y = angleTo(t.group.rotation.y, want, 1.3 * dt);
}

function weaponsStep(dt) {
  gunCd -= dt;
  rocketCd -= dt;
  for (const k in wpnCd) wpnCd[k] -= dt;
  if (!S.dead && !mechBusy() && !safeSel && gunSel && held('Space') && gunCd <= 0 && ammo.gun > 0) {
    fireGun();
    gunCd = 1 / GUN.rate;
  }
  if (!S.dead && !mechBusy() && !safeSel && !gunSel && held('Space') && GROUND) fireArmor();
  else if (!S.dead && !mechBusy() && !safeSel && !gunSel && held('Space') && rocketCd <= 0) fireRocket();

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
    const gp = t.group.position;
    gp.z += t.speed * dt;
    if (gp.z > ENEMY_MAX_Z) gp.z = ROAD_Z[0] + 20; // no entran en la base
    if (gp.z < ROAD_Z[0] + 20) gp.z = ENEMY_MAX_Z;
    // por su carril (a 2 m del centro), siguiendo las curvas de la carretera
    gp.x = MX * (roadU(gp.z) + (t.speed < 0 ? -2 : 2));
    t.group.rotation.y = Math.atan(roadSlope(gp.z)) + (t.speed < 0 ? 0 : Math.PI);
  }

  // balas (de aquí al final de los cohetes, el daño es tuyo: playerFire, para el aviso de impacto, airhud.js)
  playerFire = true;
  for (const b of bullets) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const p = b.m.position,
      B = b.spec ?? GUN; // las balas de los blindados llevan su balística
    b.vel.y -= (B.drop ?? BULLET_DROP) * dt;
    p.addScaledVector(b.vel, dt);
    b.m.lookAt(p.x + b.vel.x, p.y + b.vel.y, p.z + b.vel.z);
    const t = hitTarget(p, B.hitR);
    // → spec.md §3.2 Escenarios
    // (en un árbol en pie: le suma su daño, y lo tumba al pasar de TREE_HP; la bala sigue, terrain.js)
    if (!t) shootTree(p, b.vel.x, b.vel.z, B.dmg, b);
    // las balas atraviesan el follaje; las explosivas (con metralla) de las aeronaves revientan en él. Las
    // de los blindados (b.spec), en tiro tenso entre los árboles, lo atraviesan todas
    const gh = B.splash && !b.spec ? groundHeightAt(p.x, p.z, 0) : hardHeightAt(p.x, p.z);
    if (t || p.y <= gh) {
      if (t) {
        trainHit(b);
        damage(t, B.dmg * (t.kind === 'tanque' ? (B.armorK ?? 1) : B.ap && t.obstacle ? 0.5 : 1));
        for (let i = 0; i < 4; i++)
          emit(fire, p, randomDir(_v).multiplyScalar(10), 0.25, 0.3, 0.1, 1, [1, 0.9, 0.5], [1, 0.4, 0.1], 20);
        if (Math.random() < 0.3) noise(0.05, 0.05, 5000, 2000);
      } else {
        p.y = gh + 0.1;
        for (let i = 0; i < 2; i++)
          emit(smoke, p, _v.set(rv(1.5), 1.5 + Math.random() * 2, rv(1.5)), 0.7, 0.5, 1.8, 0.5, [0.78, 0.68, 0.5]);
        emit(fire, p, _v.set(0, 0, 0), PLANE ? 0.12 : 0.06, PLANE ? 2.2 : 0.9, 0.3, 0.8, [1, 0.8, 0.4]);
        if (B.splash) damageArea(p, B.splashR, B.splash);
      }
      b.life = 0;
    }
    if (b.life <= 0) b.m.visible = false;
  }

  // cohetes, misiles y submuniciones
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.age += dt;
    if (r.type === 'bomblet' || r.type === 'bomb' || r.lob) {
      r.vel.y -= 22 * dt;
      r.pos.addScaledVector(r.vel, dt).addScaledVector(wind, WIND_DRIFT * dt); // el viento arrastra
      if (r.type === 'bomb') r.obj.lookAt(r.pos.x + r.vel.x, r.pos.y + r.vel.y, r.pos.z + r.vel.z);
    } else if (SHELL[r.type]) {
      // proyectil del cañón principal: balístico, rápido; se mira el impacto en pasos de 1 m
      const B = SHELL[r.type],
        n = Math.max(1, Math.ceil((r.vel.length() * dt) / 1));
      r.vel.y -= B.drop * dt;
      for (let k = 0; k < n && !r.hitT; k++) {
        r.pos.addScaledVector(r.vel, dt / n);
        r.hitT = hitTarget(r.pos, 0.3);
        if (!r.hitT) shootTree(r.pos, r.vel.x, r.vel.z, B.dmg, r); // (el APFSDS lo tumba al pasar)
      }
      r.obj.lookAt(r.pos.x + r.vel.x, r.pos.y + r.vel.y, r.pos.z + r.vel.z);
      if (Math.random() < 0.5) emit(fire, r.pos, _v.set(0, 0, 0), 0.06, 0.5, 0.2, 0.8, [1, 0.9, 0.6], [1, 0.5, 0.2]); // trazadora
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
      } else if (GUIDED.has(r.type)) {
        r.speed = Math.max(r.speed, Math.min(r.type === 'tow' ? 80 : GUIDED_SPEED, r.speed + 60 * dt));
        // humo del tanque (tactics.js): la mitad de las veces el misil pierde el blanco y sigue recto
        if (r.target?.smokeT > 0 && !r.smoked) {
          r.smoked = true;
          if (Math.random() < 0.5) r.target = null;
        }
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
      if (!GUIDED.has(r.type)) r.pos.addScaledVector(wind, WIND_DRIFT * dt); // los guiados se corrigen solos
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
    // (lanzado en parábola desde el mech: al bajar, a 12 m del suelo)
    if (
      r.type === 'cluster' &&
      (r.lob ? r.vel.y < 0 && r.pos.y - ground < 12 : clusterOpens(r.pos, r.vel, r.age, r.burst))
    ) {
      for (let k = 0; k < 14; k++) {
        const v = r.vel
          .clone()
          .multiplyScalar(CLUSTER_K)
          .add(_v.set(rv(9), CLUSTER_UP - 2 + Math.random() * 4, rv(9)));
        const b = launch('bomblet', r.pos, v.clone().normalize(), v.length());
        b.vel.copy(v);
        b.parent = r; // el acierto cuenta para el racimo (marcador del entrenamiento)
      }
      for (let k = 0; k < 10; k++) emit(fire, r.pos, randomDir(_v).multiplyScalar(6), 0.2, 1.5, 0.4, 1, [1, 0.9, 0.5]);
      noise(0.2, 0.15, 3000, 800);
      scene.remove(r.obj);
      rockets.splice(i, 1);
      continue;
    }
    // espoleta de proximidad de los aire-aire: estalla a pocos metros del blanco
    const near = AAM[r.type] && r.target?.alive && r.target.group.position.distanceTo(r.pos) < 7 ? r.target : null;
    let t = near ?? r.hitT ?? hitTarget(r.pos, 0.4);
    if (t && AAM[r.type] && !t.air) t = null; // aire-aire: no sirven contra blancos de tierra
    if (
      t ||
      r.pos.y <= ground + 0.05 ||
      r.age > (AAM[r.type]?.life ?? SHELL[r.type]?.life ?? (GUIDED.has(r.type) ? GUIDED_LIFE : 7))
    ) {
      if (t && AAM[r.type]) {
        baseKill = !!r.base; // misil de la defensa de la base (basedefense.js): el derribo no es tuyo
        damage(t, AAM[r.type].dmg);
        baseKill = false;
      }
      if (t && (GUIDED.has(r.type) || r.type === 'bomb')) damage(t, 400); // impacto directo: destruye un tanque
      const B = SHELL[r.type];
      if (t && B) damage(t, B.dmg * (B.heat && t.kind === 'tanque' ? 0.7 : B.ap && t.obstacle ? 0.5 : 1));
      const hit = explode(
        r.pos,
        B?.boom ?? { hellfire: 1.8, tow: 1.8, bomblet: 0.65, bomb: 2.6, aim54: 1.4 }[r.type] ?? 1,
        !AAM[r.type],
      ); // los aire-aire solo dañan al caza alcanzado: ni metralla ni daño en tierra
      if ((t || hit) && !r.base) trainHit(r.parent ?? r);
      scene.remove(r.obj);
      rockets.splice(i, 1);
    }
  }
  playerFire = false;

  // → spec.md §6.2 Rearme
  // rearme en el helipuerto
  // blindados: parados dentro del recuadro del parque de blindados
  const onPad =
    !S.dead &&
    (GROUND
      ? Math.hypot(S.pos.x - DEPOT.x, S.pos.z - DEPOT.z) < 7 && Math.abs(S.speed) < 0.5
      : PLANE
        ? S.onGround && S.speed < 1 && onRunwayAt(S.pos.x, S.pos.z)
        : Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < 7 &&
          S.pos.y < BASE_Y + (P.landAlt ?? P.minAlt) + 0.6 &&
          S.vel.length() < 3);
  atBase = onPad;
  // → spec.md §8.8 Bases avanzadas
  // o en una avanzada tuya (outposts.js), a la mitad de velocidad
  const fob = onPad ? null : onFobPad(),
    rk = fob ? 0.5 : 1;
  atFob = !!fob;
  rearming =
    (fob ? !fobFoes(fob, FOB_FOES) : onPad && !baseUnderAttack()) &&
    (S.armor < 100 || S.fuel < 1 || Object.keys(AMMO_MAX).some(k => ammo[k] < AMMO_MAX[k]));
  if (rearming) {
    S.armor = Math.min(100, S.armor + (PLANE ? 45 : 20) * rk * dt); // y reparación
    repairDamage((PLANE ? 45 : 20) * rk * dt);
    S.fuel = Math.min(1, S.fuel + (rk * dt) / (PLANE ? 4 : 6)); // y reposta: lleno en 4 s (Apache 6 s)
    rearmAcc += rk * dt;
    ammo.gun = Math.min(AMMO_MAX.gun, ammo.gun + (PLANE ? 900 : 500) * rk * dt);
    // las ametralladoras de los blindados, a cintas (en 3 s); lo demás, de uno en uno
    for (const w of ROCKETS)
      if (w.mg) ammo[w.id] = Math.min(AMMO_MAX[w.id], ammo[w.id] + (AMMO_MAX[w.id] / 3) * rk * dt);
    if (rearmAcc > (PLANE ? 0.07 : 0.15)) {
      rearmAcc = 0;
      for (const id of [...ROCKETS.filter(r => !r.mg).map(r => r.id), 'flare']) if (ammo[id] < AMMO_MAX[id]) ammo[id]++;
      if (GROUND) ((S.towMag = Math.min(2, ammo.tow ?? 2)), (S.towReload = 0));
      beep(520, 0.05, 'triangle', 0.03, 700);
    }
  }
  // aviones: terminado el rearme y la reparación (o si no hacían falta), a la cabecera de la pista,
  // en posición de despegue
  if (PLANE && onPad && !rearming && !baseUnderAttack()) {
    if ((readyT += dt) > 1 && S.pos.distanceTo(START) > 3) {
      S.pos.copy(START);
      S.yaw = S.roll = S.pitch = S.speed = S.vy = S.throttle = 0;
      S.vel.set(0, 0, 0);
      flashMsg('LISTO PARA DESPEGAR', C.grn, 2.5);
    }
  } else readyT = 0;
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

  // puntería (ver aim): dónde impactan de verdad la ráfaga y el arma elegida
  heli.updateMatrixWorld();
  const selId = ROCKETS[rocketSel].id;
  aim.guided = !safeSel && !gunSel && (GUIDED.has(selId) || !!AAM[selId]); // guiados: Hellfire/Maverick, TOW y aire-aire
  aim.gun = S.dead || safeSel ? null : GROUND ? predictShot(GUN, _aimG) : predictGun(_aimG);
  aim.bomb = selId === 'bomb' || (mechAiming() && selId === 'cluster');
  aim.wpn = null;
  if (safeSel); // sin arma: ni retícula ni punto de impacto
  else if (GROUND) {
    if (!S.dead && !gunSel && !aim.guided) aim.wpn = predictShot(shotBallistics(), _aimW);
  } else if (!S.dead && !gunSel && !aim.guided && aim.bomb && mechAiming()) {
    // en mech, el racimo y las bombas caen en la mira (mech.js)
    mechAimPoint(_aimW);
    _aimW.y = Math.max(_aimW.y, groundHeightAt(_aimW.x, _aimW.z, 0));
    aim.wpn = _aimW;
  } else if (!S.dead && !gunSel && !aim.guided) {
    if (aim.bomb) {
      // caída libre: t = √(2h/g)
      const tf = (2 + Math.sqrt(4 + 44 * Math.max(0, S.pos.y - terrainH(S.pos.x, S.pos.z) - 0.8))) / 22;
      _aimW.set(S.pos.x + (S.vel.x + wind.x * WIND_DRIFT) * tf, 0, S.pos.z + (S.vel.z + wind.z * WIND_DRIFT) * tf);
      _aimW.y = groundHeightAt(_aimW.x, _aimW.z, 0);
      aim.wpn = _aimW;
    } else aim.wpn = predictRocket(_aimW);
  }
  const newLock = aim.guided && ammo[selId] > 0 ? findLock() : null;
  if (newLock && !lockTarget) beep(1200, 0.05, 'sine', 0.05); // al fijar, no en cada cambio de blanco
  lockTarget = newLock;

  // rotor: el sonido sube con el esfuerzo
  if (rotorFilter)
    // reactores: el mismo timbre en el A-10 y el F-14 (sin pasar del tono de la velocidad máxima del A-10);
    // blindados: la turbina del M1A1 silba, el diésel del M2 retumba
    rotorFilter.frequency.value = GROUND
      ? (AIRCRAFT === 'm1a1' ? 320 : 120) + Math.abs(S.speed) * (AIRCRAFT === 'm1a1' ? 16 : 11)
      : PLANE
        ? 260 + Math.min(S.speed, 70) * 9 + ab.k * 420 // con postquemador, más agudo
        : 180 + S.vel.length() * 4 + Math.abs(S.vy) * 10;
}
