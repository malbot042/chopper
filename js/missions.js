// APACHE · A-10 — Escenarios, misiones y despliegue de objetivos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ESCENARIOS Y MISIONES (datos)
// → requirements.md §3.1 Coordenadas y tamaños · §3.2 Escenarios · §9.1 Misiones aleatorias · §9.2 Tipos de misión · §10 Entrenamiento y vuelo libre
// El mapa mide WORLD × WORLD m, con el origen en el centro: es el espacio aéreo y el terreno, amplio
// para el combate aéreo. El frente terrestre (donde se despliega todo lo que hay en tierra) ocupa el
// cuadrado central de 2·HALF m de lado. La base propia está al sur del frente, cerca de su borde; el
// enemigo se despliega al norte de ENEMY_MAX_Z, a más de medio kilómetro de ella.
const WORLD = 4000,
  HALF = 1200;
const BASE0 = { x: 36, z: 920 }; // base propia al sur, lejos del frente (en tierra, x la sortea mapFrame)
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
  // → requirements.md §9.2 Tipos de misión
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
// → requirements.md §9.1 Misiones aleatorias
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
// → requirements.md §4.7 Blindados: M1A1 Abrams y M2 Bradley
// el vehículo del jugador: las tres aeronaves y los dos blindados (GROUND_TYPES), que van por tierra
const GROUND_TYPES = ['m1a1', 'm2'];
// → requirements.md §8.3 Flota y relevo de aeronave (tecla T)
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
// → requirements.md §8.6 Modo Mando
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
  !!m && m.objectives.some(o => o.primary && o.kinds.includes(kind) && (!o.grps || o.grps.includes(grp)));
// → requirements.md §3.4 Portaaviones (Pacífico)
// Portaaviones (escenario con carrier): centro, eslora y manga de la cubierta y su altura sobre el mar.
// La pista es la cubierta (a lo largo, por babor) y el helipuerto (BASE) está a popa, por estribor.
const CARRIER = { x: BASE0.x, z: BASE0.z, len: 300, beam: 44, deck: 9 };
const BASE = SC.carrier ? { x: CARRIER.x + 12, z: CARRIER.z + 100 } : { x: BASE0.x * MX, z: BASE0.z };
const BASE_Y = SC.carrier ? CARRIER.deck : 0; // altura del suelo de la base (la cubierta)
const RW = SC.carrier
  ? { x: CARRIER.x - 6, z: CARRIER.z, len: CARRIER.len - 10, w: 14, y: CARRIER.deck } // la cubierta
  : { x: BASE.x + MX * 100, z: BASE.z - 10, len: 360, w: 14, y: 0 }; // pista del A-10

// ---- Despliegue enemigo aleatorio ----
// → requirements.md §9.3 Despliegue enemigo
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
// → requirements.md §3.2 Escenarios
// el relieve: lomas y montículos {x, z, r, h} (coordenadas de mundo) que genera el mapa de cada partida
// (genMap). terrain.js los suma, los aplana donde hace falta (base, carreteras, pueblos, agua, complejos
// enemigos…) y da la altura del suelo en cada punto (terrainH)
const HILLS = [];
// la torre alta y los depósitos de combustible (el centro de la fila de cuatro): sin reflejar, como los
// pueblos; los coloca el mapa de cada partida (genMap)
const TOWER = { x: -54, z: -150 },
  FUEL = { x: -78, z: 12 };
// → requirements.md §3.2 Escenarios
// la carretera: de norte a sur hasta la base (en el Pacífico, hasta la playa), con dos ondas que genera el
// mapa de cada partida; sin reflejar (roadU, como los pueblos y el despliegue) y en el mundo (roadX). Se
// endereza poco a poco (250 m) antes de zA: llega recta a la puerta de la base o a la playa
const ROAD = { zA: 800, a1: 0, p1: 300, f1: 0, a2: 0, p2: 110, f2: 0 };
function roadU(z) {
  const t = Math.min(1, Math.max(0, (ROAD.zA - z) / 250)),
    f = t * t * (3 - 2 * t);
  return BASE0.x + f * (ROAD.a1 * Math.sin(z / ROAD.p1 + ROAD.f1) + ROAD.a2 * Math.sin(z / ROAD.p2 + ROAD.f2));
}
const roadX = z => MX * roadU(z),
  roadSlope = z => (roadX(z + 1) - roadX(z - 1)) / 2; // (dx/dz en el mundo)
// el río de la selva: su curso lo genera el mapa de cada partida (genMap)
const RIVER = { z0: 320, a1: 45, p1: 130, f1: 0, a2: 18, p2: 47, f2: 0 };
const riverZ = x =>
  RIVER.z0 + RIVER.a1 * Math.sin(x / RIVER.p1 + RIVER.f1) + RIVER.a2 * Math.sin(x / RIVER.p2 + RIVER.f2);
// → requirements.md §3.2 Escenarios
// Isla del Pacífico: superelipse algo irregular; la costa sur, casi recta, es la playa del desembarco.
// m > 0 la agranda (m metros más de tierra), m < 0 la encoge.
// (h: la forma de la costa, [amplitud y fase de 5 y de 11 ondas]; la genera el mapa de cada partida)
const ISLAND = { x: 0, z: -290, rx: 1180, rz: 760, h: [0.035, 0, 0.02, 2] };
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
      hi = 2000;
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
const inTown = (tx, z, m = 0) => TOWNS.some(t => Math.abs(tx - t.x) < t.hw + m && Math.abs(z - t.z) < t.hd + m);
// → requirements.md §4.7 Blindados: M1A1 Abrams y M2 Bradley
// Parque de blindados: donde salen, se rearman y vuelven los blindados. En tierra, junto a la puerta norte
// de la base (dentro de su zona segura); en el Pacífico, una cabeza de playa en la costa sur de la isla,
// al oeste de las defensas de la playa (DEPOT_CLEAR m a su alrededor quedan libres de enemigos).
// → requirements.md §3.2 Escenarios
// El marco del mapa, lo primero (de él salen la base, la pista y el despliegue): en tierra, la base cae en
// cualquier punto del borde sur (a ±650 m del centro) y el mapa sale reflejado de este a oeste (mx = -1)
// la mitad de las veces. El Pacífico conserva el portaaviones en su sitio (frente a la playa del
// desembarco) y sin reflejar
function mapFrame(sc, seed) {
  if (sc.carrier) return void (BASE0.x = 36);
  const R = mulberry32(seed ^ 0x6a09e667);
  BASE0.x = Math.round((R() * 2 - 1) * 650);
  sc.mx = R() < 0.5 ? 1 : -1;
}
// → requirements.md §3.2 Escenarios
// El mapa de cada partida: sale de su semilla (en el menú, siempre la misma) y nunca es igual. Cambia
// (además del marco, mapFrame) el relieve, el curso del río (selva), la forma de la isla (Pacífico), los
// lagos helados (Ártico), las curvas de la carretera, dónde están la torre, los depósitos y los pueblos,
// y cuántos pueblos hay; los árboles, las rocas y los bosques también se reparten con ella (terrain.js).
function genMap(sc, seed) {
  mapFrame(sc, seed);
  const R = mulberry32(seed ^ 0x2f6b1c3d),
    rr = (a, b) => a + R() * (b - a);
  Object.assign(RIVER, { z0: rr(230, 350), a1: rr(25, 60), p1: rr(100, 170), f1: rr(0, 6.28) });
  Object.assign(RIVER, { a2: rr(8, 24), p2: rr(38, 60), f2: rr(0, 6.28) });
  Object.assign(ISLAND, {
    rx: rr(1120, 1200),
    rz: rr(730, 770),
    h: [rr(0.02, 0.05), rr(0, 6.28), rr(0.01, 0.03), rr(0, 6.28)],
  });
  // la carretera: una onda larga (de 30 a 70 m, cada 1,6–2,6 km) y otra corta (de 6 a 18 m)
  Object.assign(ROAD, {
    zA: sc.island ? coastZ(BASE0.x) - 60 : BASE0.z - 120,
    a1: rr(30, 70),
    p1: rr(260, 420),
    f1: rr(0, 6.28),
    a2: rr(6, 18),
    p2: rr(90, 150),
    f2: rr(0, 6.28),
  });
  const offRoad = (x, z, hd, m) => [-1, -0.5, 0, 0.5, 1].every(k => Math.abs(x - roadU(z + k * hd)) > m);
  // relieve: de 10 a 14 lomas anchas (de 140 a 300 m de radio y de 10 a 22 m de alto) y de 50 a 70
  // montículos (de 25 a 80 m y de 3 a 10 m) por el frente
  HILLS.length = 0;
  const nh = 10 + ((R() * 5) | 0),
    nm = 50 + ((R() * 21) | 0);
  for (let i = 0; i < nh + nm; i++) {
    const big = i < nh;
    HILLS.push({
      x: rr(-HALF, HALF),
      z: rr(-HALF, HALF),
      r: big ? rr(140, 300) : rr(25, 80),
      h: big ? rr(10, 22) : rr(3, 10),
    });
  }
  // lagos helados (Ártico): de 5 a 7, lejos de la base, de la carretera y entre sí
  if (sc.lakes) {
    sc.lakes = [];
    const nl = 5 + ((R() * 3) | 0);
    for (let tries = 0; sc.lakes.length < nl && tries < 400; tries++) {
      const rx = rr(60, 105),
        rz = rr(45, 90),
        x = rr(-HALF + 120, HALF - 120),
        z = rr(-HALF + 120, ENEMY_MAX_Z + 200);
      if (!offRoad(x * sc.mx, z, rz, rx + 40) || Math.hypot(x - BASE0.x * sc.mx, z - BASE0.z) < 420) continue;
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
      const x = rr(-HALF + 220, HALF - 220),
        z = rr(-HALF + 220, 250);
      if (Math.abs(x - roadU(z)) < 50 + r || waterAt(sc, x * sc.mx, z, r + 25)) continue;
      if (o && Math.hypot(x - o.x, z - o.z) < 150) continue;
      return { x, z };
    }
    return { x: BASE0.x - 120, z: o ? 60 : -150 };
  };
  Object.assign(TOWER, spot(6));
  Object.assign(FUEL, spot(16, TOWER));
  // pueblos: de 4 a 6, el primero grande; lejos de la base, de la carretera, del agua y entre sí
  TOWNS = [];
  const n = 4 + ((R() * 3) | 0);
  for (let tries = 0; TOWNS.length < n && tries < 400; tries++) {
    const big = TOWNS.length === 0,
      hw = big ? rr(50, 62) : rr(34, 50),
      hd = big ? rr(90, 120) : rr(34, 58),
      x = rr(-HALF + 160, HALF - 160),
      z = rr(-HALF + 160, 300),
      wx = x * sc.mx,
      ok =
        offRoad(x, z, hd, hw + 16) &&
        Math.hypot(x - TOWER.x, z - TOWER.z) > hw + hd + 20 && // torre y depósitos
        !(Math.abs(x - FUEL.x) < hw + 22 && Math.abs(z - FUEL.z) < hd + 8) &&
        // (el río, medido en los dos bordes y el centro del pueblo: entre ellos se curva)
        !(sc.river && [-hw, 0, hw].some(d => Math.abs(z - riverZ((x + d) * sc.mx)) < hd + 40)) &&
        !(sc.island && !onIsland(wx, z, -(Math.max(hw, hd) + 40))) &&
        !(sc.lakes && waterAt({ lakes: sc.lakes }, wx, z, Math.max(hw, hd) + 40)) &&
        TOWNS.every(t => Math.abs(t.x - x) > t.hw + hw + 90 || Math.abs(t.z - z) > t.hd + hd + 90);
    if (ok) TOWNS.push({ x, z, hw, hd, n: Math.round((hw * hd) / (big ? 170 : 130)) });
  }
}
genMap(SC, MISSION ? MAP_SEED : 7);
// los extremos de la carretera (en el Pacífico cruza la isla de costa a costa: llega a la playa, no al
// portaaviones) y el puente sobre el río (selva): donde lo cruza
const ROAD_END = SC.carrier ? coastZ(BASE0.x) - 40 : BASE.z - 40;
const ROAD_START = (() => {
  if (!SC.island) return -WORLD / 2;
  let z = ISLAND.z - ISLAND.rz * 1.1;
  while (z < ROAD_END && !onIsland(roadX(z), z, -30)) z += 4;
  return z;
})();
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
    if (Math.abs(x) > HALF - 110 || z < -HALF + 110 || z > ENEMY_MAX_Z) return false;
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
      for (let i = 0; i < 300; i++) {
        const x = zone ? rr(zone[0], zone[1]) : rr(-HALF + 110, HALF - 110),
          z = zone ? rr(zone[2], zone[3]) : rr(-HALF + 110, ENEMY_MAX_Z);
        if (free(x, z, r, sep * k, zone)) {
          const s = { grp, x, z, r: sep, i: sites.length };
          sites.push(s);
          return s;
        }
      }
    const s = { grp, x: rr(-600, 600), z: rr(-900, 0), r: sep, i: sites.length };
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
          z = rr(-HALF + 80, ENEMY_MAX_Z - 40);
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
      // complejo con rehenes, al norte y lejos de la base propia, con su antiaéreo y un tanque de guardia
      const s = site(grp, 40, 260, sc.island ? [-650, 650, -820, -380] : [-850, 850, -1000, -450]);
      add(s, 'barracks', 'edificio', 0, 0);
      add(s, 'hostages', 'rehén', 15, 27, { n: 4 });
      add(s, 'squad', 'soldado', 26, 9, { n: 4 });
      add(s, 'aa', 'antiaéreo', -24, -18, { rot: rr(0, 6.28) });
      add(s, 'tank', 'tanque', -20, 20, { rot: rr(0, 6.28) });
    } else if (grp === 'fortress') {
      // base enemiga que toman las tropas: en el extremo norte, lejos de la base propia, con el puesto de
      // mando en el centro y alrededor antiaéreos, una lanzadera SAM, tanques e infantería
      const s = site(grp, 70, 300, sc.island ? [-450, 450, -780, -480] : [-700, 700, -1040, -700]);
      add(s, 'barracks', 'edificio', 0, 0);
      add(s, 'aa', 'antiaéreo', -38, -30, { rot: rr(0, 6.28) });
      add(s, 'aa', 'antiaéreo', 40, 26, { rot: rr(0, 6.28) });
      add(s, 'sam', 'sam', 34, -38, { rot: rr(0, 6.28) });
      for (const [dx, dz] of [
        [-30, 40],
        [12, 46],
      ])
        add(s, 'tank', 'tanque', dx, dz, { rot: Math.PI + rr(-0.5, 0.5) }); // de cara al sur
      for (const [dx, dz] of [
        [-16, 22],
        [22, -14],
        [-24, -10],
      ])
        add(s, 'squad', 'soldado', dx, dz, { n: 4 });
    } else if (grp === 'beach') {
      // defensas de la playa del desembarco (Pacífico): blindados, un antiaéreo e infantería atrincherada
      // entre la costa y unos 200 m tierra adentro, frente a las lanchas
      const zone = [-330, 400, 220, ENEMY_MAX_Z];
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
      const s = site(grp, 26, 150, sc.island ? [-300, 360, -260, 60] : [-650, 650, -350, 150]);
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
