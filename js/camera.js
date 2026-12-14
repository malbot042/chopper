// APACHE · A-10 — Cámara
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ CÁMARA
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
// teclado numérico (mantenida): mirar alrededor en la cámara de persecución; al soltar vuelve al frente.
// Ángulo respecto al morro, positivo a la izquierda (mismo convenio que el rumbo).
const LOOK_KEYS = [
  ['Numpad8', 0],
  ['Numpad7', Math.PI / 4],
  ['Numpad9', -Math.PI / 4],
  ['Numpad4', Math.PI / 2],
  ['Numpad6', -Math.PI / 2],
  ['Numpad1', (3 * Math.PI) / 4],
  ['Numpad3', (-3 * Math.PI) / 4],
  ['Numpad2', Math.PI],
];
let lookOff = 0;
function updateCamera(dt) {
  const touch = document.body.classList.contains('touch');
  const fov = touch ? (innerHeight > innerWidth ? TOUCH_FOV_PORTRAIT : TOUCH_FOV) : 50;
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  zoom = THREE.MathUtils.damp(zoom, ZOOMS[zoomIdx] * (touch ? TOUCH_ZOOM : 1), 4, dt);
  camYaw += shortTurn(camYaw, camMode ? S.yaw : 0) * (1 - Math.exp(-(camMode === 2 ? 2.2 : camMode ? 2 : 3) * dt));
  let desired, target, k, viewFar;
  const look = LOOK_KEYS.find(([k]) => held(k))?.[1] ?? 0;
  lookOff += shortTurn(lookOff, look) * (1 - Math.exp(-6 * dt));
  if (camMode === 2) {
    // persecución: detrás y algo por encima, mirando por delante y un poco hacia abajo (o hacia donde
    // se mire con el teclado numérico: la cámara se pone al otro lado de la aeronave)
    const dirX = -Math.sin(camYaw + lookOff),
      dirZ = -Math.cos(camYaw + lookOff),
      dist = (PLANE ? 26 : 16) * zoom,
      up = (PLANE ? 8 : 6) * zoom;
    desired = new THREE.Vector3(S.pos.x - dirX * dist, S.pos.y + up, S.pos.z - dirZ * dist);
    desired.y = Math.max(desired.y, groundHeightAt(desired.x, desired.z, 1) + 3);
    // F-14: mira casi al horizonte (el combate es en el aire)
    target = new THREE.Vector3(
      S.pos.x + dirX * 45,
      S.pos.y - (F14 ? (touch ? 8 : 3) : touch ? 20 : 9),
      S.pos.z + dirZ * 45,
    ); // en táctil, más suelo y menos cielo
    viewFar = 3000; // se ve hasta el horizonte
    k = 8;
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
