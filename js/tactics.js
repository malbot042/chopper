// APACHE · A-10 — Tácticas enemigas: unidades que se avisan y se apoyan
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ TÁCTICAS ENEMIGAS
// → requirements.md §7.4 Coordinación y tácticas
//  1 · Red de alerta: la unidad que te ve (o que ve caer a una compañera) avisa por radio a las que
//      tiene a menos de D().alert m. Alertadas (ALERT_T s), saben dónde estás: giran hacia ti, los SAM
//      fijan antes, los helicópteros vienen a buscarte, los convoyes se dispersan, la infantería y
//      los tanques buscan cobertura.
//  2 · El radar (secondary.js) te ve a RADAR_SEE m y avisa a las defensas antiaéreas a RADAR_NET m; con
//      él en pie los SAM alcanzan más y les afecta la mitad el vuelo bajo (enemies.js).
//  3 · Convoyes: llevan un antiaéreo de escolta (missions.js) y, alertados, aceleran y se separan.
//  4 · Refuerzos: si caen LOSS_N unidades (dos en difícil) en LOSS_T s a menos de LOSS_R m, piden ayuda a
//      esa zona: D().wave helicópteros o, una petición sí y otra no (en normal y difícil), una columna de
//      tanques con un camión de infantería (como mucho D().calls veces por misión y una cada
//      CALL_CD × D().rate s).
//  5 · Disparar y moverse: tras lanzar, la lanzadera SAM cambia de sitio (enemies.js); los antiaéreos
//      esperan en silencio, con el radar apagado, hasta tenerte cerca (enemies.js).
//  6 · Tanques: alertados, se ponen a cubierto tras un edificio o un árbol; al fijarlos con un misil
//      guiado lanzan humo (D().smoke), que puede hacer que el misil pierda el blanco (weapons.js).
//  7 · Infantería: alertada, corre a cubrirse tras algo cercano o se dispersa.
//  8 · Helicópteros en pareja: con dos o más atacándote, uno te busca de frente y otro por detrás.
//  9 · Apoyo mutuo: la unidad a la que dañas pide apoyo; las de otras zonas a menos de D().support m
//      (tanques, antiaéreos e infantería, por cupo) acuden a defenderla y se quedan allí, y los
//      helicópteros a menos del doble salen a buscarte.
const ALERT_T = 25,
  RADAR_SEE = 900,
  RADAR_NET = 1500,
  LOSS_N = 3,
  LOSS_T = 90,
  LOSS_R = 350,
  CALL_CD = 100,
  SUP_CD = 12,
  SMOKE_T = 7,
  SMOKE_CD = 20;
const ARMED = new Set(['sam', 'antiaéreo', 'tanque', 'soldado', 'helicóptero', 'camión']);
const AIR_DEF = new Set(['sam', 'antiaéreo']);
const intel = { clock: 0, losses: [], calls: 0, callCd: 0, msgCd: 0, sup: {}, supMsg: 0 };

// alerta a una unidad: sabe que estás en p (por defecto, donde estás ahora)
function alertUnit(u, p = S.pos) {
  if (!u.alive || !ARMED.has(u.kind) || u.fighter) return false;
  const was = u.alert > 0;
  u.alert = Math.max(u.alert ?? 0, ALERT_T);
  (u.alertPos ??= new THREE.Vector3()).copy(p);
  return !was;
}
// aviso por radio desde el punto from a las unidades (filtradas por kinds) a menos de r m
function alertNear(from, r, kinds = null) {
  let woke = 0;
  for (const u of targets)
    if (
      u.alive &&
      (!kinds || kinds.has(u.kind)) &&
      Math.hypot(u.group.position.x - from.x, u.group.position.z - from.z) < r &&
      alertUnit(u)
    )
      woke++;
  if (woke >= 2 && intel.msgCd <= 0 && !S.dead) {
    intel.msgCd = 40;
    flashMsg('TE HAN DETECTADO · EL ENEMIGO ESTÁ ALERTA', C.yel, 2.5);
  }
}
// la unidad t te ve ahora: se alerta y, cada 3 s como mucho, avisa a las de alrededor
function spotted(t) {
  alertUnit(t);
  if ((t.callT ?? 0) > 0) return;
  t.callT = 3;
  alertNear(t.group.position, D().alert);
}

// unidad enemiga destruida (targets.js): las cercanas se alertan y, si caen muchas juntas, piden refuerzos
function enemyLost(t) {
  if (!ARMED.has(t.kind) || t.fighter || S.dead) return;
  const p = t.group.position;
  alertNear(p, D().alert);
  intel.losses.push({ x: p.x, z: p.z, t: intel.clock });
  intel.losses = intel.losses.filter(l => intel.clock - l.t < LOSS_T);
  const near = intel.losses.filter(l => Math.hypot(l.x - p.x, l.z - p.z) < LOSS_R);
  if (near.length >= (settings.diff === 2 ? LOSS_N - 1 : LOSS_N)) callReinforcements(p.x, p.z);
}
function callReinforcements(x, z) {
  if (!MISSION || MISSION.free || missionDone || F14) return;
  if (intel.calls >= D().calls || intel.callCd > 0) return;
  intel.calls++;
  intel.callCd = CALL_CD * D().rate;
  intel.losses = [];
  const site = nextSite++;
  // una petición sí y otra no, en normal y difícil: columna de tierra
  if (intel.calls % 2 === 0 && settings.diff > 0) return groundColumn(x, z, site);
  const n = D().wave,
    from = northOf(x, z, 900);
  for (let i = 0; i < n; i++)
    for (const h of spawnSpec({
      make: 'heli',
      x: from.x + i * 40,
      z: from.z,
      rot: 0,
      grp: 'reinf',
      site,
      home: { x, z },
    }))
      alertUnit(h, _tp.set(x, 0, z));
  flashMsg(`EL ENEMIGO PIDE REFUERZOS · ${n > 1 ? 'HELICÓPTEROS' : 'HELICÓPTERO'} EN CAMINO`, C.red, 3.5);
}
// columna de refuerzo: settings.diff tanques y un camión con infantería salen 500 m al norte de (x, z)
// y se plantan allí (events.js)
function groundColumn(x, z, site) {
  const from = landFrom(x, z, 500);
  for (let i = 0; i < settings.diff; i++) {
    const dx = (i - (settings.diff - 1) / 2) * 24;
    spawnSpec({ make: 'tank', x: from.x + dx, z: from.z, rot: 0, goal: { x: x + dx, z: z - 20 }, grp: 'reinf', site });
  }
  spawnSpec({
    make: 'truck',
    x: from.x,
    z: from.z - 25,
    rot: 0,
    goal: { x: x + rv(10), z: z - 35 },
    unload: true,
    grp: 'reinf',
    site,
  });
  flashMsg('EL ENEMIGO PIDE REFUERZOS · BLINDADOS EN CAMINO', C.red, 3.5);
}

// ---- apoyo mutuo ----
// unidad dañada que sigue en pie (damage, targets.js): se alerta, avisa y pide apoyo
function underAttack(t) {
  if (!ARMED.has(t.kind) || t.fighter || S.dead || trainPassive()) return;
  spotted(t);
  requestSupport(t);
}
// las unidades de otras zonas a menos de D().support m (la infantería, a menos de SUP_FOOT m) acuden a
// defender la de t, por cupo y empezando por las más cercanas (como mucho una petición por zona cada
// SUP_CD s); los helicópteros a menos del doble salen a buscarte
const SUP_SPEED = { tanque: 8, antiaéreo: 8, soldado: 3.5 },
  SUP_FOOT = 300;
function requestSupport(t) {
  const R = D().support;
  if (!R || !MISSION || MISSION.free || missionDone) return;
  const key = t.site ?? -1;
  if (intel.clock - (intel.sup[key] ?? -1e9) < SUP_CD) return;
  intel.sup[key] = intel.clock;
  const p = t.group.position,
    quota = { tanque: settings.diff, antiaéreo: 1, soldado: 2 + settings.diff * 2 },
    d = u => Math.hypot(u.group.position.x - p.x, u.group.position.z - p.z);
  let sent = 0;
  for (const u of targets) if (u.alive && u.kind === 'helicóptero' && !u.fighter && d(u) < R * 2) alertUnit(u);
  const cand = targets
    .filter(
      u =>
        u.alive &&
        u !== t &&
        u.site !== t.site &&
        quota[u.kind] !== undefined &&
        !u.sup &&
        !u.speed &&
        !u.mover &&
        !u.convoy &&
        d(u) > 40 &&
        d(u) < (u.kind === 'soldado' ? Math.min(R, SUP_FOOT) : R),
    )
    .sort((a, b) => d(a) - d(b));
  for (const u of cand) {
    if (!(quota[u.kind] > 0)) continue;
    const spot = freeSpot(p.x, p.z, 12, 40, p, 60);
    if (!spot) continue;
    quota[u.kind]--;
    u.sup = spot;
    alertUnit(u);
    sent++;
  }
  if (sent && intel.supMsg <= 0) {
    intel.supMsg = 45;
    flashMsg('EL ENEMIGO ENVÍA APOYO A LA ZONA', C.yel, 2.5);
  }
}
// unidad que acude en apoyo: va hacia t.sup y, al llegar, se queda a defender esa zona. true mientras va
function supportMove(t, dt) {
  if (!t.sup) return false;
  t.dest = t.sup;
  if (driveTo(t, SUP_SPEED[t.kind] ?? 5, dt, t.kind === 'soldado' ? 6 : 1)) {
    t.home.x = t.sup.x;
    t.home.z = t.sup.z;
    t.sup = t.dest = t.cover = null;
    return false;
  }
  if (t.legs) {
    t.walk += dt * 14;
    t.legs[0].rotation.x = Math.sin(t.walk) * 0.7;
    t.legs[1].rotation.x = -Math.sin(t.walk) * 0.7;
  }
  return true;
}
const _tp = new THREE.Vector3();

// ---- coberturas ----
// punto a cubierto de p (la amenaza) junto al obstáculo más cercano a (x, z) a menos de r m, de al
// menos minH de alto; null si no hay ninguno
function coverPoint(x, z, r, minH, p, gap) {
  let best = null,
    bd = r;
  for (const o of obstacles) {
    if (o.h < minH || o.h > 30) continue;
    const d = Math.hypot(o.x - x, o.z - z);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  if (!best) return null;
  const ax = best.x - p.x,
    az = best.z - p.z,
    ad = Math.hypot(ax, az) || 1,
    k = Math.max(best.hw, best.hd) + gap,
    cx = best.x + (ax / ad) * k,
    cz = best.z + (az / ad) * k;
  return groundOk(cx, cz, gap * 0.6) ? { x: cx, z: cz } : null;
}
// suelo libre para un vehículo o un soldado: sin agua, sin obstáculo y fuera de la base
const groundOk = (x, z, m) =>
  !inWater(x, z, m) && !obstacleAt(x, z, m) && z < ENEMY_MAX_Z && Math.abs(x) < HALF - 60 && Math.abs(z) < HALF - 60;
// punto libre a entre d0 y d1 m de (x, z), lejos de p si se da, a menos de maxHome m de home
function freeSpot(x, z, d0, d1, home, maxHome, p = null) {
  for (let i = 0; i < 12; i++) {
    let a = Math.random() * Math.PI * 2;
    if (p) a = Math.atan2(x - p.x, z - p.z) + (Math.random() - 0.5) * 2; // alejándose de la amenaza
    const d = d0 + Math.random() * (d1 - d0),
      nx = x + Math.sin(a) * d,
      nz = z + Math.cos(a) * d;
    if (Math.hypot(nx - home.x, nz - home.z) < maxHome && groundOk(nx, nz, 3)) return { x: nx, z: nz };
  }
  return null;
}
// avanza la unidad hacia t.dest a la velocidad v; true al llegar
function driveTo(t, v, dt, turn = 1.5) {
  const gp = t.group.position,
    dx = t.dest.x - gp.x,
    dz = t.dest.z - gp.z,
    d = Math.hypot(dx, dz);
  if (d < 1) return true;
  const s = Math.min(d, v * dt);
  gp.x += (dx / d) * s;
  gp.z += (dz / d) * s;
  t.group.rotation.y = angleTo(t.group.rotation.y, Math.atan2(-dx, -dz), turn * dt);
  return false;
}

// ---- tanques ----
// humo de los lanzafumígenos al verse fijado por un misil guiado (launch, weapons.js)
function tankSmoke(t) {
  if (!t?.alive || t.kind !== 'tanque' || (t.smokeCd ?? 0) > 0 || trainPassive()) return;
  t.smokeCd = SMOKE_CD;
  if (Math.random() > D().smoke) return;
  t.smokeT = SMOKE_T;
  alertUnit(t);
  const gp = t.group.position;
  for (let i = 0; i < 24; i++)
    emit(
      smoke,
      _tp.set(gp.x + rv(3), 1.5, gp.z + rv(3)),
      _v.set(rv(8), 2 + Math.random() * 2, rv(8)),
      7,
      3,
      9,
      0.85,
      [0.88, 0.88, 0.85],
    );
  noise(0.3, 0.12, 500, 200);
}
function tankStep(t, dt, dist) {
  if (t.mover) return; // refuerzos en marcha (events.js)
  const gp = t.group.position;
  if (t.smokeT > 0) {
    t.smokeT -= dt;
    if (Math.random() < 12 * dt)
      emit(
        smoke,
        _tp.set(gp.x + rv(5), 1 + Math.random() * 2, gp.z + rv(5)),
        _v.set(rv(1), 0.6, rv(1)),
        6,
        5,
        9,
        0.8,
        [0.86, 0.86, 0.83],
      );
  }
  if (supportMove(t, dt)) return; // acudiendo en apoyo de otra zona
  // alertado y fuera del alcance de su cañón: busca dónde cubrirse de ti (cada 4 s)
  if (t.alert > 0 && dist > TANK_GUN_R) {
    if ((t.planT = (t.planT ?? 0) - dt) <= 0) {
      t.planT = 4;
      const c = coverPoint(gp.x, gp.z, 60, 2.5, t.alertPos, 5);
      t.dest = c && Math.hypot(c.x - t.home.x, c.z - t.home.z) < 70 ? c : null;
    }
  }
  if (t.dest && driveTo(t, 4, dt, 0.8)) t.dest = null;
}

// ---- infantería ----
// alertada: corre a cubrirse (o se dispersa): 'run' mientras corre, 'hold' ya a cubierto, false sin alerta
function soldierCover(t, dt) {
  if (!(t.alert > 0)) {
    t.cover = null;
    return false;
  }
  const gp = t.group.position;
  if (!t.cover)
    t.cover = coverPoint(gp.x, gp.z, 25, 1.5, t.alertPos, 1.6) ??
      freeSpot(gp.x, gp.z, 8, 15, t.home, 40, t.alertPos) ?? { x: gp.x, z: gp.z };
  t.dest = t.cover;
  if (driveTo(t, 3.5, dt, 6)) return 'hold';
  t.walk += dt * 14;
  t.legs[0].rotation.x = Math.sin(t.walk) * 0.7;
  t.legs[1].rotation.x = -Math.sin(t.walk) * 0.7;
  return 'run';
}

// ---- helicópteros en pareja ----
// punto al que va un helicóptero que te ataca con otros: uno por delante de tu rumbo, otro por detrás
function heliSlot(t) {
  if (!t.role) return null;
  const a =
    S.yaw + (t.role === 'back' ? Math.PI : 0) + Math.sin(intel.clock * 0.4 + (t.phase ??= Math.random() * 6)) * 0.7;
  return { x: S.pos.x - Math.sin(a) * 110, z: S.pos.z - Math.cos(a) * 110 };
}

// ---- paso ----
function tacticsStep(dt) {
  intel.clock += dt;
  intel.callCd -= dt;
  intel.msgCd -= dt;
  intel.supMsg -= dt;
  const heliOn = [];
  for (const c of Object.values(convoys)) c.hot = false;
  for (const t of targets) {
    if (!t.alive) continue;
    if (t.alert > 0) t.alert -= dt;
    if (t.callT > 0) t.callT -= dt;
    if (t.smokeCd > 0) t.smokeCd -= dt;
    if (t.alert > 0 && t.convoy) t.convoy.hot = true;
    if (t.kind === 'helicóptero' && t.engaged) heliOn.push(t);
    // radar: te ve de lejos (menos volando bajo, nunca a 5 m o menos ni tras un obstáculo) y avisa
    // a todas las defensas antiaéreas de su red
    if (t.kind === 'radar' && !S.dead && (t.scanT = (t.scanT ?? 0) - dt) <= 0) {
      t.scanT = 1;
      const gp = t.group.position,
        d = Math.hypot(S.pos.x - gp.x, S.pos.z - gp.z, S.pos.y);
      if (playerAgl() > 5 && d < RADAR_SEE * sightR() * (1 - 0.5 * lowK()) && lineOfSight(gp, 10))
        alertNear(gp, RADAR_NET, AIR_DEF);
    }
  }
  // dos o más helicópteros atacándote: el más cercano de frente, el siguiente por detrás…
  heliOn.sort((a, b) => a.group.position.distanceTo(S.pos) - b.group.position.distanceTo(S.pos));
  heliOn.forEach((h, i) => (h.role = heliOn.length > 1 ? (i % 2 ? 'back' : 'front') : null));
  for (const t of targets) if (t.kind === 'helicóptero' && !t.engaged) t.role = null;
  commanderStep(dt);
}

// ================================================================ MANDO ENEMIGO
// → requirements.md §7.6 Mando enemigo
// Por encima de cada unidad, un mando que mira el frente entero cada CMDR_T s (no en el vuelo libre ni el
// entrenamiento): cada complejo (site) es una zona, con su fuerza (sus unidades de tierra en pie, por
// peso) y su amenaza (las fuerzas propias cerca: tú, las tropas, la pareja, el apoyo y las del modo
// Mando, por peso, más sus bajas recientes). Con eso:
//  · Refuerza la zona con más presión (amenaza / fuerza) con reservas de zonas tranquilas.
//  · Contraataca: si las tropas propias avanzan, manda una columna de tanques a cortarles el paso.
//  · Se repliega: la unidad muy dañada y sola, o la de una zona casi perdida, vuelve a otra zona fuerte.
//  · Defensa por capas: si una zona se queda sin antiaéreos ni SAM, un helicóptero pasa a cubrirla.
// Todos los movimientos usan el de apoyo mutuo (t.sup, supportMove): al llegar, se quedan a defender allí.
const CMDR_T = 3,
  ZONE_R = 500, // m alrededor del centro de una zona en que cuenta la amenaza
  RES_R = 1500, // m a los que acude una reserva
  ZONE_W = { tanque: 3, antiaéreo: 2, sam: 2, camión: 1, soldado: 0.5 },
  RESERVE = new Set(['tanque', 'antiaéreo', 'soldado']);
Object.assign(intel, { cmdrT: 1, zone0: {}, ad0: {}, zoneCd: {}, gap: {}, caCd: 60, ca: 0, cmdrMsg: 0 });
// las fuerzas propias que ve el mando enemigo: posición y peso
function friendlyForces() {
  const f = [];
  if (!S.dead && !atBase) f.push({ x: S.pos.x, z: S.pos.z, w: 3 });
  for (const u of allies.units) if (u.alive) f.push({ x: u.pos.x, z: u.pos.z, w: u.type === 'tank' ? 3 : 0.6 });
  for (const u of [wing, ...supports, ...(CMD ? squad : [])])
    if (u?.on && u.pos) f.push({ x: u.pos.x, z: u.pos.z, w: u.ground ? 3 : 2 });
  return f;
}
// las zonas: por complejo, su centro (el de las casas de sus unidades), su fuerza y sus unidades
function enemyZones() {
  const zones = new Map();
  for (const t of targets) {
    if (!t.alive || t.air || t.fighter || t.site == null || !(t.kind in ZONE_W)) continue;
    let z = zones.get(t.site);
    if (!z) zones.set(t.site, (z = { site: t.site, x: 0, z: 0, n: 0, str: 0, ad: 0, units: [] }));
    const h = t.home ?? t.group.position;
    z.x += h.x;
    z.z += h.z;
    z.n++;
    z.str += ZONE_W[t.kind];
    if (AIR_DEF.has(t.kind)) z.ad++;
    z.units.push(t);
  }
  for (const z of zones.values()) {
    z.x /= z.n;
    z.z /= z.n;
    z.str0 = intel.zone0[z.site] = Math.max(intel.zone0[z.site] ?? 0, z.str);
    intel.ad0[z.site] = Math.max(intel.ad0[z.site] ?? 0, z.ad);
  }
  return [...zones.values()];
}
const cmdrSay = (txt, col = C.yel) => {
  if (intel.cmdrMsg > 0 || S.dead) return;
  intel.cmdrMsg = 30;
  flashMsg(txt, col, 2.8);
};
// libre para otra misión: en pie, sin alerta, sin ir a ningún sitio y fuera de los convoyes
const idle = u =>
  u.alive && RESERVE.has(u.kind) && !u.sup && !u.mover && !u.speed && !u.convoy && !u.retreat && !(u.alert > 0);
function commanderStep(dt) {
  intel.caCd -= dt;
  intel.cmdrMsg -= dt;
  if (!MISSION || MISSION.free || missionDone || trainPassive() || (intel.cmdrT -= dt) > 0) return;
  intel.cmdrT = CMDR_T;
  const zones = enemyZones(),
    own = friendlyForces(),
    dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (const z of zones) {
    z.threat =
      own.filter(f => dist(f, z) < ZONE_R).reduce((a, f) => a + f.w, 0) +
      intel.losses.filter(l => intel.clock - l.t < 30 && dist(l, z) < ZONE_R).length;
    z.press = z.threat / Math.max(1, z.str);
  }
  const calm = zones.filter(z => !z.threat);
  // 1 · reservas a la zona con más presión
  const hot = zones
    .filter(z => z.press >= 0.8 && z.str > 0 && intel.clock - (intel.zoneCd[z.site] ?? -1e9) > 30 * D().rate)
    .sort((a, b) => b.press - a.press)[0];
  if (hot) {
    const quota = { tanque: settings.diff, antiaéreo: settings.diff ? 1 : 0, soldado: 2 + settings.diff * 2 };
    const cand = calm
      .flatMap(z => z.units)
      .filter(u => idle(u) && dist(u.group.position, hot) < RES_R)
      .sort((a, b) => dist(a.group.position, hot) - dist(b.group.position, hot));
    let sent = 0;
    for (const u of cand) {
      if (!(quota[u.kind] > 0)) continue;
      const spot = freeSpot(hot.x, hot.z, 15, 50, hot, 70);
      if (!spot) continue;
      quota[u.kind]--;
      u.sup = spot;
      sent++;
    }
    if (sent) {
      intel.zoneCd[hot.site] = intel.clock;
      cmdrSay('EL ENEMIGO REFUERZA LA ZONA ATACADA');
    }
  }
  // 2 · contraataque contra el avance de las tropas: una columna de tanques a cortarles el paso, 220 m por
  // delante (al norte) y a un lado, a cubierto si puede
  const tc = troopsCenter();
  if (tc && allies.adv && intel.caCd <= 0 && intel.ca < settings.diff + 1) {
    const tanks = calm
      .flatMap(z => z.units)
      .filter(u => idle(u) && u.kind === 'tanque' && dist(u.group.position, tc) < RES_R + 300)
      .sort((a, b) => dist(a.group.position, tc) - dist(b.group.position, tc))
      .slice(0, settings.diff + 1);
    if (tanks.length >= (settings.diff ? 2 : 1)) {
      const side = Math.random() < 0.5 ? -1 : 1,
        px = tc.x + side * 120,
        pz = tc.z - 220,
        at = coverPoint(px, pz, 60, 2.5, tc, 5) ?? freeSpot(px, pz, 0, 40, { x: px, z: pz }, 80);
      if (at) {
        tanks.forEach((u, i) => (u.sup = { x: at.x + (i - (tanks.length - 1) / 2) * 14, z: at.z + rv(4) }));
        intel.ca++;
        intel.caCd = 150 * D().rate;
        intel.cmdrMsg = 0;
        cmdrSay('EL ENEMIGO CONTRAATACA · BLINDADOS HACIA LAS TROPAS', C.red);
      }
    }
  }
  // 3 · repliegue: la unidad muy dañada y sola, o las de una zona casi perdida, a la zona tranquila más
  // fuerte a menos de RES_R m
  let back = 0;
  for (const z of zones) {
    const lost = z.threat > 0 && z.str < 0.25 * z.str0;
    for (const u of z.units) {
      if (!RESERVE.has(u.kind) || u.sup || u.retreat || u.mover) continue;
      const hurt =
        u.hp < 0.35 * u.maxHp && !z.units.some(o => o !== u && dist(o.group.position, u.group.position) < 100);
      if (!lost && !hurt) continue;
      const to = calm
        .filter(o => o !== z && o.str >= 3 && dist(o, u.group.position) < RES_R)
        .sort((a, b) => b.str - a.str)[0];
      const spot = to && freeSpot(to.x, to.z, 15, 50, to, 70);
      if (!spot) continue;
      u.sup = spot;
      u.retreat = true;
      back++;
    }
  }
  if (back) cmdrSay('EL ENEMIGO SE REPLIEGA');
  // 4 · defensa por capas: zona que tenía antiaéreos o SAM y se ha quedado sin ellos → un helicóptero la
  // cubre (patrulla sobre ella)
  for (const z of zones) {
    if (z.ad || !intel.ad0[z.site] || intel.gap[z.site]) continue;
    const h = targets
      .filter(t => t.alive && t.kind === 'helicóptero' && !t.fighter && !t.engaged && !t.gapCover)
      .sort((a, b) => dist(a.group.position, z) - dist(b.group.position, z))[0];
    intel.gap[z.site] = true;
    if (!h) continue;
    h.gapCover = true;
    h.home.x = z.x;
    h.home.z = z.z;
    cmdrSay('HELICÓPTEROS ENEMIGOS CUBREN SUS DEFENSAS CAÍDAS');
  }
}
