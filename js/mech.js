// APACHE · A-10 — Transformación en mech (prototipo: solo en el entrenamiento «Prototipo mech»)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ TRANSFORMACIÓN EN MECH
// → requirements.md §5.7 Transformación en mech (prototipo)
// Con T, la unidad del jugador pasa de vehículo a mech y al revés, en MECH_TIME s y en tres fases que se
// solapan (MECH_PH): piernas, torso y brazos, cabina y hombros (al volver, al revés). Mientras tanto no
// dispara y, si va por tierra, no se mueve.
// - Blindados: las piezas del propio vehículo se reconfiguran. Cada tren de rodaje (cadena, ruedas y
//   faldones) gira hasta quedar vertical y es una espinilla; bajo el casco salen muslos y, al final de la
//   cadena, un pie. El casco sube y es la cintura; la torreta sube sobre una columna y es el torso (girar
//   la torreta es girar el torso). El cañón pasa al brazo derecho, y la ametralladora a un brazo izquierdo;
//   encima sale la cabina (la cabeza). El M1A1 abre en los hombros dos lanzamisiles (LRM); el M2 sube el
//   lanzador del TOW al hombro izquierdo.
// - Aeronaves: el aparato entero se pliega a la espalda (la mochila) y se despliega un cuerpo: cadera,
//   torso, cabeza con la cabina, brazos (el cañón, en la mano derecha; cohetes y misiles, del lanzador del
//   brazo izquierdo) y piernas. Vuela como el Apache, se posa y camina.
// Las piernas, al andar, ponen cada pie en el suelo (cinemática inversa de dos tramos: muslo y espinilla).
// Los parámetros de la física (P) se cambian por los del mech y se devuelven al volver (P0).
const MECH = !!MISSION?.mech;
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
const mech = { on: false, k: 0, ph: 0, rig: null, said: -1 };
const mechBusy = () => MECH && mech.k > 0 && mech.k < 1;
const mechOn = () => MECH && mech.on && mech.k >= 1;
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
  apache: { sc: 1, T: 1.5, S: 1.6, veh: { r: 1.35, s: 0.5, p: [0, 1.5, 1.35] } },
  a10: { sc: 1.15, T: 1.5, S: 1.6, veh: { r: 1.4, s: 0.42, p: [0, 1.6, 1.5] } },
  f14: { sc: 1.25, T: 1.5, S: 1.6, veh: { r: 1.4, s: 0.38, p: [0, 1.7, 1.6] } },
}[AIRCRAFT];
const MECH_STAND = 0.92; // de pie, la cadera a este tanto del largo de la pierna
// blindados: cuánto sube el casco (de pie)
if (GROUND) {
  MS.S = MS.len * MS.sZ;
  MS.lift = MECH_STAND * (MS.T + MS.S) + MECH_FOOT - MS.hip.y;
}
// aeronaves: el cuerpo (en sus unidades, ×sc): cadera a −0,9 y hombros a 0,8 del centro
const HUM = { hipX: 0.5, hipY: -0.9, shX: 1.05, shY: 0.8 };
// aeronaves: la altura del centro sobre el suelo, de pie
const standAlt = () => (GROUND ? 0 : MS.sc * (-HUM.hipY + MECH_STAND * (MS.T + MS.S) + MECH_FOOT));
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

// ---- Aeronaves: la mochila (el aparato) y el cuerpo ----
function mechBuildAir() {
  const mt = mechMats(),
    rig = { legs: [], arms: [] };
  // el aparato entero, a un grupo (veh) que se pliega a la espalda
  const veh = new THREE.Group();
  for (const o of [...body.children]) veh.add(o);
  body.add(veh);
  rig.veh = veh;
  const hum = new THREE.Group();
  hum.scale.setScalar(MS.sc);
  body.add(hum);
  rig.hum = hum;
  // cadera, torso (pecho con placa y toberas en la espalda) y cabeza
  rig.pelvis = mBox(1.1, 0.5, 0.7, mt.plate2, 0, -0.65, 0, hum);
  rig.torso = new THREE.Group();
  hum.add(rig.torso);
  mBox(1.7, 1.2, 0.95, mt.plate, 0, 0.35, 0, rig.torso);
  mBox(1.2, 0.5, 0.25, mt.plate2, 0, 0.55, -0.55, rig.torso); // placa del pecho
  mBox(0.6, 0.55, 0.6, mt.joint, 0, -0.3, 0, rig.torso); // cintura
  for (const s of [-1, 1]) mCyl(0.2, 0.4, mt.joint, s * 0.45, 0.2, 0.6, rig.torso);
  rig.head = mHead(mt, hum, 0.85);
  rig.head.position.set(0, 1.0, -0.05);
  // brazos: hombro (gira), brazo y antebrazo hacia delante; a la derecha el cañón, a la izquierda el lanzador
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * HUM.shX, HUM.shY, 0);
    mBall(0.3, mt.joint, 0, 0, 0, sh);
    mBox(0.65, 0.5, 0.75, mt.plate, s * 0.12, 0.15, 0, sh); // hombrera
    mBox(0.34, 0.34, 0.9, mt.plate2, 0, -0.1, -0.45, sh);
    mBall(0.22, mt.joint, 0, -0.1, -0.95, sh);
    mBox(0.4, 0.4, 1.0, mt.plate, 0, -0.1, -1.4, sh);
    const muz = new THREE.Object3D();
    if (s > 0) {
      mCyl(0.08, 1.1, mt.joint, 0, -0.15, -2.2, sh); // cañón
      muz.position.set(0, -0.15, -2.8);
    } else {
      mBox(0.55, 0.45, 0.8, mt.plate2, 0, 0.25, -1.5, sh); // lanzador de cohetes y misiles
      for (let i = 0; i < 4; i++)
        mCyl(0.07, 0.05, mt.tube, ((i % 2) - 0.5) * 0.22, 0.25 + (((i / 2) | 0) - 0.5) * 0.2, -1.91, sh);
      muz.position.set(0, 0.25, -2.0);
    }
    sh.add(muz);
    hum.add(sh);
    rig.arms.push({ s, sh, muz });
  }
  // piernas: muslo, rodilla, espinilla y pie; tobera bajo el pie (para en el aire)
  for (const s of [-1, 1]) {
    const hip = new THREE.Vector3(s * HUM.hipX, HUM.hipY, 0.05),
      leg = {
        s,
        hip,
        thigh: mLink(0.45, 0.5, mt.plate, hum),
        shin: mLink(0.38, 0.45, mt.plate2, hum),
        hipBall: mBall(0.3, mt.joint, hip.x, hip.y, hip.z, hum),
        knee: mBall(0.27, mt.joint, 0, 0, 0, hum),
        foot: new THREE.Group(),
      };
    mBox(0.55, 0.22, 1.0, mt.plate, 0, -0.12, -0.25, leg.foot);
    leg.jet = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.2, 10, 1, true), mt.glow);
    leg.jet.rotation.x = Math.PI;
    leg.jet.position.y = -0.85;
    leg.jet.visible = false;
    leg.foot.add(leg.jet);
    hum.add(leg.foot);
    rig.legs.push(leg);
  }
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
  return o && o.h <= MECH_STEP ? o.h : 0;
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
  mech.ph += ((S.speed < -0.2 ? -1 : 1) * v * dt) / (GROUND ? 2.2 : 1.6);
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
function mechPoseAir(dt) {
  const rig = mech.rig,
    e0 = mechPh(0),
    e1 = mechPh(1),
    e2 = mechPh(2),
    sc = MS.sc,
    on = mech.k > 0.001;
  // a ras de suelo (1) o en el aire (0)
  const gH = groundHeightAt(S.pos.x, S.pos.z, 1),
    ground = THREE.MathUtils.clamp(1 - (S.pos.y - gH - standAlt()) / 1.5, 0, 1),
    walk = mechGait(dt, ground);
  rig.hum.visible = on;
  // la mochila: el aparato se pliega a la espalda
  const v = MS.veh;
  rig.veh.rotation.x = v.r * e1;
  rig.veh.scale.setScalar(_lerp(1, v.s, e1));
  rig.veh.position.set(0, v.p[1] * sc * e1, v.p[2] * sc * e1);
  if (AIRCRAFT === 'apache') {
    rotor.scale.setScalar(_lerp(1, 0.45, e1));
    tailRotor.scale.setScalar(_lerp(1, 0.4, e1));
  }
  // el cuerpo crece: cadera y piernas, torso y brazos, cabeza
  rig.pelvis.scale.setScalar(grow(e0));
  rig.torso.scale.setScalar(grow(e1));
  rig.head.scale.setScalar(grow(e2));
  rig.head.position.y = _lerp(0.4, 1.0, e2);
  // piernas: el tobillo en el suelo (en el aire, colgando casi rectas); el suelo, en unidades del cuerpo
  const floorY = -(S.pos.y - gH) / sc + MECH_FOOT,
    reach = MS.T + MS.S;
  for (const L of rig.legs) {
    const p = mech.ph + (L.s > 0 ? Math.PI : 0),
      hang = L.hip.y - reach * 0.97,
      fy = _lerp(hang, Math.max(hang, floorY + 0.5 * walk * Math.max(0, Math.cos(p))), ground);
    legIK(L.hip, L.hip.z - 0.7 * walk * Math.sin(p), fy, MS.T, MS.S, _ik);
    // plegadas (vehículo): muslo y espinilla recogidos hacia arriba
    const a1 = _lerp(Math.PI * 0.95, _ik.a1, e0),
      a2 = _lerp(-Math.PI * 0.05, _ik.a2, e0),
      K = _k.copy(L.hip).addScaledVector(dirOf(a1, _q), MS.T),
      F = _ft.copy(K).addScaledVector(dirOf(a2, _q), MS.S);
    setLink(L.thigh, L.hip, K);
    setLink(L.shin, K, F);
    L.knee.position.copy(K);
    L.foot.position.copy(F);
    for (const o of [L.thigh, L.shin]) o.scale.x = o.scale.z = grow(e0);
    for (const o of [L.knee, L.foot, L.hipBall]) o.scale.setScalar(grow(e0));
    L.jet.visible = on && mech.k >= 1 && ground < 0.95;
    L.jet.scale.y = 0.7 + Math.random() * 0.5;
  }
  // brazos: apuntan adonde va el arma (aimDir, weapons.js; con el TADS, también de lado); plegados, colgando
  const aim = mech.k >= 1 ? aimDir(_mw.copy(S.pos), true, _mv) : null,
    pitch = aim ? Math.asin(THREE.MathUtils.clamp(aim.y, -1, 1)) - body.rotation.x : 0,
    yaw = tadsOn() ? tadsRel() : 0;
  for (const a of rig.arms) {
    a.sh.scale.setScalar(grow(e1));
    a.sh.rotation.set(_lerp(-1.4, pitch, e1), yaw * e1, 0, 'YXZ');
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
  body.rotation.x *= 1 - 0.7 * e0;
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
