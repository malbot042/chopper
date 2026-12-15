// APACHE · A-10 — Modelos del Apache y del A-10
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ AERONAVES
// heli (grupo) lleva posición y rumbo; body (hijo) lleva cabeceo y alabeo. Con el A-10 se vacía body
// y se monta el avión dentro, así el resto del código (armas, cámara, luces) sirve para los dos.
// morro hacia -Z
const heli = new THREE.Group();
const body = new THREE.Group();
heli.add(body); // body se inclina (pitch/roll); heli lleva posición y rumbo
// ---- AH-64 Apache (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
const olive = new THREE.MeshStandardMaterial({ color: '#4d5236', roughness: 0.72, metalness: 0.15 });
const panel = new THREE.MeshStandardMaterial({ color: '#40452e', roughness: 0.78, metalness: 0.15 });
const dark = new THREE.MeshStandardMaterial({ color: '#1f221c', roughness: 0.6, metalness: 0.35 });
const glass = new THREE.MeshStandardMaterial({
  color: '#4c6472',
  roughness: 0.06,
  metalness: 0.6,
  emissive: '#101c22',
});
const rocketBodyMat = new THREE.MeshStandardMaterial({ color: '#7c7f66', roughness: 0.5, metalness: 0.3 });
const add = (geo, mat, x, y, z, parent = body) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const alongZ = geo => geo.rotateX(Math.PI / 2); // eje largo de cilindros/cápsulas hacia Z
// pieza plana dada su planta [[x, z], …], extruida hacia abajo «depth» desde la altura y (alas, fuselajes)
const planform = (pts, depth, mat, y, parent) =>
  add(
    new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), {
      depth,
      bevelEnabled: false,
    }).rotateX(Math.PI / 2),
    mat,
    0,
    y,
    0,
    parent,
  );
// perfil vertical [[z, y], …] (derivas), de grosor «depth», en el plano x = 0 de «parent»
const finProfile = (pts, depth, mat, parent) =>
  add(
    new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), {
      depth,
      bevelEnabled: false,
    }).rotateY(-Math.PI / 2),
    mat,
    depth / 2,
    0,
    0,
    parent,
  );
const alongX = geo => geo.rotateZ(Math.PI / 2); // eje hacia X (ruedas, ópticas)

// frontal del contenedor Hydra: 19 tubos en panal
const honeycomb = new THREE.MeshStandardMaterial({
  roughness: 0.8,
  map: (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#4a4f35';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#0b0c09';
    const tubes = [[0, 0]];
    for (let i = 0; i < 6; i++) tubes.push([Math.cos((i * Math.PI) / 3) * 24, Math.sin((i * Math.PI) / 3) * 24]);
    for (let i = 0; i < 12; i++) tubes.push([Math.cos((i * Math.PI) / 6) * 46, Math.sin((i * Math.PI) / 6) * 46]);
    for (const [x, y] of tubes) {
      g.beginPath();
      g.arc(64 + x, 64 + y, 10, 0, 7);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })(),
});

// Perfil lateral [z, y] extruido a lo ancho (X), con aristas biseladas: da la silueta real del fuselaje.
function profile(points, width, bevel = 0.06) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.01, width - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateY(-Math.PI / 2); // forma: x→z ; extrusión → -x
  geo.translate((width - bevel * 2) / 2, 0, 0); // centrado en x
  return geo;
}

// Fuselaje central: estrecho, morro inclinado hacia los sensores, lomo que sube hasta el mástil
add(
  profile(
    [
      [-3.3, -0.72],
      [-3.45, -0.25],
      [-3.1, 0.22],
      [-1.0, 0.42],
      [0.6, 0.62],
      [2.2, 0.55],
      [2.9, 0.28],
      [2.9, -0.18],
      [1.6, -0.72],
    ],
    0.95,
    0.1,
  ),
  olive,
  0,
  0,
  0,
);
// Abultamientos laterales bajos (cajas de aviónica), anchos bajo la cabina
for (const s of [-1, 1]) {
  add(
    profile(
      [
        [-2.45, -0.15],
        [-2.0, 0.12],
        [1.2, 0.12],
        [1.65, -0.2],
        [1.45, -0.72],
        [-2.1, -0.72],
      ],
      0.38,
      0.08,
    ),
    panel,
    s * 0.6,
    0,
    0,
  );
}
// Cabina en tándem, de paneles planos: artillero delante y abajo, piloto detrás y más alto
add(
  profile(
    [
      [-2.95, 0.2],
      [-2.4, 0.74],
      [-1.6, 0.82],
      [-1.38, 1.1],
      [-0.25, 1.18],
      [0.2, 0.9],
      [0.3, 0.5],
    ],
    0.8,
    0.03,
  ),
  glass,
  0,
  0,
  0,
);
for (const z of [-2.35, -1.45, -0.3])
  add(new THREE.BoxGeometry(0.84, 0.06, 0.07), olive, 0, z < -2 ? 0.72 : z < -1 ? 0.92 : 1.12, z); // marcos
add(new THREE.BoxGeometry(0.06, 0.05, 2.6), olive, 0, 1.0, -1.25);
// Sensores del morro: TADS (cajón con dos "ojos" cilíndricos) y PNVS encima
add(new THREE.BoxGeometry(0.36, 0.42, 0.42), dark, 0, -0.42, -3.55);
for (const s of [-1, 1]) {
  add(alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 18)), dark, s * 0.3, -0.42, -3.55);
  add(alongX(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14)), glass, s * 0.42, -0.42, -3.6);
}
add(new THREE.SphereGeometry(0.15, 12, 8), dark, 0, -0.05, -3.45);
add(new THREE.BoxGeometry(0.08, 0.08, 0.1), glass, 0, -0.08, -3.6);
// Cañón M230 bajo la barbilla, cañón largo hacia delante
add(new THREE.BoxGeometry(0.3, 0.22, 0.42), dark, 0, -0.88, -1.95);
add(alongZ(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 8)), dark, 0, -0.95, -2.6);
// "Caseta" entre motores, bajo el mástil
add(
  profile(
    [
      [-0.55, 0.55],
      [-0.25, 1.02],
      [1.3, 1.02],
      [2.2, 0.5],
    ],
    0.7,
    0.08,
  ),
  olive,
  0,
  0,
  0,
);
// Motores altos a los lados: tomas redondas al frente, toberas hacia fuera atrás
for (const s of [-1, 1]) {
  add(alongZ(new THREE.CapsuleGeometry(0.33, 1.5, 6, 16)), olive, s * 0.78, 0.72, 0.85);
  add(alongZ(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 18)), dark, s * 0.78, 0.72, -0.24);
  add(new THREE.TorusGeometry(0.27, 0.05, 8, 20), panel, s * 0.78, 0.72, -0.2);
  add(new THREE.BoxGeometry(0.35, 0.2, 1.3), olive, s * 0.5, 0.6, 0.85);
  const ex = add(alongZ(new THREE.CylinderGeometry(0.2, 0.26, 0.55, 12)), dark, s * 0.92, 0.74, 2.05);
  ex.rotation.y = s * 0.55;
}
// Alas cortas rectas con carenado en la punta; Hellfire dentro, Hydra fuera
for (const s of [-1, 1]) {
  add(new THREE.BoxGeometry(1.45, 0.1, 0.62), olive, s * 1.18, 0.12, 0.25);
  add(alongZ(new THREE.CapsuleGeometry(0.1, 0.55, 4, 10)), panel, s * 1.92, 0.12, 0.25);
  for (const px of [1.05, 1.6]) add(new THREE.BoxGeometry(0.08, 0.28, 0.32), dark, s * px, -0.05, 0.25);
  // lanzador de 4 Hellfire
  add(new THREE.BoxGeometry(0.34, 0.08, 0.95), dark, s * 1.05, -0.22, 0.2);
  for (const dx of [-0.1, 0.1])
    for (const dy of [-0.32, -0.52]) {
      add(alongZ(new THREE.CapsuleGeometry(0.065, 0.8, 4, 8)), rocketBodyMat, s * 1.05 + dx, dy, 0.15);
    }
  // contenedor de 19 cohetes Hydra, con el frontal en panal
  add(alongZ(new THREE.CylinderGeometry(0.22, 0.22, 1.05, 16)), panel, s * 1.6, -0.38, 0.3);
  add(alongZ(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16)), honeycomb, s * 1.6, -0.38, -0.23);
}
// Tren principal adelantado con brazos inclinados, y rueda de cola
for (const s of [-1, 1]) {
  const arm = add(new THREE.BoxGeometry(0.08, 0.08, 0.75), dark, s * 0.82, -1.05, -1.3);
  arm.rotation.x = -0.75;
  const shock = add(new THREE.BoxGeometry(0.06, 0.6, 0.06), dark, s * 0.78, -0.95, -1.0);
  shock.rotation.z = s * 0.25;
  add(alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16)), dark, s * 0.86, -1.27, -1.55);
}
add(new THREE.BoxGeometry(0.06, 1.1, 0.06), dark, 0, -0.6, 7.25).rotation.x = 0.3;
add(alongX(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12)), dark, 0, -1.2, 7.45);
// Viga de cola larga y cónica, subiendo un poco hacia atrás
const boom = add(alongZ(new THREE.CylinderGeometry(0.2, 0.4, 5.0, 10)), olive, 0, 0.25, 5.2);
boom.rotation.x = -0.045;
// Deriva en flecha, estabilizador bajo y rotor de cola en tijera a la izquierda
add(
  profile(
    [
      [6.85, 0.3],
      [7.75, 0.3],
      [8.05, 2.05],
      [7.55, 2.1],
    ],
    0.14,
    0.03,
  ),
  olive,
  0,
  0,
  0,
);
add(new THREE.BoxGeometry(1.75, 0.05, 0.5), olive, 0, 0.32, 7.85);
const tailRotor = new THREE.Group();
tailRotor.name = 'tailRotor';
tailRotor.position.set(-0.16, 1.85, 7.75);
body.add(tailRotor);
add(alongX(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10)), dark, 0, 0, 0, tailRotor);
for (const a of [0, 0.95, Math.PI, Math.PI + 0.95]) {
  const b = new THREE.Group();
  b.rotation.x = a;
  tailRotor.add(b);
  add(new THREE.BoxGeometry(0.03, 0.8, 0.13), dark, -0.05, 0.45, 0, b);
}
// Mástil, rotor principal de 4 palas y radar Longbow (disco sobre el buje)
add(new THREE.CylinderGeometry(0.1, 0.12, 0.6, 10), dark, 0, 1.3, 0.1);
const rotor = new THREE.Group();
rotor.name = 'rotor'; // (por el nombre lo encuentran las copias: ferry.js)
rotor.position.set(0, 1.6, 0.1);
body.add(rotor);
add(new THREE.CylinderGeometry(0.3, 0.32, 0.18, 12), dark, 0, 0, 0, rotor);
for (let i = 0; i < 4; i++) {
  const b = new THREE.Group();
  b.rotation.y = (i * Math.PI) / 2;
  rotor.add(b);
  add(new THREE.BoxGeometry(0.5, 0.1, 0.14), dark, 0.4, 0, 0, b); // brazo del buje
  add(new THREE.BoxGeometry(4.4, 0.04, 0.3), dark, 2.75, 0, 0, b); // pala
}
add(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), dark, 0, 1.85, 0.1);
const radar = add(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 24), olive, 0, 2.15, 0.1);
add(new THREE.SphereGeometry(0.42, 24, 8), olive, 0, 2.15, 0.1).scale.set(1, 0.32, 1);
scene.add(heli);
// otro Apache aparcado en la base
// (en el portaaviones, en la cubierta, a proa del puente y fuera de la pista)
const parked = heli.clone(true),
  PARK = SC.carrier ? { x: CARRIER.x + 15, z: CARRIER.z - 40 } : { x: BASE.x - 22, z: BASE.z + 14 };
parked.position.set(PARK.x, BASE_Y + 1.5, PARK.z);
parked.rotation.y = 0.5;
scene.add(parked);
obstacles.push({ x: PARK.x, z: PARK.z, hw: 3, hd: 4, h: BASE_Y + 3.2 });
// ---- A-10 Thunderbolt II (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
function buildA10() {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ color: '#737c80', roughness: 0.7, metalness: 0.2 });
  const grey2 = new THREE.MeshStandardMaterial({ color: '#5f676b', roughness: 0.75, metalness: 0.2 });
  const darkG = new THREE.MeshStandardMaterial({ color: '#2b2f31', roughness: 0.6, metalness: 0.4 });
  const put = (geo, mat, x, y, z) => add(geo, mat, x, y, z, g);
  // fuselaje: morro redondeado y cono de cola
  put(alongZ(new THREE.CapsuleGeometry(0.72, 5.2, 8, 16)), grey, 0, 0, -0.9).scale.set(1, 1.08, 1);
  put(alongZ(new THREE.CylinderGeometry(0.32, 0.66, 3.2, 14)), grey, 0, 0.12, 3.8);
  // cabina de burbuja
  put(new THREE.SphereGeometry(0.5, 16, 10), glass, 0, 0.62, -2.7).scale.set(0.95, 0.8, 1.6);
  put(new THREE.BoxGeometry(0.9, 0.12, 0.25), darkG, 0, 0.6, -1.9);
  // cañón GAU-8 bajo el morro
  put(alongZ(new THREE.CylinderGeometry(0.11, 0.13, 1.0, 8)), darkG, 0, -0.42, -4.6);
  // alas rectas (algo de flecha en el borde de ataque) y punteras
  const wing = new THREE.Shape(
    [
      [-0.75, -1.1],
      [-6.0, -0.55],
      [-6.0, 0.6],
      [-0.75, 0.95],
      [0.75, 0.95],
      [6.0, 0.6],
      [6.0, -0.55],
      [0.75, -1.1],
    ].map(([x, z]) => new THREE.Vector2(x, z)),
  );
  const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.18, bevelEnabled: false }).rotateX(Math.PI / 2);
  put(wg, grey2, 0, -0.2, -0.3);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.35, 0.12, 1.2), grey, s * 6.05, -0.28, -0.3);
  // góndolas de los trenes y soportes de armas bajo el ala
  for (const s of [-1, 1]) {
    put(alongZ(new THREE.CapsuleGeometry(0.28, 1.4, 4, 10)), grey, s * 1.75, -0.55, -0.55);
    for (const x of [2.6, 3.6, 4.6]) {
      put(new THREE.BoxGeometry(0.1, 0.22, 0.7), darkG, s * x, -0.52, -0.25);
      put(alongZ(new THREE.CapsuleGeometry(0.15, 0.9, 4, 8)), x === 2.6 ? darkG : rocketBodyMat, s * x, -0.78, -0.25);
    }
  }
  // dos motores altos en la parte trasera, con pilones
  for (const s of [-1, 1]) {
    put(alongZ(new THREE.CapsuleGeometry(0.58, 1.9, 6, 16)), grey, s * 1.2, 0.98, 2.3);
    put(new THREE.TorusGeometry(0.5, 0.09, 8, 20), darkG, s * 1.2, 0.98, 1.05);
    put(new THREE.CircleGeometry(0.46, 20).rotateY(Math.PI), darkG, s * 1.2, 0.98, 1.06);
    put(alongZ(new THREE.CylinderGeometry(0.36, 0.44, 0.4, 14)), darkG, s * 1.2, 0.98, 3.55);
    put(new THREE.BoxGeometry(0.22, 0.55, 1.2), grey2, s * 0.68, 0.62, 2.3);
  }
  // estabilizador horizontal y dos derivas en los extremos
  put(new THREE.BoxGeometry(4.6, 0.12, 1.1), grey2, 0, 0.25, 5.05);
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(0.12, 2.0, 1.25), grey2, s * 2.3, 0.95, 5.1);
    put(new THREE.BoxGeometry(0.14, 0.12, 1.3), grey, s * 2.3, 1.95, 5.15);
  }
  g.traverse(o => (o.castShadow = true));
  return g;
}
// ---- F-14 Tomcat (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
// Morro largo y fino con radomo en punta, cabina en tándem con el panel antirreflejos negro, el fuselaje
// central plano y ancho («pancake») con los grandes guantes delante de las alas, las dos góndolas de
// motor muy separadas con tomas rectangulares, alas largas en flecha, estabilizadores enormes que
// sobresalen tras las toberas y dos derivas abiertas hacia fuera sobre los motores, con la punta negra.
function buildF14() {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ color: '#a7afb4', roughness: 0.6, metalness: 0.25 });
  const light = new THREE.MeshStandardMaterial({ color: '#b9c0c4', roughness: 0.6, metalness: 0.2 });
  const darkG = new THREE.MeshStandardMaterial({ color: '#25292c', roughness: 0.5, metalness: 0.4 });
  const nozzle = new THREE.MeshStandardMaterial({ color: '#4a4540', roughness: 0.5, metalness: 0.6 });
  const burner = new THREE.MeshBasicMaterial({ color: '#ff9a3a' });
  const put = (geo, mat, x, y, z) => add(geo, mat, x, y, z, g);
  const flat = (pts, depth, mat, y) => planform(pts, depth, mat, y, g);
  const wings = [];
  g.userData.wings = wings;
  // morro: radomo en punta, sonda y fuselaje delantero algo aplastado
  put(alongZ(new THREE.ConeGeometry(0.42, 1.7, 16)).rotateY(Math.PI), light, 0, 0.12, -7.05);
  put(alongZ(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 4)), darkG, 0, 0.12, -8.15);
  put(alongZ(new THREE.CylinderGeometry(0.42, 0.62, 4.4, 16)), grey, 0, 0.1, -4.0).scale.set(1, 0.88, 1);
  // cabina en tándem y panel antirreflejos
  put(new THREE.SphereGeometry(0.42, 18, 10), glass, 0, 0.6, -3.7).scale.set(0.95, 1.1, 3.2);
  put(new THREE.BoxGeometry(0.62, 0.05, 1.0), darkG, 0, 0.52, -5.4);
  put(alongZ(new THREE.CylinderGeometry(0.3, 0.55, 3.2, 12)), grey, 0, 0.32, -0.6).scale.set(1, 0.7, 1); // lomo
  // fuselaje central plano y guantes (de una pieza)
  flat(
    [
      [-0.6, -3.2],
      [-2.0, -0.9],
      [-2.0, 4.4],
      [2.0, 4.4],
      [2.0, -0.9],
      [0.6, -3.2],
    ],
    0.34,
    grey,
    0.16,
  );
  for (const s of [-1, 1]) {
    // góndolas de motor separadas, tomas rectangulares y toberas con postcombustión
    put(alongZ(new THREE.CylinderGeometry(0.5, 0.52, 6.0, 16)), grey, s * 1.3, -0.3, 1.6);
    put(new THREE.BoxGeometry(0.95, 0.85, 1.6), grey, s * 1.3, -0.25, -1.6);
    put(new THREE.BoxGeometry(0.8, 0.7, 0.05), darkG, s * 1.3, -0.25, -2.42);
    put(alongZ(new THREE.CylinderGeometry(0.4, 0.5, 0.8, 16)), nozzle, s * 1.3, -0.3, 5.0);
    put(new THREE.CircleGeometry(0.34, 16), burner, s * 1.3, -0.3, 5.41);
    // alas largas de flecha variable: giran sobre su pivote en el guante (ver wingSweep, en flight.js)
    const wing = new THREE.Group();
    wing.position.set(s * 1.9, 0, 0.4);
    g.add(wing);
    planform(
      [
        [0, -1.0],
        [s * 5.5, 2.2],
        [s * 5.6, 2.8],
        [0, 1.1],
      ],
      0.1,
      light,
      0.02,
      wing,
    );
    wings.push({ wing, s });
    // estabilizadores grandes, más atrás que las toberas
    flat(
      [
        [s * 1.6, 3.4],
        [s * 4.3, 5.7],
        [s * 4.3, 6.3],
        [s * 1.6, 5.9],
      ],
      0.08,
      light,
      -0.25,
    );
    // deriva en flecha sobre cada motor, abierta hacia fuera, con la punta negra
    const fin = new THREE.Group();
    fin.position.set(s * 1.3, 0.15, 0);
    fin.rotation.z = -s * 0.14;
    g.add(fin);
    finProfile(
      [
        [2.2, 0],
        [4.9, 0],
        [5.4, 2.4],
        [4.5, 2.4],
      ],
      0.1,
      grey,
      fin,
    );
    add(new THREE.BoxGeometry(0.12, 0.3, 0.95), darkG, 0, 2.25, 4.98, fin);
    // Sidewinder en el pilón del guante y Phoenix bajo el túnel
    put(alongZ(new THREE.CapsuleGeometry(0.08, 1.3, 4, 8)), rocketBodyMat, s * 2.2, -0.35, -0.3);
    put(alongZ(new THREE.CapsuleGeometry(0.14, 1.9, 4, 8)), rocketBodyMat, s * 0.45, -0.45, 1.0);
  }
  g.traverse(o => (o.castShadow = true));
  return g;
}
if (AIRCRAFT === 'a10') {
  body.clear();
  body.add(buildA10());
} else if (F14) {
  body.clear();
  body.add(buildF14());
}
const f14Wings = F14 ? body.children[0].userData.wings : [];
// un A-10 aparcado junto a la pista (en el portaaviones, un F-14 en la cubierta, a proa)
const parkedA10 = SC.carrier ? buildF14() : buildA10();
if (SC.carrier) {
  parkedA10.position.set(CARRIER.x + 15, CARRIER.deck + 1.1, CARRIER.z - 95);
  parkedA10.rotation.y = 2.6;
} else {
  parkedA10.position.set(RW.x - MX * 16, 1.1, RW.z + 70);
  parkedA10.rotation.y = MX * 1.2;
}
scene.add(parkedA10);
obstacles.push({ x: parkedA10.position.x, z: parkedA10.position.z, hw: 6, hd: 6, h: RW.y + 3 });

// polvo del rotor cerca del suelo
const DUST = 120;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(DUST * 3),
  dustVel = new Float32Array(DUST * 3),
  dustLife = new Float32Array(DUST);
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({ color: '#d8c49a', size: 0.9, transparent: true, opacity: 0.6, depthWrite: false }),
);
dust.frustumCulled = false;
scene.add(dust);
let dustIdx = 0;
