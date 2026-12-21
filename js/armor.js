// APACHE · A-10 — Blindados: M1A1 Abrams y M2 Bradley (modelos, conducción, torreta y humo)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ BLINDADOS
// → requirements.md §4.7 Blindados: M1A1 Abrams y M2 Bradley
// Dos vehículos de tierra para el jugador, junto a las tres aeronaves: el carro de combate M1A1 Abrams y
// el vehículo de combate de infantería M2 Bradley. Como los aviones, se montan dentro de body (heli lleva
// la posición y el rumbo del casco), así armas, cámara y luces sirven para todos. La torreta va aparte:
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
    fuelMin: 9,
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
    fuelMin: 11,
    armor: { front: 0.7, side: 1, rear: 1.25, small: 0.35 },
    muzzleY: 1.84,
    hitY: 1.1,
    minAlt: 0,
    maxAlt: 40,
  },
};
const GP = GROUND ? GROUND_P[AIRCRAFT] : null;

// ---- Modelos (morro hacia -Z; 1 unidad ≈ 1,5 m; el suelo en y = 0) ----
// → requirements.md §4.7 Blindados: M1A1 Abrams y M2 Bradley
// Camuflaje propio de los blindados (en el Pacífico, verde boscoso de la Infantería de Marina, no gris)
const ARMOR_CAMO = {
  desierto: ['#c9b285', '#b8a172', '#9c8659'], // arena casi lisa, como en la Tormenta del Desierto
  selva: ['#56603d', '#363b28', '#5e4c33'], // verde, negro y marrón OTAN
  nieve: ['#dfe3e4', '#a3aaad', '#5f676c'],
  pacifico: ['#5d6a43', '#3a4230', '#6b5a3e'],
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
// el blindado del jugador, dentro de body (como los aviones)
const AV = GROUND ? buildArmor(AIRCRAFT) : null;
if (GROUND) {
  body.clear();
  body.add(AV);
}

// ---- Parque de blindados (DEPOT) ----
// → requirements.md §4.7 Blindados: M1A1 Abrams y M2 Bradley
// Explanada de grava con el recuadro amarillo del punto de rearme, terraplén de sacos, cajas de munición,
// depósito flexible de combustible y mástil con bandera; en el Pacífico, además, una lancha varada en la
// orilla. Aparcados a un lado, un M1A1 y un M2.
{
  const d = DEPOT,
    gravel = new THREE.MeshStandardMaterial({
      color: SC.island ? '#b9a777' : '#8f8a76',
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
    yellow = new THREE.MeshBasicMaterial({ color: '#f2d24a', polygonOffset: true, polygonOffsetFactor: -4 });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(48, 34), gravel);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(d.x, 0.035, d.z);
  pad.receiveShadow = true;
  scene.add(pad);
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
    scene.add(m);
  }
  const sand = new THREE.MeshStandardMaterial({ color: '#a8956b', roughness: 1 }),
    crate = new THREE.MeshStandardMaterial({ color: '#58603f', roughness: 0.9 }),
    bladder = new THREE.MeshStandardMaterial({ color: '#1d1e1b', roughness: 0.7 }),
    pole = new THREE.MeshStandardMaterial({ color: '#9a9a92', roughness: 0.5, metalness: 0.5 }),
    flag = new THREE.MeshStandardMaterial({ color: '#2f55a8', roughness: 0.8, side: THREE.DoubleSide });
  const put = (geo, mat, x, y, z, ob) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(d.x + x, y, d.z + z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    if (ob) obstacles.push({ x: d.x + x, z: d.z + z, hw: ob[0], hd: ob[1], h: ob[2] });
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
  if (SC.island) {
    const hullMat = new THREE.MeshStandardMaterial({ color: '#7b8389', roughness: 0.7, metalness: 0.2 });
    const shore = coastZ(d.x) - d.z;
    put(bx(9, 1.6, 22), hullMat, 6, 0.6, shore + 4);
    put(bx(9, 0.3, 6), hullMat, 6, 0.4, shore - 9).rotation.x = -0.18; // rampa bajada
    put(bx(3, 3.2, 3), hullMat, 9, 2.4, shore + 12);
  }
  // los dos blindados aparcados, de cara al norte
  for (const [type, x] of [
    ['m1a1', 16],
    ['m2', 23],
  ]) {
    const v = buildArmor(type);
    v.position.set(d.x + x, 0, d.z - 4);
    v.traverse(o => o.isMesh && (o.castShadow = false));
    scene.add(v);
    obstacles.push({ x: d.x + x, z: d.z - 4, hw: 2, hd: 4, h: 2.4 });
  }
}

// ---- Conducción ----
// → requirements.md §5.6 Blindados (conducción)
// W/S acelera o frena y da marcha atrás, A/D gira el casco (cadenas: gira también parado), Q/E gira la
// torreta (estabilizada: mantiene su rumbo aunque gire el casco), R/F sube o baja el cañón y L centra la
// torreta y quita el ajuste de elevación. Con el mando, el stick derecho gira la torreta y eleva el
// cañón; en táctil la torreta sigue sola al blanco de la cámara y la barra eleva el cañón.
// Choques: edificios, muros, cajas, vehículos y el agua (el río solo por el puente; en el Pacífico, el
// mar) lo paran; los árboles los derriba a su paso, frenando. Los lagos helados se cruzan.
let groundSlow = 0, // frenado al atravesar vegetación (0–1)
  bumpT = 0,
  crushT = 0;
// agua que el blindado no cruza: el mar alrededor de la isla y el río (salvo por el puente)
const groundWater = (x, z) =>
  (SC.island && !onIsland(x, z, -2)) ||
  (SC.river && Math.abs(z - riverZ(x)) < 15 && !(Math.abs(x - ROAD_X) < 4 && Math.abs(z - riverZ(ROAD_X)) < 18));
// ¿qué hay en (x, z) para un vehículo de radio r? 'block', 'tree' o null
const VEHICLE_KINDS = new Set(['tanque', 'camión', 'antiaéreo', 'sam', 'radar']);
function groundCell(x, z, r = 1.7, self = null) {
  if (groundWater(x, z)) return 'block';
  const o = obstacleAt(x, z, r);
  if (o && !o.tree && o.h > 0.9) return 'block';
  for (const t of targets)
    if (
      t.alive &&
      !t.air &&
      VEHICLE_KINDS.has(t.kind) &&
      t !== self &&
      Math.hypot(t.group.position.x - x, t.group.position.z - z) < t.r + r - 0.3
    )
      return 'block';
  return o?.tree ? 'tree' : null;
}
// rumbo de la torreta respecto al casco (−π…π; positivo, a la izquierda)
const turretRel = () => THREE.MathUtils.euclideanModulo(S.tyaw - S.yaw + Math.PI, Math.PI * 2) - Math.PI;
function stepGround(dt) {
  let thr = axis((held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0), analog.thr);
  const turn = axis((held('KeyA', 'ArrowLeft') ? 1 : 0) - (held('KeyD', 'ArrowRight') ? 1 : 0), analog.turn),
    trav = axis((held('KeyQ') ? 1 : 0) - (held('KeyE') ? 1 : 0), -analog.side),
    elev = axis((held('KeyR', 'PageDown') ? 1 : 0) - (held('KeyF', 'PageUp') ? 1 : 0), analog.lift);
  // control manual: el avance se conserva al soltar (como un control de crucero)
  const man = manualMode();
  if (man && !manualOn) HH.thr = THREE.MathUtils.clamp(S.speed / P.maxSpeed, -1, 1);
  else if (!man && manualOn) HH.thr = 0;
  manualOn = man;
  if (man) {
    const k = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0);
    HH.thr = holdAxis(HH.thr, k, 0.8 * dt, 1);
    thr = THREE.MathUtils.clamp(HH.thr + analog.thr, -1, 1);
  }
  throttleIn = thr;
  const lv = held('KeyL');
  if (lv && !levelPrev) {
    leveling = true; // centra la torreta
    S.elevTrim = 0;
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
  const half = WORLD / 2 - 10,
    nx = THREE.MathUtils.clamp(S.pos.x + hx * S.speed * dt, -half, half),
    nz = THREE.MathUtils.clamp(S.pos.z + hz * S.speed * dt, -half, half),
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
  S.pos.y = 0;
  S.vel.set(hx * S.speed, 0, hz * S.speed);
  S.vy = 0;

  // torreta estabilizada: Q/E la giran; en táctil sigue sola al blanco de la cámara; L la centra
  if (trav) leveling = false;
  if (leveling) {
    S.tyaw = angleTo(S.tyaw, S.yaw, P.turretRate * 1.5 * dt);
    if (Math.abs(turretRel()) < 0.01) leveling = false;
  } else if (isTouch() && !trav) {
    const t = tgp.t?.alive ? tgp.t : null;
    const goal = t ? Math.atan2(-(t.group.position.x - S.pos.x), -(t.group.position.z - S.pos.z)) : S.yaw;
    S.tyaw = angleTo(S.tyaw, angleDiff(goal, S.yaw) < 1.4 ? goal : S.yaw, P.turretRate * dt);
  } else S.tyaw += trav * P.turretRate * dt;
  S.tyaw = THREE.MathUtils.euclideanModulo(S.tyaw + Math.PI, Math.PI * 2) - Math.PI;
  // elevación: la de la computadora de tiro (fireControl) más el ajuste con R/F
  S.elevTrim = THREE.MathUtils.clamp(S.elevTrim + elev * 0.25 * dt, P.elevMin, P.elevMax);
  fireControl(dt);
  const elWant = THREE.MathUtils.clamp((fcs.t ? fcs.el : 0) + S.elevTrim, P.elevMin, P.elevMax);
  S.gunEl += THREE.MathUtils.clamp(elWant - S.gunEl, -0.5 * dt, 0.5 * dt);
  // la dirección de tiro (fwd, right) es la de la torreta: la usan las armas, el fijado y la cámara del blanco
  fwd.set(-Math.sin(S.tyaw), 0, -Math.cos(S.tyaw));
  right.set(Math.cos(S.tyaw), 0, -Math.sin(S.tyaw));

  // M2: el lanzador del TOW se levanta con el TOW elegido y el vehículo parado
  if (AIRCRAFT === 'm2') {
    const up = !gunSel && ROCKETS[rocketSel].id === 'tow' && Math.abs(S.speed) < 0.5;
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
  S.pitch = THREE.MathUtils.damp(S.pitch, THREE.MathUtils.clamp(accel * 0.006, -0.06, 0.05) + vib, 5, dt);
  S.roll = THREE.MathUtils.damp(S.roll, -S.yawVel * S.speed * 0.004 + vib, 4, dt);
  S.crash = Math.max(0, S.crash - dt);
}

// ---- Computadora de tiro ----
// → requirements.md §6.3 Armas de los blindados
// Telémetro láser: el blanco más cercano en la línea de la torreta (dentro de su silueta, o de 0,05 rad)
// hasta 1400 m. Con él, la computadora calcula la elevación para que el arma elegida le dé (con la
// caída de su proyectil), y la torreta la toma sola; R/F añaden un ajuste. Lo muestra el HUD (distancia).
const fcs = { t: null, d: 0, el: 0, scanT: 0 };
const FC_RANGE = 1400;
function fireControl(dt) {
  if ((fcs.scanT -= dt) <= 0) {
    fcs.scanT = 0.1;
    fcs.t = null;
    let best = FC_RANGE;
    for (const t of targets) {
      if (!t.alive || t.group.visible === false || t.kind === 'civil' || t.kind === 'rehén') continue;
      const p = t.group.position,
        dx = p.x - S.pos.x,
        dz = p.z - S.pos.z,
        d = Math.hypot(dx, dz);
      if (d > best || d < 6) continue;
      const tol = Math.max(0.05, Math.atan2(t.r * 0.9, d));
      if (angleDiff(Math.atan2(-dx, -dz), S.tyaw) > tol) continue;
      best = d;
      fcs.t = t;
    }
  }
  if (fcs.t && !fcs.t.alive) fcs.t = null;
  if (!fcs.t) return;
  const B = shotBallistics(),
    p = fcs.t.group.position,
    d = Math.hypot(p.x - S.pos.x, p.z - S.pos.z),
    // los helicópteros, donde estarán cuando llegue el proyectil
    tt = d / B.speed,
    ty = (fcs.t.air ? p.y + (fcs.t.vy ?? 0) * tt : p.y + Math.min(1.2, fcs.t.h * 0.45)) - GP.muzzleY,
    v2 = B.speed * B.speed,
    disc = v2 * v2 - B.drop * (B.drop * d * d + 2 * ty * v2);
  fcs.d = Math.hypot(d, ty);
  fcs.el = disc < 0 ? P.elevMax : Math.atan((v2 - Math.sqrt(disc)) / (B.drop * Math.max(1, d)));
}

// ---- Humo (X) ----
// → requirements.md §6.3 Armas de los blindados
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
  const u = AV.userData;
  u.turret.rotation.y = turretRel();
  u.gun.rotation.x = S.gunEl;
  u.barrel.position.z = S.recoil * 0.45; // retroceso del cañón
  for (const w of u.wheels) w.rotation.x -= (S.speed * dt) / (u.wheelR * 1.5);
  if (u.tow) u.tow.rotation.x = S.towUp * 0.55;
  // polvo detrás de las cadenas
  if (!S.dead && Math.abs(S.speed) > 2) {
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
// → requirements.md §8.3 Flota y relevo de aeronave (tecla T)
// Va hacia (gx, gz) a la velocidad sp: si el camino está cortado (edificios, vehículos, agua), prueba
// rumbos a los lados (BLOCKED, landing.js); los árboles los atraviesa. Devuelve si se ha movido.
function driveToward(u, gx, gz, sp, dt, turn = 0.9) {
  const dx = gx - u.pos.x,
    dz = gz - u.pos.z,
    d = Math.hypot(dx, dz);
  if (d < 1.5) {
    u.speed = 0;
    return false;
  }
  const base = Math.atan2(-dx, -dz),
    v = Math.min(sp, d * 0.8 + 1);
  for (const k of BLOCKED) {
    const h = base + k,
      tx = u.pos.x - Math.sin(h) * 6,
      tz = u.pos.z - Math.cos(h) * 6;
    if (groundCell(tx, tz, 1.8) === 'block' || groundWater(u.pos.x - Math.sin(h) * 2, u.pos.z - Math.cos(h) * 2))
      continue;
    u.yaw = angleTo(u.yaw, h, turn * dt);
    // avanza en la dirección del casco (si aún no está encarado, despacio)
    const f = Math.max(0.15, Math.cos(angleDiff(u.yaw, h)));
    u.speed = THREE.MathUtils.damp(u.speed, v * f, 2, dt);
    u.pos.x -= Math.sin(u.yaw) * u.speed * dt;
    u.pos.z -= Math.cos(u.yaw) * u.speed * dt;
    u.pos.y = 0;
    return true;
  }
  u.speed = 0;
  u.yaw += turn * dt; // atascado: gira en el sitio
  return false;
}

// ---- Instrumentos del panel ----
// → requirements.md §13.1 Panel inferior
// En los blindados, la cinta de altitud es la elevación del cañón (en grados, con el ajuste R/F en
// blanco) y el altímetro es el indicador de la torreta: el casco hacia arriba, la línea de la torreta y,
// debajo, la distancia del telémetro al blanco (---- sin blanco). El panel del tren es el del cañón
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
  // ajuste de elevación (R/F), en blanco
  if (Math.abs(S.elevTrim) > 0.002) {
    ctx.fillStyle = C.txt;
    ctx.fillRect(tx - 7, yAt(S.elevTrim) - 1, 14, 2);
  }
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
  ctx.fillStyle = fcs.t ? C.grn : C.dim;
  ctx.fillText(fcs.t ? `${Math.round(fcs.d)} m` : '----', ax, ay + 24);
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
