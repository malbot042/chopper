// APACHE · A-10 — Escenarios, misiones y despliegue de objetivos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ESCENARIOS Y MISIONES (datos)
// → spec.md §3.1 Coordenadas y tamaños · §3.2 Escenarios · §9.1 Misiones aleatorias · §9.2 Tipos de misión · §10 Entrenamiento y vuelo libre
// El mundo no tiene límites: se vuela y se conduce en cualquier dirección y el terreno se genera según
// avanzas (terrain.js, worldStep). El frente es el cuadrado central de 2·HALF m de lado, con el origen en
// el centro: el que se genera entero al cargar y el que enseñan los mapas (WORLD × WORLD m). En él, la
// base propia está al sur y la enemiga, al norte y a un lado (nunca enfrentadas), a BASE_DIST m; el enemigo
// se despliega en el corredor entre las dos, a FRONT_W m como mucho de la recta que las une, al norte de
// ENEMY_MAX_Z. Las ciudades, por todo el frente y fuera de él (outerTown)
const AREA = 4000, // lado del mapa y del minimapa: el cuadrado que rodea a tu aeronave (hud.js, mapwin.js)
  WORLD = 4800,
  HALF = 2300,
  FRONT_X = 1900, // semiancho de la franja del frente con pueblos y enemigos
  FRONT_N = -2150, // su límite norte
  FRONT_W = 1000,
  BASE_DIST = [3700, 4400]; // m entre las dos bases (de, a)
const BASE0 = { x: 36, z: 1980 }; // base propia al sur, lejos del frente (en tierra, x la sortea mapFrame)
// la base enemiga (sin reflejar, como BASE0; las dos, de mapFrame). q: sus cuartos de giro respecto a la
// propia (0: la puerta al norte, 1: al oeste, 2: al sur, 3: al este)
const EBASE0 = { x: 0, z: -2020, q: 2 };
const EBASE_CLEAR = 330; // a menos de esto de la base enemiga no se despliega nada más
// (dx, dz) girado q cuartos de vuelta (como rotation.y = q·π/2)
const quarter = (q, dx, dz) => (q === 1 ? [dz, -dx] : q === 2 ? [-dx, -dz] : q === 3 ? [-dz, dx] : [dx, dz]);
const nearBases = (x, z, m) => Math.hypot(x - BASE0.x, z - BASE0.z) < m || Math.hypot(x - EBASE0.x, z - EBASE0.z) < m;
const ENEMY_MAX_Z = BASE0.z - 520; // nada enemigo más al sur de esta línea
// pueblos (decorado con colisión; sin mirror aplicado): centro, semiancho, semifondo y nº de casas. Los
// genera el mapa de cada partida (genMap, más abajo)
let TOWNS = [];
const SAFE_RADIUS = 150; // dentro de esta distancia de la base el enemigo no dispara

// Cada misión despliega unos grupos enemigos y fija sus objetivos (los principales la completan).
const SCENARIOS = {
  desierto: {
    name: 'Desierto',
    mx: 1,
    sky: '#8fb3c9',
    hemiGround: '#6b5a3a',
    ground: '#c9b07a',
    speck: [150, 60, 1, 0.85, 0.55],
    patch: ['rgba(110,120,60,0.18)'],
    rock: '#8b7355',
    veg: 'palm',
    vegN: 800,
    mm: '#8d774c',
    mmTree: '#6f7a3e',
    bld: ['#d8cdb4', '#bfae8e', '#e6dcc6', '#a89a80'],
  },
  selva: {
    name: 'Selva',
    mx: -1,
    sky: '#9dbcae',
    hemiGround: '#34442a',
    ground: '#4f6b33',
    speck: [110, 60, 0.6, 0.85, 0.4],
    patch: ['rgba(30,55,22,0.35)', 'rgba(115,92,58,0.25)'],
    rock: '#5f6152',
    veg: 'jungle',
    vegN: 2200, // menos árboles y algo mayores (vegScale): la misma selva cerrada con menos carga
    vegScale: 1.25,
    mm: '#3f5a2a',
    mmTree: '#1f3a1c',
    bld: ['#8a6a4a', '#7a5c3e', '#9c7f5c', '#5e4a34'],
    river: true,
  },
  // Pacífico: una isla tropical en mitad del océano. La base es un portaaviones al sur de la isla
  // (carrier); el suelo del mapa es el mar y la isla (island) cubre el frente. Ver ISLAND y CARRIER.
  pacifico: {
    name: 'Pacífico',
    mx: 1,
    sky: '#9cc3dc',
    hemiGround: '#2f5a5e',
    ground: '#5d7a3a', // la isla; el mar tiene su propio color (sea)
    speck: [110, 60, 0.6, 0.85, 0.4],
    patch: ['rgba(40,70,28,0.3)', 'rgba(160,140,90,0.2)'],
    rock: '#6f6a5c',
    veg: 'palm',
    vegN: 1300,
    mm: '#2d6a86', // en los mapas, el mar
    mmLand: '#5a7a3c',
    mmTree: '#2f4f22',
    bld: ['#d9d2bd', '#c2a57e', '#9fb3b8', '#e8e2d0'],
    sea: '#2a6f8f',
    sand: '#d8c690',
    island: true,
    carrier: true,
    // la defensa del grupo del portaaviones alcanza menos que la de una base en tierra: no cubre la isla
    defense: { sam: 720, aa: 460, shield: 620 },
  },
  // Ártico: tundra nevada con pinos de punta blanca y lagos helados (decorado: no se cruzan a pie ni se
  // despliega nada en ellos). Los lagos los genera el mapa de cada partida (genMap); la tormenta, ventisca
  artico: {
    name: 'Ártico',
    mx: 1,
    sky: '#c6d4e0',
    hemiGround: '#8f9aa4',
    ground: '#e3e9ec',
    speck: [205, 45, 0.93, 0.96, 1],
    patch: ['rgba(140,155,170,0.1)', 'rgba(120,128,120,0.07)'],
    rock: '#727b84',
    veg: 'pine',
    vegN: 2000,
    mm: '#b7c2ca',
    mmTree: '#3e5a48',
    bld: ['#7d3b33', '#5f4a3c', '#8c8f93', '#3e4a52'],
    lakes: [],
  },
};
const ALL_GROUPS = [
  'tanksN',
  'tanksW',
  'convoy',
  'road',
  'aa',
  'squads',
  'compoundA',
  'compoundB',
  'hq',
  'refinery',
  'radar',
  'sam',
  'helis',
];
const O = {
  // objetivos reutilizables
  tanks: { label: 'Destruir los tanques', kinds: ['tanque'] },
  aa: { label: 'Destruir los antiaéreos', kinds: ['antiaéreo'] },
  trucks: { label: 'Destruir los camiones', kinds: ['camión'] },
  troops: { label: 'Abatir a la infantería', kinds: ['soldado'] },
  barracks: { label: 'Destruir los cuarteles', kinds: ['edificio'] },
  refinery: { label: 'Destruir la refinería', kinds: ['refinería'] },
  radar: { label: 'Destruir el radar', kinds: ['radar'] },
  hostages: { label: 'Rescatar a los rehenes', kinds: ['rehén'], rescue: true },
  sam: { label: 'Destruir las lanzaderas SAM', kinds: ['sam'] },
  helis: { label: 'Derribar los helicópteros', kinds: ['helicóptero'] },
  // combate aéreo (F-14): todos los cazas de todas las oleadas
  fighters: { label: 'Derribar los cazas enemigos', kinds: ['su-27', 'su-30', 'su-35'], air: true },
  // zona de recogida: ningún enemigo armado cerca de cada grupo de rehenes (ver blackhawk.js)
  lz: { label: 'Despejar la zona de recogida', kinds: ['rehén'], lz: true, icon: 'lz' },
  // desembarco (landing.js): defensas de la playa, lanchas que llegan a tierra y puesto de mando tomado
  beach: {
    label: 'Destruir las defensas de la playa',
    kinds: ['tanque', 'antiaéreo', 'soldado'],
    grps: ['beach'],
    icon: 'soldado',
  },
  landing: { label: 'Desembarcar las tropas', kinds: [], landing: true, icon: 'lancha' },
  capture: { label: 'Tomar la base enemiga', kinds: [], capture: true, icon: 'edificio' },
  // → spec.md §9.2 Tipos de misión
  // la base enemiga: destruirla (sus defensas y edificios) gana la partida, en todas las misiones aleatorias
  hq: {
    label: 'Destruir la base enemiga',
    kinds: ['tanque', 'antiaéreo', 'soldado', 'sam', 'edificio'],
    grps: ['fortress'],
    icon: 'edificio',
  },
};
// vuelo libre: sin objetivos ni enemigos, para volar por el escenario (freeflight.js)
const SCENARIO_IDS = ['desierto', 'selva', 'pacifico', 'artico'];
const freeMission = scenario => ({
  id: 'libre-' + scenario,
  scenario,
  free: true,
  name: 'Vuelo libre',
  desc: 'Sin objetivos ni enemigos: vuela por el escenario a tu aire.',
  groups: [],
  objectives: [],
});
// entrenamiento: uno por aeronave y escenario. Aparece un blanco y, al destruirlo, otro (freeflight.js):
// cazas cada vez mejores para el F-14, blindados y defensas para el A-10, helicópteros e infantería
// para el Apache. No se acaba: se sale desde la pausa.
const TRAINING_AIRCRAFT = ['f14', 'a10', 'apache', 'm1a1', 'm2'];
const TRAINING_INFO = {
  f14: {
    name: 'Entrenamiento aire-aire',
    desc: 'Combate aéreo sin fin: aparece un caza y, al derribarlo, otro mejor (Su-27, Su-30, Su-35).',
  },
  a10: {
    name: 'Entrenamiento de ataque',
    desc: 'Blindados, columnas de camiones, antiaéreos y lanzaderas SAM: aparece un grupo y, al destruirlo, otro.',
  },
  apache: {
    name: 'Entrenamiento de apoyo',
    desc: 'Helicópteros, infantería y vehículos ligeros: aparece un grupo y, al destruirlo, otro.',
  },
  // blindados: combate en tierra contra carros, vehículos, infantería con lanzacohetes y helicópteros
  m1a1: {
    name: 'Entrenamiento de carros',
    desc: 'Carros enemigos, camiones, antiaéreos, infantería con lanzacohetes y helicópteros: aparece un grupo y, al destruirlo, otro.',
  },
  m2: {
    name: 'Entrenamiento de carros',
    desc: 'Carros enemigos, camiones, antiaéreos, infantería con lanzacohetes y helicópteros: aparece un grupo y, al destruirlo, otro.',
  },
};
const trainingMission = (scenario, a) => ({
  id: `entreno-${a}-${scenario}`,
  scenario,
  free: true,
  training: a,
  air: a === 'f14',
  aircraft: [a],
  ...TRAINING_INFO[a],
  groups: [],
  objectives: [{ label: 'Blancos destruidos', kinds: [], free: true, primary: true }],
});
// → spec.md §9.1 Misiones aleatorias
// Las misiones ya no son fijas: en MISIONES eliges el escenario y cada partida sortea, con la semilla de
// la partida (#s=), un tipo de misión, su nombre, sus defensas y el mapa (genMap): nunca son iguales.
// El id es `op-<escenario>` (los récords van por escenario) y la semilla viaja en el hash, así que el
// relevo (T) recarga la misma misión. Cada tipo tiene un solo objetivo principal (o dos, que van juntos);
// lo demás es secundario: no hace falta para ganarla.
//  · ASALTO: las tropas propias (landing.js) avanzan hasta la base enemiga del norte y la toman.
//  · RESCATE: las tropas avanzan hasta dos complejos con rehenes; despejada la zona, el Black Hawk los saca.
//  · ATAQUE: destruir un objetivo concreto (refinería, puesto de mando o convoy); sin tropas.
//  · SUPERIORIDAD AÉREA: derribar tres oleadas de cazas y los helicópteros; pocas defensas en tierra.
const MISSION_TYPES = ['asalto', 'rescate', 'ataque', 'aire'];
const MISSION_TYPE_NAME = { asalto: 'ASALTO', rescate: 'RESCATE', ataque: 'ATAQUE', aire: 'SUPERIORIDAD AÉREA' };
const OP_NAMES = [
  'Escorpión',
  'Tormenta',
  'Halcón',
  'Martillo',
  'Relámpago',
  'Cóndor',
  'Tridente',
  'Centinela',
  'Lanza',
  'Aurora',
  'Cobra',
  'Tifón',
  'Yunque',
  'Jaguar',
  'Arpón',
  'Vendaval',
];
const SCENARIO_WAVES = {
  desierto: [{ 'su-27': [1, 2, 2] }, { 'su-27': [1, 1, 2] }],
  selva: [{ 'su-27': [1, 2, 2] }, { 'su-30': [1, 1, 2] }],
  pacifico: [{ 'su-27': [1, 2, 2] }, { 'su-30': [1, 1, 2] }],
  artico: [{ 'su-30': [1, 2, 2] }, { 'su-35': [1, 1, 2] }],
};
// objetivos del ataque: el blanco y su objetivo principal
const STRIKE = {
  refinery: { label: 'Destruir la refinería', kinds: ['refinería'] },
  hq: { label: 'Destruir el puesto de mando', kinds: ['edificio'], grps: ['hq'] },
  convoy: { label: 'Destruir el convoy', kinds: ['camión'], grps: ['convoy'], icon: 'camión' },
};
const MISSION_DESC = {
  asalto: 'El enemigo se atrinchera en una base al norte. Las tropas avanzan hacia ella: cúbrelas hasta que la tomen.',
  rescate:
    'Hay rehenes en dos complejos enemigos al norte. Despeja el camino de las tropas y la zona de recogida: el Black Hawk irá a por ellos.',
  refinery: 'Una refinería alimenta al enemigo. Destrúyela entre sus defensas.',
  hq: 'El puesto de mando enemigo dirige el frente. Destrúyelo.',
  convoy: 'Un convoy blindado lleva suministros al frente. Destrúyelo antes de que llegue.',
  aire: 'El enemigo quiere el cielo: llegan tres oleadas de cazas y sus helicópteros. Derríbalos.',
};
// la misión de la partida: tipo, nombre, grupos enemigos y objetivos, sacados de la semilla
// diff: la dificultad (0 fácil, 1 normal, 2 difícil): más defensas y más cazas cuanto más difícil
function randomMission(scenario, seed, diff = 1) {
  const R = mulberry32(seed ^ 0x5bd1e995),
    pick = a => a[(R() * a.length) | 0],
    sea = scenario === 'pacifico',
    type = pick(MISSION_TYPES),
    strike = type === 'ataque' ? pick(['refinery', 'hq', 'convoy']) : null,
    troops = type === 'asalto' || type === 'rescate';
  // defensas: cada una con su probabilidad, según la dificultad (en SUPERIORIDAD AÉREA, menos)
  const p = (type === 'aire' ? [0.25, 0.35, 0.5] : [0.55, 0.7, 0.85])[diff],
    defs = ['sam', 'radar', 'aa', 'tanksN', 'tanksW', 'squads', 'helis'].filter(() => R() < p);
  if (!defs.includes('aa')) defs.push('aa'); // siempre algo que dispare al cielo
  const main =
    type === 'asalto' ? ['fortress'] : type === 'rescate' ? ['compoundA', 'compoundB'] : strike ? [strike] : ['helis'];
  // en el ATAQUE, el objetivo con su escolta al lado (sin tropas propias, si no, se quedaba en nada)
  // (la base enemiga, en todas: destruirla gana la partida; la última, para no mover el resto del despliegue)
  const groups = [
    ...new Set([...main, ...(strike ? ['escort'] : []), ...(troops && sea ? ['beach'] : []), ...defs, 'fortress']),
  ];
  const waves =
    type === 'aire'
      ? [...SCENARIO_WAVES[scenario], { 'su-35': [1, 2, 2] }]
      : R() < [0.45, 0.6, 0.75][diff]
        ? SCENARIO_WAVES[scenario].slice(0, 1 + ((R() * 2) | 0))
        : null;
  const has = g => groups.includes(g),
    primary = o => ({ ...o, primary: true }),
    primaries =
      type === 'asalto'
        ? [...(sea ? [O.landing] : []), O.capture]
        : type === 'rescate'
          ? [O.lz, O.hostages]
          : type === 'ataque'
            ? [STRIKE[strike]]
            : [O.fighters, O.helis];
  // secundarios: lo que haya en el mapa y no sea ya principal
  // (el único principal, en todas, es tomar la base enemiga, §8.8: los del tipo de misión pasan a
  // secundarios, y el «Tomar la base enemiga» del asalto, por las tropas, es ese mismo)
  const second = [
    ...primaries.filter(o => o !== O.capture),
    waves && type !== 'aire' && O.fighters,
    sea && has('beach') && O.beach,
    has('sam') && O.sam,
    has('radar') && O.radar,
    O.aa,
    (has('tanksN') || has('tanksW') || has('fortress') || has('compoundA') || has('escort')) && O.tanks,
    has('helis') && type !== 'aire' && O.helis,
    (has('squads') || troops || strike) && O.troops,
    (has('fortress') || has('compoundA')) && O.barracks,
  ].filter(Boolean);
  return {
    id: `op-${scenario}`,
    scenario,
    type,
    strike,
    random: true,
    seed,
    name: `Operación ${pick(OP_NAMES)}`,
    desc: MISSION_DESC[strike ?? type],
    rescue: type === 'rescate',
    troops,
    joint: true, // el A-10 apoya al Apache y el Apache al A-10, y un F-14 a los dos (support.js)
    groups,
    waves,
    objectives: [primary(O.hq), ...second],
  };
}
// el id de una misión aleatoria (`op-<escenario>`) y su semilla → la misión; si no lo es, null
const randomMissionOf = (id, seed) => {
  const sc = /^op-(\w+)$/.exec(id ?? '')?.[1];
  return SCENARIO_IDS.includes(sc) ? randomMission(sc, seed, settings.diff ?? 1) : null;
};
const MISSIONS = [
  // vuelo libre y entrenamiento: uno por escenario (y en el entrenamiento, por aeronave); no salen en la
  // lista de misiones, sino en sus propios menús
  ...SCENARIO_IDS.map(freeMission),
  ...SCENARIO_IDS.flatMap(sc => TRAINING_AIRCRAFT.map(a => trainingMission(sc, a))),
];
// los récords de misiones que ya no existen (las 8 fijas y las de la tundra, de antes de las aleatorias)
// se borran al cargar: la lista ya no los enseña
{
  const ids = new Set([...MISSIONS.map(m => m.id), ...SCENARIO_IDS.map(sc => `op-${sc}`)]),
    old = Object.keys(progress).filter(id => !ids.has(id));
  for (const id of old) delete progress[id];
  if (old.length)
    try {
      localStorage.setItem('apache-a10:progress', JSON.stringify(progress));
    } catch {
      // (sin almacenamiento: se queda en memoria)
    }
}
const PARAMS = new URLSearchParams(location.hash.slice(1));
// → spec.md §4.6 Blindados: M1A1 Abrams y M2 Bradley
// el vehículo del jugador: las tres aeronaves y los dos blindados (GROUND_TYPES), que van por tierra
const GROUND_TYPES = ['m1a1', 'm2'];
// → spec.md §8.3 Flota y relevo de aeronave (tecla T)
// Cambia en plena partida (setVehicle, con T: objectives.js), sin recargar la página. Lo que depende de él y
// se calcula al cargar se registra con onVehicle(fn): fn se ejecuta en el acto y otra vez en cada cambio,
// en el orden de carga de los ficheros (así cada uno ve ya recalculado lo de los anteriores).
let AIRCRAFT = ['a10', 'f14', ...GROUND_TYPES].includes(PARAMS.get('a')) ? PARAMS.get('a') : 'apache';
let GROUND, // blindado: va por tierra, con torreta (armor.js)
  PLANE, // avión (A-10 o F-14): despega de la pista y siempre avanza
  F14; // caza: combate aéreo (ver fighters.js)
const vehHooks = [];
function vehFlags() {
  GROUND = GROUND_TYPES.includes(AIRCRAFT);
  PLANE = AIRCRAFT === 'a10' || AIRCRAFT === 'f14';
  F14 = AIRCRAFT === 'f14';
}
vehFlags();
function onVehicle(fn) {
  vehHooks.push(fn);
  fn(true);
}
function setVehicle(type) {
  AIRCRAFT = type;
  vehFlags();
  for (const fn of vehHooks) fn(false);
}
// la semilla de la partida: el mapa (genMap), la misión aleatoria y el despliegue salen de ella
const MAP_SEED = +PARAMS.get('s') || (Math.random() * 2 ** 31) | 0;
const MISSION = randomMissionOf(PARAMS.get('m'), MAP_SEED) ?? MISSIONS.find(m => m.id === PARAMS.get('m')) ?? null;
// → spec.md §8.6 Modo Mando
// modo Mando (command.js): en todas las misiones y los entrenamientos (no en el vuelo libre); la fuerza
// espera en la base hasta que le das órdenes en la vista de mando (Y) o en la ventana del mapa (O)
delete settings.cmd; // (antes se elegía en la ficha de la misión)
const CMD = !!MISSION && (!!MISSION.training || !MISSION.free);
const SC = SCENARIOS[MISSION?.scenario ?? 'desierto'];
mapFrame(SC, MISSION ? MAP_SEED : 7);
const MX = SC.mx; // MX = -1 refleja el mapa de este a oeste (lo sortea mapFrame)
// objetivos que cuentan para una aeronave (hoy, todos: el rescate lo hace el Black Hawk aliado)
const objectivesOf = m => m.objectives;
// ¿una unidad de ese tipo y grupo es de un objetivo principal? (los que tienen grupos, solo de ellos: la
// base enemiga, las defensas de la playa)
const primaryOf = (m, kind, grp) =>
  !!m &&
  grp !== 'extra' &&
  m.objectives.some(o => o.primary && o.kinds.includes(kind) && (!o.grps || o.grps.includes(grp)));
// → spec.md §3.4 Portaaviones (Pacífico)
// Portaaviones (escenario con carrier): centro, eslora y manga de la cubierta y su altura sobre el mar.
// La pista es la cubierta (a lo largo, por babor) y el helipuerto (BASE) está a popa, por estribor.
const CARRIER = { x: BASE0.x, z: BASE0.z, len: 300, beam: 44, deck: 9 };
const BASE = SC.carrier ? { x: CARRIER.x + 12, z: CARRIER.z + 100 } : { x: BASE0.x * MX, z: BASE0.z };
const BASE_Y = SC.carrier ? CARRIER.deck : 0; // altura del suelo de la base (la cubierta)
const RW = SC.carrier
  ? { x: CARRIER.x - 6, z: CARRIER.z, len: CARRIER.len - 10, w: 14, y: CARRIER.deck } // la cubierta
  : { x: BASE.x + MX * 100, z: BASE.z - 10, len: 360, w: 14, y: 0 }; // pista del A-10
Object.assign(RW, { hx: RW.w / 2, hz: RW.len / 2 }); // (sus semilados)

// ---- Despliegue enemigo aleatorio ----
// → spec.md §9.3 Despliegue enemigo
// Cada partida coloca los grupos de la misión en sitios distintos, repartidos por todo el frente.
// El despliegue sale solo de (misión, semilla): la misma semilla (#s=) del mapa y de la misión.
const LAYOUT_SEED = MAP_SEED;
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// → spec.md §3.2 Escenarios
// la torre alta y los depósitos de combustible (el centro de la fila de cuatro): sin reflejar, como los
// pueblos; los coloca el mapa de cada partida (genMap)
const TOWER = { x: -54, z: -150 },
  FUEL = { x: -78, z: 12 };
// → spec.md §3.2 Escenarios
// la carretera principal: sin fin, de norte a sur (en el Pacífico, de la playa a la ciudad de la base
// enemiga); pasa junto a las ciudades de las dos bases (en zA y zB, a xA y xB), no por ellas, y entre una y
// otra cruza el frente con tres ondas que genera el mapa de cada partida, que se apagan cerca de esas dos
// ciudades. Sin reflejar (roadU, como los pueblos y el despliegue) y en el mundo (roadX)
const ROAD = { zA: 1860, zB: -1900, xA: 0, xB: 0, a1: 0, p1: 300, f1: 0, a2: 0, p2: 110, f2: 0, a3: 0, p3: 600, f3: 0 };
const ease01 = t => ((t = Math.min(1, Math.max(0, t))), t * t * (3 - 2 * t));
function roadU(z) {
  const R = ROAD,
    d = Math.min(Math.abs(z - R.zA), Math.abs(z - R.zB)),
    x0 = R.xB + (R.xA - R.xB) * ease01((z - R.zB) / (R.zA - R.zB));
  return (
    x0 +
    ease01(d / 300) * (R.a1 * Math.sin(z / R.p1 + R.f1) + R.a2 * Math.sin(z / R.p2 + R.f2)) +
    ease01(d / 900) * R.a3 * Math.sin(z / R.p3 + R.f3)
  );
}
const roadX = z => MX * roadU(z),
  roadSlope = z => (roadX(z + 1) - roadX(z - 1)) / 2, // (dx/dz en el mundo)
  // m de (x, z), en el mundo, al centro de la carretera
  roadDist = (x, z) =>
    z < ROAD_START - 4 || z > ROAD_END + 4 ? Infinity : Math.abs(x - roadX(z)) / Math.hypot(1, roadSlope(z));
// el río de la selva: su curso lo genera el mapa de cada partida (genMap)
const RIVER = { z0: 600, a1: 45, p1: 130, f1: 0, a2: 18, p2: 47, f2: 0 };
const riverZ = x =>
  RIVER.z0 + RIVER.a1 * Math.sin(x / RIVER.p1 + RIVER.f1) + RIVER.a2 * Math.sin(x / RIVER.p2 + RIVER.f2);
// → spec.md §3.2 Escenarios
// Isla del Pacífico: superelipse algo irregular; la costa sur, casi recta, es la playa del desembarco.
// m > 0 la agranda (m metros más de tierra), m < 0 la encoge.
// (h: la forma de la costa, [amplitud y fase de 5 y de 11 ondas]; la genera el mapa de cada partida)
const ISLAND = { x: 0, z: -560, rx: 1180, rz: 2080, h: [0.02, 0, 0.01, 2] };
function onIsland(x, z, m = 0) {
  const dx = x - ISLAND.x,
    dz = z - ISLAND.z,
    a = Math.atan2(dz, dx),
    [a5, f5, a11, f11] = ISLAND.h,
    k = 1 + a5 * Math.sin(5 * a + f5) + a11 * Math.sin(11 * a + f11) - (dz > 0 ? 0.025 * Math.sin(3 * a) : 0);
  const rx = ISLAND.rx * k + m,
    rz = ISLAND.rz * k + m;
  return rx > 0 && rz > 0 && Math.abs(dx / rx) ** 3 + Math.abs(dz / rz) ** 3 < 1;
}
// cuánto se mete (x, z) en la isla, en metros aproximados (negativo: en el mar); para aplanar la costa
function islandDepth(x, z) {
  const dx = x - ISLAND.x,
    dz = z - ISLAND.z,
    a = Math.atan2(dz, dx),
    [a5, f5, a11, f11] = ISLAND.h,
    k = 1 + a5 * Math.sin(5 * a + f5) + a11 * Math.sin(11 * a + f11) - (dz > 0 ? 0.025 * Math.sin(3 * a) : 0),
    q = Math.cbrt(Math.abs(dx / (ISLAND.rx * k)) ** 3 + Math.abs(dz / (ISLAND.rz * k)) ** 3);
  return (1 - q) * Math.min(ISLAND.rx, ISLAND.rz) * k;
}
// contorno de la isla (puntos [x, z]) para dibujarla: m como en onIsland
function islandOutline(m = 0, n = 240) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let lo = 0,
      hi = 2600;
    for (let k = 0; k < 18; k++) {
      const r = (lo + hi) / 2;
      if (onIsland(ISLAND.x + Math.cos(a) * r, ISLAND.z + Math.sin(a) * r, m)) lo = r;
      else hi = r;
    }
    pts.push([ISLAND.x + Math.cos(a) * lo, ISLAND.z + Math.sin(a) * lo]);
  }
  return pts;
}
// dibuja la isla en un mapa 2D (playa y tierra); px, pz pasan de metros a píxeles
let islandPts = null;
function drawIsland(g, px, pz, sc) {
  islandPts ??= [islandOutline(0, 160), islandOutline(-34, 160)];
  [sc.sand, sc.mmLand].forEach((col, i) => {
    g.fillStyle = col;
    g.beginPath();
    islandPts[i].forEach(([x, z], j) => g[j ? 'lineTo' : 'moveTo'](px(x), pz(z)));
    g.closePath();
    g.fill();
  });
}
// la costa sur (la playa) a la altura de x: el punto de tierra más al sur
function coastZ(x) {
  let z = ISLAND.z;
  while (z < ISLAND.z + ISLAND.rz * 1.2 && onIsland(x, z + 2)) z += 2;
  return z;
}
const waterAt = (sc, x, z, m = 0) =>
  (sc.island && !onIsland(x, z, -m)) ||
  (sc.river && Math.abs(z - riverZ(x)) < 15 + m) ||
  (sc.lakes ?? []).some(([lx, lz, rx, rz]) => ((x - lx) / (rx + m)) ** 2 + ((z - lz) / (rz + m)) ** 2 < 1);
const inRect = (t, x, z, m) => Math.abs(x - t.x) < t.hw + m && Math.abs(z - t.z) < t.hd + m;
const inFront = (x, z) => Math.abs(x) < WORLD / 2 && Math.abs(z) < WORLD / 2;
// ¿(tx, z) (sin reflejar) está en un pueblo, del frente o de fuera?
function inTown(tx, z, m = 0) {
  if (TOWNS.some(t => inRect(t, tx, z, m))) return true;
  if (inFront(tx, z)) return false;
  const t = outerTown(Math.floor(tx / CITY_G), Math.floor(z / CITY_G));
  return !!t && inRect(t, tx, z, m);
}
// → spec.md §3.7 Mundo sin límites
// las ciudades de fuera del frente: como mucho una por cuadro de CITY_G m (i, j: el cuadro; el frente son los
// de −2 a 1), siempre la misma (sale de la semilla del mapa); null si no hay. Sin reflejar, como TOWNS
const CITY_G = 1200,
  outerCache = new Map();
let mapSeed = 7,
  mapSc = null; // el mapa hecho (genMap)
function outerTown(i, j) {
  if (mapSc.island || (i >= -2 && i < 2 && j >= -2 && j < 2)) return null;
  const key = `${i},${j}`;
  if (outerCache.has(key)) return outerCache.get(key);
  const R = mulberry32(mapSeed ^ 0x3c17 ^ Math.imul(i, 0x1b873593) ^ Math.imul(j, 0x2545f491)),
    rr = (a, b) => a + R() * (b - a);
  R();
  let t = null;
  const has = R() < 0.88,
    big = R() < 0.3;
  for (let n = 0; has && !t && n < 12; n++) {
    const hw = big ? rr(70, 105) : rr(38, 62),
      hd = big ? rr(80, 120) : rr(38, 66),
      x = (i + 0.5) * CITY_G + rr(-300, 300),
      z = (j + 0.5) * CITY_G + rr(-300, 300);
    if (townOk(mapSc, x, z, hw, hd)) t = { x, z, hw, hd, big };
  }
  outerCache.set(key, t);
  return t;
}
// ¿cabe un pueblo ahí, lejos de la carretera principal y del agua?
function townOk(sc, x, z, hw, hd) {
  for (let k = -4; k <= 4; k++) if (Math.abs(x - roadU(z + (k * hd) / 4)) < hw + 16) return false;
  // (el río, medido en los dos bordes y el centro del pueblo: entre ellos se curva)
  if (sc.river && [-hw, 0, hw].some(d => Math.abs(z - riverZ((x + d) * sc.mx)) < hd + 40)) return false;
  if (sc.island && [-1, 1].some(a => [-1, 1].some(b => !onIsland((x + a * hw) * sc.mx, z + b * hd, -40)))) return false;
  return !(sc.lakes && waterAt({ lakes: sc.lakes }, x * sc.mx, z, Math.max(hw, hd) + 40));
}
// → spec.md §4.6 Blindados: M1A1 Abrams y M2 Bradley
// Parque de blindados: donde salen, se rearman y vuelven los blindados. En tierra, junto a la puerta norte
// de la base (dentro de su zona segura); en el Pacífico, una cabeza de playa en la costa sur de la isla,
// al oeste de las defensas de la playa (DEPOT_CLEAR m a su alrededor quedan libres de enemigos).
// → spec.md §3.2 Escenarios
// El marco del mapa, lo primero (de él salen las bases, sus pistas y el despliegue): en tierra, la base cae
// en cualquier punto del borde sur (a ±1300 m del centro) y el mapa sale reflejado de este a oeste (mx = -1)
// la mitad de las veces. El Pacífico conserva el portaaviones en su sitio (frente a la playa del
// desembarco) y sin reflejar. La enemiga, al norte y a un lado (al menos 900 m), con la puerta a cualquier
// rumbo menos el sur: nunca enfrentadas
function mapFrame(sc, seed) {
  const R = mulberry32(seed ^ 0x6a09e667),
    rr = (a, b) => a + R() * (b - a);
  if (sc.carrier) BASE0.x = 36;
  else {
    BASE0.x = Math.round(rr(-1300, 1300));
    sc.mx = R() < 0.5 ? 1 : -1;
  }
  EBASE0.q = [0, 1, 3][(R() * 3) | 0];
  for (;;) {
    const x = rr(-1, 1) * (sc.island ? 550 : 1600),
      d = rr(...BASE_DIST),
      dx = x - BASE0.x;
    if (!sc.island && (Math.abs(dx) < 900 || Math.abs(dx) > 1900)) continue;
    const z = BASE0.z - Math.sqrt(d * d - dx * dx);
    if (z < (sc.island ? -1950 : -2050)) continue;
    Object.assign(EBASE0, { x: Math.round(x), z: Math.round(z) });
    return;
  }
}
// → spec.md §3.2 Escenarios
// El mapa de cada partida: sale de su semilla (en el menú, siempre la misma) y nunca es igual. Cambia
// (además del marco, mapFrame) el relieve, el curso del río (selva), la forma de la isla (Pacífico), los
// lagos helados (Ártico), las curvas de la carretera, dónde están la torre, los depósitos y los pueblos,
// y cuántos pueblos hay; los árboles, las rocas y los bosques también se reparten con ella (terrain.js).
function genMap(sc, seed) {
  mapFrame(sc, seed);
  mapSeed = seed;
  mapSc = sc;
  outerCache.clear();
  TOWNS = [];
  if (sc.lakes) sc.lakes = [];
  const R = mulberry32(seed ^ 0x2f6b1c3d),
    rr = (a, b) => a + R() * (b - a);
  Object.assign(ISLAND, {
    rx: rr(1120, 1200),
    rz: rr(2060, 2100),
    h: [rr(0.01, 0.03), rr(0, 6.28), rr(0.005, 0.015), rr(0, 6.28)],
  });
  // la ciudad de cada base, a un lado de ella (a 380–500 m: base.city), y la carretera, que pasa por el otro
  // lado de la ciudad. Se prueban sitios y curvas hasta que la carretera no roza las bases ni las ciudades,
  // no se tuerce demasiado y cruza el río una sola vez
  const cityOf = (b, q) => {
    const side = R() < 0.5 ? -1 : 1,
      hw = rr(66, 95),
      hd = rr(76, 110),
      [dx, dz] = quarter(q, side * rr(390, 500), -rr(30, 200));
    return { x: b.x + dx, z: b.z + dz, hw, hd, big: true };
  };
  for (let tries = 0; ; tries++) {
    const k = Math.max(0.15, 1 - tries / 250), // (si no hay manera, curvas cada vez más suaves)
      own = sc.island ? null : cityOf(BASE0, 0),
      foe = cityOf(EBASE0, EBASE0.q),
      pass = (c, b) => c.x + (Math.abs(c.x - b.x) > 200 ? Math.sign(c.x - b.x) : R() < 0.5 ? -1 : 1) * (c.hw + 22);
    Object.assign(RIVER, { z0: rr(300, 900), a1: k * rr(25, 60), p1: rr(100, 170), f1: rr(0, 6.28) });
    Object.assign(RIVER, { a2: k * rr(8, 24), p2: rr(38, 60), f2: rr(0, 6.28) });
    Object.assign(ROAD, {
      zA: own ? own.z : coastZ(BASE0.x) - 60,
      xA: own ? pass(own, BASE0) : BASE0.x,
      zB: foe.z,
      xB: pass(foe, EBASE0),
      a1: k * rr(30, 90),
      p1: rr(260, 420),
      f1: rr(0, 6.28),
      a2: k * rr(6, 18),
      p2: rr(90, 150),
      f2: rr(0, 6.28),
      a3: k * (sc.island ? rr(60, 200) : rr(150, 420)),
      p3: rr(520, 900),
      f3: rr(0, 6.28),
    });
    if (tries < 1500 && !frameOk(sc, own, foe)) continue;
    BASE0.city = own;
    EBASE0.city = foe;
    TOWNS.push(...[own, foe].filter(Boolean));
    break;
  }
  const offRoad = (x, z, hd, m) => [-1, -0.5, 0, 0.5, 1].every(k => Math.abs(x - roadU(z + k * hd)) > m);
  // (el relieve, sin límites, lo genera terrain.js con la misma semilla)
  // lagos helados (Ártico): de 8 a 11, lejos de la base, de la carretera y entre sí
  if (sc.lakes) {
    const nl = 8 + ((R() * 4) | 0);
    for (let tries = 0; sc.lakes.length < nl && tries < 600; tries++) {
      const rx = rr(60, 105),
        rz = rr(45, 90),
        x = rr(-FRONT_X + 120, FRONT_X - 120),
        z = rr(FRONT_N, ENEMY_MAX_Z + 200);
      if (!offRoad(x * sc.mx, z, rz, rx + 40) || nearBases(x * sc.mx, z, 520)) continue;
      if (TOWNS.some(t => inRect(t, x * sc.mx, z, Math.max(rx, rz) + 40))) continue;
      if (
        sc.lakes.some(([lx, lz, lrx, lrz]) => Math.hypot(lx - x, lz - z) < Math.max(lrx, lrz) + Math.max(rx, rz) + 120)
      )
        continue;
      sc.lakes.push([x, z, rx, rz]);
    }
  }
  // la torre y los depósitos: cada uno en su sitio del frente, lejos de la carretera, del agua y entre sí
  const spot = (r, o) => {
    for (let i = 0; i < 400; i++) {
      const x = rr(-FRONT_X + 220, FRONT_X - 220),
        z = rr(FRONT_N, ENEMY_MAX_Z - 150);
      if (nearBases(x, z, 520) || inTown(x, z, r + 20)) continue;
      if (Math.abs(x - roadU(z)) < 50 + r || waterAt(sc, x * sc.mx, z, r + 25)) continue;
      if (o && Math.hypot(x - o.x, z - o.z) < 150) continue;
      return { x, z };
    }
    return { x: roadU(0) - 120, z: o ? 60 : -150 };
  };
  Object.assign(TOWER, spot(6));
  Object.assign(FUEL, spot(16, TOWER));
  // y las demás ciudades y pueblos del frente: de 10 a 14 (en la isla, de 5 a 8), uno de cada cuatro
  // grande; lejos de las bases, de la carretera, del agua y entre sí
  const n = TOWNS.length + (sc.island ? 5 + ((R() * 4) | 0) : 10 + ((R() * 5) | 0));
  for (let tries = 0; TOWNS.length < n && tries < 2500; tries++) {
    const big = TOWNS.length % 4 === 2,
      hw = big ? rr(60, 90) : rr(34, 56),
      hd = big ? rr(70, 110) : rr(34, 60),
      x = rr(-FRONT_X, FRONT_X),
      z = rr(FRONT_N, sc.island ? 1150 : 2150),
      ok =
        !nearBases(x, z, 560) &&
        townOk(sc, x, z, hw, hd) &&
        Math.hypot(x - TOWER.x, z - TOWER.z) > hw + hd + 20 && // torre y depósitos
        !(Math.abs(x - FUEL.x) < hw + 22 && Math.abs(z - FUEL.z) < hd + 8) &&
        TOWNS.every(t => Math.abs(t.x - x) > t.hw + hw + 160 || Math.abs(t.z - z) > t.hd + hd + 160);
    if (ok) TOWNS.push({ x, z, hw, hd, big });
  }
}
// ¿valen las ciudades de las bases, la carretera y el río que ha sacado genMap?
function frameOk(sc, own, foe) {
  for (const c of [own, foe])
    if (c && (!townOk(sc, c.x, c.z, c.hw, c.hd) || Math.abs(c.x) + c.hw > 2350 || Math.abs(c.z) + c.hd > 2350))
      return false;
  if (own && nearBases(foe.x, foe.z, 300)) return false;
  // (primero a saltos: descarta casi todas enseguida)
  for (const step of [140, 20])
    for (let z = -2500; z <= 2500; z += step) {
      const x = roadU(z);
      if (Math.abs(roadU(z + 1) - x) > 1.5) return false;
      if (z < ROAD.zA + 1 && z > ROAD.zB - 1 && Math.abs(x) > 2250) return false;
      if (own && Math.hypot(x - BASE0.x, z - BASE0.z) < 250) return false;
      if (Math.hypot(x - EBASE0.x, z - EBASE0.z) < 270) return false;
      if (sc.island && z > ROAD.zB && z < ROAD.zA && !onIsland(x * sc.mx, z, -30)) return false;
    }
  // el río, una sola vez y sin ir a lo largo de él
  if (sc.river)
    for (let z = RIVER.z0 - 260; z < RIVER.z0 + 260; z += 4) {
      const g = z => z - riverZ(roadU(z) * sc.mx);
      if (g(z + 4) - g(z) < 1.2) return false;
    }
  return true;
}
genMap(SC, MISSION ? MAP_SEED : 7);
// → spec.md §3.6 Base enemiga
// La base enemiga es la misma que la propia girada EBASE0.q cuartos de vuelta: la puerta, la pista y el
// parque de blindados giran con ella. Todo en coordenadas de mundo, siempre en tierra (en el Pacífico, al
// norte de la isla). q, a: su giro en el mundo (cuartos y rad; a es también el rumbo al que mira la puerta);
// hx, hz: los semilados de su recinto y de su pista
const turnOf = (sc, q) => (sc.mx === 1 ? q : (4 - q) % 4);
const ebAt = (dx, dz) => {
  const [x, z] = quarter(EBASE0.q, dx, dz); // (dx, dz: en la base propia, sin reflejar)
  return { x: (EBASE0.x + x) * MX, z: EBASE0.z + z };
};
const EB_ODD = EBASE0.q % 2;
const EBASE = {
    x: EBASE0.x * MX,
    z: EBASE0.z,
    q: turnOf(SC, EBASE0.q),
    a: (turnOf(SC, EBASE0.q) * Math.PI) / 2,
    hx: EB_ODD ? 40 : 46,
    hz: EB_ODD ? 46 : 40,
  },
  ERW = { ...ebAt(100, -10), len: 360, w: 14, y: 0, hx: EB_ODD ? 180 : 7, hz: EB_ODD ? 7 : 180 },
  EDEPOT = ebAt(-34, -72);
// los extremos de la carretera en el frente (fuera de él sigue, casilla a casilla: terrain.js; en el
// Pacífico, de la ciudad de la base enemiga a la playa) y el puente sobre el río (selva): donde lo cruza
const ROAD_END = SC.island ? coastZ(BASE0.x) - 40 : Infinity;
const ROAD_START = SC.island ? ROAD.zB : -Infinity;
const ROAD_Z = [Math.max(ROAD_START, -WORLD / 2), Math.min(ROAD_END, WORLD / 2)];
const BRIDGE = { x: 0, z: 0, yaw: 0 };
if (SC.river) {
  let lo = RIVER.z0 - 160,
    hi = RIVER.z0 + 160;
  for (let i = 0; i < 40; i++) {
    const z = (lo + hi) / 2;
    if (z > riverZ(roadX(z))) hi = z;
    else lo = z;
  }
  Object.assign(BRIDGE, { x: roadX(lo), z: lo, yaw: Math.atan(roadSlope(lo)) });
}
const DEPOT_CLEAR = 170;
function depotOf(sc) {
  if (!sc.island) return { x: (BASE0.x - 34) * sc.mx, z: BASE0.z - 72 };
  const x = -640;
  return { x, z: coastZ(x) - 28 };
}
const DEPOT = depotOf(SC);
// qué pone en el mapa cada grupo y cuántas unidades de cada tipo trae
const GROUP_INFO = {
  reinf: 'Refuerzos',
  extra: 'Objetivo opcional',
  tanksN: 'Blindados',
  tanksW: 'Blindados',
  convoy: 'Convoy',
  road: 'Camiones',
  aa: 'Antiaéreo',
  squads: 'Infantería',
  compoundA: 'Complejo',
  compoundB: 'Complejo',
  hq: 'Puesto de mando',
  fortress: 'Base enemiga',
  contra: 'Contraataque',
  beach: 'Defensas de la playa',
  refinery: 'Refinería',
  radar: 'Radar',
  sam: 'Lanzaderas SAM',
  helis: 'Helicópteros',
  escort: 'Escolta',
  fighters: 'Cazas',
};
const SINGULAR = {
  'su-27': 'Su-27',
  'su-30': 'Su-30',
  'su-35': 'Su-35',
  sam: 'Lanzadera SAM',
  helicóptero: 'Helicóptero',
  tanque: 'Tanque',
  camión: 'Camión',
  antiaéreo: 'Antiaéreo',
  soldado: 'Soldado',
  refinería: 'Refinería',
  radar: 'Radar',
};
// Devuelve una lista de entradas {grp, site, type, kind, n, x, z, rot, speed} en coordenadas sin reflejar
// (MX se aplica al crearlas) y la lista de sitios {grp, x, z} para rotular el mapa.
function layoutMission(m, seed) {
  const R = mulberry32(seed),
    sc = SCENARIOS[m.scenario],
    mx = sc.mx,
    dep = depotOf(sc);
  const groups = m.groups,
    out = [],
    sites = [];
  const rr = (a, b) => a + R() * (b - a);
  const free = (x, z, r, sep, zone) => {
    if (Math.abs(x) > FRONT_X - 110 || z < FRONT_N || z > ENEMY_MAX_Z) return false;
    if (Math.hypot(x - EBASE0.x, z - EBASE0.z) < EBASE_CLEAR + r) return false;
    // en el corredor entre las dos bases
    const vx = EBASE0.x - BASE0.x,
      vz = EBASE0.z - BASE0.z,
      f = Math.min(1, Math.max(0, ((x - BASE0.x) * vx + (z - BASE0.z) * vz) / (vx * vx + vz * vz)));
    if (Math.hypot(x - BASE0.x - vx * f, z - BASE0.z - vz * f) > FRONT_W) return false;
    if (zone && (x < zone[0] || x > zone[1] || z < zone[2] || z > zone[3])) return false;
    if (inTown(x, z, r) || Math.abs(x - roadU(z)) < 14 + r) return false; // pueblos y carretera
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < 8 + r || (Math.abs(x - FUEL.x) < 22 && Math.abs(z - FUEL.z) < 6 + r))
      return false; // torre y depósitos
    if (waterAt(sc, x * mx, z, r)) return false;
    if (sc.island && Math.hypot(x - dep.x, z - dep.z) < DEPOT_CLEAR + r) return false; // la cabeza de playa de los blindados
    return !sep || sites.every(s => Math.hypot(s.x - x, s.z - z) > s.r + sep);
  };
  // busca un sitio libre; si el frente está muy lleno, relaja la separación.
  // zone: [x0, x1, z0, z1], la zona donde tiene que caer (opcional)
  const site = (grp, r, sep, zone) => {
    for (const k of [1, 0.6, 0.3, 0])
      for (let i = 0; i < 600; i++) {
        const x = zone ? rr(zone[0], zone[1]) : rr(-FRONT_X + 110, FRONT_X - 110),
          z = zone ? rr(zone[2], zone[3]) : rr(FRONT_N, ENEMY_MAX_Z);
        if (free(x, z, r, sep * k, zone)) {
          const s = { grp, x, z, r: sep, i: sites.length };
          sites.push(s);
          return s;
        }
      }
    const s = { grp, x: (BASE0.x + EBASE0.x) / 2 + rr(-300, 300), z: rr(-300, 300), r: sep, i: sites.length };
    sites.push(s);
    return s;
  };
  const add = (s, type, kind, dx, dz, extra = {}) =>
    out.push({ grp: s.grp, site: s.i, type, kind, n: 1, x: s.x + dx, z: s.z + dz, rot: 0, ...extra });
  const rot2 = (h, dx, dz) => [dx * Math.cos(h) + dz * Math.sin(h), -dx * Math.sin(h) + dz * Math.cos(h)];
  for (const grp of groups) {
    if (grp === 'tanksN' || grp === 'tanksW') {
      const s = site(grp, 22, 150), // (22: la cuña llega a 18,4 m del centro)
        h = rr(0, 6.28);
      const form =
        grp === 'tanksN'
          ? [
              [0, 0],
              [-14, 12],
              [14, 12],
            ]
          : [
              [-7, 0],
              [7, 6],
            ];
      for (const [fx, fz] of form) {
        const [dx, dz] = rot2(h, fx, fz);
        add(s, 'tank', 'tanque', dx, dz, { rot: h + (R() - 0.5) * 0.6 });
      }
    } else if (grp === 'convoy') {
      // recorre una ruta recta de ida y vuelta por terreno libre (sin agua, pueblos ni carretera)
      const s = site(grp, 34, 150); // (34: el antiaéreo de escolta va 30 m por delante)
      let h = rr(0, 6.28),
        len = 0;
      for (const L of [380, 260, 160])
        for (let tries = 0; tries < 16 && !len; tries++, h = rr(0, 6.28)) {
          const ux = -Math.sin(h),
            uz = -Math.cos(h);
          let ok = true;
          for (let k = 0; k <= 8 && ok; k++) {
            const f = (k / 8 - 0.5) * L;
            ok = free(s.x + ux * f, s.z + uz * f, 6, 0);
          }
          if (ok) len = L;
        }
      const ux = -Math.sin(h),
        uz = -Math.cos(h);
      for (let i = -1; i <= 1; i++) {
        const [dx, dz] = rot2(h, 0, i * 16);
        const route = len ? [s.x - (ux * len) / 2, s.z - (uz * len) / 2, ux, uz, len] : null;
        add(s, 'truck', 'camión', dx, dz, { rot: h, route, ro: -i * 16 });
      }
      // antiaéreo de escolta, en cabeza (tactics.js)
      const [ex, ez] = rot2(h, 0, -30);
      add(s, 'aa', 'antiaéreo', ex, ez, {
        rot: h,
        route: len ? [s.x - (ux * len) / 2, s.z - (uz * len) / 2, ux, uz, len] : null,
        ro: 30,
      });
    } else if (grp === 'sam') {
      for (let i = 0; i < 2; i++) {
        const s = site(grp, 10, 160);
        add(s, 'sam', 'sam', 0, 0, { rot: rr(0, 6.28) });
      }
    } else if (grp === 'helis') {
      for (let i = 0; i < 2; i++) {
        const s = site(grp, 10, 170);
        add(s, 'heli', 'helicóptero', 0, 0, { rot: rr(0, 6.28) });
      }
    } else if (grp === 'road') {
      // circulan por la carretera, en los dos sentidos
      for (let i = 0; i < 3; i++) {
        const north = i !== 1,
          z = rr(FRONT_N, ENEMY_MAX_Z - 40);
        const s = { grp, x: roadU(z) + (north ? -2 : 2), z, r: 0, i: sites.length },
          a = Math.atan((roadU(z + 1) - roadU(z - 1)) / 2);
        sites.push(s);
        add(s, 'truck', 'camión', 0, 0, { rot: north ? a : a + Math.PI, speed: north ? -9 : 9 });
      }
    } else if (grp === 'aa') {
      // tres baterías, cada una por su lado
      for (let i = 0; i < 3; i++) {
        const s = site(grp, 8, 110);
        add(s, 'aa', 'antiaéreo', 0, 0, { rot: rr(0, 6.28) });
      }
    } else if (grp === 'squads') {
      for (let i = 0; i < 4; i++) {
        const s = site(grp, 8, 90);
        add(s, 'squad', 'soldado', 0, 0, { n: 3 + ((R() * 3) | 0) });
      }
    } else if (grp === 'compoundA' || grp === 'compoundB') {
      // complejo con rehenes, a menos de 1 km de la base enemiga y lejos de la propia, con su antiaéreo y un tanque de guardia
      const s = site(grp, 40, 260, [EBASE0.x - 1000, EBASE0.x + 1000, EBASE0.z - 1000, EBASE0.z + 1000]);
      add(s, 'barracks', 'edificio', 0, 0);
      add(s, 'hostages', 'rehén', 15, 27, { n: 4 });
      add(s, 'squad', 'soldado', 26, 9, { n: 4 });
      add(s, 'aa', 'antiaéreo', -24, -18, { rot: rr(0, 6.28) });
      add(s, 'tank', 'tanque', -20, 20, { rot: rr(0, 6.28) });
    } else if (grp === 'fortress') {
      // la base enemiga que toman las tropas (§3.6): el puesto de mando dentro del recinto (donde la propia
      // tiene su Apache aparcado), las mismas defensas que la propia en los mismos sitios, girados (dos SAM y
      // cuatro antiaéreos), dos tanques en el parque de blindados y tres escuadras dentro
      const s = { grp, x: EBASE0.x, z: EBASE0.z, r: 230, i: sites.length };
      sites.push(s);
      // (dx, dz: en la base propia; at, lo que se refleja con el mapa; in, dentro del recinto, que no)
      const q = EBASE0.q,
        rot = (q * Math.PI) / 2, // de cara a donde mira la puerta
        at = (dx, dz) => quarter(q, dx, dz),
        inn = (dx, dz) => {
          const [x, z] = quarter(turnOf(sc, q), dx, dz);
          return [x * mx, z];
        };
      add(s, 'barracks', 'edificio', ...inn(-24, 14));
      for (const [dx, dz] of [
        [-72, -70],
        [150, -150],
      ])
        add(s, 'sam', 'sam', ...at(dx, dz), { rot: rot + rr(-0.5, 0.5) });
      for (const [dx, dz] of [
        [28, -64],
        [-66, 52],
        [70, -120],
        [132, 110],
      ])
        add(s, 'aa', 'antiaéreo', ...at(dx, dz), { rot: rr(0, 6.28) });
      for (const k of [16, 23]) add(s, 'tank', 'tanque', ...inn(-34 * mx + k, -76), { rot });
      for (const [dx, dz] of [
        [12, -28],
        [-12, -26],
        [2, 20],
      ])
        add(s, 'squad', 'soldado', ...inn(dx, dz), { n: 4 });
    } else if (grp === 'beach') {
      // defensas de la playa del desembarco (Pacífico): blindados, un antiaéreo e infantería atrincherada
      // entre la costa y unos 200 m tierra adentro, frente a las lanchas
      const zone = [-330, 400, ENEMY_MAX_Z - 180, ENEMY_MAX_Z];
      const s1 = site(grp, 14, 110, zone),
        h = rr(-0.4, 0.4) + Math.PI; // de cara al mar (sur)
      for (const fx of [-8, 8]) {
        const [dx, dz] = rot2(h, fx, 0);
        add(s1, 'tank', 'tanque', dx, dz, { rot: h });
      }
      const s2 = site(grp, 16, 110, zone); // (16: con su escuadra, a 14,4 m)
      add(s2, 'aa', 'antiaéreo', 0, 0, { rot: rr(0, 6.28) });
      add(s2, 'squad', 'soldado', 12, -8, { n: 3 });
      for (let i = 0; i < 2; i++) {
        const s = site(grp, 8, 90, zone);
        add(s, 'squad', 'soldado', 0, 0, { n: 4 });
      }
    } else if (grp === 'hq') {
      // en el Pacífico, el puesto de mando que toman las tropas: tierra adentro, a tiro de su avance
      // (en tierra, también a tiro del avance de las tropas, que salen de junto a la base)
      const s = site(grp, 26, 150, [
        ...(sc.island ? [-300, 360] : [BASE0.x * 0.75 + EBASE0.x * 0.25 - 650, BASE0.x * 0.75 + EBASE0.x * 0.25 + 650]),
        ENEMY_MAX_Z - 700,
        ENEMY_MAX_Z - 280,
      ]);
      add(s, 'barracks', 'edificio', 0, 0);
      add(s, 'squad', 'soldado', -14, 16, { n: 3 });
    } else if (grp === 'refinery') {
      const s = site(grp, 30, 170);
      add(s, 'refinery', 'refinería', 0, 0, { n: 4 });
    } else if (grp === 'escort') {
      // escolta del objetivo del ATAQUE: 2 tanques, un antiaéreo y una escuadra, a 70-110 m de él
      const t = sites.find(s => s.grp === 'refinery' || s.grp === 'hq' || s.grp === 'convoy');
      let s = null;
      for (let i = 0; t && i < 60 && !s; i++) {
        const a = rr(0, 6.28),
          d = rr(70, 110),
          x = t.x + Math.sin(a) * d,
          z = t.z + Math.cos(a) * d;
        if (free(x, z, 26, 0) && sites.every(o => o === t || Math.hypot(o.x - x, o.z - z) > 60)) {
          s = { grp, x, z, r: 60, i: sites.length };
          sites.push(s);
        }
      }
      s ??= site(grp, 26, 120);
      const h = rr(0, 6.28);
      for (const [fx, fz] of [
        [-9, 0],
        [9, 4],
      ]) {
        const [dx, dz] = rot2(h, fx, fz);
        add(s, 'tank', 'tanque', dx, dz, { rot: h });
      }
      add(s, 'aa', 'antiaéreo', -14, -16, { rot: rr(0, 6.28) });
      add(s, 'squad', 'soldado', 14, -12, { n: 4 });
    } else if (grp === 'radar') {
      const s = site(grp, 38, 160); // (38: con su antiaéreo, a 36 m del centro)
      add(s, 'radar', 'radar', 0, 0);
      add(s, 'aa', 'antiaéreo', 23, -27, { rot: rr(0, 6.28) });
    }
  }
  return { entries: out, sites };
}
// en el menú principal (sin misión) se ve una ofensiva completa en el desierto, siempre la misma
const LAYOUT = layoutMission(MISSION ?? { scenario: 'desierto', groups: ALL_GROUPS }, MISSION ? LAYOUT_SEED : 7);
// (árboles, rocas, bosques y casas: con la semilla del mapa de la partida; en el menú, siempre 7)
let seed = MISSION ? (Math.abs(MAP_SEED) % 2147483646) + 1 : 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
