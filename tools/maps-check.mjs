// Prueba de los mapas aleatorios, sin navegador: carga js/missions.js en un contexto de Node y, para
// cientos de semillas por escenario, genera el mapa (genMap), la misión (randomMission) y su despliegue
// (layoutMission) y comprueba que nada se solapa: pueblos entre sí, con la carretera y con el agua;
// unidades enemigas fuera de pueblos, agua y límites; cada grupo de la misión desplegado; las posiciones
// estratégicas, al menos cuatro, en tierra y fuera de los pueblos.
// Uso: node tools/maps-check.mjs (MAPS_N=semillas por escenario; 300 por defecto). Sale con 1 si falla.
// → spec.md §20 Herramientas de desarrollo
import vm from 'node:vm';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';

const N = +process.env.MAPS_N || 300;
const ctx = vm.createContext({ location: { hash: '' }, settings: {}, progress: {}, URLSearchParams, console });
vm.runInContext(readFileSync(new URL('../js/missions.js', import.meta.url), 'utf8'), ctx, {
  filename: 'js/missions.js',
});

// la comprobación de una semilla, dentro del contexto (con los globales del juego)
ctx.checkSeed = vm.runInContext(
  `(sc, seed) => {
    const S = SCENARIOS[sc],
      bad = [];
    genMap(S, seed);
    const m = randomMission(sc, seed, seed % 3), // (las tres dificultades)
      L = layoutMission(m, seed);
    if (TOWNS.length < (S.island ? 4 : 9)) bad.push('solo ' + TOWNS.length + ' pueblos');
    // la base enemiga: a su distancia, en tierra (con su pista) y sin pueblos encima
    const D = Math.hypot(BASE0.x - EBASE0.x, BASE0.z - EBASE0.z);
    if (D < BASE_DIST[0] - 2 || D > BASE_DIST[1] + 2) bad.push('bases a ' + Math.round(D) + ' m');
    for (const [dx, dz] of [[0, 0], [160, 160], [-160, 160], [160, -190], [-160, -190]])
      if (waterAt(S, EBASE0.x * S.mx + dx, EBASE0.z + dz, 5)) bad.push('base enemiga en el agua');
    if (!S.island && Math.abs(BASE0.x - EBASE0.x) < 890) bad.push('bases enfrentadas');
    for (const b of S.island ? [EBASE0] : [BASE0, EBASE0]) {
      if (!frameOk(S, b === BASE0 ? b.city : null, EBASE0.city)) bad.push('carretera o ciudad de la base mal puestas');
      if (TOWNS.some(t => inRect(t, b.x, b.z, 220))) bad.push('pueblo encima de una base');
    }
    // las ciudades de fuera: en su cuadro, sin pisar la carretera ni el agua
    for (let i = -5; i <= 4; i++)
      for (let j = -5; j <= 4; j++) {
        const t = outerTown(i, j);
        if (t && !townOk(S, t.x, t.z, t.hw, t.hd)) bad.push('ciudad de fuera mal puesta');
        if (t && inFront(Math.abs(t.x) - t.hw, Math.abs(t.z) - t.hd)) bad.push('ciudad de fuera en el frente');
      }
    TOWNS.forEach((t, i) => {
      if ([-1, -0.5, 0, 0.5, 1].some(k => Math.abs(t.x - roadU(t.z + k * t.hd)) < t.hw)) bad.push('pueblo ' + i + ' sobre la carretera');
      for (const [dx, dz] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]])
        if (waterAt(S, (t.x + dx * t.hw) * S.mx, t.z + dz * t.hd, 0)) {
          bad.push('pueblo ' + i + ' en el agua');
          break;
        }
      TOWNS.slice(i + 1).forEach((u, j) => {
        if (Math.abs(t.x - u.x) < t.hw + u.hw + 20 && Math.abs(t.z - u.z) < t.hd + u.hd + 20)
          bad.push('pueblos ' + i + ' y ' + (i + j + 1) + ' solapados');
      });
    });
    for (const [n, p] of [['torre', TOWER], ['depósitos', FUEL]]) {
      if (waterAt(S, p.x * S.mx, p.z, 6)) bad.push(n + ' en el agua');
      if (inTown(p.x, p.z, 6)) bad.push(n + ' en un pueblo');
      if (Math.abs(p.x - roadU(p.z)) < 30) bad.push(n + ' en la carretera');
    }
    for (const e of L.entries) {
      if (e.grp === 'road') continue; // (los camiones van por la carretera)
      const where = e.grp + '/' + e.kind + ' (' + Math.round(e.x) + ', ' + Math.round(e.z) + ')';
      if (Math.abs(e.x) > HALF || Math.abs(e.z) > HALF) bad.push(where + ' fuera del mapa');
      if (e.grp !== 'fortress' && Math.hypot(e.x - EBASE0.x, e.z - EBASE0.z) < 300) bad.push(where + ' encima de la base enemiga');
      if (e.z > ENEMY_MAX_Z + 60) bad.push(where + ' al sur del frente');
      if (inTown(e.x, e.z, 0)) bad.push(where + ' en un pueblo');
      if (waterAt(S, e.x * S.mx, e.z, 0)) bad.push(where + ' en el agua');
    }
    for (const g of m.groups) if (!L.entries.some(e => e.grp === g)) bad.push('grupo ' + g + ' sin desplegar');
    for (const o of m.objectives.filter(o => o.primary && o.grps))
      for (const g of o.grps) if (!m.groups.includes(g)) bad.push('principal sin su grupo ' + g);
    return bad.map(b => m.type + ' · ' + b);
  }`,
  ctx,
);

// cada escenario, en su propio hilo (tardan unos segundos)
if (!isMainThread) {
  const errs = [];
  for (let seed = 1; seed <= N; seed++) for (const b of ctx.checkSeed(workerData, seed)) errs.push(`s=${seed} ${b}`);
  parentPort.postMessage(errs);
} else {
  const ids = vm.runInContext('SCENARIO_IDS', ctx),
    all = await Promise.all(
      [...ids].map(
        sc =>
          new Promise((ok, ko) =>
            new Worker(new URL(import.meta.url), { workerData: sc }).once('message', ok).once('error', ko),
          ),
      ),
    );
  let fails = 0;
  all.forEach((errs, i) => {
    console.log(`${errs.length ? '✗' : '✓'} ${ids[i]}: ${N} mapas${errs.length ? `, ${errs.length} fallos` : ''}`);
    for (const e of errs.slice(0, 8)) console.log('   ' + e);
    fails += errs.length;
  });
  process.exitCode = fails ? 1 : 0;
}
