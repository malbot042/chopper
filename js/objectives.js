// APACHE · A-10 — Objetivos de la misión (tecla O), preferente, cambio de aeronave
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ OBJETIVOS DE LA MISIÓN (tecla O)
// → requirements.md §13.4 Otros elementos · §9.2 Las tres fases (todas las misiones)
const OBJ_ICON = {
  sam: '<rect x="1" y="10" width="21" height="3.5" rx="1"/><circle cx="5" cy="14.4" r="1.6"/><circle cx="11" cy="14.4" r="1.6"/><circle cx="18" cy="14.4" r="1.6"/><rect x="18" y="6" width="6" height="5" rx="1"/><path d="M3 9.5 L19 2 L20 3.8 L4.2 11Z"/><path d="M19 2 l4.6 -1.6 l-2.2 3.8z"/>',
  helicóptero:
    '<rect x="1" y="1" width="24" height="1.6" rx=".8"/><rect x="12" y="2.4" width="1.8" height="2.8"/><path d="M8 5 H18 Q23 5 23 9 Q23 12 18 12 H10 Q7 12 7 9Z"/><rect x="1" y="7.2" width="7" height="1.8"/><rect x="0.5" y="4.5" width="1.8" height="6"/><rect x="11" y="12" width="1.4" height="2.6"/><rect x="17" y="12" width="1.4" height="2.6"/><rect x="9" y="14.2" width="11" height="1.4"/>',
  tanque:
    '<rect x="1" y="10" width="24" height="5" rx="2"/><rect x="3" y="6" width="20" height="5"/><rect x="7" y="2" width="9" height="5" rx="1"/><rect x="15" y="3" width="11" height="2"/>',
  camión:
    '<rect x="1" y="2" width="15" height="9"/><rect x="17" y="5" width="7" height="6" rx="1"/><circle cx="5" cy="13" r="2.5"/><circle cx="12" cy="13" r="2.5"/><circle cx="21" cy="13" r="2.5"/>',
  antiaéreo:
    '<rect x="1" y="11" width="21" height="4.5" rx="2"/><rect x="4" y="7" width="13" height="5"/><path d="M13 8 L24 1.5 L25.2 3 L14 9.6Z M13 10 L24.5 5 L25.4 6.6 L14 11.6Z"/><rect x="7" y="3" width="1.4" height="4.5"/><rect x="4.5" y="2" width="6.5" height="1.6"/>',
  soldado:
    '<circle cx="11" cy="2.6" r="2.3"/><rect x="8.6" y="5.4" width="5" height="6" rx="1"/><rect x="8.8" y="11" width="1.9" height="5"/><rect x="11.5" y="11" width="1.9" height="5"/><rect x="12" y="6.8" width="11" height="1.5"/>',
  edificio:
    '<rect x="2" y="6" width="20" height="10"/><rect x="1" y="4.5" width="22" height="2"/><rect x="18" y="0" width="1.2" height="5"/><path d="M19.2 0 h5 v2.6 h-5z"/>',
  refinería:
    '<rect x="1" y="7" width="8" height="9" rx="1.5"/><rect x="10" y="9" width="7" height="7" rx="1.5"/><rect x="19" y="1" width="3.5" height="15"/><rect x="17.5" y="5" width="6.5" height="1"/><rect x="17.5" y="10" width="6.5" height="1"/>',
  radar:
    '<path d="M4 1 A9 7 0 0 0 22 1 Z"/><rect x="12" y="7" width="2" height="5"/><path d="M8 16 L12 11.5 L14 11.5 L18 16Z"/>',
  lz: '<circle cx="13" cy="8" r="7.2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="9" y="4" width="1.8" height="8"/><rect x="15.2" y="4" width="1.8" height="8"/><rect x="10" y="7.1" width="6" height="1.8"/>',
  lancha:
    '<path d="M1 9 H25 L22.5 14.5 H4Z"/><rect x="17" y="3.5" width="5" height="5.5"/><path d="M1 9 L3.5 3 H5.5 L3.5 9Z"/>',
  rehén:
    '<circle cx="13" cy="4.3" r="2.3"/><rect x="10.6" y="6.8" width="4.8" height="5.2" rx="1"/><rect x="10.8" y="11.6" width="1.8" height="4.4"/><rect x="13.4" y="11.6" width="1.8" height="4.4"/><path d="M10.8 7.6 L7 1.2 L8.3 0.5 L12 6.6Z M15.2 7.6 L19 1.2 L17.7 0.5 L14 6.6Z"/>',
};
// caza visto desde arriba (morro a la derecha), el mismo para los tres Sukhoi
OBJ_ICON['su-27'] =
  OBJ_ICON['su-30'] =
  OBJ_ICON['su-35'] =
    '<path d="M1 8 L6 6.4 H19 L25 8 L19 9.6 H6Z"/><path d="M8.5 6.4 L13.5 1 H15.5 L13 6.4Z M8.5 9.6 L13.5 15 H15.5 L13 9.6Z"/><path d="M2 7.2 L1 3.5 H3 L5.5 6.6Z M2 8.8 L1 12.5 H3 L5.5 9.4Z"/>';
function objectiveStatus(o) {
  if (o.free) return { list: [], total: kills, count: kills, done: false }; // vuelo libre: no se acaba
  if (o.landing) {
    // desembarco (landing.js): lanchas que han llegado a la playa y bajado a sus tropas
    const n = Math.min(BOATS_PER_WAVE, allies.unloaded);
    const sites = Array.from({ length: BOATS_PER_WAVE }, (_, i) => ({ clear: i < n }));
    return { list: [], sites, total: BOATS_PER_WAVE, count: n, done: n >= BOATS_PER_WAVE };
  }
  if (o.capture) {
    const c = allies.captured ? 1 : 0;
    return { list: [], sites: [{ clear: !!c }], total: hqTarget() ? 1 : 0, count: c, done: !!c };
  }
  // grps: solo las unidades de esos grupos (las defensas de la playa)
  const list = targets.filter(t => o.kinds.includes(t.kind) && (!o.grps || o.grps.includes(t.grp)));
  if (o.air) {
    // combate aéreo: los cazas llegan por oleadas; cuenta el total de todas (fighters.js)
    const dead = airDown,
      total = airTotal();
    return { list, total, count: dead, done: total > 0 && dead >= total };
  }
  if (o.lz) {
    // una por grupo de rehenes: despejada si ya no queda nadie esperando o no hay enemigos armados cerca
    const sites = [...new Set(list.map(t => t.site))].map(site => {
      const wait = list.filter(t => t.site === site && t.alive && (t.state === 'waiting' || t.state === 'running'));
      const x = wait.reduce((a, t) => a + t.group.position.x, 0) / (wait.length || 1),
        z = wait.reduce((a, t) => a + t.group.position.z, 0) / (wait.length || 1);
      return { site, clear: !wait.length || !hostileNear(x, z) };
    });
    const ok = sites.filter(s => s.clear).length;
    return { list: [], sites, total: sites.length, count: ok, done: sites.length > 0 && ok === sites.length };
  }
  if (o.rescue) {
    const ok = list.filter(t => t.state === 'rescued').length,
      open = list.filter(t => ['waiting', 'running', 'aboard'].includes(t.state)).length;
    return { list, total: list.length, count: ok, done: list.length > 0 && open === 0 && ok > 0 };
  }
  const dead = list.filter(t => !t.alive).length;
  return { list, total: list.length, count: dead, done: list.length > 0 && dead === list.length };
}
// ---- Misiones coordinadas por fases ----
// → requirements.md §9.2 Las tres fases (todas las misiones)
// fase en curso (índice 0…): la primera con objetivos sin cumplir; phases.length si están todas
function phaseNow(m = MISSION) {
  if (!m?.phases) return -1;
  for (let i = 0; i < m.phases.length; i++)
    if (
      m.objectives
        .filter(o => o.phase === i + 1)
        .some(o => {
          const st = objectiveStatus(o);
          return st.total && !st.done;
        })
    )
      return i;
  return m.phases.length;
}
// la fase más avanzada alcanzada (no retrocede si, por ejemplo, un helicóptero vuelve a la zona)
let phaseReached = MISSION?.phases ? phaseNow() : -1;
const phaseOf = () => MISSION?.phases?.[Math.min(phaseReached, MISSION.phases.length - 1)];
// aeronave recomendada para la fase actual (null: cualquiera); es una recomendación, no obligatoria
const phaseAircraft = () => (phaseReached < MISSION.phases.length ? phaseOf().aircraft : null);
function phaseMsg() {
  const p = phaseOf(),
    n = Math.min(phaseReached, MISSION.phases.length - 1) + 1;
  return `FASE ${n} · ${p.order}${p.aircraft && p.aircraft !== AIRCRAFT ? ` · RECOMENDADO EL ${AC_SHORT[p.aircraft]}` : ''}`;
}
// en la base, si la fase recomienda la otra aeronave, lo sugiere (el relevo es opcional)
function relayMsg() {
  if (!MISSION?.phases || missionDone || !atBase || !canSwap()) return '';
  const a = phaseAircraft();
  if (!a || a === AIRCRAFT) return '';
  return `FASE ${phaseReached + 1} · RECOMENDADO EL ${AC_SHORT[a]} · ${keyLabel('swap')} CAMBIA`;
}

// misión conjunta (support.js): en la ficha, quién apoya a quién; en partida, qué hace tu apoyo
function jointHtml(m, live) {
  if (!m.joint || (live && !supportsNow().length)) return '';
  const txt = live
    ? supportsNow()
        .map(u => `${tr('APOYO')} ${AC_SHORT[u.type]}: ${supportStatus(u)}`)
        .join('<br>')
    : tr(
        '<b>Misión conjunta:</b> si vuelas el Apache te apoya un A-10 (blindados y defensas); si vuelas el A-10, un Apache (helicópteros e infantería). Si aparecen cazas o helicópteros enemigos, sale además un F-14. En difícil, las tres están siempre en el aire.',
      );
  return `<p class="bdesc">${txt}</p>`;
}
// ficha de misión (menú) y ventana del mapa en partida (tecla O, mapwin.js): la misma vista, el mapa y
// la ficha (texto y objetivos). live = en partida, con el estado real
function briefHtml(m, a, live) {
  return `<div class="brief"><div class="btext">${briefText(m, a, live)}</div><canvas class="mmap" width="640" height="640"></canvas></div>`;
}
function briefText(m, a, live) {
  const sc = SCENARIOS[m.scenario],
    objs = objectivesOf(m, a);
  const row = o => {
    let st;
    if (live) st = objectiveStatus(o);
    else {
      const es = briefLayout(m).entries.filter(e => o.kinds.includes(e.kind) && (!o.grps || o.grps.includes(e.grp)));
      // los cazas no están en el despliegue: llegan por oleadas (fighters.js)
      const n = o.air
        ? airTotal(m)
        : o.landing
          ? BOATS_PER_WAVE
          : o.capture
            ? 1
            : o.lz
              ? new Set(es.map(e => e.site)).size
              : es.reduce((a, e) => a + e.n, 0);
      st = { total: n, count: 0, list: [], done: false };
    }
    if (!st.total) return '';
    // una marca por unidad (rehenes según su estado) o, en la zona de recogida, por grupo de rehenes
    const pips = st.sites
      ? st.sites.map(x => `<i class="${x.clear ? 'ok' : ''}"></i>`).join('')
      : st.list
          .map(
            t =>
              `<i class="${o.rescue ? { waiting: 'host', running: 'host', aboard: 'aboard', rescued: 'ok', lost: 'dead' }[t.state] : t.alive ? '' : 'dead'}"></i>`,
          )
          .join('');
    return `<div class="obj ${st.done ? 'done' : ''} ${o.primary ? '' : 'sec'}"><svg viewBox="0 0 26 16">${OBJ_ICON[o.icon ?? o.kinds[0]]}</svg>
    <span>${tr(o.label)}</span><b>${st.done ? '✓' : live ? `${st.count}/${st.total}` : `×${st.total}`}</b>${live ? `<div class="icons">${pips}</div>` : ''}</div>`;
  };
  // misión coordinada: los principales, agrupados por fases (la actual resaltada, las cumplidas en verde)
  const cur = live ? phaseNow(m) : 0;
  const primaries = m.phases
    ? m.phases
        .map((p, i) => {
          const cls = live && i < cur ? 'ok' : live && i === cur ? 'cur' : '';
          const who = p.aircraft
            ? tr('{a} RECOMENDADO', { a: AIRCRAFT_INFO[p.aircraft].short })
            : tr('CUALQUIER AERONAVE');
          return `<div class="objhead ${cls}">${tr('FASE {n}', { n: i + 1 })} · ${who} · ${tr(p.name).toUpperCase()}${cls === 'ok' ? ' ✓' : ''}</div>${objs
            .filter(o => o.phase === i + 1)
            .map(row)
            .join('')}`;
        })
        .join('')
    : `<div class="objhead">${tr('PRINCIPALES')}</div>${objs
        .filter(o => o.primary)
        .map(row)
        .join('')}`;
  // en partida, la aeronave que vuela; en la ficha, las que pueden despegar
  const ac = live
    ? AIRCRAFT_INFO[a].name
    : aircraftOf(m)
        .map(x => AIRCRAFT_INFO[x].short)
        .join(' / ');
  const who = m.phases ? `${tr('COORDINADA · ')}${ac}` : ac;
  return `<div class="mname">${tr(m.name)}</div><div class="mdesc">${tr(sc.name)} · ${who}${live ? ` · ${fmtTime(missionTime)}` : ''}</div>
  <p class="bdesc">${tr(m.desc)}</p>
  ${jointHtml(m, live)}
  ${primaries}
  <div class="objhead">${tr('SECUNDARIOS')}</div>${objs
    .filter(o => !o.primary)
    .map(row)
    .join('')}
  <div class="legend"><i style="background:#ff5a4a"></i>${tr('principal')} <i style="background:#ffb84a"></i>${tr('secundario')} ${objectivesOf(m).some(o => o.rescue) ? `<i style="background:#6fe3ff"></i>${tr('rehenes')} <i style="background:#e8f4ff"></i>UH-60 ` : ''}<i style="background:#8fe07a"></i>${tr(objectivesOf(m).some(o => o.landing) ? 'propios' : 'base')}</div>`;
}
// despliegue que enseña la ficha del menú: el de la semilla con la que se despegará
let briefSeed = 1,
  briefPref = null; // objetivo preferente elegido en la ficha, antes de despegar
const briefCache = { key: '', layout: null };
function briefLayout(m) {
  const key = m.id + ':' + briefSeed;
  if (briefCache.key !== key) Object.assign(briefCache, { key, layout: layoutMission(m, briefSeed) });
  return briefCache.layout;
}
// Mapa de la misión (ficha del menú y tecla O): todo el frente, con cada grupo enemigo rotulado con su
// icono, su nombre y cuántas unidades quedan. live = en partida, con las posiciones y el estado reales.
// mini = el minimapa de la vista de mando y de la ventana del mapa (command.js): sin cuadrícula ni rótulos
// (en tan poco sitio se pisaban), cada grupo con sus puntos y un aro, y las unidades propias las pone quien
// lo llama
function drawMissionMap(cv, m, a, live, mini = false) {
  const sc = SCENARIOS[m.scenario],
    mx = sc.mx,
    g = cv.getContext('2d'),
    k = cv.width / (2 * HALF); // el frente
  const px = x => (x + HALF) * k,
    pz = z => (z + HALF) * k;
  g.fillStyle = sc.mm;
  g.fillRect(0, 0, cv.width, cv.height);
  if (sc.island) drawIsland(g, px, pz, sc);
  g.strokeStyle = 'rgba(255,255,255,.07)';
  g.lineWidth = 1;
  for (let v = -HALF; v <= (mini ? -HALF - 1 : HALF); v += 200) {
    g.beginPath();
    g.moveTo(0, pz(v));
    g.lineTo(cv.width, pz(v));
    g.stroke();
    g.beginPath();
    g.moveTo(px(v), 0);
    g.lineTo(px(v), cv.height);
    g.stroke();
  }
  if (sc.river) {
    g.strokeStyle = '#4f8a96';
    g.lineWidth = Math.max(3, 26 * k);
    g.beginPath();
    for (let x = -HALF; x <= HALF; x += 8) g[x > -HALF ? 'lineTo' : 'moveTo'](px(x), pz(riverZ(x)));
    g.stroke();
  }
  g.fillStyle = '#d6e6ee';
  for (const [x, z, rx, rz] of sc.lakes ?? []) {
    g.beginPath();
    g.ellipse(px(x), pz(z), rx * k, rz * k, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,.22)';
  for (const t of TOWNS) g.fillRect(px(t.x * mx - t.hw), pz(t.z - t.hd), t.hw * 2 * k, t.hd * 2 * k); // pueblos
  const bx = BASE0.x * mx,
    bz = BASE0.z;
  g.fillStyle = '#4a4844';
  if (sc.carrier) {
    // carretera de la isla y el portaaviones (la base) con sus escoltas
    const z0 = ISLAND.z - ISLAND.rz + 30;
    g.fillRect(px(bx) - 1.5, pz(z0), 3, pz(coastZ(bx) - 40) - pz(z0));
    g.fillStyle = '#9aa3aa';
    for (const e of [{ x: CARRIER.x, z: CARRIER.z, len: CARRIER.len, beam: CARRIER.beam }, ...ESCORTS])
      g.fillRect(px(e.x - e.beam / 2), pz(e.z - e.len / 2), e.beam * k, e.len * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(CARRIER.x - CARRIER.beam / 2), pz(CARRIER.z - CARRIER.len / 2), CARRIER.beam * k, CARRIER.len * k);
  } else {
    g.fillRect(px(bx) - 1.5, 0, 3, pz(bz - 40));
    if (live ? PLANE : aircraftOf(m).some(x => x !== 'apache')) {
      g.fillStyle = '#2f2e2b';
      g.fillRect(px(bx + mx * 100) - 2, pz(bz - 10 - RW.len / 2), 4, RW.len * k);
    }
    g.fillStyle = '#9a978c';
    g.fillRect(px(bx - 46), pz(bz - 40), 92 * k, 80 * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(bx - 46), pz(bz - 40), 92 * k, 80 * k);
  }
  g.font = `bold ${mini ? 10 : 13}px ui-monospace, monospace`;
  g.textAlign = 'center';
  g.lineJoin = 'round';
  const label = (txt, x, y, col) => {
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(0,0,0,.85)';
    g.strokeText(txt, x, y);
    g.fillStyle = col;
    g.fillText(txt, x, y);
  };
  if (sc.carrier) label(tr('PORTAAVIONES'), px(CARRIER.x), pz(CARRIER.z + CARRIER.len / 2) + 15, '#8fe07a');
  else label(tr('BASE'), px(bx), pz(bz + 40) + 15, '#8fe07a');
  // parque de blindados (armor.js), si se juega con uno
  if (live ? GROUND : aircraftOf(m).some(x => GROUND_TYPES.includes(x))) {
    const d = depotOf(sc);
    g.fillStyle = '#9a978c';
    g.fillRect(px(d.x - 24), pz(d.z - 17), 48 * k, 34 * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(d.x - 24), pz(d.z - 17), 48 * k, 34 * k);
    if (sc.carrier && !mini) label(tr('BLINDADOS'), px(d.x), pz(d.z - 17) - 6, '#8fe07a');
  }
  // desembarco: rumbo de las lanchas a la playa y, en partida, las fuerzas propias en verde
  if (objectivesOf(m).some(o => o.landing) && sc.carrier) {
    g.setLineDash([4, 5]);
    g.strokeStyle = 'rgba(143,224,122,.7)';
    g.lineWidth = 1.5;
    for (const dx of [-110, 0, 110]) {
      g.beginPath();
      g.moveTo(px(CARRIER.x + dx), pz(CARRIER.z - CARRIER.len / 2 - 40));
      g.lineTo(px(CARRIER.x + dx), pz(coastZ(CARRIER.x + dx)));
      g.stroke();
    }
    g.setLineDash([]);
  }
  // en partida, las tropas propias en verde
  if (m.troops && live && LANDING)
    for (const a of allyMarks()) {
      const r = a.boat ? 4 : a.tank ? 3.5 : 2;
      g.fillStyle = '#8fe07a';
      g.strokeStyle = '#000';
      g.lineWidth = 1;
      g.fillRect(px(a.x) - r, pz(a.z) - r, r * 2, r * 2);
      g.strokeRect(px(a.x) - r, pz(a.z) - r, r * 2, r * 2);
    }
  // línea del frente: al sur de ella no hay enemigos
  g.setLineDash([6, 6]);
  g.strokeStyle = 'rgba(255,90,74,.45)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, pz(ENEMY_MAX_Z));
  g.lineTo(cv.width, pz(ENEMY_MAX_Z));
  g.stroke();
  g.setLineDash([]);
  const prim = new Set(
    objectivesOf(m, a)
      .filter(o => o.primary)
      .flatMap(o => o.kinds),
  );
  // unidades por sitio: [{kind, x, z, alive, host}] desde la partida (live) o desde el despliegue previsto
  const bySite = new Map();
  const put = (site, grp, u) => {
    if (!bySite.has(site)) bySite.set(site, { grp, units: [] });
    bySite.get(site).units.push(u);
  };
  if (live)
    for (const t of targets) {
      if (t.site === undefined) continue;
      const host = t.kind === 'rehén';
      if (host && t.state === 'aboard') continue;
      const alive = host ? t.state === 'waiting' || t.state === 'running' : t.alive;
      put(t.site, t.grp, { kind: t.kind, x: t.group.position.x, z: t.group.position.z, alive, host });
    }
  else
    for (const e of briefLayout(m).entries) {
      for (let i = 0; i < e.n; i++)
        put(e.site, e.grp, { kind: e.kind, x: e.x * mx, z: e.z, alive: true, host: e.kind === 'rehén' });
    }
  let pending = false;
  mapHits = [];
  const selSite = live ? prefSite : briefPref;
  const pp = live ? prefPoint() : null;
  if (pp && !S.dead) {
    // rumbo hacia el objetivo preferente
    g.setLineDash([8, 6]);
    g.strokeStyle = PREF_COL;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(px(S.pos.x), pz(S.pos.z));
    g.lineTo(px(pp.x), pz(pp.z));
    g.stroke();
    g.setLineDash([]);
  }
  for (const [site, { grp, units }] of bySite) {
    const alive = units.filter(u => u.alive),
      main = units.find(u => !u.host) ?? units[0];
    const isPri = prim.has(main.kind) || units.some(u => !u.host && prim.has(u.kind)),
      hasHost = alive.some(u => u.host);
    const col = !units.some(u => u.alive && u.kind === main.kind) ? MAPCOL.dead : isPri ? MAPCOL.pri : MAPCOL.sec;
    const dot = mini ? 2.5 : 1.5;
    for (const u of units) {
      g.fillStyle = u.alive ? (u.host ? MAPCOL.host : col) : 'rgba(0,0,0,.45)';
      g.fillRect(px(u.x) - dot, pz(u.z) - dot, dot * 2, dot * 2);
    }
    const src = alive.length ? alive : units;
    const cx = px(src.reduce((s, u) => s + u.x, 0) / src.length),
      cy = pz(src.reduce((s, u) => s + u.z, 0) / src.length);
    if (mini) {
      // un aro por grupo (azul y más grueso, el preferente; tachado, el destruido)
      const pref = site === selSite;
      g.beginPath();
      g.arc(cx, cy, pref ? 9 : 7, 0, 7);
      g.lineWidth = pref ? 3 : 1.5;
      g.strokeStyle = pref ? PREF_COL : hasHost ? MAPCOL.host : col;
      g.stroke();
      if (alive.some(u => !u.host)) mapHits.push({ site, x: cx, y: cy });
      continue;
    }
    // disco con el icono del grupo (aro cian si retiene rehenes) y su nombre con las unidades que quedan
    g.beginPath();
    g.arc(cx, cy, 15, 0, 7);
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fill();
    const pref = site === selSite;
    if (pref && !live) {
      // en la ficha: rumbo desde la base
      g.setLineDash([8, 6]);
      g.strokeStyle = PREF_COL;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(px(bx), pz(bz));
      g.lineTo(cx, cy);
      g.stroke();
      g.setLineDash([]);
    }
    g.lineWidth = pref ? 4 : 2.5;
    g.strokeStyle = pref ? PREF_COL : hasHost ? MAPCOL.host : col;
    g.stroke();
    if (pref) {
      g.beginPath();
      g.arc(cx, cy, 21, 0, 7);
      g.lineWidth = 2;
      g.stroke();
    }
    if (alive.some(u => !u.host)) mapHits.push({ site, x: cx, y: cy });
    if (!drawIcon(g, main.kind, col, cx, cy, 24)) pending = true;
    // cuenta solo las unidades del tipo principal del grupo (los cuarteles no cuentan a sus guardias)
    const mains = units.filter(u => u.kind === main.kind),
      n = mains.length,
      left = mains.filter(u => u.alive).length;
    const name = tr(n === 1 ? (SINGULAR[main.kind] ?? GROUP_INFO[grp]) : GROUP_INFO[grp]);
    const txt = !left ? `${name} ✓` : `${name}${n > 1 ? ` ×${live ? left : n}` : ''}`;
    const tx = Math.min(cv.width - g.measureText(txt).width / 2 - 4, Math.max(g.measureText(txt).width / 2 + 4, cx));
    label(txt, tx, cy + (pref ? 35 : 29), pref ? PREF_COL : !left ? 'rgba(255,255,255,.5)' : col);
    if (hasHost) label(tr('{n} rehenes', { n: alive.filter(u => u.host).length }), tx, cy + 43, MAPCOL.host);
  }
  if (pending && !cv._retry) {
    cv._retry = true;
    setTimeout(() => {
      drawMissionMap(cv, m, a, live);
      cv._retry = false;
    }, 120);
  }
  if (live && !mini && bh.alive && targets.some(t => t.kind === 'rehén')) {
    // Black Hawk aliado: punto blanco y, si va a por rehenes, línea hasta la zona de aterrizaje
    if (bh.site !== null) {
      g.setLineDash([3, 5]);
      g.strokeStyle = 'rgba(232,244,255,.7)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(px(bh.pos.x), pz(bh.pos.z));
      const dest = bh.state === 'return' ? BH_PAD : bh.lz;
      g.lineTo(px(dest.x), pz(dest.z));
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = '#e8f4ff';
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(px(bh.pos.x), pz(bh.pos.z), 6, 0, 7);
    g.fill();
    g.stroke();
    g.font = 'bold 10px ui-monospace, monospace';
    g.textAlign = 'center';
    g.fillText('UH-60', px(bh.pos.x), pz(bh.pos.z) - 10);
  }
  if (live)
    for (const f of [...ferries, ...supportsUp(), ...(mini ? [] : cmdUp())]) {
      // aeronaves que vuelven solas a la base (ferry.js) y, en azul, el apoyo (support.js) y las unidades
      // del modo Mando (command.js)
      g.fillStyle = supports.includes(f) || squad.includes(f) ? SUP_COL : '#ffd76a';
      g.strokeStyle = '#000';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(px(f.pos.x), pz(f.pos.z), 5, 0, 7);
      g.fill();
      g.stroke();
      if (mini) continue;
      g.font = 'bold 10px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillText(AC_SHORT[f.type], px(f.pos.x), pz(f.pos.z) - 9);
    }
  if (live && !S.dead) {
    // nuestra aeronave
    g.save();
    g.translate(px(S.pos.x), pz(S.pos.z));
    g.rotate(-S.yaw);
    if (mini) g.scale(0.7, 0.7);
    g.fillStyle = '#ffd76a';
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 9);
    g.lineTo(0, 4.5);
    g.lineTo(-8, 9);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
  g.fillStyle = 'rgba(255,255,255,.8)';
  g.font = `bold ${mini ? 12 : 20}px ui-monospace, monospace`;
  g.textAlign = 'center';
  g.fillText('N', cv.width / 2, mini ? 14 : 24);
  if (mini) return;
  g.font = '11px ui-monospace, monospace';
  g.textAlign = 'left';
  g.fillStyle = 'rgba(255,255,255,.6)';
  g.fillRect(10, cv.height - 14, 200 * k, 2);
  g.fillText('200 m', 14 + 200 * k, cv.height - 10);
  {
    g.textAlign = 'right';
    g.fillStyle = PREF_COL;
    g.fillText(
      tr(selSite === null ? 'clic en un objetivo: preferente' : 'clic de nuevo: quitar preferente'),
      cv.width - 10,
      cv.height - 10,
    );
  }
}
// ---- Objetivo preferente ----
// → requirements.md §9.7 Objetivo preferente
// En el mapa de la tecla O, un clic sobre un grupo enemigo lo marca como preferente (en azul): el
// minimapa y la brújula señalan su rumbo y distancia, y los misiles guiados lo eligen antes que otros.
const PREF_COL = '#4aa3ff';
const prefRingMat = new THREE.MeshBasicMaterial({
  color: PREF_COL,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
});
let prefSite = null,
  mapHits = [];
const prefUnits = () =>
  prefSite === null ? [] : targets.filter(t => t.site === prefSite && t.alive && t.kind !== 'rehén');
// centro de lo que queda del grupo preferente, con rumbo (grados, 0 = norte) y distancia desde la aeronave
function prefPoint() {
  const list = prefUnits();
  if (!list.length) return null;
  const x = list.reduce((a, t) => a + t.group.position.x, 0) / list.length,
    z = list.reduce((a, t) => a + t.group.position.z, 0) / list.length;
  const dx = x - S.pos.x,
    dz = z - S.pos.z;
  return { x, z, dist: Math.hypot(dx, dz), brg: ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360 };
}
const fmtDist = d => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);
function setPref(site) {
  for (const t of targets) if (t.markMat0) ((t.mark.material = t.markMat0), (t.markMat0 = null));
  prefSite = site === prefSite ? null : site;
  for (const t of prefUnits()) ((t.markMat0 = t.mark.material), (t.mark.material = prefRingMat));
  const pp = prefPoint();
  if (pp) {
    const t = prefUnits()[0];
    flashMsg(
      `PREFERENTE: ${GROUP_INFO[t.grp].toUpperCase()} · RUMBO ${Math.round(pp.brg).toString().padStart(3, '0')}° · ${fmtDist(pp.dist)}`,
      PREF_COL,
      3,
    );
  } else if (site !== null) flashMsg('SIN OBJETIVO PREFERENTE', C.yel, 1.5);
  beep(880, 0.06, 'triangle', 0.04, 1100);
}
// se anula sola cuando el grupo queda destruido
function checkPref() {
  if (prefSite !== null && !prefUnits().length) {
    prefSite = null;
    flashMsg('OBJETIVO PREFERENTE DESTRUIDO', C.grn, 2.5);
  }
}
// El objetivo preferente lo marca el HUD de puntería (airhud.js: cuadrado rojo o triángulo en el borde).
const _pm = new THREE.Vector3();
// coloca un marcador de pantalla sobre un punto 3D o, si queda fuera de la vista, como flecha en el borde
function placeMark(el, p) {
  _pm.copy(p).project(camera);
  const behind = _pm.z > 1,
    W = innerWidth,
    H = innerHeight;
  let sx = _pm.x,
    sy = _pm.y;
  if (behind) ((sx = -sx), (sy = -sy));
  const off = behind || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.88;
  if (off) {
    // al borde, en la dirección del objetivo (con margen para no tapar el panel de abajo)
    const k = Math.min(0.92 / Math.abs(sx || 1e-6), (sy < 0 ? 0.5 : 0.82) / Math.abs(sy || 1e-6));
    sx *= k;
    sy *= k;
  }
  el.classList.toggle('edge', off);
  el.style.left = `${((sx + 1) / 2) * W}px`;
  el.style.top = `${((1 - sy) / 2) * H}px`;
  el.firstChild.style.transform = off ? `rotate(${Math.atan2(-sy, sx) + Math.PI / 2}rad)` : '';
  return off;
}
// clic en el mapa de la ficha del menú: elige el preferente con el que se despegará
menuBody.addEventListener('pointerdown', e => {
  const cv = e.target.closest('canvas.mmap');
  if (!cv || !briefMission) return;
  const r = cv.getBoundingClientRect(),
    x = ((e.clientX - r.left) * cv.width) / r.width,
    y = ((e.clientY - r.top) * cv.height) / r.height;
  const hit = mapHits.find(h => Math.hypot(h.x - x, h.y - y) < 26);
  if (!hit) return;
  briefPref = hit.site === briefPref ? null : hit.site;
  beep(880, 0.06, 'triangle', 0.04, 1100);
  drawMissionMap(cv, briefMission, menuAircraft, false);
});

let briefMission = null;
let newRecord = false,
  rating = null;
// → requirements.md §9.6 Valoración y progreso
// Valoración al cumplir la misión: ★ cumplida · ★ limpia (sin derribos, sin rehenes perdidos, sin
// daños civiles y con menos de CLEAN_DMG de daño recibido) · ★ completa (todos los secundarios)
const CLEAN_DMG = 100;
// → requirements.md §9.6 Valoración y progreso
// Misión fallida: con D().lives aeronaves por misión (difícil), al perderlas todas
let missionFailed = false;
const livesLeft = () => (D().lives && MISSION && !MISSION.free ? D().lives - losses : Infinity);
function missionRating() {
  const sec = objectivesOf(MISSION).filter(o => !o.primary && objectiveStatus(o).total);
  const lostH = targets.filter(t => t.kind === 'rehén' && !t.alive && t.state !== 'rescued').length;
  const clean = losses === 0 && lostH === 0 && dmgTaken < CLEAN_DMG && collateral === 0;
  const complete = sec.every(o => objectiveStatus(o).done);
  return { stars: 1 + clean + complete, clean, complete, lostH };
}
const starsTxt = n => '★'.repeat(n) + '☆'.repeat(3 - n);
function checkMission(dt) {
  if (!MISSION) return;
  missionTime += dt;
  // misión coordinada: al cumplir una fase, aviso y orden de la siguiente
  if (MISSION.phases && !missionDone) {
    const now = phaseNow();
    if (now > phaseReached) {
      phaseReached = now;
      if (now < MISSION.phases.length) {
        const next = phaseOf().aircraft;
        flashMsg(
          next && next !== AIRCRAFT
            ? `FASE ${now} CUMPLIDA · RECOMENDADO EL ${AC_SHORT[next]} · ${keyLabel('swap')} CAMBIA`
            : `FASE ${now} CUMPLIDA · ${phaseMsg()}`,
          C.grn,
          5,
        );
        [659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.05), i * 110));
      }
    }
  }
  if (!missionDone && livesLeft() <= 0) {
    missionDone = missionFailed = true;
    endTimer = 4.5;
    flashMsg('MISIÓN FALLIDA · SIN AERONAVES', C.red, 4.5);
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'sawtooth', 0.05), i * 160));
  }
  if (
    !missionDone &&
    !MISSION.free &&
    objectivesOf(MISSION)
      .filter(o => o.primary)
      .every(o => {
        const st = objectiveStatus(o);
        return st.done || !st.total;
      })
  ) {
    missionDone = true;
    endTimer = 3.5;
    rating = missionRating();
    newRecord = recordMission(MISSION.id, MISSION.phases ? 'coop' : AIRCRAFT, missionTime, settings.diff, rating.stars);
    flashMsg('MISIÓN CUMPLIDA', C.grn, 3.5);
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'triangle', 0.05), i * 120));
  }
  if (endTimer > 0 && (endTimer -= dt) <= 0) openMenu('end', 'end');
}

// ---- Cambio de aeronave en la base ----
// → requirements.md §8.3 Flota y relevo de aeronave (tecla T)
// En cualquier misión y en cualquier momento, T cambia de aeronave para seguir la misión. La que dejas
// vuelve sola a la base (ferry.js) salvo que ya esté posada en ella; si la retomas antes de que llegue,
// sigue donde esté. La aeronave define física, modelo y armas, así que la página se recarga con la otra
// y el mismo despliegue (#s=); el estado de la misión (con el Black Hawk y la flota) viaja en
// sessionStorage y se restaura al cargar.
const HANDOVER_KEY = 'apache-a10:handover';
// T abre el menú de aeronaves (menus.js, página «swap»): las tres, en el orden de las fases, y los dos blindados
const SWAP_ORDER = ['f14', 'a10', 'apache', ...GROUND_TYPES];
let handedOver = false,
  swapping = false, // fundido en curso: T no vuelve a contar
  swapTo = null; // la aeronave elegida en el menú
// se puede cambiar (sin contar el menú abierto, que es desde donde se elige)
// (desde la vista de mando del modo Mando también, aunque tu unidad la lleve la IA: S.away)
const swapAllowed = () => !!MISSION && !missionDone && (!S.dead || S.away) && !S.autorot && !swapping;
const canSwap = () => swapAllowed() && !menuMode;
// T: abre el menú para elegir aeronave
function openSwapMenu() {
  if (!canSwap()) return;
  openMenu('pause', 'swap');
  go('swap', swapFocus());
}
// → requirements.md §8.3 Flota y relevo de aeronave (tecla T) · §14 Audio y radio
// Para que no parezca un refresco: aviso de radio y fundido a negro antes de recargar, y desde negro al
// cargar la otra. El aviso se dice aquí porque tras recargar el navegador no deja hablar hasta que se
// pulse algo; se espera a que acabe (como mucho SWAP_WAIT s) para no cortarlo.
const SWAP_FADE = 0.6,
  SWAP_WAIT = 4;
const fadeEl = $('fade');
function swapAircraft(to) {
  if (!canSwap() || to === AIRCRAFT || !SWAP_ORDER.includes(to)) return;
  // modo Mando (command.js): no la que está destruida; la que dejas sigue con su orden
  if (!cmdCanTake(to)) return flashMsg(`${AC_SHORT[to]} EN REPARACIÓN`, C.yel, 2);
  swapping = true;
  swapTo = to;
  const text = `RELEVO EN ${AC_SHORT[to]}${
    atBase
      ? ''
      : CMD && cmdYou()?.order.k !== 'base'
        ? ` · EL ${AC_SHORT[AIRCRAFT]} SIGUE CON SU ORDEN`
        : ` · EL ${AC_SHORT[AIRCRAFT]} VUELVE A LA BASE`
  }`;
  flashMsg(text, C.yel, 1.9); // < 2 s: sin radio, se dice abajo y como urgente
  const u = radio(text, true);
  fadeEl.classList.add('on');
  const t0 = performance.now();
  let spoken = !u;
  if (u) u.onend = u.onerror = () => (spoken = true);
  const wait = () => {
    const t = (performance.now() - t0) / 1000;
    // si te derriban durante el fundido, se cancela
    if ((S.dead && !S.away) || missionDone) {
      swapping = false;
      fadeEl.classList.remove('on');
      return;
    }
    if (t >= SWAP_FADE && (spoken || t >= SWAP_WAIT)) handOver();
    else setTimeout(wait, 50);
  };
  wait();
}
// guarda el estado de la misión y carga la otra aeronave
function handOver() {
  // la que dejas: en la base si está posada en ella; si no, el piloto automático la lleva de vuelta
  const left = atBase
    ? { where: 'base' }
    : {
        where: 'rtb',
        pos: [S.pos.x, S.pos.y, S.pos.z],
        yaw: S.yaw,
        speed: PLANE ? S.speed : GROUND ? Math.abs(S.speed) : Math.hypot(S.vel.x, S.vel.z),
        vy: S.vy,
        phase: PLANE && S.onGround ? 'roll' : 'cruise',
        armor: S.armor,
        fuel: S.fuel,
        ammo: { ...ammo },
      };
  const fl = { ...fleet, [AIRCRAFT]: left };
  for (const f of ferries) fl[f.type] = ferryState(f);
  for (const u of supportsUp()) fl[u.type] = supportState(u); // el apoyo (support.js): si la eliges, la tomas donde está
  // modo Mando (command.js): todas las unidades, con sus órdenes; la que tomas, donde esté
  const cmd = CMD ? cmdState() : null;
  if (cmd) cmdFleet(fl, cmd, swapTo);
  const state = {
    fleet: fl,
    cmd,
    left: AIRCRAFT,
    // Black Hawk: dónde está y qué hace, con los rehenes que lleva a bordo (por su índice en targets)
    bh: {
      state: bh.state,
      pos: bh.pos.toArray(),
      yaw: bh.yaw,
      hp: bh.hp,
      alive: bh.alive,
      site: bh.site,
      lz: bh.lz.toArray(),
      timer: bh.timer,
      ang: bh.ang,
      spin: bh.spin,
      aboard: bh.aboard.map(t => targets.indexOf(t)),
    },
    id: MISSION.id,
    seed: LAYOUT_SEED,
    prefSite,
    missionTime,
    kills,
    rescued,
    losses,
    dmgTaken,
    collateral,
    // refuerzos aparecidos: se recrean en la otra aeronave, con su posición actual
    events: {
      t: events.t,
      n: events.n,
      counter: events.counter,
      specs: events.specs.map(sp => {
        const u = targets.find(t => t.spec === sp && sp.make !== 'squad');
        return u ? { ...sp, x: u.group.position.x, z: u.group.position.z, rot: u.group.rotation.y } : sp;
      }),
    },
    targets: targets
      .filter(t => !t.fighter)
      .map(t => ({
        alive: t.alive,
        state: t.state,
        x: t.group.position.x,
        y: t.group.position.y,
        z: t.group.position.z,
        // alerta (tactics.js): segundos que le quedan y dónde te vieron
        alert: t.alert > 0 ? [t.alert, t.alertPos.x, t.alertPos.z] : null,
        // apoyo mutuo (tactics.js): adónde iba a apoyar
        sup: t.sup ? [t.sup.x, t.sup.z] : null,
        // emboscada (tactics.js): a cuál pertenece
        amb: t.amb ?? null,
      })),
    // tácticas enemigas (tactics.js): bajas recientes y refuerzos pedidos
    intel: { ...intel },
    // combate aéreo: oleada, derribos y los cazas que siguen en el aire (se recrean en la otra aeronave)
    air: { i: waves.i, down: airDown, alive: targets.filter(t => t.fighter && t.alive).map(t => t.kind) },
    // desembarco: lanchas y tropas propias (landing.js)
    allies: LANDING ? alliesState() : null,
    // árboles caídos (terrain.js): índice, rumbo de la caída y si están quemados
    trees: fallenTrees,
    // entrenamiento de mando (freeflight.js): el paso del tutorial o la oleada en curso
    ctrI: MISSION.cmdTrain ? tutHandI() : null,
  };
  sessionStorage.setItem(HANDOVER_KEY, JSON.stringify(state));
  startMission(MISSION.id, swapTo, LAYOUT_SEED);
}
{
  const raw = sessionStorage.getItem(HANDOVER_KEY);
  sessionStorage.removeItem(HANDOVER_KEY);
  const st = raw && JSON.parse(raw);
  if (st?.events && MISSION && st.id === MISSION.id && st.seed === LAYOUT_SEED) {
    Object.assign(events, { t: st.events.t, n: st.events.n, counter: st.events.counter });
    for (const sp of st.events.specs) spawnSpec(sp);
    nextSite = Math.max(0, ...targets.map(t => t.site ?? 0)) + 1;
  }
  if (st && MISSION && st.id === MISSION.id && st.seed === LAYOUT_SEED && st.targets.length === targets.length) {
    st.targets.forEach((s, i) => {
      const t = targets[i];
      // lo que se mueve sigue donde estaba: camiones en marcha, helicópteros, soldados, rehenes y,
      // si cambiaron de sitio (tactics.js), lanzaderas SAM, tanques y antiaéreos
      const moves = t.speed || t.air || ['soldado', 'rehén', 'sam', 'tanque', 'antiaéreo'].includes(t.kind);
      if (s.alive && moves) {
        t.group.position.x = s.x;
        t.group.position.z = s.z;
        if (t.air && s.y != null) t.group.position.y = s.y;
        if (s.sup) t.sup = { x: s.sup[0], z: s.sup[1] };
        if (s.amb != null) t.amb = s.amb;
      }
      if (t.kind === 'rehén' && s.state === 'rescued') {
        t.state = 'rescued';
        t.alive = false;
        t.group.visible = false;
        t.mark.visible = false;
      } else if (t.kind === 'rehén' && s.state === 'aboard') {
        t.state = 'aboard';
        t.group.visible = false;
      } else if (!s.alive) destroyTarget(t, true);
      if (s.alive && s.alert) {
        alertUnit(t, new THREE.Vector3(s.alert[1], 0, s.alert[2]));
        t.alert = s.alert[0];
      }
    });
    if (st.intel) Object.assign(intel, st.intel);
    if (st.bh) {
      const b = st.bh;
      Object.assign(bh, {
        state: b.state,
        yaw: b.yaw,
        hp: b.hp,
        alive: b.alive,
        site: b.site,
        timer: b.timer,
        ang: b.ang,
        spin: b.spin,
        aboard: b.aboard.map(i => targets[i]).filter(t => t?.state === 'aboard'),
      });
      bh.pos.fromArray(b.pos);
      bh.lz.fromArray(b.lz);
      if (b.state === 'down') bh.body.rotation.z = 1.3;
    }
    ({ missionTime, kills, rescued, losses } = st);
    if (st.ctrI != null) ctr.i = st.ctrI;
    for (const [i, yaw, burnt] of st.trees ?? []) if (trees[i]) fellTree(trees[i], yaw, !!burnt);
    dmgTaken = st.dmgTaken ?? 0;
    collateral = st.collateral ?? 0;
    handedOver = true;
    if (st.air) {
      waves.i = st.air.i;
      airDown = st.air.down;
      if (st.air.alive.length) waves.site = spawnFighters(st.air.alive)[0].site;
    }
    if (st.allies) alliesRestore(st.allies);
    if (st.prefSite != null && targets.some(t => t.site === st.prefSite)) setPref(st.prefSite);
    flashMsg(
      `${MISSION.name.toUpperCase()} · RELEVO EN ${AIRCRAFT_INFO[AIRCRAFT].short}${
        st.fleet?.[st.left]?.where === 'rtb' ? ` · EL ${AC_SHORT[st.left]} VUELVE A LA BASE` : ''
      }`,
      C.yel,
      3.5,
      false, // ya se dijo por radio antes de recargar
    );
    // llega desde negro (el fundido de salida lo hizo swapAircraft)
    fadeEl.style.transition = 'none';
    fadeEl.classList.add('on');
    void fadeEl.offsetWidth;
    fadeEl.style.transition = '';
    requestAnimationFrame(() => requestAnimationFrame(() => fadeEl.classList.remove('on')));
  }
  // flota (ferry.js): esta aeronave, si venía de vuelta, sigue donde estaba; las demás que vuelven, en vuelo
  if (st?.fleet && MISSION && st.id === MISSION.id && st.seed === LAYOUT_SEED) {
    for (const a of FLEET) {
      const f = st.fleet[a];
      if (!f || f.where !== 'rtb') continue;
      if (a !== AIRCRAFT) {
        if (supportResume(a, f)) continue; // apoyaba y sigue (support.js)
        addFerry(a, f);
        fleet[a] = { where: 'rtb' };
        continue;
      }
      S.pos.fromArray(f.pos);
      S.yaw = f.yaw;
      S.armor = f.armor ?? 100;
      S.fuel = f.fuel ?? 1;
      resetDamage();
      if (f.ammo) Object.assign(ammo, f.ammo);
      if (f.ammoFrac != null) cmdAmmo(f.ammoFrac); // la que estaba en misión en el modo Mando (command.js)
      if (PLANE) {
        S.onGround = f.phase === 'roll';
        S.speed = S.onGround ? f.speed : Math.max(f.speed, P.minSpeed);
        S.throttle = null; // la palanca que mantiene esa velocidad (stepPlane)
        S.vy = 0;
        if (S.onGround) S.pos.y = RW.y + 1.1;
        resetGear();
      } else if (GROUND) {
        // blindados: en el suelo, parado, con la torreta al frente
        S.pos.y = 0;
        S.speed = 0;
        S.tyaw = f.yaw;
      } else S.vel.set(-Math.sin(f.yaw) * f.speed, 0, -Math.cos(f.yaw) * f.speed);
      camPos.set(S.pos.x + Math.sin(S.yaw) * 30, S.pos.y + 25, S.pos.z + Math.cos(S.yaw) * 30);
      camLook.copy(S.pos);
    }
    if (CMD && st.cmd) cmdRestore(st.cmd); // modo Mando: cada unidad como estaba, con su orden
  }
}
// objetivo preferente elegido en la ficha antes de despegar (#p=)
if (!handedOver && MISSION && PARAMS.has('p') && targets.some(t => t.site === +PARAMS.get('p')))
  setPref(+PARAMS.get('p'));

// Solo la aeronave proyecta sombra: el escenario y los objetivos la reciben pero no la arrojan
// (más limpio de ver y el mapa de sombras apenas cuesta).
scene.traverse(o => {
  if (o.isMesh || o.isInstancedMesh) o.castShadow = false;
});
heli.traverse(o => {
  if (o.isMesh) o.castShadow = o.renderOrder !== 2; // las calcomanías (aircraft.js) no
});
applySettings();
if (!MISSION) openMenu('title');
else if (!handedOver) flashMsg(MISSION.name.toUpperCase(), C.yel, 3);
// misión coordinada: fase alcanzada ya con el estado restaurado tras un relevo, y su orden al despegar
if (MISSION?.phases) phaseReached = phaseNow();
if (MISSION?.phases) setTimeout(() => flashMsg(phaseMsg(), C.yel, 5), handedOver ? 3200 : 3000);

let titleT = 0,
  titleFrame = 0;
