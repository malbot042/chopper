// APACHE · A-10 — Ventana del mapa (pensada para móvil)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VENTANA DEL MAPA
// → requirements.md §13.4 Otros elementos
// TU MAPA: se abre con O (u OBJETIVOS en la pausa) o tocando el minimapa (en el móvil, la línea de datos),
// pilotes lo que pilotes y en todos los modos; el juego sigue (en pausa solo con «PAUSA EN EL MAPA» en
// Opciones) y lo que pilotas sigue sin mandos mientras tanto. Es para ti: un clic en un enemigo lo marca
// como TU objetivo preferente (las demás unidades no lo toman por eso). MANDO (o Y) pasa a la vista de
// mando (command.js). Es el mismo mapa que la vista de mando: el campo de batalla real, en 3D, a pantalla
// completa, con la cámara libre (arrastrar o WASD desplaza, la rueda o pellizcar acerca, Q y E giran) y
// las marcas encima; sin panel lateral. Tocar un enemigo lo marca como objetivo preferente. O o Esc (o el
// ✕ de la esquina) vuelven a la vista de antes.
const mapWin = document.getElementById('mapWin'),
  mwView = mapWin.querySelector('canvas.cw-view'), // la capa sobre la vista 3D
  mwArea = mapWin.querySelector('.mw-map'); // la vista (toda la ventana)
let mapOpen = false;
// → requirements.md §13.4 Otros elementos
// PUNTO DE REFERENCIA, todo con el teclado: en tu mapa, M lo pone en el centro de la vista (o bajo el
// ratón, si está sobre el mapa; en táctil, el botón ◎, que también lo quita si cae a 30 px de él); con él
// puesto, las flechas lo mueven (Mayús, más rápido; la vista, con W A S D, command.js) y M lo quita. Te
// guía en las demás vistas (airhud.js: brújula y marca en pantalla; hud.js: minimapa) y se borra solo al
// llegar
let waypoint = null;
const WP_COL = '#5ff0e0',
  WP_ARRIVE = PLANE ? 150 : GROUND ? 25 : 40; // m: al llegar, se quita
function setWaypoint(x, y) {
  const p = cwPick(x, y);
  if (!p) return;
  const cur = waypoint && cwScreen(waypoint.x, groundHeightAt(waypoint.x, waypoint.z, 0), waypoint.z);
  if (cur && Math.hypot(cur.x - x, cur.y - y) < 30) {
    waypoint = null;
    flashMsg('PUNTO DE REFERENCIA QUITADO', C.yel, 1.5);
  } else {
    waypoint = { x: p.x, z: p.z };
    flashMsg('PUNTO DE REFERENCIA · FLECHAS: MOVER · M: QUITAR', WP_COL, 2.5);
  }
  beep(1000, 0.05, 'triangle', 0.035, 1400);
}
function waypointStep() {
  if (!waypoint || S.dead || mapOpen || cmdOpen) return;
  if (Math.hypot(waypoint.x - S.pos.x, waypoint.z - S.pos.z) < WP_ARRIVE) {
    waypoint = null;
    flashMsg('PUNTO DE REFERENCIA ALCANZADO', C.grn, 2);
    beep(880, 0.15, 'triangle', 0.05, 1320);
  }
}
// → requirements.md §13.4 Otros elementos
// una tecla con el mapa abierto (input.js): O, Esc o Intro vuelven; Tab, el objetivo preferente; Y, la
// vista de mando. Las demás solo mueven la vista
function mapKey(code, shift = false) {
  if (code === 'Escape' || code === 'KeyO' || code === 'Enter' || code === 'NumpadEnter') return (closeMap(), true);
  if (code === 'Tab') return (prefCycle(shift ? -1 : 1), true); // el objetivo preferente
  if (code === 'KeyM') {
    if (waypoint) {
      waypoint = null;
      flashMsg('PUNTO DE REFERENCIA QUITADO', C.yel, 1.5);
      beep(700, 0.05, 'triangle', 0.035, 500);
    } else if (cw.mouse) setWaypoint(cw.mouse.x, cw.mouse.y);
    else setWaypoint(innerWidth / 2, innerHeight / 2);
    return true;
  }
  if (code === 'KeyY' && CMD && !missionDone) return (closeMap(), openCmd(), true);
  return false;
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
mapWin.querySelector('[data-mw="close"]').addEventListener('click', closeMap);
mapWin.querySelector('[data-mw="wp"]').addEventListener('click', () => setWaypoint(innerWidth / 2, innerHeight / 2));
// la vista 3D: los mismos gestos que en la vista de mando (command.js); un toque en un enemigo lo marca
// como objetivo preferente (otro toque lo quita); con Mayús, lo pone en la cola (objectives.js)
cwBind(mwView);
function mapTap(x, y, shift = false) {
  const f = cmdNear(cw.foes, x, y, 26);
  if (!f) return;
  shift ? prefEnqueue(f.t.site) : setPref(f.t.site);
}
