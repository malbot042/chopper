// APACHE · A-10 — Bucle principal (paso fijo de 1/120 s)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ BUCLE PRINCIPAL
// → requirements.md §2 Plataforma y requisitos técnicos
// La simulación avanza a paso fijo (STEP) para que el vuelo y las armas no dependan de los fps;
// los efectos visuales, la cámara y el HUD se actualizan una vez por fotograma.
const clock = new THREE.Clock();
let acc = 0;
const STEP = 1 / 120;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  pollPad(dt);
  if (paused) {
    if (menuMode === 'title') {
      // fondo del menú: la base, con la cámara girando
      titleT += dt;
      heli.position.copy(S.pos);
      S.rotorSpin += dt * 28;
      rotor.rotation.y = S.rotorSpin;
      tailRotor.rotation.x = S.rotorSpin * 1.6;
      camera.position.set(BASE.x + Math.cos(titleT * 0.07) * 75, BASE_Y + 34, BASE.z + Math.sin(titleT * 0.07) * 75);
      camera.lookAt(BASE.x, BASE_Y + 2, BASE.z);
      if (titleFrame++ % 2) return; // el fondo del menú, a 30 fps
    } else if ((cmdOpen || mapOpen) && !menuMode)
      updateCamera(dt); // vista de mando o ventana del mapa: la cámara se sigue moviendo (command.js)
    else if (!needsRender) return; // en pausa la imagen no cambia: no se redibuja
    needsRender = false;
    renderer.render(scene, camera);
    drawCmdView();
    if (menuMode !== 'title') renderTgp(); // la cámara del blanco, en su hueco del panel
    return;
  }
  const ds = dt * cmdSpeed(); // (en la vista de mando, el juego puede ir al doble: command.js)
  checkMission(ds);
  freeStep(ds);
  wavesStep(ds);
  treesStep(ds); // los blindados tumban los árboles a su paso (terrain.js)
  autoQualityStep(dt);
  acc += ds;
  while (acc >= STEP) {
    step(STEP);
    mechStep(STEP);
    gearStep(STEP);
    fuelStep(STEP);
    weaponsStep(STEP);
    baseDefenseStep(STEP);
    enemiesStep(STEP);
    hostRunning = hostagesStep(STEP);
    bhStep(STEP);
    alliesStep(STEP);
    positionsStep(STEP); // posiciones estratégicas y suministros (positions.js)
    ferryStep(STEP);
    wingStep(STEP);
    supportStep(STEP);
    cmdStep(STEP);
    eventsStep(STEP);
    civiliansStep(STEP);
    acc -= STEP;
  }

  heli.position.copy(S.pos);
  heli.rotation.y = S.yaw;
  body.rotation.set(S.pitch, 0, S.roll);
  body.position.y = PLANE || GROUND ? 0 : Math.sin(performance.now() / 400) * 0.06; // ligero balanceo en vuelo estacionario
  mechVisual(dt); // patas y brazos del mech (beta) (mech.js)
  S.rotorSpin += dt * 28;
  rotor.rotation.y = S.rotorSpin;
  tailRotor.rotation.x = S.rotorSpin * 1.6;
  const lit = navLightsOn() && !(MECH && mech.k > 0); // de noche, a oscuras: apagadas (H); en mech, sin ellas
  beacon.visible = !GROUND && lit && Math.sin(performance.now() / 160) > 0.6;
  navLights[0].visible = navLights[1].visible = lit && (!GROUND || isNight());
  navLights[2].visible = GROUND ? lit && isNight() : lit && performance.now() % 1200 < 90;
  armorVisualStep(dt); // blindados: torreta, cañón, ruedas, TOW, polvo (armor.js)
  afterburnerStep(dt);
  gearVisualStep();

  const gh = groundHeightAt(S.pos.x, S.pos.z, 0);
  const alt = S.pos.y - gh;

  // polvo si vuela bajo
  if (!PLANE && !GROUND && alt < 9 && !S.dead)
    for (let n = 0; n < 3; n++) {
      const i = (dustIdx = (dustIdx + 1) % DUST),
        a = Math.random() * 6.28;
      dustPos.set([S.pos.x + Math.cos(a) * 2, gh + 0.2, S.pos.z + Math.sin(a) * 2], i * 3);
      const sp = 6 + Math.random() * 6;
      dustVel.set([Math.cos(a) * sp, 0.5 + Math.random(), Math.sin(a) * sp], i * 3);
      dustLife[i] = 1;
    }
  for (let i = 0; i < DUST; i++) {
    if (dustLife[i] <= 0) {
      dustPos[i * 3 + 1] = -100;
      continue;
    }
    dustLife[i] -= dt * 1.2;
    for (let k = 0; k < 3; k++) dustPos[i * 3 + k] += dustVel[i * 3 + k] * dt;
  }
  dustGeo.attributes.position.needsUpdate = true;

  // el sol sigue al helicóptero para que la sombra real llegue siempre
  sun.position.set(S.pos.x + sunOffset[0], sunOffset[1], S.pos.z + sunOffset[2]);
  sun.target.position.set(S.pos.x, 0, S.pos.z);

  updateFX(dt);
  weatherStep(dt);
  radioStep();
  updateCamera(dt); // (en la vista de mando, el sol sigue a la cámara)
  const speed = Math.hypot(S.vel.x, S.vel.z) * KMH; // km/h a escala (flight.js)
  const hdg = ((((-S.yaw * 180) / Math.PI) % 360) + 360) % 360;
  drawPanel(alt, speed, hdg);
  drawAirHud();
  updateBhMark();
  updateWingMark();
  updateSupMark();
  updateCmdMarks();
  waypointStep(); // al llegar al punto de referencia, se quita (mapwin.js)
  renderFrame();
  drawCmdView();
  renderTgp();
});
