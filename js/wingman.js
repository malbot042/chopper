// APACHE · A-10 — Pareja (wingman): una segunda aeronave del mismo tipo que vuela contigo
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ PAREJA
// → requirements.md §8.4 Pareja (wingman)
// settings.wing (se elige en la ficha de la misión): 0 sin pareja · 1 te acompaña una · 2 eres el punto.
//  · Te acompaña (tú lideras): vuela en formación a tu derecha y algo por detrás y, cuando hay enemigos
//    a tiro cerca de ti, rompe la formación, los ataca y vuelve a ella.
//  · Eres el punto (lidera la IA): el líder va a por los objetivos de la fase en curso (o lo más cercano
//    que pueda atacar), que quedan como objetivo preferente para ti; tú lo sigues y lo cubres. Un rombo
//    azul en pantalla lo señala, con la distancia.
// La pareja es del mismo tipo que tu aeronave (con T cambia con ella) y aparece a tu lado cuando
// despegas. El enemigo no le dispara (te busca a ti). Ataca con el cañón y con misiles guiados; sus
// derribos no cuentan como tuyos (baseKill). Se ve en el minimapa como un punto azul.
const WING_MODES = ['NO', 'TE ACOMPAÑA', 'ERES EL PUNTO'];
settings.wing = THREE.MathUtils.clamp(settings.wing ?? 1, 0, 2);
// en el entrenamiento manda settings.train.wing (tecla I): 0 no · 1 en defensa · 2 activa; nunca lidera
// (en el modo Mando no hay pareja: command.js)
let WING_ON = !!MISSION && (MISSION.training ? settings.train.wing > 0 : settings.wing > 0);
const WING_LEADS = WING_ON && !MISSION.training && settings.wing === 2; // la IA lidera
// por aeronave: velocidad de crucero y máxima, giro (rad/s), altura sobre el suelo, hueco en la
// formación (a la derecha, detrás), alcance de ataque, qué ataca y sus armas
const WP = {
  apache: {
    cruise: 26,
    max: 38,
    turn: 1.4,
    alt: 26,
    slot: [16, 14],
    range: 300,
    standoff: 170,
    gun: { cd: 0.12, burst: 10, rest: 2.2, dmg: 3, speed: 160 },
    msl: { cd: 7, dmg: 70, speed: 120 },
    kinds: ['tanque', 'camión', 'antiaéreo', 'sam', 'soldado', 'radar', 'helicóptero'],
  },
  a10: {
    cruise: 70, // como la del jugador (80 de máxima; algo más, para volver a la formación)
    max: 84,
    turn: 0.75,
    alt: 140,
    slot: [45, 40],
    range: 900,
    gun: { cd: 0.05, burst: 22, rest: 2.5, dmg: 6, speed: 300 },
    msl: { cd: 9, dmg: 90, speed: 160 },
    kinds: ['tanque', 'camión', 'antiaéreo', 'sam', 'soldado', 'radar'],
  },
  f14: {
    cruise: 120,
    max: 160,
    turn: 0.9,
    alt: 260,
    slot: [55, 50],
    range: 1400,
    gun: { cd: 0.05, burst: 16, rest: 2, dmg: 5, speed: 360 },
    msl: { cd: 6, dmg: 120, speed: 260 },
    air: true, // solo cazas
  },
  // blindados: por tierra (ground); msl es el cañón principal del M1A1 o el TOW del M2
  m1a1: {
    cruise: 12,
    max: 17,
    turn: 0.8,
    alt: 0,
    slot: [14, 16],
    range: 600,
    standoff: 320,
    gun: { cd: 0.1, burst: 12, rest: 2, dmg: 2, speed: 280 },
    msl: { cd: 7, dmg: 220, speed: 300 },
    kinds: ['tanque', 'camión', 'antiaéreo', 'sam', 'soldado', 'radar', 'helicóptero'],
    ground: true,
  },
  m2: {
    cruise: 12,
    max: 17,
    turn: 0.9,
    alt: 0,
    slot: [14, 16],
    range: 500,
    standoff: 280,
    gun: { cd: 0.25, burst: 6, rest: 2, dmg: 10, speed: 260 },
    msl: { cd: 14, dmg: 300, speed: 80 },
    kinds: ['tanque', 'camión', 'antiaéreo', 'sam', 'soldado', 'radar', 'helicóptero'],
    ground: true,
  },
};
const WPA = WP[AIRCRAFT];
// una aeronave aliada que vuela y dispara sola: la pareja y el apoyo (support.js). wp: sus datos (WP);
// plane: avión; station: sin blanco, adónde va (null: en formación contigo); msls: misiles que le quedan
const wingUnit = type => ({
  type,
  wp: WP[type],
  plane: type !== 'apache' && !WP[type].ground,
  ground: !!WP[type].ground,
  on: false,
  tgt: null,
  station: null,
  run: 'run',
  extT: 0,
  gunCd: 0,
  burst: 0,
  mslCd: 3,
  msls: Infinity,
  missiles: [],
  scanT: 0,
  farT: 0,
});
const wing = wingUnit(AIRCRAFT);
const _wv = new THREE.Vector3(),
  _wv2 = new THREE.Vector3();
const wingMslGeo = alongZ(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 6));
const wingMslMat = new THREE.MeshStandardMaterial({ color: '#e6e6e0', roughness: 0.5 });

// aparece a tu lado (o delante, si lidera) con tu rumbo y tu velocidad
function wingSpawn() {
  Object.assign(wing, ferryModel(AIRCRAFT));
  wing.g.traverse(o => o.isMesh && (o.castShadow = o.renderOrder !== 2));
  const [sx, sz] = WPA.slot,
    c = Math.cos(S.yaw),
    s = Math.sin(S.yaw),
    k = WING_LEADS ? -1 : 1; // el líder, delante y a tu izquierda
  wing.pos = new THREE.Vector3(
    S.pos.x + (sx * c + sz * s) * k,
    GROUND ? 0 : S.pos.y + 4,
    S.pos.z + (-sx * s + sz * c) * k,
  );
  wing.yaw = S.yaw;
  wing.roll = 0;
  wing.speed = GROUND ? 0 : Math.max(PLANE ? WPA.cruise * 0.8 : 0, Math.hypot(S.vel.x, S.vel.z));
  wing.vel = new THREE.Vector3();
  wing.on = true;
  flashMsg(
    WING_LEADS
      ? GROUND
        ? 'LÍDER EN MARCHA · SÍGUELO Y CÚBRELO'
        : 'LÍDER EN EL AIRE · SÍGUELO Y CÚBRELO'
      : 'PAREJA EN FORMACIÓN',
    '#7fd8ff',
    3,
  );
}

// entrenamiento: al cambiar la opción en vuelo, la pareja aparece (al despegar) o se va
function wingTrainApply() {
  WING_ON = settings.train.wing > 0;
  wing.tgt = null;
  if (WING_ON || !wing.on) return;
  scene.remove(wing.g);
  wing.on = false;
  for (const w of wing.missiles) scene.remove(w.m);
  wing.missiles.length = 0;
}
// entrenamiento con la pareja activa: va a por el objetivo preferente (o lo más cercano), lejos o cerca
const wingHunts = () => !!MISSION?.training && settings.train.wing === 2;
// ¿puede atacarlo esta pareja?
const wingCan = t => t.alive && t.group.visible && (WPA.air ? !!t.fighter : !t.fighter && WPA.kinds.includes(t.kind));
// el más cercano a (x, z) dentro de r, de los que puede atacar (y, si se da, de esos tipos)
function wingNearest(x, z, r, kinds = null) {
  let best = null,
    bd = r;
  for (const t of targets) {
    if (!wingCan(t) || (kinds && !kinds.includes(t.kind))) continue;
    const p = t.group.position,
      d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) ((bd = d), (best = t));
  }
  return best;
}
// el blanco del líder: lo del objetivo preferente, o lo más cercano a ti que pueda atacar
function leaderTarget() {
  if (prefSite !== null) {
    const t = prefUnits().find(wingCan);
    if (t) return t;
  }
  return wingNearest(S.pos.x, S.pos.z, 2500);
}

function wingStep(dt) {
  if (!WING_ON || missionDone) return;
  if (!wing.on) {
    // aparece cuando despegas (blindados: al salir del parque)
    if (
      !S.dead &&
      (GROUND
        ? Math.hypot(S.pos.x - DEPOT.x, S.pos.z - DEPOT.z) > 30
        : S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > (PLANE ? 25 : 12))
    )
      wingSpawn();
    return;
  }
  // blanco: se revisa cada medio segundo
  if ((wing.scanT -= dt) <= 0) {
    wing.scanT = 0.5;
    const prev = wing.tgt;
    if (WING_LEADS || wingHunts()) wing.tgt = S.dead && !WING_LEADS ? null : leaderTarget();
    else {
      // te acompaña: ataca lo que esté a tiro cerca de ti (sigue con el que tenga mientras lo esté);
      // en el entrenamiento «en defensa», solo lo que se te acerca (la mitad del alcance)
      const r = MISSION.training ? WPA.range * 0.5 : WPA.range;
      const keep =
        prev?.alive && Math.hypot(prev.group.position.x - S.pos.x, prev.group.position.z - S.pos.z) < r * 1.3;
      // con una petición de apoyo a menos del doble de su alcance de ti, va a por ella (support.js)
      const call =
        !S.dead && !MISSION.training
          ? ownCall(
              wing,
              t => wingCan(t) && Math.hypot(t.group.position.x - S.pos.x, t.group.position.z - S.pos.z) < r * 2,
            )
          : null;
      wing.tgt = call ?? (keep ? prev : S.dead ? null : wingNearest(S.pos.x, S.pos.z, r));
    }
    if (wing.tgt && !wingCan(wing.tgt)) wing.tgt = null;
    if (wing.tgt !== prev && wing.tgt) {
      const name = GROUP_INFO[wing.tgt.grp] ?? wing.tgt.kind;
      if (WING_LEADS) {
        // su blanco, preferente para ti
        if (!wing.tgt.fighter && wing.tgt.site !== prefSite && wing.tgt.mark) setPref(wing.tgt.site);
        flashMsg(`LÍDER: VOY A POR ${tr(name).toUpperCase()} · CÚBREME`, '#7fd8ff', 3);
      } else if (!prev) flashMsg(`PAREJA: ATACO ${tr(name).toUpperCase()}`, '#7fd8ff', 2.5);
    }
    // si lidera y te quedas muy lejos, te llama
    if (WING_LEADS && !S.dead && wing.pos.distanceTo(S.pos) > 1600 && (wing.farT -= 0.5) <= 0) {
      wing.farT = 20;
      flashMsg('LÍDER: TE HAS SEPARADO · VUELVE A LA FORMACIÓN', '#7fd8ff', 3);
    }
  }
  wing.station = WING_LEADS ? S.pos : null;
  wingFly(wing, dt);
  wingMissilesStep(wing, dt);
}
// vuelo y armas de una aeronave aliada (u: wingUnit), y su modelo
function wingFly(u, dt) {
  if (u.ground) groundWing(u, dt);
  else if (u.plane) planeWing(u, dt);
  else heliWing(u, dt);
  wingWeapons(u, dt);
  wingPose(u, dt);
}
function wingPose(u, dt) {
  u.g.position.copy(u.pos);
  u.g.rotation.y = u.yaw;
  u.inner.rotation.z = u.roll;
  if (u.rotor) u.rotor.rotation.y += dt * 28;
  if (u.tail) u.tail.rotation.x += dt * 45;
}

// el hueco en la formación (a tu derecha y detrás), o, si lidera sin blanco, un punto por delante
function formationPoint() {
  const [sx, sz] = WPA.slot,
    c = Math.cos(S.yaw),
    s = Math.sin(S.yaw);
  return _wv.set(S.pos.x + sx * c + sz * s, S.pos.y, S.pos.z - sx * s + sz * c);
}

// blindado: a distancia de tiro del blanco (o en su hueco de la formación), por tierra, con la torreta
// hacia el blanco
function groundWing(u, dt) {
  const t = u.tgt;
  let tx, tz;
  if (t) {
    const fp = groundFirePos(u, t, dt); // su sitio de tiro: con línea libre, cerca de una cobertura (o a cubierto)
    ((tx = fp.x), (tz = fp.z));
  } else if (u.station) {
    // su hueco en la formación (modo Mando: cuña hacia el destino; command.js)
    const w = u.wedge && u.slotN > 1 ? groundWedge(u, u.station) : u.station;
    ((tx = w.x), (tz = w.z));
  } else {
    const f = formationPoint();
    ((tx = f.x), (tz = f.z));
  }
  // sin amontonarse: se apartan de los otros blindados propios a menos de 12 m
  for (const o of groundAllies()) {
    if (o === u) continue;
    const ox = tx - o.pos.x,
      oz = tz - o.pos.z,
      od = Math.hypot(ox, oz);
    if (od < 12 && od > 0.01) ((tx += (ox / od) * (12 - od)), (tz += (oz / od) * (12 - od)));
  }
  const d = Math.hypot(tx - u.pos.x, tz - u.pos.z);
  if (d > 3) driveToward(u, tx, tz, Math.min(u.wp.max, d * 0.4 + 2), dt, u.wp.turn);
  else u.speed = 0;
  u.vel.set(-Math.sin(u.yaw) * u.speed, 0, -Math.cos(u.yaw) * u.speed);
  const ud = u.inner.userData;
  if (ud.turret) {
    const aim = t ? Math.atan2(-(t.group.position.x - u.pos.x), -(t.group.position.z - u.pos.z)) - u.yaw : 0;
    ud.turret.rotation.y += THREE.MathUtils.clamp(angleDiffSigned(aim, ud.turret.rotation.y), -dt, dt);
    for (const w of ud.wheels) w.rotation.x -= (u.speed * dt) / 0.35;
  }
}
// → requirements.md §8.4 Pareja (wingman)
// los blindados propios en el campo (la pareja, el apoyo y los del modo Mando)
const groundAllies = () =>
  [wing, ...supports, ...(CMD ? squad : [])].filter(o => o?.ground && o.on && o.pos && o.state !== 'you');
// ¿línea de tiro libre de (x, z) al blanco t? (las rocas y los edificios la cortan; un árbol suelto no)
const groundLos = (x, z, t) =>
  !sightBlocked(x, z, 2.2, t.group.position.x, t.group.position.z, t.group.position.y + 1.4, 3, 4, 3);
// suelo donde un blindado propio puede ponerse
const groundFree = (x, z) =>
  !groundWater(x, z) && !obstacleAt(x, z, 3) && Math.abs(x) < HALF - 60 && Math.abs(z) < HALF - 60;
// ¿hay una cobertura (roca o edificio de más de 2 m) a menos de 14 m?
const nearCover = (x, z) => obstacles.some(o => !o.tree && o.h > 2 && o.h < 30 && Math.hypot(o.x - x, o.z - z) < 14);
// su hueco en una cuña hacia (x, z): la primera en punta, las demás detrás a cada lado (16 m de lado, 14 atrás)
function groundWedge(u, p, back = 14, side = 16) {
  const dx = p.x - u.pos.x,
    dz = p.z - u.pos.z,
    d = Math.hypot(dx, dz) || 1,
    fx = dx / d,
    fz = dz / d,
    row = Math.ceil(u.slotI / 2),
    sgn = u.slotI % 2 ? 1 : -1;
  // (cerca del destino, la cuña se mantiene orientada como llegó)
  if (d > 40 || !u.wedgeDir) u.wedgeDir = { fx, fz };
  const w = u.wedgeDir;
  return {
    x: p.x - w.fx * row * back - w.fz * sgn * row * side,
    z: p.z - w.fz * row * back + w.fx * sgn * row * side,
  };
}
// el sitio de tiro contra t, cada segundo: si desde donde está ya lo ve a su distancia, se queda; si no,
// busca alrededor del blanco (a su distancia de ataque o un 25 % más cerca) un punto con línea libre,
// lo más cerca de su ángulo (las del modo Mando, cada una con el suyo: en abanico, no en fila) y, a
// igualdad, junto a una cobertura. Mientras recarga el cañón principal (o el TOW) o con el blindaje bajo,
// si el blanco la ve, se pone a cubierto detrás de la roca más cercana (a menos de 30 m) y vuelve a salir
function groundFirePos(u, t, dt) {
  if ((u.fpT = (u.fpT ?? 0) - dt) > 0 && u.fp && u.fpTgt === t) return u.fp;
  u.fpT = 1;
  u.fpTgt = t;
  const p = t.group.position,
    dx = u.pos.x - p.x,
    dz = u.pos.z - p.z,
    d = Math.hypot(dx, dz) || 1,
    R = u.wp.standoff,
    seen = groundLos(u.pos.x, u.pos.z, t);
  u.los = seen;
  // a cubierto: recargando o tocado, y el blanco la tiene a tiro
  if ((seen || u.hiding) && d < R * 1.4 && (u.mslCd > 2.5 || (u.armor ?? 100) < 55)) {
    const c = coverPoint(u.pos.x, u.pos.z, 30, 2, p, 5);
    if (c && groundFree(c.x, c.z)) {
      u.hiding = true;
      return (u.fp = c);
    }
  }
  u.hiding = false;
  if (u.stance === 'defensiva') return (u.fp = { x: u.pos.x, z: u.pos.z }); // (defensiva: no sale a buscar ángulo)
  if (seen && d < R * 1.15 && !u.slotN) return (u.fp = { x: u.pos.x, z: u.pos.z });
  const spread = u.slotN > 1 ? (u.slotI - (u.slotN - 1) / 2) * 0.35 : 0,
    a0 = Math.atan2(dx, dz) + spread;
  let best = null,
    bs = Infinity;
  for (const da of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4])
    for (const k of [1, 0.75]) {
      const a = a0 + da,
        x = p.x + Math.sin(a) * R * k,
        z = p.z + Math.cos(a) * R * k;
      if (!groundFree(x, z) || !groundLos(x, z, t)) continue;
      const sc = Math.abs(da) + (k < 1 ? 0.15 : 0) - (nearCover(x, z) ? 0.35 : 0);
      if (sc < bs) ((bs = sc), (best = { x, z }));
    }
  // (ya en posición y viéndolo, no se mueve por un sitio apenas mejor)
  if (seen && d < R * 1.15 && (!best || Math.hypot(best.x - u.pos.x, best.z - u.pos.z) < 40))
    return (u.fp = { x: u.pos.x, z: u.pos.z });
  return (u.fp = best ?? { x: p.x + Math.sin(a0) * R, z: p.z + Math.cos(a0) * R });
}

// → requirements.md §8.4 Pareja (wingman)
// los helicópteros propios en el campo (la pareja, el apoyo y los del modo Mando)
const heliAllies = () =>
  [wing, ...supports, ...(CMD ? squad : [])].filter(
    o => o?.on && o.pos && !o.ground && !o.plane && o.state !== 'you' && !o.takeoff,
  );
// el ángulo de ataque de cada una de las que van juntas (slotI de slotN, modo Mando), alrededor del de
// todo el grupo, fijado al empezar el ataque (no gira con ellas)
function heliFan(u, p) {
  if (!(u.slotN > 1)) return 0;
  if (u.fanTgt !== p) {
    u.fanTgt = p;
    u.fanA = Math.atan2(u.pos.x - p.x, u.pos.z - p.z);
  }
  return u.fanA + (u.slotI - (u.slotN - 1) / 2) * 0.6;
}
function heliWing(u, dt) {
  let tx, tz, ty, face;
  const gh = (x, z) => groundHeightAt(x, z, 6);
  const t = u.tgt;
  if (u.detour) {
    // rodeando el alcance de una defensa antiaérea (modo Mando, command.js)
    tx = u.detour.x;
    tz = u.detour.z;
    ty = gh(tx, tz) + u.wp.alt;
  } else if (t) {
    // a distancia de tiro del blanco, encarándolo: contra lo de tierra, al alcance de sus misiles (fuera del
    // de los tanques y la infantería); varias, en abanico (0,6 rad entre ellas) y, tras cada misil, unos
    // metros de lado (dispara y cambia de posición)
    const p = t.group.position,
      dx = u.pos.x - p.x,
      dz = u.pos.z - p.z,
      R = t.air ? u.wp.standoff : u.wp.range * 0.85,
      a = Math.atan2(dx, dz) * (u.slotN > 1 ? 0 : 1) + heliFan(u, p) + (u.hopA ?? 0);
    tx = p.x + Math.sin(a) * R;
    tz = p.z + Math.cos(a) * R;
    ty = Math.max(gh(tx, tz), gh(u.pos.x, u.pos.z)) + (t.air ? Math.max(18, p.y - gh(p.x, p.z) + 4) : u.wp.alt);
    face = Math.atan2(-(p.x - u.pos.x), -(p.z - u.pos.z));
  } else if (u.station) {
    // sin blanco: hacia su zona (si lidera, hacia ti), despacio; varias con IR o ATACAR, en cuña
    const w = u.wedge && u.slotN > 1 ? groundWedge(u, u.station, 35, 45) : u.station;
    tx = w.x;
    tz = w.z;
    ty = gh(tx, tz) + u.wp.alt;
  } else {
    const f = formationPoint();
    tx = f.x;
    tz = f.z;
    ty = Math.max(S.pos.y, gh(tx, tz) + 6);
  }
  // sin amontonarse: se apartan de los otros helicópteros propios a menos de 45 m
  for (const o of heliAllies()) {
    if (o === u) continue;
    const ox = tx - o.pos.x,
      oz = tz - o.pos.z,
      od = Math.hypot(ox, oz);
    if (od < 45 && od > 0.01) ((tx += (ox / od) * (45 - od)), (tz += (oz / od) * (45 - od)));
  }
  const dx = tx - u.pos.x,
    dz = tz - u.pos.z,
    d = Math.hypot(dx, dz);
  // hacia el punto y, en formación, además a tu velocidad (si no, se queda atrás)
  const sp = Math.min(u.wp.max, d * 0.6),
    fw = !t && !u.station ? 1 : 0;
  const vx = (d > 0.5 ? (dx / d) * sp : 0) + S.vel.x * fw,
    vz = (d > 0.5 ? (dz / d) * sp : 0) + S.vel.z * fw;
  u.vel.x = THREE.MathUtils.damp(u.vel.x, vx, 1.5, dt);
  u.vel.z = THREE.MathUtils.damp(u.vel.z, vz, 1.5, dt);
  u.pos.x += u.vel.x * dt;
  u.pos.z += u.vel.z * dt;
  const floor = gh(u.pos.x, u.pos.z) + 8;
  u.pos.y = Math.max(floor, THREE.MathUtils.damp(u.pos.y, Math.max(ty, floor), 1.2, dt));
  // rumbo: hacia el blanco o, en formación, el tuyo; si va lejos, hacia donde va
  const want = face ?? (d > 25 ? Math.atan2(-dx, -dz) : S.yaw);
  const turn = THREE.MathUtils.clamp(angleDiffSigned(want, u.yaw), -u.wp.turn * dt, u.wp.turn * dt);
  u.yaw += turn;
  u.roll = THREE.MathUtils.damp(u.roll, -THREE.MathUtils.clamp(turn / dt, -0.5, 0.5) * 0.3, 3, dt);
  u.speed = Math.hypot(u.vel.x, u.vel.z);
}

// diferencia de ángulo a - b en (-π, π]
const angleDiffSigned = (a, b) => THREE.MathUtils.euclideanModulo(a - b + Math.PI, Math.PI * 2) - Math.PI;

function planeWing(u, dt) {
  let tx, ty, tz, spWant;
  const t = u.tgt,
    gh = groundHeightAt(u.pos.x, u.pos.z, 4);
  if (u.detour && !t?.fighter) {
    // rodeando el alcance de una defensa antiaérea (modo Mando, command.js)
    tx = u.detour.x;
    tz = u.detour.z;
    ty = groundHeightAt(tx, tz, 4) + u.wp.alt;
    spWant = u.wp.cruise;
  } else if (t) {
    const p = t.group.position,
      d = Math.hypot(p.x - u.pos.x, p.z - u.pos.z);
    if (t.fighter) {
      // caza: persecución directa (a un helicóptero, más lento, en pasadas como a los de tierra)
      tx = p.x;
      tz = p.z;
      ty = p.y;
      spWant = u.wp.max;
    } else if (u.run === 'run') {
      // pasada de ataque: de cara al blanco, bajando hacia él; a menos de 220 m, sale. Varios: lejos,
      // cada uno apunta a un lado del blanco (250 m entre ellos), para llegar por rumbos distintos
      const off = u.slotN > 1 && d > 700 ? (u.slotI - (u.slotN - 1) / 2) * 250 : 0;
      tx = p.x + ((p.z - u.pos.z) / (d || 1)) * off;
      tz = p.z - ((p.x - u.pos.x) / (d || 1)) * off;
      ty = d < u.wp.range * 0.7 ? p.y + 2 : groundHeightAt(p.x, p.z, 4) + u.wp.alt * 0.6;
      spWant = u.wp.cruise;
      if (d < 220) ((u.run = 'extend'), (u.extT = 6));
    } else {
      // se aleja recto y sube para la siguiente pasada
      tx = u.pos.x - Math.sin(u.yaw) * 300;
      tz = u.pos.z - Math.cos(u.yaw) * 300;
      ty = gh + u.wp.alt;
      spWant = u.wp.max;
      if ((u.extT -= dt) <= 0) u.run = 'run';
    }
  } else if (u.station) {
    // sin blanco: un círculo amplio alrededor de su zona (si lidera, de ti)
    const a = performance.now() / 1000 / 18 + (u.slotN > 1 ? (u.slotI / u.slotN) * Math.PI * 2 : 0); // (varios, repartidos)
    tx = u.station.x + Math.cos(a) * 600;
    tz = u.station.z + Math.sin(a) * 600;
    ty = groundHeightAt(tx, tz, 4) + u.wp.alt;
    spWant = u.wp.cruise;
  } else {
    // en formación: persigue un punto 120 m por delante de su hueco y ajusta la velocidad a la tuya
    const f = formationPoint(),
      fx = -Math.sin(S.yaw),
      fz = -Math.cos(S.yaw);
    const along = (f.x - u.pos.x) * fx + (f.z - u.pos.z) * fz; // >0: va retrasado
    tx = f.x + fx * 120;
    tz = f.z + fz * 120;
    ty = Math.max(S.pos.y, gh + 20);
    spWant = THREE.MathUtils.clamp(Math.hypot(S.vel.x, S.vel.z) + along * 0.4, u.wp.cruise * 0.55, u.wp.max);
  }
  const want = Math.atan2(-(tx - u.pos.x), -(tz - u.pos.z)),
    turn = THREE.MathUtils.clamp(angleDiffSigned(want, u.yaw), -u.wp.turn * dt, u.wp.turn * dt);
  u.yaw += turn;
  u.roll = THREE.MathUtils.damp(u.roll, (turn / dt / u.wp.turn) * 0.9, 2, dt);
  u.speed = THREE.MathUtils.damp(u.speed, spWant, 0.6, dt);
  u.vel.set(-Math.sin(u.yaw) * u.speed, 0, -Math.cos(u.yaw) * u.speed);
  u.pos.addScaledVector(u.vel, dt);
  const vy = THREE.MathUtils.clamp((ty - u.pos.y) * 0.8, -25, 20);
  u.vel.y = vy;
  u.pos.y += vy * dt;
  u.pos.y = Math.max(u.pos.y, groundHeightAt(u.pos.x, u.pos.z, 6) + 22);
  // dentro del mapa
  const lim = WORLD / 2 - 150;
  if (Math.abs(u.pos.x) > lim || Math.abs(u.pos.z) > lim) {
    u.yaw = angleTo(u.yaw, Math.atan2(u.pos.x, u.pos.z), u.wp.turn * dt * 2);
  }
}

// blanco para enemyShoot: en tierra, el de las tropas (landing.js); en el aire, con su velocidad
function wingWrap(t) {
  if (!t.air) return enemyWrap(t);
  const w = (t.wingWrap ??= {
    pos: t.group.position,
    vel: new THREE.Vector3(),
    hy: 0,
    get alive() {
      return t.alive;
    },
    hit: d => {
      baseKill = true;
      damage(t, d);
      baseKill = false;
    },
  });
  if (t.fighter) w.vel.set(-Math.sin(t.yaw) * (t.speed ?? 0), 0, -Math.cos(t.yaw) * (t.speed ?? 0));
  else w.vel.set(t.vx ?? 0, 0, t.vz ?? 0);
  return w;
}
// cañón a ráfagas y misiles guiados, si el blanco está a tiro y delante (si lleva los misiles contados, no
// los gasta en soldados)
function wingWeapons(u, dt) {
  const t = u.tgt;
  u.gunCd -= dt;
  u.mslCd -= dt;
  if (!t?.alive) return;
  const p = t.group.position,
    d = u.pos.distanceTo(p),
    bearing = Math.atan2(-(p.x - u.pos.x), -(p.z - u.pos.z)),
    // (blindados: hacia donde apunta la torreta)
    ahead =
      Math.abs(angleDiffSigned(bearing, u.yaw + (u.ground ? u.inner.userData.turret.rotation.y : 0))) <
      (u.plane ? 0.25 : u.ground ? 0.1 : 0.35);
  if (!ahead) return;
  if (u.ground && u.los === false) return; // (una roca o un edificio en medio: no gasta munición; groundFirePos)
  const G = u.wp.gun;
  if (d < u.wp.range * (t.air ? 0.35 : 0.75) && u.gunCd <= 0) {
    if (u.burst <= 0) u.burst = G.burst;
    if (u.ground) _wv2.set(-Math.sin(bearing) * 3, 1.6, -Math.cos(bearing) * 3).add(u.pos);
    else _wv2.set(-Math.sin(u.yaw) * 3, -0.4, -Math.cos(u.yaw) * 3).add(u.pos);
    enemyShoot(_wv2, G.speed, 0.02, G.dmg, false, wingWrap(t), allyTracerMat);
    t.hitBy = u; // (quién le dispara: el registro del modo Mando, command.js)
    t.hitByT = performance.now();
    u.gunCd = --u.burst > 0 ? G.cd : G.rest;
    const near = 1 - S.pos.distanceTo(u.pos) / 300;
    if (near > 0) noise(0.04, 0.03 * near, 2600, 900);
  }
  if (d < u.wp.range && u.mslCd <= 0 && u.msls > 0 && (u.msls === Infinity || t.kind !== 'soldado')) {
    u.msls--;
    u.mslCd = u.wp.msl.cd * (0.8 + Math.random() * 0.4);
    t.hitBy = u;
    t.hitByT = performance.now() + 12000; // (el misil tarda en llegar)
    // el helicóptero, tras el misil, se desplaza de lado (0,15–0,3 rad, hasta 0,5 de su sitio)
    if (!u.plane && !u.ground)
      u.hopA = THREE.MathUtils.clamp(
        (u.hopA ?? 0) + (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.15),
        -0.5,
        0.5,
      );
    const m = new THREE.Mesh(wingMslGeo, wingMslMat);
    m.position.set(u.pos.x, u.pos.y + (u.ground ? 1.8 : -0.8), u.pos.z);
    scene.add(m);
    if (u.ground) noise(0.5, 0.2 * Math.max(0, 1 - S.pos.distanceTo(u.pos) / 400), 900, 60);
    const h = u.ground ? bearing : u.yaw;
    u.missiles.push({
      m,
      t,
      v: new THREE.Vector3(-Math.sin(h), 0, -Math.cos(h)).multiplyScalar(u.wp.msl.speed * 0.5),
      life: 12,
    });
  }
}
function wingMissilesStep(u, dt) {
  for (let i = u.missiles.length - 1; i >= 0; i--) {
    const w = u.missiles[i],
      p = w.t.group.position;
    // guiado: gira la velocidad hacia el blanco
    _wv2.set(p.x, p.y + (w.t.air ? 0 : 1), p.z).sub(w.m.position);
    const d = _wv2.length();
    w.v.lerp(_wv2.normalize().multiplyScalar(u.wp.msl.speed), Math.min(1, dt * 3));
    w.m.position.addScaledVector(w.v, dt);
    w.m.lookAt(_wv.copy(w.m.position).add(w.v));
    if (Math.random() < 0.7)
      emit(smoke, w.m.position, _wv.set(rv(0.6), rv(0.6), rv(0.6)), 1.4, 0.5, 2.2, 0.45, [0.85, 0.85, 0.85]);
    const hitGround = w.m.position.y < groundHeightAt(w.m.position.x, w.m.position.z, 0) + 0.3;
    if (d < 4 || hitGround || (w.life -= dt) <= 0 || !w.t.alive) {
      if (d < 4 || hitGround) {
        explode(w.m.position.clone(), 1.1, false);
        if (w.t.alive && d < 8) {
          baseKill = true;
          damage(w.t, u.wp.msl.dmg);
          baseKill = false;
        }
      }
      scene.remove(w.m);
      u.missiles.splice(i, 1);
    }
  }
}

// marcador en pantalla: rombo azul sobre la aeronave aliada (o flecha en el borde) con la distancia
function makeWingMark(id) {
  const el = document.createElement('div');
  el.id = id;
  el.className = 'wingMark';
  el.innerHTML = '<i></i><span></span>';
  document.body.appendChild(el);
  return el;
}
const wingMark = makeWingMark('wingMark'),
  _wm = new THREE.Vector3();
function placeWingMark(el, u, name) {
  const show = u.on && !S.dead && !missionDone;
  el.style.display = show ? 'block' : 'none';
  if (!show) return;
  placeMark(el, _wm.copy(u.pos).setY(u.pos.y + 5));
  el.lastChild.textContent = `${name} ${fmtDist(u.pos.distanceTo(S.pos))}`;
}
const updateWingMark = () => placeWingMark(wingMark, wing, tr(WING_LEADS ? 'LÍDER' : 'PAREJA'));
// para el minimapa
const wingMarkPos = () => (wing.on ? wing.pos : null);
