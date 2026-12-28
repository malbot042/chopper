// APACHE · A-10 — Terreno: suelo, agua, pista, pueblos, rocas y vegetación
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ TERRENO
// → spec.md §3.1 Coordenadas y tamaños · §3.2 Escenarios
// Suelo con textura generada en un canvas (colores del escenario), río o lagos, carretera, pista,
// pueblo, rocas y vegetación. Todo lo que se puede chocar se registra en `obstacles`.
function groundTexture(repeat = GROUND_SIZE / 50) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = SC.ground;
  g.fillRect(0, 0, 1024, 1024);
  const [v0, dv, kr, kg, kb] = SC.speck;
  for (let i = 0; i < 9000; i++) {
    const v = v0 + rnd() * dv;
    g.fillStyle = `rgba(${(v * kr) | 0},${(v * kg) | 0},${(v * kb) | 0},0.35)`;
    g.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 6, 2 + rnd() * 6);
  }
  for (let i = 0; i < 70; i++) {
    // manchas (vegetación, tierra, hielo)
    g.fillStyle = SC.patch[i % SC.patch.length];
    const x = rnd() * 1024,
      y = rnd() * 1024,
      r = 10 + rnd() * 50;
    for (const ox of [-1024, 0, 1024])
      for (const oy of [-1024, 0, 1024]) {
        // repetir para que la textura empalme sin costura
        g.beginPath();
        g.arc(x + ox, y + oy, r, 0, 7);
        g.fill();
      }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// mar (Pacífico): azul con rizos claros, que se repite sin costura
function seaTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = SC.sea;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = rnd();
    g.fillStyle = v < 0.5 ? 'rgba(20,60,90,0.35)' : 'rgba(190,225,240,0.22)';
    g.fillRect(rnd() * 512, rnd() * 512, 3 + rnd() * 9, 1 + rnd() * 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(GROUND_SIZE / 60, GROUND_SIZE / 60);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// capas planas casi coplanarias (aguas, arena, tierra, ríos, carretera, pista): unos cm de separación
// no bastan al subir (el búfer de profundidad pierde precisión y salen rayas), así que cada capa se
// adelanta con polygonOffset según su orden
const layer = (mat, k) =>
  Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k });
// el suelo visible: un plano que sigue a la cámara (worldStep) a saltos de GROUND_SNAP m, múltiplo de lo que
// mide la textura (50 m la tierra, 60 el mar), así que no se nota y no se acaba nunca
const GROUND_SIZE = 12000,
  GROUND_SNAP = 300;
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE),
  SC.island
    ? new THREE.MeshStandardMaterial({ map: seaTexture(), roughness: 0.25, metalness: 0.15 })
    : new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// isla (Pacífico): la playa de arena y, dentro, la tierra con la textura del escenario. El plano
// queda tumbado (rotation.x = -π/2), así que el contorno se da como (x, -z).
const landTex = SC.island ? groundTexture(1 / 50) : null; // la tierra de la isla (también su relieve)
if (SC.island) {
  const flat = (pts, mat, y) => {
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    scene.add(m);
  };
  flat(islandOutline(14), layer(new THREE.MeshStandardMaterial({ color: '#5fa9b8', roughness: 0.3 }), 1), 0.01); // aguas someras
  flat(islandOutline(0), layer(new THREE.MeshStandardMaterial({ color: SC.sand, roughness: 1 }), 2), 0.02);
  flat(islandOutline(-34), layer(new THREE.MeshStandardMaterial({ map: landTex, roughness: 1 }), 3), 0.03);
}

// agua: río (selva) y lagos helados (Ártico); son solo decorado
const WATER = { river: null, lakes: [] };
// el río no se acaba: una cinta de RIVER_R m a cada lado de cx, que se rehace al alejarse (worldStep)
const RIVER_R = 4000;
let riverMesh = null,
  riverCx = 0;
function riverGeo(cx) {
  const pts = [],
    pos = [];
  for (let x = cx - RIVER_R; x <= cx + RIVER_R; x += 8) pts.push([x, riverZ(x)]);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i],
      [x1, z1] = pts[i + 1],
      w = 13;
    pos.push(
      x0,
      0.04,
      z0 - w,
      x0,
      0.04,
      z0 + w,
      x1,
      0.04,
      z1 - w,
      x1,
      0.04,
      z1 - w,
      x0,
      0.04,
      z0 + w,
      x1,
      0.04,
      z1 + w,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
if (SC.river) {
  WATER.river = []; // (el del frente, para los mapas)
  for (let x = -WORLD / 2; x <= WORLD / 2; x += 8) WATER.river.push([x, riverZ(x)]);
  riverMesh = new THREE.Mesh(
    riverGeo(0),
    layer(
      new THREE.MeshStandardMaterial({ color: '#3e6f78', roughness: 0.15, metalness: 0.3, side: THREE.DoubleSide }),
      4,
    ),
  );
  riverMesh.receiveShadow = true;
  scene.add(riverMesh);
}
for (const [x, z, rx, rz] of SC.lakes ?? []) {
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40),
    layer(new THREE.MeshStandardMaterial({ color: '#cfe3ee', roughness: 0.12, metalness: 0.2 }), 4),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(rx, rz, 1);
  lake.position.set(x, 0.03, z);
  lake.receiveShadow = true;
  scene.add(lake);
  WATER.lakes.push([x, z, rx, rz]);
}
const inWater = (x, z, m = 0) => waterAt(SC, x, z, m);
const nearBase = (x, z, m = 20) =>
  (Math.abs(x - BASE.x) < 46 + m && Math.abs(z - BASE.z) < 40 + m) ||
  (Math.abs(x - RW.x) < RW.w / 2 + m && Math.abs(z - RW.z) < RW.len / 2 + m) ||
  (Math.abs(x - EBASE.x) < EBASE.hx + m && Math.abs(z - EBASE.z) < EBASE.hz + m) ||
  (Math.abs(x - ERW.x) < ERW.hx + m && Math.abs(z - ERW.z) < ERW.hz + m) ||
  Math.hypot(x - EDEPOT.x, z - EDEPOT.z) < 40 + m;

// → spec.md §3.1 Coordenadas y tamaños
// carretera principal (con puente si cruza el río): una cinta de 8 m que sigue sus curvas (roadX,
// missions.js), con su línea discontinua y una fila de postes de la luz a un lado (decorado). La del frente,
// al cargar; la de fuera, por casillas (makeChunk)
const roadMat = layer(new THREE.MeshStandardMaterial({ color: '#4a4844', roughness: 1 }), 5),
  roadLineMat = layer(new THREE.MeshBasicMaterial({ color: '#e8e2c8' }), 6),
  poleMat = new THREE.MeshStandardMaterial({ color: '#5b4a38', roughness: 1 }),
  lineGeo = new THREE.PlaneGeometry(0.4, 3).rotateX(-Math.PI / 2),
  poleGeo = new THREE.BoxGeometry(0.22, 8, 0.22).translate(0, 4, 0),
  armGeo = new THREE.BoxGeometry(2.2, 0.16, 0.16).translate(0, 7.4, 0);
// → spec.md §18 Rendimiento
// Lo que se vería más pequeño que CULL_PX píxeles no se dibuja: las piezas repetidas (por el tamaño de la
// mayor y la distancia a la más cercana) y los enemigos. Se ocultan solo mientras se dibuja
// (scene.onBeforeRender), así que `visible` sigue valiendo para el juego
const CULL_PX = 2,
  _cullS = new THREE.Vector3(),
  _cullV = new THREE.Vector2(),
  culled = [];
function cullPieces(m, geo, mats) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const s = geo.boundingBox
      .getSize(_cullS)
      .toArray()
      .sort((a, b) => b - a),
    k = mats.reduce((a, x) => Math.max(a, x.getMaxScaleOnAxis()), 0);
  m.userData.size = Math.sqrt(s[0] * Math.max(s[1], 0.1)) * k; // (un poste, por alto que sea, es fino)
  m.updateMatrix();
  m.matrixAutoUpdate = false; // no se mueve: su matriz no se rehace en cada fotograma
}
// las piezas menudas de un modelo (menos de la mitad de la mayor), que de lejos sobran: [malla, tamaño]
function smallParts(g) {
  const all = [];
  g.traverse(o => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    all.push([o, o.geometry.boundingSphere.radius * 2 * o.matrixWorld.getMaxScaleOnAxis()]);
  });
  const top = Math.max(...all.map(a => a[1]));
  return all.filter(a => a[1] < top / 2);
}
scene.onBeforeRender = (r, s, cam, rt) => {
  const h = rt ? rt.height : r.getDrawingBufferSize(_cullV).y,
    px = h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / CULL_PX, // metros de alcance por metro de tamaño
    hide = o => ((o.visible = false), culled.push(o)),
    at = cam.position;
  for (const o of scene.children) {
    const size = o.userData.size;
    if (!size || !o.visible) continue;
    const b = o.boundingSphere;
    if (b.center.distanceTo(at) - b.radius > Math.min(cam.far, size * px)) hide(o);
  }
  for (const t of targets) {
    const g = t.group;
    if (!g.visible) continue;
    const size = (g.userData.cull ??= new THREE.Box3().setFromObject(g).getSize(_cullS).length());
    const d = g.position.distanceTo(at) - size;
    if (d > Math.min(cam.far, size * px)) hide(g);
    else if (d > 150) for (const [m, z] of (g.userData.parts ??= smallParts(g))) if (m.visible && d > z * px) hide(m);
  }
};
scene.onAfterRender = () => {
  for (const o of culled) o.visible = true;
  culled.length = 0;
};
// una malla con una pieza repetida (mats: Matrix4[]; cols: un color por pieza, opcional)
function repeated(geo, mat, mats, { cols = null, shadow = false } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((x, i) => {
    m.setMatrixAt(i, x);
    if (cols) m.setColorAt(i, cols[i]);
  });
  cullPieces(m, geo, mats);
  m.computeBoundingSphere();
  m.castShadow = shadow;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
// la carretera entre z0 y z1; devuelve sus mallas
function makeRoad(z0, z1) {
  const pos = [],
    idx = [],
    lines = [],
    poles = [],
    o = new THREE.Object3D(),
    out = [];
  for (let z = z0, i = 0; ; z = Math.min(z1, z + 6), i++) {
    const x = roadX(z),
      a = Math.atan(roadSlope(z)),
      c = Math.cos(a) * 4,
      s = Math.sin(a) * 4;
    pos.push(x - c, 0.05, z + s, x + c, 0.05, z - s);
    if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1); // (cara hacia arriba)
    if (z >= z1) break;
  }
  const at = (list, z, off) => {
    const a = Math.atan(roadSlope(z));
    o.position.set(roadX(z) + Math.cos(a) * off, off ? 0 : 0.06, z - Math.sin(a) * off);
    o.rotation.set(0, a, 0);
    o.updateMatrix();
    list.push(o.matrix.clone());
  };
  for (let z = Math.ceil(z0 / 8) * 8; z < z1; z += 8) at(lines, z, 0);
  for (let z = Math.ceil(z0 / 48) * 48; z < z1; z += 48)
    if (!inWater(roadX(z) + 7.5, z, 6) && !nearRunway(roadX(z), z)) at(poles, z, 7.5);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const road = new THREE.Mesh(geo, roadMat);
  road.receiveShadow = true;
  scene.add(road);
  out.push(road);
  if (lines.length) out.push(repeated(lineGeo, roadLineMat, lines));
  if (poles.length) out.push(repeated(poleGeo, poleMat, poles), repeated(armGeo, poleMat, poles));
  return out;
}
// (sin postes en la prolongación de las pistas)
const nearRunway = (x, z) =>
  [RW, ERW].some(
    w => Math.abs(x - w.x) < w.hx + (w.hx < w.hz ? 40 : 500) && Math.abs(z - w.z) < w.hz + (w.hx < w.hz ? 500 : 40),
  );
for (let z = ROAD_Z[0]; z < ROAD_Z[1]; z += 800) makeRoad(z, Math.min(ROAD_Z[1], z + 800));
// las barandillas de un puente: hw, a cuánto del centro; yaw, su rumbo
const railMat = new THREE.MeshStandardMaterial({ color: '#6d6a62', roughness: 0.8 });
function rails(x, z, yaw, hw) {
  return [-1, 1].map(s => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 34), railMat);
    rail.position.set(x + s * hw * Math.cos(yaw), 0.5, z - s * hw * Math.sin(yaw));
    rail.rotation.y = yaw;
    rail.castShadow = true;
    scene.add(rail);
    return rail;
  });
}
// → spec.md §3.9 Puentes y rutas
// todos los puentes (el de la principal, main, y los de las secundarias): su centro, su rumbo, sus barandillas
// y pts, la carretera a los dos lados ([x, z, metros desde el centro, hacia el sur]). Se destruyen: routes.js
const bridges = [];
function addBridge(b) {
  Object.assign(b, { key: `${Math.round(b.x)},${Math.round(b.z)}`, up: true, hp: 5, gap: null });
  bridges.push(b);
  return b.rails;
}
if (SC.river) addBridge({ ...BRIDGE, main: true, rails: rails(BRIDGE.x, BRIDGE.z, BRIDGE.yaw, 4.4) });

// → spec.md §3.1 Coordenadas y tamaños
// pista para el A-10, fuera de la base
// (y la de la base enemiga, igual)
const rwMat = layer(new THREE.MeshStandardMaterial({ color: '#3f3e3b', roughness: 0.95 }), 5),
  rwLineMat = layer(new THREE.MeshBasicMaterial({ color: '#efeadb' }), 6);
function makeRunway(RW) {
  const G = new THREE.Group();
  G.position.set(RW.x, 0, RW.z);
  if (RW.hx > RW.hz) G.rotation.y = Math.PI / 2;
  scene.add(G);
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(RW.w, RW.len), rwMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, RW.y + 0.05, 0);
  runway.receiveShadow = true;
  G.add(runway);
  for (let z = -RW.len / 2 + 14; z < RW.len / 2 - 14; z += 12) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 6), rwLineMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set(0, RW.y + 0.06, z);
    G.add(l);
  }
  for (const e of [-1, 1])
    for (let i = -2; i <= 2; i++) {
      // marcas de umbral
      const l = new THREE.Mesh(new THREE.PlaneGeometry(1, 7), rwLineMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(i * 2.4, RW.y + 0.06, e * (RW.len / 2 - 5));
      G.add(l);
    }
}
makeRunway(RW);
makeRunway(ERW);

// → spec.md §3.1 Coordenadas y tamaños
// obstáculos (cajas con colisión: {x, z, hw, hd, h}), indexados en una rejilla
const obstacles = [];
const GRID = 16,
  grid = new Map();
let gridN = -1;
const cellKey = (i, j) => (i + 1048576) * 2097152 + j + 1048576; // (sin límites: hasta ±16 000 km)
// → spec.md §3.6 Base enemiga
// pone en at un grupo construido alrededor del origen, con sus obstáculos (cajas), girado q cuartos de vuelta
function placeTurned(G, obs, at, q) {
  G.position.set(at.x, 0, at.z);
  G.rotation.y = (q * Math.PI) / 2;
  scene.add(G);
  for (const o of obs) {
    const [x, z] = quarter(q, o.x, o.z);
    obstacles.push({ ...o, x: at.x + x, z: at.z + z, hw: q % 2 ? o.hd : o.hw, hd: q % 2 ? o.hw : o.hd });
  }
}
const bMats = SC.bld.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
function building(x, z, w, d, h) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMats[(rnd() * bMats.length) | 0]);
  m.position.set(x, h / 2, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 0.6, d * 0.3), bMats[3]);
  roof.position.set(x + w * 0.2, h + 0.3, z - d * 0.2);
  roof.castShadow = true;
  scene.add(roof);
  obstacles.push({ x, z, hw: w / 2, hd: d / 2, h });
}
// → spec.md §3.8 Ciudades
// Una ciudad (t: de TOWNS o de outerTown): una cuadrícula de calles, siempre con una avenida en cada eje por
// el centro, y en cada manzana de una a cuatro casas, más altas hacia el centro; algunas son almacenes o
// solares con coches abandonados. El edificio singular (hitos: mezquita, iglesia, depósito de agua, antena),
// en la manzana de una esquina del centro. Alrededor, campos de cultivo (menos en el Ártico). Piezas
// repetidas: unas pocas mallas por ciudad. obs: donde apunta sus obstáculos; devuelve las mallas
const cityMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }),
  streetMat = layer(new THREE.MeshStandardMaterial({ color: '#5c5953', roughness: 1 }), 5),
  fieldMat = layer(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), 2),
  CITY_GEO = {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    gable: new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 14).translate(0, 0.5, 0),
    dome: new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    flat: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };
{
  // el tejado a dos aguas: un prisma de 1 × 1 × 1 con la cumbre a lo largo de z y la base en y = 0
  CITY_GEO.gable.dispose();
  const p = [
      [-0.5, 0, -0.5],
      [0.5, 0, -0.5],
      [0, 1, -0.5],
      [-0.5, 0, 0.5],
      [0.5, 0, 0.5],
      [0, 1, 0.5],
    ],
    f = [
      [0, 2, 1],
      [3, 4, 5],
      [0, 3, 5],
      [0, 5, 2],
      [1, 2, 5],
      [1, 5, 4],
    ],
    g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      f.flat().flatMap(i => p[i]),
      3,
    ),
  );
  g.computeVertexNormals();
  CITY_GEO.gable = g;
}
const CITY_LOOK = {
  palm: { roof: SC.island ? 0.75 : 0, roofs: ['#a5573d', '#8d6b4a'], mark: SC.island ? 'iglesia' : 'mezquita' },
  jungle: { roof: 0.8, roofs: ['#7d4a34', '#6f7a78', '#8a5b3a'], mark: 'iglesia' },
  pine: { roof: 1, roofs: ['#e4ecef', '#cfdbe2'], mark: 'antena' },
}[SC.veg];
const FIELD_COLS = { palm: ['#8f9a4e', '#a9a35a', '#7f8c45'], jungle: ['#7c9440', '#94a04c', '#6b7f35'], pine: [] }[
  SC.veg
];
const CAR_COLS = ['#b9bcc0', '#7d2f2a', '#2f4a6b', '#d8d3c4', '#3a3d40', '#8a7a4a'];
function makeCity(t, R, obs) {
  const cx = t.x * MX,
    cz = t.z,
    rr = (a, b) => a + R() * (b - a),
    pick = a => a[(R() * a.length) | 0],
    lists = {},
    o = new THREE.Object3D(),
    out = [];
  // una pieza: geometría, centro (respecto a la ciudad), medidas, color y giro
  const put = (k, x, y, z, w, h, d, col, ry = 0) => {
    o.position.set(cx + x, y, cz + z);
    o.rotation.set(0, ry, 0);
    o.scale.set(w, h, d);
    o.updateMatrix();
    const l = (lists[k] ??= { m: [], c: [] });
    l.m.push(o.matrix.clone());
    l.c.push(new THREE.Color(col));
    if (bld) bld.parts.push([k, l.m.length - 1]);
  };
  // el edificio que se está haciendo: sus piezas y sus cajas (ruinBuilding lo derrumba)
  let bld = null;
  const blds = [],
    begin = () => blds.push((bld = { parts: [], obs: [], hp: 0, meshes: null })),
    solid = (x, z, w, d, h) => {
      const ob = { x: cx + x, z: cz + z, hw: w / 2, hd: d / 2, h };
      if (bld) {
        ob.bld = bld;
        bld.obs.push(ob);
        bld.hp = Math.max(bld.hp, 0.8 + (w * d * h) / 900);
      }
      obs.push(ob);
    };
  const house = (x, z, w, d, h, col) => {
    begin();
    put('box', x, 0, z, w, h, d, col);
    solid(x, z, w, d, h);
    if (h < 9 && R() < CITY_LOOK.roof) {
      const along = w > d;
      put(
        'gable',
        x,
        h,
        z,
        (along ? d : w) + 0.8,
        1.4 + R() * 1.4,
        (along ? w : d) + 0.8,
        pick(CITY_LOOK.roofs),
        along ? Math.PI / 2 : 0,
      );
    } else {
      // azotea: el casetón de la escalera y, a veces, un depósito
      put('box', x + w * 0.2, h, z - d * 0.2, w * 0.3, 1.1, d * 0.3, SC.bld[3]);
      if (R() < 0.4) put('cyl', x - w * 0.22, h, z + d * 0.2, 1.5, 1.6, 1.5, '#8f959a');
    }
    // franjas de ventanas en los edificios altos
    if (h > 8) for (let y = 2; y < h - 1.5; y += 3) put('box', x, y, z, w + 0.12, 1.1, d + 0.12, '#46535c');
    bld = null;
  };
  const car = (x, z, ry) => {
    const c = pick(CAR_COLS);
    put('box', x, 0.35, z, 1.8, 0.75, 4.2, c, ry);
    put('box', x, 1.1, z, 1.6, 0.6, 2.2, '#2c3338', ry);
    const side = Math.abs(Math.sin(ry)) > 0.7;
    solid(x, z, side ? 4.2 : 1.8, side ? 1.8 : 4.2, 1.6);
  };
  const mark = (x, z, w) => {
    begin();
    const kind = R() < 0.25 ? 'agua' : CITY_LOOK.mark;
    if (kind === 'mezquita') {
      house2(x, z, w * 0.7, w * 0.7, 6, '#e6dcc6');
      put('dome', x, 6, z, w * 0.55, w * 0.5, w * 0.55, '#5f9a8c');
      for (const s of [-1, 1]) {
        put('cyl', x + s * w * 0.42, 0, z - w * 0.4, 1.8, 17, 1.8, '#e6dcc6');
        put('cone', x + s * w * 0.42, 17, z - w * 0.4, 2.3, 3, 2.3, '#5f9a8c');
        solid(x + s * w * 0.42, z - w * 0.4, 1.8, 1.8, 19);
      }
    } else if (kind === 'iglesia') {
      house2(x, z, w * 0.42, w * 0.7, 7, '#ece6d8');
      put('gable', x, 7, z, w * 0.42 + 0.8, 3.5, w * 0.7 + 0.8, pick(CITY_LOOK.roofs));
      put('box', x, 0, z - w * 0.42, 4, 14, 4, '#ece6d8');
      put('cone', x, 14, z - w * 0.42, 5.2, 6, 5.2, pick(CITY_LOOK.roofs));
      solid(x, z - w * 0.42, 4, 4, 17);
    } else if (kind === 'antena') {
      house2(x, z, w * 0.5, w * 0.4, 5, '#b9c2c8');
      for (let i = 0; i < 4; i++)
        put('box', x, 5 + i * 5, z, 1.6 - i * 0.35, 5, 1.6 - i * 0.35, i % 2 ? '#e8ecef' : '#c4473a');
      solid(x, z, 1.8, 1.8, 24);
    } else {
      for (const a of [-1, 1])
        for (const b of [-1, 1]) put('box', x + a * 2.4, 0, z + b * 2.4, 0.5, 10, 0.5, '#6f7478');
      put('cyl', x, 10, z, 8, 5, 8, '#aeb6ba');
      put('cone', x, 15, z, 8.4, 2, 8.4, '#7b4b3c');
      solid(x, z, 6, 6, 16);
    }
    bld = null;
  };
  const house2 = (x, z, w, d, h, col) => {
    put('box', x, 0, z, w, h, d, col);
    solid(x, z, w, d, h);
  };
  // la cuadrícula: un número par de manzanas por lado (la avenida del centro, entre las dos de en medio)
  const nx = 2 * Math.max(1, Math.round(t.hw / 34)),
    nz = 2 * Math.max(1, Math.round(t.hd / 34)),
    bw = (2 * t.hw) / nx,
    bd = (2 * t.hd) / nz,
    st = 7; // ancho de la calle
  for (let i = 1; i < nx; i++)
    put('flat', -t.hw + i * bw, 0.045, 0, i === nx / 2 ? st + 2 : st, 1, 2 * t.hd, '#ffffff');
  for (let j = 1; j < nz; j++)
    put('flat', 0, 0.046, -t.hd + j * bd, 2 * t.hw, 1, j === nz / 2 ? st + 2 : st, '#ffffff');
  const mi = nx / 2 - (R() < 0.5 ? 1 : 0),
    mj = nz / 2 - (R() < 0.5 ? 1 : 0);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = -t.hw + (i + 0.5) * bw,
        z = -t.hd + (j + 0.5) * bd,
        w = bw - st - 3,
        d = bd - st - 3,
        c = 1 - Math.hypot(x / t.hw, z / t.hd) / 1.42, // 1 en el centro, 0 en la esquina
        k = R();
      if (i === mi && j === mj) mark(x, z, Math.min(w, d));
      else if (k < 0.1) {
        // solar o aparcamiento
        put('flat', x, 0.05, z, w, 1, d, '#ffffff');
        for (let q = 0; q < 4; q++) if (R() < 0.6) car(x + (q - 1.5) * 4.2, z + rr(-2, 2), 0);
      } else if (k < 0.2)
        house(x, z, w * rr(0.75, 0.95), d * rr(0.6, 0.85), rr(5, 7), '#8f9599'); // almacén
      else {
        const tall = t.big && R() < c * 0.8;
        if (tall)
          house(x + rr(-1, 1), z + rr(-1, 1), w * rr(0.6, 0.8), d * rr(0.6, 0.8), rr(9, 11 + 12 * c), pick(SC.bld));
        else
          for (const a of [-1, 1])
            for (const b of [-1, 1]) {
              if (R() < 0.18) continue;
              const hw = (w / 2) * rr(0.62, 0.88),
                hd = (d / 2) * rr(0.62, 0.88);
              house(
                x + (a * w) / 4 + rr(-0.6, 0.6),
                z + (b * d) / 4 + rr(-0.6, 0.6),
                hw,
                hd,
                rr(3, 4 + 4 * c),
                pick(SC.bld),
              );
            }
      }
      // un coche abandonado junto a la acera
      if (R() < 0.3) car(x + rr(-w / 3, w / 3), z + bd / 2 - 2, Math.PI / 2);
    }
  // campos de cultivo pegados a la ciudad (solo donde el suelo es llano y no hay nada)
  if (FIELD_COLS.length)
    for (let i = 0; i < (t.big ? 9 : 6); i++) {
      const w = rr(28, 60),
        d = rr(28, 60),
        side = (R() * 4) | 0,
        x = side < 2 ? (side ? 1 : -1) * (t.hw + 8 + w / 2) : rr(-t.hw, t.hw),
        z = side < 2 ? rr(-t.hd, t.hd) : (side === 2 ? 1 : -1) * (t.hd + 8 + d / 2);
      makeField(cx + x, cz + z, w, d, R, (lx, lz, fw, fd, col) => put('flat', lx - cx, 0.03, lz - cz, fw, 1, fd, col));
    }
  const meshes = {};
  for (const b of blds) b.meshes = meshes;
  for (const [k, l] of Object.entries(lists)) {
    const flat = k === 'flat',
      n = flat ? l.c.findIndex((c, i) => i > 0 && !c.equals(l.c[0])) : -1;
    if (!flat) out.push((meshes[k] = repeated(CITY_GEO[k], cityMat, l.m, { cols: l.c, shadow: true })));
    else {
      // (las calles, blancas; los campos, de su color, por debajo)
      const m = n < 0 ? l.m.length : n;
      out.push(repeated(CITY_GEO.flat, streetMat, l.m.slice(0, m)));
      if (n >= 0) out.push(repeated(CITY_GEO.flat, fieldMat, l.m.slice(n), { cols: l.c.slice(n) }));
    }
  }
  return out;
}
// un campo con sus surcos, si cabe: suelo llano, sin agua, carreteras ni otras cosas
const fields = []; // {x, z, hw, hd}: sin árboles ni rocas encima
function makeField(x, z, w, d, R, put) {
  for (const a of [-1, 0, 1])
    for (const b of [-1, 0, 1]) {
      const px = x + (a * w) / 2,
        pz = z + (b * d) / 2;
      if (terrainH(px, pz) > 0.02 || inWater(px, pz, 4) || inTown(px * MX, pz, 1) || nearBase(px, pz, 20)) return false;
      if (roadDist(px, pz) < 12 || trackDist(px, pz) < 5) return false;
    }
  if (fields.some(f => Math.abs(f.x - x) < f.hw + w / 2 && Math.abs(f.z - z) < f.hd + d / 2)) return false;
  const col = FIELD_COLS[(R() * FIELD_COLS.length) | 0],
    dark = '#' + new THREE.Color(col).multiplyScalar(0.8).getHexString(),
    n = Math.round(w / 5);
  fields.push({ x, z, hw: w / 2, hd: d / 2 });
  if (fields.length > 600) fields.splice(0, 200); // (los de muy atrás)
  for (let i = 0; i < n; i++) put(x - w / 2 + ((i + 0.5) * w) / n, z, w / n, d, i % 2 ? dark : col);
  return true;
}
const inField = (x, z, m = 0) => fields.some(f => Math.abs(f.x - x) < f.hw + m && Math.abs(f.z - z) < f.hd + m);
// torre alta y depósitos
building(MX * TOWER.x, TOWER.z, 6, 6, 22);
const tankMat = new THREE.MeshStandardMaterial({ color: '#9aa1a6', metalness: 0.4, roughness: 0.5 });
for (let i = 0; i < 4; i++) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 6, 24), tankMat);
  t.position.set(MX * (FUEL.x - 12 + i * 8), 3, FUEL.z);
  t.castShadow = t.receiveShadow = true;
  scene.add(t);
  obstacles.push({ x: t.position.x, z: FUEL.z, hw: 3, hd: 3, h: 6 });
}

// → spec.md §3.2 Escenarios
// Pistas de tierra: de la carretera a cada complejo enemigo del despliegue (sin cruzar el agua), un
// tramo de 5 m de ancho que se quiebra a mitad de camino; sin árboles encima. Son decorado (marcan
// los accesos a cada complejo); nadie está obligado a seguirlas.
const TRACK_W = 5,
  trackSegs = []; // [[x0, z0, x1, z1], …] tramos de pistas y carreteras secundarias (coordenadas de mundo)
// → spec.md §3.2 Escenarios
// Carreteras secundarias (asfalto, 6 m), en curva: la entrada de cada base con su ciudad, cada pueblo con la
// carretera principal y con los demás (el más cercano de los ya unidos y, muchas veces, otro más: hay varias
// rutas) y, fuera del frente, cada ciudad con las de los cuadros vecinos (outerRoads). Cruzan el río por sus
// propios puentes (para los blindados del jugador; la IA usa el de la principal), pero no el resto del agua
// ni otros pueblos (si no, ese enlace no se hace). roadSegs: los tramos del frente, para los mapas
const ROAD2_W = 6,
  roadSegs = [],
  road2Mat = layer(new THREE.MeshStandardMaterial({ color: '#504e49', roughness: 1, side: THREE.DoubleSide }), 5),
  onLand = { island: SC.island }; // (el agua que no se cruza: el mar y los lagos)
// el punto del borde de un pueblo hacia (x, z), en el mundo
function townEdge(t, x, z) {
  const tx = t.x * MX,
    dx = x - tx,
    dz = z - t.z,
    k = Math.min((t.hw + 2) / (Math.abs(dx) || 1e-6), (t.hd + 2) / (Math.abs(dz) || 1e-6));
  return [tx + dx * k, t.z + dz * k];
}
// el recorrido de a a b (con un arco al azar, de hasta bow m), en puntos cada ~25 m, o null si no se puede
function roadPath(a, b, R, bow) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    nx = -(b[1] - a[1]) / L,
    nz = (b[0] - a[0]) / L,
    k1 = (R() * 2 - 1) * Math.min(bow, L * 0.22),
    k2 = (R() * 2 - 1) * Math.min(bow, L * 0.22) * 0.5,
    n = Math.max(1, Math.round(L / 25)),
    pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      off = k1 * Math.sin(Math.PI * f) + k2 * Math.sin(2 * Math.PI * f);
    pts.push([a[0] + (b[0] - a[0]) * f + nx * off, a[1] + (b[1] - a[1]) * f + nz * off]);
  }
  let wet = 0,
    along = 0; // muestras pegadas a la carretera principal
  for (let i = 0; i < n; i++)
    for (let f = 0; f < 1; f += 0.2) {
      const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f,
        z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
      if (
        waterAt(onLand, x, z, 8) ||
        WATER.lakes.some(([lx, lz, rx, rz]) => Math.hypot((x - lx) / (rx + 8), (z - lz) / (rz + 8)) < 1)
      )
        return null;
      if (inTown(x * MX, z, 1) || nearBase(x, z, 60) || Math.hypot(x - DEPOT.x, z - DEPOT.z) < 50) return null;
      if (SC.river && Math.abs(z - riverZ(x)) < 18) wet++;
      if (roadDist(x, z) < 28) along++;
    }
  if (along > 22) return null; // (iría a su lado: ya está ella)
  // (el río, de través y lejos del otro puente)
  if (wet > 11 || (wet && (inWater(...a, 20) || inWater(...b, 20)))) return null;
  return pts;
}
// la malla de unos tramos [[x0, z0, x1, z1], …] de w m de ancho
function roadStrips(segs, w, mat, y = 0.045) {
  const pos = [],
    idx = [];
  for (const [x0, z0, x1, z1] of segs) {
    const L = Math.hypot(x1 - x0, z1 - z0) || 1,
      // (cada tramo se alarga por cada punta: los quiebros quedan cerrados)
      ux = ((x1 - x0) / L) * w * 0.2,
      uz = ((z1 - z0) / L) * w * 0.2,
      nx = (-(z1 - z0) / L) * (w / 2),
      nz = ((x1 - x0) / L) * (w / 2),
      b = pos.length / 3;
    pos.push(x0 - ux + nx, y, z0 - uz + nz, x0 - ux - nx, y, z0 - uz - nz);
    pos.push(x1 + ux + nx, y, z1 + uz + nz, x1 + ux - nx, y, z1 + uz - nz);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
// los puentes de unos tramos: uno donde cada recorrido cruza el centro del río
function bridgesOf(segs) {
  if (!SC.river) return [];
  return segs.flatMap(([x0, z0, x1, z1], i) => {
    if (z0 > riverZ(x0) === z1 > riverZ(x1)) return [];
    const g0 = z0 - riverZ(x0),
      f = g0 / (g0 - (z1 - riverZ(x1))),
      x = x0 + (x1 - x0) * f,
      z = z0 + (z1 - z0) * f,
      yaw = Math.atan2(x1 - x0, z1 - z0),
      pts = [[x, z, 0]];
    // la carretera, unos 60 m a cada lado (los tramos seguidos), con los metros crecientes hacia el sur
    const ks = g0 > 0 ? -1 : 1; // +1: el recorrido va hacia el sur
    for (const way of [1, -1])
      for (let k = i, s = 0; Math.abs(s) < 60; k += way) {
        const q = segs[k],
          at = way * ks > 0 ? pts.at(-1) : pts[0];
        if (!q) break;
        const [ax, az, bx, bz] = way > 0 ? q : [q[2], q[3], q[0], q[1]];
        if (k !== i && Math.hypot(ax - at[0], az - at[1]) > 1) break;
        s += way * ks * Math.hypot(bx - at[0], bz - at[1]);
        way * ks > 0 ? pts.push([bx, bz, s]) : pts.unshift([bx, bz, s]);
      }
    return addBridge({ x, z, yaw, pts, rails: rails(x, z, yaw, 3.4) });
  });
}
const pathSegs = pts => pts.slice(1).map((p, i) => [...pts[i], ...p]);
{
  const R = mulberry32((MISSION ? MAP_SEED : 7) ^ 0x70ad),
    add = pts => {
      if (pts) for (const s of pathSegs(pts)) (roadSegs.push(s), trackSegs.push(s));
      return !!pts;
    },
    link = (a, b, bow = 90) => {
      for (let i = 0; i < 4; i++) if (add(roadPath(a, b, R, bow * (1 - i / 4)))) return true;
      return false;
    },
    join = (a, b) => link(townEdge(a, b.x * MX, b.z), townEdge(b, a.x * MX, a.z));
  // de la puerta de cada base a la avenida de su ciudad (rodeando la pista por delante si queda a ese lado)
  for (const [b, q] of [
    [BASE0, 0],
    [EBASE0, EBASE0.q],
  ]) {
    const c = b.city;
    if (!c) continue;
    const at = (dx, dz) => {
        const [x, z] = quarter(q, dx, dz);
        return [(b.x + x) * MX, b.z + z];
      },
      [cx, cz] = quarter((4 - q) % 4, c.x - b.x, c.z - b.z), // la ciudad, en la base propia
      half = q % 2 ? c.hd : c.hw,
      s = Math.sign(cx),
      pts = [at(0, -40), at(0, -125)];
    if (s > 0) pts.push(at(60, -215), at(135, -225));
    pts.push(at(cx - s * (half + 30), cz), at(cx - s * half, cz));
    b.road = pts;
    add(pts);
  }
  // cada pueblo, con la carretera principal
  for (const t of TOWNS) {
    const z = THREE.MathUtils.clamp(t.z, ROAD_Z[0] + 20, ROAD_Z[1] - 20),
      rx = roadX(z),
      gap = Math.abs(rx - t.x * MX) - t.hw;
    if (gap > 6 && (gap < 700 || R() < 0.3))
      link([t.x * MX + Math.sign(rx - t.x * MX) * (t.hw + 1), t.z], [rx, z], gap < 60 ? 0 : 90);
  }
  // y entre ellos: cada uno, con el más cercano de los ya unidos (Prim)…
  const done = TOWNS.slice(0, 1),
    left = TOWNS.slice(1),
    made = new Set(),
    d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    pair = (a, b) => [TOWNS.indexOf(a), TOWNS.indexOf(b)].sort().join();
  while (left.length) {
    let best = null;
    for (const a of done) for (const b of left) if (!best || d(a, b) < best.d) best = { a, b, d: d(a, b) };
    left.splice(left.indexOf(best.b), 1);
    done.push(best.b);
    made.add(pair(best.a, best.b));
    join(best.a, best.b);
  }
  // …y, muchas veces, con otro de los tres más cercanos
  for (const a of TOWNS)
    for (const b of TOWNS.filter(t => t !== a)
      .sort((p, q) => d(a, p) - d(a, q))
      .slice(0, 3))
      if (!made.has(pair(a, b)) && R() < 0.5) {
        made.add(pair(a, b));
        join(a, b);
      }
  // las ciudades de los cuadros que rodean el frente, con uno de sus tres pueblos más cercanos
  for (let i = -2; i < 2; i++)
    for (const [ci, cj] of [
      [i, -3],
      [i, 2],
      [-3, i],
      [2, i],
    ]) {
      const t = outerTown(ci, cj);
      if (t)
        TOWNS.slice()
          .sort((p, q) => d(t, p) - d(t, q))
          .slice(0, 3)
          .some(b => join(t, b));
    }
  if (roadSegs.length) roadStrips(roadSegs, ROAD2_W, road2Mat);
  bridgesOf(roadSegs);
}
// → spec.md §3.7 Mundo sin límites
// las carreteras de fuera del frente que salen del cuadro (i, j): de su ciudad a las del este y el sur
const outerCells = new Map();
function outerRoads(i, j) {
  const key = `${i},${j}`;
  let segs = outerCells.get(key);
  if (segs) return segs;
  segs = [];
  outerCells.set(key, segs);
  const t = outerTown(i, j),
    R = mulberry32((MISSION ? MAP_SEED : 7) ^ 0x4a11 ^ Math.imul(i, 0x2c1b3c6d) ^ Math.imul(j, 0x297a2d39));
  R();
  if (t)
    for (const [di, dj] of [
      [1, 0],
      [0, 1],
    ]) {
      const u = outerTown(i + di, j + dj);
      if (!u || R() < 0.12) continue;
      for (let k = 0, p = null; k < 4 && !p; k++) {
        p = roadPath(townEdge(t, u.x * MX, u.z), townEdge(u, t.x * MX, t.z), R, 130 * (1 - k / 4));
        if (p) segs.push(...pathSegs(p));
      }
    }
  segs.forEach(trackAdd);
  return segs;
}
{
  const R = mulberry32((MISSION ? LAYOUT_SEED : 7) ^ 0x5eed),
    pos = [],
    idx = [],
    col = new THREE.Color(SC.ground).lerp(new THREE.Color('#5a4630'), 0.45);
  for (const s of LAYOUT.sites) {
    if (s.grp === 'fortress') continue; // (tiene su carretera)
    const ex = s.x * MX,
      ez = s.z,
      sz = THREE.MathUtils.clamp(ez + 40, ROAD_Z[0] + 20, ROAD_Z[1] - 20),
      rx = roadX(sz),
      mx0 = (rx + ex) / 2 + (R() - 0.5) * 80,
      mz0 = (sz + ez) / 2 + (R() - 0.5) * 80,
      pts = [
        [rx, sz],
        [mx0, mz0],
        [ex, ez],
      ];
    const far = Math.hypot(ex - rx, ez - sz);
    if (far < 60 || far > 900) continue;
    // sin cruzar el agua ni los pueblos
    let ok = true;
    for (let k = 0; k < 2 && ok; k++)
      for (let f = 0; f <= 1; f += 0.05) {
        const x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f,
          z = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f;
        if (inWater(x, z, 4) || inTown(x * MX, z, 2)) ok = false;
      }
    if (!ok) continue;
    for (let k = 0; k < 2; k++) {
      const [x0, z0] = pts[k],
        [x1, z1] = pts[k + 1],
        L = Math.hypot(x1 - x0, z1 - z0) || 1,
        nx = (-(z1 - z0) / L) * (TRACK_W / 2),
        nz = ((x1 - x0) / L) * (TRACK_W / 2),
        b = pos.length / 3;
      pos.push(x0 + nx, 0.04, z0 + nz, x0 - nx, 0.04, z0 - nz, x1 + nx, 0.04, z1 + nz, x1 - nx, 0.04, z1 - nz);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      trackSegs.push([x0, z0, x1, z1]);
    }
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(
      geo,
      layer(new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide }), 4),
    );
    m.receiveShadow = true;
    scene.add(m);
  }
}
// distancia de (x, z) a la pista más cercana, si está a menos de TRACK_NEAR m (si no, Infinity). Los tramos,
// repartidos en celdas de 80 m la primera vez: se pregunta por cada punto del relieve y cada árbol
const TRACK_NEAR = 40,
  TRACK_G = 80;
const trackGrid = new Map(),
  tkey = v => Math.floor(v / TRACK_G);
function trackAdd(s) {
  const n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 20);
  for (let q = 0; q <= n; q++)
    for (const dx of [-TRACK_NEAR - 10, 0, TRACK_NEAR + 10])
      for (const dz of [-TRACK_NEAR - 10, 0, TRACK_NEAR + 10]) {
        const k = cellKey(tkey(s[0] + ((s[2] - s[0]) * q) / n + dx), tkey(s[1] + ((s[3] - s[1]) * q) / n + dz));
        if (!trackGrid.has(k)) trackGrid.set(k, new Set());
        trackGrid.get(k).add(s);
      }
}
trackSegs.forEach(trackAdd);
// (fuera del frente, las carreteras de los cuadros de alrededor, al llegar a cada uno. En cuadros sin
// reflejar, como outerTown)
let outerAt = '';
function outerNear(x, z) {
  const i = Math.floor((x * MX) / CITY_G),
    j = Math.floor(z / CITY_G);
  if (outerAt === (outerAt = `${i},${j}`)) return;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) outerRoads(a, b);
}
function trackDist(x, z) {
  if (!SC.island && !inFront(x, z)) outerNear(x, z);
  let best = Infinity;
  for (const [x0, z0, x1, z1] of trackGrid.get(cellKey(tkey(x), tkey(z))) ?? []) {
    const dx = x1 - x0,
      dz = z1 - z0,
      k = THREE.MathUtils.clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - x0 - dx * k, z - z0 - dz * k));
  }
  return best < TRACK_NEAR ? best : Infinity;
}
// → spec.md §3.2 Escenarios
// Relieve sin límites: lomas y montículos que salen de la semilla del mapa, casilla a casilla de CHUNK m
// (hillsOf: siempre los mismos en cada sitio), sumados y suavizados hasta TER_MAX m, y aplanados (a la
// altura 0 de siempre) en las dos bases con su pista y su parque de blindados, la carretera, las pistas de
// tierra, los pueblos, el agua y su orilla, la costa de la isla, la torre y los depósitos y cada complejo
// enemigo del despliegue. Se guarda en rejillas de TER_CELL m: la del frente entero (terH), al cargar, y
// las de fuera, casilla a casilla, cuando alguien las pide (chunkH). terrainH(x, z) las interpola. Una malla
// por casilla con la textura del suelo dibuja solo donde sube (lo llano sigue siendo el suelo de siempre).
const TER_MAX = 25,
  TER_CELL = 8,
  CHUNK = 400,
  CH_N = CHUNK / TER_CELL, // celdas de lado de cada casilla
  TER_HALF = WORLD / 2, // (múltiplo de CHUNK: las casillas de fuera encajan con el frente)
  TER_N = Math.round((2 * TER_HALF) / TER_CELL) + 1,
  terH = new Float32Array(TER_N * TER_N);
// un generador al azar propio de cada casilla (salt: para qué)
const chunkRnd = (ci, cj, salt) =>
  mulberry32((MISSION ? MAP_SEED : 7) ^ salt ^ Math.imul(ci, 0x27d4eb2d) ^ Math.imul(cj, 0x165667b1));
// lo que sube el terreno en la casilla (ci, cj): de media, una loma ancha (de 140 a 300 m de radio y de 10
// a 22 m de alto) cada tres casillas y casi dos montículos (de 25 a 80 m y de 3 a 10 m) en cada una
function hillsOf(ci, cj) {
  const R = chunkRnd(ci, cj, 0x51f15e),
    rr = (a, b) => a + R() * (b - a),
    out = [];
  R(); // (la primera, casi igual en casillas vecinas)
  const nb = R() < 0.35 ? 1 : 0,
    nm = (R() * 3.4) | 0;
  for (let i = 0; i < nb + nm; i++) {
    const big = i < nb;
    out.push({
      x: (ci + R()) * CHUNK,
      z: (cj + R()) * CHUNK,
      r: big ? rr(140, 300) : rr(25, 80),
      h: big ? rr(10, 22) : rr(3, 10),
    });
  }
  return out;
}
let terFlat; // (x, z) → 0–1: cuánto se deja subir el terreno allí
{
  const ss = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b),
    // los complejos enemigos: su centro y su radio (hasta la unidad más lejana, y un margen)
    sites = LAYOUT.sites.map(st => {
      const x = st.x * MX;
      let r = 30;
      for (const e of LAYOUT.entries) if (e.site === st.i) r = Math.max(r, Math.hypot(e.x * MX - x, e.z - st.z) + 24);
      return { x, z: st.z, r };
    }),
    rectD = (x, z, cx, cz, hw, hd) =>
      Math.hypot(Math.max(0, Math.abs(x - cx) - hw), Math.max(0, Math.abs(z - cz) - hd));
  terFlat = (x, z) => {
    let m = ss(320, 430, Math.hypot(x - BASE.x, z - BASE.z)) * ss(320, 430, Math.hypot(x - EBASE.x, z - EBASE.z));
    if (m <= 0) return 0;
    m *= ss(30, 100, rectD(x, z, RW.x, RW.z, RW.w / 2, RW.len / 2));
    m *= ss(30, 100, rectD(x, z, ERW.x, ERW.z, ERW.hx, ERW.hz));
    if (z > ROAD_START - 30 && z < ROAD_END + 30)
      m *= ss(12, 45, roadDist(x, THREE.MathUtils.clamp(z, ROAD_START, ROAD_END)));
    m *= ss(110, 200, Math.hypot(x - DEPOT.x, z - DEPOT.z));
    m *= ss(20, 70, rectD(x, z, MX * TOWER.x, TOWER.z, 6, 6)) * ss(20, 70, rectD(x, z, MX * FUEL.x, FUEL.z, 18, 6));
    if (m <= 0) return 0;
    for (const t of TOWNS) m *= ss(10, 50, rectD(x, z, t.x * MX, t.z, t.hw, t.hd));
    if (!inFront(x, z)) {
      const t = outerTown(Math.floor((x * MX) / CITY_G), Math.floor(z / CITY_G));
      if (t) m *= ss(10, 50, rectD(x, z, t.x * MX, t.z, t.hw, t.hd));
    }
    if (SC.river) m *= ss(28, 75, Math.abs(z - riverZ(x)));
    for (const [lx, lz, rx, rz] of SC.lakes ?? [])
      m *= ss(12, 60, (Math.hypot((x - lx) / rx, (z - lz) / rz) - 1) * Math.min(rx, rz));
    // (la punta norte de la isla se sale de la rejilla del frente: allí, llano)
    if (SC.island) m *= ss(60, 170, islandDepth(x, z)) * (1 - ss(TER_HALF - 170, TER_HALF - 20, Math.abs(z)));
    if (m <= 0) return 0;
    for (const st of sites) m *= ss(st.r, st.r + 55, Math.hypot(x - st.x, z - st.z));
    if (m > 0.001) m *= ss(5, 28, trackDist(x, z));
    return m;
  };
}
// las alturas de una casilla: put(i, j, altura) en cada punto que sube, con i, j de 0 a CH_N
function chunkFill(ci, cj, put) {
  const near = [];
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) near.push(...hillsOf(i, j));
  const x0 = ci * CHUNK,
    z0 = cj * CHUNK,
    // (solo las que llegan a la casilla)
    list = near.filter(h => h.x + h.r > x0 && h.x - h.r < x0 + CHUNK && h.z + h.r > z0 && h.z - h.r < z0 + CHUNK);
  if (!list.length) return;
  for (let j = 0; j <= CH_N; j++)
    for (let i = 0; i <= CH_N; i++) {
      const x = x0 + i * TER_CELL,
        z = z0 + j * TER_CELL;
      let raw = 0;
      for (const h of list) {
        const q = ((x - h.x) ** 2 + (z - h.z) ** 2) / (h.r * h.r);
        if (q < 1) raw += h.h * (1 - q) ** 2;
      }
      if (raw >= 0.05) put(i, j, TER_MAX * (1 - Math.exp(-raw / TER_MAX)) * terFlat(x, z));
    }
}
const CH_FRONT = TER_HALF / CHUNK; // el frente: las casillas de −CH_FRONT a CH_FRONT − 1
for (let cj = -CH_FRONT; cj < CH_FRONT; cj++)
  for (let ci = -CH_FRONT; ci < CH_FRONT; ci++)
    chunkFill(ci, cj, (i, j, h) => {
      terH[((cj + CH_FRONT) * CH_N + j) * TER_N + (ci + CH_FRONT) * CH_N + i] = h;
    });
// fuera del frente: las rejillas de las casillas pedidas (como mucho CH_KEEP; se olvidan las más antiguas)
const chunkHs = new Map(),
  CH_KEEP = 700,
  CH_ROW = CH_N + 1;
function chunkH(ci, cj) {
  const key = cellKey(ci, cj);
  let a = chunkHs.get(key);
  if (!a) {
    a = new Float32Array(CH_ROW * CH_ROW);
    chunkFill(ci, cj, (i, j, h) => (a[j * CH_ROW + i] = h));
    if (chunkHs.size >= CH_KEEP) chunkHs.delete(chunkHs.keys().next().value);
    chunkHs.set(key, a);
  }
  return a;
}
function outerH(x, z) {
  if (SC.island || !Number.isFinite(x + z)) return 0; // (alrededor de la isla, el mar)
  const ci = Math.floor(x / CHUNK),
    cj = Math.floor(z / CHUNK),
    a = chunkH(ci, cj),
    fx = (x - ci * CHUNK) / TER_CELL,
    fz = (z - cj * CHUNK) / TER_CELL,
    i = Math.min(CH_N - 1, fx | 0),
    j = Math.min(CH_N - 1, fz | 0),
    u = fx - i,
    v = fz - j,
    k = j * CH_ROW + i;
  return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + CH_ROW] * (1 - u) + a[k + CH_ROW + 1] * u) * v;
}
// la altura del suelo en (x, z): 0 en lo llano
function terrainH(x, z) {
  const fx = (x + TER_HALF) / TER_CELL,
    fz = (z + TER_HALF) / TER_CELL;
  if (!(fx >= 0 && fz >= 0 && fx < TER_N - 1 && fz < TER_N - 1)) return outerH(x, z);
  const i = fx | 0,
    j = fz | 0,
    u = fx - i,
    v = fz - j,
    k = j * TER_N + i;
  return (terH[k] * (1 - u) + terH[k + 1] * u) * (1 - v) + (terH[k + TER_N] * (1 - u) + terH[k + TER_N + 1] * u) * v;
}
// → spec.md §3.2 Escenarios
// el relieve en los mapas 2D (minimapa, mapa de la misión), como en un mapa topográfico: sombreado con la
// luz del noroeste (claro de cara a ella, oscuro de espaldas) y un tinte pardo que crece con la altura, en
// una imagen (cada 4 m) que cubre la rejilla, hecha una vez y escalada; encima, las curvas de nivel
// (CONTOUR), en líneas nítidas a la escala del mapa (drawRelief)
let reliefImg = null;
function reliefCanvas() {
  if (reliefImg) return reliefImg;
  const STEP = 4,
    n = Math.round((2 * TER_HALF) / STEP),
    c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'),
    img = g.createImageData(n, n),
    d = img.data,
    H = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = terrainH(-TER_HALF + i * STEP, -TER_HALF + j * STEP);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const h = H[j * (n + 1) + i],
        hx = H[j * (n + 1) + i + 1],
        hz = H[(j + 1) * (n + 1) + i],
        p = (j * n + i) * 4;
      if (Math.max(h, hx, hz) < 0.3) continue;
      const s = ((hx - h + (hz - h)) / STEP) * 0.7071; // (luz del noroeste: de cara a ella, > 0)
      let r = 0,
        gg = 0,
        b = 0,
        a = Math.min(0.32, Math.abs(s) * 2.6) * 255;
      if (s > 0) r = gg = b = 255;
      // tinte pardo con la altura (se suma al sombreado)
      const t = Math.min(1, h / TER_MAX) * 0.22 * 255;
      if (t > a) ((r = 120), (gg = 92), (b = 52), (a = t));
      d[p] = r;
      d[p + 1] = gg;
      d[p + 2] = b;
      d[p + 3] = a;
    }
  g.putImageData(img, 0, 0);
  return (reliefImg = c);
}
// Curvas de nivel: cada CONTOUR.step m de altura, y más marcadas (maestras) cada CONTOUR.major m, sacadas
// de la rejilla del relieve (marching squares, una vez): segmentos [x0, z0, x1, z1, altura]. Como en un
// mapa cartográfico, anillos concéntricos alrededor de cada loma, más juntos donde la pendiente es mayor.
const CONTOUR = { step: 2.5, major: 10, col: '#6b4a26' };
let contourSegs = null;
function contours() {
  if (contourSegs) return contourSegs;
  const out = [],
    P = (i, j) => [-TER_HALF + i * TER_CELL, -TER_HALF + j * TER_CELL];
  for (let j = 0; j < TER_N - 1; j++)
    for (let i = 0; i < TER_N - 1; i++) {
      const k = j * TER_N + i,
        h = [terH[k], terH[k + 1], terH[k + TER_N + 1], terH[k + TER_N]], // (esquinas en el sentido del reloj)
        lo = Math.min(...h),
        hi = Math.max(...h);
      if (hi < CONTOUR.step) continue;
      const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      for (let L = Math.ceil(lo / CONTOUR.step) * CONTOUR.step; L <= hi; L += CONTOUR.step) {
        if (L <= 0 || L === lo) continue;
        // los puntos de los lados que cruza la curva
        const pts = [];
        for (let e = 0; e < 4; e++) {
          const a = h[e],
            b = h[(e + 1) % 4];
          if (a < L !== b < L) {
            const t = (L - a) / (b - a),
              [x0, z0] = c[e],
              [x1, z1] = c[(e + 1) % 4];
            pts.push(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
          }
        }
        for (let q = 0; q + 3 < pts.length; q += 4) out.push([pts[q], pts[q + 1], pts[q + 2], pts[q + 3], L]);
      }
    }
  return (contourSegs = out);
}
const isMajor = L => Math.abs(L / CONTOUR.major - Math.round(L / CONTOUR.major)) < 1e-6;
// lo dibuja en un mapa 2D: px, pz pasan de metros (del mundo) a píxeles
// (guardado a la escala del último lienzo: el minimapa del Mando se redibuja a menudo)
const reliefCache = { key: '', c: null };
function drawRelief(g, px, pz) {
  const { width, height } = g.canvas,
    key = [width, height, px(0), px(1000), pz(0)].join();
  if (reliefCache.key !== key) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    drawReliefNow(c.getContext('2d'), px, pz);
    Object.assign(reliefCache, { key, c });
  }
  g.drawImage(reliefCache.c, 0, 0);
}
function drawReliefNow(g, px, pz) {
  const c = reliefCanvas();
  g.save();
  g.imageSmoothingEnabled = true;
  g.drawImage(c, px(-TER_HALF), pz(-TER_HALF), px(TER_HALF) - px(-TER_HALF), pz(TER_HALF) - pz(-TER_HALF));
  g.strokeStyle = CONTOUR.col;
  g.lineCap = 'round';
  for (const major of [false, true]) {
    g.globalAlpha = major ? 0.85 : 0.55;
    g.lineWidth = major ? 1.6 : 0.8;
    g.beginPath();
    for (const [x0, z0, x1, z1, L] of contours()) {
      if (isMajor(L) !== major) continue;
      g.moveTo(px(x0), pz(z0));
      g.lineTo(px(x1), pz(z1));
    }
    g.stroke();
  }
  g.restore();
}
// las mismas curvas sobre el terreno 3D, para tu mapa (O) y la vista de mando, que lo ven desde arriba
// (loop.js las enciende solo entonces): líneas a 0,6 m sobre el suelo, las maestras más oscuras
const contourLines = (() => {
  const pos = [],
    col = [],
    cMin = new THREE.Color(CONTOUR.col).lerp(new THREE.Color('#ffffff'), 0.25),
    cMaj = new THREE.Color(CONTOUR.col).multiplyScalar(0.7);
  for (const [x0, z0, x1, z1, L] of contours()) {
    pos.push(x0, L + 0.6, z0, x1, L + 0.6, z1);
    const c = isMajor(L) ? cMaj : cMin;
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, fog: false }));
  m.visible = false;
  m.frustumCulled = false;
  scene.add(m);
  return m;
})();
// ---- los mapas fuera del frente: un cuadro por casilla (relieve, río, carreteras y ciudades), que se
// dibuja la primera vez que sale en el mapa (uno por vez) ----
const MAP_TILE = 100, // px por casilla
  MAP_ROAD = '#a39d8c', // las carreteras en el minimapa: claras y más anchas de lo que son, para que se vean
  mapTiles = new Map();
let tileN = 0;
function mapTile(ci, cj) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    x0 = ci * CHUNK,
    z0 = cj * CHUNK,
    k = MAP_TILE / CHUNK,
    n = MAP_TILE;
  c.width = c.height = n;
  outerNear(x0 + CHUNK / 2, z0 + CHUNK / 2);
  // relieve: sombreado y curvas de nivel, como reliefCanvas
  const img = g.createImageData(n, n),
    d = img.data,
    base = parseInt(new THREE.Color(SC.mm).getHexString(), 16),
    H = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = terrainH(x0 + i / k, z0 + j / k);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const h = H[j * (n + 1) + i],
        hx = H[j * (n + 1) + i + 1],
        hz = H[(j + 1) * (n + 1) + i],
        p = (j * n + i) * 4;
      d[p] = base >> 16;
      d[p + 1] = (base >> 8) & 255;
      d[p + 2] = base & 255;
      d[p + 3] = 255;
      if (Math.max(h, hx, hz) < 0.3) continue;
      const s = (hx - h + (hz - h)) * k * 0.7071,
        lv = v => Math.floor(v / CONTOUR.step),
        line = lv(h) !== lv(hx) || lv(h) !== lv(hz),
        a = line ? 0.55 : Math.min(0.32, Math.abs(s) * 2.6),
        col = line ? [107, 74, 38] : s > 0 ? [255, 255, 255] : [0, 0, 0];
      for (let q = 0; q < 3; q++) d[p + q] += (col[q] - d[p + q]) * a;
    }
  g.putImageData(img, 0, 0);
  g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k); // (desde aquí, en metros del mundo)
  if (SC.river) {
    g.strokeStyle = '#4f8a96';
    g.lineWidth = 26;
    g.beginPath();
    for (let x = x0 - 16; x <= x0 + CHUNK + 16; x += 8) g[x < x0 - 8 ? 'moveTo' : 'lineTo'](x, riverZ(x));
    g.stroke();
  }
  g.strokeStyle = MAP_ROAD;
  g.lineWidth = 16;
  g.beginPath();
  for (let z = z0 - 10; z <= z0 + CHUNK + 10; z += 10) g[z < z0 ? 'moveTo' : 'lineTo'](roadX(z), z);
  g.stroke();
  g.lineWidth = 11;
  g.beginPath();
  const gi = Math.floor(((x0 + CHUNK / 2) * MX) / CITY_G),
    gj = Math.floor((z0 + CHUNK / 2) / CITY_G),
    towns = [];
  for (let i = gi - 1; i <= gi + 1; i++)
    for (let j = gj - 1; j <= gj + 1; j++) {
      for (const [ax, az, bx, bz] of outerRoads(i, j)) (g.moveTo(ax, az), g.lineTo(bx, bz));
      const t = outerTown(i, j);
      if (t) towns.push(t);
    }
  g.stroke();
  g.fillStyle = 'rgba(217,207,182,.75)';
  for (const t of towns) g.fillRect(t.x * MX - t.hw, t.z - t.hd, t.hw * 2, t.hd * 2);
  return c;
}
// los cuadros de fuera del frente que caen en el mapa de lado view centrado en (cx, cz), en size px
function drawMapTiles(g, cx, cz, view, size) {
  if (SC.island) return;
  const k = size / view,
    lo = v => Math.floor((v - view / 2) / CHUNK),
    hi = v => Math.floor((v + view / 2) / CHUNK),
    todo = [];
  for (let i = lo(cx); i <= hi(cx); i++)
    for (let j = lo(cz); j <= hi(cz); j++) {
      if (!chunkOut(i, j)) continue;
      const c = mapTiles.get(cellKey(i, j));
      if (c)
        g.drawImage(
          c.c,
          (i * CHUNK - cx) * k + size / 2,
          (j * CHUNK - cz) * k + size / 2,
          CHUNK * k + 0.5,
          CHUNK * k + 0.5,
        );
      else todo.push([i, j, Math.hypot((i + 0.5) * CHUNK - cx, (j + 0.5) * CHUNK - cz)]);
    }
  if (!todo.length || ++tileN % 2) return; // (uno cada dos veces)
  const [i, j] = todo.reduce((a, b) => (b[2] < a[2] ? b : a));
  mapTiles.set(cellKey(i, j), { c: mapTile(i, j), i, j });
  if (mapTiles.size > 260)
    for (const [key, t] of mapTiles)
      if (Math.hypot((t.i + 0.5) * CHUNK - cx, (t.j + 0.5) * CHUNK - cz) > AREA) mapTiles.delete(key);
}
// la inclinación del suelo bajo un vehículo de rumbo yaw: [cabeceo (morro arriba +), alabeo (derecha arriba +)]
function terrainTilt(x, z, yaw, d = 2.5) {
  const fx = -Math.sin(yaw),
    fz = -Math.cos(yaw),
    rx = Math.cos(yaw),
    rz = -Math.sin(yaw);
  return [
    Math.atan2(terrainH(x + fx * d, z + fz * d) - terrainH(x - fx * d, z - fz * d), 2 * d),
    Math.atan2(terrainH(x + rx * d, z + rz * d) - terrainH(x - rx * d, z - rz * d), 2 * d),
  ];
}
// la malla del relieve de una casilla: solo las celdas que suben; sus bordes, algo por debajo del suelo
// llano. null si es llana. Las normales salen de las alturas vecinas (sin costura entre casillas)
const hillMat = (() => {
  const tex = (SC.island ? landTex : ground.material.map).clone();
  tex.repeat.set(1, 1);
  tex.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
})();
function hillMesh(ci, cj) {
  const x0 = ci * CHUNK,
    z0 = cj * CHUNK,
    n = CH_ROW,
    W = n + 2,
    H = new Float32Array(W * W); // (con una celda más por cada lado, para las normales)
  let top = 0;
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++)
      top = Math.max(top, (H[j * W + i] = terrainH(x0 + (i - 1) * TER_CELL, z0 + (j - 1) * TER_CELL)));
  if (top <= 0.05) return null;
  // (los vértices, respecto a la casilla: lejos del origen no pierden precisión)
  const pos = new Float32Array(n * n * 3),
    nor = new Float32Array(n * n * 3),
    uv = new Float32Array(n * n * 2),
    idx = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        w = (j + 1) * W + i + 1,
        h = H[w],
        gx = (H[w - 1] - H[w + 1]) / (2 * TER_CELL),
        gz = (H[w - W] - H[w + W]) / (2 * TER_CELL),
        l = Math.hypot(gx, 1, gz);
      pos.set([i * TER_CELL, h > 0.05 ? h : -0.4, j * TER_CELL], k * 3);
      nor.set([gx / l, 1 / l, gz / l], k * 3);
      uv.set([(i * TER_CELL) / 50, (-j * TER_CELL) / 50], k * 2); // (CHUNK es múltiplo de los 50 m de la textura)
      if (i < n - 1 && j < n - 1 && Math.max(h, H[w + 1], H[w + W], H[w + W + 1]) > 0.05)
        idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, hillMat);
  m.position.set(x0, 0, z0);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
for (let cj = -CH_FRONT; cj < CH_FRONT; cj++) for (let ci = -CH_FRONT; ci < CH_FRONT; ci++) hillMesh(ci, cj);

// → spec.md §3.2 Escenarios · §18 Rendimiento
// rocas y vegetación (instanciadas: miles de piezas en pocas llamadas de dibujo)
// las ciudades del frente (ya con el relieve hecho: los campos van en lo llano)
{
  const R = mulberry32((MISSION ? MAP_SEED : 7) ^ 0xc17d);
  for (const t of TOWNS) makeCity(t, R, obstacles);
}
const _o = new THREE.Object3D();
// Las piezas repetidas se dibujan con InstancedMesh, repartidas en zonas de TILE m: three.js descarta
// las zonas fuera de cámara y del volumen de sombras, en vez de dibujar siempre todo el mapa.
const TILE = 400,
  NT = Math.ceil(WORLD / TILE);
const instancedAll = []; // todas las piezas repetidas (la calidad automática puede aclararlas)
const tileOf = (x, z) =>
  Math.min(NT - 1, Math.floor((x + WORLD / 2) / TILE)) * NT + Math.min(NT - 1, Math.floor((z + WORLD / 2) / TILE));
function instancedTiles(parts, lists, { castShadow = true, receiveShadow = false } = {}) {
  const meshes = [],
    _mm = new THREE.Matrix4();
  for (const list of lists) {
    if (!list.length) continue;
    for (const p of parts) {
      const m = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      list.forEach((mat, i) => m.setMatrixAt(i, p.m ? _mm.multiplyMatrices(mat, p.m) : mat));
      m.computeBoundingSphere();
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      m.userData.full = list.length;
      scene.add(m);
      cullPieces(m, p.geo, list);
      meshes.push(m);
      instancedAll.push(m);
    }
  }
  return meshes;
}
// reparto de rocas y vegetación por el frente (FRONT_K: cuántas, respecto a las del escenario); fuera de
// él, casilla a casilla (worldStep)
const FRONT_K = 2.4,
  scatter = () => [(rnd() - 0.5) * WORLD, (rnd() - 0.5) * WORLD];
// Las rocas son coberturas (para los blindados, §4.6, y con cualquier vehículo: con T se cambia en plena
// partida sin rehacer el terreno): las de más de ROCK_MIN m de alto se registran como
// obstáculos (paran el paso, los proyectiles y la línea de tiro), las más grandes se agrandan a
// peñascos (×ROCK_BIG) y ninguna cae en la carretera, los pueblos, el parque de blindados ni sobre las
// posiciones enemigas del despliegue.
const ROCK_MIN = 1.2,
  ROCK_BIG = 1.6;
const rockLists = Array.from({ length: NT * NT }, () => []);
for (let i = 0; i < 1100 * FRONT_K; i++) {
  const [x, z] = scatter(),
    s0 = 1 + rnd() * 3,
    sy = 0.5 + rnd() * 0.5,
    ry = rnd() * 6;
  if (nearBase(x, z) || inWater(x, z, 4)) continue;
  const s = s0 > 3.2 ? s0 * ROCK_BIG : s0;
  // nunca en la carretera, las secundarias ni las pistas de tierra
  if (roadDist(x, z) < 5 + s || trackDist(x, z) < ROAD2_W / 2 + s || inField(x, z, s)) continue;
  if (
    roadDist(x, z) < 9 ||
    inTown(x * MX, z, 8) ||
    Math.hypot(x - DEPOT.x, z - DEPOT.z) < 70 ||
    LAYOUT.entries.some(e => Math.abs(e.x * MX - x) < 14 + s && Math.abs(e.z - z) < 14 + s) // ni sobre un enemigo
  )
    continue;
  const top = 0.3 + s * sy * 0.9;
  if (top > ROCK_MIN) obstacles.push({ x, z, hw: s * 0.75, hd: s * 0.75, h: top, rock: true });
  _o.position.set(x, terrainH(x, z) + 0.3, z);
  _o.rotation.set(0, ry, 0);
  _o.scale.set(s, s * sy, s);
  _o.updateMatrix();
  rockLists[tileOf(x, z)].push(_o.matrix.clone());
}
const rockPart = {
  geo: new THREE.DodecahedronGeometry(1, 0),
  mat: new THREE.MeshStandardMaterial({ color: SC.rock, roughness: 1, flatShading: true }),
};
instancedTiles([rockPart], rockLists, { receiveShadow: true });

const part = (geo, color, f) => {
  const o = new THREE.Object3D();
  f(o);
  o.updateMatrix();
  return {
    geo,
    mat: new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }),
    m: o.matrix.clone(),
  };
};
const VEG = {
  palm: {
    hw: 1.2,
    h: 6.5,
    parts: [
      part(new THREE.CylinderGeometry(0.2, 0.35, 6, 6), '#7a5a3a', o => (o.position.y = 3)),
      ...Array.from({ length: 6 }, (_, k) =>
        part(new THREE.ConeGeometry(0.6, 4, 4), '#4f7a3a', o => {
          o.position.y = 6;
          o.rotation.set(Math.PI / 2.4, (k * Math.PI) / 3, 0, 'YXZ');
          o.translateY(1.6);
        }),
      ),
    ],
  },
  jungle: {
    hw: 2.4,
    h: 9.5,
    parts: [
      part(new THREE.CylinderGeometry(0.3, 0.5, 7, 6), '#5b4630', o => (o.position.y = 3.5)),
      part(new THREE.IcosahedronGeometry(3.2, 0), '#2f5a2a', o => {
        o.position.y = 8;
        o.scale.set(1, 0.6, 1);
      }),
      part(new THREE.IcosahedronGeometry(2.2, 0), '#3d6e2f', o => o.position.set(1.6, 7, 0.9)),
      part(new THREE.IcosahedronGeometry(2.0, 0), '#28502a', o => o.position.set(-1.4, 6.6, -1.1)),
    ],
  },
  pine: {
    hw: 1.6,
    h: 8.6,
    parts: [
      part(new THREE.CylinderGeometry(0.22, 0.32, 3, 6), '#5a4634', o => (o.position.y = 1.5)),
      part(new THREE.ConeGeometry(2.2, 4, 7), '#2d4a38', o => (o.position.y = 4)),
      part(new THREE.ConeGeometry(1.7, 3.4, 7), '#35543f', o => (o.position.y = 5.8)),
      part(new THREE.ConeGeometry(1.1, 2.6, 7), '#e4ecef', o => (o.position.y = 7.4)),
    ],
  },
}[SC.veg];
// Bosques: de los árboles del frente, el 65 % se agrupa en bosques (uno por cada 90 árboles, de 45 a
// 120 m de radio, más densos en el centro); el resto, sueltos. Ninguno sobre una pista ni sobre una
// posición enemiga del despliegue.
const woods = Array.from({ length: Math.max(3, Math.round((SC.vegN * FRONT_K) / 90)) }, () => {
  for (;;) {
    const [x, z] = scatter();
    if (!nearBase(x, z, 120) && !inTown(x * MX, z, 30) && !inWater(x, z, 20)) return { x, z, r: 45 + rnd() * 75 };
  }
});
const vegLists = Array.from({ length: NT * NT }, () => []),
  trees = []; // los obstáculos de los árboles, en orden (su índice los identifica en el relevo)
let nVeg = 0;
for (let i = 0; i < SC.vegN * FRONT_K * 2 && nVeg < SC.vegN * FRONT_K; i++) {
  let [x, z] = scatter();
  if (rnd() < 0.65) {
    const w = woods[Math.floor(rnd() * woods.length)],
      a = rnd() * Math.PI * 2,
      d = w.r * Math.sqrt(rnd()) * (0.4 + 0.6 * rnd());
    x = w.x + Math.sin(a) * d;
    z = w.z + Math.cos(a) * d;
  }
  const s = (0.8 + rnd() * 0.45) * (SC.vegScale ?? 1),
    ry = rnd() * 6;
  if (Math.max(Math.abs(x), Math.abs(z)) >= WORLD / 2) continue; // (un bosque del borde)
  if (inTown(x * MX, z, 6) || nearBase(x, z) || roadDist(x, z) < 9 || inWater(x, z, 3)) continue;
  if (trackDist(x, z) < TRACK_W / 2 + 2 + VEG.hw * s || inField(x, z, 1)) continue;
  if (LAYOUT.entries.some(e => Math.abs(e.x * MX - x) < 9 + VEG.hw * s && Math.abs(e.z - z) < 9 + VEG.hw * s)) continue;
  _o.position.set(x, terrainH(x, z), z);
  _o.rotation.set(0, ry, 0);
  _o.scale.setScalar(s);
  _o.updateMatrix();
  const tile = tileOf(x, z);
  vegLists[tile].push(_o.matrix.clone());
  nVeg++;
  const o = { x, z, hw: VEG.hw * s, hd: VEG.hw * s, h: VEG.h * s, tree: true, tile, idx: vegLists[tile].length - 1, s };
  obstacles.push(o);
  trees.push(o);
}
// Las piezas de cada árbol (tronco y copas) se funden en una sola geometría con el color en los
// vértices: una malla repetida por casilla en vez de una por pieza (hasta 7 en la palmera). Menos
// llamadas de dibujo, también en la pasada de sombras.
function mergeParts(parts) {
  const pos = [],
    nor = [],
    col = [];
  for (const p of parts) {
    const g = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()).applyMatrix4(p.m);
    const a = g.attributes.position,
      n = g.attributes.normal,
      c = p.mat.color; // ya en espacio lineal, como los colores de vértice
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i), a.getY(i), a.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return {
    geo,
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
    m: null,
  };
}
const vegPart = mergeParts(VEG.parts),
  vegMeshes = instancedTiles([vegPart], vegLists);

// ---- Árboles que caen ----
// → spec.md §3.2 Escenarios
// Los árboles no son objetivo, pero se pueden tumbar: los blindados (los tuyos, los de la IA y los
// enemigos) los derriban a su paso, las explosiones los derriban quemados (más oscuros) y tus disparos
// directos, a fuerza de impactos (shootTree). Caído, el
// árbol queda tendido en el suelo, alejándose de lo que lo tumbó, y deja de ser obstáculo: ya no oculta
// ni frena.
const vegTileMesh = new Map(); // casilla → su InstancedMesh (una por casilla con árboles)
{
  let k = 0;
  vegLists.forEach((l, t) => l.length && vegTileMesh.set(t, vegMeshes[k++]));
}
const _fo = new THREE.Object3D(),
  BURNT = new THREE.Color(0.22, 0.19, 0.16);
// tumba el árbol o hacia el rumbo yaw (quemado: burnt)
function fellTree(o, yaw, burnt = false) {
  if (o.down) return;
  o.down = true;
  o.h = 0; // ya no es obstáculo (la rejilla de obstacleAt lo descarta por su altura)
  const m = o.chunk ? o.chunk.veg : vegTileMesh.get(o.tile);
  if (m) {
    _fo.position.set(o.x, terrainH(o.x, o.z) + 0.15, o.z);
    _fo.rotation.set(-1.45, yaw, 0, 'YXZ');
    _fo.scale.set(o.s, o.s * (burnt ? 0.8 : 1), o.s);
    _fo.updateMatrix();
    m.setMatrixAt(o.idx, _fo.matrix);
    m.instanceMatrix.needsUpdate = true;
    if (burnt) {
      m.setColorAt(o.idx, BURNT);
      m.instanceColor.needsUpdate = true;
    }
    m.computeBoundingSphere();
  }
}
// tumba los árboles a menos de r m de (x, z), cayendo hacia fuera (burnt: por una explosión)
function fellTreesAt(x, z, r, burnt) {
  const near = o =>
      !o.down &&
      Math.abs(o.x - x) < r + o.hw &&
      Math.abs(o.z - z) < r + o.hw &&
      Math.hypot(o.x - x, o.z - z) < r + o.hw,
    fell = o => near(o) && fellTree(o, Math.atan2(-(o.x - x), -(o.z - z)) + Math.PI, burnt);
  trees.forEach(fell);
  // (los de las casillas de fuera del frente)
  for (const c of chunks.values())
    if (Math.abs(x - c.x) < CHUNK && Math.abs(z - c.z) < CHUNK) for (const o of c.obs) if (o.tree) fell(o);
}
// tus disparos directos (balas y proyectiles, weapons.js): cada árbol aguanta TREE_HP de daño, sumando
// impactos; al pasarlo cae hacia donde iba el disparo (vx, vz). Cada impacto suelta unas hojas
const TREE_HP = 40;
function shootTree(p, vx, vz, dmg, b) {
  const o = obstacleAt(p.x, p.z, 0.4);
  if (!o?.tree || o.down || b?.tree === o || p.y > terrainH(o.x, o.z) + o.h) return false; // (o.h: la copa, sobre el suelo)
  if (b) b.tree = o; // (una bala, un impacto en cada árbol)
  emit(smoke, p, _fo.position.set(rv(1.5), 1 + Math.random(), rv(1.5)), 0.5, 0.6, 1.4, 0.5, [0.35, 0.45, 0.2]);
  if ((o.dmg = (o.dmg ?? 0) + dmg) >= TREE_HP) fellTree(o, Math.atan2(-vx, -vz) + Math.PI, false);
  return true;
}
// → spec.md §3.8 Ciudades
// Los edificios de las ciudades se derrumban: cada explosión tuya a menos de 2 + 2 × potencia m les quita su
// potencia. Lo que apoya en el suelo queda en ruinas (bajo y ennegrecido), los tejados caen encima, torcidos, y
// lo demás desaparece
const SOOT = new THREE.Color('#4a443d'),
  RUIN_BURN = 25, // s que humea
  ruins = []; // las que humean: { x, z, r, t }
function ruinBuilding(b) {
  b.down = true;
  const main = b.obs[0],
    low = Math.min(2.4, main.h * 0.28),
    touched = new Set();
  for (const [k, i] of b.parts) {
    const m = b.meshes[k];
    if (!m) continue;
    m.getMatrixAt(i, _fo.matrix);
    _fo.matrix.decompose(_fo.position, _fo.quaternion, _fo.scale);
    const p = _fo.position,
      s = _fo.scale,
      base = terrainH(p.x, p.z);
    if (p.y - base < 0.5) s.y = Math.min(s.y, low * (0.7 + Math.random() * 0.6));
    else if (k === 'gable' || k === 'dome' || k === 'cone') {
      p.set(p.x + rv(1.5), base + low * 0.4, p.z + rv(1.5));
      s.multiplyScalar(0.8);
      _fo.rotation.set(rv(0.35), Math.random() * 6.28, rv(0.35));
    } else s.setScalar(0.0001);
    _fo.updateMatrix();
    m.setMatrixAt(i, _fo.matrix);
    m.getColorAt(i, _ruinCol);
    m.setColorAt(i, _ruinCol.lerp(SOOT, 0.65));
    touched.add(m);
  }
  for (const m of touched) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  for (const o of b.obs) o.h = o === main ? low : 0;
  // polvo del derrumbe
  for (let i = 0; i < 26; i++) {
    _ruinP.set(main.x + rv(main.hw), low + Math.random() * 3, main.z + rv(main.hd));
    emit(
      smoke,
      _ruinP,
      _ruinV.set(rv(4), 1 + Math.random() * 3, rv(4)),
      2.5,
      2,
      8,
      0.6,
      [0.6, 0.55, 0.47],
      [0.7, 0.66, 0.6],
    );
  }
  ruins.push({ x: main.x, z: main.z, r: Math.min(main.hw, main.hd), t: RUIN_BURN });
  if (ruins.length > 8) ruins.shift();
}
const _ruinCol = new THREE.Color(),
  _ruinP = new THREE.Vector3(),
  _ruinV = new THREE.Vector3();
function hitBuildings(p, power) {
  const r = 2 + 2 * power,
    seen = new Set();
  if (gridN !== obstacles.length) obstacleAt(p.x, p.z, 1); // (rehace la rejilla)
  for (let i = Math.floor((p.x - r) / GRID); i <= Math.floor((p.x + r) / GRID); i++)
    for (let j = Math.floor((p.z - r) / GRID); j <= Math.floor((p.z + r) / GRID); j++)
      for (const o of grid.get(cellKey(i, j)) ?? []) {
        const b = o.bld;
        if (!b || b.down || seen.has(b)) continue;
        if (Math.abs(p.x - o.x) > o.hw + r || Math.abs(p.z - o.z) > o.hd + r) continue;
        if (p.y > terrainH(o.x, o.z) + o.h + r) continue;
        seen.add(b);
        if ((b.hp -= power) <= 0) ruinBuilding(b);
      }
}
function ruinsStep(dt) {
  for (let i = ruins.length - 1; i >= 0; i--) {
    const q = ruins[i];
    if ((q.t -= dt) <= 0) {
      ruins.splice(i, 1);
      continue;
    }
    if (Math.random() > dt * 5) continue;
    const g = 0.2 + Math.random() * 0.12;
    _ruinP.set(q.x + rv(q.r * 0.6), terrainH(q.x, q.z) + 1.5, q.z + rv(q.r * 0.6));
    emit(
      smoke,
      _ruinP,
      _ruinV.set(rv(0.6) + 0.8, 2.5, rv(0.6)),
      3.5,
      1.4,
      6,
      0.4 * Math.min(1, q.t / 8),
      [g, g, g],
      [g + 0.3, g + 0.3, g + 0.3],
    );
  }
}
// los vehículos que pasan por encima (cada 0,2 s): los enemigos (tanques, camiones, antiaéreos y SAM en
// marcha), los tanques propios del avance y los blindados de la pareja, el apoyo y el modo Mando
const VEH_TREE = new Set(['tanque', 'camión', 'antiaéreo', 'sam']);
let treesT = 0;
function treesStep(dt) {
  ruinsStep(dt);
  if ((treesT -= dt) > 0) return;
  treesT = 0.2;
  const crush = (x, z, r) => {
    const o = obstacleAt(x, z, r);
    if (o?.tree) fellTreesAt(x, z, r, false);
  };
  for (const t of targets)
    if (t.alive && VEH_TREE.has(t.kind) && t.speed) crush(t.group.position.x, t.group.position.z, 1.6);
  for (const u of allies.units) if (u.alive && u.type === 'tank') crush(u.pos.x, u.pos.z, 1.8);
  for (const u of [wing, ...supports, ...(CMD ? squad : [])])
    if (u?.ground && u.on && u.pos) crush(u.pos.x, u.pos.z, 1.8);
  if (GROUND && !S.dead && Math.abs(S.speed) > 2)
    crush(S.pos.x - Math.sin(S.yaw) * 3, S.pos.z - Math.cos(S.yaw) * 3, 1.6);
}

// ---- El mundo fuera del frente ----
// → spec.md §3.7 Mundo sin límites
// Alrededor de la cámara, hasta donde se ve (viewDist, camera.js) y WORLD_R m más, las casillas de CHUNK m de fuera del frente: su relieve
// (hillMesh), sus árboles y sus rocas, siempre los mismos en cada sitio (salen de la semilla). Se hace una
// por fotograma, las más cercanas primero, y se quitan al quedar 600 m más lejos.
// Solo se hacen las que caen a la vista y, en cualquier dirección, las de menos de WORLD_NEAR m. Sus árboles y
// rocas chocan y tapan como los del frente (gridAdd), pero no están en `obstacles`. En el Pacífico no hay
// casillas: el mar.
const WORLD_R = 300, // (más allá de lo que se ve: media casilla)
  WORLD_NEAR = 900,
  chunks = new Map(); // clave → { x, z (su centro), obs, veg, meshes }
let worldQueue = [], // [ci, cj, distancia] por hacer
  worldAt = '',
  worldN = 0;
const _wdir = new THREE.Vector3();
const gridAdd = o => gridCells(o, (k, a) => (a ? a.push(o) : grid.set(k, [o])));
const gridDel = o =>
  gridCells(o, (k, a) => {
    const i = a ? a.indexOf(o) : -1;
    if (i >= 0) a.splice(i, 1);
  });
function gridCells(o, f) {
  for (let i = Math.floor((o.x - o.hw) / GRID); i <= Math.floor((o.x + o.hw) / GRID); i++)
    for (let j = Math.floor((o.z - o.hd) / GRID); j <= Math.floor((o.z + o.hd) / GRID); j++) {
      const k = cellKey(i, j);
      f(k, grid.get(k));
    }
}
const chunkOut = (ci, cj) => ci < -CH_FRONT || cj < -CH_FRONT || ci >= CH_FRONT || cj >= CH_FRONT;
function makeChunk(ci, cj) {
  const R = chunkRnd(ci, cj, 0x7ee5),
    c = { x: (ci + 0.5) * CHUNK, z: (cj + 0.5) * CHUNK, obs: [], veg: null, meshes: [] },
    veg = [],
    rocks = [];
  R();
  const x0 = ci * CHUNK,
    z0 = cj * CHUNK;
  outerNear(c.x, c.z);
  const hill = hillMesh(ci, cj);
  if (hill) c.meshes.push(hill);
  // su trozo de la carretera principal: del lado de la casilla donde cae cada tramo (de 50 m)
  for (let z = z0; z < z0 + CHUNK; z += 50) {
    const x = roadX(z + 25);
    if (x >= x0 && x < x0 + CHUNK) c.meshes.push(...makeRoad(z, z + 50));
  }
  // las secundarias y, si está en ella, la ciudad de su cuadro
  const gi = Math.floor((c.x * MX) / CITY_G),
    gj = Math.floor(c.z / CITY_G),
    segs = [];
  for (let i = gi - 1; i <= gi + 1; i++)
    for (let j = gj - 1; j <= gj + 1; j++)
      for (const s of outerRoads(i, j)) {
        const x = (s[0] + s[2]) / 2 - x0,
          z = (s[1] + s[3]) / 2 - z0;
        if (x >= 0 && x < CHUNK && z >= 0 && z < CHUNK) segs.push(s);
      }
  if (segs.length) c.meshes.push(roadStrips(segs, ROAD2_W, road2Mat), ...bridgesOf(segs));
  const town = outerTown(gi, gj);
  if (town && Math.floor((town.x * MX) / CHUNK) === ci && Math.floor(town.z / CHUNK) === cj)
    c.meshes.push(...makeCity(town, R, c.obs));
  const clear = (x, z, m) =>
    !inTown(x * MX, z, 4 + m) && roadDist(x, z) > 7 + m && trackDist(x, z) > 4 + m && !inField(x, z, m);
  // un bosquecillo en una de cada tres casillas; el resto de los árboles, sueltos
  const nv = Math.round((SC.vegN / 60) * (0.5 + R())),
    wood =
      R() < 0.35 ? { x: (ci + 0.3 + R() * 0.4) * CHUNK, z: (cj + 0.3 + R() * 0.4) * CHUNK, r: 45 + R() * 60 } : null;
  for (let i = 0; i < nv * (wood ? 2 : 1); i++) {
    let x = (ci + R()) * CHUNK,
      z = (cj + R()) * CHUNK;
    if (wood && i >= nv * 0.6) {
      const a = R() * Math.PI * 2,
        d = wood.r * Math.sqrt(R());
      x = wood.x + Math.sin(a) * d;
      z = wood.z + Math.cos(a) * d;
    }
    const s = (0.8 + R() * 0.45) * (SC.vegScale ?? 1),
      ry = R() * 6;
    if (inWater(x, z, 3) || !clear(x, z, 1 + VEG.hw * s)) continue;
    _o.position.set(x, terrainH(x, z), z);
    _o.rotation.set(0, ry, 0);
    _o.scale.setScalar(s);
    _o.updateMatrix();
    veg.push(_o.matrix.clone());
    const hw = VEG.hw * s;
    c.obs.push({ x, z, hw, hd: hw, h: VEG.h * s, tree: true, chunk: c, idx: veg.length - 1, s });
  }
  for (let i = 0; i < 12; i++) {
    const x = (ci + R()) * CHUNK,
      z = (cj + R()) * CHUNK,
      s0 = 1 + R() * 3,
      sy = 0.5 + R() * 0.5,
      ry = R() * 6,
      s = s0 > 3.2 ? s0 * ROCK_BIG : s0,
      top = 0.3 + s * sy * 0.9;
    if (inWater(x, z, 4) || !clear(x, z, s)) continue;
    _o.position.set(x, terrainH(x, z) + 0.3, z);
    _o.rotation.set(0, ry, 0);
    _o.scale.set(s, s * sy, s);
    _o.updateMatrix();
    rocks.push(_o.matrix.clone());
    if (top > ROCK_MIN) c.obs.push({ x, z, hw: s * 0.75, hd: s * 0.75, h: top, rock: true });
  }
  const castShadow = QUALITY[settings.quality].vegShadow;
  if (veg.length) c.meshes.push((c.veg = instancedTiles([vegPart], [veg], { castShadow })[0]));
  if (rocks.length) c.meshes.push(...instancedTiles([rockPart], [rocks], { receiveShadow: true }));
  for (const m of c.meshes)
    if (m.userData.full) {
      m.count = Math.ceil(m.userData.full * AUTO_Q[autoQ.level].veg);
      if (m === c.veg) vegMeshes.push(m);
    }
  c.obs.forEach(gridAdd);
  chunks.set(cellKey(ci, cj), c);
}
function dropChunk(key, c) {
  c.obs.forEach(gridDel);
  for (const m of c.meshes) {
    scene.remove(m);
    if (m.isInstancedMesh) {
      m.dispose(); // (su geometría es la de todas; la de las carreteras, también)
      for (const l of [instancedAll, vegMeshes]) if (l.includes(m)) l.splice(l.indexOf(m), 1);
    } else m.geometry.dispose();
    // (los materiales son compartidos)
  }
  // sus puentes (al volver, los caídos siguen caídos: brokenBridges, routes.js)
  for (let i = bridges.length - 1; i >= 0; i--) {
    const b = bridges[i];
    if (!c.meshes.includes(b.rails[0])) continue;
    if (b.gap) (scene.remove(b.gap), b.gap.geometry.dispose());
    bridges.splice(i, 1);
  }
  chunks.delete(key);
}
// una vez por fotograma (loop.js), también en pausa si se mueve la cámara
function worldStep() {
  hazeStep(); // (weather.js)
  const top = view3d(), // (en tu mapa y en la vista de mando, alrededor del punto que se mira)
    { x, z } = top ? cmdCam : camera.position,
    R = viewDist() + WORLD_R,
    gx = Math.round(x / GROUND_SNAP) * GROUND_SNAP,
    gz = Math.round(z / GROUND_SNAP) * GROUND_SNAP;
  if (ground.position.x !== gx || ground.position.z !== gz) ground.position.set(gx, 0, gz);
  if (riverMesh && Math.abs(x - riverCx) > 800) {
    riverCx = Math.round(x / 8) * 8;
    riverMesh.geometry.dispose();
    riverMesh.geometry = riverGeo(riverCx);
  }
  if (SC.island) return;
  const ci = Math.floor(x / CHUNK),
    cj = Math.floor(z / CHUNK),
    at = `${ci},${cj},${Math.ceil(R / 200)}`;
  if (at !== worldAt) {
    worldAt = at;
    const n = Math.ceil(R / CHUNK),
      d = (i, j) => Math.hypot((i + 0.5) * CHUNK - x, (j + 0.5) * CHUNK - z);
    worldQueue = [];
    for (let i = ci - n; i <= ci + n; i++)
      for (let j = cj - n; j <= cj + n; j++)
        if (chunkOut(i, j) && !chunks.has(cellKey(i, j)) && d(i, j) < R) worldQueue.push([i, j, d(i, j)]);
    worldQueue.sort((a, b) => a[2] - b[2]);
    for (const [key, c] of chunks) if (Math.hypot(c.x - x, c.z - z) > R + 600) dropChunk(key, c);
  }
  // (las que aún están lejos, una de cada tres veces: que no se note al volar)
  if (!worldQueue.length || (worldQueue[0][2] > 1500 && ++worldN % 3)) return;
  camera.getWorldDirection(_wdir);
  const n = worldQueue.findIndex(([i, j, d]) => {
    if (top || d < WORLD_NEAR) return true;
    const dx = (i + 0.5) * CHUNK - x,
      dz = (j + 0.5) * CHUNK - z;
    return dx * _wdir.x + dz * _wdir.z > d * 0.5 * Math.hypot(_wdir.x, _wdir.z) - CHUNK * 0.75;
  });
  if (n < 0) return; // (lo que falta queda a la espalda)
  const [next] = worldQueue.splice(n, 1);
  makeChunk(next[0], next[1]);
}
