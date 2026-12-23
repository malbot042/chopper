// APACHE · A-10 — Cámara
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ CÁMARA
// → requirements.md §11 Cámara
// Cenital con algo de inclinación; mira por delante de la aeronave, sube con la altitud y el zoom.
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
// → requirements.md §11 Cámara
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
  zoom = THREE.MathUtils.damp(zoom, ZOOMS[zoomIdx] * (touch ? TOUCH_ZOOM : 1), 4, dt);
  // (desde el TADS o la cabina no se ve el propio vehículo)
  body.visible = view3d() || (!(TADS && gunner.on) && !(camMode === 3 && !gunner.on && !S.dead));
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
  if (camMode === 3 && !S.dead) return cockpitCamera(look);
  if (camMode === 2 || camMode === 3) {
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
    viewFar = 3000; // se ve hasta el horizonte
    k = 8;
    if (lookDown > 0.001) {
      // mirar al suelo: encima de la aeronave, mirando hacia abajo (algo por delante)
      const hUp = (PLANE ? 55 : 38) * zoom;
      desired.lerp(_lookV.set(S.pos.x - dirX * 2, S.pos.y + hUp, S.pos.z - dirZ * 2), lookDown);
      target.lerp(_lookV.set(S.pos.x + dirX * 6, groundHeightAt(S.pos.x, S.pos.z, 0), S.pos.z + dirZ * 6), lookDown);
    }
  } else {
    const ahead = S.vel.clone().multiplyScalar(0.35).addScaledVector(fwd, 4); // mirar hacia donde vamos y apuntamos
    const height = (PLANE ? 46 + S.pos.y * 0.5 : 34 + S.pos.y * 0.7) * zoom,
      back = height * 0.38;
    target = new THREE.Vector3(S.pos.x + ahead.x, S.pos.y * 0.5, S.pos.z + ahead.z);
    desired = new THREE.Vector3(target.x + Math.sin(camYaw) * back, height, target.z + Math.cos(camYaw) * back);
    viewFar = Math.max(420 * zoom, height * 1.8); // mirando hacia abajo basta con menos (salvo muy alto)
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

// → requirements.md §11 Cámara
// CABINA: la cámara en el puesto de quien conduce, con la actitud del vehículo (cabeceo y alabeo incluidos)
// y el teclado numérico para mirar a los lados o hacia abajo. Aeronaves: el piloto (el Apache, el puesto
// delantero, el del artillero, que ve más); blindados: la cúpula del jefe, sobre la torreta, mirando por
// la línea de mira; el caminante, su cabina, hacia su mira. El propio modelo no se dibuja (solo el HUD)
const COCKPIT_EYE = {
  apache: new THREE.Vector3(0, 0.95, -2.2),
  a10: new THREE.Vector3(0, 0.78, -2.75),
  f14: new THREE.Vector3(0, 0.78, -4.35),
};
const _ce = new THREE.Vector3(),
  _cf = new THREE.Vector3(),
  _cu = new THREE.Vector3(),
  _cq = new THREE.Quaternion();
function cockpitCamera(look) {
  heli.updateMatrixWorld(true);
  if (mechOn() || mechAiming()) {
    // el caminante: su cabina (la cabeza), hacia la mira
    const y = S.yaw + maim.yaw;
    _ce.set(S.pos.x, S.pos.y + mechLift() + 1.6, S.pos.z);
    _cf.set(-Math.sin(y) * Math.cos(maim.el), Math.sin(maim.el), -Math.cos(y) * Math.cos(maim.el));
    _cu.set(0, 1, 0);
  } else if (GROUND) {
    // la cúpula del jefe, sobre la torreta, mirando por donde la línea de mira
    AV.userData.turret.localToWorld(_ce.copy(SIGHT_AT[AIRCRAFT]).add(_cu.set(0, 0.45, 0.3)));
    losDir(_cf);
    _cu.set(0, 1, 0);
  } else {
    body.localToWorld(_ce.copy(COCKPIT_EYE[AIRCRAFT]));
    body.getWorldQuaternion(_cq);
    _cf.set(0, 0, -1).applyQuaternion(_cq);
    _cu.set(0, 1, 0).applyQuaternion(_cq);
  }
  // mirar alrededor (teclado numérico): gira alrededor del techo; hacia abajo, hasta 1,1 rad
  if (lookOff) _cf.applyAxisAngle(_cu, lookOff);
  if (lookDown > 0.001) _cf.applyAxisAngle(_cw.crossVectors(_cf, _cu).normalize(), -1.1 * lookDown);
  camera.position.copy(_ce);
  const sh = Math.max(S.crash, shake);
  if (sh > 0) camera.position.add(_cw.set(rv(sh * 0.3), rv(sh * 0.15), rv(sh * 0.3)));
  camera.up.copy(_cu);
  camera.lookAt(_cw.copy(camera.position).add(_cf));
  camera.up.set(0, 1, 0);
  if (camera.far !== 3000) {
    camera.far = 3000;
    camera.updateProjectionMatrix();
  }
  // al cambiar de vista, la siguiente arranca desde aquí
  camPos.copy(_ce);
  camLook.copy(_ce).addScaledVector(_cf, 45);
}
const _cw = new THREE.Vector3();
