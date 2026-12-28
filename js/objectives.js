// APACHE · A-10 — Objetivos de la misión (tecla O), cambio de aeronave
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ OBJETIVOS DE LA MISIÓN (tecla O)
// → spec.md §13.4 Otros elementos · §9.2 Tipos de misión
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
  const list = targets.filter(
    t => t.grp !== 'extra' && o.kinds.includes(t.kind) && (!o.grps || o.grps.includes(t.grp)),
  );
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
// pueblos, la base y la línea del frente; cada grupo enemigo con sus puntos y un aro (apagado, el
// destruido); las tropas propias, el apoyo y tu aeronave. Las unidades del modo
// Mando las pone quien lo llama
function mapRoad(g, px, pz) {
  g.strokeStyle = '#4a4844';
  g.lineWidth = 3;
  g.beginPath();
  for (let z = ROAD_Z[0]; ; z = Math.min(ROAD_Z[1], z + 20)) {
    g[z > ROAD_Z[0] ? 'lineTo' : 'moveTo'](px(roadX(z)), pz(z));
    if (z >= ROAD_Z[1]) break;
  }
  g.stroke();
  g.lineWidth = 2; // (las secundarias)
  g.beginPath();
  for (const [x0, z0, x1, z1] of roadSegs) {
    g.moveTo(px(x0), pz(z0));
    g.lineTo(px(x1), pz(z1));
  }
  g.stroke();
}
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
  drawRelief(g, px, pz);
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
    mapRoad(g, px, pz);
    g.fillStyle = '#9aa3aa';
    for (const e of [{ x: CARRIER.x, z: CARRIER.z, len: CARRIER.len, beam: CARRIER.beam }, ...ESCORTS])
      g.fillRect(px(e.x - e.beam / 2), pz(e.z - e.len / 2), e.beam * k, e.len * k);
    g.strokeStyle = '#8fe07a';
    g.lineWidth = 2;
    g.strokeRect(px(CARRIER.x - CARRIER.beam / 2), pz(CARRIER.z - CARRIER.len / 2), CARRIER.beam * k, CARRIER.len * k);
  } else {
    mapRoad(g, px, pz);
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
  // la base enemiga, con su pista (§3.6)
  g.fillStyle = '#2f2e2b';
  g.fillRect(px(ERW.x - ERW.hx) - 1, pz(ERW.z - ERW.hz) - 1, ERW.hx * 2 * k + 2, ERW.hz * 2 * k + 2);
  g.fillStyle = '#9a978c';
  g.fillRect(px(EBASE.x - EBASE.hx), pz(EBASE.z - EBASE.hz), EBASE.hx * 2 * k, EBASE.hz * 2 * k);
  g.strokeStyle = '#ff5a4a';
  g.lineWidth = 2;
  g.strokeRect(px(EBASE.x - EBASE.hx), pz(EBASE.z - EBASE.hz), EBASE.hx * 2 * k, EBASE.hz * 2 * k);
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
  label(tr('BASE ENEMIGA'), px(EBASE.x), pz(EBASE.z + 40) + 15, '#ff8a7a');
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
  for (const f of fobs) drawFobFlag(g, px(f.x), pz(f.z), f.own, 1.3); // avanzadas (outposts.js)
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
  for (const [, units] of bySite) {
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
    g.beginPath();
    g.arc(cx, cy, 7, 0, 7);
    g.lineWidth = 1.5;
    g.strokeStyle = hasHost ? MAPCOL.host : col;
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
    // (lejos del frente, en el borde del mapa)
    const lim = v => THREE.MathUtils.clamp(v, -HALF + 30, HALF - 30);
    g.translate(px(lim(S.pos.x)), pz(lim(S.pos.z)));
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
const fmtDist = d => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);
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
// → spec.md §9.6 Valoración y progreso
// Valoración al cumplir la misión: ★ cumplida · ★ limpia (sin derribos, sin rehenes perdidos, sin
// daños civiles y con menos de CLEAN_DMG de daño recibido) · ★ completa (todos los secundarios)
const CLEAN_DMG = 100;
// → spec.md §9.6 Valoración y progreso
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
    newRecord = recordMission(MISSION.id, AIRCRAFT, missionTime, settings.diff, rating.stars);
    flashMsg('MISIÓN CUMPLIDA', C.grn, 3.5);
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'triangle', 0.05), i * 120));
  }
  if (endTimer > 0 && (endTimer -= dt) <= 0) openMenu('end', 'end');
}

// ---- Cambio de vehículo (T) ----
// → spec.md §8.3 Flota y relevo de aeronave (tecla T)
// En cualquier misión y en cualquier momento, T cambia de vehículo al instante, sin recargar la página: la
// física, el modelo, las armas y el panel pasan a los del otro (setVehicle, missions.js) y la misión sigue
// tal cual. Modo Mando (command.js, cmdSwap): la que dejas pasa a la IA con su orden (en reserva, vuelve a
// la base) y tomas una del otro tipo donde esté. Vuelo libre: la que dejas vuelve sola a la base (ferry.js)
// salvo que ya esté posada en ella; si la retomas antes de que llegue, sigue donde esté.
// T abre el menú de vehículos (menus.js, página «swap»): las tres aeronaves, en el orden de las fases, y los dos blindados
const SWAP_ORDER = ['f14', 'a10', 'apache', ...GROUND_TYPES];
// se puede cambiar (sin contar el menú abierto, que es desde donde se elige)
// (desde la vista de mando del modo Mando también, aunque tu unidad la lleve la IA: S.away)
const swapAllowed = () => !!MISSION && !missionDone && (!S.dead || S.away) && !S.autorot;
const canSwap = () => swapAllowed() && !menuMode;
// T: abre el menú para elegir aeronave
function openSwapMenu() {
  if (!canSwap()) return;
  openMenu('pause', 'swap');
  go('swap', swapFocus());
}
// → spec.md §8.3 Flota y relevo de aeronave (tecla T) · §14 Audio y radio
function swapAircraft(to) {
  if (!canSwap() || to === AIRCRAFT || !SWAP_ORDER.includes(to)) return;
  // modo Mando (command.js): no la que está destruida; la que dejas sigue con su orden
  if (!cmdCanTake(to)) return flashMsg(`${AC_SHORT[to]} EN REPARACIÓN`, C.yel, 2);
  const text = `RELEVO EN ${AC_SHORT[to]}${
    atBase || S.away
      ? ''
      : CMD && cmdYou()?.order.k !== 'base'
        ? ` · EL ${AC_SHORT[AIRCRAFT]} SIGUE CON SU ORDEN`
        : ` · EL ${AC_SHORT[AIRCRAFT]} VUELVE A LA BASE`
  }`;
  gunner.on = false;
  if (CMD) cmdSwap(to);
  else freeSwap(to);
  // lo que se tenía pulsado era para el otro vehículo
  keys.clear();
  vkeys.clear();
  Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
  // la dirección de la página, con el vehículo que llevas (la misión y el mapa, los mismos)
  history.replaceState(null, '', `${location.pathname}${location.search}#m=${MISSION.id}&a=${to}&s=${MAP_SEED}`);
  flashMsg(text, C.yel, 1.9); // < 2 s: sin radio, se dice aquí y como urgente
  radio(text, true);
}
// vuelo libre (sin modo Mando): la que dejas, al piloto automático (o en la base, si está posada en ella);
// la que tomas, donde esté si volvía a la base o, si no, en la base, reparada y rearmada
function freeSwap(to) {
  if (atBase) fleet[AIRCRAFT] = { where: 'base' };
  else {
    addFerry(AIRCRAFT, {
      pos: [S.pos.x, S.pos.y, S.pos.z],
      yaw: S.yaw,
      speed: PLANE ? S.speed : GROUND ? Math.abs(S.speed) : Math.hypot(S.vel.x, S.vel.z),
      vy: S.vy,
      phase: PLANE && S.onGround ? 'roll' : 'cruise',
      armor: S.armor,
      fuel: S.fuel,
      ammo: { ...ammo },
    });
    fleet[AIRCRAFT] = { where: 'rtb' };
  }
  const f = ferries.find(f => f.type === to);
  setVehicle(to);
  respawn();
  fleet[to] = { where: 'base' };
  if (f) {
    scene.remove(f.g);
    ferries.splice(ferries.indexOf(f), 1);
    S.pos.copy(f.pos);
    S.yaw = f.yaw;
    S.armor = f.armor ?? 100;
    S.fuel = f.fuel ?? 1;
    resetDamage();
    if (f.ammo) Object.assign(ammo, f.ammo);
    if (PLANE) {
      S.onGround = f.phase === 'roll';
      S.speed = S.onGround ? f.speed : Math.max(f.speed, P.minSpeed);
      if (S.onGround) S.pos.y = RW.y + 1.1;
      resetGear(); // (en vuelo, el tren arriba)
    } else if (GROUND) {
      // blindados: en el suelo, parado, con la torreta al frente
      S.pos.y = terrainH(S.pos.x, S.pos.z);
      S.tyaw = f.yaw;
    } else S.vel.set(-Math.sin(f.yaw) * f.speed, 0, -Math.cos(f.yaw) * f.speed);
  }
  camPos.set(S.pos.x + Math.sin(S.yaw) * 30, S.pos.y + 25, S.pos.z + Math.cos(S.yaw) * 30);
  camLook.copy(S.pos);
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
else flashMsg(MISSION.name.toUpperCase(), C.yel, 3);
// misión aleatoria: su tipo y lo que hay que hacer, al despegar
if (MISSION?.random)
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
