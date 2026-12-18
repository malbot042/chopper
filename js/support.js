// APACHE · A-10 — Apoyo conjunto: el A-10 apoya al Apache y el Apache al A-10
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ APOYO CONJUNTO (A-10 + APACHE)
// → requirements.md §8.5 Apoyo conjunto (A-10 y Apache)
// En las misiones conjuntas (joint, missions.js), si pilotas el Apache te apoya un A-10 y, si pilotas el
// A-10, un Apache; con el F-14, nadie. Es aparte de la pareja (wingman.js), de la que usa el vuelo y las
// armas. Ataca lo que haya cerca de ti o de las tropas propias, empezando por lo que mejor se le da, y va
// antes a por tu objetivo preferente.
// Es la misma aeronave de la flota (ferry.js): despega de la base cuando estás en el aire y, al gastar
// los misiles o pasar SUP_TIME, vuelve sola, se rearma y sale otra vez. Con T la tomas donde esté.
const SUPPORT_OF = { apache: 'a10', a10: 'apache' };
const SUPPORT = MISSION?.joint ? (SUPPORT_OF[AIRCRAFT] ?? null) : null;
// qué ataca cada una, de lo que mejor se le da a lo que peor (cada puesto, como si estuviera un 35 % más lejos)
const SUP_KINDS = {
  a10: ['tanque', 'sam', 'antiaéreo', 'radar', 'camión', 'soldado'],
  apache: ['helicóptero', 'soldado', 'camión', 'antiaéreo', 'tanque', 'sam', 'radar'],
};
const SUP_MSLS = 4, // misiles por salida
  SUP_TIME = 100, // s en la zona por salida
  SUP_TURN = 25, // s en la base entre salidas
  SUP_ZONE = 700; // m alrededor de ti o de las tropas en que busca blancos
const SUP_COL = '#7fd8ff';
const sup = Object.assign(wingUnit(SUPPORT ?? 'a10'), {
  model: null,
  takeoff: false,
  wait: 5, // cuenta atrás en la base hasta la próxima salida
  time: 0,
  site: null, // el último grupo que ha anunciado
});
const supName = () => AC_SHORT[SUPPORT];

// centro de las tropas propias que siguen en pie (landing.js)
function troopsCenter() {
  const list = allies.units.filter(u => u.alive);
  if (!list.length) return null;
  return {
    x: list.reduce((a, u) => a + u.pos.x, 0) / list.length,
    z: list.reduce((a, u) => a + u.pos.z, 0) / list.length,
  };
}
const supCan = t => t.alive && t.group.visible && SUP_KINDS[SUPPORT].includes(t.kind);
const distTo = (t, p) => Math.hypot(t.group.position.x - p.x, t.group.position.z - p.z);
function supportTarget(zones) {
  // tu objetivo preferente, esté donde esté; si no, sigue con el que tenga hasta destruirlo
  const pref = prefUnits().filter(supCan);
  if (pref.length)
    return pref.includes(sup.tgt) ? sup.tgt : pref.reduce((a, b) => (distTo(b, sup.pos) < distTo(a, sup.pos) ? b : a));
  if (sup.tgt && supCan(sup.tgt) && zones.some(p => distTo(sup.tgt, p) < SUP_ZONE * 1.4)) return sup.tgt;
  let best = null,
    bs = Infinity;
  for (const t of targets) {
    if (!supCan(t) || !zones.some(p => distTo(t, p) < SUP_ZONE)) continue;
    const score = distTo(t, sup.pos) * (1 + 0.35 * SUP_KINDS[SUPPORT].indexOf(t.kind));
    if (score < bs) ((bs = score), (best = t));
  }
  return best;
}

// despega: el A-10 desde la cabecera de la pista y el Apache desde el helipuerto, los dos al norte
function supportLaunch() {
  sup.model ??= ferryModel(SUPPORT);
  Object.assign(sup, sup.model);
  scene.add(sup.g);
  sup.pos = sup.plane
    ? new THREE.Vector3(RW.x, RW.y + 1.1, RW.z + RW.len / 2 - 25)
    : new THREE.Vector3(BASE.x, BASE_Y + 1.5, BASE.z);
  Object.assign(sup, { vel: new THREE.Vector3(), yaw: 0, roll: 0, speed: 0, run: 'run', mslCd: 3 });
  Object.assign(sup, { on: true, takeoff: true, tgt: null, site: null, scanT: 0, msls: SUP_MSLS, time: SUP_TIME });
  flashMsg(`APOYO ${supName()} EN CAMINO · MISIÓN CONJUNTA`, SUP_COL, 3);
}
// carrera y subida inicial, hasta la altura mínima a la que ya vuela sola
function supportTakeoff(dt) {
  if (sup.plane) {
    sup.speed = Math.min(sup.wp.cruise, sup.speed + 16 * dt);
    sup.pos.z -= sup.speed * dt;
    if (sup.speed > 50) sup.pos.y += 14 * dt;
  } else sup.pos.y += 6 * dt;
  sup.vel.set(0, 0, sup.plane ? -sup.speed : 0);
  if (sup.pos.y > groundHeightAt(sup.pos.x, sup.pos.z, 6) + (sup.plane ? 23 : 9)) sup.takeoff = false;
  wingPose(sup, dt);
}
// estado para el piloto automático de la flota (ferry.js) o para quien la tome con T
const supportState = () =>
  sup.takeoff
    ? { where: 'base' }
    : { where: 'rtb', pos: sup.pos.toArray(), yaw: sup.yaw, speed: sup.speed, vy: 0, phase: 'cruise' };
// vuelve a la base a rearmarse con el piloto automático
function supportReturn() {
  addFerry(SUPPORT, supportState(), sup.model);
  fleet[SUPPORT] = { where: 'rtb' };
  Object.assign(sup, { on: false, tgt: null, wait: SUP_TURN });
}

function supportStep(dt) {
  if (!SUPPORT) return;
  wingMissilesStep(sup, dt); // los que siguen en el aire aunque ya vuelva
  if (!sup.on) {
    if (missionDone || fleet[SUPPORT].where !== 'base') return;
    sup.wait -= dt;
    const flying = !S.dead && S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > (PLANE ? 25 : 12);
    if (sup.wait <= 0 && flying) supportLaunch();
    return;
  }
  if (sup.takeoff) return supportTakeoff(dt);
  sup.time -= dt;
  if (missionDone || sup.time <= 0 || sup.msls <= 0) {
    if (!missionDone && msgT <= 0) flashMsg(`APOYO ${supName()}: VUELVO A LA BASE A REARMAR`, SUP_COL, 2.5);
    return supportReturn();
  }
  if ((sup.scanT -= dt) <= 0) {
    sup.scanT = 0.5;
    const me = S.dead || atBase ? null : S.pos,
      troops = troopsCenter();
    sup.tgt = supportTarget([me, troops].filter(Boolean));
    // sin blanco espera contigo; si estás en la base, con las tropas
    sup.station = me ?? troops ?? { x: BASE.x, z: ENEMY_MAX_Z + 70 };
    if (sup.tgt && sup.tgt.site !== sup.site && msgT <= 0) {
      sup.site = sup.tgt.site;
      flashMsg(`APOYO ${supName()}: ATACO ${tr(SINGULAR[sup.tgt.kind] ?? sup.tgt.kind).toUpperCase()}`, SUP_COL, 2);
    }
  }
  wingFly(sup, dt);
}

// qué está haciendo (panel de objetivos, tecla O)
const supportStatus = () =>
  sup.on
    ? sup.takeoff
      ? tr('DESPEGANDO')
      : sup.tgt
        ? tr('ATACANDO: {t}', { t: tr(SINGULAR[sup.tgt.kind] ?? sup.tgt.kind) })
        : tr('EN ZONA')
    : tr(fleet[SUPPORT].where === 'rtb' ? 'VOLVIENDO A LA BASE' : 'EN LA BASE');

const supMark = makeWingMark('supMark');
const updateSupMark = () => placeWingMark(supMark, sup, SUPPORT ? `${tr('APOYO')} ${supName()}` : '');
