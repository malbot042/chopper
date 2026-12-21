// APACHE · A-10 — Ventana del mapa (pensada para móvil)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VENTANA DEL MAPA
// → requirements.md §13.4 Otros elementos
// Se abre con O (u OBJETIVOS en la pausa) o tocando el minimapa (en el móvil, la línea de datos) y pone el
// juego en pausa. Es la misma vista que la ficha de la misión, en todos los dispositivos: a pantalla
// completa, el mapa de la misión lo más grande que cabe y con letra legible (el lienzo se dibuja a su
// tamaño real en pantalla, así los rótulos no se encogen) y, al lado, la ficha con el estado real
// (briefText, objectives.js) y los botones que en vuelo sobrarían: cambiar de arma, cambiar de aeronave
// (T), cámara, zoom, cámara térmica y pausa (menú). Tocar un complejo del mapa lo marca como objetivo
// preferente. SEGUIR (o Esc u O) vuelve al juego.
const mapWin = document.getElementById('mapWin'),
  mwCanvas = mapWin.querySelector('canvas'),
  mwObj = mapWin.querySelector('.mw-obj'),
  mwTitle = mapWin.querySelector('.mw-title');
let mapOpen = false;
function sizeMapCanvas() {
  const r = mwCanvas.getBoundingClientRect(),
    s = Math.round(Math.min(r.width, r.height) * Math.min(devicePixelRatio, 1.5));
  if (s > 0 && mwCanvas.width !== s) mwCanvas.width = mwCanvas.height = s;
}
function drawMapWin() {
  if (!mapOpen || !MISSION) return;
  sizeMapCanvas();
  drawMissionMap(mwCanvas, MISSION, AIRCRAFT, true);
  mwTitle.textContent = tr(MISSION.name).toUpperCase();
  // la misma ficha que antes de despegar, con el estado real (objectives.js)
  const sc = mwObj.scrollTop;
  mwObj.innerHTML = briefText(MISSION, AIRCRAFT, true);
  mwObj.scrollTop = sc;
  mapWin.querySelector('[data-mw="Tab"]').textContent = `${tr('ARMA')} · ${weaponShort()}`;
  const tBtn = mapWin.querySelector('[data-mw="KeyT"]');
  tBtn.disabled = !canSwap();
  tBtn.textContent = `T · ${tr('AERONAVE')}`;
  mapWin.querySelector('[data-mw="KeyC"]').textContent =
    `${tr('CÁMARA')} · ${tr(['CENITAL', 'ORIENTADA', 'PERSECUCIÓN'][camMode])}`;
  mapWin.querySelector('[data-mw="KeyZ"]').textContent =
    `ZOOM · ×${GROUND && gunner.on ? GUNNER_MAGS[gunner.mag] : ZOOMS[zoomIdx]}`;
  // blindados: vista del tirador (armor.js)
  const sightBtn = mapWin.querySelector('[data-mw="KeyB"]');
  sightBtn.hidden = !GROUND;
  sightBtn.textContent = `${tr('MIRA')} · ${tr(gunner.on ? 'SÍ' : 'NO')}`;
  mapWin.querySelector('[data-mw="KeyY"]').hidden = !CMD; // modo Mando (command.js): en todas las misiones
  mapWin.querySelector('[data-mw="KeyY"]').textContent = tr('MANDO');
  mapWin.querySelector('[data-mw="KeyV"]').textContent = `FLIR · ${tr(['NO', 'BLANCO', 'NEGRO'][flir.mode])}`;
  mapWin.querySelector('[data-mw="KeyN"]').textContent = `NVG · ${tr(flir.nvg ? 'SÍ' : 'NO')}`;
  mapWin.querySelector('[data-mw="KeyH"]').textContent = `${tr('LUCES')} · ${tr(acLights.on ? 'SÍ' : 'NO')}`;
  mapWin.querySelector('[data-mw="Escape"]').textContent = isEN() ? 'PAUSE' : 'PAUSA';
  mapWin.querySelector('[data-mw="close"]').textContent = tr('SEGUIR');
}
function openMap() {
  if (!MISSION || menuMode || mapOpen) return;
  mapOpen = true;
  paused = true;
  keys.clear();
  vkeys.clear();
  Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
  document.body.classList.add('map-open');
  radioStop();
  drawMapWin();
}
function closeMap() {
  if (!mapOpen) return;
  mapOpen = false;
  document.body.classList.remove('map-open');
  if (!menuMode) paused = false;
  autoQ.warm = 2;
  autoQ.t = autoQ.frames = 0;
}
for (const el of [document.getElementById('minimap'), document.getElementById('mhud')])
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    unlockAudio();
    openMap();
  });
for (const b of mapWin.querySelectorAll('[data-mw]'))
  b.addEventListener('click', () => {
    const code = b.dataset.mw;
    if (code === 'close') return closeMap();
    if (code === 'Escape') {
      closeMap();
      openMenu('pause');
      return;
    }
    if (code === 'KeyY') {
      closeMap();
      openCmd();
      return;
    }
    if (code === 'KeyT') {
      closeMap(); // el cambio de aeronave recarga la partida
      act('KeyT');
      return;
    }
    act(code);
    beep(900, 0.04, 'square', 0.03);
    needsRender = true;
    drawMapWin();
  });
// tocar un complejo: objetivo preferente
mwCanvas.addEventListener('pointerdown', e => {
  const r = mwCanvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * mwCanvas.width) / r.width,
    y = ((e.clientY - r.top) * mwCanvas.height) / r.height;
  let best = null,
    bestD = 26 * (mwCanvas.width / 640) + 14;
  for (const h of mapHits) {
    const d = Math.hypot(h.x - x, h.y - y);
    if (d < bestD) ((bestD = d), (best = h));
  }
  if (best) {
    setPref(best.site);
    drawMapWin();
  }
});
addEventListener('resize', drawMapWin);
