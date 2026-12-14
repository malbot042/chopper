# Apache · A-10

Juego arcade de ataque aéreo en el navegador, hecho con [three.js](https://threejs.org/).

Pilota un helicóptero **AH-64 Apache** o un avión **A-10 Thunderbolt II**. Cumple misiones en el desierto, la selva y la tundra helada: destruye blindados, antiaéreos y radares, y rescata rehenes.

**▶ Jugar:** https://malbot042.github.io/chopper/

## Aeronaves

| | AH-64 Apache | A-10 Thunderbolt II |
|---|---|---|
| Vuelo | Estacionario, avance y desplazamiento lateral | Ala fija, siempre en movimiento |
| Cañón | M230 de 30 mm | GAU-8 de 30 mm |
| Armas | Hydra 70, Hellfire guiado, racimo | Hydra 70, Maverick guiado, bombas MK-82 |
| Despegue y aterrizaje | En cualquier sitio llano | Solo en la pista, partiendo de parado |
| Rearme | Posado en el helipuerto | Parado en la pista |
| Rescate de rehenes | Sí (hasta 8 a bordo) | No |

En las misiones abiertas a las dos aeronaves puedes cambiar de una a otra en la base (posado en el helipuerto o parado en la pista) con la tecla **T**. La misión sigue donde estaba.

## Misiones

Hay 10 misiones repartidas en tres escenarios. Algunas son exclusivas de una aeronave.

- **Desierto:** Operación Escorpión, Rescate en el desierto, Fuego en la refinería, Caza del convoy.
- **Selva:** Río Negro, La aldea, Nido de víboras.
- **Tundra helada:** Ojo polar, Martillo de hielo, Ventisca.

Cada misión tiene objetivos principales, que hay que cumplir para completarla, y secundarios.

- **Enemigos:** tanques, camiones, antiaéreos, infantería, cuarteles, refinerías y radares; lanzaderas **SAM**, cuyos misiles te persiguen hasta que los desvías con **bengalas (X)**; **helicópteros** que patrullan y, al verte, te rodean y disparan; y **convoyes** que recorren su ruta de ida y vuelta.
- **Progreso:** las misiones cumplidas quedan marcadas en la lista con ✓, el mejor tiempo de cada aeronave y la dificultad superada. Se guardan en el navegador.

- **Campo de batalla:** mide 2,4 × 2,4 km, con varios pueblos, ríos o lagos según el escenario. La base propia está al sur, a más de medio kilómetro del frente.
- **Despliegue aleatorio:** en cada partida los grupos enemigos aparecen en sitios distintos y repartidos por todo el frente.
- **Ficha de la misión:** en el menú, cada misión tiene una ficha con el mapa del despliegue que encontrarás al despegar. Cada grupo aparece con su icono, su nombre y sus unidades. En pleno juego, la tecla O muestra el mismo mapa con el estado real.
- **Objetivo preferente:** en la ficha del menú (antes de despegar) o en el mapa de la tecla O, un clic sobre un grupo enemigo lo marca en azul, también en sus aros del suelo, y un rombo azul lo señala en pantalla (o una flecha en el borde si queda fuera de la vista). El minimapa traza una línea hacia él con el rumbo y la distancia, la brújula muestra una marca azul en ese rumbo y los misiles guiados (Hellfire o Maverick) lo fijan antes que a otros blancos. Otro clic lo quita, y se anula solo cuando el grupo queda destruido.

## Controles

| Tecla | Apache | A-10 |
|---|---|---|
| W / S | Avanzar / frenar | Bajar / subir |
| R / F · AvPág / RePág | Subir / bajar | Acelerar / frenar |
| A / D | Girar | Virar (alabeo) |
| Q / E | Desplazamiento lateral | — |
| Espacio | Disparar el arma seleccionada | Disparar el arma seleccionada |
| Tab · Mayús+Tab | Siguiente / anterior arma | Siguiente / anterior arma |
| X | Bengalas | Bengalas |
| 0 | Cañón | Cañón |
| 1 2 3 | Hydra · Hellfire · racimo | Hydra · Maverick · MK-82 |
| O | Objetivos y mapa de la misión | |
| Clic en el mapa (O) | Marcar un grupo enemigo como objetivo preferente | |
| M | Zoom del minimapa | |
| C | Cámara: persecución / cenital / cenital orientada | |
| T | En la base: cambiar de aeronave y seguir la misión | |
| Z · + − · rueda | Zoom de la cámara | |
| Esc | Pausa y menú | |

**Mando** (Xbox, PlayStation o cualquiera con el mapeo estándar):

| Mando | Apache | A-10 |
|---|---|---|
| Stick izquierdo | Avanzar / frenar y girar | Palanca: cabeceo y viraje |
| Stick derecho | Desplazamiento lateral y subir / bajar | Arriba / abajo: potencia |
| RT | Disparar | Disparar |
| LB / RB | Arma anterior / siguiente | Arma anterior / siguiente |
| A · B · X · Y | Bengalas · cambiar de aeronave · zoom del mapa · cámara | |
| Back · Start | Objetivos · pausa | |
| Cruceta | Zoom de la cámara; en los menús, moverse | |

En los menús: cruceta o stick para moverse, A para aceptar y B para volver.

**Pantalla táctil:** aparecen controles en pantalla al tocarla. El stick de la izquierda hace de W/A/S/D (en el A-10, de palanca). A la derecha están ▲▼ (subir/bajar o potencia), ARMA, BENG y FUEGO, y arriba los botones de cambio de aeronave, cámara, zoom del mapa, objetivos y pausa.

## Opciones

- **Modo CRT:** niveles del 0 al 5.
- **Hora:** amanecer, día, atardecer o noche.
- **Calidad gráfica:** baja, media o alta.
- **Sonido.**
- **Dificultad:** fácil, normal o difícil. Cambia el daño que recibes, la cadencia y la puntería enemigas, la recarga de las lanzaderas SAM y la eficacia de las bengalas.

Las opciones se guardan en el navegador.

## Ejecutar en local

No hace falta compilar ni instalar nada: abre `index.html` en el navegador. three.js va incluido en `vendor/three.min.js`, así que funciona sin conexión.

## Jugar sin conexión

- **Desde los ficheros:** descarga o clona el repositorio y abre `index.html`. No necesita Internet.
- **Desde GitHub Pages:** la primera visita guarda el juego en la caché del navegador con un service worker (`sw.js`). Las siguientes funcionan aunque no haya conexión, y las actualizaciones publicadas se ven en la visita posterior.
- **Como aplicación:** desde Chrome o Edge puedes instalarlo con el botón «Instalar» de la barra de direcciones. Se abre a pantalla completa con su icono.

## Estructura

- `index.html`: HTML y CSS (HUD, menús, modo CRT).
- `vendor/three.min.js`: three.js 0.180 (licencia MIT) como script clásico, con el objeto global `THREE`.
- `sw.js` y `manifest.webmanifest`: modo sin conexión e instalación como aplicación.
- `favicon.ico` e `icons/`: el icono, generado a partir de `icons/icon.svg`.
- `js/`: el juego, repartido por secciones en scripts clásicos que comparten el ámbito global (así funciona abriendo `index.html` con `file://`, sin compilar). `index.html` los carga en este orden:
  `boot` (comprobaciones, manifiesto y service worker, con el índice general en la cabecera), `core` (ajustes, render y escena), `missions`, `terrain`, `aircraft`, `input` (teclado, mando y táctil), `flight`, `fx` (audio y partículas), `targets`, `enemies` (IA, misiles SAM y bengalas), `secondary`, `weapons`, `camera`, `hud`, `daylight`, `menus`, `objectives` y `loop` (bucle principal).
  Lo que un fichero ejecuta al cargar solo puede usar lo definido en los anteriores.
- `tools/sw-version.mjs` y `.githooks/pre-commit`: ponen al día la versión de caché y la lista de ficheros de `sw.js` en cada commit.

Puedes abrir directamente una misión con la URL, por ejemplo `index.html#m=escorpion&a=a10`. Añade `&s=<número>` para repetir siempre el mismo despliegue.

## Formato del código

El juego no necesita instalar nada, pero las herramientas de desarrollo sí (Node.js):

```bash
npm install        # ESLint y Prettier; activa también el hook de git (.githooks)
npm run format     # formatea con Prettier (.prettierrc.json)
npm run lint       # revisa con ESLint (eslint.config.js)
npm run check      # las dos comprobaciones, sin cambiar nada
```

ESLint da a cada fichero de `js/` como globales los nombres declarados en los demás, así que avisa de cualquier variable sin definir.

**Versión de caché automática:** en cada commit, el hook `pre-commit` ejecuta `tools/sw-version.mjs`, que calcula un hash del contenido de los ficheros que carga el juego, lo pone como `VERSION` en `sw.js` y añade `sw.js` al commit. Así, quien juegue desde GitHub Pages recibe la versión nueva en la siguiente visita. Si clonas el repositorio sin `npm install`, actívalo con `git config core.hooksPath .githooks`.
