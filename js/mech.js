// APACHE · A-10 — Transformación en mech (oculta: no se puede activar)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ TRANSFORMACIÓN EN MECH
// → requirements.md §5.7 Transformación en mech (oculta)
// Con T, la unidad del jugador pasa de vehículo a mech y al revés, en MECH_TIME s y en tres fases que se
// solapan (MECH_PH): piernas, torso y brazos, cabina y hombros (al volver, al revés). Mientras tanto no
// dispara y, si va por tierra, no se mueve.
// - Blindados: las piezas del propio vehículo se reconfiguran. Cada tren de rodaje (cadena, ruedas y
//   faldones) gira hasta quedar vertical y es una espinilla; bajo el casco salen muslos y, al final de la
//   cadena, un pie. El casco sube y es la cintura; la torreta sube sobre una columna y es el torso (girar
//   la torreta es girar el torso). El cañón pasa al brazo derecho, y la ametralladora a un brazo izquierdo;
//   encima sale la cabina (la cabeza). El M1A1 abre en los hombros dos lanzamisiles (LRM); el M2 sube el
//   lanzador del TOW al hombro izquierdo.
// - Aeronaves: también con sus piezas (AIR_REGIONS): el fuselaje es el torso, con la cabina en el pecho;
//   alas, derivas o estabilizadores, los brazos; lanzadores y cargas, los antebrazos; motores, cajones o
//   góndolas, las piernas; lo que sobra (rotor, cola, ala), la espalda. El cañón va en la mano derecha y
//   los cohetes y misiles salen del antebrazo izquierdo. Vuela como el Apache, se posa y camina.
// Las piernas, al andar, ponen cada pie en el suelo (cinemática inversa de dos tramos: muslo y espinilla).
// Los parámetros de la física (P) se cambian por los del mech y se devuelven al volver (P0).
// oculto: sin opción para activarlo (el código y su especificación siguen, §5.7)
const MECH = false;
delete settings.mech; // (la antigua opción MECH (BETA))
const MECH_TIME = 2.4,
  MECH_PH = [
    [0, 0.5], // piernas (y el casco o la cadera, arriba)
    [0.3, 0.75], // torso, brazos y armas
    [0.6, 1], // cabina y hombros
  ],
  MECH_STEP = 1.6, // altura de lo que el caminante pisa y sube
  MECH_AIR_UP = 12, // altura sobre el suelo para volver a avión en vuelo
  MECH_FOOT = 0.25; // altura del tobillo sobre el suelo
// on: forma pedida; k: 0 vehículo … 1 mech (la animación); ph: fase de la marcha; said: la fase que ya sonó
// back: anda hacia atrás; hipT: el giro de la cadera hacia donde anda
const mech = { on: false, k: 0, ph: 0, rig: null, said: -1, back: false, hipT: 0 };
const mechBusy = () => MECH && mech.k > 0 && mech.k < 1;
const mechOn = () => MECH && mech.on && mech.k >= 1;
// aeronave en mech: las flechas apuntan (la mira del mech, más abajo)
const mechAiming = () => MECH && !GROUND && mech.on;
const mechEase = k => k * k * (3 - 2 * k);
const mechPh = i => mechEase(THREE.MathUtils.clamp((mech.k - MECH_PH[i][0]) / (MECH_PH[i][1] - MECH_PH[i][0]), 0, 1));
const P0 = { ...P };
const _lerp = THREE.MathUtils.lerp;

// ---- Cada tipo ----
// Blindados: T, muslo; len, largo de la cadena; sZ, lo que se acorta como espinilla; hip, la cadera (en el
// casco); gunTo, el cañón en el brazo derecho (en la torreta); armL, el antebrazo izquierdo; towTo (M2), el
// TOW en el hombro. Aeronaves: sc, tamaño del cuerpo; T y S, muslo y espinilla; veh, la mochila (giro,
// tamaño y sitio).
const MS = {
  m1a1: {
    T: 1.7,
    len: 5.2,
    sZ: 0.6,
    hip: { x: 0.98, y: 0.45, z: 0.25 },
    gunTo: [1.55, 0.05, -0.7],
    armL: [-1.55, 0.05, -0.7],
    pods: true,
  },
  m2: {
    T: 1.6,
    len: 4.5,
    sZ: 0.65,
    hip: { x: 0.96, y: 0.45, z: 0.15 },
    gunTo: [1.3, 0.0, -0.45],
    armL: [-1.25, 0.0, -0.45],
    towTo: [-0.75, 0.85, 0.4],
  },
  // aeronaves: sc, tamaño del cuerpo; esqueleto (en sus unidades): cadera (hipX, hipY), muslo T y espinilla S,
  // hombros (shX, shY), brazo LA, torso (torsoY), cabeza (headY) y espalda (pack)
  apache: {
    sc: 1,
    T: 1.5,
    S: 1.6,
    hipX: 0.55,
    hipY: -0.9,
    shX: 1.2,
    shY: 1.35,
    LA: 1.2,
    torsoY: 0.3,
    headY: 1.8,
    pack: [0, 1.0, 0.75],
  },
  a10: {
    sc: 1.1,
    T: 1.5,
    S: 1.6,
    hipX: 0.75,
    hipY: -0.9,
    shX: 1.5,
    shY: 1.45,
    LA: 1.35,
    torsoY: 0.45,
    headY: 2.35,
    pack: [0, 0.8, 0.95],
  },
  f14: {
    sc: 1.15,
    T: 1.5,
    S: 1.7,
    hipX: 0.7,
    hipY: -0.9,
    shX: 1.35,
    shY: 1.45,
    LA: 1.35,
    torsoY: 0.4,
    headY: 1.8,
    pack: [0, 0.6, 0.85],
  },
}[AIRCRAFT];
const MECH_STAND = 0.92; // de pie, la cadera a este tanto del largo de la pierna
// blindados: cuánto sube el casco (de pie)
if (GROUND) {
  MS.S = MS.len * MS.sZ;
  MS.lift = MECH_STAND * (MS.T + MS.S) + MECH_FOOT - MS.hip.y;
}
// aeronaves: la altura del centro sobre el suelo, de pie
const standAlt = () => (GROUND ? 0 : MS.sc * (-MS.hipY + MECH_STAND * (MS.T + MS.S) + MECH_FOOT));
MS.p = GROUND
  ? {
      m1a1: {
        accel: 5,
        maxSpeed: 9,
        reverseMax: 5,
        turn: 1.5,
        turretRate: 1.4,
        elevMin: -0.35,
        elevMax: 0.6,
        armor: { front: 0.45, side: 0.55, rear: 0.8, small: 0.15 },
      },
      m2: {
        accel: 6,
        maxSpeed: 11,
        reverseMax: 6,
        turn: 1.7,
        turretRate: 1.6,
        elevMin: -0.35,
        elevMax: 1.0,
        armor: { front: 0.75, side: 0.85, rear: 1.1, small: 0.35 },
      },
    }[AIRCRAFT]
  : {
      accel: 28,
      maxSpeed: 20,
      reverseMax: 10,
      strafeMax: 14,
      drag: 1.4,
      yawAccel: 2.2,
      yawMax: 1.5,
      yawDrag: 3,
      climb: 24,
      climbMax: 8,
      minAlt: standAlt(),
      maxAlt: PLANE ? 150 : 120,
    };
if (GROUND) Object.assign(MS.p, { hitY: P0.hitY + MS.lift + 0.5, muzzleY: P0.muzzleY + MS.lift + 0.5 });

// ---- Piezas ----
function mechMats() {
  const cols = GROUND ? ARMOR_COLS : CAMO_COLS;
  return {
    plate: GROUND ? armorMats().hull : camoMat('#ffffff', 0.4, 0.75, cols),
    plate2: GROUND ? armorMats().hull2 : camoMat('#cfcfcf', 0.4, 0.8, cols),
    joint: new THREE.MeshStandardMaterial({ color: '#2b2d29', roughness: 0.5, metalness: 0.6 }),
    tube: new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 }),
    canopy: new THREE.MeshStandardMaterial({ color: '#1b2a33', roughness: 0.15, metalness: 0.6 }),
    visor: new THREE.MeshStandardMaterial({ color: '#ff5030', emissive: '#ff3a1a', emissiveIntensity: 1.4 }),
    glow: new THREE.MeshBasicMaterial({
      color: '#ffb35a',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
}
function mBox(w, h, d, m, x = 0, y = 0, z = 0, parent = null) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  parent?.add(o);
  return o;
}
function mBall(r, m, x = 0, y = 0, z = 0, parent = null) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  parent?.add(o);
  return o;
}
function mCyl(r, len, m, x = 0, y = 0, z = 0, parent = null) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m);
  o.rotation.x = Math.PI / 2; // a lo largo de z
  o.position.set(x, y, z);
  o.castShadow = true;
  parent?.add(o);
  return o;
}
// tramo estirable (muslo, espinilla, brazo): una caja de largo 1 hacia −y que setLink coloca y estira
function mLink(w, d, m, parent) {
  const g = new THREE.Group();
  mBox(w, 1, d, m, 0, -0.5, 0, g);
  parent.add(g);
  return g;
}
const _la = new THREE.Vector3();
function setLink(g, a, b) {
  g.position.copy(a);
  _la.copy(b).sub(a);
  g.rotation.set(Math.atan2(-_la.z, -_la.y), 0, 0); // (en el plano y-z: piernas y brazos van de frente)
  g.scale.y = Math.max(0.01, _la.length());
}
// cabina (la cabeza): bloque, cristal, visor que brilla, cúpula y antenas
function mHead(mt, parent, s = 1) {
  const h = new THREE.Group();
  mBox(0.9 * s, 0.5 * s, 0.8 * s, mt.plate, 0, 0.25 * s, 0, h);
  mBox(0.7 * s, 0.3 * s, 0.1 * s, mt.canopy, 0, 0.32 * s, -0.42 * s, h);
  mBox(0.6 * s, 0.07 * s, 0.05 * s, mt.visor, 0, 0.3 * s, -0.48 * s, h);
  mBox(0.4 * s, 0.25 * s, 0.4 * s, mt.canopy, 0, 0.58 * s, 0, h);
  for (const sx of [-1, 1]) mBox(0.03 * s, 0.6 * s, 0.03 * s, mt.joint, sx * 0.38 * s, 0.7 * s, 0.25 * s, h);
  parent.add(h);
  return h;
}

// ---- Blindados: las piezas del vehículo y las del mech ----
function mechBuildArmor() {
  const mt = mechMats(),
    u = AV.userData,
    tur = u.turret,
    rig = { legs: [], parts: [], pods: [] };
  // los trenes de rodaje (y lo que va en los costados: faldones, placas, faros…) pasan a un grupo por lado
  for (const s of [-1, 1]) {
    const side = new THREE.Group();
    for (const o of [...AV.children])
      if (o !== tur && Math.sign(o.position.x) === s && Math.abs(o.position.x) > 0.85) side.add(o);
    AV.add(side);
    const hip = new THREE.Vector3(s * MS.hip.x, MS.hip.y, MS.hip.z),
      leg = {
        s,
        side,
        hip,
        thigh: mLink(0.42, 0.55, mt.plate, AV),
        piston: mLink(0.12, 0.12, mt.joint, AV),
        hipBall: mBall(0.32, mt.joint, hip.x, hip.y, hip.z, AV),
        knee: mBall(0.3, mt.joint, 0, 0, 0, AV),
        foot: new THREE.Group(),
      };
    mBox(0.75, 0.22, 1.3, mt.plate, 0, -0.14, -0.3, leg.foot);
    mBox(0.55, 0.16, 0.5, mt.joint, 0, -0.17, 0.5, leg.foot); // espolón
    AV.add(leg.foot);
    rig.legs.push(leg);
  }
  // columna de la cintura (bajo la torreta)
  rig.waist = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1, 12), mt.joint);
  rig.waist.position.copy(tur.position);
  AV.add(rig.waist);
  rig.tur0 = tur.position.clone();
  rig.gun0 = u.gun.position.clone();
  // hombreras y brazos (de la hombrera al antebrazo; el derecho es el cañón)
  rig.padR = mBox(0.75, 0.45, 1.1, mt.plate, 1.45, 0.75, -0.1, tur);
  rig.padL = mBox(0.75, 0.45, 1.1, mt.plate, -1.45, 0.75, -0.1, tur);
  rig.armR = mLink(0.32, 0.36, mt.plate2, tur);
  rig.armL = mLink(0.32, 0.36, mt.plate2, tur);
  rig.cuff = mBox(0.7, 0.55, 0.9, mt.plate, 0, 0, 0.15, u.gun); // forro del antebrazo derecho
  // antebrazo izquierdo con dos cañones (el M1A1, la M2 de 12,7 mm; el M2, la coaxial); apunta con el cañón
  const fl = new THREE.Group();
  fl.position.fromArray(MS.armL);
  mBox(0.55, 0.5, 1.1, mt.plate, 0, 0, -0.2, fl);
  for (const sx of [-0.12, 0.12]) mCyl(0.05, 0.9, mt.joint, sx, -0.05, -1.1, fl);
  rig.muzL = new THREE.Object3D();
  rig.muzL.position.set(0, -0.05, -1.6);
  fl.add(rig.muzL);
  tur.add(fl);
  rig.foreL = fl;
  for (const o of [rig.padR, rig.padL, rig.cuff, fl]) rig.parts.push({ o, ph: 1 });
  // cabina
  rig.head = mHead(mt, tur);
  rig.head.position.set(-0.1, 0.4, -0.55);
  // M1A1: lanzamisiles de hombro (2×3 tubos), detrás, sobre la cesta
  if (MS.pods)
    for (const s of [-1, 1]) {
      const pod = new THREE.Group();
      pod.position.set(s * 0.85, 1.0, 0.9);
      mBox(0.8, 0.55, 1.0, mt.plate, 0, 0, 0, pod);
      for (let i = 0; i < 6; i++)
        mCyl(0.08, 0.05, mt.tube, ((i % 3) - 1) * 0.22, ((i / 3) | 0) * 0.24 - 0.12, -0.51, pod);
      tur.add(pod);
      rig.pods.push(pod);
    }
  if (u.tow) rig.tow0 = u.tow.position.clone();
  return rig;
}

// ---- Aeronaves: las piezas del aparato pasan a ser el cuerpo ----
// Cada pieza del modelo (aircraft.js) se asigna, por dónde está (el centro de su caja), a una región; la
// región gira sobre su pivote y, en el mech, va a un hueso del esqueleto (torso, espalda, cabeza, y por
// lado: brazo, antebrazo, muslo, espinilla y pie) con su sitio (at), su giro (rot: [eje, ángulo]…, en
// orden) y su escala (sc, en los ejes de la pieza). Las regiones de lado (side) se definen para la
// derecha (+x) y se reflejan para la izquierda; bs fija el lado del hueso. La última, sin test, se queda
// con lo que no encaje en otra. Entre medias, cada región va de su sitio en el aparato al del mech.
const PI2 = Math.PI / 2,
  UP_BACK = [
    ['x', -PI2],
    ['y', Math.PI],
  ], // de pie en la espalda: lo de atrás, arriba; lo de arriba, atrás
  NOSE_UP = [
    ['x', PI2],
    ['y', Math.PI],
  ]; // de pie con el morro arriba y la cabina delante
const AIR_REGIONS = {
  apache: [
    // el rotor, sobre la viga de cola, en la espalda; la viga sube por la espalda con la deriva atrás
    {
      test: (c, b, o) => o === rotor || (Math.abs(c.x) < 0.3 && c.y > 1.15 && c.z > -0.1 && c.z < 0.4),
      pivot: [0, 1.6, 0.1],
      bone: 'pack',
      at: [0, 1.8, 0.25],
      sc: [0.45, 0.45, 0.45],
      ph: 2,
    },
    {
      test: (c, b, o) => o === tailRotor || c.z > 2.6,
      pivot: [0, 0.25, 2.7],
      bone: 'pack',
      at: [0, -0.5, 0.2],
      rot: UP_BACK,
      sc: [0.5, 0.5, 0.5],
      ph: 2,
    },
    // el TADS del morro (dos ojos y el PNVS encima) es la cabeza
    {
      test: c => c.z < -3.2 && c.y < 0.1 && Math.abs(c.x) < 0.5,
      pivot: [0, -0.42, -3.55],
      bone: 'head',
      at: [0, 0.3, 0],
      sc: [1.5, 1.5, 1.5],
      ph: 2,
    },
    // el cañón M230, bajo el antebrazo derecho
    {
      test: c => Math.abs(c.x) < 0.2 && c.y < -0.8 && c.z < -1.5 && c.z > -3,
      pivot: [0, -0.9, -2.2],
      bone: 'fore',
      bs: 1,
      at: [0, -0.45, -0.55],
      ph: 1,
    },
    // el tren principal, en el talón
    {
      side: true,
      test: c => Math.abs(c.x) > 0.6 && c.y < -0.9 && c.z < -0.8 && c.z > -1.8,
      pivot: [0.84, -1.15, -1.4],
      bone: 'foot',
      at: [0, 0.1, 0.45],
      sc: [0.9, 0.9, 0.9],
      ph: 0,
    },
    // lanzadores (Hellfire e Hydra) y pilones: el antebrazo, apuntando adelante
    {
      side: true,
      test: c => Math.abs(c.x) > 0.9 && c.y < 0.05 && c.z > -0.5 && c.z < 1,
      pivot: [1.3, -0.3, 0.25],
      bone: 'fore',
      at: [0, -0.1, -0.35],
      sc: [0.9, 0.9, 1],
      ph: 1,
    },
    // el ala corta, colgando del hombro: el brazo
    {
      side: true,
      test: c => Math.abs(c.x) > 0.9 && c.y < 0.3 && c.z > -0.5 && c.z < 1,
      pivot: [0.45, 0.12, 0.25],
      bone: 'up',
      rot: [['z', -PI2]],
      sc: [0.75, 3, 1],
      ph: 1,
    },
    // los motores, sobre los hombros
    {
      side: true,
      test: c => Math.abs(c.x) > 0.4 && c.y > 0.45 && c.z > -0.4 && c.z < 2.6,
      pivot: [0.78, 0.72, 0.85],
      bone: 'torso',
      at: [1.1, 1.15, 0.15],
      sc: [0.9, 0.9, 0.9],
      ph: 1,
    },
    // los cajones de los costados, de pie: las espinillas (el extremo trasero, en la rodilla)
    {
      side: true,
      test: (c, b) => Math.abs(c.x) > 0.45 && Math.abs(c.x) < 0.75 && c.y < 0.05 && c.y > -0.8 && b.z > 3,
      pivot: [0.6, -0.3, 1.65],
      bone: 'shin',
      rot: [['x', -PI2]],
      sc: [1.5, 1.1, 0.4],
      ph: 0,
    },
    // el fuselaje con la cabina, de pie con el morro arriba: el torso, con el cristal en el pecho
    { pivot: [0, 0, -0.3], bone: 'torso', rot: NOSE_UP, sc: [1.6, 0.6, 0.45], ph: 1 },
  ],
  a10: [
    // el GAU-8, en la mano derecha
    {
      test: c => Math.abs(c.x) < 0.2 && c.z < -4.2 && c.y < -0.2,
      pivot: [0, -0.42, -4.6],
      bone: 'fore',
      bs: 1,
      at: [0, -0.45, -0.55],
      sc: [1.3, 1.3, 1.3],
      ph: 1,
    },
    // los motores, de pie (la toma en la rodilla, la tobera abajo): las espinillas
    {
      side: true,
      test: c => Math.abs(c.x) > 0.55 && Math.abs(c.x) < 2 && c.y > 0.4 && c.z > 0.9 && c.z < 4.5,
      pivot: [1.2, 0.98, 1.0],
      bone: 'shin',
      rot: [['x', PI2]],
      sc: [0.85, 0.85, 0.58],
      ph: 0,
    },
    // las cargas de bajo el ala, juntas: el antebrazo
    {
      side: true,
      test: c => Math.abs(c.x) > 2.3 && Math.abs(c.x) < 5 && c.y < -0.4,
      pivot: [3.6, -0.7, -0.25],
      bone: 'fore',
      at: [0, -0.2, -0.35],
      sc: [0.35, 1, 0.9],
      ph: 1,
    },
    // las góndolas del tren: los muslos
    {
      side: true,
      test: c => Math.abs(c.x) > 1.4 && Math.abs(c.x) < 2.1 && c.y < -0.3 && c.z < 0.5,
      pivot: [1.75, -0.55, -1.53],
      bone: 'thigh',
      rot: [['x', PI2]],
      sc: [1, 1, 0.75],
      ph: 0,
    },
    // las derivas, colgando del hombro (la punta, la hombrera): los brazos
    {
      side: true,
      test: c => Math.abs(c.x) > 2 && Math.abs(c.x) < 2.6 && c.z > 4.4,
      pivot: [2.3, 1.95, 5.1],
      bone: 'up',
      at: [0, 0.25, 0],
      sc: [2.5, 0.7, 0.7],
      ph: 1,
    },
    // el ala, la cola y el estabilizador, de pie en la espalda
    {
      test: (c, b) => c.z > 3 || Math.abs(c.x) > 0.8 || b.x > 3,
      pivot: [0, -0.2, -0.3],
      bone: 'pack',
      at: [0, -0.2, 0],
      rot: UP_BACK,
      sc: [0.45, 0.45, 0.45],
      ph: 2,
    },
    // el fuselaje con la cabina, de pie con el morro arriba: el torso, con la cabina en el pecho
    { pivot: [0, 0, -1.2], bone: 'torso', at: [0, 0.4, 0], rot: NOSE_UP, sc: [1.5, 0.9, 0.36], ph: 1 },
  ],
  f14: [
    // las góndolas de los motores, de pie (la toma en la rodilla, la tobera abajo): las piernas
    {
      side: true,
      test: c =>
        Math.abs(c.x) > 1 && Math.abs(c.x) < 1.9 && c.z > -2.6 && c.z < 6 && (c.y < 0.05 || (c.y < 0.2 && c.z < -2.2)),
      pivot: [1.3, -0.3, -2.42],
      bone: 'shin',
      rot: [['x', PI2]],
      sc: [1, 1, 0.22],
      ph: 0,
    },
    // Sparrow, Phoenix y Sidewinder, juntos: el antebrazo
    {
      side: true,
      test: (c, b) => c.y < -0.33 && c.z > -2.3 && c.z < 2.2 && (Math.abs(c.x) < 0.6 || Math.abs(c.x) > 2.1) && b.z > 1,
      pivot: [1.3, -0.4, -0.3],
      bone: 'fore',
      at: [0.15, -0.3, -0.35],
      sc: [0.25, 1, 0.55],
      ph: 1,
    },
    // los estabilizadores, colgando del hombro: los brazos
    {
      side: true,
      test: c => c.y < -0.2 && Math.abs(c.x) > 2.3 && c.z > 3.3,
      pivot: [1.6, -0.25, 4.65],
      bone: 'up',
      rot: [['z', -PI2]],
      sc: [0.5, 3, 0.55],
      ph: 1,
    },
    // el morro con la cabina, de pie con el radomo abajo: el pecho
    {
      test: c => c.z < -1.85 && Math.abs(c.x) < 0.75,
      pivot: [0, 0.1, -3.7],
      bone: 'torso',
      at: [0, 0.6, 0],
      rot: [['x', -PI2]],
      sc: [1.7, 1.1, 0.38],
      ph: 1,
    },
    // el fuselaje plano con las alas (que siguen abriéndose y cerrándose) y las derivas: la espalda
    { pivot: [0, 0, -1.5], bone: 'pack', rot: UP_BACK, sc: [0.42, 0.42, 0.42], ph: 2 },
  ],
}[AIRCRAFT];
// piezas nuevas: antebrazo blindado (fore), cañón en la mano derecha (gun), cabeza (head); y de dónde
// salen la ráfaga (muzR) y los cohetes y misiles (muzL), en el antebrazo
const AIR_GEN = {
  apache: { muzR: [0, -0.5, -1.65], muzL: [0, -0.1, -0.9] },
  a10: { fore: true, head: true, muzR: [0, -0.45, -1.25], muzL: [0, -0.2, -1.2] },
  f14: { fore: true, gun: true, head: true, muzR: [0, -0.15, -1.85], muzL: [0, -0.3, -1.5] },
}[AIRCRAFT];

const _bb = new THREE.Box3(),
  _c = new THREE.Vector3(),
  _b = new THREE.Vector3();
function mechBuildAir() {
  const mt = mechMats(),
    root = PLANE ? body.children[0] : body, // (los aviones: su grupo, sin mover ni girar)
    parts = [...root.children], // (antes de añadir el cuerpo)
    rig = { legs: [], arms: [], regions: [], bones: {} },
    hum = new THREE.Group(),
    bone = (name, parent = hum) => {
      const o = new THREE.Object3D();
      parent.add(o);
      if (name) rig.bones[name] = o;
      return o;
    };
  hum.scale.setScalar(MS.sc);
  body.add(hum);
  rig.hum = hum;
  // el esqueleto: la cadera (hips) gira hacia donde se anda; el cuerpo de arriba (upper), hacia donde se
  // apunta (el giro del torso)
  const hips = bone('hips'),
    upper = bone('upper');
  rig.gen = new THREE.Group(); // las piezas nuevas que no van en un hueso (muslos)
  hips.add(rig.gen);
  bone('torso', upper).position.set(0, MS.torsoY, 0);
  bone('pack', upper).position.fromArray(MS.pack);
  bone('head', upper).position.set(0, MS.headY, -0.05);
  for (const s of [-1, 1]) {
    const up = bone('up' + s, upper);
    up.position.set(s * MS.shX, MS.shY, 0);
    bone('fore' + s, up).position.set(0, -MS.LA, 0);
    bone('thigh' + s, hips);
    bone('shin' + s, hips);
    bone('foot' + s, hips);
  }
  const B = rig.bones;
  // las piezas del aparato, a sus regiones
  const regs = new Map();
  for (const o of parts) {
    o.updateMatrix();
    if (o.geometry) {
      o.geometry.computeBoundingBox();
      _bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrix);
      _bb.getCenter(_c);
      _bb.getSize(_b);
    } else {
      _c.copy(o.position); // (grupos: rotores, derivas, alas, tren, llamas)
      _b.set(0, 0, 0);
    }
    const i = AIR_REGIONS.findIndex(r => !r.test || r.test(_c, _b, o)),
      R = AIR_REGIONS[i],
      s = R.side ? (_c.x < 0 ? -1 : 1) : 1,
      key = i + ':' + s;
    if (!regs.has(key)) {
      const g = new THREE.Group(),
        m = s < 0 ? -1 : 1,
        pivot = new THREE.Vector3(...R.pivot);
      pivot.x *= m;
      g.position.copy(pivot);
      root.add(g);
      const q = new THREE.Quaternion(),
        qa = new THREE.Quaternion();
      for (const [ax, a] of R.rot ?? [])
        q.premultiply(
          qa.setFromAxisAngle(new THREE.Vector3(+(ax === 'x'), +(ax === 'y'), +(ax === 'z')), ax === 'x' ? a : a * m),
        );
      const at = new THREE.Vector3(...(R.at ?? [0, 0, 0]));
      at.x *= m;
      const sc = new THREE.Vector3(...(R.sc ?? [1, 1, 1])),
        bn = ['up', 'fore', 'thigh', 'shin', 'foot'].includes(R.bone) ? R.bone + (R.bs ?? s) : R.bone;
      regs.set(key, { g, pivot, bone: B[bn], m: new THREE.Matrix4().compose(at, q, sc), ph: R.ph });
    }
    const rg = regs.get(key);
    rg.g.add(o);
    o.position.sub(rg.pivot);
  }
  rig.regions = [...regs.values()];
  // piezas nuevas: cadera, cintura y, en el A-10 y el F-14, cabeza con la cabina
  rig.pelvis = mBox(1.0, 0.45, 0.7, mt.joint, 0, MS.hipY + 0.2, 0.05, hips);
  rig.waist = mBox(0.7, 0.6, 0.6, mt.joint, 0, MS.hipY + 0.6, 0.05, hum);
  rig.neck = mBall(0.28, mt.joint, 0, 0, 0, B.head);
  if (AIR_GEN.head) mHead(mt, B.head, 0.8);
  // brazos: rótulas, antebrazo blindado y, en el F-14, el cañón de la mano derecha; las bocas
  for (const s of [-1, 1]) {
    const up = B['up' + s],
      fo = B['fore' + s],
      a = { s, up, fore: fo, gen: [mBall(0.3, mt.joint, 0, 0, 0, up), mBall(0.24, mt.joint, 0, 0, 0, fo)] };
    if (AIR_GEN.fore) a.gen.push(mBox(0.42, 0.42, 1.0, mt.plate, 0, 0, -0.4, fo));
    if (AIR_GEN.gun && s > 0) a.gen.push(mCyl(0.08, 1.1, mt.joint, 0, -0.15, -1.25, fo));
    a.muz = new THREE.Object3D();
    a.muz.position.fromArray(s > 0 ? AIR_GEN.muzR : AIR_GEN.muzL);
    fo.add(a.muz);
    rig.arms.push(a);
  }
  // piernas: rótula de la cadera, muslo (si no es pieza del aparato), rodilla y pie con su tobera
  const ownThigh = AIR_REGIONS.some(r => r.bone === 'thigh');
  for (const s of [-1, 1]) {
    const hip = new THREE.Vector3(s * MS.hipX, MS.hipY, 0.05),
      foot = B['foot' + s],
      leg = {
        s,
        hip,
        thigh: ownThigh ? null : mLink(0.45, 0.5, mt.plate, rig.gen),
        hipBall: mBall(0.3, mt.joint, hip.x, hip.y, hip.z, rig.gen),
        knee: mBall(0.27, mt.joint, 0, 0, 0, B['shin' + s]),
        foot: mBox(0.6, 0.22, 1.05, mt.plate, 0, -0.14, -0.25, foot),
      };
    leg.jet = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.2, 10, 1, true), mt.glow);
    leg.jet.rotation.x = Math.PI;
    leg.jet.position.y = -0.85;
    leg.jet.visible = false;
    foot.add(leg.jet);
    rig.legs.push(leg);
  }
  rig.head = B.head; // (el TADS mira desde aquí: tads.js)
  return rig;
}
if (MECH) mech.rig = GROUND ? mechBuildArmor() : mechBuildAir();

// ---- Piernas: cinemática inversa de dos tramos en el plano y-z ----
// la cadera en hip; el tobillo, a (z, y); da los ángulos del muslo (a1) y de la espinilla (a2) respecto a
// la vertical (positivo: hacia delante, −z), con la rodilla hacia delante
function legIK(hip, z, y, T, S, out) {
  const du = hip.z - z, // hacia delante
    dv = y - hip.y,
    d = THREE.MathUtils.clamp(Math.hypot(du, dv), Math.abs(T - S) + 0.01, T + S - 0.01),
    beta = Math.atan2(du, -dv),
    alpha = Math.acos(THREE.MathUtils.clamp((T * T + d * d - S * S) / (2 * T * d), -1, 1)),
    a1 = beta + alpha;
  out.a1 = a1;
  out.a2 = Math.atan2(du - T * Math.sin(a1), -(dv + T * Math.cos(a1)));
  return out;
}
const _ik = { a1: 0, a2: 0 },
  _k = new THREE.Vector3(),
  _kv = new THREE.Vector3(),
  _ft = new THREE.Vector3(),
  _q = new THREE.Vector3(),
  _q2 = new THREE.Vector3();
const dirOf = (a, out) => out.set(0, -Math.cos(a), -Math.sin(a));

// ---- Cambio de forma (T) ----
// las armas del mech: el M1A1 cambia el HEAT por la salva de los lanzamisiles de hombro (mechFire)
let mechWpn0 = null;
function mechWeapons(on) {
  if (AIRCRAFT !== 'm1a1') return;
  const w = ROCKETS.find(r => r.id === 'heat');
  mechWpn0 ??= { name: w.name, cd: w.cd, cooldown: w.cooldown };
  Object.assign(w, on ? { name: 'LRM ×6', cd: 'lrm', cooldown: 3 } : mechWpn0);
}
function toggleMech() {
  if (!MECH || S.dead || mechBusy() || paused) return;
  const to = !mech.on;
  if (PLANE && !to) {
    // volver a avión: en el aire, con altura; o parado sobre la pista
    const g = groundHeightAt(S.pos.x, S.pos.z, 3),
      onRw = onRunwayAt(S.pos.x, S.pos.z) && S.pos.y - RW.y < standAlt() + 1.5;
    if (!onRw && S.pos.y - g < MECH_AIR_UP) return flashMsg('GANA ALTURA PARA VOLVER A AVIÓN', C.yel, 2);
    mech.on = false;
    Object.assign(P, P0);
    S.throttle = null;
    if (onRw) {
      S.onGround = true;
      S.speed = 0;
      S.pos.y = RW.y + GEAR_Y;
    } else {
      S.onGround = false;
      S.speed = Math.max(Math.hypot(S.vel.x, S.vel.z), P.minSpeed + 4); // sale picando, con velocidad
    }
  } else {
    mech.on = to;
    if (to) {
      Object.assign(P, MS.p);
      Object.assign(maim, { yaw: 0, el: -0.08 }); // la mira, al frente
      if (PLANE) {
        // de avión a mech: frena poco a poco (la velocidad máxima baja en mechStep)
        P.maxSpeed = Math.max(MS.p.maxSpeed, S.speed);
        S.vel.copy(fwd).multiplyScalar(S.speed);
        S.onGround = false;
      }
    } else Object.assign(P, P0);
  }
  mechWeapons(mech.on);
  if (GROUND) S.speed = 0;
  mech.said = -1;
  flashMsg(
    mech.on ? 'TRANSFORMACIÓN · MODO MECH' : `TRANSFORMACIÓN · ${GROUND ? 'MODO BLINDADO' : 'MODO AERONAVE'}`,
    C.grn,
    2,
  );
  beep(mech.on ? 160 : 440, 0.7, 'sawtooth', 0.03, mech.on ? 440 : 160);
  shake = Math.max(shake, 0.2);
}

// ---- Cada paso: la animación, las fases con su ruido y la física del avión que frena ----
const _mw = new THREE.Vector3(),
  _mv = new THREE.Vector3();
// suelo bajo el caminante: lo que pisa (hasta MECH_STEP) o el terreno
function mechFloor(x, z) {
  const o = obstacleAt(x, z, 1.2, true);
  return terrainH(x, z) + (o && o.h <= MECH_STEP ? o.h : 0);
}
// cuánto sube el caminante (la cámara la usa)
const mechLift = () => (MECH && GROUND ? (MS.lift + 0.5) * mechPh(0) : 0);
function mechStep(dt) {
  if (!MECH) return;
  const want = mech.on ? 1 : 0;
  if (mech.k !== want) {
    mech.k = THREE.MathUtils.clamp(mech.k + Math.sign(want - mech.k) * (dt / MECH_TIME), 0, 1);
    // al empezar cada fase, un golpe de servos; mientras, chispas y humo en las juntas
    const f = MECH_PH.findIndex(([a, b]) => mech.k > a && mech.k < b && (mech.on ? mech.k - a : b - mech.k) < 0.04);
    if (f >= 0 && f !== mech.said) {
      mech.said = f;
      noise(0.18, 0.12, 700 - f * 150, 150);
      beep(300 + f * 120, 0.12, 'square', 0.025, 200 + f * 80);
      shake = Math.max(shake, 0.12);
    }
    if (Math.random() < 0.35) {
      _mw.set(S.pos.x + rv(2.5), S.pos.y + 0.5 + Math.random() * 3 + mechLift(), S.pos.z + rv(2.5));
      if (Math.random() < 0.5)
        emit(
          fire,
          _mw,
          _mv.set(rv(4), 2 + Math.random() * 3, rv(4)),
          0.3,
          0.25,
          0.05,
          1,
          [1, 0.9, 0.5],
          [1, 0.5, 0.1],
          12,
        );
      else emit(smoke, _mw, _mv.set(rv(1), 1 + Math.random(), rv(1)), 1, 0.4, 0.9, 0.5, [0.75, 0.75, 0.72]);
    }
  }
  // avión que acaba de transformarse: frena hasta la velocidad del mech
  if (PLANE && mech.on && P.maxSpeed > MS.p.maxSpeed) P.maxSpeed = Math.max(MS.p.maxSpeed, P.maxSpeed - 18 * dt);
  if (!GROUND && mech.on) S.speed = Math.hypot(S.vel.x, S.vel.z);
}

// ---- La pose, una vez por fotograma (loop.js, tras colocar el cuerpo) ----
// marcha: avanza con la velocidad (hacia atrás, al revés) y al girar parado; cada pisada suena
function mechGait(dt, ground) {
  const v = (Math.abs(S.speed) + Math.abs(S.yawVel) * 2) * (mech.k >= 1 ? ground : 0),
    walk = THREE.MathUtils.clamp(v / 3, 0, 1),
    prev = Math.sin(mech.ph);
  mech.ph += (((GROUND ? S.speed < -0.2 : mech.back) ? -1 : 1) * v * dt) / (GROUND ? 2.2 : 1.6);
  if (walk > 0.2 && Math.sign(Math.sin(mech.ph)) !== Math.sign(prev)) {
    noise(0.12, 0.07 + 0.06 * walk, 140, 50);
    if (GROUND) shake = Math.max(shake, 0.08);
  }
  return walk;
}
function mechVisual(dt) {
  if (!MECH) return;
  if (GROUND) mechPoseArmor(dt);
  else mechPoseAir(dt);
}
const grow = e => Math.max(0.01, e);
function mechPoseArmor(dt) {
  const rig = mech.rig,
    u = AV.userData,
    tur = u.turret,
    e0 = mechPh(0),
    e1 = mechPh(1),
    e2 = mechPh(2),
    walk = mechGait(dt, 1),
    T = MS.T,
    on = mech.k > 0.001;
  // el casco sube (y se balancea un poco al andar)
  const lift = MS.lift * e0 + 0.1 * walk * Math.abs(Math.sin(mech.ph));
  AV.position.y = lift;
  for (const L of rig.legs) {
    // pose del mech: el tobillo en el suelo (al andar, adelante o atrás, y levantado al pasar)
    const p = mech.ph + (L.s > 0 ? Math.PI : 0),
      fz = L.hip.z - 0.9 * walk * Math.sin(p),
      fy = MECH_FOOT - lift + 0.55 * walk * Math.max(0, Math.cos(p));
    legIK(L.hip, fz, fy, T, MS.S, _ik);
    // la rodilla, del extremo trasero de la cadena (vehículo) a la del mech
    const K = _k.set(L.s * MS.hip.x, 0.32, MS.len / 2).lerp(_kv.copy(L.hip).addScaledVector(dirOf(_ik.a1, _q), T), e0),
      a2 = _lerp(Math.PI / 2, _ik.a2, e0),
      sZ = _lerp(1, MS.sZ, e0),
      phi = a2 - Math.PI / 2,
      c = Math.cos(phi),
      s = Math.sin(phi),
      qy = 0.32,
      qz = (MS.len / 2) * sZ;
    // la cadena (espinilla): girada y acortada, con su extremo trasero en la rodilla
    L.side.rotation.x = phi;
    L.side.scale.z = sZ;
    L.side.position.set(0, K.y - (qy * c - qz * s), K.z - (qy * s + qz * c));
    // muslo y pistón de la cadera a la rodilla; el pie, en el extremo delantero de la cadena
    for (const o of [L.thigh, L.piston, L.hipBall, L.knee, L.foot]) o.visible = on;
    setLink(L.thigh, L.hip, K);
    setLink(L.piston, _ft.copy(L.hip).add(_q.set(0, -0.2, -0.35)), _q2.copy(K).add(_q.set(0, 0.25, -0.3)));
    L.thigh.scale.x = L.thigh.scale.z = L.piston.scale.x = L.piston.scale.z = grow(e0);
    L.knee.position.copy(K);
    L.knee.scale.setScalar(grow(e0));
    L.hipBall.scale.setScalar(grow(e0));
    L.foot.position.set(L.s * MS.hip.x, L.side.position.y + qy * c + qz * s, L.side.position.z + qy * s - qz * c);
    L.foot.scale.setScalar(grow(e0));
  }
  // torso: la torreta sube sobre la columna de la cintura
  tur.position.y = rig.tur0.y + 0.5 * e1;
  rig.waist.visible = on;
  rig.waist.position.y = rig.tur0.y + 0.25 * e1;
  rig.waist.scale.y = grow(0.5 * e1);
  // el cañón, al brazo derecho; el TOW (M2), al hombro izquierdo
  u.gun.position.lerpVectors(rig.gun0, _q.fromArray(MS.gunTo), e1);
  if (u.tow) u.tow.position.lerpVectors(rig.tow0, _q.fromArray(MS.towTo), e2);
  for (const pt of rig.parts) {
    pt.o.visible = on;
    pt.o.scale.setScalar(grow(mechPh(pt.ph)));
  }
  rig.foreL.rotation.x = u.gun.rotation.x; // el brazo izquierdo apunta con el cañón
  // brazos: de la hombrera al antebrazo
  setLink(rig.armR, rig.padR.position, u.gun.position);
  setLink(rig.armL, rig.padL.position, rig.foreL.position);
  for (const a of [rig.armR, rig.armL]) {
    a.visible = on;
    a.scale.x = a.scale.z = grow(e1);
  }
  // cabina y lanzamisiles de hombro
  rig.head.visible = on;
  rig.head.position.y = _lerp(0.2, 0.62, e2);
  rig.head.scale.setScalar(grow(e2));
  for (const pod of rig.pods) {
    pod.visible = on;
    pod.scale.setScalar(grow(e2));
    pod.rotation.x = 0.3 * e2; // apuntan algo hacia arriba
  }
  // el caminante no se inclina como un carro
  body.rotation.x *= 1 - 0.8 * e0;
  body.rotation.z *= 1 - 0.6 * e0;
}
const GUN_M0 = [];
const _m4 = new THREE.Matrix4(),
  _mp = new THREE.Vector3(),
  _mq = new THREE.Quaternion(),
  _ms = new THREE.Vector3(),
  _Q0 = new THREE.Quaternion(),
  _S1 = new THREE.Vector3(1, 1, 1);
// la matriz de un hueso respecto al cuerpo (body)
function boneMat(b, out) {
  out.copy(b.matrix);
  for (let p = b.parent; p; p = p.parent) {
    out.premultiply(p.matrix);
    if (p === mech.rig.hum) break;
  }
  return out;
}
function mechPoseAir(dt) {
  const rig = mech.rig,
    B = rig.bones,
    e0 = mechPh(0),
    e1 = mechPh(1),
    e2 = mechPh(2),
    sc = MS.sc,
    on = mech.k > 0.001;
  // a ras de suelo (1) o en el aire (0)
  const gH = obstacleAt(S.pos.x, S.pos.z, 1, true)?.h ?? 0, // (los árboles no se pisan: se atraviesan)
    ground = THREE.MathUtils.clamp(1 - (S.pos.y - gH - standAlt()) / 1.5, 0, 1),
    walk = mechGait(dt, ground);
  rig.hum.visible = on;
  if (mech.on) mechMeasure();
  // torso (sube y baja un poco al andar) y cabeza (con el TADS, mira de lado)
  B.torso.position.y = MS.torsoY + 0.06 * walk * Math.abs(Math.sin(mech.ph));
  // giro del torso (la mira) y cadera hacia donde se anda: de lado, las piernas de lado; hacia atrás, de
  // frente y andando al revés
  B.upper.rotation.y = maim.yaw * e1;
  const vf = S.vel.dot(fwd),
    vs = S.vel.dot(right);
  if (Math.hypot(vf, vs) > 0.6) {
    let a = Math.atan2(-vs, vf);
    mech.back = Math.abs(a) > Math.PI / 2 + 0.15;
    if (mech.back) a -= Math.sign(a) * Math.PI;
    mech.hipT = THREE.MathUtils.clamp(a, -PI2, PI2) * ground;
  } else mech.hipT = 0;
  B.hips.rotation.y += shortTurn(B.hips.rotation.y, mech.hipT) * (1 - Math.exp(-6 * dt));
  B.head.rotation.y = tadsOn() ? tadsRel() - maim.yaw : 0;
  // piernas: el tobillo en el suelo (en el aire, colgando casi rectas); el suelo, en unidades del cuerpo
  const floorY = -(S.pos.y - gH) / sc + MECH_FOOT,
    reach = MS.T + MS.S;
  for (const L of rig.legs) {
    const p = mech.ph + (L.s > 0 ? Math.PI : 0),
      hang = L.hip.y - reach * 0.97,
      fy = _lerp(hang, Math.max(hang, floorY + 0.5 * walk * Math.max(0, Math.cos(p))), ground);
    legIK(L.hip, L.hip.z - 0.7 * walk * Math.sin(p), fy, MS.T, MS.S, _ik);
    const K = _k.copy(L.hip).addScaledVector(dirOf(_ik.a1, _q), MS.T),
      F = _ft.copy(K).addScaledVector(dirOf(_ik.a2, _q), MS.S),
      th = B['thigh' + L.s],
      sh = B['shin' + L.s],
      ft = B['foot' + L.s];
    th.position.copy(L.hip);
    th.rotation.x = _ik.a1;
    sh.position.copy(K);
    sh.rotation.x = _ik.a2;
    ft.position.copy(F);
    if (L.thigh) {
      setLink(L.thigh, L.hip, K);
      L.thigh.scale.x = L.thigh.scale.z = grow(e0);
    }
    L.hipBall.scale.setScalar(grow(e0));
    L.knee.scale.setScalar(grow(e0));
    L.foot.scale.setScalar(grow(e0));
    L.jet.visible = on && mech.k >= 1 && ground < 0.95;
    L.jet.scale.y = 0.7 + Math.random() * 0.5;
  }
  // brazos: el antebrazo apunta adonde va el arma (aimDir, weapons.js; con el TADS, también de lado);
  // el brazo cuelga algo adelantado
  const aim = mech.k >= 1 ? aimDir(_mw.copy(S.pos), true, _mv) : null,
    pitch = aim ? Math.asin(THREE.MathUtils.clamp(aim.y, -1, 1)) - body.rotation.x : 0,
    yaw = tadsOn() ? tadsRel() - maim.yaw : 0;
  for (const a of rig.arms) {
    const ux = 0.2 + 0.25 * pitch;
    a.up.rotation.set(ux, yaw, a.s * 0.06, 'YXZ');
    a.fore.rotation.x = pitch - ux;
    for (const o of a.gen) o.scale.setScalar(grow(e1));
  }
  rig.pelvis.scale.setScalar(grow(e0));
  rig.waist.scale.setScalar(grow(e1));
  rig.neck.scale.setScalar(grow(e2));
  for (const o of B.head.children) if (o !== rig.neck && o.isGroup) o.scale.setScalar(grow(e2));
  // cada región del aparato, de su sitio en el aparato (e = 0) al de su hueso en el mech (e = 1)
  rig.hum.updateMatrix();
  rig.hum.traverse(o => o.updateMatrix());
  for (const r of rig.regions) {
    const e = mechPh(r.ph);
    if (e <= 0) {
      r.g.position.copy(r.pivot);
      r.g.quaternion.identity();
      r.g.scale.set(1, 1, 1);
      continue;
    }
    boneMat(r.bone, _m4).multiply(r.m).decompose(_mp, _mq, _ms);
    r.g.position.lerpVectors(r.pivot, _mp, e);
    r.g.quaternion.slerpQuaternions(_Q0, _mq, e);
    r.g.scale.lerpVectors(_S1, _ms, e);
  }
  // el cañón dispara desde la mano derecha (GUN.muzzle, en el cuerpo)
  if (!GUN_M0.length) GUN_M0.push(...GUN.muzzle);
  if (mech.k >= 1) {
    heli.updateMatrixWorld(true);
    const m = body.worldToLocal(rig.arms.find(a => a.s > 0).muz.getWorldPosition(_mw));
    GUN.muzzle[0] = m.x;
    GUN.muzzle[1] = m.y;
    GUN.muzzle[2] = m.z;
  } else for (let i = 0; i < 3; i++) GUN.muzzle[i] = GUN_M0[i];
  // en el suelo, de pie: sin cabecear ni ladearse como un helicóptero
  body.rotation.x *= 1 - e0 * (0.7 + 0.3 * ground);
  body.rotation.z *= 1 - e0 * (0.4 + 0.6 * ground);
}

// ---- Mira del mech (aeronaves) ----
// → requirements.md §5.7 Transformación en mech (oculta)
// Las flechas apuntan: ←/→ giran el torso (hasta MAIM_TWIST a cada lado, sin mover las piernas) y ↑/↓
// suben o bajan los brazos; L pone el torso al frente. W/S/A/D, Q/E y R/F siguen moviendo el mech. Un
// telémetro mide la distancia a lo que hay en la línea de mira (un blanco o lo duro: atraviesa el
// follaje); el cañón apunta allí con la caída compensada, los cohetes van al mismo punto, los guiados
// fijan el blanco más cercano a la mira y el racimo y las bombas se lanzan en parábola sobre ese punto.
const MAIM_TWIST = 1.5,
  MAIM_EL_MIN = -0.9,
  MAIM_EL_MAX = 0.75,
  MAIM_RATE = 1.3, // rad/s a fondo
  MAIM_RANGE = 1500,
  MAIM_FREE = 500, // m a los que apunta sin nada en la mira
  MAIM_LOB = 350; // alcance del lanzamiento en parábola
// yaw: giro del torso respecto a las piernas (positivo, a la izquierda); el: elevación; range: distancia
// medida (null: nada); t: el blanco en la mira
const maim = { yaw: 0, el: -0.08, range: null, t: null };
const _ma = new THREE.Vector3(),
  _mb = new THREE.Vector3();
// puntería con las flechas (desde step, flight.js)
function mechAimStep(dt) {
  const trav = aimAxis('mtrav', (held('ArrowLeft') ? 1 : 0) - (held('ArrowRight') ? 1 : 0), 0, dt),
    elev = aimAxis('melev', (held('ArrowUp') ? 1 : 0) - (held('ArrowDown') ? 1 : 0), 0, dt);
  maim.yaw = THREE.MathUtils.clamp(maim.yaw + trav * MAIM_RATE * dt, -MAIM_TWIST, MAIM_TWIST);
  maim.el = THREE.MathUtils.clamp(maim.el + elev * MAIM_RATE * 0.7 * dt, MAIM_EL_MIN, MAIM_EL_MAX);
  if (held('KeyL')) maim.yaw = THREE.MathUtils.damp(maim.yaw, 0, 6, dt);
}
// desde dónde y hacia dónde se mira (la cabeza; la dirección del torso y la elevación)
function mechEye(out) {
  heli.updateMatrixWorld(true);
  return mech.rig.head.localToWorld(out.set(0, 0.3, -0.7));
}
function mechLook(out) {
  const a = S.yaw + maim.yaw,
    c = Math.cos(maim.el);
  return out.set(-Math.sin(a) * c, Math.sin(maim.el), -Math.cos(a) * c);
}
// telémetro: lo primero que toca la línea de mira (un blanco, lo duro o el suelo), cada 3 m
function mechMeasure() {
  const p = mechEye(_ma),
    d = mechLook(_mb);
  maim.t = null;
  maim.range = null;
  for (let r = 6; r < MAIM_RANGE; r += 3) {
    p.addScaledVector(d, 3);
    const t = hitTarget(p, 0.4);
    if (t && (t.air || p.y - t.group.position.y < 6)) {
      maim.t = t;
      maim.range = r;
      return;
    }
    if (p.y <= hardHeightAt(p.x, p.z)) {
      maim.range = r;
      return;
    }
  }
}
// el punto de la mira: lo medido (sin medir, a MAIM_FREE m)
const mechAimPoint = out => mechEye(out).addScaledVector(mechLook(_mb), maim.range ?? MAIM_FREE);
// dirección de tiro (aimDir, weapons.js): al punto de la mira y, el cañón, con la caída y la velocidad propia
function mechAimDir(from, gun, out) {
  const p = mechAimPoint(_ma);
  if (gun) {
    const t = p.distanceTo(from) / BULLET_SPEED;
    p.y += 0.5 * BULLET_DROP * t * t;
    p.addScaledVector(S.vel, -t);
  }
  return out.copy(p).sub(from).normalize();
}
// fijado: el blanco más cercano a la mira (hasta 0,08 rad); aam: el misil aire-aire elegido (solo aéreos,
// a su alcance) o null (solo de tierra, hasta 1500 m)
function mechLock(aam) {
  const air = !!aam,
    max = aam ? AAM[aam].range : 1500;
  if (maim.t?.alive && !!maim.t.air === air) return maim.t;
  const p = mechEye(_ma),
    d = mechLook(_mb);
  let best = null,
    bestA = 0.08;
  for (const t of targets) {
    if (!t.alive || !!t.air !== air || t.kind === 'soldado' || t.kind === 'rehén') continue;
    _w.copy(t.group.position).sub(p);
    if (_w.length() > max) continue;
    const a = _w.normalize().angleTo(d);
    if (a < bestA) ((bestA = a), (best = t));
  }
  return best;
}
// lanzamiento en parábola (racimo y bombas) desde from hasta el punto de la mira (up m por encima), con
// la gravedad de las bombas (22): deja en out la velocidad de salida
function mechLob(from, out, up = 0) {
  const p = mechAimPoint(_ma);
  p.y += up;
  const h = Math.hypot(p.x - from.x, p.z - from.z);
  if (h > MAIM_LOB) {
    const k = MAIM_LOB / h;
    p.x = from.x + (p.x - from.x) * k;
    p.z = from.z + (p.z - from.z) * k;
    p.y = Math.max(p.y, groundHeightAt(p.x, p.z, 0) + up);
  }
  const tt = THREE.MathUtils.clamp(0.6 + Math.min(h, MAIM_LOB) / 70, 0.6, 5.6);
  out.copy(p).sub(from).divideScalar(tt);
  out.y += 0.5 * 22 * tt;
  return out;
}

// ---- Armas reorganizadas ----
// de dónde sale el arma id en el mech: la ametralladora de los blindados, del brazo izquierdo
function mechMuzzle(id, out) {
  if (!mechOn() || !GROUND || (id !== 'm2hb' && id !== 'coax')) return false;
  heli.updateMatrixWorld(true);
  mech.rig.muzL.getWorldPosition(out);
  return true;
}
// aeronaves: cohetes y misiles, del lanzador del brazo izquierdo (null: los de siempre)
function mechPod() {
  if (!mechOn() || GROUND) return null;
  heli.updateMatrixWorld(true);
  return mech.rig.arms.find(a => a.s < 0).muz.getWorldPosition(new THREE.Vector3());
}
// M1A1: la salva de los lanzamisiles de hombro (6 cohetes, alternando los dos, en 0,6 s) hacia la mira;
// devuelve si ha disparado
function mechFire(w) {
  if (!mechOn() || w.id !== 'heat' || AIRCRAFT !== 'm1a1') return false;
  for (let i = 0; i < 6; i++)
    setTimeout(() => {
      if (S.dead || !mechOn()) return;
      heli.updateMatrixWorld(true);
      const p = mech.rig.pods[i % 2].localToWorld(new THREE.Vector3(((i % 3) - 1) * 0.22, 0, -0.6)),
        d = aimDir(p, false, new THREE.Vector3());
      d.x += rv(0.03);
      d.y += 0.02 + rv(0.02);
      d.z += rv(0.03);
      launch('hydra', p, d.normalize(), 45);
      for (let j = 0; j < 4; j++) emit(smoke, p, _mv.set(rv(2), rv(1), rv(2)), 0.8, 0.6, 2, 0.5, [0.85, 0.85, 0.82]);
      noise(0.3, 0.14, 2800, 400);
    }, i * 100);
  return true;
}

// en pantalla táctil, un botón MECH encima del de fuego
if (MECH) {
  const b = document.createElement('button');
  b.className = 'mech';
  b.textContent = 'MECH';
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    toggleMech();
  });
  document.getElementById('touch').appendChild(b);
}
