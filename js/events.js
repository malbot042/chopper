// APACHE · A-10 — Eventos dinámicos: refuerzos enemigos y contraataque a la base
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ EVENTOS DINÁMICOS
// → requirements.md §9.4 Eventos dinámicos (misiones)
// Durante la misión el enemigo reacciona:
//  · Refuerzos: un camión sale del norte con una escuadra hacia una zona que has limpiado (de
//    preferencia, la de unos rehenes que esperan al Black Hawk) y la descarga allí: la zona vuelve
//    a estar caliente.
//  · Contraataque: una vez por misión, dos tanques y un camión con infantería avanzan hacia la base
//    y se plantan delante. Mientras haya enemigos cerca, en la base no se rearma ni despega el
//    Black Hawk.
// Las unidades nuevas cuentan para los objetivos (hay que destruirlas también). Cada aparición se
// guarda como «spec» para recrearla tras un cambio de aeronave (ver swapAircraft).
const EV_FIRST = 110, // s hasta el primer evento
  EV_EVERY = [120, 170], // s entre eventos (por la dificultad: D().rate)
  EV_MAX = 4,
  BASE_THREAT_R = 240; // enemigos armados a esta distancia de la base: base bajo ataque
const events = { t: EV_FIRST, n: 0, counter: false, specs: [] };
let nextSite = Math.max(0, ...targets.map(t => t.site ?? 0)) + 1;

// crea las unidades de una spec (coordenadas de mundo) y las registra; devuelve los objetivos nuevos
function spawnSpec(spec) {
  const n0 = targets.length,
    ux = spec.x * MX; // los make* aplican MX
  if (spec.make === 'tank') makeTank(ux, spec.z, spec.rot * MX);
  else if (spec.make === 'truck') makeTruck(ux, spec.z, spec.rot * MX);
  else if (spec.make === 'squad') makeSquad(ux, spec.z, spec.n);
  else if (spec.make === 'aa') makeAA(ux, spec.z, spec.rot * MX);
  else if (spec.make === 'sam') makeSAM(ux, spec.z, spec.rot * MX);
  else if (spec.make === 'heli') makeHeli(ux, spec.z, spec.rot * MX);
  const made = targets.slice(n0);
  for (const t of made) {
    Object.assign(t, { grp: spec.grp, site: spec.site, home: t.group.position.clone(), spec });
    if (spec.home) t.home.set(spec.home.x, t.home.y, spec.home.z); // helicópteros de refuerzo: su zona (tactics.js)
    if (spec.goal) Object.assign(t, { mover: { ...spec.goal }, speed: spec.make === 'tank' ? 5 : 8 });
  }
  events.specs.push(spec);
  return made;
}
// avance de una unidad en marcha hacia su destino (lo llama el bucle de vehículos de weaponsStep)
function moverStep(t, dt) {
  const gp = t.group.position,
    g = t.mover,
    dx = g.x - gp.x,
    dz = g.z - gp.z,
    d = Math.hypot(dx, dz);
  if (d < 4) {
    t.mover = null;
    t.speed = 0;
    t.spec.goal = null;
    if (t.spec.unload) unload(t);
    return;
  }
  gp.x += (dx / d) * t.speed * dt;
  gp.z += (dz / d) * t.speed * dt;
  t.group.rotation.y = angleTo(t.group.rotation.y, Math.atan2(-dx, -dz), 1.2 * dt);
}
// el camión de refuerzos llega: baja la escuadra
function unload(t) {
  t.spec.unload = false;
  const gp = t.group.position;
  spawnSpec({ make: 'squad', n: 4, x: gp.x + 6, z: gp.z + 4, grp: t.spec.grp, site: t.spec.site });
  if (Math.hypot(gp.x - S.pos.x, gp.z - S.pos.z) < 700) flashMsg('LOS REFUERZOS HAN DESEMBARCADO', C.red, 3);
}
// punto de salida: al norte del destino, dentro del mapa
const northOf = (x, z, dist) => ({
  x: THREE.MathUtils.clamp(x + rv(160), -HALF + 60, HALF - 60),
  z: Math.max(-HALF + 50, z - dist),
});

function reinforce() {
  // destino: unos rehenes que esperan con la zona despejada, si no, un grupo ya destruido
  const hostSites = typeof pendingSites === 'function' ? pendingSites().filter(s => !s.hot) : [];
  let dest = hostSites[(Math.random() * hostSites.length) | 0];
  if (!dest) {
    const dead = [...new Set(targets.filter(t => t.site !== undefined && t.grp !== 'reinf').map(t => t.site))].filter(
      site => targets.filter(t => t.site === site).every(t => !t.alive || t.kind === 'rehén'),
    );
    const site = dead[(Math.random() * dead.length) | 0];
    if (site === undefined) return false;
    const u = targets.filter(t => t.site === site);
    dest = {
      x: u.reduce((a, t) => a + t.group.position.x, 0) / u.length,
      z: u.reduce((a, t) => a + t.group.position.z, 0) / u.length,
    };
  }
  const from = northOf(dest.x, dest.z, 450),
    site = nextSite++;
  const goal = { x: dest.x + rv(15), z: dest.z + rv(15) };
  spawnSpec({ make: 'truck', x: from.x, z: from.z, rot: 0, goal, unload: true, grp: 'reinf', site });
  flashMsg('REFUERZOS ENEMIGOS EN CAMINO · INTERCEPTA EL CAMIÓN', C.red, 4);
  beep(330, 0.25, 'sawtooth', 0.04);
  return true;
}
function counterattack() {
  events.counter = true;
  const site = nextSite++,
    stop = { x: BASE.x + rv(40), z: BASE.z - 190 };
  const from = northOf(stop.x, stop.z, 520);
  for (const dx of [-14, 14])
    spawnSpec({
      make: 'tank',
      x: from.x + dx,
      z: from.z,
      rot: 0,
      goal: { x: stop.x + dx, z: stop.z },
      grp: 'reinf',
      site,
    });
  spawnSpec({
    make: 'truck',
    x: from.x,
    z: from.z - 20,
    rot: 0,
    goal: { x: stop.x, z: stop.z - 12 },
    unload: true,
    grp: 'reinf',
    site,
  });
  flashMsg('¡CONTRAATAQUE! BLINDADOS AVANZAN HACIA LA BASE', C.red, 5);
  [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'sawtooth', 0.045), i * 160));
}
// enemigos armados cerca de la base (no se rearma ni despega el Black Hawk)
const baseUnderAttack = () =>
  targets.some(
    t =>
      t.alive &&
      SHOOTERS.has(t.kind) &&
      Math.hypot(t.group.position.x - BASE.x, t.group.position.z - BASE.z) < BASE_THREAT_R,
  );

function eventsStep(dt) {
  if (!MISSION || MISSION.free || missionDone || events.n >= EV_MAX) return;
  if ((events.t -= dt) > 0) return;
  events.t = (EV_EVERY[0] + Math.random() * (EV_EVERY[1] - EV_EVERY[0])) * D().rate;
  // (en el portaaviones no hay contraataque: la base está en el mar)
  const done =
    !SC.carrier && !events.counter && missionTime > 200 && Math.random() < 0.4 ? (counterattack(), true) : reinforce();
  if (done) events.n++;
}
