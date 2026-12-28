// APACHE · A-10 — Objetivos enemigos: modelos, daño y destrucción
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ OBJETIVOS (enemigos)
// → spec.md §7.1 Unidades de tierra
const targets = [];
const tankMat2 = new THREE.MeshStandardMaterial({ color: '#7d7150', roughness: 0.8, metalness: 0.2 });
const truckMat = new THREE.MeshStandardMaterial({ color: '#6b6e4e', roughness: 0.8 });
const canvasMat = new THREE.MeshStandardMaterial({ color: '#8f8a66', roughness: 1 });
const trackMat = new THREE.MeshStandardMaterial({ color: '#2a2823', roughness: 1 });
const charred = new THREE.MeshStandardMaterial({ color: '#1e1c1a', roughness: 1 });
const heliMat = new THREE.MeshStandardMaterial({ color: '#5d6648', roughness: 0.7, metalness: 0.2 });
const samMat = new THREE.MeshStandardMaterial({ color: '#e4e1d4', roughness: 0.5, metalness: 0.2 });
// detalles de los modelos
const hubMat = new THREE.MeshStandardMaterial({ color: '#4a4638', roughness: 0.8, metalness: 0.3 });
const stowMat = new THREE.MeshStandardMaterial({ color: '#5e5a40', roughness: 1 });
const glassMat = new THREE.MeshStandardMaterial({ color: '#27323a', roughness: 0.15, metalness: 0.6 });
const lampMat = new THREE.MeshStandardMaterial({ color: '#fff2c0', emissive: '#ffe08a', emissiveIntensity: 0.8 });
const redLampMat = new THREE.MeshStandardMaterial({ color: '#ff3b2e', emissive: '#ff2a1a', emissiveIntensity: 1.2 });
const concreteMat = new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: 1 });
const drumMat = new THREE.MeshStandardMaterial({ color: '#3f5a6b', roughness: 0.7, metalness: 0.3 });
const uniformMat = new THREE.MeshStandardMaterial({ color: '#3d3a2c', roughness: 1 }); // oscuro: contrasta con el terreno
const vestMat = new THREE.MeshStandardMaterial({ color: '#4f4a33', roughness: 1 });
const skinMat = new THREE.MeshStandardMaterial({ color: '#a37b5c', roughness: 1 });
const helmetMat = new THREE.MeshStandardMaterial({ color: '#4b4b36', roughness: 0.9 });
const deadMat = new THREE.MeshStandardMaterial({ color: '#4a4434', roughness: 1 });

// círculo rojo en el suelo bajo cada objetivo enemigo vivo (soldados y rehenes llevan el suyo propio)
const targetRingGeos = {},
  targetRingMat = new THREE.MeshBasicMaterial({
    color: '#ff4a3a',
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
function targetRing(r) {
  const w = PLANE ? 0.9 : 0.6,
    key = r.toFixed(1);
  targetRingGeos[key] ??= new THREE.RingGeometry(r + 1.2, r + 1.2 + w, 40);
  const m = new THREE.Mesh(targetRingGeos[key], targetRingMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.07;
  m.renderOrder = 8;
  return m;
}
function addTarget(group, x, z, rot, info) {
  mergeStatic(group, new Set(Object.values(info).filter(v => v?.isObject3D)));
  group.position.set(x, 0, z);
  group.rotation.y = rot;
  group.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  if (!info.mark) {
    info.mark = targetRing(info.r);
    group.add(info.mark);
  }
  scene.add(group);
  const t = { group, alive: true, burn: 0, smokeAcc: 0, fireCd: 2 + Math.random() * 3, ...info, maxHp: info.hp };
  targets.push(t);
  return t;
}
// Los modelos se arman con muchas piezas pequeñas; las fijas se funden en una malla por material y por
// grupo móvil (casco, torreta, cañones…), así un tanque detallado cuesta unas pocas llamadas de dibujo.
// keep: piezas que el juego mueve o cambia por separado (banderas, antenas giratorias…).
function mergeStatic(root, keep) {
  const parents = [];
  root.traverse(o => {
    if (!o.isMesh) parents.push(o);
  });
  for (const parent of parents) {
    const buckets = new Map();
    for (const c of parent.children)
      if (c.isMesh && !keep.has(c) && !c.children.length && c.geometry.index) {
        if (!buckets.has(c.material)) buckets.set(c.material, []);
        buckets.get(c.material).push(c);
      }
    for (const [mat, meshes] of buckets) {
      if (meshes.length < 2) continue;
      const pos = [],
        nor = [],
        uv = [],
        idx = [];
      for (const m of meshes) {
        m.updateMatrix();
        const geo = m.geometry.clone().applyMatrix4(m.matrix),
          base = pos.length / 3;
        pos.push(...geo.attributes.position.array);
        nor.push(...geo.attributes.normal.array);
        uv.push(...geo.attributes.uv.array);
        for (const i of geo.index.array) idx.push(i + base);
        geo.dispose();
        m.geometry.dispose();
        parent.remove(m);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      parent.add(new THREE.Mesh(geo, mat));
    }
  }
}
// → spec.md §10 Entrenamiento y vuelo libre
// Quita del todo unos objetivos (restos): de la escena, de los obstáculos y de la lista, y libera la memoria
// gráfica de sus mallas (las geometrías que no usa nada más de la escena; los materiales son compartidos).
function removeTargets(list) {
  const gone = new Set(list),
    geos = new Set();
  for (const t of list) {
    t.group.traverse(o => o.geometry && geos.add(o.geometry));
    t.group.removeFromParent();
    if (t.obstacle) {
      const i = obstacles.indexOf(t.obstacle);
      if (i >= 0) (obstacles.splice(i, 1), (gridN = -1));
    }
  }
  for (let i = targets.length - 1; i >= 0; i--) if (gone.has(targets[i])) targets.splice(i, 1);
  scene.traverse(o => o.geometry && geos.delete(o.geometry)); // (compartidas: se quedan)
  for (const g of geos) g.dispose();
}
// cilindro; axis 'x' o 'z' lo tumba en ese eje
function cyl(rt, rb, h, seg, mat, x, y, z, parent, axis) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  else if (axis === 'z') m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// tren de rodaje de un vehículo de cadenas (cadena, guardabarros, ruedas y rueda tractora)
function tracks(g, halfW, len, y0, mat) {
  for (const s of [-1, 1]) {
    box(0.62, 0.72, len, trackMat, s * halfW, 0.4, 0, g);
    box(0.72, 0.07, len + 0.3, mat, s * halfW, y0, 0, g);
    const n = Math.round(len / 0.8);
    for (let i = 0; i < n; i++)
      cyl(
        0.27,
        0.27,
        0.06,
        10,
        hubMat,
        s * (halfW + 0.33),
        0.36,
        -len / 2 + 0.45 + (i * (len - 0.9)) / (n - 1),
        g,
        'x',
      );
    cyl(0.2, 0.2, 0.08, 8, hubMat, s * (halfW + 0.33), 0.55, -len / 2 + 0.1, g, 'x');
  }
}
function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function makeTank(x, z, rot) {
  x *= MX;
  rot *= MX;
  const g = new THREE.Group();
  box(2.5, 0.72, 4.4, tankMat2, 0, 0.84, 0.1, g); // casco
  box(2.5, 0.5, 0.95, tankMat2, 0, 0.78, -2.4, g).rotation.x = -0.55; // glacis inclinado
  tracks(g, 1.42, 4.9, 0.86, tankMat2);
  for (const s of [-1, 1]) {
    box(0.5, 0.32, 0.9, stowMat, s * 0.95, 1.36, 1.25, g); // cajones
    cyl(0.09, 0.09, 0.32, 6, trackMat, s * 0.7, 0.98, 2.42, g, 'z'); // escapes
    box(0.24, 0.12, 0.06, lampMat, s * 0.95, 1.08, -2.64, g); // faros
  }
  box(1.6, 0.05, 1.1, trackMat, 0, 1.22, 1.75, g); // rejilla del motor
  cyl(0.22, 0.22, 1.5, 8, stowMat, 0, 1.4, 2.25, g, 'x'); // bidón de cola
  const turret = new THREE.Group();
  turret.position.y = 1.2;
  g.add(turret);
  box(1.8, 0.62, 2.0, tankMat2, 0, 0.31, 0.15, turret);
  box(1.5, 0.48, 0.85, tankMat2, 0, 0.3, 1.55, turret); // cesta trasera
  box(1.55, 0.3, 0.5, stowMat, 0, 0.66, 1.75, turret); // equipaje en la cesta
  box(0.72, 0.52, 0.38, tankMat2, 0, 0.36, -0.95, turret); // mantelete
  cyl(0.3, 0.34, 0.26, 10, tankMat2, 0.45, 0.74, 0.35, turret); // cúpula del jefe
  cyl(0.24, 0.24, 0.05, 10, trackMat, 0.45, 0.88, 0.35, turret); // escotilla
  box(0.06, 0.07, 0.75, trackMat, 0.45, 0.98, 0.05, turret); // ametralladora
  box(0.6, 0.05, 0.4, tankMat2, -0.42, 0.64, 0.5, turret); // escotilla del cargador
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      // lanzafumígenos
      const l = cyl(0.06, 0.06, 0.26, 6, trackMat, s * (0.68 + i * 0.12), 0.5, -0.82, turret, 'z');
      l.rotation.y = s * 0.5;
    }
  box(0.025, 1.7, 0.025, trackMat, -0.62, 1.45, 1.4, turret); // antena
  cyl(0.11, 0.13, 3.2, 8, trackMat, 0, 0.4, -2.6, turret, 'z'); // cañón
  cyl(0.17, 0.17, 0.5, 8, trackMat, 0, 0.4, -2.5, turret, 'z'); // evacuador de humos
  cyl(0.16, 0.16, 0.3, 8, trackMat, 0, 0.4, -4.1, turret, 'z'); // freno de boca
  return addTarget(g, x, z, rot, {
    kind: 'tanque',
    hp: 160,
    r: 2.6,
    h: 2.2,
    turret,
    muzzle: new THREE.Vector3(0, 0.4, -4.3),
  });
}
function makeTruck(x, z, rot, speed = 0) {
  x *= MX;
  rot *= MX;
  const g = new THREE.Group();
  box(2.0, 0.32, 6.6, trackMat, 0, 0.66, -0.3, g); // chasis
  box(2.2, 1.45, 1.7, truckMat, 0, 1.55, -2.05, g); // cabina
  box(2.15, 0.8, 0.95, truckMat, 0, 1.15, -3.3, g); // capó
  box(2.04, 0.5, 0.06, glassMat, 0, 1.95, -2.92, g); // parabrisas
  for (const s of [-1, 1]) {
    box(0.06, 0.45, 0.9, glassMat, s * 1.11, 1.95, -2.15, g); // ventanillas
    box(0.3, 0.18, 0.05, lampMat, s * 0.78, 1.2, -3.79, g); // faros
    box(0.05, 0.32, 0.05, trackMat, s * 1.28, 1.95, -2.85, g); // retrovisores
    box(0.5, 0.06, 1.0, truckMat, s * 0.92, 0.95, -3.3, g); // guardabarros
    cyl(0.28, 0.28, 0.9, 10, truckMat, s * 1.1, 0.95, -0.75, g, 'z'); // depósitos
  }
  box(1.3, 0.5, 0.05, trackMat, 0, 1.2, -3.79, g); // rejilla
  box(2.4, 0.22, 0.22, trackMat, 0, 0.62, -3.85, g); // parachoques
  cyl(0.08, 0.08, 1.5, 6, trackMat, 0.95, 2.4, -1.25, g); // escape vertical
  cyl(0.45, 0.45, 0.3, 12, trackMat, 0, 1.0, -1.05, g, 'x'); // rueda de repuesto
  box(2.42, 0.55, 4.1, truckMat, 0, 1.08, 1.05, g); // caja
  box(2.36, 1.55, 4.0, canvasMat, 0, 2.1, 1.05, g); // lona
  for (let i = 0; i < 5; i++) box(2.44, 0.07, 0.1, stowMat, 0, 2.89, -0.85 + i * 0.95, g); // arcos de la lona
  for (const zz of [-2.4, 0.5, 2.3])
    for (const s of [-1, 1]) {
      cyl(0.45, 0.45, 0.36, 12, trackMat, s * 1.05, 0.45, zz, g, 'x');
      cyl(0.22, 0.22, 0.38, 8, hubMat, s * 1.05, 0.45, zz, g, 'x');
    }
  return addTarget(g, x, z, rot, { kind: 'camión', hp: 50, r: 2.2, h: 2.9, speed });
}
// Antiaéreo autopropulsado: cuatro cañones que siguen al helicóptero y radar giratorio
function makeAA(x, z, rot) {
  x *= MX;
  rot *= MX;
  const g = new THREE.Group();
  box(2.4, 0.78, 4.2, tankMat2, 0, 0.72, 0, g);
  box(2.4, 0.4, 0.8, tankMat2, 0, 0.7, -2.3, g).rotation.x = -0.5;
  tracks(g, 1.32, 4.4, 0.78, tankMat2);
  for (const s of [-1, 1]) {
    box(0.22, 0.1, 0.06, lampMat, s * 0.9, 0.95, -2.5, g);
    box(0.5, 0.35, 1.3, stowMat, s * 0.92, 1.28, 1.4, g);
  }
  const turret = new THREE.Group();
  turret.position.y = 1.1;
  g.add(turret);
  box(2.1, 0.85, 2.0, tankMat2, 0, 0.42, 0.15, turret);
  box(1.7, 0.3, 1.5, tankMat2, 0, 0.98, 0.35, turret); // techo
  for (const s of [-1, 1]) box(0.3, 0.6, 1.2, stowMat, s * 1.18, 0.45, 0.1, turret); // cajas de munición
  cyl(0.25, 0.25, 0.06, 10, trackMat, -0.45, 1.15, 0.6, turret); // escotilla
  box(0.025, 1.3, 0.025, trackMat, 0.75, 1.6, 1.0, turret); // antena
  const guns = new THREE.Group();
  guns.position.set(0, 0.6, -0.75);
  turret.add(guns);
  for (const s of [-1, 1]) box(0.42, 0.42, 0.7, tankMat2, s * 0.5, 0, -0.2, guns); // cunas de los cañones
  for (const dx of [-0.6, -0.4, 0.4, 0.6]) {
    cyl(0.05, 0.06, 1.9, 6, trackMat, dx, 0, -0.9, guns, 'z');
    cyl(0.075, 0.075, 0.18, 6, trackMat, dx, 0, -1.8, guns, 'z'); // bocachas
  }
  box(0.08, 0.5, 0.08, trackMat, 0, 1.25, 0.8, turret);
  const radar = new THREE.Group();
  radar.position.set(0, 1.55, 0.8);
  turret.add(radar);
  box(1.1, 0.55, 0.06, trackMat, 0, 0, 0, radar);
  for (const dx of [-0.35, 0, 0.35]) box(0.04, 0.5, 0.12, hubMat, dx, 0, -0.06, radar);
  return addTarget(g, x, z, rot, {
    kind: 'antiaéreo',
    hp: 110,
    r: 2.4,
    h: 2.8,
    turret,
    guns,
    radar,
    burst: 0,
    burstT: 0,
  });
}
// Lanzadera SAM: camión con dos misiles en un raíl que gira y se eleva hacia la aeronave.
// Lanza misiles guiados que te persiguen; las bengalas (X) los desvían.
function samMissileMesh(parent) {
  const m = new THREE.Group();
  cyl(0.2, 0.2, 3.6, 10, samMat, 0, 0, 0, m, 'z');
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 10), samMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.15;
  m.add(nose);
  for (const a of [0, Math.PI / 2]) box(0.04, 0.9, 0.5, trackMat, 0, 0, 1.5, m).rotation.z = a;
  parent.add(m);
  return m;
}
function makeSAM(x, z, rot) {
  x *= MX;
  rot *= MX;
  const g = new THREE.Group();
  box(2.4, 0.5, 6.2, trackMat, 0, 0.85, 0, g); // chasis
  box(2.4, 0.7, 4.0, truckMat, 0, 1.35, 0.9, g); // plataforma
  box(2.3, 1.4, 1.7, truckMat, 0, 1.8, -2.35, g); // cabina
  box(2.1, 0.45, 0.06, glassMat, 0, 2.15, -3.22, g);
  for (const s of [-1, 1]) {
    box(0.26, 0.16, 0.05, lampMat, s * 0.8, 1.3, -3.22, g);
    box(0.15, 0.9, 0.15, tankMat2, s * 1.3, 0.6, 2.6, g); // gatos estabilizadores
    for (const zz of [-2.3, -0.9, 0.9, 2.3]) {
      cyl(0.5, 0.5, 0.4, 12, trackMat, s * 1.2, 0.5, zz, g, 'x');
      cyl(0.24, 0.24, 0.42, 8, hubMat, s * 1.2, 0.5, zz, g, 'x');
    }
  }
  const dish = new THREE.Group(); // radar de guiado sobre la cabina
  dish.position.set(0, 2.75, -2.4);
  g.add(dish);
  box(1.3, 0.6, 0.08, trackMat, 0, 0.1, 0, dish);
  const launcher = new THREE.Group();
  launcher.position.set(0, 1.85, 1.3);
  g.add(launcher);
  cyl(0.6, 0.7, 0.4, 12, tankMat2, 0, 0, 0, launcher);
  const rail = new THREE.Group();
  rail.position.y = 0.45;
  rail.rotation.x = 0.45;
  launcher.add(rail);
  box(1.5, 0.15, 4.2, tankMat2, 0, 0, 0, rail);
  const missiles = [-0.42, 0.42].map(dx => {
    const m = samMissileMesh(rail);
    m.position.set(dx, 0.3, 0);
    return m;
  });
  return addTarget(g, x, z, rot, {
    kind: 'sam',
    hp: 120,
    r: 2.8,
    h: 3.6,
    launcher,
    rail,
    missiles,
    dish,
    fireCd: 4 + Math.random() * 4,
    reload: 0,
  });
}
// Helicóptero enemigo: patrulla en círculos y, si te ve, se acerca, te rodea y dispara ráfagas
function makeHeli(x, z, rot) {
  x *= MX;
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  box(1.7, 1.7, 4.6, heliMat, 0, 0, 0, body); // fuselaje
  box(1.5, 1.1, 1.8, glassMat, 0, 0.25, -2.9, body); // cabina
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.4, 8), heliMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.2, -4.4);
  body.add(nose);
  box(1.4, 0.6, 2.4, heliMat, 0, 1.1, 0.3, body); // motores
  box(0.55, 0.6, 5.6, heliMat, 0, 0.35, 5, body); // botalón de cola
  box(0.14, 1.7, 1.1, heliMat, 0, 1.0, 7.6, body); // deriva
  box(2.2, 0.1, 0.7, heliMat, 0, 0.5, 6.8, body); // estabilizador
  box(4.6, 0.14, 0.9, heliMat, 0, -0.25, 0.3, body); // alas cortas
  for (const s of [-1, 1]) cyl(0.26, 0.26, 1.5, 8, trackMat, s * 2.0, -0.55, 0.2, body, 'z'); // contenedores de cohetes
  box(0.9, 0.12, 2.2, trackMat, 0, -0.95, -0.2, body); // patines
  cyl(0.09, 0.09, 0.6, 6, trackMat, 0, -0.7, -3.9, body, 'z'); // cañón de morro
  cyl(0.12, 0.12, 0.6, 6, trackMat, 0, 1.7, 0.3, body); // mástil
  const rotor = new THREE.Group();
  rotor.position.y = 2.0;
  body.add(rotor);
  for (let i = 0; i < 3; i++) box(0.38, 0.06, 9.6, trackMat, 0, 0, 0, rotor).rotation.y = (i * Math.PI) / 3;
  const tail = new THREE.Group();
  tail.position.set(0.3, 1.3, 7.8);
  body.add(tail);
  for (let i = 0; i < 2; i++) box(0.05, 1.8, 0.22, trackMat, 0, 0, 0, tail).rotation.x = (i * Math.PI) / 2;
  const t = addTarget(g, x, z, 0, {
    kind: 'helicóptero',
    hp: 90,
    r: 4.5,
    h: 3.4,
    air: true,
    body,
    rotor,
    tail,
    ang: rot,
    alt: 26 + Math.random() * 14,
    vx: 0,
    vz: 0,
    fireCd: 3,
    burst: 0,
    burstT: 0,
  });
  g.position.y = t.alt;
  return t;
}
// Soldado: patrulla cerca de su posición y dispara al helicóptero si lo tiene a tiro
// marcador en el suelo bajo cada soldado vivo, visible desde cualquier altura
// (desde los aviones, más grandes: se rehacen al cambiar de vehículo, con las mismas geometrías)
const soldierMarkGeo = new THREE.BufferGeometry(),
  soldierFillGeo = new THREE.BufferGeometry();
onVehicle(() => {
  soldierMarkGeo.copy(new THREE.RingGeometry(PLANE ? 2.0 : 1.3, PLANE ? 2.7 : 1.8, 24));
  soldierFillGeo.copy(new THREE.CircleGeometry(PLANE ? 2.0 : 1.3, 24));
});
const soldierFillMat = new THREE.MeshBasicMaterial({
  color: '#ff4a3a',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});
const soldierMarkMat = new THREE.MeshBasicMaterial({
  color: '#ff4a3a',
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
});
function makeSoldier(x, z) {
  x *= MX;
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(1.35);
  g.add(body); // algo exagerado para que se vean desde el aire
  const mark = new THREE.Mesh(soldierMarkGeo, soldierMarkMat);
  mark.rotation.x = -Math.PI / 2;
  mark.position.y = 0.06;
  mark.renderOrder = 8;
  g.add(mark);
  mark.add(new THREE.Mesh(soldierFillGeo, soldierFillMat));
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.13, 0.85, 0);
    body.add(leg);
    box(0.17, 0.85, 0.2, uniformMat, 0, -0.42, 0, leg);
    legs.push(leg);
  }
  box(0.5, 0.65, 0.3, uniformMat, 0, 1.18, 0, body);
  box(0.54, 0.34, 0.36, vestMat, 0, 1.28, 0, body);
  for (const s of [-1, 1]) box(0.13, 0.55, 0.15, uniformMat, s * 0.33, 1.2, -0.12, body).rotation.x = -0.9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  head.position.y = 1.65;
  body.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), helmetMat);
  helmet.position.y = 1.68;
  body.add(helmet);
  box(0.06, 0.09, 0.85, trackMat, 0.12, 1.3, -0.42, body); // fusil
  return addTarget(g, x, z, Math.random() * 6.28, {
    kind: 'soldado',
    hp: 10,
    r: 0.8,
    h: 2.4,
    legs,
    body,
    mark,
    home: { x, z },
    goal: null,
    walk: 0,
    fireCd: 1 + Math.random() * 3,
  });
}
function makeSquad(cx, cz, n) {
  for (let i = 0; i < n; i++) makeSoldier(cx + rv(6), cz + rv(6));
}

// grupo de tanques al norte, convoy en el desierto, camiones por la carretera, antiaéreos y pelotones

function hitTarget(p, extra = 0) {
  for (const t of targets) {
    if (!t.alive || !t.group.visible) continue;
    const dx = p.x - t.group.position.x,
      dz = p.z - t.group.position.z;
    // la base del blanco: lo que va por tierra está a la altura del relieve (terrainH, enemiesStep), no a 0
    const by = t.air ? t.group.position.y - 1.6 : t.group.position.y; // los helicópteros vuelan
    if (dx * dx + dz * dz < (t.r + extra) ** 2 && p.y < by + t.h + extra && p.y > by - extra - 0.5) return t;
  }
  return null;
}
function damage(t, amount) {
  if (!t.alive) return;
  t.hp -= amount;
  if (t.hp <= 0) destroyTarget(t);
  else underAttack(t); // se alerta y pide apoyo (tactics.js)
  if (playerFire && !baseKill && t.kind !== 'rehén') hitConfirm(t, !t.alive); // aviso de impacto (airhud.js)
}
// devuelve cuántos blancos alcanza (marcador del entrenamiento)
function damageArea(p, radius, amount) {
  let n = 0;
  for (const t of targets) {
    if (!t.alive || !t.group.visible) continue;
    const d = Math.hypot(p.x - t.group.position.x, p.z - t.group.position.z) - t.r;
    const by = t.air ? t.group.position.y - 1.6 : t.group.position.y; // (sobre el relieve)
    if (d < radius && p.y < by + t.h + radius && p.y > by - radius) {
      damage(t, amount * (1 - (Math.max(0, d) / radius) * 0.6));
      n++;
    }
  }
  return n;
}
// quiet: sin explosión, avisos ni fuego (al restaurar una misión tras cambiar de aeronave)
function destroyTarget(t, quiet = false) {
  t.alive = false;
  t.deadAt = missionTime; // (freeflight.js: los restos del entrenamiento se quitan pasado un rato)
  if (t.fighter) airDown++; // cazas derribados (fighters.js): cuentan aunque se cambie de aeronave
  t.mark.visible = false;
  if (t.kind === 'rehén') {
    // fuego amigo
    t.state = 'lost';
    t.mark.visible = false;
    t.group.rotation.x = Math.PI / 2;
    t.group.position.y = terrainH(t.group.position.x, t.group.position.z) + 0.18;
    t.group.traverse(o => {
      if (o.isMesh) o.material = deadMat;
    });
    if (quiet) return;
    flashMsg('REHÉN ABATIDO', C.red, 2.5);
    beep(300, 0.4, 'sawtooth', 0.04, 120);
    return;
  }
  if (!baseKill) kills++; // lo que derriba la defensa de la base no cuenta como tuyo
  if (!quiet) enemyLost(t); // las cercanas se alertan; muchas bajas juntas piden refuerzos (tactics.js)
  if (t.kind === 'soldado') {
    // cae al suelo
    t.mark.visible = false;
    t.group.rotation.x = Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
    t.group.position.y = terrainH(t.group.position.x, t.group.position.z) + 0.18;
    t.group.traverse(o => {
      if (o.isMesh) o.material = deadMat;
    });
    if (quiet) return;
    _p.copy(t.group.position).setY(t.group.position.y + 0.32);
    for (let i = 0; i < 6; i++)
      emit(smoke, _p, _v.set(rv(1.5), 1 + Math.random() * 1.5, rv(1.5)), 0.8, 0.5, 1.6, 0.5, [0.75, 0.66, 0.5]);
    return;
  }
  if (t.air) {
    // el helicóptero cae y arde en el suelo
    if (!quiet) explode(t.group.position.clone(), 2, false);
    t.group.position.y = groundHeightAt(t.group.position.x, t.group.position.z, 0) + 0.9;
    t.mark.position.y = 0.07;
    t.body.rotation.set(0.25, 0, 1.2);
    if (t.rotor) t.rotor.rotation.z = 0.4; // los cazas no tienen rotor
    t.air = false;
  }
  t.burn = quiet ? 0 : (t.burnTime ?? 10);
  t.group.traverse(o => {
    if (o.isMesh) o.material = charred;
  });
  if (t.obstacle) t.obstacle.h = t.kind === 'edificio' ? 1.8 : t.h * 0.4;
  if (t.kind === 'edificio') {
    t.group.scale.y = 0.38;
    t.flag.visible = false;
  } else if (t.kind === 'refinería') t.group.scale.y = 0.45;
  else if (t.kind === 'radar') {
    t.dish.rotation.set(1.1, 0, 0.5);
    t.dish.position.set(2, 1.5, 2.5);
    if (!quiet) flashMsg('RADAR DESTRUIDO · ANTIAÉREOS SIN GUÍA', C.grn, 4);
  }
  if (t.turret) {
    t.turret.rotation.set(rv(0.5), rv(1.5), rv(0.4));
    t.turret.position.y += 0.6;
  }
  if (!t.obstacle) t.group.rotation.z += rv(0.08);
  if (quiet) return;
  _p.copy(t.group.position).setY(Math.min(t.fireY ?? 1.2, 4));
  explode(_p, t.boom ?? (t.kind === 'camión' ? 1.2 : 1.6), false);
  if (t.kind === 'refinería') damageArea(_p, 10, 100); // reacción en cadena entre depósitos
}
