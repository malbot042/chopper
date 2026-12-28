// APACHE · A-10 — Meteorología: viento, tormentas y visibilidad
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ METEOROLOGÍA
// → spec.md §12.4 Meteorología (Opciones)
// Opciones › METEOROLOGÍA: despejado, variable (cada misión, según su despliegue) o tormenta.
//  · Viento: empuja cohetes no guiados, bombas y submuniciones (las retículas ya lo tienen en
//    cuenta) y hace derivar al Apache en estacionario.
//  · Tormenta: de arena en el desierto, lluvia en la selva y ventisca en el Ártico. Niebla que
//    reduce la visibilidad y partículas arrastradas por el viento alrededor de la cámara.
const WEATHERS = ['DESPEJADO', 'VARIABLE', 'TORMENTA'];
settings.weather = THREE.MathUtils.clamp(settings.weather ?? 0, 0, 2);
const STORMS = {
  desierto: { name: 'TORMENTA DE ARENA', fog: '#c4a274', part: '#d8bb8a', fall: 0.5, size: 0.55 },
  selva: { name: 'TORMENTA TROPICAL', fog: '#7d8a86', part: '#c8d6e0', fall: 18, size: 0.35 },
  pacifico: { name: 'TORMENTA TROPICAL', fog: '#7f8f96', part: '#c8d6e0', fall: 18, size: 0.35 },
  artico: { name: 'VENTISCA', fog: '#dde4ea', part: '#ffffff', fall: 3, size: 0.6 },
};
const WIND_DRIFT = 0.55; // cuánto arrastra el viento a cohetes y bombas (fracción de su velocidad)
const wind = new THREE.Vector3();
const WX = { kind: 0, name: '', speed: 0, from: 0 }; // kind: 0 despejado, 1 viento, 2 tormenta
// el tiempo de esta misión: fijo por opción o, en «variable», sacado de la semilla del despliegue
function rollWeather() {
  let kind = settings.weather === 2 ? 2 : 0;
  const r = mulberry32((MISSION ? LAYOUT_SEED : 1) ^ 0x5eed);
  const roll = r();
  if (settings.weather === 1) kind = roll < 0.45 ? 0 : roll < 0.75 ? 1 : 2;
  const speed = [1.5, 8, 14][kind] * (0.8 + r() * 0.4),
    from = r() * Math.PI * 2; // dirección de la que sopla
  wind.set(-Math.sin(from) * speed, 0, Math.cos(from) * speed); // hacia dónde empuja
  Object.assign(WX, { kind, speed, from, name: kind === 2 ? STORMS[MISSION?.scenario ?? 'desierto'].name : '' });
}
// partículas de la tormenta: una caja que acompaña a la cámara
const WX_N = 1400,
  WX_BOX = 140;
const wxGeo = new THREE.BufferGeometry();
const wxPos = new Float32Array(WX_N * 3);
for (let i = 0; i < WX_N * 3; i++) wxPos[i] = (Math.random() - 0.5) * WX_BOX;
wxGeo.setAttribute('position', new THREE.BufferAttribute(wxPos, 3));
const wxMat = new THREE.PointsMaterial({ size: 0.5, transparent: true, opacity: 0.7, depthWrite: false });
const wxPoints = new THREE.Points(wxGeo, wxMat);
wxPoints.frustumCulled = false;
wxPoints.visible = false;
scene.add(wxPoints);
const wxLabel = document.createElement('div');
wxLabel.id = 'wxLabel';
document.body.appendChild(wxLabel);
const COMPASS8 = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
// se llama desde applySettings (tras fijar la hora: la niebla toma el tono del cielo)
function applyWeather() {
  rollWeather();
  const st = STORMS[MISSION?.scenario ?? 'desierto'];
  if (WX.kind === 2) {
    const c = new THREE.Color(st.fog).lerp(scene.background, 0.35);
    scene.fog = new THREE.Fog(c, 25, F14 ? 520 : PLANE ? 330 : 240);
    scene.background.copy(c);
    document.body.style.background = c.getStyle();
    wxMat.color.set(st.part);
    wxMat.size = st.size;
  } else {
    // → spec.md §12.4 Meteorología (Opciones)
    // sin tormenta, una bruma del color del cielo que tapa el final del terreno (hazeStep)
    scene.fog = new THREE.Fog(scene.background.clone(), 1000, 2000);
    scene.fog.haze = true;
  }
  wxPoints.visible = WX.kind === 2;
  const dir = COMPASS8[Math.round(((WX.from * 180) / Math.PI + 360) / 45) % 8];
  wxLabel.textContent =
    MISSION && WX.kind ? trMsg(`${WX.name ? WX.name + ' · ' : ''}VIENTO DEL ${dir} ${Math.round(WX.speed)} m/s`) : '';
}
// la bruma llega a donde acaba lo que se dibuja y empieza a la mitad (la llama worldStep, terrain.js)
function hazeStep() {
  const f = scene.fog;
  if (!f?.haze) return;
  f.far = Math.max(camera.far, viewDist());
  f.near = f.far * 0.5;
}
function weatherStep(dt) {
  if (!wxPoints.visible) return;
  const st = STORMS[MISSION?.scenario ?? 'desierto'],
    h = WX_BOX / 2;
  wxPoints.position.copy(camLook);
  for (let i = 0; i < WX_N; i++) {
    const k = i * 3,
      gust = 1 + (i % 7) * 0.08;
    wxPos[k] += wind.x * gust * dt * 1.6;
    wxPos[k + 1] -= st.fall * dt;
    wxPos[k + 2] += wind.z * gust * dt * 1.6;
    for (let a = 0; a < 3; a++) {
      if (wxPos[k + a] > h) wxPos[k + a] -= WX_BOX;
      else if (wxPos[k + a] < -h) wxPos[k + a] += WX_BOX;
    }
  }
  wxGeo.attributes.position.needsUpdate = true;
}
