// APACHE · A-10 — Entrada: teclado, mando y controles táctiles
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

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
  if (mapOpen) {
    if (code === 'Escape' || code === 'KeyO') closeMap(); // con la ventana del mapa abierta, solo se cierra
    return;
  }
  if (code === 'Escape') {
    openMenu('pause');
    return;
  }
  act(code, shift);
}
// las acciones de vuelo (también las usan los botones de la ventana del mapa)
function act(code, shift = false) {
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
  if (e.code === 'KeyV') toggleFlir();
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
// De izquierda a derecha: barra vertical de altura (arriba sube, abajo baja; al soltarla vuelve al
// centro), stick de dirección (arriba acelera, los lados giran; en el A-10 arriba es más potencia) y
// FUEGO. El arma se elige tocando su ficha; el resto (cámara, zoom, T, pausa) está en la ventana del
// mapa, que se abre tocando el minimapa.
// Aparecen la primera vez que se toca la pantalla (o si el dispositivo es táctil).
const touchEl = document.getElementById('touch'),
  stickEl = touchEl.querySelector('.stick'),
  knobEl = stickEl.querySelector('.knob'),
  altEl = touchEl.querySelector('.alt'),
  altKnob = altEl.querySelector('.knob');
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
  Object.assign(analog, { thr: -dy, turn: -dx }); // en las dos aeronaves: dirección y velocidad/potencia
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
  Object.assign(analog, { thr: 0, turn: 0 });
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
  analog.lift = -dz(y);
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
  analog.lift = 0;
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
// Apache: stick izq. avanza y gira, stick der. desplaza y sube/baja.
// A-10: stick izq. palanca (cabeceo y viraje), stick der. vertical potencia.
// RT dispara · LB/RB arma · A bengalas · B cambia aeronave · X mapa · Y cámara · Start pausa · Back objetivos
// En los menús: cruceta o stick para moverse, A acepta, B vuelve.
const PAD_BTN = {
  0: 'KeyX',
  1: 'KeyT',
  2: 'KeyM',
  3: 'KeyC',
  8: 'KeyO',
  9: 'Escape',
  13: 'Minus',
  12: 'Equal',
  14: 'KeyV',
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
