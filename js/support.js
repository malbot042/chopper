// APACHE · A-10 — Apoyo conjunto: el A-10 apoya al Apache y el Apache al A-10, y el F-14 a los dos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ APOYO CONJUNTO
// → requirements.md §8.5 Apoyo conjunto (A-10, Apache y F-14)
// En las misiones conjuntas (joint, missions.js), si pilotas el Apache te apoya un A-10 y, si pilotas el
// A-10, un Apache. Con cualquiera de los dos, además, un F-14 sale de la base si aparecen cazas Sukhoi o
// helicópteros enemigos. Con el F-14 no hay apoyo. Es aparte de la pareja (wingman.js), de la que usa el
// vuelo y las armas. El apoyo ataca lo que haya cerca de ti o de las tropas propias, empezando por lo que
// mejor se le da, y va antes a por tu objetivo preferente.
// Son las mismas aeronaves de la flota (ferry.js): despegan cuando estás en el aire y, al gastar los
// misiles o pasar SUP_TIME (el F-14, también con el cielo despejado), vuelven solas, se rearman y pueden
// salir otra vez. Con T las tomas donde estén.
const SUPPORT_OF = { apache: ['a10', 'f14'], a10: ['apache', 'f14'] };
// qué ataca cada una, de lo que mejor se le da a lo que peor (cada puesto, como si estuviera un 35 % más lejos)
const SUP_KINDS = {
  a10: ['tanque', 'sam', 'antiaéreo', 'radar', 'camión', 'soldado'],
  apache: ['helicóptero', 'soldado', 'camión', 'antiaéreo', 'tanque', 'sam', 'radar'],
  f14: ['su-27', 'su-30', 'su-35', 'helicóptero'],
};
const SUP_MSLS = 4, // misiles por salida
  SUP_TIME = 100, // s en la zona por salida
  SUP_TURN = 25, // s en la base entre salidas
  SUP_ZONE = 700, // m alrededor de ti o de las tropas en que busca blancos
  SUP_AIR_ZONE = 1500, // el F-14, para los helicópteros (los cazas, estén donde estén)
  SUP_ALARM = 4, // s con aeronaves enemigas hasta que sale el F-14
  SUP_CLEAR = 8; // s sin ellas hasta que se vuelve
const SUP_COL = '#7fd8ff';
const supports = ((MISSION?.joint && SUPPORT_OF[AIRCRAFT]) || []).map(type =>
  Object.assign(wingUnit(type), {
    air: type === 'f14', // solo sale contra aeronaves enemigas
    pos: new THREE.Vector3(BASE.x, BASE_Y, BASE.z),
    model: null,
    takeoff: false,
    wait: 5, // cuenta atrás en la base hasta la próxima salida
    time: 0,
    alarm: 0, // s seguidos con aeronaves enemigas (en la base) o sin ellas (en vuelo)
    site: null, // el último grupo que ha anunciado
    mark: makeWingMark('supMark-' + type),
  }),
);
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
// alrededor de qué trabaja: de ti (si no estás derribado ni en la base) y de las tropas
const supZones = () => [S.dead || atBase ? null : S.pos, troopsCenter()].filter(Boolean);
const supCan = (u, t) => t.alive && t.group.visible && SUP_KINDS[u.type].includes(t.kind);
const distTo = (t, p) => Math.hypot(t.group.position.x - p.x, t.group.position.z - p.z);
const supNear = (u, t, zones, k = 1) =>
  !!t.fighter || zones.some(p => distTo(t, p) < (u.air ? SUP_AIR_ZONE : SUP_ZONE) * k);
// puesto en su lista: los cazas, todos igual
const supRank = (u, t) => (t.fighter ? 0 : SUP_KINDS[u.type].indexOf(t.kind));
function supportTarget(u, zones) {
  // tu objetivo preferente, esté donde esté; si no, sigue con el que tenga hasta destruirlo
  const pref = prefUnits().filter(t => supCan(u, t));
  if (pref.length)
    return pref.includes(u.tgt) ? u.tgt : pref.reduce((a, b) => (distTo(b, u.pos) < distTo(a, u.pos) ? b : a));
  if (u.tgt && supCan(u, u.tgt) && supNear(u, u.tgt, zones, 1.4)) return u.tgt;
  let best = null,
    bs = Infinity;
  for (const t of targets) {
    if (!supCan(u, t) || !supNear(u, t, zones)) continue;
    const score = distTo(t, u.pos) * (1 + 0.35 * supRank(u, t));
    if (score < bs) ((bs = score), (best = t));
  }
  return best;
}

// despega: los aviones desde la cabecera de la pista y el Apache desde el helipuerto, todos al norte
function supportLaunch(u) {
  u.model ??= ferryModel(u.type);
  Object.assign(u, u.model);
  scene.add(u.g);
  u.pos = u.plane
    ? new THREE.Vector3(RW.x, RW.y + 1.1, RW.z + RW.len / 2 - 25)
    : new THREE.Vector3(BASE.x, BASE_Y + 1.5, BASE.z);
  Object.assign(u, { vel: new THREE.Vector3(), yaw: 0, roll: 0, speed: 0, run: 'run', mslCd: 3, alarm: 0 });
  Object.assign(u, { on: true, takeoff: true, tgt: null, site: null, scanT: 0, msls: SUP_MSLS, time: SUP_TIME });
  flashMsg(
    `APOYO ${AC_SHORT[u.type]} EN CAMINO · ${u.air ? 'AERONAVES ENEMIGAS EN LA ZONA' : 'MISIÓN CONJUNTA'}`,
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
    : { where: 'rtb', pos: u.pos.toArray(), yaw: u.yaw, speed: u.speed, vy: 0, phase: 'cruise' };
// vuelve a la base a rearmarse con el piloto automático
function supportReturn(u) {
  addFerry(u.type, supportState(u), u.model);
  fleet[u.type] = { where: 'rtb' };
  Object.assign(u, { on: false, tgt: null, wait: SUP_TURN, alarm: 0 });
}

function supportStep(dt) {
  for (const u of supports) supportUnitStep(u, dt);
}
function supportUnitStep(u, dt) {
  wingMissilesStep(u, dt); // los que siguen en el aire aunque ya vuelva
  if (!u.on) {
    if (missionDone || fleet[u.type].where !== 'base') return;
    u.wait -= dt;
    if (u.air && (u.scanT -= dt) <= 0) {
      u.scanT = 0.5;
      u.alarm = supportTarget(u, supZones()) ? u.alarm + 0.5 : 0;
    }
    const flying = !S.dead && S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > (PLANE ? 25 : 12),
      busy = u.plane && supports.some(o => o.plane && o.takeoff); // la pista, de uno en uno
    if (u.wait <= 0 && flying && !busy && (!u.air || u.alarm >= SUP_ALARM)) supportLaunch(u);
    return;
  }
  if (u.takeoff) return supportTakeoff(u, dt);
  u.time -= dt;
  const clear = u.air && u.alarm >= SUP_CLEAR;
  if (missionDone || clear || u.time <= 0 || u.msls <= 0) {
    if (!missionDone && msgT <= 0)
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
    // sin blanco espera contigo; si estás en la base, con las tropas
    u.station = zones[0] ?? { x: BASE.x, z: ENEMY_MAX_Z + 70 };
    if (u.tgt && u.tgt.site !== u.site && msgT <= 0) {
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
