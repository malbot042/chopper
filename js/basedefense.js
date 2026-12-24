// APACHE · A-10 — Defensa antiaérea de la base
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ DEFENSA DE LA BASE
// → requirements.md §3.5 Defensa antiaérea de la base
// Dos lanzadores SAM y cuatro baterías antiaéreas propias rodean la base y la pista. Disparan solo a
// blancos aéreos enemigos (cazas y helicópteros):
//  · SAM: tres misiles en el raíl; lanza al blanco más cercano dentro de su alcance si no lleva ya un
//    misil de la base encima, y recarga cada misil por separado. Son misiles aire-aire del sistema de
//    weapons.js (guía, espoleta de proximidad y bengalas de los cazas incluidas).
//  · Antiaéreo: bitubo de 35 mm que gira hacia el punto de adelanto y tira ráfagas con trazadoras.
// Además hacen de escudo: los cazas enemigos no entran en la burbuja defendida (BASE_SHIELD_R, ver
// fighters.js) y aparecen siempre fuera de ella. Los derribos de la base no cuentan como tuyos
// (baseKill), pero sí para el objetivo de cazas.
// (el grupo del portaaviones alcanza menos: SC.defense)
const BASE_SAM_R = SC.defense?.sam ?? 1150, // alcance del SAM (m)
  BASE_AA_R = SC.defense?.aa ?? 600, // alcance del antiaéreo (m)
  BASE_SHIELD_R = SC.defense?.shield ?? 850, // los cazas enemigos se alejan si entran en este radio de la base
  BASE_SAM_RELOAD = 12, // s por misil
  BASE_SAM_CD = 4, // s entre lanzamientos de un mismo lanzador
  AA_SHELL_SPEED = 420,
  AA_RATE = 14, // disparos por segundo y cañón en ráfaga
  AA_DMG = 4;
// misil de la base para el sistema de misiles de weapons.js (sin cono: no lo elige el jugador)
AAM.basesam = { range: BASE_SAM_R, cone: 0, max: 175, turn: 2.8, life: 11, dmg: 200 };
let baseKill = false; // mientras la base hace daño: el derribo no se cuenta como tuyo (targets.js)

const defOlive = new THREE.MeshStandardMaterial({ color: '#5f6a48', roughness: 0.85 });
const defDark = new THREE.MeshStandardMaterial({ color: '#33382c', roughness: 0.8, metalness: 0.3 });
const defWhite = new THREE.MeshStandardMaterial({ color: '#e4e2d8', roughness: 0.5 });
const defSand = new THREE.MeshStandardMaterial({ color: '#9c8a64', roughness: 1, flatShading: true });

// h: altura del obstáculo, por debajo de los raíles (groundHeightAt cuenta los obstáculos: un misil
// que naciera dentro «tocaría el suelo» y estallaría en el lanzador)
function placeDef(g, x, z, r, h) {
  x = BASE.x + x * MX;
  z = BASE.z + z;
  const y = groundHeightAt(x, z, 0); // en el Pacífico, la cubierta de su barco
  g.position.set(x, y, z);
  g.rotation.y = Math.PI; // de cara al frente (norte)
  g.traverse(o => o.isMesh && (o.castShadow = o.receiveShadow = true));
  scene.add(g);
  obstacles.push({ x, z, hw: r, hd: r, h: y + h });
}

// lanzador SAM remolcado (tres misiles en un brazo que gira y se eleva) con su radar
function makeBaseSam(x, z) {
  const g = new THREE.Group();
  box(2.4, 0.5, 4.6, defOlive, 0, 0.75, 0, g);
  for (const s of [-1, 1]) for (const dz of [-1.2, 1.2]) cyl(0.45, 0.45, 0.3, 12, defDark, s * 1.25, 0.45, dz, g, 'x');
  box(0.15, 0.15, 2.2, defDark, 0, 0.6, -3.2, g); // lanza de remolque
  const mount = new THREE.Group();
  mount.position.y = 1.0;
  g.add(mount);
  cyl(0.55, 0.7, 0.6, 12, defOlive, 0, 0.3, 0, mount);
  const arm = new THREE.Group();
  arm.position.y = 0.9;
  mount.add(arm);
  box(2.6, 0.25, 0.5, defOlive, 0, 0, 0.4, arm);
  const rails = [];
  for (const dx of [-1.0, 0, 1.0]) {
    box(0.18, 0.12, 3.6, defDark, dx, 0.25, -0.6, arm);
    const m = new THREE.Group();
    m.position.set(dx, 0.48, -0.8);
    arm.add(m);
    cyl(0.18, 0.18, 3.4, 10, defWhite, 0, 0, 0, m, 'z');
    cyl(0, 0.18, 0.6, 10, defDark, 0, 0, -2.0, m, 'z').rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) box(0.7, 0.04, 0.5, defWhite, 0, 0, 1.3, m).rotation.z = s * 0.785;
    rails.push({ m, ready: true, t: 0 });
  }
  // radar sobre un mástil, al lado
  const radar = new THREE.Group();
  radar.position.set(3.4, 0, 0.5);
  g.add(radar);
  box(0.2, 3.2, 0.2, defDark, 0, 1.6, 0, radar);
  const dish = new THREE.Group();
  dish.position.y = 3.3;
  radar.add(dish);
  box(1.8, 1.0, 0.12, defOlive, 0, 0, 0, dish).rotation.x = -0.25;
  placeDef(g, x, z, 3, 1.5);
  return { kind: 'sam', g, mount, arm, rails, dish, cd: 1 + Math.random() * 2 };
}

// bitubo antiaéreo de 35 mm en un pozo de sacos terreros
function makeBaseAA(x, z) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.55, 6, 18), defSand);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.35;
  g.add(ring);
  const mount = new THREE.Group();
  mount.position.y = 0.3;
  g.add(mount);
  box(1.8, 0.5, 2.2, defOlive, 0, 0.25, 0, mount);
  box(1.3, 1.0, 1.4, defOlive, 0, 1.0, 0.2, mount);
  const guns = new THREE.Group();
  guns.position.y = 1.3;
  mount.add(guns);
  for (const s of [-1, 1]) {
    box(0.35, 0.4, 1.1, defDark, s * 0.85, 0, -0.2, guns);
    cyl(0.06, 0.07, 3.0, 8, defDark, s * 0.85, 0, -2.1, guns, 'z');
    cyl(0.1, 0.1, 0.3, 8, defDark, s * 0.85, 0, -3.5, guns, 'z');
  }
  placeDef(g, x, z, 3.5, 1.2);
  return { kind: 'aa', g, mount, guns, burst: 0, shotT: 0, cd: Math.random() * 2, side: 1 };
}

// alrededor de la base y de la pista (x hacia el este, z hacia el sur; MX refleja el despliegue).
// En el Pacífico: un SAM a proa (lanza hacia la isla sin pasar sobre la superestructura) y un
// antiaéreo a popa de cada escolta, y dos antiaéreos en las esquinas
// de estribor del portaaviones (posiciones relativas a BASE, el helipuerto)
const rel = (x, z) => [x - BASE.x, z - BASE.z];
const baseDefs = SC.carrier
  ? [
      ...ESCORTS.map(e => makeBaseSam(...rel(e.x, e.z - 32))),
      ...ESCORTS.map(e => makeBaseAA(...rel(e.x, e.z + 34))),
      makeBaseAA(...rel(CARRIER.x + 18, CARRIER.z - 132)),
      makeBaseAA(...rel(CARRIER.x + 18, CARRIER.z + 140)),
    ]
  : [
      makeBaseSam(-72, -70),
      makeBaseSam(150, -150),
      makeBaseAA(28, -64),
      makeBaseAA(-66, 52),
      makeBaseAA(70, -120),
      makeBaseAA(132, 110),
    ];

// → requirements.md §8.8 Posiciones estratégicas y suministros
// antiaéreo propio en una posición tomada (positions.js): como los de la base, en (x, z) del mundo; post,
// el número de la posición. removeDef lo quita (al perderla)
function makePostAA(x, z, post) {
  const d = makeBaseAA((x - BASE.x) / MX, z - BASE.z);
  Object.assign(d, { post, obs: obstacles[obstacles.length - 1] });
  baseDefs.push(d);
  return d;
}
function removeDef(d) {
  scene.remove(d.g);
  const i = obstacles.indexOf(d.obs);
  if (i >= 0) obstacles.splice(i, 1);
  baseDefs.splice(baseDefs.indexOf(d), 1);
}

// trazadoras del antiaéreo: vuelan recto y dañan solo al blanco al que van dirigidas
const aaShellGeo = new THREE.BoxGeometry(0.14, 0.14, 3.2);
const aaShellMat = new THREE.MeshBasicMaterial({ color: '#ffb35a' });
const aaShells = Array.from({ length: 60 }, () => {
  const m = new THREE.Mesh(aaShellGeo, aaShellMat);
  m.visible = false;
  scene.add(m);
  return { m, vel: new THREE.Vector3(), life: 0, target: null };
});

const _bd = new THREE.Vector3(),
  _bd2 = new THREE.Vector3();
const baseHit = (t, dmg) => {
  baseKill = true;
  damage(t, dmg);
  baseKill = false;
};
// volumen de un sonido de la base según lo lejos que estés
const baseVol = (p, v) => v * THREE.MathUtils.clamp(1 - S.pos.distanceTo(p) / 900, 0, 1);
let baseMsgT = 0;

// blanco aéreo enemigo más cercano dentro del alcance (y no rozando el suelo)
function baseTarget(p, range, skip) {
  let best = null,
    bestD = range;
  for (const t of targets) {
    if (!t.alive || !t.air) continue;
    const tp = t.group.position;
    if (tp.y - groundHeightAt(tp.x, tp.z, 0) < 12) continue;
    const d = p.distanceTo(tp);
    if (d < bestD && !skip?.(t)) ((bestD = d), (best = t));
  }
  return best;
}
// gira la montura (yaw) y el arma (pitch) hacia un punto; devuelve el error de puntería (rad)
function aimDef(d, tp, dt, rate, pitchObj) {
  const p = d.g.position,
    dx = tp.x - p.x,
    dz = tp.z - p.z,
    yaw = Math.atan2(-dx, -dz) - d.g.rotation.y,
    pitch = Math.atan2(tp.y - p.y - 1.5, Math.hypot(dx, dz));
  d.mount.rotation.y = angleTo(d.mount.rotation.y, yaw, rate * dt);
  pitchObj.rotation.x = angleTo(pitchObj.rotation.x, pitch, rate * dt);
  return angleDiff(d.mount.rotation.y, yaw) + Math.abs(pitchObj.rotation.x - pitch);
}

function baseDefenseStep(dt) {
  if (!baseDefOn()) return; // entrenamiento sin defensa de la base (tecla I, freeflight.js)
  baseMsgT -= dt;
  for (const d of baseDefs) {
    const p = d.g.position;
    if (d.kind === 'sam') {
      d.dish.rotation.y += dt * 2;
      for (const r of d.rails) if (!r.ready && (r.t -= dt) <= 0) ((r.ready = true), (r.m.visible = true)); // recarga
      // a por el más cercano que no lleve ya un misil de la base encima
      const t = baseTarget(p, BASE_SAM_R, t => rockets.some(r => r.base && r.target === t));
      if (!t) {
        d.arm.rotation.x = angleTo(d.arm.rotation.x, 0.35, 0.6 * dt); // en espera, algo elevado
        continue;
      }
      const err = aimDef(d, _bd.copy(t.group.position).setY(t.group.position.y + 40), dt, 1.4, d.arm);
      const rail = d.rails.find(r => r.ready);
      if ((d.cd -= dt) > 0 || !rail || err > 0.25) continue;
      d.cd = BASE_SAM_CD;
      rail.ready = false;
      rail.t = BASE_SAM_RELOAD;
      rail.m.visible = false;
      d.g.updateMatrixWorld();
      rail.m.getWorldPosition(_bd);
      const dir = _bd2.set(0, 0, -1).applyQuaternion(rail.m.getWorldQuaternion(new THREE.Quaternion()));
      const m = launch('basesam', _bd, dir, 35, t);
      m.base = true;
      for (let i = 0; i < 8; i++)
        emit(smoke, _bd, _v.set(rv(3), Math.random() * 2, rv(3)), 1.5, 1, 3.5, 0.5, [0.85, 0.85, 0.82]);
      noise(0.8, baseVol(p, 0.12), 700, 200);
      if (baseMsgT <= 0) {
        flashMsg('DEFENSA DE LA BASE: ¡MISIL FUERA!', C.grn, 2);
        baseMsgT = 15;
      }
    } else {
      // antiaéreo: apunta al punto de adelanto y dispara ráfagas cuando está bien encarado
      const t = baseTarget(p, BASE_AA_R);
      if (!t) {
        d.burst = 0;
        continue;
      }
      const tp = t.group.position,
        tt = p.distanceTo(tp) / AA_SHELL_SPEED;
      _bd.set(tp.x + (t.vx ?? 0) * tt, tp.y + (t.vy ?? 0) * tt, tp.z + (t.vz ?? 0) * tt);
      const err = aimDef(d, _bd, dt, 1.8, d.guns);
      if ((d.cd -= dt) <= 0 && err < 0.08) {
        d.burst = 16;
        d.cd = 2.2 + Math.random();
      }
      if (d.burst > 0 && (d.shotT -= dt) <= 0) {
        d.shotT = 1 / AA_RATE;
        d.burst--;
        d.side = -d.side;
        const s = aaShells.find(s => s.life <= 0);
        if (!s) continue;
        d.g.updateMatrixWorld();
        d.guns.localToWorld(s.m.position.set(d.side * 0.85, 0, -3.6));
        s.vel
          .copy(_bd)
          .sub(s.m.position)
          .normalize()
          .add(_bd2.set(rv(0.025), rv(0.025), rv(0.025)))
          .normalize()
          .multiplyScalar(AA_SHELL_SPEED);
        s.life = BASE_AA_R / AA_SHELL_SPEED + 0.3;
        s.target = t;
        s.m.visible = true;
        emit(fire, s.m.position, _bd2.set(0, 0, 0), 0.05, 1.2, 0.3, 0.9, [1, 0.85, 0.4]);
        noise(0.06, baseVol(p, 0.06), 1800, 500);
      }
    }
  }
  // trazadoras
  for (const s of aaShells) {
    if (s.life <= 0) continue;
    s.life -= dt;
    s.m.position.addScaledVector(s.vel, dt);
    s.m.lookAt(_bd.copy(s.m.position).add(s.vel));
    const t = s.target;
    if (t?.alive && t.air && s.m.position.distanceTo(t.group.position) < 6) {
      baseHit(t, AA_DMG);
      emit(fire, s.m.position, _bd.set(0, 0, 0), 0.2, 2, 0.4, 1, [1, 0.8, 0.4], [1, 0.4, 0.1]);
      s.life = 0;
    }
    if (s.life <= 0) s.m.visible = false;
  }
}
