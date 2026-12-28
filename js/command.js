// APACHE · A-10 — Modo Mando: las cinco unidades a la vez, con órdenes desde un mapa
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MODO MANDO
// → spec.md §8.6 Modo Mando
// En las misiones (CMD, missions.js; no en el entrenamiento ni en el vuelo libre) tienes a tu mando una
// fuerza con varias unidades de cada tipo (CMD_FORCE): tú llevas una y las demás esperan en la base, en
// reserva, hasta que les das una orden en la vista de mando (tecla Y, u O: en pausa y con el PANEL en MISIÓN).
// Entonces salen y la IA las lleva, cada una con su orden; puedes tomar el mando de cualquiera donde esté
// y la que dejas sigue con su orden. Cada unidad tiene su blindaje, sus misiles (o proyectiles) y, las
// aeronaves, su combustible; si le faltan, o la dañan mucho, vuelve sola a la base, se rearma y sigue con
// su orden. El enemigo también les dispara (squadThreats): derribadas o destruidas, vuelven a estar en la
// base al cabo de CMD_REPAIR s.
// Estados: you (la llevas tú) · base (en reserva o rearmándose) · out (en misión; takeoff: despegando) ·
// rtb (volviendo a la base) · down (destruida, en reparación)
const CMD_COL = '#7fd8ff';
const CMD_MSLS = { apache: 8, a10: 6, f14: 6, m1a1: 30, m2: 7 }; // misiles (o proyectiles) por salida
const CMD_TIME = { apache: 420, a10: 480, f14: 420 }; // s de combustible por salida
const CMD_REPAIR = 60, // s en reparación tras ser derribada o destruida
  CMD_TURN = 20, // s en la base para rearmarse
  CMD_LOW = 30; // blindaje con el que vuelve a la base
// daño que recibe (el blindaje de cada una)
const CMD_ARMOR_K = { apache: 1, a10: 0.6, f14: 1, m1a1: 0.4, m2: 0.8 };
// radio en que ataca: alrededor de su zona (DEFENDER, ATACAR) o de lo que escolta (ESCOLTAR: ×0,7) o cubre
const CMD_R = { apache: 600, a10: 900, f14: 2500, m1a1: 450, m2: 400 };
// qué ataca antes, de lo que mejor se le da a lo que peor (cada puesto, como si estuviera un 35 % más lejos)
const CMD_RANK = {
  ...SUP_KINDS,
  m1a1: ['tanque', 'helicóptero', 'antiaéreo', 'soldado', 'camión', 'sam', 'radar'],
  m2: ['soldado', 'helicóptero', 'camión', 'antiaéreo', 'tanque', 'sam', 'radar'],
};
// la fuerza: cuántas unidades de cada tipo (una de las de tu tipo es la tuya)
const CMD_FORCE = { m1a1: 3, m2: 3, apache: 2, a10: 2, f14: 2 };
// una unidad: id «m2-2», n (su número dentro del tipo) y su nombre («M2·2»; si es la única, «M2»)
function cmdNewUnit(type, n) {
  const id = `${type}-${n}`;
  return Object.assign(wingUnit(type), {
    id,
    n,
    name: CMD_FORCE[type] > 1 ? `${AC_SHORT[type]}·${n}` : AC_SHORT[type],
    state: type === AIRCRAFT && n === 1 ? 'you' : 'base',
    order: { k: 'base' }, // en reserva
    stance: 'agresiva', // actitud (CMD_STANCES)
    goals: [], // a por qué va con LIBRE o ZONA (O + 1–8, CMD_CATS; vacío: TODO): una preferencia, no una orden
    armor: 100,
    msls: CMD_MSLS[type],
    time: CMD_TIME[type] ?? Infinity,
    wait: 0,
    downT: 0,
    models: [],
    stationV: { x: 0, z: 0 },
    mark: makeWingMark('cmdMark-' + id),
  });
}
const squad = CMD
  ? FLEET.flatMap(type => Array.from({ length: CMD_FORCE[type] }, (_, i) => cmdNewUnit(type, i + 1)))
  : [];
const cmdById = id => squad.find(u => u.id === id);
const cmdYou = () => squad.find(u => u.state === 'you');
const cmdUp = () => squad.filter(u => u.state === 'out');
// la unidad que llevas (o la última que llevaste, si estás en la vista de mando)
let cmdMine = cmdYou()?.id ?? null;
// → spec.md §8.6 Modo Mando
// la unidad con la que empezaste la misión: Y (CONTROL) sin nada elegido vuelve a ella, aunque
// luego hayas tomado los mandos de otra (si está destruida, a la que llevas). Viaja en el relevo
let cmdFirst = cmdMine;

// ---- órdenes ----
// k: libre · tareas (cats) · escolta (refs) · cubrir (refs) · atacar (site) · zona (x, z) · ir (x, z) · base
// (base: en la base, en reserva; cualquier otra orden la hace salir)
// refs: las unidades propias que escolta o cubre (la tuya incluida), por id
// cats: las tareas, tipos de blanco que busca por todo el frente (CMD_CATS)
const CMD_CATS = [
  { id: 'caza', name: 'CAZAS', kinds: ['caza'] },
  { id: 'heli', name: 'HELICÓPTEROS', kinds: ['helicóptero'] },
  { id: 'sam', name: 'SAM', kinds: ['sam'] },
  { id: 'radar', name: 'RADAR', kinds: ['radar'] },
  { id: 'aa', name: 'ANTIAÉREOS', kinds: ['antiaéreo'] },
  { id: 'tanque', name: 'TANQUES', kinds: ['tanque'] },
  { id: 'camion', name: 'CAMIONES', kinds: ['camión'] },
  { id: 'inf', name: 'INFANTERÍA', kinds: ['soldado'] },
];
const catKind = t => (t.fighter ? 'caza' : t.kind);
// las tareas que puede hacer cada unidad
const cmdCatsOf = u =>
  CMD_CATS.filter(c => (u.wp.air ? ['caza', 'heli'].includes(c.id) : c.kinds.some(k => u.wp.kinds.includes(k))));
// tareas por tipo (botón TAREAS POR TIPO): el A-10, el radar y los SAM; el Apache, los
// blindados; el F-14, los helicópteros y los cazas; el M1A1 y el M2, la infantería y los blindados
const CMD_TASKS = {
  a10: ['sam', 'radar'],
  apache: ['tanque', 'camion'],
  f14: ['caza', 'heli'],
  m1a1: ['inf', 'tanque', 'camion'],
  m2: ['inf', 'tanque', 'camion'],
};
// la zona de una orden (DEFENDER LA ZONA, IR o unas tareas con zona): las tareas la conservan
const cmdAreaOf = u => {
  const o = u.order;
  return o.k === 'zona' || o.k === 'ir' || (o.k === 'tareas' && o.x != null)
    ? { x: o.x, z: o.z, ...(o.r ? { r: o.r } : {}) }
    : {};
};
// el radio de acción en una zona (el círculo que se dibuja y lo que dice su orden): el que se marcó al
// darla (arrastrando con ZONA) o, si no, el de su tipo
const CMD_ZONE_R = [40, 2500];
const cmdZoneR = u => Math.round(u.order.r ?? CMD_R[u.type]);
const cmdTypeTasks = u => ({ k: 'tareas', cats: [...CMD_TASKS[u.type]], ...cmdAreaOf(u) });
// LIBRE y DEFENDER LA ZONA, con los OBJETIVOS de la unidad (los tipos elegidos con O: lo que puede de ellos):
// tareas de esos tipos, por todo el frente o en esa zona
function cmdWithGoal(u, o) {
  if (o.k !== 'libre' && o.k !== 'zona') return o;
  const cats = (u.goals ?? []).filter(c => cmdCatsOf(u).some(x => x.id === c));
  if (!cats.length) return o;
  return { k: 'tareas', cats, ...(o.k === 'zona' ? { x: o.x, z: o.z, ...(o.r ? { r: o.r } : {}) } : {}) };
}
function cmdOrder(u, o) {
  u.order = cmdWithGoal(u, { ...o });
  u.tgt = null;
  u.scanT = 0;
  u.hurtSaid = false;
}
// posición de una unidad propia (la tuya o la de la IA en misión), o null
function cmdPosOf(id) {
  const u = cmdById(id);
  if (u?.state === 'you') return S.dead ? null : { x: S.pos.x, z: S.pos.z, yaw: S.yaw };
  return u?.state === 'out' && !u.takeoff ? { x: u.pos.x, z: u.pos.z, yaw: u.yaw } : null;
}
function cmdCenter(refs) {
  const ps = refs.map(cmdPosOf).filter(Boolean);
  if (!ps.length) return null;
  return {
    x: ps.reduce((a, p) => a + p.x, 0) / ps.length,
    z: ps.reduce((a, p) => a + p.z, 0) / ps.length,
    yaw: ps[0].yaw,
  };
}
// ¿puede atacarlo? (el F-14, solo lo que vuela)
const cmdCan = (u, t) =>
  t.alive &&
  t.group.visible &&
  (u.wp.air ? !!t.fighter || t.kind === 'helicóptero' : !t.fighter && u.wp.kinds.includes(t.kind));
const cmdRank = (u, t) => {
  if (t.fighter) return 0;
  const i = CMD_RANK[u.type].indexOf(t.kind);
  return i < 0 ? 6 : i;
};
// el mejor blanco a menos de r de (cx, cz): el más cercano a ese punto según lo que mejor se le da, sin
// repetir el de otra unidad si hay otro; sigue con el que tenga mientras valga
function cmdPick(u, cx, cz, r, list = targets) {
  const dc = t => Math.hypot(t.group.position.x - cx, t.group.position.z - cz);
  if (u.tgt && cmdCan(u, u.tgt) && dc(u.tgt) < r * 1.3 && list.includes(u.tgt)) return u.tgt;
  let best = null,
    bs = Infinity;
  for (const t of list) {
    if (!cmdCan(u, t)) continue;
    const d = dc(t);
    if (d > r && !(u.wp.air && t.fighter && r > 2000)) continue;
    const s = d * (1 + 0.35 * cmdRank(u, t)) * (claimed(t, u) ? 1.6 : 1);
    if (s < bs) ((bs = s), (best = t));
  }
  return best;
}
// → spec.md §8.6 Modo Mando
// las defensas antiaéreas y su alcance (el de SQ_FIRE: el SAM, contra lo que vuela alto)
const CMD_AD = new Set(['sam', 'antiaéreo']),
  CMD_AD_R = { sam: 700, antiaéreo: 350 }; // (a escala del mapa, de 2,4 km: antes 1800 y 550)
const cmdSameSite = (x, site) => x.order.k === 'atacar' && x.order.site === site;
// ¿otra unidad (un blindado o un avión, no u) va a por ese complejo y puede con alguna de sus defensas?
const cmdAdKillers = (site, ad, u) =>
  squad.some(
    x => x !== u && x.state !== 'down' && (x.ground || x.plane) && cmdSameSite(x, site) && ad.some(t => cmdCan(x, t)),
  );
// rodear los alcances: si el camino recto de una aeronave a su blanco o su sitio cruza el alcance de un SAM
// o un antiaéreo (más 100 m) que no está en su destino, pasa por un punto a un lado de él (a 250 m del
// borde, por el lado del camino); el primero que cruza. Cada medio segundo; null si el camino está libre
function cmdDetour(u) {
  u.detour = null;
  if (u.ground) return;
  const dest = u.tgt?.alive ? u.tgt.group.position : u.station;
  if (!dest) return;
  const ax = u.pos.x,
    az = u.pos.z,
    bx = dest.x - ax,
    bz = dest.z - az,
    L = Math.hypot(bx, bz);
  if (L < 200) return;
  let first = Infinity;
  for (const t of targets) {
    if (!t.alive || !CMD_AD.has(t.kind)) continue;
    const r = CMD_AD_R[t.kind] + 100,
      cx = t.group.position.x,
      cz = t.group.position.z;
    if (Math.hypot(dest.x - cx, dest.z - cz) < r + 100 || Math.hypot(ax - cx, az - cz) < r) continue; // (su destino, o ya dentro)
    const k = THREE.MathUtils.clamp(((cx - ax) * bx + (cz - az) * bz) / (L * L), 0, 1),
      px = ax + bx * k,
      pz = az + bz * k;
    if (Math.hypot(cx - px, cz - pz) >= r || k * L >= first) continue;
    first = k * L;
    let nx = px - cx,
      nz = pz - cz,
      nd = Math.hypot(nx, nz);
    if (nd < 1) ((nx = -bz), (nz = bx), (nd = L));
    u.detour = { x: cx + (nx / nd) * (r + 250), z: cz + (nz / nd) * (r + 250) };
  }
}
// unidades vivas de un complejo (sin rehenes)
const siteUnits = site => targets.filter(t => siteOf(t) === site && t.alive && t.kind !== 'rehén');
// El grupo en que las cuenta el Mando es el que se ve en el mapa: el mando enemigo manda unidades de un
// complejo a otro (tactics.js), y la que se separa más de SITE_GAP m del grueso del suyo cuenta aparte
// (t.cs), o en el grupo junto al que esté. Las que vuelan siguen siempre con el suyo
const SITE_GAP = 180,
  SITE_JOIN = 100;
const siteOf = t => t.cs ?? t.site;
// El nombre de un grupo dice lo que es: lo que tiene, lo más peligroso primero («LANZADERA SAM, ANTIAÉREO»;
// max: cuántos tipos como mucho). Solo los sitios fijos llevan delante el suyo («BASE ENEMIGA»)
const SITE_PLACES = new Set(['fortress', 'refinery', 'hq', 'compoundA', 'compoundB']);
const sitePlace = site => {
  const t = siteUnits(site).find(t => t.site === site && SITE_PLACES.has(t.grp));
  return t ? tr(GROUP_INFO[t.grp]).toUpperCase() : '';
};
function siteWhat(site, max = Infinity) {
  const kinds = {};
  for (const t of siteUnits(site)) kinds[catKind(t)] = (kinds[catKind(t)] ?? 0) + 1;
  const l = Object.entries(kinds).sort((a, b) => (TAC_THREAT[b[0]] ?? 1) - (TAC_THREAT[a[0]] ?? 1));
  return (
    l
      .slice(0, max)
      .map(([k, n]) => `${tr(SINGULAR[k] ?? k).toUpperCase()}${n > 1 ? ` ×${n}` : ''}`)
      .join(', ') + (l.length > max ? '…' : '')
  );
}
const siteName = site => sitePlace(site) || siteWhat(site, 2) || tr('OBJETIVO').toUpperCase();
let regroupT = 0;
function regroupSites(dt) {
  if ((regroupT -= dt) > 0) return;
  regroupT = 1;
  const by = new Map(),
    all = targets.filter(t => t.alive && t.site != null && !t.host && t.kind !== 'rehén' && !foeAir(t)),
    gap = (a, b) => Math.hypot(a.group.position.x - b.group.position.x, a.group.position.z - b.group.position.z);
  for (const t of all) by.set(siteOf(t), [...(by.get(siteOf(t)) ?? []), t]);
  for (const [site, units] of by) {
    // los trozos del grupo: cada unidad, con las que tiene a menos de SITE_GAP
    const parts = [],
      left = new Set(units);
    for (const t of units) {
      if (!left.delete(t)) continue;
      const part = [t];
      for (const a of part) for (const b of left) if (gap(a, b) < SITE_GAP) (left.delete(b), part.push(b));
      parts.push(part);
    }
    // el grueso (el de más unidades) se queda con el grupo
    parts.sort((a, b) => b.length - a.length);
    parts.forEach((part, i) => {
      // un destacamento ya parado junto a otro grupo, a él
      const moving = part.some(t => t.sup || t.mover || t.speed),
        near =
          (i || !part.some(t => t.site === site)) &&
          !moving &&
          all.find(o => siteOf(o) !== site && !o.sup && !o.mover && !o.speed && part.some(t => gap(t, o) < SITE_JOIN));
      if (!i && !near) return;
      const to = near ? siteOf(near) : nextSite++;
      for (const t of part) t.cs = to;
    });
  }
}
function siteCenterOf(site) {
  const l = siteUnits(site);
  if (!l.length) return null;
  return {
    x: l.reduce((a, t) => a + t.group.position.x, 0) / l.length,
    z: l.reduce((a, t) => a + t.group.position.z, 0) / l.length,
  };
}
// punto de un hueco alrededor de c (sx a la derecha, sz detrás, según su rumbo)
function cmdSlot(u, c, sx, sz) {
  const cs = Math.cos(c.yaw),
    sn = Math.sin(c.yaw);
  u.stationV.x = c.x + sx * cs + sz * sn;
  u.stationV.z = c.z - sx * sn + sz * cs;
  return u.stationV;
}
const cmdStation = (u, x, z) => ((u.stationV.x = x), (u.stationV.z = z), u.stationV);
// su sitio en una zona que comparte con otras (same: las que van al mismo sitio): repartidas en corro
// alrededor del centro (las de tierra y las que vuelan, cada grupo en su corro), no amontonadas en él
function cmdRingSlot(u, cx, cz, R, same) {
  const mates = squad.filter(x => (x === u || x.state === 'out') && x.ground === u.ground && same(x)),
    n = mates.length,
    i = Math.max(0, mates.indexOf(u));
  if (n < 2) return cmdStation(u, cx, cz);
  const r = THREE.MathUtils.clamp((u.ground ? 22 : 70) * n, u.ground ? 40 : 150, R * 0.4),
    a = (i / n) * Math.PI * 2 + (u.ground ? 0 : Math.PI / n);
  return cmdStation(u, cx + Math.sin(a) * r, cz - Math.cos(a) * r);
}
const cmdSameZone = o => x =>
  (x.order.k === 'zona' || x.order.k === 'tareas') &&
  x.order.x != null &&
  Math.abs(x.order.x - o.x) < 1 &&
  Math.abs(x.order.z - o.z) < 1;
// el frente por defecto: las tropas propias o, si no, al norte de la base
const cmdFront = () => troopsCenter() ?? { x: BASE.x, z: ENEMY_MAX_Z + 70 };

// las del mismo tipo de vehículo (blindados, helicópteros, aviones) con la misma orden: su puesto entre
// ellas (slotI de slotN), para ir en cuña (IR y ATACAR: wedge) y repartirse al atacar (wingman.js)
const cmdOrderKey = o =>
  `${o.k}:${o.site ?? ''}:${o.refs?.join() ?? ''}:${o.x != null ? `${Math.round(o.x)},${Math.round(o.z)}` : ''}`;
function cmdFormation(u) {
  const k = cmdOrderKey(u.order),
    mates = squad.filter(
      x => x.ground === u.ground && x.plane === u.plane && x.state === 'out' && cmdOrderKey(x.order) === k,
    );
  u.slotI = Math.max(0, mates.indexOf(u));
  u.slotN = mates.length;
  u.wedge = u.order.k === 'ir' || u.order.k === 'atacar';
}
// → spec.md §8.6 Modo Mando
// órdenes encadenadas: Mayús + clic derecho (o Mayús + Intro en la cruz) añade la orden como un paso
// más (u.queue) a las que tienen una que se acaba (IR, al llegar; ATACAR, al destruirlo); se dibujan
// como una ruta con su número. Una orden sin Mayús las borra
const CMD_CHAINS = new Set(['ir', 'atacar']);
function cmdNextStep(u) {
  cmdOrder(u, u.queue.shift());
  if (msgT <= 0) flashMsg(`${u.name}: ${cmdOrderTxt(u)}`, CMD_COL, 1.8, false);
  return cmdThink(u);
}
// ¿es una amenaza para ella? lo que puede dispararle (SQ_FIRE: ni camiones ni radares, que no van armados;
// los tanques y la infantería, a las aeronaves, solo a las que van a ras de suelo: no cuentan)
const cmdThreat = (u, t) =>
  !!SQ_FIRE[catKind(t)]?.some(f => f.vs === 'any' || (u.ground ? f.vs === 'gnd' : f.vs === 'air' || f.vs === 'high'));
// defenderse: lo que tenga a menos de 0,6 × su alcance; con OBJETIVOS, solo sus tipos y las amenazas
function cmdSelfPick(u) {
  const list = u.goals?.length
    ? targets.filter(t => CMD_CATS.some(c => u.goals.includes(c.id) && c.kinds.includes(catKind(t))) || cmdThreat(u, t))
    : targets;
  return cmdPick(u, u.pos.x, u.pos.z, u.wp.range * 0.6, list);
}
// decide blanco (tgt) y adónde va sin blanco (station) según su orden; cada medio segundo
function cmdThink(u) {
  const o = u.order,
    R = CMD_R[u.type],
    self = () => cmdSelfPick(u);
  let c;
  if (o.k === 'tareas') {
    // sus tareas: el blanco de esos tipos más cercano a ella, por todo el frente o, si tiene zona, dentro de
    // ella (su radio de acción); sin ninguno, se defiende y espera en su sitio de la zona o del frente
    const kinds = CMD_CATS.filter(x => o.cats.includes(x.id)).flatMap(x => x.kinds),
      area = o.x != null,
      Rz = cmdZoneR(u),
      list = targets.filter(
        t =>
          kinds.includes(catKind(t)) &&
          cmdCan(u, t) &&
          (!area || Math.hypot(t.group.position.x - o.x, t.group.position.z - o.z) < Rz),
      );
    u.tgt = (list.length ? cmdPick(u, area ? o.x : u.pos.x, area ? o.z : u.pos.z, 1e5, list) : null) ?? self();
    if (!list.length && !o.empty && msgT <= 0) {
      o.empty = true;
      flashMsg(`${u.name}: SIN BLANCOS DE MIS TAREAS`, CMD_COL, 2);
    } else if (list.length) o.empty = false;
    if (area) u.station = cmdRingSlot(u, o.x, o.z, Rz, cmdSameZone(o));
    else {
      const f = cmdFront();
      u.station = cmdRingSlot(u, f.x, f.z, 600, x => x.order.k === 'tareas' && x.order.x == null);
    }
  } else if (o.k === 'atacar') {
    const list = siteUnits(o.site);
    if (!list.some(t => cmdCan(u, t)) && u.queue?.length) return cmdNextStep(u);
    if (!list.some(t => cmdCan(u, t))) {
      // destruido (o ya no le queda nada que pueda atacar): lo que se le dijo al enviarla (AL TERMINAR,
      // after: esperar órdenes allí o volver a la base) o, en una orden de antes, defender la zona
      if (o.after === 'base') {
        cmdOrder(u, { k: 'base' });
        if (msgT <= 0) flashMsg(`${u.name}: OBJETIVO CUMPLIDO · VUELVO A LA BASE`, CMD_COL, 2.5);
        return;
      }
      if (o.after === 'wait') cmdOrder(u, { k: 'ir', x: u.pos.x, z: u.pos.z, wait: true });
      else cmdOrder(u, { k: 'zona', x: o.x, z: o.z });
      if (msgT <= 0)
        flashMsg(`${u.name}: OBJETIVO CUMPLIDO · ${o.after ? 'ESPERO ÓRDENES' : 'DEFIENDO LA ZONA'}`, CMD_COL, 2.5);
      return cmdThink(u);
    }
    const sc = siteCenterOf(o.site);
    if (sc) ((o.x = sc.x), (o.z = sc.z));
    const can = list.filter(t => cmdCan(u, t)),
      ad = list.filter(t => CMD_AD.has(t.kind));
    // primero las defensas antiaéreas, si van aeronaves a por él: los blindados y los aviones, a por ellas;
    // los helicópteros, si otra (blindado o avión) puede con ellas, esperan fuera de su alcance
    const air = squad.some(x => x.state !== 'down' && !x.ground && !x.wp.air && cmdSameSite(x, o.site));
    if (air && ad.length && !u.ground && !u.plane && cmdAdKillers(o.site, ad, u)) {
      u.tgt = self();
      const R =
          ad.reduce(
            (m, t) => Math.max(m, Math.hypot(t.group.position.x - o.x, t.group.position.z - o.z) + CMD_AD_R[t.kind]),
            0,
          ) + 200,
        dx = u.pos.x - o.x,
        dz = u.pos.z - o.z,
        d = Math.hypot(dx, dz) || 1;
      u.station = cmdStation(u, o.x + (dx / d) * R, o.z + (dz / d) * R);
      if (!u.adWait && msgT <= 0) flashMsg(`${u.name}: ESPERO A QUE CAIGAN LAS DEFENSAS`, CMD_COL, 2.5);
      u.adWait = true;
      return cmdFormation(u);
    }
    u.adWait = false;
    const first = air ? can.filter(t => CMD_AD.has(t.kind)) : [];
    u.tgt = cmdPick(u, u.pos.x, u.pos.z, 1e5, first.length ? first : can);
    u.station = cmdStation(u, o.x, o.z);
  } else if (o.k === 'zona') {
    u.tgt = cmdPick(u, o.x, o.z, cmdZoneR(u)) ?? self();
    u.station = cmdRingSlot(u, o.x, o.z, cmdZoneR(u), cmdSameZone(o));
  } else if (o.k === 'ir') {
    if (u.queue?.length && Math.hypot(u.pos.x - o.x, u.pos.z - o.z) < (u.ground ? 30 : u.plane ? 800 : 80))
      return cmdNextStep(u);
    u.tgt = self();
    u.station = cmdStation(u, o.x, o.z);
  } else if ((o.k === 'escolta' || o.k === 'cubrir') && (c = cmdCenter(o.refs.filter(r => r !== u.id)))) {
    const esc = o.k === 'escolta';
    u.tgt = cmdPick(u, c.x, c.z, R * (esc ? 0.7 : 1)) ?? self();
    // su sitio: a un lado y detrás (las que escoltan lo mismo, por turnos a cada lado)
    const mates = squad.filter(x => x.order.k === o.k && x.order.refs?.join() === o.refs.join()),
      i = mates.indexOf(u),
      side = i % 2 ? -1 : 1;
    u.station = u.plane
      ? cmdStation(u, c.x, c.z) // los aviones, en círculo alrededor
      : u.ground
        ? cmdSlot(u, c, side * (esc ? 12 : 22), esc ? 14 + i * 6 : 45)
        : cmdSlot(u, c, side * (esc ? 25 : 40), esc ? 35 : 140);
  } else {
    // libre (o lo que escolta no está en misión): como el apoyo, por todo el frente
    u.tgt = cmdPick(u, u.pos.x, u.pos.z, u.wp.air ? 1e5 : 2500);
    const f = u.wp.air && !S.dead && !atBase ? S.pos : cmdFront();
    u.station = cmdStation(u, f.x, f.z);
  }
  // la actitud (salvo con ATACAR, que es atacar): defensiva, solo lo que tiene encima; sin disparar, nada
  if (o.k !== 'atacar') {
    if (u.stance === 'callada') u.tgt = null;
    else if (u.stance === 'defensiva') u.tgt = self();
  }
  cmdFormation(u);
  if (u.tgt && u.tgt !== u.said && msgT <= 0 && o.k !== 'libre') {
    u.said = u.tgt;
    flashMsg(`${u.name}: ATACO ${tr(SINGULAR[u.tgt.kind] ?? u.tgt.kind).toUpperCase()}`, CMD_COL, 1.8, false);
  }
}

// ---- salidas y regreso ----
function cmdModel(u) {
  let m = u.models.find(m => !ferries.some(f => f.g === m.g));
  if (!m) u.models.push((m = ferryModel(u.type)));
  Object.assign(u, m);
  scene.add(u.g);
}
// sale de la base: los aviones desde la cabecera de la pista, el Apache del helipuerto y los blindados de
// su parque, a cada lado del recuadro
// sitio de salida de cada blindado: en fila delante del parque (de 7 en 7 m)
function cmdGate(u) {
  const i = squad.filter(x => x.ground).indexOf(u);
  return { x: DEPOT.x + ((i % 6) - 2.5) * 7, z: DEPOT.z - 6 - Math.floor(i / 6) * 9 };
}
// ¿está libre su salida? (la pista, de uno en uno y no contigo en ella; el helipuerto y el sitio de
// cada blindado, sin nadie encima)
function cmdGateFree(u) {
  const near = (x, z, r) =>
    squad.some(o => o !== u && o.state === 'out' && Math.hypot(o.pos.x - x, o.pos.z - z) < r) ||
    (!S.dead && Math.hypot(S.pos.x - x, S.pos.z - z) < r);
  if (u.plane) return !squad.some(o => o.plane && o.state === 'out' && o.takeoff) && !(PLANE && S.onGround && !S.dead);
  if (u.ground) {
    const g = cmdGate(u);
    return !near(g.x, g.z, 5);
  }
  return (
    !squad.some(o => o !== u && !o.plane && !o.ground && o.state === 'out' && o.takeoff) && !near(BASE.x, BASE.z, 8)
  );
}
function cmdLaunch(u) {
  cmdModel(u);
  const g = u.ground && cmdGate(u);
  u.pos = u.ground
    ? new THREE.Vector3(g.x, 0, g.z)
    : u.plane
      ? new THREE.Vector3(RW.x, RW.y + 1.1, RW.z + RW.len / 2 - 25)
      : new THREE.Vector3(BASE.x, BASE_Y + 1.5, BASE.z);
  Object.assign(u, { vel: new THREE.Vector3(), yaw: 0, roll: 0, speed: 0, run: 'run', mslCd: 3, tgt: null });
  Object.assign(u, { state: 'out', on: true, takeoff: !u.ground, armor: 100, msls: CMD_MSLS[u.type] });
  u.time = CMD_TIME[u.type] ?? Infinity;
  u.hurtSaid = false;
  u.scanT = 0;
}
// adónde vuelve cada una: los blindados a su parque; las aeronaves, a la base
const cmdHome = u => (u.ground ? cmdGate(u) : u.plane ? { x: RW.x, z: RW.z } : BASE);
function cmdReturn(u, why) {
  if (why && msgT <= 0) flashMsg(`${u.name}: VUELVO A LA BASE${why === 'ORDEN' ? '' : ` · ${why}`}`, CMD_COL, 2.5);
  const h = cmdHome(u);
  Object.assign(u, { state: 'rtb', tgt: null, wedge: false });
  u.station = cmdStation(u, h.x, h.z);
}
// → spec.md §8.6 Modo Mando
// retirada con cabeza (blindados volviendo): si un enemigo de tierra la tiene a tiro (tanque 380 m,
// antiaéreo 300, infantería 110, con línea libre), va a la cobertura más cercana (a menos de 60 m, que no
// la aleje de casa) que la tape de él y, desde allí, a la siguiente; sin ninguna, se aleja de él camino
// de casa (80 m). Sin amenaza, derecha a casa
const CMD_GTHREAT = { tanque: 380, antiaéreo: 300, soldado: 110 };
function cmdGroundThreat(u) {
  let best = null,
    bd = Infinity;
  for (const t of targets) {
    const r = t.alive && CMD_GTHREAT[t.kind];
    if (!r) continue;
    const p = t.group.position,
      d = Math.hypot(p.x - u.pos.x, p.z - u.pos.z);
    if (d < r && d < bd && !sightBlocked(p.x, p.z, 2.2, u.pos.x, u.pos.z, 1.5, 3, 3, 3)) ((bd = d), (best = p));
  }
  return best;
}
function cmdRetreat(u, h) {
  const th = cmdGroundThreat(u);
  if (!th) return (u.station = cmdStation(u, h.x, h.z));
  const dh = Math.hypot(u.pos.x - h.x, u.pos.z - h.z),
    c = coverPoint(u.pos.x, u.pos.z, 60, 2, th, 5);
  if (c && Math.hypot(c.x - h.x, c.z - h.z) < dh + 10 && Math.hypot(c.x - u.pos.x, c.z - u.pos.z) > 6)
    return (u.station = cmdStation(u, c.x, c.z));
  const ax = u.pos.x - th.x,
    az = u.pos.z - th.z,
    ad = Math.hypot(ax, az) || 1,
    dx = (ax / ad) * 0.6 + ((h.x - u.pos.x) / (dh || 1)) * 0.4,
    dz = (az / ad) * 0.6 + ((h.z - u.pos.z) / (dh || 1)) * 0.4,
    dd = Math.hypot(dx, dz) || 1;
  u.station = cmdStation(u, u.pos.x + (dx / dd) * 80, u.pos.z + (dz / dd) * 80);
}
// en la base: se quita del campo y se rearma (si no tiene que quedarse, vuelve a salir al cabo de CMD_TURN s)
function cmdLand(u) {
  scene.remove(u.g);
  Object.assign(u, { state: 'base', on: false, wait: CMD_TURN, armor: 100, msls: CMD_MSLS[u.type] });
  u.time = CMD_TIME[u.type] ?? Infinity;
}
// derribada o destruida: explota y vuelve a estar en la base, reparada, al cabo de CMD_REPAIR s
function cmdDown(u) {
  explode(u.pos.clone(), u.ground ? 1.6 : 1.3, false);
  scene.remove(u.g);
  Object.assign(u, { state: 'down', on: false, tgt: null, downT: CMD_REPAIR, armor: 0 });
  flashMsg(`${u.name} ${u.ground ? 'DESTRUIDO' : 'DERRIBADO'} · EN LA BASE EN ${CMD_REPAIR} s`, C.red, 3);
}

function cmdStep(dt) {
  if (!CMD) return;
  regroupSites(dt);
  cmdAutoStep(dt);
  for (const u of squad) cmdUnitStep(u, dt);
  sqMissilesStep(dt);
  if (!missionDone) squadThreats(dt);
}
// → spec.md §15.3 Pantalla táctil
// en el móvil no hay vista de mando: la fuerza va sola. Cada 3 s, las unidades en reserva salen a sus
// TAREAS POR TIPO por todo el frente, escalonadas
let cmdAutoT = 0;
function cmdAutoStep(dt) {
  if (!MOBILE || missionDone || (cmdAutoT -= dt) > 0) return;
  cmdAutoT = 3;
  let k = 0;
  for (const u of squad) {
    if (u.state === 'you' || u.state === 'down' || u.order.k !== 'base') continue;
    cmdOrder(u, { k: 'tareas', cats: [...CMD_TASKS[u.type]] });
    u.queue = [];
    if (u.state === 'base') u.wait = Math.min(u.wait, k++ * 1.2);
  }
}
function cmdUnitStep(u, dt) {
  wingMissilesStep(u, dt); // los misiles que siguen en el aire
  u.on = u.state === 'out' || u.state === 'rtb';
  if (u.state === 'you') return;
  if (u.state === 'down') {
    if ((u.downT -= dt) <= 0) {
      Object.assign(u, { state: 'base', wait: 0, armor: 100 });
      flashMsg(`${u.name} REPARADO EN LA BASE`, CMD_COL, 2.5);
    }
    return;
  }
  if (u.state === 'rtb') {
    // de vuelta: vuela (o rueda) hasta la base y allí se quita del campo
    const h = cmdHome(u);
    if (Math.hypot(u.pos.x - h.x, u.pos.z - h.z) < (u.plane ? 750 : u.ground ? 12 : 30)) return cmdLand(u); // (los aviones vuelan en círculo de 600 m)
    u.tgt = null;
    if ((u.scanT -= dt) <= 0) {
      u.scanT = 0.5;
      if (u.ground) cmdRetreat(u, h);
      cmdDetour(u);
    }
    return wingFly(u, dt);
  }
  if (u.state === 'base') {
    if (missionDone || u.order.k === 'base' || (u.wait -= dt) > 0) return;
    if (!cmdGateFree(u)) return;
    return cmdLaunch(u);
  }
  // en misión
  if (u.takeoff) return supportTakeoff(u, dt);
  if (!u.ground) u.time -= dt;
  const why = missionDone
    ? ''
    : u.order.k === 'base'
      ? 'ORDEN'
      : u.armor < CMD_LOW
        ? 'DAÑADO'
        : u.msls <= 0
          ? 'SIN MUNICIÓN'
          : u.time <= 0
            ? 'SIN COMBUSTIBLE'
            : null;
  if (why !== null) return cmdReturn(u, why);
  if ((u.scanT -= dt) <= 0) {
    u.scanT = 0.5;
    cmdThink(u);
    cmdDetour(u);
  }
  wingFly(u, dt);
}

// ---- el enemigo contra las unidades de la IA ----
// Cada tipo de enemigo, contra qué (vs: gnd blindados · air aeronaves · low aeronaves a menos de 14 m del
// suelo · high a más de 25 m · any todas), a qué distancia, cada cuánto y con qué daño; msl: misil guiado
// (su velocidad máxima); los: solo con línea de tiro libre (las rocas y los edificios cubren); rpg: solo
// los soldados con lanzacohetes (uno de cada tres)
const SQ_FIRE = {
  tanque: [
    { vs: 'gnd', range: 380, cd: 6, dmg: 22, speed: 220, spread: 0.006, y: 2.2, shell: true, los: true },
    { vs: 'low', range: 75, cd: 6, dmg: 14, speed: 95, spread: 0.015, y: 2.2, shell: true },
  ],
  antiaéreo: [
    { vs: 'air', range: 350, cd: 0.8, dmg: 3, speed: 300, spread: 0.03, y: 2.6 },
    { vs: 'gnd', range: 300, cd: 1.2, dmg: 3, speed: 200, spread: 0.03, y: 2.6, los: true },
  ],
  soldado: [
    { vs: 'gnd', range: 110, cd: 9, dmg: 18, msl: 75, y: 1.5, los: true, rpg: true },
    { vs: 'low', range: 110, cd: 2.5, dmg: 1, speed: 110, spread: 0.07, y: 1.3 },
  ],
  helicóptero: [
    { vs: 'any', range: 300, cd: 1.6, dmg: 3, speed: 160, spread: 0.04, y: -0.8 },
    { vs: 'gnd', range: 450, cd: 12, dmg: 30, msl: 85, y: -0.8 },
  ],
  sam: [{ vs: 'high', range: 700, cd: 14, dmg: 45, msl: 180, y: 3 }],
  caza: [{ vs: 'air', range: 900, cd: 12, dmg: 40, msl: 230, y: 0 }],
};
const sqAgl = u => u.pos.y - groundHeightAt(u.pos.x, u.pos.z, 0);
function sqMatch(vs, u) {
  if (vs === 'any') return true;
  if (vs === 'gnd') return u.ground;
  if (u.ground) return false;
  return vs === 'air' || (vs === 'low' ? sqAgl(u) < 14 : sqAgl(u) > 25);
}
// ¿línea libre de a (a la altura ha) a b (a hb sobre el suelo)? muestras cada 2 m
function losTo(a, ha, b, hb) {
  return !sightBlocked(a.x, a.z, ha, b.x, b.z, b.y + hb, 2, 3, 3);
}
// envoltorio para enemyShoot (enemies.js): las balas dirigidas a la unidad le hacen daño
const sqWrap = u =>
  (u.wrap ??= {
    get pos() {
      return u.pos;
    },
    get vel() {
      return u.vel;
    },
    hy: u.ground ? 1.2 : 0,
    get alive() {
      return u.state === 'out';
    },
    hit: d => cmdHit(u, d),
  });
function cmdHit(u, dmg) {
  if (u.state !== 'out') return;
  dmg *= D().dmg * (u.ground && dmg < 5 ? 0.1 : CMD_ARMOR_K[u.type]);
  u.armor -= dmg;
  for (let i = 0; i < 4; i++)
    emit(fire, u.pos, randomDir(_v).multiplyScalar(6), 0.25, 0.4, 0.1, 1, [1, 0.9, 0.5], [1, 0.4, 0.1], 15);
  if (u.armor <= 0) return cmdDown(u);
  if (u.armor < 60 && !u.hurtSaid && msgT <= 0) {
    u.hurtSaid = true;
    flashMsg(`${u.name}: ME HAN DADO · BLINDAJE ${Math.round(u.armor)} %`, C.yel, 2.5);
  }
}
const _sq = new THREE.Vector3(),
  _sq2 = new THREE.Vector3();
function squadThreats(dt) {
  const list = squad.filter(u => u.state === 'out' && !u.takeoff);
  if (!list.length || trainPassive()) return;
  for (const t of targets) {
    if (!t.alive || !t.group.visible) continue;
    const prof = SQ_FIRE[t.fighter ? 'caza' : t.kind];
    if (!prof || holdFire(t)) continue;
    const cds = (t.sqCd ??= prof.map(() => 1 + Math.random() * 3)),
      gp = t.group.position;
    for (let i = 0; i < prof.length; i++) {
      const f = prof[i];
      if ((cds[i] -= dt) > 0) continue;
      if (f.rpg && !(t.rpg ??= Math.random() < 0.35)) {
        cds[i] = 1e9;
        continue;
      }
      let best = null,
        bd = f.range * D().see;
      for (const u of list) {
        if (!sqMatch(f.vs, u)) continue;
        const d = gp.distanceTo(u.pos);
        if (d < bd) ((bd = d), (best = u));
      }
      _sq.copy(gp);
      _sq.y += f.y;
      if (!best || (f.los && !losTo(_sq, _sq.y, best.pos, best.ground ? 1.6 : 0))) {
        cds[i] = 0.5;
        continue;
      }
      cds[i] = f.cd * (0.8 + Math.random() * 0.4) * D().rate;
      if (t.turret && t.kind === 'tanque')
        t.turret.rotation.y = Math.atan2(-(best.pos.x - gp.x), -(best.pos.z - gp.z)) - t.group.rotation.y;
      if (f.msl) sqLaunch(_sq, best, f);
      else enemyShoot(_sq, f.speed, f.spread * D().acc, f.dmg, !!f.shell, sqWrap(best));
    }
  }
}
// misiles (y cohetes) enemigos contra las unidades de la IA: las aeronaves sueltan bengalas y engañan
// a casi la mitad
const sqMsls = [];
function sqLaunch(from, u, f) {
  const obj = new THREE.Group();
  samMissileMesh(obj);
  obj.scale.setScalar(f.rpg ? 0.5 : 0.8);
  obj.position.copy(from);
  scene.add(obj);
  const decoy = !u.ground && Math.random() < 0.45;
  if (decoy)
    for (const k of [-1, 1])
      flares.push({
        pos: u.pos.clone(),
        vel: u.vel
          .clone()
          .multiplyScalar(0.4)
          .add(_sq2.set(k * 7, -3, rv(4))),
        life: 3.2,
      });
  sqMsls.push({
    obj,
    u,
    v: _sq2
      .subVectors(u.pos, from)
      .normalize()
      .multiplyScalar(f.msl * 0.5)
      .clone(),
    max: f.msl,
    dmg: f.dmg,
    life: f.rpg ? 3 : 9,
    turn: f.rpg ? 0.6 : 3,
    decoy: decoy ? 0.6 + Math.random() : -1,
  });
}
function sqMissilesStep(dt) {
  for (let i = sqMsls.length - 1; i >= 0; i--) {
    const m = sqMsls[i],
      p = m.obj.position;
    m.life -= dt;
    // guiado hacia la unidad (si no la han engañado las bengalas)
    if (m.decoy < 0 || (m.decoy -= dt) > 0) {
      _sq.copy(m.u.pos);
      _sq.y += m.u.ground ? 1.2 : 0;
      _sq.sub(p).normalize().multiplyScalar(m.max);
      m.v.lerp(_sq, Math.min(1, dt * m.turn));
    }
    m.v.setLength(Math.min(m.max, m.v.length() + 40 * dt));
    p.addScaledVector(m.v, dt);
    m.obj.lookAt(_sq2.copy(p).add(m.v));
    if (Math.random() < 0.6) emit(smoke, p, _sq2.set(rv(0.5), rv(0.5), rv(0.5)), 1.2, 0.5, 2, 0.4, [0.8, 0.8, 0.8]);
    const hit = m.decoy < 0 && m.u.state === 'out' && p.distanceTo(m.u.pos) < 4,
      ground = p.y <= groundHeightAt(p.x, p.z, 0) + 0.2;
    if (hit || ground || m.life <= 0) {
      explode(p.clone(), 0.8, false);
      if (hit) cmdHit(m.u, m.dmg);
      scene.remove(m.obj);
      sqMsls.splice(i, 1);
    }
  }
}

// los blindados de la IA no se atraviesan entre sí ni contigo (groundCell, armor.js); self: quién mira
function cmdBlocks(x, z, r, self) {
  for (const u of squad)
    if (
      u !== self &&
      u.ground &&
      (u.state === 'out' || u.state === 'rtb') &&
      Math.hypot(u.pos.x - x, u.pos.z - z) < 3.4 + r
    )
      return true;
  return !!self && GROUND && !S.dead && Math.hypot(S.pos.x - x, S.pos.z - z) < 3.4 + r;
}

// ---- relevo con T (objectives.js) ----
// fracción de munición que te queda (sin el cañón ni las bengalas)
function ammoFrac() {
  const ks = Object.keys(AMMO_MAX).filter(k => k !== 'gun' && k !== 'flare');
  return ks.reduce((a, k) => a + ammo[k] / AMMO_MAX[k], 0) / Math.max(1, ks.length);
}
// la que tomas de un tipo (con T): la elegida en la vista de mando o, si no, una en el campo, una que
// vuelve o una de la base (no una destruida)
let cmdTakeId = null;
// ¿se puede tomar? (no si están destruidas todas las de ese tipo)
const cmdCanTake = type => !CMD || squad.some(u => u.type === type && u.state !== 'down');
// → spec.md §8.3 Flota y relevo de aeronave (tecla T)
// T con otro tipo (swapAircraft, objectives.js), al instante: la tuya pasa a la IA con su orden (en reserva,
// vuelve a la base; posada en la base, se queda) y tomas la otra donde esté, como esté
function cmdSwap(to) {
  const mine = cmdYou(),
    reserve = mine?.order.k === 'base';
  cmdLeave();
  if (mine?.state === 'out' && reserve) {
    cmdOrder(mine, { k: 'base' });
    cmdReturn(mine, '');
  }
  const of = squad.filter(u => u.type === to && u.state !== 'down'),
    u =
      of.find(u => u.id === cmdTakeId) ??
      of.find(u => u.state === 'out') ??
      of.find(u => u.state === 'rtb') ??
      of.find(u => u.state === 'base');
  cmdTakeId = null;
  setVehicle(to);
  cmdTakeBack(u);
}
// tu munición, en la fracción que le quedaba a la unidad que tomas
function cmdAmmo(frac) {
  for (const k of Object.keys(AMMO_MAX))
    if (k !== 'gun' && k !== 'flare') ammo[k] = Math.round(AMMO_MAX[k] * THREE.MathUtils.clamp(frac, 0, 1));
}

// ---- textos ----
const cmdRefsTxt = refs => refs.map(r => cmdById(r)?.name ?? '?').join(' · ');
// el botón de la orden que lleva (para resaltarlo con ella elegida): IR con espera es IR AHÍ; sin
// ella, MANTENER; TAREAS sin ninguna, LIBRE, y con alguna, TAREAS POR TIPO
function cmdOrderBtn(u) {
  const o = u.order;
  if (o.k === 'ir') return 'ir';
  if (o.k === 'tareas') return o.cats.length ? 'tipo' : 'libre';
  return o.k;
}
function cmdOrderTxt(u) {
  const o = u.order;
  switch (o.k) {
    case 'tareas':
      return o.cats.length
        ? CMD_CATS.filter(c => o.cats.includes(c.id))
            .map(c => tr(c.name))
            .join(' · ') + (o.x != null ? ` · ${tr('EN SU ZONA')} ${cmdZoneR(u)} m` : ` · ${tr('TODO EL FRENTE')}`)
        : tr('LIBRE');
    case 'escolta':
      return `${tr('ESCOLTA A')} ${cmdRefsTxt(o.refs)}`;
    case 'cubrir':
      return `${tr('CUBRE A')} ${cmdRefsTxt(o.refs)}`;
    case 'atacar':
      return `${tr('ATACA')}: ${siteName(o.site)}`;
    case 'zona':
      return `${tr(u.wp.air ? 'PATRULLA AÉREA' : 'DEFIENDE LA ZONA')} · ${cmdZoneR(u)} m`;
    case 'ir':
      return tr(o.wait ? 'ESPERA ÓRDENES' : 'MANTIENE POSICIÓN');
    case 'base':
      return tr('A LA BASE');
    default:
      return tr('LIBRE');
  }
}
function cmdStateTxt(u) {
  if (u.state === 'you') return tr(GROUND ? 'TÚ · EN MARCHA' : 'TÚ · EN VUELO');
  if (u.state === 'down') return `${tr(u.ground ? 'DESTRUIDO' : 'DERRIBADO')} · ${Math.ceil(u.downT)} s`;
  if (u.state === 'rtb') return tr('VOLVIENDO A LA BASE');
  if (u.state === 'base') return tr(u.order.k === 'base' ? 'EN RESERVA' : u.wait > 0 ? 'REARMANDO' : 'SALIENDO');
  if (u.takeoff) return tr('DESPEGANDO');
  return u.tgt ? `${tr('ATACANDO')} ${tr(SINGULAR[u.tgt.kind] ?? u.tgt.kind).toUpperCase()}` : tr('EN MISIÓN');
}
// para el menú de T (menus.js): cuántas de ese tipo hay en el campo, en reserva y destruidas (null si
// todas siguen en reserva: el menú dice lo de siempre)
function cmdTag(type) {
  const of = squad.filter(u => u.type === type && u.state !== 'you'),
    n = st => of.filter(u => st.includes(u.state)).length,
    out = n(['out', 'rtb']),
    down = n(['down']);
  if (!out && !down) return null;
  return [
    out && `${out} ${tr('EN EL CAMPO')}`,
    n(['base']) && `${n(['base'])} ${tr('EN LA BASE')}`,
    down && `${down} ${tr('EN REPARACIÓN')}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ---- marcadores en pantalla ----
function updateCmdMarks() {
  for (const u of squad) placeWingMark(u.mark, u, u.name);
}

// ================================================================ VISTA DE MANDO (tecla Y)
// → spec.md §8.6 Modo Mando
// Como un juego de estrategia en tiempo real: el campo de batalla real, en 3D, visto desde arriba con
// una cámara libre (cmdCam) que se desplaza, se acerca y gira sobre el terreno; encima, una capa 2D
// (cwView) con las marcas de tus unidades y de los enemigos, sus órdenes y el recuadro de selección.
// Arriba, una barra con el tiempo, el mensaje y (en táctil) PAUSA y MENÚ; CONTROL va con las órdenes; abajo, la consola:
// el minimapa (tocarlo lleva la cámara allí), la fuerza (una fila por tipo, una ficha por unidad), lo
// elegido (estado, orden y tareas) y las órdenes. Todo cabe en la pantalla, sin desplazarse.
// El juego sigue (Espacio o PAUSA lo paran) y tu unidad también la lleva la IA mientras mandas (S.away:
// para el enemigo no estás; ver enemies.js). Y, Esc o CONTROL te devuelven a ella; TOMAR EL
// MANDO, Intro o un doble clic en su marca, a la elegida (de otro tipo, con el relevo de T).
// Cámara: WASD o flechas y arrastrar con el botón derecho (en táctil, con un dedo) la desplazan; la rueda
// (o pellizcar) acerca y aleja (al alejarse, más cenital); Q y E la giran; R y V la inclinan; F la centra
// en las elegidas. La consola se ve siempre; Tab la pasa a otro lado (abajo, izquierda, derecha).
// Las órdenes, en una rejilla de 4 × 3 por grupos (combate, movimiento, mando), cada una con su tecla
// (CMD_KEYS).
// Elegir: clic en su ficha o su marca (Mayús: añadir o quitar; en táctil, cada toque añade o quita),
// arrastrar un recuadro con el botón izquierdo, el nombre del tipo o 1–5 (todas las de ese tipo).
// Ordenar: con el botón derecho (en táctil, tocando) según lo que hay debajo: un enemigo, ATACAR; una
// unidad propia, ESCOLTAR (los aviones, CUBRIR); el terreno, DEFENDER LA ZONA. Los botones ESCOLTAR,
// CUBRIR, ZONA e IR fijan qué hace el siguiente clic; MANTENER, LIBRE, BASE y TAREAS POR TIPO se dan al
// momento. Las TAREAS (SAM, RADAR, BLINDADOS…) encargan a las elegidas todos los blancos de esos tipos.
// Las que están en reserva salen de la base al recibir una orden (escalonadas).
const cmdWin = document.getElementById('cmdWin'),
  cwView = cmdWin.querySelector('canvas.cw-view'), // la capa sobre la vista 3D
  cwUnits = cmdWin.querySelector('.cw-units'),
  cwSel = cmdWin.querySelector('.cw-sel'),
  cwAdv = cmdWin.querySelector('.cw-adv'), // ACTITUD y OBJETIVOS (o BUSCAR), fijos bajo las órdenes
  cwHint = cmdWin.querySelector('.cw-hint'),
  cwKeysBox = cmdWin.querySelector('.cw-keys');
let cmdOpen = false;
const cw = {
  sel: new Set(),
  last: [],
  tool: null,
  obj: null,
  msg: '',
  hits: [],
  foes: [],
  drag: null,
  cardsT: 0,
  mouse: null,
};
// al acabar con un objetivo (ATACAR): esperar órdenes allí (after); los alcances enemigos, siempre (layer); cur,
// la fila elegida de la lista
Object.assign(cw, { after: 'wait', layer: true, cur: null, alert: null, warned: new Set() });
// la cámara de mando: el punto del suelo al que mira, la distancia, el rumbo (0: mirando al norte)
// inclinación (rad sobre la horizontal): de cerca, 0,95; al alejarse se va poniendo cenital (hasta 1,3) para
// abarcar más suelo y menos horizonte; R y V la suben o bajan (tilt) dentro de CMD_PITCH_LIM
const CMD_DIST = [45, 4200], // (de lejos caben las dos bases)
  CMD_PITCH = [0.95, 1.3],
  CMD_PITCH_LIM = [0.6, 1.5],
  CMD_FOV = 60; // campo de visión de la vista de mando (con ratón; en táctil, el de siempre, ya más abierto)
const cmdCam = { x: 0, z: 0, dist: 420, yaw: 0, tx: 0, tz: 0, tdist: 420, tilt: 0 };
// la inclinación de ahora: la de la distancia más la de R/V
const cmdPitch = (c = cmdCam) =>
  THREE.MathUtils.clamp(
    THREE.MathUtils.lerp(CMD_PITCH[0], CMD_PITCH[1], THREE.MathUtils.smoothstep(c.dist, 300, 2500)) + c.tilt,
    CMD_PITCH_LIM[0],
    CMD_PITCH_LIM[1],
  );
const cwKeys = new Set(); // teclas mantenidas (desplazar y girar la cámara)
// la vista 3D del campo (cámara, capa de marcas, minimapa y gestos) la comparten la vista de mando y la
// ventana del mapa (mapwin.js): en esta, solo para mirar
// → spec.md §13.4 Otros elementos
const view3d = () => cmdOpen || mapOpen;
// la cámara empieza en p, a la distancia de siempre; la niebla se aparta (cmdFogBack la devuelve)
function cmdCamStart(p) {
  Object.assign(cmdCam, { x: p.x, z: p.z, tx: p.x, tz: p.z, yaw: 0, tilt: 0 });
  cmdCam.dist = cmdCam.tdist = 420;
  cw.fog = scene.fog && !scene.fog.haze ? { f: scene.fog, near: scene.fog.near, far: scene.fog.far } : null;
  cwKeys.clear();
}
// → spec.md §13.4 Otros elementos
// por dónde se mueve la vista: en tu mapa, por el cuadrado de AREA m que rodea a tu aeronave, sin que la
// imagen se salga de él; en la vista de mando, por el frente y hasta tus unidades si están más lejos
const cmdArea = () => (S.dead ? { x: BASE.x, z: BASE.z - 220 } : S.pos),
  viewTan = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
  cmdDistMax = () => (mapOpen ? Math.min(CMD_DIST[1], AREA / 2 / viewTan()) : CMD_DIST[1]);
function cmdKeepIn(c) {
  c.tdist = THREE.MathUtils.clamp(c.tdist, CMD_DIST[0], cmdDistMax());
  if (mapOpen) {
    const a = cmdArea(),
      r = Math.max(0, AREA / 2 - c.tdist * viewTan());
    c.tx = THREE.MathUtils.clamp(c.tx, a.x - r, a.x + r);
    c.tz = THREE.MathUtils.clamp(c.tz, a.z - r, a.z + r);
    return;
  }
  const at = squad.map(cmdWhere).filter(Boolean),
    keep = (v, k) =>
      THREE.MathUtils.clamp(v, Math.min(-HALF, ...at.map(p => p[k])), Math.max(HALF, ...at.map(p => p[k])));
  c.tx = keep(c.tx, 'x');
  c.tz = keep(c.tz, 'z');
}
addEventListener('keydown', e => view3d() && !menuMode && cwKeys.add(e.code));
addEventListener('keyup', e => cwKeys.delete(e.code));
addEventListener('blur', () => cwKeys.clear());

// tu unidad pasa a la IA (con su orden; si no tenía, MANTENER donde está) o vuelve a tus manos
function cmdLeave() {
  const u = cmdYou();
  if (!u) return;
  cmdMine = u.id;
  gunner.on = false;
  if (S.dead) Object.assign(u, { state: 'down', downT: CMD_REPAIR });
  else if (atBase || (S.onGround && !GROUND)) Object.assign(u, { state: 'base', wait: 0 });
  else {
    cmdModel(u);
    u.pos = S.pos.clone();
    Object.assign(u, {
      vel: S.vel.clone(),
      yaw: S.yaw,
      roll: 0,
      speed: PLANE ? S.speed : GROUND ? Math.abs(S.speed) : Math.hypot(S.vel.x, S.vel.z),
      state: 'out',
      on: true,
      takeoff: false,
      armor: S.armor,
      msls: Math.round(CMD_MSLS[u.type] * ammoFrac()),
      time: CMD_TIME[u.type] ? CMD_TIME[u.type] * S.fuel : Infinity,
      tgt: null,
      scanT: 0,
    });
    if (u.order.k === 'base') cmdOrder(u, { k: 'ir', x: u.pos.x, z: u.pos.z });
  }
  S.dead = true;
  S.away = true;
  heli.visible = false;
}
// tomas una unidad de tu tipo donde esté (en la base, sales de ella; destruida, no se puede)
// te pone a los mandos de una unidad en el campo, donde está y como está (blindaje, combustible, misiles)
function cmdPlaceYou(u) {
  S.dead = false;
  S.away = false;
  S.pos.copy(u.pos);
  S.yaw = u.yaw;
  S.armor = Math.max(1, u.armor);
  S.fuel = u.time === Infinity ? S.fuel : THREE.MathUtils.clamp(u.time / CMD_TIME[u.type], 0, 1);
  cmdAmmo(u.msls / CMD_MSLS[u.type]);
  resetDamage();
  if (PLANE) {
    S.onGround = false;
    S.speed = Math.max(u.speed, P.minSpeed);
    S.throttle = null;
    S.vy = 0;
    resetGear();
  } else if (GROUND) {
    S.pos.y = terrainH(S.pos.x, S.pos.z);
    S.speed = 0;
    S.tyaw = u.yaw;
  } else S.vel.set(-Math.sin(u.yaw) * u.speed, 0, -Math.cos(u.yaw) * u.speed);
  if (u.g) scene.remove(u.g);
  camPos.set(S.pos.x + Math.sin(S.yaw) * 30, S.pos.y + 25, S.pos.z + Math.cos(S.yaw) * 30);
  camLook.copy(S.pos);
}
function cmdTakeBack(u) {
  if (u.state === 'you') return true;
  if (u.state === 'down') return false;
  S.away = false;
  if (u.state === 'out' || u.state === 'rtb') cmdPlaceYou(u);
  else respawn(); // en la base: sale reparada y rearmada
  heli.visible = true;
  u.state = 'you';
  u.on = false;
  cmdMine = u.id;
  camPos.set(S.pos.x + Math.sin(S.yaw) * 30, S.pos.y + 25, S.pos.z + Math.cos(S.yaw) * 30);
  camLook.copy(S.pos);
  return true;
}

// abre la vista de mando; true si se ha abierto
function openCmd() {
  if (MOBILE || !CMD || !MISSION || menuMode || mapOpen || cmdOpen || missionDone) return false;
  cmdLeave();
  cmdOpen = true;
  keys.clear();
  vkeys.clear();
  Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
  document.body.classList.add('cmd-open');
  // la cámara empieza sobre tu unidad (en la base, algo al norte: hacia el frente)
  const p = cmdWhere(cmdById(cmdMine)) ?? { x: BASE.x, z: BASE.z - 220 };
  cmdCamStart(p);
  if (!squad.some(u => u.state === 'out' || u.state === 'rtb'))
    cw.msg = tr('TU FUERZA ESTÁ EN LA BASE: ELIGE UNIDADES Y DALES UNA ORDEN PARA DESPLEGARLAS');
  drawCmdSide();
  drawCmdWin(true);
  return true;
}
// vuelves al juego, a tu unidad (o a la elegida: id)
// Y o CONTROL: a los mandos de la elegida; sin nada elegido, a la unidad con la que empezaste;
// con varias elegidas, «ELIGE UNA SOLA UNIDAD»
function cmdBack() {
  if (cw.sel.size > 1) return cmdSay(tr('ELIGE UNA SOLA UNIDAD (O NINGUNA: LA TUYA)'));
  return cw.sel.size ? closeCmd([...cw.sel][0]) : closeCmd();
}
function closeCmd(id = cmdById(cmdFirst)?.state !== 'down' ? cmdFirst : cmdMine) {
  if (!cmdOpen) return;
  const u = cmdById(id);
  if (!u || u.state === 'down')
    return cmdSay(
      tr(id === cmdMine || id === cmdFirst ? 'TU UNIDAD ESTÁ EN REPARACIÓN: TOMA EL MANDO DE OTRA' : 'EN REPARACIÓN'),
    );
  if (u.type !== AIRCRAFT) {
    // de otro tipo: el relevo de T (cmdSwap); la tuya sigue con la IA
    if (!canSwap()) return cmdSay(tr('AHORA NO SE PUEDE CAMBIAR'));
    cmdTakeId = id;
    paused = false;
    cmdFogBack();
    cmdCamOff();
    cmdOpen = false;
    document.body.classList.remove('cmd-open');
    return swapAircraft(u.type);
  }
  cmdTakeBack(u);
  cmdFogBack();
  cmdCamOff();
  keys.clear(); // (lo que se pulsó para mover la cámara no pilota)
  cmdOpen = false;
  document.body.classList.remove('cmd-open');
  if (!menuMode) paused = false;
  autoQ.warm = 2;
  autoQ.t = autoQ.frames = 0;
}
// la niebla (tormenta de arena) se aparta en la vista de mando: se ve el campo desde arriba
function cmdFogBack() {
  if (cw.fog && scene.fog === cw.fog.f) Object.assign(scene.fog, { near: cw.fog.near, far: cw.fog.far });
  cw.fog = null;
}
const cmdSay = m => ((cw.msg = m), beep(300, 0.08, 'square', 0.03), drawCmdWin(true));
// → spec.md §8.6 Modo Mando
// la actitud de cada unidad: AGRESIVA (busca blancos según su orden), DEFENSIVA (solo responde a lo que
// tiene encima y, los blindados, no salen de su sitio a buscar ángulo) o NO DISPARAR (no se delata)
const CMD_STANCES = ['agresiva', 'defensiva', 'callada'],
  CMD_STANCE_NAME = { agresiva: 'AGRESIVA', defensiva: 'DEFENSIVA', callada: 'NO DISPARAR' };
function cmdStance(st) {
  const sel = cmdSelected().filter(u => u.state !== 'you');
  if (!sel.length) return cmdSay(tr('ELIGE ANTES UNA UNIDAD'));
  st ??= CMD_STANCES[(CMD_STANCES.indexOf(sel[0].stance) + 1) % CMD_STANCES.length]; // J: la siguiente
  for (const u of sel) {
    u.stance = st;
    if (u.state === 'out') cmdThink(u);
  }
  cmdPrefsSave();
  cw.msg = `${cmdNames(sel)}: ${tr(CMD_STANCE_NAME[st])}`;
  beep(800, 0.05, 'triangle', 0.04);
  drawCmdWin(true);
}
function cmdPause(on = !paused) {
  paused = on;
  beep(on ? 500 : 800, 0.05, 'triangle', 0.04);
  drawCmdWin(true);
}
// las teclas de los botones de órdenes (las letras que quedan libres de la cámara: WASD, Q/E, R/V, F)
// las cinco órdenes que se dan: ATACAR, IR, ZONA, LIBRE y BASE
const CMD_KEYS = {
  KeyT: 'atacar',
  KeyL: 'libre',
  KeyI: 'ir',
  KeyZ: 'zona',
  KeyB: 'base',
};
// teclas con la vista de mando abierta
// Todo el cuadro de mando va también con el teclado (cada botón lleva su tecla): la vista (WASD, Q/E, R/V,
// RePág/AvPág, F), elegir (1–5: las combinaciones de ese tipo; Mayús, hacia atrás; 0 todas o ninguna;
// G + 1–9 los grupos), las órdenes (CMD_KEYS; las que esperan un toque, Intro en la cruz del centro), la
// lista de enemigos (N / Mayús+N; con un objetivo, Intro: ATACAR), la actitud (J) y los objetivos (O), el
// radio de la zona (, y .) y
// la barra (H, Espacio, X, Y: a los mandos de la elegida o, sin nada elegido, de la tuya)
function cmdKey(code, shift = false) {
  const enter = code === 'Enter' || code === 'NumpadEnter',
    digit = /^(Digit|Numpad)([0-9])$/.exec(code)?.[2];
  if (!cwHelp.hidden) {
    if (code === 'Escape' || code === 'KeyH') cmdHelpClose();
    else if (code === 'KeyL') cmdHelpRead();
    else if (code === 'ArrowLeft' || code === 'ArrowRight') cmdHelpTab(cw.helpTab + (code === 'ArrowLeft' ? -1 : 1));
    else if (code === 'ArrowUp' || code === 'PageUp') cmdHelpPage(cw.help.page - 1);
    else if (code === 'ArrowDown' || code === 'PageDown') cmdHelpPage(cw.help.page + 1);
    else if (digit != null && (+digit || 10) <= CMD_HELP.length) cmdHelpTab((+digit || 10) - 1); // 0: la décima
    return;
  }
  // O + 0–8: los objetivos (O espera el número 2,5 s; otra tecla lo deja estar y hace lo suyo)
  if (cw.oWait) {
    cw.oWait = false;
    if (digit != null && +digit <= CMD_CATS.length) return cmdGoal(digit === '0' ? 'todo' : CMD_CATS[+digit - 1].id);
    cw.msg = '';
    if (code === 'Escape') return drawCmdWin(true);
  }
  // G + 1–9: un grupo (G espera el número 1,5 s; otra tecla lo deja estar y hace lo suyo)
  if (cw.gWait) {
    cw.gWait = false;
    if (digit != null && digit !== '0') return cmdGroupKey(+digit - 1);
    cw.msg = '';
    if (code === 'Escape') return drawCmdWin(true);
  }
  if (code === 'Escape' && (cw.obj || cw.tool || cw.cur)) {
    // primero se olvida el objetivo elegido o la orden a medias
    cw.obj = cw.tool = cw.cur = null;
    cw.msg = '';
    return drawCmdWin(true);
  }
  if (code === 'Escape' && cw.sel.size) {
    // luego, lo elegido; la siguiente, cierra la vista
    cw.sel.clear();
    cw.msg = tr('NADA ELEGIDO');
    beep(800, 0.03, 'square', 0.025);
    return drawCmdWin(true);
  }
  if (code === 'KeyH') return cmdHelpOpen();
  if (code === 'Backspace' && cw.alert) return cmdAlertBase();
  if (code === 'KeyX') return cmdButton('menu');
  if (code === 'KeyY') return cmdBack();
  if (code === 'Escape') return closeCmd();
  if (code === 'Space') return cmdPause();
  if (enter && cw.tool) return cmdKbApply(shift); // (Mayús: un paso más)
  if (enter && cmdObjOk()) return cmdObjSend();
  if (code === 'KeyF') return cmdCenter3d();
  if (code === 'KeyN') return cmdNextSite(shift ? -1 : 1);
  if (code === 'KeyU') return cmdNextUnit(shift ? -1 : 1);
  if (code === 'Comma' || code === 'Period') return cmdZoneResize(code === 'Period' ? 1 : -1);
  if (code === 'KeyJ') return cmdStance();
  if (code === 'KeyO') return cmdGoalWait(); // (y un número)
  if (code === 'KeyG') return cmdGroupWait();
  if (CMD_KEYS[code]) return cmdButton(CMD_KEYS[code]);
  if (digit === '0') return cmdPickAll();
  const type = digit >= '1' && digit <= '5' && SWAP_ORDER[+digit - 1];
  if (type) cmdCycleType(type, shift ? -1 : 1);
}
// → spec.md §8.6 Modo Mando
// 1–5 con el teclado: recorre las combinaciones de ese tipo sin tocar lo elegido de los demás: TODAS, una a
// una, de dos en dos… y NINGUNA (Mayús: hacia atrás). Con un objetivo elegido, solo las que pueden atacarlo.
function cmdTypeCombos(n) {
  const out = [[...Array(n).keys()]];
  for (let k = 1; k < n; k++) {
    const rec = (start, acc) => {
      if (acc.length === k) return out.push([...acc]);
      for (let i = start; i < n; i++) rec(i + 1, [...acc, i]);
    };
    rec(0, []);
  }
  out.push([]);
  return out;
}
function cmdCycleType(type, dir) {
  const us = squad.filter(u => u.type === type && u.state !== 'down').sort((a, b) => a.n - b.n);
  if (!us.length) return beep(300, 0.05, 'square', 0.03);
  const combos = cmdTypeCombos(us.length),
    cur = us.map((u, i) => (cw.sel.has(u.id) ? i : -1)).filter(i => i >= 0),
    at = combos.findIndex(c => c.length === cur.length && c.every((x, j) => x === cur[j])),
    next = combos[((((at < 0 ? (dir > 0 ? -1 : 0) : at) + dir) % combos.length) + combos.length) % combos.length];
  for (const u of squad) if (u.type === type) cw.sel.delete(u.id);
  for (const i of next) cw.sel.add(us[i].id);
  cw.msg = `${AC_SHORT[type]}: ${
    !next.length ? tr('NINGUNA') : next.length === us.length ? tr('TODAS') : next.map(i => us[i].name).join(', ')
  }`;
  beep(next.length ? 1100 : 800, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
// Intro con una orden que espera un toque: en la cruz del centro de la vista (ATACAR y ESCOLTAR o CUBRIR:
// el enemigo o la unidad propia más cerca de ella, a menos de 70 px)
const cwCenterPt = () => {
  const f = cwFree();
  return { x: f.left + f.width / 2, y: f.top + f.height / 2 };
};
function cmdKbApply(shift = false) {
  const c = cwCenterPt(),
    near = cw.tool === 'atacar' ? cmdNear(cw.foes, c.x, c.y, 70) : null;
  cmdTap(near?.x ?? c.x, near?.y ?? c.y, 'ord', shift);
}
// N: el complejo enemigo siguiente (Mayús: el anterior), del más cercano a la vista al más lejano; lo
// elige como objetivo y lleva la vista allí
// cat (BUSCAR, G sin nada elegido): solo los complejos con alguno de esa categoría (CMD_CATS)
function cmdNextSite(d, cat = null) {
  if (!cat) return cmdListStep(d); // (sin categoría: la lista de la barra)
  const c0 = cat && CMD_CATS.find(c => c.id === cat);
  const sites = [
    ...new Set(
      targets
        .filter(
          t =>
            t.alive &&
            t.site != null &&
            !t.host &&
            t.kind !== 'rehén' &&
            t.group.visible &&
            (!c0 || c0.kinds.includes(catKind(t))),
        )
        .map(siteOf),
    ),
  ]
    .map(site => ({ site, c: siteCenterOf(site) }))
    .filter(x => x.c);
  if (!sites.length) return cmdSay(c0 ? `${tr(c0.name)}: ${tr('NINGUNO A LA VISTA')}` : tr('SIN BLANCOS A LA VISTA'));
  if (cat !== (cw.siteCat ?? null)) cw.siteOrder = null; // (otra categoría: se empieza de nuevo)
  cw.siteCat = cat;
  if (!cw.siteOrder || !cw.obj) {
    // el orden se fija al empezar a recorrerlos: del más cercano al centro de la vista al más lejano
    cw.siteOrder = sites
      .sort((a, b) => Math.hypot(a.c.x - cmdCam.x, a.c.z - cmdCam.z) - Math.hypot(b.c.x - cmdCam.x, b.c.z - cmdCam.z))
      .map(x => x.site);
  }
  const live = cw.siteOrder.filter(s => sites.some(x => x.site === s)),
    i = cw.obj ? live.indexOf(cw.obj.site) : -1,
    site = live[(((i < 0 && d < 0 ? 0 : i + d) % live.length) + live.length) % live.length] ?? sites[0].site,
    t = siteUnits(site)[0],
    c = siteCenterOf(site);
  cmdObjSet(t);
  cmdCam.tx = c.x;
  cmdCam.tz = c.z;
}
// bajo las órdenes, siempre en su sitio (lo fijo, arriba): la ACTITUD (J) y los OBJETIVOS (O), cada uno una
// fila de opciones; la de todas las elegidas, resaltada (ninguna si difieren); apagadas sin nada elegido. Cada
// objetivo lleva su número (O y el número), que se ilumina mientras la O lo espera
function cmdAdvHtml(sel) {
  const own = sel.filter(u => u.state !== 'you' && u.state !== 'down'),
    sts = new Set(own.map(u => u.stance)),
    off = own.length ? '' : ' disabled';
  return (
    `<div class="cw-tasks"><em>${tr('ACTITUD')}<kbd>J</kbd></em>${CMD_STANCES.map(
      st =>
        `<button data-stance="${st}" class="${sts.size === 1 && sts.has(st) ? 'on' : ''}"${off}>${tr(CMD_STANCE_NAME[st])}</button>`,
    ).join('')}</div>` +
    `<div class="cw-tasks${cw.oWait ? ' wait' : ''}"><em>${tr('OBJETIVOS')}<kbd>O</kbd></em>${[
      { id: 'todo', name: 'TODO' },
      ...CMD_CATS,
    ]
      .map(
        (c, i) =>
          `<button data-goal="${c.id}" class="${own.length && own.every(u => cmdHasGoal(u, c.id)) ? 'on' : ''}"${off}>${tr(c.name)}<kbd>${i}</kbd></button>`,
      )
      .join('')}</div>`
  );
}
// → spec.md §8.6 Modo Mando
// OBJETIVOS: a por qué van las elegidas, tipo a tipo (CMD_CATS, en este orden: 1 CAZAS, 2 HELICÓPTEROS,
// 3 SAM, 4 RADAR, 5 ANTIAÉREOS, 6 TANQUES, 7 CAMIONES, 8 INFANTERÍA), de lo que cada una puede atacar (en su
// zona, si tiene); ninguno es TODO (lo que encuentren). O y un número activa o quita ese tipo (como G con los
// grupos); O 0, TODO
const cmdHasGoal = (u, id) => (id === 'todo' ? !u.goals?.length : !!u.goals?.includes(id));
// O: espera el número
function cmdGoalWait() {
  if (!cmdSelected().some(u => u.state !== 'you' && u.state !== 'down')) return cmdSay(tr('ELIGE ANTES UNA UNIDAD'));
  cw.oWait = true;
  cw.msg = tr('O + 0–8: ACTIVAR O QUITAR ESE OBJETIVO');
  beep(1000, 0.03, 'square', 0.02);
  clearTimeout(cw.oTimer);
  cw.oTimer = setTimeout(() => {
    if (!cw.oWait) return;
    cw.oWait = false;
    cw.msg = '';
    drawCmdWin(true);
  }, 2500);
  drawCmdWin(true);
}
// activa o quita un tipo (id de CMD_CATS) en las elegidas que pueden con él, o TODO ('todo': ninguno); las
// que están en el campo con LIBRE, ZONA o tareas lo aplican al momento; las de la base, al salir con LIBRE o ZONA
function cmdGoal(id) {
  const sel = cmdSelected().filter(u => u.state !== 'you' && u.state !== 'down');
  if (!sel.length) return cmdSay(tr('ELIGE ANTES UNA UNIDAD'));
  const can = id === 'todo' ? sel : sel.filter(u => cmdCatsOf(u).some(x => x.id === id));
  if (!can.length) {
    cw.msg = `${tr(CMD_CATS.find(c => c.id === id).name)}: ${tr('NINGUNA ELEGIDA PUEDE')}`;
    beep(300, 0.08, 'square', 0.03);
    return drawCmdWin(true);
  }
  const off = id !== 'todo' && can.every(u => cmdHasGoal(u, id)); // (todas lo tenían: se quita)
  for (const u of can) {
    u.goals =
      id === 'todo'
        ? []
        : off
          ? u.goals.filter(c => c !== id)
          : CMD_CATS.map(c => c.id).filter(c => c === id || u.goals.includes(c));
    const o = u.order;
    if (o.k === 'libre' || o.k === 'zona' || o.k === 'tareas') {
      const area = cmdAreaOf(u);
      cmdOrder(u, area.x != null ? { k: 'zona', ...area } : { k: 'libre' });
    }
  }
  cmdPrefsSave();
  cw.msg = `${cmdNames(can)}: ${tr('OBJETIVOS')} ${cmdGoalsTxt(can[0])}`;
  beep(700, 0.05, 'triangle', 0.04, off ? 600 : 950);
  drawCmdWin(true);
}
const cmdGoalsTxt = u =>
  u.goals?.length
    ? CMD_CATS.filter(c => u.goals.includes(c.id))
        .map(c => tr(c.name))
        .join(', ')
    : tr('TODO');
// elegir: solo esta (o añadirla o quitarla: add)
function cmdSelect(id, add = false) {
  if (!add) cw.sel = new Set([id]);
  else if (cw.sel.has(id)) cw.sel.delete(id);
  else cw.sel.add(id);
  cw.msg = '';
  beep(1100, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
// → spec.md §8.6 Modo Mando
// U: tus unidades una a una (Mayús + U, hacia atrás), en el orden de la fuerza (F-14, A-10, Apache, M1A1,
// M2); deja elegida solo esa y lleva la vista a ella. Las destruidas, no; la que pilotas, sí
function cmdNextUnit(dir) {
  const us = squad.filter(u => u.state !== 'down');
  if (!us.length) return beep(300, 0.05, 'square', 0.03);
  const at = cw.sel.size === 1 ? us.findIndex(u => cw.sel.has(u.id)) : -1,
    u = us[at < 0 ? (dir > 0 ? 0 : us.length - 1) : (at + dir + us.length) % us.length];
  cw.sel = new Set([u.id]);
  const p = cmdWhere(u);
  if (p) {
    cmdCam.tx = p.x;
    cmdCam.tz = p.z;
  }
  cw.msg = `${u.name} · ${cmdStateTxt(u)}`;
  beep(1100, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
// todas las de un tipo (las destruidas no)
function cmdPickType(type, add = false, cycle = false) {
  if (!type) return;
  const ids = squad.filter(u => u.type === type && u.state !== 'down').map(u => u.id),
    cur = [...cw.sel];
  // con el teclado, otra vez el mismo número: una a una (todas → la primera → la siguiente … → todas)
  if (cycle && !add && ids.length > 1 && cur.length && cur.every(id => ids.includes(id))) {
    const i = cur.length === 1 ? ids.indexOf(cur[0]) + 1 : 0;
    cw.sel = new Set(i < ids.length ? [ids[i]] : ids);
  } else if (!add) cw.sel = new Set(ids);
  else ids.forEach(id => cw.sel.add(id));
  cw.msg = '';
  beep(1100, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
const cmdSelected = () => [...cw.sel].map(cmdById).filter(Boolean);
// nombres de unas cuantas, por tipos: «2 M1A1, M2·3»
function cmdNames(list) {
  return SWAP_ORDER.flatMap(t => {
    const of = list.filter(u => u.type === t);
    return of.length > 1 ? [`${of.length} ${AC_SHORT[t]}`] : of.map(u => u.name);
  }).join(', ');
}
// da una orden a las elegidas; o(u) devuelve la orden de cada una (null: esa no puede). Las que están en
// la base salen escalonadas (las de la pista y el helipuerto esperan además a que estén libres). Dada la
// orden, no queda nada elegido (salvo con Mayús, para seguir encadenando pasos); cw.last: a quiénes se dio
function cmdGive(o, label) {
  const sel = cmdSelected().filter(u => u.state !== 'down');
  if (!sel.length) return cmdSay(tr('ELIGE ANTES UNA UNIDAD'));
  const ok = [],
    no = [];
  let k = 0;
  const chain = cw.chain;
  cw.chain = false;
  for (const u of sel) {
    const ou = o(u);
    if (!ou) {
      no.push(u);
      continue;
    }
    // Mayús: tras la que tiene (si se acaba: IR o ATACAR, o las que ya esperan), como un paso más
    if (chain && (CMD_CHAINS.has(u.order.k) || u.queue?.length) && u.state !== 'base')
      u.queue = [...(u.queue ?? []), ou];
    else {
      cmdOrder(u, ou);
      u.queue = [];
      if (u.state === 'base' && ou.k !== 'base') u.wait = Math.min(u.wait, k++ * 1.2);
    }
    ok.push(u);
  }
  cw.msg = [
    ok.length && `${cmdNames(ok)}: ${chain ? `${tr('LUEGO')} ` : ''}${label}`,
    no.length && `${cmdNames(no)}: ${tr('NO PUEDE')}`,
  ]
    .filter(Boolean)
    .join(' · ');
  cw.tool = null;
  if (ok.length) {
    cw.obj = null;
    cw.last = ok.map(u => u.id);
    if (!chain) cw.sel.clear();
  }
  beep(ok.length ? 700 : 300, 0.06, 'triangle', 0.04, ok.length ? 950 : 250);
  drawCmdWin(true);
}
// ---- atacar un objetivo: elegir unidades y marcarles el objetivo, o elegir el objetivo y luego quién va ----
const cmdCanSite = (u, site) => siteUnits(site).some(t => cmdCan(u, t));
// la orden ATACAR a las elegidas (las que no pueden atacar nada de él: NO PUEDE)
function cmdAttack(site, after = cw.after) {
  const c = siteCenterOf(site);
  if (!c) return;
  cmdGive(
    u => (cmdCanSite(u, site) ? { k: 'atacar', site, x: c.x, z: c.z, after } : null),
    `${tr('ATACAR')} ${siteName(site)}`,
  );
}
// ATACAR con OBJETIVOS (O) y sin enemigo elegido: cada elegida, al complejo a la vista más cercano a ella que
// tenga algo de sus tipos (la que está en TODO, al más cercano de esos que pueda atacar). false: ninguna
// tiene tipos o no hay ninguno a la vista (entonces, la cruz)
function cmdAttackGoals() {
  const sel = cmdSelected().filter(u => u.state !== 'down');
  if (!sel.some(u => u.goals?.length)) return false;
  const sites = tacSites(),
    to = new Map(),
    pick = (u, list, ok) => {
      const p = cmdPosOf(u.id) ?? BASE;
      let best = null,
        bd = Infinity;
      for (const s of list)
        for (const t of s.units) {
          const d = Math.hypot(t.group.position.x - p.x, t.group.position.z - p.z);
          if (d < bd && cmdCan(u, t) && ok(t)) ((bd = d), (best = s));
        }
      if (best) to.set(u, best);
    };
  for (const u of sel)
    if (u.goals?.length)
      pick(u, sites, t => CMD_CATS.some(c => u.goals.includes(c.id) && c.kinds.includes(catKind(t))));
  const found = [...new Set(to.values())];
  if (!found.length) return false;
  for (const u of sel) if (!u.goals?.length) pick(u, found, () => true);
  cmdGive(
    u => {
      const s = to.get(u);
      return s ? { k: 'atacar', site: s.site, x: s.c.x, z: s.c.z, after: cw.after } : null;
    },
    `${tr('ATACAR')} ${found.length > 1 ? tr('CADA UNA, EL MÁS CERCANO') : siteName(found[0].site)}`,
  );
  return true;
}
// IR AHÍ Y MANTENER: las elegidas van a (x, z) y se quedan allí defendiéndose. Varias no se amontonan:
// cada una a su hueco, en filas de tres hacia el sur (CMD_SLOT m entre blindados; las que vuelan, más)
const CMD_SLOT = 16;
function cmdGoTo(x, z) {
  const n = { g: 0, a: 0 };
  cmdGive(u => {
    if (u.state === 'you') return null;
    const i = u.ground ? n.g++ : n.a++,
      sp = u.ground ? CMD_SLOT : 60,
      col = [0, 1, -1][i % 3],
      row = Math.floor(i / 3);
    return { k: 'ir', x: x + col * sp, z: z + row * sp, wait: true };
  }, tr('IR AHÍ Y MANTENER'));
}
// el objetivo elegido (cw.obj: su complejo), mientras le quede algo
const cmdObjOk = () => (cw.obj && siteUnits(cw.obj.site).length ? cw.obj : (cw.obj = null));
// elegir un objetivo (N, clic izquierdo o toque en un enemigo): van las elegidas (Intro: ATACAR)
function cmdObjSet(t) {
  cw.obj = { site: siteOf(t) };
  cw.tool = null;
  cw.msg = '';
  beep(900, 0.05, 'square', 0.03, 600);
  drawCmdWin(true);
}
// ATACAR: las elegidas, al objetivo elegido (after: qué hacen al acabar)
function cmdObjSend(after = cw.after) {
  const o = cmdObjOk();
  if (!o) return;
  cw.obj = cw.cur = null;
  cmdAttack(o.site, after);
}
const cmdNear = (list, x, y, r) => {
  let best = null,
    bd = r;
  for (const h of list) {
    const d = Math.hypot(h.x - x, h.y - y);
    if (d < bd) ((bd = d), (best = h));
  }
  return best;
};
// clic o toque en la vista (x, y en px de pantalla). how: sel (botón izquierdo: elegir; con una
// herramienta, ordenar), ord (botón derecho: ordenar) o tap (dedo: elegir u ordenar según lo que haya)
function cmdTap(x, y, how, shift = false) {
  cw.chain = how === 'ord' && shift; // (Mayús + clic derecho: un paso más, cmdGive)
  const own = cmdNear(cw.hits, x, y, 26),
    foe = cw.tool === 'ir' || cw.tool === 'zona' ? null : cmdNear(cw.foes, x, y, 22);
  if (how === 'sel' && !cw.tool) {
    if (own) return cmdSelect(own.id, shift);
    if (foe) return cmdObjSet(foe.t);
    if (!shift && (cw.sel.size || cw.obj)) {
      cw.sel.clear();
      cw.obj = null;
      cw.msg = '';
      drawCmdWin(true);
    }
    return;
  }
  if (how === 'tap' && own && (!cw.sel.size || cw.sel.has(own.id))) return cmdSelect(own.id, true);
  // en táctil, tocar un enemigo lo elige como objetivo (salvo con ATACAR, que lo ordena al momento)
  if (how === 'tap' && foe && !cw.tool) return cmdObjSet(foe.t);
  if (!cw.sel.size) return own ? cmdSelect(own.id) : cmdSay(tr('ELIGE ANTES UNA UNIDAD'));
  if (cw.tool === 'atacar' && !foe) return cmdSay(tr('TOCA UN ENEMIGO PARA ATACARLO'));
  if (foe) {
    cw.obj = null;
    return cmdAttack(siteOf(foe.t));
  }
  const w = cwPick(x, y);
  if (!w) return;
  // el terreno: IR AHÍ Y MANTENER (con la herramienta ZONA, DEFENDER LA ZONA)
  if (cw.tool === 'zona') return cmdZone(w.x, w.z);
  cmdGoTo(w.x, w.z);
}
// DEFENDER LA ZONA en (x, z), de radio r (sin él, el de cada tipo); las que tienen tareas las conservan:
// las harán en esa zona
function cmdZone(x, z, r) {
  const a = { x, z, ...(r ? { r } : {}) };
  cmdGive(
    u =>
      u.order.k === 'tareas' && u.order.cats.length
        ? { k: 'tareas', cats: [...u.order.cats], ...a }
        : { k: 'zona', ...a },
    r ? `${tr('DEFENDER LA ZONA')} · ${Math.round(r)} m` : tr('DEFENDER LA ZONA'),
  );
}
// dónde está cada una (la tuya, las que están en el campo y las que vuelven)
function cmdWhere(u) {
  if (!u) return null;
  if (u.state === 'you') return S.dead ? null : S.pos;
  if (u.state === 'out' || u.state === 'rtb') return u.pos;
  return null;
}
const cwK = cv => cv.width / (2 * HALF);
const unitCol = u => (u.id === cmdMine ? '#ffd76a' : u.state === 'rtb' ? 'rgba(127,216,255,.5)' : CMD_COL);
// cards: rehacer la consola (no a cada fotograma: se perderían toques)
function drawCmdWin(cards = false) {
  if (!cmdOpen) return;
  if (cards) drawCmdCards();
}
// el minimapa en el lienzo cv (el de la consola o el de la ventana del mapa), a su tamaño en pantalla
function drawCmdMini(cv) {
  const r = cv.getBoundingClientRect(),
    sz = Math.round(Math.min(r.width, r.height) * Math.min(devicePixelRatio, 1.5));
  if (sz > 0 && cv.width !== sz) cv.width = cv.height = sz;
  if (sz > 0) {
    drawMissionMap(cv, MISSION);
    const g = cv.getContext('2d'),
      k = cwK(cv),
      px = x => (x + HALF) * k,
      pz = z => (z + HALF) * k,
      big = Math.max(1, cv.width / 500);
    // aeronaves enemigas en vuelo, en rojo
    g.fillStyle = '#ff5a4a';
    for (const t of targets) {
      if (!t.alive || !(t.fighter || t.kind === 'helicóptero')) continue;
      const p = t.group.position;
      g.fillRect(px(p.x) - 2 * big, pz(p.z) - 2 * big, 4 * big, 4 * big);
    }
    // el objetivo elegido: un aro rojo
    const oc = cmdObjOk() && siteCenterOf(cw.obj.site);
    if (oc) {
      g.beginPath();
      g.arc(px(oc.x), pz(oc.z), 9 * big, 0, 7);
      g.strokeStyle = '#ff5a4a';
      g.lineWidth = 2.5 * big;
      g.stroke();
    }
    // tus unidades: un punto (las elegidas, con aro blanco)
    for (const u of squad) {
      const p = cmdWhere(u);
      if (!p) continue;
      g.beginPath();
      g.arc(px(p.x), pz(p.z), 3.5 * big, 0, 7);
      g.fillStyle = u.state === 'you' ? '#ffd76a' : unitCol(u);
      g.fill();
      g.strokeStyle = cw.sel.has(u.id) ? '#fff' : '#000';
      g.lineWidth = cw.sel.has(u.id) ? 2 * big : 1;
      g.stroke();
    }
    // lo que abarca la vista 3D: el trapecio de suelo que se ve
    const corners = [
      [0, 0],
      [innerWidth, 0],
      [innerWidth, innerHeight],
      [0, innerHeight],
    ].map(([x, y]) => cwPick(x, y, true));
    if (corners.every(Boolean)) {
      g.beginPath();
      corners.forEach((c, i) => g[i ? 'lineTo' : 'moveTo'](px(c.x), pz(c.z)));
      g.closePath();
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = 1.5 * big;
      g.stroke();
    }
  }
}
// la consola: la fuerza, lo elegido y los botones
function drawCmdCards() {
  cwUnits.innerHTML = SWAP_ORDER.map((type, i) => {
    const chips = squad
      .filter(u => u.type === type)
      .map(u => {
        const you = u.state === 'you',
          ar = Math.max(0, Math.round(you ? S.armor : u.armor)),
          st = you ? 'out' : u.state === 'base' && u.order.k !== 'base' ? 'go' : u.state;
        const gr = cmdGroupsOf(u),
          warn = cmdWarn(u).map(w => tr(w));
        return `<button class="cw-chip st-${st}${cw.sel.has(u.id) ? ' sel' : ''}${u.id === cmdMine ? ' mine' : ''}${warn.length ? ' warn' : ''}" data-id="${u.id}" title="${u.name} · ${cmdStateTxt(u)}${warn.map(w => ` · ${w}`).join('')}"><b>${u.n}</b>${gr.length ? `<s>${gr.map(g => g + 1).join('')}</s>` : ''}<i style="--v:${ar}%" class="${ar < 40 ? 'low' : ''}"></i></button>`;
      })
      .join('');
    return `<div class="cw-row"><button class="cw-tn" data-type="${type}"><kbd>${i + 1}</kbd><span>${AC_SHORT[type]}</span></button>${chips}</div>`;
  }).join('');
  // lo elegido
  const sel = cmdSelected(),
    obj = cmdObjOk();
  let html;
  if (obj) {
    // el objetivo elegido: qué tiene, quién va ya, quién va ahora (las elegidas que pueden) y ATACAR
    const going = squad.filter(u => u.order.k === 'atacar' && u.order.site === obj.site && !cw.sel.has(u.id)),
      can = sel.filter(u => u.state !== 'you' && cmdCanSite(u, obj.site)),
      send = can.length;
    html = `<div><b class="foe">◆ ${sitePlace(obj.site) || siteWhat(obj.site)}</b>${sitePlace(obj.site) ? ` · ${siteWhat(obj.site)}` : ''}</div>${going.length ? `<div class="cw-num">${tr('YA VAN')}: ${cmdNames(going)}</div>` : ''}
      <div class="cw-num">${send ? `${tr('VAN')}: ${cmdNames(can)}` : tr(sel.length ? 'NINGUNA ELEGIDA PUEDE ATACARLO' : 'ELIGE QUIÉN VA: 1–5, G + 1–9, 0')}</div>
      <div class="cw-tasks"><button data-send class="go"${send ? '' : ' disabled'}>${tr('ATACAR')} ${send || ''}<kbd>T ↵</kbd></button><button data-obj>${tr('CANCELAR')}<kbd>Esc</kbd></button></div>`;
  } else if (sel.length) {
    const u = sel[0],
      you = u.state === 'you';
    if (sel.length === 1) {
      const msl = you ? Math.round(CMD_MSLS[u.type] * ammoFrac()) : u.msls,
        fuel = you ? S.fuel : u.time === Infinity ? null : u.time / CMD_TIME[u.type];
      html = `<div><b>${u.name}</b> · ${cmdStateTxt(u)}</div><div class="cw-ord">${cmdOrderTxt(u)}${u.queue?.length ? ` · ${tr('LUEGO')} ${u.queue.length}` : ''}</div>
        <div class="cw-num">${tr('BLINDAJE')} ${Math.max(0, Math.round(you ? S.armor : u.armor))} % · MSL ${msl}${fuel != null ? ` · ${tr('COMB.')} ${Math.round(Math.max(0, fuel) * 100)} %` : ''}${cmdWarn(
          u,
        )
          .map(w => ` · <u>${tr(w)}</u>`)
          .join('')}</div>`;
    } else {
      const orders = [...new Set(sel.map(cmdOrderTxt))];
      html = `<div><b>${sel.length} ${tr('UNIDADES')}</b> · ${cmdNames(sel)}</div><div class="cw-ord">${orders.length === 1 ? orders[0] : tr('ÓRDENES DISTINTAS')}</div>`;
    }
    const zoned = sel.filter(u => cmdAreaOf(u).x != null && u.order.k !== 'ir');
    // su zona (si la tienen): el radio, con − y +; y los objetivos: TODOS o los tipos marcados (combinables)
    if (zoned.length) {
      const rs = [...new Set(zoned.map(cmdZoneR))];
      html += `<div class="cw-zone"><em>${tr('ZONA')}</em><button data-zr="-1">−<kbd>,</kbd></button><b>${rs.length === 1 ? `${rs[0]} m` : tr('VARIOS')}</b><button data-zr="1">+<kbd>.</kbd></button></div>`;
    }
  } else
    html = `<div class="cw-none">${
      document.body.classList.contains('touch')
        ? tr('TOCA UNA FICHA O UNA MARCA PARA ELEGIRLA · LUEGO TOCA EL TERRENO (IR AHÍ) O UN ENEMIGO (ATACAR)')
        : cmdHint('nada')
    }</div>`;
  cwSel.innerHTML = html;
  cwAdv.innerHTML = cmdAdvHtml(sel);
  cmdAlertStep();
  drawCmdKeys();
  const touch = document.body.classList.contains('touch');
  const kbHint = touch ? '' : cw.tool && cw.msg ? ` · ${tr('INTRO: EN LA CRUZ DEL CENTRO')}` : '';
  cwHint.textContent =
    (cw.msg ||
      // en escritorio, todo con el teclado: lo que hace cada tecla ahora (en táctil, qué tocar)
      (cw.tool
        ? touch
          ? tr(
              {
                atacar: 'TOCA UN ENEMIGO PARA ATACARLO',
                escolta: 'TOCA UNA UNIDAD PROPIA PARA ESCOLTARLA',
                cubrir: 'TOCA UNA UNIDAD PROPIA PARA CUBRIRLA',
                zona: 'TOCA EL TERRENO: ZONA A DEFENDER · ARRASTRA DESDE EL CENTRO PARA MARCAR SU RADIO',
                ir: 'TOCA EL TERRENO: ADÓNDE IR',
              }[cw.tool],
            )
          : cmdHint(cw.tool)
        : obj
          ? touch
            ? tr('ELIGE QUIÉN VA (+ Y −, O TOCA SUS FICHAS) Y PULSA ENVIAR')
            : cmdHint('obj')
          : cw.sel.size
            ? touch
              ? tr('TOCA UN ENEMIGO (ATACAR), UNA UNIDAD PROPIA (ESCOLTAR) O EL TERRENO (IR AHÍ)')
              : cmdHint('sel')
            : '')) + kbHint;
  // el título: el tiempo y si está en pausa
  cmdWin.querySelector('.mw-title').textContent =
    `${tr('MANDO')} · ${fmtTime(missionTime)}${paused ? ` · ${tr('PAUSA')}` : ''}`;
  // las órdenes que llevan las elegidas (menos tú): sus botones, iluminados
  const cur = new Set(sel.filter(u => u.state !== 'you').map(cmdOrderBtn));
  for (const b of cmdWin.querySelectorAll('[data-cw]')) {
    const id = b.dataset.cw;
    b.classList.toggle('cur', cur.has(id));
    const lab = b.querySelector('span') ?? b; // (los de órdenes: el texto en un span y la tecla en kbd)
    const kb = b.querySelector('kbd[data-k]'); // (una tecla escrita con Mayús: en inglés, «Shift»)
    if (kb) kb.textContent = kb.dataset.k.replace(/Mayús/, isEN() ? 'Shift' : 'Mayús');
    lab.textContent = tr(id === 'pause' ? (paused ? 'REANUDAR' : 'PAUSA') : (lab.dataset.es ??= lab.textContent));
    b.classList.toggle('on', cw.tool === id || (id === 'pause' && paused));
    if (id === 'take') {
      const u = sel.length === 1 && sel[0];
      b.disabled = !u || u.state === 'down' || !(u.type === AIRCRAFT || swapAllowed());
    } else if (!['pause', 'menu', 'close', 'help', 'layer'].includes(id)) b.disabled = !sel.length && id !== 'ver';
  }
  drawCmdTac();
  cmdDockApply();
}
// → spec.md §8.6 Modo Mando
// bajo la cabecera de la consola, solo el aviso pendiente (⌫ la manda a la base): sin leyenda de teclas
// (las teclas están en la AYUDA y en cada botón)
function drawCmdKeys() {
  const al = cw.alert && cmdById(cw.alert);
  cwKeysBox.hidden = !al;
  cwKeysBox.innerHTML = al ? `<div>${cmdKeysHtml([['⌫', `${al.name} ${tr('A LA BASE')}`]])}</div>` : '';
}
// → spec.md §8.6 Modo Mando
// aviso con acción: cuando una unidad en el campo pasa a tener el blindaje bajo o poco combustible (antes
// de que vuelva sola, sin nada), se avisa una vez con lo que se puede hacer: ⌫ (Retroceso) la manda a la
// base sin tocar lo elegido. El aviso sigue en la leyenda mientras siga en el campo con ese problema
function cmdAlertStep() {
  const a = cw.alert && cmdById(cw.alert);
  if (a && (a.state !== 'out' || a.order.k === 'base' || !cmdWarn(a).length)) cw.alert = null;
  for (const u of squad) {
    if (u.state !== 'out' || u.order.k === 'base') continue;
    const w = cmdWarn(u).filter(x => x !== 'SIN MUNICIÓN'); // (sin munición ya vuelve sola)
    if (!w.length) continue;
    const key = `${u.id}:${w.join()}`;
    if (cw.warned.has(key)) continue;
    cw.warned.add(key);
    cw.alert = u.id;
    cw.msg = `${u.name}: ${w.map(x => tr(x)).join(' · ')} · ⌫ ${tr('A LA BASE')}`;
    beep(520, 0.12, 'square', 0.035, 400);
  }
}
function cmdAlertBase() {
  const u = cw.alert && cmdById(cw.alert);
  cw.alert = null;
  if (!u || u.state !== 'out') return;
  cmdOrder(u, { k: 'base' });
  cw.msg = `${u.name}: ${tr('A LA BASE')}`;
  beep(700, 0.06, 'triangle', 0.04, 950);
  drawCmdWin(true);
}
// [[teclas separadas por espacios, qué hacen] …] → cada tecla dibujada como tecla (en inglés, sus nombres)
const CMD_KEY_EN = { RePág: 'PgUp', AvPág: 'PgDn', Mayús: 'Shift', Intro: 'Enter' };
const cmdKeysHtml = list =>
  list
    .map(
      ([k, what]) =>
        `<span>${k
          .split(' ')
          .map(x => `<kbd>${isEN() ? (CMD_KEY_EN[x] ?? x) : x}</kbd>`)
          .join('')}${what ? ` ${tr(what)}` : ''}</span>`,
    )
    .join('');
// la fuerza: clic en una ficha la elige (Mayús o táctil: añadir o quitar); doble clic, centrar la vista
// en ella; en el tipo, todas las de ese tipo
cwUnits.addEventListener('pointerdown', e => {
  const chip = e.target.closest('[data-id]'),
    tn = e.target.closest('[data-type]');
  if (!chip && !tn) return;
  e.preventDefault();
  const add = e.shiftKey || e.pointerType === 'touch' || !!cw.obj; // con un objetivo elegido, añadir o quitar
  if (tn) return cmdPickType(tn.dataset.type, e.shiftKey);
  const id = chip.dataset.id,
    now = performance.now();
  if (cw.lastCard === id && now - cw.lastT < 350) {
    cw.sel = new Set([id]);
    return cmdCenter3d();
  }
  cw.lastCard = id;
  cw.lastT = now;
  cmdSelect(id, add);
});
function cwSelDown(e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  e.preventDefault();
  if (b.dataset.goal) return cmdGoal(b.dataset.goal);
  if ('send' in b.dataset) return cmdObjSend();
  if ('obj' in b.dataset) {
    cw.obj = cw.cur = null;
    return drawCmdWin(true);
  }
  if (b.dataset.zr) return cmdZoneResize(+b.dataset.zr);
  if (b.dataset.stance) return cmdStance(b.dataset.stance);
}
cwSel.addEventListener('pointerdown', cwSelDown);
cwAdv.addEventListener('pointerdown', cwSelDown);
// el radio de la zona de las elegidas que la tienen: + (×1,25) o − (×0,8), entre 40 y 2500 m; sin nada
// elegido, el de las que acaban de recibir la orden (cw.last)
function cmdZoneResize(d) {
  const zoned = (cw.sel.size ? cmdSelected() : cw.last.map(cmdById).filter(Boolean)).filter(
    u => cmdAreaOf(u).x != null && u.order.k !== 'ir',
  );
  for (const u of zoned)
    u.order.r = THREE.MathUtils.clamp(Math.round(cmdZoneR(u) * (d > 0 ? 1.25 : 0.8)), ...CMD_ZONE_R);
  if (zoned.length) cw.msg = `${cmdNames(zoned)}: ${tr('ZONA')} ${cmdZoneR(zoned[0])} m`;
  beep(900, 0.04, 'square', 0.03);
  drawCmdWin(true);
}
// minimapa: tocar o arrastrar lleva la cámara allí
// tocar o arrastrar en el minimapa lleva la vista allí
function cwMini(e, cv) {
  const r = cv.getBoundingClientRect(),
    k = cwK(cv),
    x = ((e.clientX - r.left) * cv.width) / r.width / k - HALF,
    z = ((e.clientY - r.top) * cv.height) / r.height / k - HALF;
  cmdCam.tx = cmdCam.x = THREE.MathUtils.clamp(x, -HALF, HALF);
  cmdCam.tz = cmdCam.z = THREE.MathUtils.clamp(z, -HALF, HALF);
  drawCmdMini(cv);
}
function cwMiniBind(cv) {
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    cw.mini = true;
    cwMini(e, cv);
  });
  cv.addEventListener('pointermove', e => cw.mini && cwMini(e, cv));
  cv.addEventListener('pointerup', () => (cw.mini = false));
}

// ---- la vista 3D ----
const _cmdV = new THREE.Vector3(),
  _cmdRay = new THREE.Raycaster();
// de la pantalla al suelo: el punto del terreno bajo (x, y) (px de pantalla); flat: contra el plano
// (más barato; para el recuadro del minimapa)
function cwPick(x, y, flat = false) {
  _cmdRay.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera);
  const o = _cmdRay.ray.origin,
    d = _cmdRay.ray.direction;
  if (d.y > -0.01) return null;
  if (flat) {
    const t = -o.y / d.y;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  // por pasos a lo largo del rayo, hasta pasar bajo el terreno
  const step = Math.max(2, cmdCam.dist / 150);
  for (let t = 0; t < cmdCam.dist * 6; t += step) {
    const px = o.x + d.x * t,
      pz = o.z + d.z * t;
    if (o.y + d.y * t <= groundHeightAt(px, pz, 0)) return { x: px, z: pz };
  }
  return null;
}
// de un punto del mundo a la pantalla (null si queda detrás de la cámara)
function cwScreen(x, y, z) {
  _cmdV.set(x, y, z).project(camera);
  if (_cmdV.z > 1) return null;
  return { x: ((_cmdV.x + 1) / 2) * innerWidth, y: ((1 - _cmdV.y) / 2) * innerHeight };
}
// alto de la consola de abajo: el punto al que mira la cámara queda en el centro de lo que se ve
// → spec.md §8.6 Modo Mando
// dónde va la consola: a la derecha o, en Opciones, a la izquierda (se guarda). En vertical, abajo
const CMD_DOCK_NAME = { izquierda: 'IZQUIERDA', derecha: 'DERECHA' },
  cmdDockSet = () => (settings.cmdDock === 'izquierda' ? 'izquierda' : 'derecha');
const cmdDock = () => (innerWidth < innerHeight ? 'abajo' : cmdDockSet());
function cmdDockNext() {
  settings.cmdDock = cmdDockSet() === 'derecha' ? 'izquierda' : 'derecha';
  saveSettings();
  if (!cmdOpen) return;
  cmdSay(`${tr('CONSOLA')}: ${tr(CMD_DOCK_NAME[settings.cmdDock])}`);
  drawCmdSide();
  drawCmdWin(true);
}
// (también al volver de Opciones: se rehace con la consola)
function cmdDockApply() {
  const dock = cmdDock();
  cmdWin.classList.toggle('dock-lat', dock !== 'abajo');
  cmdWin.classList.toggle('dock-izq', dock === 'izquierda');
  cmdWin.classList.toggle('dock-der', dock === 'derecha');
}
// lo que queda a la vista fuera de la consola
function cwFree() {
  const bar = cmdWin.querySelector('.cw-bar'),
    d = cmdDock();
  if (d === 'abajo')
    return { left: 0, top: 0, width: innerWidth, height: innerHeight - Math.min(bar.offsetHeight, innerHeight * 0.6) };
  const w = bar.offsetWidth;
  return { left: d === 'izquierda' ? w : 0, top: 0, width: innerWidth - w, height: innerHeight };
}
// la cámara (desde updateCamera, camera.js): mira al punto (x, z) desde arriba e inclinada
function cmdCamera(dt) {
  const c = cmdCam,
    kb = (...k) => cwHelp.hidden && k.some(x => cwKeys.has(x)), // (con la ayuda abierta, las teclas son suyas)
    sp = c.dist * 1.3 * dt * (cwKeys.has('ShiftLeft') || cwKeys.has('ShiftRight') ? 2.5 : 1),
    fx = -Math.sin(c.yaw),
    fz = -Math.cos(c.yaw);
  // en tu mapa con punto de referencia (mapwin.js), las flechas mueven el punto (respecto a la vista) y la
  // vista, solo W A S D
  const wpk = mapOpen && waypoint,
    ar = (k, a) => kb(k) || (!wpk && kb(a)),
    f = (ar('KeyW', 'ArrowUp') ? 1 : 0) - (ar('KeyS', 'ArrowDown') ? 1 : 0),
    r = (ar('KeyD', 'ArrowRight') ? 1 : 0) - (ar('KeyA', 'ArrowLeft') ? 1 : 0);
  c.tx += (fx * f - fz * r) * sp;
  c.tz += (fz * f + fx * r) * sp;
  if (wpk) {
    const wf = (kb('ArrowUp') ? 1 : 0) - (kb('ArrowDown') ? 1 : 0),
      wr = (kb('ArrowRight') ? 1 : 0) - (kb('ArrowLeft') ? 1 : 0),
      ws = sp * 0.5;
    waypoint.x += (fx * wf - fz * wr) * ws;
    waypoint.z += (fz * wf + fx * wr) * ws;
  }
  c.yaw += ((kb('KeyQ') ? 1 : 0) - (kb('KeyE') ? 1 : 0)) * 1.4 * dt;
  // RePág (o + del teclado numérico) acerca y AvPág (o −) aleja, sin soltar: ×4,5 por segundo
  const zk = (kb('PageDown', 'NumpadSubtract') ? 1 : 0) - (kb('PageUp', 'NumpadAdd') ? 1 : 0);
  if (zk) c.tdist = THREE.MathUtils.clamp(c.tdist * Math.exp(zk * 1.5 * dt), CMD_DIST[0], CMD_DIST[1]);
  c.tilt = THREE.MathUtils.clamp(
    c.tilt + ((kb('KeyR') ? 1 : 0) - (kb(mapOpen ? 'KeyF' : 'KeyV') ? 1 : 0)) * 0.8 * dt, // (en tu mapa, V es el FLIR)
    CMD_PITCH_LIM[0] - CMD_PITCH[1],
    CMD_PITCH_LIM[1] - CMD_PITCH[0],
  );
  cmdKeepIn(c);
  c.x = THREE.MathUtils.damp(c.x, c.tx, 10, dt);
  c.z = THREE.MathUtils.damp(c.z, c.tz, 10, dt);
  c.dist = THREE.MathUtils.damp(c.dist, c.tdist, 9, dt);
  const gy = groundHeightAt(c.x, c.z, 0),
    pitch = cmdPitch(c),
    h = Math.sin(pitch) * c.dist,
    back = Math.cos(pitch) * c.dist;
  camera.position.set(c.x - fx * back, gy + h, c.z - fz * back);
  camera.position.y = Math.max(camera.position.y, groundHeightAt(camera.position.x, camera.position.z, 0) + 15);
  camera.lookAt(c.x, gy, c.z);
  // la consola (o, en la ventana del mapa, la ficha) tapa parte de la pantalla: el centro de la imagen
  // va al centro de lo que queda a la vista
  const vis = mapOpen ? mwArea.getBoundingClientRect() : cwFree();
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    innerWidth / 2 - (vis.left + vis.width / 2),
    innerHeight / 2 - (vis.top + vis.height / 2),
    innerWidth,
    innerHeight,
  );
  const far = Math.round(Math.min(c.dist * 4 + 800, c.dist + VIEW_FAR[1]));
  camera.far = far;
  camera.updateProjectionMatrix();
  if (cw.fog && scene.fog === cw.fog.f) Object.assign(scene.fog, { near: c.dist * 0.9, far: c.dist * 3.5 + 400 });
  // la sombra del sol, donde se mira
  sun.position.set(c.x + sunOffset[0], sunOffset[1], c.z + sunOffset[2]);
  sun.target.position.set(c.x, 0, c.z);
}
// al salir, la cámara vuelve a ser la de siempre
function cmdCamOff() {
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
// acercar o alejar (k > 1, alejar) hacia el punto (x, y) de la pantalla
function cmdZoom(k, x = innerWidth / 2, y = innerHeight / 2) {
  const c = cmdCam,
    d = THREE.MathUtils.clamp(c.tdist * k, CMD_DIST[0], cmdDistMax()),
    w = cwPick(x, y, true);
  if (w) {
    const f = 1 - d / c.tdist;
    c.tx += (w.x - c.tx) * f;
    c.tz += (w.z - c.tz) * f;
  }
  c.tdist = d;
}
// arrastrar la vista: el suelo sigue al dedo
function cmdPan(dx, dy) {
  const c = cmdCam,
    m = (2 * c.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / innerHeight,
    fx = -Math.sin(c.yaw),
    fz = -Math.cos(c.yaw),
    dyk = dy / Math.sin(cmdPitch(c)); // en profundidad el suelo se ve escorzado
  c.tx += (fz * dx + fx * dyk) * m;
  c.tz += (-fx * dx + fz * dyk) * m;
  c.x = c.tx;
  c.z = c.tz;
}
// girar (dx) e inclinar (dy: arrastrar hacia arriba, más rasante) la vista, con el botón central
function cmdOrbit(dx, dy) {
  const c = cmdCam;
  c.yaw += dx * 0.006;
  c.tilt = THREE.MathUtils.clamp(c.tilt + dy * 0.004, CMD_PITCH_LIM[0] - CMD_PITCH[1], CMD_PITCH_LIM[1] - CMD_PITCH[0]);
}
// centrar en las elegidas (o en tu unidad)
function cmdCenter3d() {
  const ps = (cw.sel.size ? cmdSelected() : [cmdById(cmdMine)]).map(cmdWhere).filter(Boolean);
  if (!ps.length) return cmdSay(tr('EN LA BASE'));
  cmdCam.tx = ps.reduce((a, p) => a + p.x, 0) / ps.length;
  cmdCam.tz = ps.reduce((a, p) => a + p.z, 0) / ps.length;
  beep(900, 0.03, 'square', 0.02);
  drawCmdWin(true);
}
const foeAir = t => t.fighter || t.kind === 'helicóptero';
// un círculo sobre el suelo de centro (x, z) y radio R (fill: también relleno)
function cwCircle(g, x0, z0, R, fill = false) {
  g.beginPath();
  let first = true;
  for (let i = 0; i <= 48; i++) {
    const an = (i / 48) * Math.PI * 2,
      x = x0 + Math.cos(an) * R,
      z = z0 + Math.sin(an) * R,
      q = cwScreen(x, groundHeightAt(x, z, 0), z);
    if (!q) {
      first = true;
      continue;
    }
    g[first ? 'moveTo' : 'lineTo'](q.x, q.y);
    first = false;
  }
  if (fill) g.fill();
  g.stroke();
}
// el destino de una orden IR: un aro con una cruz sobre el suelo
function cwDest(g, o, sel) {
  const b = cwScreen(o.x, groundHeightAt(o.x, o.z, 0) + 0.5, o.z);
  if (!b) return;
  g.setLineDash([]);
  g.strokeStyle = `rgba(127,216,255,${sel ? 1 : 0.6})`;
  g.lineWidth = sel ? 2 : 1.2;
  g.beginPath();
  g.ellipse(b.x, b.y, 7, 4, 0, 0, 7);
  g.moveTo(b.x - 4, b.y);
  g.lineTo(b.x + 4, b.y);
  g.moveTo(b.x, b.y - 4);
  g.lineTo(b.x, b.y + 4);
  g.stroke();
}
// un rótulo con borde oscuro
function cwLabel(g, txt, x, y, col) {
  g.lineWidth = 3.5;
  g.strokeStyle = 'rgba(0,0,0,.85)';
  g.strokeText(txt, x, y);
  g.fillStyle = col;
  g.fillText(txt, x, y);
}
// las marcas propias de la ventana del mapa: tu aeronave, en amarillo
function drawMapMarks(g) {
  // las bases avanzadas (outposts.js) y los puentes caídos (routes.js)
  for (const f of fobs) {
    const q = cwScreen(f.x, f.y + 1, f.z);
    if (!q) continue;
    drawFobFlag(g, q.x, q.y, f.own, 1.6);
    cwLabel(g, tr('AVANZADA'), q.x, q.y + 13, f.own ? '#7fbcff' : '#e8e6dc');
  }
  for (const b of bridges) {
    const q = b.up ? null : cwScreen(b.x, 1, b.z);
    if (q) cwLabel(g, `✕ ${tr('PUENTE')}`, q.x, q.y, '#ff8a7a');
  }
  // → spec.md §13.4 Otros elementos
  // en tu mapa, el alcance contra lo que llevas (enemies.js) solo de los enemigos que te alcanzan ahora
  // y del que está bajo el ratón. Un círculo rojo discontinuo en el
  // suelo (más marcado si estás dentro) con su valor en el borde de arriba
  // el punto de referencia (mapwin.js): rombo turquesa en el suelo con su distancia
  if (waypoint) {
    const q = cwScreen(waypoint.x, groundHeightAt(waypoint.x, waypoint.z, 0) + 1, waypoint.z);
    if (q) {
      g.save();
      g.strokeStyle = WP_COL;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(q.x, q.y - 10);
      g.lineTo(q.x + 10, q.y);
      g.lineTo(q.x, q.y + 10);
      g.lineTo(q.x - 10, q.y);
      g.closePath();
      g.stroke();
      g.font = 'bold 11px ui-monospace, monospace';
      g.textAlign = 'center';
      cwLabel(
        g,
        `◎ ${tr('PUNTO')} · ${fmtDist(Math.hypot(waypoint.x - S.pos.x, waypoint.z - S.pos.z))}`,
        q.x,
        q.y - 18,
        WP_COL,
      );
      g.restore();
    }
  }
  if (mapOpen && !S.dead) {
    const hover = cw.mouse && cmdNear(cw.foes, cw.mouse.x, cw.mouse.y, 22),
      chosen = (f, r) =>
        f === hover ||
        f.t === desigT || // (el objetivo designado: N o Tab, mapwin.js)
        Math.hypot(S.pos.x - f.t.group.position.x, S.pos.z - f.t.group.position.z) < r;
    g.save();
    g.font = 'bold 11px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const f of cw.foes) {
      const t = f.t,
        r = t.alive && chosen(f, enemyRange(t)) ? enemyRange(t) : 0;
      if (!r) continue;
      const p = t.group.position,
        y = groundHeightAt(p.x, p.z, 0) + 0.5,
        inside = Math.hypot(S.pos.x - p.x, S.pos.z - p.z) < r,
        col = inside ? 'rgba(255,59,48,.95)' : 'rgba(255,90,60,.6)';
      g.setLineDash([5, 4]);
      g.beginPath();
      let ok = false,
        top = null;
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2,
          q = cwScreen(p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r);
        if (!q) {
          ok = false;
          continue;
        }
        if (!top || q.y < top.y) top = q;
        ok ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y);
        ok = true;
      }
      g.strokeStyle = col;
      g.lineWidth = inside ? 2 : 1.3;
      g.stroke();
      g.setLineDash([]);
      if (top) cwLabel(g, fmtDist(r), top.x, top.y - 7, col);
    }
    g.restore();
  }
  // el objetivo designado (N o Tab): una recta de tu aeronave a él con su distancia y su rumbo, y alrededor
  // de ti el alcance del arma elegida (verde si lo tienes dentro; si no, ámbar), con su nombre
  const dsg = mapOpen && !S.dead ? desigUnit() : null;
  if (dsg) {
    const tp = dsg.group.position,
      gy0 = groundHeightAt(S.pos.x, S.pos.z, 0),
      a = cwScreen(S.pos.x, gy0 + 1, S.pos.z),
      b = cwScreen(tp.x, groundHeightAt(tp.x, tp.z, 0) + 1, tp.z),
      d = Math.hypot(tp.x - S.pos.x, tp.z - S.pos.z),
      brg = Math.round(((Math.atan2(tp.x - S.pos.x, -(tp.z - S.pos.z)) * 180) / Math.PI + 360) % 360) % 360,
      R = weaponReach(),
      bomb = !gunSel && ROCKETS[rocketSel].id === 'bomb', // (la bomba cae a R m: ±14 m es dar)
      inRange = R != null && (bomb ? Math.abs(d - R) <= 14 : d <= R),
      rc = inRange ? '#8fe07a' : '#ffb84a';
    g.save();
    g.font = 'bold 11px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (R) {
      g.beginPath();
      let ok = false,
        top = null;
      for (let i = 0; i <= 64; i++) {
        const an = (i / 64) * Math.PI * 2,
          x = S.pos.x + Math.cos(an) * R,
          z = S.pos.z + Math.sin(an) * R,
          q = cwScreen(x, groundHeightAt(x, z, 0) + 0.5, z);
        if (!q) {
          ok = false;
          continue;
        }
        if (!top || q.y < top.y) top = q;
        ok ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y);
        ok = true;
      }
      g.strokeStyle = rc;
      g.lineWidth = 2;
      g.stroke();
      if (top) cwLabel(g, `${tr(weaponName())} · ${fmtDist(R)}`, top.x, top.y - 8, rc);
    }
    if (a && b) {
      g.strokeStyle = DESIG_COL;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      cwLabel(
        g,
        `${fmtDist(d)} · ${tr('RUMBO')} ${String(brg).padStart(3, '0')}°${R == null ? '' : inRange ? ` · ${tr('EN ALCANCE')}` : d > R ? ` · ${tr('ACÉRCATE')} ${fmtDist(d - R - (bomb ? 14 : 0))}` : ` · ${tr('ALÉJATE')} ${fmtDist(R - 14 - d)}`}`,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2 - 10,
        DESIG_COL,
      );
    }
    g.restore();
  }
  if (!cmdOpen && !S.dead && !squad.some(u => u.state === 'you')) {
    const gy = groundHeightAt(S.pos.x, S.pos.z, 0),
      top = cwScreen(S.pos.x, Math.max(S.pos.y, gy) + 2, S.pos.z),
      R = Math.max(9, Math.min(22, 2600 / cmdCam.dist));
    if (top) {
      g.beginPath();
      g.ellipse(top.x, top.y, R, R * 0.6, 0, 0, 7);
      g.strokeStyle = '#ffd76a';
      g.lineWidth = 2.5;
      g.stroke();
      cwLabel(g, AC_SHORT[AIRCRAFT], top.x, top.y - R * 0.6 - 8, '#ffd76a');
    }
  }
}
// la capa sobre la vista 3D, a cada fotograma (loop.js): marcas, órdenes, recuadro y rótulos
function drawCmdView() {
  if (!view3d()) return;
  const dpr = Math.min(devicePixelRatio || 1, 1.5),
    W = innerWidth,
    H = innerHeight,
    cv = cmdOpen ? cwView : mwView;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.font = 'bold 12px ui-monospace, monospace';
  g.textAlign = 'center';
  if (cmdOpen && cw.layer) drawTacThreats(g);
  // enemigos: sobre cada uno, el icono de su tipo en rojo, como en el minimapa; bajo el ratón, su nombre
  cw.foes = [];
  for (const t of targets) {
    if (!t.alive || t.site == null || t.host || t.kind === 'rehén') continue;
    const p = t.group.position,
      sp = cwScreen(p.x, p.y + (foeAir(t) ? 3 : 5), p.z);
    if (!sp || sp.x < -20 || sp.y < -20 || sp.x > W + 20 || sp.y > H + 20) continue;
    cw.foes.push({ t, x: sp.x, y: sp.y });
    // (sin alerta, más claro)
    const w = t.kind === 'soldado' ? 20 : 30;
    g.globalAlpha = t.alert ? 1 : 0.8;
    if (!OBJ_ICON[t.kind] || !drawIcon(g, t.kind, t.alert ? '#ff3a2a' : '#ff7562', sp.x, sp.y, w)) {
      g.fillStyle = '#ff5a4a'; // (sin icono, o aún sin cargar)
      g.fillRect(sp.x - 4, sp.y - 4, 8, 8);
    }
    g.globalAlpha = 1;
  }
  // (en tu mapa, sin ratón encima de ninguno: el objetivo designado, N o Tab)
  const hover = (cw.mouse && cmdNear(cw.foes, cw.mouse.x, cw.mouse.y, 22)) || (mapOpen && mapSelFoe()) || null;
  // el objetivo elegido: un aro rojo en cada unidad suya, su nombre y una línea amarilla desde cada
  // elegida que puede ir (las de la base, desde su salida)
  const obj = cmdObjOk();
  if (obj) {
    const c = siteCenterOf(obj.site),
      cs = cwScreen(c.x, groundHeightAt(c.x, c.z, 0) + 1, c.z);
    g.strokeStyle = '#ff5a4a';
    g.lineWidth = 2;
    for (const f of cw.foes)
      if (siteOf(f.t) === obj.site) {
        g.beginPath();
        g.arc(f.x, f.y, 18, 0, 7);
        g.stroke();
      }
    if (cs) {
      g.setLineDash([4, 5]);
      g.strokeStyle = 'rgba(255,215,106,.8)';
      for (const u of cmdSelected()) {
        if (!cmdCanSite(u, obj.site)) continue;
        const p = cmdWhere(u) ?? cmdHome(u),
          a = cwScreen(p.x, groundHeightAt(p.x, p.z, 0) + 1, p.z);
        if (!a) continue;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(cs.x, cs.y);
        g.stroke();
      }
      g.setLineDash([]);
      const txt = `◆ ${siteName(obj.site)}`;
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(txt, cs.x, cs.y - 22);
      g.fillStyle = '#ff9a8a';
      g.fillText(txt, cs.x, cs.y - 22);
    }
  }
  // los pasos que esperan (órdenes encadenadas): una línea de punto a punto desde su orden y, en cada uno,
  // su número (2, 3…)
  function cwRoute(g, u, sel) {
    const pt = o =>
      o.k === 'escolta' || o.k === 'cubrir' ? cmdCenter(o.refs.filter(r => r !== u.id)) : o.x != null ? o : null;
    let prev = pt(u.order);
    g.save();
    g.setLineDash([3, 5]);
    g.lineWidth = sel ? 2 : 1;
    g.strokeStyle = g.fillStyle = `rgba(255,215,106,${sel ? 0.9 : 0.45})`;
    g.font = 'bold 11px ui-monospace, monospace';
    g.textAlign = 'center';
    u.queue.forEach((o, i) => {
      const p = pt(o);
      if (!p) return;
      const a = prev && cwScreen(prev.x, groundHeightAt(prev.x, prev.z, 0) + 1, prev.z),
        b = cwScreen(p.x, groundHeightAt(p.x, p.z, 0) + 1, p.z);
      if (a && b) {
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      if (b) g.fillText(String(i + 2), b.x, b.y - 8);
      prev = p;
    });
    g.restore();
  }
  // órdenes: línea discontinua a su blanco, su zona (con su radio) o lo que escolta (de todas; las de
  // las elegidas, más gruesas)
  for (const u of squad) {
    const p = cmdWhere(u);
    // (las que aún están en la base con la orden IR: ya se ve adónde irán)
    if (!p && u.state === 'base' && u.order.k === 'ir') cwDest(g, u.order, cw.sel.has(u.id));
    if (!p || u.state === 'rtb' || u.state === 'you') continue;
    const o = u.order;
    let to = null;
    if (u.tgt?.alive) to = u.tgt.group.position;
    else if (o.k === 'atacar' || o.k === 'ir') to = { x: o.x, z: o.z };
    else if (o.k === 'zona' || (o.k === 'tareas' && o.x != null))
      to = u.station ?? o; // su sitio en la zona
    else if (o.k === 'escolta' || o.k === 'cubrir') to = cmdCenter(o.refs.filter(r => r !== u.id));
    if (!to) continue;
    const a = cwScreen(p.x, groundHeightAt(p.x, p.z, 0) + 1, p.z),
      b = cwScreen(to.x, groundHeightAt(to.x, to.z, 0) + 1, to.z);
    const sel = cw.sel.has(u.id),
      // capa táctica: con su blanco a tiro, línea de fuego (continua y más gruesa); y una punta de flecha
      fire = cw.layer && u.tgt?.alive && Math.hypot(to.x - p.x, to.z - p.z) <= u.wp.range;
    g.setLineDash(fire ? [] : [7, 6]);
    g.strokeStyle = u.tgt?.alive
      ? `rgba(255,110,90,${sel || fire ? 0.9 : 0.45})`
      : `rgba(127,216,255,${sel ? 0.9 : 0.4})`;
    g.lineWidth = sel ? 2.5 : fire ? 2 : 1.2;
    if (a && b) {
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      if (cw.layer && Math.hypot(b.x - a.x, b.y - a.y) > 24) {
        const an = Math.atan2(b.y - a.y, b.x - a.x);
        g.setLineDash([]);
        g.beginPath();
        g.moveTo(b.x - Math.cos(an - 0.45) * 10, b.y - Math.sin(an - 0.45) * 10);
        g.lineTo(b.x, b.y);
        g.lineTo(b.x - Math.cos(an + 0.45) * 10, b.y - Math.sin(an + 0.45) * 10);
        g.stroke();
        g.setLineDash(fire ? [] : [7, 6]);
      }
    }
    if (o.k === 'ir') cwDest(g, o, sel);
    if (u.queue?.length) cwRoute(g, u, sel);
    const zone = o.k === 'zona' || (o.k === 'tareas' && o.x != null);
    const st =
      zone && sel && u.station && cwScreen(u.station.x, groundHeightAt(u.station.x, u.station.z, 0) + 1, u.station.z);
    if (st) {
      // su sitio en la zona: un punto; y en el borde de su círculo, el radio
      g.setLineDash([]);
      g.beginPath();
      g.arc(st.x, st.y, 4, 0, 7);
      g.stroke();
      const e = cwScreen(o.x, groundHeightAt(o.x, o.z - cmdZoneR(u), 0) + 1, o.z - cmdZoneR(u));
      if (e) {
        g.save();
        cwLabel(g, `${AC_SHORT[u.type]} ${cmdZoneR(u)} m`, e.x, e.y - 6, CMD_COL);
        g.restore();
      }
      g.setLineDash([7, 6]);
    }
    // su zona: el círculo sobre el suelo (su radio de acción); con la capa táctica, también las de las demás
    if ((zone || o.k === 'atacar') && sel) cwCircle(g, o.x, o.z, zone ? cmdZoneR(u) : 60);
    else if (zone && cw.layer) {
      g.strokeStyle = 'rgba(127,216,255,.25)';
      g.lineWidth = 1;
      cwCircle(g, o.x, o.z, cmdZoneR(u));
    }
    g.setLineDash([]);
  }
  // con una orden que espera un toque, la cruz del centro (Intro la da ahí; con ratón, también vale el clic)
  if (cmdOpen && cw.tool && !document.body.classList.contains('touch')) {
    const c = cwCenterPt();
    g.strokeStyle = CMD_COL;
    g.lineWidth = 2;
    g.beginPath();
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      g.moveTo(c.x + dx * 6, c.y + dy * 6);
      g.lineTo(c.x + dx * 16, c.y + dy * 16);
    }
    g.stroke();
  }
  // la zona que se está marcando (ZONA, arrastrando): el círculo y su radio
  const zd = cw.zoneDraft;
  if (zd) {
    g.strokeStyle = CMD_COL;
    g.lineWidth = 2.5;
    g.fillStyle = 'rgba(127,216,255,.12)';
    cwCircle(g, zd.x, zd.z, zd.r, true);
    const c = cwScreen(zd.x, groundHeightAt(zd.x, zd.z, 0) + 1, zd.z);
    if (c) {
      g.beginPath();
      g.arc(c.x, c.y, 4, 0, 7);
      g.stroke();
      g.save();
      cwLabel(g, `${tr('ZONA')} ${Math.round(zd.r)} m`, c.x, c.y - 10, CMD_COL);
      g.restore();
    }
  }
  // tus unidades: aro (las que vuelan, con un palo hasta su sombra), nombre y blindaje
  cw.hits = [];
  for (const u of squad) {
    const p = cmdWhere(u);
    if (!p) continue;
    const gy = groundHeightAt(p.x, p.z, 0),
      top = cwScreen(p.x, Math.max(p.y, gy) + 2, p.z),
      foot = cwScreen(p.x, gy + 0.3, p.z);
    if (!top || !foot) continue;
    const col = unitCol(u),
      sel = cw.sel.has(u.id),
      R = Math.max(9, Math.min(22, 2600 / cmdCam.dist));
    cw.hits.push({ id: u.id, x: top.x, y: top.y });
    if (Math.hypot(top.x - foot.x, top.y - foot.y) > 6) {
      g.strokeStyle = 'rgba(127,216,255,.5)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(foot.x, foot.y);
      g.lineTo(top.x, top.y);
      g.stroke();
      g.beginPath();
      g.ellipse(foot.x, foot.y, R * 0.5, R * 0.25, 0, 0, 7);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(top.x, top.y, R, R * 0.6, 0, 0, 7);
    g.strokeStyle = sel ? '#7dff6a' : col;
    g.lineWidth = sel ? 3 : 2;
    g.stroke();
    // encima, sus barras: blindaje (verde, ámbar por debajo de 60, rojo por debajo de 40), munición (azul)
    // y, las que vuelan, combustible (ámbar); con un aviso, un ! rojo a la derecha
    const you = u.state === 'you',
      ar = Math.max(0, you ? S.armor : u.armor),
      am = THREE.MathUtils.clamp(you ? ammoFrac() : u.msls / CMD_MSLS[u.type], 0, 1),
      fu = u.ground ? null : THREE.MathUtils.clamp(you ? S.fuel : u.time / (CMD_TIME[u.type] ?? Infinity), 0, 1),
      bars = [
        [ar / 100, ar < 40 ? '#ff5a4a' : ar < 60 ? '#ffb84a' : '#7ee07e', 3],
        [am, '#7fd8ff', 2],
        ...(fu != null && isFinite(fu) ? [[fu, '#ffd76a', 2]] : []),
      ],
      bh = bars.reduce((h, b) => h + b[2] + 1, 0),
      ty = top.y - R * 0.6 - 4 - bh;
    g.fillStyle = 'rgba(0,0,0,.7)';
    g.fillRect(top.x - 18, ty - 1, 36, bh + 1);
    let by = ty;
    for (const [v, c, h] of bars) {
      g.fillStyle = c;
      g.fillRect(top.x - 17, by, 34 * v, h);
      by += h + 1;
    }
    if (!you && cmdWarn(u).length) {
      g.fillStyle = '#ff5a4a';
      g.fillText('!', top.x + 23, ty + bh);
    }
    if (sel || cmdCam.dist < 900) {
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(u.name, top.x, ty - 5);
      g.fillStyle = sel ? '#7dff6a' : col;
      g.fillText(u.name, top.x, ty - 5);
    }
  }
  // en la ventana del mapa: tu aeronave (si no va con la fuerza del modo Mando)
  drawMapMarks(g);
  // el enemigo bajo el ratón: su tipo y, si es de un sitio fijo, cuál
  if (hover) {
    const at = sitePlace(siteOf(hover.t)),
      txt = `${tr(SINGULAR[hover.t.kind] ?? hover.t.kind).toUpperCase()}${at ? ` · ${at}` : ''}`;
    g.beginPath();
    g.arc(hover.x, hover.y, 19, 0, 7);
    g.strokeStyle = '#ff5a4a';
    g.lineWidth = 2;
    g.stroke();
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(0,0,0,.85)';
    g.strokeText(txt, hover.x, hover.y - 24);
    g.fillStyle = '#ff9a8a';
    g.fillText(txt, hover.x, hover.y - 24);
  }
  // recuadro de selección
  if (cw.drag?.box) {
    const d = cw.drag,
      x = Math.min(d.x0, d.x1),
      y = Math.min(d.y0, d.y1),
      w = Math.abs(d.x1 - d.x0),
      h = Math.abs(d.y1 - d.y0);
    g.strokeStyle = '#7dff6a';
    g.fillStyle = 'rgba(125,255,106,.08)';
    g.lineWidth = 1.5;
    g.fillRect(x, y, w, h);
    g.strokeRect(x, y, w, h);
  }
  // en pausa, un rótulo
  if (paused && cmdOpen) {
    const txt = tr('EN PAUSA'),
      y = 80;
    g.font = 'bold 18px ui-monospace, monospace';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,.85)';
    g.strokeText(txt, W / 2, y);
    g.fillStyle = '#ffd76a';
    g.fillText(txt, W / 2, y);
  }
}

// ratón y dedos sobre la vista: izquierdo, elegir (arrastrar: recuadro); derecho, ordenar (arrastrar:
// desplazar); central, desplazar; rueda, acercar. Táctil: un dedo toca o desplaza; dos, pellizcar.
const cwPtrs = new Map();
// (en la ventana del mapa, cualquier arrastre desplaza y un toque no hace nada)
function cwBind(cv) {
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    cwPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (cwPtrs.size === 2) {
      // pellizco: se olvida el toque de un dedo
      const [a, b] = [...cwPtrs.values()];
      cw.drag = null;
      cw.pinch = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        an: Math.atan2(b.y - a.y, b.x - a.x),
      };
      return;
    }
    const touch = e.pointerType === 'touch';
    cw.drag = {
      x0: e.clientX,
      y0: e.clientY,
      x1: e.clientX,
      y1: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      touch,
      // botón central (o Alt + izquierdo): girar e inclinar la vista
      orbit: !touch && (e.button === 1 || (e.button === 0 && e.altKey)),
      // con ZONA, arrastrar desde el centro marca el radio
      zone: cmdOpen && cw.tool === 'zona' && (touch || (e.button === 0 && !e.altKey)),
      pan: (touch && cw.tool !== 'zona') || e.button === 2 || !cmdOpen, // con el dedo y el botón derecho (en el mapa, todos), desplazar
      how: touch ? 'tap' : e.button === 2 ? 'ord' : 'sel',
      shift: e.shiftKey,
      moved: false,
      box: false,
    };
  });
  cv.addEventListener('pointermove', e => {
    cw.mouse = { x: e.clientX, y: e.clientY };
    const p = cwPtrs.get(e.pointerId);
    if (p) Object.assign(p, { x: e.clientX, y: e.clientY });
    if (cw.pinch && cwPtrs.size === 2) {
      const [a, b] = [...cwPtrs.values()],
        d = Math.hypot(a.x - b.x, a.y - b.y),
        mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      const an = Math.atan2(b.y - a.y, b.x - a.x);
      if (d > 10) cmdZoom(cw.pinch.d / d, mx, my);
      cmdPan(mx - cw.pinch.x, my - cw.pinch.y);
      // girar los dos dedos gira la vista
      cmdCam.yaw += Math.atan2(Math.sin(an - cw.pinch.an), Math.cos(an - cw.pinch.an));
      Object.assign(cw.pinch, { d, x: mx, y: my, an });
      return;
    }
    const dr = cw.drag;
    if (!dr) return;
    dr.x1 = e.clientX;
    dr.y1 = e.clientY;
    if (Math.hypot(dr.x1 - dr.x0, dr.y1 - dr.y0) > 10) dr.moved = true;
    if (!dr.moved) return;
    if (dr.zone) {
      const c = cwPick(dr.x0, dr.y0, true),
        q = cwPick(e.clientX, e.clientY, true);
      cw.zoneDraft = c &&
        q && { x: c.x, z: c.z, r: THREE.MathUtils.clamp(Math.hypot(q.x - c.x, q.z - c.z), ...CMD_ZONE_R) };
    } else if (dr.orbit) cmdOrbit(e.clientX - dr.lx, e.clientY - dr.ly);
    else if (dr.pan) cmdPan(e.clientX - dr.lx, e.clientY - dr.ly);
    else dr.box = true;
    dr.lx = e.clientX;
    dr.ly = e.clientY;
  });
  function cwUp(e) {
    cwPtrs.delete(e.pointerId);
    if (cw.pinch) {
      if (!cwPtrs.size) cw.pinch = null;
      return;
    }
    const d = cw.drag,
      zd = cw.zoneDraft;
    cw.drag = cw.zoneDraft = null;
    if (!d || e.type === 'pointercancel') return;
    if (d.zone && d.moved) return zd && cmdZone(zd.x, zd.z, zd.r);
    if (d.box) {
      // las que quedan dentro del recuadro (con Mayús, se añaden)
      const [xa, xb] = [Math.min(d.x0, d.x1), Math.max(d.x0, d.x1)],
        [ya, yb] = [Math.min(d.y0, d.y1), Math.max(d.y0, d.y1)],
        ids = cw.hits.filter(h => h.x >= xa && h.x <= xb && h.y >= ya && h.y <= yb).map(h => h.id);
      if (!d.shift) cw.sel = new Set();
      ids.forEach(id => cw.sel.add(id));
      cw.msg = '';
      beep(1100, 0.03, 'square', 0.025);
      return drawCmdWin(true);
    }
    if (d.moved || d.orbit) return; // se desplazó o giró la vista
    if (!cmdOpen) return;
    // doble clic (o toque) en una marca: tomar el mando
    const own = cmdNear(cw.hits, d.x0, d.y0, 26),
      now = performance.now();
    if (own && d.how !== 'ord' && cw.lastIcon === own.id && now - cw.lastIconT < 350) return closeCmd(own.id);
    cw.lastIcon = own?.id;
    cw.lastIconT = now;
    cmdTap(d.x0, d.y0, d.how, d.shift);
  }
  cv.addEventListener('pointerup', cwUp);
  cv.addEventListener('pointercancel', cwUp);
  cv.addEventListener('pointerleave', () => (cw.mouse = null));
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      cmdZoom(e.deltaY > 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY);
    },
    { passive: false },
  );
}
cwBind(cwView);
for (const b of cmdWin.querySelectorAll('[data-cw]')) b.addEventListener('click', () => cmdButton(b.dataset.cw));
// lo que hace cada botón (también con su tecla: CMD_KEYS); desactivado, nada
function cmdButton(id) {
  const b = cmdWin.querySelector(`[data-cw="${id}"]`);
  if (b?.disabled) return;
  if (id === 'close') return cmdBack();
  if (id === 'pause') return cmdPause();
  if (id === 'menu') return openMenu('pause');
  if (id === 'help') return cmdHelpOpen();
  if (id === 'ver') return cmdCenter3d();
  // ATACAR con un enemigo ya elegido (N, o un clic en él): al momento, sin cruz ni Intro
  if (id === 'atacar' && cmdObjOk()) return cmdObjSend();
  // con OBJETIVOS elegidos: al momento, al grupo más cercano de esos tipos
  if (id === 'atacar' && !cw.tool && cmdAttackGoals()) return;
  if (['atacar', 'zona', 'ir'].includes(id)) {
    cw.tool = cw.tool === id ? null : id;
    // (la cruz, con OBJETIVOS elegidos: porque no hay ninguno a la vista)
    const none = cw.tool === 'atacar' && cmdSelected().some(u => u.goals?.length);
    cw.msg = none ? tr('ATACAR: NINGUNO DE SUS OBJETIVOS A LA VISTA') : '';
    return drawCmdWin(true);
  }
  if (id === 'libre') return cmdGive(() => ({ k: 'libre' }), tr('LIBRE'));
  if (id === 'base') return cmdGive(u => (u.state === 'you' ? null : { k: 'base' }), tr('A LA BASE'));
  if (id === 'take') closeCmd([...cw.sel][0]);
}
addEventListener('resize', () => drawCmdWin(true));
// en vivo: la consola cada medio segundo
setInterval(() => {
  if (!cmdOpen || menuMode) return;
  const cards = (cw.cardsT = (cw.cardsT + 1) % 5) === 0;
  drawCmdWin(cards);
}, 100);

// ---- grupos: escuadras guardadas, como en un juego de estrategia ----
// → spec.md §8.6 Modo Mando
// G y un número (1–9): con unidades elegidas, las guarda en ese grupo (lo que tuviera, fuera); sin nada
// elegido, elige el grupo; si lo elegido ya es ese grupo, centra la vista en él (G 1 G 1: elegir y centrar).
// Una unidad puede estar en varios grupos. 0, sin G: todas tus unidades o, si ya lo están, ninguna.
const CMD_GROUPS_N = 9;
// → spec.md §8.6 Modo Mando
// Guardado en el navegador (localStorage), para todas las misiones: los grupos y, de cada unidad (por su
// id, «m2-1»), su ACTITUD y sus OBJETIVOS. Se cargan al empezar y se guardan al cambiarlos
// (los OBJETIVOS de antes, por grupos, pasados a tipos)
const CMD_GOALS_OLD = {
  todo: [],
  aire: ['caza', 'heli'],
  def: ['sam', 'radar', 'aa'],
  tierra: ['tanque', 'camion', 'inf'],
};
const CMD_PREFS_KEY = 'apache-a10:cmd-prefs',
  cmdPrefs = (() => {
    try {
      const p = JSON.parse(localStorage.getItem(CMD_PREFS_KEY));
      if (p && typeof p === 'object') return p;
    } catch {
      // (sin nada guardado)
    }
    return {};
  })();
cw.groups =
  Array.isArray(cmdPrefs.groups) && cmdPrefs.groups.length === CMD_GROUPS_N
    ? cmdPrefs.groups.map(g => (Array.isArray(g) ? g.filter(id => typeof id === 'string') : []))
    : Array.from({ length: CMD_GROUPS_N }, () => []);
for (const u of squad) {
  const p = cmdPrefs.units?.[u.id];
  if (CMD_STANCES.includes(p?.stance)) u.stance = p.stance;
  if (Array.isArray(p?.goals)) u.goals = CMD_CATS.map(c => c.id).filter(c => p.goals.includes(c));
  else if (CMD_GOALS_OLD[p?.goal]) u.goals = [...CMD_GOALS_OLD[p.goal]]; // (lo guardado antes: TODO, AIRE…)
}
function cmdPrefsSave() {
  if (!CMD) return;
  const units = { ...cmdPrefs.units };
  for (const u of squad) units[u.id] = { stance: u.stance, goals: u.goals };
  Object.assign(cmdPrefs, { groups: cw.groups, units });
  try {
    localStorage.setItem(CMD_PREFS_KEY, JSON.stringify(cmdPrefs));
  } catch {
    // (sin almacenamiento: solo en esta carga)
  }
}
// los grupos de una unidad (sus índices)
const cmdGroupsOf = u => cw.groups.flatMap((g, i) => (g.includes(u.id) ? [i] : []));
const cmdGroupUnits = i => cw.groups[i].map(cmdById).filter(Boolean);
const cmdGroupName = i => `${tr('GRUPO')} ${i + 1}`;
// G: espera el número
function cmdGroupWait() {
  cw.gWait = true;
  cw.msg = tr(cw.sel.size ? 'G + 1–9: GUARDAR LO ELEGIDO EN ESE GRUPO' : 'G + 1–9: ELEGIR ESE GRUPO');
  beep(1000, 0.03, 'square', 0.02);
  clearTimeout(cw.gTimer);
  cw.gTimer = setTimeout(() => {
    if (!cw.gWait) return;
    cw.gWait = false;
    cw.msg = '';
    drawCmdWin(true);
  }, 1500);
  drawCmdWin(true);
}
function cmdGroupKey(i) {
  const live = cmdGroupUnits(i)
    .filter(u => u.state !== 'down')
    .map(u => u.id);
  if (live.length && live.length === cw.sel.size && live.every(id => cw.sel.has(id))) return cmdCenter3d();
  return cw.sel.size ? cmdGroupSave(i) : cmdGroupPick(i, live);
}
function cmdGroupSave(i) {
  const ids = [...cw.sel];
  cw.groups = cw.groups.map((g, j) => (j === i ? ids : g));
  cmdPrefsSave();
  cw.msg = `${cmdGroupName(i)} ${tr('GUARDADO')}: ${cmdNames(cmdGroupUnits(i))}`;
  beep(1200, 0.05, 'square', 0.03, 900);
  drawCmdWin(true);
}
function cmdGroupPick(i, ids) {
  if (!ids.length)
    return cmdSay(`${cmdGroupName(i)}: ${tr('VACÍO')} · ${tr('ELIGE UNIDADES Y PULSA G {k}', { k: i + 1 })}`);
  for (const id of ids) cw.sel.add(id);
  cw.msg = `${cmdGroupName(i)}: ${cmdNames(cmdGroupUnits(i))}`;
  beep(1100, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
// 0: todas o ninguna
function cmdPickAll() {
  const ids = squad.filter(u => u.state !== 'down').map(u => u.id),
    all = ids.length && ids.every(id => cw.sel.has(id));
  cw.sel.clear();
  if (!all) for (const id of ids) cw.sel.add(id);
  cw.msg = tr(all ? 'NINGUNA' : 'TODAS');
  beep(all ? 800 : 1100, 0.03, 'square', 0.025);
  drawCmdWin(true);
}

// ---- la lista de la barra: los enemigos a la vista ----
// → spec.md §8.6 Modo Mando
// Cada fila, un complejo enemigo a la vista, del más cercano a tu base al más lejano (el orden no cambia al
// mover la vista). N / Mayús N la recorren, llevan la vista y lo eligen como objetivo (van las elegidas;
// Intro, ATACAR)
const cwSide = cmdWin.querySelector('.cw-side'),
  cwTacBody = cwSide.querySelector('.cw-tac-body');
function cmdListItems() {
  return tacSites()
    .map(s => ({ key: `s${s.site}`, s, c: s.c, d: s.d }))
    .sort((a, b) => a.d - b.d);
}
// la fila elegida: la del objetivo
function cmdListCur(rows) {
  const o = cmdObjOk();
  return rows.findIndex(r => (o ? r.s?.site === o.site : r.key === cw.cur));
}
// ir a una fila: su enemigo, como objetivo
function cmdListGo(r) {
  const t = r.s && siteUnits(r.s.site)[0];
  if (t) cmdObjSet(t);
  else {
    cw.obj = cw.tool = null;
    cw.msg = '';
    beep(800, 0.03, 'square', 0.02);
  }
  cw.cur = r.key;
  cmdCam.tx = r.c.x;
  cmdCam.tz = r.c.z;
  drawCmdWin(true);
}
function cmdListStep(d) {
  const rows = cmdListItems();
  if (!rows.length) return cmdSay(tr('SIN BLANCOS A LA VISTA'));
  const i = cmdListCur(rows),
    n = rows.length;
  cmdListGo(rows[((((i < 0 ? (d > 0 ? -1 : 0) : i) + d) % n) + n) % n]);
}
// sin barra de desplazamiento: el contenido (su primer hijo) se encoge hasta caber (hasta el 85 %, para
// que se lea) y, si aun así no cabe, se quitan las últimas filas
function cmdFit(box) {
  const inner = box.firstElementChild,
    fits = () => box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1;
  for (let z = 1; z >= 0.85; z -= 0.05) {
    inner.style.zoom = z;
    if (fits()) return;
  }
  // (aún no cabe: fuera las filas del final, las más lejanas de tu base, salvo la elegida; «+3 MÁS»)
  const rows = [...inner.querySelectorAll('.tac-row:not(.sel)')];
  let n = 0;
  const more = document.createElement('p');
  more.className = 'tac-none';
  inner.append(more);
  while (rows.length && !fits()) {
    rows.pop().remove();
    more.textContent = `+${++n} ${tr('MÁS')}`;
  }
  if (!n) more.remove();
}
addEventListener('resize', () => cmdOpen && drawCmdSide());
// (se rehace con la consola; el nombre viene de cuando eran pestañas)
function drawCmdSide() {
  cmdDockApply();
  drawCmdTac();
}
// el peso de cada tipo enemigo en la amenaza de un complejo (ALTA desde 6, MEDIA desde 3)
const TAC_THREAT = { sam: 3, antiaéreo: 2, tanque: 2, helicóptero: 2, caza: 3, radar: 1, camión: 0.5, soldado: 0.3 };
// los complejos enemigos a la vista: centro, unidades por tipo, amenaza y cuántas tuyas van
function tacSites() {
  const by = new Map();
  for (const t of targets) {
    if (!t.alive || t.site == null || t.host || t.kind === 'rehén' || !t.group.visible) continue;
    const site = siteOf(t);
    if (!by.has(site)) by.set(site, { site, units: [] });
    by.get(site).units.push(t);
  }
  return [...by.values()].map(x => {
    const c = siteCenterOf(x.site),
      kinds = {};
    for (const t of x.units) kinds[catKind(t)] = (kinds[catKind(t)] ?? 0) + 1;
    const w = x.units.reduce((a, t) => a + (TAC_THREAT[catKind(t)] ?? 1), 0);
    return {
      ...x,
      c,
      kinds,
      threat: w >= 6 ? 2 : w >= 3 ? 1 : 0,
      air: x.units.some(t => t.kind === 'sam' || t.kind === 'antiaéreo'),
      going: squad.filter(u => u.order.k === 'atacar' && u.order.site === x.site && u.state !== 'down'),
      d: Math.hypot(c.x - BASE.x, c.z - BASE.z), // (desde la base: el orden no cambia al mover la vista)
    };
  });
}
const TAC_LV = ['BAJA', 'MEDIA', 'ALTA'];
function drawCmdTac() {
  if (!cmdOpen) return;
  cwTacBody.firstElementChild.innerHTML = cmdListHtml();
  cmdFit(cwTacBody);
}
// cada fila, una sola línea que se lee de un vistazo: lo que tiene («◆ TANQUE ×3, ANTIAÉREO», en el color
// de su amenaza, con ▲ si tiene defensas antiaéreas) y, si van ya, «← 2 M2». La elegida, resaltada
function cmdListHtml() {
  const rows = cmdListItems();
  if (!rows.length) return `<p class="tac-none">${tr('SIN BLANCOS A LA VISTA')}</p>`;
  const cur = cmdListCur(rows);
  return `<h4>${tr('ENEMIGOS')}<kbd>N</kbd></h4>${rows
    .map(({ s, key }, i) => {
      const what = [sitePlace(s.site), siteWhat(s.site)].filter(Boolean).join(': ');
      return `<div class="tac-row${i === cur ? ' sel' : ''}" data-row="${key}"><div><b class="foe lv${s.threat}">◆ ${what}${
        s.air ? ' ▲' : ''
      }</b>${s.going.length ? `<i>← ${cmdNames(s.going)}</i>` : ''}</div></div>`;
    })
    .join('')}`;
}
cwSide.addEventListener('click', e => {
  const row = e.target.closest('[data-row]'),
    r = row && cmdListItems().find(x => x.key === row.dataset.row);
  if (r) cmdListGo(r);
});
// avisos de una unidad: blindaje bajo, sin munición, poco combustible (en su ficha de la consola)
function cmdWarn(u) {
  if (u.state === 'down') return [];
  const you = u.state === 'you',
    ar = you ? S.armor : u.armor,
    msl = you ? Math.round(CMD_MSLS[u.type] * ammoFrac()) : u.msls,
    fuel = you ? S.fuel : u.time === Infinity ? null : u.time / CMD_TIME[u.type];
  return [
    ar < 40 && 'BLINDAJE BAJO',
    msl === 0 && 'SIN MUNICIÓN',
    fuel != null && fuel < 0.2 && 'COMBUSTIBLE BAJO',
  ].filter(Boolean);
}
// capa táctica: el alcance de cada SAM (contra lo que vuela alto), antiaéreo (contra lo que vuela) y, de
// cerca, de cada tanque (contra lo de tierra), sobre el suelo, en rojo tenue
// solo los que importan a lo elegido: con aeronaves elegidas, los SAM y los antiaéreos; con blindados, los
// tanques (y los antiaéreos, que también les disparan). Sin nada elegido, ninguno: el campo, limpio
function drawTacThreats(g) {
  const sel = cmdSelected().filter(u => u.state !== 'down'),
    air = sel.some(u => !u.ground),
    gnd = sel.some(u => u.ground);
  if (!air && !gnd) return;
  g.save();
  for (const t of targets) {
    if (!t.alive || !t.group.visible || !['sam', 'antiaéreo', 'tanque'].includes(t.kind)) continue;
    if (t.kind === 'sam' && !air) continue;
    if (t.kind === 'tanque' && (!gnd || cmdCam.dist > 900)) continue;
    const p = t.group.position,
      R = Math.max(...SQ_FIRE[t.kind].map(f => f.range));
    if (Math.hypot(p.x - cmdCam.x, p.z - cmdCam.z) > R + cmdCam.dist * 3) continue;
    g.setLineDash(t.kind === 'tanque' ? [4, 6] : []);
    g.lineWidth = t.kind === 'sam' ? 1.5 : 1;
    g.strokeStyle =
      t.kind === 'sam' ? 'rgba(255,90,74,.55)' : t.kind === 'antiaéreo' ? 'rgba(255,160,74,.5)' : 'rgba(255,90,74,.3)';
    g.fillStyle = t.kind === 'sam' ? 'rgba(255,90,74,.05)' : 'rgba(255,160,74,.04)';
    cwCircle(g, p.x, p.z, R, t.kind !== 'tanque');
  }
  g.restore();
}

// ---- la ayuda: una ventana con cada acción explicada ----
// Pausa el juego mientras está abierta (vuelve como estaba). H o AYUDA la abren; Esc, H o CERRAR la cierran.
const cwHelp = cmdWin.querySelector('.cw-help');
// [título de la pestaña, [[acción, teclas (ratón · teclado · táctil), explicación] …]], en español y en
// inglés; las pestañas, en el orden en que se aprende: el teclado, empezar, ver, elegir, ordenar, zonas,
// atacar, la consola (con sus mensajes de teclas, CMD_KB_HINTS: hints), ejemplos y la misión
const CMD_HELP = [
  // la primera, el teclado dibujado (cmdkeys.js): todo el Mando se maneja con él
  [['TECLADO', 'KEYBOARD'], 'kb'],
  [
    ['PRIMEROS PASOS', 'FIRST STEPS'],
    [
      [
        ['1 · Elige', '1 · Pick'],
        ['1–5 · U · 0 · G + 1–9 · Esc', '1–5 · U · 0 · G + 1–9 · Esc'],
        [
          '1–5, por tipo (1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2): cada pulsación cambia cuáles de ese tipo (todas, una a una, de dos en dos, ninguna) sin tocar las demás. U, una a una (solo esa, y la vista va a ella; Mayús, atrás). 0, todas o ninguna. G + 1–9, tus grupos. Esc vacía. Un M1A1 y un M2: Esc 4 4 4 5 5. Con el ratón, clic en su ficha o su marca.',
          '1–5, by type (1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2): each press changes which ones of that type (all, one by one, in pairs, none) leaving the rest alone. U, one by one (only that one, and the view goes to it; Shift, back). 0, all or none. G + 1–9, your groups. Esc clears. One M1A1 and one M2: Esc 4 4 4 5 5. With the mouse, click its card or marker.',
        ],
      ],
      [
        ['2 · Ordena', '2 · Order'],
        ['T I Z · W A S D · Intro · L B', 'T I Z · W A S D · Enter · L B'],
        [
          'Cinco órdenes. T ATACAR, I IR o Z ZONA: W A S D llevan la cruz del centro al sitio e Intro la da. L LIBRE y B BASE, al momento. Con el ratón, clic derecho en el sitio.',
          'Five orders. T ATTACK, I GO or Z ZONE: W A S D bring the center cross to the spot and Enter gives it. L FREE and B BASE, at once. With the mouse, right-click the spot.',
        ],
      ],
      [
        ['3 · Zona y objetivos', '3 · Zone and targets'],
        ['Z · , . · O', 'Z · , . · O'],
        [
          'Antes, O y un número eligen qué atacan en ella, tipo a tipo (O 6: TANQUES; O 0: TODO). Z, la cruz en el centro e Intro; después, , y . cambian su radio. Con el ratón, arrastra desde el centro.',
          'First, O and a number pick what they attack there, type by type (O 6: TANKS; O 0: ALL). Z, the cross on the center and Enter; then , and . change its radius. With the mouse, drag from the center.',
        ],
      ],
      [
        ['4 · Sigue la batalla', '4 · Follow the battle'],
        ['Espacio', 'Space'],
        [
          'Una línea discontinua une cada unidad con lo que hace (roja: su blanco; azul: su sitio). Arriba, lo último que has ordenado. Espacio pausa sin dejar de mandar.',
          'A dashed line joins each unit with what it is doing (red: its target; blue: its spot). At the top, your last order. Space pauses and you can keep commanding.',
        ],
      ],
      [
        ['5 · Vuelve', '5 · Go back'],
        ['Y · Esc', 'Y · Esc'],
        [
          'Y te pone a los mandos de la elegida (una sola); sin nada elegido, te devuelve a la unidad con la que empezaste la misión (Esc también, cuando no hay nada a medias ni elegido). La que dejas sigue con su orden.',
          'Y puts you at the controls of the picked unit (just one); with nothing picked, it takes you back to the unit you started the mission with (Esc too, when nothing is half-done or picked). The one you leave keeps its order.',
        ],
      ],
    ],
  ],
  [
    ['LA VISTA', 'THE VIEW'],
    [
      [
        ['Mover', 'Move'],
        ['WASD · flechas · botón derecho · un dedo', 'WASD · arrows · right button · one finger'],
        [
          'Con Mayús, más deprisa. Arrastrar lleva el suelo con el puntero.',
          'Shift: faster. Dragging moves the ground with the pointer.',
        ],
      ],
      [
        ['Acercar y alejar', 'Zoom'],
        ['rueda · RePág / AvPág · + / − · pellizcar', 'wheel · PgUp / PgDn · + / − · pinch'],
        [
          'La rueda, hacia el puntero; el teclado, hacia el centro. Al alejarte la vista se pone más cenital y abarca más.',
          'The wheel zooms towards the pointer; the keyboard, towards the center. Zoomed out, the view turns more top-down and takes in more.',
        ],
      ],
      [
        ['Girar e inclinar', 'Rotate and tilt'],
        [
          'Q / E · R / V · botón central · Alt + izquierdo · dos dedos',
          'Q / E · R / V · middle button · Alt + left · two fingers',
        ],
        [
          'Q y E giran; R la pone más cenital y V más rasante. Arrastrar con el botón central gira (a los lados) e inclina (arriba y abajo).',
          'Q and E rotate; R tilts more top-down and V flatter. Dragging with the middle button rotates (sideways) and tilts (up and down).',
        ],
      ],
      [
        ['Centrar', 'Center'],
        ['F · CENTRAR · doble clic en una ficha', 'F · CENTER · double-click a card'],
        [
          'Lleva la vista a las elegidas (sin ninguna, a tu unidad).',
          'Takes the view to the picked units (none: to yours).',
        ],
      ],
    ],
  ],
  [
    ['ELEGIR Y GRUPOS', 'PICKING AND GROUPS'],
    [
      [
        ['Una', 'One'],
        ['clic en su ficha o su marca', 'click its card or marker'],
        ['La elige sola.', 'Picks it alone.'],
      ],
      [
        ['Añadir o quitar', 'Add or remove'],
        ['Mayús + clic · un toque', 'Shift + click · a tap'],
        ['En táctil, cada toque añade o quita.', 'On touch, every tap adds or removes.'],
      ],
      [
        ['Varias', 'Several'],
        ['arrastrar un recuadro', 'drag a box'],
        [
          'Con el botón izquierdo: las que quedan dentro (con Mayús, se añaden).',
          'With the left button: those inside (Shift: added).',
        ],
      ],
      [
        ['Por tipo, con el teclado', 'By type, with the keyboard'],
        ['1–5 · Mayús + 1–5', '1–5 · Shift + 1–5'],
        [
          '1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2. Cada pulsación cambia lo elegido de ese tipo, sin tocar los demás: TODAS → una a una (·1, ·2, ·3) → de dos en dos (·1·2, ·1·3, ·2·3) → NINGUNA → TODAS. Mayús, hacia atrás (de TODAS a NINGUNA, una pulsación). La consola dice cómo queda («M2: M2·1, M2·3»).',
          '1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2. Each press changes what is picked of that type, leaving the others alone: ALL → one by one (·1, ·2, ·3) → in pairs (·1·2, ·1·3, ·2·3) → NONE → ALL. Shift goes backwards (from ALL to NONE, one press). The console says how it stands («M2: M2·1, M2·3»).',
        ],
      ],
      [
        ['Ejemplo: un M1A1 y un M2', 'Example: one M1A1 and one M2'],
        ['Esc · 4 4 4 · 5 5', 'Esc · 4 4 4 · 5 5'],
        [
          'Esc vacía lo elegido; 4 4 4 deja M1A1·2 (todas, ·1, ·2); 5 5 añade M2·1 (todas, ·1). Con el ratón, clic en el nombre del tipo elige todas (Mayús: se añaden).',
          'Esc clears the selection; 4 4 4 leaves M1A1·2 (all, ·1, ·2); 5 5 adds M2·1 (all, ·1). With the mouse, clicking the type name picks them all (Shift: added).',
        ],
      ],
      [
        ['Grupos', 'Groups'],
        ['G + 1–9 · 0', 'G + 1–9 · 0'],
        [
          'G y un número: con unidades elegidas, G 1 las guarda como grupo 1 (lo que tuviera, fuera; sus números salen en las fichas y una unidad puede estar en varios). Sin nada elegido, G 1 elige el grupo 1; otra vez G 1, centra la vista en él. Para pasar de un grupo a otro: Esc G 2. 0 elige todas tus unidades (otra vez, ninguna). Los grupos se guardan en el navegador: siguen en las próximas misiones.',
          'G and a number: with units picked, G 1 saves them as group 1 (replacing what it had; their numbers show on the cards and a unit can be in several). With nothing picked, G 1 picks group 1; G 1 again centers the view on it. To switch groups: Esc G 2. 0 picks all your units (again, none). Groups are saved in the browser: they carry over to the next missions.',
        ],
      ],
      [
        ['Vaciar', 'Clear'],
        ['Esc', 'Esc'],
        [
          'Por pasos: primero olvida la orden a medias o el enemigo elegido; luego vacía lo elegido; la siguiente cierra la vista.',
          'Step by step: first it drops the half-given order or the picked enemy; then it clears the selection; the next one closes the view.',
        ],
      ],
    ],
  ],
  [
    ['ÓRDENES', 'ORDERS'],
    [
      [
        ['Al darla', 'Once given'],
        ['', ''],
        [
          'Dada la orden, no queda nada elegido: elige las siguientes sin pulsar Esc (con nada elegido, Esc cierra la vista). Con Mayús (encadenar), lo elegido se queda.',
          'Once an order is given, nothing stays picked: pick the next ones without pressing Esc (with nothing picked, Esc closes the view). With Shift (chaining), the selection stays.',
        ],
      ],
      [
        ['La orden que llevan', 'Their current order'],
        ['', ''],
        [
          'Con unidades elegidas, el botón de la orden que llevan se ilumina (BASE si vuelven a la base, ZONA si defienden una zona…); con órdenes distintas, todos los suyos.',
          'With units picked, the button of their current order lights up (BASE if they are heading home, ZONE if they defend an area…); with different orders, all of theirs.',
        ],
      ],
      [
        ['En el terreno', 'On the ground'],
        ['clic derecho · tocar', 'right-click · tap'],
        [
          'IR AHÍ Y MANTENER: van y se quedan, defendiéndose; varias, en formación. Un aro con una cruz marca su destino.',
          'GO THERE AND HOLD: they go and stay, defending themselves; several, in formation. A ring with a cross marks the spot.',
        ],
      ],
      [
        ['En un enemigo', 'On an enemy'],
        ['clic derecho', 'right-click'],
        [
          'ATACAR su complejo entero (las que no pueden: «NO PUEDE»).',
          'ATTACK its whole site (those that cannot: «CANNOT»).',
        ],
      ],
      [
        ['Con el siguiente clic', 'With the next click'],
        ['ATACAR T · IR I · ZONA Z', 'ATTACK T · GO I · ZONE Z'],
        [
          'Fijan qué hace el siguiente clic (resaltado). Con el teclado, una cruz marca el centro de la vista: llévala con WASD e Intro da la orden ahí (ATACAR, al enemigo más cercano a la cruz). Esc la olvida.',
          'Set what the next click does (highlighted). With the keyboard, a cross marks the center of the view: move it with WASD and Enter gives the order there (ATTACK, to the enemy nearest the cross). Esc drops it.',
        ],
      ],
      [
        ['Al momento', 'At once'],
        ['LIBRE L · BASE B', 'FREE L · BASE B'],
        [
          'LIBRE: eligen sus blancos por todo el frente, por su cuenta · BASE: vuelven y quedan en reserva. Solo hay cinco órdenes: ATACAR, IR, ZONA, LIBRE y BASE.',
          'FREE: they pick targets along the whole front on their own · BASE: they return and stay in reserve. There are only five orders: ATTACK, GO, ZONE, FREE and BASE.',
        ],
      ],
      [
        ['Encadenar órdenes', 'Chaining orders'],
        ['Mayús + Intro · Mayús + clic derecho', 'Shift + Enter · Shift + right-click'],
        [
          'Con una orden a medias, añade la orden como un paso más: al llegar (IR) o al destruirlo (ATACAR), pasan a la siguiente. Se ven como una ruta amarilla numerada. Una orden sin Mayús borra los pasos.',
          'With an order half-given, adds it as one more step: on arriving (GO) or destroying it (ATTACK), they move on to the next. Shown as a numbered yellow route. An order without Shift clears the steps.',
        ],
      ],
      [
        ['Tomar el mando', 'Take control'],
        ['Y (con una sola elegida) · doble clic en su marca', 'Y (with one picked) · double-click its marker'],
        [
          'Te pone a los mandos de la elegida; la tuya sigue con su orden.',
          'Puts you at the controls of the picked unit; yours keeps its order.',
        ],
      ],
    ],
  ],
  [
    ['ZONA, OBJETIVOS Y ACTITUD', 'ZONE, TARGETS AND STANCE'],
    [
      [
        ['Marcar una zona', 'Mark a zone'],
        ['ZONA Z + clic · arrastrar desde el centro', 'ZONE Z + click · drag from the center'],
        [
          'Un clic: cada una con el radio de su tipo (M1A1 450 m, M2 400, Apache 600, A-10 900, F-14 2500). Arrastrando: el radio que marques (40–2500 m).',
          'A click: each with its type’s radius (M1A1 450 m, M2 400, Apache 600, A-10 900, F-14 2500). Dragging: the radius you mark (40–2500 m).',
        ],
      ],
      [
        ['Cambiar el radio', 'Change the radius'],
        ['ZONA − / + · coma / punto', 'ZONE − / + · comma / period'],
        [
          'Bajo lo elegido: ×0,8 o ×1,25. Sin nada elegido, coma y punto cambian la zona recién dada.',
          'Under the selection: ×0.8 or ×1.25. With nothing picked, comma and period change the zone just given.',
        ],
      ],
      [
        ['Qué atacan', 'What they attack'],
        ['OBJETIVOS · O + 0–8', 'TARGETS · O + 0–8'],
        [
          'O y un número activa o quita ese tipo: 1 CAZAS, 2 HELICÓPTEROS, 3 SAM, 4 RADAR, 5 ANTIAÉREOS, 6 TANQUES, 7 CAMIONES, 8 INFANTERÍA; se pueden juntar varios (O 6 O 7: tanques y camiones). O 0: TODO (cualquier cosa). Cada una, de lo que puede atacar. Es su preferencia: la siguen con LIBRE (por todo el frente) y con ZONA (en ella), y se guarda en el navegador. T, sin enemigo elegido: ATACAR el grupo más cercano de esos tipos.',
          'O and a number turns that type on or off: 1 FIGHTERS, 2 HELICOPTERS, 3 SAM, 4 RADAR, 5 AA GUNS, 6 TANKS, 7 TRUCKS, 8 INFANTRY; several can be combined (O 6 O 7: tanks and trucks). O 0: ALL (anything). Each one, of what it can attack. It is their preference: they keep it with FREE (along the whole front) and ZONE (inside it), and it is saved in the browser. T, with no enemy picked: ATTACK the nearest group of those types.',
        ],
      ],
      [
        ['Actitud', 'Stance'],
        ['J (cada pulsación, la siguiente)', 'J (each press, the next)'],
        [
          'Qué atacan por su cuenta; no cambia adónde van. Con IR, solo se defienden; con ATACAR no cuenta: atacan. Se guarda en el navegador, por unidad.',
          'What they attack on their own; it does not change where they go. On GO, they only defend themselves; with ATTACK it does not count: they attack. Saved in the browser, per unit.',
        ],
      ],
      [
        ['Actitud AGRESIVA', 'AGGRESSIVE stance'],
        ['', ''],
        [
          'Sale a buscar blancos: con LIBRE, por todo el frente; con ZONA, en ella. Con OBJETIVOS elegidos, solo esos tipos; si no quedan, espera y se defiende.',
          'Goes looking for targets: on FREE, along the whole front; on ZONE, inside it. With TARGETS picked, only those types; once none are left, it waits and defends itself.',
        ],
      ],
      [
        ['Actitud DEFENSIVA', 'DEFENSIVE stance'],
        ['', ''],
        [
          'No los busca: solo se defiende de lo que tiene cerca (con OBJETIVOS, de esos tipos y de lo que puede dispararle). Los blindados no salen a buscar ángulo.',
          'Does not look for them: it only defends itself from what is close (with TARGETS, from those types and whatever can shoot at it). Armor will not move out for an angle.',
        ],
      ],
      [
        ['Actitud NO DISPARAR', 'HOLD FIRE stance'],
        ['', ''],
        ['No ataca nada, para no delatarse.', 'Attacks nothing, to stay hidden.'],
      ],
      [
        ['En cualquier orden', 'In any order'],
        ['', ''],
        [
          'Zona, radio y objetivos se combinan: la zona conserva los objetivos y los objetivos, la zona. Al quitar el último tipo, vuelven a TODOS.',
          'Zone, radius and targets combine: the zone keeps the targets and the targets keep the zone. Clearing the last type goes back to ALL.',
        ],
      ],
      [
        ['Dónde esperan', 'Where they wait'],
        ['', ''],
        [
          'Repartidas en corro dentro de la zona (no en el centro). Al elegirlas, el círculo con su radio y un punto en el sitio de cada una.',
          'Spread in a ring inside the zone (not at the center). When picked, the circle with its radius and a dot at each one’s spot.',
        ],
      ],
    ],
  ],
  [
    ['ATACAR UN OBJETIVO', 'ATTACK A TARGET'],
    [
      [
        ['Elegirlo', 'Pick it'],
        ['N · Mayús N · clic en un enemigo', 'N · Shift N · click an enemy'],
        [
          'N recorre la lista de la barra, ENEMIGOS, del más cercano a tu base al más lejano (Mayús N, hacia atrás), lleva allí la vista y lo elige como objetivo.',
          'N goes through the bar’s list, ENEMIES, from nearest your base to farthest (Shift N, backwards), takes the view there and picks it as the target.',
        ],
      ],
      [
        ['Quién va', 'Who goes'],
        ['1–5 (Mayús: atrás) · 0 · G + 1–9 · fichas', '1–5 (Shift: back) · 0 · G + 1–9 · cards'],
        [
          'Las elegidas, como siempre: 1–5 por tipo (TODAS, una a una, de dos en dos, NINGUNA), 0 todas, G + 1–9 los grupos, o las fichas con el ratón. Se pueden elegir antes o después del objetivo. La consola dice cuáles van («VAN: …»): las que pueden atacarlo.',
          'The picked units, as always: 1–5 by type (ALL, one by one, in pairs, NONE), 0 all, G + 1–9 the groups, or the cards with the mouse. Pick them before or after the target. The console says which go («GO: …»): those that can attack it.',
        ],
      ],
      [
        ['Atacar o cancelar', 'Attack or cancel'],
        [
          'T · Intro · ATACAR · clic derecho en él · Esc · CANCELAR',
          'T · Enter · ATTACK · right-click it · Esc · CANCEL',
        ],
        [
          'T o Intro les dan ATACAR ese complejo, al momento; al destruirlo esperan allí. Esc lo olvida. Para varios enemigos juntos, ZONA (Z) en medio de ellos.',
          'T or Enter gives them ATTACK on that site, at once; once it is destroyed they wait there. Esc drops it. For several enemies at once, ZONE (Z) in their middle.',
        ],
      ],
      [
        ['Ejemplo', 'Example'],
        ['Esc · 4 4 · 5 · N N · Intro', 'Esc · 4 4 · 5 · N N · Enter'],
        [
          'El M1A1·1 y todos los M2 contra el segundo enemigo de la lista: Esc, 4 4 (M1A1·1), 5 (los M2), N N e Intro.',
          'M1A1·1 and every M2 against the second enemy in the list: Esc, 4 4 (M1A1·1), 5 (the M2s), N N and Enter.',
        ],
      ],
    ],
  ],
  [
    ['LA CONSOLA', 'THE CONSOLE'],
    [
      [
        ['La barra', 'The bar'],
        ['', ''],
        [
          'Todo está en una barra (a la derecha; en Opciones, a la izquierda), sin pestañas. Arriba, lo fijo: el título con el tiempo; tu fuerza, una línea por tipo (1–5), con un ! si va baja de blindaje, sin munición o con poco combustible; las órdenes; debajo, ACTITUD (J) y OBJETIVOS (O), una pulsación, la siguiente; y la lista de ENEMIGOS (N). Abajo, lo que cambia: lo elegido o quién va, los avisos y, al pie, el mensaje con las teclas de ahora.',
          'Everything is in one bar (on the right; in Options, on the left), with no tabs. At the top, what stays: the title with the time; your force, one line per type (1–5), with a ! when low on armor, out of ammo or low on fuel; the orders; below them, STANCE (J) and TARGETS (O), each press the next; and the list of ENEMIES (N). At the bottom, what changes: the selection or who goes, alerts and, last, the message with the keys for now.',
        ],
      ],
      [
        ['Las fichas', 'The cards'],
        ['', ''],
        [
          'Azul: en el campo · rayada: saliendo · clara: volviendo a la base · oscura: en reserva · borde amarillo: la tuya · roja: destruida (vuelve a la base a los 60 s). La barrita es el blindaje.',
          'Blue: in the field · striped: heading out · pale: returning to base · dark: in reserve · yellow border: yours · red: destroyed (back at base after 60 s). The bar is armor.',
        ],
      ],
      [
        ['La lista', 'The list'],
        ['N · Mayús N · clic en una fila', 'N · Shift N · click a row'],
        [
          'Cada complejo enemigo a la vista, en una línea: lo que tiene, en el color de su amenaza (rojo, alta; amarillo, media), ▲ si tiene SAM o antiaéreos y quién va ya («← 2 M2»); del más cercano a tu base al más lejano.',
          'Every enemy site in sight, in one line: what it has, in its threat color (red, high; yellow, medium), ▲ with SAMs or AA guns and who is already going («← 2 M2»); nearest your base first.',
        ],
      ],
      [
        ['Alcances', 'Ranges'],
        ['', ''],
        [
          'Siempre a la vista: el alcance de cada SAM (rojo) y antiaéreo (naranja) y, de cerca, de los tanques; las zonas de tus unidades; flechas a su destino y, con el blanco a tiro, línea de fuego.',
          'Always shown: the reach of each SAM (red) and AA gun (orange) and, close up, of tanks; your units’ zones; arrows to their destination and, with the target in range, a line of fire.',
        ],
      ],
      [
        ['Avisos', 'Alerts'],
        ['⌫ (Retroceso)', '⌫ (Backspace)'],
        [
          'Cuando una unidad en el campo se queda con el blindaje bajo o poco combustible, se avisa una vez («A-10·2: COMBUSTIBLE BAJO · ⌫ A LA BASE») y, bajo la cabecera, en una línea mientras dure; ⌫ la manda a la base sin cambiar lo que tengas elegido. Sin munición ya vuelve sola.',
          'When a unit in the field gets low armor or low fuel, you are told once («A-10·2: LOW FUEL · ⌫ TO BASE») and, under the header, on a line while it lasts; ⌫ sends it to base without changing your selection. Out of ammo, it already returns by itself.',
        ],
      ],
      'hints',
    ],
  ],
  [
    ['EJEMPLOS', 'EXAMPLES'],
    [
      [
        ['Asalto blindado', 'Armored assault'],
        ['', ''],
        [
          'Esc, 4 4 4 4 4 (M1A1·1 y ·2), 5 5 (M2·1), N hasta el objetivo e Intro. Luego 3 (los Apache), Z, la cruz junto al objetivo e Intro: defienden esa zona y atacan lo que les dispara.',
          'Esc, 4 4 4 4 4 (M1A1·1 and ·2), 5 5 (M2·1), N to the target and Enter. Then 3 (the Apaches), Z, the cross next to the target and Enter: they defend that zone and hit whatever fires at them.',
        ],
      ],
      [
        ['Zonas por tipo', 'Zones by type'],
        ['', ''],
        [
          'Esc 4 (los M1A1), O 6 O 7 O 8 (tanques, camiones e infantería), Z, la cruz e Intro, y . para el radio. Luego 2 (los A-10), O 3 O 4 O 5 (SAM, radar y antiaéreos) y otra zona.',
          'Esc 4 (the M1A1s), O 6 O 7 O 8 (tanks, trucks and infantry), Z, the cross and Enter, and . for the radius. Then 2 (the A-10s), O 3 O 4 O 5 (SAM, radar and AA guns) and another zone.',
        ],
      ],
      [
        ['Abrir el cielo', 'Open the sky'],
        ['', ''],
        [
          'Antes de mandar helicópteros, un A-10 con SAM y RADAR.',
          'Before sending helicopters, an A-10 with SAM and RADAR.',
        ],
      ],
      [
        ['Cobertura aérea', 'Air cover'],
        ['', ''],
        [
          'Los F-14 en LIBRE (1, L) van a por cazas y helicópteros por todo el frente.',
          'The F-14s on FREE (1, L) go after fighters and helicopters along the whole front.',
        ],
      ],
      [
        ['Defender la base', 'Defend the base'],
        ['', ''],
        [
          'Esc 4 4 5 5 (M1A1·1 y M2·1), I, la cruz en una esquina de la base e Intro; repite con los demás.',
          'Esc 4 4 5 5 (M1A1·1 and M2·1), I, the cross on a corner of the base and Enter; repeat with the others.',
        ],
      ],
      [
        ['Varios enemigos juntos', 'Several enemies at once'],
        ['', ''],
        [
          'Esc, 2 (los A-10), Z, la cruz en medio de los enemigos, Intro y . . para el radio: atacan todo lo que hay en esa zona.',
          'Esc, 2 (the A-10s), Z, the cross amid the enemies, Enter and . . for the radius: they attack everything in that zone.',
        ],
      ],
    ],
  ],
  [
    ['MISIÓN, PAUSA Y VOLVER', 'MISSION, PAUSE AND BACK'],
    [
      [
        ['Misión', 'Mission'],
        ['', ''],
        [
          'Lo imprescindible va en el título de la barra: el tiempo. Los objetivos con su estado, en tu mapa (O, al pilotar).',
          'The essentials are in the bar’s title: the time. The objectives with their state, in your map (O, while flying).',
        ],
      ],
      [
        ['Pausa', 'Pause'],
        ['Espacio', 'Space'],
        [
          'Para el juego; la vista se sigue moviendo y puedes dar órdenes.',
          'Stops the game; you can still move the view and give orders.',
        ],
      ],
      [
        ['Ayuda y menú', 'Help and menu'],
        ['H · X', 'H · X'],
        [
          'H, la ayuda (← → o 1–9 y 0 cambian de pestaña); X, el menú de pausa (sin botón).',
          'H, help (← → or 1–9 and 0 switch tabs); X, the pause menu (no button).',
        ],
      ],
      [
        ['Control', 'Control'],
        ['CONTROL · Y · Esc', 'CONTROL · Y · Esc'],
        [
          'Junto a ATACAR y LIBRE. A los mandos de la elegida o, sin nada elegido, de la unidad con la que empezaste; la fuerza sigue con sus órdenes.',
          'Next to ATTACK and FREE. At the controls of the picked unit or, with nothing picked, of the one you started with; the force keeps its orders.',
        ],
      ],
    ],
  ],
];
function cmdHelpOpen() {
  cwHelp.querySelector('.cw-help-title').textContent = tr('AYUDA DE MANDO');
  cwHelp.querySelector('[data-help="close"]').textContent = tr('CERRAR');
  cmdHelpReadPaint();
  cwHelp.hidden = false; // (antes que la pestaña: se mide para que quepa)
  cmdHelpTab(cw.helpTab ?? 0);
  // en pausa mientras se lee
  cw.helpPause = !paused;
  paused = true;
  beep(900, 0.04, 'square', 0.03);
  drawCmdWin(true);
}
function cmdHelpClose() {
  if (readingOn) readStop();
  cwHelp.hidden = true;
  if (cw.helpPause && !menuMode) paused = false;
  cw.helpPause = false;
  drawCmdWin(true);
}
// una pestaña de la ayuda: sus filas (acción, teclas y explicación)
function cmdHelpTab(i) {
  if (readingOn) readStop();
  const en = isEN() ? 1 : 0;
  cw.helpTab = i = (i + CMD_HELP.length) % CMD_HELP.length;
  cwHelp.querySelector('.cw-help-tabs').innerHTML = CMD_HELP.map(
    ([t], j) => `<button data-htab="${j}" class="${j === i ? 'on' : ''}"><kbd>${(j + 1) % 10}</kbd>${t[en]}</button>`,
  ).join('');
  const rows = CMD_HELP[i][1],
    kb = rows === 'kb';
  cw.help = {
    head: kb ? cmdKbHtml(en) : '',
    blocks: kb ? cmdKbBlocks(en) : rows.flatMap(r => (r === 'hints' ? cmdHintBlocks(en) : cmdHelpBlock(r, en))),
  };
  cmdHelpFit();
}
const cmdHelpBlock = ([k, keys, v], en) =>
  `<section><h5>${k[en]}</h5>${keys[en] ? `<h6>${keys[en]}</h6>` : ''}<p>${v[en]}</p></section>`;
// → spec.md §8.6 Modo Mando
// sin desplazamiento: los bloques van en columnas, con la letra más grande (de 15 a 11 px) con la que cabe todo; si
// ni así (una ventana pequeña), en páginas (↑ ↓, RePág y AvPág o sus botones; el dibujo del teclado, en la primera)
const CMD_HELP_FONT = [15, 11];
function cmdHelpFit() {
  const body = cwHelp.querySelector('.cw-help-body'),
    { head, blocks } = cw.help,
    fits = (h, list) => {
      body.innerHTML = `${h}<div class="cw-cols">${list.join('')}</div>`;
      return body.scrollHeight <= body.clientHeight + 1 && body.scrollWidth <= body.clientWidth + 1;
    },
    pages = (cw.help.pages = []);
  cwHelp.querySelector('.cw-help-pages').hidden = true;
  for (let f = CMD_HELP_FONT[0]; f >= CMD_HELP_FONT[1]; f -= 0.5) {
    body.style.fontSize = `${f}px`;
    if (fits(head, blocks)) return void pages.push(body.innerHTML);
  }
  body.style.fontSize = '12px';
  cwHelp.querySelector('.cw-help-pages').hidden = false; // (ocupa su sitio: se cuenta al medir)
  for (let i = 0; i < blocks.length;) {
    const h = pages.length ? '' : head;
    let n = 0;
    while (i + n < blocks.length && fits(h, blocks.slice(i, i + n + 1))) n++;
    if (!n && !h) n = 1; // (uno que no cabe ni solo)
    fits(h, blocks.slice(i, i + n));
    pages.push(body.innerHTML);
    i += n;
  }
  cmdHelpPage(0);
}
function cmdHelpPage(n) {
  const { pages } = cw.help;
  if (pages.length < 2) return;
  cw.help.page = n = THREE.MathUtils.clamp(n, 0, pages.length - 1);
  cwHelp.querySelector('.cw-help-body').innerHTML = pages[n];
  cwHelp.querySelector('.cw-help-pages').innerHTML =
    `<button data-hpage="${n - 1}"${n ? '' : ' disabled'}>↑</button><span>${n + 1} / ${pages.length}</span>` +
    `<button data-hpage="${n + 1}"${n < pages.length - 1 ? '' : ' disabled'}>↓</button>`;
}
addEventListener('resize', () => !cwHelp.hidden && cmdHelpFit());
// → spec.md §8.6 Modo Mando
// el teclado del Mando dibujado (cmdkeys.js): cada tecla con su rótulo, en el color de su grupo, y lo que
// hace con Mayús arriba; debajo, por grupos, qué hace cada una (dk: varias teclas en una misma línea)
const cmdKbCap = (k, en) => (en && CMD_KB_CAP_EN[k]) || k;
// un mensaje de la consola (cmdkeys.js, CMD_KB_HINTS), en el idioma del juego
const cmdHint = id => CMD_KB_HINTS.find(h => h.id === id).t[isEN() ? 1 : 0];

function cmdKbHtml(en) {
  const key = c =>
    c.gap
      ? `<i class="kb-gap" style="flex:${c.gap}"></i>`
      : `<b class="kb-key${c.g ? '' : ' off'}" style="flex:${c.w ?? 1}${c.g ? `;--kc:${CMD_KB_GROUPS[c.g].color}` : ''}">` +
        `<em>${cmdKbCap(c.k, en)}</em>${c.s?.[en] ? `<u>${c.s[en]}</u>` : ''}${c.t ? `<span>${c.t[en]}</span>` : ''}</b>`;
  const rows = r => r.map(row => `<div class="kb-row">${row.map(key).join('')}</div>`).join('');
  return (
    `<div class="cw-kb"><div class="kb-main">${rows(CMD_KB_ROWS)}</div><div class="kb-nav">${rows(CMD_KB_NAV)}</div></div>` +
    `<p class="kb-note">${
      en
        ? 'At the top of each key, <u>with Shift</u>. ATTACK, GO and ZONE use the center cross: W A S D bring it to the spot and Enter gives the order.'
        : 'Arriba de cada tecla, <u>con Mayús</u>. ATACAR, IR y ZONA usan la cruz del centro: W A S D la llevan al sitio e Intro da la orden.'
    }</p>`
  );
}
// qué hace cada tecla, por grupos: un bloque por línea (el primero de cada grupo, con su nombre)
function cmdKbBlocks(en) {
  const all = [...CMD_KB_ROWS.flat(), ...CMD_KB_NAV.flat()].filter(c => c.d),
    caps = c =>
      (c.dk ?? c.k)
        .split(' ')
        .map(k => `<kbd>${cmdKbCap(k, en)}</kbd>`)
        .join(' ');
  return Object.entries(CMD_KB_GROUPS).flatMap(([g, G]) =>
    all
      .filter(c => c.g === g)
      .map(
        (c, i) =>
          `<section class="kb-line" style="--kc:${G.color}">${i ? '' : `<h5>${G.name[en]}</h5>`}<p>${caps(c)} ${c.d[en]}</p></section>`,
      ),
  );
}
// los mensajes de teclas de la consola (CMD_KB_HINTS), con cuándo sale cada uno
const cmdHintBlocks = en =>
  CMD_KB_HINTS.map(h => `<section><h5>${h.when[en]}</h5><p><code>${h.t[en]}</code></p></section>`);
cwHelp.addEventListener('click', e => {
  const tab = e.target.closest('[data-htab]');
  if (tab) return cmdHelpTab(+tab.dataset.htab);
  const page = e.target.closest('[data-hpage]');
  if (page) return cmdHelpPage(+page.dataset.hpage);
  const b = e.target.closest('[data-help]');
  if (!b) return e.target === cwHelp && cmdHelpClose(); // tocar fuera la cierra
  if (b.dataset.help === 'close') return cmdHelpClose();
  if (b.dataset.help === 'read') return cmdHelpRead();
});
// → spec.md §8.6 Modo Mando
// 🔊 ESCUCHAR (o L): lee en voz alta la pestaña de la ayuda que está abierta; otra vez, se calla (también al
// cambiar de pestaña o cerrar la ayuda)
function cmdHelpReadPaint() {
  const b = cwHelp.querySelector('[data-help="read"]');
  b.hidden = !radioOk;
  b.innerHTML = `${readingOn ? `■ ${tr('PARAR')}` : `🔊 ${tr('ESCUCHAR')}`}${document.body.classList.contains('touch') ? '' : '<kbd>L</kbd>'}`;
}
function cmdHelpRead() {
  if (readingOn) return readStop();
  const tabName = CMD_HELP[cw.helpTab][0][isEN() ? 1 : 0];
  readAloud(`${tabName}. ${cw.help.blocks.join(' ')}`, cmdHelpReadPaint);
  cmdHelpReadPaint();
}
