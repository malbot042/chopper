// APACHE · A-10 — Ventana del mapa (pensada para móvil)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VENTANA DEL MAPA
// → requirements.md §13.4 Otros elementos
// Se abre con O (u OBJETIVOS en la pausa) o tocando el minimapa (en el móvil, la línea de datos) y pone el
// juego en pausa. Es el mismo mapa que la vista de mando (command.js): el campo de batalla real, en 3D,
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
let mapOpen = false;
function drawMapWin() {
  if (!mapOpen || !MISSION) return;
  drawCmdMini(mwCanvas);
  mwTitle.textContent = tr(MISSION.name).toUpperCase();
  const touch = document.body.classList.contains('touch');
  mapWin.querySelector('.mw-hint').textContent = trMsg(
    `${touch ? 'ARRASTRA PARA MOVER · PELLIZCA PARA ACERCAR' : 'WASD O ARRASTRAR: MOVER · RUEDA: ACERCAR · Q E: GIRAR'} · ${
      touch
        ? CMD
          ? 'TOCA UN ENEMIGO: ENVIAR APOYO'
          : 'TOCA UN ENEMIGO: PREFERENTE'
        : CMD
          ? 'CLIC EN UN ENEMIGO: ENVIAR APOYO'
          : 'CLIC EN UN ENEMIGO: PREFERENTE'
    }`,
  );
  drawMapCmd();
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
  if (!MISSION || menuMode || mapOpen || cmdOpen) return;
  mapOpen = true;
  paused = true;
  keys.clear();
  vkeys.clear();
  Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
  document.body.classList.add('map-open');
  radioStop();
  Object.assign(cw, { obj: null, msg: '' }); // (el apoyo empieza sin objetivo ni nada elegido)
  cw.sel.clear();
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
// la vista 3D: los mismos gestos que en la vista de mando (command.js); un toque en un enemigo lo marca
// como objetivo preferente (otro toque lo quita)
cwBind(mwView);
function mapTap(x, y) {
  const f = cmdNear(cw.foes, x, y, 26);
  if (!f) return;
  // con la fuerza del modo Mando: ese complejo pasa a ser el objetivo del apoyo (se propone quién va)
  if (CMD) {
    cw.sel.clear();
    cmdObjSet(f.t);
  } else setPref(f.t.site);
  drawMapWin();
}

// ---- apoyo: la fuerza del modo Mando (command.js), desde el mapa ----
// Tocar un enemigo lo elige como objetivo y propone una unidad de cada tipo que sirve para él; con − y +
// se ajusta cuántas van de cada tipo, AL TERMINAR elige qué hacen cuando lo destruyen (ESPERAR órdenes
// allí o volver a la BASE) y ENVIAR las manda (salen al volver al juego). PREFERENTE lo marca además como
// objetivo preferente. Sin objetivo, la lista de las que están fuera, con su orden y su estado.
const mwCmd = mapWin.querySelector('.mw-cmd');
let mwAfter = 'wait';
function drawMapCmd() {
  mwCmd.hidden = !CMD;
  if (!CMD) return;
  const obj = cmdObjOk(),
    touch = document.body.classList.contains('touch');
  let h;
  if (obj) {
    const kinds = {};
    for (const t of siteUnits(obj.site)) kinds[t.kind] = (kinds[t.kind] ?? 0) + 1;
    const going = squad.filter(u => u.order.k === 'atacar' && u.order.site === obj.site && !cw.sel.has(u.id)),
      rows = SWAP_ORDER.map(type => {
        const of = cmdCandidates(type, obj.site);
        if (!of.length) return '';
        const n = of.filter(u => cw.sel.has(u.id)).length;
        return `<span class="cw-n"><em>${AC_SHORT[type]}</em><button data-n="${type}:-1">−</button><b>${n}</b>/${of.length}<button data-n="${type}:1">+</button></span>`;
      }).join(''),
      send = cmdSelected().filter(u => cmdCanSite(u, obj.site)).length;
    h = `<div><b class="foe">◆ ${objName(obj.grp)}</b> · ${Object.entries(kinds)
      .map(([k, n]) => `${tr(SINGULAR[k] ?? k).toUpperCase()}${n > 1 ? ` ×${n}` : ''}`)
      .join(', ')}</div>
      ${going.length ? `<div class="mw-dim">${tr('YA VAN')}: ${cmdNames(going)}</div>` : ''}
      <div class="mw-rows">${rows || tr('NINGUNA PUEDE ATACARLO')}</div>
      <div class="mw-cbtns">
        <button data-c="after">${tr('AL TERMINAR')} · ${tr(mwAfter === 'base' ? 'BASE' : 'ESPERAR')}</button>
        <button data-c="pref" class="${prefSite === obj.site ? 'on' : ''}">${tr('PREFERENTE')}</button>
        <button data-c="send" class="go"${send ? '' : ' disabled'}>${tr('ENVIAR')} ${send || ''}</button>
        <button data-c="cancel">${tr('CANCELAR')}</button>
      </div>`;
  } else {
    const out = squad.filter(
        u => u.state === 'out' || u.state === 'rtb' || (u.state === 'base' && u.order.k !== 'base'),
      ),
      waiting = out.filter(u => u.order.k === 'ir' && u.order.wait);
    h = `<div><b>${tr('APOYO')}</b> · ${tr(touch ? 'TOCA UN ENEMIGO PARA ENVIARLE UNIDADES' : 'CLIC EN UN ENEMIGO PARA ENVIARLE UNIDADES')}</div>
      ${
        out.map(u => `<div class="mw-dim">${u.name} · ${cmdOrderTxt(u)} · ${cmdStateTxt(u)}</div>`).join('') ||
        `<div class="mw-dim">${tr('TODA LA FUERZA ESTÁ EN LA BASE')}</div>`
      }
      ${waiting.length ? `<div class="mw-cbtns"><button data-c="home">${tr('LAS QUE ESPERAN, A LA BASE')}</button></div>` : ''}`;
  }
  if (cw.msg) h += `<div class="mw-msg">${cw.msg}</div>`;
  mwCmd.innerHTML = h;
}
mwCmd.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const c = b.dataset.c;
  if (b.dataset.n) {
    const [type, d] = b.dataset.n.split(':');
    cmdObjAdd(type, +d);
  } else if (c === 'after') {
    mwAfter = mwAfter === 'base' ? 'wait' : 'base';
    beep(900, 0.04, 'square', 0.03);
  } else if (c === 'pref' && cw.obj) setPref(cw.obj.site);
  else if (c === 'send') {
    cmdObjSend(mwAfter);
    cw.sel.clear();
  } else if (c === 'cancel') {
    Object.assign(cw, { obj: null, msg: '' });
    cw.sel.clear();
  } else if (c === 'home') {
    const list = squad.filter(u => u.order.k === 'ir' && u.order.wait);
    list.forEach(u => cmdOrder(u, { k: 'base' }));
    cw.msg = `${cmdNames(list)}: ${tr('A LA BASE')}`;
    beep(700, 0.06, 'triangle', 0.04, 950);
  }
  drawMapWin();
});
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
