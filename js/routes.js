// APACHE · A-10 — Puentes que se destruyen y rutas por carretera
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ PUENTES
// → spec.md §3.9 Puentes y rutas
// Los puentes (bridges, terrain.js) aguantan BRIDGE_HP. Una explosión tuya cerca les quita su potencia (las
// flojas, la tercera parte); destruidos, dejan un hueco de BRIDGE_GAP m a cada lado del centro del río que nada
// cruza por tierra, hasta que los ingenieros los reparan a los BRIDGE_FIX s. Cada cambio sube roadsV: las
// columnas en marcha buscan otra ruta (moverStep, events.js)
const BRIDGE_HP = 5,
  BRIDGE_GAP = 6,
  BRIDGE_FIX = 240,
  brokenBridges = new Map(); // clave → missionTime en que cayó (los de las casillas se quitan y se rehacen)
let roadsV = 0,
  bridgeT = 0;
const gapMat = layer(new THREE.MeshStandardMaterial({ color: '#3e6f78', roughness: 0.15, metalness: 0.3 }), 9);
// (x, z) respecto al puente b: [metros a lo largo, hacia el sur; metros a un lado]
function onBridge(b, x, z) {
  if (Math.abs(x - b.x) > 60 || Math.abs(z - b.z) > 60) return [Infinity, Infinity];
  if (b.main) return [z - b.z, Math.abs(x - roadX(z))];
  let best = [Infinity, Infinity];
  for (let i = 1; i < b.pts.length; i++) {
    const [x0, z0, s0] = b.pts[i - 1],
      [x1, z1, s1] = b.pts[i],
      L2 = (x1 - x0) ** 2 + (z1 - z0) ** 2 || 1,
      f = THREE.MathUtils.clamp(((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / L2, 0, 1),
      d = Math.hypot(x - x0 - (x1 - x0) * f, z - z0 - (z1 - z0) * f);
    if (d < best[1]) best = [s0 + (s1 - s0) * f, d];
  }
  return best;
}
// el punto de la carretera a s m del centro del puente (s > 0, al sur)
function bridgeAt(b, s) {
  if (b.main) return { x: roadX(b.z + s), z: b.z + s };
  for (let i = 1; i < b.pts.length; i++) {
    const [x0, z0, s0] = b.pts[i - 1],
      [x1, z1, s1] = b.pts[i];
    if (s <= s1 || i === b.pts.length - 1) {
      const f = THREE.MathUtils.clamp((s - s0) / (s1 - s0 || 1), 0, 1);
      return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f };
    }
  }
}
// ¿se puede estar en (x, z) por tierra, sobre el tablero de algún puente? hw: medio ancho útil
const onDeck = (x, z, k = 1) =>
  bridges.some(b => {
    const [s, d] = onBridge(b, x, z);
    return d < (b.main ? 4 : 3.2) * k && Math.abs(s) < 32 && (b.up || Math.abs(s) > BRIDGE_GAP);
  });
function breakBridge(b, quiet = false) {
  b.up = false;
  if (!brokenBridges.has(b.key)) brokenBridges.set(b.key, missionTime);
  roadsV++;
  // el agua, a la vista en el hueco, y las barandillas, caídas
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(10, BRIDGE_GAP * 2).rotateX(-Math.PI / 2), gapMat);
  gap.position.set(b.x, 0.075, b.z);
  gap.rotation.y = b.yaw;
  scene.add(gap);
  b.gap = gap;
  b.rails.forEach((r, i) => {
    r.rotation.set(0.05, b.yaw, (i ? -1 : 1) * 1.1);
    r.position.y = 0.15;
  });
  if (quiet) return;
  const p = new THREE.Vector3(b.x, 0.5, b.z);
  explode(p, 2.2, false);
  // tu blindado, si está encima, a la orilla más cercana
  if (GROUND && !S.dead) {
    const [s, d] = onBridge(b, S.pos.x, S.pos.z);
    if (d < 5 && Math.abs(s) < BRIDGE_GAP + 2) {
      const q = bridgeAt(b, Math.sign(s || 1) * 24);
      S.pos.x = q.x;
      S.pos.z = q.z;
    }
  }
  flashMsg('PUENTE DESTRUIDO · LAS COLUMNAS DARÁN UN RODEO', C.grn, 4);
}
function fixBridge(b) {
  b.up = true;
  b.hp = BRIDGE_HP;
  brokenBridges.delete(b.key);
  roadsV++;
  scene.remove(b.gap);
  b.gap.geometry.dispose();
  b.gap = null;
  b.rails.forEach(r => {
    r.rotation.set(0, b.yaw, 0);
    r.position.y = 0.5;
  });
}
// una explosión tuya en p (explode, weapons.js)
function hitBridges(p, power) {
  if (p.y > 8) return;
  for (const b of bridges) {
    if (!b.up) continue;
    const [s, d] = onBridge(b, p.x, p.z);
    if (Math.abs(s) > 16 || d > 5) continue;
    b.hp -= power >= 1.4 ? power : power / 3;
    if (b.hp <= 0) breakBridge(b);
  }
}
function bridgesStep(dt) {
  if ((bridgeT -= dt) > 0) return;
  bridgeT = 0.5;
  for (const b of bridges) if (b.up && brokenBridges.has(b.key)) breakBridge(b, true); // (al volver a su casilla)
  for (const [key, t] of brokenBridges) {
    if (missionTime - t < BRIDGE_FIX) continue;
    const b = bridges.find(q => q.key === key);
    if (b?.gap) {
      fixBridge(b);
      flashMsg('PUENTE REPARADO', C.yel, 3);
    } else brokenBridges.delete(key);
  }
}

// ================================================================ RUTAS
// → spec.md §3.9 Puentes y rutas
// El grafo de las carreteras del frente (una vez, al pedir la primera ruta): los puntos de las secundarias, la
// principal cada 25 m y, en cada pueblo, sus dos avenidas y las cuatro bocas
let roadNet = null;
function roadGraph() {
  if (roadNet) return roadNet;
  const N = [],
    ids = new Map();
  const node = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    if (!ids.has(k)) (ids.set(k, N.length), N.push({ x, z, to: [] }));
    return ids.get(k);
  };
  // way: el tramo de carretera al que pertenece (para variar las rutas)
  const link = (a, b, way) => {
    if (a === b) return;
    const A = N[a],
      B = N[b],
      d = Math.hypot(A.x - B.x, A.z - B.z),
      wet = SC.river && A.z > riverZ(A.x) !== B.z > riverZ(B.x),
      bridge = wet
        ? bridges.find(
            q => onBridge(q, (A.x + B.x) / 2, (A.z + B.z) / 2)[1] < 6 || Math.hypot(q.x - A.x, q.z - A.z) < 26,
          )
        : null;
    if (wet && !bridge) return;
    A.to.push({ n: b, d, way, bridge });
    B.to.push({ n: a, d, way, bridge });
  };
  const main = [];
  for (let z = ROAD_Z[0] + 5; z < ROAD_Z[1]; z += 25) main.push(node(roadX(z), z));
  for (let i = 1; i < main.length; i++) link(main[i - 1], main[i], `m${(i / 16) | 0}`);
  const toMain = i => {
    const p = N[i],
      j = main.reduce((a, b) =>
        Math.hypot(N[b].x - p.x, N[b].z - p.z) < Math.hypot(N[a].x - p.x, N[a].z - p.z) ? b : a,
      );
    link(i, j, 'cruce');
  };
  const ends = [];
  let way = 0,
    last = null;
  for (const [x0, z0, x1, z1] of roadSegs) {
    const a = node(x0, z0),
      b = node(x1, z1);
    if (a !== last) {
      way++;
      ends.push(a);
      if (last !== null) ends.push(last);
    }
    link(a, b, way);
    last = b;
  }
  if (last !== null) ends.push(last);
  for (const t of TOWNS) {
    const x = t.x * MX,
      c = node(x, t.z),
      hw = t.hw + 2,
      hd = t.hd + 2,
      mouths = [
        [x - hw, t.z],
        [x + hw, t.z],
        [x, t.z - hd],
        [x, t.z + hd],
      ].map(p => node(...p));
    for (const m of mouths) link(c, m, 'pueblo');
    // las carreteras que llegan a su borde: por él hasta la boca de ese lado
    for (const e of ends) {
      const dx = Math.abs(N[e].x - x) - hw,
        dz = Math.abs(N[e].z - t.z) - hd;
      if (dx > 4 || dz > 4 || (dx < -4 && dz < -4)) continue;
      link(e, mouths[Math.abs(dx) < Math.abs(dz) ? (N[e].x < x ? 0 : 1) : N[e].z < t.z ? 2 : 3], 'pueblo');
    }
    // (los que tocan la principal)
    if (Math.abs(Math.abs(roadX(t.z) - x) - t.hw) < 40) toMain(mouths[roadX(t.z) < x ? 0 : 1]);
  }
  for (const e of ends) if (roadDist(N[e].x, N[e].z) < 8) toMain(e);
  return (roadNet = N);
}
// la ruta por carretera de (x, z) a (gx, gz), como lista de puntos: entra por el más cercano de su lado del
// río y sale por el que deja menos campo a través (que cuenta OFF_K veces). seed varía cuánto cuesta cada
// tramo, así que dos columnas no van siempre por el mismo sitio. null si no compensa
const OFF_K = 2.5;
function roadRoute(x, z, gx, gz, seed = 0) {
  const N = roadGraph(),
    south = SC.river ? z > riverZ(x) : false,
    side = n => SC.river && n.z > riverZ(n.x),
    cost = N.map(() => Infinity),
    prev = [],
    done = new Uint8Array(N.length),
    R = mulberry32(seed | 0),
    kw = new Map(),
    kOf = w => (kw.has(w) || kw.set(w, 0.6 + R() * 1.4), kw.get(w));
  // las tres entradas más cercanas
  N.map((n, i) => [Math.hypot(n.x - x, n.z - z), i])
    .filter(([, i]) => !SC.river || side(N[i]) === south)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 3)
    .forEach(([d, i]) => (cost[i] = d * OFF_K));
  // (Dijkstra con un montículo de [coste, nodo])
  const heap = [],
    push = q => {
      let i = heap.push(q) - 1;
      for (let j; i && heap[(j = (i - 1) >> 1)][0] > q[0]; i = j) heap[i] = heap[j];
      heap[i] = q;
    },
    pop = () => {
      const top = heap[0],
        q = heap.pop();
      if (!heap.length) return top;
      let i = 0;
      for (;;) {
        let j = 2 * i + 1;
        if (j >= heap.length) break;
        if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
        if (heap[j][0] >= q[0]) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = q;
      return top;
    };
  cost.forEach((c, i) => c < Infinity && push([c, i]));
  while (heap.length) {
    const u = pop()[1];
    if (done[u]) continue;
    done[u] = 1;
    for (const e of N[u].to) {
      if (e.bridge && !e.bridge.up) continue;
      const c = cost[u] + e.d * kOf(e.way);
      if (c < cost[e.n]) ((cost[e.n] = c), (prev[e.n] = u), push([c, e.n]));
    }
  }
  const goalSouth = SC.river ? gz > riverZ(gx) : false,
    out = i =>
      cost[i] + Math.hypot(N[i].x - gx, N[i].z - gz) * OFF_K + (SC.river && side(N[i]) !== goalSouth ? 4000 : 0);
  let end = -1;
  for (let i = 0; i < N.length; i++) if (done[i] && (end < 0 || out(i) < out(end))) end = i;
  if (end < 0) return null;
  // (campo a través es mejor, si no hay río por medio)
  if (south === goalSouth && Math.hypot(gx - x, gz - z) * OFF_K < out(end)) return null;
  const path = [];
  for (let i = end; i !== undefined; i = prev[i]) path.unshift({ x: N[i].x, z: N[i].z });
  return path;
}
