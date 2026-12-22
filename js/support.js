// APACHE · A-10 — Apoyo conjunto: el A-10 apoya al Apache y el Apache al A-10, y el F-14 a los dos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ APOYO CONJUNTO
// → requirements.md §8.5 Apoyo conjunto (A-10, Apache y F-14)
// En las misiones conjuntas (joint, missions.js), si pilotas el Apache te apoya un A-10 y, si pilotas el
// A-10, un Apache. Con cualquiera de los dos, además, un F-14 sale de la base si aparecen cazas Sukhoi o
// helicópteros enemigos. Con el F-14 no hay apoyo. En difícil (D().trio), las otras dos están siempre en
// el aire, pilotes la que pilotes: el F-14 da protección aérea, el A-10 limpia el terreno
// y el Apache apoya a las tropas; cuando una vuelve a rearmarse, sale otra a relevarla. Es aparte de la pareja (wingman.js), de la que usa el
// vuelo y las armas. El A-10 y el Apache no te siguen: cada uno elige sus objetivos por todo el frente,
// empezando por lo que mejor se le da y lo que amenaza a las tropas, sin ir los dos a por el mismo; si
// marcas un objetivo preferente, van antes a por él. El F-14 cubre la zona en que estás.
// Son las mismas aeronaves de la flota (ferry.js): despegan cuando estás en el aire y, al gastar los
// misiles o pasar SUP_TIME (el F-14, también con el cielo despejado), vuelven solas, se rearman y pueden
// salir otra vez. Con T las tomas donde estén.
// (blindados: el A-10 y el Apache por tierra y el F-14 si hay aeronaves enemigas; los blindados no apoyan)
const SUPPORT_OF = {
  apache: ['a10', 'f14'],
  a10: ['apache', 'f14'],
  f14: [],
  m1a1: ['a10', 'apache', 'f14'],
  m2: ['a10', 'apache', 'f14'],
};
// qué ataca cada una, de lo que mejor se le da a lo que peor (cada puesto, como si estuviera un 35 % más lejos)
const SUP_KINDS = {
  a10: ['tanque', 'sam', 'antiaéreo', 'radar', 'camión', 'soldado'],
  apache: ['helicóptero', 'soldado', 'camión', 'antiaéreo', 'tanque', 'sam', 'radar'],
  f14: ['su-27', 'su-30', 'su-35', 'helicóptero'],
};
const SUP_MSLS = 4, // misiles por salida
  SUP_TIME = 100, // s en la zona por salida
  SUP_TURN = 25, // s en la base entre salidas
  SUP_TROOPS = 300, // m: lo que amenaza a las tropas cuenta como si estuviera a la mitad
  SUP_AIR_ZONE = 1500, // el F-14, para los helicópteros (los cazas, estén donde estén)
  SUP_TRIO_TIME = 240, // s por salida en difícil
  SUP_RELIEF = 2, // s hasta que sale el relevo, en difícil
  SUP_SAY = 15, // s entre avisos de ataque en difícil, con tantas aeronaves
  SUP_ALARM = 4, // s con aeronaves enemigas hasta que sale el F-14
  SUP_CLEAR = 8; // s sin ellas hasta que se vuelve
const SUP_COL = '#7fd8ff';
let supSaidT = -1e9;
// (en el modo Mando no hay apoyo: las otras unidades las llevan sus órdenes, command.js)
const supports = (MISSION?.joint ? FLEET.filter(a => a !== AIRCRAFT && !GROUND_TYPES.includes(a)) : []).map(type =>
  Object.assign(wingUnit(type), {
    air: type === 'f14', // solo sale contra aeronaves enemigas
    pos: new THREE.Vector3(BASE.x, BASE_Y, BASE.z),
    models: [], // los suyos: el que vuela y los que vuelven a la base
    flown: false, // ya ha salido alguna vez
    takeoff: false,
    wait: 5, // cuenta atrás en la base hasta la próxima salida
    time: 0,
    alarm: 0, // s seguidos con aeronaves enemigas (en la base) o sin ellas (en vuelo)
    site: null, // el último grupo que ha anunciado
    mark: makeWingMark('supMark-' + type),
  }),
);
// las que apoyan ahora (la dificultad se puede cambiar en vuelo)
const supActive = u => !!D().trio || SUPPORT_OF[AIRCRAFT].includes(u.type);
const supportsNow = () => supports.filter(supActive);
const supportsUp = () => supports.filter(u => u.on);

// centro de las tropas propias que siguen en pie (landing.js)
function troopsCenter() {
  const list = allies.units.filter(u => u.alive);
  if (!list.length) return null;
  return {
    x: list.reduce((a, u) => a + u.pos.x, 0) / list.length,
    z: list.reduce((a, u) => a + u.pos.z, 0) / list.length,
  };
}
// el F-14 cubre una zona: alrededor de ti (si no estás derribado ni en la base) y de las tropas. El A-10 y
// el Apache no te siguen: eligen sus objetivos por todo el frente
const supZones = () => [S.dead || atBase ? null : S.pos, troopsCenter()].filter(Boolean);
const supCan = (u, t) => t.alive && t.group.visible && SUP_KINDS[u.type].includes(t.kind);
const distTo = (t, p) => Math.hypot(t.group.position.x - p.x, t.group.position.z - p.z);
const supNear = (u, t, zones, k = 1) => !u.air || !!t.fighter || zones.some(p => distTo(t, p) < SUP_AIR_ZONE * k);
// puesto en su lista: los cazas, todos igual
const supRank = (u, t) => (t.fighter ? 0 : SUP_KINDS[u.type].indexOf(t.kind));
function supportTarget(u, zones) {
  // tu objetivo preferente, esté donde esté; si no, la petición de apoyo (si nadie va ya); si no, sigue
  // con el que tenga hasta destruirlo
  const pref = prefUnits().filter(t => supCan(u, t));
  if (pref.length)
    return pref.includes(u.tgt) ? u.tgt : pref.reduce((a, b) => (distTo(b, u.pos) < distTo(a, u.pos) ? b : a));
  const call = ownCall(u, t => supCan(u, t) && supNear(u, t, zones, 1.4));
  if (call) return call;
  if (u.tgt && supCan(u, u.tgt) && supNear(u, u.tgt, zones, 1.4)) return u.tgt;
  // el más cercano a ella según lo que mejor se le da y la prioridad común, y no el de otra
  let best = null,
    bs = Infinity;
  for (const t of targets) {
    if (!supCan(u, t) || !supNear(u, t, zones) || claimed(t, u)) continue;
    const score = distTo(t, u.pos) * (1 + 0.35 * supRank(u, t)) * ownPriority(t);
    if (score < bs) ((bs = score), (best = t));
  }
  return best;
}

// ================================================================ COORDINACIÓN DEL BANDO PROPIO
// → requirements.md §8.7 Coordinación del bando propio
// El apoyo, la pareja y las unidades del modo Mando comparten:
//  · Blancos repartidos (claimed): ninguna elige el blanco que ya lleva otra (salvo lo preferente).
//  · Una prioridad común (ownPriority): primero lo que tiene una petición de apoyo, luego lo que amenaza a
//    las tropas, luego lo que te tiene localizado cerca de ti, y algo antes lo del objetivo de la fase.
//  · Peticiones de apoyo (ownCallStep): si te dan o las tropas están bajo fuego, el enemigo que dispara
//    (el más cercano, alertado y armado) queda marcado y la aeronave libre más cercana que puede atacarlo va
//    a por él, con un aviso por radio.
const own = { call: null, lastArmor: null, t: 0, msgCd: 0, kinds: [], kindsT: 0 };
// ¿va otra de las nuestras ya a por t?
const claimed = (t, u) => [wing, ...supports, ...(CMD ? squad : [])].some(o => o && o !== u && o.on && o.tgt === t);
// los tipos del objetivo de la fase en curso (se miran cada 2 s)
function phaseKinds() {
  if (!MISSION?.phases) return own.kinds;
  if (missionTime >= own.kindsT) {
    own.kindsT = missionTime + 2;
    const n = phaseNow() + 1;
    own.kinds = objectivesOf(MISSION)
      .filter(o => o.primary && o.phase === n)
      .flatMap(o => o.kinds ?? []);
  }
  return own.kinds;
}
// factor de distancia de la prioridad común (menos: antes)
function ownPriority(t) {
  let k = 1;
  if (own.call?.t === t) k *= 0.3;
  const tc = troopsCenter();
  if (tc && distTo(t, tc) < SUP_TROOPS) k *= 0.5;
  else if (!S.dead && !S.away && t.alert > 0 && distTo(t, S.pos) < 600) k *= 0.7;
  if (phaseKinds().includes(t.kind)) k *= 0.85;
  return k;
}
// la petición de apoyo para u, si puede (can) y nadie de las nuestras va ya a por ella; con aviso
function ownCall(u, can) {
  const t = own.call?.t;
  if (!t?.alive || !can(t) || (claimed(t, u) && u.tgt !== t)) return null;
  if (u.tgt !== t && own.msgCd <= 0) {
    own.msgCd = 12;
    flashMsg(`${u === wing ? 'PAREJA' : `APOYO ${AC_SHORT[u.type]}`}: VOY A POR ${own.call.why}`, SUP_COL, 2.5);
  }
  return t;
}
// cada segundo: ¿te han dado o están las tropas bajo fuego? → el que dispara, marcado 20 s
function ownCallStep(dt) {
  own.msgCd -= dt;
  if ((own.t -= dt) > 0) return;
  own.t = 1;
  if (own.call && (!own.call.t.alive || missionTime > own.call.until)) own.call = null;
  const shooter = (p, r, ground) => {
    let best = null,
      bd = r;
    for (const t of targets) {
      if (!t.alive || !(t.alert > 0) || !ARMED.has(t.kind) || (ground && t.air)) continue;
      const d = distTo(t, p);
      if (d < bd) ((bd = d), (best = t));
    }
    return best;
  };
  const hit = own.lastArmor != null && S.armor < own.lastArmor - 0.5 && !S.dead && !S.away;
  own.lastArmor = S.dead ? null : S.armor;
  let t = null,
    why = '';
  if (hit) ((t = shooter(S.pos, 700, false)), (why = 'LO QUE TE DISPARA'));
  const tc = !t && allies.fireT > 0 && troopsCenter();
  if (tc) ((t = shooter(tc, 500, true)), (why = 'LO QUE DISPARA A LAS TROPAS'));
  if (t && own.call?.t !== t) own.call = { t, why, until: missionTime + 20 };
}

// un modelo libre (los que vuelven a la base los lleva ferries), o uno nuevo
function supportModel(u) {
  let m = u.models.find(m => !ferries.some(f => f.g === m.g));
  if (!m) u.models.push((m = ferryModel(u.type)));
  Object.assign(u, m);
  scene.add(u.g);
}
// despega: los aviones desde la cabecera de la pista y el Apache desde el helipuerto, todos al norte
function supportLaunch(u) {
  supportModel(u);
  u.pos = u.plane
    ? new THREE.Vector3(RW.x, RW.y + 1.1, RW.z + RW.len / 2 - 25)
    : new THREE.Vector3(BASE.x, BASE_Y + 1.5, BASE.z);
  Object.assign(u, { vel: new THREE.Vector3(), yaw: 0, roll: 0, speed: 0, run: 'run', mslCd: 3, alarm: 0 });
  Object.assign(u, { on: true, takeoff: true, tgt: null, site: null, scanT: 0, msls: SUP_MSLS });
  u.time = D().trio ? SUP_TRIO_TIME : SUP_TIME;
  const relief = D().trio && u.flown; // los relevos, sin aviso
  u.flown = true;
  if (relief) return;
  flashMsg(
    `APOYO ${AC_SHORT[u.type]} EN CAMINO · ${u.air ? (D().trio ? 'PROTECCIÓN AÉREA' : 'AERONAVES ENEMIGAS EN LA ZONA') : 'MISIÓN CONJUNTA'}`,
    SUP_COL,
    3,
  );
}
// carrera y subida inicial, hasta la altura mínima a la que ya vuela sola
function supportTakeoff(u, dt) {
  if (u.plane) {
    u.speed = Math.min(u.wp.cruise, u.speed + 16 * dt);
    u.pos.z -= u.speed * dt;
    if (u.speed > 50) u.pos.y += 14 * dt;
  } else u.pos.y += 6 * dt;
  u.vel.set(0, 0, u.plane ? -u.speed : 0);
  if (u.pos.y > groundHeightAt(u.pos.x, u.pos.z, 6) + (u.plane ? 23 : 9)) u.takeoff = false;
  wingPose(u, dt);
}
// estado para el piloto automático de la flota (ferry.js) o para quien la tome con T
const supportState = u =>
  u.takeoff
    ? { where: 'base' }
    : {
        where: 'rtb',
        pos: u.pos.toArray(),
        yaw: u.yaw,
        speed: u.speed,
        vy: 0,
        phase: 'cruise',
        sup: { msls: u.msls, time: u.time },
      };
// tras un relevo con T (objectives.js): si también apoya a la nueva aeronave, sigue donde estaba
function supportResume(type, st) {
  const u = supports.find(u => u.type === type);
  if (!st.sup || !u || !supActive(u)) return false;
  supportModel(u);
  u.pos = new THREE.Vector3(...st.pos);
  Object.assign(u, { vel: new THREE.Vector3(), yaw: st.yaw, roll: 0, speed: st.speed, ...st.sup });
  Object.assign(u, { on: true, flown: true, station: S.pos });
  return true;
}
// vuelve a la base a rearmarse con el piloto automático
function supportReturn(u) {
  addFerry(u.type, supportState(u), { g: u.g, inner: u.inner, rotor: u.rotor, tail: u.tail });
  fleet[u.type] = { where: 'rtb' };
  Object.assign(u, { on: false, tgt: null, wait: D().trio ? SUP_RELIEF : SUP_TURN, alarm: 0 });
}

function supportStep(dt) {
  if (MISSION && !MISSION.free && !missionDone) ownCallStep(dt);
  for (const u of supports) supportUnitStep(u, dt);
}
function supportUnitStep(u, dt) {
  wingMissilesStep(u, dt); // los que siguen en el aire aunque ya vuelva
  if (!u.on) {
    // en difícil no espera a que llegue la que vuelve: hay otra en la base
    if (missionDone || !supActive(u) || (!D().trio && fleet[u.type].where !== 'base')) return;
    u.wait -= dt;
    if (u.air && (u.scanT -= dt) <= 0) {
      u.scanT = 0.5;
      u.alarm = supportTarget(u, supZones()) ? u.alarm + 0.5 : 0;
    }
    // (blindados: en cuanto sales del parque)
    const flying =
        !S.dead &&
        (GROUND
          ? Math.hypot(S.pos.x - DEPOT.x, S.pos.z - DEPOT.z) > 50
          : S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > (PLANE ? 25 : 12)),
      busy = u.plane && supports.some(o => o.plane && o.takeoff); // la pista, de uno en uno
    // en difícil salen aunque estés en tierra, si no ocupas su pista (o su helipuerto)
    const clear = flying || (D().trio && u.plane !== PLANE);
    if (u.wait <= 0 && clear && !busy && (!u.air || D().trio || u.alarm >= SUP_ALARM)) supportLaunch(u);
    return;
  }
  if (u.takeoff) return supportTakeoff(u, dt);
  u.time -= dt;
  const clear = u.air && !D().trio && u.alarm >= SUP_CLEAR;
  if (missionDone || !supActive(u) || clear || u.time <= 0 || u.msls <= 0) {
    if (!missionDone && !D().trio && msgT <= 0)
      flashMsg(
        `APOYO ${AC_SHORT[u.type]}: ${clear ? 'CIELO DESPEJADO, VUELVO A LA BASE' : 'VUELVO A LA BASE A REARMAR'}`,
        SUP_COL,
        2.5,
      );
    return supportReturn(u);
  }
  if ((u.scanT -= dt) <= 0) {
    u.scanT = 0.5;
    const zones = supZones();
    u.tgt = supportTarget(u, zones);
    u.alarm = u.tgt ? 0 : u.alarm + 0.5;
    // sin blanco: el F-14, contigo (si estás en la base, con las tropas); los demás, con las tropas
    u.station = (u.air ? zones[0] : troopsCenter()) ?? { x: BASE.x, z: ENEMY_MAX_Z + 70 };
    const now = performance.now() / 1000;
    if (u.tgt && u.tgt.site !== u.site && msgT <= 0 && (!D().trio || now - supSaidT > SUP_SAY)) {
      supSaidT = now;
      u.site = u.tgt.site;
      flashMsg(`APOYO ${AC_SHORT[u.type]}: ATACO ${tr(SINGULAR[u.tgt.kind] ?? u.tgt.kind).toUpperCase()}`, SUP_COL, 2);
    }
  }
  wingFly(u, dt);
}

// qué está haciendo (panel de objetivos, tecla O)
const supportStatus = u =>
  u.on
    ? u.takeoff
      ? tr('DESPEGANDO')
      : u.tgt
        ? tr('ATACANDO: {t}', { t: tr(SINGULAR[u.tgt.kind] ?? u.tgt.kind) })
        : tr('EN ZONA')
    : tr(fleet[u.type].where === 'rtb' ? 'VOLVIENDO A LA BASE' : 'EN LA BASE');

function updateSupMark() {
  for (const u of supports) placeWingMark(u.mark, u, `${tr('APOYO')} ${AC_SHORT[u.type]}`);
}
