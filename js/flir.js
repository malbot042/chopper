// APACHE · A-10 — Cámara térmica (FLIR)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ CÁMARA TÉRMICA (tecla V)
// V alterna: normal → FLIR «blanco caliente» → FLIR «negro caliente» → normal.
// La escena se dibuja en blanco y negro (filtro CSS sobre el lienzo) y, en una segunda pasada que
// respeta la profundidad, lo que está «caliente» —vehículos y soldados vivos, restos que arden,
// aeronaves y rehenes— se pinta casi blanco: destaca entre árboles, pueblos y de noche.
// Los objetos calientes se marcan con la capa 1 de three.js (se revisa cada medio segundo).
const FLIR_MODES = ['', 'FLIR · BLANCO CALIENTE', 'FLIR · NEGRO CALIENTE'];
const flir = { mode: 0, scanT: 0 };
const hotMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#c8c8c8' });
const FLIR_DIM = 0.38; // el entorno «frío»: luces, cielo y niebla atenuados en la primera pasada
const flirLabel = document.createElement('div');
flirLabel.id = 'flirLabel';
document.body.appendChild(flirLabel);
function toggleFlir() {
  flir.mode = (flir.mode + 1) % FLIR_MODES.length;
  document.body.dataset.flir = flir.mode;
  flirLabel.textContent = trMsg(FLIR_MODES[flir.mode]);
  flir.scanT = 0;
  beep(flir.mode ? 1200 : 700, 0.06, 'square', 0.03);
}
// marca (capa 1) lo caliente; un objeto puede pasar de caliente a frío (un soldado abatido)
function setHot(obj, hot) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    if (hot) o.layers.enable(1);
    else o.layers.disable(1);
  });
}
function scanHot() {
  for (const t of targets) {
    const hot = t.group.visible && (t.alive ? t.kind !== 'rehén' || t.state !== 'aboard' : (t.burn ?? 0) > 0);
    if (t.hot !== hot) setHot(t.group, (t.hot = hot));
  }
  setHot(heli, true);
  if (typeof bh !== 'undefined') setHot(bh.group, bh.alive);
}
// dibuja el fotograma: normal o con la pasada térmica encima
const _bgSave = new THREE.Color(),
  _fogSave = new THREE.Color();
function renderFrame() {
  if (!flir.mode) {
    renderer.render(scene, camera);
    return;
  }
  // 1) el entorno, apagado (el filtro CSS lo pasa a blanco y negro)
  const hI = hemi.intensity,
    sI = sun.intensity;
  hemi.intensity *= FLIR_DIM;
  sun.intensity *= FLIR_DIM;
  _bgSave.copy(scene.background);
  scene.background.multiplyScalar(FLIR_DIM);
  if (scene.fog) {
    _fogSave.copy(scene.fog.color);
    scene.fog.color.multiplyScalar(FLIR_DIM);
  }
  renderer.render(scene, camera);
  hemi.intensity = hI;
  sun.intensity = sI;
  scene.background.copy(_bgSave);
  if (scene.fog) scene.fog.color.copy(_fogSave);
  // 2) lo caliente, casi blanco, encima (con la profundidad de la primera pasada)
  if ((flir.scanT -= 1 / 60) <= 0) {
    flir.scanT = 0.5;
    scanHot();
  }
  const bg = scene.background,
    shadows = renderer.shadowMap.autoUpdate;
  scene.background = null;
  scene.overrideMaterial = hotMat;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  camera.layers.set(1);
  renderer.render(scene, camera);
  camera.layers.set(0);
  renderer.autoClear = true;
  renderer.shadowMap.autoUpdate = shadows;
  scene.overrideMaterial = null;
  scene.background = bg;
}
