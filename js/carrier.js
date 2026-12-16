// APACHE · A-10 — Portaaviones y escoltas (base propia en el Pacífico)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ PORTAAVIONES
// → requirements.md §3.4 Portaaviones (Pacífico)
// En el escenario del Pacífico la base es un portaaviones al sur de la isla, con dos escoltas.
// La cubierta (CARRIER.deck m sobre el mar) es un obstáculo de esa altura: el Apache se posa en ella
// como en un tejado y los aviones despegan y aterrizan en la pista pintada a lo largo (RW, con RW.y).
// El puente de mando, por estribor, es un obstáculo más alto. A popa por estribor está el helipuerto
// (BASE), donde el Apache se rearma, y el del Black Hawk (BH_PAD). Las escoltas llevan los SAM y parte
// de los antiaéreos de la defensa de la base (basedefense.js). Sus obstáculos llevan ship (minimapa).
// ESCORTS: centros de las escoltas (también para el mapa de la ficha, que se dibuja desde el menú)
const ESCORTS = [
  { x: CARRIER.x - 150, z: CARRIER.z - 50, len: 96, beam: 14, deck: 5 },
  { x: CARRIER.x + 150, z: CARRIER.z + 70, len: 96, beam: 14, deck: 5 },
];
if (SC.carrier) {
  const C = CARRIER;
  const hullMat = new THREE.MeshStandardMaterial({ color: '#69727a', roughness: 0.7, metalness: 0.25 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#3c4043', roughness: 0.95 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: 0.8 });
  const lineMat = new THREE.MeshBasicMaterial({ color: '#e8e6dc' });
  const yellowMat = new THREE.MeshBasicMaterial({ color: '#f2d24a' });
  const foamMat = new THREE.MeshBasicMaterial({
    color: '#e6f2f4',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const add = m => {
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // casco visto desde arriba (proa al norte), extruido hacia arriba hasta la altura h. El contorno va
  // en (x, -z) relativo al centro; rotateX(-π/2) pone la extrusión en vertical.
  function hull(cx, cz, len, beam, h, mat) {
    const L = len / 2,
      B = beam / 2;
    const s = new THREE.Shape();
    s.moveTo(-B * 0.8, -L);
    s.lineTo(B * 0.8, -L);
    s.lineTo(B, -L * 0.6);
    s.lineTo(B, L * 0.45);
    s.quadraticCurveTo(B * 0.9, L * 0.85, 0, L);
    s.quadraticCurveTo(-B * 0.9, L * 0.85, -B, L * 0.45);
    s.lineTo(-B, -L * 0.6);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
    const m = add(new THREE.Mesh(geo, mat));
    m.position.set(cx, 0, cz);
    return m;
  }
  // estela: espuma blanca a popa y a los lados de la proa (decorado)
  function wake(cx, cz, len, beam) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(beam * 0.9, len * 0.9), foamMat);
    w.rotation.x = -Math.PI / 2;
    w.position.set(cx, 0.05, cz + len * 0.95);
    w.scale.x = 0.7;
    scene.add(w);
    for (const sd of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3, len * 0.35), foamMat);
      b.rotation.set(-Math.PI / 2, 0, sd * 0.35);
      b.position.set(cx + sd * beam * 0.62, 0.05, cz - len * 0.3);
      scene.add(b);
    }
  }

  // ---- portaaviones ----
  // casco bajo la cubierta, más estrecho, y la cubierta de vuelo que vuela por encima
  hull(C.x, C.z, C.len - 20, C.beam * 0.72, C.deck - 1.4, hullMat);
  const deck = add(new THREE.Mesh(new THREE.BoxGeometry(C.beam, 1.4, C.len), hullMat));
  deck.position.set(C.x, C.deck - 0.7, C.z);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(C.beam - 0.6, C.len - 0.6), deckMat);
  top.rotation.x = -Math.PI / 2;
  top.position.set(C.x, C.deck + 0.02, C.z);
  top.receiveShadow = true;
  scene.add(top);
  obstacles.push({ x: C.x, z: C.z, hw: C.beam / 2, hd: C.len / 2, h: C.deck, ship: true });
  wake(C.x, C.z, C.len, C.beam);
  // bordes de la pista en amarillo, a lo largo de la cubierta
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, RW.len), yellowMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set(RW.x + sx * (RW.w / 2 + 0.6), C.deck + 0.07, RW.z);
    scene.add(l);
  }
  // puente de mando (la «isla») por estribor, con su mástil y su radar
  const isl = { x: C.x + 16, z: C.z + 25 };
  const tower = add(new THREE.Mesh(new THREE.BoxGeometry(8, 12, 30), hullMat));
  tower.position.set(isl.x, C.deck + 6, isl.z);
  const bridge = add(new THREE.Mesh(new THREE.BoxGeometry(9, 3, 14), hullMat));
  bridge.position.set(isl.x, C.deck + 13.5, isl.z - 6);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(9.1, 1, 14.1), glassMat);
  glass.position.set(isl.x, C.deck + 13.6, isl.z - 6);
  scene.add(glass);
  const mast = add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 9, 8), darkMat));
  mast.position.set(isl.x, C.deck + 19.5, isl.z - 2);
  const dish = add(new THREE.Mesh(new THREE.BoxGeometry(5, 1.6, 0.3), darkMat));
  dish.position.set(isl.x, C.deck + 22, isl.z - 2);
  dish.rotation.y = 0.6;
  for (const dz of [8, 13]) {
    const stack = add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 3), darkMat));
    stack.position.set(isl.x, C.deck + 14, isl.z + dz);
  }
  obstacles.push({ x: isl.x, z: isl.z, hw: 4.5, hd: 15, h: C.deck + 23, ship: true });
  // número del barco en la cubierta, a proa (rayas blancas como cifras)
  for (const [dx, w, d] of [
    [-3, 0.8, 9],
    [0, 3, 0.8],
    [0, 3, 0.8],
    [3, 0.8, 9],
  ]) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
    n.rotation.x = -Math.PI / 2;
    n.position.set(RW.x + dx, C.deck + 0.07, C.z - C.len / 2 + 30);
    scene.add(n);
  }
  // helipuerto del Apache (BASE), con la H y el círculo amarillo, como el de tierra
  const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshStandardMaterial({ color: '#4d4d4a' }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(BASE.x, C.deck + 0.05, BASE.z);
  scene.add(pad);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6, 6.5, 40), yellowMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(BASE.x, C.deck + 0.06, BASE.z);
  scene.add(ring);
  for (const [w, d, x] of [
    [0.7, 5, -1.6],
    [0.7, 5, 1.6],
    [3.2, 0.7, 0],
  ]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(BASE.x + x, C.deck + 0.06, BASE.z);
    scene.add(m);
  }
  // bandera en el mástil
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.5),
    new THREE.MeshStandardMaterial({ color: '#3a6fb0', side: THREE.DoubleSide }),
  );
  flag.position.set(isl.x + 1.3, C.deck + 23.5, isl.z - 2);
  scene.add(flag);

  // ---- escoltas: casco, superestructura y una chimenea ----
  for (const e of ESCORTS) {
    hull(e.x, e.z, e.len, e.beam, e.deck, hullMat);
    obstacles.push({ x: e.x, z: e.z, hw: e.beam / 2, hd: e.len / 2, h: e.deck, ship: true });
    const sup = add(new THREE.Mesh(new THREE.BoxGeometry(e.beam * 0.6, 7, 26), hullMat));
    sup.position.set(e.x, e.deck + 3.5, e.z - 2);
    const stack = add(new THREE.Mesh(new THREE.BoxGeometry(3, 4, 4), darkMat));
    stack.position.set(e.x, e.deck + 9, e.z + 4);
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 8, 8), darkMat));
    m.position.set(e.x, e.deck + 11, e.z - 8);
    obstacles.push({ x: e.x, z: e.z - 2, hw: e.beam * 0.3, hd: 13, h: e.deck + 15, ship: true });
    wake(e.x, e.z, e.len, e.beam);
  }
}
