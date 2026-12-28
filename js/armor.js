// APACHE · A-10 — Blindados: M1A1 Abrams y M2 Bradley (modelos, conducción, torreta y humo)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ BLINDADOS
// → spec.md §4.6 Blindados: M1A1 Abrams y M2 Bradley
// Dos vehículos de tierra para el jugador, junto a las tres aeronaves: el carro de combate M1A1 Abrams y
// el vehículo de combate de infantería M2 Bradley. Como los aviones, se montan dentro de body (heli lleva
// la posición y el rumbo del casco), así armas y cámara sirven para todos. La torreta va aparte:
// S.tyaw es su rumbo en el mundo (estabilizada: no gira con el casco) y S.gunEl, la elevación del cañón.
// Salen y se rearman en el parque de blindados (DEPOT, missions.js).
// Parámetros de cada uno: aceleración, velocidad máxima y marcha atrás (m/s), giro del casco y de la
// torreta (rad/s), elevación del cañón (rad), minutos de combustible a toda potencia, blindaje según por
// dónde entra el impacto (frente, costado, trasera y contra armas ligeras: factor del daño) y alturas.
const GROUND_P = {
  m1a1: {
    accel: 6,
    maxSpeed: 15,
    reverseMax: 6,
    turn: 0.7,
    turretRate: 0.75,
    elevMin: -0.16,
    elevMax: 0.35,
    fuelMin: 15,
    armor: { front: 0.35, side: 0.7, rear: 1.1, small: 0.1 },
    muzzleY: 1.36, // altura del cañón sobre el suelo
    hitY: 0.95, // centro del blanco que ofrece al enemigo
    minAlt: 0,
    maxAlt: 40,
  },
  m2: {
    accel: 7,
    maxSpeed: 16,
    reverseMax: 7,
    turn: 0.85,
    turretRate: 1.0,
    elevMin: -0.16,
    elevMax: 0.9, // el Bushmaster sube mucho: sirve contra helicópteros
    fuelMin: 18,
    armor: { front: 0.7, side: 1, rear: 1.25, small: 0.35 },
    muzzleY: 1.84,
    hitY: 1.1,
    minAlt: 0,
    maxAlt: 40,
  },
};
let GP = null; // los del blindado que llevas (onVehicle, más abajo)

// ---- Modelos (morro hacia -Z; 1 unidad ≈ 1,5 m; el suelo en y = 0) ----
// → spec.md §4.6 Blindados: M1A1 Abrams y M2 Bradley
// Camuflaje propio de los blindados (en el Pacífico, verde boscoso de la Infantería de Marina, no gris)
const ARMOR_CAMO = {
  desierto: ['#c9b285', '#b8a172', '#9c8659'], // arena casi lisa, como en la Tormenta del Desierto
  selva: ['#56603d', '#363b28', '#5e4c33'], // verde, negro y marrón OTAN
  pacifico: ['#5d6a43', '#3a4230', '#6b5a3e'],
  artico: ['#dfe3e4', '#a3aaad', '#5f676c'],
};
const ARMOR_COLS = ARMOR_CAMO[MISSION?.scenario] ?? ARMOR_CAMO.desierto;
let ARMOR_MATS = null;
function armorMats() {
  return (ARMOR_MATS ??= {
    hull: camoMat('#ffffff', 0.45, 0.82, ARMOR_COLS),
    hull2: camoMat('#cfcfcf', 0.45, 0.86, ARMOR_COLS), // paneles algo más oscuros
    tread: new THREE.MeshStandardMaterial({ color: '#2b2a26', roughness: 1 }),
    wheel: new THREE.MeshStandardMaterial({ color: '#3a3a34', roughness: 0.85, metalness: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: '#33352f', roughness: 0.55, metalness: 0.5 }),
    stow: new THREE.MeshStandardMaterial({ color: '#6f6750', roughness: 1 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff2c0', emissive: '#ffe08a', emissiveIntensity: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: '#ff3b2e', emissive: '#ff2a1a', emissiveIntensity: 0.7 }),
    chevron: decalMat(
      decalTex(128, 96, g => {
        // V invertida de identificación (Guerra del Golfo)
        g.strokeStyle = 'rgba(18,18,16,.92)';
        g.lineWidth = 16;
        g.lineJoin = 'miter';
        g.beginPath();
        g.moveTo(16, 84);
        g.lineTo(64, 14);
        g.lineTo(112, 84);
        g.stroke();
      }),
    ),
  });
}
// pieza rodada de perfil (z, y) con los extremos redondeados, de ancho w en x (cadenas)
function trackLoop(z0, z1, y0, y1, w, mat, x, parent) {
  const r = (y1 - y0) / 2,
    sh = new THREE.Shape();
  sh.moveTo(z0 + r, y0);
  sh.lineTo(z1 - r, y0);
  sh.absarc(z1 - r, y0 + r, r, -Math.PI / 2, Math.PI / 2, false);
  sh.lineTo(z0 + r, y1);
  sh.absarc(z0 + r, y0 + r, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 8 })
    .rotateY(-Math.PI / 2)
    .translate(w / 2, 0, 0);
  return add(geo, mat, x, 0, 0, parent);
}
// planta [[x, z], …] extruida hacia abajo desde y (torretas), con el canto biselado
function slab(pts, h, mat, y, parent, bevel = 0.04) {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), {
    depth: h - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  }).rotateX(Math.PI / 2);
  return add(geo, mat, 0, y - bevel, 0, parent);
}
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// tren de rodaje de un lado: cadena, ruedas de rodaje (giran: wheels), motriz y tensora
function runningGear(g, m, s, x, len, n, r, wheels) {
  trackLoop(-len / 2, len / 2, 0.02, 0.62, 0.46, m.tread, x, g);
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + 0.55 + (i * (len - 1.1)) / (n - 1);
    const w = add(alongX(new THREE.CylinderGeometry(r, r, 0.5, 12)), m.wheel, x, r + 0.04, z, g);
    wheels.push(w);
    add(alongX(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.52, 8)), m.steel, x, r + 0.04, z, g);
  }
  // rueda motriz detrás (dentada) y tensora delante, algo más altas
  wheels.push(add(alongX(new THREE.CylinderGeometry(0.27, 0.27, 0.52, 10)), m.steel, x, 0.36, len / 2 - 0.22, g));
  wheels.push(add(alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.52, 10)), m.wheel, x, 0.38, -len / 2 + 0.22, g));
}
// tubos lanzafumígenos: dos filas de n, abiertos hacia fuera y hacia arriba
function smokeTubes(parent, m, s, x, y, z, n) {
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < n; i++) {
      const t = add(
        alongZ(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 6)),
        m.steel,
        x + s * i * 0.07,
        y + r * 0.09,
        z - i * 0.03,
        parent,
      );
      t.rotation.set(0.5, s * 0.6, 0);
    }
}
// M1A1 Abrams: casco bajo y largo, glacis muy tendido, faldones laterales, torreta angulosa y plana con
// cesta trasera, cañón de 120 mm con camisa térmica y evacuador, visor del tirador, cúpula del jefe con la
// M2 de 12,7 mm, M240 del cargador, lanzafumígenos, sensor de viento y antenas.
function buildM1A1() {
  const g = new THREE.Group(),
    m = armorMats(),
    wheels = [];
  const P = (geo, mat, x, y, z, parent = g) => add(geo, mat, x, y, z, parent);
  for (const s of [-1, 1]) runningGear(g, m, s, s * 0.98, 5.2, 7, 0.24, wheels);
  P(bx(1.5, 0.72, 5.0), m.hull2, 0, 0.66, 0.05); // casco inferior, entre las cadenas
  P(bx(2.42, 0.12, 4.95), m.hull, 0, 1.0, 0.12); // cubierta y guardabarros
  // frente: glacis superior muy tendido y placa inferior
  P(bx(1.5, 0.1, 0.9), m.hull, 0, 0.92, -2.68).rotation.x = 0.32;
  P(bx(1.5, 0.48, 0.1), m.hull2, 0, 0.62, -3.05).rotation.x = -0.45;
  for (const s of [-1, 1]) {
    // faldones blindados (el delantero, algo más grueso) y guardabarros delantero
    P(bx(0.08, 0.5, 4.2), m.hull, s * 1.25, 0.72, 0.35);
    P(bx(0.12, 0.56, 0.9), m.hull, s * 1.25, 0.7, -2.15);
    P(bx(0.5, 0.06, 0.45), m.hull2, s * 0.98, 0.98, -2.82).rotation.x = 0.3;
    P(bx(0.16, 0.1, 0.08), m.lamp, s * 1.0, 1.1, -2.6); // faros
    P(bx(0.12, 0.08, 0.05), m.red, s * 1.05, 0.98, 2.62); // pilotos traseros
  }
  // detrás: rejillas del motor en la cubierta y escape de la turbina en la placa trasera
  P(bx(1.7, 0.05, 1.3), m.tread, 0, 1.07, 1.85);
  for (let i = 0; i < 6; i++) P(bx(1.6, 0.03, 0.04), m.steel, 0, 1.1, 1.3 + i * 0.22);
  P(bx(1.6, 0.42, 0.06), m.tread, 0, 0.76, 2.61);
  P(bx(2.2, 0.12, 0.3), m.hull2, 0, 1.05, 2.5);
  // escotilla y periscopios del conductor
  P(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), m.hull2, 0, 1.08, -2.0);
  for (const dx of [-0.18, 0, 0.18]) P(bx(0.12, 0.07, 0.07), glass, dx, 1.09, -2.24);

  // torreta (gira) y cañón (se eleva)
  const turret = new THREE.Group();
  turret.position.set(0, 1.06, 0.3);
  g.add(turret);
  slab(
    [
      [-0.52, -1.6],
      [0.52, -1.6],
      [1.22, -0.8],
      [1.26, 1.1],
      [1.05, 1.45],
      [-1.05, 1.45],
      [-1.26, 1.1],
      [-1.22, -0.8],
    ],
    0.6,
    m.hull,
    0.6,
    turret,
  );
  // paneles de alivio de la munición, encima detrás
  for (const s of [-1, 1]) P(bx(0.75, 0.03, 0.6), m.hull2, s * 0.5, 0.61, 0.95, turret);
  // cesta trasera con barandilla y bultos
  P(bx(2.0, 0.04, 0.62), m.steel, 0, 0.12, 1.77, turret);
  for (const [x, z, w, d] of [
    [0, 2.08, 2.0, 0.04],
    [-1.0, 1.77, 0.04, 0.62],
    [1.0, 1.77, 0.04, 0.62],
  ])
    P(bx(w, 0.04, d), m.steel, x, 0.5, z, turret);
  for (const [x, w] of [
    [-0.6, 0.6],
    [0.15, 0.7],
    [0.75, 0.4],
  ])
    P(bx(w, 0.34, 0.5), m.stow, x, 0.32, 1.78, turret);
  // visor principal del tirador (con sus puertas) y cúpula del jefe con la M2
  P(bx(0.4, 0.3, 0.46), m.hull, 0.62, 0.72, -1.0, turret);
  P(bx(0.3, 0.16, 0.04), glass, 0.62, 0.74, -1.24, turret);
  P(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 14), m.hull, 0.6, 0.7, 0.2, turret);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    P(bx(0.1, 0.07, 0.05), glass, 0.6 + Math.sin(a) * 0.3, 0.76, 0.2 + Math.cos(a) * 0.3, turret).rotation.y = a;
  }
  P(bx(0.12, 0.13, 0.5), m.steel, 0.6, 0.92, 0.05, turret); // M2 de 12,7 mm
  P(alongZ(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6)), m.steel, 0.6, 0.94, -0.55, turret);
  P(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 12), m.hull2, -0.55, 0.62, 0.3, turret); // escotilla del cargador
  P(bx(0.07, 0.08, 0.6), m.steel, -0.55, 0.72, -0.05, turret); // M240 del cargador
  for (const s of [-1, 1]) smokeTubes(turret, m, s, s * 0.98, 0.42, -0.9, 3);
  P(bx(0.025, 0.5, 0.025), m.steel, 0.1, 0.85, 1.2, turret); // sensor de viento
  P(bx(0.2, 0.02, 0.02), m.steel, 0.1, 1.1, 1.2, turret);
  for (const s of [-1, 1]) P(bx(0.022, 1.8, 0.022), m.steel, s * 0.9, 1.5, 1.35, turret); // antenas
  // mantelete y cañón M256 de 120 mm
  const gun = new THREE.Group();
  gun.position.set(0, 0.3, -1.6);
  turret.add(gun);
  P(bx(0.62, 0.42, 0.3), m.hull, 0, 0, 0, gun);
  const barrel = new THREE.Group();
  gun.add(barrel);
  P(alongZ(new THREE.CylinderGeometry(0.085, 0.095, 3.0, 12)), m.hull2, 0, 0, -1.6, barrel);
  P(alongZ(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 12)), m.hull, 0, 0, -0.45, barrel); // camisa térmica
  P(alongZ(new THREE.CylinderGeometry(0.13, 0.13, 0.46, 12)), m.hull, 0, 0, -1.55, barrel); // evacuador
  P(alongZ(new THREE.CylinderGeometry(0.1, 0.1, 0.4, 12)), m.hull, 0, 0, -2.4, barrel);
  P(bx(0.05, 0.05, 0.1), m.steel, 0, 0.11, -3.05, barrel); // sensor de referencia de la boca
  // V invertida en los costados y detrás de la torreta, y número del carro
  for (const s of [-1, 1]) {
    decalOn(turret, m.chevron, 0.5, 0.38, s * 1.255, 0.32, 0.2, (s * Math.PI) / 2);
    decalOn(
      turret,
      (ARMOR_MATS.num ??= textDecal('A-12', 256, 96, 'bold 64px Arial, sans-serif', 'rgba(20,20,18,.85)')),
      0.55,
      0.2,
      s * 1.19,
      0.32,
      0.9,
      (s * Math.PI) / 2,
    );
  }
  decalOn(turret, m.chevron, 0.5, 0.38, 0, 0.3, 1.47, 0);
  bakeCamo(g);
  g.traverse(o => o.isMesh && (o.castShadow = o.renderOrder !== 2));
  g.userData = { turret, gun, barrel, wheels, wheelR: 0.24, muzzle: new THREE.Vector3(0, 0, -3.2) };
  return g;
}
// M2 Bradley: casco alto y anguloso con blindaje adicional en placas, rampa trasera, aleta de
// flotación en el frente, torreta de dos plazas desplazada con el cañón Bushmaster de 25 mm, la
// ametralladora coaxial y el lanzador doble de TOW en el costado izquierdo (se levanta para lanzar).
function buildM2() {
  const g = new THREE.Group(),
    m = armorMats(),
    wheels = [];
  const P = (geo, mat, x, y, z, parent = g) => add(geo, mat, x, y, z, parent);
  for (const s of [-1, 1]) runningGear(g, m, s, s * 0.96, 4.5, 6, 0.23, wheels);
  P(bx(1.45, 0.7, 4.3), m.hull2, 0, 0.65, 0.05); // casco inferior
  P(bx(2.36, 0.62, 3.6), m.hull, 0, 1.25, 0.4); // casco superior (caja)
  // frente: glacis inclinado, placa inferior y aleta de flotación
  P(bx(2.3, 0.1, 1.1), m.hull, 0, 1.2, -1.75).rotation.x = -0.55;
  P(bx(1.5, 0.5, 0.1), m.hull2, 0, 0.65, -2.3).rotation.x = -0.5;
  P(bx(1.9, 0.05, 0.75), m.hull2, 0, 1.24, -1.82).rotation.x = -0.55;
  // placas de blindaje adicional en los costados, faldones y faros
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) P(bx(0.05, 0.5, 0.66), m.hull2, s * 1.2, 1.25, -1.05 + i * 0.72);
    P(bx(0.06, 0.42, 4.3), m.hull, s * 1.2, 0.72, 0.05);
    P(bx(0.15, 0.09, 0.07), m.lamp, s * 0.95, 1.05, -2.15);
    P(bx(0.1, 0.08, 0.05), m.red, s * 1.05, 1.2, 2.22);
  }
  // rampa trasera, rejilla del escape, escotilla del conductor y portilla de tiro
  P(bx(1.5, 1.0, 0.08), m.hull2, 0, 1.05, 2.22);
  P(bx(1.3, 0.04, 0.04), m.steel, 0, 1.5, 2.27);
  P(bx(0.55, 0.05, 0.7), m.tread, 0.72, 1.58, -0.95);
  P(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), m.hull2, -0.62, 1.58, -1.1);
  for (const dx of [-0.8, -0.62, -0.44]) P(bx(0.12, 0.07, 0.07), glass, dx, 1.6, -1.35);

  // torreta (desplazada a la derecha) con el Bushmaster, la coaxial y el TOW
  const turret = new THREE.Group();
  turret.position.set(0.2, 1.56, -0.1);
  g.add(turret);
  slab(
    [
      [-0.6, -0.85],
      [0.6, -0.85],
      [0.86, -0.42],
      [0.86, 0.85],
      [-0.86, 0.85],
      [-0.86, -0.42],
    ],
    0.52,
    m.hull,
    0.52,
    turret,
  );
  P(bx(1.4, 0.36, 0.4), m.stow, 0, 0.3, 1.05, turret); // cesta trasera
  P(bx(0.34, 0.26, 0.36), m.hull, 0.45, 0.65, -0.35, turret); // visor ISU del tirador
  P(bx(0.26, 0.14, 0.04), glass, 0.45, 0.67, -0.54, turret);
  P(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 12), m.hull2, -0.3, 0.58, 0.25, turret); // escotilla del jefe
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    P(bx(0.09, 0.06, 0.05), glass, -0.3 + Math.sin(a) * 0.25, 0.63, 0.25 + Math.cos(a) * 0.25, turret).rotation.y = a;
  }
  for (const s of [-1, 1]) smokeTubes(turret, m, s, s * 0.55, 0.3, -0.85, 2);
  for (const s of [-1, 1]) P(bx(0.022, 1.6, 0.022), m.steel, s * 0.7, 1.3, 0.8, turret); // antenas
  const gun = new THREE.Group();
  gun.position.set(0.05, 0.28, -0.86);
  turret.add(gun);
  P(bx(0.48, 0.3, 0.28), m.hull, 0, 0, 0, gun);
  const barrel = new THREE.Group();
  gun.add(barrel);
  P(alongZ(new THREE.CylinderGeometry(0.045, 0.05, 1.75, 8)), m.steel, 0, 0, -1.0, barrel); // M242 de 25 mm
  P(alongZ(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 8)), m.steel, 0, 0, -1.85, barrel);
  P(alongZ(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 8)), m.hull2, 0, 0, -0.25, barrel);
  P(alongZ(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6)), m.steel, 0.17, -0.02, -0.35, gun); // coaxial M240C
  // lanzador doble de TOW: se levanta (tow.rotation.x) para lanzar, con el vehículo parado
  const tow = new THREE.Group();
  tow.position.set(-1.0, 0.22, 0.55);
  turret.add(tow);
  P(bx(0.36, 0.42, 1.2), m.hull, 0, 0, -0.6, tow);
  for (const dy of [-0.1, 0.1]) P(new THREE.CircleGeometry(0.12, 12).rotateY(Math.PI), m.tread, 0, dy, -1.21, tow);
  for (const s of [-1, 1]) {
    decalOn(g, m.chevron, 0.6, 0.45, s * 1.235, 1.25, 1.3, (s * Math.PI) / 2);
    decalOn(
      g,
      (ARMOR_MATS.num2 ??= textDecal('B-21', 256, 96, 'bold 64px Arial, sans-serif', 'rgba(20,20,18,.85)')),
      0.6,
      0.22,
      s * 1.235,
      1.3,
      -0.4,
      (s * Math.PI) / 2,
    );
  }
  bakeCamo(g);
  g.traverse(o => o.isMesh && (o.castShadow = o.renderOrder !== 2));
  g.userData = { turret, gun, barrel, tow, wheels, wheelR: 0.23, muzzle: new THREE.Vector3(0, 0, -1.95) };
  return g;
}
const buildArmor = type => (type === 'm1a1' ? buildM1A1() : buildM2());
// el blindado del jugador, dentro de body (como los aviones; uno por tipo, construido la primera vez que se
// lleva: vehKits, aircraft.js)
let AV = null;
// la torreta fijada al casco (F): el ángulo respecto al casco, o null si va libre (toggleTurretLock)
let turretLock = null;
onVehicle(() => {
  GP = GROUND ? GROUND_P[AIRCRAFT] : null;
  AV = null;
  turretLock = null; // (la torreta, libre)
  if (!GROUND) return;
  if (!vehKits[AIRCRAFT]) {
    const root = buildArmor(AIRCRAFT);
    vehKits[AIRCRAFT] = { root, flames: [], legs: [], wings: [] };
  }
  AV = vehKits[AIRCRAFT].root;
  setBodyModel(AV);
  Object.assign(ab, { k: 0, flames: [] });
  gearLegs = [];
  f14Wings = [];
});

// ---- Parque de blindados (DEPOT) ----
// → spec.md §4.6 Blindados: M1A1 Abrams y M2 Bradley
// Explanada de grava con el recuadro amarillo del punto de rearme, terraplén de sacos, cajas de munición,
// depósito flexible de combustible y mástil con bandera; en el Pacífico, además, una lancha varada en la
// orilla. Aparcados a un lado, un M1A1 y un M2.
// (own: el propio, con sus blindados aparcados y, en el Pacífico, la lancha; el enemigo, girado 180°)
function makeDepot(at, own) {
  const G = new THREE.Group(),
    obs = [],
    d = { x: 0, z: 0 },
    gravel = layer(
      new THREE.MeshStandardMaterial({
        color: SC.island ? '#b9a777' : '#8f8a76',
        roughness: 1,
      }),
      5,
    ),
    yellow = layer(new THREE.MeshBasicMaterial({ color: '#f2d24a' }), 7);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(48, 34), gravel);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(d.x, 0.035, d.z);
  pad.receiveShadow = true;
  G.add(pad);
  // recuadro del punto de rearme (7 m alrededor del centro)
  for (const [w, h, x, z] of [
    [14, 0.5, 0, -7],
    [14, 0.5, 0, 7],
    [0.5, 14, -7, 0],
    [0.5, 14, 7, 0],
  ]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), yellow);
    m.rotation.x = -Math.PI / 2;
    m.position.set(d.x + x, 0.05, d.z + z);
    G.add(m);
  }
  const sand = new THREE.MeshStandardMaterial({ color: '#a8956b', roughness: 1 }),
    crate = new THREE.MeshStandardMaterial({ color: '#58603f', roughness: 0.9 }),
    bladder = new THREE.MeshStandardMaterial({ color: '#1d1e1b', roughness: 0.7 }),
    pole = new THREE.MeshStandardMaterial({ color: '#9a9a92', roughness: 0.5, metalness: 0.5 }),
    flag = new THREE.MeshStandardMaterial({
      color: own ? '#2f55a8' : '#b3261e',
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
  const put = (geo, mat, x, y, z, ob) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(d.x + x, y, d.z + z);
    m.castShadow = m.receiveShadow = true;
    G.add(m);
    if (ob) obs.push({ x: d.x + x, z: d.z + z, hw: ob[0], hd: ob[1], h: ob[2] });
    return m;
  };
  // terraplén de sacos al oeste y al sur (el norte queda abierto para salir)
  put(bx(1.4, 1.1, 30), sand, -24, 0.55, 0, [0.7, 15, 1.1]);
  put(bx(22, 1.1, 1.4), sand, -12, 0.55, 17, [11, 0.7, 1.1]);
  // cajas de munición y depósito de combustible, junto al punto de rearme
  for (const [x, z, n] of [
    [-12, -6, 3],
    [-12, -2, 2],
    [-15, -4, 2],
  ])
    for (let i = 0; i < n; i++) put(bx(1.6, 0.7, 1.0), crate, x, 0.35 + i * 0.7, z, i ? null : [0.9, 0.6, n * 0.7]);
  put(
    new THREE.CapsuleGeometry(1.4, 3.5, 4, 12).rotateZ(Math.PI / 2),
    bladder,
    -14,
    0.55,
    6,
    [3.2, 1.5, 1.1],
  ).scale.set(1, 0.4, 1);
  put(new THREE.CylinderGeometry(0.08, 0.08, 9, 6), pole, -20, 4.5, -12, [0.3, 0.3, 9]);
  const f = put(new THREE.PlaneGeometry(2.2, 1.3), flag, -18.85, 8.2, -12);
  f.castShadow = false;
  // en el Pacífico, la lancha que los trajo, varada en la orilla
  if (own && SC.island) {
    const hullMat = new THREE.MeshStandardMaterial({ color: '#7b8389', roughness: 0.7, metalness: 0.2 });
    const shore = coastZ(at.x) - at.z;
    put(bx(9, 1.6, 22), hullMat, 6, 0.6, shore + 4);
    put(bx(9, 0.3, 6), hullMat, 6, 0.4, shore - 9).rotation.x = -0.18; // rampa bajada
    put(bx(3, 3.2, 3), hullMat, 9, 2.4, shore + 12);
  }
  // los dos blindados aparcados, de cara al norte
  for (const [type, x] of own
    ? [
        ['m1a1', 16],
        ['m2', 23],
      ]
    : []) {
    const v = buildArmor(type);
    v.position.set(d.x + x, 0, d.z - 4);
    v.traverse(o => o.isMesh && (o.castShadow = false));
    G.add(v);
    obs.push({ x: d.x + x, z: d.z - 4, hw: 2, hd: 4, h: 2.4 });
  }
  placeTurned(G, obs, at, own ? 0 : EBASE.q);
}
makeDepot(DEPOT, true);
makeDepot(EDEPOT, false);

// ---- Conducción ----
// → spec.md §5.6 Blindados (conducción)
// W/S acelera o frena y da marcha atrás, A/D gira el casco (cadenas: gira también parado), Q/E gira la
// torreta (estabilizada: mantiene su rumbo aunque gire el casco), R/F suben o bajan la línea de mira y L
// centra la torreta y pone la mira horizontal (la puntería, §6.4). Con el mando, el stick derecho mueve
// torreta y mira; en táctil la torreta y la mira siguen solas al blanco de la cámara y la barra sube o
// baja la mira.
// Choques: edificios, muros, cajas, rocas (coberturas, terrain.js), vehículos y el agua (el río solo por
// el puente; en el Pacífico, el mar) lo paran; los árboles los derriba a su paso, frenando. Los lagos helados se cruzan.
let groundSlow = 0, // frenado al atravesar vegetación (0–1)
  bumpT = 0,
  crushT = 0;
// agua que el blindado no cruza: el mar alrededor de la isla y el río (salvo por el puente)
const groundWater = (x, z) =>
  (SC.island && !onIsland(x, z, -2)) ||
  (SC.river &&
    !mechOn() && // (el caminante vadea el río: mech.js)
    Math.abs(z - riverZ(x)) < 15 &&
    !onDeck(x, z)); // (los puentes en pie, de la principal y de las secundarias: routes.js)
// → spec.md §3.2 Escenarios
// el río se cruza por el puente de la carretera: si (x, z) y el destino (gx, gz) quedan a lados distintos
// del río, el punto al que ir antes: la entrada del puente por su lado (34 m antes del centro, sobre la
// carretera) y, ya en fila sobre ella o en el puente, la salida por el otro. Si el río hace un recodo entre
// ella y adonde va (la entrada o, del mismo lado, el destino), por la orilla: 40 m cada vez, a 45 m del
// agua. Sin río, o con el camino libre hasta el destino, null. (Lo usan los blindados y tropas propios y
// las columnas enemigas.)
// Con varios puentes, el que da menos rodeo de los que están en pie; sin ninguno, hasta la orilla y ahí
// espera ({ stop: true }).
const BRIDGE_IN = 34;
function bridgeWay(x, z, gx, gz) {
  if (!SC.river) return null;
  const south = z > riverZ(x),
    goalSouth = gz > riverZ(gx),
    cross = south !== goalSouth,
    e = goalSouth ? 1 : -1; // el lado de salida
  let best = null,
    bd = Infinity;
  for (const b of bridges) {
    if (!b.up) continue;
    const [s, d] = onBridge(b, x, z);
    if ((d < 4.5 && Math.abs(s) < 20) || (cross && d < 2.5 && Math.abs(s) < BRIDGE_IN + 3))
      return bridgeAt(b, e * BRIDGE_IN);
    if (!cross) continue;
    const p = bridgeAt(b, -e * BRIDGE_IN),
      q = bridgeAt(b, e * BRIDGE_IN),
      way = Math.hypot(p.x - x, p.z - z) + Math.hypot(q.x - gx, q.z - gz);
    if (way < bd) ((bd = way), (best = p));
  }
  if (cross && !best) return { x, z: riverZ(x) + (south ? 45 : -45), stop: true };
  const tx = cross ? best.x : gx,
    tz = cross ? best.z : gz;
  for (let i = 1; i < 24; i++) {
    const k = i / 24,
      px = x + (tx - x) * k,
      pz = z + (tz - z) * k;
    // (los últimos 30 m no cuentan: el destino puede estar junto a la orilla)
    if (Math.abs(pz - riverZ(px)) < 22 && Math.hypot(tx - px, tz - pz) > 30) {
      const nx = x + Math.sign(tx - x) * Math.min(40, Math.abs(tx - x));
      return { x: nx, z: riverZ(nx) + (south ? 45 : -45) };
    }
  }
  return cross ? { x: tx, z: tz } : null;
}
// ¿qué hay en (x, z) para un vehículo de radio r? 'block', 'tree' o null
const VEHICLE_KINDS = new Set(['tanque', 'camión', 'antiaéreo', 'sam', 'radar']);
function groundCell(x, z, r = 1.7, self = null, ghost = false) {
  if (groundWater(x, z)) return 'block';
  const o = obstacleAt(x, z, r);
  if (o && !o.tree && o.h > (mechOn() ? MECH_STEP : 0.9)) return 'block'; // (el caminante pasa por encima: mech.js)
  if (vehicleAt(x, z, r, self, ghost)) return 'block';
  return o?.tree ? 'tree' : null;
}
// ¿hay un vehículo? (ghost: sin contar los del modo Mando)
function vehicleAt(x, z, r, self, ghost = false) {
  for (const t of targets)
    if (
      t.alive &&
      !t.air &&
      VEHICLE_KINDS.has(t.kind) &&
      t !== self &&
      Math.hypot(t.group.position.x - x, t.group.position.z - z) < t.r + r - 0.3
    )
      return true;
  return !!CMD && !ghost && cmdBlocks(x, z, r, self); // los blindados del modo Mando (command.js)
}
// rumbo de la torreta respecto al casco (−π…π; positivo, a la izquierda)
// → spec.md §5.6 Blindados (conducción)
// F fija la torreta al casco en el ángulo de ahora (gira con él; Q/E o ← → mueven ese ángulo); F otra vez
// la libera (vuelve a estar estabilizada). turretLock (declarado arriba, antes de onVehicle)
function toggleTurretLock() {
  if (!GROUND || S.dead || mechOn()) return;
  turretLock = turretLock === null ? turretRel() : null;
  fcs.track = null; // (fijar la torreta suelta el seguimiento del láser)
  flashMsg(turretLock === null ? 'TORRETA LIBRE' : 'TORRETA FIJADA AL CASCO', C.grn, 1.2);
  beep(turretLock === null ? 520 : 760, 0.06, 'square', 0.04);
}
const turretRel = () => THREE.MathUtils.euclideanModulo(S.tyaw - S.yaw + Math.PI, Math.PI * 2) - Math.PI;
function stepGround(dt) {
  // WASD conducen; las flechas apuntan (← → la torreta, ↑ ↓ la mira), como Q/E y R/F
  // (transformándose en mech, quieto: mech.js)
  let thr = mechBusy() ? 0 : axis((held('KeyW') ? 1 : 0) - (held('KeyS') ? 1 : 0), analog.thr);
  const turn = mechBusy() ? 0 : axis((held('KeyA') ? 1 : 0) - (held('KeyD') ? 1 : 0), analog.turn);
  // puntería (§6.4): arranque fino de las teclas, curva del mando, Mayús y la mira ampliada
  const aimK = (held('ShiftLeft', 'ShiftRight') ? AIM_FINE : 1) * (gunner.on ? 2 / GUNNER_MAGS[gunner.mag] : 1),
    trav =
      aimAxis('trav', (held('KeyQ', 'ArrowLeft') ? 1 : 0) - (held('KeyE', 'ArrowRight') ? 1 : 0), -analog.side, dt) *
      aimK,
    elev =
      aimAxis(
        'elev',
        (held('KeyR', 'ArrowUp', 'PageDown') ? 1 : 0) - (held('ArrowDown', 'PageUp') ? 1 : 0), // (F fija la torreta)
        analog.lift,
        dt,
      ) * aimK;
  // control manual: el avance se conserva al soltar (como un control de crucero). En los blindados Mayús
  // es la puntería fina: el control manual, con Bloq Mayús o la opción
  const man = !isTouch() && (settings.attHold || capsOn);
  if (man && !manualOn) HH.thr = THREE.MathUtils.clamp(S.speed / P.maxSpeed, -1, 1);
  else if (!man && manualOn) HH.thr = 0;
  manualOn = man;
  if (man) {
    const k = (held('KeyW') ? 1 : 0) - (held('KeyS') ? 1 : 0);
    HH.thr = holdAxis(HH.thr, k, 0.8 * dt, 1);
    thr = THREE.MathUtils.clamp(HH.thr + analog.thr, -1, 1);
  }
  throttleIn = thr;
  const lv = held('KeyL');
  if (lv && !levelPrev) {
    leveling = true; // centra la torreta y pone la mira horizontal
    fcs.track = null; // (suelta el seguimiento del láser)
    if (turretLock !== null) turretLock = 0; // (fijada, queda fijada al frente)
    S.losEl = 0;
    HH.thr = 0;
    flashMsg('TORRETA AL FRENTE', C.grn, 1);
  }
  levelPrev = lv;

  // casco: velocidad a lo largo del casco, hacia la que pide el gas; frena fuerte al cambiar de sentido
  const eng = engine(),
    vmax = P.maxSpeed * eng * (1 - 0.45 * groundSlow),
    want = thr > 0 ? thr * vmax : thr < 0 ? thr * P.reverseMax * eng : 0,
    rate = want === 0 ? 4 : Math.sign(want) !== Math.sign(S.speed) && Math.abs(S.speed) > 0.3 ? 14 : P.accel * eng;
  const prev = S.speed;
  S.speed += THREE.MathUtils.clamp(want - S.speed, -rate * dt, rate * dt);
  const accel = (S.speed - prev) / dt;
  // giro de las cadenas: algo más lento a toda velocidad; sin motor, nada
  const yawWant = turn * P.turn * (1 - 0.3 * Math.min(1, Math.abs(S.speed) / P.maxSpeed)) * (eng > 0 ? 1 : 0);
  S.yawVel = THREE.MathUtils.damp(S.yawVel, yawWant, 5, dt);
  S.yaw += S.yawVel * dt;
  const hx = -Math.sin(S.yaw),
    hz = -Math.cos(S.yaw);

  // avance con choques
  const nx = S.pos.x + hx * S.speed * dt,
    nz = S.pos.z + hz * S.speed * dt,
    ahead = Math.sign(S.speed) * 2.6, // el frente (o la trasera) del vehículo
    cell = Math.abs(S.speed) > 0.05 ? groundCell(nx + hx * ahead, nz + hz * ahead) : null;
  if (cell === 'block') {
    if (Math.abs(S.speed) > 4 && bumpT <= 0) {
      shake = Math.max(shake, 0.25);
      noise(0.25, 0.12, 500, 120);
      bumpT = 0.6;
    }
    S.speed = 0;
  } else {
    S.pos.x = nx;
    S.pos.z = nz;
  }
  bumpT -= dt;
  // vegetación: la derriba a su paso, frenando, con un crujido y hojas
  groundSlow = THREE.MathUtils.damp(groundSlow, cell === 'tree' ? 1 : 0, 4, dt);
  if (cell === 'tree' && Math.abs(S.speed) > 2 && (crushT -= dt) <= 0) {
    crushT = 0.5;
    noise(0.18, 0.07, 1600, 300);
    for (let i = 0; i < 6; i++)
      emit(
        smoke,
        _w.set(nx + hx * 3, 1.5, nz + hz * 3),
        _v.set(rv(2), 1 + Math.random() * 2, rv(2)),
        1,
        0.4,
        0.8,
        0.8,
        [0.3, 0.42, 0.2],
      );
  }
  // (el caminante sube a lo que pisa: mech.js)
  // (sobre el relieve: a la altura del suelo, terrainH)
  S.pos.y = mechOn() ? THREE.MathUtils.damp(S.pos.y, mechFloor(S.pos.x, S.pos.z), 6, dt) : terrainH(S.pos.x, S.pos.z);
  S.vel.set(hx * S.speed, 0, hz * S.speed);
  S.vy = 0;

  // torreta estabilizada: Q/E la giran; en táctil sigue sola al blanco de la cámara; L la centra
  if (trav) leveling = false;
  // seguimiento del láser (G): lo sueltan mover la mira a mano, perder de vista el blanco o destruirlo
  const trk = fcs.track;
  if (trk && (trav || elev || mechOn())) trackOff('LÁSER · SEGUIMIENTO LIBRE');
  else if (trk && (!trk.alive || !canSee(trk) || laseDist(trk) > LASER_MAX)) trackOff('LÁSER · BLANCO PERDIDO');
  const touchT = isTouch() && tgp.t?.alive ? tgp.t : null;
  if (leveling) {
    S.tyaw = angleTo(S.tyaw, S.yaw, P.turretRate * 1.5 * dt);
    if (Math.abs(turretRel()) < 0.01) leveling = false;
  } else if (fcs.track) {
    // siguiendo al blanco del láser: la torreta gira hacia él a su velocidad
    const p = fcs.track.group.position;
    S.tyaw = angleTo(S.tyaw, Math.atan2(-(p.x - S.pos.x), -(p.z - S.pos.z)), P.turretRate * dt);
  } else if (turretLock !== null) {
    // fijada al casco: gira con él; Q/E mueven el ángulo fijado
    turretLock += trav * P.turretRate * dt;
    S.tyaw = S.yaw + turretLock;
  } else if (isTouch() && !trav) {
    const goal = touchT
      ? Math.atan2(-(touchT.group.position.x - S.pos.x), -(touchT.group.position.z - S.pos.z))
      : S.yaw;
    S.tyaw = angleTo(S.tyaw, angleDiff(goal, S.yaw) < 1.4 ? goal : S.yaw, P.turretRate * dt);
  } else S.tyaw += trav * P.turretRate * dt;
  S.tyaw = THREE.MathUtils.euclideanModulo(S.tyaw + Math.PI, Math.PI * 2) - Math.PI;
  // línea de mira: R/F (en táctil, al centro del blanco de la cámara, que además se mide solo)
  if (fcs.track)
    touchAim(fcs.track, dt, false); // (y lo mide sin parar)
  else if (touchT && !elev) touchAim(touchT, dt);
  S.losEl = THREE.MathUtils.clamp(S.losEl + elev * AIM_ELEV_RATE * dt, P.elevMin, P.elevMax);
  // el cañón: la mira más la elevación que pide la distancia medida (computadora de tiro)
  const elWant = THREE.MathUtils.clamp(S.losEl + superElevation(), P.elevMin, P.elevMax);
  S.gunEl += THREE.MathUtils.clamp(elWant - S.gunEl, -0.5 * dt, 0.5 * dt);
  // la dirección de tiro (fwd, right) es la de la torreta: la usan las armas, el fijado y la cámara del blanco
  fwd.set(-Math.sin(S.tyaw), 0, -Math.cos(S.tyaw));
  right.set(Math.cos(S.tyaw), 0, -Math.sin(S.tyaw));

  // M2: el lanzador del TOW se levanta con el TOW elegido y el vehículo parado
  if (AIRCRAFT === 'm2') {
    const up = !gunSel && ROCKETS[rocketSel].id === 'tow' && (Math.abs(S.speed) < 0.5 || mechOn()); // (mech.js)
    S.towUp = THREE.MathUtils.clamp(S.towUp + (up ? 1 : -1.5) * dt * 0.8, 0, 1);
    if (S.towReload > 0 && (S.towReload -= dt) <= 0 && ammo.tow > 0) {
      S.towMag = Math.min(2, ammo.tow);
      beep(700, 0.08, 'triangle', 0.04, 900);
      flashMsg('TOW RECARGADO', C.grn, 1.2, false);
    }
  }
  // inclinación: el morro sube al acelerar y baja al frenar, se ladea en los giros; el retroceso del cañón
  S.recoil = Math.max(0, S.recoil - dt * 2.2);
  const vib = Math.abs(S.speed) > 1 ? rv(0.004) * Math.min(1, Math.abs(S.speed) / 6) : 0;
  // y sigue la pendiente del relieve (terrainTilt)
  const [tp, tr] = mechOn() ? [0, 0] : terrainTilt(S.pos.x, S.pos.z, S.yaw);
  S.pitch = THREE.MathUtils.damp(S.pitch, tp + THREE.MathUtils.clamp(accel * 0.006, -0.06, 0.05) + vib, 5, dt);
  S.roll = THREE.MathUtils.damp(S.roll, tr - S.yawVel * S.speed * 0.004 + vib, 4, dt);
  S.crash = Math.max(0, S.crash - dt);
}

// ---- Puntería: mira, láser y computadora de tiro ----
// → spec.md §6.4 Puntería de los blindados
// La línea de mira (S.tyaw, S.losEl) es la que mueve el jugador; el cañón (S.gunEl) se eleva sobre ella lo
// que pida la distancia medida con el láser (fcs.range; sin medir, la de la mira de combate) para que el
// arma elegida dé en el punto de la mira a esa distancia, con la caída de su proyectil.
// Teclas y ejes: un toque corto mueve muy poco (AIM_TAP de la velocidad durante AIM_TAP_T s) y, mantenida,
// la tecla acelera hasta la velocidad máxima en ~1 s; el mando, con curva cuadrática (fino al empezar a
// inclinar el stick). Mayús: todo a AIM_FINE. Con la mira ampliada, más lento cuanto más aumento.
const AIM_TAP = 0.06,
  AIM_TAP_T = 0.3,
  AIM_FINE = 0.2,
  AIM_ELEV_RATE = 0.25, // rad/s de la mira con R/F a fondo
  BATTLESIGHT = 500, // m: distancia de la mira de combate (sin medir)
  LASER_MAX = 4000; // m: alcance del telémetro láser
const aimHold = { trav: 0, elev: 0, mtrav: 0, melev: 0 }; // (mtrav y melev: la mira del mech, mech.js)
function aimAxis(id, k, a, dt) {
  aimHold[id] = k ? aimHold[id] + dt : 0;
  const h = aimHold[id],
    kk = h < AIM_TAP_T ? AIM_TAP : Math.min(1, AIM_TAP + (h - AIM_TAP_T) * (1 - AIM_TAP));
  return THREE.MathUtils.clamp(k * kk + a * Math.abs(a), -1, 1);
}
// range: distancia medida (null: sin medir); t: el blanco que devolvió el láser; d: la que se muestra
// track: el blanco que sigue la mira (G sobre un blanco; null: mira libre)
const fcs = { range: null, t: null, d: 0, auto: false, track: null };
onVehicle(() => (fcs.track = null));
// visor del tirador en la torreta (modelo) y su posición en el mundo
const SIGHT_AT = { m1a1: new THREE.Vector3(0.62, 0.85, -1.0), m2: new THREE.Vector3(0.45, 0.8, -0.4) };
function sightWorld(out) {
  heli.updateMatrixWorld(true);
  return AV.userData.turret.localToWorld(out.copy(SIGHT_AT[AIRCRAFT]));
}
// dirección de la línea de mira
const losDir = out => {
  const c = Math.cos(S.losEl);
  return out.set(-Math.sin(S.tyaw) * c, Math.sin(S.losEl), -Math.cos(S.tyaw) * c);
};
// lo que hay que subir el cañón sobre la mira para que el arma elegida dé en la mira a la distancia medida
function superElevation() {
  const B = shotBallistics(),
    R = fcs.range ?? BATTLESIGHT,
    dh = R * Math.cos(S.losEl),
    dy = R * Math.sin(S.losEl),
    v2 = B.speed * B.speed,
    g = Math.max(0.01, B.drop),
    disc = v2 * v2 - g * (g * dh * dh + 2 * dy * v2);
  return disc < 0 ? P.elevMax : Math.atan((v2 - Math.sqrt(disc)) / (g * Math.max(1, dh))) - S.losEl;
}
// láser (G): con un blanco elegido (el designado o el de la cámara del blanco) a la vista y a su alcance,
// la mira se fija en él y lo sigue (la torreta gira sola, el cañón se eleva y lo mide sin parar); si no,
// mide a lo primero que encuentra la línea de mira (un blanco, un edificio, un árbol o el suelo) y, si es un
// blanco, lo sigue. G otra vez, mover la mira, L o F sueltan el seguimiento
const _lp = new THREE.Vector3(),
  _ld = new THREE.Vector3();
const laseDist = t => Math.hypot(t.group.position.x - S.pos.x, t.group.position.z - S.pos.z);
function trackOn(t) {
  fcs.track = t;
  turretLock = null;
  leveling = false;
  touchAim(t, 0, false); // (solo lo mide: la mira va hacia él en el paso)
  beep(1500, 0.05, 'sine', 0.04, 1800);
  flashMsg(`LÁSER · SIGUE · ${Math.round(fcs.range)} m`, C.grn, 1.2, false);
}
function trackOff(msg) {
  fcs.track = null;
  beep(500, 0.08, 'square', 0.03);
  flashMsg(msg, msg === 'LÁSER · SEGUIMIENTO LIBRE' ? C.grn : C.yel, 1.2, false);
}
function lase() {
  if (!GROUND || S.dead) return;
  if (fcs.track) return trackOff('LÁSER · SEGUIMIENTO LIBRE');
  const sel = mechOn() ? null : [desigT, tgp.t].find(t => t?.alive && canSee(t) && laseDist(t) < LASER_MAX);
  if (sel) return trackOn(sel);
  const p = sightWorld(_lp),
    d = losDir(_ld);
  p.addScaledVector(d, 4);
  for (let r = 4; r < LASER_MAX; r++) {
    p.add(d);
    const t = hitTarget(p, 0.3);
    if (t || p.y <= groundHeightAt(p.x, p.z, 0)) {
      if (t?.alive && !mechOn()) return trackOn(t);
      Object.assign(fcs, { range: r, t: t ?? null, d: r, auto: false });
      beep(1500, 0.05, 'sine', 0.04);
      flashMsg(`LÁSER · ${r} m`, C.grn, 1.2, false);
      return;
    }
  }
  Object.assign(fcs, { range: null, t: null, d: 0, auto: false });
  beep(400, 0.1, 'square', 0.03);
  flashMsg('LÁSER · SIN RETORNO', C.yel, 1.2, false);
}
// táctil: la mira va sola al centro del blanco de la cámara y lo mide sin parar
function touchAim(t, dt, auto = true) {
  const p = t.group.position,
    s = sightWorld(_lp),
    d = Math.hypot(p.x - s.x, p.z - s.z),
    y = (t.air ? p.y : p.y + Math.min(1.2, (t.h ?? 2) * 0.45)) - s.y;
  S.losEl = THREE.MathUtils.damp(S.losEl, Math.atan2(y, d), 6, dt);
  Object.assign(fcs, { range: Math.hypot(d, y), t, d: Math.hypot(d, y), auto });
}

// ---- Vista del tirador (B) ----
// → spec.md §6.4 Puntería de los blindados
// La cámara en el visor de la torreta, mirando por la línea de mira, con aumento ×3, ×6 o ×12 (Z, + −,
// la rueda). Sin el propio vehículo a la vista. La simbología la dibuja drawGunnerSight.
const GUNNER_MAGS = [3, 6, 12];
const gunner = { on: false, mag: 1 };
function toggleGunner() {
  if (!(GROUND || TADS) || S.dead || !MISSION) return; // (también el Apache: su TADS, tads.js)
  gunner.on = !gunner.on;
  if (gunner.on && TADS) tadsStart();
  flashMsg(gunner.on ? 'MIRA DEL TIRADOR' : CAM_NAMES[camMode], C.yel, 1, false);
}
const gunnerZoom = k => (gunner.mag = THREE.MathUtils.clamp(gunner.mag + k, 0, GUNNER_MAGS.length - 1));
const _gc = new THREE.Vector3(),
  _gd = new THREE.Vector3();
function gunnerCamera() {
  const p = sightWorld(_gc),
    d = losDir(_gd);
  camera.position.copy(p);
  if (shake > 0) d.add(_w.set(rv(shake * 0.004), rv(shake * 0.004), rv(shake * 0.004)));
  camera.lookAt(_w.copy(p).addScaledVector(d, 100));
  if (camera.far !== LASER_MAX) {
    camera.far = LASER_MAX;
    camera.updateProjectionMatrix();
  }
  // al salir, la persecución arranca desde aquí
  camPos.copy(p);
  camLook.copy(_w);
}

// ---- Humo (X) ----
// → spec.md §6.3 Armas de los blindados
// Una salva de los lanzafumígenos: una cortina en abanico por delante de la torreta, a 12–22 m, que dura
// unos 9 s. Mientras estés dentro, el enemigo que está a más de 30 m no te ve ni te dispara, y cada misil
// que viene a por ti pierde el blanco con la probabilidad de las bengalas de la dificultad.
const SMOKE_TIME = 9,
  SMOKE_R = 16; // radio de la cortina alrededor de su centro
const smokeScr = { t: 0, pos: new THREE.Vector3() };
function dropSmoke() {
  if (S.dead || flareCd > 0 || ammo.flare <= 0) return;
  ammo.flare--;
  flareCd = 1.5;
  smokeScr.pos.set(S.pos.x + fwd.x * 14, 0, S.pos.z + fwd.z * 14);
  smokeScr.t = SMOKE_TIME;
  noise(0.35, 0.12, 900, 200);
  setTimeout(() => noise(0.5, 0.09, 600, 150), 250);
  for (let i = 0; i < 70; i++) {
    const a = S.tyaw + rv(1.2),
      r = 10 + Math.random() * 12,
      g = 0.78 + Math.random() * 0.12;
    _w.set(S.pos.x - Math.sin(a) * r, 0.5 + Math.random() * 3, S.pos.z - Math.cos(a) * r);
    emit(
      smoke,
      _w,
      _v.set(rv(1.2), 0.3 + Math.random() * 0.8, rv(1.2)),
      SMOKE_TIME + Math.random() * 2,
      4,
      13,
      0.85,
      [g, g, g * 0.98],
      [g + 0.05, g + 0.05, g + 0.04],
      -0.05,
      0.6,
    );
  }
  for (const m of samMissiles) if (!m.tgt && !m.decoy && Math.random() < D().flare) m.lost = true;
}
// ¿te tapa el humo frente a una unidad a (x, z)? Dentro de la cortina, a más de 30 m de ella
const hiddenBySmoke = (x, z) =>
  GROUND &&
  smokeScr.t > 0 &&
  Math.hypot(S.pos.x - smokeScr.pos.x, S.pos.z - smokeScr.pos.z) < SMOKE_R &&
  Math.hypot(x - S.pos.x, z - S.pos.z) > 30;

// ---- Visuales: torreta, cañón, ruedas, TOW y polvo ----
function armorVisualStep(dt) {
  if (!GROUND) return;
  smokeScr.t = Math.max(0, smokeScr.t - dt);
  if (S.dead) gunner.on = false;
  AV.visible = !gunner.on; // en la vista del tirador no se ve el propio vehículo
  const u = AV.userData;
  u.turret.rotation.y = turretRel();
  u.gun.rotation.x = S.gunEl;
  u.barrel.position.z = S.recoil * 0.45; // retroceso del cañón
  if (!mech.k) for (const w of u.wheels) w.rotation.x -= (S.speed * dt) / (u.wheelR * 1.5); // (no de caminante)
  if (u.tow) u.tow.rotation.x = S.towUp * 0.55;
  // polvo detrás de las cadenas
  if (!S.dead && Math.abs(S.speed) > 2 && !mech.k) {
    const k = Math.min(1, Math.abs(S.speed) / P.maxSpeed),
      c = SC.veg === 'pine' ? [0.92, 0.94, 0.96] : SC.veg === 'jungle' ? [0.42, 0.38, 0.28] : [0.8, 0.7, 0.52];
    if (Math.random() < 0.6 * k)
      for (const s of [-1, 1]) {
        _w.set(
          S.pos.x + Math.cos(S.yaw) * s * 1.5 + Math.sin(S.yaw) * 3.6,
          0.3,
          S.pos.z - Math.sin(S.yaw) * s * 1.5 + Math.cos(S.yaw) * 3.6,
        );
        emit(smoke, _w, _v.set(rv(0.8), 0.6 + Math.random() * 0.6, rv(0.8)), 1.6, 0.8, 3.2 * k + 1, 0.35, c);
      }
  }
}
// boca del cañón en el mundo
function muzzleWorld(out) {
  heli.updateMatrixWorld(true);
  return AV.userData.barrel.localToWorld(out.copy(AV.userData.muzzle));
}

// ---- Vehículo de tierra con piloto automático (relevo, pareja) ----
// → spec.md §8.3 Flota y relevo de aeronave (tecla T)
// Va hacia (gx, gz) a la velocidad sp: si el camino está cortado (edificios, vehículos, agua), prueba
// rumbos a los lados (BLOCKED, landing.js); los árboles los atraviesa. Con el río por medio, va por el
// puente (bridgeWay). Devuelve si se ha movido.
function driveToward(u, gx, gz, sp, dt, turn = 0.9) {
  const d = Math.hypot(gx - u.pos.x, gz - u.pos.z);
  if (d < 1.5) {
    u.speed = 0;
    return false;
  }
  const w = bridgeWay(u.pos.x, u.pos.z, gx, gz),
    halt = w?.stop && Math.hypot(w.x - u.pos.x, w.z - u.pos.z) < 6, // (sin puentes: espera en la orilla)
    base = w ? Math.atan2(-(w.x - u.pos.x), -(w.z - u.pos.z)) : Math.atan2(-(gx - u.pos.x), -(gz - u.pos.z)),
    v = Math.min(sp, d * 0.8 + 1, w ? 7 : Infinity); // (por el puente, despacio)
  // con un edificio, una roca o agua por medio, por el camino que los rodea (navWay, routes.js)
  const n = halt ? null : navWay(u, w ? w.x : gx, w ? w.z : gz, 2.1, dt),
    to = n && !n.stop ? Math.atan2(-(n.x - u.pos.x), -(n.z - u.pos.z)) : base;
  if (halt || n?.stop) {
    u.speed = 0;
    return false;
  }
  if (u.ghostT > 0) u.ghostT -= dt;
  const ghost = u.ghostT > 0; // (atascado con otro blindado propio: pasa a través un momento)
  for (const k of BLOCKED) {
    const h = to + k,
      tx = u.pos.x - Math.sin(h) * 6,
      tz = u.pos.z - Math.cos(h) * 6;
    // (por el camino, solo le paran los demás vehículos)
    if (n && !k ? vehicleAt(tx, tz, 1.8, u, ghost) : groundCell(tx, tz, 1.8, u, ghost) === 'block') continue;
    if (!(n && !k) && groundWater(u.pos.x - Math.sin(h) * 2, u.pos.z - Math.cos(h) * 2)) continue;
    u.yaw = angleTo(u.yaw, h, turn * dt);
    // avanza en la dirección del casco (si aún no está encarado, despacio)
    // (por el camino, despacio al acercarse a cada esquina, para no abrirse)
    const f = Math.max(n ? 0.05 : 0.15, Math.cos(angleDiff(u.yaw, h))),
      vn = n ? Math.min(v, 3 + Math.hypot(n.x - u.pos.x, n.z - u.pos.z) * 0.4) : v;
    u.speed = THREE.MathUtils.damp(u.speed, vn * f, n ? 4 : 2, dt);
    u.pos.x -= Math.sin(u.yaw) * u.speed * dt;
    u.pos.z -= Math.cos(u.yaw) * u.speed * dt;
    u.pos.y = terrainH(u.pos.x, u.pos.z);
    return true;
  }
  u.speed = 0;
  if ((u.jamT = (u.jamT ?? 0) + dt) > 4) ((u.jamT = 0), (u.ghostT = 3));
  u.yaw += turn * dt; // atascado: gira en el sitio
  return false;
}

// ---- Instrumentos del panel ----
// → spec.md §13.1 Panel inferior
// En los blindados, la cinta de altitud es la elevación del cañón (en grados, con la línea de mira en
// blanco) y el altímetro es el indicador de la torreta: el casco hacia arriba, la línea de la torreta y,
// debajo, la distancia medida con el láser (sin medir, B y la de la mira de combate). El panel del tren es el del cañón
// principal (M1A1: CARGADO o la recarga) o del TOW (M2: los dos misiles listos y la recarga).
function drawArmorGauges(ctx, h) {
  const tx = 14,
    top = 8,
    bot = h - 8,
    deg = r => (r * 180) / Math.PI,
    yAt = el => bot - ((bot - top) * (el - P.elevMin)) / (P.elevMax - P.elevMin),
    y = yAt(S.gunEl);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(tx - 5, top, 10, bot - top);
  ctx.fillStyle = C.yel;
  ctx.fillRect(tx - 5, Math.min(y, yAt(0)), 10, Math.abs(yAt(0) - y));
  ctx.fillStyle = C.dim;
  for (let d = Math.ceil(deg(P.elevMin) / 10) * 10; d <= deg(P.elevMax); d += 10) {
    const yy = yAt((d * Math.PI) / 180);
    ctx.fillRect(tx + 6, yy, d ? 3 : 8, 1);
  }
  // la línea de mira (R/F), en blanco
  ctx.fillStyle = C.txt;
  ctx.fillRect(tx - 7, yAt(S.losEl) - 1, 14, 2);
  ctx.fillStyle = C.yel;
  ctx.beginPath();
  ctx.moveTo(tx + 7, y);
  ctx.lineTo(tx + 13, y - 4);
  ctx.lineTo(tx + 13, y + 4);
  ctx.fill();
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${deg(S.gunEl).toFixed(0)}°`, tx + 16, THREE.MathUtils.clamp(y, top + 6, bot - 6));
  ctx.font = '8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(tr('ELEV'), tx + 16, bot - 2);

  // torreta: el casco (arriba, su morro) y la torreta con el cañón, girada respecto a él
  const ax = 102,
    ay = h / 2,
    ar = 37;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.fill();
  arc(ctx, ax, ay, ar, 0, Math.PI * 2, 'rgba(255,255,255,.25)', 1.5);
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate((i * Math.PI) / 6);
    ctx.fillStyle = i % 3 ? C.dim : C.txt;
    ctx.fillRect(-0.6, -ar + 2, 1.2, i % 3 ? 3 : 6);
    ctx.restore();
  }
  ctx.strokeStyle = C.dim;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ax - 8, ay - 15, 16, 30); // casco
  ctx.beginPath();
  ctx.moveTo(ax - 8, ay - 11);
  ctx.lineTo(ax, ay - 17);
  ctx.lineTo(ax + 8, ay - 11);
  ctx.stroke();
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(-turretRel());
  ctx.fillStyle = C.yel;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.fillRect(-1.2, -ar + 6, 2.4, ar - 8);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.fillStyle = fcs.range ? C.grn : C.dim;
  ctx.fillText(fcs.range ? `${Math.round(fcs.range)} m` : `B ${BATTLESIGHT}`, ax, ay + 24);
  ctx.font = '7px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(tr('TORRETA'), ax, ay - 24);
}
function drawGunReady(ctx, x, h) {
  const w = 34,
    m2 = AIRCRAFT === 'm2',
    cd = m2 ? Math.max(0, S.towReload) : Math.max(0, wpnCd.main ?? 0),
    ready = m2 ? S.towMag > 0 && S.towUp >= 0.95 : cd <= 0 && (ammo.apfsds > 0 || ammo.heat > 0),
    col = ready ? C.grn : cd > 0 ? '#ffb84a' : 'rgba(233,228,207,.55)';
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.strokeStyle = ready ? 'rgba(143,224,122,.6)' : 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, 4.5, w - 1, h - 9, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(m2 ? 'TOW' : '120', x + w / 2, 13);
  const cx = x + w / 2,
    cy = h / 2;
  // M2: un piloto por misil listo en el lanzador; M1A1: uno, el cañón cargado
  for (const dy of m2 ? [-6, 6] : [0]) {
    const on = m2 ? S.towMag > (dy < 0 ? 0 : 1) : ready;
    ctx.beginPath();
    ctx.arc(cx, cy + dy, 4, 0, 7);
    ctx.fillStyle = on ? col : 'rgba(0,0,0,.55)';
    ctx.fill();
  }
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = col;
  ctx.fillText(
    cd > 0 ? `${cd.toFixed(1)}` : ready ? tr('LISTO') : m2 && S.towUp < 0.95 ? tr('ABAJO') : '—',
    cx,
    h - 13,
  );
}

// ---- Simbología de la vista del tirador ----
// → spec.md §6.4 Puntería de los blindados
// Fuera de un círculo, negro (el ocular). Dentro, la retícula: barras gruesas desde los lados y desde abajo
// que dejan un hueco en el centro, un punto central y una escala en milésimas (mil = 0,001 rad) en la
// horizontal y bajo el centro, con las marcas más juntas que se lean a ese aumento. Alrededor: aumento,
// arma y munición, estado del cañón principal o del TOW, distancia medida (o la de la mira de combate),
// elevación de la mira, rumbo de la torreta respecto al casco y FINA con Mayús.
const SIGHT_COL = '#7dff6a';
function drawGunnerSight(ctx, w, h) {
  const cx = w / 2,
    cy = h / 2,
    R = Math.min(w, h) * 0.47,
    pxPerRad = h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
    mil = pxPerRad / 1000,
    step = [1, 2, 5, 10].find(m => m * mil >= 9) ?? 10;
  ctx.save();
  // ocular
  ctx.fillStyle = 'rgba(0,0,0,.92)';
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill('evenodd');
  hudStroke(ctx, 'rgba(125,255,106,.35)', 1.5, () => ctx.arc(cx, cy, R, 0, Math.PI * 2));
  // retícula
  const gap = 14;
  hudStroke(ctx, SIGHT_COL, 3, () => {
    ctx.moveTo(cx - R * 0.92, cy);
    ctx.lineTo(cx - R * 0.35, cy);
    ctx.moveTo(cx + R * 0.35, cy);
    ctx.lineTo(cx + R * 0.92, cy);
    ctx.moveTo(cx, cy + R * 0.35);
    ctx.lineTo(cx, cy + R * 0.92);
  });
  hudStroke(ctx, SIGHT_COL, 1.2, () => {
    ctx.moveTo(cx - R * 0.35, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + R * 0.35, cy);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + R * 0.35);
    ctx.moveTo(cx, cy - gap);
    ctx.lineTo(cx, cy - R * 0.2);
    // escala en milésimas
    for (let m = step; m * mil < R * 0.35; m += step) {
      const big = m % (step * 5) === 0,
        l = big ? 7 : 4;
      for (const sx of [-1, 1]) {
        ctx.moveTo(cx + sx * m * mil, cy - l);
        ctx.lineTo(cx + sx * m * mil, cy + l);
      }
      ctx.moveTo(cx - l, cy + m * mil);
      ctx.lineTo(cx + l, cy + m * mil);
    }
  });
  ctx.fillStyle = SIGHT_COL;
  ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
  // textos alrededor del ocular
  const sel = gunSel ? { id: 'gun', name: gunName() } : ROCKETS[rocketSel],
    deg = r => THREE.MathUtils.radToDeg(r),
    m2 = AIRCRAFT === 'm2',
    cd = m2 ? Math.max(0, S.towReload) : Math.max(0, wpnCd.main ?? 0),
    mainSel = !gunSel && (sel.id === 'tow' || sel.cd === 'main'),
    rd = TADS
      ? !gunSel && sel.id === 'hellfire'
        ? tr(lockTarget ? 'FIJADO' : 'SIN BLANCO')
        : ''
      : sel.id === 'tow'
        ? S.towMag <= 0
          ? `${tr('RECARGANDO')} ${cd.toFixed(1)} s`
          : S.towUp < 0.95
            ? tr('LANZADOR ABAJO')
            : `${tr('TOW LISTO')} ×${S.towMag}`
        : mainSel
          ? cd > 0
            ? `${tr('RECARGANDO')} ${cd.toFixed(1)} s`
            : tr('CARGADO')
          : '';
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const L = Math.max(12, cx - R - 4 - 230),
    top = 26;
  hudText(ctx, `${tr('MIRA')} ×${GUNNER_MAGS[gunner.mag]}`, L, top, SIGHT_COL);
  hudText(
    ctx,
    safeSel ? tr('SIN ARMA') : `${tr(sel.name.split(' ')[0])} ${Math.floor(ammo[sel.id])}`,
    L,
    top + 20,
    SIGHT_COL,
  );
  if (rd) hudText(ctx, rd, L, top + 40, cd > 0 || rd === tr('LANZADOR ABAJO') ? '#ffb84a' : SIGHT_COL);
  if (held('ShiftLeft', 'ShiftRight')) hudText(ctx, tr('FINA'), L, top + 60, '#ffd76a');
  ctx.textAlign = 'right';
  const Rx = Math.min(w - 12, cx + R + 4 + 230);
  // (el Apache: lo que mide su telémetro, la elevación y el rumbo de su mira, tads.js)
  const range = TADS ? tads.range : fcs.range,
    el = TADS ? tads.el : S.losEl,
    az = TADS ? tadsRel() : turretRel();
  hudText(
    ctx,
    range ? `${Math.round(range)} m` : TADS ? '--- m' : `${tr('MIRA DE COMBATE')} ${BATTLESIGHT} m`,
    Rx,
    top,
    range ? SIGHT_COL : '#ffb84a',
  );
  hudText(ctx, `EL ${deg(el) >= 0 ? '+' : ''}${deg(el).toFixed(1)}°`, Rx, top + 20, SIGHT_COL);
  hudText(ctx, `AZ ${Math.round(-deg(az))}°`, Rx, top + 40, SIGHT_COL);
  hudText(
    ctx,
    TADS
      ? tr('LÁSER AUTOMÁTICO')
      : fcs.track
        ? `${keyLabel('gear')} ${tr('SIGUE')}`
        : `${keyLabel('gear')} ${tr('LÁSER')}`,
    Rx,
    top + 60,
    'rgba(125,255,106,.6)',
  );
  ctx.restore();
}
