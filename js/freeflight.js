// APACHE · A-10 — Vuelo libre (modo de pruebas)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VUELO LIBRE Y ENTRENAMIENTO
// → requirements.md §10 Entrenamiento y vuelo libre
// Misiones «free». En el vuelo libre no hay nada: solo el escenario. En el entrenamiento (training: la
// aeronave) el mapa empieza vacío y aparece un grupo enemigo al azar, de los que tocan a esa aeronave,
// a unos cientos de metros; al destruirlo aparece otro. El grupo queda como objetivo preferente (flecha
// en el HUD y en el minimapa). Disparan y actúan como en las misiones, según la dificultad, que también
// decide cuántas unidades trae cada grupo. No se acaba: se sale desde la pausa. Cada grupo es una «spec»
// de events.js, así sobrevive al cambio de aeronave. El F-14 se entrena contra cazas (fighters.js).
const FREE_TYPES = {
  // make, grupo (rótulo del mapa), peso, unidades por dificultad (fácil, normal, difícil)
  a10: [
    { make: 'tank', grp: 'tanksN', w: 3, n: [2, 3, 4] },
    { make: 'truck', grp: 'road', w: 2, n: [2, 3, 4] },
    { make: 'aa', grp: 'aa', w: 2, n: [1, 1, 2] },
    { make: 'sam', grp: 'sam', w: 2, n: [1, 1, 2] },
  ],
  apache: [
    { make: 'heli', grp: 'helis', w: 3, n: [1, 1, 2] },
    { make: 'squad', grp: 'squads', w: 3, n: [3, 5, 7] },
    { make: 'truck', grp: 'road', w: 2, n: [1, 2, 3] },
    { make: 'tank', grp: 'tanksN', w: 1, n: [1, 1, 2] },
  ],
  // blindados: carros, camiones, antiaéreos, infantería (con lanzacohetes) y helicópteros
  m1a1: [
    { make: 'tank', grp: 'tanksN', w: 4, n: [1, 2, 3] },
    { make: 'truck', grp: 'road', w: 2, n: [2, 3, 4] },
    { make: 'aa', grp: 'aa', w: 1, n: [1, 1, 2] },
    { make: 'squad', grp: 'squads', w: 2, n: [3, 5, 7] },
    { make: 'heli', grp: 'helis', w: 1, n: [1, 1, 1] },
  ],
};
FREE_TYPES.m2 = FREE_TYPES.m1a1;

// ---- Opciones del entrenamiento (tecla I) ----
// → requirements.md §10 Entrenamiento y vuelo libre
// Se guardan (settings.train) y se cambian en vuelo con la tecla I (menús: página «train»):
//  · dificultad (la general, settings.diff) · bandidos (F-14): uno o una pareja
//  · actitud: agresiva (como en las misiones) o pasiva (no disparan: blancos para practicar)
//  · defensa de la base: sí o no · pareja: no, en defensa (solo lo que se te acerca) o activa (caza)
//  · caza (F-14): progresivo o siempre el mismo tipo · blancos (A-10, Apache): al azar o de un tipo
//  · inicio (F-14): de frente, a su cola (ventaja), a tu cola (desventaja) o al azar
//  · aviso de maniobras (F-14): el nombre de cada maniobra del caza al empezarla
//  · tamaño del grupo (A-10, Apache) · distancia de aparición · munición y blindaje infinitos
//  · marcador por aeronave: blancos, precisión y tiempo medio por blanco (se pone a cero en el menú)
settings.train = Object.assign(
  {
    bandits: 1,
    passive: false,
    baseDef: true,
    wing: 0,
    fighter: 0,
    start: 0,
    calls: true,
    kind: 0,
    size: 1,
    dist: 1,
    infAmmo: false,
    infArmor: false,
  },
  settings.train,
);
settings.trainStats ??= {};
const TRAIN_WING = ['NO', 'DEFENSA', 'ACTIVA'];
const TRAIN_FIGHTER = ['PROGRESIVO', 'SU-27', 'SU-30', 'SU-35'];
const TRAIN_START = ['DE FRENTE', 'A SU COLA', 'A TU COLA', 'AL AZAR']; // fighters.js, trainingFighter
const TRAIN_SIZE = ['PEQUEÑO', 'NORMAL', 'GRANDE'],
  SIZE_K = [0.5, 1, 1.6]; // unidades por grupo
const TRAIN_DIST = ['CERCA', 'NORMAL', 'LEJOS'],
  DIST_K = [0.5, 1, 1.7]; // distancia de aparición (grupos de tierra y cazas)
// tipos de blanco por aeronave: [rótulo, makes de FREE_TYPES (null: todos)]
const TRAIN_KINDS = {
  a10: [
    ['AL AZAR', null],
    ['BLINDADOS', ['tank', 'truck']],
    ['DEFENSAS ANTIAÉREAS', ['aa', 'sam']],
  ],
  apache: [
    ['AL AZAR', null],
    ['HELICÓPTEROS', ['heli']],
    ['INFANTERÍA', ['squad']],
    ['VEHÍCULOS', ['truck', 'tank']],
  ],
  m1a1: [
    ['AL AZAR', null],
    ['CARROS', ['tank']],
    ['INFANTERÍA', ['squad']],
    ['HELICÓPTEROS', ['heli']],
  ],
};
TRAIN_KINDS.m2 = TRAIN_KINDS.m1a1;
const trainKinds = () => TRAIN_KINDS[MISSION?.training] ?? [['AL AZAR', null]];
const inTraining = () => !!MISSION?.training;
// entrenamiento en pasivo: el enemigo no dispara (enemies.js, fighters.js)
const trainPassive = () => inTraining() && settings.train.passive;
const baseDefOn = () => !inTraining() || settings.train.baseDef;
// marcador de la aeronave del entrenamiento: grupos destruidos, su tiempo total, disparos y aciertos
const trainStats = () => (settings.trainStats[MISSION.training] ??= { n: 0, time: 0, shots: 0, hits: 0 });
// cada disparo tuyo (cañón: cada bala; cohetes, misiles y bombas: cada uno) y cada uno que acierta
// (una vez por proyectil; las submuniciones cuentan para su racimo), desde weapons.js
function trainShot() {
  if (inTraining()) trainStats().shots++;
}
function trainHit(p) {
  if (!inTraining() || p.hitCounted) return;
  p.hitCounted = true;
  trainStats().hits++;
}
function trainStatsHtml() {
  const s = trainStats(),
    acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0,
    avg = s.n ? Math.round(s.time / s.n) : 0;
  return tr('MARCADOR · {a}: {n} blancos · precisión {p} % · {t} s por blanco', {
    a: AIRCRAFT_INFO[MISSION.training].short,
    n: s.n,
    p: acc,
    t: avg,
  });
}
function setTrain(key, v) {
  settings.train[key] = v;
  saveSettings();
  if (key === 'wing') wingTrainApply(); // la pareja aparece o se va ya (wingman.js)
}

const FREE_MIN = GROUND ? 300 : 380, // m desde la aeronave a los que aparece el siguiente grupo (blindados: algo más cerca)
  FREE_MAX = GROUND ? 600 : 850,
  FREE_DELAY = 2.5; // s entre destruir un grupo y que aparezca el siguiente
const free = { site: null, t: 3 };
function freePoint() {
  const lim = HALF - 90;
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2,
      k = DIST_K[settings.train.dist],
      d = (FREE_MIN + Math.random() * (FREE_MAX - FREE_MIN)) * k;
    const x = THREE.MathUtils.clamp(S.pos.x + Math.sin(a) * d, -lim, lim),
      z = THREE.MathUtils.clamp(S.pos.z - Math.cos(a) * d, -lim, BASE.z - 320); // siempre lejos de la base
    if (!inWater(x, z, 12) && !inTown(x * MX, z, 30)) return { x, z };
  }
  return { x: THREE.MathUtils.clamp(S.pos.x, -lim, lim), z: Math.min(S.pos.z - 500, BASE.z - 400) };
}
function spawnFree() {
  if (MISSION.training === 'f14') {
    // entrenamiento del F-14: un caza enemigo cada vez (fighters.js)
    free.site = trainingFighter().site;
    free.t0 = missionTime;
    beep(660, 0.12, 'triangle', 0.04, 880);
    return;
  }
  const only = trainKinds()[settings.train.kind]?.[1],
    types = FREE_TYPES[MISSION.training].filter(f => !only || only.includes(f.make));
  const total = types.reduce((a, f) => a + f.w, 0);
  let r = Math.random() * total,
    type = types[0];
  for (const f of types) if ((r -= f.w) < 0) ((type = f), (r = Infinity));
  const p = freePoint(),
    site = nextSite++,
    n = Math.max(1, Math.round((type.n[settings.diff] ?? 1) * SIZE_K[settings.train.size]));
  if (type.make === 'squad') spawnSpec({ make: 'squad', n, x: p.x, z: p.z, grp: type.grp, site });
  else
    for (let i = 0; i < n; i++) {
      const spec = {
        make: type.make,
        x: p.x + (i - (n - 1) / 2) * 16,
        z: p.z + rv(6),
        rot: Math.random() * 6.28,
        grp: type.grp,
        site,
      };
      // el camión circula: sale hacia otro punto del mapa
      if (type.make === 'truck') {
        const g = freePoint();
        spec.goal = { x: g.x + i * 16, z: g.z };
      }
      spawnSpec(spec);
    }
  free.site = site;
  free.t0 = missionTime;
  setPref(site); // aviso «PREFERENTE: …» con rumbo y distancia, y flecha en el HUD
  beep(660, 0.12, 'triangle', 0.04, 880);
}
function freeStep(dt) {
  if (MISSION?.cmdTrain && !missionDone) return cmdTrainStep(dt); // (también mientras mandas: S.dead)
  if (!MISSION?.training || S.dead) return;
  if (settings.train.infAmmo) Object.assign(ammo, AMMO_MAX);
  if (settings.train.infArmor) S.armor = 100;
  // tras un cambio de aeronave el grupo en curso se ha recreado desde su spec: se retoma
  if (free.site === null) free.site = targets.find(t => t.alive && t.spec)?.site ?? null;
  const alive = free.site !== null && targets.some(t => t.site === free.site && t.alive);
  if (alive) return;
  if (free.site !== null) {
    // grupo destruido: al marcador (si se sabe cuándo apareció; tras un relevo, no)
    if (free.t0 != null) {
      const s = trainStats();
      s.n++;
      s.time += missionTime - free.t0;
      saveSettings();
    }
    free.t0 = null;
    free.site = null;
    free.t = FREE_DELAY;
  }
  if ((free.t -= dt) <= 0) spawnFree();
}

// ================================================================ ENTRENAMIENTO DE MANDO
// → requirements.md §10.1 Entrenamiento de mando
// Misión «mando-<escenario>» (cmdTrain): la fuerza del modo Mando (command.js) contra grupos enemigos que
// aparecen en el frente, al norte de la base. Primero cinco lecciones, cada una con lo que hay que hacer
// (en la vista de mando, arriba); al destruir lo de una, la siguiente. Después, oleadas sin fin de tres
// grupos al azar. Cada grupo es un complejo (site) con su spec, así sobrevive al cambio de aeronave; la
// lección o la oleada en curso viajan en el relevo (objectives.js).
const CMD_LESSONS = [
  {
    text: 'LECCIÓN 1 · BLINDADOS: ELIGE LOS M1A1 (TECLA 4 O SU NOMBRE) Y HAZ CLIC DERECHO EN UN TANQUE',
    groups: [{ grp: 'tanksN', parts: [{ make: 'tank', n: 3 }] }],
  },
  {
    text: 'LECCIÓN 2 · OBJETIVO PRIMERO: CLIC EN LA LANZADERA SAM, DEJA EL A-10 PROPUESTO Y PULSA ENVIAR',
    groups: [
      {
        grp: 'sam',
        parts: [
          { make: 'sam', n: 2 },
          { make: 'aa', n: 1 },
        ],
      },
    ],
  },
  {
    text: 'LECCIÓN 3 · FUERZA MIXTA: CLIC EN LA INFANTERÍA, PON 2 M2 Y 1 APACHE CON + Y − Y PULSA ENVIAR',
    groups: [
      {
        grp: 'squads',
        parts: [
          { make: 'squad', n: 8 },
          { make: 'truck', n: 2 },
        ],
      },
    ],
  },
  {
    text: 'LECCIÓN 4 · ESPACIO AÉREO: ELIGE LOS F-14 (TECLA 1) Y ACTIVA LAS TAREAS CAZAS Y HELICÓPTEROS',
    groups: [{ grp: 'helis', parts: [{ make: 'heli', n: 2 }] }],
  },
  {
    text: 'LECCIÓN 5 · TODO A LA VEZ: REPARTE TU FUERZA ENTRE LOS TRES OBJETIVOS (O TAREAS POR TIPO A TODAS)',
    groups: [
      { grp: 'tanksN', parts: [{ make: 'tank', n: 2 }] },
      {
        grp: 'sam',
        parts: [
          { make: 'sam', n: 1 },
          { make: 'aa', n: 1 },
        ],
      },
      { grp: 'helis', parts: [{ make: 'heli', n: 1 }] },
    ],
  },
];
// los grupos de las oleadas, después de las lecciones
const CMD_TRAIN_POOL = [
  { grp: 'tanksN', parts: [{ make: 'tank', n: 3 }] },
  {
    grp: 'tanksW',
    parts: [
      { make: 'tank', n: 1 },
      { make: 'truck', n: 2 },
    ],
  },
  {
    grp: 'sam',
    parts: [
      { make: 'sam', n: 2 },
      { make: 'aa', n: 1 },
    ],
  },
  { grp: 'aa', parts: [{ make: 'aa', n: 2 }] },
  { grp: 'squads', parts: [{ make: 'squad', n: 8 }] },
  { grp: 'helis', parts: [{ make: 'heli', n: 2 }] },
];
// i: lección (0–4) u oleada (5 en adelante); sites: los complejos en curso; t: espera hasta el siguiente
const ctr = { i: 0, sites: null, t: 3 };
const cmdTrainText = () =>
  ctr.i < CMD_LESSONS.length
    ? CMD_LESSONS[ctr.i].text
    : `OLEADA ${ctr.i - CMD_LESSONS.length + 1} · TRES GRUPOS: REPARTE TU FUERZA`;
// un punto del frente para un grupo: al norte de la base, en tierra, lejos de los pueblos y de los otros
function cmdTrainPoint(used) {
  const lim = HALF - 160;
  let p = null;
  for (let i = 0; i < 60; i++) {
    const x = (Math.random() * 2 - 1) * lim * 0.8,
      z = THREE.MathUtils.clamp(ENEMY_MAX_Z - 120 - Math.random() * 600, -lim, lim);
    if (inWater(x, z, 12) || inTown(x * MX, z, 30)) continue;
    p = { x, z };
    if (used.every(u => Math.hypot(u.x - x, u.z - z) > 300)) break;
  }
  return p ?? { x: 0, z: ENEMY_MAX_Z - 300 };
}
function cmdTrainSpawn() {
  const groups =
    ctr.i < CMD_LESSONS.length
      ? CMD_LESSONS[ctr.i].groups
      : Array.from({ length: 3 }, () => CMD_TRAIN_POOL[Math.floor(Math.random() * CMD_TRAIN_POOL.length)]);
  const used = [];
  ctr.sites = groups.map(g => {
    const p = cmdTrainPoint(used),
      site = nextSite++;
    used.push(p);
    let k = 0;
    for (const part of g.parts) {
      // la dificultad cambia algo el tamaño (fácil, uno menos; difícil, uno más), nunca menos de uno
      const n = Math.max(1, part.n + (settings.diff - 1) * (part.make === 'squad' ? 2 : 1));
      if (part.make === 'squad') spawnSpec({ make: 'squad', n, x: p.x, z: p.z + 30, grp: g.grp, site });
      else
        for (let i = 0; i < n; i++, k++)
          spawnSpec({
            make: part.make,
            x: p.x + (k - 1) * 18,
            z: p.z + rv(8),
            rot: Math.PI + rv(0.6),
            grp: g.grp,
            site,
          });
    }
    return site;
  });
  flashMsg(cmdTrainText(), CMD_COL, 5);
  beep(660, 0.12, 'triangle', 0.04, 880);
}
function cmdTrainStep(dt) {
  // tras un relevo, los grupos en curso se han recreado desde sus specs: se retoman
  if (!ctr.sites) {
    const s = [...new Set(targets.filter(t => t.alive && t.spec).map(t => t.site))];
    if (s.length) ctr.sites = s;
  }
  if (ctr.sites?.some(site => targets.some(t => t.site === site && t.alive))) return;
  if (ctr.sites) {
    // todo destruido: la siguiente lección u oleada
    ctr.sites = null;
    ctr.t = FREE_DELAY + 1.5;
    ctr.i++;
    flashMsg(ctr.i <= CMD_LESSONS.length ? 'LECCIÓN SUPERADA' : 'OLEADA SUPERADA', C.grn, 2.5);
  }
  if ((ctr.t -= dt) <= 0) cmdTrainSpawn();
}
