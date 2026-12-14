// APACHE · A-10 — Escenarios, misiones y despliegue de objetivos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ESCENARIOS Y MISIONES (datos)
// El mapa mide WORLD × WORLD m, con el origen en el centro: es el espacio aéreo y el terreno, amplio
// para el combate aéreo. El frente terrestre (donde se despliega todo lo que hay en tierra) ocupa el
// cuadrado central de 2·HALF m de lado. La base propia está al sur del frente, cerca de su borde; el
// enemigo se despliega al norte de ENEMY_MAX_Z, a más de medio kilómetro de ella.
const WORLD = 4000,
  HALF = 1200;
const BASE0 = { x: 36, z: 920 }; // base propia al sur, lejos del frente
const ENEMY_MAX_Z = BASE0.z - 520; // nada enemigo más al sur de esta línea
// pueblos (decorado con colisión; sin mirror aplicado): centro, semiancho, semifondo y nº de casas
const TOWNS = [
  { x: 89, z: -60, hw: 61, hd: 118, n: 40 },
  { x: -520, z: -560, hw: 48, hd: 48, n: 18 },
  { x: 610, z: -780, hw: 44, hd: 56, n: 16 },
  { x: -700, z: 180, hw: 40, hd: 40, n: 12 },
  { x: 420, z: 250, hw: 36, hd: 36, n: 10 },
];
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
  nieve: {
    name: 'Tundra helada',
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
    lakes: [
      [-480, 520, 100, 64],
      [520, 420, 90, 58],
      [-600, -380, 80, 80],
      [560, -330, 92, 64],
      [-160, -900, 76, 52],
      [880, 40, 64, 46],
      [-940, -120, 70, 90],
    ],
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
};
const pri = o => ({ ...o, primary: true });
// objetivo de una fase de misión coordinada (siempre principal)
const ph = (phase, o) => ({ ...o, primary: true, phase });
// aircraft: qué aeronaves pueden volarla (por defecto las dos).
// phases: misión coordinada por fases. Cada fase recomienda una aeronave (aircraft), sin obligar:
// se puede hacer todo con una o relevarse en la base con T. Una fase se cumple con sus objetivos
// (ph(n, …)). El Black Hawk solo despega al llegar a la fase de rescate y con la zona despejada.
// vuelo libre (modo de pruebas, ver freeflight.js): uno por escenario; no salen en la lista de misiones
const freeMission = scenario => ({
  id: 'libre-' + scenario,
  scenario,
  free: true,
  name: 'Vuelo libre',
  desc: 'Sin misión: aparece un blanco al azar y, al destruirlo, otro. Para probar las aeronaves y las armas.',
  groups: [],
  objectives: [{ label: 'Blancos destruidos', kinds: [], free: true, primary: true }],
});
const MISSIONS = [
  {
    id: 'escorpion',
    scenario: 'desierto',
    name: 'Operación Escorpión',
    desc: 'Ofensiva total sobre el valle: acaba con los blindados y las defensas antiaéreas.',
    groups: ALL_GROUPS,
    objectives: [
      pri(O.tanks),
      pri(O.aa),
      pri(O.trucks),
      O.troops,
      O.barracks,
      O.refinery,
      O.radar,
      O.hostages,
      O.sam,
      O.helis,
    ],
  },
  {
    id: 'rescate',
    scenario: 'desierto',
    name: 'Rescate en el desierto',
    desc: 'Dos complejos enemigos retienen a civiles. Despeja cada complejo y escolta al Black Hawk que irá a por ellos.',
    groups: ['compoundA', 'compoundB', 'squads', 'aa', 'tanksW'],
    objectives: [pri(O.hostages), O.barracks, O.aa, O.troops, O.tanks],
  },
  {
    id: 'tenaza',
    scenario: 'desierto',
    name: 'Operación Tenaza',
    desc: 'Rehenes retenidos bajo un paraguas de misiles y blindados. El A-10 abre paso contra las defensas antiaéreas; después el Apache limpia la zona de recogida para el Black Hawk.',
    groups: ['sam', 'radar', 'aa', 'tanksN', 'tanksW', 'compoundA', 'compoundB', 'squads'],
    phases: [
      { aircraft: 'a10', name: 'Defensas antiaéreas', order: 'DESTRUYE LAS SAM, EL RADAR Y LOS ANTIAÉREOS' },
      { aircraft: 'apache', name: 'Blindados y zona de recogida', order: 'DESTRUYE LOS TANQUES Y DESPEJA LA ZONA' },
      { aircraft: null, name: 'Rescate', order: 'ESCOLTA AL BLACK HAWK' },
    ],
    objectives: [
      ph(1, O.sam),
      ph(1, O.radar),
      ph(1, O.aa),
      ph(2, O.tanks),
      ph(2, O.lz),
      ph(3, O.hostages),
      O.troops,
      O.barracks,
    ],
  },
  {
    id: 'refineria',
    scenario: 'desierto',
    name: 'Fuego en la refinería',
    desc: 'Corta el combustible del enemigo: destruye la refinería y ciega sus defensas eliminando el radar.',
    groups: ['refinery', 'radar', 'aa', 'tanksN', 'tanksW', 'squads', 'road', 'sam'],
    objectives: [pri(O.refinery), pri(O.radar), O.aa, O.tanks, O.trucks, O.sam],
  },
  {
    id: 'convoy',
    scenario: 'desierto',
    aircraft: ['a10'],
    name: 'Caza del convoy',
    desc: 'Un convoy de suministros cruza el desierto escoltado por blindados. Que ningún camión llegue a su destino.',
    groups: ['convoy', 'road', 'tanksN', 'aa', 'squads', 'hq', 'helis'],
    objectives: [pri(O.trucks), pri(O.tanks), O.aa, { ...O.barracks, label: 'Destruir el puesto de mando' }, O.helis],
  },
  {
    id: 'rionegro',
    scenario: 'selva',
    name: 'Río Negro',
    desc: 'La guerrilla ha traído blindados y antiaéreos a la selva. Límpiala antes de que crucen el río.',
    groups: ['tanksN', 'tanksW', 'aa', 'squads', 'hq', 'convoy', 'sam', 'helis'],
    objectives: [pri(O.tanks), pri(O.aa), O.trucks, O.troops, O.barracks, O.sam, O.helis],
  },
  {
    id: 'aldea',
    scenario: 'selva',
    name: 'La aldea',
    desc: 'Cooperantes secuestrados en dos campamentos ocultos bajo los árboles. Ve a por ellos volando bajo.',
    groups: ['compoundA', 'compoundB', 'squads', 'aa'],
    objectives: [pri(O.hostages), O.troops, O.barracks, O.aa],
  },
  {
    id: 'nido',
    scenario: 'selva',
    aircraft: ['a10'],
    name: 'Nido de víboras',
    desc: 'Arrasa los campamentos de la guerrilla y su radar de alerta. Bombas a discreción.',
    groups: ['compoundA', 'compoundB', 'hq', 'aa', 'radar', 'squads', 'sam'],
    objectives: [pri(O.barracks), pri(O.radar), O.aa, O.troops, O.sam],
  },
  {
    id: 'ojopolar',
    scenario: 'nieve',
    name: 'Ojo polar',
    desc: 'Un radar y una refinería sostienen la base enemiga del norte. Destrúyelos entre la ventisca.',
    groups: ['radar', 'refinery', 'aa', 'tanksN', 'squads', 'sam', 'helis'],
    objectives: [pri(O.radar), pri(O.refinery), O.aa, O.tanks, O.troops, O.sam, O.helis],
  },
  {
    id: 'aurora',
    scenario: 'nieve',
    name: 'Aurora',
    desc: 'Una expedición prisionera en la tundra, vigilada por lanzaderas SAM, helicópteros y blindados. Coordina el A-10 y el Apache para que el Black Hawk pueda llegar.',
    groups: ['sam', 'radar', 'aa', 'tanksW', 'compoundA', 'squads', 'helis'],
    phases: [
      { aircraft: 'a10', name: 'Defensas antiaéreas', order: 'DESTRUYE LAS SAM, EL RADAR Y LOS ANTIAÉREOS' },
      { aircraft: 'apache', name: 'Blindados, helicópteros y zona', order: 'LIMPIA BLINDADOS, HELICÓPTEROS Y LA ZONA' },
      { aircraft: null, name: 'Rescate', order: 'ESCOLTA AL BLACK HAWK' },
    ],
    objectives: [
      ph(1, O.sam),
      ph(1, O.radar),
      ph(1, O.aa),
      ph(2, O.tanks),
      ph(2, O.helis),
      ph(2, O.lz),
      ph(3, O.hostages),
      O.troops,
    ],
  },
  {
    id: 'martillo',
    scenario: 'nieve',
    aircraft: ['a10'],
    name: 'Martillo de hielo',
    desc: 'Dos columnas acorazadas avanzan sobre la tundra. Frénalas con el cañón y las Maverick.',
    groups: ['tanksN', 'tanksW', 'convoy', 'road', 'aa', 'sam', 'helis'],
    objectives: [pri(O.tanks), pri(O.trucks), O.aa, O.sam, O.helis],
  },
  {
    id: 'ventisca',
    scenario: 'nieve',
    name: 'Ventisca',
    desc: 'Una expedición científica ha caído prisionera. Rescátala y neutraliza la defensa antiaérea.',
    groups: ['compoundA', 'compoundB', 'aa', 'squads', 'tanksW', 'helis'],
    objectives: [pri(O.hostages), pri(O.aa), O.barracks, O.troops, O.tanks, O.helis],
  },
  // coordinadas con fase aérea: el F-14 limpia primero el cielo de cazas; después atacan los demás
  {
    id: 'cielo-cerrado',
    scenario: 'desierto',
    name: 'Cielo cerrado',
    desc: 'Cazas enemigos protegen sus defensas. El F-14 se hace con el cielo; luego el A-10 rompe las defensas antiaéreas y el Apache acaba con los blindados.',
    groups: ['sam', 'radar', 'aa', 'tanksN', 'tanksW', 'squads'],
    waves: [{ 'su-27': [1, 2, 2] }, { 'su-30': [1, 1, 2] }],
    phases: [
      { aircraft: 'f14', name: 'Superioridad aérea', order: 'DERRIBA LOS CAZAS ENEMIGOS' },
      { aircraft: 'a10', name: 'Defensas antiaéreas', order: 'DESTRUYE LAS SAM, EL RADAR Y LOS ANTIAÉREOS' },
      { aircraft: 'apache', name: 'Blindados', order: 'DESTRUYE LOS TANQUES' },
    ],
    objectives: [ph(1, O.fighters), ph(2, O.sam), ph(2, O.radar), ph(2, O.aa), ph(3, O.tanks), O.troops],
  },
  {
    id: 'paso-norte',
    scenario: 'nieve',
    name: 'Paso del norte',
    desc: 'Un convoy cruza el paso nevado bajo un paraguas de Su-30 y Su-35. Sin cazas en el aire, el A-10 y el Apache caen sobre el convoy y sus helicópteros.',
    groups: ['convoy', 'road', 'tanksN', 'aa', 'helis', 'squads'],
    waves: [{ 'su-30': [1, 1, 2] }, { 'su-35': [1, 1, 2] }],
    phases: [
      { aircraft: 'f14', name: 'Escolta de cazas', order: 'DERRIBA LOS CAZAS ENEMIGOS' },
      { aircraft: 'a10', name: 'Convoy', order: 'DESTRUYE LOS CAMIONES Y LOS TANQUES' },
      { aircraft: 'apache', name: 'Helicópteros', order: 'DERRIBA LOS HELICÓPTEROS Y LOS ANTIAÉREOS' },
    ],
    objectives: [ph(1, O.fighters), ph(2, O.trucks), ph(2, O.tanks), ph(3, O.helis), ph(3, O.aa), O.troops],
  },
  ...['desierto', 'selva', 'nieve'].map(freeMission),
  // ---- Combate aéreo (F-14 contra cazas Sukhoi; ver fighters.js) ----
  // waves: oleadas; cada tipo de caza con cuántos trae en fácil, normal y difícil
  {
    id: 'patrulla',
    scenario: 'desierto',
    aircraft: ['f14'],
    air: true,
    name: 'Patrulla de combate',
    desc: 'Cazas Su-27 han cruzado la frontera. Despega, intercéptalos y derríbalos antes de que lleguen a la base.',
    groups: [],
    waves: [{ 'su-27': [1, 2, 2] }, { 'su-27': [1, 1, 2] }],
    objectives: [pri(O.fighters)],
  },
  {
    id: 'superioridad',
    scenario: 'selva',
    aircraft: ['f14'],
    air: true,
    name: 'Superioridad aérea',
    desc: 'Limpia el cielo sobre la selva: llegan Su-27 y, tras ellos, los Su-30 biplaza, más ágiles y con más misiles.',
    groups: [],
    waves: [{ 'su-27': [1, 2, 2] }, { 'su-30': [1, 1, 2] }, { 'su-27': [1, 1, 1], 'su-30': [0, 1, 1] }],
    objectives: [pri(O.fighters)],
  },
  {
    id: 'alas-rojas',
    scenario: 'nieve',
    aircraft: ['f14'],
    air: true,
    name: 'Alas rojas',
    desc: 'El escuadrón de élite enemigo vuela Su-35. Su-30 de escolta primero; después, los mejores pilotos.',
    groups: [],
    waves: [{ 'su-30': [1, 2, 2] }, { 'su-35': [1, 1, 1], 'su-30': [0, 1, 1] }, { 'su-35': [1, 2, 3] }],
    objectives: [pri(O.fighters)],
  },
  // entrenamiento del F-14: como el vuelo libre, pero con cazas, uno tras otro y cada vez mejores
  ...['desierto', 'selva', 'nieve'].map(sc => ({
    ...freeMission(sc),
    id: 'entreno-' + sc,
    aircraft: ['f14'],
    air: true,
    name: 'Entrenamiento',
    desc: 'Combate aéreo sin fin: aparece un caza y, al derribarlo, otro mejor (Su-27, Su-30, Su-35).',
  })),
];
const PARAMS = new URLSearchParams(location.hash.slice(1));
const AIRCRAFT = ['a10', 'f14'].includes(PARAMS.get('a')) ? PARAMS.get('a') : 'apache';
const PLANE = AIRCRAFT !== 'apache'; // avión (A-10 o F-14): despega de la pista y siempre avanza
const F14 = AIRCRAFT === 'f14'; // caza: combate aéreo (ver fighters.js)
const MISSION = MISSIONS.find(m => m.id === PARAMS.get('m')) ?? null;
const SC = SCENARIOS[MISSION?.scenario ?? 'desierto'],
  MX = SC.mx; // MX = -1 refleja el despliegue de este a oeste
// objetivos que cuentan para una aeronave (hoy, todos: el rescate lo hace el Black Hawk aliado)
const objectivesOf = m => m.objectives;
const BASE = { x: BASE0.x * MX, z: BASE0.z };
const RW = { x: BASE.x + MX * 100, z: BASE.z - 10, len: 360, w: 14 }; // pista del A-10

// ---- Despliegue enemigo aleatorio ----
// Cada partida coloca los grupos de la misión en sitios distintos, repartidos por todo el frente.
// El despliegue sale solo de (misión, semilla): la ficha del menú lo dibuja con la misma semilla que
// luego recibe la partida (#s=), así que el mapa de la ficha coincide con lo que encontrarás.
const LAYOUT_SEED = +PARAMS.get('s') || (Math.random() * 2 ** 31) | 0;
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const riverZ = x => 320 + 45 * Math.sin(x / 130) + 18 * Math.sin(x / 47);
const waterAt = (sc, x, z, m = 0) =>
  (sc.river && Math.abs(z - riverZ(x)) < 15 + m) ||
  (sc.lakes ?? []).some(([lx, lz, rx, rz]) => ((x - lx) / (rx + m)) ** 2 + ((z - lz) / (rz + m)) ** 2 < 1);
const inTown = (tx, z, m = 0) => TOWNS.some(t => Math.abs(tx - t.x) < t.hw + m && Math.abs(z - t.z) < t.hd + m);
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
  refinery: 'Refinería',
  radar: 'Radar',
  sam: 'Lanzaderas SAM',
  helis: 'Helicópteros',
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
    mx = sc.mx;
  const groups = m.groups,
    out = [],
    sites = [];
  const rr = (a, b) => a + R() * (b - a);
  const free = (x, z, r, sep) => {
    if (Math.abs(x) > HALF - 110 || z < -HALF + 110 || z > ENEMY_MAX_Z) return false;
    if (inTown(x, z, r) || Math.abs(x - BASE0.x) < 14 + r) return false; // pueblos y carretera
    if (Math.hypot(x + 54, z + 150) < 8 + r || (x > -100 && x < -56 && Math.abs(z - 12) < 6 + r)) return false; // torre y depósitos
    if (waterAt(sc, x * mx, z, r)) return false;
    return !sep || sites.every(s => Math.hypot(s.x - x, s.z - z) > s.r + sep);
  };
  // busca un sitio libre; si el frente está muy lleno, relaja la separación
  const site = (grp, r, sep) => {
    for (const k of [1, 0.6, 0.3, 0])
      for (let i = 0; i < 300; i++) {
        const x = rr(-HALF + 110, HALF - 110),
          z = rr(-HALF + 110, ENEMY_MAX_Z);
        if (free(x, z, r, sep * k)) {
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
      const s = site(grp, 18, 150),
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
      const s = site(grp, 26, 150);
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
        const s = { grp, x: BASE0.x + (north ? -2 : 2), z, r: 0, i: sites.length };
        sites.push(s);
        add(s, 'truck', 'camión', 0, 0, { rot: north ? 0 : Math.PI, speed: north ? -9 : 9 });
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
      const s = site(grp, 34, 170);
      add(s, 'barracks', 'edificio', 0, 0);
      add(s, 'hostages', 'rehén', 15, 27, { n: 4 });
      add(s, 'squad', 'soldado', 26, 9, { n: 4 });
    } else if (grp === 'hq') {
      const s = site(grp, 26, 150);
      add(s, 'barracks', 'edificio', 0, 0);
      add(s, 'squad', 'soldado', -14, 16, { n: 3 });
    } else if (grp === 'refinery') {
      const s = site(grp, 30, 170);
      add(s, 'refinery', 'refinería', 0, 0, { n: 4 });
    } else if (grp === 'radar') {
      const s = site(grp, 30, 160);
      add(s, 'radar', 'radar', 0, 0);
      add(s, 'aa', 'antiaéreo', 23, -27, { rot: rr(0, 6.28) });
    }
  }
  return { entries: out, sites };
}
// en el menú principal (sin misión) se ve una ofensiva completa en el desierto, siempre la misma
const LAYOUT = layoutMission(MISSION ?? { scenario: 'desierto', groups: ALL_GROUPS }, MISSION ? LAYOUT_SEED : 7);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
