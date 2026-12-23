// APACHE · A-10 — Cámara
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ CÁMARA
// → requirements.md §11 Cámara
// Cenital con algo de inclinación; mira por delante de la aeronave, sube con la altitud y el zoom.
// C alterna: cenital con norte fijo, cenital orientada al rumbo y persecución (detrás de la aeronave,
// viendo el horizonte; la de inicio). El plano lejano se ajusta a cada vista.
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
  if (TADS) body.visible = !gunner.on || cmdOpen || mapOpen; // (desde el TADS no se ve el propio helicóptero)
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
  if (camMode === 2) {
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
