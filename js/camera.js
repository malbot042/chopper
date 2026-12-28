// APACHE · A-10 — Cámara
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ CÁMARA
// → spec.md §11 Cámara
// Cenital con algo de inclinación; mira por delante de la aeronave, a una distancia fija (× zoom) por encima
// de ella: al subir o bajar no se aleja ni se acerca sola.
// C alterna: cenital con norte fijo, cenital orientada al rumbo, persecución (detrás de la aeronave,
// viendo el horizonte; la de inicio) y cabina (desde el puesto del piloto o del jefe de carro). El plano
// lejano se ajusta a cada vista.
const camPos = new THREE.Vector3(START.x, 60, START.z + 20),
  camLook = START.clone();
let camYaw = 0;
const shortTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // giro más corto
// en táctil (pantalla pequeña) se ve con el mayor ángulo posible: objetivo más abierto y la cámara
// algo más lejos, para tener más terreno a la vista alrededor de la aeronave
const TOUCH_FOV = 72,
  TOUCH_FOV_PORTRAIT = 88,
  TOUCH_ZOOM = 1.2;
// → spec.md §11 Cámara
// teclado numérico: mirar alrededor en la cámara de persecución. Ángulo respecto al morro, positivo a la
// izquierda (mismo convenio que el rumbo); 5 mira al suelo desde encima de la aeronave.
// Según Bloq Num (no depende del modo de pilotaje): activo, la vista elegida se queda hasta volver al
// frente con 8; apagado, solo mientras se mantiene la tecla. Pulsar Bloq Num vuelve al frente.
// numLockOn lo deduce input.js de cada pulsación del bloque (con Bloq Num, una cifra; sin él, flechas).
const LOOK_KEYS = [
  ['Numpad5', 'down'],
  ['Numpad8', 0],
  ['Numpad7', Math.PI / 4],
  ['Numpad9', -Math.PI / 4],
  ['Numpad4', Math.PI / 2],
  ['Numpad6', -Math.PI / 2],
  ['Numpad1', (3 * Math.PI) / 4],
  ['Numpad3', (-3 * Math.PI) / 4],
  ['Numpad2', Math.PI],
];
let lookOff = 0,
  lookDown = 0, // 0…1: mezcla hacia la vista del suelo
  lookLatch = null, // vista fijada (con Bloq Num)
  lookPrev; // tecla del cuadro anterior (para ver cuándo se pulsa una nueva)
const _lookV = new THREE.Vector3();
// → spec.md §18 Rendimiento
// hasta dónde se dibuja y se genera el terreno: 2000 m a ras de suelo y más al ganar altura (hasta 3000)
const VIEW_FAR = [2000, 3000];
const viewDist = () => Math.min(VIEW_FAR[1], VIEW_FAR[0] + Math.max(0, Math.round(S.pos.y / 20) * 40));
function updateCamera(dt) {
  const touch = document.body.classList.contains('touch');
  // (vista del tirador de los blindados: el campo se divide por el aumento, armor.js)
  const fov =
    (touch ? (innerHeight > innerWidth ? TOUCH_FOV_PORTRAIT : TOUCH_FOV) : view3d() ? CMD_FOV : 50) /
    (gunner.on && !mapOpen ? GUNNER_MAGS[gunner.mag] : 1);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  zoom = THREE.MathUtils.damp(zoom, ZOOMS[zoomCur()] * (touch ? TOUCH_ZOOM : 1), 4, dt);
  // (desde el TADS o la cabina no se ve el propio vehículo)
  // (en cabina el modelo se ve por fuera, salvo el caminante, cuyo cuerpo taparía la vista)
  body.visible =
    view3d() || (!(TADS && gunner.on) && !(camMode >= 3 && !gunner.on && !S.dead && (mechOn() || mechAiming())));
  for (const m of camDecals()) m.visible = camMode < 3 || gunner.on || view3d() || S.dead;
  if (pitG) pitG.visible = false; // (el marco de la cabina, solo en ella: cockpitCamera)
  if (cmdOpen || mapOpen) return cmdCamera(dt); // vista de mando o ventana del mapa: cámara libre sobre el campo (command.js)
  if (gunner.on) return GROUND ? gunnerCamera() : tadsCamera(); // la mira del tirador (armor.js, tads.js)
  // (blindados: la persecución sigue a la torreta, no al casco)
  camYaw +=
    shortTurn(
      camYaw,
      camMode ? (GROUND && camMode === 2 ? S.tyaw : S.yaw + (camMode === 2 && mechAiming() ? maim.yaw : 0)) : 0,
    ) *
    (1 - Math.exp(-(camMode === 2 ? 2.2 : camMode ? 2 : 3) * dt));
  let desired, target, k, viewFar;
  const pressed = LOOK_KEYS.find(([k]) => held(k))?.[1];
  if (pressed !== undefined && pressed !== lookPrev) lookLatch = numLockOn && pressed !== 0 ? pressed : null;
  if (numLockHit) lookLatch = numLockHit = null;
  lookPrev = pressed;
  const look = pressed ?? lookLatch ?? 0;
  if (look !== 'down') lookOff += shortTurn(lookOff, look) * (1 - Math.exp(-6 * dt));
  lookDown = THREE.MathUtils.damp(lookDown, look === 'down' ? 1 : 0, 5, dt);
  if (camMode >= 3 && !S.dead) return cockpitCamera(look);
  if (camMode >= 2) {
    // persecución: detrás y algo por encima, mirando por delante y un poco hacia abajo (o hacia donde
    // se mire con el teclado numérico: la cámara se pone al otro lado de la aeronave)
    const dirX = -Math.sin(camYaw + lookOff),
      dirZ = -Math.cos(camYaw + lookOff),
      dist = (PLANE ? 26 : GROUND ? 14 : 16) * zoom,
      up = (PLANE ? 8 : GROUND ? 4.5 : 6) * zoom;
    desired = new THREE.Vector3(S.pos.x - dirX * dist, S.pos.y + up + mechLift(), S.pos.z - dirZ * dist); // (el caminante, más alto: mech.js)
    desired.y = Math.max(desired.y, groundHeightAt(desired.x, desired.z, 1) + 3);
    // F-14: mira casi al horizonte (el combate es en el aire); los blindados, por encima de la torreta
    target = new THREE.Vector3(
      S.pos.x + dirX * 45,
      S.pos.y +
        mechLift() -
        (F14 ? (touch ? 8 : 3) : GROUND ? (touch ? 1 : -2) : touch ? 20 : 9) +
        (mechAiming() ? 2 + 45 * Math.tan(maim.el) * 0.6 : 0), // (en mech, la persecución sigue al torso y a la mira)
      S.pos.z + dirZ * 45,
    ); // en táctil, más suelo y menos cielo
    viewFar = viewDist(); // se ve hasta el horizonte
    k = 8;
    if (lookDown > 0.001) {
      // mirar al suelo: encima de la aeronave, mirando hacia abajo (algo por delante)
      const hUp = (PLANE ? 55 : 38) * zoom;
      desired.lerp(_lookV.set(S.pos.x - dirX * 2, S.pos.y + hUp, S.pos.z - dirZ * 2), lookDown);
      target.lerp(_lookV.set(S.pos.x + dirX * 6, groundHeightAt(S.pos.x, S.pos.z, 0), S.pos.z + dirZ * 6), lookDown);
    }
  } else {
    const ahead = S.vel.clone().multiplyScalar(0.35).addScaledVector(fwd, 4); // mirar hacia donde vamos y apuntamos
    // (antes la altura iba con la altitud y, por debajo de ×1,45, la cámara se acercaba a la aeronave al
    // subir hasta perderla; ahora la distancia sobre ella es fija)
    const up = (PLANE ? 46 : 34) * zoom,
      back = up * 0.38;
    target = new THREE.Vector3(S.pos.x + ahead.x, S.pos.y, S.pos.z + ahead.z);
    desired = new THREE.Vector3(target.x + Math.sin(camYaw) * back, S.pos.y + up, target.z + Math.cos(camYaw) * back);
    desired.y = Math.max(desired.y, groundHeightAt(desired.x, desired.z, 1) + 8); // (nunca a ras del suelo)
    viewFar = Math.max(420 * zoom, 300, (desired.y - groundHeightAt(S.pos.x, S.pos.z, 0)) * 1.8); // hasta el suelo // mirando hacia abajo basta con menos (salvo muy alto)
    k = 3;
  }
  const far = Math.round(viewFar); // plano lejano: lo que queda más allá no se dibuja
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
  camPos.x = THREE.MathUtils.damp(camPos.x, desired.x, k, dt);
  camPos.y = THREE.MathUtils.damp(camPos.y, desired.y, k * 0.7, dt);
  camPos.z = THREE.MathUtils.damp(camPos.z, desired.z, k, dt);
  camLook.x = THREE.MathUtils.damp(camLook.x, target.x, k + 1, dt);
  camLook.y = THREE.MathUtils.damp(camLook.y, target.y, k + 1, dt);
  camLook.z = THREE.MathUtils.damp(camLook.z, target.z, k + 1, dt);
  camera.position.copy(camPos);
  const sh = Math.max(S.crash, shake);
  if (sh > 0)
    camera.position.add(
      new THREE.Vector3((Math.random() - 0.5) * sh * 2, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh * 2),
    );
  camera.lookAt(camLook);
}

// → spec.md §11 Cámara
// CABINA: la cámara en el puesto de quien conduce, con la actitud del vehículo (cabeceo y alabeo incluidos)
// y el teclado numérico para mirar a los lados o hacia abajo. Aeronaves: el piloto (el Apache, el puesto
// trasero, más alto: el del copiloto-artillero, delante, es la mira del TADS, B); blindados: la cúpula del jefe, sobre la torreta, mirando por
// la línea de mira; el caminante, su cabina, hacia su mira. El modelo se ve por fuera (desde dentro sus
// caras no se dibujan): el morro, las alas, el rotor, la torreta; el del caminante, no
// (blindados: la escotilla del conductor, en el casco: el M1A1, en el centro de delante; el M2, a la
// izquierda, junto al motor)
const DRIVER_EYE = { m1a1: new THREE.Vector3(0, 1.4, -2.05), m2: new THREE.Vector3(-0.62, 1.92, -1.15) };
const COCKPIT_EYE = {
  apache: new THREE.Vector3(0, 0.98, -0.75), // (el piloto, en la cabina trasera, bajo su techo)
  a10: new THREE.Vector3(0, 0.78, -2.75),
  f14: new THREE.Vector3(0, 0.78, -4.35),
};
const _ce = new THREE.Vector3(),
  _cf = new THREE.Vector3(),
  _cu = new THREE.Vector3(),
  _cq = new THREE.Quaternion();
function cockpitCamera(look) {
  heli.updateMatrixWorld(true);
  const walker = mechOn() || mechAiming();
  if (walker) {
    // el caminante: su cabina (la cabeza), hacia la mira
    const y = S.yaw + maim.yaw;
    _ce.set(S.pos.x, S.pos.y + mechLift() + 1.6, S.pos.z);
    _cf.set(-Math.sin(y) * Math.cos(maim.el), Math.sin(maim.el), -Math.cos(y) * Math.cos(maim.el));
    _cu.set(0, 1, 0);
    _cq.setFromAxisAngle(_cu, y);
  } else if (GROUND && camMode === 3) {
    // el conductor: asomado por su escotilla, en la parte delantera del casco, mirando al frente del
    // casco (con su cabeceo y su alabeo)
    AV.localToWorld(_ce.copy(DRIVER_EYE[AIRCRAFT]));
    body.getWorldQuaternion(_cq);
    _cf.set(0, 0, -1).applyQuaternion(_cq);
    _cu.set(0, 1, 0).applyQuaternion(_cq);
  } else if (GROUND) {
    // la cúpula del jefe, sobre la torreta, mirando por donde la línea de mira
    AV.userData.turret.localToWorld(_ce.copy(SIGHT_AT[AIRCRAFT]).add(_cu.set(0, 0.45, 0.3)));
    losDir(_cf);
    _cu.set(0, 1, 0);
    _cq.setFromAxisAngle(_cu, S.tyaw);
  } else {
    body.localToWorld(_ce.copy(COCKPIT_EYE[AIRCRAFT]));
    body.getWorldQuaternion(_cq);
    _cf.set(0, 0, -1).applyQuaternion(_cq);
    _cu.set(0, 1, 0).applyQuaternion(_cq);
  }
  // el marco de la cabina: fijo al vehículo (no gira al mirar alrededor)
  const g = cockpitFrame(walker ? 'mech' : GROUND ? 'ground' : AIRCRAFT);
  g.position.copy(_ce);
  g.quaternion.copy(_cq);
  g.visible = true;
  // mirar alrededor (teclado numérico): gira alrededor del techo; hacia abajo, hasta 1,1 rad
  if (lookOff) _cf.applyAxisAngle(_cu, lookOff);
  if (lookDown > 0.001) _cf.applyAxisAngle(_cw.crossVectors(_cf, _cu).normalize(), -1.1 * lookDown);
  camera.position.copy(_ce);
  const sh = Math.max(S.crash, shake);
  if (sh > 0) camera.position.add(_cw.set(rv(sh * 0.3), rv(sh * 0.15), rv(sh * 0.3)));
  camera.up.copy(_cu);
  camera.lookAt(_cw.copy(camera.position).add(_cf));
  camera.up.set(0, 1, 0);
  const far = viewDist();
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
  // al cambiar de vista, la siguiente arranca desde aquí
  camPos.copy(_ce);
  camLook.copy(_ce).addScaledVector(_cf, 45);
}
const _cw = new THREE.Vector3();

// → spec.md §11 Cámara
// en cabina, las calcomanías del modelo (de doble cara) se verían desde dentro: se ocultan; también lo
// que taparía la vista al frente (pitHide: en el Apache, el cristal y los marcos de la cabina en tándem)
let _decals = null;
onVehicle(() => (_decals = null)); // (las del modelo que llevas)
const camDecals = () => {
  if (_decals) return _decals;
  _decals = [];
  body.traverse(
    o =>
      o.isMesh &&
      (o.userData.pitHide || (o.material?.side === THREE.DoubleSide && o.material.transparent)) &&
      _decals.push(o),
  );
  return _decals;
};
// El marco de la cabina: unas pocas piezas oscuras en los bordes de la vista que dan la sensación de ir
// dentro sin tapar el centro (panel de instrumentos abajo, montantes del parabrisas a los lados, el cristal
// del HUD en los aviones, las consolas y el borde de la cabina a los lados y el respaldo detrás; en el
// caminante, el marco de su ventana). Los blindados, ninguno: desde la cúpula se ve su propio modelo. Se dibujan encima de todo (sin mirar la profundidad) y sin luz ni
// niebla.
// Coordenadas desde el ojo: x a la derecha, y arriba, -z al frente
let pitG = null,
  pitKind = null;
function cockpitFrame(kind) {
  if (pitG && pitKind === kind) return pitG;
  if (pitG) scene.remove(pitG);
  pitKind = kind;
  pitG = new THREE.Group();
  pitG.renderOrder = 990;
  const mat = (color, opacity = 1) =>
    new THREE.MeshBasicMaterial({
      color,
      fog: false,
      depthTest: false,
      depthWrite: opacity >= 1, // (lo opaco tapa el humo y las chispas que lleguen detrás)
      transparent: opacity < 1,
      opacity,
      side: THREE.DoubleSide,
    });
  const add = (geo, m, x, y, z, ro = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.renderOrder = 990 + ro;
    o.frustumCulled = false;
    pitG.add(o);
    return o;
  };
  const box = (w, h, d, m, x, y, z, ro) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, ro);
  // una barra de a a b (de grosor t)
  const bar = (a, b, t, m, ro = 1) => {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      o = box(t, t, A.distanceTo(B), m, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, ro);
    o.lookAt(pitG.localToWorld(B.clone()));
    return o;
  };
  // un reloj del panel: esfera, aro y aguja
  const dial = (x, y, z, r, m) => {
    add(new THREE.CircleGeometry(r, 20), m.face, x, y, z, 2);
    add(new THREE.RingGeometry(r * 0.86, r, 20), m.rim, x, y, z + 0.001, 3);
    const n = box(r * 0.12, r * 0.8, 0.002, m.needle, x, y, z + 0.002, 4);
    n.rotation.z = Math.random() * Math.PI * 2;
    n.geometry.translate(0, r * 0.4, 0);
  };
  const air = kind === 'a10' || kind === 'f14';
  if (kind === 'mech') {
    const frame = mat('#2b2f33'),
      dark = mat('#15181a'),
      glow = mat('#7fd8ff', 0.5);
    // el marco de la ventana: abajo el panel, arriba el techo, montantes a los lados y los costados
    box(1.8, 0.5, 0.4, frame, 0, -0.68, -1.25);
    box(1.8, 0.06, 0.06, dark, 0, -0.43, -1.06, 1);
    box(1.8, 0.14, 0.2, frame, 0, 0.62, -1.2);
    bar([-0.9, -0.45, -1.1], [-0.85, 0.6, -1.1], 0.07, frame);
    bar([0.9, -0.45, -1.1], [0.85, 0.6, -1.1], 0.07, frame);
    for (const x of [-1, 1]) box(0.3, 0.5, 2.2, frame, x * 1.05, -0.7, -0.1); // los costados
    box(0.6, 0.9, 0.15, dark, 0, -0.1, 0.55); // el respaldo
    for (const x of [-0.5, -0.3, 0.3, 0.5]) box(0.1, 0.03, 0.005, glow, x, -0.48, -1.04, 2); // pantallas
  } else if (kind !== 'ground') {
    // aeronaves: lo de dentro (el modelo se ve por fuera: morro, alas, rotor…)
    const panel = mat(air ? '#22282d' : '#262b27'),
      lip = mat('#121517'),
      post = mat(air ? '#353c42' : '#383e37'),
      seat = mat('#1b1e20'),
      m = { face: mat('#0b0e10'), rim: mat('#59636a'), needle: mat('#d8e2dc') };
    // el panel de instrumentos, solo delante (1,2 m), con el cubre-reflejos y cuatro relojes en su cara
    box(1.2, 0.5, 0.4, panel, 0, -0.67, -1.35);
    box(1.26, 0.045, 0.14, lip, 0, -0.42, -1.18, 1);
    for (const x of [-0.42, -0.24, 0.24, 0.42]) dial(x, -0.5, -1.149, 0.045, m);
    // a cada lado, la consola y el borde de la cabina, de delante hasta detrás del asiento: lo que se ve
    // abajo al mirar a los lados
    for (const x of [-1, 1]) {
      box(0.22, 0.14, 2.1, panel, x * 0.6, -0.52, -0.25);
      bar([x * 0.64, -0.42, -1.2], [x * 0.64, -0.42, 0.85], 0.03, post, 2);
    }
    // el respaldo del asiento, detrás (al mirar atrás)
    box(0.46, 0.62, 0.12, seat, 0, -0.08, 0.42);
    box(0.3, 0.2, 0.1, seat, 0, 0.3, 0.4);
    if (air) {
      // el HUD: un cristal casi transparente sobre el panel, con su marco
      const hud = add(new THREE.PlaneGeometry(0.24, 0.2), mat('#9fe8c0', 0.07), 0, -0.29, -1.32, 2);
      hud.rotation.x = -0.25;
      bar([-0.13, -0.41, -1.28], [-0.13, -0.18, -1.34], 0.012, lip, 3);
      bar([0.13, -0.41, -1.28], [0.13, -0.18, -1.34], 0.012, lip, 3);
      // el parabrisas: dos montantes finos que suben hacia atrás hasta el arco de la cúpula, que queda
      // por encima de la vista al frente
      bar([-0.5, -0.42, -1.15], [-0.6, 0.42, -0.62], 0.03, post);
      bar([0.5, -0.42, -1.15], [0.6, 0.42, -0.62], 0.03, post);
      bar([-0.6, 0.42, -0.62], [0, 0.56, -0.6], 0.035, post);
      bar([0, 0.56, -0.6], [0.6, 0.42, -0.62], 0.035, post);
      if (kind === 'f14') box(0.16, 0.05, 0.02, post, 0, 0.5, -0.62, 2); // el retrovisor del arco
    } else {
      // Apache (el piloto, detrás): paneles planos, montantes rectos, el marco de arriba y el de la
      // puerta a cada lado; en el panel, dos pantallas (por delante asoma la cabina del artillero)
      bar([-0.62, -0.42, -1.15], [-0.66, 0.5, -1.1], 0.035, post);
      bar([0.62, -0.42, -1.15], [0.66, 0.5, -1.1], 0.035, post);
      box(1.36, 0.035, 0.035, post, 0, 0.5, -1.1, 1);
      for (const x of [-1, 1]) {
        bar([x * 0.66, 0.5, -1.1], [x * 0.66, 0.5, 0.5], 0.035, post);
        bar([x * 0.66, -0.42, 0.3], [x * 0.66, 0.5, 0.3], 0.035, post);
      }
      for (const x of [-0.13, 0.13]) box(0.2, 0.16, 0.01, mat('#0e2a1a'), x, -0.52, -1.149, 3);
    }
  }
  scene.add(pitG);
  return pitG;
}
