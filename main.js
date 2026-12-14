// =============================================================================
//  APACHE · A-10 — ataque aéreo arcade en vista cenital (three.js)
// =============================================================================
//
//  Secciones, en orden (busca las cabeceras "// ===="):
//
//    1. Ajustes guardados y calidad gráfica      11. Fuego enemigo y blindaje del jugador
//    2. Render, escena, luces                    12. Objetivos secundarios, rehenes y base propia
//    3. Escenarios y misiones (datos)            13. Armas: cañón, cohetes, misiles, bombas
//    4. Terreno: suelo, agua, pista, pueblo,     14. Cámara
//       rocas y vegetación (instanciadas)        15. HUD inferior y minimapa
//    5. Aeronaves: modelos Apache y A-10         16. Hora del día, calidad, luces de noche
//    6. Entrada (teclado)                        17. Menús: principal, pausa, opciones, fichas
//    7. Vuelo arcade (Apache y A-10)             18. Objetivos de misión (tecla O), fin de misión
//    8. Audio sintetizado (Web Audio)            19. Bucle principal (paso fijo de 1/120 s)
//    9. Partículas (fuego y humo)
//   10. Objetivos enemigos: tanques, camiones, antiaéreos, soldados
//
//  Rendimiento (GPU): vegetación y rocas en InstancedMesh por zonas de 400 m (se descartan fuera de
//  cámara), plano lejano ajustado a cada vista, luces apagadas ocultas, sin redibujar en pausa, y un
//  ajuste de calidad (resolución interna y mapa de sombras) en Opciones.
//
//  Parámetros de URL (los pone el menú y recarga la página):
//    #m=<misión>&a=<apache|a10>     sin #m se muestra el menú principal
//
//  Unidades: 1 unidad ≈ 1,5 m en los modelos; distancias del mapa en metros de juego.
//  Ejes: el morro de las aeronaves apunta a -Z (norte). La base propia está al sur (+Z).
//
//  Se carga como script clásico (no módulo) para que funcione abriendo index.html con file://.
//  three.js va incluido en vendor/three.min.js (global THREE), así que no hace falta conexión;
//  si faltara, se intenta traer del CDN. Servido por http(s), sw.js guarda todo en caché para
//  poder jugar sin conexión (y la página se puede instalar como aplicación).
// =============================================================================
'use strict';

const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
(window.THREE ? Promise.resolve(window.THREE) : import(THREE_CDN)).then(main).catch(err => {
  console.error(err);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div style="position:fixed;inset:0;display:grid;place-items:center;color:#ffd76a;font:16px ui-monospace,monospace;text-align:center">
    No se pudo cargar three.js.<br>Falta vendor/three.min.js y no hay conexión con el CDN.</div>`,
  );
});
// manifiesto (instalar como aplicación) y caché sin conexión: solo servido por http(s), no con file://
if (location.protocol.startsWith('http')) {
  document.head.insertAdjacentHTML('beforeend', '<link rel="manifest" href="manifest.webmanifest">');
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () =>
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('sin modo offline:', err)),
  );
}

function main(THREE) {
  // ================================================================ AJUSTES GUARDADOS (localStorage)
  // crt: 0-5 · time: 0 amanecer, 1 día, 2 atardecer, 3 noche · quality: 0 baja, 1 media, 2 alta
  const settings = Object.assign(
    { crt: 0, time: 1, quality: 1, sound: true },
    (() => {
      try {
        return JSON.parse(localStorage.getItem('apache-a10:settings')) || {};
      } catch {
        return {};
      }
    })(),
  );
  if ('night' in settings) {
    settings.time = settings.night ? 3 : 1;
    delete settings.night;
  } // ajuste antiguo día/noche
  if (typeof settings.crt !== 'number') settings.crt = settings.crt ? 3 : 0; // ajustes antiguos (sí/no)
  const saveSettings = () => {
    try {
      localStorage.setItem('apache-a10:settings', JSON.stringify(settings));
    } catch {}
  };

  // Calidad gráfica: lo que más cuesta a la GPU es la resolución interna (dpr), el mapa de sombras
  // y que la vegetación proyecte sombra. El antialiasing solo cambia al recargar la página.
  const QUALITY = [
    { name: 'BAJA', dpr: 1, shadow: 1024, soft: false, aa: false },
    { name: 'MEDIA', dpr: 1.25, shadow: 2048, soft: false, aa: true },
    { name: 'ALTA', dpr: 2, shadow: 2048, soft: true, aa: true },
  ];
  settings.quality = THREE.MathUtils.clamp(settings.quality | 0, 0, 2);

  // Dificultad: multiplica el daño que recibes, el tiempo entre ráfagas enemigas, su dispersión y la
  // cadencia de los SAM; flare = probabilidad de que una bengala desvíe cada misil.
  const DIFFS = [
    { name: 'FÁCIL', dmg: 0.55, rate: 1.5, acc: 1.5, sam: 1.6, flare: 0.95 },
    { name: 'NORMAL', dmg: 1, rate: 1, acc: 1, sam: 1, flare: 0.85 },
    { name: 'DIFÍCIL', dmg: 1.4, rate: 0.75, acc: 0.7, sam: 0.7, flare: 0.7 },
  ];
  settings.diff = THREE.MathUtils.clamp(settings.diff ?? 1, 0, 2);
  const D = () => DIFFS[settings.diff];

  // Progreso: misiones cumplidas, con el mejor tiempo por aeronave y la dificultad más alta superada
  // { [misión]: { apache: { time, diff }, a10: { time, diff } } }
  const progress = (() => {
    try {
      return JSON.parse(localStorage.getItem('apache-a10:progress')) || {};
    } catch {
      return {};
    }
  })();
  // guarda la misión cumplida; devuelve true si es un récord (mejor tiempo o dificultad mayor)
  function recordMission(id, aircraft, time, diff) {
    const old = progress[id]?.[aircraft];
    const best = !old || diff > old.diff || (diff === old.diff && time < old.time);
    if (best) {
      (progress[id] ??= {})[aircraft] = { time: Math.round(time), diff };
      try {
        localStorage.setItem('apache-a10:progress', JSON.stringify(progress));
      } catch {}
    }
    return best;
  }

  // ================================================================ RENDER, ESCENA, LUCES
  const renderer = new THREE.WebGLRenderer({
    antialias: QUALITY[settings.quality].aa,
    powerPreference: 'high-performance',
  });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  // sin niebla: campo de visión limpio hasta el horizonte (el suelo se extiende mucho más allá del mapa)

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 400); // far se ajusta a la vista (updateCamera)
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  const hemi = new THREE.HemisphereLight('#dfefff', '#6b5a3a', 1.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4dd', 2.2);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 250 });
  scene.add(sun, sun.target);

  // ================================================================ ESCENARIOS Y MISIONES (datos)
  // El mapa mide WORLD × WORLD m, con el origen en el centro. La base propia está al sur, cerca del borde;
  // el enemigo se despliega al norte de ENEMY_MAX_Z, a más de medio kilómetro de ella.
  const WORLD = 2400,
    HALF = WORLD / 2;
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
      vegN: 4000,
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
  };
  const pri = o => ({ ...o, primary: true });
  // aircraft: qué aeronaves pueden volarla (por defecto las dos). Sin rehenes para el A-10.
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
      aircraft: ['apache'],
      name: 'Rescate en el desierto',
      desc: 'Dos complejos enemigos retienen a civiles. Aterriza junto a ellos, súbelos a bordo y tráelos a la base.',
      groups: ['compoundA', 'compoundB', 'squads', 'aa', 'tanksW'],
      objectives: [pri(O.hostages), O.barracks, O.aa, O.troops, O.tanks],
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
      aircraft: ['apache'],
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
      aircraft: ['apache'],
      name: 'Ventisca',
      desc: 'Una expedición científica ha caído prisionera. Rescátala y neutraliza la defensa antiaérea.',
      groups: ['compoundA', 'compoundB', 'aa', 'squads', 'tanksW', 'helis'],
      objectives: [pri(O.hostages), pri(O.aa), O.barracks, O.troops, O.tanks, O.helis],
    },
  ];
  const PARAMS = new URLSearchParams(location.hash.slice(1));
  const AIRCRAFT = PARAMS.get('a') === 'a10' ? 'a10' : 'apache';
  const A10 = AIRCRAFT === 'a10';
  const MISSION = MISSIONS.find(m => m.id === PARAMS.get('m')) ?? null;
  const SC = SCENARIOS[MISSION?.scenario ?? 'desierto'],
    MX = SC.mx; // MX = -1 refleja el despliegue de este a oeste
  // objetivos que cuentan para una aeronave (el A-10 no puede rescatar rehenes)
  const objectivesOf = (m, a = AIRCRAFT) => m.objectives.filter(o => !(o.rescue && a === 'a10'));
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
  };
  const SINGULAR = {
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

  // ================================================================ TERRENO
  // Suelo con textura generada en un canvas (colores del escenario), río o lagos, carretera, pista,
  // pueblo, rocas y vegetación. Todo lo que se puede chocar se registra en `obstacles`.
  function groundTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = SC.ground;
    g.fillRect(0, 0, 1024, 1024);
    const [v0, dv, kr, kg, kb] = SC.speck;
    for (let i = 0; i < 9000; i++) {
      const v = v0 + rnd() * dv;
      g.fillStyle = `rgba(${(v * kr) | 0},${(v * kg) | 0},${(v * kb) | 0},0.35)`;
      g.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 6, 2 + rnd() * 6);
    }
    for (let i = 0; i < 70; i++) {
      // manchas (vegetación, tierra, hielo)
      g.fillStyle = SC.patch[i % SC.patch.length];
      const x = rnd() * 1024,
        y = rnd() * 1024,
        r = 10 + rnd() * 50;
      for (const ox of [-1024, 0, 1024])
        for (const oy of [-1024, 0, 1024]) {
          // repetir para que la textura empalme sin costura
          g.beginPath();
          g.arc(x + ox, y + oy, r, 0, 7);
          g.fill();
        }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(GROUND / 50, GROUND / 50);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const GROUND = 8000; // el suelo visible llega mucho más allá de la zona de juego
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND, GROUND),
    new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // agua: río (selva) y lagos helados (tundra); son solo decorado
  const WATER = { river: null, lakes: [] };
  if (SC.river) {
    const pts = [];
    for (let x = -WORLD / 2; x <= WORLD / 2; x += 8) pts.push([x, riverZ(x)]);
    WATER.river = pts;
    const pos = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i],
        [x1, z1] = pts[i + 1],
        w = 13;
      pos.push(
        x0,
        0.04,
        z0 - w,
        x0,
        0.04,
        z0 + w,
        x1,
        0.04,
        z1 - w,
        x1,
        0.04,
        z1 - w,
        x0,
        0.04,
        z0 + w,
        x1,
        0.04,
        z1 + w,
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const river = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: '#3e6f78', roughness: 0.15, metalness: 0.3, side: THREE.DoubleSide }),
    );
    river.receiveShadow = true;
    scene.add(river);
  }
  for (const [x, z, rx, rz] of SC.lakes ?? []) {
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40),
      new THREE.MeshStandardMaterial({ color: '#cfe3ee', roughness: 0.12, metalness: 0.2 }),
    );
    lake.rotation.x = -Math.PI / 2;
    lake.scale.set(rx, rz, 1);
    lake.position.set(x, 0.03, z);
    lake.receiveShadow = true;
    scene.add(lake);
    WATER.lakes.push([x, z, rx, rz]);
  }
  const inWater = (x, z, m = 0) => waterAt(SC, x, z, m);

  // carretera (con puente si cruza el río)
  const ROAD_END = BASE.z - 40;
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(8, ROAD_END + WORLD / 2),
    new THREE.MeshStandardMaterial({ color: '#4a4844', roughness: 1 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(BASE.x, 0.05, (ROAD_END - WORLD / 2) / 2);
  road.receiveShadow = true;
  scene.add(road);
  for (let z = -WORLD / 2; z < ROAD_END; z += 8) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 3), new THREE.MeshBasicMaterial({ color: '#e8e2c8' }));
    l.rotation.x = -Math.PI / 2;
    l.position.set(BASE.x, 0.06, z);
    scene.add(l);
  }
  const railMat = new THREE.MeshStandardMaterial({ color: '#6d6a62', roughness: 0.8 });
  if (SC.river)
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 34), railMat);
      rail.position.set(BASE.x + s * 4.4, 0.5, riverZ(BASE.x));
      rail.castShadow = true;
      scene.add(rail);
    }

  // pista para el A-10, fuera de la base
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(RW.w, RW.len),
    new THREE.MeshStandardMaterial({ color: '#3f3e3b', roughness: 0.95 }),
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(RW.x, 0.05, RW.z);
  runway.receiveShadow = true;
  scene.add(runway);
  for (let z = RW.z - RW.len / 2 + 14; z < RW.z + RW.len / 2 - 14; z += 12) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 6), new THREE.MeshBasicMaterial({ color: '#efeadb' }));
    l.rotation.x = -Math.PI / 2;
    l.position.set(RW.x, 0.06, z);
    scene.add(l);
  }
  for (const e of [-1, 1])
    for (let i = -2; i <= 2; i++) {
      // marcas de umbral
      const l = new THREE.Mesh(new THREE.PlaneGeometry(1, 7), new THREE.MeshBasicMaterial({ color: '#efeadb' }));
      l.rotation.x = -Math.PI / 2;
      l.position.set(RW.x + i * 2.4, 0.06, RW.z + e * (RW.len / 2 - 5));
      scene.add(l);
    }

  // obstáculos (cajas con colisión: {x, z, hw, hd, h}), indexados en una rejilla
  const obstacles = [];
  const GRID = 16,
    grid = new Map();
  let gridN = -1;
  const cellKey = (i, j) => (i + 512) * 1024 + j + 512;
  const bMats = SC.bld.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  function building(x, z, w, d, h) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMats[(rnd() * bMats.length) | 0]);
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 0.6, d * 0.3), bMats[3]);
    roof.position.set(x + w * 0.2, h + 0.3, z - d * 0.2);
    roof.castShadow = true;
    scene.add(roof);
    obstacles.push({ x, z, hw: w / 2, hd: d / 2, h });
  }
  // pueblos (el primero, junto a la carretera)
  for (const t of TOWNS)
    for (let i = 0; i < t.n; i++) {
      const w = 5 + rnd() * 7,
        d = 5 + rnd() * 7;
      const x = MX * (t.x + (rnd() * 2 - 1) * (t.hw - w / 2)),
        z = t.z + (rnd() * 2 - 1) * (t.hd - d / 2);
      building(x, z, w, d, 3 + rnd() * 6);
    }
  // torre alta y depósitos
  building(MX * -54, -150, 6, 6, 22);
  const tankMat = new THREE.MeshStandardMaterial({ color: '#9aa1a6', metalness: 0.4, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 6, 24), tankMat);
    t.position.set(MX * (-90 + i * 8), 3, 12);
    t.castShadow = t.receiveShadow = true;
    scene.add(t);
    obstacles.push({ x: t.position.x, z: 12, hw: 3, hd: 3, h: 6 });
  }

  // rocas y vegetación (instanciadas: miles de piezas en pocas llamadas de dibujo)
  const nearBase = (x, z, m = 20) =>
    (Math.abs(x - BASE.x) < 46 + m && Math.abs(z - BASE.z) < 40 + m) ||
    (Math.abs(x - RW.x) < RW.w / 2 + m && Math.abs(z - RW.z) < RW.len / 2 + m);
  const _o = new THREE.Object3D();
  // Las piezas repetidas se dibujan con InstancedMesh, repartidas en zonas de TILE m: three.js descarta
  // las zonas fuera de cámara y del volumen de sombras, en vez de dibujar siempre todo el mapa.
  const TILE = 400,
    NT = Math.ceil(WORLD / TILE);
  const tileOf = (x, z) =>
    Math.min(NT - 1, Math.floor((x + WORLD / 2) / TILE)) * NT + Math.min(NT - 1, Math.floor((z + WORLD / 2) / TILE));
  function instancedTiles(parts, lists, { castShadow = true, receiveShadow = false } = {}) {
    const meshes = [],
      _mm = new THREE.Matrix4();
    for (const list of lists) {
      if (!list.length) continue;
      for (const p of parts) {
        const m = new THREE.InstancedMesh(p.geo, p.mat, list.length);
        list.forEach((mat, i) => m.setMatrixAt(i, p.m ? _mm.multiplyMatrices(mat, p.m) : mat));
        m.computeBoundingSphere();
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;
        scene.add(m);
        meshes.push(m);
      }
    }
    return meshes;
  }
  const rockLists = Array.from({ length: NT * NT }, () => []);
  for (let i = 0; i < 1100; i++) {
    const x = (rnd() - 0.5) * WORLD * 0.97,
      z = (rnd() - 0.5) * WORLD * 0.97,
      s = 1 + rnd() * 3,
      sy = 0.5 + rnd() * 0.5,
      ry = rnd() * 6;
    if (nearBase(x, z) || inWater(x, z, 4)) continue;
    _o.position.set(x, 0.3, z);
    _o.rotation.set(0, ry, 0);
    _o.scale.set(s, s * sy, s);
    _o.updateMatrix();
    rockLists[tileOf(x, z)].push(_o.matrix.clone());
  }
  const rockMeshes = instancedTiles(
    [
      {
        geo: new THREE.DodecahedronGeometry(1, 0),
        mat: new THREE.MeshStandardMaterial({ color: SC.rock, roughness: 1, flatShading: true }),
      },
    ],
    rockLists,
    { receiveShadow: true },
  );

  const part = (geo, color, f) => {
    const o = new THREE.Object3D();
    f(o);
    o.updateMatrix();
    return {
      geo,
      mat: new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }),
      m: o.matrix.clone(),
    };
  };
  const VEG = {
    palm: {
      hw: 1.2,
      h: 6.5,
      parts: [
        part(new THREE.CylinderGeometry(0.2, 0.35, 6, 6), '#7a5a3a', o => (o.position.y = 3)),
        ...Array.from({ length: 6 }, (_, k) =>
          part(new THREE.ConeGeometry(0.6, 4, 4), '#4f7a3a', o => {
            o.position.y = 6;
            o.rotation.set(Math.PI / 2.4, (k * Math.PI) / 3, 0, 'YXZ');
            o.translateY(1.6);
          }),
        ),
      ],
    },
    jungle: {
      hw: 2.4,
      h: 9.5,
      parts: [
        part(new THREE.CylinderGeometry(0.3, 0.5, 7, 6), '#5b4630', o => (o.position.y = 3.5)),
        part(new THREE.IcosahedronGeometry(3.2, 0), '#2f5a2a', o => {
          o.position.y = 8;
          o.scale.set(1, 0.6, 1);
        }),
        part(new THREE.IcosahedronGeometry(2.2, 0), '#3d6e2f', o => o.position.set(1.6, 7, 0.9)),
        part(new THREE.IcosahedronGeometry(2.0, 0), '#28502a', o => o.position.set(-1.4, 6.6, -1.1)),
      ],
    },
    pine: {
      hw: 1.6,
      h: 8.6,
      parts: [
        part(new THREE.CylinderGeometry(0.22, 0.32, 3, 6), '#5a4634', o => (o.position.y = 1.5)),
        part(new THREE.ConeGeometry(2.2, 4, 7), '#2d4a38', o => (o.position.y = 4)),
        part(new THREE.ConeGeometry(1.7, 3.4, 7), '#35543f', o => (o.position.y = 5.8)),
        part(new THREE.ConeGeometry(1.1, 2.6, 7), '#e4ecef', o => (o.position.y = 7.4)),
      ],
    },
  }[SC.veg];
  const vegLists = Array.from({ length: NT * NT }, () => []);
  let nVeg = 0;
  for (let i = 0; i < SC.vegN * 2 && nVeg < SC.vegN; i++) {
    const x = (rnd() - 0.5) * WORLD * 0.97,
      z = (rnd() - 0.5) * WORLD * 0.97,
      s = 0.8 + rnd() * 0.45,
      ry = rnd() * 6;
    if (inTown(x * MX, z, 6) || nearBase(x, z) || Math.abs(x - BASE.x) < 7 || inWater(x, z, 3)) continue;
    _o.position.set(x, 0, z);
    _o.rotation.set(0, ry, 0);
    _o.scale.setScalar(s);
    _o.updateMatrix();
    vegLists[tileOf(x, z)].push(_o.matrix.clone());
    nVeg++;
    obstacles.push({ x, z, hw: VEG.hw * s, hd: VEG.hw * s, h: VEG.h * s, tree: true });
  }
  const vegMeshes = instancedTiles(VEG.parts, vegLists);

  // ================================================================ AERONAVES
  // heli (grupo) lleva posición y rumbo; body (hijo) lleva cabeceo y alabeo. Con el A-10 se vacía body
  // y se monta el avión dentro, así el resto del código (armas, cámara, luces) sirve para los dos.
  // morro hacia -Z
  const heli = new THREE.Group();
  const body = new THREE.Group();
  heli.add(body); // body se inclina (pitch/roll); heli lleva posición y rumbo
  // ---- AH-64 Apache (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
  const olive = new THREE.MeshStandardMaterial({ color: '#4d5236', roughness: 0.72, metalness: 0.15 });
  const panel = new THREE.MeshStandardMaterial({ color: '#40452e', roughness: 0.78, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1f221c', roughness: 0.6, metalness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#4c6472',
    roughness: 0.06,
    metalness: 0.6,
    emissive: '#101c22',
  });
  const rocketBodyMat = new THREE.MeshStandardMaterial({ color: '#7c7f66', roughness: 0.5, metalness: 0.3 });
  const add = (geo, mat, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const alongZ = geo => geo.rotateX(Math.PI / 2); // eje largo de cilindros/cápsulas hacia Z
  const alongX = geo => geo.rotateZ(Math.PI / 2); // eje hacia X (ruedas, ópticas)

  // frontal del contenedor Hydra: 19 tubos en panal
  const honeycomb = new THREE.MeshStandardMaterial({
    roughness: 0.8,
    map: (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#4a4f35';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#0b0c09';
      const tubes = [[0, 0]];
      for (let i = 0; i < 6; i++) tubes.push([Math.cos((i * Math.PI) / 3) * 24, Math.sin((i * Math.PI) / 3) * 24]);
      for (let i = 0; i < 12; i++) tubes.push([Math.cos((i * Math.PI) / 6) * 46, Math.sin((i * Math.PI) / 6) * 46]);
      for (const [x, y] of tubes) {
        g.beginPath();
        g.arc(64 + x, 64 + y, 10, 0, 7);
        g.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })(),
  });

  // Perfil lateral [z, y] extruido a lo ancho (X), con aristas biseladas: da la silueta real del fuselaje.
  function profile(points, width, bevel = 0.06) {
    const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.01, width - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 6,
    });
    geo.rotateY(-Math.PI / 2); // forma: x→z ; extrusión → -x
    geo.translate((width - bevel * 2) / 2, 0, 0); // centrado en x
    return geo;
  }

  // Fuselaje central: estrecho, morro inclinado hacia los sensores, lomo que sube hasta el mástil
  add(
    profile(
      [
        [-3.3, -0.72],
        [-3.45, -0.25],
        [-3.1, 0.22],
        [-1.0, 0.42],
        [0.6, 0.62],
        [2.2, 0.55],
        [2.9, 0.28],
        [2.9, -0.18],
        [1.6, -0.72],
      ],
      0.95,
      0.1,
    ),
    olive,
    0,
    0,
    0,
  );
  // Abultamientos laterales bajos (cajas de aviónica), anchos bajo la cabina
  for (const s of [-1, 1]) {
    add(
      profile(
        [
          [-2.45, -0.15],
          [-2.0, 0.12],
          [1.2, 0.12],
          [1.65, -0.2],
          [1.45, -0.72],
          [-2.1, -0.72],
        ],
        0.38,
        0.08,
      ),
      panel,
      s * 0.6,
      0,
      0,
    );
  }
  // Cabina en tándem, de paneles planos: artillero delante y abajo, piloto detrás y más alto
  add(
    profile(
      [
        [-2.95, 0.2],
        [-2.4, 0.74],
        [-1.6, 0.82],
        [-1.38, 1.1],
        [-0.25, 1.18],
        [0.2, 0.9],
        [0.3, 0.5],
      ],
      0.8,
      0.03,
    ),
    glass,
    0,
    0,
    0,
  );
  for (const z of [-2.35, -1.45, -0.3])
    add(new THREE.BoxGeometry(0.84, 0.06, 0.07), olive, 0, z < -2 ? 0.72 : z < -1 ? 0.92 : 1.12, z); // marcos
  add(new THREE.BoxGeometry(0.06, 0.05, 2.6), olive, 0, 1.0, -1.25);
  // Sensores del morro: TADS (cajón con dos "ojos" cilíndricos) y PNVS encima
  add(new THREE.BoxGeometry(0.36, 0.42, 0.42), dark, 0, -0.42, -3.55);
  for (const s of [-1, 1]) {
    add(alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 18)), dark, s * 0.3, -0.42, -3.55);
    add(alongX(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14)), glass, s * 0.42, -0.42, -3.6);
  }
  add(new THREE.SphereGeometry(0.15, 12, 8), dark, 0, -0.05, -3.45);
  add(new THREE.BoxGeometry(0.08, 0.08, 0.1), glass, 0, -0.08, -3.6);
  // Cañón M230 bajo la barbilla, cañón largo hacia delante
  add(new THREE.BoxGeometry(0.3, 0.22, 0.42), dark, 0, -0.88, -1.95);
  add(alongZ(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 8)), dark, 0, -0.95, -2.6);
  // "Caseta" entre motores, bajo el mástil
  add(
    profile(
      [
        [-0.55, 0.55],
        [-0.25, 1.02],
        [1.3, 1.02],
        [2.2, 0.5],
      ],
      0.7,
      0.08,
    ),
    olive,
    0,
    0,
    0,
  );
  // Motores altos a los lados: tomas redondas al frente, toberas hacia fuera atrás
  for (const s of [-1, 1]) {
    add(alongZ(new THREE.CapsuleGeometry(0.33, 1.5, 6, 16)), olive, s * 0.78, 0.72, 0.85);
    add(alongZ(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 18)), dark, s * 0.78, 0.72, -0.24);
    add(new THREE.TorusGeometry(0.27, 0.05, 8, 20), panel, s * 0.78, 0.72, -0.2);
    add(new THREE.BoxGeometry(0.35, 0.2, 1.3), olive, s * 0.5, 0.6, 0.85);
    const ex = add(alongZ(new THREE.CylinderGeometry(0.2, 0.26, 0.55, 12)), dark, s * 0.92, 0.74, 2.05);
    ex.rotation.y = s * 0.55;
  }
  // Alas cortas rectas con carenado en la punta; Hellfire dentro, Hydra fuera
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(1.45, 0.1, 0.62), olive, s * 1.18, 0.12, 0.25);
    add(alongZ(new THREE.CapsuleGeometry(0.1, 0.55, 4, 10)), panel, s * 1.92, 0.12, 0.25);
    for (const px of [1.05, 1.6]) add(new THREE.BoxGeometry(0.08, 0.28, 0.32), dark, s * px, -0.05, 0.25);
    // lanzador de 4 Hellfire
    add(new THREE.BoxGeometry(0.34, 0.08, 0.95), dark, s * 1.05, -0.22, 0.2);
    for (const dx of [-0.1, 0.1])
      for (const dy of [-0.32, -0.52]) {
        add(alongZ(new THREE.CapsuleGeometry(0.065, 0.8, 4, 8)), rocketBodyMat, s * 1.05 + dx, dy, 0.15);
      }
    // contenedor de 19 cohetes Hydra, con el frontal en panal
    add(alongZ(new THREE.CylinderGeometry(0.22, 0.22, 1.05, 16)), panel, s * 1.6, -0.38, 0.3);
    add(alongZ(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16)), honeycomb, s * 1.6, -0.38, -0.23);
  }
  // Tren principal adelantado con brazos inclinados, y rueda de cola
  for (const s of [-1, 1]) {
    const arm = add(new THREE.BoxGeometry(0.08, 0.08, 0.75), dark, s * 0.82, -1.05, -1.3);
    arm.rotation.x = -0.75;
    const shock = add(new THREE.BoxGeometry(0.06, 0.6, 0.06), dark, s * 0.78, -0.95, -1.0);
    shock.rotation.z = s * 0.25;
    add(alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16)), dark, s * 0.86, -1.27, -1.55);
  }
  add(new THREE.BoxGeometry(0.06, 1.1, 0.06), dark, 0, -0.6, 7.25).rotation.x = 0.3;
  add(alongX(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12)), dark, 0, -1.2, 7.45);
  // Viga de cola larga y cónica, subiendo un poco hacia atrás
  const boom = add(alongZ(new THREE.CylinderGeometry(0.2, 0.4, 5.0, 10)), olive, 0, 0.25, 5.2);
  boom.rotation.x = -0.045;
  // Deriva en flecha, estabilizador bajo y rotor de cola en tijera a la izquierda
  add(
    profile(
      [
        [6.85, 0.3],
        [7.75, 0.3],
        [8.05, 2.05],
        [7.55, 2.1],
      ],
      0.14,
      0.03,
    ),
    olive,
    0,
    0,
    0,
  );
  add(new THREE.BoxGeometry(1.75, 0.05, 0.5), olive, 0, 0.32, 7.85);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-0.16, 1.85, 7.75);
  body.add(tailRotor);
  add(alongX(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10)), dark, 0, 0, 0, tailRotor);
  for (const a of [0, 0.95, Math.PI, Math.PI + 0.95]) {
    const b = new THREE.Group();
    b.rotation.x = a;
    tailRotor.add(b);
    add(new THREE.BoxGeometry(0.03, 0.8, 0.13), dark, -0.05, 0.45, 0, b);
  }
  // Mástil, rotor principal de 4 palas y radar Longbow (disco sobre el buje)
  add(new THREE.CylinderGeometry(0.1, 0.12, 0.6, 10), dark, 0, 1.3, 0.1);
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.6, 0.1);
  body.add(rotor);
  add(new THREE.CylinderGeometry(0.3, 0.32, 0.18, 12), dark, 0, 0, 0, rotor);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group();
    b.rotation.y = (i * Math.PI) / 2;
    rotor.add(b);
    add(new THREE.BoxGeometry(0.5, 0.1, 0.14), dark, 0.4, 0, 0, b); // brazo del buje
    add(new THREE.BoxGeometry(4.4, 0.04, 0.3), dark, 2.75, 0, 0, b); // pala
  }
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), dark, 0, 1.85, 0.1);
  const radar = add(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 24), olive, 0, 2.15, 0.1);
  add(new THREE.SphereGeometry(0.42, 24, 8), olive, 0, 2.15, 0.1).scale.set(1, 0.32, 1);
  scene.add(heli);
  // otro Apache aparcado en la base
  const parked = heli.clone(true);
  parked.position.set(BASE.x - 22, 1.5, BASE.z + 14);
  parked.rotation.y = 0.5;
  scene.add(parked);
  obstacles.push({ x: BASE.x - 22, z: BASE.z + 14, hw: 3, hd: 4, h: 3.2 });
  // ---- A-10 Thunderbolt II (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
  function buildA10() {
    const g = new THREE.Group();
    const grey = new THREE.MeshStandardMaterial({ color: '#737c80', roughness: 0.7, metalness: 0.2 });
    const grey2 = new THREE.MeshStandardMaterial({ color: '#5f676b', roughness: 0.75, metalness: 0.2 });
    const darkG = new THREE.MeshStandardMaterial({ color: '#2b2f31', roughness: 0.6, metalness: 0.4 });
    const put = (geo, mat, x, y, z) => add(geo, mat, x, y, z, g);
    // fuselaje: morro redondeado y cono de cola
    put(alongZ(new THREE.CapsuleGeometry(0.72, 5.2, 8, 16)), grey, 0, 0, -0.9).scale.set(1, 1.08, 1);
    put(alongZ(new THREE.CylinderGeometry(0.32, 0.66, 3.2, 14)), grey, 0, 0.12, 3.8);
    // cabina de burbuja
    put(new THREE.SphereGeometry(0.5, 16, 10), glass, 0, 0.62, -2.7).scale.set(0.95, 0.8, 1.6);
    put(new THREE.BoxGeometry(0.9, 0.12, 0.25), darkG, 0, 0.6, -1.9);
    // cañón GAU-8 bajo el morro
    put(alongZ(new THREE.CylinderGeometry(0.11, 0.13, 1.0, 8)), darkG, 0, -0.42, -4.6);
    // alas rectas (algo de flecha en el borde de ataque) y punteras
    const wing = new THREE.Shape(
      [
        [-0.75, -1.1],
        [-6.0, -0.55],
        [-6.0, 0.6],
        [-0.75, 0.95],
        [0.75, 0.95],
        [6.0, 0.6],
        [6.0, -0.55],
        [0.75, -1.1],
      ].map(([x, z]) => new THREE.Vector2(x, z)),
    );
    const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.18, bevelEnabled: false }).rotateX(Math.PI / 2);
    put(wg, grey2, 0, -0.2, -0.3);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.35, 0.12, 1.2), grey, s * 6.05, -0.28, -0.3);
    // góndolas de los trenes y soportes de armas bajo el ala
    for (const s of [-1, 1]) {
      put(alongZ(new THREE.CapsuleGeometry(0.28, 1.4, 4, 10)), grey, s * 1.75, -0.55, -0.55);
      for (const x of [2.6, 3.6, 4.6]) {
        put(new THREE.BoxGeometry(0.1, 0.22, 0.7), darkG, s * x, -0.52, -0.25);
        put(alongZ(new THREE.CapsuleGeometry(0.15, 0.9, 4, 8)), x === 2.6 ? darkG : rocketBodyMat, s * x, -0.78, -0.25);
      }
    }
    // dos motores altos en la parte trasera, con pilones
    for (const s of [-1, 1]) {
      put(alongZ(new THREE.CapsuleGeometry(0.58, 1.9, 6, 16)), grey, s * 1.2, 0.98, 2.3);
      put(new THREE.TorusGeometry(0.5, 0.09, 8, 20), darkG, s * 1.2, 0.98, 1.05);
      put(new THREE.CircleGeometry(0.46, 20).rotateY(Math.PI), darkG, s * 1.2, 0.98, 1.06);
      put(alongZ(new THREE.CylinderGeometry(0.36, 0.44, 0.4, 14)), darkG, s * 1.2, 0.98, 3.55);
      put(new THREE.BoxGeometry(0.22, 0.55, 1.2), grey2, s * 0.68, 0.62, 2.3);
    }
    // estabilizador horizontal y dos derivas en los extremos
    put(new THREE.BoxGeometry(4.6, 0.12, 1.1), grey2, 0, 0.25, 5.05);
    for (const s of [-1, 1]) {
      put(new THREE.BoxGeometry(0.12, 2.0, 1.25), grey2, s * 2.3, 0.95, 5.1);
      put(new THREE.BoxGeometry(0.14, 0.12, 1.3), grey, s * 2.3, 1.95, 5.15);
    }
    g.traverse(o => (o.castShadow = true));
    return g;
  }
  if (AIRCRAFT === 'a10') {
    body.clear();
    body.add(buildA10());
  }
  // un A-10 aparcado junto a la pista
  const parkedA10 = buildA10();
  parkedA10.position.set(RW.x - MX * 16, 1.1, RW.z + 70);
  parkedA10.rotation.y = MX * 1.2;
  scene.add(parkedA10);
  obstacles.push({ x: parkedA10.position.x, z: parkedA10.position.z, hw: 6, hd: 6, h: 3 });

  // polvo del rotor cerca del suelo
  const DUST = 120;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST * 3),
    dustVel = new Float32Array(DUST * 3),
    dustLife = new Float32Array(DUST);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: '#d8c49a', size: 0.9, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  dust.frustumCulled = false;
  scene.add(dust);
  let dustIdx = 0;

  // ================================================================ ENTRADA (teclado, mando y táctil)
  // Con un menú abierto las teclas navegan el menú; en vuelo se guardan en `keys` y step() las lee.
  // El mando y los controles táctiles generan las mismas teclas (press / vkeys) y, además, ejes
  // analógicos (`analog`) que step() suma a los de las teclas.
  const keys = new Set(),
    vkeys = new Set(); // teclas mantenidas por el mando o la pantalla táctil
  const analog = { thr: 0, turn: 0, side: 0, lift: 0 }; // -1…1
  addEventListener('keydown', e => {
    if (e.code.startsWith('Arrow') || ['Space', 'Enter', 'NumpadEnter', 'Tab'].includes(e.code)) e.preventDefault();
    if (!menuMode && e.code !== 'Escape') keys.add(e.code);
    if (!e.repeat) press(e.code, e.shiftKey);
  });
  // una pulsación (teclado, mando o pantalla): navega el menú o ejecuta la acción en vuelo
  function press(code, shift = false) {
    unlockAudio();
    if (menuMode) {
      menuKey({ code });
      return;
    }
    if (code === 'Escape') {
      openMenu('pause');
      return;
    }
    const e = { code, shiftKey: shift };
    if (e.code === 'KeyO') objOpen = !objOpen;
    if (e.code === 'KeyM') mapZoomIdx = (mapZoomIdx + 1) % MAP_ZOOMS.length;
    if (e.code === 'KeyC') {
      camMode = (camMode + 1) % 3;
      flashMsg(CAM_NAMES[camMode], C.yel, 1.2);
    }
    if (e.code === 'KeyZ') zoomIdx = (zoomIdx + 1) % ZOOMS.length;
    if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomIdx = Math.max(0, zoomIdx - 1);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomIdx = Math.min(ZOOMS.length - 1, zoomIdx + 1);
    // 0 cañón · 1 2 3 armas del soporte · Tab las recorre todas (cañón incluido)
    if (e.code === 'Digit0' || e.code === 'Numpad0') selectWeapon(0);
    if (/^(Digit|Numpad)[1-3]$/.test(e.code)) selectWeapon(+e.code.slice(-1));
    if (e.code === 'Tab')
      selectWeapon(((gunSel ? 0 : rocketSel + 1) + (e.shiftKey ? ROCKETS.length : 1)) % (ROCKETS.length + 1));
    if (e.code === 'KeyT' && canSwap()) swapAircraft();
    if (e.code === 'KeyX') dropFlares();
  }
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener(
    'wheel',
    e => {
      if (paused) return;
      zoomIdx = THREE.MathUtils.clamp(zoomIdx + Math.sign(e.deltaY), 0, ZOOMS.length - 1);
    },
    { passive: true },
  );
  addEventListener('blur', () => keys.clear());
  let paused = false,
    needsRender = true; // needsRender: redibujar una vez estando en pausa
  const held = (...c) => c.some(k => keys.has(k) || vkeys.has(k));
  const axis = (v, a) => THREE.MathUtils.clamp(v + a, -1, 1);
  const dz = v => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85); // zona muerta

  // ---- Controles táctiles ----
  // Stick virtual a la izquierda (Apache: avanzar y girar · A-10: palanca de cabeceo y viraje);
  // ▲▼ suben/bajan (Apache) o dan/quitan potencia (A-10); FUEGO dispara el arma elegida.
  // Aparecen la primera vez que se toca la pantalla (o si el dispositivo es táctil).
  const touchEl = document.getElementById('touch'),
    stickEl = touchEl.querySelector('.stick'),
    knobEl = touchEl.querySelector('.knob');
  const enableTouch = () => document.body.classList.add('touch');
  if (matchMedia('(pointer: coarse)').matches) enableTouch();
  addEventListener('touchstart', enableTouch, { passive: true, once: true });
  let stickId = null;
  function moveStick(e) {
    const r = stickEl.getBoundingClientRect(),
      R = r.width / 2;
    let x = (e.clientX - r.left - R) / R,
      y = (e.clientY - r.top - R) / R;
    const l = Math.hypot(x, y);
    if (l > 1) ((x /= l), (y /= l));
    knobEl.style.transform = `translate(${x * R * 0.7}px, ${y * R * 0.7}px)`;
    const dx = dz(x),
      dy = dz(y);
    if (AIRCRAFT === 'a10') Object.assign(analog, { turn: -dx, lift: dy });
    else Object.assign(analog, { thr: -dy, turn: -dx });
  }
  stickEl.addEventListener('pointerdown', e => {
    stickId = e.pointerId;
    stickEl.setPointerCapture(e.pointerId);
    unlockAudio();
    moveStick(e);
  });
  stickEl.addEventListener('pointermove', e => e.pointerId === stickId && moveStick(e));
  const releaseStick = e => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    knobEl.style.transform = '';
    Object.assign(analog, { thr: 0, turn: 0, lift: 0 });
  };
  stickEl.addEventListener('pointerup', releaseStick);
  stickEl.addEventListener('pointercancel', releaseStick);
  for (const b of touchEl.querySelectorAll('button')) {
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      b.classList.add('on');
      // ▲▼: en el A-10 son la potencia (R/F también lo son)
      if (b.dataset.hold) vkeys.add(b.dataset.hold);
      if (b.dataset.press) press(b.dataset.press);
      else unlockAudio();
    });
    const up = () => {
      b.classList.remove('on');
      if (b.dataset.hold) vkeys.delete(b.dataset.hold);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---- Mando (Gamepad API, mapeo estándar) ----
  // Apache: stick izq. avanza y gira, stick der. desplaza y sube/baja.
  // A-10: stick izq. palanca (cabeceo y viraje), stick der. vertical potencia.
  // RT dispara · LB/RB arma · A bengalas · B cambia aeronave · X mapa · Y cámara · Start pausa · Back objetivos
  // En los menús: cruceta o stick para moverse, A acepta, B vuelve.
  const PAD_BTN = { 0: 'KeyX', 1: 'KeyT', 2: 'KeyM', 3: 'KeyC', 8: 'KeyO', 9: 'Escape', 13: 'Minus', 12: 'Equal' };
  const PAD_MENU = {
    0: 'Enter',
    1: 'Escape',
    9: 'Escape',
    12: 'ArrowUp',
    13: 'ArrowDown',
    14: 'ArrowLeft',
    15: 'ArrowRight',
  };
  let padPrev = [],
    padRep = 0,
    padDir = 0,
    padUsed = false;
  function pollPad(dt) {
    const gp = navigator.getGamepads?.().find(g => g && g.connected);
    if (!gp) {
      if (padUsed) {
        padUsed = false;
        Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
        vkeys.delete('Space');
      }
      return;
    }
    const b = gp.buttons.map(x => x.pressed || x.value > 0.4),
      ax = [0, 1, 2, 3].map(i => dz(gp.axes[i] ?? 0));
    const down = i => b[i] && !padPrev[i];
    if (!padUsed && (b.some(Boolean) || ax.some(Boolean))) {
      padUsed = true;
      flashMsg('MANDO CONECTADO', C.yel, 1.5);
    }
    if (menuMode) {
      for (const i in PAD_MENU) if (down(i)) press(PAD_MENU[i]);
      // stick: arriba/abajo con repetición
      const d = ax[1] < -0.5 ? -1 : ax[1] > 0.5 ? 1 : 0;
      if (d && (d !== padDir || (padRep -= dt) <= 0)) {
        press(d < 0 ? 'ArrowUp' : 'ArrowDown');
        padRep = d !== padDir ? 0.4 : 0.15;
      }
      padDir = d;
      vkeys.delete('Space');
    } else if (padUsed) {
      if (AIRCRAFT === 'a10') {
        Object.assign(analog, { turn: -ax[0], lift: ax[1], thr: -ax[3], side: 0 });
      } else Object.assign(analog, { thr: -ax[1], turn: -ax[0], side: ax[2], lift: -ax[3] });
      for (const i in PAD_BTN) if (down(i)) press(PAD_BTN[i]);
      if (down(4) || down(5)) press('Tab', down(4));
      if (b[7]) vkeys.add('Space');
      else vkeys.delete('Space');
    }
    padPrev = b;
  }

  // ================================================================ VUELO ARCADE
  // Apache: velocidad en ejes locales con rozamiento, giro con inercia, ascenso independiente.
  // A-10 (stepPlane): siempre avanza, el alabeo manda el viraje, despega y aterriza en la pista.
  // Colisiones: cajas alineadas (obstacles) indexadas en una rejilla; groundHeightAt() da la altura
  // del obstáculo más alto bajo un punto.
  const P =
    AIRCRAFT === 'a10'
      ? { accel: 22, minSpeed: 24, maxSpeed: 70, yawMax: 0.7, climbMax: 16, minAlt: 3, maxAlt: 90 }
      : {
          accel: 40,
          maxSpeed: 32,
          reverseMax: 14,
          strafeMax: 16,
          drag: 1.2,
          yawAccel: 1.3,
          yawMax: 1.05,
          yawDrag: 2, // giro: rapidez al entrar / al soltar (1/s), máximo (rad/s)
          climb: 32,
          climbMax: 11,
          minAlt: 1.5,
          maxAlt: 60,
        };
  const START =
    AIRCRAFT === 'a10' ? new THREE.Vector3(RW.x, 1.1, RW.z + RW.len / 2 - 12) : new THREE.Vector3(BASE.x, 1.5, BASE.z);
  const S = {
    pos: START.clone(),
    speed: 0,
    onGround: AIRCRAFT === 'a10',
    vel: new THREE.Vector3(),
    vy: 0,
    yaw: 0,
    yawVel: 0,
    pitch: 0,
    roll: 0,
    rotorSpin: 0,
    crash: 0,
  };
  // 0 = cenital con el norte fijo, 1 = cenital orientada al rumbo, 2 = persecución (detrás, con horizonte)
  let camMode = 2; // persecución por defecto en las dos aeronaves
  const CAM_NAMES = ['CÁMARA CENITAL', 'CÁMARA CENITAL ORIENTADA', 'CÁMARA DE PERSECUCIÓN'];
  const ZOOMS = [1, 1.45, 2, 2.7];
  let zoomIdx = 1,
    zoom = ZOOMS[zoomIdx]; // empieza lejos; Z o la rueda del ratón lo cambian

  function groundHeightAt(x, z, radius = 2.5) {
    if (gridN !== obstacles.length) {
      // reindexar si hay obstáculos nuevos
      grid.clear();
      for (const o of obstacles)
        for (let i = Math.floor((o.x - o.hw) / GRID); i <= Math.floor((o.x + o.hw) / GRID); i++)
          for (let j = Math.floor((o.z - o.hd) / GRID); j <= Math.floor((o.z + o.hd) / GRID); j++) {
            const k = cellKey(i, j);
            let a = grid.get(k);
            if (!a) grid.set(k, (a = []));
            a.push(o);
          }
      gridN = obstacles.length;
    }
    let h = 0;
    for (let i = Math.floor((x - radius) / GRID); i <= Math.floor((x + radius) / GRID); i++)
      for (let j = Math.floor((z - radius) / GRID); j <= Math.floor((z + radius) / GRID); j++) {
        const a = grid.get(cellKey(i, j));
        if (a)
          for (const o of a)
            if (o.h > h && Math.abs(x - o.x) < o.hw + radius && Math.abs(z - o.z) < o.hd + radius) h = o.h;
      }
    return h;
  }

  const fwd = new THREE.Vector3(),
    right = new THREE.Vector3();
  function step(dt) {
    if (S.dead) return;
    if (AIRCRAFT === 'a10') return stepPlane(dt);
    const thr = axis((held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0), analog.thr);
    const turn = axis((held('KeyA', 'ArrowLeft') ? 1 : 0) - (held('KeyD', 'ArrowRight') ? 1 : 0), analog.turn);
    const side = axis((held('KeyE') ? 1 : 0) - (held('KeyQ') ? 1 : 0), analog.side);
    const lift = axis((held('KeyR', 'PageDown') ? 1 : 0) - (held('KeyF', 'PageUp') ? 1 : 0), analog.lift);

    // giro con inercia
    // la velocidad de giro se acerca poco a poco a la deseada: entra y sale del giro con suavidad
    S.yawVel = THREE.MathUtils.damp(S.yawVel, turn * P.yawMax, turn ? P.yawAccel : P.yawDrag, dt);
    S.yaw += S.yawVel * dt;

    fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));

    // empuje en ejes locales y rozamiento
    S.vel.addScaledVector(fwd, thr * P.accel * dt);
    S.vel.addScaledVector(right, side * P.accel * 0.7 * dt);
    S.vel.multiplyScalar(Math.max(0, 1 - P.drag * dt));
    // límites por eje local
    let vf = S.vel.dot(fwd),
      vs = S.vel.dot(right);
    vf = THREE.MathUtils.clamp(vf, -P.reverseMax, P.maxSpeed);
    vs = THREE.MathUtils.clamp(vs, -P.strafeMax, P.strafeMax);
    S.vel.copy(fwd).multiplyScalar(vf).addScaledVector(right, vs);

    // altitud
    S.vy += lift * P.climb * dt;
    S.vy -= S.vy * 3 * dt;
    S.vy = THREE.MathUtils.clamp(S.vy, -P.climbMax, P.climbMax);

    const next = S.pos.clone().addScaledVector(S.vel, dt);
    next.y += S.vy * dt;
    const half = WORLD / 2 - 10;
    next.x = THREE.MathUtils.clamp(next.x, -half, half);
    next.z = THREE.MathUtils.clamp(next.z, -half, half);

    // colisión: si el nuevo punto está dentro de un obstáculo más alto que nosotros, rebote
    // (entrar de lado en algo más alto que los patines = choque; si venimos por encima, aterrizamos)
    const floorNext = groundHeightAt(next.x, next.z);
    const wasAbove = S.pos.y - P.minAlt >= floorNext - 0.05;
    if (floorNext > 0 && !wasAbove) {
      S.vel.multiplyScalar(-0.4);
      S.crash = 0.4;
      next.x = S.pos.x;
      next.z = S.pos.z;
    }
    const floor = groundHeightAt(next.x, next.z) + P.minAlt;
    if (next.y < floor) {
      next.y = floor;
      S.vy = Math.max(0, S.vy);
    }
    next.y = Math.min(next.y, P.maxAlt);
    S.pos.copy(next);

    // inclinación visual: morro abajo al acelerar, alabeo al girar/desplazarse
    const tgtPitch = -thr * 0.28 - (vf / P.maxSpeed) * 0.12;
    const tgtRoll = (S.yawVel / P.yawMax) * 0.25 * Math.min(1, Math.abs(vf) / 10 + 0.3) - side * 0.3; // se inclina según el giro real
    S.pitch = THREE.MathUtils.damp(S.pitch, tgtPitch, 4, dt);
    S.roll = THREE.MathUtils.damp(S.roll, tgtRoll, 2.5, dt);
    S.crash = Math.max(0, S.crash - dt);
  }

  // A-10: S/W subir/bajar, R/F acelerar/reducir, A/D viraje con alabeo.
  // Despega y aterriza en la pista: parte de parado, rueda hasta la velocidad de rotación y sube;
  // para aterrizar, baja sobre la pista despacio, toca tierra y frena hasta pararse.
  const GEAR_Y = 1.1,
    ROTATE_SPEED = 28,
    LAND_SPEED = 42;
  let outOfZone = false,
    overRunway = false;
  const onRunwayAt = (x, z) => Math.abs(x - RW.x) < RW.w / 2 + 1 && Math.abs(z - RW.z) < RW.len / 2;
  function stepPlane(dt) {
    const thr = axis((held('KeyR', 'PageDown') ? 1 : 0) - (held('KeyF', 'PageUp') ? 1 : 0), analog.thr);
    let turn = axis((held('KeyA', 'ArrowLeft') ? 1 : 0) - (held('KeyD', 'ArrowRight') ? 1 : 0), analog.turn);
    const lift = axis((held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0), analog.lift); // como una palanca: S tira (sube), W empuja (baja)
    overRunway = onRunwayAt(S.pos.x, S.pos.z);

    if (S.onGround) {
      // rodando por la pista: gas suave, freno fuerte, dirección por la rueda de morro
      S.speed = THREE.MathUtils.clamp(S.speed + (thr > 0 ? 9 : thr < 0 ? -16 : -1.5) * dt, 0, P.maxSpeed);
      S.yawVel = turn * 0.45 * Math.min(1, S.speed / 8);
      S.yaw += S.yawVel * dt;
      S.roll = THREE.MathUtils.damp(S.roll, 0, 6, dt);
      fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
      right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
      S.vel.copy(fwd).multiplyScalar(S.speed);
      S.pos.addScaledVector(S.vel, dt);
      S.pos.y = GEAR_Y;
      S.vy = 0;
      if (!onRunwayAt(S.pos.x, S.pos.z) && S.speed > 3) {
        flashMsg('SALIDA DE PISTA', C.red, 2.5);
        hitPlayer(200);
        return;
      }
      if (lift > 0 && S.speed >= ROTATE_SPEED) {
        S.onGround = false;
        S.vy = 3;
      } // rotación: despega
      S.pitch = THREE.MathUtils.damp(S.pitch, lift > 0 && S.speed > ROTATE_SPEED * 0.8 ? 0.12 : 0, 4, dt);
      return;
    }

    S.speed = THREE.MathUtils.clamp(S.speed + thr * P.accel * dt, P.minSpeed, P.maxSpeed);
    // fuera de la zona de operaciones, vira solo hacia el centro
    const edge = WORLD / 2 - 70;
    outOfZone = Math.abs(S.pos.x) > edge || Math.abs(S.pos.z) > edge;
    if (outOfZone) {
      const want = Math.atan2(S.pos.x, S.pos.z),
        d = Math.atan2(Math.sin(want - S.yaw), Math.cos(want - S.yaw));
      if (Math.abs(d) > 0.2) turn = Math.sign(d);
    }
    const BANK = 1.15; // ~65° de alabeo máximo
    S.roll = THREE.MathUtils.damp(S.roll, turn * BANK, 1.6, dt); // alabeo progresivo: el viraje entra y sale suave
    S.yawVel = (S.roll / BANK) * P.yawMax;
    S.yaw += S.yawVel * dt;
    fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    S.vel.copy(fwd).multiplyScalar(S.speed);
    S.vy = THREE.MathUtils.damp(S.vy, lift * P.climbMax, 2.5, dt);

    const next = S.pos.clone().addScaledVector(S.vel, dt);
    next.y += S.vy * dt;
    const half = WORLD / 2 - 10;
    next.x = THREE.MathUtils.clamp(next.x, -half, half);
    next.z = THREE.MathUtils.clamp(next.z, -half, half);
    const canLand = onRunwayAt(next.x, next.z) && S.speed <= LAND_SPEED && Math.abs(S.roll) < 0.3;
    const top = groundHeightAt(next.x, next.z, 3);
    const floor = canLand ? GEAR_Y : top + P.minAlt;
    if (next.y < floor) {
      if (top > 0 && S.pos.y < top + P.minAlt - 0.3 && S.crash <= 0) {
        hitPlayer(18);
        S.crash = 0.6;
        S.vy = 14;
      } // rozó un edificio o un árbol
      next.y = floor;
      S.vy = Math.max(0, S.vy);
    }
    next.y = Math.min(next.y, P.maxAlt);
    S.pos.copy(next);
    if (canLand && S.pos.y <= GEAR_Y + 0.01) {
      // toma de tierra
      S.onGround = true;
      S.roll = 0;
      S.yawVel = 0;
      noise(0.25, 0.12, 700, 200);
    }
    S.pitch = THREE.MathUtils.damp(S.pitch, (S.vy / P.climbMax) * 0.35, 3, dt);
    S.crash = Math.max(0, S.crash - dt);
  }

  // ================================================================ AUDIO (sintetizado)
  let audio = null,
    rotorFilter = null,
    noiseBuf = null;
  function unlockAudio() {
    if (!settings.sound) return;
    if (audio) {
      if (audio.state !== 'running') audio.resume();
      return;
    }
    try {
      audio = new AudioContext();
      noiseBuf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // zumbido del rotor: ruido grave modulado al ritmo de las palas
      const src = audio.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      rotorFilter = audio.createBiquadFilter();
      rotorFilter.type = 'lowpass';
      rotorFilter.frequency.value = 200;
      const am = audio.createGain();
      am.gain.value = 0.5;
      const lfo = audio.createOscillator();
      lfo.frequency.value = AIRCRAFT === 'a10' ? 45 : 16;
      const depth = audio.createGain();
      depth.gain.value = AIRCRAFT === 'a10' ? 0.06 : 0.45;
      lfo.connect(depth).connect(am.gain);
      const vol = audio.createGain();
      vol.gain.value = 0.22;
      src.connect(rotorFilter).connect(am).connect(vol).connect(audio.destination);
      src.start();
      lfo.start();
    } catch {}
  }
  function noise(sec, vol, tone, toneEnd = tone) {
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime,
      s = audio.createBufferSource(),
      f = audio.createBiquadFilter(),
      g = audio.createGain();
    s.buffer = noiseBuf;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(tone, t);
    f.frequency.exponentialRampToValueAtTime(toneEnd, t + sec);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    s.connect(f).connect(g).connect(audio.destination);
    s.start(t, Math.random() * 1.5, sec);
  }
  function beep(freq, sec, type = 'square', vol = 0.05, freqEnd = freq) {
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime,
      o = audio.createOscillator(),
      g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freqEnd, t + sec);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + sec);
  }

  // ================================================================ PARTÍCULAS
  // Un sistema de puntos con tamaño (en metros) y transparencia por partícula.
  function makeParticles(max, additive) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3),
      col = new Float32Array(max * 3),
      size = new Float32Array(max),
      alpha = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('psize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('palpha', new THREE.BufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: renderer.domElement.height / 2 } },
      vertexShader: `
      attribute vec3 pcolor; attribute float psize; attribute float palpha;
      uniform float scale; varying vec3 vC; varying float vA;
      void main() {
        vC = pcolor; vA = palpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = palpha <= 0.0 ? 0.0 : psize * projectionMatrix[1][1] * scale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `
      varying vec3 vC; varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.1, r));
      }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = additive ? 3 : 2;
    scene.add(points);
    const sys = {
      max,
      pos,
      col,
      size,
      alpha,
      geo,
      mat,
      next: 0,
      vel: new Float32Array(max * 3),
      life: new Float32Array(max),
      maxLife: new Float32Array(max),
      s0: new Float32Array(max),
      s1: new Float32Array(max),
      a0: new Float32Array(max),
      grav: new Float32Array(max),
      drag: new Float32Array(max),
      c0: new Float32Array(max * 3),
      c1: new Float32Array(max * 3),
    };
    return sys;
  }
  const fire = makeParticles(2500, true);
  const smoke = makeParticles(2500, false);
  addEventListener('resize', () => {
    fire.mat.uniforms.scale.value = smoke.mat.uniforms.scale.value = renderer.domElement.height / 2;
  });

  // emit(sistema, posición, velocidad, vida, tamaño inicial→final, alfa, color inicial→final, gravedad, rozamiento)
  function emit(sys, p, v, life, s0, s1, a0, c0, c1 = c0, grav = 0, drag = 0) {
    const i = sys.next;
    sys.next = (sys.next + 1) % sys.max;
    sys.pos.set([p.x, p.y, p.z], i * 3);
    sys.vel.set([v.x, v.y, v.z], i * 3);
    sys.life[i] = sys.maxLife[i] = life;
    sys.s0[i] = s0;
    sys.s1[i] = s1;
    sys.a0[i] = a0;
    sys.c0.set(c0, i * 3);
    sys.c1.set(c1, i * 3);
    sys.grav[i] = grav;
    sys.drag[i] = drag;
  }
  function stepParticles(sys, dt) {
    for (let i = 0; i < sys.max; i++) {
      if (sys.life[i] <= 0) {
        sys.alpha[i] = 0;
        continue;
      }
      sys.life[i] -= dt;
      const t = 1 - Math.max(0, sys.life[i]) / sys.maxLife[i],
        k = Math.max(0, 1 - sys.drag[i] * dt);
      sys.vel[i * 3] *= k;
      sys.vel[i * 3 + 2] *= k;
      sys.vel[i * 3 + 1] = sys.vel[i * 3 + 1] * k - sys.grav[i] * dt;
      for (let a = 0; a < 3; a++) {
        sys.pos[i * 3 + a] += sys.vel[i * 3 + a] * dt;
        sys.col[i * 3 + a] = sys.c0[i * 3 + a] + (sys.c1[i * 3 + a] - sys.c0[i * 3 + a]) * t;
      }
      if (sys.pos[i * 3 + 1] < 0.05) {
        sys.pos[i * 3 + 1] = 0.05;
        sys.vel[i * 3 + 1] *= -0.3;
      }
      sys.size[i] = sys.s0[i] + (sys.s1[i] - sys.s0[i]) * t;
      sys.alpha[i] = sys.a0[i] * (1 - t) * (1 - t * 0.3);
    }
    for (const name of ['position', 'pcolor', 'psize', 'palpha']) sys.geo.attributes[name].needsUpdate = true;
  }

  const _v = new THREE.Vector3(),
    _p = new THREE.Vector3();
  const rv = (s = 1) => (Math.random() * 2 - 1) * s;
  function randomDir(out) {
    do out.set(rv(), rv(), rv());
    while (out.lengthSq() > 1 || out.lengthSq() < 0.01);
    return out.normalize();
  }

  // ================================================================ OBJETIVOS (enemigos)
  const targets = [];
  const tankMat2 = new THREE.MeshStandardMaterial({ color: '#7d7150', roughness: 0.8, metalness: 0.2 });
  const truckMat = new THREE.MeshStandardMaterial({ color: '#6b6e4e', roughness: 0.8 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: '#8f8a66', roughness: 1 });
  const trackMat = new THREE.MeshStandardMaterial({ color: '#2a2823', roughness: 1 });
  const charred = new THREE.MeshStandardMaterial({ color: '#1e1c1a', roughness: 1 });
  const heliMat = new THREE.MeshStandardMaterial({ color: '#5d6648', roughness: 0.7, metalness: 0.2 });
  const samMat = new THREE.MeshStandardMaterial({ color: '#e4e1d4', roughness: 0.5, metalness: 0.2 });
  // detalles de los modelos
  const hubMat = new THREE.MeshStandardMaterial({ color: '#4a4638', roughness: 0.8, metalness: 0.3 });
  const stowMat = new THREE.MeshStandardMaterial({ color: '#5e5a40', roughness: 1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#27323a', roughness: 0.15, metalness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff2c0', emissive: '#ffe08a', emissiveIntensity: 0.8 });
  const redLampMat = new THREE.MeshStandardMaterial({ color: '#ff3b2e', emissive: '#ff2a1a', emissiveIntensity: 1.2 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: 1 });
  const drumMat = new THREE.MeshStandardMaterial({ color: '#3f5a6b', roughness: 0.7, metalness: 0.3 });
  const uniformMat = new THREE.MeshStandardMaterial({ color: '#3d3a2c', roughness: 1 }); // oscuro: contrasta con el terreno
  const vestMat = new THREE.MeshStandardMaterial({ color: '#4f4a33', roughness: 1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#a37b5c', roughness: 1 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#4b4b36', roughness: 0.9 });
  const deadMat = new THREE.MeshStandardMaterial({ color: '#4a4434', roughness: 1 });

  // círculo rojo en el suelo bajo cada objetivo enemigo vivo (soldados y rehenes llevan el suyo propio)
  const targetRingGeos = {},
    targetRingMat = new THREE.MeshBasicMaterial({
      color: '#ff4a3a',
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
  function targetRing(r) {
    const w = A10 ? 0.9 : 0.6,
      key = r.toFixed(1);
    targetRingGeos[key] ??= new THREE.RingGeometry(r + 1.2, r + 1.2 + w, 40);
    const m = new THREE.Mesh(targetRingGeos[key], targetRingMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.07;
    m.renderOrder = 8;
    return m;
  }
  function addTarget(group, x, z, rot, info) {
    mergeStatic(group, new Set(Object.values(info).filter(v => v?.isObject3D)));
    group.position.set(x, 0, z);
    group.rotation.y = rot;
    group.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    if (!info.mark) {
      info.mark = targetRing(info.r);
      group.add(info.mark);
    }
    scene.add(group);
    const t = { group, alive: true, burn: 0, smokeAcc: 0, fireCd: 2 + Math.random() * 3, ...info, maxHp: info.hp };
    targets.push(t);
    return t;
  }
  // Los modelos se arman con muchas piezas pequeñas; las fijas se funden en una malla por material y por
  // grupo móvil (casco, torreta, cañones…), así un tanque detallado cuesta unas pocas llamadas de dibujo.
  // keep: piezas que el juego mueve o cambia por separado (banderas, antenas giratorias…).
  function mergeStatic(root, keep) {
    const parents = [];
    root.traverse(o => {
      if (!o.isMesh) parents.push(o);
    });
    for (const parent of parents) {
      const buckets = new Map();
      for (const c of parent.children)
        if (c.isMesh && !keep.has(c) && !c.children.length && c.geometry.index) {
          if (!buckets.has(c.material)) buckets.set(c.material, []);
          buckets.get(c.material).push(c);
        }
      for (const [mat, meshes] of buckets) {
        if (meshes.length < 2) continue;
        const pos = [],
          nor = [],
          uv = [],
          idx = [];
        for (const m of meshes) {
          m.updateMatrix();
          const geo = m.geometry.clone().applyMatrix4(m.matrix),
            base = pos.length / 3;
          pos.push(...geo.attributes.position.array);
          nor.push(...geo.attributes.normal.array);
          uv.push(...geo.attributes.uv.array);
          for (const i of geo.index.array) idx.push(i + base);
          geo.dispose();
          m.geometry.dispose();
          parent.remove(m);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        parent.add(new THREE.Mesh(geo, mat));
      }
    }
  }
  // cilindro; axis 'x' o 'z' lo tumba en ese eje
  function cyl(rt, rb, h, seg, mat, x, y, z, parent, axis) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  // tren de rodaje de un vehículo de cadenas (cadena, guardabarros, ruedas y rueda tractora)
  function tracks(g, halfW, len, y0, mat) {
    for (const s of [-1, 1]) {
      box(0.62, 0.72, len, trackMat, s * halfW, 0.4, 0, g);
      box(0.72, 0.07, len + 0.3, mat, s * halfW, y0, 0, g);
      const n = Math.round(len / 0.8);
      for (let i = 0; i < n; i++)
        cyl(
          0.27,
          0.27,
          0.06,
          10,
          hubMat,
          s * (halfW + 0.33),
          0.36,
          -len / 2 + 0.45 + (i * (len - 0.9)) / (n - 1),
          g,
          'x',
        );
      cyl(0.2, 0.2, 0.08, 8, hubMat, s * (halfW + 0.33), 0.55, -len / 2 + 0.1, g, 'x');
    }
  }
  function box(w, h, d, mat, x, y, z, parent) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function makeTank(x, z, rot) {
    x *= MX;
    rot *= MX;
    const g = new THREE.Group();
    box(2.5, 0.72, 4.4, tankMat2, 0, 0.84, 0.1, g); // casco
    box(2.5, 0.5, 0.95, tankMat2, 0, 0.78, -2.4, g).rotation.x = -0.55; // glacis inclinado
    tracks(g, 1.42, 4.9, 0.86, tankMat2);
    for (const s of [-1, 1]) {
      box(0.5, 0.32, 0.9, stowMat, s * 0.95, 1.36, 1.25, g); // cajones
      cyl(0.09, 0.09, 0.32, 6, trackMat, s * 0.7, 0.98, 2.42, g, 'z'); // escapes
      box(0.24, 0.12, 0.06, lampMat, s * 0.95, 1.08, -2.64, g); // faros
    }
    box(1.6, 0.05, 1.1, trackMat, 0, 1.22, 1.75, g); // rejilla del motor
    cyl(0.22, 0.22, 1.5, 8, stowMat, 0, 1.4, 2.25, g, 'x'); // bidón de cola
    const turret = new THREE.Group();
    turret.position.y = 1.2;
    g.add(turret);
    box(1.8, 0.62, 2.0, tankMat2, 0, 0.31, 0.15, turret);
    box(1.5, 0.48, 0.85, tankMat2, 0, 0.3, 1.55, turret); // cesta trasera
    box(1.55, 0.3, 0.5, stowMat, 0, 0.66, 1.75, turret); // equipaje en la cesta
    box(0.72, 0.52, 0.38, tankMat2, 0, 0.36, -0.95, turret); // mantelete
    cyl(0.3, 0.34, 0.26, 10, tankMat2, 0.45, 0.74, 0.35, turret); // cúpula del jefe
    cyl(0.24, 0.24, 0.05, 10, trackMat, 0.45, 0.88, 0.35, turret); // escotilla
    box(0.06, 0.07, 0.75, trackMat, 0.45, 0.98, 0.05, turret); // ametralladora
    box(0.6, 0.05, 0.4, tankMat2, -0.42, 0.64, 0.5, turret); // escotilla del cargador
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        // lanzafumígenos
        const l = cyl(0.06, 0.06, 0.26, 6, trackMat, s * (0.68 + i * 0.12), 0.5, -0.82, turret, 'z');
        l.rotation.y = s * 0.5;
      }
    box(0.025, 1.7, 0.025, trackMat, -0.62, 1.45, 1.4, turret); // antena
    const barrel = cyl(0.11, 0.13, 3.2, 8, trackMat, 0, 0.4, -2.6, turret, 'z');
    cyl(0.17, 0.17, 0.5, 8, trackMat, 0, 0.4, -2.5, turret, 'z'); // evacuador de humos
    cyl(0.16, 0.16, 0.3, 8, trackMat, 0, 0.4, -4.1, turret, 'z'); // freno de boca
    return addTarget(g, x, z, rot, {
      kind: 'tanque',
      hp: 160,
      r: 2.6,
      h: 2.2,
      turret,
      muzzle: new THREE.Vector3(0, 0.4, -4.3),
    });
  }
  function makeTruck(x, z, rot, speed = 0) {
    x *= MX;
    rot *= MX;
    const g = new THREE.Group();
    box(2.0, 0.32, 6.6, trackMat, 0, 0.66, -0.3, g); // chasis
    box(2.2, 1.45, 1.7, truckMat, 0, 1.55, -2.05, g); // cabina
    box(2.15, 0.8, 0.95, truckMat, 0, 1.15, -3.3, g); // capó
    box(2.04, 0.5, 0.06, glassMat, 0, 1.95, -2.92, g); // parabrisas
    for (const s of [-1, 1]) {
      box(0.06, 0.45, 0.9, glassMat, s * 1.11, 1.95, -2.15, g); // ventanillas
      box(0.3, 0.18, 0.05, lampMat, s * 0.78, 1.2, -3.79, g); // faros
      box(0.05, 0.32, 0.05, trackMat, s * 1.28, 1.95, -2.85, g); // retrovisores
      box(0.5, 0.06, 1.0, truckMat, s * 0.92, 0.95, -3.3, g); // guardabarros
      cyl(0.28, 0.28, 0.9, 10, truckMat, s * 1.1, 0.95, -0.75, g, 'z'); // depósitos
    }
    box(1.3, 0.5, 0.05, trackMat, 0, 1.2, -3.79, g); // rejilla
    box(2.4, 0.22, 0.22, trackMat, 0, 0.62, -3.85, g); // parachoques
    cyl(0.08, 0.08, 1.5, 6, trackMat, 0.95, 2.4, -1.25, g); // escape vertical
    cyl(0.45, 0.45, 0.3, 12, trackMat, 0, 1.0, -1.05, g, 'x'); // rueda de repuesto
    box(2.42, 0.55, 4.1, truckMat, 0, 1.08, 1.05, g); // caja
    box(2.36, 1.55, 4.0, canvasMat, 0, 2.1, 1.05, g); // lona
    for (let i = 0; i < 5; i++) box(2.44, 0.07, 0.1, stowMat, 0, 2.89, -0.85 + i * 0.95, g); // arcos de la lona
    for (const zz of [-2.4, 0.5, 2.3])
      for (const s of [-1, 1]) {
        cyl(0.45, 0.45, 0.36, 12, trackMat, s * 1.05, 0.45, zz, g, 'x');
        cyl(0.22, 0.22, 0.38, 8, hubMat, s * 1.05, 0.45, zz, g, 'x');
      }
    return addTarget(g, x, z, rot, { kind: 'camión', hp: 50, r: 2.2, h: 2.9, speed });
  }
  // Antiaéreo autopropulsado: cuatro cañones que siguen al helicóptero y radar giratorio
  function makeAA(x, z, rot) {
    x *= MX;
    rot *= MX;
    const g = new THREE.Group();
    box(2.4, 0.78, 4.2, tankMat2, 0, 0.72, 0, g);
    box(2.4, 0.4, 0.8, tankMat2, 0, 0.7, -2.3, g).rotation.x = -0.5;
    tracks(g, 1.32, 4.4, 0.78, tankMat2);
    for (const s of [-1, 1]) {
      box(0.22, 0.1, 0.06, lampMat, s * 0.9, 0.95, -2.5, g);
      box(0.5, 0.35, 1.3, stowMat, s * 0.92, 1.28, 1.4, g);
    }
    const turret = new THREE.Group();
    turret.position.y = 1.1;
    g.add(turret);
    box(2.1, 0.85, 2.0, tankMat2, 0, 0.42, 0.15, turret);
    box(1.7, 0.3, 1.5, tankMat2, 0, 0.98, 0.35, turret); // techo
    for (const s of [-1, 1]) box(0.3, 0.6, 1.2, stowMat, s * 1.18, 0.45, 0.1, turret); // cajas de munición
    cyl(0.25, 0.25, 0.06, 10, trackMat, -0.45, 1.15, 0.6, turret); // escotilla
    box(0.025, 1.3, 0.025, trackMat, 0.75, 1.6, 1.0, turret); // antena
    const guns = new THREE.Group();
    guns.position.set(0, 0.6, -0.75);
    turret.add(guns);
    for (const s of [-1, 1]) box(0.42, 0.42, 0.7, tankMat2, s * 0.5, 0, -0.2, guns); // cunas de los cañones
    for (const dx of [-0.6, -0.4, 0.4, 0.6]) {
      cyl(0.05, 0.06, 1.9, 6, trackMat, dx, 0, -0.9, guns, 'z');
      cyl(0.075, 0.075, 0.18, 6, trackMat, dx, 0, -1.8, guns, 'z'); // bocachas
    }
    box(0.08, 0.5, 0.08, trackMat, 0, 1.25, 0.8, turret);
    const radar = new THREE.Group();
    radar.position.set(0, 1.55, 0.8);
    turret.add(radar);
    box(1.1, 0.55, 0.06, trackMat, 0, 0, 0, radar);
    for (const dx of [-0.35, 0, 0.35]) box(0.04, 0.5, 0.12, hubMat, dx, 0, -0.06, radar);
    return addTarget(g, x, z, rot, {
      kind: 'antiaéreo',
      hp: 110,
      r: 2.4,
      h: 2.8,
      turret,
      guns,
      radar,
      burst: 0,
      burstT: 0,
    });
  }
  // Lanzadera SAM: camión con dos misiles en un raíl que gira y se eleva hacia la aeronave.
  // Lanza misiles guiados que te persiguen; las bengalas (X) los desvían.
  function samMissileMesh(parent) {
    const m = new THREE.Group();
    cyl(0.2, 0.2, 3.6, 10, samMat, 0, 0, 0, m, 'z');
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 10), samMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -2.15;
    m.add(nose);
    for (const a of [0, Math.PI / 2]) box(0.04, 0.9, 0.5, trackMat, 0, 0, 1.5, m).rotation.z = a;
    parent.add(m);
    return m;
  }
  function makeSAM(x, z, rot) {
    x *= MX;
    rot *= MX;
    const g = new THREE.Group();
    box(2.4, 0.5, 6.2, trackMat, 0, 0.85, 0, g); // chasis
    box(2.4, 0.7, 4.0, truckMat, 0, 1.35, 0.9, g); // plataforma
    box(2.3, 1.4, 1.7, truckMat, 0, 1.8, -2.35, g); // cabina
    box(2.1, 0.45, 0.06, glassMat, 0, 2.15, -3.22, g);
    for (const s of [-1, 1]) {
      box(0.26, 0.16, 0.05, lampMat, s * 0.8, 1.3, -3.22, g);
      box(0.15, 0.9, 0.15, tankMat2, s * 1.3, 0.6, 2.6, g); // gatos estabilizadores
      for (const zz of [-2.3, -0.9, 0.9, 2.3]) {
        cyl(0.5, 0.5, 0.4, 12, trackMat, s * 1.2, 0.5, zz, g, 'x');
        cyl(0.24, 0.24, 0.42, 8, hubMat, s * 1.2, 0.5, zz, g, 'x');
      }
    }
    const dish = new THREE.Group(); // radar de guiado sobre la cabina
    dish.position.set(0, 2.75, -2.4);
    g.add(dish);
    box(1.3, 0.6, 0.08, trackMat, 0, 0.1, 0, dish);
    const launcher = new THREE.Group();
    launcher.position.set(0, 1.85, 1.3);
    g.add(launcher);
    cyl(0.6, 0.7, 0.4, 12, tankMat2, 0, 0, 0, launcher);
    const rail = new THREE.Group();
    rail.position.y = 0.45;
    rail.rotation.x = 0.45;
    launcher.add(rail);
    box(1.5, 0.15, 4.2, tankMat2, 0, 0, 0, rail);
    const missiles = [-0.42, 0.42].map(dx => {
      const m = samMissileMesh(rail);
      m.position.set(dx, 0.3, 0);
      return m;
    });
    return addTarget(g, x, z, rot, {
      kind: 'sam',
      hp: 120,
      r: 2.8,
      h: 3.6,
      launcher,
      rail,
      missiles,
      dish,
      fireCd: 4 + Math.random() * 4,
      reload: 0,
    });
  }
  // Helicóptero enemigo: patrulla en círculos y, si te ve, se acerca, te rodea y dispara ráfagas
  function makeHeli(x, z, rot) {
    x *= MX;
    const g = new THREE.Group();
    const body = new THREE.Group();
    g.add(body);
    box(1.7, 1.7, 4.6, heliMat, 0, 0, 0, body); // fuselaje
    box(1.5, 1.1, 1.8, glassMat, 0, 0.25, -2.9, body); // cabina
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.4, 8), heliMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, -0.2, -4.4);
    body.add(nose);
    box(1.4, 0.6, 2.4, heliMat, 0, 1.1, 0.3, body); // motores
    box(0.55, 0.6, 5.6, heliMat, 0, 0.35, 5, body); // botalón de cola
    box(0.14, 1.7, 1.1, heliMat, 0, 1.0, 7.6, body); // deriva
    box(2.2, 0.1, 0.7, heliMat, 0, 0.5, 6.8, body); // estabilizador
    box(4.6, 0.14, 0.9, heliMat, 0, -0.25, 0.3, body); // alas cortas
    for (const s of [-1, 1]) cyl(0.26, 0.26, 1.5, 8, trackMat, s * 2.0, -0.55, 0.2, body, 'z'); // contenedores de cohetes
    box(0.9, 0.12, 2.2, trackMat, 0, -0.95, -0.2, body); // patines
    cyl(0.09, 0.09, 0.6, 6, trackMat, 0, -0.7, -3.9, body, 'z'); // cañón de morro
    cyl(0.12, 0.12, 0.6, 6, trackMat, 0, 1.7, 0.3, body); // mástil
    const rotor = new THREE.Group();
    rotor.position.y = 2.0;
    body.add(rotor);
    for (let i = 0; i < 3; i++) box(0.38, 0.06, 9.6, trackMat, 0, 0, 0, rotor).rotation.y = (i * Math.PI) / 3;
    const tail = new THREE.Group();
    tail.position.set(0.3, 1.3, 7.8);
    body.add(tail);
    for (let i = 0; i < 2; i++) box(0.05, 1.8, 0.22, trackMat, 0, 0, 0, tail).rotation.x = (i * Math.PI) / 2;
    const t = addTarget(g, x, z, 0, {
      kind: 'helicóptero',
      hp: 90,
      r: 4.5,
      h: 3.4,
      air: true,
      body,
      rotor,
      tail,
      ang: rot,
      alt: 26 + Math.random() * 14,
      vx: 0,
      vz: 0,
      fireCd: 3,
      burst: 0,
      burstT: 0,
    });
    g.position.y = t.alt;
    return t;
  }
  // Soldado: patrulla cerca de su posición y dispara al helicóptero si lo tiene a tiro
  // marcador en el suelo bajo cada soldado vivo, visible desde cualquier altura
  const soldierMarkGeo = new THREE.RingGeometry(A10 ? 2.0 : 1.3, A10 ? 2.7 : 1.8, 24);
  const soldierFillGeo = new THREE.CircleGeometry(A10 ? 2.0 : 1.3, 24);
  const soldierFillMat = new THREE.MeshBasicMaterial({
    color: '#ff4a3a',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const soldierMarkMat = new THREE.MeshBasicMaterial({
    color: '#ff4a3a',
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  function makeSoldier(x, z) {
    x *= MX;
    const g = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(1.35);
    g.add(body); // algo exagerado para que se vean desde el aire
    const mark = new THREE.Mesh(soldierMarkGeo, soldierMarkMat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.y = 0.06;
    mark.renderOrder = 8;
    g.add(mark);
    mark.add(new THREE.Mesh(soldierFillGeo, soldierFillMat));
    const legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.13, 0.85, 0);
      body.add(leg);
      box(0.17, 0.85, 0.2, uniformMat, 0, -0.42, 0, leg);
      legs.push(leg);
    }
    box(0.5, 0.65, 0.3, uniformMat, 0, 1.18, 0, body);
    box(0.54, 0.34, 0.36, vestMat, 0, 1.28, 0, body);
    for (const s of [-1, 1]) box(0.13, 0.55, 0.15, uniformMat, s * 0.33, 1.2, -0.12, body).rotation.x = -0.9;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
    head.position.y = 1.65;
    body.add(head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), helmetMat);
    helmet.position.y = 1.68;
    body.add(helmet);
    box(0.06, 0.09, 0.85, trackMat, 0.12, 1.3, -0.42, body); // fusil
    return addTarget(g, x, z, Math.random() * 6.28, {
      kind: 'soldado',
      hp: 10,
      r: 0.8,
      h: 2.4,
      legs,
      body,
      mark,
      home: { x, z },
      goal: null,
      walk: 0,
      fireCd: 1 + Math.random() * 3,
    });
  }
  function makeSquad(cx, cz, n) {
    for (let i = 0; i < n; i++) makeSoldier(cx + rv(6), cz + rv(6));
  }

  // grupo de tanques al norte, convoy en el desierto, camiones por la carretera, antiaéreos y pelotones

  function hitTarget(p, extra = 0) {
    for (const t of targets) {
      if (!t.alive || !t.group.visible) continue;
      const dx = p.x - t.group.position.x,
        dz = p.z - t.group.position.z;
      const by = t.air ? t.group.position.y - 1.6 : 0; // los helicópteros vuelan
      if (dx * dx + dz * dz < (t.r + extra) ** 2 && p.y < by + t.h + extra && p.y > by - extra - 0.5) return t;
    }
    return null;
  }
  function damage(t, amount) {
    if (!t.alive) return;
    t.hp -= amount;
    if (t.hp <= 0) destroyTarget(t);
  }
  function damageArea(p, radius, amount) {
    for (const t of targets) {
      if (!t.alive || !t.group.visible) continue;
      const d = Math.hypot(p.x - t.group.position.x, p.z - t.group.position.z) - t.r;
      const by = t.air ? t.group.position.y - 1.6 : 0;
      if (d < radius && p.y < by + t.h + radius && p.y > by - radius)
        damage(t, amount * (1 - (Math.max(0, d) / radius) * 0.6));
    }
  }
  // quiet: sin explosión, avisos ni fuego (al restaurar una misión tras cambiar de aeronave)
  function destroyTarget(t, quiet = false) {
    t.alive = false;
    t.mark.visible = false;
    if (t.kind === 'rehén') {
      // fuego amigo
      t.state = 'lost';
      t.mark.visible = false;
      t.group.rotation.x = Math.PI / 2;
      t.group.position.y = 0.18;
      t.group.traverse(o => {
        if (o.isMesh) o.material = deadMat;
      });
      if (quiet) return;
      flashMsg('REHÉN ABATIDO', C.red, 2.5);
      beep(300, 0.4, 'sawtooth', 0.04, 120);
      return;
    }
    kills++;
    if (t.kind === 'soldado') {
      // cae al suelo
      t.mark.visible = false;
      t.group.rotation.x = Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
      t.group.position.y = 0.18;
      t.group.traverse(o => {
        if (o.isMesh) o.material = deadMat;
      });
      if (quiet) return;
      _p.copy(t.group.position).setY(0.5);
      for (let i = 0; i < 6; i++)
        emit(smoke, _p, _v.set(rv(1.5), 1 + Math.random() * 1.5, rv(1.5)), 0.8, 0.5, 1.6, 0.5, [0.75, 0.66, 0.5]);
      return;
    }
    if (t.air) {
      // el helicóptero cae y arde en el suelo
      if (!quiet) explode(t.group.position.clone(), 2, false);
      t.group.position.y = groundHeightAt(t.group.position.x, t.group.position.z, 0) + 0.9;
      t.mark.position.y = 0.07;
      t.body.rotation.set(0.25, 0, 1.2);
      t.rotor.rotation.z = 0.4;
      t.air = false;
    }
    t.burn = quiet ? 0 : (t.burnTime ?? 10);
    t.group.traverse(o => {
      if (o.isMesh) o.material = charred;
    });
    if (t.obstacle) t.obstacle.h = t.kind === 'edificio' ? 1.8 : t.h * 0.4;
    if (t.kind === 'edificio') {
      t.group.scale.y = 0.38;
      t.flag.visible = false;
    } else if (t.kind === 'refinería') t.group.scale.y = 0.45;
    else if (t.kind === 'radar') {
      t.dish.rotation.set(1.1, 0, 0.5);
      t.dish.position.set(2, 1.5, 2.5);
      if (!quiet) flashMsg('RADAR DESTRUIDO · ANTIAÉREOS SIN GUÍA', C.grn, 4);
    }
    if (t.turret) {
      t.turret.rotation.set(rv(0.5), rv(1.5), rv(0.4));
      t.turret.position.y += 0.6;
    }
    if (!t.obstacle) t.group.rotation.z += rv(0.08);
    if (quiet) return;
    _p.copy(t.group.position).setY(Math.min(t.fireY ?? 1.2, 4));
    explode(_p, t.boom ?? (t.kind === 'camión' ? 1.2 : 1.6), false);
    if (t.kind === 'refinería') damageArea(_p, 10, 100); // reacción en cadena entre depósitos
  }

  // ================================================================ FUEGO ENEMIGO Y BLINDAJE DEL JUGADOR
  Object.assign(S, { armor: 100, dead: false, deadTimer: 0 });
  let hitFlash = 0,
    threat = false,
    warnT = 0,
    losses = 0;
  const enemyTracerMat = new THREE.MeshBasicMaterial({ color: '#ff8a3a' });
  const shellGeo = new THREE.BoxGeometry(0.22, 0.22, 1.4);
  const enemyBullets = Array.from({ length: 140 }, () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.8), enemyTracerMat);
    m.visible = false;
    scene.add(m);
    return { m, vel: new THREE.Vector3(), life: 0, dmg: 0, shell: false };
  });
  const angleTo = (a, target, maxStep) => {
    const d = THREE.MathUtils.euclideanModulo(target - a + Math.PI, Math.PI * 2) - Math.PI;
    return a + THREE.MathUtils.clamp(d, -maxStep, maxStep);
  };
  const angleDiff = (a, b) => Math.abs(THREE.MathUtils.euclideanModulo(a - b + Math.PI, Math.PI * 2) - Math.PI);

  function enemyShoot(from, speed, spread, dmg, shell = false) {
    const b = enemyBullets.find(b => b.life <= 0);
    if (!b) return;
    const tt = from.distanceTo(S.pos) / speed; // apunta adelantándose a tu movimiento
    _v.set(S.pos.x + S.vel.x * tt * 0.8, S.pos.y + S.vy * tt * 0.8 + 0.3, S.pos.z + S.vel.z * tt * 0.8)
      .sub(from)
      .normalize();
    _v.x += rv(spread);
    _v.y += rv(spread);
    _v.z += rv(spread);
    b.m.geometry = shell ? shellGeo : tracerGeo;
    b.m.position.copy(from);
    b.vel.copy(_v.normalize()).multiplyScalar(speed);
    b.life = tt + 0.8;
    b.dmg = dmg;
    b.shell = shell;
    b.m.visible = true;
    emit(fire, from, _v.set(0, 0, 0), 0.06, shell ? 2.2 : 0.8, 0.3, 1, [1, 0.8, 0.4]);
  }

  function hitPlayer(dmg) {
    if (S.dead) return;
    dmg *= D().dmg;
    S.armor -= dmg;
    hitFlash = Math.min(1, hitFlash + 0.2 + dmg * 0.04);
    shake = Math.max(shake, 0.12 + dmg * 0.03);
    noise(0.09, 0.14, 4500, 1200);
    for (let i = 0; i < 5; i++)
      emit(
        fire,
        S.pos,
        randomDir(_v).multiplyScalar(8).add(S.vel),
        0.25,
        0.4,
        0.1,
        1,
        [1, 0.9, 0.5],
        [1, 0.4, 0.1],
        15,
      );
    if (S.armor <= 0) {
      S.armor = 0;
      S.dead = true;
      S.deadTimer = 4;
      losses++;
      for (const t of targets)
        if (t.kind === 'rehén' && t.state === 'aboard') {
          t.state = 'lost';
          t.alive = false;
        }
      if (aboard) flashMsg(`${aboard} REHENES PERDIDOS`, C.red, 3);
      aboard = 0;
      explode(S.pos.clone(), 2.2, false);
      heli.visible = false;
      S.vel.set(0, 0, 0);
      S.vy = 0;
    }
  }
  function respawn() {
    Object.assign(S, { dead: false, armor: 100, vy: 0, yaw: 0, yawVel: 0, pitch: 0, roll: 0, speed: 0, onGround: A10 });
    S.pos.copy(START);
    S.vel.set(0, 0, 0);
    Object.assign(ammo, AMMO_MAX);
    heli.visible = true;
    beep(440, 0.15, 'square', 0.05, 880);
  }

  const _w = new THREE.Vector3();
  function heliStep(t, dt, dist, yawTo, safe) {
    const gp = t.group.position;
    t.rotor.rotation.y += dt * 30;
    t.tail.rotation.x += dt * 45;
    // con la aeronave cerca (y fuera de la base) la rodea a ~110 m; si no, patrulla en círculo
    const engage = !S.dead && !safe && dist < 320;
    t.ang += dt * (engage ? 0.3 : 0.15);
    const cx = engage ? S.pos.x : t.home.x,
      cz = engage ? S.pos.z : t.home.z,
      R = engage ? 110 : 140;
    const hx = cx + Math.cos(t.ang) * R - gp.x,
      hz = cz + Math.sin(t.ang) * R - gp.z,
      hd = Math.hypot(hx, hz) || 1,
      sp = Math.min(24, hd * 0.6);
    t.vx = THREE.MathUtils.damp(t.vx, (hx / hd) * sp, 1.2, dt);
    t.vz = THREE.MathUtils.damp(t.vz, (hz / hd) * sp, 1.2, dt);
    gp.x += t.vx * dt;
    gp.z += t.vz * dt;
    const floor = groundHeightAt(gp.x, gp.z, 4) + 12;
    gp.y = Math.max(floor, THREE.MathUtils.damp(gp.y, engage ? Math.max(18, S.pos.y + 6) : t.alt, 0.8, dt));
    t.group.rotation.y = angleTo(t.group.rotation.y, engage ? yawTo : Math.atan2(-t.vx, -t.vz), 1.4 * dt);
    // morro abajo al avanzar e inclinación en los giros
    const c = Math.cos(t.group.rotation.y),
      sn = Math.sin(t.group.rotation.y);
    const fwdV = -t.vx * sn - t.vz * c,
      sideV = t.vx * c - t.vz * sn;
    t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, -fwdV * 0.007, 3, dt);
    t.body.rotation.z = THREE.MathUtils.damp(t.body.rotation.z, -sideV * 0.01, 3, dt);
    t.mark.position.y = 0.07 - gp.y; // el aro rojo se queda en el suelo, bajo el helicóptero
    const dist3 = Math.hypot(dist, S.pos.y - gp.y);
    if (engage && dist3 < 230) {
      threat = true;
      if ((t.fireCd -= dt) <= 0 && angleDiff(t.group.rotation.y, yawTo) < 0.3) {
        t.burst = 7;
        t.fireCd = (3 + Math.random() * 2) * D().rate;
      }
    }
    if (t.burst > 0 && (t.burstT -= dt) <= 0) {
      t.burstT = 0.09;
      t.burst--;
      t.group.updateMatrixWorld(true);
      t.body.localToWorld(_w.set(0, -0.7, -4.3));
      enemyShoot(_w, 140, 0.05 * D().acc, 3);
      noise(0.05, 0.05 * THREE.MathUtils.clamp(1.4 - dist3 / 150, 0.3, 1), 2800, 900);
    }
  }

  // ---- Misiles SAM y bengalas ----
  const samMissiles = [],
    flares = [];
  let flareCd = 0,
    samWarnT = 0;
  function launchSam(src) {
    src.updateMatrixWorld(true);
    const pos = src.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(src.getWorldQuaternion(new THREE.Quaternion()));
    src.visible = false;
    const obj = new THREE.Group();
    samMissileMesh(obj);
    obj.position.copy(pos);
    scene.add(obj);
    samMissiles.push({ obj, pos, dir, speed: 30, life: 11, decoy: null });
    noise(0.6, 0.12, 700, 200);
    for (let i = 0; i < 10; i++) emit(smoke, pos, _v.set(rv(4), rv(2) + 1, rv(4)), 1.5, 1.2, 4, 0.6, [0.85, 0.84, 0.8]);
  }
  // X: suelta un par de bengalas; cada misil que te persigue puede irse tras ellas
  function dropFlares() {
    if (S.dead || flareCd > 0 || ammo.flare <= 0) return;
    ammo.flare--;
    flareCd = 0.45;
    for (const k of [-1, 1]) {
      const vel = S.vel
        .clone()
        .multiplyScalar(0.4)
        .add(_v.set(k * 7 + rv(2), -3, rv(4)));
      flares.push({ pos: S.pos.clone().add(_v.set(0, -1.2, 0)), vel, life: 3.2 });
    }
    noise(0.25, 0.09, 2200, 500);
    for (const m of samMissiles)
      if (!m.decoy && m.pos.distanceTo(S.pos) < 900 && Math.random() < D().flare) m.decoy = flares[flares.length - 1];
  }
  function samStep(dt) {
    flareCd -= dt;
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i];
      f.life -= dt;
      f.vel.y -= 5 * dt;
      f.vel.multiplyScalar(1 - 0.6 * dt);
      f.pos.addScaledVector(f.vel, dt);
      emit(fire, f.pos, _v.set(0, 0, 0), 0.25, 1.6, 0.4, 1, [1, 1, 0.85], [1, 0.6, 0.2]);
      if (Math.random() < 0.5) emit(smoke, f.pos, _v.set(rv(0.5), 0.5, rv(0.5)), 1.4, 0.4, 1.8, 0.35, [0.9, 0.9, 0.88]);
      if (f.life <= 0) flares.splice(i, 1);
    }
    for (let i = samMissiles.length - 1; i >= 0; i--) {
      const m = samMissiles[i];
      m.life -= dt;
      m.speed = Math.min(110, m.speed + 70 * dt);
      const goal = m.decoy ? m.decoy.pos : S.dead ? null : S.pos;
      if (goal) m.dir.lerp(_v.copy(goal).sub(m.pos).normalize(), Math.min(1, 1.9 * dt)).normalize();
      m.pos.addScaledVector(m.dir, m.speed * dt);
      m.obj.position.copy(m.pos);
      m.obj.lookAt(m.pos.x + m.dir.x, m.pos.y + m.dir.y, m.pos.z + m.dir.z);
      m.obj.rotateY(Math.PI); // el modelo mira hacia -z
      _p.copy(m.pos).addScaledVector(m.dir, -2);
      emit(smoke, _p, _v.set(rv(0.5), rv(0.5) + 0.3, rv(0.5)), 2.2, 0.7, 3, 0.55, [0.92, 0.91, 0.88]);
      emit(fire, _p, _v.copy(m.dir).multiplyScalar(-10), 0.08, 1, 0.3, 1, [1, 0.85, 0.5], [1, 0.4, 0.1]);
      const ground = groundHeightAt(m.pos.x, m.pos.z, 0);
      const hit = !m.decoy && !S.dead && m.pos.distanceTo(S.pos) < 4.5;
      if (hit || m.pos.y < ground + 0.3 || m.life <= 0 || (m.decoy && m.pos.distanceTo(m.decoy.pos) < 4)) {
        if (hit) hitPlayer(32);
        explode(m.pos.clone(), 1.4, false);
        scene.remove(m.obj);
        samMissiles.splice(i, 1);
      }
    }
    // aviso: pitido rápido mientras un misil te persigue
    if (samMissiles.some(m => !m.decoy) && !S.dead && (samWarnT -= dt) <= 0) {
      samWarnT = 0.22;
      beep(1600, 0.06, 'square', 0.035);
    }
  }
  const samIncoming = () => !S.dead && samMissiles.some(m => !m.decoy);

  function enemiesStep(dt) {
    if (S.dead && (S.deadTimer -= dt) <= 0) respawn();
    threat = false;
    const safe = Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < SAFE_RADIUS;
    for (const t of targets) {
      if (!t.alive) continue;
      const gp = t.group.position;
      const dx = S.pos.x - gp.x,
        dz = S.pos.z - gp.z,
        dist = Math.hypot(dx, dz),
        dist3 = Math.hypot(dist, S.pos.y);
      const yawTo = Math.atan2(-dx, -dz); // mismo convenio que el rumbo del Apache
      if (t.kind === 'helicóptero') {
        heliStep(t, dt, dist, yawTo, safe);
        continue;
      }
      if (safe && t.kind !== 'soldado') continue;

      if (t.kind === 'sam') {
        // gira el raíl hacia la aeronave y lanza un misil cada pocos segundos si la tiene a tiro
        const inRange = !S.dead && dist3 < 480 && S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > 5;
        t.dish.rotation.y += dt * 2.5;
        t.launcher.rotation.y = angleTo(t.launcher.rotation.y, inRange ? yawTo - t.group.rotation.y : 0, 1.2 * dt);
        t.rail.rotation.x = THREE.MathUtils.damp(
          t.rail.rotation.x,
          inRange ? 0.35 + Math.atan2(S.pos.y, dist) : 0.45,
          2,
          dt,
        );
        if (t.missiles.every(m => !m.visible) && (t.reload += dt) > 18) {
          t.missiles.forEach(m => (m.visible = true));
          t.reload = 0;
        }
        if (inRange) {
          threat = true;
          const ready = t.missiles.find(m => m.visible);
          if ((t.fireCd -= dt) <= 0 && ready && angleDiff(t.launcher.rotation.y, yawTo - t.group.rotation.y) < 0.2) {
            launchSam(ready);
            t.fireCd = (8 + Math.random() * 4) * D().sam;
          }
        }
        continue;
      }

      if (t.kind === 'antiaéreo') {
        const guided = radarUp(),
          inRange = !S.dead && dist3 < (guided ? 115 : 70);
        const want = inRange ? yawTo - t.group.rotation.y : t.turret.rotation.y + 0.6;
        t.turret.rotation.y = angleTo(t.turret.rotation.y, want, 1.8 * dt);
        t.guns.rotation.x = THREE.MathUtils.damp(
          t.guns.rotation.x,
          inRange ? Math.atan2(S.pos.y - 2, dist) : 0.3,
          3,
          dt,
        );
        t.radar.rotation.y += dt * 4;
        if (inRange) {
          threat = true;
          const aimed = angleDiff(t.turret.rotation.y, yawTo - t.group.rotation.y) < 0.12;
          if ((t.fireCd -= dt) <= 0 && aimed) {
            t.burst = 9;
            t.fireCd = (3 + Math.random() * 1.5) * D().rate;
          }
        }
        if (t.burst > 0 && (t.burstT -= dt) <= 0) {
          t.burstT = 0.08;
          t.burst--;
          t.group.updateMatrixWorld(true);
          t.guns.localToWorld(_w.set(t.burst % 2 ? -0.5 : 0.5, 0, -1.9));
          enemyShoot(_w, 150, (guided ? 0.03 : 0.09) * D().acc, 3);
          noise(0.06, 0.06 * THREE.MathUtils.clamp(1.4 - dist3 / 120, 0.3, 1), 2600, 700);
        }
      } else if (t.kind === 'tanque') {
        const inRange = !S.dead && dist3 < 75 && S.pos.y < 14; // el cañón del tanque solo alcanza si vuelas bajo
        if (inRange) {
          t.turret.rotation.y = angleTo(t.turret.rotation.y, yawTo - t.group.rotation.y, 0.7 * dt);
          if ((t.fireCd -= dt) <= 0 && angleDiff(t.turret.rotation.y, yawTo - t.group.rotation.y) < 0.08) {
            t.fireCd = (4.5 + Math.random() * 2) * D().rate;
            t.group.updateMatrixWorld(true);
            t.turret.localToWorld(_w.copy(t.muzzle));
            enemyShoot(_w, 95, 0.015 * D().acc, 14, true);
            for (let i = 0; i < 8; i++)
              emit(smoke, _w, _v.set(rv(2), 1 + Math.random(), rv(2)), 1.2, 1, 3, 0.5, [0.7, 0.68, 0.62]);
            noise(0.5, 0.25 * THREE.MathUtils.clamp(1.4 - dist3 / 100, 0.3, 1), 900, 80);
          }
        }
      } else if (t.kind === 'soldado') {
        const engaged = !S.dead && !safe && dist3 < 48;
        if (engaged) {
          t.group.rotation.y = angleTo(t.group.rotation.y, yawTo, 4 * dt);
          for (const leg of t.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
          t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, -0.15, 6, dt); // apunta hacia arriba
          if ((t.fireCd -= dt) <= 0) {
            t.fireCd = (1.2 + Math.random() * 2.2) * D().rate;
            _w.copy(gp).add(_v.set(0, 1.3, 0));
            enemyShoot(_w, 110, 0.07 * D().acc, 1);
            if (dist3 < 30) noise(0.05, 0.03, 3000, 1500);
          }
        } else {
          t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, 0, 6, dt);
          if (!t.goal || Math.hypot(t.goal.x - gp.x, t.goal.z - gp.z) < 0.5)
            t.goal = { x: t.home.x + rv(7), z: t.home.z + rv(7) };
          const gx = t.goal.x - gp.x,
            gz = t.goal.z - gp.z,
            gd = Math.hypot(gx, gz);
          gp.x += (gx / gd) * 1.6 * dt;
          gp.z += (gz / gd) * 1.6 * dt;
          t.group.rotation.y = angleTo(t.group.rotation.y, Math.atan2(-gx, -gz), 5 * dt);
          t.walk += dt * 9;
          t.legs[0].rotation.x = Math.sin(t.walk) * 0.5;
          t.legs[1].rotation.x = -Math.sin(t.walk) * 0.5;
        }
      }
    }
    samStep(dt);
    // aviso sonoro de radar antiaéreo
    if (threat && (warnT -= dt) <= 0) {
      warnT = 0.9;
      beep(1250, 0.07, 'square', 0.025);
    }

    // proyectiles enemigos
    for (const b of enemyBullets) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const p = b.m.position;
      p.addScaledVector(b.vel, dt);
      b.m.lookAt(p.x + b.vel.x, p.y + b.vel.y, p.z + b.vel.z);
      if (!S.dead && p.distanceToSquared(S.pos) < (b.shell ? 2.6 : 2.0) ** 2) {
        hitPlayer(b.dmg);
        if (b.shell) explode(p, 0.6, false);
        b.life = 0;
      } else if (p.y <= groundHeightAt(p.x, p.z, 0)) {
        if (b.shell) explode(p, 0.7, false);
        else emit(smoke, p, _v.set(rv(1), 1.5, rv(1)), 0.5, 0.4, 1.4, 0.4, [0.78, 0.68, 0.5]);
        b.life = 0;
      }
      if (b.life <= 0) b.m.visible = false;
    }
  }

  // ================================================================ OBJETIVOS SECUNDARIOS, REHENES Y BASE PROPIA
  const PRIMARY = ['tanque', 'camión', 'antiaéreo', 'soldado'];
  const SECONDARY = ['edificio', 'refinería', 'radar'];
  const roleOf = kind => (PRIMARY.includes(kind) ? 'primary' : SECONDARY.includes(kind) ? 'secondary' : 'hostage');
  const wallMat = new THREE.MeshStandardMaterial({ color: '#9b8a66', roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5d5644', roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#a8a69c', roughness: 0.5, metalness: 0.5 });
  const rustMat = new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.8, metalness: 0.3 });
  const flagMat = new THREE.MeshStandardMaterial({ color: '#b3302a', roughness: 0.8, side: THREE.DoubleSide });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#e8e4d8', roughness: 1 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: '#3d4f6e', roughness: 1 });

  function solid(t, hw, hd) {
    // el edificio también es un obstáculo para el vuelo
    t.obstacle = { x: t.group.position.x, z: t.group.position.z, hw, hd, h: t.h };
    obstacles.push(t.obstacle);
    return t;
  }
  // Cuartel enemigo: nave con tejado, puerta, sacos terreros y bandera
  function makeBarracks(x, z) {
    x *= MX;
    const g = new THREE.Group();
    box(11, 4.2, 7, wallMat, 0, 2.1, 0, g);
    box(11.2, 0.45, 7.2, roofMat, 0, 0.22, 0, g); // zócalo
    box(11.8, 0.5, 7.8, roofMat, 0, 4.45, 0, g);
    box(2.6, 3.0, 0.3, roofMat, 0, 1.5, -3.55, g); // marco de la puerta
    box(2.2, 2.6, 0.12, trackMat, 0, 1.3, -3.66, g); // puerta
    box(3.2, 0.15, 1.3, roofMat, 0, 3.2, -4.1, g); // tejadillo
    box(0.4, 0.2, 0.15, lampMat, 0, 3.0, -3.75, g); // farol
    for (const sz of [-1, 1])
      for (const dx of [-4, -2.5, 2.5, 4]) {
        if (sz > 0 || Math.abs(dx) > 2) {
          box(1.1, 0.9, 0.12, glassMat, dx, 2.6, sz * 3.55, g); // ventanas
          box(1.3, 0.12, 0.25, roofMat, dx, 2.08, sz * 3.6, g); // alféizar
        }
      }
    for (const sx of [-1, 1]) for (const dz of [-1.5, 1.5]) box(0.12, 0.9, 1.1, glassMat, sx * 5.55, 2.6, dz, g);
    box(1.6, 0.9, 1.2, steelMat, -3, 5.15, 1.2, g); // aire acondicionado
    cyl(0.35, 0.35, 1.4, 8, roofMat, 3.2, 5.3, -1.6, g); // chimenea
    box(0.08, 2.6, 0.08, trackMat, -4.6, 6.0, -2.4, g); // mástil de radio
    for (const y of [5.6, 6.4, 7.1]) box(1.2, 0.04, 0.04, trackMat, -4.6, y, -2.4, g);
    for (let i = -3; i <= 3; i++) box(1.1, 0.6, 0.7, canvasMat, i * 1.15, 0.3, -5.2, g); // sacos
    for (let i = -2; i <= 2; i++) box(1.1, 0.5, 0.7, canvasMat, i * 1.15 + 0.5, 0.85, -5.2, g);
    for (let i = 0; i < 4; i++) cyl(0.32, 0.32, 0.95, 10, drumMat, 6.3 + (i % 2) * 0.7, 0.48, 1 + (i >> 1) * 0.7, g); // bidones
    for (let i = 0; i < 3; i++) box(1.2, 0.8, 0.9, stowMat, -6.4, 0.4 + (i === 2 ? 0.8 : 0), -1 + (i % 2) * 1.0, g); // cajas
    box(0.12, 4, 0.12, trackMat, 4.8, 6.6, 2.8, g);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), flagMat);
    flag.position.set(5.75, 8, 2.8);
    g.add(flag);
    const t = addTarget(g, x, z, 0, { kind: 'edificio', hp: 280, r: 4.6, h: 4.8, burnTime: 16, boom: 2, flag });
    return solid(t, 5.9, 3.9);
  }
  // Refinería: tres depósitos y una columna de destilación unidos por tuberías
  function makeRefinery(cx, cz) {
    cx *= MX;
    const parts = [];
    for (const [dx, dz] of [
      [-9, -6],
      [-9, 4],
      [0, -8],
    ]) {
      const g = new THREE.Group();
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 5, 24), steelMat);
      tank.position.y = 2.5;
      g.add(tank);
      const top = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
      top.position.y = 5;
      top.scale.y = 0.25;
      g.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 0.5, 24), rustMat);
      band.position.y = 3.6;
      g.add(band);
      cyl(3.7, 3.9, 0.35, 24, concreteMat, 0, 0.17, 0, g); // cimiento
      const rail = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.05, 4, 32), trackMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.y = 5.75;
      g.add(rail);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        box(0.05, 0.55, 0.05, trackMat, Math.cos(a) * 2.85, 5.5, Math.sin(a) * 2.85, g);
      }
      for (const dx of [-0.3, 0.3]) box(0.06, 5.6, 0.06, trackMat, dx, 2.9, -3.12, g); // escalera
      for (let y = 0.4; y < 5.6; y += 0.45) box(0.6, 0.04, 0.04, trackMat, 0, y, -3.12, g);
      cyl(0.3, 0.3, 1.2, 8, rustMat, 2.6, 0.7, 1.6, g, 'x'); // tubería de salida y válvula
      cyl(0.35, 0.35, 0.12, 8, flagMat, 3.25, 1.2, 1.6, g);
      parts.push(
        solid(
          addTarget(g, cx + dx, cz + dz, 0, {
            kind: 'refinería',
            hp: 120,
            r: 3,
            h: 5.4,
            burnTime: 30,
            boom: 2.6,
            fireY: 5,
          }),
          3,
          3,
        ),
      );
    }
    const col = new THREE.Group();
    const c = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 15, 16), rustMat);
    c.position.y = 7.5;
    col.add(c);
    for (const y of [4, 8, 12]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 16), trackMat);
      ring.position.y = y;
      col.add(ring);
    }
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4, 8), trackMat);
    stack.position.set(1.8, 13, 0);
    col.add(stack);
    for (const y of [4, 8, 12]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.04, 4, 20), trackMat);
      r.rotation.x = Math.PI / 2;
      r.position.y = y + 0.6;
      col.add(r);
    }
    for (const dx of [-0.25, 0.25]) box(0.06, 14, 0.06, trackMat, dx, 7, -1.25, col); // escalera
    for (let y = 0.5; y < 14; y += 0.5) box(0.5, 0.04, 0.04, trackMat, 0, y, -1.25, col);
    cyl(1.9, 2.1, 0.3, 16, concreteMat, 0, 0.15, 0, col);
    box(1.2, 1.6, 2.4, steelMat, -2.2, 0.8, 0, col); // bomba
    box(0.3, 0.25, 0.3, redLampMat, 0, 15.15, 0, col); // baliza
    parts.push(
      solid(
        addTarget(col, cx + 6, cz + 2, 0, {
          kind: 'refinería',
          hp: 150,
          r: 1.8,
          h: 15,
          burnTime: 30,
          boom: 2.2,
          fireY: 12,
          flare: true,
        }),
        1.5,
        1.5,
      ),
    );
    // tuberías (decorado)
    for (const p of parts.slice(0, 3)) {
      const a = p.group.position,
        b = col.position;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, len, 8), rustMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      pipe.position.set((a.x + b.x) / 2, 0.8, (a.z + b.z) / 2);
      pipe.castShadow = true;
      scene.add(pipe);
    }
  }
  // Estación de radar: torre de celosía con antena parabólica giratoria y caseta
  function makeRadar(x, z) {
    x *= MX;
    const g = new THREE.Group();
    for (const [dx, dz] of [
      [-1.4, -1.4],
      [1.4, -1.4],
      [-1.4, 1.4],
      [1.4, 1.4],
    ]) {
      const leg = box(0.25, 9, 0.25, trackMat, dx * 0.8, 4.5, dz * 0.8, g);
      leg.rotation.set(dz * 0.06, 0, -dx * 0.06);
    }
    for (const y of [3, 6]) box(2.6, 0.15, 2.6, trackMat, 0, y, 0, g);
    box(3.2, 0.3, 3.2, roofMat, 0, 9, 0, g);
    const dish = new THREE.Group();
    dish.position.y = 9.6;
    g.add(dish);
    const d = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 10, 0, Math.PI * 2, 0, 0.9), steelMat);
    d.material = steelMat;
    d.rotation.x = -Math.PI / 2 - 0.35;
    d.position.set(0, 1.6, 1.2);
    d.scale.z = 0.6;
    dish.add(d);
    box(0.15, 0.15, 2.4, trackMat, 0, 1.6, -0.4, dish);
    cyl(0.18, 0.12, 0.6, 8, trackMat, 0, 1.6, -1.8, dish, 'z'); // bocina de la antena
    box(0.9, 0.9, 0.6, roofMat, 0, 0.5, 1.9, dish); // contrapeso
    cyl(0.5, 0.6, 0.5, 10, trackMat, 0, 0.25, 0, dish); // pedestal giratorio
    box(0.25, 0.2, 0.25, redLampMat, 1.5, 9.3, 1.5, g); // baliza
    for (const y of [3, 6])
      for (const s of [-1, 1]) {
        // cruces de la celosía
        const b1 = box(0.1, 3.6, 0.1, trackMat, s * 1.15, y - 1.5, 0, g);
        b1.rotation.x = 0.7;
        const b2 = box(0.1, 3.6, 0.1, trackMat, 0, y - 1.5, s * 1.15, g);
        b2.rotation.z = 0.7;
      }
    for (let y = 0.4; y < 9; y += 0.5) box(0.5, 0.04, 0.04, trackMat, 0, y, -1.2, g); // escalera
    for (const dx of [-0.25, 0.25]) box(0.05, 9, 0.05, trackMat, dx, 4.5, -1.2, g);
    box(4, 2.6, 3, wallMat, 5, 1.3, 0, g);
    box(4.3, 0.3, 3.3, roofMat, 5, 2.7, 0, g);
    box(1, 2, 0.1, trackMat, 4, 1, -1.55, g); // puerta
    box(1.2, 0.7, 0.1, glassMat, 6, 1.7, -1.55, g); // ventana
    box(1.1, 0.7, 0.8, steelMat, 6, 3.2, 0.4, g); // aire acondicionado
    box(1.8, 1.2, 1.1, stowMat, 5, 0.6, 2.4, g); // generador
    cyl(0.07, 0.07, 1.2, 6, trackMat, 5.7, 1.6, 2.6, g); // escape del generador
    for (let i = 0; i < 3; i++) cyl(0.32, 0.32, 0.95, 10, drumMat, 7.6, 0.48, -0.8 + i * 0.7, g);
    const t = addTarget(g, x, z, 0, { kind: 'radar', hp: 160, r: 3, h: 10, burnTime: 14, boom: 2, dish, fireY: 9 });
    return solid(t, 2, 2);
  }
  // Rehén: civil con las manos en alto; corre a subir cuando te posas cerca
  // marcador verde bajo cada rehén por rescatar (desaparece al subir a bordo o si muere)
  const hostageMarkMat = new THREE.MeshBasicMaterial({
    color: '#5dff7a',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const hostageFillMat = new THREE.MeshBasicMaterial({
    color: '#5dff7a',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  function makeHostage(x, z) {
    x *= MX;
    const g = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(1.3);
    g.add(body); // como los soldados: visibles desde el aire
    const mark = new THREE.Mesh(soldierMarkGeo, hostageMarkMat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.y = 0.06;
    mark.renderOrder = 8;
    g.add(mark);
    mark.add(new THREE.Mesh(soldierFillGeo, hostageFillMat));
    const legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.13, 0.85, 0);
      body.add(leg);
      box(0.17, 0.85, 0.2, jeansMat, 0, -0.42, 0, leg);
      legs.push(leg);
    }
    box(0.5, 0.7, 0.3, shirtMat, 0, 1.2, 0, body);
    const arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.32, 1.5, 0);
      body.add(arm);
      box(0.13, 0.6, 0.15, shirtMat, 0, 0.3, 0, arm);
      arm.rotation.z = s * 0.3;
      arms.push(arm);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
    head.position.y = 1.68;
    body.add(head);
    return addTarget(g, x, z, Math.random() * 6.28, {
      kind: 'rehén',
      hp: 4,
      r: 0.6,
      h: 2.2,
      legs,
      arms,
      mark,
      state: 'waiting',
      walk: Math.random() * 6,
    });
  }

  // Complejo A: cuartel con rehenes y guardia · Complejo B igual · puesto de mando · refinería · radar
  const convoys = {};
  // despliegue de la misión (ver layoutMission): cada objetivo guarda su grupo, su sitio y su posición inicial
  for (const e of LAYOUT.entries) {
    const n0 = targets.length;
    ({
      tank: () => makeTank(e.x, e.z, e.rot),
      sam: () => makeSAM(e.x, e.z, e.rot),
      heli: () => makeHeli(e.x, e.z, e.rot),
      truck: () => makeTruck(e.x, e.z, e.rot, e.speed),
      aa: () => makeAA(e.x, e.z, e.rot),
      squad: () => makeSquad(e.x, e.z, e.n),
      barracks: () => makeBarracks(e.x, e.z),
      refinery: () => makeRefinery(e.x, e.z),
      radar: () => makeRadar(e.x, e.z),
      hostages: () => {
        for (let i = 0; i < e.n; i++) makeHostage(e.x + rv(3), e.z + rv(3));
      },
    })[e.type]();
    for (let i = n0; i < targets.length; i++)
      Object.assign(targets[i], { grp: e.grp, site: e.site, home: targets[i].group.position.clone() });
    if (e.route) {
      // convoy en marcha: todos los camiones del sitio comparten la posición en la ruta
      convoys[e.site] ??= { route: e.route, s: e.route[4] / 2, dir: 1, turn: 0, tick: -1 };
      Object.assign(targets[n0], { convoy: convoys[e.site], ro: e.ro, speed: 7 });
    }
  }

  // ---- rescate ----
  const CAPACITY = 8;
  let aboard = 0,
    rescued = 0,
    msgText = '',
    msgColor = '',
    msgT = 0;
  function flashMsg(text, color, seconds = 3) {
    msgText = text;
    msgColor = color;
    msgT = seconds;
  }
  const radarUp = () => targets.some(t => t.kind === 'radar' && t.alive);

  function hostagesStep(dt) {
    msgT -= dt;
    const landed =
      !S.dead && S.pos.y < P.minAlt + 0.6 && S.vel.length() < 3 && groundHeightAt(S.pos.x, S.pos.z, 0) === 0;
    let running = 0;
    for (const t of targets) {
      if (t.kind !== 'rehén' || !t.alive) continue;
      const gp = t.group.position,
        dx = S.pos.x - gp.x,
        dz = S.pos.z - gp.z,
        dist = Math.hypot(dx, dz);
      if (t.state === 'waiting') {
        t.walk += dt * 6; // agita los brazos
        t.arms[0].rotation.z = -2.6 + Math.sin(t.walk) * 0.35;
        t.arms[1].rotation.z = 2.6 - Math.sin(t.walk) * 0.35;
        if (landed && dist < 16 && aboard + running < CAPACITY) t.state = 'running';
      }
      if (t.state === 'running') {
        if (!landed) {
          t.state = 'waiting';
          continue;
        }
        running++;
        gp.x += (dx / dist) * 3.2 * dt;
        gp.z += (dz / dist) * 3.2 * dt;
        t.group.rotation.y = Math.atan2(-dx, -dz);
        t.walk += dt * 12;
        t.legs[0].rotation.x = Math.sin(t.walk) * 0.7;
        t.legs[1].rotation.x = -Math.sin(t.walk) * 0.7;
        t.arms[0].rotation.z = -0.3;
        t.arms[1].rotation.z = 0.3;
        if (dist < 2.3) {
          t.state = 'aboard';
          t.group.visible = false;
          aboard++;
          beep(660 + aboard * 60, 0.08, 'triangle', 0.05);
        }
      }
    }
    // entrega en el helipuerto
    if (aboard > 0 && landed && Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < 7) {
      for (const t of targets)
        if (t.kind === 'rehén' && t.state === 'aboard') {
          t.state = 'rescued';
          t.alive = false;
        }
      rescued += aboard;
      flashMsg(`${aboard} REHENES A SALVO`, C.grn, 3);
      [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.05), i * 90));
      aboard = 0;
    }
    return running;
  }

  // ---------------------------------------------------------------- base propia: lejos del frente, amurallada
  const BASE_HX = 46,
    BASE_HZ = 40;
  {
    const bx = BASE.x,
      bz = BASE.z;
    const concrete = new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: 1 });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(BASE_HX * 2 - 4, BASE_HZ * 2 - 4), concrete);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(bx, 0.03, bz);
    apron.receiveShadow = true;
    scene.add(apron);
    // helipuerto con la H
    const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshStandardMaterial({ color: '#4d4d4a' }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(bx, 0.05, bz);
    pad.receiveShadow = true;
    scene.add(pad);
    const markMat = new THREE.MeshBasicMaterial({ color: '#f2d24a' }),
      white = new THREE.MeshBasicMaterial({ color: '#e8e6dc' });
    const ring = new THREE.Mesh(new THREE.RingGeometry(6, 6.5, 40), markMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(bx, 0.06, bz);
    scene.add(ring);
    for (const [w, d, x] of [
      [0.7, 5, -1.6],
      [0.7, 5, 1.6],
      [3.2, 0.7, 0],
    ]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), white);
      m.rotation.x = -Math.PI / 2;
      m.position.set(bx + x, 0.06, bz);
      scene.add(m);
    }
    // muro perimetral de barreras Hesco, con la puerta al norte, hacia la carretera
    const hesco = new THREE.MeshStandardMaterial({ color: '#b9a679', roughness: 1 });
    const cells = [],
      seg = 2.2;
    function wall(x0, z0, x1, z1) {
      const len = Math.hypot(x1 - x0, z1 - z0),
        n = Math.max(1, Math.round(len / seg));
      for (let i = 0; i <= n; i++) cells.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
      obstacles.push({
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        hw: Math.abs(x1 - x0) / 2 + 1.1,
        hd: Math.abs(z1 - z0) / 2 + 1.1,
        h: 2.1,
      });
    }
    wall(bx - BASE_HX, bz - BASE_HZ, bx - 7, bz - BASE_HZ);
    wall(bx + 7, bz - BASE_HZ, bx + BASE_HX, bz - BASE_HZ);
    wall(bx - BASE_HX, bz + BASE_HZ, bx + BASE_HX, bz + BASE_HZ);
    wall(bx - BASE_HX, bz - BASE_HZ, bx - BASE_HX, bz + BASE_HZ);
    wall(bx + BASE_HX, bz - BASE_HZ, bx + BASE_HX, bz + BASE_HZ);
    const hescoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(seg, 2.1, seg), hesco, cells.length);
    const m4 = new THREE.Matrix4();
    cells.forEach(([x, z], i) => hescoMesh.setMatrixAt(i, m4.makeTranslation(x, 1.05, z)));
    hescoMesh.castShadow = hescoMesh.receiveShadow = true;
    scene.add(hescoMesh);
    // torres de vigilancia en las esquinas y a los lados de la puerta
    const towerMat = new THREE.MeshStandardMaterial({ color: '#6f6450', roughness: 0.9 });
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]
      .map(([sx, sz]) => [bx + sx * (BASE_HX - 2), bz + sz * (BASE_HZ - 2)])
      .concat([
        [bx - 10, bz - BASE_HZ + 2],
        [bx + 10, bz - BASE_HZ + 2],
      ])) {
      const g = new THREE.Group();
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        box(0.25, 6, 0.25, towerMat, dx, 3, dz, g);
      box(3, 1.6, 3, towerMat, 0, 6.8, 0, g);
      box(3.7, 0.3, 3.7, roofMat ?? towerMat, 0, 7.9, 0, g);
      g.position.set(x, 0, z);
      g.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      scene.add(g);
      obstacles.push({ x, z, hw: 1.8, hd: 1.8, h: 8.1 });
    }
    // hangar abovedado
    const hangarMat = new THREE.MeshStandardMaterial({ color: '#7d7a62', roughness: 0.9, side: THREE.DoubleSide });
    const hangar = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 7, 16, 20, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
      hangarMat,
    );
    hangar.position.set(bx + 27, 0, bz + 20);
    hangar.castShadow = hangar.receiveShadow = true;
    scene.add(hangar);
    box(14, 7, 0.3, hangarMat, bx + 27, 3.5, bz + 28, scene);
    obstacles.push({ x: bx + 27, z: bz + 20, hw: 7, hd: 8, h: 7 });
    // tiendas de campaña, combustible, cajas de munición y bandera
    const tentMat = new THREE.MeshStandardMaterial({ color: '#5e6446', roughness: 1, flatShading: true });
    for (const [x, z] of [
      [-30, -22],
      [-30, -12],
      [-30, -2],
      [-20, -22],
    ]) {
      const t = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 2.6, 7, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2),
        tentMat,
      );
      t.position.set(bx + x, 1.3, bz + z);
      t.castShadow = t.receiveShadow = true;
      scene.add(t);
      obstacles.push({ x: bx + x, z: bz + z, hw: 3.5, hd: 2.3, h: 2.8 });
    }
    const rubber = new THREE.MeshStandardMaterial({ color: '#2d2f2a', roughness: 0.7 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 3, 6, 12).rotateZ(Math.PI / 2), rubber);
      b.scale.y = 0.4;
      b.position.set(bx + 22 + i * 5, 0.65, bz - 24);
      b.castShadow = true;
      scene.add(b);
    }
    const crateMat = new THREE.MeshStandardMaterial({ color: '#6b5a3a', roughness: 1 });
    for (let i = 0; i < 9; i++)
      box(
        1.4,
        0.9,
        1,
        crateMat,
        bx + 18 + (i % 3) * 1.5,
        0.45 + Math.floor(i / 6) * 0.9,
        bz - 10 + (Math.floor(i / 3) % 2) * 1.1,
        scene,
      ).castShadow = true;
    box(0.12, 9, 0.12, trackMat ?? towerMat, bx, 4.5, bz + 30, scene);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.5),
      new THREE.MeshStandardMaterial({ color: '#3a6fb0', side: THREE.DoubleSide }),
    );
    flag.position.set(bx + 1.25, 8.2, bz + 30);
    scene.add(flag);
  }

  for (const t of targets) t.role = roleOf(t.kind);
  let hostRunning = 0;

  // ================================================================ ARMAS
  // en el A-10 el misil guiado (Maverick) usa la lógica del Hellfire
  const ROCKETS = A10
    ? [
        { id: 'hydra', name: 'HYDRA 70', cooldown: 0.09 },
        { id: 'hellfire', name: 'MAVERICK', cooldown: 0.8 },
        { id: 'bomb', name: 'MK-82', cooldown: 0.35 },
      ]
    : [
        { id: 'hydra', name: 'HYDRA 70', cooldown: 0.11 },
        { id: 'hellfire', name: 'HELLFIRE', cooldown: 0.9 },
        { id: 'cluster', name: 'RACIMO', cooldown: 1.0 },
      ];
  const AMMO_MAX = A10
    ? { gun: 1150, hydra: 28, hellfire: 6, bomb: 10, flare: 30 }
    : { gun: 1200, hydra: 38, hellfire: 8, cluster: 6, flare: 20 };
  // GAU-8: proyectiles explosivos de 30 mm, con metralla al impactar (splash: radio y daño)
  const GUN = A10
    ? { rate: 30, dmg: 11, muzzle: [0, -0.42, -5.2], hitR: 0.7, splashR: 3.2, splash: 12 }
    : { rate: 14, dmg: 7, muzzle: [0, -0.95, -3.25], hitR: 0.5, splashR: 2.4, splash: 11 }; // M230 de 30 mm, también explosivo
  const ammo = { ...AMMO_MAX };
  // arma seleccionada: gunSel = cañón; si no, ROCKETS[rocketSel]. Espacio dispara la seleccionada.
  let gunSel = true,
    rocketSel = 0,
    gunCd = 0,
    rocketCd = 0,
    podSide = 1,
    shake = 0,
    kills = 0,
    lockTarget = null,
    rearming = false,
    rearmAcc = 0,
    atBase = false;
  // i: 0 cañón, 1..3 armas del soporte
  function selectWeapon(i) {
    if (i === 0 ? gunSel : !gunSel && rocketSel === i - 1) return;
    gunSel = i === 0;
    if (i > 0) rocketSel = i - 1;
    beep(660, 0.06, 'square', 0.04, 880);
  }

  // geometrías y materiales compartidos
  const tracerGeo = new THREE.BoxGeometry(0.1, 0.1, 2.2);
  const tracerMat = new THREE.MeshBasicMaterial({ color: '#fff1a0' });
  const rocketGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6).rotateX(Math.PI / 2);
  const missileGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.7, 8).rotateX(Math.PI / 2);
  const bombletGeo = new THREE.SphereGeometry(0.18, 6, 4);
  const bombGeo = new THREE.CapsuleGeometry(0.2, 0.9, 4, 8).rotateX(Math.PI / 2);
  const rocketMat = new THREE.MeshStandardMaterial({ color: '#dcd8c8', roughness: 0.5, metalness: 0.3 });
  const glowGeo = new THREE.SphereGeometry(0.22, 6, 4);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffc060' });

  const bullets = Array.from({ length: 90 }, () => {
    const m = new THREE.Mesh(tracerGeo, tracerMat);
    m.visible = false;
    scene.add(m);
    return { m, vel: new THREE.Vector3(), life: 0 };
  });
  const rockets = [];

  // retícula de la ametralladora y de los cohetes, en el suelo
  const reticleMat = new THREE.MeshBasicMaterial({
    color: '#fff36a',
    transparent: true,
    opacity: 0.95,
    depthTest: false,
  });
  const outlineMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.55, depthTest: false });
  for (const m of [reticleMat, outlineMat])
    Object.assign(m, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const RS = A10 ? 1.8 : 1.15; // el A-10 vuela más alto: retículas mayores
  const gunReticle = new THREE.Mesh(new THREE.RingGeometry(0.85 * RS, 1.2 * RS, 32), reticleMat);
  const rocketReticle = new THREE.Mesh(new THREE.RingGeometry(1.55 * RS, 1.95 * RS, 4), reticleMat.clone());
  rocketReticle.material.opacity = 0.8;
  gunReticle.add(new THREE.Mesh(new THREE.CircleGeometry(0.22 * RS, 12), reticleMat)); // punto central
  for (const [m, r0, r1, seg] of [
    [gunReticle, 0.62, 1.45, 32],
    [rocketReticle, 1.3, 2.25, 4],
  ]) {
    const o = new THREE.Mesh(new THREE.RingGeometry(r0 * RS, r1 * RS, seg), outlineMat);
    o.renderOrder = 9;
    o.position.z = -0.01;
    m.add(o);
  }
  gunReticle.children[0].renderOrder = 11;
  const lockRing = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 3.9, 4),
    new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.9, depthTest: false }),
  );
  for (const m of [gunReticle, rocketReticle, lockRing]) {
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 10;
    scene.add(m);
  }

  // luz del fogonazo de las explosiones
  const flash = new THREE.PointLight('#ffb060', 0, 0, 1.6);
  scene.add(flash);
  // cráteres
  const craterMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.45, depthWrite: false });
  const craters = Array.from({ length: 80 }, () => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), craterMat);
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    scene.add(m);
    return m;
  });
  let craterNext = 0;

  // Puntería. Cada arma dispara en una dirección que depende solo de la aeronave (rumbo y ángulo de picado),
  // y la retícula se coloca donde de verdad impactará, simulando la misma trayectoria que el proyectil
  // (predictGun / predictRocket): así la retícula es exacta.
  //  · Vistas cenitales: el picado apunta a un punto a cierta distancia por delante, que crece con la altitud.
  //  · Persecución: un picado suave, menor que el ángulo con que la cámara ve la aeronave (≈20° Apache,
  //    ≈17° A-10); así el impacto cae en el suelo por delante de la aeronave en pantalla, nunca tapado por ella.
  const DEG = Math.PI / 180;
  const aimAheadDist = gun =>
    gun ? (A10 ? 34 + S.pos.y * 0.8 : 16 + S.pos.y * 0.55) : A10 ? 50 + S.pos.y * 0.9 : 26 + S.pos.y * 0.6;
  function aimDir(from, gun, out) {
    if (camMode !== 2) {
      const d = aimAheadDist(gun);
      return out
        .set(S.pos.x + fwd.x * d, 0, S.pos.z + fwd.z * d)
        .sub(from)
        .normalize();
    }
    const h = Math.max(0, S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0));
    const dive =
      (A10 ? THREE.MathUtils.clamp(5 + h * 0.08, 5, 9) : THREE.MathUtils.clamp(6 + h * 0.1, 6, 11)) - (gun ? 0 : 1);
    const c = Math.cos(dive * DEG);
    return out.set(fwd.x * c, -Math.sin(dive * DEG), fwd.z * c);
  }
  const BULLET_SPEED = 160,
    BULLET_LIFE = 1.6,
    BULLET_DROP = 6,
    SIM_DT = 1 / 120;
  const _sp = new THREE.Vector3(),
    _sv = new THREE.Vector3();
  // dónde toca el suelo (o un obstáculo) la ráfaga; null si cae fuera de alcance
  function predictGun(out) {
    const p = body.localToWorld(_sp.set(...GUN.muzzle));
    const v = aimDir(p, true, _sv).multiplyScalar(BULLET_SPEED).add(S.vel);
    for (let t = 0; t < BULLET_LIFE; t += SIM_DT) {
      v.y -= BULLET_DROP * SIM_DT;
      p.addScaledVector(v, SIM_DT);
      const gh = groundHeightAt(p.x, p.z, 0);
      if (p.y <= gh) return out.set(p.x, gh, p.z);
    }
    return null;
  }
  // lo mismo para los cohetes (misma aceleración y caída que en weaponsStep)
  function predictRocket(out) {
    const p = body.localToWorld(_sp.set(0, A10 ? -0.8 : -0.38, A10 ? -0.25 : -0.35));
    const dir = aimDir(p, false, _sv);
    let speed = 25 + Math.max(0, S.vel.dot(fwd));
    for (let t = 0; t < 7; t += SIM_DT) {
      speed = Math.min(130, speed + 170 * SIM_DT);
      dir.y -= 0.05 * SIM_DT;
      dir.normalize();
      p.addScaledVector(dir, speed * SIM_DT);
      const gh = groundHeightAt(p.x, p.z, 0);
      if (p.y <= gh) return out.set(p.x, gh, p.z);
    }
    return null;
  }

  function fireGun() {
    const b = bullets.find(b => b.life <= 0);
    if (!b) return;
    heli.updateMatrixWorld();
    const muzzle = body.localToWorld(_p.set(...GUN.muzzle));
    aimDir(muzzle, true, _v);
    // ayuda contra helicópteros: si hay uno cerca de la línea de tiro, la ráfaga va a por él
    let best = null,
      bestA = 0.2;
    for (const t of targets) {
      if (!t.alive || !t.air) continue;
      const d = muzzle.distanceTo(t.group.position);
      if (d > 320) continue;
      const a = _w.copy(t.group.position).sub(muzzle).normalize().angleTo(_v);
      if (a < bestA) ((bestA = a), (best = t));
    }
    if (best) {
      const tt = muzzle.distanceTo(best.group.position) / BULLET_SPEED;
      _v.set(
        best.group.position.x + best.vx * tt,
        best.group.position.y + 3 * tt * tt,
        best.group.position.z + best.vz * tt,
      )
        .sub(muzzle)
        .normalize();
    }
    _v.x += rv(0.018);
    _v.y += rv(0.012);
    _v.z += rv(0.018);
    b.m.position.copy(muzzle);
    b.vel.copy(_v.normalize()).multiplyScalar(BULLET_SPEED).add(S.vel);
    b.life = BULLET_LIFE;
    b.m.visible = true;
    ammo.gun--;
    emit(fire, muzzle, S.vel, 0.05, 1.4, 0.4, 0.9, [1, 0.85, 0.4]); // fogonazo
    noise(0.07, 0.09, 2400, 600);
  }

  function launch(type, pos, dir, speed, target = null) {
    const geo =
      type === 'hellfire' ? missileGeo : type === 'bomblet' ? bombletGeo : type === 'bomb' ? bombGeo : rocketGeo;
    const obj = new THREE.Group();
    obj.add(new THREE.Mesh(geo, rocketMat));
    if (type !== 'bomblet' && type !== 'bomb') {
      const g = new THREE.Mesh(glowGeo, glowMat);
      g.position.z = type === 'hellfire' ? 0.95 : 0.65;
      obj.add(g);
    }
    obj.position.copy(pos);
    scene.add(obj);
    const r = {
      type,
      obj,
      pos: obj.position,
      dir: dir.clone(),
      speed,
      vel: dir.clone().multiplyScalar(speed),
      age: 0,
      target,
    };
    rockets.push(r);
    return r;
  }

  function fireRocket() {
    const type = ROCKETS[rocketSel].id;
    if (ammo[type] <= 0) {
      if (rocketCd <= 0) {
        beep(180, 0.12, 'square', 0.05);
        rocketCd = 0.3;
      }
      return;
    }
    heli.updateMatrixWorld();
    podSide = -podSide;
    const pod = body.localToWorld(
      A10
        ? new THREE.Vector3(podSide * { hydra: 4.6, hellfire: 3.6, bomb: 2.6 }[type], -0.8, -0.25)
        : type === 'hellfire'
          ? new THREE.Vector3(podSide * 1.05, -0.42, -0.4)
          : new THREE.Vector3(podSide * 1.6, -0.38, -0.35),
    );
    if (type === 'bomb') {
      // la bomba cae con la inercia del avión
      const b = launch('bomb', pod, fwd, S.speed);
      b.vel.copy(S.vel).add(_v.set(0, -2, 0));
      ammo.bomb--;
      rocketCd = ROCKETS[rocketSel].cooldown;
      noise(0.15, 0.1, 900, 300);
      return;
    }
    const dir = aimDir(pod, false, new THREE.Vector3());
    const vf = S.vel.dot(fwd);
    launch(type, pod, dir, 25 + Math.max(0, vf), type === 'hellfire' ? lockTarget : null);
    ammo[type]--;
    rocketCd = ROCKETS[rocketSel].cooldown;
    for (let i = 0; i < 6; i++)
      emit(smoke, pod, _v.set(rv(2), rv(1), rv(2)).add(S.vel), 0.8, 0.8, 2.5, 0.5, [0.8, 0.8, 0.78]);
    noise(type === 'hellfire' ? 0.7 : 0.35, 0.18, 3000, 400);
    if (type === 'hellfire') beep(220, 0.4, 'sawtooth', 0.03, 110);
  }

  function explode(p, power, doDamage = true) {
    const n = Math.round(30 * power);
    for (let i = 0; i < n; i++) {
      randomDir(_v).multiplyScalar((4 + Math.random() * 8) * power);
      _v.y = Math.abs(_v.y) * 0.8 + 1;
      emit(
        fire,
        p,
        _v,
        0.35 + Math.random() * 0.4,
        (2 + Math.random() * 2) * power,
        0.6,
        1,
        [1, 0.85, 0.45],
        [0.9, 0.25, 0.05],
        -2,
        4,
      );
    }
    for (let i = 0; i < n * 0.7; i++) {
      randomDir(_v).multiplyScalar(3 * power);
      _v.y = Math.abs(_v.y) + 2 + Math.random() * 3;
      const g = 0.18 + Math.random() * 0.15;
      emit(
        smoke,
        p,
        _v,
        1.8 + Math.random() * 1.8,
        1.5 * power,
        (5 + Math.random() * 3) * power,
        0.55,
        [g, g * 0.95, g * 0.9],
        [g + 0.25, g + 0.22, g + 0.18],
        -0.6,
        1.5,
      );
    }
    for (let i = 0; i < 25 * power; i++) {
      randomDir(_v).multiplyScalar(15 + Math.random() * 18);
      _v.y = Math.abs(_v.y) + 4;
      emit(fire, p, _v, 0.4 + Math.random() * 0.5, 0.35, 0.2, 1, [1, 0.9, 0.6], [1, 0.4, 0.1], 25, 1);
    }
    flash.position.set(p.x, p.y + 3, p.z);
    flash.intensity = Math.max(flash.intensity, 2500 * power);
    const gh = groundHeightAt(p.x, p.z, 0);
    if (p.y < gh + 1.5) {
      const c = craters[(craterNext = (craterNext + 1) % craters.length)];
      c.visible = true;
      c.position.set(p.x, gh + 0.03 + craterNext * 0.0004, p.z);
      c.scale.setScalar(1.2 * power + Math.random() * 0.5);
    }
    const dist = p.distanceTo(S.pos);
    shake = Math.max(shake, THREE.MathUtils.clamp(0.9 * power * (1 - dist / 90), 0, 1.2));
    noise(
      0.9 * Math.min(1.5, power),
      0.45 * Math.min(1, power) * THREE.MathUtils.clamp(1.4 - dist / 120, 0.25, 1),
      1400,
      60,
    );
    if (doDamage) damageArea(p, 2.5 + 2.2 * power, 60 * power);
  }

  function findLock() {
    let best = null,
      bestScore = Infinity;
    for (const t of targets) {
      if (!t.alive || t.kind === 'soldado' || t.kind === 'rehén') continue;
      const dx = t.group.position.x - S.pos.x,
        dz = t.group.position.z - S.pos.z,
        d = Math.hypot(dx, dz);
      const pref = t.site === prefSite; // el preferente se fija antes, más lejos y más de lado
      if (d > (A10 ? 280 : 150) * (pref ? 1.3 : 1) || d < 8) continue;
      const ang = Math.acos(THREE.MathUtils.clamp((dx * fwd.x + dz * fwd.z) / d, -1, 1));
      if (ang > (pref ? 0.8 : 0.55)) continue;
      const score = d * (1 + ang * 3) * (pref ? 0.1 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  // Convoy: avanza por su ruta de ida y vuelta; al llegar a un extremo todos dan la vuelta a la vez
  let simTick = 0;
  function convoyStep(t, dt) {
    const c = t.convoy,
      [x0, z0, ux, uz, len] = c.route;
    if (c.tick !== simTick) {
      c.tick = simTick;
      if (c.turn > 0) c.turn -= dt;
      else {
        c.s += t.speed * c.dir * dt;
        if (c.s > len - 18 || c.s < 18) {
          c.s = THREE.MathUtils.clamp(c.s, 18, len - 18);
          c.dir *= -1;
          c.turn = 2.6;
        }
      }
    }
    const d = c.s + t.ro;
    t.group.position.x = (x0 + ux * d) * MX;
    t.group.position.z = z0 + uz * d;
    const want = Math.atan2(-ux * MX * c.dir, -uz * c.dir);
    t.group.rotation.y = angleTo(t.group.rotation.y, want, 1.3 * dt);
  }

  function weaponsStep(dt) {
    gunCd -= dt;
    rocketCd -= dt;
    if (!S.dead && gunSel && held('Space') && gunCd <= 0 && ammo.gun > 0) {
      fireGun();
      gunCd = 1 / GUN.rate;
    }
    if (!S.dead && !gunSel && held('Space') && rocketCd <= 0) fireRocket();

    // camiones que circulan por la carretera
    simTick++;
    for (const t of targets) {
      if (!t.alive || !t.speed) continue;
      if (t.convoy) {
        convoyStep(t, dt);
        continue;
      }
      t.group.position.z += t.speed * dt;
      if (t.group.position.z > ENEMY_MAX_Z) t.group.position.z = -HALF + 10; // no entran en la base
      if (t.group.position.z < -HALF + 10) t.group.position.z = ENEMY_MAX_Z;
    }

    // balas
    for (const b of bullets) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const p = b.m.position;
      b.vel.y -= BULLET_DROP * dt;
      p.addScaledVector(b.vel, dt);
      b.m.lookAt(p.x + b.vel.x, p.y + b.vel.y, p.z + b.vel.z);
      const t = hitTarget(p, GUN.hitR);
      const gh = groundHeightAt(p.x, p.z, 0);
      if (t || p.y <= gh) {
        if (t) {
          damage(t, GUN.dmg);
          for (let i = 0; i < 4; i++)
            emit(fire, p, randomDir(_v).multiplyScalar(10), 0.25, 0.3, 0.1, 1, [1, 0.9, 0.5], [1, 0.4, 0.1], 20);
          if (Math.random() < 0.3) noise(0.05, 0.05, 5000, 2000);
        } else {
          p.y = gh + 0.1;
          for (let i = 0; i < 2; i++)
            emit(smoke, p, _v.set(rv(1.5), 1.5 + Math.random() * 2, rv(1.5)), 0.7, 0.5, 1.8, 0.5, [0.78, 0.68, 0.5]);
          emit(fire, p, _v.set(0, 0, 0), A10 ? 0.12 : 0.06, A10 ? 2.2 : 0.9, 0.3, 0.8, [1, 0.8, 0.4]);
          damageArea(p, GUN.splashR, GUN.splash);
        }
        b.life = 0;
      }
      if (b.life <= 0) b.m.visible = false;
    }

    // cohetes, misiles y submuniciones
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.age += dt;
      if (r.type === 'bomblet' || r.type === 'bomb') {
        r.vel.y -= 22 * dt;
        r.pos.addScaledVector(r.vel, dt);
        if (r.type === 'bomb') r.obj.lookAt(r.pos.x + r.vel.x, r.pos.y + r.vel.y, r.pos.z + r.vel.z);
      } else {
        if (r.type === 'hellfire') {
          r.speed = Math.max(r.speed, Math.min(95, r.speed + 60 * dt));
          if (r.target?.alive && r.age > 0.2) {
            const aim = _v
              .copy(r.target.group.position)
              .setY(r.target.air ? r.target.group.position.y : 1)
              .sub(r.pos)
              .normalize();
            r.dir.lerp(aim, Math.min(1, 4.5 * dt)).normalize();
          } else if (r.age > 0.2) r.dir.y -= 0.04 * dt;
        } else {
          r.speed = Math.min(130, r.speed + 170 * dt);
          r.dir.y -= 0.05 * dt;
          r.dir.normalize();
        }
        r.vel.copy(r.dir).multiplyScalar(r.speed);
        r.pos.addScaledVector(r.vel, dt);
        r.obj.lookAt(r.pos.x + r.dir.x, r.pos.y + r.dir.y, r.pos.z + r.dir.z);
        // estela
        _p.copy(r.pos).addScaledVector(r.dir, -0.8);
        const g = 0.75 + Math.random() * 0.15;
        if (Math.random() < 0.7)
          emit(smoke, _p, _v.set(rv(0.6), rv(0.6) + 0.4, rv(0.6)), 1.2 + Math.random(), 0.5, 2.2, 0.4, [
            g,
            g,
            g * 0.97,
          ]);
        emit(fire, _p, _v.copy(r.dir).multiplyScalar(-8), 0.07, 0.8, 0.3, 1, [1, 0.8, 0.4], [1, 0.4, 0.1]);
      }
      // el racimo se abre sobre el objetivo
      const ground = groundHeightAt(r.pos.x, r.pos.z, 0);
      if (r.type === 'cluster' && r.age > 0.35 && (r.pos.y - ground < 9 || r.age > 1.1)) {
        for (let k = 0; k < 14; k++) {
          const v = r.vel
            .clone()
            .multiplyScalar(0.35)
            .add(_v.set(rv(9), 2 + Math.random() * 4, rv(9)));
          const b = launch('bomblet', r.pos, v.clone().normalize(), v.length());
          b.vel.copy(v);
        }
        for (let k = 0; k < 10; k++)
          emit(fire, r.pos, randomDir(_v).multiplyScalar(6), 0.2, 1.5, 0.4, 1, [1, 0.9, 0.5]);
        noise(0.2, 0.15, 3000, 800);
        scene.remove(r.obj);
        rockets.splice(i, 1);
        continue;
      }
      const t = hitTarget(r.pos, 0.4);
      if (t || r.pos.y <= ground + 0.05 || r.age > 7) {
        if (t && (r.type === 'hellfire' || r.type === 'bomb')) damage(t, 400); // impacto directo: destruye un tanque
        explode(r.pos, { hellfire: 1.8, bomblet: 0.65, bomb: 2.6 }[r.type] ?? 1);
        scene.remove(r.obj);
        rockets.splice(i, 1);
      }
    }

    // rearme en el helipuerto
    const onPad =
      !S.dead &&
      (A10
        ? S.onGround && S.speed < 1 && onRunwayAt(S.pos.x, S.pos.z)
        : Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < 7 && S.pos.y < P.minAlt + 0.6 && S.vel.length() < 3);
    atBase = onPad;
    rearming = onPad && (S.armor < 100 || Object.keys(AMMO_MAX).some(k => ammo[k] < AMMO_MAX[k]));
    if (rearming) {
      S.armor = Math.min(100, S.armor + (A10 ? 45 : 20) * dt); // y reparación
      rearmAcc += dt;
      ammo.gun = Math.min(AMMO_MAX.gun, ammo.gun + (A10 ? 900 : 500) * dt);
      if (rearmAcc > (A10 ? 0.07 : 0.15)) {
        rearmAcc = 0;
        for (const id of [...ROCKETS.map(r => r.id), 'flare']) if (ammo[id] < AMMO_MAX[id]) ammo[id]++;
        beep(520, 0.05, 'triangle', 0.03, 700);
      }
    }
  }

  const hitEl = document.getElementById('hit');
  // efectos que se mueven cada frame (no cambian reglas)
  function updateFX(dt) {
    stepParticles(fire, dt);
    stepParticles(smoke, dt);
    flash.intensity *= Math.exp(-dt * 9);
    shake = Math.max(0, shake - dt * 1.5);

    // golpe recibido: viñeta roja
    hitFlash = Math.max(0, hitFlash - dt * 1.8);
    hitEl.style.opacity = hitFlash;

    // restos ardiendo
    for (const t of targets) {
      if (t.alive || !(t.burn > 0)) continue;
      t.burn = Math.max(1.5, t.burn - dt); // siempre queda una columna de humo
      t.smokeAcc += dt * t.burn * 2.5;
      while (t.smokeAcc > 1) {
        t.smokeAcc -= 1;
        _p.copy(t.group.position).add(_v.set(rv(t.r * 0.5), (t.fireY ?? 1.5) * t.group.scale.y + 0.4, rv(t.r * 0.5)));
        const g = 0.12 + Math.random() * 0.1;
        emit(
          smoke,
          _p,
          _v.set(rv(0.8) + 1.2, 3 + Math.random() * 2, rv(0.8) - 0.6),
          3 + Math.random() * 2,
          1.5,
          7,
          0.45,
          [g, g, g],
          [g + 0.3, g + 0.3, g + 0.28],
        );
        if (t.burn > 3)
          emit(
            fire,
            _p,
            _v.set(rv(0.5), 2 + Math.random() * 2, rv(0.5)),
            0.5,
            1.6,
            0.4,
            0.9,
            [1, 0.7, 0.3],
            [0.8, 0.2, 0.05],
          );
      }
    }

    // retículas en el suelo
    // retículas: punto de impacto real de la ráfaga y del arma seleccionada (ocultas si queda fuera de alcance)
    heli.updateMatrixWorld();
    const gunHit = predictGun(_p);
    gunReticle.visible = !!gunHit && !S.dead;
    if (gunHit) gunReticle.position.copy(_p);
    let rocketHit = true;
    if (ROCKETS[rocketSel].id === 'bomb') {
      // caída libre: t = √(2h/g)
      const tf = (2 + Math.sqrt(4 + 44 * Math.max(0, S.pos.y - 0.8))) / 22;
      _p.set(S.pos.x + S.vel.x * tf, 0, S.pos.z + S.vel.z * tf);
      _p.y = groundHeightAt(_p.x, _p.z, 0);
    } else rocketHit = !!predictRocket(_p);
    rocketReticle.position.copy(_p);
    // las retículas van siempre proyectadas en el suelo; en persecución, que se ven en rasante y lejos,
    // se agrandan con la distancia a la cámara para seguir distinguiéndose
    for (const r of [gunReticle, rocketReticle]) {
      r.position.y += 0.15; // sobre el suelo sin parpadeo
      r.material.depthTest = camMode === 2; // en persecución la aeronave las tapa, no al revés
      outlineMat.depthTest = camMode === 2;
      r.rotation.set(-Math.PI / 2, 0, r === rocketReticle ? -S.yaw : 0);
      r.scale.setScalar(
        camMode === 2 ? THREE.MathUtils.clamp(camera.position.distanceTo(r.position) / (A10 ? 85 : 60), 1, 2.6) : 1,
      );
    }
    const isHellfire = !gunSel && ROCKETS[rocketSel].id === 'hellfire';
    const newLock = isHellfire && ammo.hellfire > 0 ? findLock() : null;
    if (newLock && newLock !== lockTarget) beep(1200, 0.05, 'sine', 0.05);
    lockTarget = newLock;
    rocketReticle.visible = !gunSel && !isHellfire && rocketHit && !S.dead; // solo la del arma elegida
    gunReticle.visible &&= gunSel;
    lockRing.visible = !!lockTarget;
    if (lockTarget) {
      lockRing.position.set(lockTarget.group.position.x, 0.15, lockTarget.group.position.z);
      lockRing.rotation.z += dt * 2;
      lockRing.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.06);
    }

    // rotor: el sonido sube con el esfuerzo
    if (rotorFilter)
      rotorFilter.frequency.value =
        AIRCRAFT === 'a10' ? 260 + S.speed * 9 : 180 + S.vel.length() * 4 + Math.abs(S.vy) * 10;
  }

  // ================================================================ CÁMARA
  // Cenital con algo de inclinación; mira por delante de la aeronave, sube con la altitud y el zoom.
  // C alterna: cenital con norte fijo, cenital orientada al rumbo y persecución (detrás de la aeronave,
  // viendo el horizonte; la de inicio). El plano lejano se ajusta a cada vista.
  const camPos = new THREE.Vector3(START.x, 60, START.z + 20),
    camLook = START.clone();
  let camYaw = 0;
  const shortTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // giro más corto
  function updateCamera(dt) {
    zoom = THREE.MathUtils.damp(zoom, ZOOMS[zoomIdx], 4, dt);
    camYaw += shortTurn(camYaw, camMode ? S.yaw : 0) * (1 - Math.exp(-(camMode === 2 ? 2.2 : camMode ? 2 : 3) * dt));
    let desired, target, k, viewFar;
    if (camMode === 2) {
      // persecución: detrás y algo por encima, mirando por delante y un poco hacia abajo
      const dirX = -Math.sin(camYaw),
        dirZ = -Math.cos(camYaw),
        dist = (A10 ? 26 : 16) * zoom,
        up = (A10 ? 8 : 6) * zoom;
      desired = new THREE.Vector3(S.pos.x - dirX * dist, S.pos.y + up, S.pos.z - dirZ * dist);
      desired.y = Math.max(desired.y, groundHeightAt(desired.x, desired.z, 1) + 3);
      target = new THREE.Vector3(S.pos.x + dirX * 45, S.pos.y - 9, S.pos.z + dirZ * 45);
      viewFar = 3000; // se ve hasta el horizonte
      k = 8;
    } else {
      const ahead = S.vel.clone().multiplyScalar(0.35).addScaledVector(fwd, 4); // mirar hacia donde vamos y apuntamos
      const height = (A10 ? 46 + S.pos.y * 0.5 : 34 + S.pos.y * 0.7) * zoom,
        back = height * 0.38;
      target = new THREE.Vector3(S.pos.x + ahead.x, S.pos.y * 0.5, S.pos.z + ahead.z);
      desired = new THREE.Vector3(target.x + Math.sin(camYaw) * back, height, target.z + Math.cos(camYaw) * back);
      viewFar = 420 * zoom; // mirando hacia abajo basta con menos
      k = 3;
    }
    const far = Math.round(viewFar); // plano lejano: lo que queda más allá no se dibuja
    if (camera.far !== far) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    camPos.x = THREE.MathUtils.damp(camPos.x, desired.x, k, dt);
    camPos.y = THREE.MathUtils.damp(camPos.y, desired.y, k * 0.7, dt);
    camPos.z = THREE.MathUtils.damp(camPos.z, desired.z, k, dt);
    camLook.x = THREE.MathUtils.damp(camLook.x, target.x, k + 1, dt);
    camLook.y = THREE.MathUtils.damp(camLook.y, target.y, k + 1, dt);
    camLook.z = THREE.MathUtils.damp(camLook.z, target.z, k + 1, dt);
    camera.position.copy(camPos);
    const sh = Math.max(S.crash, shake);
    if (sh > 0)
      camera.position.add(
        new THREE.Vector3((Math.random() - 0.5) * sh * 2, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh * 2),
      );
    camera.lookAt(camLook);
  }

  // ================================================================ HUD INFERIOR
  // Panel único abajo: instrumentos (altitud, velocidad, brújula, blindaje) en un canvas 2D,
  // fichas de armas en HTML, minimapa centrado en la aeronave y avisos (toast) arriba.
  // fitPanel() lo escala para que nunca se salga de la ventana.
  const $ = id => document.getElementById(id);
  const C = { yel: '#ffd76a', dim: 'rgba(255,255,255,.22)', txt: '#e9e4cf', red: '#ff5a4a', grn: '#8fe07a' };

  // lienzo nítido en pantallas HiDPI
  function hiDPI(canvas) {
    const w = canvas.width,
      h = canvas.height,
      r = Math.min(devicePixelRatio || 1, 2);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = w * r;
    canvas.height = h * r;
    const ctx = canvas.getContext('2d');
    ctx.scale(r, r);
    return { ctx, w, h };
  }

  // --- iconos (SVG) ---
  const rocketSvg = (cx, w, top, bot) =>
    `<path d="M${cx - w / 2} ${top + w * 1.5} Q${cx} ${top - 1} ${cx + w / 2} ${top + w * 1.5} V${bot} H${cx - w / 2} Z"/>` +
    `<path d="M${cx - w / 2} ${bot - 6} L${cx - w / 2 - 4} ${bot + 1} H${cx - w / 2} Z M${cx + w / 2} ${bot - 6} L${cx + w / 2 + 4} ${bot + 1} H${cx + w / 2} Z"/>`;
  const ICONS = {
    gun: [4, 12, 20].map(x => `<path d="M${x} 32 V15 Q${x + 3} 3 ${x + 6} 15 V32 Z"/>`).join(''),
    hydra: rocketSvg(9, 4, 3, 31) + rocketSvg(21, 4, 3, 31),
    hellfire: rocketSvg(15, 7, 2, 31) + '<path d="M11.5 13 l-4 6 h4z M18.5 13 l4 6 h-4z"/>',
    bomb: '<path d="M15 2 Q21.5 7 21.5 15 V23 Q21.5 28 15 29 Q8.5 28 8.5 23 V15 Q8.5 7 15 2Z"/><path d="M9.5 27 L6 34 H24 L20.5 27Z"/>',
    flare:
      '<circle cx="15" cy="8" r="5"/><path d="M15 13 L8 33 M15 13 L15 34 M15 13 L22 33" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    cluster:
      rocketSvg(10, 5, 9, 32) +
      '<circle cx="21" cy="5" r="2"/><circle cx="26" cy="11" r="2"/><circle cx="19" cy="13" r="2"/><circle cx="25" cy="19" r="2"/>',
  };

  // --- fichas de armas ---
  const tiles = {};
  for (const [k, key] of [['gun', '0'], ...ROCKETS.map((r, i) => [r.id, String(i + 1)]), ['flare', 'X']]) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.innerHTML = `<span class="key">${key}</span><svg viewBox="0 0 30 36">${ICONS[k]}</svg><span class="n"></span><span class="bar"><i></i></span>`;
    $('weapons').appendChild(el);
    tiles[k] = { el, n: el.querySelector('.n'), bar: el.querySelector('.bar i'), last: '' };
  }
  function drawWeaponsHud() {
    const sel = gunSel ? 'gun' : ROCKETS[rocketSel].id;
    for (const k in tiles) {
      const t = tiles[k],
        left = Math.floor(ammo[k]);
      const firing = k === 'flare' ? flareCd > 0.2 : k === sel && held('Space') && left > 0;
      const cls = [
        'tile',
        k === sel && 'sel',
        k === 'hellfire' && k === sel && lockTarget && 'lock',
        left <= 0 && 'empty',
        firing && 'firing',
        rearming && 'rearm',
      ]
        .filter(Boolean)
        .join(' ');
      if (cls !== t.last) {
        t.el.className = cls;
        t.last = cls;
      }
      t.n.textContent = left;
      t.bar.style.width = `${(ammo[k] / AMMO_MAX[k]) * 100}%`;
    }
  }

  // --- instrumentos: cinta de altitud, velocímetro y brújula ---
  const inst = hiDPI($('inst'));
  function arc(ctx, x, y, r, a0, a1, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a1);
    ctx.stroke();
  }
  function drawInstruments(alt, speed, hdg) {
    const { ctx, w, h } = inst;
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // altitud: cinta vertical con marcas cada 10 m y flecha de ascenso/descenso
    const tx = 14,
      top = 8,
      bot = h - 8,
      frac = Math.min(1, alt / P.maxAlt),
      y = bot - (bot - top) * frac;
    const low = alt < 4 && S.pos.y > P.minAlt + 0.3;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(tx - 5, top, 10, bot - top);
    ctx.fillStyle = low ? C.red : C.yel;
    ctx.fillRect(tx - 5, y, 10, bot - y);
    ctx.fillStyle = C.dim;
    for (let m = 0; m <= P.maxAlt; m += 10) {
      const yy = bot - ((bot - top) * m) / P.maxAlt;
      ctx.fillRect(tx + 6, yy, m % 20 ? 3 : 6, 1);
    }
    ctx.fillStyle = low ? C.red : C.yel;
    ctx.beginPath();
    ctx.moveTo(tx + 7, y);
    ctx.lineTo(tx + 13, y - 4);
    ctx.lineTo(tx + 13, y + 4);
    ctx.fill();
    ctx.font = 'bold 15px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(alt.toFixed(0), tx + 16, THREE.MathUtils.clamp(y, top + 6, bot - 6));
    if (Math.abs(S.vy) > 0.6) {
      const up = S.vy > 0,
        ay = THREE.MathUtils.clamp(y, top + 6, bot - 6) + (up ? -14 : 14);
      ctx.beginPath();
      ctx.moveTo(tx + 22, ay + (up ? -4 : 4));
      ctx.lineTo(tx + 18, ay + (up ? 2 : -2));
      ctx.lineTo(tx + 26, ay + (up ? 2 : -2));
      ctx.fill();
    }

    // velocidad: arco de 270° con aguja
    const sx = 112,
      sy = h / 2 + 2,
      r = 38,
      a0 = Math.PI * 0.75,
      sweep = Math.PI * 1.5;
    const sf = Math.min(1, speed / (P.maxSpeed * 3.6));
    arc(ctx, sx, sy, r, a0, a0 + sweep, 'rgba(0,0,0,.45)', 7);
    arc(ctx, sx, sy, r, a0, a0 + sweep * sf, C.yel, 7);
    ctx.fillStyle = C.dim;
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (sweep * i) / 6;
      ctx.fillRect(sx + Math.cos(a) * (r - 10) - 1, sy + Math.sin(a) * (r - 10) - 1, 2, 2);
    }
    const na = a0 + sweep * sf;
    ctx.strokeStyle = C.txt;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(na) * 8, sy + Math.sin(na) * 8);
    ctx.lineTo(sx + Math.cos(na) * (r - 6), sy + Math.sin(na) * (r - 6));
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.yel;
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillText(speed.toFixed(0), sx, sy + 18);
    ctx.fillStyle = C.dim;
    ctx.font = '9px ui-monospace, monospace';
    ctx.fillText('km/h', sx, sy + 31);

    // blindaje: escudo y barra por segmentos (verde → amarillo → rojo)
    {
      const ax = 268,
        atop = 26,
        abot = h - 6,
        segs = 10,
        frac = Math.max(0, S.armor) / 100;
      const col = frac > 0.6 ? C.grn : frac > 0.3 ? C.yel : C.red;
      const show = frac > 0.3 || Math.sin(performance.now() / 120) > -0.3;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(ax + 8, 4);
      ctx.lineTo(ax + 16, 7);
      ctx.lineTo(ax + 15, 14);
      ctx.quadraticCurveTo(ax + 13, 19, ax + 8, 21);
      ctx.quadraticCurveTo(ax + 3, 19, ax + 1, 14);
      ctx.lineTo(ax, 7);
      ctx.closePath();
      ctx.fill();
      const segH = (abot - atop) / segs,
        lit = Math.ceil(frac * segs - 0.001);
      for (let i = 0; i < segs; i++) {
        ctx.fillStyle = i < lit && show ? col : 'rgba(0,0,0,.45)';
        ctx.fillRect(ax + 1, abot - (i + 1) * segH + 1, 14, segH - 2);
      }
    }

    // brújula: rosa con norte arriba (o girando con la cámara orientada) y flecha del rumbo
    const cx = 205,
      cy = h / 2,
      cr = 36,
      rot = camMode ? camYaw : 0;
    arc(ctx, cx, cy, cr, 0, Math.PI * 2, 'rgba(0,0,0,.45)', 6);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18;
      ctx.fillStyle = i % 9 ? C.dim : C.txt;
      const len = i % 9 ? 3 : 6;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(-0.75, -cr + 2, 1.5, len);
      ctx.restore();
    }
    ctx.font = 'bold 10px ui-monospace, monospace';
    [
      ['N', 0, C.red],
      ['E', 1, C.txt],
      ['S', 2, C.txt],
      ['O', 3, C.txt],
    ].forEach(([l, k, col]) => {
      const a = (k * Math.PI) / 2;
      ctx.fillStyle = col;
      ctx.fillText(l, Math.sin(a) * (cr - 15), -Math.cos(a) * (cr - 15));
    });
    const pp = prefPoint();
    if (pp) {
      // marca azul en la rosa: el rumbo hacia el objetivo preferente
      ctx.save();
      ctx.rotate((pp.brg * Math.PI) / 180);
      ctx.strokeStyle = PREF_COL; // aguja desde el centro hasta el aro
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -cr + 9);
      ctx.stroke();
      ctx.fillStyle = PREF_COL; // y punta grande sobre el aro, con borde oscuro
      ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -cr + 12);
      ctx.lineTo(7, -cr - 2);
      ctx.lineTo(-7, -cr - 2);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    ctx.rotate(-S.yaw);
    ctx.fillStyle = C.yel;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(6, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // --- minimapa: centrado en el Apache, norte arriba, 360 m de lado; la base siempre señalada ---
  const mmc = hiDPI($('minimap')),
    MM = mmc.w,
    MAP_ZOOMS = [180, 360, 720];
  let mapZoomIdx = 1,
    VIEW = MAP_ZOOMS[1],
    mmScale = MM / VIEW;
  const BASE_RES = 0.5; // píxeles por metro del mapa de fondo
  const mmBase = document.createElement('canvas');
  mmBase.width = mmBase.height = WORLD * BASE_RES;
  {
    const g = mmBase.getContext('2d'),
      k = BASE_RES,
      W = WORLD / 2;
    g.fillStyle = SC.mm;
    g.fillRect(0, 0, WORLD * k, WORLD * k);
    g.fillStyle = g.strokeStyle = '#4f8a96';
    if (WATER.river) {
      g.lineWidth = 26 * k;
      g.beginPath();
      WATER.river.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x + W) * k, (z + W) * k));
      g.stroke();
    }
    g.fillStyle = '#d6e6ee';
    for (const [x, z, rx, rz] of WATER.lakes) {
      g.beginPath();
      g.ellipse((x + W) * k, (z + W) * k, rx * k, rz * k, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#3f3e3b';
    g.fillRect((RW.x - RW.w / 2 + W) * k, (RW.z - RW.len / 2 + W) * k, RW.w * k, RW.len * k);
    g.fillStyle = '#4a4844';
    g.fillRect((BASE.x - 4 + W) * k, 0, 8 * k, (ROAD_END + W) * k);
    g.fillStyle = '#9a978c';
    g.fillRect((BASE.x - 46 + W) * k, (BASE.z - 40 + W) * k, 92 * k, 80 * k);
    g.fillStyle = '#d9cfb6';
    for (const o of obstacles)
      ((g.fillStyle = o.tree ? SC.mmTree : '#d9cfb6'),
        g.fillRect((o.x - o.hw + W) * k, (o.z - o.hd + W) * k, Math.max(1, o.hw * 2 * k), Math.max(1, o.hd * 2 * k)));
    g.strokeStyle = C.grn;
    g.lineWidth = 2;
    g.strokeRect((BASE.x - 46 + W) * k, (BASE.z - 40 + W) * k, 92 * k, 80 * k);
  }
  // Iconos de los objetivos (los mismos de la ficha) como imágenes, por color, para los mapas
  const MAPCOL = { pri: '#ff5a4a', sec: '#ffb84a', host: '#6fe3ff', dead: '#3a3a3a' };
  const PRIMARY_KINDS = new Set(
    MISSION
      ? objectivesOf(MISSION, AIRCRAFT)
          .filter(o => o.primary)
          .flatMap(o => o.kinds)
      : [],
  );
  const iconCache = new Map();
  function iconImg(kind, color) {
    const key = kind + color;
    if (!iconCache.has(key)) {
      const img = new Image();
      img.src =
        'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 28 18" width="56" height="36"><g fill="${color}" stroke="#000" stroke-width="1.2" paint-order="stroke">${OBJ_ICON[kind]}</g></svg>`,
        );
      iconCache.set(key, img);
    }
    return iconCache.get(key);
  }
  // dibuja el icono centrado en (x, y) con w px de ancho; false si aún no ha cargado
  function drawIcon(g, kind, color, x, y, w) {
    const img = iconImg(kind, color);
    if (!img.complete || !img.naturalWidth) return false;
    g.drawImage(img, x - w / 2, y - (w * 9) / 28, w, (w * 18) / 28);
    return true;
  }
  const toMM = (x, z) => [(x - S.pos.x) * mmScale + MM / 2, (z - S.pos.z) * mmScale + MM / 2];
  function drawMinimap() {
    VIEW = MAP_ZOOMS[mapZoomIdx];
    mmScale = MM / VIEW;
    const ctx = mmc.ctx,
      W = WORLD / 2;
    ctx.fillStyle = '#5a4b30';
    ctx.fillRect(0, 0, MM, MM);
    ctx.drawImage(
      mmBase,
      (S.pos.x - VIEW / 2 + W) * BASE_RES,
      (S.pos.z - VIEW / 2 + W) * BASE_RES,
      VIEW * BASE_RES,
      VIEW * BASE_RES,
      0,
      0,
      MM,
      MM,
    );
    const blink = Math.sin(performance.now() / 130) > 0;
    for (const t of targets) {
      if (!t.group.visible || (!t.alive && t.kind === 'rehén')) continue;
      const [x, y] = toMM(t.group.position.x, t.group.position.z);
      if (x < -4 || y < -4 || x > MM + 4 || y > MM + 4) continue;
      if (!t.alive) {
        ctx.fillStyle = '#2b2b2b';
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        continue;
      }
      const col =
        t.kind === 'rehén' ? (blink ? '#ffffff' : MAPCOL.host) : PRIMARY_KINDS.has(t.kind) ? MAPCOL.pri : MAPCOL.sec;
      if (t.kind === 'soldado' || t.kind === 'rehén') {
        ctx.fillStyle = col;
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      } else drawIcon(ctx, t.kind, col, x, y, 13); // vehículos y edificios: su icono
      if (t === lockTarget && blink) {
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
      }
    }
    // objetivo preferente: línea azul hacia él (hasta el borde si queda fuera) con rumbo y distancia
    checkPref();
    const pp = prefPoint();
    if (pp && !S.dead) {
      let [qx, qy] = toMM(pp.x, pp.z);
      const ddx = qx - MM / 2,
        ddy = qy - MM / 2,
        dl = Math.hypot(ddx, ddy),
        inside = dl < MM / 2 - 8;
      if (!inside) ((qx = MM / 2 + (ddx / dl) * (MM / 2 - 8)), (qy = MM / 2 + (ddy / dl) * (MM / 2 - 8)));
      ctx.strokeStyle = PREF_COL;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(MM / 2, MM / 2);
      ctx.lineTo(qx, qy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(qx, qy, inside ? 6 : 3.5, 0, 7);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = 'bold 8px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = PREF_COL;
      ctx.fillText(`${Math.round(pp.brg).toString().padStart(3, '0')}° ${fmtDist(pp.dist)}`, MM - 3, MM - 14);
      ctx.textAlign = 'left';
    }
    // base: si queda fuera, una flecha verde en el borde señala hacia ella
    let [bx, by] = toMM(BASE.x, BASE.z);
    const inside = bx > 6 && by > 6 && bx < MM - 6 && by < MM - 6;
    if (!inside) {
      const a = Math.atan2(by - MM / 2, bx - MM / 2),
        r = MM / 2 - 7;
      const ex = MM / 2 + Math.cos(a) * r,
        ey = MM / 2 + Math.sin(a) * r;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = C.grn;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Apache en el centro
    ctx.save();
    ctx.translate(MM / 2, MM / 2);
    ctx.rotate(-S.yaw);
    ctx.fillStyle = C.yel;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4, 4.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', MM / 2, 9);
    ctx.textAlign = 'left';
    ctx.font = '8px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fillText(`${VIEW} m · M`, 4, MM - 4);
  }

  // --- avisos arriba: solo cuando hace falta ---
  const toast = $('toast');
  let toastLast = '';
  function drawToast() {
    const sel = gunSel ? { id: 'gun', name: 'MUNICIÓN DE CAÑÓN' } : ROCKETS[rocketSel];
    let msg = '',
      color = C.yel;
    if (S.dead) {
      msg = 'DERRIBADO';
      color = C.red;
    } else if (samIncoming()) {
      msg = ammo.flare > 0 ? '¡MISIL! · X BENGALAS' : '¡MISIL! · SIN BENGALAS · ESQUIVA';
      color = C.red;
    } else if (msgT > 0) {
      msg = msgText;
      color = msgColor;
    } else if (hostRunning) {
      msg = 'EMBARCANDO REHENES';
      color = C.grn;
    } else if (aboard) {
      msg = `${aboard} REHENES A BORDO · LLÉVALOS A LA BASE`;
      color = C.grn;
    } else if (A10 && outOfZone) {
      msg = 'FUERA DE ZONA · VIRANDO';
      color = C.yel;
    } else if (A10 && S.onGround && S.speed < ROTATE_SPEED && !rearming) {
      msg =
        S.speed < 1
          ? `EN PISTA · R ACELERA · S DESPEGA${canSwap() ? ' · T APACHE' : ''}`
          : `RODANDO · DESPEGUE A ${(ROTATE_SPEED * 3.6) | 0} km/h`;
      color = C.yel;
    } else if (A10 && overRunway && !S.onGround && S.pos.y < 20 && S.speed > LAND_SPEED) {
      msg = `DEMASIADO RÁPIDO · ATERRIZA A MENOS DE ${(LAND_SPEED * 3.6) | 0} km/h (F)`;
      color = C.yel;
    } else if (S.armor < 30) {
      msg = 'BLINDAJE CRÍTICO · VUELVE A LA BASE';
      color = C.red;
    } else if (threat) {
      msg = 'AMENAZA ANTIAÉREA';
      color = C.red;
    } else if (rearming) {
      msg = `REARMANDO${canSwap() ? ` · T CAMBIA A ${OTHER_NAME}` : ''}`;
      color = C.grn;
    } else if (canSwap()) {
      msg = `EN BASE · T CAMBIA A ${OTHER_NAME}`;
      color = C.grn;
    } else if (ammo[sel.id] <= 0 && ammo.gun <= 0) {
      msg = 'SIN MUNICIÓN · VUELVE A LA BASE';
      color = C.red;
    } else if (ammo[sel.id] <= 0) {
      msg = `SIN ${sel.name}`;
      color = C.red;
    }
    const key = msg + color;
    if (key === toastLast) return;
    toastLast = key;
    toast.classList.toggle('show', !!msg);
    if (msg) {
      toast.textContent = msg;
      toast.style.color = color;
    }
  }

  // --- el panel se encoge para caber siempre en la ventana ---
  const panelEl = $('panel');
  function fitPanel() {
    panelEl.style.transform = 'translateX(-50%)';
    const s = Math.min(1, (innerWidth - 16) / panelEl.offsetWidth, (innerHeight * 0.26) / panelEl.offsetHeight);
    panelEl.style.transform = `translateX(-50%) scale(${s})`;
    document.body.style.setProperty('--panelH', `${Math.ceil(panelEl.offsetHeight * s) + 10}px`);
  }
  addEventListener('resize', fitPanel);
  fitPanel();

  function drawPanel(alt, speed, hdg) {
    drawWeaponsHud();
    drawInstruments(alt, speed, hdg);
    drawMinimap();
    drawToast();
  }

  // ================================================================ HORA DEL DÍA, CALIDAD Y LUCES DE NOCHE
  // foco bajo el morro y luces de navegación (se ven sobre todo de noche)
  const searchlight = new THREE.SpotLight('#fff1d0', 0, 110, 0.42, 0.6, 1.3);
  searchlight.position.set(0, -0.6, A10 ? -5 : -3.4);
  body.add(searchlight);
  searchlight.target.position.set(0, -16, -24);
  body.add(searchlight.target);
  const navMat = c => new THREE.MeshBasicMaterial({ color: c });
  const navLights = (
    A10
      ? [
          ['#ff2a2a', -6.2, -0.2, -0.3],
          ['#2aff5a', 6.2, -0.2, -0.3],
          ['#ffffff', 0, 0.4, 5.6],
        ]
      : [
          ['#ff2a2a', -1.95, 0.12, 0.25],
          ['#2aff5a', 1.95, 0.12, 0.25],
          ['#ffffff', 0, 2.1, 7.9],
        ]
  ).map(([c, x, y, z]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), navMat(c));
    m.position.set(x, y, z);
    body.add(m);
    return m;
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), navMat('#ff3030'));
  beacon.position.set(0, 0.75, A10 ? 3.0 : 1.6);
  body.add(beacon);
  const baseLights = [
    [-20, -12],
    [22, -14],
    [27, 12],
    [-18, 24],
  ].map(([dx, dz]) => {
    const l = new THREE.PointLight('#ffcf8a', 0, 60, 1.2);
    l.position.set(BASE.x + dx, 7, BASE.z + dz);
    scene.add(l);
    box(0.15, 7, 0.15, trackMat, BASE.x + dx, 3.5, BASE.z + dz, scene);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), navMat('#ffe2a8'));
    bulb.position.copy(l.position);
    scene.add(bulb);
    return l;
  });
  // amanecer, día, atardecer, noche: cielo, luces y dirección del sol (rasante al amanecer y al atardecer)
  const TIMES = [
    {
      name: 'AMANECER',
      sky: '#e7b9a0',
      hemi: '#ffd9c2',
      hemiK: 0.75,
      sun: '#ffb47a',
      sunK: 1.6,
      sunPos: [-90, 28, -10],
      lights: 0.15,
      tint: 0.35,
    },
    { name: 'DÍA', hemi: '#dfefff', hemiK: 1.2, sun: '#fff4dd', sunK: 2.2, sunPos: [30, 80, 20], lights: 0, tint: 0 },
    {
      name: 'ATARDECER',
      sky: '#d98a5f',
      hemi: '#ffc39a',
      hemiK: 0.7,
      sun: '#ff8a4a',
      sunK: 1.8,
      sunPos: [90, 22, 15],
      lights: 0.3,
      tint: 0.45,
    },
    {
      name: 'NOCHE',
      sky: '#0a1020',
      hemi: '#5a6c9e',
      hemiK: 0.45,
      hemiGround: '#18130c',
      sun: '#9db4ff',
      sunK: 0.5,
      sunPos: [30, 80, 20],
      lights: 1,
      tint: 0,
    },
  ];
  let sunOffset = TIMES[1].sunPos;
  function applyTimeOfDay(i) {
    const T = TIMES[i];
    const bg = new THREE.Color(SC.sky).lerp(new THREE.Color(T.sky ?? SC.sky), i === 3 ? 1 : T.tint * 1.6).getStyle();
    scene.background.set(bg);
    document.body.style.background = bg;
    hemi.color.set(T.hemi);
    hemi.groundColor.set(T.hemiGround ?? SC.hemiGround);
    hemi.intensity = T.hemiK;
    sun.color.set(T.sun);
    sun.intensity = T.sunK;
    sunOffset = T.sunPos;
    // las luces a intensidad 0 siguen costando en cada píxel: se ocultan (cambiar el número de luces
    // recompila los shaders, por eso solo se hace al cambiar la hora, no durante el juego)
    searchlight.intensity = T.lights === 1 ? 1400 : 0; // el foco, solo de noche
    searchlight.visible = searchlight.intensity > 0;
    for (const l of baseLights) {
      l.intensity = 160 * T.lights;
      l.visible = l.intensity > 0;
    }
  }
  function applyQuality() {
    const Q = QUALITY[settings.quality];
    renderer.setPixelRatio(Math.min(devicePixelRatio, Q.dpr));
    renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (sun.shadow.mapSize.x !== Q.shadow) {
      sun.shadow.mapSize.set(Q.shadow, Q.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null; // se recrea con el nuevo tamaño
    }
    scene.traverse(o => {
      if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true));
    }); // recompilar sombras
  }
  function applySettings() {
    saveSettings();
    document.body.classList.toggle('crt', settings.crt > 0);
    document.body.style.setProperty('--crt', settings.crt / 5);
    applyTimeOfDay(settings.time);
    applyQuality();
    needsRender = true;
    if (audio) {
      if (!settings.sound) audio.suspend();
      else if (!menuMode) audio.resume();
    }
  }

  // ================================================================ MENÚS: PRINCIPAL, PAUSA, FIN DE MISIÓN
  const AIRCRAFT_INFO = {
    apache: {
      name: 'AH-64 APACHE',
      short: 'APACHE',
      desc: 'Helicóptero de ataque. Vuelo estacionario, cañón de 30 mm, Hydra, Hellfire y racimo. Puede aterrizar y rescatar rehenes.',
    },
    a10: {
      name: 'A-10 THUNDERBOLT II',
      short: 'A-10',
      desc: 'Avión de apoyo cercano. Rápido y blindado, cañón GAU-8, Maverick y bombas. No puede aterrizar fuera de la pista ni rescatar rehenes.',
    },
  };
  const missionsFor = a => MISSIONS.filter(m => (m.aircraft ?? ['apache', 'a10']).includes(a));
  // cada despegue trae un despliegue nuevo, salvo que la ficha ya haya fijado uno (seed)
  // pref: sitio del objetivo preferente elegido en la ficha (opcional)
  const startMission = (id, a = AIRCRAFT, seed = (Math.random() * 2 ** 31) | 0, pref = null) => {
    location.hash = `m=${id}&a=${a}&s=${seed}${pref !== null ? `&p=${pref}` : ''}`;
    location.reload();
  };
  const toTitle = () => {
    history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  };
  const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  const KEYS_HTML = `<table class="keys">
  <tr><td>W / S</td><td>Apache: avanzar / frenar · A-10: bajar / subir</td></tr>
  <tr><td>A / D</td><td>Girar</td></tr>
  <tr><td>Q / E</td><td>Desplazamiento lateral (solo Apache)</td></tr>
  <tr><td>R / F · AvPág / RePág</td><td>Apache: subir / bajar · A-10: acelerar / frenar</td></tr>
  <tr><td>Espacio</td><td>Disparar el arma seleccionada</td></tr>
  <tr><td>Tab</td><td>Siguiente arma (Mayús+Tab: anterior)</td></tr>
  <tr><td>0 · 1 2 3</td><td>Cañón · armas del soporte</td></tr>
  <tr><td>O</td><td>Objetivos de la misión</td></tr>
  <tr><td>Clic en el mapa (O)</td><td>Objetivo preferente: rumbo en minimapa y brújula, prioridad de los misiles</td></tr>
  <tr><td>M</td><td>Zoom del mapa</td></tr>
  <tr><td>C</td><td>Cámara: cenital / cenital orientada / persecución</td></tr>
  <tr><td>T</td><td>En la base: cambiar de aeronave (Apache ⇄ A-10) y seguir la misión</td></tr>
  <tr><td>Z · + − · rueda</td><td>Zoom de la cámara</td></tr>
  <tr><td>Esc</td><td>Pausa y menú</td></tr></table>`;
  const HELP_HTML = `<div class="help">
  <p><b>Misión.</b> Cumple los objetivos <b>principales</b> para completarla; los <b>secundarios</b> suman. Pulsa <b>O</b> para verlos.</p>
  <p><b>Base.</b> Al sur, amurallada y fuera del alcance enemigo. Posa el Apache en el helipuerto, o aterriza el A-10 en la pista y detente, para <b>rearmar y reparar</b>. El A-10 despega y aterriza siempre en la pista.</p>
  <p><b>Armas.</b> El cañón y los cohetes impactan en las retículas del suelo. El Hellfire y el Maverick fijan solos el blanco que tengas delante (rombo rojo).</p>
  <p><b>Amenazas.</b> Los <b>antiaéreos</b> alcanzan a cualquier altura; destruye el <b>radar</b> y perderán precisión. Los <b>tanques</b> solo te alcanzan si vuelas bajo; la <b>infantería</b>, de cerca.</p>
  <p><b>Rehenes</b> (solo Apache). Aterriza junto a ellos: suben a bordo, hasta 8. Llévalos al helipuerto. Cuidado con el fuego amigo.</p></div>`;

  const menuEl = $('menu'),
    menuBody = $('menuBody');
  let menuMode = null,
    menuPage = 'main',
    menuFocus = 0,
    menuItems = [],
    menuAircraft = 'apache';
  let missionTime = 0,
    missionDone = false,
    endTimer = -1;

  function statsHtml() {
    const hs = targets.filter(t => t.kind === 'rehén');
    const sec = objectivesOf(MISSION).filter(o => !o.primary && objectiveStatus(o).total);
    return `<table class="keys stats">
    <tr><td>Tiempo</td><td>${fmtTime(missionTime)}${newRecord ? ' · <b>¡RÉCORD!</b>' : ''}</td></tr>
    <tr><td>Dificultad</td><td>${D().name}</td></tr>
    <tr><td>Destruidos</td><td>${kills}</td></tr>
    <tr><td>Secundarios</td><td>${sec.filter(o => objectiveStatus(o).done).length} / ${sec.length}</td></tr>
    ${AIRCRAFT === 'apache' && hs.length ? `<tr><td>Rehenes a salvo</td><td>${rescued} / ${hs.length}</td></tr>` : ''}
    <tr><td>Derribos</td><td>${losses}</td></tr></table>`;
  }
  // marca de misión cumplida en la lista: ✓, mejor tiempo y dificultad superada
  function recordTag(id, aircraft) {
    const r = progress[id]?.[aircraft];
    return r ? `<span class="rec">✓ ${fmtTime(r.time)} · ${DIFFS[r.diff].name}</span>` : '';
  }
  function pages() {
    const pause = menuMode === 'pause';
    return {
      main: pause
        ? {
            title: 'PAUSA',
            items: [
              ['CONTINUAR', closeMenu],
              [
                'OBJETIVOS',
                () => {
                  closeMenu();
                  objOpen = true;
                },
              ],
              ['OPCIONES', () => go('options')],
              ['AYUDA', () => go('help')],
              ['TECLADO', () => go('keys')],
              ['REINICIAR MISIÓN', () => startMission(MISSION.id)],
              ['MENÚ PRINCIPAL', toTitle],
            ],
          }
        : {
            items: [
              ['MISIONES', () => go('aircraft')],
              ['OPCIONES', () => go('options')],
              ['AYUDA', () => go('help')],
              ['TECLADO', () => go('keys')],
            ],
          },
      aircraft: {
        title: 'AERONAVE',
        items: Object.entries(AIRCRAFT_INFO)
          .map(([id, a]) => [
            `<b>${a.name}</b><small>${a.desc}</small>`,
            () => {
              menuAircraft = id;
              go('missions');
            },
            'card',
          ])
          .concat([['VOLVER', () => go('main')]]),
      },
      missions: {
        title: `MISIONES · ${AIRCRAFT_INFO[menuAircraft].short}`,
        items: missionsFor(menuAircraft)
          .map((m, i) => [
            `<b>${i + 1}. ${m.name}${recordTag(m.id, menuAircraft)}</b><span class="scn">${SCENARIOS[m.scenario].name}</span>`,
            () => {
              briefMission = m;
              briefSeed = (Math.random() * 2 ** 31) | 0;
              briefPref = null;
              go('brief');
            },
          ])
          .concat([['VOLVER', () => go('aircraft')]]),
      },
      brief: briefMission && {
        html: briefHtml(briefMission, menuAircraft, false),
        after: () => drawMissionMap(menuBody.querySelector('canvas'), briefMission, menuAircraft, false),
        items: [
          ['DESPEGAR', () => startMission(briefMission.id, menuAircraft, briefSeed, briefPref)],
          ['VOLVER', () => go('missions', missionsFor(menuAircraft).indexOf(briefMission))],
        ],
      },
      options: {
        title: 'OPCIONES',
        items: [
          [
            `MODO CRT <span class="val">${settings.crt ? '▮'.repeat(settings.crt) + '▯'.repeat(5 - settings.crt) + ' ' + settings.crt : 'NO'}</span>`,
            () => setCrt((settings.crt + 1) % 6),
            'crt-opt',
          ],
          [`HORA <span class="val">${TIMES[settings.time].name}</span>`, () => setTime(settings.time + 1)],
          [
            `CALIDAD GRÁFICA <span class="val">${QUALITY[settings.quality].name}</span>`,
            () => setQuality((settings.quality + 1) % 3),
          ],
          [
            `SONIDO <span class="val">${settings.sound ? 'SÍ' : 'NO'}</span>`,
            () => {
              settings.sound = !settings.sound;
              applySettings();
              go('options', 3);
            },
          ],
          [`DIFICULTAD <span class="val">${D().name}</span>`, () => setDiff((settings.diff + 1) % 3)],
          ['VOLVER', () => go('main', 2)],
        ],
      },
      help: { title: 'AYUDA', html: HELP_HTML, items: [['VOLVER', () => go('main', 2)]] },
      keys: { title: 'TECLADO', html: KEYS_HTML, items: [['VOLVER', () => go('main', 3)]] },
      end: {
        title: 'MISIÓN CUMPLIDA',
        html: MISSION ? statsHtml() : '',
        items: [
          ['SEGUIR VOLANDO', closeMenu],
          ['REPETIR MISIÓN', () => startMission(MISSION.id)],
          ['MENÚ PRINCIPAL', toTitle],
        ],
      },
    };
  }
  function setQuality(v) {
    settings.quality = THREE.MathUtils.clamp(v, 0, 2);
    applySettings();
    go('options', 2);
  }
  function setDiff(v) {
    settings.diff = v;
    saveSettings();
    go('options', 4);
  }
  function setTime(v) {
    settings.time = (v + 4) % 4;
    applySettings();
    go('options', 1);
  }
  function setCrt(v) {
    settings.crt = THREE.MathUtils.clamp(v, 0, 5);
    applySettings();
    go('options', 0);
  }
  function go(page, focus = 0) {
    menuPage = page;
    const p = pages()[page];
    menuItems = p.items;
    menuFocus = Math.min(focus, menuItems.length - 1);
    menuBody.innerHTML =
      (p.title ? `<h2>${p.title}</h2>` : '') +
      (p.html ?? '') +
      `<div class="items">${menuItems.map((it, i) => `<button class="item ${it[2] ?? ''}" data-i="${i}">${it[0]}</button>`).join('')}</div>`;
    menuEl.dataset.page = page;
    p.after?.();
    paintFocus();
  }
  function paintFocus() {
    menuBody.querySelectorAll('.item').forEach((b, i) => b.classList.toggle('focus', i === menuFocus));
  }
  function activate() {
    beep(880, 0.05, 'square', 0.04);
    menuItems[menuFocus]?.[1]();
  }
  menuBody.addEventListener('click', e => {
    const b = e.target.closest('.item');
    if (b) {
      menuFocus = +b.dataset.i;
      activate();
    }
  });
  menuBody.addEventListener('mousemove', e => {
    const b = e.target.closest('.item');
    if (b && +b.dataset.i !== menuFocus) {
      menuFocus = +b.dataset.i;
      paintFocus();
    }
  });
  function menuKey(e) {
    if (['ArrowUp', 'KeyW'].includes(e.code)) {
      menuFocus = (menuFocus + menuItems.length - 1) % menuItems.length;
      paintFocus();
      beep(520, 0.03, 'square', 0.03);
    } else if (['ArrowDown', 'KeyS', 'Tab'].includes(e.code)) {
      menuFocus = (menuFocus + 1) % menuItems.length;
      paintFocus();
      beep(520, 0.03, 'square', 0.03);
    } else if (
      menuPage === 'options' &&
      menuFocus < 3 &&
      ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)
    ) {
      const d = ['ArrowRight', 'KeyD'].includes(e.code) ? 1 : -1;
      [setCrt, setTime, setQuality][menuFocus]([settings.crt, settings.time, settings.quality][menuFocus] + d);
      beep(660, 0.04, 'square', 0.03);
    } else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) activate();
    else if (e.code === 'Escape') {
      if (menuPage === 'missions') go('aircraft');
      else if (menuPage === 'brief') go('missions', missionsFor(menuAircraft).indexOf(briefMission));
      else if (!['main', 'end'].includes(menuPage)) go('main');
      else if (menuMode === 'pause') closeMenu();
    }
    menuBody.querySelector('.item.focus')?.scrollIntoView({ block: 'nearest' });
  }
  function openMenu(mode, page = 'main') {
    menuMode = mode;
    paused = true;
    keys.clear();
    menuEl.classList.add('show');
    document.body.classList.add('in-menu');
    vkeys.clear();
    menuEl.classList.toggle('title', mode === 'title');
    document.body.classList.toggle('at-title', mode === 'title');
    go(page);
    needsRender = true;
    if (audio && mode !== 'title') audio.suspend();
  }
  function closeMenu() {
    if (menuMode === 'title') return;
    menuMode = null;
    paused = false;
    menuEl.classList.remove('show');
    document.body.classList.remove('in-menu');
    if (audio && settings.sound) audio.resume();
  }

  // ================================================================ OBJETIVOS DE LA MISIÓN (tecla O)
  const OBJ_ICON = {
    sam: '<rect x="1" y="10" width="21" height="3.5" rx="1"/><circle cx="5" cy="14.4" r="1.6"/><circle cx="11" cy="14.4" r="1.6"/><circle cx="18" cy="14.4" r="1.6"/><rect x="18" y="6" width="6" height="5" rx="1"/><path d="M3 9.5 L19 2 L20 3.8 L4.2 11Z"/><path d="M19 2 l4.6 -1.6 l-2.2 3.8z"/>',
    helicóptero:
      '<rect x="1" y="1" width="24" height="1.6" rx=".8"/><rect x="12" y="2.4" width="1.8" height="2.8"/><path d="M8 5 H18 Q23 5 23 9 Q23 12 18 12 H10 Q7 12 7 9Z"/><rect x="1" y="7.2" width="7" height="1.8"/><rect x="0.5" y="4.5" width="1.8" height="6"/><rect x="11" y="12" width="1.4" height="2.6"/><rect x="17" y="12" width="1.4" height="2.6"/><rect x="9" y="14.2" width="11" height="1.4"/>',
    tanque:
      '<rect x="1" y="10" width="24" height="5" rx="2"/><rect x="3" y="6" width="20" height="5"/><rect x="7" y="2" width="9" height="5" rx="1"/><rect x="15" y="3" width="11" height="2"/>',
    camión:
      '<rect x="1" y="2" width="15" height="9"/><rect x="17" y="5" width="7" height="6" rx="1"/><circle cx="5" cy="13" r="2.5"/><circle cx="12" cy="13" r="2.5"/><circle cx="21" cy="13" r="2.5"/>',
    antiaéreo:
      '<rect x="1" y="11" width="21" height="4.5" rx="2"/><rect x="4" y="7" width="13" height="5"/><path d="M13 8 L24 1.5 L25.2 3 L14 9.6Z M13 10 L24.5 5 L25.4 6.6 L14 11.6Z"/><rect x="7" y="3" width="1.4" height="4.5"/><rect x="4.5" y="2" width="6.5" height="1.6"/>',
    soldado:
      '<circle cx="11" cy="2.6" r="2.3"/><rect x="8.6" y="5.4" width="5" height="6" rx="1"/><rect x="8.8" y="11" width="1.9" height="5"/><rect x="11.5" y="11" width="1.9" height="5"/><rect x="12" y="6.8" width="11" height="1.5"/>',
    edificio:
      '<rect x="2" y="6" width="20" height="10"/><rect x="1" y="4.5" width="22" height="2"/><rect x="18" y="0" width="1.2" height="5"/><path d="M19.2 0 h5 v2.6 h-5z"/>',
    refinería:
      '<rect x="1" y="7" width="8" height="9" rx="1.5"/><rect x="10" y="9" width="7" height="7" rx="1.5"/><rect x="19" y="1" width="3.5" height="15"/><rect x="17.5" y="5" width="6.5" height="1"/><rect x="17.5" y="10" width="6.5" height="1"/>',
    radar:
      '<path d="M4 1 A9 7 0 0 0 22 1 Z"/><rect x="12" y="7" width="2" height="5"/><path d="M8 16 L12 11.5 L14 11.5 L18 16Z"/>',
    rehén:
      '<circle cx="13" cy="4.3" r="2.3"/><rect x="10.6" y="6.8" width="4.8" height="5.2" rx="1"/><rect x="10.8" y="11.6" width="1.8" height="4.4"/><rect x="13.4" y="11.6" width="1.8" height="4.4"/><path d="M10.8 7.6 L7 1.2 L8.3 0.5 L12 6.6Z M15.2 7.6 L19 1.2 L17.7 0.5 L14 6.6Z"/>',
  };
  function objectiveStatus(o) {
    const list = targets.filter(t => o.kinds.includes(t.kind));
    if (o.rescue) {
      const ok = list.filter(t => t.state === 'rescued').length,
        open = list.filter(t => ['waiting', 'running', 'aboard'].includes(t.state)).length;
      return { list, total: list.length, count: ok, done: list.length > 0 && open === 0 && ok > 0 };
    }
    const dead = list.filter(t => !t.alive).length;
    return { list, total: list.length, count: dead, done: list.length > 0 && dead === list.length };
  }
  const objPanel = $('objPanel');
  let objOpen = false,
    objT = 0;
  // ficha de misión (menú y tecla O): texto, objetivos y mapa. live = en partida, con el estado real
  function briefHtml(m, a, live) {
    const sc = SCENARIOS[m.scenario],
      objs = objectivesOf(m, a);
    const row = o => {
      let st;
      if (live) st = objectiveStatus(o);
      else {
        const n = briefLayout(m)
          .entries.filter(e => o.kinds.includes(e.kind))
          .reduce((a, e) => a + e.n, 0);
        st = { total: n, count: 0, list: [], done: false };
      }
      if (!st.total) return '';
      const pips = st.list
        .map(
          t =>
            `<i class="${o.rescue ? { waiting: 'host', running: 'host', aboard: 'aboard', rescued: 'ok', lost: 'dead' }[t.state] : t.alive ? '' : 'dead'}"></i>`,
        )
        .join('');
      return `<div class="obj ${st.done ? 'done' : ''} ${o.primary ? '' : 'sec'}"><svg viewBox="0 0 26 16">${OBJ_ICON[o.kinds[0]]}</svg>
      <span>${o.label}</span><b>${st.done ? '✓' : live ? `${st.count}/${st.total}` : `×${st.total}`}</b>${live ? `<div class="icons">${pips}</div>` : ''}</div>`;
    };
    return `<div class="brief"><div class="btext">
    <div class="mname">${m.name}</div><div class="mdesc">${sc.name} · ${AIRCRAFT_INFO[a].name}${live ? ` · ${fmtTime(missionTime)}` : ''}</div>
    <p class="bdesc">${m.desc}</p>
    <div class="objhead">PRINCIPALES</div>${objs
      .filter(o => o.primary)
      .map(row)
      .join('')}
    <div class="objhead">SECUNDARIOS</div>${objs
      .filter(o => !o.primary)
      .map(row)
      .join('')}
    <div class="legend"><i style="background:#ff5a4a"></i>principal <i style="background:#ffb84a"></i>secundario ${a === 'apache' ? '<i style="background:#6fe3ff"></i>rehenes ' : ''}<i style="background:#8fe07a"></i>base</div>
  </div><canvas class="mmap" width="640" height="640"></canvas></div>`;
  }
  // despliegue que enseña la ficha del menú: el de la semilla con la que se despegará
  let briefSeed = 1,
    briefPref = null; // objetivo preferente elegido en la ficha, antes de despegar
  const briefCache = { key: '', layout: null };
  function briefLayout(m) {
    const key = m.id + ':' + briefSeed;
    if (briefCache.key !== key) Object.assign(briefCache, { key, layout: layoutMission(m, briefSeed) });
    return briefCache.layout;
  }
  // Mapa de la misión (ficha del menú y tecla O): todo el frente, con cada grupo enemigo rotulado con su
  // icono, su nombre y cuántas unidades quedan. live = en partida, con las posiciones y el estado reales.
  function drawMissionMap(cv, m, a, live) {
    const sc = SCENARIOS[m.scenario],
      mx = sc.mx,
      g = cv.getContext('2d'),
      k = cv.width / WORLD;
    const px = x => (x + HALF) * k,
      pz = z => (z + HALF) * k;
    g.fillStyle = sc.mm;
    g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = 'rgba(255,255,255,.07)';
    g.lineWidth = 1;
    for (let v = -HALF; v <= HALF; v += 200) {
      g.beginPath();
      g.moveTo(0, pz(v));
      g.lineTo(cv.width, pz(v));
      g.stroke();
      g.beginPath();
      g.moveTo(px(v), 0);
      g.lineTo(px(v), cv.height);
      g.stroke();
    }
    if (sc.river) {
      g.strokeStyle = '#4f8a96';
      g.lineWidth = Math.max(3, 26 * k);
      g.beginPath();
      for (let x = -HALF; x <= HALF; x += 8) g[x > -HALF ? 'lineTo' : 'moveTo'](px(x), pz(riverZ(x)));
      g.stroke();
    }
    g.fillStyle = '#d6e6ee';
    for (const [x, z, rx, rz] of sc.lakes ?? []) {
      g.beginPath();
      g.ellipse(px(x), pz(z), rx * k, rz * k, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (const t of TOWNS) g.fillRect(px(t.x * mx - t.hw), pz(t.z - t.hd), t.hw * 2 * k, t.hd * 2 * k); // pueblos
    const bx = BASE0.x * mx,
      bz = BASE0.z;
    g.fillStyle = '#4a4844';
    g.fillRect(px(bx) - 1.5, 0, 3, pz(bz - 40));
    if (a === 'a10') {
      g.fillStyle = '#2f2e2b';
      g.fillRect(px(bx + mx * 100) - 2, pz(bz - 10 - RW.len / 2), 4, RW.len * k);
    }
    g.fillStyle = '#9a978c';
    g.fillRect(px(bx - 46), pz(bz - 40), 92 * k, 80 * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(bx - 46), pz(bz - 40), 92 * k, 80 * k);
    g.font = 'bold 13px ui-monospace, monospace';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    const label = (txt, x, y, col) => {
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(txt, x, y);
      g.fillStyle = col;
      g.fillText(txt, x, y);
    };
    label('BASE', px(bx), pz(bz + 40) + 15, '#8fe07a');
    // línea del frente: al sur de ella no hay enemigos
    g.setLineDash([6, 6]);
    g.strokeStyle = 'rgba(255,90,74,.45)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, pz(ENEMY_MAX_Z));
    g.lineTo(cv.width, pz(ENEMY_MAX_Z));
    g.stroke();
    g.setLineDash([]);
    const prim = new Set(
      objectivesOf(m, a)
        .filter(o => o.primary)
        .flatMap(o => o.kinds),
    );
    // unidades por sitio: [{kind, x, z, alive, host}] desde la partida (live) o desde el despliegue previsto
    const bySite = new Map();
    const put = (site, grp, u) => {
      if (!bySite.has(site)) bySite.set(site, { grp, units: [] });
      bySite.get(site).units.push(u);
    };
    if (live)
      for (const t of targets) {
        if (t.site === undefined) continue;
        const host = t.kind === 'rehén';
        if (host && (a === 'a10' || t.state === 'aboard')) continue;
        const alive = host ? t.state === 'waiting' || t.state === 'running' : t.alive;
        put(t.site, t.grp, { kind: t.kind, x: t.group.position.x, z: t.group.position.z, alive, host });
      }
    else
      for (const e of briefLayout(m).entries) {
        if (e.kind === 'rehén' && a === 'a10') continue;
        for (let i = 0; i < e.n; i++)
          put(e.site, e.grp, { kind: e.kind, x: e.x * mx, z: e.z, alive: true, host: e.kind === 'rehén' });
      }
    let pending = false;
    mapHits = [];
    const selSite = live ? prefSite : briefPref;
    const pp = live ? prefPoint() : null;
    if (pp && !S.dead) {
      // rumbo hacia el objetivo preferente
      g.setLineDash([8, 6]);
      g.strokeStyle = PREF_COL;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(px(S.pos.x), pz(S.pos.z));
      g.lineTo(px(pp.x), pz(pp.z));
      g.stroke();
      g.setLineDash([]);
    }
    for (const [site, { grp, units }] of bySite) {
      const alive = units.filter(u => u.alive),
        main = units.find(u => !u.host) ?? units[0];
      const isPri = prim.has(main.kind) || units.some(u => !u.host && prim.has(u.kind)),
        hasHost = alive.some(u => u.host);
      const col = !units.some(u => u.alive && u.kind === main.kind) ? MAPCOL.dead : isPri ? MAPCOL.pri : MAPCOL.sec;
      for (const u of units) {
        g.fillStyle = u.alive ? (u.host ? MAPCOL.host : col) : 'rgba(0,0,0,.45)';
        g.fillRect(px(u.x) - 1.5, pz(u.z) - 1.5, 3, 3);
      }
      const src = alive.length ? alive : units;
      const cx = px(src.reduce((s, u) => s + u.x, 0) / src.length),
        cy = pz(src.reduce((s, u) => s + u.z, 0) / src.length);
      // disco con el icono del grupo (aro cian si retiene rehenes) y su nombre con las unidades que quedan
      g.beginPath();
      g.arc(cx, cy, 15, 0, 7);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fill();
      const pref = site === selSite;
      if (pref && !live) {
        // en la ficha: rumbo desde la base
        g.setLineDash([8, 6]);
        g.strokeStyle = PREF_COL;
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(px(bx), pz(bz));
        g.lineTo(cx, cy);
        g.stroke();
        g.setLineDash([]);
      }
      g.lineWidth = pref ? 4 : 2.5;
      g.strokeStyle = pref ? PREF_COL : hasHost ? MAPCOL.host : col;
      g.stroke();
      if (pref) {
        g.beginPath();
        g.arc(cx, cy, 21, 0, 7);
        g.lineWidth = 2;
        g.stroke();
      }
      if (alive.some(u => !u.host)) mapHits.push({ site, x: cx, y: cy });
      if (!drawIcon(g, main.kind, col, cx, cy, 24)) pending = true;
      // cuenta solo las unidades del tipo principal del grupo (los cuarteles no cuentan a sus guardias)
      const mains = units.filter(u => u.kind === main.kind),
        n = mains.length,
        left = mains.filter(u => u.alive).length;
      const name = n === 1 ? (SINGULAR[main.kind] ?? GROUP_INFO[grp]) : GROUP_INFO[grp];
      const txt = !left ? `${name} ✓` : `${name}${n > 1 ? ` ×${live ? left : n}` : ''}`;
      const tx = Math.min(cv.width - g.measureText(txt).width / 2 - 4, Math.max(g.measureText(txt).width / 2 + 4, cx));
      label(txt, tx, cy + (pref ? 35 : 29), pref ? PREF_COL : !left ? 'rgba(255,255,255,.5)' : col);
      if (hasHost) label(`${alive.filter(u => u.host).length} rehenes`, tx, cy + 43, MAPCOL.host);
    }
    if (pending && !cv._retry) {
      cv._retry = true;
      setTimeout(() => {
        drawMissionMap(cv, m, a, live);
        cv._retry = false;
      }, 120);
    }
    if (live && !S.dead) {
      // nuestra aeronave
      g.save();
      g.translate(px(S.pos.x), pz(S.pos.z));
      g.rotate(-S.yaw);
      g.fillStyle = '#ffd76a';
      g.strokeStyle = '#000';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -12);
      g.lineTo(8, 9);
      g.lineTo(0, 4.5);
      g.lineTo(-8, 9);
      g.closePath();
      g.stroke();
      g.fill();
      g.restore();
    }
    g.fillStyle = 'rgba(255,255,255,.8)';
    g.font = 'bold 20px ui-monospace, monospace';
    g.textAlign = 'center';
    g.fillText('N', cv.width / 2, 24);
    g.font = '11px ui-monospace, monospace';
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.fillRect(10, cv.height - 14, 200 * k, 2);
    g.fillText('200 m', 14 + 200 * k, cv.height - 10);
    {
      g.textAlign = 'right';
      g.fillStyle = PREF_COL;
      g.fillText(
        selSite === null ? 'clic en un objetivo: preferente' : 'clic de nuevo: quitar preferente',
        cv.width - 10,
        cv.height - 10,
      );
    }
  }
  // ---- Objetivo preferente ----
  // En el mapa de la tecla O, un clic sobre un grupo enemigo lo marca como preferente (en azul): el
  // minimapa y la brújula señalan su rumbo y distancia, y los misiles guiados lo eligen antes que otros.
  const PREF_COL = '#4aa3ff';
  const prefRingMat = new THREE.MeshBasicMaterial({
    color: PREF_COL,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  let prefSite = null,
    mapHits = [];
  const prefUnits = () =>
    prefSite === null ? [] : targets.filter(t => t.site === prefSite && t.alive && t.kind !== 'rehén');
  // centro de lo que queda del grupo preferente, con rumbo (grados, 0 = norte) y distancia desde la aeronave
  function prefPoint() {
    const list = prefUnits();
    if (!list.length) return null;
    const x = list.reduce((a, t) => a + t.group.position.x, 0) / list.length,
      z = list.reduce((a, t) => a + t.group.position.z, 0) / list.length;
    const dx = x - S.pos.x,
      dz = z - S.pos.z;
    return { x, z, dist: Math.hypot(dx, dz), brg: ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360 };
  }
  const fmtDist = d => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);
  function setPref(site) {
    for (const t of targets) if (t.markMat0) ((t.mark.material = t.markMat0), (t.markMat0 = null));
    prefSite = site === prefSite ? null : site;
    for (const t of prefUnits()) ((t.markMat0 = t.mark.material), (t.mark.material = prefRingMat));
    const pp = prefPoint();
    if (pp) {
      const t = prefUnits()[0];
      flashMsg(
        `PREFERENTE: ${GROUP_INFO[t.grp].toUpperCase()} · RUMBO ${Math.round(pp.brg).toString().padStart(3, '0')}° · ${fmtDist(pp.dist)}`,
        PREF_COL,
        3,
      );
    } else if (site !== null) flashMsg('SIN OBJETIVO PREFERENTE', C.yel, 1.5);
    beep(880, 0.06, 'triangle', 0.04, 1100);
  }
  // se anula sola cuando el grupo queda destruido
  function checkPref() {
    if (prefSite !== null && !prefUnits().length) {
      prefSite = null;
      flashMsg('OBJETIVO PREFERENTE DESTRUIDO', C.grn, 2.5);
    }
  }
  // Indicador en pantalla: rombo azul sobre el objetivo preferente con su distancia; si queda fuera de
  // la vista (o detrás), una flecha en el borde de la pantalla señala hacia dónde girar.
  const prefMark = document.createElement('div');
  prefMark.id = 'prefMark';
  prefMark.innerHTML = '<i></i><span></span>';
  document.body.appendChild(prefMark);
  const prefLabel = prefMark.querySelector('span'),
    _pm = new THREE.Vector3();
  function updatePrefMark() {
    const pp = S.dead || objOpen ? null : prefPoint();
    prefMark.style.display = pp ? 'block' : 'none';
    if (!pp) return;
    const top = Math.max(...prefUnits().map(t => t.h ?? 2));
    _pm.set(pp.x, groundHeightAt(pp.x, pp.z, 0) + top + 4, pp.z).project(camera);
    const behind = _pm.z > 1,
      W = innerWidth,
      H = innerHeight;
    let sx = _pm.x,
      sy = _pm.y;
    if (behind) ((sx = -sx), (sy = -sy));
    const off = behind || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.88;
    if (off) {
      // al borde, en la dirección del objetivo (con margen para no tapar el panel de abajo)
      const k = Math.min(0.92 / Math.abs(sx || 1e-6), (sy < 0 ? 0.5 : 0.82) / Math.abs(sy || 1e-6));
      sx *= k;
      sy *= k;
    }
    prefMark.classList.toggle('edge', off);
    prefMark.style.left = `${((sx + 1) / 2) * W}px`;
    prefMark.style.top = `${((1 - sy) / 2) * H}px`;
    prefMark.firstChild.style.transform = off ? `rotate(${Math.atan2(-sy, sx) + Math.PI / 2}rad)` : '';
    prefLabel.textContent = fmtDist(pp.dist);
  }
  // clic en el mapa de la ficha del menú: elige el preferente con el que se despegará
  menuBody.addEventListener('pointerdown', e => {
    const cv = e.target.closest('canvas.mmap');
    if (!cv || !briefMission) return;
    const r = cv.getBoundingClientRect(),
      x = ((e.clientX - r.left) * cv.width) / r.width,
      y = ((e.clientY - r.top) * cv.height) / r.height;
    const hit = mapHits.find(h => Math.hypot(h.x - x, h.y - y) < 26);
    if (!hit) return;
    briefPref = hit.site === briefPref ? null : hit.site;
    beep(880, 0.06, 'triangle', 0.04, 1100);
    drawMissionMap(cv, briefMission, menuAircraft, false);
  });
  objPanel.addEventListener('pointerdown', e => {
    const cv = e.target.closest('canvas.mmap');
    if (!cv || !MISSION) return;
    const r = cv.getBoundingClientRect(),
      x = ((e.clientX - r.left) * cv.width) / r.width,
      y = ((e.clientY - r.top) * cv.height) / r.height;
    let best = null,
      bestD = 26;
    for (const h of mapHits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bestD) ((bestD = d), (best = h));
    }
    if (best) {
      setPref(best.site);
      objT = 0;
    }
  });

  let briefMission = null;
  function drawObjectives(dt) {
    objPanel.classList.toggle('show', objOpen && !!MISSION && !menuMode);
    if (!objOpen || !MISSION || (objT -= dt) > 0) return;
    objT = 0.25;
    objPanel.innerHTML = briefHtml(MISSION, AIRCRAFT, true) + '<div class="menu-hint">O cerrar</div>';
    drawMissionMap(objPanel.querySelector('canvas'), MISSION, AIRCRAFT, true);
  }
  let newRecord = false;
  function checkMission(dt) {
    if (!MISSION) return;
    missionTime += dt;
    if (
      !missionDone &&
      objectivesOf(MISSION)
        .filter(o => o.primary)
        .every(o => {
          const st = objectiveStatus(o);
          return st.done || !st.total;
        })
    ) {
      missionDone = true;
      endTimer = 3.5;
      newRecord = recordMission(MISSION.id, AIRCRAFT, missionTime, settings.diff);
      flashMsg('MISIÓN CUMPLIDA', C.grn, 3.5);
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'triangle', 0.05), i * 120));
    }
    if (endTimer > 0 && (endTimer -= dt) <= 0) openMenu('end', 'end');
  }

  // ---- Cambio de aeronave en la base ----
  // Posado en la base (o parado en la pista con el A-10), T cambia al otro aparato para seguir la misión.
  // La aeronave define física, modelo y armas, así que la página se recarga con la otra y el mismo
  // despliegue (#s=); el estado de la misión viaja en sessionStorage y se restaura al cargar.
  const HANDOVER_KEY = 'apache-a10:handover';
  const OTHER = A10 ? 'apache' : 'a10',
    OTHER_NAME = A10 ? 'APACHE' : 'A-10';
  let handedOver = false;
  const canSwap = () => !!MISSION && !MISSION.aircraft && atBase && !aboard && !missionDone && !S.dead && !menuMode;
  function swapAircraft() {
    const state = {
      id: MISSION.id,
      seed: LAYOUT_SEED,
      prefSite,
      missionTime,
      kills,
      rescued,
      losses,
      targets: targets.map(t => ({ alive: t.alive, state: t.state, x: t.group.position.x, z: t.group.position.z })),
    };
    sessionStorage.setItem(HANDOVER_KEY, JSON.stringify(state));
    startMission(MISSION.id, OTHER, LAYOUT_SEED);
  }
  {
    const raw = sessionStorage.getItem(HANDOVER_KEY);
    sessionStorage.removeItem(HANDOVER_KEY);
    const st = raw && JSON.parse(raw);
    if (st && MISSION && st.id === MISSION.id && st.seed === LAYOUT_SEED && st.targets.length === targets.length) {
      st.targets.forEach((s, i) => {
        const t = targets[i];
        if (t.speed && s.alive) ((t.group.position.x = s.x), (t.group.position.z = s.z)); // camiones en marcha
        if (t.kind === 'rehén' && s.state === 'rescued') {
          t.state = 'rescued';
          t.alive = false;
          t.group.visible = false;
          t.mark.visible = false;
        } else if (!s.alive) destroyTarget(t, true);
      });
      ({ missionTime, kills, rescued, losses } = st);
      handedOver = true;
      if (st.prefSite != null) setPref(st.prefSite);
      flashMsg(`${MISSION.name.toUpperCase()} · RELEVO EN ${A10 ? 'A-10' : 'APACHE'}`, C.yel, 3);
    }
  }
  // objetivo preferente elegido en la ficha antes de despegar (#p=)
  if (!handedOver && MISSION && PARAMS.has('p') && targets.some(t => t.site === +PARAMS.get('p')))
    setPref(+PARAMS.get('p'));

  // Solo la aeronave proyecta sombra: el escenario y los objetivos la reciben pero no la arrojan
  // (más limpio de ver y el mapa de sombras apenas cuesta).
  scene.traverse(o => {
    if (o.isMesh || o.isInstancedMesh) o.castShadow = false;
  });
  heli.traverse(o => {
    if (o.isMesh) o.castShadow = true;
  });
  applySettings();
  if (!MISSION) openMenu('title');
  else if (!handedOver) flashMsg(MISSION.name.toUpperCase(), C.yel, 3);

  let titleT = 0,
    titleFrame = 0;
  // ================================================================ BUCLE PRINCIPAL
  // La simulación avanza a paso fijo (STEP) para que el vuelo y las armas no dependan de los fps;
  // los efectos visuales, la cámara y el HUD se actualizan una vez por fotograma.
  const clock = new THREE.Clock();
  let acc = 0;
  const STEP = 1 / 120;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    pollPad(dt);
    if (paused) {
      if (menuMode === 'title') {
        // fondo del menú: la base, con la cámara girando
        titleT += dt;
        heli.position.copy(S.pos);
        S.rotorSpin += dt * 28;
        rotor.rotation.y = S.rotorSpin;
        tailRotor.rotation.x = S.rotorSpin * 1.6;
        camera.position.set(BASE.x + Math.cos(titleT * 0.07) * 75, 34, BASE.z + Math.sin(titleT * 0.07) * 75);
        camera.lookAt(BASE.x, 2, BASE.z);
        if (titleFrame++ % 2) return; // el fondo del menú, a 30 fps
      } else if (!needsRender) return; // en pausa la imagen no cambia: no se redibuja
      needsRender = false;
      renderer.render(scene, camera);
      return;
    }
    checkMission(dt);
    drawObjectives(dt);
    acc += dt;
    while (acc >= STEP) {
      step(STEP);
      weaponsStep(STEP);
      enemiesStep(STEP);
      hostRunning = hostagesStep(STEP);
      acc -= STEP;
    }

    heli.position.copy(S.pos);
    heli.rotation.y = S.yaw;
    body.rotation.set(S.pitch, 0, S.roll);
    body.position.y = A10 ? 0 : Math.sin(performance.now() / 400) * 0.06; // ligero balanceo en vuelo estacionario
    S.rotorSpin += dt * 28;
    rotor.rotation.y = S.rotorSpin;
    tailRotor.rotation.x = S.rotorSpin * 1.6;
    beacon.visible = Math.sin(performance.now() / 160) > 0.6;
    navLights[2].visible = performance.now() % 1200 < 90;

    const gh = groundHeightAt(S.pos.x, S.pos.z, 0);
    const alt = S.pos.y - gh;

    // polvo si vuela bajo
    if (!A10 && alt < 9 && !S.dead)
      for (let n = 0; n < 3; n++) {
        const i = (dustIdx = (dustIdx + 1) % DUST),
          a = Math.random() * 6.28;
        dustPos.set([S.pos.x + Math.cos(a) * 2, gh + 0.2, S.pos.z + Math.sin(a) * 2], i * 3);
        const sp = 6 + Math.random() * 6;
        dustVel.set([Math.cos(a) * sp, 0.5 + Math.random(), Math.sin(a) * sp], i * 3);
        dustLife[i] = 1;
      }
    for (let i = 0; i < DUST; i++) {
      if (dustLife[i] <= 0) {
        dustPos[i * 3 + 1] = -100;
        continue;
      }
      dustLife[i] -= dt * 1.2;
      for (let k = 0; k < 3; k++) dustPos[i * 3 + k] += dustVel[i * 3 + k] * dt;
    }
    dustGeo.attributes.position.needsUpdate = true;

    // el sol sigue al helicóptero para que la sombra real llegue siempre
    sun.position.set(S.pos.x + sunOffset[0], sunOffset[1], S.pos.z + sunOffset[2]);
    sun.target.position.set(S.pos.x, 0, S.pos.z);

    updateFX(dt);
    updateCamera(dt);
    const speed = Math.hypot(S.vel.x, S.vel.z) * 3.6;
    const hdg = ((((-S.yaw * 180) / Math.PI) % 360) + 360) % 360;
    drawPanel(alt, speed, hdg);
    updatePrefMark();
    renderer.render(scene, camera);
  });
} // fin de main()
