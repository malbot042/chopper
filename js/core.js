// APACHE · A-10 — Ajustes guardados, render, escena y luces
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// → spec.md §15.3 Pantalla táctil
// el móvil (o la tableta: el puntero principal es un dedo): una versión reducida y simple, sin vista de
// mando (la fuerza va sola, command.js) y con pocos botones (input.js)
const MOBILE = matchMedia('(pointer: coarse)').matches;

// ================================================================ AJUSTES GUARDADOS (localStorage)
// → spec.md §2 Plataforma y requisitos técnicos · §16 Menús y opciones · §9.6 Valoración y progreso
// time: 0 amanecer, 1 día, 2 atardecer, 3 noche · quality: 0 baja, 1 media, 2 alta
const settings = Object.assign(
  { time: 1, quality: 0, res: 3, sound: true, autoQ: true, attHold: false }, // attHold: control manual de las tres aeronaves (flight.js)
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
delete settings.crt; // (el modo CRT ya no existe)
// → spec.md §16 Menús y opciones · §14 Audio y radio
// volumen 0-5 (0: sin sonido); settings.sound se deriva de él (volume > 0) para el resto del código
if (typeof settings.volume !== 'number') settings.volume = settings.sound === false ? 0 : 4; // antes, sí/no
settings.sound = settings.volume > 0;
// gráficos ligeros por defecto (con la GPU cargada los mandos respondían tarde y se perdían los gráficos):
// calidad BAJA y resolución 50 %; una sola vez, también a quien ya tenía otra guardada; luego se puede
// volver a subir en Opciones
if ((settings.gfxRev ?? 0) < 2) {
  settings.quality = 0;
  settings.res = 3;
  settings.autoQ = true;
  settings.gfxRev = 2;
}
const saveSettings = () => {
  try {
    localStorage.setItem('apache-a10:settings', JSON.stringify(settings));
  } catch {}
};

// Calidad gráfica: lo que más cuesta a la GPU es la resolución interna (dpr), el mapa de sombras
// y que la vegetación proyecte sombra (vegShadow). El antialiasing solo cambia al recargar la página.
// Por defecto, BAJA.
const QUALITY = [
  { name: 'BAJA', dpr: 1, shadow: 1024, soft: false, aa: false, vegShadow: false },
  { name: 'MEDIA', dpr: 1.25, shadow: 2048, soft: false, aa: true, vegShadow: true },
  { name: 'ALTA', dpr: 2, shadow: 2048, soft: true, aa: true, vegShadow: true },
];
settings.quality = THREE.MathUtils.clamp(settings.quality | 0, 0, 2);
// Resolución forzada (Opciones › RESOLUCIÓN): fracción de la resolución interna que se dibuja, sobre la
// de la calidad y la rebaja automática. Menos píxeles = mucho menos trabajo de la GPU; la imagen se
// estira a la ventana (algo más borrosa).
const RES = [
  { name: '100 %', k: 1 },
  { name: '85 %', k: 0.85 },
  { name: '70 %', k: 0.7 },
  { name: '50 %', k: 0.5 },
];
settings.res = THREE.MathUtils.clamp(settings.res | 0, 0, RES.length - 1);

// → spec.md §16 Menús y opciones
// Dificultad: multiplica el daño que recibes, el tiempo entre ráfagas enemigas, su dispersión y la
// cadencia de los SAM; flare = probabilidad de que una bengala desvíe cada misil; see = alcance al que
// te ven y te disparan las unidades de tierra y los helicópteros. Tácticas (tactics.js): alert = radio
// de la red de alerta (m), support = radio de apoyo mutuo (m; 0, sin apoyo), smoke = probabilidad de
// que un tanque fijado lance humo, calls = peticiones de refuerzos por misión, wave = helicópteros por
// petición. Eventos (events.js): ev = segundos entre eventos, evMax = eventos por misión.
// lives = aeronaves por misión (0, sin límite): al perderlas todas, misión fallida (objectives.js).
const DIFFS = [
  {
    name: 'FÁCIL',
    dmg: 0.55,
    rate: 1.5,
    acc: 1.5,
    sam: 1.6,
    flare: 0.95,
    see: 0.85,
    alert: 150,
    support: 0,
    smoke: 0.3,
    calls: 1,
    wave: 1,
    ev: [140, 190],
    evMax: 3,
    lives: 0,
  },
  {
    name: 'NORMAL',
    dmg: 1,
    rate: 1,
    acc: 1,
    sam: 1,
    flare: 0.85,
    see: 1,
    alert: 300,
    support: 400,
    smoke: 0.5,
    calls: 3,
    wave: 2,
    ev: [85, 125],
    evMax: 6,
    lives: 0,
  },
  {
    name: 'DIFÍCIL',
    dmg: 1.8,
    rate: 0.55,
    acc: 0.5,
    sam: 0.55,
    flare: 0.55,
    see: 1.3,
    alert: 500,
    support: 650,
    smoke: 0.8,
    calls: 6,
    wave: 3,
    ev: [50, 80],
    evMax: 10,
    lives: 3,
    trio: true, // siempre las tres aeronaves en el aire (support.js)
  },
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
// stars: valoración de 1 a 3; se guarda la mejor conseguida, aparte del récord de tiempo
function recordMission(id, aircraft, time, diff, stars = 1) {
  const old = progress[id]?.[aircraft];
  const best = !old || diff > old.diff || (diff === old.diff && time < old.time);
  const rec = best ? { time: Math.round(time), diff } : { ...old };
  rec.stars = Math.max(stars, old?.stars ?? 0);
  (progress[id] ??= {})[aircraft] = rec;
  try {
    localStorage.setItem('apache-a10:progress', JSON.stringify(progress));
  } catch {}
  return best;
}

// ================================================================ RENDER, ESCENA, LUCES
// → spec.md §2 Plataforma y requisitos técnicos
// Aviso de fallo gráfico a pantalla completa, con botón para recargar. Se carga antes que i18n.js y debe
// funcionar aunque falle todo lo demás: por eso lleva aquí sus textos en los dos idiomas.
let gpuNoticeEl = null;
function gpuNotice(es, en) {
  const spanish = settings.lang ? settings.lang === 'es' : /^es\b/i.test(navigator.language || 'es');
  gpuNoticeEl?.remove();
  gpuNoticeEl = document.createElement('div');
  gpuNoticeEl.id = 'gpuNotice';
  const text = document.createElement('p');
  text.textContent = spanish ? es : en;
  const btn = document.createElement('button');
  btn.textContent = spanish ? 'RECARGAR' : 'RELOAD';
  btn.onclick = () => location.reload();
  gpuNoticeEl.append(text, btn);
  document.body.appendChild(gpuNoticeEl);
}
// Tras un fallo de la GPU el navegador puede bloquear WebGL en la página durante un par de minutos:
// sin renderizador no hay juego, así que se avisa y se reintenta solo.
const GPU_RETRY = 20; // s entre reintentos
// gpuSafe: tras perder los gráficos (o si solo se pudo crear el renderizador sin extras), menos carga para
// la GPU en el resto de la sesión: sombra de 1024 y resolución rebajada (daylight.js, applyQuality)
let gpuSafe = false;
const renderer = (() => {
  try {
    return new THREE.WebGLRenderer({
      antialias: QUALITY[settings.quality].aa,
      powerPreference: 'high-performance',
    });
  } catch {
    // segundo intento, lo más sencillo: sin antialias y con la GPU que elija el navegador
  }
  try {
    gpuSafe = true;
    return new THREE.WebGLRenderer({ antialias: false });
  } catch (err) {
    gpuNotice(
      `El navegador no deja usar los gráficos 3D (WebGL). Suele pasar tras un fallo de la tarjeta gráfica y se arregla solo en un par de minutos: se reintenta cada ${GPU_RETRY} s. Si sigue igual, reinicia el navegador y comprueba que la aceleración por hardware está activada.`,
      `The browser is blocking 3D graphics (WebGL). This usually follows a graphics card failure and clears up in a couple of minutes: retrying every ${GPU_RETRY} s. If it persists, restart the browser and check that hardware acceleration is enabled.`,
    );
    setTimeout(() => location.reload(), GPU_RETRY * 1000);
    throw err;
  }
})();
// contexto perdido con el juego en marcha (el navegador reinicia su proceso de la GPU, a menudo por falta de
// memoria gráfica): pausa y aviso. three.js lo rehace todo si se recupera y la partida sigue donde estaba,
// con menos carga para la GPU (gpuSafe) para que no vuelva a pasar.
renderer.domElement.addEventListener('webglcontextlost', () => {
  gpuSafe = true;
  if (typeof openMenu === 'function' && !paused) openMenu('pause');
  gpuNotice(
    'Se han perdido los gráficos. Se recuperan solos en unos segundos y la partida sigue, con menos calidad. Si no vuelven, recarga la página (la misión empieza de nuevo).',
    'Graphics were lost. They come back by themselves in a few seconds and the game goes on, at lower quality. If they do not, reload the page (the mission restarts).',
  );
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  gpuNoticeEl?.remove();
  gpuNoticeEl = null;
  if (typeof applyQuality === 'function') applyQuality(); // (con gpuSafe: sombra y resolución rebajadas)
  needsRender = true;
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
