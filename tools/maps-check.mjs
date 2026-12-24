// Prueba de los mapas aleatorios, sin navegador: carga js/missions.js en un contexto de Node y, para
// cientos de semillas por escenario, genera el mapa (genMap), la misión (randomMission) y su despliegue
// (layoutMission) y comprueba que nada se solapa: pueblos entre sí, con la carretera y con el agua;
// unidades enemigas fuera de pueblos, agua y límites; cada grupo de la misión desplegado; las posiciones
// estratégicas, al menos cuatro, en tierra y fuera de los pueblos.
// Uso: node tools/maps-check.mjs (MAPS_N=semillas por escenario; 300 por defecto). Sale con 1 si falla.
// → requirements.md §20 Herramientas de desarrollo
import vm from 'node:vm';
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
    if (TOWNS.length < 4) bad.push('solo ' + TOWNS.length + ' pueblos');
    TOWNS.forEach((t, i) => {
      if (Math.abs(t.x - BASE0.x) < t.hw) bad.push('pueblo ' + i + ' sobre la carretera');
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
    for (const e of L.entries) {
      if (e.grp === 'road') continue; // (los camiones van por la carretera)
      const where = e.grp + '/' + e.kind + ' (' + Math.round(e.x) + ', ' + Math.round(e.z) + ')';
      if (Math.abs(e.x) > HALF || Math.abs(e.z) > HALF) bad.push(where + ' fuera del mapa');
      if (e.z > ENEMY_MAX_Z + 60) bad.push(where + ' al sur del frente');
      if (inTown(e.x, e.z, 0)) bad.push(where + ' en un pueblo');
      if (waterAt(S, e.x * S.mx, e.z, 0)) bad.push(where + ' en el agua');
    }
    for (const g of m.groups) if (!L.entries.some(e => e.grp === g)) bad.push('grupo ' + g + ' sin desplegar');
    // las posiciones estratégicas (§8.8): al menos cuatro, en tierra y fuera de los pueblos
    if (L.posts.length < 4) bad.push('solo ' + L.posts.length + ' posiciones');
    for (const q of L.posts) {
      const where = 'posición (' + Math.round(q.x) + ', ' + Math.round(q.z) + ')';
      if (inTown(q.x, q.z, 20)) bad.push(where + ' en un pueblo');
      if (waterAt(S, q.x * S.mx, q.z, 20)) bad.push(where + ' en el agua');
    }
    for (const o of m.objectives.filter(o => o.primary && o.grps))
      for (const g of o.grps) if (!m.groups.includes(g)) bad.push('principal sin su grupo ' + g);
    return bad.map(b => m.type + ' · ' + b);
  }`,
  ctx,
);

let fails = 0;
for (const sc of vm.runInContext('SCENARIO_IDS', ctx)) {
  const errs = [];
  for (let seed = 1; seed <= N; seed++) for (const b of ctx.checkSeed(sc, seed)) errs.push(`s=${seed} ${b}`);
  console.log(`${errs.length ? '✗' : '✓'} ${sc}: ${N} mapas${errs.length ? `, ${errs.length} fallos` : ''}`);
  for (const e of errs.slice(0, 8)) console.log('   ' + e);
  fails += errs.length;
}
process.exit(fails ? 1 : 0);
