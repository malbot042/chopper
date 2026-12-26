// APACHE · A-10 — Fuego enemigo, IA, misiles SAM, bengalas y blindaje del jugador
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ FUEGO ENEMIGO Y BLINDAJE DEL JUGADOR
// → requirements.md §7.1 Unidades de tierra · §5.4 Daños y derribo
Object.assign(S, { armor: 100, dead: false, deadTimer: 0 });
let hitFlash = 0,
  threat = false,
  bandit = false, // un caza enemigo en combate (fighters.js)
  warnT = 0,
  spikeT = 0,
  losses = 0,
  dmgTaken = 0; // blindaje perdido en toda la misión (para la valoración)
const enemyTracerMat = new THREE.MeshBasicMaterial({ color: '#ff8a3a' });
const shellGeo = new THREE.BoxGeometry(0.22, 0.22, 1.4);
const enemyBullets = Array.from({ length: 140 }, () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.8), enemyTracerMat);
  m.visible = false;
  scene.add(m);
  return { m, vel: new THREE.Vector3(), life: 0, dmg: 0, shell: false };
});
const angleTo = (a, target, maxStep) => {
  const d = THREE.MathUtils.euclideanModulo(target - a + Math.PI, Math.PI * 2) - Math.PI;
  return a + THREE.MathUtils.clamp(d, -maxStep, maxStep);
};
const angleDiff = (a, b) => Math.abs(THREE.MathUtils.euclideanModulo(a - b + Math.PI, Math.PI * 2) - Math.PI);

// tgt: otro blanco ({ pos, vel, alive }, el Black Hawk aliado; con hy, la altura a la que apuntar, y
// hit(dmg), lo que pasa al darle: las tropas del desembarco y los enemigos a los que ellas disparan,
// ver landing.js); por defecto, tu aeronave. mat: color de la trazadora (por defecto, la enemiga)
// → requirements.md §12.2 De noche: luces de la aeronave (tecla H)
// de noche el enemigo te ve según tus luces (H, daylight.js): a oscuras, más tarde y apunta peor
// (r: alcance de detección, acc: dispersión del disparo)
const NIGHT_SIGHT = { day: { r: 1, acc: 1 }, dark: { r: 0.7, acc: 1.5 }, lit: { r: 1.15, acc: 1 } };
const nightSight = () => NIGHT_SIGHT[!isNight() ? 'day' : acLights.on ? 'lit' : 'dark'];
// alcance al que te ven y te disparan: el de la noche por el de la dificultad (D().see)
const sightR = () => nightSight().r * D().see;
function enemyShoot(from, speed, spread, dmg, shell = false, tgt = null, mat = null) {
  if (!tgt && trainPassive()) return; // entrenamiento pasivo: no te disparan (freeflight.js)
  if (!tgt && hiddenBySmoke(from.x, from.z)) return; // blindados: tras la cortina de humo no te ven (armor.js)
  const b = enemyBullets.find(b => b.life <= 0);
  if (!b) return;
  const tp = tgt ? tgt.pos : S.pos,
    vx = tgt ? tgt.vel.x : S.vel.x,
    vy = tgt ? tgt.vel.y : S.vy,
    vz = tgt ? tgt.vel.z : S.vel.z;
  const tt = from.distanceTo(tp) / speed; // apunta adelantándose al movimiento del blanco
  _v.set(
    tp.x + vx * tt * 0.8,
    tp.y + vy * tt * 0.8 + (tgt ? (tgt.hy ?? 1.8) : GROUND ? GP.hitY : 0.3),
    tp.z + vz * tt * 0.8,
  )
    .sub(from)
    .normalize();
  _v.x += rv(spread);
  _v.y += rv(spread);
  _v.z += rv(spread);
  b.m.geometry = shell ? shellGeo : tracerGeo;
  b.m.material = mat ?? enemyTracerMat;
  b.m.position.copy(from);
  b.vel.copy(_v.normalize()).multiplyScalar(speed);
  b.life = tt + 0.8;
  b.dmg = dmg;
  b.shell = shell;
  b.tgt = tgt;
  b.m.visible = true;
  emit(fire, from, _v.set(0, 0, 0), 0.06, shell ? 2.2 : 0.8, 0.3, 1, [1, 0.8, 0.4]);
}

// el A-10 va blindado: las balas y los misiles le hacen un 40 % menos de daño
let ARMOR_K;
onVehicle(() => (ARMOR_K = AIRCRAFT === 'a10' ? 0.6 : 1));
// → requirements.md §4.7 Blindados: M1A1 Abrams y M2 Bradley
// blindados: el factor depende de por dónde entra el impacto (frente, costado o trasera del casco) y las
// armas ligeras (menos de 5 de daño: fusiles, ametralladoras, cañones antiaéreos) apenas les hacen nada
function groundArmorK(dmg, from) {
  if (dmg < 5) return GP.armor.small;
  const a = angleDiff(Math.atan2(-(from.x - S.pos.x), -(from.z - S.pos.z)), S.yaw);
  return a < 0.8 ? GP.armor.front : a > 2.4 ? GP.armor.rear : GP.armor.side;
}
// from: punto del impacto (bala o misil), para saber qué parte de la aeronave recibe (damageZone, cockpit.js)
function hitPlayer(dmg, from = null) {
  if (S.dead) return;
  dmg *= D().dmg * (from ? (GROUND ? groundArmorK(dmg, from) : ARMOR_K) : 1); // el blindaje, contra balas y misiles; no al salirse de la pista
  S.armor -= dmg;
  const inf = inTraining() && settings.train.infArmor;
  if (inf) S.armor = 100; // blindaje infinito (freeflight.js): se nota el impacto, no el daño
  damageZone(dmg, from, !inf);
  dmgTaken += dmg;
  hitFlash = Math.min(1, hitFlash + 0.2 + dmg * 0.04);
  shake = Math.max(shake, 0.12 + dmg * 0.03);
  noise(0.09, 0.14, 4500, 1200);
  for (let i = 0; i < 5; i++)
    emit(fire, S.pos, randomDir(_v).multiplyScalar(8).add(S.vel), 0.25, 0.4, 0.1, 1, [1, 0.9, 0.5], [1, 0.4, 0.1], 15);
  if (S.armor <= 0 && !S.autorot) {
    S.armor = 0;
    // Apache con altura: el motor se para pero el rotor sigue girando (autorrotación); hay que posarlo
    if (!PLANE && !GROUND && S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0) > 8) {
      S.autorot = true;
      flashMsg('¡MOTOR PARADO! AUTORROTACIÓN · POSA EL APACHE DESPACIO', C.red, 4);
      [880, 660, 440].forEach((f, i) => setTimeout(() => beep(f, 0.2, 'square', 0.05), i * 150));
    } else playerDown();
  }
}
// → requirements.md §5.4 Daños y derribo
// derribado: explota y cuenta como derribo
function playerDown() {
  S.autorot = false;
  S.ditched = false;
  S.armor = 0;
  S.dead = true;
  S.deadTimer = 4;
  losses++;
  // con aeronaves limitadas (difícil, objectives.js): cuántas quedan
  const left = livesLeft();
  if (left > 0 && left < Infinity)
    flashMsg(
      (GROUND ? 'DESTRUIDO' : 'DERRIBADO') + (left > 1 ? ` · QUEDAN ${left} AERONAVES` : ' · QUEDA 1 AERONAVE'),
      C.red,
      3.5,
    );
  else if (GROUND) flashMsg('¡BLINDADO DESTRUIDO!', C.red, 3);
  explode(S.pos.clone(), 2.2, false);
  heli.visible = false;
  S.vel.set(0, 0, 0);
  S.vy = 0;
}
// autorrotación con éxito: el Apache queda en tierra, inservible, pero la tripulación se salva
// (no cuenta como derribo)
function emergencyLanding() {
  S.autorot = false;
  S.ditched = true;
  S.dead = true;
  S.deadTimer = 4;
  S.vel.set(0, 0, 0);
  S.vy = 0;
  flashMsg('ATERRIZAJE DE EMERGENCIA · TRIPULACIÓN A SALVO', C.grn, 4);
  beep(523, 0.3, 'triangle', 0.05);
}
// motor dañado (o sin combustible, fuelStep en flight.js): por debajo del 50 % de blindaje pierde potencia (hasta un 40 % menos a 0)
const engine = () => (S.autorot || S.fuel <= 0 ? 0 : S.armor >= 50 ? 1 : 0.6 + (S.armor / 50) * 0.4);
let damageSmokeT = 0;
// humo de avería: gris por debajo del 30 % de blindaje, negro y denso en autorrotación
function damageFx(dt) {
  if (S.dead || (S.armor >= 30 && !S.autorot) || (damageSmokeT -= dt) > 0) return;
  const k = S.autorot ? 1 : 1 - S.armor / 30;
  damageSmokeT = 0.09 - k * 0.05;
  heli.updateMatrixWorld();
  body.localToWorld(_w.set(0, GROUND ? 1.6 : 1.2, PLANE ? 3 : GROUND ? 1.8 : 1));
  const c = 0.45 - k * 0.3;
  emit(smoke, _w, _v.set(rv(1), 1.5, rv(1)).addScaledVector(S.vel, 0.2), 1.6 + k, 1 + k, 3 + k * 2, 0.6, [c, c, c]);
  if (k > 0.5 && Math.random() < 0.3)
    emit(fire, _w, _v.set(rv(1), 1, rv(1)), 0.2, 0.8, 0.3, 1, [1, 0.8, 0.4], [1, 0.3, 0.1]);
}
function respawn() {
  Object.assign(S, {
    dead: false,
    autorot: false,
    ditched: false,
    armor: 100,
    fuel: 1,
    throttle: null,
    vy: 0,
    yaw: 0,
    yawVel: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    onGround: PLANE || GROUND,
    tyaw: 0,
    gunEl: 0,
    losEl: 0,
    recoil: 0,
    towUp: 0,
    towMag: 2,
    towReload: 0,
  });
  S.pos.copy(START);
  S.vel.set(0, 0, 0);
  Object.assign(ammo, AMMO_MAX);
  resetDamage();
  resetGear();
  heli.visible = true;
  beep(440, 0.15, 'square', 0.05, 880);
}

const _w = new THREE.Vector3();
function heliStep(t, dt, dist, yawTo, safe) {
  const gp = t.group.position;
  t.rotor.rotation.y += dt * 30;
  t.tail.rotation.x += dt * 45;
  // con la aeronave cerca (y fuera de la base) la rodea a ~110 m (o, con otro helicóptero, se pone
  // delante o detrás de ella: tactics.js); alertado, va a buscarla donde la vieron (sin alejarse más de
  // HELI_HUNT m de su zona); si no, patrulla en círculo
  const engage = !S.dead && !safe && dist < 320 * sightR() && sees(t, 0, dt);
  t.engaged = engage;
  if (engage) spotted(t);
  const hunt =
    !engage && t.alert > 0 && !safe && Math.hypot(t.alertPos.x - t.home.x, t.alertPos.z - t.home.z) < HELI_HUNT;
  t.ang += dt * (engage ? 0.3 : 0.15);
  const slot = engage ? heliSlot(t) : null,
    cx = engage ? S.pos.x : hunt ? t.alertPos.x : t.home.x,
    cz = engage ? S.pos.z : hunt ? t.alertPos.z : t.home.z,
    R = engage ? 110 : hunt ? 70 : 140;
  const hx = (slot ? slot.x : cx + Math.cos(t.ang) * R) - gp.x,
    hz = (slot ? slot.z : cz + Math.sin(t.ang) * R) - gp.z,
    hd = Math.hypot(hx, hz) || 1,
    sp = Math.min(24, hd * 0.6);
  t.vx = THREE.MathUtils.damp(t.vx, (hx / hd) * sp, 1.2, dt);
  t.vz = THREE.MathUtils.damp(t.vz, (hz / hd) * sp, 1.2, dt);
  gp.x += t.vx * dt;
  gp.z += t.vz * dt;
  const floor = groundHeightAt(gp.x, gp.z, 4) + 12;
  gp.y = Math.max(floor, THREE.MathUtils.damp(gp.y, engage ? Math.max(18, S.pos.y + 6) : t.alt, 0.8, dt));
  t.group.rotation.y = angleTo(t.group.rotation.y, engage ? yawTo : Math.atan2(-t.vx, -t.vz), 1.4 * dt);
  // morro abajo al avanzar e inclinación en los giros
  const c = Math.cos(t.group.rotation.y),
    sn = Math.sin(t.group.rotation.y);
  const fwdV = -t.vx * sn - t.vz * c,
    sideV = t.vx * c - t.vz * sn;
  t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, -fwdV * 0.007, 3, dt);
  t.body.rotation.z = THREE.MathUtils.damp(t.body.rotation.z, -sideV * 0.01, 3, dt);
  t.mark.position.y = 0.07 + terrainH(gp.x, gp.z) - gp.y; // el aro rojo se queda en el suelo, bajo el helicóptero
  const dist3 = Math.hypot(dist, S.pos.y - gp.y);
  if (engage && dist3 < 230 * sightR()) {
    threat = true;
    if ((t.fireCd -= dt) <= 0 && angleDiff(t.group.rotation.y, yawTo) < 0.3) {
      t.burst = 7;
      t.fireCd = (3 + Math.random() * 2) * D().rate;
    }
  }
  // contra un blindado, además, un misil contracarro cada 10–14 s
  if (GROUND && engage && dist3 < 450 * sightR() && !trainPassive() && (t.atgmCd = (t.atgmCd ?? 4) - dt) <= 0) {
    t.atgmCd = (10 + Math.random() * 4) * D().rate;
    if (!lineOfSight(gp, gp.y)) t.atgmCd = 1; // a cubierto (rocas, edificios): espera a verte
    t.group.updateMatrixWorld(true);
    launchAtgm(t.body.localToWorld(new THREE.Vector3(1.4, -0.6, -1.5)), 40, 85, 2.2, 30, 9);
  }
  if (t.burst > 0 && (t.burstT -= dt) <= 0) {
    t.burstT = 0.09;
    t.burst--;
    t.group.updateMatrixWorld(true);
    t.body.localToWorld(_w.set(0, -0.7, -4.3));
    enemyShoot(_w, 140, 0.05 * D().acc * nightSight().acc, 3);
    noise(0.05, 0.05 * THREE.MathUtils.clamp(1.4 - dist3 / 150, 0.3, 1), 2800, 900);
  }
}

// ---- Vuelo bajo frente a radares y misiles ----
// → requirements.md §7.1 Unidades de tierra · §7.2 Misiles enemigos y bengalas
// 1) Ocultación: un obstáculo (edificio, árbol…) entre la lanzadera y la aeronave le corta la vista.
// 2) Ecos del suelo: por debajo de LOW_AGL el radar ve peor: el alcance baja hasta la mitad (a 5 m)
//    y tarda más en fijar (hasta LOCK_LOW s); a 5 m o menos no te ve.
// 3) Los misiles que te persiguen pierden el blanco con probabilidad LOST_RATE/s × lo bajo que vas
//    (por debajo de LOW_AGL, más cuanto más cerca del suelo).
const LOW_AGL = 20,
  LOCK_LOW = 2.5,
  LOST_RATE = 0.2;
// → requirements.md §7.5 Aviso de radar: seguimiento y fijado
// Antes de lanzar un misil, la lanzadera SAM y el caza te siguen con el radar y te fijan (SAM_LOCK s
// la lanzadera, más volando bajo; el caza, fighters.js). spike guarda la peor amenaza del momento:
// lvl 1 te sigue, 2 te ha fijado (va a lanzar); t, la unidad; d, su distancia. Lo leen el detector
// (sensors.js), el HUD (airhud.js) y el toast (hud.js); los tonos suenan en enemiesStep.
const SAM_LOCK = 1.5;
const spike = { lvl: 0, t: null, d: 0, k: 0 },
  spikers = new Map(); // cada unidad que te sigue → su nivel (para el detector)
// k: progreso del fijado (0 a 1)
function paint(t, lvl, d, k = lvl > 1 ? 1 : 0) {
  spikers.set(t, lvl);
  if (lvl > spike.lvl || (lvl === spike.lvl && d < spike.d)) Object.assign(spike, { lvl, t, d, k });
}
// → requirements.md §7.4 Coordinación y tácticas
// alcances y tiempos de las tácticas de cada unidad (ver tactics.js): SAM sin / con
// radar, despliegue tras moverse y espera tras lanzar; antiaéreo: fracción del alcance a la que abre
// fuego y segundos sin verte hasta volver a callar; a qué distancia te ven tanques y soldados
const SAM_R = 480,
  SAM_R_RADAR = 600,
  SAM_SETUP = 2,
  SAM_MOVE = 1.5,
  AA_AMBUSH = 0.6,
  AA_QUIET = 10,
  HELI_HUNT = 900,
  RPG_R = 110, // los soldados con lanzacohetes, contra los blindados
  DEPOT_SAFE = 60; // radio sin fuego enemigo alrededor del parque de blindados
// a un blindado lo ven (y le disparan) desde mucho más lejos; alcance del cañón de los tanques: contra una
// aeronave, solo si vuela bajo y cerca; contra un blindado, TANK_GUN_R m con línea de tiro libre
let TANK_SEE, SOLDIER_SEE, TANK_GUN_R;
onVehicle(() => {
  TANK_SEE = GROUND ? 450 : 150;
  SOLDIER_SEE = GROUND ? 160 : 90;
  TANK_GUN_R = GROUND ? 380 : 75;
});
// el alcance de cada enemigo contra lo que llevas ahora, en m (0: no dispara), con la dificultad y la
// noche (sightR): el que usa enemiesStep. Para las etiquetas del HUD (airhud.js) y tu mapa (command.js)
function enemyRange(t) {
  const k = sightR();
  if (t.kind === 'sam') return (radarUp() ? SAM_R_RADAR : SAM_R) * k;
  if (t.kind === 'antiaéreo') return (radarUp() ? 115 : 70) * k;
  if (t.kind === 'tanque') return TANK_GUN_R * k;
  if (t.kind === 'helicóptero') return (GROUND ? 450 : 230) * k;
  if (t.kind === 'soldado') return (GROUND && t.rpg ? RPG_R : 48) * k;
  return 0;
}
const playerAgl = () => S.pos.y - groundHeightAt(S.pos.x, S.pos.z, 0);
// 0 a LOW_AGL o más, 1 pegado al suelo (a 5 m)
const lowK = () => THREE.MathUtils.clamp((LOW_AGL - playerAgl()) / (LOW_AGL - 5), 0, 1);
// ¿ve desde p (a la altura h) la aeronave? La corta un obstáculo duro más alto que la línea o un bosque
// (dos árboles o más; uno suelto no oculta: sightBlocked, flight.js). Muestras cada 6 m, sin contar los
// primeros 8 m (la propia lanzadera) ni los últimos 4. Contra un blindado, hasta su torreta
// (GP.hitY + 0,5 m), cada 2 m (para no saltarse las rocas) y sin contar los primeros 3 m
function lineOfSight(p, h) {
  const ty = S.pos.y + (GROUND ? GP.hitY + 0.5 : 0);
  return GROUND
    ? !sightBlocked(p.x, p.z, h, S.pos.x, S.pos.z, ty, 2, 3, 3)
    : !sightBlocked(p.x, p.z, h, S.pos.x, S.pos.z, ty, 6, 8, 4);
}
// → requirements.md §7.1 Unidades de tierra
// ¿te ve la unidad t, con los ojos a h m sobre su base? Como el SAM, no a través de rocas, edificios ni
// bosque (lineOfSight). Quien llama solo lo pregunta a menos de su alcance; se mira cada 0,25 s
function sees(t, h, dt) {
  if ((t.seeT = (t.seeT ?? 0) - dt) <= 0) {
    t.seeT = 0.25;
    t.sees = lineOfSight(t.group.position, t.group.position.y + h);
  }
  return t.sees;
}

// ---- Misiles SAM y bengalas ----
// → requirements.md §7.2 Misiles enemigos y bengalas
const samMissiles = [],
  flares = [];
// → requirements.md §7.1 Unidades de tierra
// contra los blindados: misil contracarro de un helicóptero o cohete (RPG) de un soldado, desde pos hacia
// tu blindado. speed y max: velocidad inicial y máxima; turn: cuánto corrige (el RPG casi nada); dmg; life
function launchAtgm(pos, speed, max, turn, dmg, life) {
  if (S.dead || hiddenBySmoke(pos.x, pos.z)) return;
  const obj = new THREE.Group();
  samMissileMesh(obj);
  obj.scale.setScalar(0.6);
  obj.position.copy(pos);
  scene.add(obj);
  const dir = _samTp
    .set(S.pos.x, S.pos.y + GP.hitY, S.pos.z)
    .sub(pos)
    .normalize()
    .clone();
  samMissiles.push({ obj, pos: pos.clone(), dir, speed, max, turn, dmg, life, decoy: null, tgt: null });
  noise(0.4, 0.1, 1100, 300);
  for (let i = 0; i < 6; i++)
    emit(smoke, pos, _v.set(rv(2), rv(1) + 0.5, rv(2)), 1.2, 0.8, 2.5, 0.55, [0.85, 0.84, 0.8]);
}
let flareCd = 0,
  samWarnT = 0;
const _samTp = new THREE.Vector3();
function launchSam(src, tgt = null) {
  if (!tgt && trainPassive()) return;
  src.updateMatrixWorld(true);
  const pos = src.getWorldPosition(new THREE.Vector3());
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(src.getWorldQuaternion(new THREE.Quaternion()));
  src.visible = false;
  const obj = new THREE.Group();
  samMissileMesh(obj);
  obj.position.copy(pos);
  scene.add(obj);
  samMissiles.push({ obj, pos, dir, speed: 30, life: 11, decoy: null, tgt });
  noise(0.6, 0.12, 700, 200);
  for (let i = 0; i < 10; i++) emit(smoke, pos, _v.set(rv(4), rv(2) + 1, rv(4)), 1.5, 1.2, 4, 0.6, [0.85, 0.84, 0.8]);
}
// X: suelta un par de bengalas; cada misil que te persigue puede irse tras ellas
function dropFlares() {
  if (GROUND) return dropSmoke(); // blindados: salva de humo (armor.js)
  if (S.dead || flareCd > 0 || ammo.flare <= 0) return;
  ammo.flare--;
  flareCd = 0.45;
  for (const k of [-1, 1]) {
    const vel = S.vel
      .clone()
      .multiplyScalar(0.4)
      .add(_v.set(k * 7 + rv(2), -3, rv(4)));
    flares.push({ pos: S.pos.clone().add(_v.set(0, -1.2, 0)), vel, life: 3.2 });
  }
  noise(0.25, 0.09, 2200, 500);
  for (const m of samMissiles)
    if (!m.tgt && !m.decoy && m.pos.distanceTo(S.pos) < 900 && Math.random() < D().flare)
      m.decoy = flares[flares.length - 1];
}
// en táctil las bengalas salen solas: una tanda cuando un misil se acerca (a AUTO_FLARE[0] m) y otra
// si sigue viniendo (a AUTO_FLARE[1] m). Con teclado o mando siguen siendo manuales (X).
const AUTO_FLARE = [480, 220];
function autoFlares() {
  if (!document.body.classList.contains('touch') || S.dead || ammo.flare <= 0) return;
  for (const m of samMissiles) {
    if (m.tgt || m.decoy) continue;
    const n = m.autoN ?? 0;
    if (n < AUTO_FLARE.length && m.pos.distanceTo(S.pos) < AUTO_FLARE[n]) {
      m.autoN = n + 1;
      flareCd = 0;
      dropFlares();
      return;
    }
  }
}
function samStep(dt) {
  autoFlares();
  flareCd -= dt;
  for (let i = flares.length - 1; i >= 0; i--) {
    const f = flares[i];
    f.life -= dt;
    f.vel.y -= 5 * dt;
    f.vel.multiplyScalar(1 - 0.6 * dt);
    f.pos.addScaledVector(f.vel, dt);
    emit(fire, f.pos, _v.set(0, 0, 0), 0.25, 1.6, 0.4, 1, [1, 1, 0.85], [1, 0.6, 0.2]);
    if (Math.random() < 0.5) emit(smoke, f.pos, _v.set(rv(0.5), 0.5, rv(0.5)), 1.4, 0.4, 1.8, 0.35, [0.9, 0.9, 0.88]);
    if (f.life <= 0) flares.splice(i, 1);
  }
  for (let i = samMissiles.length - 1; i >= 0; i--) {
    const m = samMissiles[i];
    m.life -= dt;
    m.speed = Math.min(m.max ?? 110, m.speed + 70 * dt); // max/turn/dmg: los misiles de los cazas (fighters.js)
    // tgt: misil contra el Black Hawk, que suelta bengalas solo (con éxito según la dificultad)
    // (blindados: al centro del vehículo, no al suelo)
    const tp = m.tgt
      ? m.tgt.alive
        ? _samTp.copy(m.tgt.pos).setY(m.tgt.pos.y + 1.8)
        : null
      : S.dead
        ? null
        : GROUND
          ? _samTp.copy(S.pos).setY(S.pos.y + GP.hitY)
          : S.pos;
    if (m.tgt && tp && !m.decoy && !m.tried && m.pos.distanceTo(tp) < 140) {
      m.tried = true;
      for (const k of [-1, 1])
        flares.push({
          pos: tp.clone(),
          vel: m.tgt.vel
            .clone()
            .multiplyScalar(0.4)
            .add(_v.set(k * 7, -3, rv(4))),
          life: 3.2,
        });
      if (Math.random() < D().flare * 0.75) m.decoy = flares[flares.length - 1];
    }
    // tonel del F-14 con el misil cerca: con bengalas en el aire casi seguro que se va tras ellas;
    // sin ellas, a veces pierde el blanco
    if (!m.tgt && tp && !m.decoy && !m.lost && !m.rolled && rolling() && m.pos.distanceTo(tp) < 220) {
      m.rolled = true;
      const fl = flares.filter(f => f.life > 1.5 && f.pos.distanceTo(tp) < 60);
      if (fl.length && Math.random() < 0.95) m.decoy = fl[fl.length - 1];
      else if (Math.random() < 0.35) m.lost = true;
    }
    // vuelo bajo: los ecos del suelo pueden hacerle perder el blanco (no a los que van a por el Black Hawk)
    if (!GROUND && !m.tgt && tp && !m.decoy && !m.lost && Math.random() < LOST_RATE * lowK() * dt) m.lost = true;
    const goal = m.decoy ? m.decoy.pos : m.lost ? null : tp;
    if (goal) m.dir.lerp(_v.copy(goal).sub(m.pos).normalize(), Math.min(1, (m.turn ?? 1.9) * dt)).normalize();
    m.pos.addScaledVector(m.dir, m.speed * dt);
    m.obj.position.copy(m.pos);
    m.obj.lookAt(m.pos.x + m.dir.x, m.pos.y + m.dir.y, m.pos.z + m.dir.z);
    m.obj.rotateY(Math.PI); // el modelo mira hacia -z
    _p.copy(m.pos).addScaledVector(m.dir, -2);
    emit(smoke, _p, _v.set(rv(0.5), rv(0.5) + 0.3, rv(0.5)), 2.2, 0.7, 3, 0.55, [0.92, 0.91, 0.88]);
    emit(fire, _p, _v.copy(m.dir).multiplyScalar(-10), 0.08, 1, 0.3, 1, [1, 0.85, 0.5], [1, 0.4, 0.1]);
    const ground = groundHeightAt(m.pos.x, m.pos.z, 0);
    const hit = !m.decoy && !m.lost && tp && m.pos.distanceTo(tp) < (GROUND ? 2.6 : 4.5);
    if (hit || m.pos.y < ground + 0.3 || m.life <= 0 || (m.decoy && m.pos.distanceTo(m.decoy.pos) < 4)) {
      if (hit) m.tgt ? bhHit(40) : hitPlayer(m.dmg ?? 32, m.pos);
      explode(m.pos.clone(), 1.4, false);
      scene.remove(m.obj);
      samMissiles.splice(i, 1);
    }
  }
  // → requirements.md §7.2 Misiles enemigos y bengalas
  // aviso: pitido mientras un misil te persigue, más rápido y agudo cuanto más cerca está el más próximo
  const near = samIncoming() ? Math.min(...samMissiles.filter(threatMissile).map(m => m.pos.distanceTo(S.pos))) : 0;
  if (near && (samWarnT -= dt) <= 0) {
    // en el F-14, donde los misiles de los cazas son continuos, un tono suave en vez del pitido metálico
    const c = THREE.MathUtils.clamp(near / 1200, 0, 1); // 0 encima, 1 lejos
    samWarnT = F14 ? 0.15 + 0.4 * c : 0.06 + 0.3 * c;
    if (F14) beep(900 + 500 * (1 - c), 0.07, 'sine', 0.02);
    else beep(1600 + 900 * (1 - c), 0.05, 'square', 0.035);
  }
}
const threatMissile = m => !m.decoy && !m.lost && !m.tgt; // un misil que te persigue a ti
const samIncoming = () => !S.dead && samMissiles.some(threatMissile);

function enemiesStep(dt) {
  // (S.away: en la vista de mando del modo Mando no estás en el campo, command.js)
  if (S.dead && !S.away && !missionFailed && (S.deadTimer -= dt) <= 0) respawn();
  threat = false;
  bandit = false;
  Object.assign(spike, { lvl: 0, t: null, d: 0, k: 0 });
  spikers.clear();
  tacticsStep(dt); // alertas, radar, refuerzos y parejas de helicópteros (tactics.js)
  // (blindados: también en su parque)
  const safe =
    Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < SAFE_RADIUS ||
    (GROUND && Math.hypot(S.pos.x - DEPOT.x, S.pos.z - DEPOT.z) < DEPOT_SAFE);
  // → requirements.md §3.2 Escenarios
  // lo que va por tierra, a la altura del suelo (el relieve, terrainH): suben y bajan las lomas
  for (const t of targets)
    if (t.alive && !t.air && !t.fighter && t.group.visible)
      t.group.position.y = terrainH(t.group.position.x, t.group.position.z);
  for (const t of targets) {
    if (!t.alive) continue;
    const gp = t.group.position;
    const dx = S.pos.x - gp.x,
      dz = S.pos.z - gp.z,
      // blindados tras su cortina de humo: para esta unidad, como si estuvieras lejísimos
      hid = hiddenBySmoke(gp.x, gp.z),
      dist = hid ? 1e9 : Math.hypot(dx, dz),
      dist3 = hid ? 1e9 : Math.hypot(dist, S.pos.y);
    const yawTo = Math.atan2(-dx, -dz); // mismo convenio que el rumbo del Apache
    if (t.fighter) {
      fighterStep(t, dt, safe);
      continue;
    }
    if (t.kind === 'helicóptero') {
      heliStep(t, dt, dist, yawTo, safe);
      continue;
    }
    if (safe && t.kind !== 'soldado') continue;

    if (t.kind === 'sam') {
      // gira el raíl hacia la aeronave y lanza un misil cada pocos segundos si la tiene a tiro: a más de 5 m
      // del suelo, sin obstáculos en medio (se mira cada 0,25 s) y, volando bajo, más cerca y tras fijarla.
      // Con el radar en pie alcanza más y el vuelo bajo le afecta la mitad; alertada, fija antes y apunta
      // ya hacia donde te vieron; tras lanzar cambia de sitio (tactics.js)
      const radar = radarUp(),
        R = (radar ? SAM_R_RADAR : SAM_R) * sightR(),
        low = lowK() * (radar ? 0.5 : 1);
      if ((t.losT = (t.losT ?? 0) - dt) <= 0 && dist3 < R) {
        t.losT = 0.25;
        t.los = lineOfSight(gp, gp.y + 3); // el raíl, 3 m sobre la lanzadera
      }
      if (t.dest) {
        // cambiando de sitio: raíl abajo, sin disparar; al llegar tarda SAM_SETUP s en desplegarse
        t.tracking = false;
        t.rail.rotation.x = THREE.MathUtils.damp(t.rail.rotation.x, 0, 3, dt);
        if (driveTo(t, 6, dt, 1)) {
          t.dest = null;
          t.setup = SAM_SETUP;
        }
        continue;
      }
      if (t.moveT > 0 && (t.moveT -= dt) <= 0) t.dest = freeSpot(gp.x, gp.z, 25, 40, t.home, 70, S.dead ? null : S.pos);
      if (t.setup > 0) t.setup -= dt;
      const inRange = !S.dead && playerAgl() > 5 && t.los && dist3 < R * (1 - 0.5 * low);
      t.tracking = inRange;
      if (inRange) spotted(t);
      t.lock = inRange ? (t.lock ?? 0) + dt : 0;
      t.dish.rotation.y += dt * 2.5;
      const aimYaw = inRange
        ? yawTo
        : t.alert > 0
          ? Math.atan2(-(t.alertPos.x - gp.x), -(t.alertPos.z - gp.z))
          : t.group.rotation.y;
      t.launcher.rotation.y = angleTo(t.launcher.rotation.y, aimYaw - t.group.rotation.y, 1.2 * dt);
      t.rail.rotation.x = THREE.MathUtils.damp(
        t.rail.rotation.x,
        inRange ? 0.35 + Math.atan2(S.pos.y, dist) : 0.45,
        2,
        dt,
      );
      if (t.missiles.every(m => !m.visible) && (t.reload += dt) > 18) {
        t.missiles.forEach(m => (m.visible = true));
        t.reload = 0;
      }
      // tiempo de fijado: base, más volando bajo; alertada, el 40 %
      const lockNeed = (SAM_LOCK + LOCK_LOW * low) * (t.alert > 0 ? 0.4 : 1);
      if (inRange) {
        threat = true;
        const ready = t.missiles.find(m => m.visible);
        // sin misil en el raíl, o desplegándose, solo te sigue
        const lk = Math.min(1, t.lock / lockNeed);
        paint(t, ready && !(t.setup > 0) && !trainPassive() && lk >= 1 ? 2 : 1, dist3, ready ? lk : 0);
        t.fireCd -= dt;
        if (
          t.fireCd <= 0 &&
          !(t.setup > 0) &&
          t.lock >= lockNeed &&
          ready &&
          angleDiff(t.launcher.rotation.y, yawTo - t.group.rotation.y) < 0.2
        ) {
          launchSam(ready);
          t.fireCd = (8 + Math.random() * 4) * D().sam;
          t.moveT = SAM_MOVE; // disparar y moverse
        }
      }
      continue;
    }

    if (t.kind === 'antiaéreo') {
      // emboscada: con el radar apagado (no sale en el detector) sigue en silencio a la aeronave hasta
      // tenerla a AA_AMBUSH × su alcance; entonces abre fuego, y no se calla hasta perderla AA_QUIET s
      supportMove(t, dt); // acudiendo en apoyo de otra zona, sin dejar de disparar (tactics.js)
      const guided = radarUp(),
        R = (guided ? 115 : 70) * sightR(),
        seen = !S.dead && dist3 < R && sees(t, 2.5, dt);
      if (seen) spotted(t);
      if (seen && (dist3 < R * AA_AMBUSH || t.hp < t.maxHp)) t.loud = AA_QUIET;
      else if (!seen && t.loud > 0) t.loud -= dt;
      t.silent = !(t.loud > 0);
      const inRange = seen && !t.silent;
      t.tracking = inRange;
      const want = seen
        ? yawTo - t.group.rotation.y
        : t.alert > 0
          ? Math.atan2(-(t.alertPos.x - gp.x), -(t.alertPos.z - gp.z)) - t.group.rotation.y
          : t.turret.rotation.y + 0.6;
      t.turret.rotation.y = angleTo(t.turret.rotation.y, want, 1.8 * dt);
      t.guns.rotation.x = THREE.MathUtils.damp(
        t.guns.rotation.x,
        seen ? Math.atan2(S.pos.y - gp.y - 2, dist) : 0.3,
        3,
        dt,
      );
      if (!t.silent) t.radar.rotation.y += dt * 4;
      if (inRange) {
        threat = true;
        const aimed = angleDiff(t.turret.rotation.y, yawTo - t.group.rotation.y) < 0.12;
        if ((t.fireCd -= dt) <= 0 && aimed) {
          t.burst = 9;
          t.fireCd = (3 + Math.random() * 1.5) * D().rate;
        }
      }
      if (t.burst > 0 && (t.burstT -= dt) <= 0) {
        t.burstT = 0.08;
        t.burst--;
        t.group.updateMatrixWorld(true);
        t.guns.localToWorld(_w.set(t.burst % 2 ? -0.5 : 0.5, 0, -1.9));
        enemyShoot(_w, 150, (guided ? 0.03 : 0.09) * D().acc * nightSight().acc, 3);
        noise(0.06, 0.06 * THREE.MathUtils.clamp(1.4 - dist3 / 120, 0.3, 1), 2600, 700);
      }
    } else if (t.kind === 'tanque') {
      if (holdFire(t)) {
        supportMove(t, dt); // emboscada: a su puesto y, allí, quieto y callado (tactics.js)
        continue;
      }
      const seen = !S.dead && dist3 < TANK_SEE * sightR() && sees(t, 2.2, dt); // desde la torreta
      if (seen) spotted(t);
      tankStep(t, dt, dist); // a cubierto y con humo (tactics.js)
      if (t.alert > 0 && dist3 >= TANK_GUN_R)
        t.turret.rotation.y = angleTo(
          t.turret.rotation.y,
          Math.atan2(-(t.alertPos.x - gp.x), -(t.alertPos.z - gp.z)) - t.group.rotation.y,
          0.7 * dt,
        );
      // solo si te ve (línea de tiro libre); a una aeronave, además, solo si vuela bajo
      const inRange =
        seen && !safe && dist3 < TANK_GUN_R * sightR() && (GROUND || S.pos.y - terrainH(S.pos.x, S.pos.z) < 14);
      if (inRange) {
        if (GROUND) threat = true;
        t.turret.rotation.y = angleTo(t.turret.rotation.y, yawTo - t.group.rotation.y, 0.7 * dt);
        if ((t.fireCd -= dt) <= 0 && angleDiff(t.turret.rotation.y, yawTo - t.group.rotation.y) < 0.08) {
          t.fireCd = (4.5 + Math.random() * 2) * D().rate;
          t.group.updateMatrixWorld(true);
          t.turret.localToWorld(_w.copy(t.muzzle));
          if (GROUND) enemyShoot(_w, 220, 0.006 * D().acc * nightSight().acc, 30, true);
          else enemyShoot(_w, 95, 0.015 * D().acc * nightSight().acc, 14, true);
          for (let i = 0; i < 8; i++)
            emit(smoke, _w, _v.set(rv(2), 1 + Math.random(), rv(2)), 1.2, 1, 3, 0.5, [0.7, 0.68, 0.62]);
          noise(0.5, 0.25 * THREE.MathUtils.clamp(1.4 - dist3 / 100, 0.3, 1), 900, 80);
        }
      }
    } else if (t.kind === 'soldado') {
      if (holdFire(t)) {
        if (supportMove(t, dt)) continue;
        for (const leg of t.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
        continue;
      }
      const seen = !S.dead && !safe && dist3 < SOLDIER_SEE * sightR() && sees(t, 1.5, dt);
      if (seen) spotted(t);
      if (supportMove(t, dt)) continue; // corre a apoyar otra zona (tactics.js)
      const engaged = seen && dist3 < 48 * sightR();
      // contra un blindado, uno de cada tres lleva lanzacohetes (RPG): dispara cada 7–11 s a RPG_R m
      // (solo con línea de tiro libre, como los tanques)
      if (GROUND && (t.rpg ??= Math.random() < 0.35) && seen && dist3 < RPG_R * sightR()) {
        threat = true;
        if ((t.rpgCd = (t.rpgCd ?? 2 + Math.random() * 3) - dt) <= 0 && !trainPassive()) {
          t.rpgCd = (7 + Math.random() * 4) * D().rate;
          t.group.rotation.y = yawTo;
          launchAtgm(_w.copy(gp).add(_v.set(0, 1.5, 0)), 70, 75, 0.5, 18, 3);
        }
      }
      const cover = soldierCover(t, dt); // alertado: corre a cubrirse y se queda allí (tactics.js)
      if (cover === 'run') continue;
      if (engaged) {
        t.group.rotation.y = angleTo(t.group.rotation.y, yawTo, 4 * dt);
        for (const leg of t.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
        t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, -0.15, 6, dt); // apunta hacia arriba
        if ((t.fireCd -= dt) <= 0) {
          t.fireCd = (1.2 + Math.random() * 2.2) * D().rate;
          _w.copy(gp).add(_v.set(0, 1.3, 0));
          enemyShoot(_w, 110, 0.07 * D().acc * nightSight().acc, 1);
          if (dist3 < 30) noise(0.05, 0.03, 3000, 1500);
        }
      } else if (cover === 'hold') {
        t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, 0, 6, dt);
        for (const leg of t.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
        t.group.rotation.y = angleTo(
          t.group.rotation.y,
          Math.atan2(-(t.alertPos.x - gp.x), -(t.alertPos.z - gp.z)),
          4 * dt,
        );
      } else {
        t.body.rotation.x = THREE.MathUtils.damp(t.body.rotation.x, 0, 6, dt);
        if (!t.goal || Math.hypot(t.goal.x - gp.x, t.goal.z - gp.z) < 0.5)
          t.goal = { x: t.home.x + rv(7), z: t.home.z + rv(7) };
        const gx = t.goal.x - gp.x,
          gz = t.goal.z - gp.z,
          gd = Math.hypot(gx, gz);
        gp.x += (gx / gd) * 1.6 * dt;
        gp.z += (gz / gd) * 1.6 * dt;
        t.group.rotation.y = angleTo(t.group.rotation.y, Math.atan2(-gx, -gz), 5 * dt);
        t.walk += dt * 9;
        t.legs[0].rotation.x = Math.sin(t.walk) * 0.5;
        t.legs[1].rotation.x = -Math.sin(t.walk) * 0.5;
      }
    }
  }
  samStep(dt);
  damageFx(dt);
  // → requirements.md §7.5 Aviso de radar: seguimiento y fijado
  // tonos del detector (el del misil, en samStep, los tapa): fijado, gorjeo continuo de dos tonos;
  // seguimiento, doble pitido grave cada vez más seguido según avanza el fijado; si no, el pitido de
  // amenaza antiaérea
  const missile = samIncoming();
  if (spike.lvl && !missile && !S.dead) {
    if ((spikeT -= dt) <= 0) {
      if (spike.lvl > 1) {
        spikeT = 0.12;
        spike.hi = !spike.hi;
        beep(spike.hi ? 1250 : 950, 0.11, 'triangle', 0.045);
      } else {
        spikeT = 1.1 - 0.6 * spike.k;
        beep(720, 0.08, 'triangle', 0.04);
        setTimeout(() => beep(720, 0.08, 'triangle', 0.04), 130);
      }
    }
  } else spikeT = 0;
  if (threat && !spike.lvl && (warnT -= dt) <= 0) {
    warnT = 0.9;
    beep(1250, 0.07, 'square', 0.025);
  }

  // proyectiles enemigos
  for (const b of enemyBullets) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const p = b.m.position;
    p.addScaledVector(b.vel, dt);
    b.m.lookAt(p.x + b.vel.x, p.y + b.vel.y, p.z + b.vel.z);
    if (
      b.tgt &&
      b.tgt.alive &&
      p.distanceToSquared(_w.copy(b.tgt.pos).setY(b.tgt.pos.y + (b.tgt.hy ?? 1.8))) < 3.4 ** 2
    ) {
      if (b.tgt.hit) b.tgt.hit(b.dmg);
      else bhHit(b.dmg);
      if (b.shell) explode(p, 0.6, false);
      b.life = 0;
    } else if (
      !b.tgt &&
      !S.dead &&
      p.distanceToSquared(GROUND ? _w.copy(S.pos).setY(S.pos.y + GP.hitY) : S.pos) <
        (b.shell || GROUND ? 2.6 : 2.0) ** 2
    ) {
      if (rolling() && Math.random() < 0.75) continue; // en pleno tonel, casi todas pasan de largo
      hitPlayer(b.dmg, p);
      if (b.shell) explode(p, 0.6, false);
      b.life = 0;
    } else if (p.y <= (b.shell ? groundHeightAt(p.x, p.z, 0) : hardHeightAt(p.x, p.z))) {
      if (b.shell) explode(p, 0.7, false);
      else emit(smoke, p, _v.set(rv(1), 1.5, rv(1)), 0.5, 0.4, 1.4, 0.4, [0.78, 0.68, 0.5]);
      b.life = 0;
    }
    if (b.life <= 0) b.m.visible = false;
  }
}
