// APACHE · A-10 — Black Hawk aliado: rescate de rehenes con escolta
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ BLACK HAWK ALIADO (rescate)
// → requirements.md §8.1 Black Hawk (UH-60), en las misiones de rescate
// Ni el Apache ni el A-10 llevan pasajeros: los rehenes los recoge un UH-60 que controla el juego.
// Cuando no queda ningún enemigo armado cerca de un grupo de rehenes (zona despejada), el Black Hawk
// sale de la base, aterriza junto a ellos, los sube a bordo y vuelve. Tu trabajo es despejar la
// zona y escoltarlo: antiaéreos, lanzaderas SAM, helicópteros, tanques e infantería le disparan.
// Si la zona se calienta, espera dando vueltas; si lo derriban, los rehenes a bordo se pierden y
// otro Black Hawk sale de la base al cabo de un rato.
// su helipuerto, entre el principal y el hangar (en el portaaviones, en la cubierta, a popa del puente)
const BH_PAD = SC.carrier
  ? new THREE.Vector3(CARRIER.x + 13, CARRIER.deck, CARRIER.z + 65)
  : new THREE.Vector3(BASE.x + 8, 0, BASE.z + 22);
const BH_SPEED = 24, // m/s: algo más lento que el Apache, para poder escoltarlo
  BH_CRUISE = 30, // altura de crucero sobre el suelo
  BH_HP = 100,
  BH_RESPAWN = 40, // s hasta que sale otro Black Hawk si derriban el anterior
  LZ_CLEAR_R = 110; // radio sin enemigos armados para que la zona de los rehenes esté despejada
const SHOOTERS = new Set(['soldado', 'tanque', 'antiaéreo', 'sam', 'helicóptero']);

// helipuerto del Black Hawk en la base
{
  const pad = new THREE.Mesh(new THREE.CircleGeometry(8, 40), new THREE.MeshStandardMaterial({ color: '#4d4d4a' }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(BH_PAD.x, BH_PAD.y + 0.05, BH_PAD.z);
  pad.receiveShadow = true;
  scene.add(pad);
  const ring = new THREE.Mesh(new THREE.RingGeometry(7.4, 7.9, 40), new THREE.MeshBasicMaterial({ color: '#e8e6dc' }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(BH_PAD.x, BH_PAD.y + 0.06, BH_PAD.z);
  scene.add(ring);
}

// Modelo UH-60: fuselaje alto con la puerta corredera abierta, botalón largo, rotor de cuatro palas
const bhMat = new THREE.MeshStandardMaterial({ color: '#4b5241', roughness: 0.75, metalness: 0.2 });
const bhDark = new THREE.MeshStandardMaterial({ color: '#1b1d18', roughness: 0.9 });
function makeBlackHawk() {
  const g = new THREE.Group(),
    body = new THREE.Group();
  g.add(body);
  box(2.3, 2.1, 5.4, bhMat, 0, 1.95, 0.2, body); // cabina de carga
  box(2.0, 1.5, 1.6, bhMat, 0, 1.75, -3.2, body); // morro
  box(1.9, 0.9, 1.3, glassMat, 0, 2.45, -2.75, body); // parabrisas
  box(1.6, 0.8, 0.9, bhMat, 0, 1.5, -4.3, body);
  for (const s of [-1, 1]) {
    box(0.06, 1.5, 1.9, bhDark, s * 1.16, 1.9, 0.4, body); // puerta abierta
    cyl(0.07, 0.07, 1.0, 6, trackMat, s * 1.35, 2.0, 0.2, body, 'z'); // ametralladora de puerta
    box(0.12, 0.12, 0.6, trackMat, s * 1.2, 0.35, -1.9, body); // tren principal
    cyl(0.38, 0.38, 0.3, 10, trackMat, s * 1.25, 0.38, -1.9, body, 'x');
  }
  box(1.6, 0.8, 3.2, bhMat, 0, 3.3, 0.2, body); // motores
  box(0.75, 0.85, 6.6, bhMat, 0, 2.55, 6.0, body); // botalón
  const fin = box(0.18, 2.4, 1.3, bhMat, 0, 3.6, 9.1, body); // deriva
  fin.rotation.x = -0.35;
  box(3.0, 0.1, 0.8, bhMat, 0, 2.6, 8.6, body); // estabilizador
  cyl(0.22, 0.22, 0.25, 8, trackMat, 0, 0.6, 8.4, body, 'x'); // rueda de cola
  box(0.08, 1.8, 0.08, trackMat, 0, 1.4, 8.4, body);
  cyl(0.14, 0.14, 0.6, 6, trackMat, 0, 3.9, 0.2, body); // mástil
  const rotor = new THREE.Group();
  rotor.position.set(0, 4.2, 0.2);
  body.add(rotor);
  for (let i = 0; i < 2; i++) box(0.42, 0.06, 15, bhDark, 0, 0, 0, rotor).rotation.y = (i * Math.PI) / 2; // 4 palas
  const tail = new THREE.Group();
  tail.position.set(-0.3, 4.0, 9.4);
  body.add(tail);
  for (let i = 0; i < 2; i++) box(0.05, 2.6, 0.24, bhDark, 0, 0, 0, tail).rotation.x = (i * Math.PI) / 2;
  g.traverse(o => o.isMesh && (o.castShadow = false));
  scene.add(g);
  return { group: g, body, rotor, tail };
}

const bh = {
  ...makeBlackHawk(),
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  yaw: 0,
  spin: 0, // velocidad del rotor (0 parado … 1 a pleno)
  hp: BH_HP,
  alive: true,
  state: 'base', // base · outbound · holding · landing · loading · return · down
  site: null, // sitio de los rehenes que va a buscar
  lz: new THREE.Vector3(),
  aboard: [],
  timer: 0,
  ang: 0,
  fireT: 0,
};
function bhReset() {
  Object.assign(bh, { hp: BH_HP, alive: true, state: 'base', site: null, aboard: [], timer: 0, spin: 0, yaw: 0 });
  bh.pos.copy(BH_PAD);
  bh.vel.set(0, 0, 0);
  bh.body.rotation.set(0, 0, 0);
  bh.group.visible = true;
}
bhReset();

// grupos de rehenes que esperan: centro de cada sitio y si la zona está despejada
const hostagesAt = site => targets.filter(t => t.kind === 'rehén' && t.site === site && t.alive);
function pendingSites() {
  const sites = new Map();
  for (const t of targets)
    if (t.kind === 'rehén' && t.alive && (t.state === 'waiting' || t.state === 'running')) {
      const s = sites.get(t.site) ?? { site: t.site, x: 0, z: 0, n: 0 };
      s.x += t.group.position.x;
      s.z += t.group.position.z;
      s.n++;
      sites.set(t.site, s);
    }
  return [...sites.values()].map(s => ({ ...s, x: s.x / s.n, z: s.z / s.n, hot: hostileNear(s.x / s.n, s.z / s.n) }));
}
const hostileNear = (x, z, r = LZ_CLEAR_R) =>
  targets.some(t => t.alive && SHOOTERS.has(t.kind) && Math.hypot(t.group.position.x - x, t.group.position.z - z) < r);
// punto de aterrizaje: a unos 20 m de los rehenes, en suelo libre, por el lado de la base
function pickLZ(s) {
  const base = Math.atan2(BASE.z - s.z, BASE.x - s.x);
  for (let k = 0; k < 12; k++) {
    const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55;
    const x = s.x + Math.cos(a) * 20,
      z = s.z + Math.sin(a) * 20;
    if (groundHeightAt(x, z, 9) === 0) return bh.lz.set(x, 0, z);
  }
  return bh.lz.set(s.x, 0, s.z + 20);
}

// vuelo: se dirige a (tx, tz) a la altura pedida; devuelve la distancia horizontal que queda
function bhFly(dt, tx, tz, alt, speed = BH_SPEED) {
  const p = bh.pos,
    dx = tx - p.x,
    dz = tz - p.z,
    d = Math.hypot(dx, dz) || 1;
  const want = Math.min(speed, d * 0.4);
  bh.vel.x = THREE.MathUtils.damp(bh.vel.x, (dx / d) * want, 1.1, dt);
  bh.vel.z = THREE.MathUtils.damp(bh.vel.z, (dz / d) * want, 1.1, dt);
  const floor = alt > 0 ? groundHeightAt(p.x, p.z, 8) : 0; // al posarse ya no esquiva (está sobre su sitio)
  const y = THREE.MathUtils.damp(p.y, Math.max(alt, floor > 0 ? floor + 10 : 0), 0.9, dt);
  bh.vel.y = (y - p.y) / dt;
  p.x += bh.vel.x * dt;
  p.z += bh.vel.z * dt;
  p.y = y;
  if (d > 6) bh.yaw = angleTo(bh.yaw, Math.atan2(-dx, -dz), 1.0 * dt);
  return d;
}

// fuego enemigo contra el Black Hawk (aparte del que te dispara a ti)
const BH_FIRE = {
  antiaéreo: { range: 380, cd: 1.1, dmg: 3, speed: 150, spread: 0.06, y: 2.6 },
  helicóptero: { range: 230, cd: 1.3, dmg: 3, speed: 140, spread: 0.06, y: -0.8 },
  tanque: { range: 260, cd: 5, dmg: 12, speed: 95, spread: 0.02, y: 2.2, shell: true, low: 25 },
  soldado: { range: 130, cd: 2.2, dmg: 1, speed: 110, spread: 0.08, y: 1.3 },
};
const bhTarget = {
  pos: bh.pos,
  vel: bh.vel,
  get alive() {
    return bh.alive;
  },
};
function bhThreats(dt) {
  if (!bh.alive || bh.state === 'base') return;
  const agl = bh.pos.y - groundHeightAt(bh.pos.x, bh.pos.z, 0);
  for (const t of targets) {
    if (!t.alive || !SHOOTERS.has(t.kind)) continue;
    const gp = t.group.position,
      d = Math.hypot(gp.x - bh.pos.x, gp.z - bh.pos.z, gp.y - bh.pos.y);
    if (t.kind === 'sam') {
      // las lanzaderas también le lanzan misiles (el Black Hawk suelta bengalas solo)
      const ready = t.missiles.find(m => m.visible);
      if (d < 480 && agl > 5 && ready && (t.bhCd = (t.bhCd ?? 3) - dt) <= 0) {
        launchSam(ready, bhTarget);
        t.bhCd = 12 * D().sam;
      }
      continue;
    }
    const f = BH_FIRE[t.kind];
    if (!f || d > f.range || (f.low && agl > f.low)) continue;
    if ((t.bhCd = (t.bhCd ?? Math.random() * f.cd) - dt) > 0) continue;
    t.bhCd = f.cd * (0.8 + Math.random() * 0.5) * D().rate;
    _w.copy(gp);
    _w.y += f.y;
    enemyShoot(_w, f.speed, f.spread * D().acc, f.dmg, !!f.shell, bhTarget);
  }
}
function bhHit(dmg) {
  if (!bh.alive) return;
  bh.hp -= dmg * D().dmg;
  if (bh.fireT <= 0) beep(420, 0.12, 'sawtooth', 0.03);
  bh.fireT = 2; // «bajo fuego» durante 2 s desde el último impacto
  for (let i = 0; i < 4; i++)
    emit(
      fire,
      bh.pos,
      randomDir(_v).multiplyScalar(6).add(bh.vel),
      0.25,
      0.4,
      0.1,
      1,
      [1, 0.9, 0.5],
      [1, 0.4, 0.1],
      12,
    );
  if (bh.hp < 40 && Math.random() < 0.3) emit(smoke, bh.pos, _v.set(rv(1), 2, rv(1)), 1.5, 1, 3, 0.5, [0.2, 0.2, 0.2]);
  if (bh.hp <= 0) bhDown();
}
function bhDown() {
  bh.alive = false;
  bh.state = 'down';
  bh.timer = BH_RESPAWN;
  explode(bh.pos.clone(), 2.2, false);
  const lost = bh.aboard.length;
  for (const t of bh.aboard) ((t.state = 'lost'), (t.alive = false));
  bh.aboard = [];
  for (const t of targets) if (t.kind === 'rehén' && t.state === 'running') t.state = 'waiting';
  flashMsg(lost ? `BLACK HAWK DERRIBADO · ${lost} REHENES PERDIDOS` : 'BLACK HAWK DERRIBADO', C.red, 4);
}

let bhSmokeT = 0;
function bhStep(dt) {
  const p = bh.pos;
  bh.fireT -= dt;
  if (bh.state === 'down') {
    // cae girando y arde en el suelo; luego sale otro de la base
    const gh = groundHeightAt(p.x, p.z, 0);
    if (p.y > gh + 0.5) {
      bh.vel.y -= 14 * dt;
      p.addScaledVector(bh.vel, dt);
      bh.yaw += dt * 3;
      if (p.y <= gh + 0.5) {
        p.y = gh + 0.5;
        bh.vel.set(0, 0, 0);
        bh.body.rotation.z = 1.3;
        explode(p.clone(), 1.6, false);
      }
    }
    if ((bhSmokeT -= dt) <= 0) {
      bhSmokeT = 0.08;
      emit(smoke, p, _v.set(rv(1), 3, rv(1)), 2.5, 1, 5, 0.6, [0.15, 0.15, 0.14]);
    }
    if ((bh.timer -= dt) <= 0) {
      bhReset();
      if (pendingSites().length) flashMsg('NUEVO BLACK HAWK EN LA BASE', C.grn, 3);
    }
  } else {
    bhThreats(dt);
    const sites = pendingSites();
    const target = sites.find(s => s.site === bh.site);
    if (bh.state === 'base') {
      bh.spin = THREE.MathUtils.damp(bh.spin, 0, 0.6, dt);
      // sale a por los rehenes de la zona despejada más cercana a la base
      const fromBase = s => Math.hypot(s.x - BASE.x, s.z - BASE.z);
      // en una misión coordinada no despega hasta la fase de rescate
      const go = (!MISSION?.phases || phaseReached >= MISSION.phases.length - 1) && !baseUnderAttack();
      const clear = sites.filter(s => go && !s.hot).sort((a, b) => fromBase(a) - fromBase(b))[0];
      if (clear) {
        bh.site = clear.site;
        pickLZ(clear);
        bh.state = 'outbound';
        flashMsg('ZONA DESPEJADA · EL BLACK HAWK DESPEGA', C.grn, 3);
      }
    } else if (bh.state === 'outbound' || bh.state === 'holding') {
      bh.spin = THREE.MathUtils.damp(bh.spin, 1, 1.5, dt);
      if (!target)
        bh.state = 'return'; // ya no quedan rehenes allí
      else if (target.hot) {
        // zona caliente: espera dando vueltas lejos de ella
        if (bh.state !== 'holding') flashMsg('ZONA CALIENTE · EL BLACK HAWK ESPERA', C.yel, 3);
        bh.state = 'holding';
        bh.ang += dt * 0.12;
        const R = 320;
        bhFly(dt, bh.lz.x + Math.cos(bh.ang) * R, bh.lz.z + Math.sin(bh.ang) * R, BH_CRUISE + 15, BH_SPEED * 0.7);
        if (Math.hypot(p.x - bh.lz.x, p.z - bh.lz.z) > R + 60) bh.ang = Math.atan2(p.z - bh.lz.z, p.x - bh.lz.x);
      } else {
        bh.state = 'outbound';
        const d = bhFly(
          dt,
          bh.lz.x,
          bh.lz.z,
          p.y < 4 && Math.hypot(p.x - BH_PAD.x, p.z - BH_PAD.z) < 20 ? 12 : BH_CRUISE,
        );
        if (d < 50) bh.state = 'landing';
      }
    } else if (bh.state === 'landing') {
      if (!target || target.hot) bh.state = 'outbound';
      else {
        const d = bhFly(dt, bh.lz.x, bh.lz.z, Math.hypot(p.x - bh.lz.x, p.z - bh.lz.z) < 12 ? 0 : 14, 12);
        if (d < 2 && p.y < 0.3) {
          p.y = 0;
          bh.vel.set(0, 0, 0);
          bh.state = 'loading';
          bh.timer = 0;
        }
      }
    } else if (bh.state === 'loading') {
      bh.vel.set(0, 0, 0);
      // los rehenes corren a la puerta (ver hostagesStep); con todos a bordo, o si la zona se calienta, despega
      const left = target ? hostagesAt(bh.site).filter(t => t.state === 'waiting' || t.state === 'running').length : 0;
      if (target?.hot) {
        for (const t of hostagesAt(bh.site)) if (t.state === 'running') t.state = 'waiting';
        flashMsg('¡ZONA CALIENTE! EL BLACK HAWK DESPEGA', C.red, 3);
        bh.state = bh.aboard.length ? 'return' : 'holding';
      } else if (!left && (bh.timer += dt) > 1.2) {
        bh.state = 'return';
        flashMsg(`${bh.aboard.length} REHENES A BORDO · ESCOLTA AL BLACK HAWK`, C.grn, 3);
      }
    } else if (bh.state === 'return') {
      bh.spin = THREE.MathUtils.damp(bh.spin, 1, 1.5, dt);
      const near = Math.hypot(p.x - BH_PAD.x, p.z - BH_PAD.z);
      bhFly(dt, BH_PAD.x, BH_PAD.z, near < 14 ? 0 : near < 60 ? 12 : BH_CRUISE, near < 60 ? 12 : BH_SPEED);
      if (near < 2 && p.y < 0.3) {
        p.y = 0;
        bh.vel.set(0, 0, 0);
        const n = bh.aboard.length;
        for (const t of bh.aboard) ((t.state = 'rescued'), (t.alive = false));
        bh.aboard = [];
        rescued += n;
        bh.site = null;
        bh.state = 'base';
        if (n) {
          flashMsg(`${n} REHENES A SALVO`, C.grn, 3);
          [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.05), i * 90));
        }
      }
    }
  }
  // modelo: posición, rumbo, inclinación al avanzar y rotores
  bh.group.position.copy(p);
  bh.group.rotation.y = bh.yaw;
  if (bh.alive) {
    const c = Math.cos(bh.yaw),
      s = Math.sin(bh.yaw);
    const fwd = -bh.vel.x * s - bh.vel.z * c,
      side = bh.vel.x * c - bh.vel.z * s;
    bh.body.rotation.x = THREE.MathUtils.damp(bh.body.rotation.x, -fwd * 0.008, 3, dt);
    bh.body.rotation.z = THREE.MathUtils.damp(bh.body.rotation.z, -side * 0.01, 3, dt);
    bh.rotor.rotation.y += dt * 26 * bh.spin;
    bh.tail.rotation.x += dt * 40 * bh.spin;
  }
}
// marcador en pantalla: rombo blanco sobre el Black Hawk (o flecha en el borde), con su blindaje
const bhMark = document.createElement('div');
bhMark.id = 'bhMark';
bhMark.innerHTML = '<i></i><span></span><b><u></u></b>';
document.body.appendChild(bhMark);
const bhMarkLabel = bhMark.querySelector('span'),
  bhMarkBar = bhMark.querySelector('u'),
  _bhm = new THREE.Vector3();
function updateBhMark() {
  const show = bh.alive && bh.state !== 'base' && !objOpen && !S.dead;
  bhMark.style.display = show ? 'block' : 'none';
  if (!show) return;
  placeMark(bhMark, _bhm.copy(bh.pos).setY(bh.pos.y + 6));
  const hp = Math.max(0, bh.hp) / BH_HP;
  bhMark.classList.toggle('fire', bh.fireT > 0);
  bhMark.classList.toggle('blink', bh.fireT > 0 && Math.sin(performance.now() / 90) > 0);
  bhMarkLabel.textContent = `UH-60 ${Math.round(hp * 100)}%`;
  bhMarkBar.style.width = `${hp * 100}%`;
  bhMark.style.setProperty('--hp', hp > 0.6 ? '#8fe07a' : hp > 0.3 ? '#ffd76a' : '#ff5a4a');
}
// estado para el HUD (aviso del centro superior), o '' si no hay nada que contar
function bhStatus() {
  if (!targets.some(t => t.kind === 'rehén' && t.alive && t.state !== 'rescued')) return '';
  if (bh.state === 'outbound') return 'BLACK HAWK EN CAMINO · ESCÓLTALO';
  if (bh.state === 'holding') return 'BLACK HAWK EN ESPERA · DESPEJA LA ZONA';
  if (bh.state === 'landing') return 'BLACK HAWK ATERRIZANDO · CÚBRELO';
  if (bh.state === 'loading') return 'EMBARCANDO REHENES · CUBRE AL BLACK HAWK';
  if (bh.state === 'return' && bh.aboard.length)
    return `BLACK HAWK CON ${bh.aboard.length} REHENES · ESCÓLTALO A LA BASE`;
  return '';
}

// al empezar una misión con rehenes, recuerda cómo se rescatan
if (MISSION && !MISSION.phases && targets.some(t => t.kind === 'rehén' && t.alive))
  setTimeout(
    () => !handedOver && flashMsg('DESPEJA LOS COMPLEJOS · UN BLACK HAWK IRÁ A POR LOS REHENES', C.yel, 5),
    3500,
  );
