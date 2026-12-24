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
  POS_DEFS_MAX = 4; // defensas por posición
// lo que puedes construir en una posición tuya (Mayús + 1, 2, 3)
const POS_BUILD = {
  aa: { cost: 50, name: 'ANTIAÉREO' },
  peloton: { cost: 30, name: 'PELOTÓN' },
  carro: { cost: 70, name: 'CARRO' },
};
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
// tus defensas en la posición: los antiaéreos (basedefense.js) y las guarniciones (landing.js)
const posDefs = p => [
  ...baseDefs.filter(d => d.post === p.n).map(() => 'aa'),
  ...allies.units.filter(u => u.alive && u.post === p.n).map(u => u.postKind),
];
const posDefCount = p => {
  const ds = posDefs(p);
  return (
    ds.filter(k => k === 'aa').length +
    ds.filter(k => k === 'carro').length +
    ds.filter(k => k === 'peloton').length / 4
  );
};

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
  posDeploy(p, id);
  cmdSay(`${posName(p)}: ${tr(b.name)} ${tr('DESPLEGADO')} · −${b.cost}`);
  beep(700, 0.06, 'triangle', 0.04, 950);
  drawCmdWin(true);
}
// la defensa id en la posición p (también al restaurar tras un relevo, sin cobrar)
function posDeploy(p, id) {
  const a = Math.random() * Math.PI * 2,
    d = 14 + Math.random() * 14,
    x = p.x + Math.cos(a) * d,
    z = p.z + Math.sin(a) * d;
  if (id === 'aa') return makePostAA(x, z, p.n);
  const unit = (type, ox, oz) =>
    Object.assign(makeUnit(type, null, ox, oz, p.x + ox, p.z + oz), {
      hold: { x: p.x, z: p.z },
      post: p.n,
      postKind: id,
    });
  if (id === 'carro') return unit('tank', Math.cos(a) * 18, Math.sin(a) * 18);
  for (let i = 0; i < 4; i++) unit('soldier', Math.cos(a) * 12 + (i % 2) * 4 - 2, Math.sin(a) * 12 + (i >> 1) * 4 - 2);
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
// que hay dentro y tus defensas; con la elegida, DEFENDER (Intro: lo elegido va a defenderla, ZONA con su
// radio) y CONSTRUIR (Mayús + 1, 2, 3)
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
  const ds = posDefs(p),
    cnt = k => ds.filter(x => x === k).length;
  return [
    cnt('aa') && `${tr('ANTIAÉREO')} ×${cnt('aa')}`,
    cnt('peloton') && `${tr('PELOTÓN')} ×${cnt('peloton') / 4}`,
    cnt('carro') && `${tr('CARRO')} ×${cnt('carro')}`,
  ].filter(Boolean);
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
          nd = posDefs(p).length;
        return `<div class="tac-pline${i === si ? ' sel' : ''}" data-post="${i}"><b style="color:${POS_COL[p.owner]}">${p.short}</b><span class="pbar"><i style="width:${Math.round(((p.prog + 1) / 2) * 100)}%"></i></span><span>${st || tr(POS_OWNER[p.owner])}</span><em>${p.own}·${p.foe}${nd ? ` ◆${posDefCount(p)}` : ''}</em></div>`;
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
        state = posStateTxt(p);
      return `<div class="tac-site tac-post${on ? ' sel' : ''}" data-post="${i}">
        <div><span><b style="color:${POS_COL[p.owner]}">${p.short} ${posName(p)}</b><i>${tr(POS_OWNER[p.owner])}${state ? ' · ' + state : ''}</i></span>
        <span class="pbar"><i style="width:${Math.round(((p.prog + 1) / 2) * 100)}%"></i></span>
        <span>${tr('DENTRO')}: ${tr('PROPIAS')} ${p.own} · ${tr('ENEMIGAS')} ${p.foe}${defs.length ? ' · ' + defs.join(', ') : ''}</span></div>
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
// sus teclas, con la pestaña abierta (command.js, cmdKey): N / Mayús N, Intro y Mayús + 1–3
function posKey(code, shift, enter) {
  const d = /^(Digit|Numpad)([1-3])$/.exec(code)?.[2];
  if (code === 'KeyN') posNext(shift ? -1 : 1);
  else if (enter && cmdSelected().length) posDefend();
  else if (shift && d) posBuild(posSel(), POS_BUILD_IDS[+d - 1]);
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
    list: posts.map(p => ({ prog: p.prog, owner: p.owner, aa: baseDefs.filter(d => d.post === p.n).length })),
  };
}
function postsRestore(st) {
  if (!POS_ON || !st) return;
  Object.assign(supply, st.supply);
  Object.assign(posAI, st.ai);
  st.list.forEach((q, i) => {
    const p = posts[i];
    if (!p) return;
    Object.assign(p, { prog: q.prog, owner: q.owner });
    p.mesh.flag.material = posMats[p.owner];
    p.mesh.ring.material = posRingMats[p.owner];
    for (let k = 0; k < q.aa; k++) posDeploy(p, 'aa');
  });
}
