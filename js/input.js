// APACHE · A-10 — Entrada: teclado, mando y controles táctiles
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ ENTRADA (teclado, mando y táctil)
// → spec.md §15 Controles
// Con un menú abierto las teclas navegan el menú; en vuelo se guardan en `keys` y step() las lee.
// El mando y los controles táctiles generan las mismas teclas (press / vkeys) y, además, ejes
// analógicos (`analog`) que step() suma a los de las teclas.
const keys = new Set(),
  vkeys = new Set(); // teclas mantenidas por el mando o la pantalla táctil
const analog = { thr: 0, turn: 0, side: 0, lift: 0 }; // -1…1

// ---- Teclas reasignables (Opciones › TECLADO) ----
// → spec.md §15.1 Teclado (reasignable)
// Cada acción tiene una tecla «canónica» (la de fábrica), que es la que lee el resto del juego. Al
// pulsar una tecla se traduce a la canónica de la acción que la tiene asignada; la tecla de fábrica
// de una acción reasignada deja de hacer nada (salvo que otra acción la use). Las flechas, AvPág/RePág
// y + − siguen funcionando como alternativas de vuelo y zoom.
const ACTIONS = [
  ['fwd', 'KeyW', 'vuelo', 'Apache: avanzar · A-10: bajar el morro · blindados: avanzar'],
  ['back', 'KeyS', 'vuelo', 'Apache: frenar · A-10: subir el morro · blindados: frenar y marcha atrás'],
  ['left', 'KeyA', 'vuelo', 'Girar a la izquierda'],
  ['right', 'KeyD', 'vuelo', 'Girar a la derecha'],
  ['up', 'KeyR', 'vuelo', 'Apache: subir · aviones: más gas · blindados: subir el cañón'],
  [
    'down',
    'KeyF',
    'vuelo',
    'Apache: bajar · aviones: menos gas (y frenar en pista) · blindados: fijar la torreta al casco o liberarla',
  ],
  [
    'strafeL',
    'KeyQ',
    'vuelo',
    'Apache: desplazarse a la izquierda · aviones: tonel a la izquierda · blindados: torreta a la izquierda',
  ],
  [
    'strafeR',
    'KeyE',
    'vuelo',
    'Apache: desplazarse a la derecha · aviones: tonel a la derecha · blindados: torreta a la derecha',
  ],
  ['level', 'KeyL', 'vuelo', 'Control manual: nivelar o estabilizar · blindados y mech: torreta o torso al frente'],
  ['fire', 'Space', 'armas', 'Disparar'],
  ['next', 'Backquote', 'armas', 'Siguiente arma (Mayús: anterior)'],
  ['safe', 'Digit0', 'armas', 'Sin arma (seguro)'],
  ['gun', 'Digit1', 'armas', 'Cañón'],
  ['w1', 'Digit2', 'armas', 'Arma 1 del soporte'],
  ['w2', 'Digit3', 'armas', 'Arma 2 del soporte'],
  ['w3', 'Digit4', 'armas', 'Arma 3 del soporte'],
  ['flares', 'KeyX', 'armas', 'Bengalas (blindados: humo)'],
  ['cam', 'KeyC', 'vista', 'Cambiar de cámara (Mayús: la anterior)'],
  ['hud', 'KeyJ', 'vista', 'HUD de objetivos (Mayús: etiquetas de enemigos)'],
  ['zoom', 'KeyZ', 'vista', 'Zoom de la cámara: acercar (Mayús: alejar)'],
  ['sight', 'KeyB', 'vista', 'Apache y blindados: vista del tirador (mira)'],
  ['flir', 'KeyV', 'vista', 'Cámara térmica (FLIR)'],
  ['nvg', 'KeyN', 'vista', 'Visión nocturna'],
  [
    'desig',
    'Tab',
    'armas',
    'Objetivo designado: el siguiente enemigo, del más cercano al más lejano (Mayús: el anterior)',
  ],
  ['gear', 'KeyG', 'vuelo', 'Aviones: bajar o subir el tren de aterrizaje · blindados: láser (sigue al blanco)'],
  ['mapZoom', 'KeyM', 'vista', 'Zoom del minimapa (Mayús: alejar)'],
  ['obj', 'KeyO', 'mision', 'Objetivos y mapa'],
  ['cmd', 'KeyY', 'mision', 'Modo Mando: vista de mando'],
  ['swap', 'KeyT', 'mision', 'Elegir otra aeronave o blindado (el que dejas vuelve solo a la base)'],
  ['train', 'KeyI', 'mision', 'Opciones del entrenamiento'],
].map(([id, code, group, label]) => ({ id, code, group, label }));
const KEY_GROUPS = { vuelo: 'VUELO', armas: 'ARMAS', vista: 'VISTA', mision: 'MISIÓN' };
const ACTION = Object.fromEntries(ACTIONS.map(a => [a.id, a]));
const DEFAULT_CODES = new Set(ACTIONS.map(a => a.code));
settings.keys ??= {};
delete settings.keys.lights; // (la tecla de las luces ya no existe)
const keyOf = id => settings.keys[id] ?? ACTION[id].code; // tecla asignada a la acción
let keyMap = new Map(); // tecla física → tecla canónica
function buildKeyMap() {
  keyMap = new Map(ACTIONS.map(a => [keyOf(a.id), a.code]));
}
buildKeyMap();
// null: tecla de fábrica de una acción que ahora está en otra tecla
const canon = code => keyMap.get(code) ?? (DEFAULT_CODES.has(code) ? null : code);
// asigna la tecla a la acción; si otra acción la tenía, se intercambian
function bindKey(id, code) {
  const old = keyOf(id),
    other = ACTIONS.find(a => a.id !== id && keyOf(a.id) === code);
  if (other) settings.keys[other.id] = old;
  settings.keys[id] = code;
  for (const a of ACTIONS) if (settings.keys[a.id] === a.code) delete settings.keys[a.id];
  buildKeyMap();
  saveSettings();
}
function resetKeys() {
  settings.keys = {};
  buildKeyMap();
  saveSettings();
}
// nombre legible de una tecla: KeyW → W, Digit1 → 1, Space → ESPACIO…
const KEY_NAMES = {
  Space: 'ESPACIO',
  Tab: 'TAB',
  Enter: 'INTRO',
  Backspace: 'RETROCESO',
  ShiftLeft: 'MAYÚS IZQ.',
  ShiftRight: 'MAYÚS DER.',
  ControlLeft: 'CTRL IZQ.',
  ControlRight: 'CTRL DER.',
  AltLeft: 'ALT',
  AltRight: 'ALT GR',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: 'REPÁG',
  PageDown: 'AVPÁG',
  CapsLock: 'BLOQ MAYÚS',
  Semicolon: 'Ñ',
  Comma: ',',
  Period: '.',
  Slash: '-',
  Minus: "'",
  Equal: '¡',
  BracketLeft: '`',
  BracketRight: '+',
  Quote: '´',
  Backslash: 'Ç',
  IntlBackslash: '<',
  Backquote: 'º',
};
// en inglés, los nombres y los símbolos de un teclado estadounidense
const KEY_NAMES_EN = {
  Space: 'SPACE',
  Enter: 'ENTER',
  Backspace: 'BACKSPACE',
  ShiftLeft: 'L SHIFT',
  ShiftRight: 'R SHIFT',
  ControlLeft: 'L CTRL',
  ControlRight: 'R CTRL',
  AltRight: 'R ALT',
  PageUp: 'PG UP',
  PageDown: 'PG DN',
  CapsLock: 'CAPS LOCK',
  Semicolon: ';',
  Slash: '/',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Quote: "'",
  Backslash: '\\',
  IntlBackslash: '\\',
};
const keyName = code =>
  (isEN() ? KEY_NAMES_EN[code] : undefined) ??
  KEY_NAMES[code] ??
  code
    .replace(/^Key|^Digit/, '')
    .replace(/^Numpad/, 'NUM ')
    .toUpperCase();
const keyLabel = id => keyName(keyOf(id)); // para los textos: «T CAMBIA», «bengalas (X)»…
let rebinding = null; // acción esperando su tecla nueva (página TECLADO)

// → spec.md §5.3 Control manual (teclado) · §11 Cámara
// Bloq Mayús: con él activo, o Mayús pulsada, las tres aeronaves vuelan en control manual (flight.js)
// No se usa getModifierState('CapsLock'): en Linux (Wayland) algunos navegadores lo confunden con Bloq
// Num, y con el bloque numérico activo la vista se quedaba fija como en control manual (camera.js).
// Se deduce de las letras (mayúscula sin Mayús, o minúscula con ella) y, entre letra y letra, se
// alterna al pulsar la propia tecla.
let capsOn = false;
// Bloq Num, también de la propia pulsación (getModifierState tampoco es fiable): con él, las teclas del
// bloque dan cifras; sin él, flechas, Inicio, Fin… (cámara: la vista elegida se queda o no, camera.js)
let numLockOn = false,
  numLockHit = false; // se pulsó Bloq Num (la cámara vuelve al frente)
function readCaps(e) {
  if (e.type !== 'keydown') return;
  if (/^Numpad\d$/.test(e.code)) numLockOn = /^\d$/.test(e.key);
  if (e.code === 'NumLock') numLockHit = true;
  if (e.code === 'CapsLock') {
    if (!e.repeat) capsOn = !capsOn;
  } else if (/^Key[A-Z]$/.test(e.code) && e.key.length === 1 && e.key.toLowerCase() !== e.key.toUpperCase())
    capsOn = (e.key === e.key.toUpperCase()) !== e.shiftKey;
}
addEventListener('keydown', e => {
  readCaps(e);
  if (rebinding) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) finishRebind(e.code);
    return;
  }
  if (e.code.startsWith('Arrow') || ['Space', 'Enter', 'NumpadEnter', 'Tab', 'PageUp', 'PageDown'].includes(e.code))
    e.preventDefault();
  if (menuMode) {
    if (!e.repeat) press(e.code, e.shiftKey); // en los menús, las teclas tal cual
    return;
  }
  // en la vista de mando las teclas son fijas (no se reasignan): llegan tal cual, salvo la de la propia vista
  // (Y o la que tenga su acción), que la cierra
  if (cmdOpen && !mapOpen) {
    if (!e.repeat) press(canon(e.code) === 'KeyY' ? 'KeyY' : e.code, e.shiftKey);
    return;
  }
  const code = e.code === 'Escape' ? 'Escape' : canon(e.code);
  if (!code) return;
  if (code !== 'Escape' && !mapOpen) keys.add(code); // (en tu mapa, las teclas mueven la vista, no pilotan)
  if (!e.repeat) press(code, e.shiftKey);
});
// una pulsación (teclado, mando o pantalla): navega el menú o ejecuta la acción en vuelo
function press(code, shift = false) {
  unlockAudio();
  if (menuMode) {
    menuKey({ code });
    return;
  }
  if (mapOpen) return void mapKey(code, shift); // tu mapa: solo las teclas de sus botones (mapwin.js)
  if (cmdOpen) return cmdKey(code, shift); // vista de mando (command.js)
  if (code === 'Escape') {
    openMenu('pause');
    return;
  }
  act(code, shift);
}
// las acciones de vuelo (también las usan los botones de la ventana del mapa)
function act(code, shift = false) {
  const e = { code, shiftKey: shift };
  if (e.code === 'KeyO') openMap(); // ventana del mapa con la ficha de la misión (mapwin.js)
  if (e.code === 'KeyY') openCmd(); // modo Mando: mapa de órdenes (command.js)
  // M acerca el minimapa un paso; Mayús + M lo aleja (los dos dan la vuelta: del más cerca al mapa entero y al revés)
  if (e.code === 'KeyM') mapZoomIdx = (mapZoomIdx + (e.shiftKey ? MAP_ZOOMS.length - 1 : 1)) % MAP_ZOOMS.length;
  if (e.code === 'KeyC') {
    camMode = (camMode + (e.shiftKey ? CAM_NAMES.length - 1 : 1)) % CAM_NAMES.length; // (Mayús: la anterior)
    flashMsg(CAM_NAMES[camMode], C.yel, 1.2);
  }
  // (en la vista del tirador de los blindados, el aumento de la mira: armor.js)
  const sight = gunner.on;
  if (e.code === 'KeyZ')
    if (sight)
      gunnerZoom(e.shiftKey ? -1 : 1); // en la mira: Z más aumento, Mayús + Z menos (armor.js)
    else zoomStep(e.shiftKey ? 1 : -1, true); // Z acerca, Mayús + Z aleja (flight.js)
  if (e.code === 'Equal' || e.code === 'NumpadAdd') sight ? gunnerZoom(1) : zoomStep(-1);
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') sight ? gunnerZoom(-1) : zoomStep(1);
  if (e.code === 'KeyB') toggleGunner(); // blindados y Apache: vista del tirador
  if (e.code === 'KeyF' && GROUND) toggleTurretLock(); // blindados: fija la torreta al casco o la libera (armor.js)
  // 0 sin arma · 1 cañón · 2 3 4 armas del soporte · º (Backquote) recorre las armas (sin pasar por el 0)
  if (e.code === 'Digit0' || e.code === 'Numpad0') selectWeapon(0);
  if (/^Digit[1-4]$/.test(e.code)) selectWeapon(+e.code.slice(-1)); // el teclado numérico mira alrededor (camera.js)
  if (e.code === 'Backquote') {
    const n = ROCKETS.length + 1, // (cañón y armas del soporte: 1…n)
      cur = safeSel ? (e.shiftKey ? 0 : n - 1) : gunSel ? 0 : rocketSel + 1; // (desde el 0: al cañón o, hacia atrás, a la última)
    selectWeapon(((cur + (e.shiftKey ? n - 1 : 1)) % n) + 1);
  }
  if (e.code === 'KeyJ') e.shiftKey ? cycleTags() : toggleTopHud(); // brújula y objetivos; Mayús, etiquetas (airhud.js)
  // menú para elegir aeronave (objectives.js); con el mech (beta) en el entrenamiento, transformarse (mech.js)
  if (e.code === 'KeyT') MECH ? toggleMech() : openSwapMenu();
  if (e.code === 'KeyI' && MISSION?.training && !S.dead) openMenu('pause', 'train'); // freeflight.js
  if (e.code === 'KeyX') dropFlares();
  if (e.code === 'KeyG') GROUND ? lase() : toggleGear(); // aviones: tren de aterrizaje (flight.js); blindados: láser (armor.js)
  if (e.code === 'KeyV') toggleFlir();
  if (e.code === 'KeyN') toggleNvg();
  if (e.code === 'Tab') desigNext(e.shiftKey ? -1 : 1); // objetivo designado (mapwin.js)
}
addEventListener('keyup', e => {
  readCaps(e);
  const c = canon(e.code); // se suelta la acción de esa tecla (no la tecla de fábrica, que puede ser de otra)
  if (c) keys.delete(c);
});
addEventListener(
  'wheel',
  e => {
    if (paused || cmdOpen) return; // (la vista de mando tiene su rueda, command.js)
    if (gunner.on)
      gunnerZoom(-Math.sign(e.deltaY)); // aumento de la mira (armor.js)
    else zoomStep(Math.sign(e.deltaY));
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
// → spec.md §15.3 Pantalla táctil
// A la derecha, encima del minimapa, el stick y, encima de él, la barra vertical (al soltarla vuelve
// al centro). Apache: el stick avanza (arriba) y gira; la barra sube y baja. A-10: el stick es la
// palanca (los lados viran, arriba sube y abajo baja) y la barra, la velocidad. A la izquierda, FUEGO. El arma se elige tocando su ficha; el resto
// (cámara, zoom, T, pausa) está en la ventana del mapa, que se abre tocando el minimapa.
// Aparecen la primera vez que se toca la pantalla (o si el dispositivo es táctil).
const touchEl = document.getElementById('touch'),
  stickEl = touchEl.querySelector('.stick'),
  knobEl = stickEl.querySelector('.knob'),
  altEl = touchEl.querySelector('.alt'),
  altKnob = altEl.querySelector('.knob');
// en el A-10 la barra es la velocidad: + y − en vez de ▲ ▼
onVehicle(
  () =>
    ([altEl.querySelector('.up').textContent, altEl.querySelector('.dn').textContent] = PLANE
      ? ['+', '−']
      : ['▲', '▼']),
);
const enableTouch = () => {
  document.body.classList.add('touch');
  dispatchEvent(new Event('resize')); // el panel desaparece y los mandos se recolocan (fitPanel, hud.js)
};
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
  // Apache: arriba avanza, los lados giran · A-10: palanca de vuelo, los lados viran y arriba/abajo sube/baja
  if (PLANE) Object.assign(analog, { turn: -dx, lift: -dy });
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
  Object.assign(analog, PLANE ? { turn: 0, lift: 0 } : { thr: 0, turn: 0 });
};
stickEl.addEventListener('pointerup', releaseStick);
stickEl.addEventListener('pointercancel', releaseStick);
// barra de altura
let altId = null;
function moveAlt(e) {
  const r = altEl.getBoundingClientRect(),
    H = r.height / 2 - 23;
  const y = THREE.MathUtils.clamp((e.clientY - r.top - r.height / 2) / H, -1, 1);
  altKnob.style.transform = `translateY(${y * H}px)`;
  // Apache: altura · aviones: mueve la palanca de gases (arriba sube, abajo baja; al soltarla se queda)
  analog[PLANE ? 'thr' : 'lift'] = -dz(y);
}
altEl.addEventListener('pointerdown', e => {
  altId = e.pointerId;
  altEl.setPointerCapture(e.pointerId);
  unlockAudio();
  moveAlt(e);
});
altEl.addEventListener('pointermove', e => e.pointerId === altId && moveAlt(e));
const releaseAlt = e => {
  if (e.pointerId !== altId) return;
  altId = null;
  altKnob.style.transform = '';
  analog[PLANE ? 'thr' : 'lift'] = 0;
};
altEl.addEventListener('pointerup', releaseAlt);
altEl.addEventListener('pointercancel', releaseAlt);
for (const b of touchEl.querySelectorAll('button')) {
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    b.classList.add('on');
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
// → spec.md §15.2 Mando (Gamepad API, mapeo estándar)
// Apache: stick izq. avanza y gira, stick der. desplaza y sube/baja.
// A-10: stick izq. palanca (cabeceo y viraje), stick der. vertical potencia.
// RT dispara · LB/RB arma · A bengalas · B cambia aeronave · X mapa · Y cámara · Start pausa · Back objetivos
// R3 (pulsar el stick derecho): tren de aterrizaje
// En los menús: cruceta o stick para moverse, A acepta, B vuelve.
const PAD_BTN = {
  0: 'KeyX',
  10: 'KeyL', // pulsar el stick izquierdo: nivelar (F-14)
  1: 'KeyT',
  2: 'KeyM',
  3: 'KeyC',
  8: 'KeyO',
  9: 'Escape',
  13: 'Minus',
  12: 'Equal',
  14: 'KeyV',
  15: 'KeyB', // cruceta derecha: vista del tirador (blindados)
  11: 'KeyG', // pulsar el stick derecho: tren de aterrizaje (blindados: láser)
};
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
    if (PLANE) {
      Object.assign(analog, { turn: -ax[0], lift: ax[1], thr: -ax[3], side: 0 });
    } else Object.assign(analog, { thr: -ax[1], turn: -ax[0], side: ax[2], lift: -ax[3] });
    for (const i in PAD_BTN) if (down(i)) press(PAD_BTN[i]);
    if (down(4) || down(5)) press('Backquote', down(4));
    if (b[7]) vkeys.add('Space');
    else vkeys.delete('Space');
  }
  padPrev = b;
}
