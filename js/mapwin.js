// APACHE · A-10 — Ventana del mapa (pensada para móvil)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VENTANA DEL MAPA
// → requirements.md §13.4 Otros elementos
// TU MAPA: se abre con O (u OBJETIVOS en la pausa) o tocando el minimapa (en el móvil, la línea de datos),
// pilotes lo que pilotes y en todos los modos; el juego sigue (en pausa solo con «PAUSA EN EL MAPA» en
// Opciones) y lo que pilotas sigue sin mandos mientras tanto. Es para ti: un clic en un enemigo lo marca
// como TU objetivo preferente (las demás unidades no lo toman por eso). MANDO (o Y) pasa a la vista de
// mando (command.js). Es el mismo mapa que la vista de mando: el campo de batalla real, en 3D,
// con la cámara libre (arrastrar o WASD desplaza, la rueda o pellizcar acerca, Q y E giran) y las marcas
// encima; al lado, el minimapa (lleva la vista a otro sitio), la ficha con el estado real (briefText,
// objectives.js) y los botones que en vuelo sobrarían: cambiar de arma, cambiar de aeronave (T), cámara,
// zoom, cámara térmica y pausa (menú). Tocar un enemigo (o su complejo en el minimapa) lo marca como
// objetivo preferente. SEGUIR (o Esc u O) vuelve al juego.
const mapWin = document.getElementById('mapWin'),
  mwCanvas = mapWin.querySelector('canvas.mmap'), // el minimapa
  mwView = mapWin.querySelector('canvas.cw-view'), // la capa sobre la vista 3D
  mwArea = mapWin.querySelector('.mw-map'), // lo que la ficha deja a la vista
  mwObj = mapWin.querySelector('.mw-obj'),
  mwTitle = mapWin.querySelector('.mw-title');
let mapOpen = false,
  mwDrawT = 0;
function drawMapWin() {
  if (!mapOpen || !MISSION) return;
  mwDrawT = performance.now();
  const cb = mapWin.querySelector('[data-mw="cmd"]');
  if (cb) ((cb.hidden = !CMD || missionDone), (cb.textContent = `${tr('MANDO')} · Y`));
  drawCmdMini(mwCanvas);
  mwTitle.textContent = tr(MISSION.name).toUpperCase();
  const touch = document.body.classList.contains('touch');
  mapWin.querySelector('.mw-hint').textContent = trMsg(
    touch
      ? 'ARRASTRA PARA MOVER · PELLIZCA PARA ACERCAR · TOCA UN ENEMIGO: PREFERENTE'
      : 'WASD O ARRASTRAR: MOVER · RUEDA: ACERCAR · Q E: GIRAR · CLIC EN UN ENEMIGO: PREFERENTE',
  );
  // la misma ficha que antes de despegar, con el estado real (objectives.js)
  const sc = mwObj.scrollTop;
  mwObj.innerHTML = briefText(MISSION, AIRCRAFT);
  mwObj.scrollTop = sc;
  mapWin.querySelector('[data-mw="Tab"]').textContent = `${tr('ARMA')} · ${weaponShort()}`;
  const tBtn = mapWin.querySelector('[data-mw="KeyT"]');
  tBtn.disabled = !canSwap();
  tBtn.textContent = `T · ${tr('AERONAVE')}`;
  mapWin.querySelector('[data-mw="KeyC"]').textContent =
    `${tr('CÁMARA')} · ${tr(['CENITAL', 'ORIENTADA', 'PERSECUCIÓN', 'CABINA'][camMode])}`;
  mapWin.querySelector('[data-mw="KeyZ"]').textContent =
    `ZOOM · ×${gunner.on ? GUNNER_MAGS[gunner.mag] : ZOOMS[zoomIdx]}`;
  // blindados: vista del tirador (armor.js)
  const sightBtn = mapWin.querySelector('[data-mw="KeyB"]');
  sightBtn.hidden = !GROUND && !TADS;
  sightBtn.textContent = `${tr('MIRA')} · ${tr(gunner.on ? 'SÍ' : 'NO')}`;
  mapWin.querySelector('[data-mw="KeyV"]').textContent = `FLIR · ${tr(['NO', 'BLANCO', 'NEGRO'][flir.mode])}`;
  mapWin.querySelector('[data-mw="KeyN"]').textContent = `NVG · ${tr(flir.nvg ? 'SÍ' : 'NO')}`;
  mapWin.querySelector('[data-mw="KeyH"]').textContent = `${tr('LUCES')} · ${tr(acLights.on ? 'SÍ' : 'NO')}`;
  mapWin.querySelector('[data-mw="Escape"]').textContent = isEN() ? 'PAUSE' : 'PAUSA';
  mapWin.querySelector('[data-mw="close"]').textContent = tr('SEGUIR');
}
function openMap() {
  if (cmdOpen && !menuMode) {
    // (desde la pausa de la vista de mando: su panel MISIÓN)
    return cmdPanel('mision');
  }
  if (!MISSION || menuMode || mapOpen || cmdOpen) return;
  mapOpen = true;
  // en pausa solo si así está en Opciones («PAUSA EN EL MAPA»; por defecto, no: el juego sigue)
  if (settings.mapPause) {
    paused = true;
    radioStop();
  }
  keys.clear();
  vkeys.clear();
  Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
  document.body.classList.add('map-open');
  // la vista empieza sobre tu aeronave (sin ella, algo al norte de la base: hacia el frente)
  cmdCamStart(S.dead ? { x: BASE.x, z: BASE.z - 220 } : S.pos);
  drawMapWin();
}
function closeMap() {
  if (!mapOpen) return;
  mapOpen = false;
  document.body.classList.remove('map-open');
  cmdFogBack();
  cmdCamOff();
  keys.clear(); // (lo que se pulsó para mover la vista no pilota)
  cwKeys.clear();
  needsRender = true;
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
    if (code === 'cmd') {
      closeMap(); // a la vista de mando
      openCmd();
      return;
    }
    if (code === 'Escape') {
      closeMap();
      openMenu('pause');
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
// la vista 3D: los mismos gestos que en la vista de mando (command.js); un toque en un enemigo lo marca
// como objetivo preferente (otro toque lo quita)
cwBind(mwView);
function mapTap(x, y) {
  const f = cmdNear(cw.foes, x, y, 26);
  if (!f) return;
  setPref(f.t.site);
  drawMapWin();
}

// el minimapa lleva la vista; tocar un complejo, además, lo marca como objetivo preferente
cwMiniBind(mwCanvas);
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
