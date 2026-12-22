// APACHE · A-10 — Modo Mando: las cinco unidades a la vez, con órdenes desde un mapa
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MODO MANDO
// → requirements.md §8.6 Modo Mando
// En las misiones (CMD, missions.js; no en el entrenamiento ni en el vuelo libre) tienes a tu mando una
// fuerza con varias unidades de cada tipo (CMD_FORCE): tú llevas una y las demás esperan en la base, en
// reserva, hasta que les das una orden en la vista de mando (tecla Y, u O: en pausa y con el panel MISIÓN).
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
  { id: 'blind', name: 'BLINDADOS', kinds: ['tanque', 'camión'] },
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
  apache: ['blind'],
  f14: ['caza', 'heli'],
  m1a1: ['inf', 'blind'],
  m2: ['inf', 'blind'],
};
const cmdTypeTasks = u => ({ k: 'tareas', cats: [...CMD_TASKS[u.type]] });
function cmdOrder(u, o) {
  u.order = { ...o };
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
// unidades vivas de un complejo (sin rehenes)
const siteUnits = site => targets.filter(t => t.site === site && t.alive && t.kind !== 'rehén');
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
// el frente por defecto: las tropas propias o, si no, al norte de la base
const cmdFront = () => troopsCenter() ?? { x: BASE.x, z: ENEMY_MAX_Z + 70 };

// decide blanco (tgt) y adónde va sin blanco (station) según su orden; cada medio segundo
function cmdThink(u) {
  const o = u.order,
    R = CMD_R[u.type],
    self = () => cmdPick(u, u.pos.x, u.pos.z, u.wp.range * 0.6); // defenderse
  let c;
  if (o.k === 'tareas') {
    // sus tareas: el blanco de esos tipos más cercano a ella, por todo el frente; sin ninguno, se defiende
    // y espera en el frente
    const kinds = CMD_CATS.filter(x => o.cats.includes(x.id)).flatMap(x => x.kinds),
      list = targets.filter(t => kinds.includes(catKind(t)) && cmdCan(u, t));
    u.tgt = (list.length ? cmdPick(u, u.pos.x, u.pos.z, 1e5, list) : null) ?? self();
    if (!list.length && !o.empty && msgT <= 0) {
      o.empty = true;
      flashMsg(`${u.name}: SIN BLANCOS DE MIS TAREAS`, CMD_COL, 2);
    } else if (list.length) o.empty = false;
    const f = cmdFront();
    u.station = cmdStation(u, f.x, f.z);
  } else if (o.k === 'atacar') {
    const list = siteUnits(o.site);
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
    u.tgt = cmdPick(
      u,
      u.pos.x,
      u.pos.z,
      1e5,
      list.filter(t => cmdCan(u, t)),
    );
    u.station = cmdStation(u, o.x, o.z);
  } else if (o.k === 'zona') {
    u.tgt = cmdPick(u, o.x, o.z, R) ?? self();
    u.station = cmdStation(u, o.x, o.z);
  } else if (o.k === 'ir') {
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
  Object.assign(u, { state: 'rtb', tgt: null });
  u.station = cmdStation(u, h.x, h.z);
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
  for (const u of squad) cmdUnitStep(u, dt);
  sqMissilesStep(dt);
  if (!missionDone) squadThreats(dt);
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
    { vs: 'air', range: 550, cd: 0.8, dmg: 3, speed: 300, spread: 0.03, y: 2.6 },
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
  sam: [{ vs: 'high', range: 1800, cd: 14, dmg: 45, msl: 180, y: 3 }],
  caza: [{ vs: 'air', range: 1500, cd: 12, dmg: 40, msl: 230, y: 0 }],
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
// lo que se guarda de cada unidad; la tuya queda en misión donde está (o en la base, si estás posado)
function cmdState() {
  return squad.map(u => {
    const you = u.state === 'you';
    return {
      id: u.id,
      type: u.type,
      state: you ? (atBase ? 'base' : 'out') : u.state,
      order: u.order,
      pos: you ? S.pos.toArray() : u.pos?.toArray(),
      yaw: you ? S.yaw : u.yaw,
      speed: you ? (PLANE ? S.speed : GROUND ? Math.abs(S.speed) : Math.hypot(S.vel.x, S.vel.z)) : u.speed,
      armor: you ? S.armor : u.armor,
      msls: you ? Math.round(CMD_MSLS[u.type] * ammoFrac()) : u.msls,
      time: you ? (CMD_TIME[u.type] ?? 0) * S.fuel : u.time === Infinity ? null : u.time,
      wait: u.wait,
      downT: u.downT,
    };
  });
}
// la que tomas de un tipo (con T): la elegida en la vista de mando o, si no, una en el campo, una que
// vuelve o una de la base (no una destruida)
let cmdTakeId = null;
function cmdPickTake(st, type) {
  const of = st.filter(s => s.type === type && s.state !== 'down');
  return (
    of.find(s => s.id === cmdTakeId) ??
    of.find(s => s.state === 'out') ??
    of.find(s => s.state === 'rtb') ??
    of.find(s => s.state === 'base')
  );
}
// en la flota (ferry.js), la que vas a tomar, si estaba en el campo: la retomas donde esté
function cmdFleet(fl, st, to) {
  fl[AIRCRAFT] = { where: 'base' }; // la que dejas no vuelve con el piloto automático: sigue con su orden
  const s = cmdPickTake(st, to);
  if (!s) return;
  s.take = true;
  if (s.state === 'out' || s.state === 'rtb')
    fl[to] = {
      where: 'rtb',
      pos: s.pos,
      yaw: s.yaw,
      speed: s.speed,
      vy: 0,
      phase: 'cruise',
      armor: s.armor,
      fuel: s.time != null && CMD_TIME[to] ? s.time / CMD_TIME[to] : 1,
      ammoFrac: s.msls / CMD_MSLS[to],
    };
  else fl[to] = { where: 'base' };
}
// ¿se puede tomar? (no si están destruidas todas las de ese tipo)
const cmdCanTake = type => !CMD || squad.some(u => u.type === type && u.state !== 'down');
// tras recargar: cada unidad como estaba; la que tomaste, la tuya
function cmdRestore(st) {
  for (const s of st) {
    const u = cmdById(s.id);
    if (!u) continue;
    Object.assign(u, { order: s.order, wait: s.wait ?? 0, downT: s.downT ?? 0, armor: s.armor ?? 100 });
    u.msls = s.msls ?? CMD_MSLS[u.type];
    u.time = s.time ?? Infinity;
    u.state = s.take ? 'you' : s.state === 'you' ? 'out' : s.state;
    if (u.state !== 'out' && u.state !== 'rtb') continue;
    cmdModel(u);
    u.pos = new THREE.Vector3(...s.pos);
    Object.assign(u, { vel: new THREE.Vector3(), yaw: s.yaw, roll: 0, speed: s.speed ?? 0, takeoff: false, on: true });
    if (u.ground) u.pos.y = 0;
    else if (u.plane)
      u.pos.y = Math.max(u.pos.y, groundHeightAt(u.pos.x, u.pos.z, 6) + 30); // en vuelo
    else u.pos.y = Math.max(u.pos.y, groundHeightAt(u.pos.x, u.pos.z, 6) + 9);
    if (u.state === 'rtb') cmdReturn(u, '');
  }
  if (!cmdYou()) {
    const u = squad.find(u => u.type === AIRCRAFT && u.state === 'base') ?? squad.find(u => u.type === AIRCRAFT);
    if (u.g) scene.remove(u.g);
    u.state = 'you';
  }
  cmdMine = cmdYou().id;
}
// tu munición, en la fracción que le quedaba a la unidad que tomas
function cmdAmmo(frac) {
  for (const k of Object.keys(AMMO_MAX))
    if (k !== 'gun' && k !== 'flare') ammo[k] = Math.round(AMMO_MAX[k] * THREE.MathUtils.clamp(frac, 0, 1));
}

// ---- textos ----
const cmdRefsTxt = refs => refs.map(r => cmdById(r)?.name ?? '?').join(' · ');
function cmdOrderTxt(u) {
  const o = u.order;
  switch (o.k) {
    case 'tareas':
      return o.cats.length
        ? CMD_CATS.filter(c => o.cats.includes(c.id))
            .map(c => tr(c.name))
            .join(' · ')
        : tr('LIBRE');
    case 'escolta':
      return `${tr('ESCOLTA A')} ${cmdRefsTxt(o.refs)}`;
    case 'cubrir':
      return `${tr('CUBRE A')} ${cmdRefsTxt(o.refs)}`;
    case 'atacar':
      return `${tr('ATACA')}: ${tr(GROUP_INFO[o.grp] ?? 'OBJETIVO').toUpperCase()}`;
    case 'zona':
      return tr(u.wp.air ? 'PATRULLA AÉREA' : 'DEFIENDE LA ZONA');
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
// → requirements.md §8.6 Modo Mando
// Como un juego de estrategia en tiempo real: el campo de batalla real, en 3D, visto desde arriba con
// una cámara libre (cmdCam) que se desplaza, se acerca y gira sobre el terreno; encima, una capa 2D
// (cwView) con las marcas de tus unidades y de los enemigos, sus órdenes y el recuadro de selección.
// Arriba, una barra con el tiempo, el mensaje y PAUSA, MENÚ y VOLVER A MI UNIDAD; abajo, la consola:
// el minimapa (tocarlo lleva la cámara allí), la fuerza (una fila por tipo, una ficha por unidad), lo
// elegido (estado, orden y tareas) y las órdenes. Todo cabe en la pantalla, sin desplazarse.
// El juego sigue (Espacio o PAUSA lo paran) y tu unidad también la lleva la IA mientras mandas (S.away:
// para el enemigo no estás; ver enemies.js). Y, Esc o VOLVER A MI UNIDAD te devuelven a ella; TOMAR EL
// MANDO, Intro o un doble clic en su marca, a la elegida (de otro tipo, con el relevo de T).
// Cámara: WASD o flechas y arrastrar con el botón derecho (en táctil, con un dedo) la desplazan; la rueda
// (o pellizcar) acerca y aleja; Q y E la giran; F la centra en las elegidas.
// Elegir: clic en su ficha o su marca (Mayús: añadir o quitar; en táctil, cada toque añade o quita),
// arrastrar un recuadro con el botón izquierdo, el nombre del tipo o 1–5 (todas las de ese tipo).
// Ordenar: con el botón derecho (en táctil, tocando) según lo que hay debajo: un enemigo, ATACAR; una
// unidad propia, ESCOLTAR (los aviones, CUBRIR); el terreno, DEFENDER LA ZONA. Los botones ESCOLTAR,
// CUBRIR, ZONA e IR fijan qué hace el siguiente clic; MANTENER, LIBRE, BASE y TAREAS POR TIPO se dan al
// momento. Las TAREAS (SAM, RADAR, BLINDADOS…) encargan a las elegidas todos los blancos de esos tipos.
// Las que están en reserva salen de la base al recibir una orden (escalonadas).
const cmdWin = document.getElementById('cmdWin'),
  cwCanvas = cmdWin.querySelector('canvas.mmap'), // el minimapa
  cwView = cmdWin.querySelector('canvas.cw-view'), // la capa sobre la vista 3D
  cwUnits = cmdWin.querySelector('.cw-units'),
  cwSel = cmdWin.querySelector('.cw-sel'),
  cwHint = cmdWin.querySelector('.cw-hint');
let cmdOpen = false;
const cw = { sel: new Set(), tool: null, obj: null, msg: '', hits: [], foes: [], drag: null, cardsT: 0, mouse: null };
// al acabar con un objetivo (ATACAR): esperar órdenes allí o volver a la base (AL TERMINAR); el panel MISIÓN
Object.assign(cw, { after: 'wait', mis: false });
// la cámara de mando: el punto del suelo al que mira, la distancia, el rumbo (0: mirando al norte)
const CMD_DIST = [45, 1700],
  CMD_PITCH = 0.95; // inclinación (rad sobre la horizontal)
const cmdCam = { x: 0, z: 0, dist: 420, yaw: 0, tx: 0, tz: 0, tdist: 420 };
const cwKeys = new Set(); // teclas mantenidas (desplazar y girar la cámara)
// la vista 3D del campo (cámara, capa de marcas, minimapa y gestos) la comparten la vista de mando y la
// ventana del mapa (mapwin.js): en esta, solo para mirar y marcar el objetivo preferente
// → requirements.md §13.4 Otros elementos
const view3d = () => cmdOpen || mapOpen;
// la cámara empieza en p, a la distancia de siempre; la niebla se aparta (cmdFogBack la devuelve)
function cmdCamStart(p) {
  Object.assign(cmdCam, { x: p.x, z: p.z, tx: p.x, tz: p.z, yaw: 0 });
  cmdCam.dist = cmdCam.tdist = 420;
  cw.fog = scene.fog ? { f: scene.fog, near: scene.fog.near, far: scene.fog.far } : null;
  cwKeys.clear();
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
function cmdTakeBack(u) {
  if (u.state === 'you') return true;
  if (u.state === 'down') return false;
  S.away = false;
  if (u.state === 'out' || u.state === 'rtb') {
    S.dead = false;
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
      S.pos.y = 0;
      S.speed = 0;
      S.tyaw = u.yaw;
    } else S.vel.set(-Math.sin(u.yaw) * u.speed, 0, -Math.cos(u.yaw) * u.speed);
    scene.remove(u.g);
  } else respawn(); // en la base: sale reparada y rearmada
  heli.visible = true;
  u.state = 'you';
  u.on = false;
  cmdMine = u.id;
  camPos.set(S.pos.x + Math.sin(S.yaw) * 30, S.pos.y + 25, S.pos.z + Math.cos(S.yaw) * 30);
  camLook.copy(S.pos);
  return true;
}

// abre la vista de mando (fromMap: desde la tecla O, el minimapa u OBJETIVOS: en pausa y con el panel
// MISIÓN abierto, como era la ventana del mapa); true si se ha abierto
function openCmd(fromMap = false) {
  if (!CMD || !MISSION || menuMode || mapOpen || cmdOpen || missionDone) return false;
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
  cw.fromMap = fromMap;
  if (fromMap) {
    paused = true;
    radioStop();
    cw.mis = true;
  }
  drawCmdMission();
  drawCmdWin(true);
  return true;
}
// vuelves al juego, a tu unidad (o a la elegida: id)
function closeCmd(id = cmdMine) {
  if (!cmdOpen) return;
  const u = cmdById(id);
  if (!u || u.state === 'down')
    return cmdSay(tr(id === cmdMine ? 'TU UNIDAD ESTÁ EN REPARACIÓN: TOMA EL MANDO DE OTRA' : 'EN REPARACIÓN'));
  if (u.type !== AIRCRAFT) {
    // de otro tipo: el relevo de T (recarga); la tuya sigue con la IA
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
function cmdPause(on = !paused) {
  paused = on;
  beep(on ? 500 : 800, 0.05, 'triangle', 0.04);
  drawCmdWin(true);
}
// teclas con la vista de mando abierta
function cmdKey(code, shift = false) {
  if (code === 'Escape' && (cw.obj || cw.tool)) {
    // primero se olvida el objetivo elegido o la orden a medias
    cw.obj = cw.tool = null;
    cw.msg = '';
    return drawCmdWin(true);
  }
  if (!cwHelp.hidden) {
    if (code === 'Escape' || code === 'KeyH') cmdHelpClose();
    return;
  }
  if (code === 'KeyH') return cmdHelpOpen();
  if (code === 'Escape' || code === 'KeyY' || code === 'KeyO') return closeCmd();
  if (code === 'Space') return cmdPause();
  if ((code === 'Enter' || code === 'NumpadEnter') && cmdObjOk()) return cmdObjSend();
  if ((code === 'Enter' || code === 'NumpadEnter') && cw.sel.size === 1) return closeCmd([...cw.sel][0]);
  if (code === 'KeyF') return cmdCenter3d();
  const n = /^(Digit|Numpad)([1-5])$/.exec(code);
  if (n) cmdPickType(SWAP_ORDER[+n[2] - 1], shift);
}
// elegir: solo esta (o añadirla o quitarla: add)
function cmdSelect(id, add = false) {
  if (!add) cw.sel = new Set([id]);
  else if (cw.sel.has(id)) cw.sel.delete(id);
  else cw.sel.add(id);
  cw.msg = '';
  beep(1100, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
// todas las de un tipo (las destruidas no)
function cmdPickType(type, add = false) {
  if (!type) return;
  const ids = squad.filter(u => u.type === type && u.state !== 'down').map(u => u.id);
  if (!add) cw.sel = new Set(ids);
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
// la base salen escalonadas (las de la pista y el helipuerto esperan además a que estén libres)
function cmdGive(o, label) {
  const sel = cmdSelected().filter(u => u.state !== 'down');
  if (!sel.length) return cmdSay(tr('ELIGE ANTES UNA UNIDAD'));
  const ok = [],
    no = [];
  let k = 0;
  for (const u of sel) {
    const ou = o(u);
    if (!ou) {
      no.push(u);
      continue;
    }
    cmdOrder(u, ou);
    if (u.state === 'base' && ou.k !== 'base') u.wait = Math.min(u.wait, k++ * 1.2);
    ok.push(u);
  }
  cw.msg = [ok.length && `${cmdNames(ok)}: ${label}`, no.length && `${cmdNames(no)}: ${tr('NO PUEDE')}`]
    .filter(Boolean)
    .join(' · ');
  cw.tool = null;
  if (ok.length) cw.obj = null;
  beep(ok.length ? 700 : 300, 0.06, 'triangle', 0.04, ok.length ? 950 : 250);
  drawCmdWin(true);
}
// una tarea para las elegidas: si ya la tienen todas las que pueden, se quita; si no, se añade
function cmdTask(cat) {
  const sel = cmdSelected().filter(u => u.state !== 'down' && cmdCatsOf(u).some(c => c.id === cat));
  if (!sel.length) return;
  const has = u => u.order.k === 'tareas' && u.order.cats.includes(cat),
    off = sel.every(has);
  let k = 0;
  for (const u of sel) {
    const cats = u.order.k === 'tareas' ? u.order.cats.filter(c => c !== cat) : [];
    if (!off) cats.push(cat);
    cmdOrder(u, cats.length ? { k: 'tareas', cats } : { k: 'libre' });
    if (u.state === 'base') u.wait = Math.min(u.wait, k++ * 1.2);
  }
  const name = tr(CMD_CATS.find(c => c.id === cat).name);
  cw.msg = `${cmdNames(sel)}: ${off ? tr('SIN') : ''} ${name}`.replace(':  ', ': ');
  beep(700, 0.05, 'triangle', 0.04, 950);
  drawCmdWin(true);
}
// ---- atacar un objetivo: elegir unidades y marcarles el objetivo, o elegir el objetivo y luego quién va ----
const objName = grp => tr(GROUP_INFO[grp] ?? 'OBJETIVO').toUpperCase();
const cmdCanSite = (u, site) => siteUnits(site).some(t => cmdCan(u, t));
// la orden ATACAR a las elegidas (las que no pueden atacar nada de él: NO PUEDE)
function cmdAttack(site, grp, after = cw.after) {
  const c = siteCenterOf(site);
  if (!c) return;
  cmdGive(
    u => (cmdCanSite(u, site) ? { k: 'atacar', site, grp, x: c.x, z: c.z, after } : null),
    `${tr('ATACAR')} ${objName(grp)}`,
  );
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
// las de un tipo que pueden ir, la mejor primero: las que ya van a por él, luego las libres y cercanas
// (las de la base cuentan desde su salida); las que atacan otro objetivo o vuelven a la base, al final
function cmdCandidates(type, site) {
  const c = siteCenterOf(site),
    cost = u => {
      const p = cmdWhere(u) ?? cmdHome(u);
      let s = Math.hypot(p.x - c.x, p.z - c.z);
      if (u.order.k === 'atacar') s += u.order.site === site ? -1e6 : 4000;
      if (u.state === 'rtb') s += 6000;
      return s;
    };
  return squad
    .filter(u => u.type === type && u.state !== 'down' && u.state !== 'you' && cmdCanSite(u, site))
    .sort((a, b) => cost(a) - cost(b));
}
// elegir un objetivo (clic izquierdo o toque en un enemigo): lo elegido se queda; sin nada elegido, se
// propone quién va: una de cada tipo cuyas TAREAS POR TIPO cubren algo de él
function cmdObjSet(t) {
  cw.obj = { site: t.site, grp: t.grp };
  cw.tool = null;
  cw.msg = '';
  if (!cw.sel.size) {
    const cats = new Set(siteUnits(t.site).map(catKind));
    for (const type of SWAP_ORDER) {
      const kinds = CMD_CATS.filter(c => CMD_TASKS[type].includes(c.id)).flatMap(c => c.kinds);
      const u = kinds.some(k => cats.has(k)) && cmdCandidates(type, t.site)[0];
      if (u) cw.sel.add(u.id);
    }
  }
  beep(900, 0.05, 'square', 0.03, 600);
  drawCmdWin(true);
}
// + y − de un tipo: añade la mejor de las que no van o quita la peor de las que van
function cmdObjAdd(type, d) {
  const o = cmdObjOk();
  if (!o) return;
  const of = cmdCandidates(type, o.site),
    u = d > 0 ? of.find(u => !cw.sel.has(u.id)) : of.findLast(u => cw.sel.has(u.id));
  if (!u) return beep(300, 0.05, 'square', 0.03);
  if (d > 0) cw.sel.add(u.id);
  else cw.sel.delete(u.id);
  beep(d > 0 ? 1100 : 800, 0.03, 'square', 0.025);
  drawCmdWin(true);
}
// ENVIAR: las elegidas, al objetivo elegido (after: qué hacen al acabar, AL TERMINAR)
function cmdObjSend(after = cw.after) {
  const o = cmdObjOk();
  if (!o) return;
  cw.obj = null;
  cmdAttack(o.site, o.grp, after);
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
  if (own && !(cw.sel.size === 1 && cw.sel.has(own.id))) {
    const cover = cw.tool === 'cubrir' || (!cw.tool && cmdSelected().some(u => u.plane));
    const k = cw.tool === 'escolta' ? 'escolta' : cover ? 'cubrir' : 'escolta',
      to = cmdById(own.id);
    return cmdGive(
      u => (u.id === own.id ? null : { k: u.plane && k === 'escolta' ? 'cubrir' : k, refs: [own.id] }),
      `${tr(k === 'cubrir' ? 'CUBRIR A' : 'ESCOLTAR A')} ${to.name}`,
    );
  }
  if (foe) {
    cw.obj = null;
    return cmdAttack(foe.t.site, foe.t.grp);
  }
  const w = cwPick(x, y);
  if (!w) return;
  // el terreno: IR AHÍ Y MANTENER (con la herramienta ZONA, DEFENDER LA ZONA)
  if (cw.tool === 'zona') return cmdGive(() => ({ k: 'zona', x: w.x, z: w.z }), tr('DEFENDER LA ZONA'));
  cmdGoTo(w.x, w.z);
}
// dónde está cada una (la tuya, las que están en el campo y las que vuelven)
function cmdWhere(u) {
  if (!u) return null;
  if (u.state === 'you') return S.dead ? null : S.pos;
  if (u.state === 'out' || u.state === 'rtb') return u.pos;
  return null;
}
const cwK = (cv = cwCanvas) => cv.width / (2 * HALF);
const unitCol = u => (u.id === cmdMine ? '#ffd76a' : u.state === 'rtb' ? 'rgba(127,216,255,.5)' : CMD_COL);
// el minimapa, con tus unidades, las aeronaves enemigas y lo que abarca la vista; cards: rehacer
// también la consola (no a cada fotograma: se perderían toques)
function drawCmdWin(cards = false) {
  if (!cmdOpen) return;
  drawCmdMini(cwCanvas);
  if (cards) drawCmdCards();
}
// el minimapa en el lienzo cv (el de la consola o el de la ventana del mapa), a su tamaño en pantalla
function drawCmdMini(cv) {
  const r = cv.getBoundingClientRect(),
    sz = Math.round(Math.min(r.width, r.height) * Math.min(devicePixelRatio, 1.5));
  if (sz > 0 && cv.width !== sz) cv.width = cv.height = sz;
  if (sz > 0) {
    drawMissionMap(cv, MISSION, AIRCRAFT, true, true);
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
        return `<button class="cw-chip st-${st}${cw.sel.has(u.id) ? ' sel' : ''}${u.id === cmdMine ? ' mine' : ''}" data-id="${u.id}" title="${u.name} · ${cmdStateTxt(u)}"><b>${u.n}</b><i style="--v:${ar}%" class="${ar < 40 ? 'low' : ''}"></i></button>`;
      })
      .join('');
    return `<div class="cw-row"><button class="cw-tn" data-type="${type}">${i + 1} ${AC_SHORT[type]}</button>${chips}</div>`;
  }).join('');
  // lo elegido
  const sel = cmdSelected(),
    obj = cmdObjOk();
  let html;
  if (obj) {
    // el objetivo elegido: qué tiene, quién va ya y, por tipo, cuántas van (+ y −) y ENVIAR
    const units = siteUnits(obj.site),
      kinds = {};
    for (const t of units) kinds[t.kind] = (kinds[t.kind] ?? 0) + 1;
    const going = squad.filter(u => u.order.k === 'atacar' && u.order.site === obj.site && !cw.sel.has(u.id)),
      rows = SWAP_ORDER.map(type => {
        const of = cmdCandidates(type, obj.site);
        if (!of.length) return '';
        const n = of.filter(u => cw.sel.has(u.id)).length;
        return `<span class="cw-n"><em>${AC_SHORT[type]}</em><button data-n="${type}:-1">−</button><b>${n}</b>/${of.length}<button data-n="${type}:1">+</button></span>`;
      }).join(''),
      send = sel.filter(u => cmdCanSite(u, obj.site)).length;
    html = `<div><b class="foe">◆ ${objName(obj.grp)}</b> · ${Object.entries(kinds)
      .map(([k, n]) => `${tr(SINGULAR[k] ?? k).toUpperCase()}${n > 1 ? ` ×${n}` : ''}`)
      .join(', ')}</div>${going.length ? `<div class="cw-num">${tr('YA VAN')}: ${cmdNames(going)}</div>` : ''}
      <div class="cw-send">${rows || tr('NINGUNA PUEDE ATACARLO')}</div>
      <div class="cw-tasks"><button data-send class="go"${send ? '' : ' disabled'}>${tr('ENVIAR')} ${send || ''}</button><button data-after>${tr('AL TERMINAR')} · ${tr(cw.after === 'base' ? 'BASE' : 'ESPERAR')}</button><button data-pref class="${prefSite === obj.site ? 'on' : ''}">${tr('PREFERENTE')}</button><button data-obj>${tr('CANCELAR')}</button></div>`;
  } else if (sel.length) {
    const u = sel[0],
      you = u.state === 'you';
    if (sel.length === 1) {
      const msl = you ? Math.round(CMD_MSLS[u.type] * ammoFrac()) : u.msls,
        fuel = you ? S.fuel : u.time === Infinity ? null : u.time / CMD_TIME[u.type];
      html = `<div><b>${u.name}</b> · ${cmdStateTxt(u)}</div><div class="cw-ord">${cmdOrderTxt(u)}</div>
        <div class="cw-num">${tr('BLINDAJE')} ${Math.max(0, Math.round(you ? S.armor : u.armor))} % · MSL ${msl}${fuel != null ? ` · ${tr('COMB.')} ${Math.round(Math.max(0, fuel) * 100)} %` : ''}</div>`;
    } else {
      const orders = [...new Set(sel.map(cmdOrderTxt))];
      html = `<div><b>${sel.length} ${tr('UNIDADES')}</b> · ${cmdNames(sel)}</div><div class="cw-ord">${orders.length === 1 ? orders[0] : tr('ÓRDENES DISTINTAS')}</div>`;
    }
    const cats = CMD_CATS.filter(c => sel.some(u => cmdCatsOf(u).some(x => x.id === c.id)));
    html += `<div class="cw-tasks">${cats
      .map(c => {
        const can = sel.filter(u => cmdCatsOf(u).some(x => x.id === c.id)),
          on = can.every(u => u.order.k === 'tareas' && u.order.cats.includes(c.id));
        return `<button data-task="${c.id}" class="${on ? 'on' : ''}">${tr(c.name)}</button>`;
      })
      .join('')}</div>`;
  } else
    html = `<div class="cw-none">${tr(
      document.body.classList.contains('touch')
        ? 'TOCA UNA FICHA O UNA MARCA PARA ELEGIRLA · LUEGO TOCA EL TERRENO (IR AHÍ) O UN ENEMIGO (ATACAR)'
        : 'CLIC EN UNA FICHA O UNA MARCA (O UN RECUADRO) PARA ELEGIR · CLIC DERECHO EN EL TERRENO: IR AHÍ · EN UN ENEMIGO: ATACAR',
    )}</div>`;
  cwSel.innerHTML = html;
  const touch = document.body.classList.contains('touch');
  cwHint.textContent =
    cw.msg ||
    (cw.tool
      ? tr(
          {
            atacar: 'TOCA UN ENEMIGO PARA ATACARLO',
            escolta: 'TOCA UNA UNIDAD PROPIA PARA ESCOLTARLA',
            cubrir: 'TOCA UNA UNIDAD PROPIA PARA CUBRIRLA',
            zona: 'TOCA EL TERRENO: ZONA A DEFENDER',
            ir: 'TOCA EL TERRENO: ADÓNDE IR',
          }[cw.tool],
        )
      : obj
        ? tr(
            touch
              ? 'ELIGE QUIÉN VA (+ Y −, O TOCA SUS FICHAS) Y PULSA ENVIAR'
              : 'ELIGE QUIÉN VA: + Y − POR TIPO, FICHAS O RECUADRO · ENVIAR, INTRO O CLIC DERECHO EN EL OBJETIVO · ESC: CANCELAR',
          )
        : cw.sel.size
          ? tr(
              touch
                ? 'TOCA UN ENEMIGO (ATACAR), UNA UNIDAD PROPIA (ESCOLTAR) O EL TERRENO (IR AHÍ)'
                : 'CLIC DERECHO: EN UN ENEMIGO, ATACAR · EN UNA UNIDAD PROPIA, ESCOLTAR · EN EL TERRENO, IR AHÍ · F: CENTRAR',
            )
          : '');
  cmdWin.querySelector('.mw-title').textContent = `${tr('MANDO')} · ${fmtTime(missionTime)}`;
  for (const b of cmdWin.querySelectorAll('[data-cw]')) {
    const id = b.dataset.cw;
    b.textContent = tr(id === 'pause' ? (paused ? 'REANUDAR' : 'PAUSA') : (b.dataset.es ??= b.textContent));
    b.classList.toggle('on', cw.tool === id || (id === 'pause' && paused) || (id === 'mis' && cw.mis));
    if (id === 'take') {
      const u = sel.length === 1 && sel[0];
      b.disabled = !u || u.state === 'down' || !(u.type === AIRCRAFT || swapAllowed());
    } else if (!['pause', 'menu', 'close', 'mis', 'help'].includes(id)) b.disabled = !sel.length && id !== 'ver';
  }
  if (MISSION.cmdTrain) tutHighlight(); // (la consola se ha rehecho: lo que toca, otra vez resaltado)
}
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
cwSel.addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  e.preventDefault();
  if (b.dataset.task) return cmdTask(b.dataset.task);
  if (b.dataset.n) {
    const [type, d] = b.dataset.n.split(':');
    return cmdObjAdd(type, +d);
  }
  if ('send' in b.dataset) return cmdObjSend();
  if ('after' in b.dataset) {
    cw.after = cw.after === 'base' ? 'wait' : 'base';
    beep(900, 0.04, 'square', 0.03);
    return drawCmdWin(true);
  }
  if ('pref' in b.dataset && cw.obj) {
    setPref(cw.obj.site);
    return drawCmdWin(true);
  }
  if ('obj' in b.dataset) {
    cw.obj = null;
    drawCmdWin(true);
  }
});
// minimapa: tocar o arrastrar lleva la cámara allí
// tocar o arrastrar en el minimapa lleva la vista allí
function cwMini(e, cv) {
  const r = cv.getBoundingClientRect(),
    k = cwK(cv),
    x = ((e.clientX - r.left) * cv.width) / r.width / k - HALF,
    z = ((e.clientY - r.top) * cv.height) / r.height / k - HALF;
  cmdCam.tx = cmdCam.x = THREE.MathUtils.clamp(x, -HALF, HALF);
  cmdCam.tz = cmdCam.z = THREE.MathUtils.clamp(z, -HALF, HALF);
  cw.miniT = performance.now(); // (el tutorial lo comprueba, freeflight.js)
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
cwMiniBind(cwCanvas);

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
const cwBarH = () => cmdWin.querySelector('.cw-bar').offsetHeight;
// la cámara (desde updateCamera, camera.js): mira al punto (x, z) desde arriba e inclinada
function cmdCamera(dt) {
  const c = cmdCam,
    kb = (...k) => k.some(x => cwKeys.has(x)),
    sp = c.dist * 1.3 * dt * (cwKeys.has('ShiftLeft') || cwKeys.has('ShiftRight') ? 2.5 : 1),
    fx = -Math.sin(c.yaw),
    fz = -Math.cos(c.yaw);
  const f = (kb('KeyW', 'ArrowUp') ? 1 : 0) - (kb('KeyS', 'ArrowDown') ? 1 : 0),
    r = (kb('KeyD', 'ArrowRight') ? 1 : 0) - (kb('KeyA', 'ArrowLeft') ? 1 : 0);
  c.tx += (fx * f - fz * r) * sp;
  c.tz += (fz * f + fx * r) * sp;
  c.yaw += ((kb('KeyQ') ? 1 : 0) - (kb('KeyE') ? 1 : 0)) * 1.4 * dt;
  c.tx = THREE.MathUtils.clamp(c.tx, -HALF, HALF);
  c.tz = THREE.MathUtils.clamp(c.tz, -HALF, HALF);
  c.x = THREE.MathUtils.damp(c.x, c.tx, 10, dt);
  c.z = THREE.MathUtils.damp(c.z, c.tz, 10, dt);
  c.dist = THREE.MathUtils.damp(c.dist, c.tdist, 9, dt);
  const gy = groundHeightAt(c.x, c.z, 0),
    h = Math.sin(CMD_PITCH) * c.dist,
    back = Math.cos(CMD_PITCH) * c.dist;
  camera.position.set(c.x - fx * back, gy + h, c.z - fz * back);
  camera.position.y = Math.max(camera.position.y, groundHeightAt(camera.position.x, camera.position.z, 0) + 15);
  camera.lookAt(c.x, gy, c.z);
  // la consola (o, en la ventana del mapa, la ficha) tapa parte de la pantalla: el centro de la imagen
  // va al centro de lo que queda a la vista
  const vis = mapOpen
    ? mwArea.getBoundingClientRect()
    : { left: 0, top: 0, width: innerWidth, height: innerHeight - Math.min(cwBarH(), innerHeight * 0.6) };
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    innerWidth / 2 - (vis.left + vis.width / 2),
    innerHeight / 2 - (vis.top + vis.height / 2),
    innerWidth,
    innerHeight,
  );
  const far = Math.round(c.dist * 4 + 800);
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
    d = THREE.MathUtils.clamp(c.tdist * k, CMD_DIST[0], CMD_DIST[1]),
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
    dyk = dy / Math.sin(CMD_PITCH); // en profundidad el suelo se ve escorzado
  c.tx += (fz * dx + fx * dyk) * m;
  c.tz += (-fx * dx + fz * dyk) * m;
  c.x = c.tx;
  c.z = c.tz;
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
// las marcas propias de la ventana del mapa: tu aeronave, en amarillo, y el objetivo preferente, con un
// aro azul en cada unidad suya y su nombre
function drawMapMarks(g) {
  if (!S.dead && !squad.some(u => u.state === 'you')) {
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
  const pu = prefUnits();
  if (!pu.length) return;
  g.strokeStyle = PREF_COL;
  g.lineWidth = 2;
  for (const f of cw.foes)
    if (f.t.site === prefSite) {
      g.beginPath();
      g.arc(f.x, f.y, 9, 0, 7);
      g.stroke();
    }
  const c = siteCenterOf(prefSite),
    cs = c && cwScreen(c.x, groundHeightAt(c.x, c.z, 0) + 1, c.z);
  if (cs) cwLabel(g, `◆ ${objName(pu[0].grp)}`, cs.x, cs.y - 22, PREF_COL);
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
  // enemigos: rombo rojo sobre cada uno (los que vuelan, triángulo); bajo el ratón, su nombre
  cw.foes = [];
  for (const t of targets) {
    if (!t.alive || t.site == null || t.host || t.kind === 'rehén') continue;
    const p = t.group.position,
      sp = cwScreen(p.x, p.y + (foeAir(t) ? 3 : 5), p.z);
    if (!sp || sp.x < -20 || sp.y < -20 || sp.x > W + 20 || sp.y > H + 20) continue;
    cw.foes.push({ t, x: sp.x, y: sp.y });
    const R = 5;
    g.beginPath();
    if (foeAir(t)) {
      g.moveTo(sp.x, sp.y - R * 1.3);
      g.lineTo(sp.x + R, sp.y + R);
      g.lineTo(sp.x - R, sp.y + R);
    } else {
      g.moveTo(sp.x, sp.y - R);
      g.lineTo(sp.x + R, sp.y);
      g.lineTo(sp.x, sp.y + R);
      g.lineTo(sp.x - R, sp.y);
    }
    g.closePath();
    g.fillStyle = t.alert ? '#ff5a4a' : 'rgba(255,90,74,.7)';
    g.fill();
    g.strokeStyle = '#000';
    g.lineWidth = 1;
    g.stroke();
  }
  const hover = cw.mouse && cmdNear(cw.foes, cw.mouse.x, cw.mouse.y, 22);
  // el objetivo elegido: un aro rojo en cada unidad suya, su nombre y una línea amarilla desde cada
  // elegida que puede ir (las de la base, desde su salida)
  const obj = cmdObjOk();
  if (obj) {
    const c = siteCenterOf(obj.site),
      cs = cwScreen(c.x, groundHeightAt(c.x, c.z, 0) + 1, c.z);
    g.strokeStyle = '#ff5a4a';
    g.lineWidth = 2;
    for (const f of cw.foes)
      if (f.t.site === obj.site) {
        g.beginPath();
        g.arc(f.x, f.y, 9, 0, 7);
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
      const txt = `◆ ${objName(obj.grp)}`;
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(txt, cs.x, cs.y - 22);
      g.fillStyle = '#ff9a8a';
      g.fillText(txt, cs.x, cs.y - 22);
    }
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
    else if (o.k === 'atacar' || o.k === 'zona' || o.k === 'ir') to = { x: o.x, z: o.z };
    else if (o.k === 'escolta' || o.k === 'cubrir') to = cmdCenter(o.refs.filter(r => r !== u.id));
    if (!to) continue;
    const a = cwScreen(p.x, groundHeightAt(p.x, p.z, 0) + 1, p.z),
      b = cwScreen(to.x, groundHeightAt(to.x, to.z, 0) + 1, to.z);
    const sel = cw.sel.has(u.id);
    g.setLineDash([7, 6]);
    g.strokeStyle = u.tgt?.alive ? `rgba(255,110,90,${sel ? 0.9 : 0.45})` : `rgba(127,216,255,${sel ? 0.9 : 0.4})`;
    g.lineWidth = sel ? 2.5 : 1.2;
    if (a && b) {
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    if (o.k === 'ir') cwDest(g, o, sel);
    if ((o.k === 'zona' || o.k === 'atacar') && sel) {
      // su zona: el círculo sobre el suelo
      const R = o.k === 'zona' ? Math.min(CMD_R[u.type], 900) : 60;
      g.beginPath();
      let first = true;
      for (let i = 0; i <= 32; i++) {
        const an = (i / 32) * Math.PI * 2,
          x = o.x + Math.cos(an) * R,
          z = o.z + Math.sin(an) * R,
          q = cwScreen(x, groundHeightAt(x, z, 0), z);
        if (!q) {
          first = true;
          continue;
        }
        g[first ? 'moveTo' : 'lineTo'](q.x, q.y);
        first = false;
      }
      g.stroke();
    }
    g.setLineDash([]);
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
    const ar = Math.max(0, u.state === 'you' ? S.armor : u.armor),
      ty = top.y - R * 0.6 - 8;
    g.fillStyle = 'rgba(0,0,0,.7)';
    g.fillRect(top.x - 18, ty - 1, 36, 5);
    g.fillStyle = ar < 40 ? '#ff5a4a' : '#7ee07e';
    g.fillRect(top.x - 17, ty, (34 * ar) / 100, 3);
    if (sel || cmdCam.dist < 900) {
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(u.name, top.x, ty - 5);
      g.fillStyle = sel ? '#7dff6a' : col;
      g.fillText(u.name, top.x, ty - 5);
    }
  }
  // en la ventana del mapa: tu aeronave (si no va con la fuerza del modo Mando) y el objetivo preferente
  if (!cmdOpen) drawMapMarks(g);
  // el enemigo bajo el ratón: su complejo y su tipo
  if (hover) {
    const txt = `${tr(GROUP_INFO[hover.t.grp] ?? 'OBJETIVO').toUpperCase()} · ${tr(hover.t.kind).toUpperCase()}`;
    g.beginPath();
    g.arc(hover.x, hover.y, 11, 0, 7);
    g.strokeStyle = '#ff5a4a';
    g.lineWidth = 2;
    g.stroke();
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(0,0,0,.85)';
    g.strokeText(txt, hover.x, hover.y - 16);
    g.fillStyle = '#ff9a8a';
    g.fillText(txt, hover.x, hover.y - 16);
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
  // en el tutorial del entrenamiento de mando, adónde ir: un aro amarillo que late y «AQUÍ» (freeflight.js)
  const tm = tutMark();
  if (tm) {
    const c = cwScreen(tm.x, groundHeightAt(tm.x, tm.z, 0) + 0.5, tm.z);
    if (c) {
      const k = 1 + 0.25 * Math.sin(performance.now() / 180),
        R = Math.max(10, Math.min(40, 6000 / cmdCam.dist)) * k;
      g.strokeStyle = '#ffd76a';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(c.x, c.y, R, R * 0.55, 0, 0, 7);
      g.stroke();
      cwLabel(g, tr('AQUÍ'), c.x, c.y - R * 0.55 - 8, '#ffd76a');
    }
  }
  // en pausa, un rótulo
  if (paused && cmdOpen) {
    const txt = tr('EN PAUSA'),
      y = MISSION.cmdTrain ? 92 : 80;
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
// (en la ventana del mapa, cualquier arrastre desplaza y un toque en un enemigo lo marca como preferente)
function cwBind(cv) {
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    cwPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (cwPtrs.size === 2) {
      // pellizco: se olvida el toque de un dedo
      const [a, b] = [...cwPtrs.values()];
      cw.drag = null;
      cw.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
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
      pan: touch || e.button !== 0 || !cmdOpen, // con el dedo, los botones derecho y central (en el mapa, todos), desplazar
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
      if (d > 10) cmdZoom(cw.pinch.d / d, mx, my);
      cmdPan(mx - cw.pinch.x, my - cw.pinch.y);
      Object.assign(cw.pinch, { d, x: mx, y: my });
      return;
    }
    const dr = cw.drag;
    if (!dr) return;
    dr.x1 = e.clientX;
    dr.y1 = e.clientY;
    if (Math.hypot(dr.x1 - dr.x0, dr.y1 - dr.y0) > 10) dr.moved = true;
    if (!dr.moved) return;
    if (dr.pan) cmdPan(e.clientX - dr.lx, e.clientY - dr.ly);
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
    const d = cw.drag;
    cw.drag = null;
    if (!d || e.type === 'pointercancel') return;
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
    if (d.moved) return; // se desplazó la vista
    if (!cmdOpen) return mapTap(d.x0, d.y0);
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
for (const b of cmdWin.querySelectorAll('[data-cw]'))
  b.addEventListener('click', () => {
    const id = b.dataset.cw;
    if (id === 'close') return closeCmd();
    if (id === 'pause') return cmdPause();
    if (id === 'menu') return openMenu('pause');
    if (id === 'help') return cmdHelpOpen();
    if (id === 'mis') {
      cw.mis = !cw.mis;
      drawCmdMission();
      return drawCmdWin(true);
    }
    if (id === 'ver') return cmdCenter3d();
    if (['atacar', 'escolta', 'cubrir', 'zona', 'ir'].includes(id)) {
      cw.tool = cw.tool === id ? null : id;
      cw.msg = '';
      return drawCmdWin(true);
    }
    if (id === 'mantener')
      return cmdGive(u => {
        const p = cmdWhere(u);
        return p ? { k: 'ir', x: p.x, z: p.z } : null;
      }, tr('MANTENER POSICIÓN'));
    if (id === 'libre') return cmdGive(() => ({ k: 'libre' }), tr('LIBRE'));
    if (id === 'base') return cmdGive(u => (u.state === 'you' ? null : { k: 'base' }), tr('A LA BASE'));
    if (id === 'tipo') return cmdGive(cmdTypeTasks, tr('TAREAS POR TIPO'));
    if (id === 'take') closeCmd([...cw.sel][0]);
  });
addEventListener('resize', () => drawCmdWin(true));
// en vivo: el minimapa 10 veces por segundo y la consola cada medio segundo
setInterval(() => {
  if (mapOpen && !menuMode) return drawCmdMini(mwCanvas);
  if (!cmdOpen || menuMode) return;
  const cards = (cw.cardsT = (cw.cardsT + 1) % 5) === 0;
  drawCmdWin(cards);
}, 100);

// ---- el panel MISIÓN: la ficha con el estado real (briefText, objectives.js) y los ajustes de vuelo ----
const cwMis = cmdWin.querySelector('.cw-mis'),
  cwMisObj = cwMis.querySelector('.cw-mis-obj');
function drawCmdMission() {
  cwMis.hidden = !cw.mis;
  if (!cw.mis || !MISSION) return;
  const sc = cwMisObj.scrollTop;
  cwMisObj.innerHTML = briefText(MISSION, AIRCRAFT, true);
  cwMisObj.scrollTop = sc;
  const lb = (code, txt) => (cwMis.querySelector(`[data-mis="${code}"]`).textContent = txt);
  lb('Tab', `${tr('ARMA')} · ${weaponShort()}`);
  lb('KeyC', `${tr('CÁMARA')} · ${tr(['CENITAL', 'ORIENTADA', 'PERSECUCIÓN'][camMode])}`);
  lb('KeyZ', `ZOOM · ×${GROUND && gunner.on ? GUNNER_MAGS[gunner.mag] : ZOOMS[zoomIdx]}`);
  cwMis.querySelector('[data-mis="KeyB"]').hidden = !GROUND;
  lb('KeyB', `${tr('MIRA')} · ${tr(gunner.on ? 'SÍ' : 'NO')}`);
  lb('KeyV', `FLIR · ${tr(['NO', 'BLANCO', 'NEGRO'][flir.mode])}`);
  lb('KeyN', `NVG · ${tr(flir.nvg ? 'SÍ' : 'NO')}`);
  lb('KeyH', `${tr('LUCES')} · ${tr(acLights.on ? 'SÍ' : 'NO')}`);
}
for (const b of cwMis.querySelectorAll('[data-mis]'))
  b.addEventListener('click', () => {
    act(b.dataset.mis);
    beep(900, 0.04, 'square', 0.03);
    drawCmdMission();
  });
setInterval(() => cmdOpen && cw.mis && !menuMode && drawCmdMission(), 1000);

// ---- la ayuda: una ventana con cada acción explicada y el tutorial guiado ----
// Pausa el juego mientras está abierta (vuelve como estaba). H o AYUDA la abren; Esc, H o CERRAR la cierran.
// TUTORIAL GUIADO empieza el entrenamiento de mando (§10.1) en este escenario; desde una misión pide un
// segundo toque (se sale de ella).
const cwHelp = cmdWin.querySelector('.cw-help');
// [título, [[qué, explicación] …]] en español y en inglés
const CMD_HELP = [
  [
    ['LA VISTA', 'THE VIEW'],
    [
      [
        ['WASD o flechas', 'WASD or arrows'],
        [
          'Mueven la vista (con Mayús, más deprisa). También arrastrar con el botón derecho (en táctil, un dedo).',
          'Move the view (Shift: faster). So does dragging with the right button (touch: one finger).',
        ],
      ],
      [
        ['Rueda', 'Wheel'],
        ['Acerca y aleja hacia el puntero (en táctil, pellizcar).', 'Zooms towards the pointer (touch: pinch).'],
      ],
      [
        ['Q y E', 'Q and E'],
        ['Giran la vista.', 'Rotate the view.'],
      ],
      [
        ['F · CENTRAR', 'F · CENTER'],
        [
          'Lleva la vista a las elegidas (sin ninguna, a tu unidad).',
          'Takes the view to the picked units (none: to yours).',
        ],
      ],
      [
        ['Minimapa', 'Minimap'],
        [
          'Tocarlo o arrastrar lleva la vista allí. El recuadro blanco es lo que ves.',
          'Tap or drag it to move the view there. The white outline is what you see.',
        ],
      ],
      [
        ['Espacio · PAUSA', 'Space · PAUSE'],
        [
          'Para el juego; la vista se sigue moviendo y puedes dar órdenes.',
          'Stops the game; you can still move the view and give orders.',
        ],
      ],
    ],
  ],
  [
    ['ELEGIR UNIDADES', 'PICKING UNITS'],
    [
      [
        ['Clic en una ficha o una marca', 'Click a card or marker'],
        [
          'La elige sola. Con Mayús (en táctil, siempre) la añade o la quita. Doble clic en la ficha: centra la vista en ella.',
          'Picks it alone. With Shift (touch: always) adds or removes it. Double-click the card: centers the view on it.',
        ],
      ],
      [
        ['Arrastrar un recuadro', 'Drag a box'],
        ['Con el botón izquierdo: las que quedan dentro.', 'With the left button: the ones inside.'],
      ],
      [
        ['1–5 o el nombre del tipo', '1–5 or the type name'],
        ['Todas las de ese tipo (F-14, A-10, Apache, M1A1, M2).', 'All of that type (F-14, A-10, Apache, M1A1, M2).'],
      ],
      [
        ['Las fichas', 'The cards'],
        [
          'Azul: en el campo · rayada: saliendo · clara: volviendo a la base · borde amarillo: la tuya · roja: destruida (vuelve a estar en la base a los 60 s). La barrita es el blindaje.',
          'Blue: in the field · striped: heading out · pale: returning to base · yellow border: yours · red: destroyed (back at base after 60 s). The bar is armor.',
        ],
      ],
    ],
  ],
  [
    ['ÓRDENES RÁPIDAS (CLIC DERECHO; EN TÁCTIL, TOCAR)', 'QUICK ORDERS (RIGHT-CLICK; TOUCH: TAP)'],
    [
      [
        ['En el terreno', 'On the ground'],
        [
          'IR AHÍ Y MANTENER: van y se quedan, defendiéndose. Varias se reparten en formación. Un aro con una cruz marca su destino.',
          'GO THERE AND HOLD: they go and stay, defending themselves. Several spread out in formation. A ring with a cross marks the spot.',
        ],
      ],
      [
        ['En un enemigo', 'On an enemy'],
        [
          'ATACAR su complejo entero (las que no pueden: «NO PUEDE»).',
          'ATTACK its whole site (those that cannot: «CANNOT»).',
        ],
      ],
      [
        ['En una unidad propia', 'On a friendly unit'],
        [
          'ESCOLTAR: la siguen y atacan lo que la amenaza (los aviones, CUBRIR desde arriba).',
          'ESCORT: they follow it and attack what threatens it (jets: COVER from above).',
        ],
      ],
    ],
  ],
  [
    ['LOS BOTONES DE ÓRDENES', 'THE ORDER BUTTONS'],
    [
      [
        ['ATACAR · ESCOLTAR · CUBRIR · ZONA · IR', 'ATTACK · ESCORT · COVER · ZONE · GO'],
        [
          'Fijan qué hace el siguiente toque. ZONA: defender un círculo (atacan lo que entra en él).',
          'Set what the next tap does. ZONE: defend a circle (they attack whatever enters it).',
        ],
      ],
      [
        ['MANTENER', 'HOLD'],
        ['Se quedan donde están, defendiéndose.', 'They stay where they are, defending themselves.'],
      ],
      [
        ['LIBRE', 'FREE'],
        [
          'Eligen sus blancos por todo el frente, como el apoyo.',
          'They pick their own targets all along the front, like support.',
        ],
      ],
      [
        ['TAREAS POR TIPO', 'TASKS BY TYPE'],
        [
          'Cada una a lo suyo: A-10, SAM y radares · Apache, blindados · F-14, cazas y helicópteros · M1A1 y M2, infantería y blindados. Las tareas sueltas (SAM, RADAR, CAZAS…) salen bajo lo elegido.',
          'Each to its own: A-10, SAMs and radars · Apache, armor · F-14, fighters and helicopters · M1A1 and M2, infantry and armor. Single tasks (SAM, RADAR, FIGHTERS…) appear under the selection.',
        ],
      ],
      [
        ['BASE', 'BASE'],
        ['Vuelven a la base y quedan en reserva.', 'They return to base and stay in reserve.'],
      ],
      [
        ['TOMAR EL MANDO', 'TAKE CONTROL'],
        [
          'Te pone a los mandos de la elegida (o doble clic en su marca); la tuya sigue con su orden.',
          'Puts you at the controls of the picked unit (or double-click its marker); yours keeps its order.',
        ],
      ],
    ],
  ],
  [
    ['EL OBJETIVO PRIMERO', 'TARGET FIRST'],
    [
      [
        ['Clic en un enemigo', 'Click an enemy'],
        [
          'Lo elige como objetivo y propone quién va (una de cada tipo que sirve para él).',
          'Picks it as the target and suggests who goes (one of each type that suits it).',
        ],
      ],
      [
        ['− y +', '− and +'],
        [
          'Cuántas de cada tipo van. Las fichas también las añaden o quitan.',
          'How many of each type go. The cards add or remove them too.',
        ],
      ],
      [
        ['AL TERMINAR', 'WHEN DONE'],
        [
          'ESPERAR: al destruirlo se quedan allí esperando órdenes · BASE: vuelven a rearmarse.',
          'WAIT: once it is destroyed they stay there awaiting orders · BASE: they go back to rearm.',
        ],
      ],
      [
        ['PREFERENTE', 'PRIORITY'],
        ['Lo marca además como tu objetivo preferente.', 'Also marks it as your priority target.'],
      ],
      [
        ['ENVIAR (Intro) · CANCELAR (Esc)', 'SEND (Enter) · CANCEL (Esc)'],
        ['Les da la orden o la olvida.', 'Gives the order or drops it.'],
      ],
    ],
  ],
  [
    ['TRABAJAR EN CONJUNTO', 'WORKING TOGETHER'],
    [
      [
        ['Asalto blindado', 'Armored assault'],
        [
          'Elige 2 M1A1 y 1 M2 y clic derecho en el objetivo. Luego elige un Apache y clic derecho en el M2: lo escolta y ataca lo que les dispara.',
          'Pick 2 M1A1 and 1 M2 and right-click the target. Then pick an Apache and right-click the M2: it escorts it and hits whatever fires at them.',
        ],
      ],
      [
        ['Abrir el cielo', 'Open the sky'],
        [
          'Antes de mandar helicópteros, un A-10 con las tareas SAM y RADAR.',
          'Before sending helicopters, an A-10 with the SAM and RADAR tasks.',
        ],
      ],
      [
        ['Cobertura aérea', 'Air cover'],
        [
          'Un F-14 con CAZAS y HELICÓPTEROS cubre todo el espacio aéreo; o CUBRIR a una unidad concreta.',
          'An F-14 with FIGHTERS and HELICOPTERS covers the whole airspace; or COVER a given unit.',
        ],
      ],
      [
        ['Defender la base', 'Defend the base'],
        [
          'Elige un M1A1 y un M2 y clic derecho en una esquina de la base; repite en las demás.',
          'Pick an M1A1 and an M2 and right-click a corner of the base; repeat for the others.',
        ],
      ],
      [
        ['Relevos', 'Relief'],
        [
          'Con AL TERMINAR · BASE vuelven solas a rearmarse; las que esperan, con ESPERAR, siguen allí para la próxima orden.',
          'With WHEN DONE · BASE they go back to rearm on their own; with WAIT they stay there for the next order.',
        ],
      ],
    ],
  ],
  [
    ['LA MISIÓN', 'THE MISSION'],
    [
      [
        ['MISIÓN · O', 'MISSION · O'],
        [
          'La ficha con los objetivos y su estado, y los ajustes de vuelo (arma, cámara, zoom, FLIR, NVG, luces). O abre esta vista en pausa con ella abierta.',
          'The briefing with the objectives and their state, and the flight settings (weapon, camera, zoom, FLIR, NVG, lights). O opens this view paused with it open.',
        ],
      ],
      [
        ['VOLVER A MI UNIDAD · Y · Esc', 'BACK TO MY UNIT · Y · Esc'],
        ['Vuelves a pilotar; la fuerza sigue con sus órdenes.', 'You fly again; the force keeps its orders.'],
      ],
    ],
  ],
];
function cmdHelpOpen() {
  const en = isEN() ? 1 : 0;
  cwHelp.querySelector('.cw-help-title').textContent = tr('AYUDA DE MANDO');
  cwHelp.querySelector('.cw-help-body').innerHTML = CMD_HELP.map(
    ([t, rows]) => `<h3>${t[en]}</h3><dl>${rows.map(([k, v]) => `<dt>${k[en]}</dt><dd>${v[en]}</dd>`).join('')}</dl>`,
  ).join('');
  cwHelp.querySelector('[data-help="close"]').textContent = tr('CERRAR');
  const tut = cwHelp.querySelector('[data-help="tut"]');
  tut.hidden = !!MISSION.cmdTrain; // (ya estás en él)
  tut.textContent = tr('TUTORIAL GUIADO PASO A PASO');
  cw.tutAsk = false;
  cwHelp.hidden = false;
  cwHelp.querySelector('.cw-help-body').scrollTop = 0;
  // en pausa mientras se lee
  cw.helpPause = !paused;
  paused = true;
  beep(900, 0.04, 'square', 0.03);
  drawCmdWin(true);
}
function cmdHelpClose() {
  cwHelp.hidden = true;
  if (cw.helpPause && !menuMode) paused = false;
  cw.helpPause = false;
  drawCmdWin(true);
}
cwHelp.addEventListener('click', e => {
  const b = e.target.closest('[data-help]');
  if (!b) return e.target === cwHelp && cmdHelpClose(); // tocar fuera la cierra
  if (b.dataset.help === 'close') return cmdHelpClose();
  // el tutorial: desde una misión, un segundo toque (se sale de ella)
  if (!cw.tutAsk && !MISSION.training) {
    cw.tutAsk = true;
    b.textContent = tr('SE SALE DE LA MISIÓN: TOCA OTRA VEZ');
    return beep(500, 0.06, 'triangle', 0.04);
  }
  startMission(`mando-${MISSION.scenario}`, 'apache');
});

// ---- empezar mandando ----
// desde el menú MODO MANDO (cmdStartNext: la marca que deja en sessionStorage) y en el entrenamiento de
// mando, la vista se abre al empezar; tras un relevo, no
const CMD_START_KEY = 'apache-a10:cmd-start';
const cmdStartNext = () => sessionStorage.setItem(CMD_START_KEY, '1');
{
  const start = sessionStorage.getItem(CMD_START_KEY);
  sessionStorage.removeItem(CMD_START_KEY);
  if (CMD && (start || MISSION.cmdTrain))
    addEventListener('load', () => setTimeout(() => !handedOver && openCmd(), 500));
}
