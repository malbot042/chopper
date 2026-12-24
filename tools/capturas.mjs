// Capturas de pantalla para docs/CAPTURAS.md: abre el juego en un Chromium sin ventana (WebGL por
// software, como la prueba de humo) y fotografía los menús, las aeronaves y los vehículos, las cámaras,
// el armamento, los mapas y los modos de juego. Escribe las imágenes en docs/capturas/ y el índice en
// docs/CAPTURAS.md. Uso: npm run capturas (pesado: unos minutos); con otro Chromium,
// CHROME_PATH=/usr/bin/chromium npm run capturas
// → requirements.md §20 Herramientas de desarrollo
/* eslint-disable no-undef -- lo de page.evaluate/waitForFunction se ejecuta dentro del juego */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

const URL = pathToFileURL(resolve('index.html')).href;
const OUT = 'docs/capturas';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('  error JS:', String(e)));

// ajustes de partida: normal, de día, sin pausa en el mapa, en español
// (sin calidad automática: con WebGL por software la bajaría y lo avisaría en pantalla)
const BASE_SETTINGS = { diff: 1, time: 1, mapPause: false, lang: 'es', autoQ: false };
// la lista del documento: secciones con sus capturas [fichero, título, texto]
const doc = [];
let section = null;
const sec = (title, intro = '') => doc.push((section = { title, intro, shots: [] }));
let n = 0;
async function shot(title, text = '') {
  // sin los avisos de arriba (el toast), y con el objetivo de tierra elegido (toward) aunque al llegar los
  // cazas el juego los haya marcado como preferentes
  await page.evaluate(() => {
    if (typeof msgT !== 'undefined') msgT = 0;
    if (window.capSite != null && MISSION && prefSite !== window.capSite) setPref(window.capSite);
  });
  await page.waitForTimeout(150);
  const file = `${String(++n).padStart(2, '0')}-${title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.jpg`;
  await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 82 });
  section.shots.push({ file, title, text });
  console.log(`✓ ${file}`);
}
const wait = ms => page.waitForTimeout(ms);

// carga una partida (o el menú de título, sin hash) con los ajustes dados
async function load(hash = '', patch = {}) {
  await page.goto('about:blank');
  await page.goto(hash ? `${URL}#${hash}` : URL);
  // los ajustes de la captura: si no son esos, se guardan y se recarga
  await page.waitForFunction(() => typeof settings !== 'undefined');
  const want = { ...BASE_SETTINGS, ...patch };
  if (await page.evaluate(w => Object.entries(w).some(([k, v]) => settings[k] !== v), want)) {
    await page.evaluate(w => {
      Object.assign(settings, w);
      localStorage.setItem('apache-a10:settings', JSON.stringify(settings));
    }, want);
    await page.reload();
  }
  if (hash)
    await page.waitForFunction(() => typeof MISSION !== 'undefined' && MISSION && !paused, null, { timeout: 20000 });
  else
    await page.waitForFunction(() => typeof menuMode !== 'undefined' && menuMode === 'title', null, { timeout: 20000 });
  await wait(1500);
}
// la aeronave en el aire (alt m sobre el suelo, a speed m/s; los blindados, quietos)
const air = (alt, speed = 0) =>
  page.evaluate(
    ([alt, speed]) => {
      if (GROUND) return;
      S.onGround = false;
      S.pos.y = groundHeightAt(S.pos.x, S.pos.z, 0) + alt;
      S.vy = 0;
      if (PLANE) {
        S.speed = speed;
        if (gear.down) toggleGear();
      }
    },
    [alt, speed],
  );
const js = (f, arg) => page.evaluate(f, arg);
// a dist m del objetivo preferente (o del enemigo vivo más cercano), de cara a él y a alt m del suelo
const toward = (dist, alt, speed = 0) =>
  page.evaluate(
    ([dist, alt, speed]) => {
      // (el complejo de tierra más cercano, como objetivo preferente: así lo marcan el HUD y tu mapa)
      const ground = targets.filter(
        t => t.alive && !t.fighter && t.site != null && !['helicóptero', 'soldado', 'rehén'].includes(t.kind),
      );
      if (!ground.length) return;
      const near = ground.reduce((a, t) =>
        t.group.position.distanceTo(S.pos) < a.group.position.distanceTo(S.pos) ? t : a,
      );
      window.capSite = near.site;
      if (prefSite !== near.site) setPref(near.site);
      const list = prefUnits().length ? prefUnits() : [near];
      const x = list.reduce((a, t) => a + t.group.position.x, 0) / list.length,
        z = list.reduce((a, t) => a + t.group.position.z, 0) / list.length,
        dx = x - S.pos.x,
        dz = z - S.pos.z,
        d = Math.hypot(dx, dz) || 1;
      S.pos.x = x - (dx / d) * dist;
      S.pos.z = z - (dz / d) * dist;
      S.yaw = Math.atan2(-dx, -dz);
      if (GROUND) S.tyaw = S.yaw;
      S.pos.y = groundHeightAt(S.pos.x, S.pos.z, 0) + (GROUND ? 0 : alt);
      if (!GROUND) {
        S.onGround = false;
        S.vy = 0;
        if (PLANE) {
          S.speed = speed;
          if (gear.down) toggleGear();
        }
      }
    },
    [dist, alt, speed],
  );
// tu mapa o la vista de mando: entre tu unidad y el objetivo preferente, abarcando los dos
const frameMap = () =>
  page.evaluate(() => {
    if (window.capSite != null && prefSite !== window.capSite) setPref(window.capSite);
    const p = prefPoint() ? prefUnits()[0].group.position : null;
    if (!p) return;
    const d = Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
    cmdCam.tx = cmdCam.x = (p.x + S.pos.x) / 2;
    cmdCam.tz = cmdCam.z = (p.z + S.pos.z) / 2;
    cmdCam.tdist = cmdCam.dist = Math.max(500, d * 1.1);
  });
const fire = async ms => {
  await js(() => vkeys.add('Space'));
  await wait(ms);
  await js(() => vkeys.delete('Space'));
};

// misión aleatoria de cada tipo: la primera semilla que lo da en ese escenario
await load();
const seedOf = (sc, type) =>
  js(
    ([sc, type]) => {
      let s = 1;
      while (randomMission(sc, s).type !== type && s < 500) s++;
      return s;
    },
    [sc, type],
  );

// ---------------------------------------------------------------- menús
sec('Menús', 'Todo se maneja con el teclado (↑ ↓ eligen, ← → ajustan, Intro acepta, Esc vuelve), el ratón o el mando.');
await shot(
  'Menú principal',
  'Misiones, entrenamiento, vuelo libre, opciones, ayuda y teclado, sobre la base con la cámara girando.',
);
await js(() => go('missions'));
await wait(400);
await shot('Misiones: escenario', 'Desierto, selva o Pacífico; la misión se sortea al empezar y nunca se repite.');
await js(() => {
  misScenario = 'desierto';
  go('misac');
});
await wait(400);
await shot('Misiones: vehículo', 'Las tres aeronaves despegan y los dos blindados salen en marcha.');
await js(() => go('training'));
await wait(400);
await shot('Entrenamiento', 'Uno por vehículo: aire-aire, ataque, apoyo y combate terrestre.');
await js(() => go('free'));
await wait(400);
await shot('Vuelo libre', 'Sin objetivos ni enemigos.');
await js(() => go('options'));
await wait(400);
await shot('Opciones', 'Dificultad, hora del día, idioma, calidad, sonido, controles…');
await js(() => go('help'));
await wait(400);
await shot('Ayuda', 'La ayuda del juego, por apartados.');
await js(() => go('keys'));
await wait(400);
await shot('Teclado', 'Todas las teclas, que se pueden cambiar.');

// ---------------------------------------------------------------- aeronaves y vehículos
sec('Aeronaves y vehículos', 'Cinco vehículos, cada uno con su modelo, su física y su armamento.');
const VEH = [
  [
    'apache',
    'AH-64 Apache',
    'Helicóptero de ataque: cañón, cohetes Hydra 70 y misiles Hellfire; mira del tirador (TADS).',
  ],
  ['a10', 'A-10 Thunderbolt II', 'Avión de apoyo cercano: cañón GAU-8, cohetes, misiles Maverick y bombas Mk-82.'],
  ['f14', 'F-14 Tomcat', 'Caza: cañón M61 y misiles aire-aire AIM-9, AIM-7 y AIM-54.'],
  ['m1a1', 'M1A1 Abrams', 'Carro de combate: cañón de 120 mm (APFSDS y HEAT), coaxial y ametralladora M2.'],
  ['m2', 'M2 Bradley', 'Vehículo de combate: cañón Bushmaster de 25 mm, misil TOW y coaxial.'],
];
for (const [a, name, text] of VEH) {
  await load(`m=libre-desierto&a=${a}&s=3`);
  await air(35, 70);
  await js(() => (camMode = 2));
  await wait(1800);
  await shot(name, text);
  await js(() => (camMode = CAM_NAMES.length - 1));
  await wait(900);
  await shot(
    `${name}: cabina`,
    a.startsWith('m') ? 'Desde la cúpula del jefe de carro.' : 'Desde el puesto del piloto.',
  );
}

// ---------------------------------------------------------------- cámaras
sec('Cámaras', 'C cambia de cámara (Mayús + C, la anterior); Z acerca y Mayús + Z aleja.');
await load('m=libre-selva&a=apache&s=3');
await air(40);
for (const [m, t, x] of [
  [0, 'Cámara cenital', 'Desde arriba, con el norte arriba.'],
  [1, 'Cámara orientada', 'Desde arriba, girando con el rumbo.'],
  [2, 'Cámara de persecución', 'Detrás de la aeronave.'],
]) {
  await js(m => (camMode = m), m);
  await wait(1500);
  await shot(t, x);
}

// ---------------------------------------------------------------- armamento
sec('Armamento', 'º cambia de arma (o 0–3), Espacio dispara. Las miras rojas del HUD marcan dónde impacta cada arma.');
const seedAtk = await seedOf('desierto', 'ataque');
for (const [a, name] of VEH) {
  await load(`m=op-desierto&a=${a}&s=${seedAtk}`);
  await js(() => (camMode = 2));
  const names = await js(() => [GUN_NAME, ...ROCKETS.map(r => r.name)]);
  for (let i = 0; i < names.length; i++) {
    await js(i => {
      selectWeapon(i);
      Object.assign(ammo, AMMO_MAX);
    }, i);
    await toward(a === 'f14' ? 700 : a === 'a10' ? 450 : 300, a === 'a10' ? 60 : 35, 75);
    await wait(1200);
    await fire(i === 0 ? 500 : 300);
    await wait(i === 0 ? 100 : 400);
    await shot(`${name}: ${names[i]}`);
  }
}
await load(`m=op-desierto&a=apache&s=${seedAtk}`);
await toward(500, 35);
await wait(800);
await js(() => toggleGunner());
await wait(1500);
await shot('Apache: mira del tirador (TADS)', 'B la abre; las flechas apuntan mientras WASD sigue pilotando.');
await load(`m=op-desierto&a=m1a1&s=${seedAtk}`);
await toward(350, 0);
await wait(800);
await js(() => toggleGunner());
await wait(1500);
await shot('M1A1: mira del tirador', 'B la abre; las flechas mueven la torreta y el cañón.');

// ---------------------------------------------------------------- misiones y mapas
sec(
  'Misiones y mapas',
  'Cuatro tipos de misión, cada uno con su objetivo principal. O abre tu mapa: el campo de batalla en 3D, con los objetivos, el preferente y el punto de referencia (M).',
);
const TYPES = [
  ['asalto', 'desierto', 'Asalto', 'Las tropas propias toman la base enemiga.'],
  ['rescate', 'selva', 'Rescate', 'Despeja la zona para que el Black Hawk saque a los rehenes.'],
  ['ataque', 'pacifico', 'Ataque', 'Una refinería, un puesto de mando o un convoy.'],
  ['aire', 'desierto', 'Superioridad aérea', 'Tres oleadas de cazas y sus helicópteros.'],
];
for (const [type, sc, name, text] of TYPES) {
  const s = await seedOf(sc, type);
  await load(`m=op-${sc}&a=apache&s=${s}`);
  await js(() => (camMode = 2));
  await toward(450, 50);
  await wait(1800);
  await shot(`${name}: en vuelo`, `${text} (${sc === 'pacifico' ? 'Pacífico' : sc}).`);
  await js(() => openMap());
  await frameMap();
  await wait(2500);
  await shot(`${name}: tu mapa`, 'Tu mapa (O), con la brújula de objetivos y el minimapa.');
}
await js(() => {
  closeMap();
  openCmd();
});
await frameMap();
await wait(2500);
await shot('Vista de mando', 'Y: tu fuerza (3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14) a tus órdenes.');

// ---------------------------------------------------------------- entrenamiento y noche
sec('Entrenamiento y noche');
await load('m=entreno-apache-selva&a=apache&s=3');
await toward(350, 35);
await wait(1500);
await shot('Entrenamiento: apoyo con el Apache', 'Grupos enemigos sin fin; I abre sus opciones.');
await js(() => openMenu('pause', 'train'));
await wait(500);
await shot('Opciones del entrenamiento', 'Activos a la vez, munición y blindaje infinitos…');
await load(`m=op-desierto&a=apache&s=${seedAtk}`, { time: 3 });
await toward(400, 35);
await js(() => (camMode = 2));
await wait(1500);
await shot('De noche', 'H enciende las luces: te ven antes, pero ves más.');
await js(() => toggleNvg());
await wait(800);
await shot('Visión nocturna', 'N: visión nocturna (verde).');
await js(() => {
  toggleNvg();
  toggleFlir();
});
await wait(800);
await shot('Cámara térmica (FLIR)', 'V: cámara térmica.');

// ---------------------------------------------------------------- pausa
sec('Pausa');
await load(`m=op-selva&a=a10&s=3`);
await js(() => openMenu('pause'));
await wait(500);
await shot('Menú de pausa', 'Esc: objetivos, cambiar de aeronave, opciones, ayuda…');
await js(() => go('swap', swapFocus()));
await wait(500);
await shot('Cambiar de aeronave', 'T: la que dejas vuelve sola a la base.');

await browser.close();

// ---------------------------------------------------------------- el documento
const slug = t =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 -]/g, '')
    .trim()
    .replace(/ /g, '-');
let md = `# Capturas de pantalla

Generadas con \`npm run capturas\` (tools/capturas.mjs), en dificultad normal y a 1280 × 720.

## Índice

`;
doc.forEach((s, i) => {
  md += `${i + 1}. [${s.title}](#${slug(s.title)})\n`;
  for (const c of s.shots) md += `   - [${c.title}](#${slug(c.title)})\n`;
});
for (const s of doc) {
  md += `\n## ${s.title}\n\n${s.intro ? s.intro + '\n\n' : ''}`;
  for (const c of s.shots)
    md += `### ${c.title}\n\n${c.text ? c.text + '\n\n' : ''}![${c.title}](capturas/${c.file})\n\n`;
}
writeFileSync('docs/CAPTURAS.md', md.trimEnd() + '\n');
console.log(`docs/CAPTURAS.md: ${n} capturas`);
