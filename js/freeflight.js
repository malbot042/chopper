// APACHE · A-10 — Vuelo libre (modo de pruebas)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VUELO LIBRE Y ENTRENAMIENTO
// → spec.md §10 Entrenamiento y vuelo libre
// Misiones «free». En el vuelo libre no hay nada: solo el escenario. En el entrenamiento (training: la
// aeronave) el mapa empieza vacío y aparece un grupo enemigo al azar, de los que tocan a esa aeronave,
// a unos cientos de metros; al destruirlo aparece otro (un aviso con su rumbo y distancia). Disparan y actúan como en las misiones, según la dificultad, que también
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
// → spec.md §10 Entrenamiento y vuelo libre
// Se guardan (settings.train) y se cambian en vuelo con la tecla I (menús: página «train»):
//  · dificultad (la general, settings.diff) · bandidos (F-14): uno o una pareja
//  · actitud: agresiva (como en las misiones) o pasiva (no disparan: blancos para practicar)
//  · defensa de la base: sí o no
//  · caza (F-14): progresivo o siempre el mismo tipo · blancos (A-10, Apache): al azar o de un tipo
//  · inicio (F-14): de frente, a su cola (ventaja), a tu cola (desventaja) o al azar
//  · aviso de maniobras (F-14): el nombre de cada maniobra del caza al empezarla
//  · tamaño del grupo (A-10, Apache) · grupos activos a la vez (1–6; no F-14) · distancia de aparición
//  · munición y blindaje infinitos
//  · marcador por aeronave: blancos, precisión y tiempo medio por blanco (se pone a cero en el menú)
settings.train = Object.assign(
  {
    bandits: 1,
    passive: false,
    baseDef: true,
    fighter: 0,
    start: 0,
    calls: true,
    kind: 0,
    size: 1,
    active: 1, // grupos enemigos activos a la vez (salvo el F-14)
    dist: 1,
    infAmmo: false,
    infArmor: false,
  },
  settings.train,
);
settings.trainStats ??= {};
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
}

// m desde la aeronave a los que aparece el siguiente grupo (blindados: algo más cerca)
let FREE_MIN, FREE_MAX;
onVehicle(() => {
  FREE_MIN = GROUND ? 300 : 380;
  FREE_MAX = GROUND ? 600 : 850;
});
const FREE_DELAY = 0.4, // s entre que falta un grupo y aparece el siguiente (sin esperas: siempre los activos)
  TRAIN_ACTIVE_MAX = 6;
// Los restos de los grupos ya destruidos se quitan (removeTargets) a los FREE_PURGE.age s de caer y a más
// de FREE_PURGE.dist m de ti: el entrenamiento no se acaba y, si no, la escena y la memoria gráfica
// crecerían sin parar hasta que el navegador perdiera los gráficos. Se mira cada FREE_PURGE.every s.
const FREE_PURGE = { age: 40, dist: 350, every: 5 };
// los grupos en curso (site → cuándo apareció; null tras un relevo, que no cuenta en el marcador)
const free = { sites: new Map(), t: 0.3, purge: FREE_PURGE.every };
const trainActive = () =>
  MISSION?.training === 'f14' ? 1 : THREE.MathUtils.clamp(settings.train.active, 1, TRAIN_ACTIVE_MAX);
// alrededor de dónde aparecen: tu aeronave; en la vista de mando (S.away: la lleva la IA y S.pos se queda
// donde la dejaste), donde esté ahora, si está en el campo
const freeFrom = () => (S.away && cmdWhere(cmdById(cmdMine))) || S.pos;
function freePoint() {
  const from = freeFrom();
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2,
      k = DIST_K[settings.train.dist],
      d = (FREE_MIN + Math.random() * (FREE_MAX - FREE_MIN)) * k;
    const x = from.x + Math.sin(a) * d,
      z = from.z - Math.cos(a) * d;
    // siempre lejos de la base, y nunca dentro de la enemiga
    if (Math.hypot(x - BASE.x, z - BASE.z) < 320 || Math.hypot(x - EBASE.x, z - EBASE.z) < 240) continue;
    if (!inWater(x, z, 12) && !inTown(x * MX, z, 30)) return { x, z };
  }
  return { x: from.x, z: Math.min(from.z - 500, BASE.z - 400) };
}
function spawnFree() {
  if (MISSION.training === 'f14') {
    // entrenamiento del F-14: un caza enemigo cada vez (fighters.js)
    free.sites.set(trainingFighter().site, missionTime);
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
  free.sites.set(site, missionTime);
  const c = siteCenterOf(site),
    from = freeFrom();
  if (c) {
    const brg = ((Math.atan2(c.x - from.x, -(c.z - from.z)) * 180) / Math.PI + 360) % 360;
    flashMsg(
      `${GROUP_INFO[type.grp]?.toUpperCase() ?? 'ENEMIGO'} · RUMBO ${Math.round(brg).toString().padStart(3, '0')}° · ${fmtDist(Math.hypot(c.x - from.x, c.z - from.z))}`,
      C.red,
      3,
    );
  }
  beep(660, 0.12, 'triangle', 0.04, 880);
}
function freeStep(dt) {
  if (!MISSION?.training || (S.dead && !S.away)) return; // (también en la vista de mando)
  if (!S.away) {
    if (settings.train.infAmmo) Object.assign(ammo, AMMO_MAX);
    if (settings.train.infArmor) S.armor = 100;
  }
  // tras un cambio de aeronave los grupos en curso se han recreado desde su spec: se retoman
  if (!free.sites.size)
    for (const t of targets) if (t.alive && t.spec && !free.sites.has(t.site)) free.sites.set(t.site, null);
  for (const [site, t0] of free.sites) {
    if (targets.some(t => t.site === site && t.alive)) continue;
    // grupo destruido: al marcador (si se sabe cuándo apareció; tras un relevo, no)
    if (t0 != null) {
      const s = trainStats();
      s.n++;
      s.time += missionTime - t0;
      saveSettings();
    }
    free.sites.delete(site);
  }
  if ((free.purge -= dt) <= 0) {
    free.purge = FREE_PURGE.every;
    const from = freeFrom();
    const old = targets.filter(
      t =>
        !t.alive &&
        !free.sites.has(t.site) &&
        missionTime - (t.deadAt ?? missionTime) > FREE_PURGE.age &&
        Math.hypot(t.group.position.x - from.x, t.group.position.z - from.z) > FREE_PURGE.dist,
    );
    if (old.length) removeTargets(old);
  }
  // siempre los activos que elegiste (opción ACTIVOS A LA VEZ): el que falta aparece enseguida
  if (free.sites.size >= trainActive()) return void (free.t = FREE_DELAY);
  if ((free.t -= dt) <= 0) {
    spawnFree();
    free.t = FREE_DELAY;
  }
}
