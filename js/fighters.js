// APACHE · A-10 — Cazas enemigos (Su-27, Su-30, Su-35) y combate aéreo del F-14
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ CAZAS ENEMIGOS
// → spec.md §7.3 Cazas enemigos (Sukhoi)
// Cada caza es un blanco aéreo (t.air, t.fighter) que vuela en 3D: rumbo (yaw), velocidad y velocidad
// vertical. Patrulla en círculo hasta que el F-14 despega y se acerca; entonces lo persigue apuntando
// por delante de él, le dispara ráfagas de cañón de cerca y misiles de lejos (los esquivan las bengalas,
// X), y rompe en viraje cerrado (soltando bengalas) si lo tiene a la cola o le llega un misil.
// Para no quedarse girando en círculo con el F-14 (círculo de Lufbery): la ruptura acaba en un rumbo
// fijo y no se repite enseguida, tras cruzarse sigue recto unos segundos, y si lleva un rato sin
// poder apuntarle se aleja en línea recta, trepando, y vuelve a entrar de frente («extender»).
// La dificultad decide la pericia: lo que viran, cuándo disparan y cuánto aciertan sus bengalas.
// Además de la ruptura, cada tipo sabe unas maniobras (MANEUVERS, más abajo): el Su-27 el tonel, el
// picado en S y el yo-yo alto; el Su-30, también las tijeras y la cobra; el Su-35, todas y más a menudo.
const FIGHTERS = {
  // turn: viraje máximo (rad/s); speed (m/s); missiles: misiles a bordo; mRange: alcance (m);
  // flare: probabilidad de engañar a un misil con bengalas; color: camuflaje; moves: maniobras;
  // moveK: lo a menudo que maniobra en vez de romper sin más
  'su-27': {
    name: 'SU-27',
    hp: 220,
    turn: 0.62,
    speed: 78,
    missiles: 2,
    mRange: 800,
    flare: 0.25,
    color: '#6f8fb3',
    moves: ['tonel', 'split', 'yoyo'],
    moveK: 0.8,
  },
  'su-30': {
    name: 'SU-30',
    hp: 260,
    turn: 0.72,
    speed: 82,
    missiles: 3,
    mRange: 950,
    flare: 0.35,
    color: '#5c636b',
    moves: ['tonel', 'split', 'yoyo', 'tijeras', 'cobra'],
    moveK: 1,
  },
  'su-35': {
    name: 'SU-35',
    hp: 300,
    turn: 0.86,
    speed: 88,
    missiles: 4,
    mRange: 1100,
    flare: 0.45,
    color: '#a7b9c8',
    moves: ['tonel', 'split', 'yoyo', 'tijeras', 'cobra'],
    moveK: 1.4,
  },
};
const FIGHTER_KINDS = Object.keys(FIGHTERS);
// pericia según la dificultad (fácil, normal, difícil)
const SKILL = [0.62, 0.85, 1.05];
const skill = () => SKILL[settings.diff] ?? 0.85;
// → spec.md §7.5 Aviso de radar: seguimiento y fijado
// fijado del radar del caza: te sigue con el morro a menos de TRACK_AIM rad y a menos de
// TRACK_RANGE × su alcance de misil; tarda LOCK_T / pericia s en fijarte (más volando bajo, hasta el
// doble) y solo lanza fijado. Si lo pierde se va soltando; un tonel lo rompe.
const TRACK_AIM = 0.6,
  TRACK_RANGE = 1.2,
  LOCK_T = 2.4;

// ---- Modelo: Flanker (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
// Morro largo y caído con radomo grande, cabina alta, lomo de «cobra», grandes extensiones del borde
// de ataque (LERX) que se funden con alas trapezoidales de punta recortada (con misil en la punta),
// motores separados bajo el fuselaje con el «aguijón» de cola entre las toberas, derivas rectas en
// vigas exteriores y estrella roja. El Su-30 lleva canards y cabina biplaza; el Su-35, toberas mayores.
function buildSukhoi(kind) {
  const g = new THREE.Group();
  const col = FIGHTERS[kind].color;
  const cam = new THREE.MeshStandardMaterial({ color: col, roughness: 0.65, metalness: 0.2 });
  const cam2 = new THREE.MeshStandardMaterial({
    color: new THREE.Color(col).multiplyScalar(0.78),
    roughness: 0.7,
    metalness: 0.2,
  });
  const radome = new THREE.MeshStandardMaterial({ color: '#c9ccc8', roughness: 0.5, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2c3033', roughness: 0.6, metalness: 0.4 });
  const nozzle = new THREE.MeshStandardMaterial({ color: '#5a524a', roughness: 0.5, metalness: 0.6 });
  const red = new THREE.MeshBasicMaterial({ color: '#c8231e' });
  const put = (geo, mat, x, y, z) => add(geo, mat, x, y, z, g);
  const flat = (pts, depth, mat, y) => planform(pts, depth, mat, y, g);
  // morro caído y radomo grande
  put(alongZ(new THREE.ConeGeometry(0.55, 1.9, 16)).rotateY(Math.PI), radome, 0, 0.05, -7.5).rotation.x = -0.06;
  put(alongZ(new THREE.CylinderGeometry(0.55, 0.72, 4.2, 16)), cam, 0, 0.15, -4.5);
  // cabina alta (biplaza y más larga en el Su-30) y lomo de cobra
  put(new THREE.SphereGeometry(0.45, 16, 10), glass, 0, 0.72, kind === 'su-30' ? -4.3 : -4.7).scale.set(
    0.9,
    1.1,
    kind === 'su-30' ? 2.9 : 2.0,
  );
  put(alongZ(new THREE.CylinderGeometry(0.35, 0.62, 4.4, 14)), cam, 0, 0.45, -1.4).scale.set(1, 0.75, 1);
  // fuselaje central con las LERX curvas hacia el morro
  flat(
    [
      [-0.5, -4.2],
      [-1.2, -2.6],
      [-2.2, 0.6],
      [-2.2, 4.4],
      [2.2, 4.4],
      [2.2, 0.6],
      [1.2, -2.6],
      [0.5, -4.2],
    ],
    0.36,
    cam,
    0.22,
  );
  for (const s of [-1, 1]) {
    // motores separados bajo el fuselaje, tomas rectangulares y toberas
    put(alongZ(new THREE.CylinderGeometry(0.55, 0.55, 6.0, 14)), cam2, s * 1.05, -0.35, 1.6);
    put(new THREE.BoxGeometry(0.95, 0.75, 1.8), cam2, s * 1.05, -0.5, -1.3);
    put(new THREE.BoxGeometry(0.85, 0.62, 0.05), dark, s * 1.05, -0.5, -2.22);
    const big = kind === 'su-35' ? 1.15 : 1;
    put(alongZ(new THREE.CylinderGeometry(0.42 * big, 0.52, 0.8, 14)), nozzle, s * 1.05, -0.35, 5.0);
    // alas trapezoidales de punta recortada, raíl y misil en la punta
    flat(
      [
        [s * 2.1, -0.2],
        [s * 6.6, 3.0],
        [s * 6.6, 3.9],
        [s * 2.1, 3.5],
      ],
      0.1,
      cam,
      0.08,
    );
    put(new THREE.BoxGeometry(0.14, 0.12, 1.6), cam2, s * 6.68, 0.02, 3.2);
    put(alongZ(new THREE.CapsuleGeometry(0.08, 1.3, 4, 8)), rocketBodyMat, s * 6.68, -0.1, 3.0);
    put(alongZ(new THREE.CapsuleGeometry(0.11, 1.6, 4, 8)), rocketBodyMat, s * 3.6, -0.25, 1.9); // bajo el ala
    // vigas de cola, derivas rectas con estrella roja y estabilizadores
    put(new THREE.BoxGeometry(0.4, 0.3, 2.8), cam2, s * 2.0, 0.0, 4.9);
    const fin = new THREE.Group();
    fin.position.set(s * 2.0, 0.15, 0);
    g.add(fin);
    finProfile(
      [
        [3.4, 0],
        [5.6, 0],
        [6.0, 2.7],
        [5.2, 2.7],
      ],
      0.12,
      cam,
      fin,
    );
    add(new THREE.CircleGeometry(0.28, 5).rotateY((s * Math.PI) / 2), red, s * 0.07, 1.6, 5.1, fin);
    flat(
      [
        [s * 2.0, 4.6],
        [s * 4.5, 6.3],
        [s * 4.5, 6.9],
        [s * 2.0, 6.7],
      ],
      0.08,
      cam,
      -0.05,
    );
    // Su-30: canards junto a la cabina
    if (kind === 'su-30')
      flat(
        [
          [s * 0.9, -3.0],
          [s * 2.2, -2.3],
          [s * 2.2, -1.9],
          [s * 0.9, -2.0],
        ],
        0.06,
        cam2,
        0.28,
      );
  }
  // aguijón de cola entre las toberas
  put(alongZ(new THREE.CylinderGeometry(0.12, 0.3, 2.2, 10)), cam2, 0, -0.1, 5.4);
  g.traverse(o => (o.castShadow = true));
  return g;
}

function makeFighter(x, z, rot, kind = 'su-27', alt = 120) {
  x *= MX;
  const f = FIGHTERS[kind] ?? FIGHTERS['su-27'];
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(buildSukhoi(kind));
  const t = addTarget(g, x, z, 0, {
    kind,
    hp: f.hp,
    r: 6,
    h: 3.2,
    air: true,
    fighter: f,
    body,
    yaw: rot,
    vy: 0,
    vx: 0,
    vz: 0,
    alt,
    speed: f.speed * 0.8,
    roll: 0,
    mode: 'patrol',
    modeT: 0,
    missiles: f.missiles,
    mCd: 6 + Math.random() * 4,
    lockT: 0, // segundos que lleva fijándote
    gunCd: 2,
    burst: 0,
    burstT: 0,
    breakDir: 1,
    breakYaw: 0, // rumbo en que acaba la ruptura
    breakCd: 0, // espera antes de poder volver a romper por tenerlo a la cola
    stuckT: 0, // tiempo girando sin poder apuntarle
    passes: 0, // cruces seguidos sin alejarse
    extendDist: 0, // distancia a la que deja de alejarse y vuelve
    moveT: 0, // s desde que empezó la maniobra en curso
    yaw0: 0, // rumbo al empezarla
    cds: {}, // espera de cada maniobra antes de poder repetirla
    poseP: 0, // cabeceo y alabeo añadidos al modelo por la maniobra
    poseR: 0,
  });
  t.mark.visible = false; // el aro rojo del suelo no tiene sentido a cien metros de altura
  g.position.y = alt;
  return t;
}

// ¿le persigue un misil nuestro? Una vez por misil, cerca: suelta bengalas y quizá lo engaña
function evadeMissiles(t, sk) {
  let close = false;
  for (const r of rockets) {
    if (r.target !== t || !AAM[r.type]) continue;
    const d = r.pos.distanceTo(t.group.position);
    if (d > 380) continue;
    close = true;
    if (r.tried || d > 260) continue;
    r.tried = true;
    for (const k of [-1, 1])
      flares.push({
        pos: t.group.position.clone(),
        vel: new THREE.Vector3(t.vx * 0.4 + k * 7, -3, t.vz * 0.4),
        life: 3.2,
      });
    // el Sidewinder (corto alcance, infrarrojo) es el más fácil de engañar
    if (Math.random() < t.fighter.flare * sk * (r.type === 'aim9' ? 1.2 : 0.8)) r.target = null;
  }
  return close;
}

// ---- Maniobras ----
// → spec.md §7.3 Cazas enemigos (Sukhoi)
// dur: lo que dura (s); cd: espera antes de repetirla; name: el aviso del entrenamiento.
//  · tonel: vuelta sobre su eje desplazándose de lado (tus balas fallan); contra el cañón o un misil
//  · split (picado en S): medio tonel y tirón hacia abajo; sale en sentido contrario, más bajo y deprisa
//  · tijeras: virajes cerrados alternos a poca velocidad, para que te pases de largo
//  · cobra: encabrita el morro hasta la vertical y frena en seco; te pasas y queda a tu cola
//  · yo-yo alto (ofensiva): sube para no pasarse en tu viraje y cae por dentro sobre ti
const MANEUVERS = {
  break: { dur: 4.5, cd: 0, name: 'RUPTURA' },
  tonel: { dur: 1.3, cd: 6, name: 'TONEL' },
  split: { dur: 3.2, cd: 12, name: 'PICADO EN S' },
  tijeras: { dur: 5, cd: 12, name: 'TIJERAS' },
  cobra: { dur: 2.6, cd: 16, name: 'COBRA' },
  yoyo: { dur: 3.2, cd: 9, name: 'YO-YO ALTO' },
};
// las que no se interrumpen por un misil (ya son evasivas)
const EVASIVE = new Set(['break', 'tonel', 'split']);
const smooth = k => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
function startManeuver(t, m) {
  const M = MANEUVERS[m];
  t.mode = m;
  t.modeT = M.dur; // la ruptura: tope; gira hasta breakYaw y luego sigue recto (ahí tienes tu ocasión)
  t.moveT = 0;
  t.yaw0 = t.yaw;
  t.breakDir = Math.random() < 0.5 ? -1 : 1;
  t.breakYaw = t.yaw + t.breakDir * (1.6 + Math.random());
  t.cds[m] = M.cd * (1.2 - 0.3 * skill());
  if (m !== 'yoyo') t.breakCd = 4 + Math.random() * 2.5;
  if (m === 'tonel' || m === 'cobra') noise(0.4, 0.07, 1000, 260);
  // en el entrenamiento se anuncia, para aprender a leerlas (opción AVISO DE MANIOBRAS, tecla I)
  if (inTraining() && settings.train.calls && t.group.position.distanceTo(S.pos) < 1500)
    flashMsg(`${t.fighter.name} · ${M.name}`, C.yel, 1.8, false);
}
// la que elige al verse a la cola o con un misil encima: la ruptura siempre vale; las demás, según
// su repertorio, la distancia, la altura y la espera de cada una
function pickDefense(t, dist, missile, sk, agl) {
  const f = t.fighter,
    can = m => f.moves.includes(m) && !(t.cds[m] > 0),
    k = f.moveK * sk,
    opts = [['break', 2]];
  // ¿te le echas encima? (tu velocidad hacia él, mayor que la suya)
  const closing = S.vel.dot(_fv.copy(t.group.position).sub(S.pos).normalize()) > t.speed * 0.9;
  if (can('tonel') && (missile || dist < 380)) opts.push(['tonel', 1.4 * k]);
  if (can('split') && agl > 170) opts.push(['split', (missile ? 2 : 1.2) * k]);
  if (!missile && can('tijeras') && dist < 320) opts.push(['tijeras', 1.5 * k]);
  if (!missile && can('cobra') && dist < 280 && closing) opts.push(['cobra', 2.5 * k]);
  let r = Math.random() * opts.reduce((a, o) => a + o[1], 0);
  for (const [m, w] of opts) if ((r -= w) < 0) return m;
  return 'break';
}

const _fv = new THREE.Vector3();
// → spec.md §3.6 Base enemiga
// el despegue de un caza de la pista de su base (t.toff: s que espera su turno): rueda a lo largo de ella,
// acelera, se va al aire y, al llegar a media altura, vuela por su cuenta (fighterStep). true: aún en ello
function fighterTakeoff(t, dt) {
  const gp = t.group.position;
  if ((t.toff -= dt) > 0) return true;
  t.speed = Math.min(t.fighter.speed, t.speed + 26 * dt);
  if (t.speed > 52) t.vy = THREE.MathUtils.damp(t.vy, 22, 1.2, dt);
  t.vx = -Math.sin(t.yaw) * t.speed;
  t.vz = -Math.cos(t.yaw) * t.speed;
  gp.x += t.vx * dt;
  gp.y += t.vy * dt;
  gp.z += t.vz * dt;
  t.group.rotation.set(0, t.yaw, 0);
  t.body.rotation.set(Math.atan2(t.vy, Math.max(t.speed, 20)), 0, 0, 'YXZ');
  if (Math.random() < 0.4) emit(smoke, gp, _fv.set(rv(1), 1, rv(1)), 1.2, 0.8, 2.4, 0.3, [0.8, 0.8, 0.8]);
  if (gp.y > t.alt * 0.5) t.toff = null;
  return true;
}
function fighterStep(t, dt, safe) {
  if (t.toff != null) return void fighterTakeoff(t, dt);
  const gp = t.group.position,
    f = t.fighter,
    sk = skill();
  // en la base (o posado) no atacan; en el entrenamiento pasivo, nunca: patrullan y esquivan
  const air = !S.dead && !S.onGround && !safe && !trainPassive();
  const dx = S.pos.x - gp.x,
    dy = S.pos.y - gp.y,
    dz = S.pos.z - gp.z,
    dist = Math.hypot(dx, dy, dz);
  const fx = -Math.sin(t.yaw),
    fz = -Math.cos(t.yaw);
  // ¿dónde está el F-14 respecto a su morro y a su cola?
  const toAng = Math.acos(THREE.MathUtils.clamp((dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1), -1, 1));
  const tailed = air && dist < 420 && toAng > 2.3 && S.vel.dot(_fv.set(-dx, 0, -dz)) > 0; // nos tiene a la cola

  if ((t.modeT -= dt) <= 0) {
    // fin de la maniobra, del viraje o de la pasada; tras la cobra, el cañón listo por si te has pasado
    if (t.mode === 'cobra') t.gunCd = 0;
    t.mode = !air || dist > 2600 ? 'patrol' : 'attack';
  }
  t.moveT += dt;
  t.breakCd -= dt;
  for (const m in t.cds) t.cds[m] -= dt;
  const missile = evadeMissiles(t, sk);
  const agl = gp.y - groundHeightAt(gp.x, gp.z, 4);
  // contra un misil reacciona siempre (salvo si ya está en una maniobra evasiva); por tenerlo a la
  // cola, solo pasada la espera. Rompe, o maniobra según su repertorio (pickDefense)
  if (
    ((missile && !EVASIVE.has(t.mode)) ||
      (tailed && t.breakCd <= 0 && !MANEUVERS[t.mode] && Math.random() < dt * 0.8 * sk)) &&
    t.mode !== 'extend'
  )
    startManeuver(t, pickDefense(t, dist, missile, sk, agl));
  // yo-yo alto: te persigue, estás cerca y fuera de su morro (viras por dentro de él)
  if (
    air &&
    t.mode === 'attack' &&
    t.fighter.moves.includes('yoyo') &&
    !(t.cds.yoyo > 0) &&
    dist > 120 &&
    dist < 420 &&
    toAng > 0.5 &&
    toAng < 1.4 &&
    agl < 380 &&
    Math.random() < dt * 0.7 * t.fighter.moveK * sk
  )
    startManeuver(t, 'yoyo');
  if (t.mode === 'attack' && dist < 70) {
    // se cruzan: pasa de largo, acelerando, en vez de quedarse girando encima
    t.mode = 'pass';
    t.modeT = 3 + Math.random();
    t.passes++;
  }
  // atascado en un viraje sin poder apuntarle: se aleja y vuelve a entrar con distancia
  if (t.mode === 'attack') {
    if (dist < 550 && toAng > 1.0) t.stuckT += dt;
    else t.stuckT = Math.max(0, t.stuckT - dt * 2);
    // o tras dos cruces seguidos: si no, se quedan cruzándose una y otra vez en el mismo círculo
    if (t.stuckT > 6 / sk || t.passes >= 2) {
      t.mode = 'extend';
      t.modeT = 9;
      t.stuckT = 0;
      t.passes = 0;
      t.extendDist = 650 + Math.random() * 250;
    }
  }
  if (t.mode === 'extend' && dist > t.extendDist) t.modeT = 0; // ya hay distancia: vuelve al ataque
  // escudo de la base (basedefense.js): no entran en la burbuja de sus SAM y antiaéreos; salen de ella
  const baseD = Math.hypot(gp.x - BASE.x, gp.z - BASE.z);
  if (baseD < BASE_SHIELD_R && t.mode !== 'avoid' && t.mode !== 'break') {
    t.mode = 'avoid';
    t.modeT = 10;
  }
  if (t.mode === 'avoid' && baseD > BASE_SHIELD_R + 250) t.modeT = 0;

  // rumbo y altitud deseados
  let wantYaw = t.yaw,
    wantY = t.alt,
    wantSpeed = f.speed * (0.85 + 0.15 * sk),
    turnK = 1,
    scripted = false, // la maniobra fija ella misma el rumbo, la velocidad y la subida
    slide = 0, // m/s de desplazamiento lateral (tonel)
    poseP = 0, // cabeceo y alabeo añadidos al modelo (rad)
    poseR = 0;
  const mk = MANEUVERS[t.mode] ? t.moveT / MANEUVERS[t.mode].dur : 0; // avance de la maniobra (0–1)
  if (t.mode === 'patrol') {
    // círculo amplio alrededor de su zona de patrulla (t.home); lejos de ella (recién salido de su base),
    // directo y a toda velocidad. Si te has ido lejos, la zona se va contigo (el mapa no tiene límites)
    const hd = Math.hypot(gp.x - t.home.x, gp.z - t.home.z);
    wantYaw = t.yaw + 0.25;
    if (hd > 450) wantYaw = Math.atan2(gp.x - t.home.x, gp.z - t.home.z);
    wantSpeed *= hd > 1200 ? 1.35 : 0.8;
    if (air && dist > 2600 && (t.homeT = (t.homeT ?? 15) - dt) <= 0) {
      const p = fighterPoint(1300, 1700);
      t.home.set(p.x, t.home.y, p.z);
      t.homeT = 15;
    }
  } else if (t.mode === 'attack') {
    // apunta por delante del F-14: más adelanto cuanto más diestro
    const lead = (dist / 300) * sk;
    const tx = S.pos.x + S.vel.x * lead - gp.x,
      tz = S.pos.z + S.vel.z * lead - gp.z;
    wantYaw = Math.atan2(-tx, -tz);
    wantY = S.pos.y + S.vy * lead;
    if (dist < 220 && toAng < 0.8) wantSpeed = Math.max(f.speed * 0.6, S.speed * 1.05); // a la cola: iguala
  } else if (t.mode === 'break') {
    wantYaw = t.breakYaw;
    wantY = gp.y + (t.breakDir > 0 ? 40 : -30);
    turnK = 1.25;
    wantSpeed = f.speed * 1.1;
  } else if (t.mode === 'pass') {
    wantSpeed = f.speed * 1.1; // recto (wantYaw = t.yaw) y deprisa
  } else if (t.mode === 'avoid') {
    // lejos de la base, trepando y deprisa
    wantYaw = Math.atan2(BASE.x - gp.x, BASE.z - gp.z);
    wantY = gp.y + 30;
    wantSpeed = f.speed * 1.1;
    turnK = 1.15;
  } else if (t.mode === 'extend') {
    // en línea recta lejos del F-14, trepando y a toda velocidad
    wantYaw = Math.atan2(dx, dz);
    wantY = gp.y + 50;
    wantSpeed = f.speed * 1.15;
  } else if (t.mode === 'tonel') {
    // recto, girando sobre su eje y desplazándose hacia el lado del giro (alabeo positivo: izquierda)
    wantSpeed = f.speed;
    poseR = t.breakDir * Math.PI * 2 * smooth(mk);
    slide = -t.breakDir * 20 * Math.sin(Math.PI * Math.min(1, mk));
  } else if (t.mode === 'split') {
    // medio tonel hasta quedar invertido (primer cuarto) y tirón hacia abajo: media vuelta en picado
    scripted = true;
    const k = smooth((mk - 0.25) / 0.75);
    t.yaw = t.yaw0 + t.breakDir * Math.PI * k;
    t.speed = THREE.MathUtils.damp(t.speed, f.speed * 1.25, 0.9, dt);
    t.vy = mk < 0.25 ? THREE.MathUtils.damp(t.vy, 0, 3, dt) : -50 * Math.sin(Math.PI * k);
    poseR = Math.PI * (mk < 0.25 ? smooth(mk / 0.25) : 1 - k);
    poseP = -1.1 * Math.sin(Math.PI * k);
  } else if (t.mode === 'tijeras') {
    // virajes cerrados alternos (cada 1,25 s) y despacio
    if (t.moveT > 1.25) {
      t.moveT = 0;
      t.breakDir = -t.breakDir;
    }
    wantYaw = t.yaw + t.breakDir * 1.2;
    wantY = gp.y;
    wantSpeed = Math.max(f.speed * 0.55, 45);
    turnK = 1.3;
  } else if (t.mode === 'cobra') {
    // el morro sube hasta pasar la vertical y vuelve; frena en seco y luego recupera
    scripted = true;
    const braking = mk < 0.55;
    t.speed = THREE.MathUtils.damp(t.speed, f.speed * (braking ? 0.3 : 0.75), braking ? 3.5 : 1, dt);
    t.vy = THREE.MathUtils.damp(t.vy, 0, 4, dt);
    poseP = 1.65 * (mk < 0.3 ? smooth(mk / 0.3) : braking ? 1 : 1 - smooth((mk - 0.55) / 0.45));
  } else if (t.mode === 'yoyo') {
    // sube cortando hacia ti la primera mitad y cae por dentro de tu viraje en la segunda
    const lead = (dist / 300) * sk;
    wantYaw = Math.atan2(-(S.pos.x + S.vel.x * lead - gp.x), -(S.pos.z + S.vel.z * lead - gp.z));
    wantY = mk < 0.5 ? gp.y + 60 : S.pos.y;
    wantSpeed = f.speed * (mk < 0.5 ? 0.75 : 1.1);
    turnK = mk < 0.5 ? 1.35 : 1.15;
  }
  // nunca contra el suelo
  const ground = groundHeightAt(gp.x, gp.z, 4);
  wantY = THREE.MathUtils.clamp(wantY, ground + 30, 480); // techo algo por debajo del del F-14 (520 m)

  const turnMax = f.turn * (0.7 + 0.3 * sk) * turnK;
  let yawRate = 0;
  if (!scripted) {
    const dYaw = Math.atan2(Math.sin(wantYaw - t.yaw), Math.cos(wantYaw - t.yaw));
    yawRate = THREE.MathUtils.clamp(dYaw * 2, -turnMax, turnMax);
    t.yaw += yawRate * dt;
    t.speed = THREE.MathUtils.damp(t.speed, wantSpeed, 0.8, dt);
    t.vy = THREE.MathUtils.damp(t.vy, THREE.MathUtils.clamp((wantY - gp.y) * 0.8, -55, 55), 1.5, dt);
  }
  // el picado en S tampoco baja de 40 m sobre el suelo: allí nivela
  if (t.mode === 'split' && gp.y < ground + 40 && t.vy < 0) t.vy = THREE.MathUtils.damp(t.vy, 0, 4, dt);
  t.vx = -Math.sin(t.yaw) * t.speed;
  t.vz = -Math.cos(t.yaw) * t.speed;
  // el tonel desplaza a la derecha (cos, −sin del rumbo) con slide > 0
  gp.x += (t.vx + Math.cos(t.yaw) * slide) * dt;
  gp.y += t.vy * dt;
  gp.z += (t.vz - Math.sin(t.yaw) * slide) * dt;
  if (gp.y < ground + 6) gp.y = ground + 6;
  // alabeo hacia el lado del viraje, más el de la maniobra (tonel, picado en S) y su cabeceo (cobra…)
  t.roll = THREE.MathUtils.damp(t.roll, scripted ? 0 : (yawRate / turnMax) * 1.1, 3, dt);
  t.poseP = THREE.MathUtils.damp(t.poseP, poseP, 10, dt);
  t.poseR = scripted || t.mode === 'tonel' ? poseR : THREE.MathUtils.damp(t.poseR, 0, 8, dt);
  t.group.rotation.set(0, t.yaw, 0);
  t.body.rotation.set(Math.atan2(t.vy, t.speed) + t.poseP, 0, t.roll + t.poseR, 'YXZ');
  // estela de los motores
  if (Math.random() < 0.5) {
    _p.set(0, 0, 4.6)
      .applyAxisAngle(_fv.set(0, 1, 0), t.yaw)
      .add(gp);
    emit(smoke, _p, _v.set(rv(0.4), rv(0.4), rv(0.4)), 1.0, 0.5, 1.6, 0.3, [0.85, 0.85, 0.85]);
  }
  if (!air || t.mode === 'patrol') return void (t.lockT = 0);
  bandit = true;

  // armas: ángulo real (3D) entre su morro y el F-14
  const fwdV = _fv.set(fx * Math.cos(t.body.rotation.x), Math.sin(t.body.rotation.x), fz * Math.cos(t.body.rotation.x));
  const aim = Math.acos(THREE.MathUtils.clamp((dx * fwdV.x + dy * fwdV.y + dz * fwdV.z) / dist, -1, 1));
  // radar: te sigue y te fija (avisa en el detector, el HUD y con tonos: enemies.js, spike)
  const need = (LOCK_T / sk) * (1 + lowK()),
    track = t.missiles > 0 && dist > 150 && dist < f.mRange * TRACK_RANGE && aim < TRACK_AIM;
  if (rolling()) t.lockT = Math.max(0, t.lockT - dt * 4);
  else t.lockT = track ? Math.min(need, t.lockT + dt) : Math.max(0, t.lockT - dt * 1.5);
  if (t.lockT > 0) paint(t, t.lockT >= need ? 2 : 1, dist, t.lockT / need);
  // misil: de lejos, fijado y con el F-14 delante; cada vez menos espera cuanto más diestro
  t.mCd -= dt;
  if (t.mCd <= 0 && t.lockT >= need && t.missiles > 0 && dist > 220 && dist < f.mRange && aim < 0.35) {
    t.missiles--;
    t.mCd = (9 + Math.random() * 5) / sk;
    fighterMissile(t);
  }
  // cañón: ráfagas cortas de cerca y bien apuntado
  if ((t.gunCd -= dt) <= 0 && dist < 380 && aim < 0.14) {
    t.burst = 6;
    t.gunCd = (1.6 + Math.random()) / sk;
  }
  if (t.burst > 0 && (t.burstT -= dt) <= 0) {
    t.burstT = 0.07;
    t.burst--;
    _p.copy(gp).addScaledVector(fwdV, 7);
    enemyShoot(_p, 300, (0.05 / sk) * D().acc, 2.5);
    noise(0.05, 0.05 * THREE.MathUtils.clamp(1.3 - dist / 300, 0.3, 1), 2400, 700);
  }
}

// misil aire-aire enemigo: comparte vuelo, aviso y bengalas con los de las SAM (enemies.js), más rápido
function fighterMissile(t) {
  const obj = new THREE.Group();
  samMissileMesh(obj);
  const pos = t.group.position.clone().add(_v.set(0, -0.6, 0));
  obj.position.copy(pos);
  scene.add(obj);
  const dir = new THREE.Vector3(-Math.sin(t.yaw), Math.sin(t.body.rotation.x), -Math.cos(t.yaw)).normalize();
  samMissiles.push({ obj, pos, dir, speed: t.speed, life: 9, decoy: null, tgt: null, max: 135, turn: 1.6, dmg: 34 });
  noise(0.5, 0.1, 900, 250);
  flashMsg('¡MISIL!', C.red, 2.5);
}

// ---- Oleadas de las misiones de combate aéreo ----
// → spec.md §7.3 Cazas enemigos (Sukhoi) · §9.2 Tipos de misión
// MISSION.waves: lista de oleadas; cada una, { tipo: [fácil, normal, difícil] }. Al derribar una oleada
// despega la siguiente de la pista de la base enemiga, uno tras otro, y va hacia ti. Total de cazas: airTotal() (cuenta para el objetivo).
const waves = { i: 0, site: null, t: 2 };
let airDown = 0; // cazas derribados en la misión (sobrevive al cambio de aeronave, ver objectives.js)
const waveCount = w => Object.values(w).reduce((a, n) => a + (n[settings.diff] ?? n[1]), 0);
const airTotal = (m = MISSION) => (m?.waves ?? []).reduce((a, w) => a + waveCount(w), 0);
function fighterPoint(dMin, dMax) {
  const a = S.yaw + rv(1.2),
    d = dMin + Math.random() * (dMax - dMin);
  // por delante del F-14 (o hacia el norte si aún está en la pista)
  const ax = S.onGround ? 0 : -Math.sin(a),
    az = S.onGround ? -1 : -Math.cos(a);
  let x = S.pos.x + ax * d,
    z = S.pos.z + az * d;
  // nunca bajo el paraguas de la base (basedefense.js): se aleja de ella hasta quedar fuera
  const bx = x - BASE.x,
    bz = z - BASE.z,
    bd = Math.hypot(bx, bz),
    min = BASE_SHIELD_R + 600;
  if (bd < min) {
    const k = min / (bd || 1);
    x = BASE.x + (bd ? bx * k : 0);
    z = BASE.z + (bd ? bz * k : -min);
  }
  return { x, z };
}
// k: escala la distancia (entrenamiento, opción DISTANCIA)
function spawnFighters(list, k = 1) {
  const p = fighterPoint(1300 * k, 1700 * k),
    site = nextSite++,
    made = [];
  let i = 0;
  for (const kind of list) {
    const rot = Math.atan2(p.x - S.pos.x, p.z - S.pos.z); // de cara al F-14
    const t = makeFighter(
      (p.x + (i - (list.length - 1) / 2) * 40) * MX,
      p.z + rv(30),
      rot,
      kind,
      90 + Math.random() * 60,
    );
    Object.assign(t, { site, grp: 'fighters', home: t.group.position.clone() });
    made.push(t);
    i++;
  }
  return made;
}
function wavesStep(dt) {
  if (!MISSION?.waves || missionDone || (S.dead && !S.away)) return; // (también en la vista de mando)
  if (waves.site !== null && targets.some(t => t.site === waves.site && t.alive)) return;
  if (waves.i >= MISSION.waves.length) return;
  if ((waves.t -= dt) > 0) return;
  const w = MISSION.waves[waves.i++],
    list = Object.entries(w).flatMap(([k, n]) => Array(n[settings.diff] ?? n[1]).fill(k));
  const made = spawnFighters(list);
  waves.site = made[0]?.site ?? null;
  // despegan de la pista de la base enemiga (§3.6), uno tras otro; su zona de patrulla, por delante de ti
  made.forEach((t, i) => {
    const back = ERW.len / 2 - 20 - (made.length - 1 - i) * 26; // m por detrás del centro de la pista
    t.group.position.set(ERW.x + Math.sin(EBASE.a) * back, 1.6, ERW.z + Math.cos(EBASE.a) * back);
    Object.assign(t, { yaw: EBASE.a, speed: 0, toff: 0.5 + i * 4 });
    t.group.rotation.y = EBASE.a;
  });
  waves.t = 4;
  const names = [...new Set(list)].map(k => FIGHTERS[k].name).join(' + ');
  flashMsg(`${waves.i > 1 ? 'NUEVOS CONTACTOS' : 'CONTACTO'} · ${list.length} × ${names}`, C.red, 3);
}

// ---- Entrenamiento: un caza tras otro, cada vez más difícil (Su-27 → Su-30 → Su-35) ----
// → spec.md §10 Entrenamiento y vuelo libre
function trainingFighter() {
  const fixed = settings.train.fighter > 0 ? FIGHTER_KINDS[settings.train.fighter - 1] : null; // tecla I
  const kind =
    fixed ??
    (kills < 3
      ? 'su-27'
      : kills < 6
        ? Math.random() < 0.6
          ? 'su-30'
          : 'su-27'
        : FIGHTER_KINDS[(Math.random() * 3) | 0]);
  // con «PAREJA» (opciones del entrenamiento, tecla I), dos a la vez: el segundo, del mismo nivel
  const list = [kind];
  if (settings.train.bandits === 2)
    list.push(fixed ?? (kills < 3 ? 'su-27' : kills < 6 ? kind : FIGHTER_KINDS[(Math.random() * 3) | 0]));
  // INICIO (tecla I): de frente (lejos, como en las misiones) o ya enganchados, a su cola o a la tuya
  let start = settings.train.start;
  if (start === 3) start = (Math.random() * 3) | 0;
  return (start && spawnEngaged(list, start === 1)) || spawnFighters(list, DIST_K[settings.train.dist])[0];
}
// combate ya enganchado, a tu altura y a tu velocidad: offensive, delante de ti y de espaldas (a su
// cola); si no, detrás y apuntándote (a tu cola). En pista, en la vista de mando o si
// caería en el escudo de la base, no: de frente
function spawnEngaged(list, offensive) {
  if (S.onGround || S.away) return null;
  const d = offensive ? 300 + Math.random() * 120 : 600 + Math.random() * 150,
    fx = -Math.sin(S.yaw),
    fz = -Math.cos(S.yaw),
    k = offensive ? 1 : -1,
    x = S.pos.x + fx * d * k,
    z = S.pos.z + fz * d * k;
  if (Math.hypot(x - BASE.x, z - BASE.z) < BASE_SHIELD_R + 200) return null;
  const site = nextSite++,
    ground = groundHeightAt(x, z, 4),
    alt = THREE.MathUtils.clamp(S.pos.y, ground + 60, 460);
  let first = null;
  list.forEach((kind, i) => {
    // el segundo, 60 m a un lado
    const s = (i - (list.length - 1) / 2) * 60;
    const t = makeFighter((x + Math.cos(S.yaw) * s) * MX, z - Math.sin(S.yaw) * s, S.yaw, kind, alt);
    Object.assign(t, { site, grp: 'fighters', home: t.group.position.clone() });
    t.speed = THREE.MathUtils.clamp(S.speed, 50, t.fighter.speed);
    first ??= t;
  });
  flashMsg(offensive ? 'BANDIDO DELANTE · A SU COLA' : 'BANDIDO A TU COLA · ¡ROMPE!', C.red, 2.5);
  return first;
}

// → spec.md §3.6 Base enemiga
// un Su-27 aparcado junto a la pista de la base enemiga (como el A-10 de la propia)
{
  const g = buildSukhoi('su-27');
  const p = ebAt(84, 60);
  g.position.set(p.x, 1.3, p.z);
  g.rotation.y = MX * 1.2 + EBASE.a;
  scene.add(g);
  obstacles.push({ x: g.position.x, z: g.position.z, hw: 6, hd: 6, h: 3.2 });
}
