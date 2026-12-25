// APACHE · A-10 — Objetivos de la misión (tecla O), preferente, cambio de aeronave
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ OBJETIVOS DE LA MISIÓN (tecla O)
// → requirements.md §13.4 Otros elementos · §9.2 Tipos de misión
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
  posición:
    '<rect x="5" y="1" width="1.6" height="14"/><path d="M6.6 1.5 H20 L17 5 L20 8.5 H6.6Z"/><rect x="2" y="14" width="8" height="1.8" rx=".9"/>',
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
  if (o.hq) {
    // la base enemiga, tomada (positions.js)
    const c = posAI.won ? 1 : 0;
    return { list: [], sites: [{ clear: !!c }], total: posts.some(p => p.kind === 'hq') ? 1 : 0, count: c, done: !!c };
  }
  if (o.posts) {
    // las posiciones tuyas, de todas
    const ps = posts.filter(p => p.kind === 'post'),
      n = ps.filter(p => p.owner === 'propia').length;
    return {
      list: [],
      sites: ps.map(p => ({ clear: p.owner === 'propia' })),
      total: ps.length,
      count: n,
      done: ps.length > 0 && n === ps.length,
    };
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
// misión conjunta (support.js): qué hace tu apoyo
function jointHtml(m) {
  if (!m.joint || !supportsNow().length) return '';
  return `<p class="bdesc">${supportsNow()
    .map(u => `${tr('APOYO')} ${AC_SHORT[u.type]}: ${supportStatus(u)}`)
    .join('<br>')}</p>`;
}
// la ficha de la misión en partida, con el estado real: el panel MISIÓN de la vista de mando y la ventana
// del mapa (tecla O, mapwin.js)
// brief: la versión corta de la vista de mando, solo lo imprescindible: el apoyo y los objetivos (sin
// nombre, escenario, descripción, aeronave, tiempo ni leyenda de colores)
function briefText(m, a, brief = false) {
  const sc = SCENARIOS[m.scenario],
    objs = objectivesOf(m, a);
  const row = o => {
    const st = objectiveStatus(o);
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
    <span>${tr(o.label)}</span><b>${st.done ? '✓' : `${st.count}/${st.total}`}</b><div class="icons">${pips}</div></div>`;
  };
  // cada lista, con su rótulo solo si tiene algo
  const list = (head, oo) => {
    const rows = oo.map(row).join('');
    return rows ? `<div class="objhead">${tr(head)}</div>${rows}` : '';
  };
  const primaries = list(
      'PRINCIPALES',
      objs.filter(o => o.primary),
    ),
    secondaries = list(
      'SECUNDARIOS',
      objs.filter(o => !o.primary),
    );
  const ac = AIRCRAFT_INFO[a].name; // (la que vuelas)
  const who = m.type ? `${tr(MISSION_TYPE_NAME[m.type])} · ${ac}` : ac;
  if (brief) return `${jointHtml(m)}${primaries}${secondaries}`;
  return `<div class="mname">${tr(m.name)}</div><div class="mdesc">${tr(sc.name)} · ${who} · ${fmtTime(missionTime)}</div>
  <p class="bdesc">${tr(m.desc)}</p>
  ${jointHtml(m)}
  ${primaries}
  ${secondaries}
  <div class="legend"><i style="background:#ff5a4a"></i>${tr('principal')} <i style="background:#ffb84a"></i>${tr('secundario')} ${objectivesOf(m).some(o => o.rescue) ? `<i style="background:#6fe3ff"></i>${tr('rehenes')} <i style="background:#e8f4ff"></i>UH-60 ` : ''}<i style="background:#8fe07a"></i>${tr(objectivesOf(m).some(o => o.landing) ? 'propios' : 'base')}</div>`;
}
// El minimapa de la vista de mando y de la ventana del mapa (command.js): todo el frente con el agua, los
// pueblos, la base y la línea del frente; cada grupo enemigo con sus puntos y un aro (azul y más grueso,
// el preferente; apagado, el destruido); las tropas propias, el apoyo y tu aeronave. Las unidades del modo
// Mando las pone quien lo llama
function drawMissionMap(cv, m) {
  const sc = SCENARIOS[m.scenario],
    mx = sc.mx,
    g = cv.getContext('2d'),
    k = cv.width / (2 * HALF); // el frente
  const px = x => (x + HALF) * k,
    pz = z => (z + HALF) * k;
  g.fillStyle = sc.mm;
  g.fillRect(0, 0, cv.width, cv.height);
  if (sc.island) drawIsland(g, px, pz, sc);
  if (sc.river) {
    g.strokeStyle = '#4f8a96';
    g.lineWidth = Math.max(3, 26 * k);
    g.beginPath();
    for (let x = -HALF; x <= HALF; x += 8) g[x > -HALF ? 'lineTo' : 'moveTo'](px(x), pz(riverZ(x)));
    g.stroke();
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
    if (PLANE) {
      g.fillStyle = '#2f2e2b';
      g.fillRect(px(bx + mx * 100) - 2, pz(bz - 10 - RW.len / 2), 4, RW.len * k);
    }
    g.fillStyle = '#9a978c';
    g.fillRect(px(bx - 46), pz(bz - 40), 92 * k, 80 * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(bx - 46), pz(bz - 40), 92 * k, 80 * k);
  }
  g.font = 'bold 10px ui-monospace, monospace';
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
  if (GROUND) {
    const d = depotOf(sc);
    g.fillStyle = '#9a978c';
    g.fillRect(px(d.x - 24), pz(d.z - 17), 48 * k, 34 * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(d.x - 24), pz(d.z - 17), 48 * k, 34 * k);
  }
  // desembarco: rumbo de las lanchas a la playa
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
  // las tropas propias, en verde
  if (m.troops && LANDING)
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
  // unidades enemigas por sitio: [{kind, x, z, alive, host}]
  const bySite = new Map();
  for (const t of targets) {
    if (t.site === undefined) continue;
    const host = t.kind === 'rehén';
    if (host && t.state === 'aboard') continue;
    if (!bySite.has(t.site)) bySite.set(t.site, []);
    bySite.get(t.site).push({
      kind: t.kind,
      grp: t.grp,
      x: t.group.position.x,
      z: t.group.position.z,
      alive: host ? t.state === 'waiting' || t.state === 'running' : t.alive,
      host,
    });
  }
  const pp = prefPoint();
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
  for (const [site, units] of bySite) {
    const alive = units.filter(u => u.alive),
      main = units.find(u => !u.host) ?? units[0];
    const isPri = units.some(u => !u.host && primaryOf(m, u.kind, u.grp)),
      hasHost = alive.some(u => u.host);
    const col = !units.some(u => u.alive && u.kind === main.kind) ? MAPCOL.dead : isPri ? MAPCOL.pri : MAPCOL.sec;
    for (const u of units) {
      g.fillStyle = u.alive ? (u.host ? MAPCOL.host : col) : 'rgba(0,0,0,.45)';
      g.fillRect(px(u.x) - 2.5, pz(u.z) - 2.5, 5, 5);
    }
    const src = alive.length ? alive : units;
    const cx = px(src.reduce((s, u) => s + u.x, 0) / src.length),
      cy = pz(src.reduce((s, u) => s + u.z, 0) / src.length);
    const pref = site === prefSite;
    g.beginPath();
    g.arc(cx, cy, pref ? 9 : 7, 0, 7);
    g.lineWidth = pref ? 3 : 1.5;
    g.strokeStyle = pref ? PREF_COL : hasHost ? MAPCOL.host : col;
    g.stroke();
  }
  // aeronaves que vuelven solas a la base (ferry.js) y, en azul, el apoyo (support.js)
  for (const f of [...ferries, ...supportsUp()]) {
    g.fillStyle = supports.includes(f) ? SUP_COL : '#ffd76a';
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(px(f.pos.x), pz(f.pos.z), 5, 0, 7);
    g.fill();
    g.stroke();
  }
  if (!S.dead) {
    // nuestra aeronave
    g.save();
    g.translate(px(S.pos.x), pz(S.pos.z));
    g.rotate(-S.yaw);
    g.scale(0.7, 0.7);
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
  g.font = 'bold 12px ui-monospace, monospace';
  g.textAlign = 'center';
  g.fillText('N', cv.width / 2, 14);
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
  prefQueue = [], // los siguientes en la cola (Mayús + clic en tu mapa): al destruir el preferente, el primero
  prefOff = false, // lo quitaste tú: no se elige solo hasta que marques otro
  prefScanT = 0;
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
  prefOff = site === prefSite || site === null;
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
// → requirements.md §9.7 Objetivo preferente
// Tab: el complejo enemigo de tierra siguiente como preferente, del más cercano a ti al más lejano (Mayús:
// el anterior). El orden se fija al empezar a recorrerlos y se rehace tras 4 s sin pulsar
let prefOrder = null,
  prefOrderT = 0;
function prefCycle(d) {
  const sites = [
    ...new Set(
      targets
        .filter(t => t.alive && !t.air && t.site != null && t.kind !== 'rehén' && t.group.visible)
        .map(t => t.site),
    ),
  ];
  if (!sites.length) return flashMsg('SIN BLANCOS A LA VISTA', C.yel, 1.5);
  const now = performance.now();
  if (!prefOrder || now - prefOrderT > 4000) {
    const dist = s => {
      const c = siteCenterOf(s);
      return c ? Math.hypot(c.x - S.pos.x, c.z - S.pos.z) : Infinity;
    };
    prefOrder = [...sites].sort((a, b) => dist(a) - dist(b));
  }
  prefOrderT = now;
  const live = [...prefOrder.filter(s => sites.includes(s)), ...sites.filter(s => !prefOrder.includes(s))];
  const i = live.indexOf(prefSite),
    j = i < 0 ? (d > 0 ? 0 : live.length - 1) : (i + d + live.length) % live.length;
  if (live[j] !== prefSite) setPref(live[j]);
}
// → requirements.md §9.7 Objetivo preferente
// Cola: Mayús + clic en un enemigo de tu mapa lo añade (o lo quita) de la cola; sin preferente, pasa a
// serlo. Al destruir el preferente, el primero de la cola que siga vivo lo releva
const siteAlive = s => targets.some(t => t.site === s && t.alive && t.kind !== 'rehén');
function prefEnqueue(site) {
  if (site == null) return;
  if (prefSite === null || !prefUnits().length) return setPref(site);
  if (site === prefSite) return setPref(site); // (sobre el preferente: lo quita, como un clic)
  const i = prefQueue.indexOf(site);
  if (i >= 0) {
    prefQueue.splice(i, 1);
    flashMsg(`FUERA DE LA COLA · ${prefQueue.length} EN COLA`, C.yel, 1.5);
  } else {
    prefQueue.push(site);
    const t = targets.find(u => u.site === site);
    flashMsg(`EN COLA ${prefQueue.length + 1}: ${GROUP_INFO[t.grp].toUpperCase()}`, PREF_COL, 2);
  }
  beep(1100, 0.05, 'triangle', 0.035, 1300);
}
// se anula sola cuando el grupo queda destruido (y entra el siguiente de la cola); sin ninguno (y sin
// haberlo quitado tú), se elige solo el complejo más cercano a ti de los objetivos principales que faltan
// (cada segundo)
function checkPref() {
  if (prefSite !== null && !prefUnits().length) {
    prefSite = null;
    prefQueue = prefQueue.filter(siteAlive);
    if (prefQueue.length) {
      flashMsg('OBJETIVO PREFERENTE DESTRUIDO · SIGUIENTE DE LA COLA', C.grn, 2.5);
      setPref(prefQueue.shift());
      return;
    }
    flashMsg('OBJETIVO PREFERENTE DESTRUIDO', C.grn, 2.5);
  }
  if (prefSite !== null || prefOff || !MISSION || MISSION.free || missionDone || S.dead) return;
  if (performance.now() < prefScanT) return;
  prefScanT = performance.now() + 1000;
  const prim = objectivesOf(MISSION).filter(o => o.primary && !o.air && !objectiveStatus(o).done);
  let best = null,
    bd = Infinity;
  for (const o of prim)
    for (const t of targets) {
      if (!t.alive || t.air || t.site == null || t.kind === 'rehén' || !o.kinds.includes(t.kind)) continue;
      if (o.grps && !o.grps.includes(t.grp)) continue;
      const d = Math.hypot(t.group.position.x - S.pos.x, t.group.position.z - S.pos.z);
      if (d < bd) ((bd = d), (best = t));
    }
  if (best) setPref(best.site);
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
  checkPref(); // (también en táctil, sin minimapa)
  if (!missionDone && livesLeft() <= 0) {
    missionDone = missionFailed = true;
    endTimer = 4.5;
    flashMsg('MISIÓN FALLIDA · SIN AERONAVES', C.red, 4.5);
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'sawtooth', 0.05), i * 160));
  }
  // → requirements.md §8.8 Posiciones estratégicas y suministros
  // el enemigo ha tomado tu base (positions.js): misión fallida
  if (!missionDone && posAI.lost) {
    missionDone = missionFailed = true;
    endTimer = 4.5;
    flashMsg('MISIÓN FALLIDA · EL ENEMIGO HA TOMADO TU BASE', C.red, 4.5);
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'sawtooth', 0.05), i * 160));
  }
  // (o has tomado la base enemiga, positions.js: también la gana)
  if (
    !missionDone &&
    !MISSION.free &&
    (posAI.won ||
      objectivesOf(MISSION)
        .filter(o => o.primary)
        .every(o => {
          const st = objectiveStatus(o);
          return st.done || !st.total;
        }))
  ) {
    missionDone = true;
    endTimer = 3.5;
    rating = missionRating();
    newRecord = recordMission(MISSION.id, AIRCRAFT, missionTime, settings.diff, rating.stars);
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
    prefQueue,
    waypoint,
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
    allies: alliesState(), // (sin tropas en la misión, las guarniciones de las posiciones)
    // posiciones estratégicas y suministros (positions.js)
    posts: postsState(),
    // árboles caídos (terrain.js): índice, rumbo de la caída y si están quemados
    trees: fallenTrees,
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
    postsRestore(st.posts);
    if (st.prefSite != null && targets.some(t => t.site === st.prefSite)) setPref(st.prefSite);
    prefQueue = (st.prefQueue ?? []).filter(siteAlive);
    waypoint = st.waypoint ?? null;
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
// misión aleatoria: su tipo y lo que hay que hacer, al despegar
if (MISSION?.random && !handedOver)
  setTimeout(
    () =>
      flashMsg(
        `${MISSION_TYPE_NAME[MISSION.type]} · ${MISSION.objectives
          .filter(o => o.primary)
          .map(o => o.label.toUpperCase())
          .join(' · ')}`,
        C.yel,
        5,
      ),
    3000,
  );

let titleT = 0,
  titleFrame = 0;
