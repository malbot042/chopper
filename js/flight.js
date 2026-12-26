// APACHE · A-10 — Vuelo arcade del Apache y del A-10
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VUELO ARCADE
// → spec.md §5.1 Apache · §5.2 Aviones (A-10 y F-14)
// Apache: velocidad en ejes locales con rozamiento, giro con inercia, ascenso independiente.
// A-10 (stepPlane): siempre avanza, el alabeo manda el viraje, despega y aterriza en la pista.
// Colisiones: cajas alineadas (obstacles) indexadas en una rejilla; groundHeightAt() da la altura
// del obstáculo más alto bajo un punto.
// (P, START, KMH y demás: los del vehículo que llevas, onVehicle)
const vehP = () =>
  GROUND
    ? { ...GROUND_P[AIRCRAFT] } // blindados: por tierra (armor.js; copia: el mech la cambia)
    : F14
      ? // F-14: rápido, ágil y alto; necesita más carrera para despegar y aterriza más rápido
        {
          accel: 30,
          minSpeed: 36,
          maxSpeed: 95,
          yawMax: 1.0,
          climbMax: 45,
          minAlt: 3,
          maxAlt: 520,
          rotate: 38,
          land: 52,
        }
      : AIRCRAFT === 'a10'
        ? { accel: 22, minSpeed: 24, maxSpeed: 80, yawMax: 0.7, climbMax: 16, minAlt: 3, maxAlt: 200 }
        : {
            accel: 40,
            maxSpeed: 32,
            reverseMax: 14,
            strafeMax: 16,
            drag: 1.2,
            yawAccel: 1.3,
            yawMax: 1.05,
            yawDrag: 2, // giro: rapidez al entrar / al soltar (1/s), máximo (rad/s)
            climb: 32,
            climbMax: 11,
            minAlt: 1.5,
            maxAlt: 120,
          };
// los aviones, en la cabecera de la pista (o a popa en la cubierta del portaaviones); el Apache, en el helipuerto
const vehStart = () =>
  GROUND
    ? new THREE.Vector3(DEPOT.x, 0, DEPOT.z) // blindados: en su parque, de cara al norte
    : PLANE
      ? new THREE.Vector3(RW.x, RW.y + 1.1, RW.z + RW.len / 2 - 12)
      : new THREE.Vector3(BASE.x, BASE_Y + 1.5, BASE.z);
// → spec.md §13.1 Panel inferior
// km/h que se muestran (velocímetro, avisos y cámara del blanco): el mundo está a escala reducida y las
// aeronaves van más despacio que las reales, así que solo el número se escala para parecerse a sus
// velocidades de verdad (máxima: Apache ≈ 290, A-10 ≈ 720, F-14 ≈ 1370 km/h; M1A1 ≈ 68, M2 ≈ 72). La
// física no cambia.
let P, START, KMH;
onVehicle(() => {
  P = vehP();
  START = vehStart();
  KMH = 3.6 * (F14 ? 4 : GROUND ? 1.25 : 2.5);
});

const S = {
  pos: START.clone(),
  speed: 0,
  onGround: PLANE || GROUND, // los blindados, siempre
  vel: new THREE.Vector3(),
  vy: 0,
  yaw: 0,
  yawVel: 0,
  pitch: 0,
  roll: 0,
  flip: 0, // F-14: medio tonel de más (π: invertido; el loop, §5.2)
  gq: 0, // F-14: velocidad de cabeceo (rad/s)
  gam: 0, // F-14: ángulo de la trayectoria (rad, + subiendo)
  rotorSpin: 0,
  crash: 0,
  fuel: 1, // combustible, 0–1 (fuelStep)
  throttle: null, // aviones: palanca de gases, 0–1 (null: la que mantiene la velocidad actual; stepPlane)
  // blindados (armor.js): rumbo de la torreta en el mundo, elevación del cañón y de la línea de mira, retroceso,
  // lanzador del TOW (arriba 0–1, misiles listos y recarga)
  tyaw: 0,
  gunEl: 0,
  losEl: 0,
  recoil: 0,
  towUp: 0,
  towMag: 2,
  towReload: 0,
};
// 0 = cenital con el norte fijo, 1 = cenital orientada al rumbo, 2 = persecución (detrás, con horizonte)
let camMode = 2; // persecución por defecto en las dos aeronaves
// (los blindados tienen dos de cabina: la del conductor y la del jefe, en la cúpula)
let CAM_NAMES;
onVehicle(() => {
  CAM_NAMES = [
    'CÁMARA CENITAL',
    'CÁMARA CENITAL ORIENTADA',
    'CÁMARA DE PERSECUCIÓN',
    ...(GROUND ? ['CÁMARA DEL CONDUCTOR', 'CÁMARA DEL JEFE'] : ['CÁMARA DEL PILOTO']),
  ];
  camMode = Math.min(camMode, CAM_NAMES.length - 1); // (la del jefe de carro no la tienen las aeronaves)
});
// → spec.md §11 Cámara
// distancia de la cámara (×1 la de siempre): en las cenitales, de ×0,3 (muy cerca) a ×7 (muy lejos);
// en la persecución, de ×1 a ×2,7. Z acerca y Mayús + Z aleja (+ − y la rueda también)
const ZOOMS = [0.3, 0.45, 0.65, 1, 1.45, 2, 2.7, 3.6, 5, 7],
  ZOOM_CHASE = [3, 6]; // los pasos de la persecución
let zoomIdx = 4,
  zoom = ZOOMS[zoomIdx]; // empieza en ×1,45
const zoomRange = () => (camMode < 2 ? [0, ZOOMS.length - 1] : ZOOM_CHASE);
const zoomCur = () => THREE.MathUtils.clamp(zoomIdx, ...zoomRange()); // el paso efectivo en esta vista
// d < 0 acerca, d > 0 aleja; con wrap (Z, los botones ZOOM), pasado el extremo vuelve al otro
function zoomStep(d, wrap = false) {
  const [lo, hi] = zoomRange(),
    i = zoomCur() + d;
  zoomIdx = wrap && i < lo ? hi : wrap && i > hi ? lo : THREE.MathUtils.clamp(i, lo, hi);
}

// obstáculo más alto bajo un punto (o null): sus campos h (altura) y tree (vegetación)
function obstacleAt(x, z, radius = 2.5, noTrees = false) {
  if (gridN !== obstacles.length) {
    // reindexar si hay obstáculos nuevos
    grid.clear();
    for (const o of obstacles)
      for (let i = Math.floor((o.x - o.hw) / GRID); i <= Math.floor((o.x + o.hw) / GRID); i++)
        for (let j = Math.floor((o.z - o.hd) / GRID); j <= Math.floor((o.z + o.hd) / GRID); j++) {
          const k = cellKey(i, j);
          let a = grid.get(k);
          if (!a) grid.set(k, (a = []));
          a.push(o);
        }
    gridN = obstacles.length;
  }
  let best = null;
  for (let i = Math.floor((x - radius) / GRID); i <= Math.floor((x + radius) / GRID); i++)
    for (let j = Math.floor((z - radius) / GRID); j <= Math.floor((z + radius) / GRID); j++) {
      const a = grid.get(cellKey(i, j));
      if (a)
        for (const o of a)
          if (
            o.h > (best?.h ?? 0) &&
            !(noTrees && o.tree) &&
            Math.abs(x - o.x) < o.hw + radius &&
            Math.abs(z - o.z) < o.hd + radius
          )
            best = o;
    }
  return best;
}
// altura de lo más alto bajo un punto: el suelo (el relieve, terrainH) y, encima, el obstáculo más alto
function groundHeightAt(x, z, radius = 2.5) {
  return terrainH(x, z) + (obstacleAt(x, z, radius)?.h ?? 0);
}
// → spec.md §3.2 Escenarios
// lo mismo sin contar los árboles: las balas atraviesan el follaje (solo las paran el suelo, las rocas,
// los edificios y demás cobertura dura)
function hardHeightAt(x, z) {
  return terrainH(x, z) + (obstacleAt(x, z, 0, true)?.h ?? 0);
}
// cobertura blanda: ¿la línea de (ax, az) a (bx, bz), que va de la altura ha a la hb, la corta algo? Lo
// duro (rocas, edificios, barcos…) la corta siempre; los árboles solo ocultan: un árbol suelto no basta,
// dos o más distintos (un bosque) sí. Muestras cada st m, sin contar los primeros s0 ni los últimos s1
function sightBlocked(ax, az, ha, bx, bz, hb, st = 4, s0 = 3, s1 = 3) {
  const dx = bx - ax,
    dz = bz - az,
    d = Math.hypot(dx, dz);
  let tree = null;
  for (let s = s0; s < d - s1; s += st) {
    const k = s / d,
      px = ax + dx * k,
      pz = az + dz * k,
      lh = ha + (hb - ha) * k,
      th = terrainH(px, pz);
    if (th > lh) return true; // una loma por medio
    const o = obstacleAt(px, pz, 0);
    if (!o || th + o.h <= lh) continue;
    if (!o.tree) return true;
    if (tree && tree !== o) return true; // un segundo árbol: espeso
    tree = o;
  }
  return false;
}
// choque contra un árbol, un edificio o cualquier obstáculo: la aeronave queda destruida
function collide() {
  flashMsg('¡COLISIÓN!', C.red, 2.5);
  playerDown();
}

const fwd = new THREE.Vector3(),
  right = new THREE.Vector3();
function step(dt) {
  if (S.dead) return;
  if (PLANE && !(MECH && mech.on)) return stepPlane(dt); // (transformado en mech, como el Apache: mech.js)
  if (GROUND) return stepGround(dt); // blindados (armor.js)
  // (en mech o con la mira del TADS, las flechas no mueven: apuntan, mech.js y tads.js; con el TADS, el
  // stick izquierdo del mando también apunta)
  const ar = !mechAiming() && !tadsOn(),
    k = (key, arrow) => held(key) || (ar && held(arrow)),
    an = tadsOn() ? 0 : 1;
  let thr = axis((k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0), analog.thr * an);
  let turn = axis((k('KeyA', 'ArrowLeft') ? 1 : 0) - (k('KeyD', 'ArrowRight') ? 1 : 0), analog.turn * an);
  const side = axis((held('KeyE') ? 1 : 0) - (held('KeyQ') ? 1 : 0), analog.side);
  let lift = axis((held('KeyR', 'PageDown') ? 1 : 0) - (held('KeyF', 'PageUp') ? 1 : 0), analog.lift);
  // control manual: el avance, el giro y la subida o bajada se mantienen al soltar (heliHold)
  const man = manualMode();
  if (man && !manualOn) {
    // al entrar, congela lo que lleva
    const c = v => THREE.MathUtils.clamp(v, -1, 1);
    Object.assign(HH, {
      thr: c(S.vel.dot(fwd) / (P.accel / P.drag)),
      turn: c(S.yawVel / P.yawMax),
      lift: c((S.vy * 3) / P.climb),
    });
  } else if (!man && manualOn) {
    HH.thr = HH.turn = HH.lift = 0;
    leveling = false;
  }
  manualOn = man;
  if (man) ({ thr, turn, lift } = heliHold(dt));
  // con la mira del TADS (B), las flechas mueven la mira y W A S D, Q E y R F siguen pilotando (tads.js)
  if (tadsOn()) tadsAim(dt);
  else if (mechAiming()) mechAimStep(dt);
  throttleIn = thr; // la palanca del panel (POT): el avance pedido

  // giro con inercia
  // la velocidad de giro se acerca poco a poco a la deseada: entra y sale del giro con suavidad
  S.yawVel = THREE.MathUtils.damp(S.yawVel, turn * P.yawMax, turn ? P.yawAccel : P.yawDrag, dt);
  S.yaw += S.yawVel * dt;

  fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
  right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));

  // empuje en ejes locales y rozamiento
  S.vel.addScaledVector(fwd, thr * P.accel * dt);
  S.vel.addScaledVector(right, side * P.accel * 0.7 * dt);
  S.vel.multiplyScalar(Math.max(0, 1 - P.drag * dt));
  // límites por eje local
  let vf = S.vel.dot(fwd),
    vs = S.vel.dot(right);
  vf = THREE.MathUtils.clamp(vf, -P.reverseMax, P.maxSpeed * Math.max(engine(), 0.55));
  vs = THREE.MathUtils.clamp(vs, -P.strafeMax, P.strafeMax);
  S.vel.copy(fwd).multiplyScalar(vf).addScaledVector(right, vs);

  // altitud
  if (S.autorot)
    S.vy = THREE.MathUtils.damp(S.vy, lift < 0 ? -9 : -5.5, 1.5, dt); // cae; F baja más rápido
  else {
    S.vy += (lift > 0 ? lift * engine() : lift) * P.climb * dt;
    S.vy -= S.vy * 3 * dt;
    S.vy = THREE.MathUtils.clamp(S.vy, -P.climbMax, P.climbMax);
  }

  const next = S.pos.clone().addScaledVector(S.vel, dt);
  if (S.pos.y > groundHeightAt(S.pos.x, S.pos.z) + P.minAlt + 0.3) next.addScaledVector(wind, 0.12 * dt); // deriva con el viento
  next.y += S.vy * dt;
  const half = WORLD / 2 - 10;
  next.x = THREE.MathUtils.clamp(next.x, -half, half);
  next.z = THREE.MathUtils.clamp(next.z, -half, half);

  // colisión: si el nuevo punto está dentro de un obstáculo más alto que nosotros, rebote
  // (entrar de lado en algo más alto que los patines = choque y destrucción; si venimos por encima, se
  // posa en un tejado, pero sobre un árbol también se estrella)
  // (el mech, §5.7: pasa entre los árboles; contra lo duro se sube a lo bajo y se para ante lo alto)
  const mw = MECH && mech.on;
  // (el relieve, terrainH, no es un obstáculo: es el suelo, que sube y baja; sobre él, los obstáculos)
  let th = terrainH(next.x, next.z),
    under = obstacleAt(next.x, next.z, 2.5, mw),
    floorNext = under?.h ?? 0;
  let wasAbove = S.pos.y - P.minAlt - th >= floorNext - 0.05;
  if (floorNext > 0 && !wasAbove && mw && floorNext - (S.pos.y - P.minAlt - th) > MECH_STEP) {
    next.x = S.pos.x;
    next.z = S.pos.z;
    S.vel.x = S.vel.z = 0;
    th = terrainH(next.x, next.z);
    under = obstacleAt(next.x, next.z, 2.5, true);
    floorNext = under?.h ?? 0;
    wasAbove = true;
  }
  if (floorNext > 0 && !wasAbove && !mw) return collide();
  const floor = th + floorNext + P.minAlt;
  if (next.y < floor) {
    if (under?.tree) return collide();
    // autorrotación: toma de tierra; despacio y sobre suelo llano se salva, si no, se estrella
    if (S.autorot) {
      if (Math.hypot(S.vel.x, S.vel.z) < 9 && !obstacleAt(next.x, next.z, 3)) emergencyLanding();
      else playerDown();
    }
    next.y = floor;
    S.vy = Math.max(0, S.vy);
    HH.lift = Math.max(0, HH.lift); // posado: se anula la bajada mantenida
  }
  if (next.y >= P.maxAlt) HH.lift = Math.min(0, HH.lift);
  next.y = Math.min(next.y, P.maxAlt);
  S.pos.copy(next);

  // inclinación visual: morro abajo al acelerar, alabeo al girar/desplazarse
  const tgtPitch = -thr * 0.28 - (vf / P.maxSpeed) * 0.12;
  const tgtRoll = (S.yawVel / P.yawMax) * 0.25 * Math.min(1, Math.abs(vf) / 10 + 0.3) - side * 0.3; // se inclina según el giro real
  S.pitch = THREE.MathUtils.damp(S.pitch, tgtPitch, 4, dt);
  S.roll = THREE.MathUtils.damp(S.roll, tgtRoll, 2.5, dt);
  S.crash = Math.max(0, S.crash - dt);
}

// → spec.md §5.2 Aviones (A-10 y F-14)
// A-10 y F-14: S/W subir/bajar, R/F mover la palanca de gases (THR_RATE), A/D viraje con alabeo.
// Despega y aterriza en la pista: parte de parado, rueda hasta la velocidad de rotación y sube;
// para aterrizar, baja sobre la pista despacio, toca tierra y frena hasta pararse.
const GEAR_Y = 1.1;
let ROTATE_SPEED, LAND_SPEED;
onVehicle(() => {
  ROTATE_SPEED = P.rotate ?? 28;
  LAND_SPEED = P.land ?? 42;
});
let outOfZone = false,
  overRunway = false;
// → spec.md §5.2 Aviones (A-10 y F-14)
// Tren de aterrizaje (G): baja o sube en GEAR_TIME s (k: 0 recogido, 1 abajo). Sin él del todo abajo no
// se puede tomar tierra; abajo frena el avión (velocidad máxima ×0,75). En tierra no se recoge. En
// táctil va solo: baja al aproximarse a la pista y sube tras el despegue.
const GEAR_TIME = 2.5;
const gear = { down: true, k: 1, hornT: 0 };
function toggleGear() {
  if (!PLANE || S.dead) return;
  if (S.onGround) return flashMsg('TREN BLOQUEADO EN TIERRA', C.yel, 1.5);
  gear.down = !gear.down;
  flashMsg(gear.down ? 'BAJANDO EL TREN' : 'SUBIENDO EL TREN', C.yel, 1.5, false);
  noise(0.6, 0.05, 300, 180);
}
// al reaparecer o retomar un avión: abajo si está en tierra, recogido si vuela
function resetGear() {
  gear.down = S.onGround;
  gear.k = gear.down ? 1 : 0;
}
// aproximación a la pista: cerca de su eje, bajo y lento
function onApproach() {
  return (
    !S.onGround &&
    Math.abs(S.pos.x - RW.x) < 70 &&
    Math.abs(S.pos.z - RW.z) < RW.len / 2 + 500 &&
    S.pos.y - RW.y < 45 &&
    S.speed < LAND_SPEED * 1.35
  );
}
// aviso: en aproximación con el tren arriba (bocina cada segundo)
const gearWarning = () => PLANE && !S.dead && gear.k < 1 && !gear.down && onApproach();
function gearStep(dt) {
  if (!PLANE) return;
  if (isTouch() && !S.dead && !S.onGround) {
    // táctil: automático
    const agl = S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0);
    if (!gear.down && onApproach()) gear.down = true;
    else if (gear.down && !onApproach() && agl > 25) gear.down = false;
  }
  gear.k = THREE.MathUtils.clamp(gear.k + ((gear.down ? 1 : -1) * dt) / GEAR_TIME, 0, 1);
  if (gearWarning() && (gear.hornT -= dt) <= 0) {
    gear.hornT = 1;
    beep(440, 0.25, 'square', 0.05, 330);
  } else if (!gearWarning()) gear.hornT = 0;
}
// ================================================================ COMBUSTIBLE
// → spec.md §5.5 Combustible
// S.fuel va de 1 (lleno) a 0. Un depósito dura FUEL_MIN minutos a toda potencia; al ralentí (o rodando)
// gasta el 40 % y el postquemador suma hasta otro 100 %. Por debajo de FUEL_LOW, aviso y pitido cada
// 4 s; por debajo de FUEL_CRIT, cada 1,5 s. Vacío: el motor se para (engine(), enemies.js). El Apache
// entra en autorrotación; los aviones no pueden acelerar ni subir y planean (bajan a 4 m/s) hasta la
// pista: tocar el suelo fuera de ella los destruye. Se reposta en la base, con el rearme (weapons.js).
// fuelTime: la autonomía (tiempo que queda al gasto actual), en el panel y en la línea de datos del móvil.
let FUEL_MIN;
onVehicle(() => (FUEL_MIN = GROUND ? GROUND_P[AIRCRAFT].fuelMin : F14 ? 6 : AIRCRAFT === 'a10' ? 8 : 9));
const FUEL_LOW = 0.25,
  FUEL_CRIT = 0.1;
let fuelBeepT = 0,
  fuelRate = 0; // gasto actual (fracción del depósito por segundo), suavizado: para la autonomía
// autonomía: tiempo de vuelo que queda gastando como ahora (s); null en la base, sin gasto o vacío
const fuelTime = () => (fuelRate > 0 && S.fuel > 0 && !atBase && !S.dead ? S.fuel / fuelRate : null);
const fuelTimeText = () => {
  const t = fuelTime();
  return t === null ? '--:--' : fmtTime(Math.min(t, 5999));
};
function fuelStep(dt) {
  // en la base (posado o parado en la pista) no gasta: si no, el repostaje nunca acabaría (weapons.js)
  if (S.dead || S.fuel <= 0 || atBase) return;
  const power = PLANE
    ? S.throttle + ab.k // la palanca, no la velocidad: picando no gasta más
    : Math.min(1, Math.hypot(S.vel.x, S.vel.z) / P.maxSpeed);
  const rate = (0.4 + 0.6 * power) / (FUEL_MIN * 60);
  // la autonomía sigue al gasto en ~1 s, sin saltar con cada toque de gas
  fuelRate = fuelRate > 0 ? THREE.MathUtils.damp(fuelRate, rate, 1, dt) : rate;
  S.fuel = Math.max(0, S.fuel - rate * dt);
  if (S.fuel <= 0) {
    [880, 660, 440].forEach((f, i) => setTimeout(() => beep(f, 0.2, 'square', 0.05), i * 150));
    if (GROUND) flashMsg('¡SIN COMBUSTIBLE! · MOTOR PARADO · PIDE RELEVO', C.red, 4);
    else if (!PLANE && !S.autorot) {
      S.autorot = true;
      flashMsg('¡SIN COMBUSTIBLE! AUTORROTACIÓN · POSA EL APACHE DESPACIO', C.red, 4);
    } else if (PLANE) flashMsg('¡SIN COMBUSTIBLE! · PLANEA HASTA LA PISTA', C.red, 4);
    return;
  }
  if (S.fuel < FUEL_LOW && !atBase && (fuelBeepT -= dt) <= 0) {
    fuelBeepT = S.fuel < FUEL_CRIT ? 1.5 : 4;
    beep(480, 0.25, 'square', 0.04, 400);
  } else if (S.fuel >= FUEL_LOW) fuelBeepT = 0;
}

// → spec.md §5.2 Aviones (A-10 y F-14)
// Aviones (F-14 y A-10): tonel (Q a la izquierda, E a la derecha). Una vuelta completa sobre su eje que acaba nivelado,
// con un desplazamiento lateral: las balas enemigas fallan más mientras dura y, con bengalas (X) en el
// aire, los misiles se van tras ellas (enemies.js, rolling()).
// El A-10, más pesado, lo hace más despacio y se desplaza menos.
const ROLL_CD = 1.2; // s que dura y espera tras acabar
let ROLL_TIME, ROLL_SLIDE; // m/s de desplazamiento lateral en mitad del tonel
onVehicle(() => {
  ROLL_TIME = F14 ? 1.1 : 1.5;
  ROLL_SLIDE = F14 ? 16 : 12;
});
let rollT = 0,
  rollDir = 0,
  rollCd = 0;
const rolling = () => rollT > 0;
// → spec.md §4.4 F-14 Tomcat (modelo)
// F-14: alas de flecha variable. Despacio (despegue, aterrizaje, virajes lentos) se abren; al ganar
// velocidad se pliegan hacia atrás sobre los estabilizadores. wingOpen: 1 abiertas, 0 plegadas.
let wingOpen = 1;
function wingSweep(dt) {
  const want = 1 - THREE.MathUtils.clamp((S.speed - 48) / 34, 0, 1);
  wingOpen += THREE.MathUtils.clamp(want - wingOpen, -0.6 * dt, 0.6 * dt); // tardan ~1,7 s de un extremo a otro
  for (const { wing, s } of f14Wings) wing.rotation.y = s * (0.3 - 0.85 * (1 - wingOpen));
}
function barrelRoll(dt) {
  rollCd -= dt;
  if (rollT <= 0 && rollCd <= 0 && (held('KeyQ') || held('KeyE')) && !S.dead) {
    rollDir = held('KeyQ') ? 1 : -1; // Q a la izquierda (alabeo positivo), E a la derecha
    rollT = ROLL_TIME;
    rollCd = ROLL_TIME + ROLL_CD;
    noise(0.4, 0.08, 1200, 300);
  }
  if (rollT <= 0) return false;
  rollT = Math.max(0, rollT - dt);
  const k = 1 - rollT / ROLL_TIME,
    e = k * k * (3 - 2 * k); // entra y sale suave
  S.roll = rollDir * Math.PI * 2 * e;
  // se desplaza hacia el lado del giro
  S.pos.addScaledVector(right, -rollDir * ROLL_SLIDE * Math.sin(Math.PI * k) * dt);
  if (rollT === 0) S.roll = 0; // acaba nivelado
  return true;
}
// → spec.md §5.3 Control manual (teclado)
// CONTROL MANUAL (las tres aeronaves, con teclado). Por defecto se estabilizan solas al soltar las
// teclas. En manual (opción settings.attHold, Mayús pulsada o Bloq Mayús activo) lo que se marca se
// conserva al soltar: en los aviones el alabeo (A/D) y la subida o bajada (W/S) (holdRoll, holdVy);
// en el Apache el avance (W/S), el giro (A/D) y la subida o bajada (R/F) (HH). Se corrige pulsando
// hacia el otro lado, de seguido (pasa por el cero sin pararse), y L lo nivela o estabiliza suave. Al entrar congela lo que lleva; al salir, vuelve al automático.
// El mando y el táctil (sticks que vuelven al centro) se suman encima. En táctil, nunca (la opción
// ni se ofrece).
const manualMode = () => !isTouch() && (settings.attHold || held('ShiftLeft', 'ShiftRight') || capsOn);
let manualOn = false;
const HOLD_ROLL_RATE = 1.3, // rad/s de alabeo con la tecla pulsada
  HOLD_CLIMB_RATE = 0.9; // fracción de la subida máxima por segundo
let holdRoll = 0,
  holdVy = 0,
  leveling = false,
  levelPrev = false;
// mueve v con la tecla (dir) a ritmo rate, de seguido: pasa por el cero sin pararse
const holdAxis = (v, dir, rate, max) => THREE.MathUtils.clamp(v + dir * rate, -max, max);
function attitudeHold(dt, BANK) {
  const kTurn = (held('KeyA', 'ArrowLeft') ? 1 : 0) - (held('KeyD', 'ArrowRight') ? 1 : 0),
    kLift = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
  levelKey(holdRoll || holdVy);
  if (kTurn || kLift) leveling = false;
  holdRoll = holdAxis(holdRoll, kTurn, HOLD_ROLL_RATE * dt, BANK);
  holdVy = holdAxis(holdVy, kLift, HOLD_CLIMB_RATE * P.climbMax * dt, P.climbMax);
  if (leveling) {
    const toward = (v, r) => (Math.abs(v) <= r ? 0 : v - Math.sign(v) * r);
    holdRoll = toward(holdRoll, 1.6 * dt);
    holdVy = toward(holdVy, 1.2 * P.climbMax * dt);
    if (!holdRoll && !holdVy) leveling = false;
  }
  return {
    turn: THREE.MathUtils.clamp(holdRoll / BANK + analog.turn, -1, 1),
    lift: THREE.MathUtils.clamp(holdVy / P.climbMax + analog.lift, -1, 1),
  };
}
// Apache en manual: avance, giro y subida como fracción (-1…1) de lo máximo
const HH = { thr: 0, turn: 0, lift: 0 };
const towardZero = (v, r) => (Math.abs(v) <= r ? 0 : v - Math.sign(v) * r);
function levelKey(any) {
  const lv = held('KeyL');
  if (lv && !levelPrev && any) {
    leveling = true;
    flashMsg(PLANE ? 'NIVELANDO' : 'ESTABILIZANDO', C.grn, 1);
  }
  levelPrev = lv;
}
function heliHold(dt) {
  const k = (key, arrow) => held(key) || (!tadsOn() && held(arrow)), // (con el TADS, las flechas apuntan)
    kThr = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0),
    kTurn = (k('KeyA', 'ArrowLeft') ? 1 : 0) - (k('KeyD', 'ArrowRight') ? 1 : 0),
    kLift = (held('KeyR', 'PageDown') ? 1 : 0) - (held('KeyF', 'PageUp') ? 1 : 0);
  levelKey(HH.thr || HH.turn || HH.lift);
  if (kThr || kTurn || kLift) leveling = false;
  HH.thr = holdAxis(HH.thr, kThr, 0.8 * dt, 1);
  HH.turn = holdAxis(HH.turn, kTurn, 1.2 * dt, 1);
  HH.lift = holdAxis(HH.lift, kLift, 1.0 * dt, 1);
  if (leveling) {
    HH.thr = towardZero(HH.thr, 1.2 * dt);
    HH.turn = towardZero(HH.turn, 1.5 * dt);
    HH.lift = towardZero(HH.lift, 1.5 * dt);
    if (!HH.thr && !HH.turn && !HH.lift) leveling = false;
  }
  const c = v => THREE.MathUtils.clamp(v, -1, 1);
  return { thr: c(HH.thr + analog.thr), turn: c(HH.turn + analog.turn), lift: c(HH.lift + analog.lift) };
}
// → spec.md §4.5 Postquemador (A-10 y F-14)
// postquemador encendido del todo (ab.k = 1): velocidad máxima +30 % en el F-14 y +20 % en el A-10, y
// aceleración +50 %; se enciende con R y la palanca a fondo (abIn); al apagarlo, vuelve poco a poco a su máxima
let AB_BOOST;
onVehicle(() => (AB_BOOST = F14 ? 0.3 : PLANE ? 0.2 : 0));
// → spec.md §5.2 Aviones (A-10 y F-14)
// Gas y velocidad son cosas distintas: R/F mueven la palanca (S.throttle, 0–1, THR_RATE por segundo) y
// se queda donde la dejas; la palanca fija la velocidad a la que tiende el avión en vuelo nivelado (de la
// mínima a la máxima), que alcanza poco a poco (THR_K por segundo de la diferencia). Aparte, la
// gravedad a lo largo de la trayectoria (ENERGY_G × su seno) frena al subir y acelera al picar, así que
// al subir se va más lento y al picar más rápido con la misma palanca; picando puede pasar de la máxima
// hasta ×(1 + DIVE_MAX). Virar también cuesta velocidad: el ala sostiene el factor de carga
// n = 1 / cos(alabeo), y frena TURN_DRAG × (n − 1) m/s² (nada en recto, ~5 m/s² al alabeo máximo); el
// tonel, BARREL_DRAG mientras dura.
const THR_RATE = 0.6,
  THR_K = 0.35,
  ENERGY_G = 14,
  DIVE_MAX = 0.3,
  TURN_DRAG = 3.5,
  BARREL_DRAG = 4;
// mando de gas (−1…1) en este paso: en los aviones mueve la palanca; en el Apache es el avance, y lo
// muestra la palanca del panel (drawThrottle, sensors.js)
let throttleIn = 0,
  abIn = 0; // postquemador pedido: R con la palanca a fondo (afterburnerStep, aircraft.js)
// → spec.md §5.2 Aviones (A-10 y F-14)
// F-14: cabeceo de verdad. La palanca (W/S) cambia el ángulo de la trayectoria (gam) hasta F14_PITCH rad/s
// (menos despacio), progresivo (S.gq la sigue con F14_PITCH_K y F14_PITCH_ACC), sin límite: picados hasta la vertical y loops. Al pasar de la vertical (±90°) sigue
// por el otro lado, invertido: el rumbo da media vuelta y flip suma π (medio tonel), con lo que la
// orientación no salta. Invertido, tirar sigue llevando el morro hacia la cabina: un loop completo es
// mantener S. Al soltar la palanca (o con A/D, o empujando) invertido, se endereza solo con medio tonel
// (F14_RIGHT_RATE); derecho y sin palanca, la trayectoria vuelve sola a nivel (F14_LEVEL_K), salvo en
// manual, que la conserva. Tirar cuesta velocidad (F14_PULL_DRAG por rad/s); subir y picar, la energía
// de siempre. El alabeo, más suave: F14_ROLL_K y como mucho F14_ROLL_RATE rad/s.
const F14_PITCH = 1.15,
  F14_PITCH_K = 2.2, // el cabeceo entra y sale suave, como el alabeo: amortiguación y aceleración máxima
  F14_PITCH_ACC = 1.6, // rad/s²
  F14_LEVEL_K = 1.1,
  F14_RIGHT_RATE = 3.2,
  F14_PULL_DRAG = 3,
  F14_ROLL_K = 2.2,
  F14_ROLL_RATE = 1.6;
function f14Pitch(dt, stick, turn) {
  const pullK = THREE.MathUtils.clamp(S.speed / P.minSpeed - 0.4, 0.4, 1), // despacio, cabecea peor
    man = manualOn && !leveling;
  // invertido: medio tonel para enderezarse si no se tira de la palanca (o se vira)
  if (Math.cos(S.flip) < 0.999 && (stick <= 0 || turn)) {
    const to = Math.round(S.flip / (Math.PI * 2)) * Math.PI * 2,
      d = to - S.flip;
    S.flip = Math.abs(d) <= F14_RIGHT_RATE * dt ? to : S.flip + Math.sign(d || 1) * F14_RIGHT_RATE * dt;
  }
  if (Math.cos(S.flip) > 0.999) S.flip = 0;
  // la velocidad de cabeceo que se pide: la de la palanca o, sin ella (derecho y en automático), la que
  // lleva la trayectoria a nivel; la de verdad (S.gq) la sigue poco a poco, como el alabeo
  const want =
    stick || man || Math.cos(S.flip) <= 0.95
      ? stick * F14_PITCH * pullK * Math.cos(S.flip)
      : THREE.MathUtils.clamp(-S.gam * F14_LEVEL_K, -F14_PITCH, F14_PITCH);
  const dq = THREE.MathUtils.damp(S.gq, want, F14_PITCH_K, dt) - S.gq;
  S.gq += THREE.MathUtils.clamp(dq, -F14_PITCH_ACC * dt, F14_PITCH_ACC * dt);
  S.gam += S.gq * dt;
  S.speed = Math.max(P.minSpeed, S.speed - F14_PULL_DRAG * Math.abs(S.gq) * dt);
  // pasada la vertical tirando: por el otro lado, invertido (el rumbo da media vuelta); empujando (vuelo
  // de g negativas), se queda en la vertical
  if (Math.abs(S.gam) > Math.PI / 2 && stick <= 0) {
    S.gam = Math.sign(S.gam) * (Math.PI / 2 - 0.001);
    S.gq = 0;
  } else if (Math.abs(S.gam) > Math.PI / 2) {
    S.gam = Math.sign(S.gam) * Math.PI - S.gam;
    S.gq = -S.gq; // (por el otro lado, la trayectoria baja)
    S.yaw += Math.PI;
    S.flip = THREE.MathUtils.euclideanModulo(S.flip + Math.PI, Math.PI * 2);
    fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
  }
}
const onRunwayAt = (x, z) => Math.abs(x - RW.x) < RW.w / 2 + 1 && Math.abs(z - RW.z) < RW.len / 2;
function stepPlane(dt) {
  if (F14) wingSweep(dt);
  const thr = axis((held('KeyR', 'PageDown') ? 1 : 0) - (held('KeyF', 'PageUp') ? 1 : 0), analog.thr);
  let turn = axis((held('KeyA', 'ArrowLeft') ? 1 : 0) - (held('KeyD', 'ArrowRight') ? 1 : 0), analog.turn);
  let lift = axis((held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0), analog.lift); // como una palanca: S tira (sube), W empuja (baja)
  throttleIn = thr;
  // al retomar un avión (o tras reaparecer), la palanca que mantiene su velocidad
  if (S.throttle === null) S.throttle = THREE.MathUtils.clamp((S.speed - P.minSpeed) / (P.maxSpeed - P.minSpeed), 0, 1);
  S.throttle = THREE.MathUtils.clamp(S.throttle + thr * THR_RATE * dt, 0, 1);
  abIn = S.throttle >= 1 && thr > 0 ? thr : 0;
  overRunway = onRunwayAt(S.pos.x, S.pos.z);

  if (S.onGround) {
    // rodando por la pista: empuje suave según la palanca, freno fuerte (F), dirección por la rueda de morro
    const push = S.fuel > 0 ? 10.5 * S.throttle * engine() * (1 + 0.5 * ab.k) : 0;
    S.speed = THREE.MathUtils.clamp(S.speed + (thr < 0 ? -16 : push - 1.5) * dt, 0, P.maxSpeed);
    S.yawVel = turn * 0.45 * Math.min(1, S.speed / 8);
    S.yaw += S.yawVel * dt;
    S.roll = THREE.MathUtils.damp(S.roll, 0, 6, dt);
    S.flip = S.gam = S.gq = 0;
    holdRoll = holdVy = 0;
    leveling = false;
    fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    S.vel.copy(fwd).multiplyScalar(S.speed);
    S.pos.addScaledVector(S.vel, dt);
    S.pos.y = RW.y + GEAR_Y;
    S.vy = 0;
    // fuera de la pista rodando (o, en el portaaviones, por la borda): destruido
    if (!onRunwayAt(S.pos.x, S.pos.z) && (S.speed > 3 || RW.y > 0)) {
      flashMsg('SALIDA DE PISTA', C.red, 2.5);
      hitPlayer(200);
      return;
    }
    if (lift > 0 && S.speed >= ROTATE_SPEED) {
      S.onGround = false;
      S.vy = 3;
    } // rotación: despega
    S.pitch = THREE.MathUtils.damp(S.pitch, lift > 0 && S.speed > ROTATE_SPEED * 0.8 ? 0.12 : 0, 4, dt);
    return;
  }

  // con el tren abajo, más resistencia; con el postquemador, más velocidad máxima y más aceleración
  const vmax = P.maxSpeed * engine() * (1 - 0.25 * gear.k) * (1 + AB_BOOST * ab.k);
  // la palanca fija la velocidad a la que tiende (en vuelo nivelado); la gravedad, subiendo o picando
  const vt = Math.max(P.minSpeed, P.minSpeed + (vmax - P.minSpeed) * S.throttle),
    slope = THREE.MathUtils.clamp(S.vy / Math.max(S.speed, 1), -1, 1), // seno de la trayectoria
    grav = -ENERGY_G * slope,
    turnDrag = rolling() ? BARREL_DRAG : TURN_DRAG * (1 / Math.cos(Math.min(Math.abs(S.roll), 1.15)) - 1),
    thrust =
      S.fuel > 0
        ? THREE.MathUtils.clamp(THR_K * (vt - S.speed), -8, P.accel * engine() * (1 + 0.5 * ab.k))
        : thr < 0
          ? -P.accel
          : -3; // sin motor: pierde velocidad poco a poco (F frena)
  S.speed = THREE.MathUtils.clamp(
    S.speed + (thrust + grav - turnDrag) * dt,
    P.minSpeed,
    Math.max(P.minSpeed, vmax * (1 + DIVE_MAX)),
  );
  // fuera de la zona de operaciones, vira solo hacia el centro
  const edge = WORLD / 2 - 70;
  outOfZone = Math.abs(S.pos.x) > edge || Math.abs(S.pos.z) > edge;
  if (outOfZone) {
    const want = Math.atan2(S.pos.x, S.pos.z),
      d = Math.atan2(Math.sin(want - S.yaw), Math.cos(want - S.yaw));
    if (Math.abs(d) > 0.2) turn = Math.sign(d);
  }
  const BANK = 1.15; // ~65° de alabeo máximo
  const stick = lift, // (la palanca tal cual: el F-14 la usa para el cabeceo, aunque vaya en manual)
    stickTurn = turn;
  {
    const man = manualMode();
    if (man && !manualOn) {
      holdRoll = rolling() ? 0 : THREE.MathUtils.clamp(S.roll, -BANK, BANK);
      holdVy = THREE.MathUtils.clamp(S.vy, -P.climbMax, P.climbMax);
    } else if (!man && manualOn) {
      holdRoll = holdVy = 0;
      leveling = false;
    }
    manualOn = man;
    if (man) ({ turn, lift } = attitudeHold(dt, BANK));
    if (outOfZone) {
      // vuelve a la zona virando solo y, al entrar, sigue nivelado
      holdRoll = 0;
      const want = Math.atan2(S.pos.x, S.pos.z),
        d = Math.atan2(Math.sin(want - S.yaw), Math.cos(want - S.yaw));
      if (Math.abs(d) > 0.2) turn = Math.sign(d);
    }
  }
  const upright = Math.cos(S.flip) > 0.95; // (F-14: invertido o dándose la vuelta, no vira)
  if (upright && barrelRoll(dt))
    S.yawVel = 0; // en el tonel mantiene el rumbo
  else {
    // alabeo progresivo: el viraje entra y sale suave (el F-14, con una velocidad de alabeo limitada)
    const want = upright ? turn * BANK : 0;
    if (F14) {
      const r = THREE.MathUtils.damp(S.roll, want, F14_ROLL_K, dt) - S.roll;
      S.roll += THREE.MathUtils.clamp(r, -F14_ROLL_RATE * dt, F14_ROLL_RATE * dt);
    } else S.roll = THREE.MathUtils.damp(S.roll, want, 1.6, dt);
    S.yawVel = (S.roll / BANK) * P.yawMax * (F14 ? 0.9 + 0.25 * wingOpen : 1); // alas abiertas: vira mejor
  }
  if (F14) {
    S.yawVel *= Math.max(0.25, Math.cos(S.gam)); // (en vertical, apenas cambia de rumbo)
    f14Pitch(dt, stick, stickTurn);
  }
  S.yaw += S.yawVel * dt;
  fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
  right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
  if (F14) {
    // la trayectoria: hacia delante cos(gam), hacia arriba sin(gam)
    S.vel.copy(fwd).multiplyScalar(S.speed * Math.cos(S.gam));
    S.vy = S.speed * Math.sin(S.gam);
  } else {
    S.vel.copy(fwd).multiplyScalar(S.speed);
    // lento, sube peor: a la velocidad mínima solo el 40 % del ascenso máximo
    const climbK = THREE.MathUtils.clamp((S.speed - 0.8 * P.minSpeed) / (0.5 * P.minSpeed), 0, 1);
    const wantVy = (lift > 0 ? lift * engine() * climbK : lift) * P.climbMax;
    S.vy = THREE.MathUtils.damp(S.vy, S.fuel > 0 ? wantVy : Math.min(wantVy, -4), 2.5, dt); // sin combustible, planea
  }

  const next = S.pos.clone().addScaledVector(S.vel, dt);
  next.y += S.vy * dt;
  const half = WORLD / 2 - 10;
  next.x = THREE.MathUtils.clamp(next.x, -half, half);
  next.z = THREE.MathUtils.clamp(next.z, -half, half);
  const overRw = onRunwayAt(next.x, next.z),
    canLand = overRw && S.speed <= LAND_SPEED && Math.abs(S.roll) < 0.3 && !S.flip && gear.k >= 1; // sin tren no se toma tierra
  // cualquier contacto con un árbol, un edificio u otro obstáculo destruye el avión (sobre la pista no:
  // en el portaaviones la pista es la propia cubierta, que también es un obstáculo)
  const th = terrainH(next.x, next.z),
    ob = obstacleAt(next.x, next.z, 3);
  if (ob?.h > 0 && !overRw && next.y < th + ob.h + 1.5) return collide();
  // (el relieve es suelo: el avión no baja de P.minAlt sobre él)
  const floor = canLand ? RW.y + GEAR_Y : overRw ? Math.max(P.minAlt, RW.y + GEAR_Y) : th + P.minAlt;
  if (next.y < floor) {
    // sin combustible, tocar el suelo fuera de la pista es estrellarse
    if (S.fuel <= 0 && !canLand && !(overRw && next.y >= RW.y + GEAR_Y)) {
      flashMsg('SIN COMBUSTIBLE · AVIÓN PERDIDO', C.red, 3);
      return playerDown();
    }
    next.y = floor;
    S.vy = Math.max(0, S.vy);
    holdVy = Math.max(0, holdVy); // contra el suelo se anula la bajada mantenida
    if (F14 && S.gam < 0) S.gam = S.gq = 0; // (el F-14, contra el suelo, sale nivelado)
  }
  if (next.y >= P.maxAlt) {
    holdVy = Math.min(0, holdVy); // y en el techo, la subida
    if (F14 && S.gam > 0) S.gam = S.gq = 0;
  }
  next.y = Math.min(next.y, P.maxAlt);
  S.pos.copy(next);
  if (canLand && S.pos.y <= RW.y + GEAR_Y + 0.01) {
    // toma de tierra
    S.onGround = true;
    S.throttle = 0; // al tocar tierra, gas al ralentí
    S.roll = 0;
    S.yawVel = 0;
    noise(0.25, 0.12, 700, 200);
  }
  S.pitch = F14 ? S.gam : THREE.MathUtils.damp(S.pitch, (S.vy / P.climbMax) * 0.35, 3, dt);
  S.crash = Math.max(0, S.crash - dt);
}
