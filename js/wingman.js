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
    cruise: 85,
    max: 105,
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
};
const WPA = WP[AIRCRAFT];
const wing = { on: false, tgt: null, run: 'run', extT: 0, gunCd: 0, burst: 0, mslCd: 3, scanT: 0, farT: 0 };
const wingMissiles = [];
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
  wing.pos = new THREE.Vector3(S.pos.x + (sx * c + sz * s) * k, S.pos.y + 4, S.pos.z + (-sx * s + sz * c) * k);
  wing.yaw = S.yaw;
  wing.roll = 0;
  wing.speed = Math.max(PLANE ? WPA.cruise * 0.8 : 0, Math.hypot(S.vel.x, S.vel.z));
  wing.vel = new THREE.Vector3();
  wing.on = true;
  flashMsg(WING_LEADS ? 'LÍDER EN EL AIRE · SÍGUELO Y CÚBRELO' : 'PAREJA EN FORMACIÓN', '#7fd8ff', 3);
}

// entrenamiento: al cambiar la opción en vuelo, la pareja aparece (al despegar) o se va
function wingTrainApply() {
  WING_ON = settings.train.wing > 0;
  wing.tgt = null;
  if (WING_ON || !wing.on) return;
  scene.remove(wing.g);
  wing.on = false;
  for (const w of wingMissiles) scene.remove(w.m);
  wingMissiles.length = 0;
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
// el blanco del líder: lo de la fase en curso (los objetivos principales que puede atacar), o lo más
// cercano a ti que pueda atacar
function leaderTarget() {
  if (MISSION.phases) {
    const n = phaseNow() + 1,
      kinds = objectivesOf(MISSION)
        .filter(o => o.primary && o.phase === n)
        .flatMap(o => o.kinds);
    const t = kinds.length ? wingNearest(wing.pos.x, wing.pos.z, 1e5, kinds) : null;
    if (t) return t;
  } else if (prefSite !== null) {
    const t = prefUnits().find(wingCan);
    if (t) return t;
  }
  return wingNearest(S.pos.x, S.pos.z, 2500);
}

function wingStep(dt) {
  if (!WING_ON || missionDone) return;
  if (!wing.on) {
    // aparece cuando despegas
    if (!S.dead && S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > (PLANE ? 25 : 12)) wingSpawn();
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
      wing.tgt = keep ? prev : S.dead ? null : wingNearest(S.pos.x, S.pos.z, r);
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
  if (PLANE) planeWing(dt);
  else heliWing(dt);
  wingWeapons(dt);
  wingMissilesStep(dt);
  wing.g.position.copy(wing.pos);
  wing.g.rotation.y = wing.yaw;
  wing.inner.rotation.z = wing.roll;
  if (wing.rotor) wing.rotor.rotation.y += dt * 28;
  if (wing.tail) wing.tail.rotation.x += dt * 45;
}

// el hueco en la formación (a tu derecha y detrás), o, si lidera sin blanco, un punto por delante
function formationPoint() {
  const [sx, sz] = WPA.slot,
    c = Math.cos(S.yaw),
    s = Math.sin(S.yaw);
  return _wv.set(S.pos.x + sx * c + sz * s, S.pos.y, S.pos.z - sx * s + sz * c);
}

function heliWing(dt) {
  let tx, tz, ty, face;
  const gh = (x, z) => groundHeightAt(x, z, 6);
  const t = wing.tgt;
  if (t) {
    // a distancia de tiro del blanco, por el lado en que esté, encarándolo
    const p = t.group.position,
      dx = wing.pos.x - p.x,
      dz = wing.pos.z - p.z,
      d = Math.hypot(dx, dz) || 1;
    tx = p.x + (dx / d) * WPA.standoff;
    tz = p.z + (dz / d) * WPA.standoff;
    ty = Math.max(gh(tx, tz), gh(wing.pos.x, wing.pos.z)) + (t.air ? Math.max(18, p.y - gh(p.x, p.z) + 4) : WPA.alt);
    face = Math.atan2(-(p.x - wing.pos.x), -(p.z - wing.pos.z));
  } else if (WING_LEADS) {
    // sin blanco: hacia ti, despacio
    tx = S.pos.x;
    tz = S.pos.z;
    ty = gh(tx, tz) + WPA.alt;
  } else {
    const f = formationPoint();
    tx = f.x;
    tz = f.z;
    ty = Math.max(S.pos.y, gh(tx, tz) + 6);
  }
  const dx = tx - wing.pos.x,
    dz = tz - wing.pos.z,
    d = Math.hypot(dx, dz);
  // hacia el punto y, en formación, además a tu velocidad (si no, se queda atrás)
  const sp = Math.min(WPA.max, d * 0.6),
    fw = !t && !WING_LEADS ? 1 : 0;
  const vx = (d > 0.5 ? (dx / d) * sp : 0) + S.vel.x * fw,
    vz = (d > 0.5 ? (dz / d) * sp : 0) + S.vel.z * fw;
  wing.vel.x = THREE.MathUtils.damp(wing.vel.x, vx, 1.5, dt);
  wing.vel.z = THREE.MathUtils.damp(wing.vel.z, vz, 1.5, dt);
  wing.pos.x += wing.vel.x * dt;
  wing.pos.z += wing.vel.z * dt;
  const floor = gh(wing.pos.x, wing.pos.z) + 8;
  wing.pos.y = Math.max(floor, THREE.MathUtils.damp(wing.pos.y, Math.max(ty, floor), 1.2, dt));
  // rumbo: hacia el blanco o, en formación, el tuyo; si va lejos, hacia donde va
  const want = face ?? (d > 25 ? Math.atan2(-dx, -dz) : S.yaw);
  const turn = THREE.MathUtils.clamp(angleDiffSigned(want, wing.yaw), -WPA.turn * dt, WPA.turn * dt);
  wing.yaw += turn;
  wing.roll = THREE.MathUtils.damp(wing.roll, -THREE.MathUtils.clamp(turn / dt, -0.5, 0.5) * 0.3, 3, dt);
  wing.speed = Math.hypot(wing.vel.x, wing.vel.z);
}

// diferencia de ángulo a - b en (-π, π]
const angleDiffSigned = (a, b) => THREE.MathUtils.euclideanModulo(a - b + Math.PI, Math.PI * 2) - Math.PI;

function planeWing(dt) {
  let tx, ty, tz, spWant;
  const t = wing.tgt,
    gh = groundHeightAt(wing.pos.x, wing.pos.z, 4);
  if (t) {
    const p = t.group.position,
      d = Math.hypot(p.x - wing.pos.x, p.z - wing.pos.z);
    if (t.air) {
      // caza: persecución directa
      tx = p.x;
      tz = p.z;
      ty = p.y;
      spWant = WPA.max;
    } else if (wing.run === 'run') {
      // pasada de ataque: de cara al blanco, bajando hacia él; a menos de 220 m, sale
      tx = p.x;
      tz = p.z;
      ty = d < WPA.range * 0.7 ? p.y + 2 : groundHeightAt(p.x, p.z, 4) + WPA.alt * 0.6;
      spWant = WPA.cruise;
      if (d < 220) ((wing.run = 'extend'), (wing.extT = 6));
    } else {
      // se aleja recto y sube para la siguiente pasada
      tx = wing.pos.x - Math.sin(wing.yaw) * 300;
      tz = wing.pos.z - Math.cos(wing.yaw) * 300;
      ty = gh + WPA.alt;
      spWant = WPA.max;
      if ((wing.extT -= dt) <= 0) wing.run = 'run';
    }
  } else if (WING_LEADS) {
    // sin blanco: un círculo amplio alrededor de ti
    const a = performance.now() / 1000 / 18;
    tx = S.pos.x + Math.cos(a) * 600;
    tz = S.pos.z + Math.sin(a) * 600;
    ty = groundHeightAt(tx, tz, 4) + WPA.alt;
    spWant = WPA.cruise;
  } else {
    // en formación: persigue un punto 120 m por delante de su hueco y ajusta la velocidad a la tuya
    const f = formationPoint(),
      fx = -Math.sin(S.yaw),
      fz = -Math.cos(S.yaw);
    const along = (f.x - wing.pos.x) * fx + (f.z - wing.pos.z) * fz; // >0: va retrasado
    tx = f.x + fx * 120;
    tz = f.z + fz * 120;
    ty = Math.max(S.pos.y, gh + 20);
    spWant = THREE.MathUtils.clamp(Math.hypot(S.vel.x, S.vel.z) + along * 0.4, WPA.cruise * 0.55, WPA.max);
  }
  const want = Math.atan2(-(tx - wing.pos.x), -(tz - wing.pos.z)),
    turn = THREE.MathUtils.clamp(angleDiffSigned(want, wing.yaw), -WPA.turn * dt, WPA.turn * dt);
  wing.yaw += turn;
  wing.roll = THREE.MathUtils.damp(wing.roll, (turn / dt / WPA.turn) * 0.9, 2, dt);
  wing.speed = THREE.MathUtils.damp(wing.speed, spWant, 0.6, dt);
  wing.vel.set(-Math.sin(wing.yaw) * wing.speed, 0, -Math.cos(wing.yaw) * wing.speed);
  wing.pos.addScaledVector(wing.vel, dt);
  const vy = THREE.MathUtils.clamp((ty - wing.pos.y) * 0.8, -25, 20);
  wing.vel.y = vy;
  wing.pos.y += vy * dt;
  wing.pos.y = Math.max(wing.pos.y, groundHeightAt(wing.pos.x, wing.pos.z, 6) + 22);
  // dentro del mapa
  const lim = WORLD / 2 - 150;
  if (Math.abs(wing.pos.x) > lim || Math.abs(wing.pos.z) > lim) {
    wing.yaw = angleTo(wing.yaw, Math.atan2(wing.pos.x, wing.pos.z), WPA.turn * dt * 2);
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
// cañón a ráfagas y misiles guiados, si el blanco está a tiro y delante
function wingWeapons(dt) {
  const t = wing.tgt;
  wing.gunCd -= dt;
  wing.mslCd -= dt;
  if (!t?.alive) return;
  const p = t.group.position,
    d = wing.pos.distanceTo(p),
    bearing = Math.atan2(-(p.x - wing.pos.x), -(p.z - wing.pos.z)),
    ahead = Math.abs(angleDiffSigned(bearing, wing.yaw)) < (PLANE ? 0.25 : 0.35);
  if (!ahead) return;
  const G = WPA.gun;
  if (d < WPA.range * (t.air ? 0.35 : 0.75) && wing.gunCd <= 0) {
    if (wing.burst <= 0) wing.burst = G.burst;
    _wv2.set(-Math.sin(wing.yaw) * 3, -0.4, -Math.cos(wing.yaw) * 3).add(wing.pos);
    enemyShoot(_wv2, G.speed, 0.02, G.dmg, false, wingWrap(t), allyTracerMat);
    wing.gunCd = --wing.burst > 0 ? G.cd : G.rest;
    const near = 1 - S.pos.distanceTo(wing.pos) / 300;
    if (near > 0) noise(0.04, 0.03 * near, 2600, 900);
  }
  if (d < WPA.range && wing.mslCd <= 0) {
    wing.mslCd = WPA.msl.cd * (0.8 + Math.random() * 0.4);
    const m = new THREE.Mesh(wingMslGeo, wingMslMat);
    m.position.set(wing.pos.x, wing.pos.y - 0.8, wing.pos.z);
    scene.add(m);
    wingMissiles.push({
      m,
      t,
      v: new THREE.Vector3(-Math.sin(wing.yaw), 0, -Math.cos(wing.yaw)).multiplyScalar(WPA.msl.speed * 0.5),
      life: 12,
    });
  }
}
function wingMissilesStep(dt) {
  for (let i = wingMissiles.length - 1; i >= 0; i--) {
    const w = wingMissiles[i],
      p = w.t.group.position;
    // guiado: gira la velocidad hacia el blanco
    _wv2.set(p.x, p.y + (w.t.air ? 0 : 1), p.z).sub(w.m.position);
    const d = _wv2.length();
    w.v.lerp(_wv2.normalize().multiplyScalar(WPA.msl.speed), Math.min(1, dt * 3));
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
          damage(w.t, WPA.msl.dmg);
          baseKill = false;
        }
      }
      scene.remove(w.m);
      wingMissiles.splice(i, 1);
    }
  }
}

// marcador en pantalla: rombo azul sobre la pareja (o flecha en el borde) con la distancia
const wingMark = document.createElement('div');
wingMark.id = 'wingMark';
wingMark.innerHTML = '<i></i><span></span>';
document.body.appendChild(wingMark);
const wingMarkLabel = wingMark.querySelector('span'),
  _wm = new THREE.Vector3();
function updateWingMark() {
  const show = wing.on && !objOpen && !S.dead && !missionDone;
  wingMark.style.display = show ? 'block' : 'none';
  if (!show) return;
  placeMark(wingMark, _wm.copy(wing.pos).setY(wing.pos.y + 5));
  wingMarkLabel.textContent = `${tr(WING_LEADS ? 'LÍDER' : 'PAREJA')} ${fmtDist(wing.pos.distanceTo(S.pos))}`;
}
// para el minimapa
const wingMarkPos = () => (wing.on ? wing.pos : null);
