// APACHE · A-10 — Posiciones estratégicas y suministros (modo Mando)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ POSICIONES Y SUMINISTROS
// → requirements.md §8.8 Posiciones estratégicas y suministros
// En las misiones aleatorias, los dos bandos se disputan unas posiciones estratégicas entre el frente y la
// base enemiga (las genera layoutMission, missions.js), además de las dos bases. Una posición la toma el
// bando que tiene unidades de tierra dentro de su radio sin ninguna del otro, al cabo de un tiempo; si hay
// de los dos, está en disputa y no cambia. Cada bando tiene suministros: los gana con el tiempo, más por
// cada posición que controla, y los gasta (tú, en reponer unidades destruidas y en defensas para tus
// posiciones; el enemigo, en contraatacar las tuyas y fortificar las suyas). Tomar la base enemiga gana la
// partida; si el enemigo toma la tuya, se pierde.
const POS_ON = CMD && !!MISSION?.random && !!LAYOUT.posts?.length;
const POS_R = 70, // radio de una posición (m)
  POS_BASE_R = 140, // el de tu base
  POS_HQ_R = 90, // el de la base enemiga
  POS_CAP_T = 20, // s para tomar una posición con una unidad (con más, antes: hasta el doble de rápido)
  POS_BASE_CAP_T = 40, // y una base
  POS_TICK = 0.5, // cada cuánto se miran
  SUP_TICK = 10, // cada cuánto llegan los suministros (s)
  SUP_BASE = 4, // lo que llega siempre a cada bando
  SUP_POST = 6, // y por cada posición suya
  SUP_MAX = 600,
  SUP_START = 150,
  SUP_FOE_START = [100, 150, 220], // los del enemigo al empezar, según la dificultad
  POS_DEFS_MAX = 4; // antiaéreos por posición
// lo que puedes construir en una posición tuya (Mayús + 1): la guarnición la pone el relevo, gratis
const POS_BUILD = {
  aa: { cost: 50, name: 'ANTIAÉREO' },
};
// el relevo de cada posición: un carro y un pelotón de 4 que salen solos del parque de blindados (en el
// Pacífico, en la playa) detrás de la unidad tuya que va hacia ella, entran al tomarla y se quedan de
// guarnición; eliminado, sale otro al cabo de RELIEF_DELAY s. Gratis.
const RELIEF = [
  ['tank', 0, 0],
  ['soldier', -8, 12],
  ['soldier', 8, 12],
  ['soldier', -4, 20],
  ['soldier', 4, 20],
];
const RELIEF_DELAY = 45, // s para reponer un relevo eliminado
  RELIEF_BACK = 60, // m por detrás de la unidad a la que sigue
  RELIEF_WAIT = 150; // m de la posición donde espera si no sigue a nadie
const POS_BUILD_IDS = Object.keys(POS_BUILD);
// reponer una unidad destruida o derribada de tu fuerza (command.js)
const CMD_COST = { m1a1: 60, m2: 40, apache: 70, a10: 80, f14: 80 };
// la IA enemiga: un contraataque (una columna) y una fortificación, y cada cuánto como mucho (× la
// cadencia de la dificultad)
const FOE_COLUMN = 90,
  FOE_FORT = 40,
  FOE_COLUMN_CD = 75,
  FOE_FORT_CD = 45;
const POS_COL = { propia: '#7fd8ff', enemiga: '#ff5a4a', neutral: '#e8e2c8' };
const POS_OWNER = { propia: 'PROPIA', enemiga: 'ENEMIGA', neutral: 'NEUTRAL' };
// las que cuentan para tomar una posición: del enemigo, tanques, soldados y antiaéreos (no los camiones)
const POS_FOE_KINDS = new Set(['tanque', 'soldado', 'antiaéreo']);

const supply = { own: SUP_START, foe: SUP_FOE_START[settings.diff] ?? 150 };
// t, supT: esperas del paso y de los suministros; colT, fortT: de la IA enemiga; won, lost: el final;
// sel: la posición elegida en la pestaña POSICIONES
const posAI = { t: 0, supT: 0, colT: 40, fortT: 30, won: false, lost: false, sel: 0 };

// ---- las posiciones ----
const posMats = Object.fromEntries(
  Object.entries(POS_COL).map(([k, c]) => [k, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })]),
);
const posRingMats = Object.fromEntries(
  Object.entries(POS_COL).map(([k, c]) => [
    k,
    new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, depthWrite: false }),
  ]),
);
const posPoleMat = new THREE.MeshStandardMaterial({ color: '#3a3a36', roughness: 0.6, metalness: 0.4 });
// la bandera: mástil, paño del color del dueño (más alto cuanto más la controla) y un aro en el suelo
function posFlag(p) {
  const g = new THREE.Group(),
    y = groundHeightAt(p.x, p.z, 0);
  g.position.set(p.x, y, p.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 10, 6), posPoleMat);
  pole.position.y = 5;
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), posMats[p.owner]);
  flag.position.set(1.75, 8.6, 0);
  g.add(flag);
  const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 1.4, p.r, 64), posRingMats[p.owner]);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.2;
  g.add(ring);
  scene.add(g);
  return { g, flag, ring };
}
function posMake(kind, x, z, owner, site, n) {
  const p = {
    kind,
    n,
    x,
    z,
    owner,
    site,
    prog: owner === 'propia' ? 1 : owner === 'enemiga' ? -1 : 0, // -1 del enemigo … 1 tuya
    r: kind === 'base' ? POS_BASE_R : kind === 'hq' ? POS_HQ_R : POS_R,
    own: 0, // fuerzas dentro ahora (las de cada bando)
    foe: 0,
    warnT: 0,
    // el relevo: reliefT, lo que falta para que salga otro; reliefOut, si hay uno en el campo; reliefIn,
    // si ya está de guarnición
    reliefT: 0,
    reliefOut: false,
    reliefIn: false,
  };
  p.name = kind === 'base' ? 'TU BASE' : kind === 'hq' ? 'BASE ENEMIGA' : `POSICIÓN ${n}`;
  p.short = kind === 'base' ? '⌂' : kind === 'hq' ? '★' : `P${n}`;
  p.mesh = posFlag(p);
  return p;
}
// tu base (no en el portaaviones: el enemigo no llega), las del despliegue y la base enemiga
const posts = [];
if (POS_ON) {
  if (!SC.carrier) posts.push(posMake('base', BASE.x, BASE.z, 'propia', null, 0));
  LAYOUT.posts.forEach((q, i) =>
    posts.push(posMake('post', q.x * MX, q.z, q.enemy ? 'enemiga' : 'neutral', q.site, i + 1)),
  );
  const f = LAYOUT.sites.find(s => s.grp === 'fortress');
  if (f) posts.push(posMake('hq', f.x * MX, f.z, 'enemiga', f.i, 0));
}
const postsOf = owner => posts.filter(p => p.kind === 'post' && p.owner === owner);
const posName = p => (p.kind === 'post' ? tr('POSICIÓN {n}', { n: p.n }) : tr(p.name));
// tus antiaéreos en la posición (basedefense.js) y su relevo vivo (landing.js)
const posDefCount = p => baseDefs.filter(d => d.post === p.n).length;
const reliefOf = p => allies.units.filter(u => u.alive && u.relief === p.n);

// fuerzas de cada bando dentro de la posición: tus blindados de la fuerza en el campo, tu blindado, las
// tropas y guarniciones propias (soldado 0,5) y, del enemigo, tanques, antiaéreos y soldados (0,5)
function posCount(p) {
  let own = 0,
    foe = 0;
  const near = (x, z) => Math.hypot(x - p.x, z - p.z) < p.r;
  for (const u of squad) if (u.ground && u.state === 'out' && near(u.pos.x, u.pos.z)) own++;
  for (const u of allies.units) if (u.alive && near(u.pos.x, u.pos.z)) own += u.type === 'tank' ? 1 : 0.5;
  if (GROUND && !S.dead && !S.away && near(S.pos.x, S.pos.z)) own++;
  for (const t of targets)
    if (t.alive && !t.fighter && POS_FOE_KINDS.has(t.kind) && near(t.group.position.x, t.group.position.z))
      foe += t.kind === 'soldado' ? 0.5 : 1;
  return [own, foe];
}

// cada POS_TICK s: quién la ocupa y cómo avanza la toma; cada SUP_TICK s, los suministros; y la IA enemiga
function positionsStep(dt) {
  if (!POS_ON || missionDone) return;
  if ((posAI.supT += dt) >= SUP_TICK) {
    posAI.supT -= SUP_TICK;
    supply.own = Math.min(SUP_MAX, supply.own + SUP_BASE + SUP_POST * postsOf('propia').length);
    supply.foe = Math.min(SUP_MAX, supply.foe + (SUP_BASE + SUP_POST * postsOf('enemiga').length) / D().rate);
  }
  if ((posAI.t += dt) < POS_TICK) return;
  const k = posAI.t;
  posAI.t = 0;
  for (const p of posts) posTick(p, k);
  for (const p of posts) if (p.kind === 'post') reliefStep(p, k);
  foeStep(k);
}
function posTick(p, k) {
  const [own, foe] = posCount(p),
    before = p.owner,
    capT = p.kind === 'post' ? POS_CAP_T : POS_BASE_CAP_T,
    rate = n => (k / capT) * Math.min(2, 0.6 + 0.4 * n);
  p.own = own;
  p.foe = foe;
  if (own && !foe) p.prog = Math.min(1, p.prog + rate(own));
  else if (foe && !own) p.prog = Math.max(-1, p.prog - rate(foe));
  if (p.prog >= 1) p.owner = 'propia';
  else if (p.prog <= -1) p.owner = 'enemiga';
  else if ((before === 'propia' && p.prog < 0) || (before === 'enemiga' && p.prog > 0)) p.owner = 'neutral';
  if (p.owner !== before) posChanged(p, before);
  // una tuya con enemigos dentro: aviso (uno cada 30 s)
  p.warnT -= k;
  if (p.owner === 'propia' && foe && p.warnT <= 0) {
    p.warnT = 30;
    flashMsg(`${p.name} ATACADA`, C.red, 3);
  }
  // la bandera: su color y, a media asta, lo que falta para tomarla
  p.mesh.flag.material = posMats[p.owner];
  p.mesh.ring.material = posRingMats[p.owner];
  p.mesh.flag.position.y = 3.6 + 5 * Math.abs(p.prog);
}
function posChanged(p, before) {
  if (p.owner === 'propia') {
    if (p.kind === 'hq') {
      posAI.won = true;
      flashMsg('BASE ENEMIGA TOMADA · VICTORIA', C.grn, 4);
    } else flashMsg(`${p.name} TOMADA`, C.grn, 3);
    [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.05), i * 100));
  } else if (p.owner === 'enemiga') {
    if (p.kind === 'base') {
      posAI.lost = true;
      flashMsg('EL ENEMIGO HA TOMADO TU BASE', C.red, 4);
    } else flashMsg(`EL ENEMIGO HA TOMADO LA ${p.name}`, C.red, 3);
    // tus antiaéreos de allí se pierden (las guarniciones ya han caído: si no, no la habría tomado)
    for (const d of baseDefs.filter(d => d.post === p.n && p.kind === 'post')) removeDef(d);
    [392, 330].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'sawtooth', 0.04), i * 140));
  } else if (before === 'propia') flashMsg(`${p.name} PERDIDA`, C.yel, 3);
}

// ---- tus defensas: en una posición tuya, con tus suministros ----
function posBuild(p, id) {
  const b = POS_BUILD[id];
  if (!p || !b) return;
  if (p.kind !== 'post' || p.owner !== 'propia') return cmdSay(tr('SOLO EN UNA POSICIÓN TUYA'));
  if (posDefCount(p) >= POS_DEFS_MAX) return cmdSay(tr('{p}: NO CABEN MÁS DEFENSAS', { p: posName(p) }));
  if (supply.own < b.cost) return cmdSay(tr('FALTAN SUMINISTROS ({n})', { n: b.cost }));
  supply.own -= b.cost;
  posDeploy(p);
  cmdSay(`${posName(p)}: ${tr(b.name)} ${tr('DESPLEGADO')} · −${b.cost}`);
  beep(700, 0.06, 'triangle', 0.04, 950);
  drawCmdWin(true);
}
// un antiaéreo en la posición p (también al restaurar tras un relevo de aeronave, sin cobrar)
function posDeploy(p) {
  const a = Math.random() * Math.PI * 2,
    d = 14 + Math.random() * 14;
  return makePostAA(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, p.n);
}

// ---- el relevo de cada posición ----
// la unidad de tu fuerza que va hacia ella: un blindado en el campo con una orden cuyo destino cae en su aro
function reliefLead(p) {
  return squad.find(
    u => u.ground && u.state === 'out' && u.order?.x != null && Math.hypot(u.order.x - p.x, u.order.z - p.z) < p.r + 20,
  );
}
// el punto d m de (x, z) hacia el parque (por donde viene el relevo), en tierra firme
function reliefPoint(x, z, d) {
  const dx = DEPOT.x - x,
    dz = DEPOT.z - z,
    l = Math.hypot(dx, dz) || 1;
  for (const k of [1, 1.5, 0.5, 2, 0])
    if (!inWater(x + (dx / l) * d * k, z + (dz / l) * d * k, 8))
      return { x: x + (dx / l) * d * k, z: z + (dz / l) * d * k };
  return { x, z };
}
// sale del parque: un carro y un pelotón
function reliefSpawn(p) {
  for (const [type, ox, oz] of RELIEF)
    Object.assign(makeUnit(type, null, ox, oz, DEPOT.x + ox + rv(2), DEPOT.z + oz + rv(2)), {
      relief: p.n,
      dest: { x: DEPOT.x, z: DEPOT.z },
    });
  p.reliefOut = true;
  p.reliefIn = false;
  flashMsg(`RELEVO EN CAMINO A LA ${p.name}`, C.grn, 3);
}
// cada POS_TICK s: sale si hace falta (la posición es tuya o una unidad tuya va hacia ella), sigue a esa
// unidad, entra al tomarla y, eliminado, se repone
function reliefStep(p, k) {
  const team = reliefOf(p),
    lead = p.owner === 'propia' ? null : reliefLead(p),
    want = p.owner === 'propia' || !!lead;
  if (!team.length) {
    if (p.reliefOut) {
      p.reliefOut = p.reliefIn = false;
      p.reliefT = RELIEF_DELAY;
      flashMsg(`RELEVO DE LA ${p.name} ELIMINADO · OTRO EN ${RELIEF_DELAY} s`, C.red, 3);
    }
    if ((p.reliefT = Math.max(0, p.reliefT - k)) <= 0 && want) reliefSpawn(p);
    return;
  }
  if (p.owner === 'propia') {
    // entra y se queda de guarnición
    for (const u of team) if (!u.hold) Object.assign(u, { hold: { x: p.x, z: p.z }, post: p.n, dest: null });
    if (!p.reliefIn) {
      p.reliefIn = true;
      flashMsg(`${p.name}: RELEVO INSTALADO`, C.grn, 3);
    }
    return;
  }
  // de camino: detrás de la unidad que va hacia ella o, sin ninguna, esperando cerca, por su lado
  p.reliefIn = false;
  const dest = lead ? reliefPoint(lead.pos.x, lead.pos.z, RELIEF_BACK) : reliefPoint(p.x, p.z, RELIEF_WAIT);
  for (const u of team) Object.assign(u, { hold: null, post: null, dest });
}

// ---- la IA enemiga: contraataca tus posiciones y fortifica las suyas ----
// (al tomarlas todas, va a por tu base)
function foeStep(k) {
  const hq = posts.find(p => p.kind === 'hq');
  if (!hq || trainPassive()) return;
  posAI.colT -= k;
  posAI.fortT -= k;
  const dHq = p => Math.hypot(p.x - hq.x, p.z - hq.z);
  if (posAI.colT <= 0) {
    posAI.colT = 10;
    if (supply.foe >= FOE_COLUMN) {
      const open = posts.filter(p => p.kind === 'post' && p.owner !== 'enemiga').sort((a, b) => dHq(a) - dHq(b));
      const tgt = open[0] ?? posts.find(p => p.kind === 'base');
      if (tgt) {
        supply.foe -= FOE_COLUMN;
        posAI.colT = FOE_COLUMN_CD * D().rate;
        foeColumn(hq, tgt);
        flashMsg(
          tgt.kind === 'base' ? 'EL ENEMIGO ATACA TU BASE' : `EL ENEMIGO CONTRAATACA LA ${tgt.name}`,
          C.red,
          3.5,
        );
      }
    }
  }
  if (posAI.fortT <= 0) {
    posAI.fortT = 10;
    // (guarda para el contraataque si alguna tuya está por recuperar)
    const reserve = posts.some(p => p.kind === 'post' && p.owner !== 'enemiga') ? FOE_COLUMN : 0;
    if (supply.foe >= FOE_FORT + reserve) {
      const weak = postsOf('enemiga')
        .filter(p => p.foe < 2.5)
        .sort((a, b) => a.foe - b.foe)[0];
      if (weak) {
        supply.foe -= FOE_FORT;
        posAI.fortT = FOE_FORT_CD * D().rate;
        const make = weak.foe < 1 ? 'tank' : Math.random() < 0.5 ? 'aa' : 'squad';
        spawnSpec({
          make,
          n: 4,
          x: (weak.x + rv(18)) * MX,
          z: weak.z + rv(18),
          rot: Math.PI,
          grp: 'post',
          site: weak.site,
        });
        if (Math.hypot(weak.x - S.pos.x, weak.z - S.pos.z) < 1500)
          flashMsg(`EL ENEMIGO FORTIFICA LA ${weak.name}`, C.yel, 2.5);
      }
    }
  }
}
// una columna desde la base enemiga hasta la posición: tanques (1 + nivel) y un camión con un pelotón,
// que se quedan allí (events.js: spawnSpec, moverStep y unload)
function foeColumn(hq, p) {
  const dx = p.x - hq.x,
    dz = p.z - hq.z,
    d = Math.hypot(dx, dz) || 1,
    fx = hq.x + (dx / d) * 60,
    fz = hq.z + (dz / d) * 60,
    n = 1 + settings.diff,
    site = nextSite++; // un complejo nuevo (events.js), como los refuerzos
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 16;
    spawnSpec({
      make: 'tank',
      x: (fx + o) * MX,
      z: fz,
      rot: 0,
      goal: { x: p.x + o * 0.7 + rv(6), z: p.z + rv(10) },
      grp: 'contra',
      site,
    });
  }
  spawnSpec({
    make: 'truck',
    x: fx * MX,
    z: fz - 20,
    rot: 0,
    goal: { x: p.x + rv(10), z: p.z + rv(10) },
    unload: true,
    grp: 'contra',
    site,
  });
}

// ---- en la vista de mando: la pestaña POSICIONES ----
// cada fila, una posición (tu base y la enemiga incluidas): su dueño, la barra de control (azul: tuya), lo
// que hay dentro, su relevo y tus antiaéreos; con la elegida, DEFENDER (Intro: lo elegido va a defenderla,
// ZONA con su radio) y ANTIAÉREO (Mayús + 1)
const posSel = () => posts[posAI.sel] ?? posts[0];
function posNext(dir) {
  if (!posts.length) return;
  posAI.sel = (posAI.sel + dir + posts.length) % posts.length;
  const p = posSel();
  cmdCam.tx = p.x;
  cmdCam.tz = p.z;
  beep(800, 0.03, 'square', 0.02);
  drawCmdWin(true);
}
function posDefend() {
  const p = posSel();
  if (p) cmdZone(p.x, p.z, p.r);
}
// en táctil o en pantalla pequeña (móvil), la versión compacta: una línea por posición y los botones solo
// para la elegida, en una fila arriba
const posCompact = () =>
  document.body.classList.contains('touch') ||
  matchMedia('(max-width: 760px), (max-height: 420px), (orientation: portrait)').matches;
// lo que pasa en ella (EN DISPUTA, TOMANDO, EL ENEMIGO LA TOMA) y tus defensas (por tipo)
function posStateTxt(p) {
  return p.own && p.foe
    ? tr('EN DISPUTA')
    : p.own && p.owner !== 'propia'
      ? tr('TOMANDO')
      : p.foe && p.owner !== 'enemiga'
        ? tr('EL ENEMIGO LA TOMA')
        : '';
}
function posDefsTxt(p) {
  const n = posDefCount(p);
  return n ? [`${tr('ANTIAÉREO')} ×${n}`] : [];
}
// el relevo: EN POSICIÓN (con cuántos quedan), EN CAMINO o SALE EN 0:32 (solo en las posiciones; corto:
// para la versión compacta)
function reliefTxt(p, short = false) {
  if (p.kind !== 'post') return '';
  const n = reliefOf(p).length;
  if (n)
    return short
      ? `${p.reliefIn ? '⚑' : '→'}${n}`
      : `${tr('RELEVO')}: ${tr(p.reliefIn ? 'EN POSICIÓN' : 'EN CAMINO')} · ${n}`;
  if (p.reliefT > 0)
    return short ? `⚑${fmtTime(p.reliefT)}` : `${tr('RELEVO')}: ${tr('SALE EN')} ${fmtTime(p.reliefT)}`;
  return '';
}
// DEFENDER (con las elegidas) y, en una tuya, lo que se puede construir
function posBtnsHtml(p, i, keys) {
  const nSel = cmdSelected().length,
    build =
      p.kind === 'post' && p.owner === 'propia'
        ? POS_BUILD_IDS.map(
            (id, j) =>
              `<button data-pbuild="${id}" data-pn="${i}"${supply.own < POS_BUILD[id].cost ? ' disabled' : ''}>${tr(POS_BUILD[id].name)} · ${POS_BUILD[id].cost}${keys ? cmdKeysHtml([[`Mayús ${j + 1}`, '']]) : ''}</button>`,
          ).join('')
        : '';
  return `<button data-pdef="${i}"${nSel ? '' : ' disabled'}>${tr('DEFENDER')}${nSel ? ` · ${nSel}` : ''}${keys ? cmdKeysHtml([['Intro', '']]) : ''}</button>${build}`;
}
function tacPostsCompactHtml() {
  const sel = posSel(),
    si = posts.indexOf(sel),
    nPost = posts.filter(p => p.kind === 'post').length;
  return `<p class="tac-sup">${tr('SUMINISTROS')} <b>${Math.floor(supply.own)}</b> · +${SUP_BASE + SUP_POST * postsOf('propia').length} · ${postsOf('propia').length}/${nPost}</p>
    <div class="tac-pact" data-post="${si}"><b style="color:${POS_COL[sel.owner]}">${sel.short}</b>${posBtnsHtml(sel, si, false)}</div>${posts
      .map((p, i) => {
        const st = posStateTxt(p),
          nd = posDefCount(p),
          rl = reliefTxt(p, true);
        return `<div class="tac-pline${i === si ? ' sel' : ''}" data-post="${i}"><b style="color:${POS_COL[p.owner]}">${p.short}</b><span class="pbar"><i style="width:${Math.round(((p.prog + 1) / 2) * 100)}%"></i></span><span>${st || tr(POS_OWNER[p.owner])}</span><em>${p.own}·${p.foe}${rl ? ` ${rl}` : ''}${nd ? ` ◆${nd}` : ''}</em></div>`;
      })
      .join('')}`;
}
function tacPostsHtml() {
  if (!posts.length) return `<p class="tac-none">${tr('SIN POSICIONES EN ESTA MISIÓN')}</p>`;
  if (posCompact()) return tacPostsCompactHtml();
  return `<p class="tac-sup">${tr('SUMINISTROS')} <b>${Math.floor(supply.own)}</b> · +${SUP_BASE + SUP_POST * postsOf('propia').length} / ${SUP_TICK} s · ${tr('POSICIONES')} ${postsOf('propia').length}/${posts.filter(p => p.kind === 'post').length}</p>${posts
    .map((p, i) => {
      const on = i === posAI.sel,
        defs = posDefsTxt(p),
        state = posStateTxt(p),
        rl = reliefTxt(p);
      return `<div class="tac-site tac-post${on ? ' sel' : ''}" data-post="${i}">
        <div><span><b style="color:${POS_COL[p.owner]}">${p.short} ${posName(p)}</b><i>${tr(POS_OWNER[p.owner])}${state ? ' · ' + state : ''}</i></span>
        <span class="pbar"><i style="width:${Math.round(((p.prog + 1) / 2) * 100)}%"></i></span>
        <span>${tr('DENTRO')}: ${tr('PROPIAS')} ${p.own} · ${tr('ENEMIGAS')} ${p.foe}${defs.length ? ' · ' + defs.join(', ') : ''}</span>${rl ? `<span>${rl}</span>` : ''}</div>
        <div class="tac-pbtn">${posBtnsHtml(p, i, on)}</div></div>`;
    })
    .join('')}`;
}
cwSide.addEventListener('click', e => {
  const row = e.target.closest('[data-post]'),
    b = e.target.closest('[data-pbuild]'),
    df = e.target.closest('[data-pdef]');
  if (!row) return;
  posAI.sel = +row.dataset.post;
  const p = posSel();
  if (b && !b.disabled) return posBuild(p, b.dataset.pbuild);
  if (df && !df.disabled) return posDefend();
  cmdCam.tx = p.x;
  cmdCam.tz = p.z;
  drawCmdWin(true);
});
// sus teclas, con la pestaña abierta (command.js, cmdKey): N / Mayús N, Intro y Mayús + 1
function posKey(code, shift, enter) {
  const d = /^(Digit|Numpad)([1-9])$/.exec(code)?.[2];
  if (code === 'KeyN') posNext(shift ? -1 : 1);
  else if (enter && cmdSelected().length) posDefend();
  else if (shift && POS_BUILD_IDS[d - 1]) posBuild(posSel(), POS_BUILD_IDS[d - 1]);
  else return false;
  return true;
}

// ---- en el campo (vista de mando y tu mapa): el aro de cada posición, su nombre y su estado ----
function drawPosts(g) {
  if (!POS_ON) return;
  g.save();
  g.font = 'bold 11px ui-monospace, monospace';
  g.textAlign = 'center';
  for (const p of posts) {
    const y = groundHeightAt(p.x, p.z, 0) + 0.5,
      pts = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2,
        q = cwScreen(p.x + Math.cos(a) * p.r, y, p.z + Math.sin(a) * p.r);
      if (q) pts.push(q);
    }
    if (pts.length < 8) continue;
    g.beginPath();
    pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.fillStyle = POS_COL[p.owner] + '22';
    g.fill();
    g.strokeStyle = POS_COL[p.owner];
    g.lineWidth = p === posSel() && cmdOpen && cw.panel === 'posiciones' ? 3 : 1.6;
    g.stroke();
    const c = cwScreen(p.x, y + 12, p.z);
    if (!c) continue;
    const contested = p.own && p.foe,
      taking = Math.abs(p.prog) < 1;
    cwLabel(g, `${p.short} ${posName(p)}`, c.x, c.y - 14, POS_COL[p.owner]);
    // la barra de control: azul lo tuyo, rojo lo del enemigo
    if (taking || contested) {
      const w = 54,
        f = (p.prog + 1) / 2;
      g.fillStyle = 'rgba(0,0,0,.7)';
      g.fillRect(c.x - w / 2 - 1, c.y - 7, w + 2, 6);
      g.fillStyle = POS_COL.enemiga;
      g.fillRect(c.x - w / 2, c.y - 6, w, 4);
      g.fillStyle = POS_COL.propia;
      g.fillRect(c.x - w / 2, c.y - 6, w * f, 4);
      if (contested) cwLabel(g, tr('EN DISPUTA'), c.x, c.y + 10, C.yel);
    }
  }
  g.restore();
}
// en el minimapa (hud.js): un cuadrado del color de su dueño (las bases, más grandes)
function drawPostsMini(ctx, toMM) {
  if (!POS_ON) return;
  for (const p of posts) {
    const [x, y] = toMM(p.x, p.z),
      s = p.kind === 'post' ? 3 : 4.5;
    ctx.fillStyle = POS_COL[p.owner];
    ctx.strokeStyle = 'rgba(0,0,0,.8)';
    ctx.lineWidth = 1;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
    ctx.strokeRect(x - s, y - s, s * 2, s * 2);
  }
}

// ---- relevo de aeronave (objectives.js): el estado de cada posición, los suministros y la IA ----
function postsState() {
  if (!POS_ON) return null;
  return {
    supply: { ...supply },
    ai: { colT: posAI.colT, fortT: posAI.fortT, supT: posAI.supT },
    list: posts.map(p => ({
      prog: p.prog,
      owner: p.owner,
      aa: posDefCount(p),
      reliefT: p.reliefT,
      reliefOut: p.reliefOut,
      reliefIn: p.reliefIn,
    })),
  };
}
function postsRestore(st) {
  if (!POS_ON || !st) return;
  Object.assign(supply, st.supply);
  Object.assign(posAI, st.ai);
  st.list.forEach((q, i) => {
    const p = posts[i];
    if (!p) return;
    Object.assign(p, {
      prog: q.prog,
      owner: q.owner,
      reliefT: q.reliefT ?? 0,
      reliefOut: !!q.reliefOut,
      reliefIn: !!q.reliefIn,
    });
    p.mesh.flag.material = posMats[p.owner];
    p.mesh.ring.material = posRingMats[p.owner];
    for (let k = 0; k < q.aa; k++) posDeploy(p);
  });
}
