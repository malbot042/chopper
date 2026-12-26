// APACHE · A-10 — Mira del tirador del Apache (TADS)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MIRA DEL APACHE (TADS)
// → spec.md §6.5 Mira del Apache (TADS)
// B, como en los blindados (gunner, armor.js): la cámara en la torreta del morro, con aumento ×3, ×6 o
// ×12 (Z, + −, la rueda), y la retícula de la mira del tirador. Las flechas ↑/↓ suben o bajan la mira y
// ←/→ la giran (Mayús, al 20 %; con más aumento, más despacio; en el mando, el stick izquierdo); W A S D,
// Q E y R F siguen pilotando el helicóptero. La mira está estabilizada (no se mueve con el helicóptero) y gira
// hasta TADS_AZ a cada lado. El telémetro mide solo la distancia a lo que hay en el centro (un blanco o
// el suelo, sin contar el follaje) y el cañón, esclavo de la mira, apunta allí con la caída de la bala
// compensada y menos dispersión; los cohetes van al mismo punto y el Hellfire fija el blanco más cercano
// al centro.
let TADS;
onVehicle(() => (TADS = AIRCRAFT === 'apache'));
const TADS_AT = new THREE.Vector3(0, -0.6, -5.2), // la torreta del TADS, delante y bajo el morro
  TADS_AZ = 1.9, // rad a cada lado
  TADS_EL_MIN = -1.05,
  TADS_EL_MAX = 0.3,
  TADS_RATE = 0.6, // rad/s a fondo (×3; más aumento, más despacio)
  TADS_RANGE = 2500, // m que mide el telémetro
  TADS_SPREAD = 0.35; // dispersión de la ráfaga respecto a la normal
// yaw: rumbo de la mira en el mundo; el: elevación; range: distancia medida (null: nada); t: el blanco del centro
const tads = { yaw: 0, el: -0.15, range: null, t: null };
const tadsOn = () => TADS && gunner.on;
const _tsp = new THREE.Vector3(),
  _tsd = new THREE.Vector3(),
  _tsq = new THREE.Vector3();
function tadsPos(out) {
  heli.updateMatrixWorld(true);
  if (mechOn()) return mech.rig.head.localToWorld(out.set(0, 0.3, -0.7)); // en mech, en la cabina (mech.js)
  return body.localToWorld(out.copy(TADS_AT));
}
const tadsDir = out => {
  const c = Math.cos(tads.el);
  return out.set(-Math.sin(tads.yaw) * c, Math.sin(tads.el), -Math.cos(tads.yaw) * c);
};
// la mira relativa al morro (−π…π; positivo, a la izquierda)
const tadsRel = () => THREE.MathUtils.euclideanModulo(tads.yaw - S.yaw + Math.PI, Math.PI * 2) - Math.PI;
// al entrar, la mira donde mira el morro, algo hacia abajo
function tadsStart() {
  tads.yaw = S.yaw;
  tads.el = -0.15;
}
// puntería con las flechas (desde step, flight.js; W A S D siguen pilotando)
function tadsAim(dt) {
  const k = ((held('ShiftLeft', 'ShiftRight') ? AIM_FINE : 1) * 3) / GUNNER_MAGS[gunner.mag],
    trav = aimAxis('trav', (held('ArrowLeft') ? 1 : 0) - (held('ArrowRight') ? 1 : 0), analog.turn, dt),
    elev = aimAxis('elev', (held('ArrowUp') ? 1 : 0) - (held('ArrowDown') ? 1 : 0), analog.thr, dt);
  tads.yaw += trav * TADS_RATE * k * dt;
  tads.yaw = S.yaw + THREE.MathUtils.clamp(tadsRel(), -TADS_AZ, TADS_AZ);
  tads.el = THREE.MathUtils.clamp(tads.el + elev * TADS_RATE * 0.7 * k * dt, TADS_EL_MIN, TADS_EL_MAX);
}
// telémetro: lo primero que toca la línea de mira (un blanco, lo duro o el suelo), cada 2 m
function tadsMeasure() {
  const p = tadsPos(_tsq),
    d = tadsDir(_tsd);
  tads.t = null;
  tads.range = null;
  for (let r = 4; r < TADS_RANGE; r += 2) {
    p.addScaledVector(d, 2);
    const t = hitTarget(p, 0.3);
    if (t && p.y - t.group.position.y < 6) {
      tads.t = t;
      tads.range = r;
      return;
    }
    if (p.y <= hardHeightAt(p.x, p.z)) {
      tads.range = r;
      return;
    }
  }
}
// el punto medido (sin medir, a 600 m)
const tadsPoint = out => tadsPos(out).addScaledVector(tadsDir(_tsd), tads.range ?? 600);
// dirección de tiro (aimDir, weapons.js): al punto medido; el cañón, con la caída y la velocidad del
// helicóptero compensadas; los cohetes (y el racimo, que se abre sobre él), con su caída y el viento: se
// simula su trayectoria (simRocket) y se corrige la puntería con lo que se desvía, tres pasadas
const _tsa = new THREE.Vector3(),
  _tsh = new THREE.Vector3();
function tadsAimDir(from, gun, out) {
  const p = tadsPoint(_tsp),
    d = p.distanceTo(from);
  if (gun) {
    const t = d / BULLET_SPEED;
    p.y += 0.5 * BULLET_DROP * t * t;
    p.addScaledVector(S.vel, -t); // las balas llevan la velocidad del helicóptero
    return out.copy(p).sub(from).normalize();
  }
  const range = Math.hypot(p.x - from.x, p.z - from.z),
    at = _tsa.copy(p);
  for (let i = 0; i < 3; i++) {
    out.copy(at).sub(from).normalize();
    const hit = simRocket(_tsq.copy(from), _tsd.copy(out), false, null, _tsh, range);
    if (!hit) break; // (no llega tan lejos)
    at.add(hit.sub(p).negate());
  }
  return out.copy(at).sub(from).normalize();
}
// fijado del Hellfire: el blanco más cercano al centro de la mira (hasta 0,05 rad y 1500 m)
function tadsLock() {
  if (tads.t?.alive && !tads.t.air) return tads.t;
  const p = tadsPos(_tsp),
    d = tadsDir(_tsd);
  let best = null,
    bestA = 0.05;
  for (const t of targets) {
    if (!t.alive || t.kind === 'soldado' || t.kind === 'rehén') continue;
    _tsq.copy(t.group.position).sub(p);
    if (_tsq.length() > 1500) continue;
    const a = _tsq.normalize().angleTo(d);
    if (a < bestA) ((bestA = a), (best = t));
  }
  return best;
}
// la cámara (updateCamera, camera.js), sin el propio helicóptero a la vista
function tadsCamera() {
  const p = tadsPos(_tsp),
    d = tadsDir(_tsd);
  tadsMeasure();
  camera.position.copy(p);
  if (shake > 0) d.add(_w.set(rv(shake * 0.004), rv(shake * 0.004), rv(shake * 0.004)));
  camera.lookAt(_w.copy(p).addScaledVector(d, 100));
  if (camera.far !== LASER_MAX) {
    camera.far = LASER_MAX;
    camera.updateProjectionMatrix();
  }
  camPos.copy(p);
  camLook.copy(_w);
}
