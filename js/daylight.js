// APACHE · A-10 — Hora del día, calidad gráfica y luces de noche
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ HORA DEL DÍA, CALIDAD Y LUCES DE NOCHE
// → spec.md §12.1 Hora del día (Opciones › HORA) · §4.5 Luces de la aeronave
// foco bajo el morro y luces de navegación (se ven sobre todo de noche)
const searchlight = new THREE.SpotLight('#fff1d0', 0, 110, 0.42, 0.6, 1.3);
// (blindados: los faros, delante del casco, alumbrando el camino)
body.add(searchlight);
body.add(searchlight.target);
const navMat = c => new THREE.MeshBasicMaterial({ color: c });
// (blindados: sin luces de navegación; las tres van en los faros y el piloto trasero)
const navLights = ['#ff2a2a', '#2aff5a', '#ffffff'].map(c => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), navMat(c));
  body.add(m);
  return m;
});
const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), navMat('#ff3030'));
body.add(beacon);
// en su sitio en cada vehículo (y con su color: en los blindados, faros blancos y piloto rojo)
onVehicle(() => {
  searchlight.position.set(0, GROUND ? 1.1 : -0.6, PLANE ? -5 : GROUND ? -3.2 : -3.4);
  searchlight.target.position.set(0, GROUND ? -2 : -16, -24);
  const at = GROUND
    ? [
        ['#fff2c0', -1.0, 1.1, -2.66],
        ['#fff2c0', 1.0, 1.1, -2.66],
        ['#ff2a2a', 0, 1.0, 2.66],
      ]
    : PLANE
      ? [
          ['#ff2a2a', -6.2, -0.2, -0.3],
          ['#2aff5a', 6.2, -0.2, -0.3],
          ['#ffffff', 0, 0.4, 5.6],
        ]
      : [
          ['#ff2a2a', -1.95, 0.12, 0.25],
          ['#2aff5a', 1.95, 0.12, 0.25],
          ['#ffffff', 0, 2.1, 7.9],
        ];
  at.forEach(([c, x, y, z], i) => {
    navLights[i].material.color.set(c);
    navLights[i].position.set(x, y, z);
  });
  beacon.position.set(0, 0.75, PLANE ? 3.0 : 1.6);
  beacon.visible = !GROUND;
});
// (en el portaaviones, sobre la cubierta a estribor, sin pisar la pista)
const baseLights = (
  SC.carrier
    ? [
        [8, -10],
        [8, 30],
        [-30, -100],
        [-30, -230],
      ]
    : [
        [-20, -12],
        [22, -14],
        [27, 12],
        [-18, 24],
      ]
).map(([dx, dz]) => {
  const l = new THREE.PointLight('#ffcf8a', 0, 60, 1.2);
  l.position.set(BASE.x + dx, BASE_Y + 7, BASE.z + dz);
  scene.add(l);
  box(0.15, 7, 0.15, trackMat, BASE.x + dx, BASE_Y + 3.5, BASE.z + dz, scene);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), navMat('#ffe2a8'));
  bulb.position.copy(l.position);
  scene.add(bulb);
  return l;
});
// → spec.md §12.2 De noche: luces de la aeronave (tecla H)
// De noche, el foco y las luces de navegación delatan la aeronave: se encienden y apagan con H y
// salen apagadas. A oscuras el enemigo te ve más tarde (alcances ×0,7) y apunta peor; con las luces
// encendidas te ve desde más lejos (×1,15). De día no cambia nada. Ver nightSight() en enemies.js.
const acLights = { on: false };
const isNight = () => TIMES[settings.time].lights === 1;
function applyAcLights() {
  const night = isNight();
  // de noche el foco está siempre en la escena: encenderlo y apagarlo no recompila los shaders
  searchlight.visible = night;
  searchlight.intensity = night && acLights.on ? 1400 : 0;
}
// las luces de navegación se ven (y parpadean) salvo de noche con las luces apagadas
const navLightsOn = () => !isNight() || acLights.on;
function toggleLights() {
  if (!MISSION || S.dead) return;
  if (!isNight()) {
    flashMsg('LUCES: SOLO DE NOCHE', C.yel, 1.5);
    return;
  }
  acLights.on = !acLights.on;
  applyAcLights();
  flashMsg(
    acLights.on ? 'LUCES ENCENDIDAS · EL ENEMIGO TE VE DE LEJOS' : 'LUCES APAGADAS · VUELO A OSCURAS',
    acLights.on ? C.red : C.grn,
    2.5,
  );
  beep(acLights.on ? 880 : 520, 0.06, 'square', 0.03);
}
// → spec.md §12.1 Hora del día (Opciones › HORA)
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
  applyAcLights(); // el foco, solo de noche y si lo enciendes (H)
  for (const l of baseLights) {
    l.intensity = 160 * T.lights;
    l.visible = l.intensity > 0;
  }
}
// → spec.md §16 Menús y opciones · §18 Rendimiento
// resolución interna: la de la calidad, por la rebaja automática y por la forzada en Opciones
const renderDpr = (level = autoQ.level) =>
  Math.min(devicePixelRatio, QUALITY[settings.quality].dpr) * AUTO_Q[level].dpr * RES[settings.res].k;
function applyQuality() {
  const Q = QUALITY[settings.quality];
  if (gpuSafe && autoQ.level < GPU_SAFE_LEVEL) setAutoLevel(GPU_SAFE_LEVEL); // (core.js: tras perder los gráficos)
  renderer.setPixelRatio(renderDpr());
  // en BAJA el fondo del panel no desenfoca lo que hay detrás (backdrop-filter cuesta en cada fotograma)
  document.body.classList.toggle('lowq', settings.quality === 0);
  renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  for (const m of vegMeshes) m.castShadow = Q.vegShadow; // árboles sin sombra en BAJA
  const shadow = gpuSafe ? Math.min(Q.shadow, 1024) : Q.shadow; // (core.js: tras perder los gráficos)
  if (sun.shadow.mapSize.x !== shadow) {
    sun.shadow.mapSize.set(shadow, shadow);
    sun.shadow.map?.dispose();
    sun.shadow.map = null; // se recrea con el nuevo tamaño
  }
  scene.traverse(o => {
    if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true));
  }); // recompilar sombras
}
// ---------------------------------------------------------------- CALIDAD AUTOMÁTICA
// → spec.md §18 Rendimiento
// Si en vuelo los fps se quedan por debajo de AUTO_LOW, se baja un escalón (primero la resolución,
// luego la densidad de vegetación y rocas); si se recuperan con holgura un buen rato, se sube.
// No cambia el ajuste guardado: solo rebaja sobre él. Se desactiva en Opciones.
const AUTO_Q = [
  { dpr: 1, veg: 1 },
  { dpr: 0.8, veg: 1 },
  { dpr: 0.65, veg: 0.6 },
  { dpr: 0.5, veg: 0.35 },
];
const AUTO_LOW = 50, // por debajo, se nota en la respuesta de los mandos: se baja antes
  AUTO_HIGH = 58,
  AUTO_WIN = 2; // s por medición
const autoQ = { level: 0, t: 0, frames: 0, good: 0, warm: 3 };
// con gpuSafe (core.js) la calidad automática no sube de este escalón: menos píxeles, menos memoria gráfica
const GPU_SAFE_LEVEL = 1;
function setAutoLevel(l) {
  autoQ.level = l;
  renderer.setPixelRatio(renderDpr(l));
  for (const m of instancedAll) m.count = Math.ceil(m.userData.full * AUTO_Q[l].veg);
}
// se llama una vez por fotograma en vuelo (no en pausa ni en menús)
function autoQualityStep(dt) {
  if (!settings.autoQ || document.hidden) return;
  if (autoQ.warm > 0) {
    autoQ.warm -= dt; // tras reanudar, los primeros fotogramas no cuentan (compilación de shaders)
    return;
  }
  autoQ.t += dt;
  autoQ.frames++;
  if (autoQ.t < AUTO_WIN) return;
  const fps = autoQ.frames / autoQ.t;
  autoQ.t = autoQ.frames = 0;
  if (fps < AUTO_LOW && autoQ.level < AUTO_Q.length - 1) {
    setAutoLevel(autoQ.level + 1);
    autoQ.good = 0;
    flashMsg(`${Math.round(fps)} FPS · CALIDAD REDUCIDA`, C.yel, 1.5);
  } else if (fps > AUTO_HIGH && autoQ.level > (gpuSafe ? GPU_SAFE_LEVEL : 0)) {
    if (++autoQ.good >= 4) {
      setAutoLevel(autoQ.level - 1); // 12 s seguidos con holgura: se recupera un escalón
      autoQ.good = 0;
    }
  } else autoQ.good = 0;
}
function applySettings() {
  saveSettings();
  document.body.classList.toggle('crt', settings.crt > 0);
  document.body.style.setProperty('--crt', settings.crt / 5);
  applyLang();
  pickVoice();
  applyTimeOfDay(settings.time);
  applyWeather();
  applyQuality();
  needsRender = true;
  settings.sound = settings.volume > 0;
  if (master) master.gain.value = masterGain();
  if (audio) {
    if (!settings.sound) audio.suspend();
    else if (!menuMode) audio.resume();
  }
}
