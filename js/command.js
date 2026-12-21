// APACHE · A-10 — Modo Mando: las cinco unidades a la vez, con órdenes desde un mapa
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MODO MANDO
// → requirements.md §8.6 Modo Mando
// Con el modo Mando (CMD, missions.js; se elige en la ficha de la misión) el Apache, el A-10, el F-14,
// el M1A1 y el M2 están en juego a la vez: tú llevas uno y la IA los demás, cada uno con su orden. Con T
// saltas a cualquiera donde esté y el que dejas sigue con su orden. Sustituye a la pareja y al apoyo.
// Cada unidad tiene su blindaje, sus misiles (o proyectiles) y, las aeronaves, su combustible; si le
// faltan, o la dañan mucho, vuelve sola a la base (ferry.js), se rearma y sigue con su orden. El enemigo
// también les dispara (squadThreats): derribadas o destruidas, vuelven a estar en la base al cabo de
// CMD_REPAIR s. Las órdenes se dan en el mapa de mando (tecla Y), que pausa el juego.
// Estados: you (la llevas tú) · base · out (en misión; takeoff: despegando) · rtb · down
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
// salida escalonada al empezar la misión (s)
const CMD_START = { m1a1: 2, m2: 3, apache: 4, a10: 6, f14: 10 };
const squad = CMD
  ? FLEET.map(type =>
      Object.assign(wingUnit(type), {
        state: type === AIRCRAFT ? 'you' : 'base',
        order: { k: 'libre' },
        armor: 100,
        msls: CMD_MSLS[type],
        time: CMD_TIME[type] ?? Infinity,
        wait: CMD_START[type],
        downT: 0,
        models: [],
        stationV: { x: 0, z: 0 },
        mark: makeWingMark('cmdMark-' + type),
      }),
    )
  : [];
const squadOf = type => squad.find(u => u.type === type);
const cmdUp = () => squad.filter(u => u.state === 'out');

// ---- órdenes ----
// k: libre · escolta (refs) · cubrir (refs) · atacar (site) · zona (x, z) · ir (x, z) · base
// refs: las unidades propias que escolta o cubre (la tuya incluida), por tipo
function cmdPreset(name) {
  const o =
    name === 'grupo'
      ? {
          // grupo de combate: el M2 escolta al M1A1, el Apache cubre a los dos blindados, el A-10 a los tres
          // y el F-14 da protección aérea sobre el M1A1
          m1a1: { k: 'libre' },
          m2: { k: 'escolta', refs: ['m1a1'] },
          apache: { k: 'cubrir', refs: ['m1a1', 'm2'] },
          a10: { k: 'cubrir', refs: ['m1a1', 'm2', 'apache'] },
          f14: { k: 'cubrir', refs: ['m1a1'] },
        }
      : Object.fromEntries(FLEET.map(a => [a, { k: 'libre' }]));
  for (const u of squad) cmdOrder(u, o[u.type]);
}
function cmdOrder(u, o) {
  u.order = { ...o };
  u.tgt = null;
  u.scanT = 0;
  u.hurtSaid = false;
}
// posición de una unidad propia (la tuya o la de la IA en misión), o null
function cmdPosOf(type) {
  if (type === AIRCRAFT) return S.dead ? null : { x: S.pos.x, z: S.pos.z, yaw: S.yaw };
  const u = squadOf(type);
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
    const s = d * (1 + 0.35 * cmdRank(u, t)) * (squad.some(o => o !== u && o.tgt === t) ? 1.6 : 1);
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
  if (o.k === 'atacar') {
    const list = siteUnits(o.site);
    if (!list.some(t => cmdCan(u, t))) {
      // destruido (o ya no le queda nada que pueda atacar): se queda defendiendo la zona
      const p = { x: o.x, z: o.z };
      cmdOrder(u, { k: 'zona', x: p.x, z: p.z });
      if (msgT <= 0) flashMsg(`${AC_SHORT[u.type]}: OBJETIVO CUMPLIDO · DEFIENDO LA ZONA`, CMD_COL, 2.5);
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
  } else if ((o.k === 'escolta' || o.k === 'cubrir') && (c = cmdCenter(o.refs.filter(r => r !== u.type)))) {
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
    flashMsg(`${AC_SHORT[u.type]}: ATACO ${tr(SINGULAR[u.tgt.kind] ?? u.tgt.kind).toUpperCase()}`, CMD_COL, 1.8, false);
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
function cmdLaunch(u) {
  cmdModel(u);
  u.pos = u.ground
    ? new THREE.Vector3(DEPOT.x + (u.type === 'm1a1' ? -9 : 9), 0, DEPOT.z - 6)
    : u.plane
      ? new THREE.Vector3(RW.x, RW.y + 1.1, RW.z + RW.len / 2 - 25)
      : new THREE.Vector3(BASE.x, BASE_Y + 1.5, BASE.z);
  Object.assign(u, { vel: new THREE.Vector3(), yaw: 0, roll: 0, speed: 0, run: 'run', mslCd: 3, tgt: null });
  Object.assign(u, { state: 'out', on: true, takeoff: !u.ground, armor: 100, msls: CMD_MSLS[u.type] });
  u.time = CMD_TIME[u.type] ?? Infinity;
  u.hurtSaid = false;
  u.scanT = 0;
}
function cmdReturn(u, why) {
  if (why && msgT <= 0)
    flashMsg(`${AC_SHORT[u.type]}: VUELVO A LA BASE${why === 'ORDEN' ? '' : ` · ${why}`}`, CMD_COL, 2.5);
  addFerry(
    u.type,
    { where: 'rtb', pos: u.pos.toArray(), yaw: u.yaw, speed: u.speed, vy: 0, phase: 'cruise' },
    { g: u.g, inner: u.inner, rotor: u.rotor, tail: u.tail },
  );
  fleet[u.type] = { where: 'rtb' };
  Object.assign(u, { state: 'rtb', on: false, tgt: null });
}
// derribada o destruida: explota y vuelve a estar en la base, reparada, al cabo de CMD_REPAIR s
function cmdDown(u) {
  explode(u.pos.clone(), u.ground ? 1.6 : 1.3, false);
  scene.remove(u.g);
  Object.assign(u, { state: 'down', on: false, tgt: null, downT: CMD_REPAIR, armor: 0 });
  flashMsg(`${AC_SHORT[u.type]} ${u.ground ? 'DESTRUIDO' : 'DERRIBADO'} · EN LA BASE EN ${CMD_REPAIR} s`, C.red, 3);
}

function cmdStep(dt) {
  if (!CMD) return;
  for (const u of squad) cmdUnitStep(u, dt);
  sqMissilesStep(dt);
  if (!missionDone) squadThreats(dt);
}
function cmdUnitStep(u, dt) {
  wingMissilesStep(u, dt); // los misiles que siguen en el aire
  u.on = u.state === 'out';
  if (u.state === 'you') return;
  if (u.state === 'down') {
    if ((u.downT -= dt) <= 0) {
      Object.assign(u, { state: 'base', wait: 0, armor: 100 });
      flashMsg(`${AC_SHORT[u.type]} REPARADO EN LA BASE`, CMD_COL, 2.5);
    }
    return;
  }
  if (u.state === 'rtb') {
    if (fleet[u.type].where === 'base') Object.assign(u, { state: 'base', wait: CMD_TURN, armor: 100 });
    return;
  }
  if (u.state === 'base') {
    if (missionDone || u.order.k === 'base' || (u.wait -= dt) > 0) return;
    // la pista, de uno en uno, y libre si estás en ella con tu avión
    if (u.plane && (squad.some(o => o.plane && o.state === 'out' && o.takeoff) || (PLANE && S.onGround && !S.dead)))
      return;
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
  const dx = b.x - a.x,
    dz = b.z - a.z,
    d = Math.hypot(dx, dz),
    by = b.y + hb;
  for (let s = 3; s < d - 3; s += 2) {
    const k = s / d,
      top = obstacleAt(a.x + dx * k, a.z + dz * k, 0)?.h ?? 0;
    if (top > ha + (by - ha) * k) return false;
  }
  return true;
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
    flashMsg(`${AC_SHORT[u.type]}: ME HAN DADO · BLINDAJE ${Math.round(u.armor)} %`, C.yel, 2.5);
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
    if (!prof) continue;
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
    if (u !== self && u.ground && u.state === 'out' && Math.hypot(u.pos.x - x, u.pos.z - z) < 3.4 + r) return true;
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
// en la flota (ferry.js), la que vas a tomar, si estaba en misión: la retomas donde esté
function cmdFleet(fl, st, to) {
  fl[AIRCRAFT] = { where: 'base' }; // la que dejas no vuelve a la base: sigue con su orden
  for (const s of st) if (s.state === 'out' && s.type !== AIRCRAFT) fl[s.type] = { where: 'base' };
  const s = st.find(s => s.type === to);
  if (s?.state === 'out')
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
}
// ¿se puede tomar? (no si está destruida)
const cmdCanTake = type => !CMD || squadOf(type)?.state !== 'down';
// tras recargar: cada unidad como estaba
function cmdRestore(st) {
  for (const s of st) {
    const u = squadOf(s.type);
    if (!u) continue;
    Object.assign(u, { order: s.order, wait: s.wait ?? 0, downT: s.downT ?? 0, armor: s.armor ?? 100 });
    u.msls = s.msls ?? CMD_MSLS[u.type];
    u.time = s.time ?? Infinity;
    if (u.type === AIRCRAFT) {
      u.state = 'you';
      continue;
    }
    u.state = s.state === 'you' ? 'out' : s.state;
    if (u.state === 'rtb' && fleet[u.type].where === 'base') u.state = 'base';
    if (u.state !== 'out') continue;
    cmdModel(u);
    u.pos = new THREE.Vector3(...s.pos);
    Object.assign(u, { vel: new THREE.Vector3(), yaw: s.yaw, roll: 0, speed: s.speed ?? 0, takeoff: false, on: true });
    if (u.ground) u.pos.y = 0;
    else if (u.plane)
      u.pos.y = Math.max(u.pos.y, groundHeightAt(u.pos.x, u.pos.z, 6) + 30); // en vuelo
    else u.pos.y = Math.max(u.pos.y, groundHeightAt(u.pos.x, u.pos.z, 6) + 9);
  }
}
// tu munición, en la fracción que le quedaba a la unidad que tomas
function cmdAmmo(frac) {
  for (const k of Object.keys(AMMO_MAX))
    if (k !== 'gun' && k !== 'flare') ammo[k] = Math.round(AMMO_MAX[k] * THREE.MathUtils.clamp(frac, 0, 1));
}

// ---- textos ----
const cmdRefsTxt = refs => refs.map(r => AC_SHORT[r]).join(' · ');
function cmdOrderTxt(u) {
  const o = u.order;
  switch (o.k) {
    case 'escolta':
      return `${tr('ESCOLTA A')} ${cmdRefsTxt(o.refs)}`;
    case 'cubrir':
      return `${tr('CUBRE A')} ${cmdRefsTxt(o.refs)}`;
    case 'atacar':
      return `${tr('ATACA')}: ${tr(GROUP_INFO[o.grp] ?? 'OBJETIVO').toUpperCase()}`;
    case 'zona':
      return tr(u.wp.air ? 'PATRULLA AÉREA' : 'DEFIENDE LA ZONA');
    case 'ir':
      return tr('MANTIENE POSICIÓN');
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
  if (u.state === 'base') return tr(u.order.k === 'base' ? 'EN LA BASE' : 'REARMANDO');
  if (u.takeoff) return tr('DESPEGANDO');
  return u.tgt ? `${tr('ATACANDO')} ${tr(SINGULAR[u.tgt.kind] ?? u.tgt.kind).toUpperCase()}` : tr('EN MISIÓN');
}
// para el menú de T (menus.js)
const cmdTag = type => {
  const u = squadOf(type);
  return u.state === 'out' ? cmdOrderTxt(u) : cmdStateTxt(u);
};

// ---- marcadores en pantalla ----
function updateCmdMarks() {
  for (const u of squad) placeWingMark(u.mark, u, AC_SHORT[u.type]);
}

// ================================================================ MAPA DE MANDO (tecla Y)
// → requirements.md §8.6 Modo Mando
// Pantalla completa con el juego en pausa: el mapa de la misión con las unidades propias (en azul; las
// elegidas, con aro blanco) y una línea a lo que hace cada una, y a un lado una ficha por unidad (estado,
// orden, blindaje, misiles y combustible) y los botones. Se eligen unidades tocando su ficha o su icono
// (o con 1–5); luego, tocar el mapa da la orden según lo que se toca: un enemigo, ATACAR; una unidad
// propia, ESCOLTAR (los aviones, CUBRIR); el terreno, DEFENDER LA ZONA. Los botones ESCOLTAR, CUBRIR,
// ZONA e IR fijan qué hace el siguiente toque; MANTENER, LIBRE y BASE se dan al momento; GRUPO DE COMBATE
// y TODOS LIBRES, a todas; TOMAR EL MANDO salta a la elegida (T).
const cmdWin = document.getElementById('cmdWin'),
  cwCanvas = cmdWin.querySelector('canvas'),
  cwUnits = cmdWin.querySelector('.cw-units'),
  cwHint = cmdWin.querySelector('.cw-hint');
let cmdOpen = false;
const cw = { sel: new Set(), tool: null, msg: '', hits: [] };
function openCmd() {
  if (!CMD || !MISSION || menuMode || mapOpen || cmdOpen || missionDone) return;
  cmdOpen = true;
  paused = true;
  keys.clear();
  vkeys.clear();
  Object.assign(analog, { thr: 0, turn: 0, side: 0, lift: 0 });
  document.body.classList.add('cmd-open');
  radioStop();
  cw.msg = '';
  drawCmdWin();
}
function closeCmd() {
  if (!cmdOpen) return;
  cmdOpen = false;
  document.body.classList.remove('cmd-open');
  if (!menuMode) paused = false;
  autoQ.warm = 2;
  autoQ.t = autoQ.frames = 0;
}
// teclas con el mapa de mando abierto
function cmdKey(code) {
  if (code === 'Escape' || code === 'KeyY') return closeCmd();
  const n = /^(Digit|Numpad)([1-5])$/.exec(code);
  if (n) cmdToggle(SWAP_ORDER[+n[2] - 1]);
}
function cmdToggle(type) {
  if (!type) return;
  if (cw.sel.has(type)) cw.sel.delete(type);
  else cw.sel.add(type);
  cw.msg = '';
  beep(1100, 0.03, 'square', 0.025);
  drawCmdWin();
}
const cmdSelected = () => [...cw.sel].map(squadOf);
// da una orden a las elegidas; o(u) devuelve la orden de cada una (null: esa no puede)
function cmdGive(o, label) {
  const sel = cmdSelected();
  if (!sel.length) {
    cw.msg = tr('ELIGE ANTES UNA UNIDAD');
    return drawCmdWin();
  }
  const ok = [],
    no = [];
  for (const u of sel) {
    const ou = o(u);
    if (ou) (cmdOrder(u, ou), ok.push(AC_SHORT[u.type]));
    else no.push(AC_SHORT[u.type]);
  }
  cw.msg = [ok.length && `${ok.join(', ')}: ${label}`, no.length && `${no.join(', ')}: ${tr('NO PUEDE')}`]
    .filter(Boolean)
    .join(' · ');
  cw.tool = null;
  beep(ok.length ? 700 : 300, 0.06, 'triangle', 0.04, ok.length ? 950 : 250);
  drawCmdWin();
}
// toque en el mapa: unidad propia, complejo enemigo o terreno
function cmdTap(x, y, wx, wz) {
  const near = (list, r) => {
    let best = null,
      bd = r;
    for (const h of list) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bd) ((bd = d), (best = h));
    }
    return best;
  };
  const scale = cwCanvas.width / 640,
    own = near(cw.hits, 16 * scale + 8);
  if (own && (!cw.sel.size || (cw.sel.has(own.type) && cw.sel.size === 1) || cw.tool === 'sel'))
    return cmdToggle(own.type);
  if (own) {
    const cover = cw.tool === 'cubrir' || (!cw.tool && ['a10', 'f14'].some(a => cw.sel.has(a)));
    const k = cw.tool === 'escolta' ? 'escolta' : cover ? 'cubrir' : 'escolta';
    return cmdGive(
      u => (u.type === own.type ? null : { k: u.plane && k === 'escolta' ? 'cubrir' : k, refs: [own.type] }),
      `${tr(k === 'cubrir' ? 'CUBRIR A' : 'ESCOLTAR A')} ${AC_SHORT[own.type]}`,
    );
  }
  const site = cw.tool === 'ir' || cw.tool === 'zona' ? null : near(mapHits, 26 * scale + 14);
  if (site) {
    const grp = targets.find(t => t.site === site.site)?.grp,
      c = siteCenterOf(site.site);
    return cmdGive(
      u =>
        siteUnits(site.site).some(t => cmdCan(u, t)) ? { k: 'atacar', site: site.site, grp, x: c.x, z: c.z } : null,
      `${tr('ATACAR')} ${tr(GROUP_INFO[grp] ?? 'OBJETIVO').toUpperCase()}`,
    );
  }
  if (!cw.sel.size) {
    cw.msg = tr('ELIGE ANTES UNA UNIDAD');
    return drawCmdWin();
  }
  if (cw.tool === 'ir') return cmdGive(() => ({ k: 'ir', x: wx, z: wz }), tr('IR AHÍ Y MANTENER'));
  cmdGive(() => ({ k: 'zona', x: wx, z: wz }), tr('DEFENDER LA ZONA'));
}
// dónde está en el mapa cada una (la tuya, la que vuelve a la base y las que están en misión)
function cmdWhere(u) {
  if (u.state === 'you') return S.dead ? null : S.pos;
  if (u.state === 'out') return u.pos;
  if (u.state === 'rtb') return ferries.find(f => f.type === u.type)?.pos ?? null;
  return null;
}
function drawCmdWin() {
  if (!cmdOpen) return;
  const r = cwCanvas.getBoundingClientRect(),
    sz = Math.round(Math.min(r.width, r.height) * Math.min(devicePixelRatio, 1.5));
  if (sz > 0 && cwCanvas.width !== sz) cwCanvas.width = cwCanvas.height = sz;
  drawMissionMap(cwCanvas, MISSION, AIRCRAFT, true);
  const g = cwCanvas.getContext('2d'),
    k = cwCanvas.width / (2 * HALF),
    px = x => (x + HALF) * k,
    pz = z => (z + HALF) * k;
  cw.hits = [];
  // órdenes: línea discontinua a su blanco, su zona (con su radio) o lo que escolta
  for (const u of squad) {
    const p = cmdWhere(u);
    if (!p || u.state === 'rtb') continue;
    const o = u.order;
    let to = null;
    if (o.k === 'atacar' || o.k === 'zona' || o.k === 'ir') to = { x: o.x, z: o.z };
    else if (o.k === 'escolta' || o.k === 'cubrir') to = cmdCenter(o.refs.filter(r => r !== u.type));
    if (!to) continue;
    g.setLineDash([6, 5]);
    g.strokeStyle = o.k === 'atacar' ? 'rgba(255,110,90,.85)' : 'rgba(127,216,255,.75)';
    g.lineWidth = cw.sel.has(u.type) ? 2.5 : 1.5;
    g.beginPath();
    g.moveTo(px(p.x), pz(p.z));
    g.lineTo(px(to.x), pz(to.z));
    g.stroke();
    if (o.k === 'zona') {
      g.beginPath();
      g.arc(px(to.x), pz(to.z), Math.min(CMD_R[u.type], 900) * k, 0, 7);
      g.stroke();
    }
    g.setLineDash([]);
  }
  // las unidades: círculo azul con su nombre (la tuya, amarilla); las elegidas, con aro blanco
  g.font = `bold ${Math.round(11 * Math.max(1, cwCanvas.width / 700))}px ui-monospace, monospace`;
  g.textAlign = 'center';
  for (const u of squad) {
    const p = cmdWhere(u);
    if (!p) continue;
    const x = px(p.x),
      y = pz(p.z),
      R = 7 * Math.max(1, cwCanvas.width / 700);
    cw.hits.push({ type: u.type, x, y });
    if (cw.sel.has(u.type)) {
      g.beginPath();
      g.arc(x, y, R + 6, 0, 7);
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.stroke();
    }
    g.beginPath();
    g.arc(x, y, R, 0, 7);
    g.fillStyle = u.state === 'you' ? '#ffd76a' : u.state === 'rtb' ? 'rgba(127,216,255,.45)' : CMD_COL;
    g.fill();
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.stroke();
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(0,0,0,.85)';
    g.strokeText(AC_SHORT[u.type], x, y - R - 5);
    g.fillStyle = u.state === 'you' ? '#ffd76a' : CMD_COL;
    g.fillText(AC_SHORT[u.type], x, y - R - 5);
  }
  // fichas
  cwUnits.innerHTML = SWAP_ORDER.map((a, i) => {
    const u = squadOf(a),
      you = u.state === 'you',
      armor = Math.max(0, Math.round(you ? S.armor : u.armor)),
      msl = you ? Math.round(CMD_MSLS[a] * ammoFrac()) : u.msls,
      fuel = you ? S.fuel : u.time === Infinity ? null : u.time / CMD_TIME[a];
    return `<div class="cw-card${cw.sel.has(a) ? ' sel' : ''}${you ? ' you' : ''} st-${u.state}" data-t="${a}">
      <div><b>${i + 1} · ${AC_SHORT[a]}</b> <span>${cmdStateTxt(u)}</span></div>
      <div class="cw-ord">${cmdOrderTxt(u)}${you ? ` <span>(${tr('al dejarlo')})</span>` : ''}</div>
      <div class="cw-bars"><i style="--v:${armor}%" class="${armor < 40 ? 'low' : ''}"></i>
      <span>MSL ${msl}${fuel != null ? ` · ${tr('COMB.')} ${Math.round(Math.max(0, fuel) * 100)} %` : ''}</span></div>
    </div>`;
  }).join('');
  cwHint.textContent =
    cw.msg ||
    (!cw.sel.size
      ? tr('ELIGE UNIDADES: TOCA SU FICHA O SU ICONO (1–5)')
      : cw.tool
        ? tr(
            {
              escolta: 'TOCA UNA UNIDAD PROPIA PARA ESCOLTARLA',
              cubrir: 'TOCA UNA UNIDAD PROPIA PARA CUBRIRLA',
              zona: 'TOCA EL MAPA: ZONA A DEFENDER',
              ir: 'TOCA EL MAPA: ADÓNDE IR',
            }[cw.tool],
          )
        : tr('TOCA UN ENEMIGO (ATACAR), UNA UNIDAD PROPIA (ESCOLTAR) O EL TERRENO (DEFENDER)'));
  cmdWin.querySelector('.mw-title').textContent = tr('MANDO');
  for (const b of cmdWin.querySelectorAll('[data-cw]')) {
    const id = b.dataset.cw;
    b.textContent = tr((b.dataset.es ??= b.textContent));
    b.classList.toggle('on', cw.tool === id);
    if (id === 'take')
      b.disabled =
        cw.sel.size !== 1 || !canSwap() || [...cw.sel].some(a => a === AIRCRAFT || squadOf(a).state === 'down');
  }
}
cwUnits.addEventListener('click', e => {
  const c = e.target.closest('[data-t]');
  if (c) cmdToggle(c.dataset.t);
});
cwCanvas.addEventListener('pointerdown', e => {
  const r = cwCanvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * cwCanvas.width) / r.width,
    y = ((e.clientY - r.top) * cwCanvas.height) / r.height,
    k = cwCanvas.width / (2 * HALF);
  cmdTap(x, y, x / k - HALF, y / k - HALF);
});
for (const b of cmdWin.querySelectorAll('[data-cw]'))
  b.addEventListener('click', () => {
    const id = b.dataset.cw;
    if (id === 'close') return closeCmd();
    if (['escolta', 'cubrir', 'zona', 'ir'].includes(id)) {
      cw.tool = cw.tool === id ? null : id;
      cw.msg = '';
      return drawCmdWin();
    }
    if (id === 'mantener')
      return cmdGive(u => {
        const p = cmdWhere(u) ?? (u.ground ? DEPOT : BASE);
        return { k: 'ir', x: p.x, z: p.z };
      }, tr('MANTENER POSICIÓN'));
    if (id === 'libre') return cmdGive(() => ({ k: 'libre' }), tr('LIBRE'));
    if (id === 'base') return cmdGive(() => ({ k: 'base' }), tr('A LA BASE'));
    if (id === 'grupo' || id === 'libres') {
      cmdPreset(id);
      cw.msg = tr(id === 'grupo' ? 'GRUPO DE COMBATE' : 'TODOS LIBRES');
      beep(700, 0.06, 'triangle', 0.04, 950);
      return drawCmdWin();
    }
    if (id === 'take') {
      const a = [...cw.sel][0];
      closeCmd();
      swapAircraft(a);
    }
  });
addEventListener('resize', drawCmdWin);
// mientras está abierto, se redibuja de vez en cuando (las cuentas atrás)
setInterval(() => cmdOpen && drawCmdWin(), 1000);
// al empezar la misión (no en un relevo, que trae las órdenes), el grupo de combate
if (CMD) cmdPreset('grupo');
