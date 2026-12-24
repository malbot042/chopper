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
//  · tamaño del grupo (A-10, Apache) · grupos activos a la vez (1–6; no F-14) · distancia de aparición
//  · munición y blindaje infinitos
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
    active: 1, // grupos enemigos activos a la vez (salvo el F-14)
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
  FREE_DELAY = 0.4, // s entre que falta un grupo y aparece el siguiente (sin esperas: siempre los activos)
  TRAIN_ACTIVE_MAX = 6;
// los grupos en curso (site → cuándo apareció; null tras un relevo, que no cuenta en el marcador)
const free = { sites: new Map(), t: 0.3 };
const trainActive = () =>
  MISSION?.training === 'f14' ? 1 : THREE.MathUtils.clamp(settings.train.active, 1, TRAIN_ACTIVE_MAX);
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
  if (prefSite === null || !prefUnits().length) setPref(site); // aviso «PREFERENTE: …» con rumbo y distancia
  beep(660, 0.12, 'triangle', 0.04, 880);
}
function freeStep(dt) {
  if (MISSION?.cmdTrain && !missionDone) return cmdTrainStep(dt); // (también mientras mandas: S.dead)
  if (!MISSION?.training || S.dead) return;
  if (settings.train.infAmmo) Object.assign(ammo, AMMO_MAX);
  if (settings.train.infArmor) S.armor = 100;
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
  // siempre los activos que elegiste (opción ACTIVOS A LA VEZ): el que falta aparece enseguida
  if (free.sites.size >= trainActive()) return void (free.t = FREE_DELAY);
  if ((free.t -= dt) <= 0) {
    spawnFree();
    free.t = FREE_DELAY;
  }
}

// ================================================================ ENTRENAMIENTO DE MANDO
// → requirements.md §10.1 Entrenamiento de mando
// Misión «mando-<escenario>» (cmdTrain): la fuerza del modo Mando (command.js) contra grupos enemigos que
// aparecen en el frente, al norte de la base. Primero un tutorial guiado (TUT): pasos cortos que esperan a
// que hagas cada acción y la comprueban (cartel con el paso, lo que hay que hacer y SALTAR; el botón o la
// ficha que toca, resaltados; una marca en el suelo cuando hay que ir a un sitio). Los que llevan enemigos
// esperan, además, a que el grupo quede destruido. Después, oleadas sin fin de tres grupos al azar. Cada
// grupo es un complejo (site) con su spec, así sobrevive al cambio de aeronave; el paso o la oleada en
// curso viajan en el relevo (objectives.js).
const touchUI = () => document.body.classList.contains('touch');
// la unidad k (0, 1…) de un tipo que no es la tuya, y su nombre
const tutU = (type, k = 0) => squad.filter(u => u.type === type && u.state !== 'you')[k] ?? null;
const tutN = (type, k = 0) => tutU(type, k)?.name ?? AC_SHORT[type];
// órdenes dadas: alguna de ese tipo con esa orden (y, si se da, cerca de p)
const tutHas = (type, k, f) => squad.some(u => (!type || u.type === type) && u.order.k === k && (!f || f(u.order, u)));
const tutNear = (p, r) => o => Math.hypot(o.x - p.x, o.z - p.z) < r;
const tutAtk = (type, n = 1) =>
  squad.filter(u => (!type || u.type === type) && u.order.k === 'atacar' && ctr.sites?.includes(u.order.site)).length >=
  n;
// puntos del tutorial: cerca de (x, z), en tierra y fuera de los pueblos
function tutDry(x, z) {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * 6.28,
      d = i * 6,
      px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    if (!inWater(px, pz, 10) && !inTown(px * MX, pz, 20)) return { x: px, z: pz };
  }
  return { x, z };
}
// dónde está la fuerza de tierra al empezar: la base (en el Pacífico, el parque de blindados de la isla)
const tutHome = () => (SC.carrier ? DEPOT : BASE);
const TUT_PTS = {};
const tutPt = (k, dx, dz) => (TUT_PTS[k] ??= tutDry(tutHome().x + dx, tutHome().z + dz));
// los grupos enemigos de un paso: al norte de la fuerza, pasada la línea del frente, a 320 m entre sí
const TUT_TANKS = { grp: 'tanksN', parts: [{ make: 'tank', n: 2 }] },
  TUT_SAM = {
    grp: 'sam',
    parts: [
      { make: 'sam', n: 1 },
      { make: 'aa', n: 1 },
    ],
  },
  TUT_INF = {
    grp: 'squads',
    parts: [
      { make: 'squad', n: 6 },
      { make: 'truck', n: 2 },
    ],
  },
  TUT_HELIS = { grp: 'helis', parts: [{ make: 'heli', n: 2 }] };
// cada paso: text [es, en] (o una función que lo da; touch: el de la pantalla táctil), check(st): hecho
// (st: lo que se apunta al entrar), spawn: grupos que aparecen al entrar, wait: además, hasta destruirlos
// (waitText mientras), keep: sigue con los grupos del paso anterior aunque se salte, hl: lo que se resalta
// (selector, o función que lo da), mark: el punto del suelo adonde ir, fly: se hace pilotando (fuera de la
// vista de mando)
const TUT = [
  {
    id: 'mover',
    text: [
      'BIENVENIDO. ESTA ES LA VISTA DE MANDO: EL CAMPO DE BATALLA EN VIVO, DESDE ARRIBA. MUEVE LA VISTA CON WASD O ARRASTRANDO CON EL BOTÓN DERECHO',
      'WELCOME. THIS IS THE COMMAND VIEW: THE LIVE BATTLEFIELD FROM ABOVE. MOVE THE VIEW WITH WASD OR BY DRAGGING WITH THE RIGHT BUTTON',
    ],
    touch: [
      'BIENVENIDO. ESTA ES LA VISTA DE MANDO: EL CAMPO DE BATALLA EN VIVO, DESDE ARRIBA. MUEVE LA VISTA ARRASTRANDO CON UN DEDO',
      'WELCOME. THIS IS THE COMMAND VIEW: THE LIVE BATTLEFIELD FROM ABOVE. MOVE THE VIEW BY DRAGGING WITH ONE FINGER',
    ],
    check: s => Math.hypot(cmdCam.x - s.x, cmdCam.z - s.z) > 120,
  },
  {
    id: 'zoom',
    text: ['ACERCA Y ALEJA LA VISTA CON LA RUEDA DEL RATÓN', 'ZOOM THE VIEW IN AND OUT WITH THE MOUSE WHEEL'],
    touch: [
      'ACERCA Y ALEJA LA VISTA PELLIZCANDO CON DOS DEDOS',
      'ZOOM THE VIEW IN AND OUT BY PINCHING WITH TWO FINGERS',
    ],
    check: s => Math.abs(Math.log(cmdCam.tdist / s.dist)) > 0.4,
  },
  {
    id: 'girar',
    text: ['GIRA LA VISTA CON Q Y E', 'ROTATE THE VIEW WITH Q AND E'],
    check: s => touchUI() || Math.abs(cmdCam.yaw - s.yaw) > 0.5,
  },
  {
    id: 'pausa',
    text: [
      'PULSA ESPACIO (O PAUSA) PARA PARAR EL JUEGO: EN PAUSA PUEDES MIRAR Y DAR ÓRDENES. PULSA OTRA VEZ PARA SEGUIR',
      'PRESS SPACE (OR PAUSE) TO STOP THE GAME: WHILE PAUSED YOU CAN LOOK AROUND AND GIVE ORDERS. PRESS AGAIN TO RESUME',
    ],
    touch: [
      'TOCA PAUSA PARA PARAR EL JUEGO: EN PAUSA PUEDES MIRAR Y DAR ÓRDENES. TOCA REANUDAR PARA SEGUIR',
      'TAP PAUSE TO STOP THE GAME: WHILE PAUSED YOU CAN LOOK AROUND AND GIVE ORDERS. TAP RESUME TO GO ON',
    ],
    hl: '[data-cw="pause"]',
    check: s => (s.p ||= paused) && !paused,
  },
  {
    id: 'mision',
    text: [
      'MIRA LAS PESTAÑAS DE LA CONSOLA (O): MISIÓN TIENE LOS OBJETIVOS Y LOS AJUSTES DE VUELO; ENEMIGO, LOS COMPLEJOS A LA VISTA. LUEGO VUELVE A FUERZA',
      'LOOK AT THE CONSOLE TABS (O): MISSION HAS THE OBJECTIVES AND FLIGHT SETTINGS; ENEMY, THE SITES IN SIGHT. THEN GO BACK TO FORCE',
    ],
    hl: '.cw-tabs',
    check: s => (s.m ||= !!cw.panel) && !cw.panel,
  },
  {
    id: 'ayuda',
    text: [
      'ABRE LA AYUDA (H): CADA ACCIÓN EXPLICADA, CON EJEMPLOS. CIÉRRALA PARA SEGUIR',
      'OPEN HELP (H): EVERY ACTION EXPLAINED, WITH EXAMPLES. CLOSE IT TO GO ON',
    ],
    hl: '[data-cw="help"]',
    check: s => (s.h ||= !cwHelp.hidden) && cwHelp.hidden,
  },
  {
    id: 'elegir',
    text: () => [
      `ELIGE UNA UNIDAD: CLIC EN SU FICHA DE ABAJO. PRUEBA CON ${tutN('m1a1')} (FILA M1A1)`,
      `PICK A UNIT: CLICK ITS CARD BELOW. TRY ${tutN('m1a1')} (M1A1 ROW)`,
    ],
    hl: () => `.cw-chip[data-id="${tutU('m1a1')?.id}"]`,
    check: () => cw.sel.size === 1,
  },
  {
    id: 'anadir',
    text: () => [
      `AÑADE OTRA: MAYÚS + CLIC EN LA FICHA DE ${tutN('m2')}. LAS ELEGIDAS LLEVAN BORDE VERDE`,
      `ADD ANOTHER: SHIFT + CLICK ${tutN('m2')}'S CARD. PICKED UNITS HAVE A GREEN BORDER`,
    ],
    touch: () => [
      `AÑADE OTRA: TOCA LA FICHA DE ${tutN('m2')} (EN TÁCTIL, CADA TOQUE AÑADE O QUITA)`,
      `ADD ANOTHER: TAP ${tutN('m2')}'S CARD (ON TOUCH, EACH TAP ADDS OR REMOVES)`,
    ],
    hl: () => `.cw-chip[data-id="${tutU('m2')?.id}"]`,
    check: () => cw.sel.size >= 2,
  },
  {
    id: 'tipo',
    text: [
      'ELIGE TODAS LAS DE UN TIPO: TECLA 5 O CLIC EN EL NOMBRE «M2». (TAMBIÉN PUEDES ARRASTRAR UN RECUADRO EN LA VISTA)',
      'PICK ALL OF A TYPE: KEY 5 OR CLICK THE «M2» NAME. (YOU CAN ALSO DRAG A BOX IN THE VIEW)',
    ],
    touch: ['ELIGE TODAS LAS DE UN TIPO: TOCA EL NOMBRE «M2»', 'PICK ALL OF A TYPE: TAP THE «M2» NAME'],
    hl: '.cw-tn[data-type="m2"]',
    check: () => {
      const m2 = squad.filter(u => u.type === 'm2' && u.state !== 'down');
      return m2.length > 1 && m2.every(u => cw.sel.has(u.id));
    },
  },
  {
    id: 'ir',
    text: () => [
      `IR A UN SITIO: ELIGE SOLO ${tutN('m1a1')} Y HAZ CLIC DERECHO EN LA MARCA AMARILLA. SALE DE LA BASE, VA Y SE QUEDA ALLÍ`,
      `GO SOMEWHERE: PICK ONLY ${tutN('m1a1')} AND RIGHT-CLICK THE YELLOW MARK. IT LEAVES BASE, GOES AND STAYS THERE`,
    ],
    touch: () => [
      `IR A UN SITIO: ELIGE SOLO ${tutN('m1a1')} Y TOCA LA MARCA AMARILLA. SALE DE LA BASE, VA Y SE QUEDA ALLÍ`,
      `GO SOMEWHERE: PICK ONLY ${tutN('m1a1')} AND TAP THE YELLOW MARK. IT LEAVES BASE, GOES AND STAYS THERE`,
    ],
    mark: () => tutPt('a', -90, -230),
    check: () => tutHas('m1a1', 'ir', tutNear(tutPt('a', -90, -230), 45)),
  },
  {
    id: 'esquina',
    text: () => [
      `EN FORMACIÓN: ELIGE ${tutN('m1a1', 1)} Y ${tutN('m2', 1)} Y HAZ CLIC DERECHO EN LA MARCA (UNA ESQUINA DE LA BASE). VARIAS SE REPARTEN SIN AMONTONARSE`,
      `IN FORMATION: PICK ${tutN('m1a1', 1)} AND ${tutN('m2', 1)} AND RIGHT-CLICK THE MARK (A CORNER OF THE BASE). SEVERAL SPREAD OUT WITHOUT PILING UP`,
    ],
    mark: () => tutPt('b', 55, -50),
    check: () =>
      tutHas('m1a1', 'ir', tutNear(tutPt('b', 55, -50), 60)) && tutHas('m2', 'ir', tutNear(tutPt('b', 55, -50), 60)),
  },
  {
    id: 'zona',
    text: () => [
      `DEFENDER UNA ZONA: ELIGE ${tutN('apache')}, PULSA ZONA Y HAZ CLIC EN LA MARCA. ATACARÁ LO QUE ENTRE EN SU CÍRCULO`,
      `DEFEND AN AREA: PICK ${tutN('apache')}, PRESS ZONE AND CLICK THE MARK. IT WILL ATTACK WHATEVER ENTERS ITS CIRCLE`,
    ],
    hl: '[data-cw="zona"]',
    mark: () => tutPt('c', 160, -400),
    check: () => {
      // (con tareas, ZONA las conserva: tareas en esa zona)
      const near = tutNear(tutPt('c', 160, -400), 90);
      return tutHas('apache', 'zona', near) || tutHas('apache', 'tareas', (o, u) => o.x != null && near(o, u));
    },
  },
  {
    id: 'mantener',
    text: () => [
      `MANTENER: ELIGE ${tutN('m1a1')} (YA EN MARCHA) Y PULSA MANTENER: SE PARA DONDE ESTÉ`,
      `HOLD: PICK ${tutN('m1a1')} (ALREADY MOVING) AND PRESS HOLD: IT STOPS WHERE IT IS`,
    ],
    hl: '[data-cw="mantener"]',
    check: () => tutHas('m1a1', 'ir', (o, u) => !o.wait && u.pos && Math.hypot(o.x - u.pos.x, o.z - u.pos.z) < 40),
  },
  {
    id: 'base',
    text: () => [
      `A LA BASE: CON ${tutN('m1a1')} ELEGIDO, PULSA BASE. VUELVE Y QUEDA EN RESERVA`,
      `TO BASE: WITH ${tutN('m1a1')} PICKED, PRESS BASE. IT GOES BACK AND STAYS IN RESERVE`,
    ],
    hl: '[data-cw="base"]',
    check: () => tutU('m1a1')?.order.k === 'base',
  },
  {
    id: 'atacar',
    spawn: [TUT_TANKS],
    text: [
      'ATACAR: HAN APARECIDO 2 TANQUES AL NORTE (ROMBOS ROJOS). ELIGE LOS M1A1 (TECLA 4) Y HAZ CLIC DERECHO EN UN TANQUE',
      'ATTACK: 2 TANKS HAVE APPEARED TO THE NORTH (RED DIAMONDS). PICK THE M1A1S (KEY 4) AND RIGHT-CLICK A TANK',
    ],
    touch: [
      'ATACAR: HAN APARECIDO 2 TANQUES AL NORTE (ROMBOS ROJOS). ELIGE LOS M1A1 (SU NOMBRE) Y TOCA UN TANQUE: ELÍGELO Y PULSA ENVIAR',
      'ATTACK: 2 TANKS HAVE APPEARED TO THE NORTH (RED DIAMONDS). PICK THE M1A1S (THEIR NAME) AND TAP A TANK: PICK IT AND PRESS SEND',
    ],
    hl: '.cw-tn[data-type="m1a1"]',
    check: () => tutAtk(),
    wait: true,
    waitText: [
      'BIEN: VAN A POR ELLOS (LÍNEA ROJA HASTA SU BLANCO). ESPERA A QUE LOS DESTRUYAN; PUEDES SEGUIRLOS CON F',
      'GOOD: THEY ARE GOING FOR THEM (RED LINE TO THEIR TARGET). WAIT UNTIL THEY ARE DESTROYED; FOLLOW THEM WITH F',
    ],
  },
  {
    id: 'objetivo',
    spawn: [TUT_SAM],
    text: [
      'EL OBJETIVO PRIMERO: HA APARECIDO UNA BASE SAM. SIN NADA ELEGIDO (CLIC EN EL TERRENO VACÍO), HAZ CLIC EN LA LANZADERA',
      'TARGET FIRST: A SAM SITE HAS APPEARED. WITH NOTHING PICKED (CLICK EMPTY GROUND), CLICK THE LAUNCHER',
    ],
    touch: [
      'EL OBJETIVO PRIMERO: HA APARECIDO UNA BASE SAM. SIN NADA ELEGIDO, TOCA LA LANZADERA',
      'TARGET FIRST: A SAM SITE HAS APPEARED. WITH NOTHING PICKED, TAP THE LAUNCHER',
    ],
    check: () => !!cw.obj && ctr.sites?.includes(cw.obj.site),
  },
  {
    id: 'terminar',
    keep: true,
    text: [
      'TE PROPONE QUIÉN VA (EL A-10: ES SU TAREA). PULSA AL TERMINAR HASTA QUE DIGA BASE: AL DESTRUIRLA VOLVERÁ SOLO A REARMARSE',
      'IT SUGGESTS WHO GOES (THE A-10: IT IS ITS TASK). PRESS WHEN DONE UNTIL IT SAYS BASE: ONCE IT IS DESTROYED IT WILL GO BACK TO REARM',
    ],
    hl: '[data-after]',
    check: () => cw.after === 'base',
  },
  {
    id: 'enviar',
    keep: true,
    text: ['PULSA ENVIAR (O INTRO)', 'PRESS SEND (OR ENTER)'],
    hl: '[data-send]',
    check: () => tutAtk(),
    wait: true,
    waitText: [
      'ENVIADO. EL A-10 DESPEGA Y VA A POR ELLA. ESPERA A QUE LA DESTRUYA (LUEGO PON AL TERMINAR EN ESPERAR SI QUIERES QUE SE QUEDE)',
      'SENT. THE A-10 TAKES OFF AND GOES FOR IT. WAIT UNTIL IT IS DESTROYED (THEN SET WHEN DONE TO WAIT IF YOU WANT IT TO STAY)',
    ],
  },
  {
    id: 'mixta',
    spawn: [TUT_INF],
    text: [
      'FUERZA MIXTA: CLIC EN LA INFANTERÍA. CON − Y + DEJA 2 M2 Y 1 APACHE (LAS FICHAS TAMBIÉN AÑADEN O QUITAN) Y PULSA ENVIAR',
      'MIXED FORCE: CLICK THE INFANTRY. WITH − AND + LEAVE 2 M2 AND 1 APACHE (THE CARDS ADD OR REMOVE TOO) AND PRESS SEND',
    ],
    hl: '.cw-n',
    check: () => tutAtk('m2', 2) && tutAtk('apache', 1),
    wait: true,
    waitText: ['BIEN. ESPERA A QUE ACABEN CON LA INFANTERÍA', 'GOOD. WAIT UNTIL THEY FINISH OFF THE INFANTRY'],
  },
  {
    id: 'escolta',
    text: () => [
      `ESCOLTAR: ELIGE ${tutN('apache')} Y HAZ CLIC DERECHO EN LA MARCA DE UN M2 EN EL CAMPO: LO SIGUE Y ATACA LO QUE LE AMENACE`,
      `ESCORT: PICK ${tutN('apache')} AND RIGHT-CLICK THE MARKER OF AN M2 IN THE FIELD: IT FOLLOWS IT AND HITS WHATEVER THREATENS IT`,
    ],
    check: () => tutHas('apache', 'escolta', o => o.refs.some(r => cmdById(r)?.type === 'm2')),
  },
  {
    id: 'cubrir',
    text: () => [
      `CUBRIR: ELIGE ${tutN('f14')} Y HAZ CLIC DERECHO EN LA MARCA DEL APACHE: LO CUBRE DESDE ARRIBA CONTRA CAZAS Y HELICÓPTEROS`,
      `COVER: PICK ${tutN('f14')} AND RIGHT-CLICK THE APACHE'S MARKER: IT COVERS IT FROM ABOVE AGAINST FIGHTERS AND HELICOPTERS`,
    ],
    check: () => tutHas('f14', 'cubrir'),
  },
  {
    id: 'tareas',
    spawn: [TUT_HELIS],
    text: [
      'TAREAS: VIENEN 2 HELICÓPTEROS. ELIGE LOS F-14 (TECLA 1) Y, BAJO LO ELEGIDO, ACTIVA CAZAS Y HELICÓPTEROS: IRÁN A POR TODOS LOS QUE HAYA',
      'TASKS: 2 HELICOPTERS ARE COMING. PICK THE F-14S (KEY 1) AND, UNDER THE SELECTION, TURN ON FIGHTERS AND HELICOPTERS: THEY WILL GO FOR ALL OF THEM',
    ],
    hl: '[data-task]',
    check: () => tutHas('f14', 'tareas', o => o.cats.includes('caza') && o.cats.includes('heli')),
    wait: true,
    waitText: ['BIEN. ESPERA A QUE LOS DERRIBEN', 'GOOD. WAIT UNTIL THEY SHOOT THEM DOWN'],
  },
  {
    id: 'portipo',
    text: [
      'TAREAS POR TIPO: ELIGE LOS A-10 (TECLA 2) Y PULSA TAREAS POR TIPO: CADA UNA A LO SUYO (EL A-10, SAM Y RADARES)',
      'TASKS BY TYPE: PICK THE A-10S (KEY 2) AND PRESS TASKS BY TYPE: EACH TO ITS OWN (THE A-10, SAMS AND RADARS)',
    ],
    hl: '[data-cw="tipo"]',
    check: () => tutHas('a10', 'tareas', o => o.cats.includes('sam')),
  },
  {
    id: 'libre',
    text: [
      'LIBRE: ELIGE LOS M2 (TECLA 5) Y PULSA LIBRE: ELIGEN SUS BLANCOS POR TODO EL FRENTE, COMO EL APOYO',
      'FREE: PICK THE M2S (KEY 5) AND PRESS FREE: THEY PICK THEIR TARGETS ALL ALONG THE FRONT, LIKE SUPPORT',
    ],
    hl: '[data-cw="libre"]',
    check: () => tutHas('m2', 'libre'),
  },
  {
    id: 'tomar',
    text: () => [
      `TOMAR EL MANDO: ELIGE ${tutN(AIRCRAFT)} Y PULSA TOMAR EL MANDO (O DOBLE CLIC EN SU MARCA). LA TUYA SIGUE CON SU ORDEN`,
      `TAKE CONTROL: PICK ${tutN(AIRCRAFT)} AND PRESS TAKE CONTROL (OR DOUBLE-CLICK ITS MARKER). YOURS KEEPS ITS ORDER`,
    ],
    hl: '[data-cw="take"]',
    check: s => (s.mine0 ??= cmdOpen ? cmdMine : undefined) !== undefined && !cmdOpen && cmdMine !== s.mine0,
  },
  {
    id: 'volver',
    fly: true,
    text: [
      'AHORA PILOTAS TÚ ESA UNIDAD. VUELVE A LA VISTA DE MANDO CON LA TECLA Y',
      'NOW YOU ARE FLYING THAT UNIT. GO BACK TO THE COMMAND VIEW WITH THE Y KEY',
    ],
    touch: [
      'AHORA PILOTAS TÚ ESA UNIDAD. VUELVE A LA VISTA DE MANDO: TOCA EL MINIMAPA',
      'NOW YOU ARE FLYING THAT UNIT. GO BACK TO THE COMMAND VIEW: TAP THE MINIMAP',
    ],
    check: () => cmdOpen,
  },
  {
    id: 'mapa',
    fly: true,
    text: [
      'TU MAPA: PULSA VOLVER A MI UNIDAD (O ESC) Y, YA PILOTANDO, PULSA O. ES TU MAPA: UN CLIC EN UN ENEMIGO LO MARCA COMO TU OBJETIVO',
      'YOUR MAP: PRESS BACK TO MY UNIT (OR ESC) AND, ONCE FLYING, PRESS O. IT IS YOUR MAP: CLICK AN ENEMY TO MARK IT AS YOUR TARGET',
    ],
    touch: [
      'TU MAPA: TOCA VOLVER A MI UNIDAD Y, YA PILOTANDO, TOCA EL MINIMAPA. ES TU MAPA: TOCA UN ENEMIGO PARA MARCARLO COMO TU OBJETIVO',
      'YOUR MAP: TAP BACK TO MY UNIT AND, ONCE FLYING, TAP THE MINIMAP. IT IS YOUR MAP: TAP AN ENEMY TO MARK IT AS YOUR TARGET',
    ],
    hl: '[data-cw="close"]',
    check: s => (s.out ||= !cmdOpen) && mapOpen,
  },
  {
    id: 'final',
    spawn: [TUT_TANKS, TUT_SAM, TUT_HELIS],
    text: [
      'EXAMEN FINAL: TRES GRUPOS A LA VEZ (TANQUES, SAM Y HELICÓPTEROS). REPARTE TU FUERZA COMO QUIERAS',
      'FINAL EXAM: THREE GROUPS AT ONCE (TANKS, SAM AND HELICOPTERS). SPLIT YOUR FORCE AS YOU LIKE',
    ],
    check: () => true,
    wait: true,
    waitText: [
      'EXAMEN FINAL: TRES GRUPOS A LA VEZ (TANQUES, SAM Y HELICÓPTEROS). REPARTE TU FUERZA COMO QUIERAS',
      'FINAL EXAM: THREE GROUPS AT ONCE (TANKS, SAM AND HELICOPTERS). SPLIT YOUR FORCE AS YOU LIKE',
    ],
  },
];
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
// i: paso del tutorial (0…) u oleada (TUT.length en adelante); sites: los complejos en curso; t: espera
// hasta la siguiente oleada; st: lo apuntado al entrar en el paso; ok: hecho (okT: pausa antes del siguiente)
const ctr = { i: 0, sites: null, t: 3, st: null, ok: false, okT: 0 };
const inTut = () => !!MISSION?.cmdTrain && ctr.i < TUT.length;
const tutTxt = v => (typeof v === 'function' ? v() : v)?.[isEN() ? 1 : 0] ?? '';
function cmdTrainText() {
  if (!inTut()) return trMsg(`OLEADA ${ctr.i - TUT.length + 1} · TRES GRUPOS: REPARTE TU FUERZA`);
  const s = TUT[ctr.i];
  return tutTxt(ctr.ok && s.wait ? s.waitText : (touchUI() && s.touch) || s.text);
}
// el punto adonde ir del paso en curso (command.js lo marca en el suelo)
const tutMark = () => (inTut() && !ctr.ok && TUT[ctr.i].mark ? TUT[ctr.i].mark() : null);
// en el relevo (objectives.js): el paso de tomar el mando se da por hecho (el cambio a otro tipo recarga)
const tutHandI = () => ctr.i + (inTut() && TUT[ctr.i].id === 'tomar' ? 1 : 0);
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
// en el tutorial, cerca: justo pasada la línea del frente, frente a la fuerza, a 320 m entre sí
const tutSpawnPoint = i => {
  const w = tutDry(tutHome().x + (i - 0.5) * 320, ENEMY_MAX_Z - 120);
  return { x: w.x * MX, z: w.z }; // (spawnSpec aplica MX)
};
function cmdTrainGroups(groups, point) {
  const used = [];
  return groups.map((g, gi) => {
    const p = point(used, gi),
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
}
function cmdTrainSpawn() {
  ctr.sites = cmdTrainGroups(
    Array.from({ length: 3 }, () => CMD_TRAIN_POOL[Math.floor(Math.random() * CMD_TRAIN_POOL.length)]),
    cmdTrainPoint,
  );
  flashMsg(cmdTrainText(), CMD_COL, 5);
  beep(660, 0.12, 'triangle', 0.04, 880);
}
// quita sin más los grupos en curso (al saltar un paso)
function tutClear() {
  for (const t of targets)
    if (ctr.sites?.includes(t.site) && t.alive) {
      t.alive = false;
      t.group.visible = false;
      if (t.mark) t.mark.visible = false;
    }
  ctr.sites = null;
}
function tutEnter() {
  const s = TUT[ctr.i];
  ctr.st = { t0: performance.now(), x: cmdCam.x, z: cmdCam.z, dist: cmdCam.tdist, yaw: cmdCam.yaw };
  ctr.ok = false;
  // (tras un relevo, los grupos del paso ya están: se han recreado desde sus specs)
  if (s.spawn && !ctr.restored) {
    tutClear();
    ctr.sites = cmdTrainGroups(s.spawn, (used, i) => tutSpawnPoint(i));
  }
  ctr.restored = false;
  beep(660, 0.1, 'triangle', 0.04, 880);
  tutBarDraw();
}
// al siguiente paso (skip: SALTAR; los grupos del paso se quitan, salvo que el siguiente siga con ellos)
function tutNext(skip = false) {
  if (!inTut()) return;
  if (skip && !TUT[ctr.i + 1]?.keep) tutClear();
  ctr.i++;
  ctr.st = null;
  ctr.ok = false;
  if (!inTut()) {
    ctr.sites = null;
    ctr.t = FREE_DELAY + 1.5;
    flashMsg('TUTORIAL COMPLETADO · AHORA, OLEADAS SIN FIN', C.grn, 4);
  }
  tutBarDraw();
}
function tutStep(dt) {
  const s = TUT[ctr.i];
  // (los pasos de la vista de mando empiezan con ella abierta: lo apuntado, la cámara, es el de ella)
  if (!ctr.st) {
    if (!cmdOpen && !s.fly) return;
    tutEnter();
  }
  if (!ctr.ok) {
    if (!s.check(ctr.st)) return;
    ctr.ok = true;
    ctr.okT = 1.2;
    beep(880, 0.08, 'triangle', 0.05, 1320);
    if (s.wait) tutBarDraw();
    return;
  }
  if (s.wait && ctr.sites?.some(site => targets.some(t => t.site === site && t.alive))) return;
  if ((ctr.okT -= dt) <= 0) tutNext();
}
// tras un relevo, los grupos en curso se han recreado desde sus specs: se retoman
function cmdTrainAdopt() {
  if (ctr.sites) return;
  const s = [...new Set(targets.filter(t => t.alive && t.spec).map(t => t.site))];
  if (s.length) ((ctr.sites = s), (ctr.restored = true));
}
// (el tutorial va en tiempo real, cada TUT_TICK s, también en pausa: hay pasos que se hacen en ella)
function cmdTrainStep(dt) {
  if (inTut()) return;
  cmdTrainAdopt();
  if (ctr.sites?.some(site => targets.some(t => t.site === site && t.alive))) return;
  if (ctr.sites) {
    // todo destruido: la siguiente oleada
    ctr.sites = null;
    ctr.t = FREE_DELAY + 1.5;
    ctr.i++;
    flashMsg('OLEADA SUPERADA', C.grn, 2.5);
  }
  if ((ctr.t -= dt) <= 0) cmdTrainSpawn();
}
// el cartel del tutorial (también pilotando): «PASO 7/29», lo que hay que hacer y SALTAR; en las oleadas,
// la oleada en curso. Lo que toca, resaltado (tutHighlight, también tras rehacer la consola, command.js)
const tutBar = document.createElement('div');
tutBar.id = 'tutBar';
tutBar.innerHTML = '<b></b><span></span><button>SALTAR</button>';
document.body.appendChild(tutBar);
tutBar.querySelector('button').addEventListener('click', () => {
  beep(500, 0.05, 'triangle', 0.04);
  tutNext(true);
});
function tutBarDraw() {
  const on = !!MISSION?.cmdTrain && !missionDone;
  tutBar.hidden = !on;
  if (!on) return;
  const tut = inTut(),
    s = tut && TUT[ctr.i];
  tutBar.classList.toggle('ok', tut && ctr.ok);
  tutBar.querySelector('b').textContent = tut
    ? `${tr('PASO')} ${ctr.i + 1}/${TUT.length}${ctr.ok && !s.wait ? ' ✓' : ''}`
    : tr('OLEADAS');
  tutBar.querySelector('span').textContent =
    cmdTrainText() + (tut && !s.fly && !cmdOpen ? ` · ${tr('(Y: VUELVE A LA VISTA DE MANDO)')}` : '');
  const btn = tutBar.querySelector('button');
  btn.hidden = !tut;
  btn.textContent = tr('SALTAR');
  tutHighlight();
}
function tutHighlight() {
  for (const el of document.querySelectorAll('.tut-hl')) el.classList.remove('tut-hl');
  if (!inTut() || ctr.ok) return;
  const hl = TUT[ctr.i].hl,
    sel = typeof hl === 'function' ? hl() : hl;
  if (sel) for (const el of document.querySelectorAll(sel)) el.classList.add('tut-hl');
}
const TUT_TICK = 0.25;
setInterval(() => {
  if (!MISSION?.cmdTrain || missionDone || menuMode) return;
  if (inTut()) {
    cmdTrainAdopt();
    tutStep(TUT_TICK);
  }
  tutBarDraw();
}, TUT_TICK * 1000);
if (MISSION?.cmdTrain) addEventListener('load', tutBarDraw);
else tutBar.hidden = true;
