// APACHE · A-10 — Eventos dinámicos: refuerzos enemigos y contraataque a la base
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ EVENTOS DINÁMICOS
// → requirements.md §9.4 Eventos dinámicos (misiones)
// Durante la misión el enemigo reacciona:
//  · Refuerzos: un camión sale del norte con una escuadra hacia una zona que has limpiado (de
//    preferencia, la de unos rehenes que esperan al Black Hawk) y la descarga allí: la zona vuelve
//    a estar caliente.
//    En difícil, con un tanque de escolta.
//  · Contraataque: una vez por misión, dos tanques (tres en difícil) y un camión con infantería
//    avanzan hacia la base y se plantan delante. Mientras haya enemigos cerca, en la base no se
//    rearma ni despega el Black Hawk.
//  · Incursión: D().wave helicópteros salen 1 km al norte de donde estás y vienen a por ti.
//  · SAM emergente: una lanzadera SAM con un antiaéreo se despliega junto a una posición enemiga
//    lejana: la defensa antiaérea vuelve a estar en pie.
// El calendario y el número de eventos dependen de la dificultad (D().ev, D().evMax).
// Las unidades nuevas cuentan para los objetivos (hay que destruirlas también). Cada aparición se
// guarda como «spec» para recrearla tras un cambio de aeronave (ver swapAircraft).
const EV_FIRST = 0.8, // el primer evento llega a EV_FIRST × el mínimo de D().ev
  COUNTER_T = 150, // s de misión antes de que pueda haber contraataque
  RAID_D = 1000, // m al norte de ti de donde sale la incursión
  BASE_THREAT_R = 240; // enemigos armados a esta distancia de la base: base bajo ataque
const events = { t: D().ev[0] * EV_FIRST, n: 0, counter: false, specs: [] };
let nextSite = Math.max(0, ...targets.map(t => t.site ?? 0)) + 1;

// en la isla: lleva p hacia el centro hasta que está en tierra, a 8 m o más de la orilla
function ashore(p) {
  if (!SC.island) return;
  for (let i = 0; i < 200 && inWater(p.x, p.z, 8); i++) {
    const dx = ISLAND.x - p.x,
      dz = ISLAND.z - p.z,
      d = Math.hypot(dx, dz) || 1;
    p.x += (dx / d) * 10;
    p.z += (dz / d) * 10;
  }
}
// crea las unidades de una spec (coordenadas de mundo) y las registra; devuelve los objetivos nuevos
function spawnSpec(spec) {
  if (spec.make !== 'heli') {
    ashore(spec); // en la isla, nada que ruede o ande aparece en el mar ni va a él
    if (spec.goal) ashore(spec.goal);
  }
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
    t.home?.set(gp.x, t.home.y, gp.z); // se queda allí (sus coberturas y su patrulla, alrededor)
    if (t.spec.unload) unload(t);
    return;
  }
  // con el río por medio, por el puente (bridgeWay, armor.js)
  const w = bridgeWay(gp.x, gp.z, g.x, g.z),
    wx = w ? w.x - gp.x : dx,
    wz = w ? w.z - gp.z : dz,
    wd = Math.hypot(wx, wz) || 1;
  gp.x += (wx / wd) * t.speed * dt;
  gp.z += (wz / wd) * t.speed * dt;
  t.group.rotation.y = angleTo(t.group.rotation.y, Math.atan2(-wx, -wz), 1.2 * dt);
}
// el camión de refuerzos llega: baja la escuadra
function unload(t) {
  t.spec.unload = false;
  const gp = t.group.position;
  // (spawnSpec quiere la x sin reflejar: MX la refleja al crearlos)
  spawnSpec({ make: 'squad', n: 4, x: (gp.x + 6) * MX, z: gp.z + 4, grp: t.spec.grp, site: t.spec.site });
  if (Math.hypot(gp.x - S.pos.x, gp.z - S.pos.z) < 700) flashMsg('LOS REFUERZOS HAN DESEMBARCADO', C.red, 3);
}
// punto de salida: al norte del destino, dentro del mapa
const northOf = (x, z, dist) => ({
  x: THREE.MathUtils.clamp(x + rv(160), -HALF + 60, HALF - 60),
  z: Math.max(-HALF + 50, z - dist),
});
// lo mismo para los que van por tierra: si al norte hay agua (la isla se acaba), el rumbo más próximo al
// norte que la tenga firme (con sitio para la columna) y, si no hay ninguno, más cerca
function landFrom(x, z, dist) {
  const p = northOf(x, z, dist);
  if (!inWater(p.x, p.z, 50)) return p;
  for (let k = dist; k > 100; k -= 100)
    for (let a = 0.2; a < 2; a += 0.2)
      for (const s of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
        const q = { x: x + Math.sin(a * s) * k, z: z - Math.cos(a * s) * k };
        if (Math.abs(q.x) < HALF - 60 && q.z > -HALF + 50 && q.z < ENEMY_MAX_Z && !inWater(q.x, q.z, 50)) return q;
      }
  return p;
}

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
  const from = landFrom(dest.x, dest.z, 450),
    site = nextSite++;
  const goal = { x: dest.x + rv(15), z: dest.z + rv(15) };
  spawnSpec({ make: 'truck', x: from.x, z: from.z, rot: 0, goal, unload: true, grp: 'reinf', site });
  if (settings.diff === 2)
    spawnSpec({
      make: 'tank',
      x: from.x + 18,
      z: from.z + 15,
      rot: 0,
      goal: { x: goal.x + 18, z: goal.z - 10 },
      grp: 'reinf',
      site,
    });
  flashMsg('REFUERZOS ENEMIGOS EN CAMINO · INTERCEPTA EL CAMIÓN', C.red, 4);
  beep(330, 0.25, 'sawtooth', 0.04);
  return true;
}
function counterattack() {
  events.counter = true;
  const site = nextSite++,
    stop = { x: BASE.x + rv(40), z: BASE.z - 190 };
  const from = landFrom(stop.x, stop.z, 520);
  for (const dx of settings.diff === 2 ? [-24, 0, 24] : [-14, 14])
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
  return true;
}
// incursión: helicópteros que vienen a por ti (no con el F-14, ni si estás en la base)
function heliRaid() {
  if (F14 || S.dead || Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < SAFE_RADIUS * 1.5) return false;
  const site = nextSite++,
    from = northOf(S.pos.x, S.pos.z, RAID_D),
    home = { x: S.pos.x, z: S.pos.z };
  for (let i = 0; i < D().wave; i++)
    for (const h of spawnSpec({ make: 'heli', x: from.x + i * 40, z: from.z, rot: 0, grp: 'reinf', site, home }))
      alertUnit(h);
  flashMsg('HELICÓPTEROS ENEMIGOS SE ACERCAN DESDE EL NORTE', C.red, 4);
  beep(330, 0.25, 'sawtooth', 0.04);
  return true;
}
// SAM emergente: lanzadera y antiaéreo junto a una posición enemiga de tierra a más de 450 m de ti
function samPopup() {
  const hosts = targets.filter(
    t =>
      t.alive &&
      !t.air &&
      !t.speed &&
      ['sam', 'antiaéreo', 'tanque', 'radar', 'edificio'].includes(t.kind) &&
      Math.hypot(t.group.position.x - S.pos.x, t.group.position.z - S.pos.z) > 450,
  );
  if (!hosts.length) return false;
  const gp = hosts[(Math.random() * hosts.length) | 0].group.position,
    p = freeSpot(gp.x, gp.z, 40, 80, gp, 120);
  if (!p) return false;
  const site = nextSite++;
  spawnSpec({ make: 'sam', x: p.x, z: p.z, rot: Math.random() * 6.28, grp: 'reinf', site });
  const q = freeSpot(p.x, p.z, 18, 30, p, 40);
  if (q) spawnSpec({ make: 'aa', x: q.x, z: q.z, rot: Math.random() * 6.28, grp: 'reinf', site });
  flashMsg('EL ENEMIGO DESPLIEGA UNA NUEVA LANZADERA SAM', C.red, 4);
  beep(330, 0.25, 'sawtooth', 0.04);
  return true;
}
// tipos de evento con su peso; ok: si puede ocurrir ahora
const EVENT_KINDS = [
  { w: 3, run: reinforce },
  { w: 2, run: heliRaid },
  { w: 2, run: samPopup },
  { w: 2, run: counterattack, ok: () => !SC.carrier && !events.counter && missionTime > COUNTER_T },
];
// enemigos armados cerca de la base (no se rearma ni despega el Black Hawk)
const baseUnderAttack = () =>
  targets.some(
    t =>
      t.alive &&
      SHOOTERS.has(t.kind) &&
      Math.hypot(t.group.position.x - BASE.x, t.group.position.z - BASE.z) < BASE_THREAT_R,
  );

function eventsStep(dt) {
  if (!MISSION || MISSION.free || missionDone || events.n >= D().evMax) return;
  if ((events.t -= dt) > 0) return;
  const [a, b] = D().ev;
  events.t = a + Math.random() * (b - a);
  // a suertes según el peso; si el elegido no puede, se prueba otro
  // (en el portaaviones no hay contraataque: la base está en el mar)
  const kinds = EVENT_KINDS.filter(k => !k.ok || k.ok());
  while (kinds.length) {
    let r = Math.random() * kinds.reduce((s, k) => s + k.w, 0),
      i = 0;
    while ((r -= kinds[i].w) > 0) i++;
    if (kinds[i].run()) {
      events.n++;
      return;
    }
    kinds.splice(i, 1);
  }
}
