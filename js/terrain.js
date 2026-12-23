// APACHE · A-10 — Terreno: suelo, agua, pista, pueblos, rocas y vegetación
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ TERRENO
// → requirements.md §3.1 Coordenadas y tamaños · §3.2 Escenarios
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
const GROUND_SIZE = 8000; // el suelo visible llega mucho más allá de la zona de juego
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
  flat(
    islandOutline(-34),
    layer(new THREE.MeshStandardMaterial({ map: groundTexture(1 / 50), roughness: 1 }), 3),
    0.03,
  );
}

// agua: río (selva) y lagos helados (tundra); son solo decorado
const WATER = { river: null, lakes: [] };
if (SC.river) {
  const pts = [];
  for (let x = -WORLD / 2; x <= WORLD / 2; x += 8) pts.push([x, riverZ(x)]);
  WATER.river = pts;
  const pos = [];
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
  const river = new THREE.Mesh(
    geo,
    layer(
      new THREE.MeshStandardMaterial({ color: '#3e6f78', roughness: 0.15, metalness: 0.3, side: THREE.DoubleSide }),
      4,
    ),
  );
  river.receiveShadow = true;
  scene.add(river);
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

// → requirements.md §3.1 Coordenadas y tamaños
// carretera (con puente si cruza el río)
// en la isla, la carretera la cruza de costa a costa (llega a la playa, no al portaaviones)
const ROAD_X = SC.carrier ? BASE0.x : BASE.x,
  ROAD_END = SC.carrier ? coastZ(ROAD_X) - 40 : BASE.z - 40,
  ROAD_START = SC.island ? ISLAND.z - ISLAND.rz + 30 : -WORLD / 2;
const road = new THREE.Mesh(
  new THREE.PlaneGeometry(8, ROAD_END - ROAD_START),
  layer(new THREE.MeshStandardMaterial({ color: '#4a4844', roughness: 1 }), 5),
);
road.rotation.x = -Math.PI / 2;
road.position.set(ROAD_X, 0.05, (ROAD_END + ROAD_START) / 2);
road.receiveShadow = true;
scene.add(road);
const roadLineMat = layer(new THREE.MeshBasicMaterial({ color: '#e8e2c8' }), 6);
for (let z = ROAD_START; z < ROAD_END; z += 8) {
  const l = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 3), roadLineMat);
  l.rotation.x = -Math.PI / 2;
  l.position.set(ROAD_X, 0.06, z);
  scene.add(l);
}
const railMat = new THREE.MeshStandardMaterial({ color: '#6d6a62', roughness: 0.8 });
if (SC.river)
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 34), railMat);
    rail.position.set(BASE.x + s * 4.4, 0.5, riverZ(BASE.x));
    rail.castShadow = true;
    scene.add(rail);
  }

// → requirements.md §3.1 Coordenadas y tamaños
// pista para el A-10, fuera de la base
const runway = new THREE.Mesh(
  new THREE.PlaneGeometry(RW.w, RW.len),
  layer(new THREE.MeshStandardMaterial({ color: '#3f3e3b', roughness: 0.95 }), 5),
);
runway.rotation.x = -Math.PI / 2;
runway.position.set(RW.x, RW.y + 0.05, RW.z);
runway.receiveShadow = true;
scene.add(runway);
const rwLineMat = layer(new THREE.MeshBasicMaterial({ color: '#efeadb' }), 6);
for (let z = RW.z - RW.len / 2 + 14; z < RW.z + RW.len / 2 - 14; z += 12) {
  const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 6), rwLineMat);
  l.rotation.x = -Math.PI / 2;
  l.position.set(RW.x, RW.y + 0.06, z);
  scene.add(l);
}
for (const e of [-1, 1])
  for (let i = -2; i <= 2; i++) {
    // marcas de umbral
    const l = new THREE.Mesh(new THREE.PlaneGeometry(1, 7), rwLineMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set(RW.x + i * 2.4, RW.y + 0.06, RW.z + e * (RW.len / 2 - 5));
    scene.add(l);
  }

// → requirements.md §3.1 Coordenadas y tamaños
// obstáculos (cajas con colisión: {x, z, hw, hd, h}), indexados en una rejilla
const obstacles = [];
const GRID = 16,
  grid = new Map();
let gridN = -1;
const cellKey = (i, j) => (i + 512) * 1024 + j + 512;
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
// pueblos (el primero, junto a la carretera)
for (const t of TOWNS)
  for (let i = 0; i < t.n; i++) {
    const w = 5 + rnd() * 7,
      d = 5 + rnd() * 7;
    const x = MX * (t.x + (rnd() * 2 - 1) * (t.hw - w / 2)),
      z = t.z + (rnd() * 2 - 1) * (t.hd - d / 2);
    building(x, z, w, d, 3 + rnd() * 6);
  }
// torre alta y depósitos
building(MX * -54, -150, 6, 6, 22);
const tankMat = new THREE.MeshStandardMaterial({ color: '#9aa1a6', metalness: 0.4, roughness: 0.5 });
for (let i = 0; i < 4; i++) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 6, 24), tankMat);
  t.position.set(MX * (-90 + i * 8), 3, 12);
  t.castShadow = t.receiveShadow = true;
  scene.add(t);
  obstacles.push({ x: t.position.x, z: 12, hw: 3, hd: 3, h: 6 });
}

// → requirements.md §3.2 Escenarios · §18 Rendimiento
// rocas y vegetación (instanciadas: miles de piezas en pocas llamadas de dibujo)
const nearBase = (x, z, m = 20) =>
  (Math.abs(x - BASE.x) < 46 + m && Math.abs(z - BASE.z) < 40 + m) ||
  (Math.abs(x - RW.x) < RW.w / 2 + m && Math.abs(z - RW.z) < RW.len / 2 + m);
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
      meshes.push(m);
      instancedAll.push(m);
    }
  }
  return meshes;
}
// reparto de rocas y vegetación: la serie i < n cae en el frente (con su densidad de siempre); el
// resto, la mitad de piezas, por el espacio aéreo de alrededor, más claro
function scatter(inner) {
  if (inner) return [(rnd() - 0.5) * HALF * 2 * 0.97, (rnd() - 0.5) * HALF * 2 * 0.97];
  for (;;) {
    const x = (rnd() - 0.5) * WORLD * 0.97,
      z = (rnd() - 0.5) * WORLD * 0.97;
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) return [x, z];
  }
}
// Con un blindado (§4.7) las rocas son coberturas: las de más de ROCK_MIN m de alto se registran como
// obstáculos (paran el paso, los proyectiles y la línea de tiro), las más grandes se agrandan a
// peñascos (×ROCK_BIG) y ninguna cae en la carretera, los pueblos, el parque de blindados ni sobre las
// posiciones enemigas del despliegue.
const ROCK_MIN = 1.2,
  ROCK_BIG = 1.6;
const rockLists = Array.from({ length: NT * NT }, () => []);
for (let i = 0; i < 1650; i++) {
  const [x, z] = scatter(i < 1100),
    s0 = 1 + rnd() * 3,
    sy = 0.5 + rnd() * 0.5,
    ry = rnd() * 6;
  if (nearBase(x, z) || inWater(x, z, 4)) continue;
  const s = GROUND && s0 > 3.2 ? s0 * ROCK_BIG : s0;
  if (GROUND) {
    if (
      Math.abs(x - ROAD_X) < 9 ||
      inTown(x * MX, z, 8) ||
      Math.hypot(x - DEPOT.x, z - DEPOT.z) < 70 ||
      LAYOUT.entries.some(e => Math.abs(e.x * MX - x) < 14 + s && Math.abs(e.z - z) < 14 + s) // ni sobre un enemigo
    )
      continue;
    const top = 0.3 + s * sy * 0.9;
    if (top > ROCK_MIN) obstacles.push({ x, z, hw: s * 0.75, hd: s * 0.75, h: top, rock: true });
  }
  _o.position.set(x, 0.3, z);
  _o.rotation.set(0, ry, 0);
  _o.scale.set(s, s * sy, s);
  _o.updateMatrix();
  rockLists[tileOf(x, z)].push(_o.matrix.clone());
}
const rockMeshes = instancedTiles(
  [
    {
      geo: new THREE.DodecahedronGeometry(1, 0),
      mat: new THREE.MeshStandardMaterial({ color: SC.rock, roughness: 1, flatShading: true }),
    },
  ],
  rockLists,
  { receiveShadow: true },
);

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
// → requirements.md §3.2 Escenarios
// Pistas de tierra: de la carretera a cada complejo enemigo del despliegue (sin cruzar el agua), un
// tramo de 5 m de ancho que se quiebra a mitad de camino; sin árboles encima. Son decorado (marcan
// los accesos a cada complejo); nadie está obligado a seguirlas.
const TRACK_W = 5,
  trackSegs = []; // [[x0, z0, x1, z1], …] tramos (coordenadas de mundo)
{
  const R = mulberry32((MISSION ? LAYOUT_SEED : 7) ^ 0x5eed),
    pos = [],
    idx = [],
    col = new THREE.Color(SC.ground).lerp(new THREE.Color('#5a4630'), 0.45);
  for (const s of LAYOUT.sites) {
    const ex = s.x * MX,
      ez = s.z,
      sz = THREE.MathUtils.clamp(ez + 40, ROAD_START + 20, ROAD_END - 20),
      mx0 = (ROAD_X + ex) / 2 + (R() - 0.5) * 80,
      mz0 = (sz + ez) / 2 + (R() - 0.5) * 80,
      pts = [
        [ROAD_X, sz],
        [mx0, mz0],
        [ex, ez],
      ];
    if (Math.hypot(ex - ROAD_X, ez - sz) < 60) continue;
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
// distancia de (x, z) a la pista más cercana
function trackDist(x, z) {
  let best = Infinity;
  for (const [x0, z0, x1, z1] of trackSegs) {
    const dx = x1 - x0,
      dz = z1 - z0,
      k = THREE.MathUtils.clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - x0 - dx * k, z - z0 - dz * k));
  }
  return best;
}
// Bosques: de los árboles del frente, el 65 % se agrupa en bosques (uno por cada 90 árboles, de 45 a
// 120 m de radio, más densos en el centro); el resto, sueltos. Ninguno sobre una pista ni sobre una
// posición enemiga del despliegue.
const woods = Array.from({ length: Math.max(3, Math.round(SC.vegN / 90)) }, () => {
  for (;;) {
    const [x, z] = scatter(true);
    if (!nearBase(x, z, 120) && !inTown(x * MX, z, 30) && !inWater(x, z, 20)) return { x, z, r: 45 + rnd() * 75 };
  }
});
const vegLists = Array.from({ length: NT * NT }, () => []),
  trees = []; // los obstáculos de los árboles, en orden (su índice los identifica en el relevo)
let nVeg = 0;
for (let i = 0; i < SC.vegN * 3 && nVeg < SC.vegN * 1.5; i++) {
  const inner = nVeg < SC.vegN;
  let [x, z] = scatter(inner);
  if (inner && rnd() < 0.65) {
    const w = woods[Math.floor(rnd() * woods.length)],
      a = rnd() * Math.PI * 2,
      d = w.r * Math.sqrt(rnd()) * (0.4 + 0.6 * rnd());
    x = w.x + Math.sin(a) * d;
    z = w.z + Math.cos(a) * d;
  }
  const s = (0.8 + rnd() * 0.45) * (SC.vegScale ?? 1),
    ry = rnd() * 6;
  if (inTown(x * MX, z, 6) || nearBase(x, z) || Math.abs(x - ROAD_X) < 7 || inWater(x, z, 3)) continue;
  if (trackDist(x, z) < TRACK_W / 2 + 2 + VEG.hw * s) continue;
  if (LAYOUT.entries.some(e => Math.abs(e.x * MX - x) < 9 + VEG.hw * s && Math.abs(e.z - z) < 9 + VEG.hw * s)) continue;
  _o.position.set(x, 0, z);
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
const vegMeshes = instancedTiles([mergeParts(VEG.parts)], vegLists);

// ---- Árboles que caen ----
// → requirements.md §3.2 Escenarios
// Los árboles no son objetivo, pero se pueden tumbar: los blindados (los tuyos, los de la IA y los
// enemigos) los derriban a su paso, las explosiones los derriban quemados (más oscuros) y tus disparos
// directos, a fuerza de impactos (shootTree). Caído, el
// árbol queda tendido en el suelo, alejándose de lo que lo tumbó, y deja de ser obstáculo: ya no oculta
// ni frena. Los caídos viajan en el relevo (fallenTrees, objectives.js).
const vegTileMesh = new Map(); // casilla → su InstancedMesh (una por casilla con árboles)
{
  let k = 0;
  vegLists.forEach((l, t) => l.length && vegTileMesh.set(t, vegMeshes[k++]));
}
const fallenTrees = []; // [índice del árbol, rumbo de la caída, quemado (0/1)]
const _fo = new THREE.Object3D(),
  BURNT = new THREE.Color(0.22, 0.19, 0.16);
// tumba el árbol o hacia el rumbo yaw (quemado: burnt)
function fellTree(o, yaw, burnt = false) {
  if (o.down) return;
  o.down = true;
  o.h = 0; // ya no es obstáculo (la rejilla de obstacleAt lo descarta por su altura)
  const m = vegTileMesh.get(o.tile);
  if (m) {
    _fo.position.set(o.x, 0.15, o.z);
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
  fallenTrees.push([trees.indexOf(o), +yaw.toFixed(2), burnt ? 1 : 0]);
}
// tumba los árboles a menos de r m de (x, z), cayendo hacia fuera (burnt: por una explosión)
function fellTreesAt(x, z, r, burnt) {
  for (const o of trees)
    if (
      !o.down &&
      Math.abs(o.x - x) < r + o.hw &&
      Math.abs(o.z - z) < r + o.hw &&
      Math.hypot(o.x - x, o.z - z) < r + o.hw
    )
      fellTree(o, Math.atan2(-(o.x - x), -(o.z - z)) + Math.PI, burnt);
}
// tus disparos directos (balas y proyectiles, weapons.js): cada árbol aguanta TREE_HP de daño, sumando
// impactos; al pasarlo cae hacia donde iba el disparo (vx, vz). Cada impacto suelta unas hojas
const TREE_HP = 40;
function shootTree(p, vx, vz, dmg, b) {
  const o = obstacleAt(p.x, p.z, 0.4);
  if (!o?.tree || o.down || b?.tree === o || p.y > o.h) return false; // (o.h: la copa; el suelo es 0)
  if (b) b.tree = o; // (una bala, un impacto en cada árbol)
  emit(smoke, p, _fo.position.set(rv(1.5), 1 + Math.random(), rv(1.5)), 0.5, 0.6, 1.4, 0.5, [0.35, 0.45, 0.2]);
  if ((o.dmg = (o.dmg ?? 0) + dmg) >= TREE_HP) fellTree(o, Math.atan2(-vx, -vz) + Math.PI, false);
  return true;
}
// los vehículos que pasan por encima (cada 0,2 s): los enemigos (tanques, camiones, antiaéreos y SAM en
// marcha), los tanques propios del avance y los blindados de la pareja, el apoyo y el modo Mando
const VEH_TREE = new Set(['tanque', 'camión', 'antiaéreo', 'sam']);
let treesT = 0;
function treesStep(dt) {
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
