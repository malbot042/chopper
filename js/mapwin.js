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
// → requirements.md §13.4 Otros elementos
// las teclas de los botones (las de vuelo, como estén asignadas; en el botón, a la derecha): con el mapa
// abierto hacen lo mismo que el botón. Espacio, PAUSA; O, Esc o Intro, SEGUIR; Y, MANDO
const MW_KEYS = {
  Backquote: 'next',
  KeyT: 'swap',
  KeyC: 'cam',
  KeyZ: 'zoom',
  KeyB: 'sight',
  KeyV: 'flir',
  KeyN: 'nvg',
  KeyH: 'lights',
};
const mwKey = code => (MW_KEYS[code] ? keyLabel(MW_KEYS[code]) : { Escape: '␣', close: 'O', cmd: 'Y' }[code]);
function mwBtn(code, txt) {
  const b = mapWin.querySelector(`[data-mw="${code}"]`);
  if (b) b.innerHTML = `${txt}<kbd>${mwKey(code)}</kbd>`;
  return b;
}
// una tecla con el mapa abierto (input.js): true si era de un botón
function mapKey(code, shift = false) {
  if (code === 'Escape' || code === 'KeyO' || code === 'Enter' || code === 'NumpadEnter') return (closeMap(), true);
  if (code === 'Space') return (mapWin.querySelector('[data-mw="Escape"]').click(), true);
  if (code === 'Tab') return (prefCycle(shift ? -1 : 1), drawMapWin(), true); // el objetivo preferente
  if (code === 'KeyY') return (CMD && !missionDone && mapWin.querySelector('[data-mw="cmd"]').click(), true);
  if (!MW_KEYS[code]) return false;
  const b = mapWin.querySelector(`[data-mw="${code}"]`);
  if (!b || b.hidden || b.disabled) return true;
  if (code === 'Backquote' && shift) act(code, true);
  else b.click();
  return true;
}
function drawMapWin() {
  if (!mapOpen || !MISSION) return;
  mwDrawT = performance.now();
  const cb = mapWin.querySelector('[data-mw="cmd"]');
  if (cb) cb.hidden = !CMD || missionDone;
  mwBtn('cmd', tr('MANDO'));
  drawCmdMini(mwCanvas);
  mwTitle.textContent = tr(MISSION.name).toUpperCase();
  const touch = document.body.classList.contains('touch');
  mapWin.querySelector('.mw-hint').textContent = trMsg(
    touch
      ? 'ARRASTRA PARA MOVER · PELLIZCA PARA ACERCAR · TOCA UN ENEMIGO: PREFERENTE'
      : 'WASD O ARRASTRAR: MOVER · RUEDA: ACERCAR · Q E: GIRAR · R F: INCLINAR · CLIC EN UN ENEMIGO: PREFERENTE · MAYÚS + CLIC: A LA COLA',
  );
  // la misma ficha que antes de despegar, con el estado real (objectives.js)
  const sc = mwObj.scrollTop;
  mwObj.innerHTML = briefText(MISSION, AIRCRAFT);
  mwObj.scrollTop = sc;
  mwBtn('Backquote', `${tr('ARMA')} · ${weaponShort()}`);
  mwBtn('KeyT', tr(GROUND ? 'VEHÍCULO' : 'AERONAVE')).disabled = !canSwap();
  mwBtn('KeyC', `${tr('CÁMARA')} · ${tr(CAM_SHORT[camMode])}`);
  mwBtn('KeyZ', `ZOOM · ×${gunner.on ? GUNNER_MAGS[gunner.mag] : ZOOMS[zoomCur()]}`);
  // blindados: vista del tirador (armor.js)
  mwBtn('KeyB', `${tr('MIRA')} · ${tr(gunner.on ? 'SÍ' : 'NO')}`).hidden = !GROUND && !TADS;
  mwBtn('KeyV', `FLIR · ${tr(['NO', 'BLANCO', 'NEGRO'][flir.mode])}`);
  mwBtn('KeyN', `NVG · ${tr(flir.nvg ? 'SÍ' : 'NO')}`);
  mwBtn('KeyH', `${tr('LUCES')} · ${tr(acLights.on ? 'SÍ' : 'NO')}`);
  mwBtn('Escape', isEN() ? 'PAUSE' : 'PAUSA');
  mwBtn('close', tr('SEGUIR'));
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
// como objetivo preferente (otro toque lo quita); con Mayús, lo pone en la cola (objectives.js)
cwBind(mwView);
function mapTap(x, y, shift = false) {
  const f = cmdNear(cw.foes, x, y, 26);
  if (!f) return;
  shift ? prefEnqueue(f.t.site) : setPref(f.t.site);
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
    e.shiftKey ? prefEnqueue(best.site) : setPref(best.site);
    drawMapWin();
  }
});
addEventListener('resize', drawMapWin);
