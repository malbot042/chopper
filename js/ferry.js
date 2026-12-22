// APACHE · A-10 — Flota: las aeronaves que dejas vuelven solas a la base
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ FLOTA Y REGRESO A LA BASE
// → requirements.md §8.3 Flota y relevo de aeronave (tecla T)
// En cualquier misión, T cambia de aeronave en cualquier momento (swapAircraft, objectives.js). La que
// dejas la toma el piloto automático y vuelve a la base: el Apache se posa en el helipuerto y los aviones
// hacen la aproximación por el sur y aterrizan en la pista; los blindados vuelven por tierra a su parque
// (DEPOT), rodeando lo que les corta el paso. Al llegar queda reparada y rearmada.
// Mientras regresa no la atacan. Si vuelves a ella antes de que llegue, la retomas donde esté, con su
// blindaje y su munición.
// fleet: estado de cada aeronave entre recargas: { where: 'base' | 'rtb', pos, yaw, speed, vy, phase,
// armor, ammo }. La que vuelas no está en ferries (la llevan S y ammo).
const FLEET = ['apache', 'a10', 'f14', ...GROUND_TYPES];
// nombre corto de cada vehículo (mensajes, marcas y nombres de las unidades del modo Mando)
const AC_SHORT = { apache: 'APACHE', a10: 'A-10', f14: 'F-14', m1a1: 'M1A1', m2: 'M2' };
const fleet = Object.fromEntries(FLEET.map(a => [a, { where: 'base' }]));
const ferries = [];
const FERRY = {
  apache: { cruise: 28, alt: 30 },
  a10: { cruise: 45, land: 34, turn: 0.6, alt: 60 },
  f14: { cruise: 65, land: 46, turn: 0.55, alt: 70 },
  m1a1: { cruise: 11 },
  m2: { cruise: 12 },
};
// punto de toma (a unos metros de la cabecera sur) y de inicio de la aproximación, en el eje de la pista
const TD_Z = RW.z + RW.len / 2 - 25,
  APPROACH_Z = RW.z + RW.len / 2 + 900;

function ferryModel(type) {
  const g = new THREE.Group(),
    inner =
      type === 'apache'
        ? parked.clone(true)
        : type === 'a10'
          ? buildA10()
          : GROUND_TYPES.includes(type)
            ? buildArmor(type)
            : buildF14();
  if (type === 'apache') {
    // la copia del Apache aparcado: sin su sitio ni su giro en la base
    inner.position.set(0, 0, 0);
    inner.rotation.set(0, 0, 0);
  }
  g.add(inner);
  g.traverse(o => o.isMesh && (o.castShadow = false));
  scene.add(g);
  return { g, inner, rotor: inner.getObjectByName('rotor'), tail: inner.getObjectByName('tailRotor') };
}
// st: { pos: [x, y, z], yaw, speed, vy, phase, armor, ammo }
// model: el que ya vuela (el apoyo, support.js), para no construir otro
function addFerry(type, st, model = null) {
  const f = {
    ...(model ?? ferryModel(type)),
    type,
    pos: new THREE.Vector3(...st.pos),
    yaw: st.yaw,
    speed: st.speed ?? 0,
    vy: st.vy ?? 0,
    roll: 0,
    phase: st.phase ?? 'cruise',
    armor: st.armor ?? 100,
    ammo: st.ammo ?? null,
  };
  ferries.push(f);
  return f;
}
const ferryState = f => ({
  where: 'rtb',
  pos: [f.pos.x, f.pos.y, f.pos.z],
  yaw: f.yaw,
  speed: f.speed,
  vy: f.vy,
  phase: f.phase,
  armor: f.armor,
  ammo: f.ammo,
});
function ferryArrive(f) {
  scene.remove(f.g);
  ferries.splice(ferries.indexOf(f), 1);
  fleet[f.type] = { where: 'base' };
  flashMsg(`${AC_SHORT[f.type]} EN LA BASE · REPARADO Y REARMADO`, C.grn, 2.5);
}

function ferryStep(dt) {
  for (let i = ferries.length - 1; i >= 0; i--) {
    const f = ferries[i];
    if (f.type === 'apache') heliFerry(f, dt);
    else if (GROUND_TYPES.includes(f.type)) groundFerry(f, dt);
    else planeFerry(f, dt);
    if (!ferries.includes(f)) continue;
    f.g.position.copy(f.pos);
    f.g.rotation.y = f.yaw;
    f.inner.rotation.z = f.roll;
    if (f.rotor) f.rotor.rotation.y += dt * 28;
    if (f.tail) f.tail.rotation.x += dt * 45;
  }
}
// Apache: sube a la altura de crucero, va recto al helipuerto y se posa
function heliFerry(f, dt) {
  const F = FERRY.apache,
    dx = BASE.x - f.pos.x,
    dz = BASE.z - f.pos.z,
    d = Math.hypot(dx, dz);
  const pad = BASE_Y + 1.5;
  const want = d < 30 ? pad : Math.max(BASE_Y, 0) + F.alt;
  const sp = Math.min(F.cruise, d * 0.5 + (d < 3 ? 0 : 1));
  if (d > 0.5) {
    f.pos.x += (dx / d) * sp * dt;
    f.pos.z += (dz / d) * sp * dt;
    if (d > 8) f.yaw = angleTo(f.yaw, Math.atan2(-dx, -dz), 1.2 * dt);
  }
  // sin pasar entre los obstáculos: antes de avanzar a ras, sube
  const floor = groundHeightAt(f.pos.x, f.pos.z, 6) + 8;
  f.pos.y = THREE.MathUtils.damp(f.pos.y, d < 30 ? want : Math.max(want, floor), d < 30 ? 1.2 : 0.8, dt);
  f.roll = THREE.MathUtils.damp(f.roll, 0, 3, dt);
  f.speed = sp;
  if (d < 1 && f.pos.y < pad + 0.15) ferryArrive(f);
}
// blindados: por tierra hasta su parque; si se queda atascado mucho rato (más de 60 s), lo recoge una grúa
// (llega igualmente)
function groundFerry(f, dt) {
  const moved = driveToward(f, DEPOT.x, DEPOT.z, FERRY[f.type].cruise, dt);
  f.stuckT = moved ? 0 : (f.stuckT ?? 0) + dt;
  const w = f.inner.userData.wheels;
  if (w) for (const x of w) x.rotation.x -= (f.speed * dt) / 0.35;
  if (Math.hypot(DEPOT.x - f.pos.x, DEPOT.z - f.pos.z) < 4 || f.stuckT > 60) ferryArrive(f);
}
// aviones: al inicio de la aproximación por el sur, luego en el eje de la pista bajando hasta la toma,
// y rodando hasta parar. Si llega mal alineado, da otra vuelta.
function planeFerry(f, dt) {
  const F = FERRY[f.type];
  let tx, tz, ty;
  if (f.phase === 'cruise') {
    tx = RW.x;
    tz = APPROACH_Z;
    ty = RW.y + F.alt;
    if (Math.hypot(tx - f.pos.x, tz - f.pos.z) < 160) f.phase = 'final';
    f.speed = THREE.MathUtils.damp(f.speed, F.cruise, 0.6, dt);
  } else if (f.phase === 'final') {
    // persecución de un punto del eje 120 m por delante; la senda baja hacia la toma
    tx = RW.x;
    tz = Math.min(f.pos.z, APPROACH_Z) - 120;
    ty = RW.y + 1.1 + Math.max(0, f.pos.z - TD_Z) * 0.055;
    f.speed = THREE.MathUtils.damp(f.speed, F.land, 0.5, dt);
    const off = Math.abs(f.pos.x - RW.x),
      north = Math.cos(f.yaw) > 0.9; // rumbo al norte (hacia -z)
    if (f.pos.z < TD_Z + 250 && (off > 12 || !north)) f.phase = 'cruise'; // frustrada: otra vuelta
    if (f.pos.z <= TD_Z + 10 && f.pos.y < RW.y + 2 && off < 6) {
      f.phase = 'roll';
      f.pos.y = RW.y + 1.1;
    }
  }
  if (f.phase === 'roll') {
    f.speed = Math.max(0, f.speed - 14 * dt);
    f.yaw = angleTo(f.yaw, 0, 0.5 * dt);
    f.pos.x = THREE.MathUtils.damp(f.pos.x, RW.x, 2, dt);
    f.pos.z -= f.speed * dt;
    f.roll = THREE.MathUtils.damp(f.roll, 0, 4, dt);
    if (f.speed < 0.5) ferryArrive(f);
    return;
  }
  const want = Math.atan2(-(tx - f.pos.x), -(tz - f.pos.z)),
    turn = THREE.MathUtils.clamp(
      THREE.MathUtils.euclideanModulo(want - f.yaw + Math.PI, Math.PI * 2) - Math.PI,
      -F.turn * dt,
      F.turn * dt,
    );
  f.yaw += turn;
  f.roll = THREE.MathUtils.damp(f.roll, (turn / dt / F.turn) * 0.9, 2, dt);
  f.pos.x -= Math.sin(f.yaw) * f.speed * dt;
  f.pos.z -= Math.cos(f.yaw) * f.speed * dt;
  // altura: hacia la de la senda (o la de crucero), nunca por debajo de los obstáculos ni del mar
  f.vy = THREE.MathUtils.clamp((ty - f.pos.y) * 0.8, -12, 14);
  f.pos.y += f.vy * dt;
  // sobre la pista, la pista; fuera, por encima de árboles, edificios y del casco del portaaviones
  const floor = onRunwayAt(f.pos.x, f.pos.z)
    ? RW.y + 1.1
    : groundHeightAt(f.pos.x, f.pos.z, 4) + (f.phase === 'final' ? 2 : 6);
  f.pos.y = Math.max(f.pos.y, floor);
}
