# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Juego arcade de ataque aéreo en el navegador (three.js) con tres aeronaves: AH-64 Apache, A-10 y F-14. Código, comentarios, commits y documentación en **español**.

## Comandos

No hay compilación: el juego se ejecuta abriendo `index.html` (también con `file://`).

```bash
npm install          # ESLint, Prettier, Playwright y activa el hook (.githooks)
npm run format       # Prettier sobre main.css, js, sw.js, tools
npm run lint         # ESLint
npm run check        # formato + ESLint + que spec.md esté al día + prueba de los mapas (no cambia nada)
npm run maps         # prueba de los mapas aleatorios en Node, sin navegador (MAPS_N semillas por escenario)
npm run refs         # regenera las líneas «> Código:» de spec.md
npm run sw           # recalcula VERSION y FILES de sw.js (lo hace el pre-commit)
npm run smoke        # prueba de humo: cada misión × aeronave en Chromium sin ventana (pesada)
npm run capturas     # regenera las imágenes de docs/capturas/ (las enlaza docs/HOWTO.md) en Chromium sin ventana (pesado)
npm run teclado      # regenera docs/teclado-mando.svg y docs/keyboard-command.svg desde js/cmdkeys.js
```

No hay tests unitarios. Para la prueba de humo con otro Chromium: `CHROME_PATH=/usr/bin/chromium npm run smoke`; `SMOKE_WAIT` (ms por misión) acorta o alarga cada carga.

La CI (`.github/workflows/ci.yml`) está desactivada: solo se lanza a mano (`workflow_dispatch`). Pasa `npm run check`, comprueba que `sw.js` esté al día y la prueba de humo; no publica nada. GitHub Pages sirve la rama `main` tal cual (despliegue por defecto desde la rama, con `.nojekyll`): cada push a `main` se publica sin más comprobación que el hook.

## spec.md es la especificación

`spec.md` describe el juego entero tal y como está (cifras incluidas) para poder rehacerlo sin ver el código. **Todo cambio de comportamiento se refleja ahí**, en su sección.

- El código cita las secciones con comentarios `// → spec.md §N Título` (en `index.html`, `<!-- → spec.md … -->`). El número **y** el título deben coincidir exactamente con un encabezado `##`/`###`, o `npm run check` falla.
- Las líneas `> Código:` bajo cada sección las genera `npm run refs` a partir de esos comentarios: no se editan a mano. Tras añadir o mover comentarios, ejecuta `npm run refs`.
- La ayuda del juego (`HELP` en `js/menus.js`) y los textos en inglés (`js/i18n.js`) también deben acompañar a los cambios visibles.
- Las teclas del modo Mando están dibujadas a partir de `js/cmdkeys.js` (AYUDA › TECLADO y `docs/teclado-mando.svg`): al cambiar una tecla del Mando, actualiza ese fichero y ejecuta `npm run teclado`. La guía `docs/HOWTO.md` (cómo jugar), las fichas de cada vehículo (`docs/apache.md`, `docs/a10.md`, `docs/tomcat.md`, `docs/abrams.md`, `docs/bradley.md`: manejo, cifras y armamento) y `docs/MISIONES.md` (cómo funcionan las misiones y el entrenamiento y cómo se comportan las unidades amigas y enemigas) se escriben a mano: al cambiar ese comportamiento, actualízalas también.

## Arquitectura

- **Scripts clásicos con ámbito global compartido**, sin módulos ni bundler. `index.html` carga `vendor/three.min.js` y luego `js/*.js` en un orden fijo (listado en spec.md §2). Lo que un fichero ejecuta *al cargar* solo puede usar lo declarado en los anteriores; dentro de funciones llamadas en tiempo de juego se puede usar cualquier global. `eslint.config.js` da a cada fichero como globales los nombres declarados en los demás, así que un nombre mal escrito entre ficheros no siempre lo detecta ESLint.
- **Una partida = una carga de página.** La misión, el vehículo y el despliegue van en el hash (`#m=<misión>&a=<apache|a10|f14|m1a1|m2>&s=<semilla>`). `js/missions.js` los lee al cargar (`AIRCRAFT`, `PLANE`, `GROUND`, `F14`, `MISSION`, `SC`). `startMission()` (`js/menus.js`) cambia el hash y recarga. Sin `m=` se queda en el menú de título.
- **El vehículo cambia en caliente (tecla T)**: menú en `js/menus.js` (página `swap`) → `swapAircraft()` en `js/objectives.js` (`cmdSwap` en `js/command.js` con el modo Mando; `freeSwap` en el vuelo libre, y la que dejas vuelve sola a la base: `js/ferry.js`) → `setVehicle(tipo)` (`js/missions.js`), sin recargar. `AIRCRAFT`, `PLANE`, `GROUND` y `F14` son `let`: **todo lo que dependa del vehículo y se calcule al cargar** (constantes, modelos, lienzos, textos) va dentro de `onVehicle(() => …)`, que se ejecuta en el acto y en cada cambio, en el orden de carga. Los modelos del jugador, uno por tipo, en `vehKits` (`js/aircraft.js`, `js/armor.js`), y `setBodyModel` los cambia dentro de `body`.
- **Bucle** (`js/loop.js`): simulación a paso fijo de 1/120 s (`step`, `gearStep`, `fuelStep`, `weaponsStep`, `enemiesStep`…) y, una vez por fotograma, efectos, cámara y HUD; el panel 2D se redibuja a ~30 fps.
- **Estado del jugador**: el objeto `S` (`js/flight.js`): posición, velocidad, blindaje, combustible, `dead`, `autorot`… `engine()` (`js/enemies.js`) da el factor de potencia (daños, autorrotación, sin combustible). `respawn()` (`js/enemies.js`) reinicia la aeronave; el rearme/repostaje está en `weaponsStep` (`js/weapons.js`).
- **IA enemiga**: cada unidad actúa en `enemiesStep` (`js/enemies.js`); la coordinación entre ellas (red de alerta, radar, refuerzos, coberturas, parejas de helicópteros) está en `js/tactics.js` (`tacticsStep`, `spotted`, `enemyLost`). El estado de alerta de cada unidad (`t.alert`, `t.alertPos`) e `intel` siguen tal cual en el relevo (no se recarga).
- **Interfaz**: el panel inferior son lienzos 2D HiDPI (`hiDPI()` en `js/hud.js`): instrumentos en `js/hud.js`, gases/tren/combustible/RWR/radar en `js/sensors.js`, armamento y daños en `js/cockpit.js`. Los avisos de arriba (`toast`, `js/hud.js`) siguen una lista de prioridad fija (spec.md §13.2). Los estilos están en `main.css`.
- **Menús** (`js/menus.js`): `pages()` devuelve las páginas como `{ title, items: [[etiqueta, acción, clase?, ←→?]], html }`; `openMenu(modo, página)` / `go(página, foco)` / `closeMenu()`.
- **Idioma** (`js/i18n.js`): el texto español es la clave. `tr()` traduce textos fijos; `trMsg()` traduce los avisos enteros, por tramos separados por ` · ` o con `EN_PATTERNS` (regex) si llevan números o teclas. Al añadir un texto visible, añade su traducción en `EN` o un patrón.
- **Ajustes** en `localStorage` (`settings`, `js/core.js`); récords y opciones del entrenamiento también van ahí.
- **Sin conexión**: `sw.js` precachea los ficheros que enlaza `index.html`. `tools/sw-version.mjs` (hook `pre-commit`) recalcula `VERSION` y `FILES` y añade `sw.js` al commit; un fichero nuevo enlazado desde `index.html` entra solo en la lista.
