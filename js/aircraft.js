// APACHE · A-10 — Modelos del Apache y del A-10
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ AERONAVES
// → requirements.md §4.1 Estructura común
// heli (grupo) lleva posición y rumbo; body (hijo) lleva cabeceo y alabeo. Con el A-10 se vacía body
// y se monta el avión dentro, así el resto del código (armas, cámara, luces) sirve para los dos.
// morro hacia -Z
const heli = new THREE.Group();
const body = new THREE.Group();
heli.add(body); // body se inclina (pitch/roll); heli lleva posición y rumbo
// ---- Camuflaje según el escenario (Apache y A-10; el F-14 lleva la librea de la Armada) ----
// → requirements.md §4.1 Estructura común
// Manchas de tres tonos calculadas en el shader a partir de la posición de cada vértice en el espacio
// de la aeronave (atributo camoPos, ver bakeCamo): el dibujo sigue de una pieza a otra sin depender de
// sus UV. El color del material multiplica el camuflaje (más oscuro en los paneles).
const CAMO = {
  desierto: ['#c4aa7a', '#9b7f57', '#6c5839'],
  selva: ['#55633a', '#313c23', '#5e4d32'],
  pacifico: ['#8e9aa2', '#6b7984', '#4b5965'],
  artico: ['#d9dee1', '#9aa3a9', '#59626a'],
};
const CAMO_COLS = CAMO[MISSION?.scenario] ?? CAMO.desierto;
// cols: los tres tonos (por defecto, los del escenario; los blindados llevan los suyos, armor.js)
function camoMat(color, scale, roughness = 0.72, cols = CAMO_COLS) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 });
  m.userData.camo = true;
  m.onBeforeCompile = sh => {
    sh.uniforms.camoA = { value: new THREE.Color(cols[0]) };
    sh.uniforms.camoB = { value: new THREE.Color(cols[1]) };
    sh.uniforms.camoC = { value: new THREE.Color(cols[2]) };
    sh.uniforms.camoK = { value: scale };
    sh.vertexShader =
      'attribute vec3 camoPos;\nvarying vec3 vCamo;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCamo = camoPos;');
    sh.fragmentShader =
      `uniform vec3 camoA, camoB, camoC;
uniform float camoK;
varying vec3 vCamo;
float camoHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float camoNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(camoHash(i), camoHash(i + vec3(1, 0, 0)), f.x), mix(camoHash(i + vec3(0, 1, 0)), camoHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(camoHash(i + vec3(0, 0, 1)), camoHash(i + vec3(1, 0, 1)), f.x), mix(camoHash(i + vec3(0, 1, 1)), camoHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float camoFbm(vec3 p) { return camoNoise(p) * 0.62 + camoNoise(p * 2.1 + 7.3) * 0.38; }
vec3 camoColor(vec3 p) {
  vec3 c = mix(camoA, camoB, smoothstep(0.5, 0.54, camoFbm(p)));
  return mix(c, camoC, smoothstep(0.6, 0.64, camoFbm(p * 1.3 + 19.1)));
}
` +
      sh.fragmentShader.replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse * camoColor(vCamo * camoK), opacity );',
      );
  };
  m.customProgramCacheKey = () => 'camo';
  return m;
}
// guarda en cada malla con camuflaje la posición de sus vértices en el espacio de «root»
function bakeCamo(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(),
    M = new THREE.Matrix4(),
    v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !o.material.userData?.camo || o.geometry.attributes.camoPos) return;
    M.multiplyMatrices(inv, o.matrixWorld);
    const p = o.geometry.attributes.position,
      a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M);
      a.set([v.x, v.y, v.z], i * 3);
    }
    o.geometry.setAttribute('camoPos', new THREE.BufferAttribute(a, 3));
  });
}
// ---- AH-64 Apache (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
// → requirements.md §4.2 AH-64 Apache (modelo)
const olive = camoMat('#ffffff', 0.85);
const panel = camoMat('#c9c9c9', 0.85, 0.78);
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
// ---- Calcomanías y líneas de paneles (F-14, A-10, Apache) ----
// → requirements.md §4.1 Estructura común
// textura de lienzo de w × h px dibujada por draw(g, w, h)
function decalTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function drawStar(g, cx, cy, r, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      rr = i % 2 ? r * 0.4 : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
const decalMat = map =>
  new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    alphaTest: 0.35,
    roughness: 0.65,
    metalness: 0.1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  });
// texto centrado en un lienzo (rótulos y números)
const textDecal = (txt, w, h, font, fill) =>
  decalMat(
    decalTex(w, h, g => {
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = fill;
      g.fillText(txt, w / 2, h / 2 + 2);
    }),
  );
// un plano de w × h con la calcomanía; rot: giro en Y (costados) o 'up' (mirando arriba)
function decalOn(parent, mat, w, h, x, y, z, rot) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  if (rot === 'up') m.rotation.x = -Math.PI / 2;
  else m.rotation.y = rot;
  m.position.set(x, y, z);
  m.renderOrder = 2;
  m.castShadow = false;
  parent.add(m);
  return m;
}
const seamMat = new THREE.MeshBasicMaterial({ color: '#8c8f8c' });
// línea fina en planta (paneles) de (x1, z1) a (x2, z2), a la altura y
function seamOn(parent, x1, z1, x2, z2, y, w = 0.022, mat = seamMat) {
  const dx = x2 - x1,
    dz = z2 - z1,
    l = Math.hypot(dx, dz),
    nx = (-dz / l) * w,
    nz = (dx / l) * w;
  const m = planform(
    [
      [x1 - nx, z1 - nz],
      [x2 - nx, z2 - nz],
      [x2 + nx, z2 + nz],
      [x1 + nx, z1 + nz],
    ],
    0.004,
    mat,
    y,
    parent,
  );
  m.castShadow = false;
  return m;
}
// insignia de estrella y barras de baja visibilidad (solo el contorno, en gris oscuro)
let LOWVIS = null;
const lowVisInsignia = () =>
  (LOWVIS ??= decalMat(
    decalTex(256, 128, g => {
      g.strokeStyle = 'rgba(30,32,34,.85)';
      g.lineWidth = 7;
      g.strokeRect(26, 46, 204, 36);
      g.beginPath();
      g.arc(128, 64, 58, 0, 7);
      g.fillStyle = 'rgba(0,0,0,0)';
      g.globalCompositeOperation = 'destination-out';
      g.fill();
      g.globalCompositeOperation = 'source-over';
      g.stroke();
      drawStar(g, 128, 66, 52, 'rgba(30,32,34,.85)');
    }),
  ));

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
// Cabina en tándem, de paneles planos: artillero delante y abajo, piloto detrás y más alto. Desde la
// cabina del piloto (camera.js) el cristal y sus marcos no se ven (pitHide): taparían la vista al frente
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
).userData.pitHide = true;
for (const z of [-2.35, -1.45, -0.3])
  add(new THREE.BoxGeometry(0.84, 0.06, 0.07), olive, 0, z < -2 ? 0.72 : z < -1 ? 0.92 : 1.12, z).userData.pitHide =
    true; // marcos
add(new THREE.BoxGeometry(0.06, 0.05, 2.6), olive, 0, 1.0, -1.25).userData.pitHide = true;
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
bakeCamo(body);
apacheDetails(body);
// el Apache, en su propio grupo dentro de body: se cambia por el modelo del vehículo que llevas (setBodyModel)
const apacheModel = new THREE.Group();
apacheModel.add(...body.children);
body.add(apacheModel);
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
// → requirements.md §4.3 A-10 Thunderbolt II (modelo)
function buildA10() {
  const g = new THREE.Group();
  // en el Pacífico, librea de escuadrón (gris claro, morro y derivas negros; ver a10Details); en los
  // demás escenarios, camuflaje
  const grey = A10_LIVERY
    ? new THREE.MeshStandardMaterial({ color: '#d3d5d2', roughness: 0.62, metalness: 0.18 })
    : camoMat('#ffffff', 0.5, 0.7);
  const grey2 = A10_LIVERY
    ? new THREE.MeshStandardMaterial({ color: '#c2c5c2', roughness: 0.66, metalness: 0.18 })
    : camoMat('#d2d2d2', 0.5, 0.75);
  const finMat = A10_LIVERY
      ? new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.55, metalness: 0.25 })
      : grey2,
    tipMat = A10_LIVERY ? new THREE.MeshStandardMaterial({ color: '#e8a91c', roughness: 0.5, metalness: 0.15 }) : grey;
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
    put(new THREE.BoxGeometry(0.12, 2.0, 1.25), finMat, s * 2.3, 0.95, 5.1);
    put(new THREE.BoxGeometry(0.14, 0.12, 1.3), tipMat, s * 2.3, 1.95, 5.15);
  }
  bakeCamo(g);
  g.traverse(o => (o.castShadow = true));
  a10Details(g);
  return g;
}
// ---- F-14 Tomcat (morro hacia -Z; 1 unidad ≈ 1,5 m) ----
// → requirements.md §4.4 F-14 Tomcat (modelo)
// Morro largo y fino con radomo en punta, cabina en tándem, el fuselaje central plano y ancho
// («pancake») con los grandes guantes delante de las alas, las dos góndolas de motor muy separadas con
// tomas rectangulares, alas largas en flecha, estabilizadores enormes tras las toberas y dos derivas
// abiertas hacia fuera sobre los motores.
// Decoración de escuadrón embarcado: gris claro, panel antirreflejos y marco de la cabina en negro,
// derivas negras con la punta amarilla, calavera y tibias y letras amarillas; flecha amarilla, número
// 200 e insignia de estrella y barras en el costado; en las alas, flaps blancos, líneas de paneles,
// listón del borde de ataque, la insignia (ala derecha) y el número (izquierda). Las calcomanías son
// planos con textura de lienzo (F14_DECALS, compartidas por todos los F-14 de la escena).
let F14_DECALS = null;
function f14Decals() {
  if (F14_DECALS) return F14_DECALS;
  const tex = decalTex,
    star = drawStar,
    mat = decalMat;
  F14_DECALS = {
    // estrella y barras: círculo azul marino, estrella blanca, barras blancas con franja roja
    insignia: mat(
      tex(256, 128, (g, w, h) => {
        g.fillStyle = '#1e2c48';
        g.fillRect(20, 40, 216, 48);
        g.fillStyle = '#f2f2ee';
        g.fillRect(26, 46, 204, 36);
        g.fillStyle = '#b5232b';
        g.fillRect(26, 58, 204, 12);
        g.beginPath();
        g.arc(128, 64, 60, 0, 7);
        g.fillStyle = '#1e2c48';
        g.fill();
        star(g, 128, 66, 54, '#f2f2ee');
      }),
    ),
    // calavera y tibias con las letras amarillas a los lados
    skull: mat(
      tex(256, 256, g => {
        g.lineCap = 'round';
        g.strokeStyle = '#e9e7df';
        g.lineWidth = 22;
        for (const [x1, y1, x2, y2] of [
          [70, 150, 186, 236],
          [186, 150, 70, 236],
        ]) {
          g.beginPath();
          g.moveTo(x1, y1);
          g.lineTo(x2, y2);
          g.stroke();
        }
        g.fillStyle = '#e9e7df';
        for (const [x, y] of [
          [62, 142],
          [70, 160],
          [194, 142],
          [186, 160],
          [62, 244],
          [70, 228],
          [194, 244],
          [186, 228],
        ]) {
          g.beginPath();
          g.arc(x, y, 12, 0, 7);
          g.fill();
        }
        g.beginPath();
        g.ellipse(128, 104, 50, 54, 0, 0, 7);
        g.fill();
        g.fillRect(100, 132, 56, 44);
        g.fillStyle = '#111';
        for (const x of [107, 149]) {
          g.beginPath();
          g.ellipse(x, 108, 15, 17, 0, 0, 7);
          g.fill();
        }
        g.beginPath();
        g.moveTo(128, 124);
        g.lineTo(120, 142);
        g.lineTo(136, 142);
        g.fill();
        for (let x = 108; x <= 148; x += 10) g.fillRect(x, 158, 3, 18);
        g.font = 'bold 72px Georgia, serif';
        g.textAlign = 'center';
        g.lineWidth = 6;
        g.strokeStyle = '#1a1a1a';
        g.fillStyle = '#f0b11c';
        for (const [t, x] of [
          ['A', 34],
          ['J', 224],
        ]) {
          g.strokeText(t, x, 90);
          g.fillText(t, x, 90);
        }
      }),
    ),
    // flecha amarilla con borde negro (costado, tras el morro)
    chevron: mat(
      tex(256, 128, g => {
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(16, 64);
        g.lineTo(110, 10);
        g.lineTo(240, 10);
        g.lineTo(150, 64);
        g.lineTo(240, 118);
        g.lineTo(110, 118);
        g.closePath();
        g.fillStyle = '#f0b11c';
        g.fill();
        g.lineWidth = 10;
        g.strokeStyle = '#141414';
        g.stroke();
      }),
    ),
    // número del avión y rótulo de la Armada
    modex: mat(
      tex(256, 96, g => {
        g.font = 'bold 84px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#1b1b1b';
        g.fillText('200', 128, 52);
      }),
    ),
    navy: mat(
      tex(256, 64, g => {
        g.font = 'bold 50px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#1b1b1b';
        g.fillText('NAVY', 128, 34);
      }),
    ),
  };
  return F14_DECALS;
}
function buildF14() {
  const g = new THREE.Group();
  const DEC = f14Decals();
  const grey = new THREE.MeshStandardMaterial({ color: '#b9bcb8', roughness: 0.62, metalness: 0.2 });
  const light = new THREE.MeshStandardMaterial({ color: '#c9cbc7', roughness: 0.6, metalness: 0.18 });
  const white = new THREE.MeshStandardMaterial({ color: '#e7e7e1', roughness: 0.55, metalness: 0.1 });
  const black = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.55, metalness: 0.25 });
  const darkG = new THREE.MeshStandardMaterial({ color: '#25292c', roughness: 0.5, metalness: 0.4 });
  const yellow = new THREE.MeshStandardMaterial({ color: '#e8a91c', roughness: 0.5, metalness: 0.15 });
  const red = new THREE.MeshBasicMaterial({ color: '#c42a2a' });
  const nozzle = new THREE.MeshStandardMaterial({ color: '#3d3b38', roughness: 0.45, metalness: 0.7 });
  const missile = new THREE.MeshStandardMaterial({ color: '#e9e9e4', roughness: 0.45, metalness: 0.1 });
  const burner = new THREE.MeshBasicMaterial({ color: '#ff9a3a' });
  const put = (geo, mat, x, y, z) => add(geo, mat, x, y, z, g);
  const flat = (pts, depth, mat, y) => planform(pts, depth, mat, y, g);
  const decal = (mat, w, h, x, y, z, rot, parent = g) => decalOn(parent, mat, w, h, x, y, z, rot);
  const seam = (x1, z1, x2, z2, y, parent, w, mat) => seamOn(parent, x1, z1, x2, z2, y, w, mat);
  const wings = [];
  g.userData.wings = wings;
  // radio del fuselaje delantero: de 0,42 junto al radomo (z = -6,2) a 0,62 en la cabina trasera (z = -1,8)
  const noseR = z => 0.42 + (0.2 * (z + 6.2)) / 4.4;
  // morro: radomo gris claro en punta, sonda y fuselaje delantero algo aplastado
  put(alongZ(new THREE.ConeGeometry(0.42, 1.7, 16)).rotateY(Math.PI), light, 0, 0.12, -7.05);
  put(alongZ(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 4)), darkG, 0, 0.12, -8.15);
  put(alongZ(new THREE.CylinderGeometry(0.62, 0.42, 4.4, 16)), grey, 0, 0.1, -4.0).scale.set(1, 0.88, 1);
  // negro: panel antirreflejos sobre el morro y marco de la cabina, que baja por los costados
  const shell = (z1, z2, half) => {
    const m = put(
      alongZ(
        new THREE.CylinderGeometry(
          noseR(z2) + 0.012,
          noseR(z1) + 0.012,
          z2 - z1,
          18,
          1,
          true,
          Math.PI - half,
          half * 2,
        ),
      ),
      black,
      0,
      0.1,
      (z1 + z2) / 2,
    );
    m.scale.set(1, 0.88, 1);
  };
  shell(-6.0, -5.1, 0.55);
  shell(-5.1, -2.0, 1.45);
  // cabina en tándem
  put(new THREE.SphereGeometry(0.42, 18, 10), glass, 0, 0.6, -3.7).scale.set(0.95, 1.1, 3.2);
  put(new THREE.BoxGeometry(0.05, 0.08, 0.05), black, 0, 1.02, -3.55); // arco entre las dos cabinas
  put(alongZ(new THREE.CylinderGeometry(0.3, 0.55, 3.2, 12)), grey, 0, 0.32, -0.6).scale.set(1, 0.7, 1); // lomo
  // costados del morro: número 200 y flecha amarilla tras la cabina
  for (const s of [-1, 1]) {
    decal(DEC.modex, 0.8, 0.3, s * (noseR(-5.45) + 0.02), 0.02, -5.45, (s * Math.PI) / 2);
    decal(DEC.chevron, 0.9, 0.45, s * (noseR(-2.3) + 0.02), 0.0, -2.3, (s * Math.PI) / 2);
  }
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
  // sobre el «pancake»: carenados de los guantes y la línea roja del lomo
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(0.16, 0.1, 3.2), light, s * 0.95, 0.21, 2.3);
    seam(s * 0.3, -2.7, s * 1.75, -0.9, 0.164, g); // borde del guante
    seam(s * 1.95, -0.5, s * 1.95, 4.2, 0.164, g);
  }
  put(new THREE.BoxGeometry(0.025, 0.01, 3.2), red, 0, 0.165, 2.6);
  for (const s of [-1, 1]) {
    // góndolas de motor separadas, tomas rectangulares y toberas con anillos
    put(alongZ(new THREE.CylinderGeometry(0.5, 0.52, 6.0, 16)), grey, s * 1.3, -0.3, 1.6);
    put(new THREE.BoxGeometry(0.95, 0.85, 1.6), grey, s * 1.3, -0.25, -1.6);
    put(new THREE.BoxGeometry(0.8, 0.7, 0.05), darkG, s * 1.3, -0.25, -2.42);
    put(new THREE.BoxGeometry(0.97, 0.05, 0.06), black, s * 1.3, 0.16, -2.38); // labio de la toma
    put(alongZ(new THREE.CylinderGeometry(0.4, 0.5, 0.8, 16)), nozzle, s * 1.3, -0.3, 5.0);
    for (const z of [4.72, 5.05, 5.36])
      put(new THREE.TorusGeometry(0.505 - (0.1 * (z - 4.6)) / 0.8, 0.025, 6, 20), darkG, s * 1.3, -0.3, z);
    put(new THREE.CircleGeometry(0.34, 16), burner, s * 1.3, -0.3, 5.41);
    // insignia en la toma y NAVY en la góndola
    decal(DEC.insignia, 1.2, 0.6, s * 1.79, -0.22, -1.55, (s * Math.PI) / 2);
    decal(DEC.navy, 0.9, 0.22, s * 1.83, -0.35, 2.4, (s * Math.PI) / 2);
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
    // flaps blancos junto al borde de salida, listón del borde de ataque y líneas de paneles
    planform(
      [
        [s * 0.4, 0.86],
        [s * 4.6, 2.17],
        [s * 4.6, 2.49],
        [s * 0.4, 1.2],
      ],
      0.004,
      white,
      0.026,
      wing,
    ).castShadow = false;
    seam(s * 0.25, -0.62, s * 5.3, 2.32, 0.027, wing); // listón del borde de ataque
    seam(s * 0.4, 0.62, s * 4.7, 1.98, 0.027, wing); // spoilers
    for (const x of [1.4, 2.5, 3.6]) seam(s * x, -0.6 + 0.582 * x, s * x, 0.73 + 0.312 * x, 0.027, wing);
    // punta del ala: luz de posición (roja a la izquierda, verde a la derecha)
    add(
      new THREE.BoxGeometry(0.08, 0.06, 0.2),
      s < 0 ? red : new THREE.MeshBasicMaterial({ color: '#2fd35a' }),
      s * 5.52,
      0,
      2.45,
      wing,
    );
    // insignia en el ala derecha, número en la izquierda; e insignia debajo de la izquierda
    if (s > 0) decal(DEC.insignia, 1.3, 0.65, s * 3.6, 0.03, 1.62, 'up', wing);
    else {
      decal(DEC.modex, 0.9, 0.34, s * 3.0, 0.03, 1.4, 'up', wing);
      decal(DEC.insignia, 1.3, 0.65, s * 3.6, -0.085, 1.62, 'up', wing).rotation.x = Math.PI / 2;
    }
    wings.push({ wing, s });
    // estabilizadores grandes, más atrás que las toberas, con su línea de charnela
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
    seam(s * 1.7, 4.4, s * 4.2, 5.95, -0.245, g);
    // deriva negra en flecha sobre cada motor, abierta hacia fuera, con la punta amarilla,
    // la luz roja arriba y la calavera por fuera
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
      black,
      fin,
    );
    finProfile(
      [
        [2.2, 0],
        [4.9, 0],
        [4.95, 0.25],
        [2.45, 0.25],
      ],
      0.11,
      grey,
      fin,
    ); // la raíz, gris
    add(new THREE.BoxGeometry(0.13, 0.3, 0.98), yellow, 0, 2.27, 4.97, fin);
    add(new THREE.BoxGeometry(0.06, 0.06, 0.08), red, 0, 2.44, 5.42, fin);
    decal(DEC.skull, 1.05, 1.05, s * 0.06, 1.2, 4.35, (s * Math.PI) / 2, fin);
    // Sidewinder en el pilón del guante; Sparrow delante y Phoenix detrás bajo el túnel, blancos
    put(alongZ(new THREE.CapsuleGeometry(0.08, 1.3, 4, 8)), missile, s * 2.2, -0.35, -0.3);
    put(alongZ(new THREE.CapsuleGeometry(0.1, 1.3, 4, 8)), missile, s * 0.45, -0.42, -1.5);
    put(alongZ(new THREE.CapsuleGeometry(0.14, 1.9, 4, 8)), missile, s * 0.45, -0.45, 1.0);
  }
  // las calcomanías y las líneas no proyectan sombra
  g.traverse(o => (o.castShadow = o.isMesh && !o.material.map && o.material.type !== 'MeshBasicMaterial'));
  return g;
}
// ---- Detalles del A-10 y del Apache: insignias de baja visibilidad, rótulos y líneas de paneles ----
// → requirements.md §4.2 AH-64 Apache (modelo) · §4.3 A-10 Thunderbolt II (modelo)
// letras de cola del A-10 según el escenario (unidad ficticia); en el Pacífico, librea de escuadrón
const A10_LIVERY = MISSION?.scenario === 'pacifico';
const TAIL_CODE = { desierto: 'DT', selva: 'SV', pacifico: 'PC', artico: 'AR' }[MISSION?.scenario] ?? 'DT';
let A10_DECALS = null;
// → requirements.md §4.3 A-10 Thunderbolt II (modelo)
function a10Details(g) {
  A10_DECALS ??= {
    code: textDecal(TAIL_CODE, 256, 160, 'bold 120px Arial, sans-serif', 'rgba(24,26,28,.9)'),
    serial: textDecal('AF 82-204', 256, 48, 'bold 34px Arial, sans-serif', 'rgba(24,26,28,.9)'),
    num: textDecal('204', 256, 96, 'bold 70px Arial, sans-serif', 'rgba(24,26,28,.9)'),
  };
  const D = A10_DECALS;
  for (const s of [-1, 1]) {
    // insignia en el costado, tras el ala; letras de cola y matrícula por fuera de cada deriva
    decalOn(g, lowVisInsignia(), 0.8, 0.4, s * 0.74, 0.05, 0.95, (s * Math.PI) / 2);
    if (A10_LIVERY) decalOn(g, f14Decals().skull, 1.0, 1.0, s * 2.37, 1.15, 5.1, (s * Math.PI) / 2);
    else decalOn(g, D.code, 0.85, 0.53, s * 2.37, 1.3, 5.1, (s * Math.PI) / 2);
    decalOn(g, D.serial, 0.9, 0.17, s * 2.37, 0.75, 5.1, (s * Math.PI) / 2);
    decalOn(g, D.num, 0.5, 0.19, s * 0.735, 0.12, -3.0, (s * Math.PI) / 2); // en el morro
    // ala: línea de flaps, división de los alerones y del borde de ataque
    const te = x => 0.95 - (0.35 * (x - 0.75)) / 5.25 - 0.3;
    seamOn(g, s * 0.8, te(0.8) - 0.38, s * 5.9, te(5.9) - 0.38, -0.195);
    seamOn(g, s * 0.8, -1.1 + 0.2 - 0.3, s * 5.9, -1.1 + (0.55 * 5.15) / 5.25 + 0.2 - 0.3, -0.195);
    for (const x of [2.2, 4.2]) seamOn(g, s * x, te(x) - 0.38, s * x, te(x), -0.195);
  }
  if (A10_LIVERY) a10Livery(g);
  // insignia sobre el ala izquierda y bajo la derecha
  decalOn(g, lowVisInsignia(), 1.2, 0.6, -4.2, -0.19, -0.31, 'up');
  decalOn(g, lowVisInsignia(), 1.2, 0.6, 4.2, -0.385, -0.31, 'up').rotation.x = Math.PI / 2;
}
// → requirements.md §4.3 A-10 Thunderbolt II (modelo)
// librea del Pacífico: panel antirreflejos negro del morro hasta la cabina, número 103 en el morro,
// franja amarilla en el costado, calavera en los motores y paneles verdosos en las alas
function a10Livery(g) {
  const black = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.55, metalness: 0.25 }),
    R = 0.735,
    top = 1.25; // de lo alto hacia cada costado (rad)
  add(new THREE.SphereGeometry(R, 18, 8, Math.PI, Math.PI, 0, top), black, 0, 0, -3.5, g).scale.set(1, 1.08, 1);
  add(
    alongZ(new THREE.CylinderGeometry(R, R, 1.7, 18, 1, true, Math.PI - top, top * 2)),
    black,
    0,
    0,
    -2.65,
    g,
  ).scale.set(1, 1.08, 1);
  const num = textDecal('103', 256, 96, 'bold 70px Arial, sans-serif', '#1b1b1b'),
    stripe = decalMat(
      decalTex(512, 32, x => {
        x.fillStyle = '#141414';
        x.fillRect(0, 0, 512, 32);
        x.fillStyle = '#f0b11c';
        x.fillRect(4, 8, 504, 16);
      }),
    ),
    panelMat = new THREE.MeshStandardMaterial({ color: '#aab79f', roughness: 0.7 });
  for (const s of [-1, 1]) {
    decalOn(g, num, 0.55, 0.2, s * 0.745, -0.18, -3.2, (s * Math.PI) / 2);
    decalOn(g, stripe, 2.6, 0.1, s * 0.745, 0.2, -0.45, (s * Math.PI) / 2);
    decalOn(g, f14Decals().skull, 0.6, 0.6, s * 1.8, 0.98, 2.3, (s * Math.PI) / 2);
    for (const [x, z] of [
      [2.3, -0.95],
      [4.9, -0.75],
    ])
      add(new THREE.BoxGeometry(0.7, 0.01, 0.32), panelMat, s * x, -0.195, z, g).castShadow = false;
  }
}
// → requirements.md §4.2 AH-64 Apache (modelo)
function apacheDetails(b) {
  const army = textDecal('U.S. ARMY', 512, 80, 'bold 64px Arial, sans-serif', 'rgba(22,24,20,.9)'),
    tail = textDecal('0-476', 256, 80, 'bold 56px Arial, sans-serif', 'rgba(22,24,20,.9)');
  // la viga de cola se estrecha de 0,4 (z = 2,7) a 0,2 (z = 7,7): el rótulo sigue su inclinación
  const boomR = z => 0.4 - (0.2 * (z - 2.7)) / 5;
  for (const s of [-1, 1]) {
    decalOn(b, army, 1.3, 0.2, s * (boomR(4.6) + 0.02), 0.23, 4.6, s * (Math.PI / 2 - 0.04));
    decalOn(b, lowVisInsignia(), 0.66, 0.33, s * 1.12, 0.72, 0.85, (s * Math.PI) / 2); // en el motor
    decalOn(b, tail, 0.55, 0.17, s * 0.085, 1.0, 7.5, (s * Math.PI) / 2); // en la deriva
  }
}
// ---- Postquemador (A-10 y F-14) ----
// → requirements.md §4.6 Postquemador (A-10 y F-14)
// Llama en cada tobera: cono exterior naranja, núcleo azulado, diamantes de choque y disco
// incandescente, todo aditivo y sin sombra. Se enciende con el gas (R) y tiembla; ab.k (0–1) es su
// intensidad, que también sube el tono del reactor (weapons.js).
const ab = { k: 0, flames: [] }; // flames: las del vehículo que llevas (las de su modelo, airKit)
const AB_NOZZLES = {
  a10: { r: 0.33, len: 2.2, at: [-1, 1].map(s => [s * 1.2, 0.98, 3.76]) },
  f14: { r: 0.34, len: 3.6, at: [-1, 1].map(s => [s * 1.3, -0.3, 5.42]) },
};
function addAfterburner(g, { r, len, at }, flames) {
  const mat = (color, opacity) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
  // conos con la base en la tobera y la punta hacia atrás (+Z)
  const cone = (rad, l) => new THREE.ConeGeometry(rad, l, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, l / 2);
  for (const [x, y, z] of at) {
    const f = new THREE.Group();
    f.position.set(x, y, z);
    const parts = [
      new THREE.Mesh(cone(r * 1.05, len), mat('#ff7a2a', 0.55)),
      new THREE.Mesh(cone(r * 0.8, len * 0.72), mat('#ffb050', 0.6)),
      new THREE.Mesh(cone(r * 0.55, len * 0.5), mat('#9fc8ff', 0.75)),
      new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 18), mat('#ffd27a', 0.9)),
    ];
    // diamantes de choque a lo largo del chorro
    for (const k of [0.16, 0.34, 0.52]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(r * (0.42 - k * 0.35), 10, 6), mat('#fff2c8', 0.8));
      d.scale.set(1, 1, 0.55);
      d.position.z = len * k;
      parts.push(d);
    }
    parts[3].position.z = 0.01;
    for (const m of parts) {
      m.castShadow = false;
      m.userData.op = m.material.opacity;
      f.add(m);
    }
    f.visible = false;
    g.add(f);
    flames.push(f);
  }
}

// ---- Tren de aterrizaje de los aviones ----
// → requirements.md §5.2 Aviones (A-10 y F-14)
// Patas con su rueda (la de morro hacia delante y las principales hacia dentro al recogerse) que
// siguen a gear.k (flight.js): abajo, la rueda toca el suelo (la aeronave va a 1,1 sobre él).
// x, z: sitio; top: altura del anclaje; r: radio de la rueda
const GEAR_LEGS = {
  a10: [
    { x: 0.3, z: -3.2, top: -0.6, r: 0.22 },
    { x: -1.75, z: -0.55, top: -0.75, r: 0.3 },
    { x: 1.75, z: -0.55, top: -0.75, r: 0.3 },
  ],
  f14: [
    { x: 0, z: -4.6, top: -0.3, r: 0.2 },
    { x: -2.0, z: 0.8, top: -0.15, r: 0.3 },
    { x: 2.0, z: 0.8, top: -0.15, r: 0.3 },
  ],
};
let gearLegs = []; // las del vehículo que llevas (airKit)
const strutMat = new THREE.MeshStandardMaterial({ color: '#b9bcb8', roughness: 0.5, metalness: 0.5 }),
  tyreMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 });
function addGear(root, legs) {
  return legs.map(l => {
    const leg = new THREE.Group(),
      len = -1.1 + l.r - l.top; // del anclaje al eje de la rueda (negativo: hacia abajo)
    leg.position.set(l.x, l.top, l.z);
    add(new THREE.BoxGeometry(0.09, -len, 0.09), strutMat, 0, len / 2, 0, leg);
    add(alongX(new THREE.CylinderGeometry(l.r, l.r, 0.16, 14)), tyreMat, 0, len, 0, leg);
    leg.traverse(o => (o.castShadow = true));
    root.add(leg);
    return { leg, nose: l.x === 0 || Math.abs(l.x) < 0.5, s: Math.sign(l.x) };
  });
}
function gearVisualStep() {
  for (const { leg, nose, s } of gearLegs) {
    const fold = (1 - gear.k) * (Math.PI / 2);
    leg.visible = gear.k > 0.03; // recogido del todo: dentro del avión
    if (nose) leg.rotation.x = fold;
    else leg.rotation.z = -s * fold;
  }
}
// enciende el postquemador con R y la palanca a fondo (abIn, flight.js) y hace temblar la llama
function afterburnerStep(dt) {
  if (!ab.flames.length) return;
  const on = !S.dead && heli.visible && abIn > 0.05 && S.fuel > 0;
  ab.k = THREE.MathUtils.damp(ab.k, on ? abIn : 0, on ? 6 : 3, dt);
  const vis = ab.k > 0.03;
  for (const f of ab.flames) {
    f.visible = vis;
    if (!vis) continue;
    const fl = 0.82 + Math.random() * 0.3;
    f.scale.set(0.75 + 0.25 * ab.k, 0.75 + 0.25 * ab.k, ab.k * fl);
    for (const m of f.children)
      m.material.opacity = m.userData.op * Math.min(1, ab.k * 1.4) * (0.85 + Math.random() * 0.15);
  }
}
let f14Wings = []; // las alas de flecha variable del F-14 que llevas

// ---- El modelo del vehículo que llevas ----
// → requirements.md §8.3 Flota y relevo de aeronave (tecla T)
// Uno por tipo, construido la primera vez que se lleva (con su postquemador, su tren y sus alas) y
// guardado para las siguientes: al cambiar de vehículo (setVehicle) se cambia el modelo dentro de body.
// Los blindados, en armor.js.
const vehKits = { apache: { root: apacheModel, flames: [], legs: [], wings: [] } };
function airKit(type) {
  if (vehKits[type]) return vehKits[type];
  const root = type === 'a10' ? buildA10() : buildF14();
  const k = {
    root,
    flames: [],
    legs: addGear(root, GEAR_LEGS[type]),
    wings: type === 'f14' ? root.userData.wings : [],
  };
  addAfterburner(root, AB_NOZZLES[type], k.flames);
  root.traverse(o => o.isMesh && (o.castShadow = o.renderOrder !== 2)); // (las calcomanías no)
  return (vehKits[type] = k);
}
// pone en body el modelo (las luces y el foco, daylight.js, siguen en body)
let bodyModel = apacheModel;
function setBodyModel(root) {
  if (bodyModel === root) return;
  body.remove(bodyModel);
  body.add((bodyModel = root));
}
onVehicle(() => {
  if (GROUND) return; // (los blindados: armor.js)
  const k = airKit(AIRCRAFT);
  setBodyModel(k.root);
  Object.assign(ab, { k: 0, flames: k.flames });
  gearLegs = k.legs;
  f14Wings = k.wings;
});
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

// → requirements.md §4.2 AH-64 Apache (modelo)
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
