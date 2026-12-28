// Prueba de humo: abre el juego en un Chromium sin ventana (WebGL por software) y carga cada misión
// con cada aeronave que la puede volar. Falla si hay errores de JavaScript, si la escena no se
// dibuja, si el bucle no avanza o si una misión no tiene objetivos (salvo el vuelo libre, que no los
// tiene). Uso: npm run smoke (también en .github/workflows/ci.yml, a mano);
// con otro Chromium: CHROME_PATH=/usr/bin/chromium npm run smoke
// → spec.md §20 Herramientas de desarrollo
/* eslint-disable no-undef -- lo de page.evaluate/waitForFunction se ejecuta dentro del juego */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const URL = pathToFileURL(resolve('index.html')).href;
const WAIT = +(process.env.SMOKE_WAIT ?? 2500); // ms de juego por misión
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined, // p. ej. /usr/bin/chromium, en vez del de Playwright
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
let errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => m.type() === 'error' && errors.push(m.text()));

// las misiones y quién puede volarlas, del propio juego
await page.goto(URL);
await page.waitForFunction(() => typeof MISSIONS !== 'undefined');
// (y las misiones aleatorias: en cada escenario, una semilla de cada tipo, con el Apache y un blindado)
const runs = await page.evaluate(() => [
  ...MISSIONS.flatMap(m => (m.aircraft ? [m.aircraft] : ['apache', 'a10', ...GROUND_TYPES]).map(a => [m.id, a, 7])),
  ...SCENARIO_IDS.flatMap(sc =>
    MISSION_TYPES.flatMap(type => {
      let s = 1;
      while (randomMission(sc, s).type !== type && s < 500) s++;
      return [
        [`op-${sc}`, 'apache', s],
        [`op-${sc}`, type === 'asalto' ? 'm1a1' : 'a10', s],
      ];
    }),
  ),
]);

let failed = 0;
for (const [id, a, seed] of runs) {
  errors = [];
  await page.goto('about:blank');
  await page.goto(`${URL}#m=${id}&a=${a}&s=${seed}`);
  let problem = '';
  try {
    await page.waitForFunction(() => typeof MISSION !== 'undefined' && MISSION && !paused, null, { timeout: 15000 });
    const t0 = await page.evaluate(() => missionTime);
    await page.waitForTimeout(WAIT);
    const r = await page.evaluate(() => ({
      t: missionTime,
      calls: renderer.info.render.calls,
      targets: targets.length,
      free: !!MISSION.free, // (el vuelo libre no tiene enemigos)
      dead: S.dead,
    }));
    if (!(r.t > t0)) problem = 'el bucle no avanza';
    else if (!r.calls) problem = 'no se dibuja nada';
    else if (!r.targets && !r.free) problem = 'misión sin objetivos';
    else if (r.dead) problem = 'derribado al empezar';
  } catch (e) {
    problem = 'no arranca: ' + e.message.split('\n')[0];
  }
  if (errors.length) problem ||= errors[0];
  console.log(`${problem ? '✗' : '✓'} ${id} · ${a}${problem ? ' — ' + problem : ''}`);
  if (problem) failed++;
}
await browser.close();
console.log(failed ? `${failed} de ${runs.length} fallan` : `${runs.length} cargas sin errores`);
process.exit(failed ? 1 : 0);
