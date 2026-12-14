// APACHE · A-10 — Menús: principal, pausa, opciones, fichas y fin de misión
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MENÚS: PRINCIPAL, PAUSA, FIN DE MISIÓN
const AIRCRAFT_INFO = {
  apache: {
    name: 'AH-64 APACHE',
    short: 'APACHE',
    desc: 'Helicóptero de ataque. Vuelo estacionario, cañón de 30 mm, Hydra, Hellfire y racimo. Escolta al Black Hawk en los rescates.',
  },
  a10: {
    name: 'A-10 THUNDERBOLT II',
    short: 'A-10',
    desc: 'Avión de apoyo cercano. Rápido y blindado, cañón GAU-8, Maverick y bombas. Solo aterriza en la pista.',
  },
};
const missionsFor = a => MISSIONS.filter(m => (m.aircraft ?? ['apache', 'a10']).includes(a));
// cada despegue trae un despliegue nuevo, salvo que la ficha ya haya fijado uno (seed)
// pref: sitio del objetivo preferente elegido en la ficha (opcional)
const startMission = (id, a = AIRCRAFT, seed = (Math.random() * 2 ** 31) | 0, pref = null) => {
  location.hash = `m=${id}&a=${a}&s=${seed}${pref !== null ? `&p=${pref}` : ''}`;
  location.reload();
};
const toTitle = () => {
  history.replaceState(null, '', location.pathname + location.search);
  location.reload();
};
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// teclas que no se reasignan (debajo de las columnas de la página TECLADO)
const keysFixed = () => `<table class="keys fixed">
<tr><td>Esc</td><td>Pausa y menú</td></tr>
<tr><td>Flechas · AvPág / RePág</td><td>Alternativas a avanzar/girar y subir/bajar</td></tr>
<tr><td>+ − · rueda</td><td>Zoom de la cámara</td></tr>
<tr><td>Clic en el mapa (${keyLabel('obj')})</td><td>Objetivo preferente</td></tr>
<tr><td>Mando</td><td>Sticks vuelo · RT fuego · LB RB arma · A bengalas · B cambio · Y cámara · Start pausa</td></tr></table>`;
const helpHtml = () => `<div class="help">
<p><b>Misión.</b> Cumple los objetivos <b>principales</b> para completarla; los <b>secundarios</b> suman. Pulsa <b>${keyLabel('obj')}</b> para verlos.</p>
<p><b>Base.</b> Al sur, amurallada y fuera del alcance enemigo. Posa el Apache en el helipuerto, o aterriza el A-10 en la pista y detente, para <b>rearmar y reparar</b>. El A-10 despega y aterriza siempre en la pista.</p>
<p><b>Armas.</b> El cañón y los cohetes impactan en las retículas del suelo. El Hellfire y el Maverick fijan solos el blanco que tengas delante (rombo rojo).</p>
<p><b>Amenazas.</b> Los <b>antiaéreos</b> alcanzan a cualquier altura; destruye el <b>radar</b> y perderán precisión. Los <b>tanques</b> solo te alcanzan si vuelas bajo; la <b>infantería</b>, de cerca.</p>
<p><b>Misiles SAM.</b> Las lanzaderas disparan misiles que te persiguen: suelta <b>bengalas (${keyLabel('flares')})</b> o esquiva con un giro brusco. Los <b>helicópteros</b> enemigos patrullan y te rodean al verte. Los <b>convoyes</b> recorren su ruta.</p>
<p><b>Calidad automática.</b> Si los fps bajan de 40, el juego rebaja la resolución y la vegetación, y las recupera cuando va sobrado. Se desactiva en Opciones.</p>
<p><b>Radio.</b> Los avisos importantes se oyen por radio (síntesis de voz del navegador); se desactiva en Opciones › VOZ DE RADIO.</p>
<p><b>Meteorología.</b> Con viento, los cohetes y las bombas derivan (las retículas lo corrigen). En las tormentas se ve poco: acércate más o usa la cámara térmica.</p>
<p><b>Averías.</b> Con poco blindaje el motor pierde potencia. Si el Apache se queda sin blindaje en el aire, entra en autorrotación: pósalo despacio en llano y la tripulación se salva.</p>
<p><b>Civiles.</b> Los coches de los pueblos y los propios pueblos no son objetivo: dañarlos te quita la estrella de misión limpia.</p>
<p><b>Dificultad</b> en Opciones. Las misiones cumplidas guardan el mejor tiempo. En la ficha de la misión, un clic en el mapa elige el objetivo preferente antes de despegar.</p>
<p><b>Rehenes.</b> Los recoge un <b>Black Hawk</b> aliado. Elimina a los enemigos armados cerca de un grupo de rehenes: el UH-60 despegará, aterrizará junto a ellos y volverá a la base. Escóltalo: si la zona se calienta espera, y si lo derriban se pierden los rehenes a bordo. Cuidado con el fuego amigo.</p>
<p><b>Misiones coordinadas.</b> Por fases, cada una con una aeronave recomendada: el A-10 contra las SAM, el radar y los antiaéreos; el Apache contra los blindados y la zona de recogida; después sale el Black Hawk. Puedes hacerlo todo con una sola o relevarte en la base (${keyLabel('swap')}).</p></div>`;

const menuEl = $('menu'),
  menuBody = $('menuBody');
let menuMode = null,
  menuPage = 'main',
  menuFocus = 0,
  menuItems = [],
  menuAircraft = 'apache';
let missionTime = 0,
  missionDone = false,
  endTimer = -1;

function statsHtml() {
  const hs = targets.filter(t => t.kind === 'rehén');
  const sec = objectivesOf(MISSION).filter(o => !o.primary && objectiveStatus(o).total);
  const r = rating ?? missionRating();
  return `<div class="stars">${starsTxt(r.stars)}</div>
  <div class="crit"><span class="ok">★ Misión cumplida</span>
  <span class="${r.clean ? 'ok' : ''}">★ Limpia: sin derribos, rehenes perdidos ni daños civiles, menos de ${CLEAN_DMG} de daño (${Math.round(dmgTaken)})</span>
  <span class="${r.complete ? 'ok' : ''}">★ Completa: todos los objetivos secundarios</span></div>
  <table class="keys stats">
  <tr><td>Tiempo</td><td>${fmtTime(missionTime)}${newRecord ? ' · <b>¡RÉCORD!</b>' : ''}</td></tr>
  <tr><td>Dificultad</td><td>${D().name}</td></tr>
  <tr><td>Destruidos</td><td>${kills}</td></tr>
  <tr><td>Secundarios</td><td>${sec.filter(o => objectiveStatus(o).done).length} / ${sec.length}</td></tr>
  ${hs.length ? `<tr><td>Rehenes a salvo</td><td>${rescued} / ${hs.length}</td></tr>` : ''}
  <tr><td>Derribos</td><td>${losses}</td></tr>
  <tr><td>Daños civiles</td><td>${civHits} vehículos · ${collateral} ataques en pueblos</td></tr></table>`;
}
// marca de misión cumplida en la lista: ✓, mejor tiempo y dificultad superada
function recordTag(id, aircraft) {
  const r = progress[id]?.[aircraft];
  return r ? `<span class="rec">${starsTxt(r.stars ?? 1)} ${fmtTime(r.time)} · ${DIFFS[r.diff].name}</span>` : '';
}
function pages() {
  const pause = menuMode === 'pause';
  return {
    main: pause
      ? {
          title: 'PAUSA',
          items: [
            ['CONTINUAR', closeMenu],
            [
              'OBJETIVOS',
              () => {
                closeMenu();
                objOpen = true;
              },
            ],
            ['OPCIONES', () => go('options')],
            ['AYUDA', () => go('help')],
            ...(isTouch() ? [] : [['TECLADO', () => go('keys')]]),
            ['REINICIAR MISIÓN', () => startMission(MISSION.id)],
            ['MENÚ PRINCIPAL', toTitle],
          ],
        }
      : {
          items: [
            ['MISIONES', () => go('aircraft')],
            ['OPCIONES', () => go('options')],
            ['AYUDA', () => go('help')],
            ...(isTouch() ? [] : [['TECLADO', () => go('keys')]]),
          ],
        },
    aircraft: {
      title: 'AERONAVE',
      items: Object.entries(AIRCRAFT_INFO)
        .map(([id, a]) => [
          `<b>${a.name}</b><small>${a.desc}</small>`,
          () => {
            menuAircraft = id;
            go('missions');
          },
          'card',
        ])
        .concat([['VOLVER', () => go('main')]]),
    },
    missions: {
      title: `MISIONES · ${AIRCRAFT_INFO[menuAircraft].short}`,
      items: missionsFor(menuAircraft)
        .map((m, i) => [
          `<b>${i + 1}. ${m.name}${recordTag(m.id, m.phases ? 'coop' : menuAircraft)}</b><span class="scn">${m.phases ? 'COORDINADA · ' : ''}${SCENARIOS[m.scenario].name}</span>`,
          () => {
            briefMission = m;
            briefSeed = (Math.random() * 2 ** 31) | 0;
            briefPref = null;
            go('brief');
          },
        ])
        .concat([['VOLVER', () => go('aircraft')]]),
    },
    brief: briefMission && {
      html: briefHtml(briefMission, menuAircraft, false),
      after: () => drawMissionMap(menuBody.querySelector('canvas'), briefMission, menuAircraft, false),
      items: [
        ['DESPEGAR', () => startMission(briefMission.id, menuAircraft, briefSeed, briefPref)],
        ['VOLVER', () => go('missions', missionsFor(menuAircraft).indexOf(briefMission))],
      ],
    },
    options: {
      title: 'OPCIONES',
      items: [
        [
          `MODO CRT <span class="val">${settings.crt ? '▮'.repeat(settings.crt) + '▯'.repeat(5 - settings.crt) + ' ' + settings.crt : 'NO'}</span>`,
          () => setCrt((settings.crt + 1) % 6),
          'crt-opt',
        ],
        [`HORA <span class="val">${TIMES[settings.time].name}</span>`, () => setTime(settings.time + 1)],
        [
          `CALIDAD GRÁFICA <span class="val">${QUALITY[settings.quality].name}</span>`,
          () => setQuality((settings.quality + 1) % 3),
        ],
        [
          `CALIDAD AUTOMÁTICA <span class="val">${settings.autoQ ? (autoQ.level ? `SÍ · REBAJADA ${autoQ.level}` : 'SÍ') : 'NO'}</span>`,
          () => {
            settings.autoQ = !settings.autoQ;
            if (!settings.autoQ) setAutoLevel(0);
            saveSettings();
            go('options', 3);
          },
        ],
        [
          `SONIDO <span class="val">${settings.sound ? 'SÍ' : 'NO'}</span>`,
          () => {
            settings.sound = !settings.sound;
            applySettings();
            go('options', 4);
          },
        ],
        [`DIFICULTAD <span class="val">${D().name}</span>`, () => setDiff((settings.diff + 1) % 3)],
        [
          `METEOROLOGÍA <span class="val">${WEATHERS[settings.weather]}${MISSION && WX.kind ? ` · AHORA: ${WX.name || 'VIENTO'}` : ''}</span>`,
          () => {
            settings.weather = (settings.weather + 1) % 3;
            applySettings();
            go('options', 6);
          },
        ],
        [
          `VOZ DE RADIO <span class="val">${!radioOk ? 'NO DISPONIBLE' : settings.voice ? 'SÍ' : 'NO'}</span>`,
          () => {
            settings.voice = !settings.voice;
            saveSettings();
            if (!settings.voice) radioStop();
            go('options', 7);
          },
        ],
        ['VOLVER', () => go('main', 2)],
      ],
    },
    help: { title: 'AYUDA', html: helpHtml(), items: [['VOLVER', () => go('main', 2)]] },
    // reasignar teclas: una columna por grupo; Intro (o clic) en una acción y luego la tecla nueva
    keys: {
      title: 'TECLADO',
      cols: Object.entries(KEY_GROUPS).map(([g, name]) => ({
        name,
        items: ACTIONS.filter(a => a.group === g).map(a => [
          `<span>${a.label}</span><kbd>${rebinding === a.id ? 'PULSA UNA TECLA' : keyLabel(a.id)}</kbd>`,
          () => startRebind(a.id),
          'bind' + (rebinding === a.id ? ' wait' : ''),
        ]),
      })),
      html: keysFixed(),
      items: [
        [
          'RESTABLECER TECLAS',
          () => {
            resetKeys();
            go('keys', ACTIONS.length);
          },
        ],
        ['VOLVER', () => go('main', 3)],
      ],
    },
    end: {
      title: 'MISIÓN CUMPLIDA',
      html: MISSION ? statsHtml() : '',
      items: [
        ['SEGUIR VOLANDO', closeMenu],
        ['REPETIR MISIÓN', () => startMission(MISSION.id)],
        ['MENÚ PRINCIPAL', toTitle],
      ],
    },
  };
}
function setQuality(v) {
  settings.quality = THREE.MathUtils.clamp(v, 0, 2);
  applySettings();
  go('options', 2);
}
function setDiff(v) {
  settings.diff = v;
  saveSettings();
  go('options', 5);
}
function setTime(v) {
  settings.time = (v + 4) % 4;
  applySettings();
  go('options', 1);
}
function setCrt(v) {
  settings.crt = THREE.MathUtils.clamp(v, 0, 5);
  applySettings();
  go('options', 0);
}
const isTouch = () => document.body.classList.contains('touch');
// columnas de la página (p.cols): menuCols guarda dónde empieza y acaba cada una, para ← →
let menuCols = [];
function go(page, focus = 0) {
  menuPage = page;
  const p = pages()[page];
  const cols = p.cols ?? [];
  menuItems = cols.flatMap(c => c.items).concat(p.items);
  menuCols = [];
  let n = 0;
  for (const c of cols) menuCols.push([n, (n += c.items.length)]);
  menuFocus = Math.min(focus, menuItems.length - 1);
  const btn = (it, i) => `<button class="item ${it[2] ?? ''}" data-i="${i}">${it[0]}</button>`;
  menuBody.innerHTML =
    (p.title ? `<h2>${p.title}</h2>` : '') +
    (cols.length
      ? `<div class="cols">${cols
          .map(
            (c, k) =>
              `<div class="col"><h3>${c.name}</h3>${c.items.map((it, i) => btn(it, menuCols[k][0] + i)).join('')}</div>`,
          )
          .join('')}</div>`
      : '') +
    (p.html ?? '') +
    `<div class="items">${p.items.map((it, i) => btn(it, n + i)).join('')}</div>`;
  menuEl.dataset.page = page;
  p.after?.();
  paintFocus();
}
function paintFocus() {
  menuBody.querySelectorAll('.item').forEach((b, i) => b.classList.toggle('focus', i === menuFocus));
}
function activate() {
  beep(880, 0.05, 'square', 0.04);
  menuItems[menuFocus]?.[1]();
}
menuBody.addEventListener('click', e => {
  const b = e.target.closest('.item');
  if (b) {
    menuFocus = +b.dataset.i;
    activate();
  }
});
menuBody.addEventListener('mousemove', e => {
  const b = e.target.closest('.item');
  if (b && +b.dataset.i !== menuFocus) {
    menuFocus = +b.dataset.i;
    paintFocus();
  }
});
function menuKey(e) {
  if (['ArrowUp', 'KeyW'].includes(e.code)) {
    menuFocus = (menuFocus + menuItems.length - 1) % menuItems.length;
    paintFocus();
    beep(520, 0.03, 'square', 0.03);
  } else if (['ArrowDown', 'KeyS', 'Tab'].includes(e.code)) {
    menuFocus = (menuFocus + 1) % menuItems.length;
    paintFocus();
    beep(520, 0.03, 'square', 0.03);
  } else if (
    menuCols.length &&
    menuFocus < menuCols.at(-1)[1] &&
    ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)
  ) {
    // ← →: a la misma fila de la columna de al lado
    const k = menuCols.findIndex(([a, b]) => menuFocus >= a && menuFocus < b),
      row = menuFocus - menuCols[k][0],
      to = menuCols[(k + (['ArrowRight', 'KeyD'].includes(e.code) ? 1 : menuCols.length - 1)) % menuCols.length];
    menuFocus = Math.min(to[0] + row, to[1] - 1);
    paintFocus();
    beep(520, 0.03, 'square', 0.03);
  } else if (menuPage === 'options' && menuFocus < 3 && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) {
    const d = ['ArrowRight', 'KeyD'].includes(e.code) ? 1 : -1;
    [setCrt, setTime, setQuality][menuFocus]([settings.crt, settings.time, settings.quality][menuFocus] + d);
    beep(660, 0.04, 'square', 0.03);
  } else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) activate();
  else if (e.code === 'Escape') {
    if (menuPage === 'missions') go('aircraft');
    else if (menuPage === 'brief') go('missions', missionsFor(menuAircraft).indexOf(briefMission));
    else if (!['main', 'end'].includes(menuPage)) go('main');
    else if (menuMode === 'pause') closeMenu();
  }
  menuBody.querySelector('.item.focus')?.scrollIntoView({ block: 'nearest' });
}
// reasignación: la acción espera la siguiente tecla (input.js la intercepta y llama a finishRebind)
function startRebind(id) {
  rebinding = id;
  go('keys', menuFocus);
}
function finishRebind(code) {
  const id = rebinding;
  rebinding = null;
  if (code !== 'Escape') {
    bindKey(id, code);
    beep(1100, 0.05, 'triangle', 0.04);
  }
  go('keys', menuFocus);
}
function openMenu(mode, page = 'main') {
  menuMode = mode;
  paused = true;
  keys.clear();
  radioStop();
  menuEl.classList.add('show');
  document.body.classList.add('in-menu');
  vkeys.clear();
  menuEl.classList.toggle('title', mode === 'title');
  document.body.classList.toggle('at-title', mode === 'title');
  go(page);
  needsRender = true;
  if (audio && mode !== 'title') audio.suspend();
}
function closeMenu() {
  if (menuMode === 'title') return;
  menuMode = null;
  paused = false;
  menuEl.classList.remove('show');
  autoQ.warm = 2;
  autoQ.t = autoQ.frames = 0;
  document.body.classList.remove('in-menu');
  if (audio && settings.sound) audio.resume();
}
