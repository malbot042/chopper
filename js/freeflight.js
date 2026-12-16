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
};

// ---- Opciones del entrenamiento (tecla I) ----
// → requirements.md §10 Entrenamiento y vuelo libre
// Se guardan (settings.train) y se cambian en vuelo con la tecla I (menús: página «train»):
//  · dificultad (la general, settings.diff) · bandidos (F-14): uno o una pareja
//  · actitud: agresiva (como en las misiones) o pasiva (no disparan: blancos para practicar)
//  · defensa de la base: sí o no · pareja: no, en defensa (solo lo que se te acerca) o activa (caza)
settings.train = Object.assign({ bandits: 1, passive: false, baseDef: true, wing: 0 }, settings.train);
const TRAIN_WING = ['NO', 'DEFENSA', 'ACTIVA'];
const inTraining = () => !!MISSION?.training;
// entrenamiento en pasivo: el enemigo no dispara (enemies.js, fighters.js)
const trainPassive = () => inTraining() && settings.train.passive;
const baseDefOn = () => !inTraining() || settings.train.baseDef;
function setTrain(key, v) {
  settings.train[key] = v;
  saveSettings();
  if (key === 'wing') wingTrainApply(); // la pareja aparece o se va ya (wingman.js)
}

const FREE_MIN = 380, // m desde la aeronave a los que aparece el siguiente grupo
  FREE_MAX = 850,
  FREE_DELAY = 2.5; // s entre destruir un grupo y que aparezca el siguiente
const free = { site: null, t: 3 };
function freePoint() {
  const lim = HALF - 90;
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2,
      d = FREE_MIN + Math.random() * (FREE_MAX - FREE_MIN);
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
    beep(660, 0.12, 'triangle', 0.04, 880);
    return;
  }
  const types = FREE_TYPES[MISSION.training];
  const total = types.reduce((a, f) => a + f.w, 0);
  let r = Math.random() * total,
    type = types[0];
  for (const f of types) if ((r -= f.w) < 0) ((type = f), (r = Infinity));
  const p = freePoint(),
    site = nextSite++,
    n = type.n[settings.diff] ?? 1;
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
  setPref(site); // aviso «PREFERENTE: …» con rumbo y distancia, y flecha en el HUD
  beep(660, 0.12, 'triangle', 0.04, 880);
}
function freeStep(dt) {
  if (!MISSION?.training || S.dead) return;
  // tras un cambio de aeronave el grupo en curso se ha recreado desde su spec: se retoma
  if (free.site === null) free.site = targets.find(t => t.alive && t.spec)?.site ?? null;
  const alive = free.site !== null && targets.some(t => t.site === free.site && t.alive);
  if (alive) return;
  if (free.site !== null) {
    free.site = null;
    free.t = FREE_DELAY;
  }
  if ((free.t -= dt) <= 0) spawnFree();
}
