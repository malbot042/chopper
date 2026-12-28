# Apache · A-10 — Requisitos para crear el juego desde cero

Este documento describe el juego **tal y como está ahora**: plataforma, mundo, aeronaves, armas,
enemigos, aliados, misiones, modos, controles, interfaz, opciones y herramientas. Con él se debería
poder reconstruir el juego sin ver el código. Las cifras son las del código actual (unidades del
juego: metros y segundos; 1 unidad de los modelos ≈ 1,5 m).

---

## 1. Visión general

- Juego **arcade de ataque aéreo en 3D** para el navegador.
- Tres aeronaves pilotables:
  - **AH-64 Apache:** helicóptero de ataque a tierra.
  - **A-10 Thunderbolt II:** avión de apoyo cercano.
  - **F-14 Tomcat:** caza de combate aéreo.
- Dos blindados conducibles (§4.6), integrados igual que las aeronaves (misiones, relevo con T, entrenamiento y vuelo libre):
  - **M1A1 Abrams:** carro de combate.
  - **M2 Bradley:** vehículo de combate de infantería.
- Tres escenarios: **desierto**, **selva** y **Pacífico** (una isla con un portaaviones como base). El mapa de cada partida se genera con su semilla: nunca es igual.
- Modos:
  - **Misiones:** aleatorias: eliges el escenario y se sortean el tipo (asalto, rescate, ataque o superioridad aérea), sus defensas y el mapa.
  - **Entrenamiento:** uno por aeronave (o blindado) y escenario.
  - **Vuelo libre:** cualquier escenario con cualquier aeronave o blindado.
- Idiomas: español (el del código y los datos) e inglés.
- Funciona sin conexión y se puede instalar como aplicación (PWA).

---

## 2. Plataforma y requisitos técnicos

> Código: `js/boot.js`, `js/core.js` (`settings`, `gpuNoticeEl`), `js/loop.js`

- **Motor:** three.js 0.180, incluido en `vendor/three.min.js` como script clásico (objeto global `THREE`). No depende de CDN.
- **Scripts y arranque:**
  - Sin compilación ni módulos: scripts clásicos `js/*.js` que comparten el ámbito global, cargados en un orden fijo desde `index.html`.
  - Debe funcionar abriendo `index.html` con `file://`.
  - Lo que un fichero ejecuta al cargar solo puede usar lo definido en los anteriores.
  - Los estilos de la página (panel, avisos, menús, mapa y controles táctiles) están en `main.css`, enlazado desde `index.html`; el HTML no lleva `<style>`.
- **Orden de carga:** `boot`, `core`, `i18n`, `missions`, `terrain`, `routes`, `aircraft`, `armor`, `tads`, `input`, `flight`, `mech`, `fx`, `radio`, `targets`, `enemies`, `fighters`, `secondary`, `carrier`, `blackhawk`, `events`, `tactics`, `freeflight`, `civilians`, `weapons`, `basedefense`, `landing`, `outposts`, `ferry`, `wingman`, `support`, `cmdkeys`, `command`, `camera`, `hud`, `cockpit`, `sensors`, `daylight`, `weather`, `menus`, `objectives`, `flir`, `mapwin`, `airhud`, `loop`.
- **Referencias en el código:** cada fichero y cada apartado importante llevan un comentario `// → spec.md §N Título` con la sección de este documento que describe lo que hace.
- **Referencias a la implementación:** bajo cada sección, una línea `> Código:` indica los ficheros (y, entre paréntesis, las funciones o constantes) donde está implementada. Esas líneas las genera `npm run refs` (§20): no se editan a mano.
- **Arranque (`boot.js`):**
  - Si falta three.js, muestra un aviso centrado.
  - Servido por http(s), añade el manifiesto y registra el service worker.
- **Render (`core.js`):**
  - `WebGLRenderer` con sombras activadas y `powerPreference: 'high-performance'`.
  - El antialiasing depende de la calidad y solo cambia al recargar.
  - Si no se puede crear el contexto WebGL, se prueba otra vez de la forma más sencilla (sin antialias y con la GPU que elija el navegador; la sesión sigue con menos carga, abajo). Si tampoco (p. ej., Chrome lo bloquea un par de minutos tras varios fallos de la GPU), aviso a pantalla completa (español o inglés) con botón RECARGAR y recarga automática cada 20 s.
  - Si se pierde el contexto con el juego en marcha (el navegador reinicia su proceso de la GPU, a menudo por falta de memoria gráfica), se pausa y sale un aviso con el mismo botón: «Se han perdido los gráficos. Se recuperan solos en unos segundos y la partida sigue, con menos calidad…». Al recuperarse, el aviso se quita solo, la partida sigue donde estaba (sin recargar) y, el resto de la sesión, con **menos carga para la GPU**: la sombra del sol, de 1024 como mucho, y la calidad automática (§18) al menos en su primer escalón (resolución ×0,8), aunque esté desactivada. No cambia el ajuste guardado.
  - Cámara en perspectiva: 50° de campo de visión, plano cercano 0,5 m y plano lejano ajustado a cada vista.
  - Luz hemisférica, más una luz direccional (el sol) con sombras en un volumen de ±110 m. El sol sigue a la aeronave para que la sombra llegue siempre.
- **Bucle principal (`loop.js`):**
  - Simulación a **paso fijo de 1/120 s**; dt por fotograma limitado a 0,1 s.
  - Cada paso, en este orden: vuelo, armas, defensa de la base, enemigos, rehenes, Black Hawk, tropas propias, flota en regreso, pareja, eventos y civiles.
  - Una vez por fotograma: efectos, meteorología, radio, cámara, HUD y render.
  - En pausa no se redibuja (salvo cuando se pide un fotograma).
  - El menú principal muestra de fondo la base, con la cámara girando a 30 fps.
- **Persistencia en `localStorage`:**
  - `apache-a10:settings`: opciones y teclas.
  - `apache-a10:progress`: récords.
- **Parámetros de URL (hash):**
  - `#m=<misión>`: sin él se muestra el menú principal.
  - `&a=<apache|a10|f14|m1a1|m2>`: la aeronave o el blindado.
  - `&s=<semilla>`: semilla de la partida: la misión aleatoria, el mapa y el despliegue.
  - El menú pone el hash y recarga la página. El relevo (T, §8.3) no recarga: solo cambia `a=` en el hash (`history.replaceState`), para que al recargar se siga con el mismo vehículo.

---

## 3. Mundo

### 3.1 Coordenadas y tamaños

> Código: `js/missions.js`, `js/terrain.js` (`roadMat`, `rwMat`, `obstacles`)
- **El mundo no tiene límites:** se vuela y se conduce en cualquier dirección y el terreno se genera según avanzas (§3.7). El origen está en el centro del frente.
- El morro de las aeronaves apunta a −Z, que es el norte.
- **Frente:** el cuadrado central de 4800 × 4800 m (`WORLD`), el que se genera entero al cargar y el que enseñan los mapas. La misión ocurre en él, entre las dos bases: las ciudades, por todo él (x ±1900, `FRONT_X`; z desde −2150, `FRONT_N`) y el enemigo, en el corredor entre las dos bases: a 1000 m como mucho de la recta que las une (`FRONT_W`).
- **Base propia:** al sur, en z = 1980; en tierra, su x se sortea en cada mapa entre −1300 y 1300 (`mapFrame`, §3.2); en el Pacífico, el portaaviones en x = 36. Nada enemigo se despliega al sur de z = 1460 (`ENEMY_MAX_Z`).
- **Base enemiga:** al norte y a un lado, a una distancia que sortea el mapa, de **3700 a 4400 m** de la propia (`BASE_DIST`) (§3.6).
- **Zona segura:** dentro de 150 m de la base el enemigo no dispara.
- **Suelo visible:** un plano de 12 000 m con textura repetida que sigue a la cámara a saltos de 300 m (múltiplo de la textura: no se nota).
- **Ciudades y pueblos:** de 12 a 16 (en la isla, de 5 a 9), decorados y con colisión; su sitio y tamaño los genera el mapa de cada partida (§3.2) y cómo son, en §3.8.
- **Torre y depósitos:** una torre alta (6 × 6 × 22 m) y una fila de cuatro depósitos cilíndricos (3 m de radio, 6 de alto, cada 8 m), cada una en un sitio del frente que sortea el mapa (§3.2).
- **Carretera:**
  - La **principal** va de norte a sur sin fin (8 m de ancho, línea discontinua y postes de la luz cada 48 m a un lado, de decorado). No pasa por las bases, sino **junto a la ciudad de cada una**, por el lado contrario a la base, y cruza el frente en diagonal entre las dos con tres ondas que sortea cada mapa (amplitud 30–90, 6–18 y 150–420 m —la última, 60–200 en la isla—; periodo angular 260–420, 90–150 y 520–900 m), que se apagan cerca de esas dos ciudades (las dos primeras, a menos de 300 m; la larga, a menos de 900) (`roadU`, `roadX`). No se acerca a menos de 250 m de las bases ni se tuerce más de 56°, y cruza el río una sola vez (`frameOk`: se prueban sitios y curvas hasta que vale).
  - En la isla va de la playa a la ciudad de la base enemiga.
  - **Carreteras secundarias** (asfalto de 6 m, sin líneas, en curva: un arco al azar de hasta 90 m): la **entrada de cada base** con la avenida de su ciudad; cada pueblo con la principal (si está a menos de 700 m; si no, el 30 % de las veces); los pueblos entre sí (cada uno con el más cercano de los ya unidos y, la mitad de las veces, con cada uno de los tres más cercanos), así que hay **varias rutas** de una base a la otra; y con las ciudades de fuera del frente (§3.7). Un enlace que cruzaría el mar, un lago, otro pueblo o una base, o que iría pegado a la principal más de 110 m, no se hace. Como las pistas de tierra, aplanan el relieve y no tienen árboles encima; las del frente salen en el minimapa y en los mapas (`roadSegs`).
  - Si hay río, la principal tiene un puente con barandillas donde lo cruza (`BRIDGE`, orientado como ella); las secundarias tienen los suyos, más estrechos (§3.9).
- **Pista** (la propia; la enemiga, §3.6):
  - En tierra: 360 × 14 m, a 100 m de la base, con líneas centrales y marcas de umbral.
  - En el Pacífico, la pista es la cubierta del portaaviones.

### 3.2 Escenarios

> Código: `js/armor.js` (`BRIDGE_IN`), `js/enemies.js`, `js/flight.js` (`hardHeightAt`), `js/missions.js` (`TOWER`, `ROAD`, `ISLAND`, `mapFrame`, `genMap`), `js/secondary.js` (`FORT_GRPS`), `js/terrain.js` (`TRACK_W`, `ROAD2_W`, `TER_MAX`, `reliefImg`, `vegTileMesh`), `js/weapons.js`
| Escenario | Suelo | Vegetación | Agua | Otros |
|---|---|---|---|---|
| Desierto | arena `#c9b07a` | 800 palmeras* | — | — |
| Selva | verde `#4f6b33` | 2200 árboles de selva (escala ×1,25)* | río serpenteante, sin fin | — |
| Pacífico | mar `#2a6f8f` | 1300 palmeras* | océano alrededor de la isla | portaaviones, playa, defensa de alcance reducido |
| Ártico | nieve `#e3e9ec` | 2000 pinos con la punta nevada* | de 8 a 11 lagos helados | tormenta: ventisca; cazas Su-30 y Su-35 |

\* `vegN`: en el frente se plantan 2,4 veces más (`FRONT_K`); fuera, §3.7.

- **Colores propios de cada escenario:** cielo, color del suelo de la luz hemisférica, motas y manchas de la textura del suelo, rocas, colores de las casas y colores del minimapa.
- **Mapa aleatorio** (`genMap`): cada partida genera su mapa con su semilla (la del hash, §9.1; en el menú principal, siempre la 7), así que nunca es igual; el relevo (T) sigue en el mismo, sin recargar. Cambian el relieve (lomas y montículos), el curso del río, la forma de la isla, los lagos helados, las curvas de la carretera, el sitio de la torre y de los depósitos, los pueblos y el reparto de árboles, bosques, rocas y casas.
  - **El marco** (`mapFrame`, lo primero): en tierra, la base cae en cualquier punto del borde sur (x entre −1300 y 1300; con ella, su pista y su parque de blindados) y la mitad de los mapas salen **reflejados de este a oeste** (`mx = −1`: el despliegue, los pueblos, la torre y los depósitos; el río y los lagos ya son aleatorios). El Pacífico conserva el portaaviones en su sitio (frente a la playa del desembarco) y sin reflejar. La base enemiga cae también al azar (x entre −1600 y 1600, de 900 a 1900 m al este o al oeste de la propia; en la isla, ±550), con la puerta al norte, al este o al oeste: **nunca enfrentadas**. Cada base tiene **su ciudad** a un lado, a 390–500 m (el portaaviones, no).
  - **Torre y depósitos:** cada uno en un punto al azar del frente (x ±1680, z de −2150 a 1310, a más de 520 m de las bases), a más de 50 m de la carretera, fuera del agua (con 25 m de margen) y a más de 150 m uno del otro. Los pueblos y el despliegue enemigo los evitan.
- **Ciudades y pueblos:** las de las dos bases (semiancho 66–95 m, semifondo 76–110) y de 10 a 14 más (en la isla, hasta de 5 a 8, las que quepan), una de cada cuatro grande (60–90 × 70–110) y las demás de 34–56 × 34–60 m. Entre x ±1900 y z −2150…2150 (en la isla, 1150), a más de 560 m de las bases, a más de su semiancho + 16 m de la carretera, lejos de la torre y los depósitos, a más de su semifondo + 40 m del río (medido en sus dos bordes y en el centro, porque entre ellos el río se curva), en la isla a más de 40 m de la costa, y a más de 160 m una de otra.
- **Relieve** (`hillsOf`, `terrainH`): el suelo no es plano, tampoco fuera del frente. Con la semilla del mapa, cada casilla de 400 m tiene una **loma** ancha (de 140 a 300 m de radio y de 10 a 22 m de alto) el 35 % de las veces y de 0 a 3 **montículos** (de 25 a 80 m y de 3 a 10 m), siempre los mismos en cada sitio; cada uno es una campana `h·(1 − d²/r²)²` y se suman con un tope suave de 25 m (`25·(1 − e^(−suma/25))`). Quedan **llanos** (altura 0, como antes), con una transición suave: las dos bases (a menos de 320–430 m), sus pistas (30–100 m), la carretera (12–45 m), las pistas de tierra (5–28 m), los pueblos (10–50 m), el río (28–75 m), los lagos (12–60 m), la costa de la isla (60–170 m tierra adentro), los parques de blindados (110–200 m), la torre y los depósitos, cada complejo enemigo (hasta su unidad más lejana + 24 m, y 55 m de transición). La altura se guarda en una rejilla de 8 m y se interpola (`terrainH`): la del frente, al cargar; las de fuera, por casillas, al pedirlas (§3.7). En el mar, llano.
  - **Se ve:** una malla con la textura del suelo (la misma, alineada) solo donde el terreno sube; lo llano sigue siendo el suelo de siempre. Recibe sombras.
  - **Es suelo para todo:** `groundHeightAt` y `hardHeightAt` suman el relieve bajo los obstáculos; las rocas, los árboles (y los caídos), los cráteres y los soldados caídos se apoyan en él. Los proyectiles chocan con él. Las aeronaves no bajan de su altura mínima sobre él (no es un choque, como el suelo; los obstáculos sí lo son) y el aterrizaje de emergencia del Apache se salva sobre una loma si no hay obstáculo. Las lomas **tapan la vista** (`sightBlocked`): ni los enemigos te ven ni te disparan a través de ellas.
  - **En los mapas** (el minimapa y el mapa de la misión): como en un mapa topográfico, sombreado con la luz del noroeste (más claro de cara a ella, más oscuro de espaldas), un tinte pardo que crece con la altura y **curvas de nivel** cada 2,5 m, con las maestras cada 10 m más gruesas y oscuras: anillos concéntricos alrededor de cada loma, más juntos donde la pendiente es mayor. Las curvas salen de la rejilla del relieve (marching squares, una vez por mapa) y se trazan como líneas nítidas a la escala de cada mapa (`drawRelief`). **También en el 3D de tu mapa (O) y de la vista de mando:** las mismas curvas, como líneas sobre el terreno (0,6 m por encima), solo en el frente y mientras se ven esos mapas (ni al pilotar ni en la cámara del blanco).
  - **Lo que va por tierra sube y baja las lomas:** tu blindado (que además se inclina con la pendiente: cabeceo y alabeo, `terrainTilt`), los blindados de la IA, del apoyo y los que vuelven a la base, las tropas propias del desembarco y todos los enemigos de tierra (tanques, camiones, antiaéreos, SAM, infantería, rehenes) a la altura del suelo bajo ellos en cada paso.
- **Lagos helados (Ártico):** de 8 a 11 elipses de 60–105 × 45–90 m de semiejes, entre x ±1780 y z −2150…ENEMY_MAX_Z + 200, a más de su semieje + 40 m de la carretera, a más de 420 m de la base y separados entre sí (la suma de sus semiejes mayores + 120 m). Son decorado plano a ras de suelo; nada enemigo se despliega en ellos y los pueblos quedan a más de 40 m. Los genera `genMap` con la semilla.
- **Río (selva):**
  - Recorrido `z = z0 + a1·sin(x/p1 + f1) + a2·sin(x/p2 + f2)`, con 13 m de semiancho: z0 de 300 a 900, a1 de 25 a 60, p1 de 100 a 170, a2 de 8 a 24, p2 de 38 a 60 y las fases al azar.
  - Se cruza por los puentes (§3.9). **Todo lo que va por tierra lo busca** (`bridgeWay`): los blindados de la fuerza del Mando, del apoyo y de la pareja, los que vuelven solos a la base, las tropas propias y las columnas y refuerzos enemigos. Si la unidad y su destino quedan a lados distintos del río, va primero a la entrada del puente por su lado (sobre la carretera, 34 m antes del centro del río; las tropas, cada una algo a un lado según su sitio en la columna) y, ya en fila sobre ella (a menos de 2,5 m) o en el puente, a la salida por el otro; desde allí, a su destino. Si el río hace un recodo entre la unidad y adonde va (la entrada del puente o, en la misma orilla, su destino; sin contar los últimos 30 m), sigue la orilla: 40 m cada vez, a 45 m del centro del río. Los blindados propios lo cruzan a 7 m/s como mucho. Si no caben a la vez, esperan su turno.
- **Isla (Pacífico):**
  - Superelipse irregular de 1120–1200 × 2060–2100 m de semiejes centrada en (0, −560), con dos ondulaciones de la costa (5 ondas, de amplitud 0,01–0,03, y 11 ondas, 0,005–0,015, con fase al azar); la costa sur es casi recta (la playa).
  - Tres capas planas: aguas someras (+14 m), arena y tierra (−34 m).
  - Cada capa lleva `polygonOffset` creciente para evitar el z-fighting al ganar altura.
- **Textura del suelo:** generada en un lienzo de 1024 px con motas y manchas, repetida sin costuras y con anisotropía ×8. El mar tiene su propia textura de rizos.
- **Pistas de tierra:** de la carretera a cada complejo enemigo del despliegue, a menos de 900 m de ella, en dos tramos rectos de 5 m de ancho: de la carretera (a la altura del complejo, 40 m al sur) a un punto intermedio desplazado hasta 40 m en cada eje y de allí al complejo; del color del suelo mezclado al 45 % con `#5a4630`. No se trazan si pasarían por el agua o por un pueblo, ni para complejos a menos de 60 m de la carretera. Dependen de la semilla del despliegue. Sin árboles encima.
- **Bosques:** de los árboles del frente, el 65 % se agrupa en bosques (uno por cada 90 árboles, al menos 3; de 45 a 120 m de radio, más densos hacia el centro; no a menos de 120 m de la base, 30 m de un pueblo ni 20 m del agua); el resto, sueltos. Ningún árbol a menos de 9 m (más su radio) de una posición enemiga del despliegue ni sobre una pista. Los bosques ocultan (cobertura blanda, abajo) y en ellos se apostan las emboscadas (§7.4).
- **Fortificaciones** (`js/secondary.js`): en los complejos de SAM, antiaéreos, radar, tanques, infantería, la playa, la escolta del ATAQUE, los rehenes y el puesto de mando (la base enemiga tiene su recinto, §3.6), muros de sacos terreros (7 × 1,6 × 1,2 m; tres, o cuatro en los complejos grandes) en arco por el sur a 16–24 m del centro (los de los lados, de norte a sur); y en los complejos de los rehenes y el puesto de mando, un búnker de hormigón (7 × 2,6 × 5 m, con tronera al sur) a 26–36 m. No se ponen donde no caben (agua, obstáculos, pueblos o a menos de 5 m de una unidad). Son obstáculos duros (paran disparos y vista, se ven en el minimapa) y no son objetivo; la infantería se cubre tras los sacos (de al menos 1,5 m) y los tanques tras el búnker (de al menos 2,5 m). Dependen de la semilla.
- **Rocas y vegetación:**
  - Se dibujan con `InstancedMesh`, repartidas en casillas de 400 m (descarte por cámara).
  - Rocas: 2640 dodecaedros en el frente (fuera, §3.7), de 1 a 4 m de radio y 0,5–1 de alto relativo. Ninguna cae en la carretera (a menos de 5 m más su radio de su centro), en las carreteras secundarias ni en las pistas de tierra.
  - Las rocas son **coberturas** con cualquier vehículo (para los blindados, §4.6; con T se cambia de vehículo en plena partida sin rehacer el terreno, §8.3):
    - Las de radio mayor de 3,2 se agrandan ×1,6 (peñascos de hasta ~6 m de alto).
    - No cae ninguna a menos de 9 m de la carretera, a menos de 8 m de un pueblo, a menos de 70 m del parque de blindados ni a menos de 14 m más su radio de una posición enemiga del despliegue.
    - Las de más de 1,2 m de alto (cima a 0,3 + 0,9 × su altura) son **obstáculos** de 0,75 × su radio de lado: paran el blindado (§5.6) y las aeronaves que vuelan a ras (como cualquier obstáculo), los proyectiles y la línea de tiro de los enemigos (§7.1), los enemigos las usan para cubrirse y se ven en el minimapa con el color de las rocas del escenario.
  - Las piezas de cada árbol se funden en una sola geometría con color por vértice.
  - Cada árbol es un **obstáculo** con colisión. No es objetivo (no se fija, no cuenta), pero **se puede tumbar**:
    - **Blindados:** el tuyo (con más de 2 m/s), los tanques, camiones, antiaéreos y SAM enemigos en marcha, los tanques propios del avance y los blindados de la pareja, el apoyo y el modo Mando tumban los árboles por los que pasan (cada 0,2 s, los que tocan a menos de 1,6–1,8 m de su centro; el tuyo, 3 m por delante).
    - **Explosiones** (de potencia 0,5 o más, a menos de 12 m sobre el suelo o lo duro): tumban, quemados (más oscuros), los árboles a menos de 2 + 3 × potencia m (más su radio).
    - **Tus disparos directos** (balas de cualquier cañón o ametralladora y el proyectil perforante APFSDS): cada árbol aguanta **40 de daño**, sumando el de cada impacto (una bala cuenta una vez por árbol, a la altura de su tronco o su copa); al pasarlo cae hacia donde iba el disparo, sin quemar. Cada impacto suelta unas hojas verdes. Así: el APFSDS lo tumba al pasar, el 25 mm perforante en 2 impactos, el cañón del A-10 en 4, el Bushmaster en 4, el del Apache en 6, el Vulcan del F-14 y la M2 de 12,7 mm en 7 y la coaxial en 16. Las balas lo siguen atravesando mientras está en pie. El daño acumulado no viaja en el relevo (los caídos, sí). Los disparos de la IA no los tumban.
    - Caído, queda **tendido** en el suelo (inclinado 1,45 rad, cayendo lejos de lo que lo tumbó) y deja de ser obstáculo: ni choca, ni frena, ni oculta. Los árboles caídos viajan en el relevo (T).
  - **Cobertura dura y blanda:** lo duro (rocas, edificios, muros, barcos…) para los disparos y corta la línea de visión. Los árboles son **cobertura blanda**: no paran las balas, aunque a fuerza de impactos tumban el árbol (arriba) (las que no llevan metralla los atraviesan, y también todos los disparos de los blindados, con la mira marcando el impacto tras ellos; los proyectiles explosivos de las aeronaves, cohetes, misiles y bombas revientan en ellos) y **ocultan** solo en grupo: un árbol suelto no corta la vista; dos o más distintos en la línea (un bosque), sí. Así se calcula la vista del enemigo (§7.1, §7.4) y la de las unidades propias del modo Mando (§8.6).
  - No hay vegetación en los pueblos, la base, la carretera, las pistas ni el agua.
- **Colisiones:**
  - Cajas alineadas `{x, z, hw, hd, h}` indexadas en una rejilla de 16 m.
  - `groundHeightAt(x, z)` devuelve la altura del suelo (el relieve) más la del obstáculo más alto bajo un punto.

### 3.3 Base propia (en tierra)

> Código: `js/secondary.js` (`BASE_HX`)
- **Recinto:** muro perimetral de barreras Hesco con la puerta al norte y torres de vigilancia en las esquinas y junto a la puerta.
- **Helipuerto del Apache:** con la H. Junto a él, el helipuerto del Black Hawk.
- **Equipamiento:** hangar abovedado, tiendas, bidones de combustible, cajas de munición y un mástil con bandera azul.
- **Aeronaves aparcadas:** otro Apache, y un A-10 junto a la pista.
- **Iluminación:** cuatro farolas que se encienden según la hora.

### 3.4 Portaaviones (Pacífico)

> Código: `js/carrier.js`, `js/missions.js` (`CARRIER`)
- **Dimensiones:** cubierta de 300 × 44 m a **9 m sobre el mar**, centrada en la base.
- **Cubierta:**
  - Es un obstáculo de esa altura: el Apache se posa en ella como en un tejado.
  - Los aviones despegan y aterrizan en la pista pintada a lo largo, con bordes amarillos.
  - Quedarse corto supone chocar con el casco.
- **Puente de mando (isla) a estribor:** con mástil y radar.
- **Marcas y helipuertos:** número del barco a proa. Helipuerto del Apache a popa por estribor, con H y círculo amarillo; helipuerto del Black Hawk a popa del puente.
- **Aparcado:** un F-14 en la cubierta, a proa.
- **Escoltas:** dos, con casco, superestructura y chimenea.
- **Estela:** espuma blanca a popa y a los lados de la proa.

### 3.5 Defensa antiaérea de la base

> Código: `js/basedefense.js`
- **Composición:**
  - En tierra: dos **lanzadores SAM** (con radar) y cuatro **antiaéreos bitubo de 35 mm** en pozos de sacos terreros.
  - En el portaaviones: un SAM a proa de cada escolta, un antiaéreo a popa de cada escolta y dos antiaéreos en las esquinas de estribor del portaaviones.
- **Alcances (en tierra / en el portaaviones):**
  - SAM: 1150 m / 720 m.
  - Antiaéreo: 600 m / 460 m.
  - **Escudo:** 850 m / 620 m. Los cazas enemigos no entran en ese radio y nunca aparecen dentro de él.
- **SAM:**
  - Tres misiles en el raíl; recarga de 12 s por misil y 4 s entre lanzamientos.
  - Lanza al blanco aéreo más cercano que no tenga ya un misil encima.
  - Usa los misiles aire-aire del jugador (guía y espoleta de proximidad) y avisa «DEFENSA DE LA BASE: ¡MISIL FUERA!».
- **Antiaéreo:** apunta al punto de adelanto y dispara ráfagas de 14 disparos/s por cañón, con proyectiles a 420 m/s y 4 de daño.
- **Blancos y derribos:** solo dispara a cazas y helicópteros enemigos. Sus derribos cuentan para el objetivo de cazas, pero no como derribos tuyos.
- **Entrenamiento:** se puede desactivar en sus opciones (tecla I, §10).

---

### 3.6 Base enemiga

> Código: `js/events.js` (`enemyPad`), `js/fighters.js` (`fighterTakeoff`), `js/missions.js` (`turnOf`), `js/secondary.js` (`makeBase`), `js/terrain.js` (`placeTurned`)

- **Igual que la propia** (§3.3), girada de uno a tres cuartos de vuelta o ninguno (menos 180°: nunca de cara a la tuya) y con bandera **roja**, en los cuatro escenarios: el mismo recinto amurallado con torres, hangar, tiendas, bidones, helipuerto y farolas (`makeBase`, la misma función), con la puerta al norte, al este o al oeste (`EBASE.q`), y una carretera de ella a su ciudad; la misma pista (360 × 14 m, girada con ella: `ERW`) y el mismo parque de blindados delante de la puerta (`EDEPOT`, sin los blindados aparcados propios), con bandera roja. Junto a la pista, un Su-27 aparcado (decorado).
- **Dónde:** de 3700 a 4400 m de la propia, al norte y a un lado (`EBASE`, §3.1), junto a su propia ciudad; en el Pacífico, en tierra, en el norte de la isla: las tropas y los blindados pueden tomarla.
- **Defensas** (el grupo `fortress`, §9.3): 2 SAM y 4 antiaéreos en los mismos sitios que los de la propia (§3.5), girados; 2 tanques en el parque, 3 escuadras de 4 dentro y el cuartel. Destruirlo todo gana la partida. A menos de 330 m de ella no se despliega nada más.
- **En uso:** de ella salen los cazas (de la pista: ruedan a lo largo de ella, aceleran a 26 m/s² y se van al aire a 52 m/s), los helicópteros de los refuerzos y las incursiones (del helipuerto) y las columnas, los camiones y el contraataque (del parque de blindados: por la avenida de su ciudad, a la carretera principal) (§7.3, §7.4, §9.4). Siguen saliendo aunque esté dañada, hasta que cae y acaba la misión.
- **En los mapas:** recinto y pista con borde rojo; en la ficha de la misión, «BASE ENEMIGA».
- En el entrenamiento y el vuelo libre está vacía: el edificio, sin defensas; los blancos del entrenamiento no aparecen a menos de 240 m de su centro.

### 3.7 Mundo sin límites

> Código: `js/missions.js` (`CITY_G`), `js/terrain.js` (`outerCells`, `WORLD_R`)

- **Sin bordes:** ninguna aeronave ni blindado, propio o enemigo, vira ni se para al alejarse; no hay aviso. La misión sigue estando en el frente.
- **Casillas:** fuera del frente, hasta donde se ve (`viewDist`: 2000 m a ras de suelo y 2 m más por metro de altura, hasta 3000) y 300 m más (`WORLD_R`), el terreno se hace por casillas de 400 m (`CHUNK`), las más cercanas primero, una por fotograma (las de más de 1500 m, una de cada tres fotogramas), y se quitan al quedar 600 m más lejos. **Solo se hacen las que caen a la vista** y, en cualquier dirección, las de menos de 900 m (`WORLD_NEAR`); en tu mapa y en la vista de mando, las de alrededor del punto que se mira. Salen de la semilla del mapa: al volver a un sitio, es el mismo (los árboles tumbados allí, otra vez en pie).
- **Cada una:** su relieve (§3.2); de media, `vegN` / 60 árboles (el 35 % de las veces, el doble, con un bosque de 45–105 m de radio) y 12 rocas. Chocan, tapan y se tumban como los del frente. Con objetivos opcionales (§9.7).
- **Más ciudades, y conectadas:** el mundo se reparte en cuadros de 1200 m (`CITY_G`); en el 88 % de los de fuera del frente hay una ciudad (el 30 %, grande: semiancho 70–105 m) (`outerTown`), unida por carretera con las de los cuadros vecinos del este y el sur (el 88 % de las veces; `outerRoads`), y las de alrededor del frente, con los pueblos de este. La carretera principal sigue sin fin al norte y al sur. Con sus puentes si cruzan el río.
- **Río (selva):** no se acaba: su cinta (±4000 m) se rehace al alejarse 800 m. **Pacífico:** alrededor de la isla, el mar, sin casillas.
- Las coordenadas de la cámara del blanco se repiten cada 10 km (cuatro cifras).

### 3.8 Ciudades

> Código: `js/terrain.js` (`cityMat`, `SOOT`)

- **Calles:** una cuadrícula de calles de 7 m, siempre con una avenida (9 m) en cada eje por el centro, y manzanas de unos 34 m.
- **Manzanas:** casas sueltas (de una a cuatro, de 3 a 8 m de alto, más altas hacia el centro); en las grandes, edificios de 9 a 23 m con franjas de ventanas cerca del centro; almacenes (10 %) y solares con coches abandonados (10 %). Coches también junto a las aceras.
- **Edificio singular**, junto al cruce del centro: mezquita con dos alminares (desierto), iglesia con campanario (selva y Pacífico) o antena de 25 m (Ártico); una de cada cuatro veces, un depósito de agua.
- **Tejados** según el escenario: azoteas con casetón y depósitos (desierto), a dos aguas de teja o chapa (selva y Pacífico) o nevados (Ártico).
- **Campos de cultivo** con surcos alrededor (hasta 6, o 9 en las grandes), donde el suelo es llano y sin nada encima; no en el Ártico.
- **Se derrumban** (no los coches): cada explosión tuya de potencia 0,6 o más a menos de 2 + 2 × su potencia m les quita esa potencia; aguantan 0,8 + volumen (m³) / 900 (una casa, un misil o dos cohetes; uno alto, varias bombas). Quedan en **ruinas**: un 28 % de su alto (2,4 m como mucho), ennegrecidas, con el tejado caído encima, polvo y 25 s de humo; siguen siendo un obstáculo, más bajo. Cuenta como daño civil (§9.5). Los de fuera del frente vuelven a estar en pie si te alejas y vuelves.
- **Colisión:** edificios y coches son obstáculos (cajas); ninguno es objetivo. Todo son piezas repetidas (`InstancedMesh`): unas pocas llamadas de dibujo por ciudad.

### 3.9 Puentes y rutas

> Código: `js/routes.js` (`roadNet`, `NAV_G`), `js/terrain.js` (`bridges`)

- **Puentes:** el de la carretera principal y los de las secundarias (`bridges`). Por cualquiera cruzan los blindados y las tropas de los dos bandos: cada uno toma el que da menos rodeo de los que están en pie (`bridgeWay`).
- **Se destruyen:** aguantan 5; una explosión tuya sobre el tablero (a menos de 16 m del centro) les quita su potencia, o la tercera parte si es de menos de 1,4 (dos bombas o tres misiles; con cohetes, quince). Queda un hueco de 12 m con el agua a la vista y las barandillas caídas, que nada cruza por tierra; un blindado tuyo que esté encima pasa a la orilla. «PUENTE DESTRUIDO · LAS COLUMNAS DARÁN UN RODEO»; en los mapas, un aspa roja.
- **Se reparan** a los 240 s («PUENTE REPARADO»). Sin ninguno en pie, lo que va por tierra espera en la orilla, a 45 m del agua.
- **Rutas del enemigo** (`roadRoute`): los refuerzos, las columnas y el contraataque van por la red de carreteras del frente (Dijkstra sobre la principal, las secundarias y las avenidas de los pueblos). Entran por el punto cercano y salen por el que deja menos campo a través, que cuesta 2,5 veces más. Cada grupo sortea cuánto le cuesta cada tramo (de 0,6 a 2 veces), así que no van siempre por el mismo sitio; dentro de un grupo, la misma ruta, saliendo cada 1,6 s. Al caer o repararse un puente, la rehacen.

- **Rodear edificios** (`navWay`): los blindados de la IA y las tropas propias van derechos a su sitio; si en los próximos 45 m hay un edificio, una roca o agua, buscan el camino que lo rodea (A* en casillas de 3 m, hasta 150 m; una búsqueda por paso) y van de esquina en esquina, los blindados más despacio al acercarse a cada una. Si el sitio es inalcanzable, se paran en el punto más cercano. Si otro blindado propio les corta el paso 4–5 s, lo atraviesan (3 s).

## 4. Aeronaves del jugador

### 4.1 Estructura común

> Código: `js/aircraft.js` (`CAMO`, `decalTex`)
- Un grupo `heli` lleva la posición y el rumbo; su hijo `body` lleva el cabeceo y el alabeo.
- Los aviones se construyen vaciando `body` y montando su modelo dentro, de modo que armas y cámara sirven para todos.
- **Construcción de los modelos:**
  - Formas procedurales: perfiles laterales extruidos con bisel, plantas extruidas (alas), cajas, cilindros, cápsulas y esferas.
  - Sin ficheros de modelo externos.
- **Calcomanías (`decalOn`):**
  - Planos con textura de lienzo, `alphaTest`, `polygonOffset` y `renderOrder = 2`; no proyectan sombra.
  - Las líneas de paneles son tiras finas extruidas (`seamOn`).
- **Camuflaje por escenario (Apache y A-10):**
  - Material `MeshStandardMaterial` modificado con `onBeforeCompile`: ruido 3D (fbm) de tres tonos calculado en el fragment shader.
  - Usa un atributo `camoPos` con la posición de cada vértice en el espacio de la aeronave (`bakeCamo`), así las manchas siguen de una pieza a otra.
  - El color del material multiplica el camuflaje (más oscuro en los paneles).
  - Paletas:
    - Desierto: `#c4aa7a`, `#9b7f57`, `#6c5839`.
    - Selva: `#55633a`, `#313c23`, `#5e4d32`.
    - Pacífico: `#8e9aa2`, `#6b7984`, `#4b5965`.
- **Insignia de baja visibilidad:** estrella y barras dibujadas solo en contorno gris oscuro.

### 4.2 AH-64 Apache (modelo)

> Código: `js/aircraft.js` (`olive`, `apacheDetails`, `DUST`)
- **Fuselaje y cabina:**
  - Fuselaje estrecho con perfil lateral: morro inclinado hacia los sensores y lomo que sube hasta el mástil.
  - Abultamientos laterales bajos (cajas de aviónica).
  - Cabina en tándem de paneles planos: artillero delante y abajo, piloto detrás y más alto, con marcos.
- **Sensores:** TADS (cajón con dos «ojos» cilíndricos) y PNVS encima.
- **Armamento visible:**
  - Cañón M230 bajo la barbilla.
  - Alas cortas con carenado en la punta, un lanzador de 4 Hellfire por dentro y un contenedor de 19 Hydra por fuera (frontal en panal).
- **Motores y caseta:** motores altos a los lados, con tomas redondas y toberas hacia fuera, y la caseta entre los motores, bajo el mástil.
- **Tren de aterrizaje:** tren principal adelantado con brazos inclinados y rueda de cola.
- **Cola:**
  - Viga de cola larga y cónica (radio 0,4 → 0,2).
  - Deriva en flecha y estabilizador bajo.
  - **Rotor de cola en tijera** a la izquierda, que gira.
- **Rotor principal:** mástil, rotor de 4 palas que gira y radar **Longbow** (disco) sobre el buje.
- **Pintura:** camuflaje del escenario.
- **Rótulos:** «U.S. ARMY» en la viga de cola, inclinado como ella; insignia de baja visibilidad en los motores; «0-476» en la deriva.
- **Polvo del rotor:** a menos de 9 m del suelo levanta polvo (120 partículas).

### 4.3 A-10 Thunderbolt II (modelo)

> Código: `js/aircraft.js` (`buildA10`, `a10Details`, `a10Livery`)
- **Forma:**
  - Fuselaje de morro redondeado con cono de cola y cabina de burbuja.
  - Cañón GAU-8 bajo el morro.
  - Alas rectas (algo de flecha en el borde de ataque) con punteras.
  - Góndolas del tren y soportes de armas bajo el ala.
  - Dos motores altos atrás, sobre pilones.
  - Estabilizador horizontal con dos derivas en los extremos.
- **Pintura según el escenario:**
  - Desierto y selva: camuflaje (escala 0,5).
  - **Pacífico:** librea de escuadrón embarcado:
    - Gris claro, morro y panel antirreflejos negros hasta la cabina.
    - **«103»** en el morro y franja amarilla con borde negro en el costado.
    - Derivas negras con la punta amarilla, **calavera y tibias** en las derivas y en los motores.
    - Paneles verdosos en las alas.
- **Detalles comunes:**
  - Insignia de baja visibilidad en el costado, sobre el ala izquierda y bajo la derecha.
  - Letras de cola por escenario (**DT / SV / NV**; en el Pacífico, la calavera) y matrícula «AF 82-204» en las derivas.
  - «204» en el morro (solo fuera del Pacífico).
  - Líneas de flaps, alerones y borde de ataque.

### 4.4 F-14 Tomcat (modelo)

> Código: `js/aircraft.js` (`buildF14`), `js/flight.js` (`wingOpen`)
- **Forma:**
  - Morro largo y fino: radomo gris claro con sonda; el radio crece de 0,42 junto al radomo a 0,62 en la cabina trasera.
  - Cabina en tándem.
  - Fuselaje central plano y ancho («pancake») con grandes guantes.
  - Góndolas de motor muy separadas, con tomas rectangulares y toberas con anillos.
  - Alas largas de **flecha variable** que giran sobre su pivote.
  - Estabilizadores grandes tras las toberas, con línea de charnela.
  - Dos derivas abiertas hacia fuera sobre los motores.
- **Librea del escuadrón (inspirada en los Jolly Rogers, VF-84):**
  - Gris claro, con panel antirreflejos y marco de la cabina negros (bajan por los costados).
  - Derivas negras con la **punta amarilla**, luz roja arriba y **calavera y tibias** con letras amarillas por fuera.
  - En el costado: flecha amarilla con borde negro tras el morro, número **200** e insignia de estrella y barras (azul marino, estrella blanca, barras blancas con franja roja) en la toma de aire.
  - **NAVY** en la góndola.
  - Carenados de los guantes y línea roja en el lomo.
  - **En las alas:**
    - Flaps blancos y listón del borde de ataque.
    - Líneas de paneles.
    - Insignia en el ala derecha y debajo de la izquierda; «200» en el ala izquierda.
    - Luces de posición en las puntas (roja a la izquierda, verde a la derecha).
  - Misiles blancos: Sidewinder en el pilón del guante; Sparrow delante y Phoenix detrás, bajo el túnel.
- **Alas en vuelo:** se abren despacio (despegue, aterrizaje, virajes lentos) y se pliegan hacia atrás al ganar velocidad.
  - Ala abierta = `1 − clamp((v − 48)/34, 0, 1)`.
  - Cambia a 0,6/s como máximo (unos 1,7 s de un extremo a otro).
  - Con las alas abiertas vira mejor.

### 4.5 Postquemador (A-10 y F-14)

> Código: `js/aircraft.js` (`ab`), `js/flight.js` (`AB_BOOST`)

- **Llama en cada tobera**, hacia atrás:
  - Cono exterior naranja, cono intermedio ámbar y núcleo azulado más corto.
  - Tres **diamantes de choque** a lo largo del chorro y disco incandescente en la tobera.
  - Materiales aditivos, sin niebla, sin sombra y sin escribir profundidad.
  - Largo: 2,2 unidades en el A-10 y 3,6 en el F-14.
- **Encendido:** con la palanca de gases a fondo, manteniendo **R** (la barra + en táctil o el eje del mando), también rodando por la pista; al soltarlo se apaga en menos de un segundo (la palanca sigue a fondo).
  - Intensidad 0–1 que sigue al gas (sube rápido, baja más despacio).
  - La llama tiembla: largo y opacidad cambian al azar en cada fotograma.
- **Efecto:** con el postquemador del todo encendido, la velocidad máxima sube un **30 % en el F-14** (95 → 123,5 m/s) y un **20 % en el A-10** (70 → 84 m/s), y la aceleración un 50 %; en proporción a su intensidad. Al apagarlo, el avión frena hasta volver a su máxima (§5.2). Gasta más combustible (§5.5).
- **Sonido:** el tono del reactor sube con la intensidad del postquemador.
- Solo en la aeronave que pilotas (ni en la pareja ni en las que vuelven solas a la base).

### 4.6 Blindados: M1A1 Abrams y M2 Bradley

> Código: `js/armor.js` (`ARMOR_CAMO`, `makeDepot`), `js/enemies.js` (`groundArmorK`), `js/missions.js` (`GROUND_TYPES`, `mapFrame`)

- **Qué son:** dos vehículos de tierra que se juegan como las aeronaves (misiones, relevo con T, pareja, entrenamiento y vuelo libre; `#a=m1a1` o `#a=m2`). `GROUND` es cierto con cualquiera de los dos y `GROUND_TYPES` los lista.
  - **M1A1 Abrams:** carro de combate. Lento en girar la torreta, muy blindado de frente, cañón de 120 mm.
  - **M2 Bradley:** vehículo de combate de infantería. Algo más rápido y ágil, menos blindado, cañón de 25 mm que también sirve contra helicópteros y misiles TOW.
- **Montaje:** como los aviones, se vacía `body` y se monta el modelo dentro. La torreta es un grupo aparte: `S.tyaw` es su rumbo en el mundo (estabilizada: no gira con el casco) y `S.gunEl` la elevación del cañón.
- **Modelos** (procedurales, morro hacia −Z, 1 unidad ≈ 1,5 m):
  - **Tren de rodaje:** cadenas de perfil redondeado, ruedas de rodaje (7 en el M1A1, 6 en el M2) que giran con la marcha, rueda motriz detrás y tensora delante.
  - **M1A1:** casco bajo con glacis muy tendido, faldones blindados, rejillas del motor y escape de la turbina detrás; torreta plana y angulosa con cesta trasera y bultos, visor del tirador, cúpula del jefe con periscopios y la M2 de 12,7 mm, M240 del cargador, lanzafumígenos a los lados, sensor de viento y antenas; cañón M256 con camisa térmica y evacuador, que retrocede al disparar.
  - **M2:** casco alto con placas de blindaje adicional, aleta de flotación delante y rampa trasera; torreta de dos plazas desplazada a la derecha con el Bushmaster, la coaxial, el visor del tirador y la escotilla del jefe; lanzador doble de TOW en el costado izquierdo, que se levanta para lanzar.
  - **Marcas:** V invertida de identificación en los costados (y detrás de la torreta del M1A1) y número del vehículo (A-12, B-21). Faros delante y pilotos rojos detrás.
  - **Camuflaje propio** (mismo sombreador que §4.1, con su paleta): desierto `#c9b285` `#b8a172` `#9c8659` (arena casi lisa), selva `#56603d` `#363b28` `#5e4c33`, Pacífico `#5d6a43` `#3a4230` `#6b5a3e` (verde boscoso, no el gris naval de las aeronaves).
- **Parque de blindados (`DEPOT`):** donde salen, se rearman y vuelven.
  - En tierra, a 34 m al oeste (reflejado con `mx`) y 72 m al norte del centro de la base, delante de su puerta; en el Pacífico, una cabeza de playa en la costa sur de la isla en x = −640, 28 m tierra adentro, y nada enemigo se despliega a menos de 170 m (`DEPOT_CLEAR`).
  - Explanada de grava de 48 × 34 m con el **recuadro amarillo de rearme** (7 m alrededor del centro), terraplén de sacos al oeste y al sur, cajas de munición, depósito flexible de combustible y mástil con bandera; aparcados, un M1A1 y un M2. En el Pacífico, además, una lancha de desembarco varada en la orilla con la rampa bajada.
  - En el minimapa, un rectángulo gris con borde verde si se juega con un blindado.
- **Parámetros** (`GROUND_P`):

| | M1A1 | M2 |
|---|---|---|
| Velocidad máxima / marcha atrás | 15 / 6 m/s (≈ 68 km/h en el panel) | 16 / 7 m/s (≈ 72 km/h) |
| Aceleración | 6 m/s² | 7 m/s² |
| Giro del casco | 0,7 rad/s | 0,85 rad/s |
| Giro de la torreta | 0,75 rad/s | 1 rad/s |
| Elevación del cañón | −9° a +20° | −9° a +52° |
| Combustible (a toda potencia) | 15 min | 18 min |
| Blindaje: frente / costado / trasera | ×0,35 / ×0,7 / ×1,1 | ×0,7 / ×1 / ×1,25 |
| Contra armas ligeras (daño < 5) | ×0,1 | ×0,35 |

---

## 5. Modelo de vuelo

### 5.1 Apache

> Código: `js/flight.js`
- **Parámetros:**
  - Aceleración 40.
  - Velocidad máxima 32 m/s; marcha atrás 14 m/s; desplazamiento lateral 16 m/s.
  - Rozamiento 1,2/s.
  - Giro: máximo 1,05 rad/s, con inercia (entra a 1,3/s y sale a 2/s).
  - Ascenso: aceleración 32, máximo 11 m/s.
  - Altura mínima de vuelo 4 m sobre el suelo o un obstáculo; techo 120 m. Solo se posa (a 1,5 m, los patines en el suelo) en el helipuerto (a menos de 12 m de él) y en la autorrotación; al salir del helipuerto sube a los 4 m a 8 m/s.
- **Mandos:** W/S avanza o frena, A/D gira, Q/E se desplaza de lado y R/F (o AvPág/RePág) sube o baja.
- **Integración:** la velocidad se calcula en ejes locales, con límite por eje.
- **Viento:** deriva con él cuando no está posado (0,12 × viento).
- **Inclinación visual:** morro abajo al acelerar y alabeo según el giro real y el desplazamiento lateral.
- **Balanceo:** ligero vaivén vertical en vuelo estacionario.
- **Colisión:**
  - Entrar de lado en algo más alto que los patines destruye la aeronave.
  - Viniendo desde arriba, se posa en un tejado.
  - Posarse sobre un árbol también la destruye.

### 5.2 Aviones (A-10 y F-14)

> Código: `js/aircraft.js` (`GEAR_LEGS`), `js/flight.js` (`GEAR_Y`, `GEAR_TIME`, `ROLL_CD`, `THR_RATE`, `F14_ROLL_K`, `LOW_MARGIN`)

| | A-10 | F-14 |
|---|---|---|
| Aceleración | 22 | 30 |
| Velocidad mínima / máxima en vuelo | 24 / 80 m/s | 36 / 95 m/s |
| Giro máximo | 0,7 rad/s | 1,0 rad/s (×0,9 + 0,25 × ala abierta) |
| Ascenso máximo | 16 m/s | 45 m/s |
| Techo | 200 m | 520 m |
| Velocidad de rotación (despegue) | 28 m/s | 38 m/s |
| Velocidad máxima para aterrizar | 42 m/s | 52 m/s |

- **Mandos:** W baja el morro y S lo sube (como una palanca), R/F mueve la palanca de gases y A/D vira con alabeo (máximo unos 65°).
- **Gas y velocidad son cosas distintas:**
  - **Palanca de gases** (0 = ralentí, 1 = a fondo): R la sube y F la baja (0,6 por segundo; el eje del mando o la barra táctil, en proporción); al soltar se queda donde está. Subir o picar no la mueve.
  - En vuelo nivelado el avión tiende a la velocidad que marca la palanca: de la mínima (ralentí) a la máxima (a fondo; con el tren, el motor dañado o el postquemador, la que corresponda), acelerando 0,35 × la diferencia por segundo (como mucho su aceleración, ×1,5 con el postquemador; frenando, como mucho 8 m/s²).
  - Al despegar en vuelo (retomar un avión o reaparecer) la palanca empieza en la que mantiene su velocidad; al tomar tierra vuelve a ralentí; listo para despegar en la base, a ralentí.
- **Energía:** subir cuesta velocidad y picar la da, con la misma palanca.
  - Aceleración extra de −14 m/s² × seno de la trayectoria (velocidad vertical / velocidad): frena al subir y acelera al picar.
  - Picando puede pasar de la máxima, hasta ×1,3.
  - **Virar cuesta velocidad:** el ala sostiene el factor de carga n = 1 / cos(alabeo) y el avión frena 3,5 × (n − 1) m/s²: casi nada con poco alabeo y unos 5 m/s² al alabeo máximo (~65°), así que un viraje cerrado mantenido deja el avión unos 14 m/s más lento con la misma palanca. El tonel frena 4 m/s² mientras dura.
  - Lento sube peor: el ascenso máximo va del 40 % a la velocidad mínima al 100 % a 1,3 × la mínima.
- **En pista:**
  - Rodaje: empuje suave según la palanca (hasta +10,5 m/s²) menos 1,5 m/s² de rodadura, freno fuerte con F (−16 m/s²) y dirección por la rueda de morro.
  - Salirse de la pista rodando (o caer por la borda en el portaaviones) causa «SALIDA DE PISTA» y destruye la aeronave.
  - Despega al tirar (S) por encima de la velocidad de rotación.
- **Tren de aterrizaje (G):**
  - Baja o sube en 2,5 s; se ve en el modelo (patas con rueda: la de morro se pliega hacia delante y las principales hacia dentro) y en el panel (§13.1).
  - Sale abajo en la pista y recogido al retomar un avión en vuelo. En tierra no se puede recoger («TREN BLOQUEADO EN TIERRA»).
  - Abajo frena el avión: velocidad máxima ×0,75 (sin bajar de la mínima).
  - **Aproximación:** a menos de 70 m del eje de la pista, hasta 500 m antes de sus extremos, a menos de 45 m de altura sobre ella y por debajo de 1,35 × la velocidad de aterrizaje.
  - **Aviso:** en aproximación con el tren arriba, «¡TREN ARRIBA! · G BAJA EL TREN» en rojo y una bocina cada segundo.
  - **Táctil:** automático; baja al entrar en la aproximación y sube al salir de ella a más de 25 m del suelo.
- **Aterrizaje:**
  - Solo sobre la pista, con el **tren del todo abajo**, por debajo de la velocidad de aterrizaje y con menos de 0,3 rad de alabeo. Sin tren el avión no toma tierra: sigue a la altura mínima sobre la pista.
  - Si se llega demasiado rápido, aviso: «DEMASIADO RÁPIDO · ATERRIZA A MENOS DE … km/h».
- **Altura mínima:** **7 m** sobre el suelo, o más si hace falta para que el punto más bajo del modelo con el cabeceo y el alabeo de ahora (la punta del ala al virar o en el tonel, las ruedas con el tren abajo) quede a 0,4 m de él. Del modelo (sin las llamas del postquemador) se guarda el vértice más extremo hacia cada una de 96 direcciones repartidas por la esfera; se rehace al cambiar de vehículo y al subir o bajar el tren (`planeClearance`). Sobre la pista, al menos la altura del tren.
- **Mandos suaves del F-14:** el alabeo sigue al pedido con amortiguación 2,2/s (el A-10, 1,6/s) y como mucho a 1,6 rad/s; la subida y la bajada, con 1,3/s (el A-10, 2,5/s), para ir parejas con él.
- **Colisión:** cualquier contacto con un obstáculo fuera de la pista destruye la aeronave.
- **Tonel (Q / E), en los dos aviones:**
  - Una vuelta completa sobre su eje, con desplazamiento lateral, que **empieza y acaba con el alabeo que llevaba**: en recto acaba nivelado y mantiene el rumbo; en pleno viraje sigue virando igual mientras dura y acaba con el mismo ángulo de alabeo.
  - F-14: 1,1 s y 16 m/s de desplazamiento. A-10: 1,5 s y 12 m/s.
  - Después espera 1,2 s antes de poder repetirlo.
  - Mientras dura, el 75 % de las balas enemigas falla.
  - Con un misil a menos de 220 m: si hay bengalas en el aire, el misil se va tras ellas el 95 % de las veces; sin bengalas, pierde el blanco el 35 % de las veces.

### 5.3 Control manual (teclado)

> Código: `js/flight.js` (`manualMode`), `js/input.js` (`capsOn`)
- **Comportamiento por defecto:** las aeronaves se estabilizan solas al soltar las teclas.
- **Activación:** con la opción «Control manual», o mientras se mantenga **Mayús** o esté activo **Bloq Mayús**. Bloq Mayús se deduce de las letras pulsadas (no de `getModifierState`, que en Linux/Wayland puede confundirlo con Bloq Num).
- **Qué se conserva al soltar:**
  - Aviones: el alabeo (A/D, 1,3 rad/s) y la subida o bajada (W/S).
  - Apache: el avance (W/S), el giro (A/D) y la subida o bajada (R/F).
- **Ajuste:**
  - Al entrar en modo manual se congela lo que se lleva.
  - Se corrige pulsando hacia el otro lado, y pasa por el cero sin pararse.
  - **L** nivela o estabiliza suavemente, con el aviso «NIVELANDO» o «ESTABILIZANDO».
- En pantallas táctiles no existe.

### 5.4 Daños y derribo

> Código: `js/cockpit.js` (`ZONE_HP`), `js/enemies.js` (`playerDown`)
- **Blindaje:** 100. El daño recibido se multiplica por el factor de la dificultad. En el **A-10**, además, el de balas y misiles por **0,6** (en normal aguanta 5 misiles SAM y cae al sexto; las otras, 3 y al cuarto). En los **blindados**, según por dónde entra el impacto respecto al casco (frente, a menos de 0,8 rad del morro; trasera, a más de 2,4 rad; costado, entre medias) y contra armas ligeras (§4.6). La **integridad** que muestra el panel es este blindaje.
- **Daños por zonas** (solo visuales, para el esquema del armamento y de daños del panel, §13.1):
  - Zonas: cabina, fuselaje, alas izquierda y derecha, motores izquierdo y derecho y cola; el Apache además el rotor. Los blindados: conductor, casco, cadenas izquierda y derecha, motor y torreta.
  - Cada impacto daña la zona por la que entra, según de dónde llega la bala o el misil (con dispersión); sin dirección, una al azar según su tamaño.
  - Cada zona aguanta 35 de daño; una zona destruida pasa el 60 % del sobrante al fuselaje.
  - La zona alcanzada destella en el esquema aunque el blindaje sea infinito (entrenamiento), pero entonces no acumula daño.
  - Al reparar en la base todas mejoran a la vez y quedan limpias con el blindaje a 100; al reaparecer o retomar una aeronave, el daño se reparte según el blindaje que trae.
- **Motor dañado:**
  - Por debajo del 50 % pierde potencia (hasta un 40 % menos a 0).
  - Por debajo del 30 % echa humo gris (con fuego cuanto peor).
- **Autorrotación del Apache:**
  - Si se queda sin blindaje a más de 8 m de altura, el motor se para (aviso y tres pitidos).
  - Cae a 5,5 m/s (9 m/s con F).
  - Si se posa a menos de 9 m/s en suelo llano: «ATERRIZAJE DE EMERGENCIA · TRIPULACIÓN A SALVO», y no cuenta como derribo.
- **Derribo:** explosión y la aeronave desaparece; cuenta como derribo en la valoración. Un blindado sin blindaje queda **DESTRUIDO** (aviso «¡BLINDADO DESTRUIDO!» o «DESTRUIDO · QUEDAN n AERONAVES»).
- **Reaparición:** a los 4 s, en la base (los blindados, en su parque), con blindaje, combustible y munición completos.

### 5.5 Combustible

> Código: `js/flight.js` (`FUEL_MIN`), `js/sensors.js` (`drawFuelGauge`)

- **Depósito:** de 100 % a 0. Dura, a toda potencia, **9 min el Apache, 8 min el A-10 y 6 min el F-14** (blindados: 15 min el M1A1 y 18 el M2: van y vuelven de la base enemiga).
- **Consumo:** en la base (donde se rearma) no gasta; al ralentí (o rodando) el 40 % de eso; crece con la potencia (Apache y blindados: con su velocidad horizontal; aviones: con la palanca de gases, no con la velocidad, así que picar no gasta más) y el postquemador suma hasta otro 100 %.
- **Autonomía:** el combustible que queda dividido por el gasto actual, suavizado (sigue los cambios de gas en ~1 s); se muestra en el panel (§13.1) y en la línea de datos del móvil (§15.3).
- **Avisos:**
  - Por debajo del **25 %**: «COMBUSTIBLE BAJO · VUELVE A LA BASE» en amarillo y un pitido cada 4 s.
  - Por debajo del **10 %**: «COMBUSTIBLE MÍNIMO · VUELVE A LA BASE» en rojo y el pitido cada 1,5 s.
  - En la base no hay aviso.
- **Sin combustible** (tres pitidos): el motor se para.
  - Apache: autorrotación, como sin blindaje (§5.4), con «¡SIN COMBUSTIBLE! AUTORROTACIÓN · POSA EL APACHE DESPACIO».
  - Blindados: el motor se para y no se mueven: «¡SIN COMBUSTIBLE! · MOTOR PARADO · PIDE RELEVO» (con T se elige otro vehículo, §8.3).
  - Aviones: no aceleran (pierden 3 m/s² hasta la mínima, menos lo que dan la bajada o un picado; F frena), no suben y planean bajando a 4 m/s, sin postquemador; aviso «SIN COMBUSTIBLE · PLANEA HASTA LA PISTA» (con «G BAJA EL TREN» si está arriba). Aterrizan con normalidad; tocar el suelo fuera de la pista destruye el avión («SIN COMBUSTIBLE · AVIÓN PERDIDO»). En la pista no ruedan con gas.
- **Repostaje:** en la base, con el rearme (§6.2).
- **Relevo (T):** la aeronave retomada en vuelo conserva su combustible.

### 5.6 Blindados (conducción)

> Código: `js/armor.js` (`groundSlow`, `toggleTurretLock`)

- **Teclas:** **WASD** conducen (solo ellas: las flechas no mueven el vehículo) y las **flechas** apuntan: ← → giran la torreta y ↑ ↓ suben o bajan la mira, igual que Q/E y R (R sube; F ya no baja: fija la torreta).
- **Marcha:** W avanza y S frena y da marcha atrás. La velocidad va hacia la pedida con la aceleración del vehículo; sin gas frena a 4 m/s² y al cambiar de sentido a 14 m/s². Con el motor dañado o sin combustible pierde potencia como las aeronaves (`engine()`); sin combustible no se mueve.
- **Giro:** A/D giran el casco sobre las cadenas, también parado; a toda velocidad, un 30 % más despacio. El giro entra con algo de inercia.
- **Control manual (§5.3):** el avance se conserva al soltar W/S, como un control de crucero (0,8 por segundo con la tecla pulsada); L lo quita. En los blindados solo con Bloq Mayús o la opción: Mayús mantenida es la puntería fina (§6.4).
- **Torreta:** Q/E o ← → la giran, hasta su velocidad (§4.6), y mantiene su rumbo aunque gire el casco. **L** la devuelve al frente (a 1,5 veces su velocidad) y pone la línea de mira horizontal, con «TORRETA AL FRENTE». Con el mando, el stick derecho la gira; en táctil sigue sola al blanco de la cámara (§13.1) si está a menos de 1,4 rad del frente, y si no vuelve al frente.
- **Torreta fijada (F):** F la fija al casco en el ángulo respecto a él que lleva: gira con el casco, y Q/E o ← → mueven ese ángulo; F otra vez la libera (vuelve a estar estabilizada), con «TORRETA FIJADA AL CASCO» / «TORRETA LIBRE» y un pitido. L, fijada, la lleva al frente y la deja fijada ahí. Al cambiar de vehículo, libre. No en táctil (sigue sola al blanco).
- **Mira y cañón:** R o ↑ suben y ↓ baja la línea de mira (en el mando, el stick derecho arriba/abajo; en táctil, la barra) y la computadora de tiro eleva el cañón sobre ella según la distancia medida con el láser. Los detalles, el ajuste fino y la vista del tirador, en §6.4.
- **Dirección de tiro:** la de la torreta. La usan las armas, el fijado, la cámara del blanco y la persecución.
- **Choques** (se mira el punto 2,6 m por delante, o por detrás en marcha atrás):
  - Lo paran edificios, muros, cajas, rocas (§3.2) y cualquier obstáculo de más de 0,9 m que no sea vegetación, los vehículos enemigos (tanques, camiones, antiaéreos, SAM y radar), el mar y el río (salvo por los puentes). Los lagos helados de la tundra se cruzan. Chocar a más de 4 m/s sacude la cámara con un golpe.
  - Los **árboles** los derriba a su paso: frena hasta un 45 % de su velocidad máxima, con un crujido y hojas, y el árbol queda tendido (§3.2).
  - No sale del mapa.
- **Postura:** el morro sube al acelerar y baja al frenar, se ladea en los giros y vibra un poco en marcha.
- **Sin derribo en vuelo:** no hay autorrotación ni colisiones que lo destruyan; sin blindaje queda **DESTRUIDO** (cuenta como derribo, §5.4).

### 5.7 Transformación en mech (oculta)

> Código: `js/airhud.js` (`drawMechSight`), `js/mech.js` (`MAIM_TWIST`)

**Estado: oculto.** No se puede activar: no hay opción para ello (`MECH` vale siempre falso). El código y esta especificación se conservan para retomarlo; con él activo, funcionaría en el entrenamiento (§10), con cualquier vehículo.

- **T** (en táctil, el botón **MECH**, encima del de fuego; en el mando, B) cambia la unidad de vehículo a mech y al revés (con él activo, en el entrenamiento T no abre el cambio de aeronave).
- **La transformación** dura 2,4 s, en tres fases que se solapan: piernas (0–50 %), torso, brazos y armas (30–75 %) y cabina y hombros (60–100 %); al volver, al revés. Cada fase empieza con un golpe de servos (ruido, pitido y un temblor), y mientras dura saltan chispas y humo de las juntas; al empezar, un zumbido que sube (o baja) y el aviso «TRANSFORMACIÓN · MODO MECH» (o «MODO BLINDADO», «MODO AERONAVE»). Mientras tanto no se dispara; en los blindados, tampoco se mueve.
- **Blindados → mech con las piezas del propio vehículo:**
  - **Piernas:** cada tren de rodaje (cadena, ruedas y lo que va en ese costado: faldones, placas, faros) gira hasta quedar casi vertical y se acorta (M1A1, al 60 %; M2, al 65 %): es la espinilla, con su extremo trasero en la rodilla. Bajo el casco salen el muslo (1,7 m; M2, 1,6), un pistón, las rótulas y, en el extremo delantero de la cadena, el pie con espolón. De pie, la cadera queda al 92 % del largo de la pierna: el casco sube 4,2 m (M2, 4,0) y es la cintura.
  - **Torso:** la torreta sube 0,5 m sobre una columna y es el torso; girar la torreta (Q/E) es girar el torso, sin mover las piernas.
  - **Brazos y armas:** salen dos hombreras. El cañón (con un forro de antebrazo) se desplaza al brazo derecho; un brazo izquierdo lleva dos cañones: la M2 de 12,7 mm del M1A1 o la coaxial del M2 disparan desde ahí. Los dos antebrazos apuntan con la elevación del cañón. El M2 sube el lanzador del TOW al hombro izquierdo: se lanza también andando.
  - **Cabina:** la cabeza (bloque, cristal, visor rojo que brilla, cúpula y antenas) sale de la torreta.
  - **M1A1, lanzamisiles de hombro (LRM):** dos cajas de 2×3 tubos se abren detrás, sobre la cesta, algo inclinadas hacia arriba. En mech, el HEAT pasa a ser **«LRM ×6»**: cada disparo es una salva de 6 cohetes, alternando las dos cajas, uno cada 0,1 s, hacia la mira (con algo de dispersión), con su propia recarga de 3 s (independiente del cañón). Gasta munición de HEAT.
  - **Marcha:** cinemática inversa de dos tramos: cada tobillo va al suelo y, al andar, adelante y atrás (0,9 m) y se levanta (0,55 m) al pasar; el casco sube y baja un poco. Con la velocidad (hacia atrás, al revés) y también al girar parado; cada pisada suena y tiembla la cámara. No levanta polvo de cadenas ni giran las ruedas. El casco no se inclina como un carro.
  - **Física:** M1A1, 9 m/s (marcha atrás, 5), aceleración 5, giro 1,5 rad/s y torreta 1,4 rad/s; M2, 11 m/s (6), 6, 1,7 y 1,6. La mira baja hasta −0,35 rad (M2: sube hasta 1,0). Pasa por encima de lo que mida hasta 1,6 m (sacos, cajas, muros bajos) y se sube a ello; vadea el río (el mar no).
  - **Se le ve y se le da antes:** el centro del blanco sube lo mismo que el casco más 0,5 m. El blindaje se iguala: M1A1, frente 0,45, costado 0,55, trasera 0,8 y armas ligeras 0,15; M2, 0,75, 0,85, 1,1 y 0,35. La cámara de persecución sube con él.
- **Aeronaves → mech con las piezas del propio aparato:** cada pieza del modelo va, según dónde está, a una parte del cuerpo; en la transformación viaja de su sitio en el aparato al del mech, girando y cambiando de proporción (cada parte en su fase). Se añaden solo las juntas (cadera, cintura, cuello, hombros, codos, rodillas), los pies y, donde no hay pieza que sirva, el muslo, el antebrazo blindado y la cabeza (como la de los blindados).
  - **Apache:** el fuselaje se pone de pie con el morro arriba (ancho ×1,6, alto ×0,45) y es el torso, con la cabina en el pecho; el TADS del morro (dos ojos y el PNVS) es la cabeza (×1,5); los motores, las hombreras; cada ala corta cuelga del hombro y es el brazo; los lanzadores de Hellfire e Hydra, con sus pilones, son el antebrazo y apuntan adelante; el cañón M230, bajo el antebrazo derecho; los cajones de los costados, de pie, las espinillas; el tren principal, los talones. La viga de cola sube por la espalda con la deriva atrás (al 50 %) y el rotor (al 45 %) gira sobre ella, encima de la cabeza.
  - **A-10:** el fuselaje, de pie con el morro arriba, es el torso; los motores, de pie con la tobera abajo, las espinillas; las góndolas del tren, los muslos; las derivas cuelgan de los hombros (la punta, la hombrera) y son los brazos; las cargas de bajo el ala, juntas, los antebrazos, y el GAU-8, la mano derecha. El ala, la cola y el estabilizador van de pie en la espalda (al 45 %).
  - **F-14:** el morro con la cabina, de pie con el radomo abajo, es el pecho; las góndolas de los motores, de pie con la toma en la rodilla y la tobera abajo, las piernas; los estabilizadores, los brazos; Sparrow, Phoenix y Sidewinder, juntos, los antebrazos, y un cañón en la mano derecha. El fuselaje plano con las alas (que siguen abriéndose y cerrándose con la velocidad) y las derivas va de pie en la espalda (al 42 %).
  - **Mandos y puntería del mech:** W/S andan (o vuelan) adelante y atrás, A/D giran las piernas, Q/E dan pasos de lado y R/F suben y bajan; las **flechas** ya no mueven: apuntan. ←/→ giran el torso respecto a las piernas (1,3 rad/s, hasta 1,5 rad a cada lado) y ↑/↓ suben o bajan la mira (0,9 rad/s, de −0,9 a 0,75 rad); L pone el torso al frente. Al transformarse, la mira empieza al frente y algo abajo (−0,08 rad). La cadera gira hacia donde se anda (de lado, las piernas de lado; hacia atrás, de frente andando al revés) y el torso, la cabeza y los brazos, con la mira. En el suelo no cabecea ni se ladea como un helicóptero. La persecución sigue al torso y sube o baja con la mira.
  - **Telémetro y armas:** cada fotograma mide, cada 3 m y hasta 1500 m desde la cabeza, lo primero que toca la línea de mira (un blanco o lo duro; el follaje no). El cañón apunta a ese punto (sin medir, a 500 m) con la caída y la velocidad propia compensadas y la mitad de dispersión; los cohetes van al mismo punto. Hellfire, Maverick y aire-aire fijan el blanco que hay en la mira o el más cercano a ella (hasta 0,08 rad; de tierra hasta 1500 m, aéreos al alcance del misil) y salen hacia la mira. El racimo y las MK-82 se lanzan en parábola desde el antebrazo izquierdo (vuelo de 0,6 s + 1 s cada 70 m, gravedad 22, hasta 350 m): las bombas caen en la mira y el racimo, apuntado 10 m por encima, se abre al bajar a 12 m del suelo; el círculo de la bomba se dibuja en la mira. En el HUD, la mira son cuatro esquinas (rojas con un blanco en ella) con la distancia debajo y, con el torso girado, «TORSO ◀/▶ N°» encima. Con la mira del TADS (B, el Apache), manda el TADS.
  - **Cuerpo** (A-10, ×1,1; F-14, ×1,15): el cañón dispara desde la mano derecha y los cohetes, misiles y bombas salen del antebrazo izquierdo. Los antebrazos apuntan adonde va el arma (con la mira del TADS, §6.5, también de lado, y la cabeza mira con ella; el TADS va en la cabeza). Las luces de navegación se apagan en mech.
  - **Piernas:** muslo y espinilla con rótulas y pie, con la misma cinemática inversa: en el suelo, el tobillo pisa y anda; en el aire, cuelgan casi rectas con una llama bajo cada pie.
  - **Vuelo:** como el Apache (§5.1): para en el aire, se desplaza de lado y sube y baja. Hasta 20 m/s, aceleración 28, giro 1,5 rad/s, subida 8 m/s; techo 120 m (aviones, 150). Se posa en cualquier sitio, de pie, y camina. **No se estrella:** pasa entre los árboles (palmeras, bosque) andando o volando, sin chocar ni posarse en ellos; contra lo duro (edificios, rocas, muros) se sube a lo que mida hasta 1,6 m y se para ante lo más alto, sin daño.
  - Los aviones, al transformarse en vuelo, frenan poco a poco (18 m/s²) hasta la velocidad del mech. Para volver a avión hace falta estar a 12 m del suelo («GANA ALTURA PARA VOLVER A AVIÓN»): sale con su velocidad, nunca menos de la mínima + 4; parado sobre la pista, vuelve a rodar en ella.
- Tras un relevo (tomar el mando de otra unidad, §8.6) se empieza en forma de vehículo.

---

## 6. Armas del jugador

### 6.1 Arsenal

> Código: `js/fx.js` (`makeParticles`), `js/weapons.js` (`GUIDED_RANGE`, `safeSel`, `predictGun`, `SLAVE_GUN`, `CLUSTER_K`)
| | Apache | A-10 | F-14 |
|---|---|---|---|
| Cañón | M230 de 30 mm: 1200 disparos, 14/s, daño 7, metralla 2,4 m / 11 | GAU-8 de 30 mm: 1150 disparos, 30/s, daño 11, metralla 3,2 m / 12 | M61 Vulcan de 20 mm: 675 disparos, 40/s, daño 6, metralla 1,5 m / 4 |
| Arma 1 | Hydra 70 ×38 (cada 0,11 s) | Hydra 70 ×28 (cada 0,09 s) | AIM-9 Sidewinder ×4 (cada 0,6 s) |
| Arma 2 | Hellfire ×8 (cada 0,9 s) | Maverick ×6 (cada 0,8 s) | AIM-7 Sparrow ×4 (cada 1 s) |
| Arma 3 | Racimo ×6 (cada 1 s) | MK-82 ×10 (cada 0,35 s) | AIM-54 Phoenix ×2 (cada 1,5 s) |
| Bengalas | 20 | 30 | 30 |

- **Selección y disparo:**
  - **0** deja **sin arma** (seguro): no dispara, sin retícula, punto de impacto ni fijado, con el aviso «SIN ARMA» y un pitido grave; **1** elige el cañón y **2 3 4** las armas del soporte. Al cambiar de vehículo, el cañón.
  - **º** (la tecla a la izquierda del 1) recorre las armas, sin pasar por el 0 (con Mayús, hacia atrás; desde el 0, al cañón o a la última); en el mando, LB y RB.
  - **Espacio** dispara la seleccionada.
- **Sin munición:** pitido grave y aviso «SIN …».
- **Alcances en proporción** (real, a la escala del juego; Apache y A-10): cañón ~300 m < cohetes 800 m < guiados 1000 m (1500 m con la mira del TADS).
- **Balas:**
  - Velocidad 160 m/s (280 en el F-14), con la velocidad de la aeronave sumada; vida 1,9 s (~300 m; 1,6 s en el F-14).
  - Caída de 6 m/s² y algo de dispersión.
  - Ayuda contra blancos aéreos: si hay uno cerca de la línea de tiro (a 0,2 rad y 320 m, o a 0,12 rad y 450 m en el F-14), la ráfaga va a su punto de adelanto.
- **Hydra:**
  - Acelera hasta 130 m/s; cae ligeramente y el viento lo desvía.
  - Sale alternando los soportes izquierdo y derecho (±1,6 m en el Apache, ±4,6 m en el A-10). Sin blanco al que apuntarse, los dos **convergen** en el punto de impacto del rombo (el del soporte central): cada pareja cae junta.
- **Hellfire / Maverick:**
  - Se guía al blanco fijado: hasta 120 m/s y giro de 4,5/s; vuela hasta 14 s (llega a 1500 m).
  - Impacto directo: 400 de daño, que destruye un tanque.
  - Explosión de potencia 1,8.
  - El viento no lo desvía.
- **Ordenador de tiro (Apache y A-10)** (fuera de la mira del TADS, §6.5, y del mech): los cohetes (y el cañón del Apache; el del A-10 va fijo en el morro) se apuntan solos, si está a la vista (§13.3), al **objetivo designado** de tierra (Tab, §13.3) o, si no hay, al blanco que sigue la cámara del blanco (§13.1): el cañón, en su torreta, si está a menos de 1,9 rad del morro; los cohetes y el racimo, en sus soportes, si está a menos de 0,12 rad del morro y a menos de 800 m (hay que encararlo). Apuntan a 0,8 m sobre su base, con la caída y el viento compensados como con el TADS (el cañón, también la velocidad propia): la retícula cae sobre él y el racimo se abre sobre él. Sin blanco, como siempre (el morro y el picado de la vista). Al dispararse no se corrigen: no son guiados (si el blanco se mueve o giras, fallan).
- **Racimo (Apache):** vuela como un Hydra y se abre en **14 submuniciones**, de potencia 0,65 cada una, que salen con el 35 % de su velocidad, 2–6 m/s hacia arriba y ±9 m/s a los lados, y caen a 22 m/s² con el viento. Se abre a menos de 9 m del suelo o a los 1,1 s; con la mira del TADS (§6.5), cuando el centro de sus submuniciones caería sobre el punto medido (o a 3 m del suelo). El rombo de la retícula marca dónde cae ese centro.
- **MK-82 (A-10):**
  - Cae con la inercia del avión (gravedad 22 m/s²) y el viento la desvía.
  - Impacto directo: 400 de daño. Explosión de potencia 2,6.
- **Misiles aire-aire del F-14:**
  - Solo contra blancos aéreos; el cañón sí dispara a todo.
  - Fijan solos el blanco aéreo más centrado dentro de su alcance, su cono y una elevación de 0,6 rad.
  - Salen a la velocidad del avión más 20 m/s y aceleran 120 m/s².
  - Guían al punto de intercepción y tienen **espoleta de proximidad** a 7 m.
  - No hacen daño en tierra.

| Misil | Alcance | Cono | Vel. máx. | Giro | Vida | Daño |
|---|---|---|---|---|---|---|
| AIM-9 | 700 m | 0,5 rad | 190 m/s | 6,5 | 5 s | 260 |
| AIM-7 | 1200 m | 0,3 rad | 210 m/s | 4 | 8 s | 320 |
| AIM-54 | 1900 m | 0,18 rad | 230 m/s | 2,6 | 13 s | 420 |

- **Fijado de guiados de tierra (Hellfire / Maverick):**
  - El blanco más cercano y centrado dentro de 1000 m y de 0,55 rad, a la vista (`canSee`, §13.3); con la mira del TADS, el del centro (§6.5).
  - Nunca fijan soldados ni rehenes.
  - Pitido al fijar.
- **Explosiones:**
  - Partículas de fuego y humo, más un fogonazo de luz puntual.
  - Cráter oscuro en el suelo (hasta 160; luego se reutiliza el más antiguo).
  - Daño de área: radio 2,5 + 2,2 × potencia, daño 60 × potencia, decreciente con la distancia.
- **Puntería (dirección de disparo):**
  - En la cámara de persecución, picado suave de 5–9° en los aviones y 6–11° en el Apache, según la altura sobre el suelo.
  - El cañón del A-10, fijo en el morro: a ese picado se suma el cabeceo del avión (al picar, la ráfaga baja con el morro), y en vuelo nivelado baja lo que haga falta para caer a menos de 300 m (atan(altura / 300)).
  - En las cámaras cenitales, hacia un punto del suelo (sobre el relieve) por delante, que crece con la altura sobre el suelo.
  - El F-14 dispara por donde apunta el morro.
  - Las miras se colocan donde de verdad impacta cada arma, simulando la misma trayectoria (`predictGun` / `predictRocket`), con caída y viento.

### 6.2 Rearme

> Código: `js/weapons.js` (`onPad`)
- **Apache:** posado a menos de 7 m del centro del helipuerto y quieto.
- **Aviones:** parados en la pista.
- **Blindados:** parados (menos de 0,5 m/s) a menos de 7 m del centro del parque de blindados (§4.6, §6.3).
- **Ritmo:**
  - Repara 20/s (aviones 45/s) y repone el cañón a 500/s (aviones 900/s).
  - Reposta el depósito entero en 6 s (aviones 4 s); también se rearma si solo falta combustible.
  - Repone una unidad de cada arma y de bengalas cada 0,15 s (aviones cada 0,07 s), con un pitido.
- **Base bajo ataque:** no se rearma.
- **En una avanzada tuya** (§8.8), el Apache y los blindados, a la mitad de velocidad.
- **Aviones, al terminar (o si no hacía falta):** al cabo de 1 s se colocan en la **cabecera de la pista**, con el aviso «LISTO PARA DESPEGAR».

### 6.3 Armas de los blindados

> Código: `js/armor.js` (`SMOKE_TIME`), `js/weapons.js` (`predictShot`)

| | M1A1 Abrams | M2 Bradley |
|---|---|---|
| Cañón (0) | Coaxial M240 de 7,62 mm: 2400 disparos, 10/s, daño 2,5, metralla 0,8 m / 1,5 | Bushmaster M242 de 25 mm, explosiva: 600 disparos, 4/s, daño 12, metralla 2,2 m / 8 |
| Arma 1 | APFSDS M829 ×22 (recarga del cañón: 4 s) | APDS de 25 mm ×300 (cada 0,25 s) |
| Arma 2 | HEAT M830 ×18 (recarga del cañón: 4 s) | TOW ×7 (cada 1,5 s; dos en el lanzador) |
| Arma 3 | M2 de 12,7 mm ×900 (cada 0,14 s) | Coaxial M240C de 7,62 mm ×1600 (cada 0,1 s) |
| Humo (X) | 6 salvas | 6 salvas |

- **Balas** (cañón y ametralladoras): salen de la boca del arma (la M2 del M1A1, de la cúpula del jefe) con su propia balística, más la velocidad del vehículo:

| | Velocidad | Caída | Vida | Contra tanques |
|---|---|---|---|---|
| Coaxial (7,62 mm) | 280 m/s | 6 m/s² | 2 s | ×0,1 |
| M2 (12,7 mm), daño 6 | 260 m/s | 6 m/s² | 2,5 s | ×0,25 |
| Bushmaster explosiva | 260 m/s | 5 m/s² | 3 s | ×0,35 |
| APDS de 25 mm, daño 24 | 330 m/s | 4 m/s² | 3 s | ×1 (×0,5 contra edificios) |

  - Contra helicópteros cerca de la línea de la torreta (0,25 rad y 380 m), la ráfaga va a su punto de adelanto.
- **Cañón de 120 mm (M1A1):** las dos municiones comparten la recarga de 4 s.
  - Al disparar: fogonazo, humo en la boca, polvo levantado alrededor del casco, retroceso del cañón, sacudida de la cámara y estampido.
  - El proyectil es balístico y se mira su impacto en pasos de 1 m, con trazadora.
  - **APFSDS:** 420 m/s, caída 3 m/s², 3,2 s; impacto directo 320 (la mitad contra edificios y estructuras); explosión pequeña (potencia 0,45).
  - **HEAT:** 280 m/s, caída 5 m/s², 3,6 s; impacto directo 220 (×0,7 contra tanques) y explosión de potencia 1,4, que sirve contra todo.
- **TOW (M2):** guiado como el Hellfire (§6.1), hasta 80 m/s; impacto directo 400 y explosión de potencia 1,8.
  - Solo con el vehículo **parado** (menos de 0,5 m/s) y el lanzador **arriba**: se levanta solo en ~1,25 s al elegir el TOW parado y baja al moverse. Si no, «DETENTE PARA LANZAR EL TOW».
  - Dos misiles listos en el lanzador; gastados los dos, recarga en 10 s («TOW RECARGADO»).
  - Fija blancos a 500 m (como los guiados de tierra de §6.1, en la dirección de la torreta).
- **Puntería:** línea de mira, láser, computadora de tiro y vista del tirador, en §6.4.
- **Humo (X):**
  - Cada salva (cada 1,5 s como mucho) levanta una cortina en abanico por delante de la torreta, a 10–22 m, que dura unos 9 s.
  - Mientras estés a menos de 16 m de su centro, las unidades enemigas a más de 30 m no te ven ni te disparan, y cada misil que viene a por ti pierde el blanco con la probabilidad de las bengalas de la dificultad.
  - En táctil sale sola, como las bengalas (§15.3).
- **Rearme:** parado en el recuadro amarillo del parque de blindados (§4.6). Las ametralladoras y el cañón se recargan en cintas (el total en 3 s); el resto, una unidad cada 0,15 s, como el Apache, y el lanzador del TOW queda con dos misiles listos.
- **Sonido:** la turbina del M1A1 silba (de 320 Hz, subiendo con la velocidad); el diésel del M2 retumba (de 120 Hz), con el traqueteo de las cadenas.

### 6.4 Puntería de los blindados

> Código: `js/armor.js` (`AIM_TAP`, `GUNNER_MAGS`, `SIGHT_COL`)

- **Línea de mira y cañón:** el jugador mueve la **línea de mira** (rumbo de la torreta `S.tyaw` y elevación `S.losEl`). El cañón (`S.gunEl`) se eleva sobre ella lo que pide la distancia (la **computadora de tiro**), para que el arma elegida dé justo en el punto de la mira a esa distancia, con la caída de su proyectil. Cambiar de arma vuelve a calcularlo. El cañón se mueve a 0,5 rad/s y siempre dentro de sus límites (§4.6).
- **Distancia:** la medida con el **láser**; sin medir, la de la **mira de combate**, 500 m.
- **Láser (G; en el mando, pulsar el stick derecho):**
  - **Con un blanco elegido** (el designado o, si no, el de la cámara del blanco; vivo, a la vista y a menos de 4000 m): la mira se fija en él y **lo sigue** (`fcs.track`). La torreta gira sola hacia él a su velocidad, la mira sube o baja a su centro y la distancia se mide sin parar, así que el cañón se eleva solo. Pitido agudo y «LÁSER · SIGUE · 1240 m»; en la vista del tirador, abajo a la derecha, «G SIGUE».
  - **Sin blanco elegido:** recorre la línea de mira, desde el visor, metro a metro hasta 4000 m, y se queda con lo primero que encuentra: un blanco (también rehenes), un obstáculo (edificio, árbol…) o el suelo. Si es un blanco, lo sigue como arriba; si es otra cosa, pitido agudo y «LÁSER · 1240 m», y la distancia se queda hasta volver a medir. Sin retorno: pitido grave, «LÁSER · SIN RETORNO» y vuelve la mira de combate.
  - **Soltar el seguimiento:** G otra vez, mover la mira (Q/E, ← →, R, ↑ ↓ o el stick), L (torreta al frente) o F (torreta fijada al casco): «LÁSER · SEGUIMIENTO LIBRE». Si el blanco queda tapado, se destruye o se aleja más de 4000 m: «LÁSER · BLANCO PERDIDO», en ámbar. En los dos casos se queda la última distancia medida. En el modo mech no sigue: solo mide.
- **Ajuste fino:**
  - Q/E o ← → (torreta) y R o ↑ ↓ (mira): un toque corto mueve muy poco (6 % de la velocidad durante los primeros 0,3 s) y, mantenida, la tecla acelera hasta la velocidad máxima en ~1 s.
  - La mira sube o baja a 0,25 rad/s como máximo.
  - **Mayús** mantenida: todo a un 20 % (en la vista del tirador, «FINA»). En los blindados el control manual del avance (§5.6) queda solo con Bloq Mayús o la opción.
  - Mando: curva cuadrática (fino al empezar a inclinar el stick).
  - En la vista del tirador, además, ×2/aumento (×0,67 a ×3, ×0,33 a ×6 y ×0,17 a ×12).
- **Táctil:** la torreta y la mira siguen solas al centro del blanco de la cámara (§13.1) y lo miden sin parar; la barra sube o baja la mira a mano.
- **Vista del tirador (B; en el mando, la cruceta derecha; en táctil, no: la mira sigue sola al blanco):**
  - La cámara pasa al visor de la torreta y mira por la línea de mira, sin el propio vehículo a la vista, estabilizada, con plano lejano de 4000 m. Con «MIRA DEL TIRADOR»; al salir, el nombre de la cámara.
  - Aumento ×3, ×6 o ×12 (empieza en ×6): el campo de visión se divide por él. Z lo sube y Mayús + Z lo baja; + −, la rueda y la cruceta arriba/abajo, también (Z y ZOOM, en la ventana del mapa).
  - Al salir, la persecución arranca desde el visor. Se sale sola al quedar destruido.
  - **Simbología** (verde, con contorno oscuro): fuera de un círculo de 0,47 × el lado menor, negro (el ocular). Dentro, barras gruesas desde los lados y desde abajo que dejan un hueco en el centro, un punto central y una escala en milésimas (0,001 rad) en la horizontal y bajo el centro: las marcas cada 1, 2, 5 o 10 milésimas, las más juntas que queden a 9 px o más, más largas cada cinco.
  - A la izquierda: «MIRA ×6», el arma elegida y su munición, el estado del cañón principal («CARGADO» o «RECARGANDO 2,1 s», en ámbar) o del TOW («TOW LISTO ×2», «LANZADOR ABAJO», «RECARGANDO…») y «FINA» con Mayús.
  - A la derecha: la distancia medida (o «MIRA DE COMBATE 500 m», en ámbar), la elevación de la mira («EL +1,2°»), el rumbo de la torreta respecto al casco («AZ 35°», positivo a la derecha) y la tecla del láser («G LÁSER», o «G SIGUE» mientras sigue a un blanco).
  - Siguen las miras de impacto de §13.3 (sin la línea hasta el vehículo) y los cuadros de los blancos.
- **Miras del HUD** (§13.3): se colocan donde de verdad impacta cada arma, simulando su trayectoria hasta el primer blanco o el suelo (`predictShot`).

### 6.5 Mira del Apache (TADS)

> Código: `js/tads.js`

- **B** en el Apache (como la vista del tirador de los blindados, §6.4) pone la cámara en la torreta del morro (5,2 m por delante y 0,6 m por debajo del centro; nunca a menos de 1 m del suelo), sin el propio helicóptero a la vista, con aumento ×3, ×6 o ×12 (Z más, Mayús + Z menos, + −, la rueda; empieza en ×6) y la misma retícula y ocular. B otra vez, o abrir la vista de mando, sale.
- **Controles:** mientras está abierta, solo las **flechas** mueven la mira (↑/↓ la suben y bajan, ←/→ la giran; en el mando, el stick izquierdo, y entonces el helicóptero no avanza ni gira con él). **W A S D, Q E y R F siguen pilotando** el helicóptero como siempre (también en control manual); la mira, estabilizada, mantiene su rumbo al girar hasta su tope a cada lado.
- **La mira:** estabilizada (mantiene su rumbo aunque el helicóptero se mueva), hasta 1,9 rad a cada lado del morro, entre −1,05 y +0,3 rad de elevación; al abrirla, donde mira el morro y 0,15 rad hacia abajo. Velocidad, 0,6 rad/s a fondo a ×3 (a ×6 la mitad, a ×12 la cuarta parte; la elevación, al 70 %), con el arranque fino y Mayús al 20 % de §6.4.
- **Telémetro automático:** cada fotograma mide, cada 2 m y hasta 2500 m, lo primero que toca la línea de mira: un blanco o lo duro y el suelo (el follaje no). Arriba a la derecha, la distancia («--- m» si no hay nada), la elevación, el rumbo respecto al morro y «LÁSER AUTOMÁTICO».
- **Armas:** el cañón, esclavo de la mira, apunta al punto medido (sin medir, a 600 m) con la caída de la bala y la velocidad del helicóptero compensadas, y su dispersión baja al 35 %. Los cohetes van al mismo punto, con su caída y el viento compensados (la puntería se corrige con su trayectoria simulada, en tres pasadas: el rombo de impacto cae sobre la cruz) y el racimo se abre sobre él. El Hellfire fija el blanco del centro (o el más cercano a él, a menos de 0,05 rad y 1500 m), con «FIJADO» o «SIN BLANCO» a la izquierda.
- El A-10 y el F-14 no tienen esta mira.

---

## 7. Enemigos

### 7.1 Unidades de tierra

> Código: `js/enemies.js` (`NIGHT_SIGHT`, `LOW_AGL`, `sees`, `launchAtgm`), `js/secondary.js`, `js/targets.js`, `js/weapons.js` (`simTick`)
- **Modelos:**
  - Construidos con muchas piezas pequeñas.
  - Las piezas fijas se funden en una malla por material y por grupo móvil (casco, torreta, cañones) para reducir las llamadas de dibujo.
  - Todas llevan un **aro rojo** en el suelo mientras están vivas (soldados y rehenes, uno propio).

| Unidad | Vida | Modelo y comportamiento |
|---|---|---|
| Tanque | 160 | Casco, glacis, cadenas con ruedas, torreta con cesta, cúpula, ametralladora, lanzafumígenos, antena y cañón con freno de boca. **Solo te alcanza si vuelas por debajo de 14 m** y a menos de 75 m. Proyectil de 14 de daño a 95 m/s, cada 4,5–6,5 s. |
| Camión | 50 | Cabina, capó, caja con lona y arcos, depósitos, rueda de repuesto. Algunos circulan por la carretera (9 m/s, en los dos sentidos) o en convoy por una ruta recta de ida y vuelta. |
| Antiaéreo | 110 | Autopropulsado con 4 cañones y radar giratorio. Alcance de 70 m, o **115 m con su radar en pie**; espera en silencio hasta tenerte cerca (§7.4). Ráfagas de 9 disparos (3 de daño); dispersión 0,09 (0,03 guiado). |
| Lanzadera SAM | 120 | Camión con raíl de 2 misiles que gira y se eleva, gatos estabilizadores y radar de guiado. Alcance de 480 m (600 con el radar en pie) si vuelas a más de 5 m del suelo y sin obstáculos en medio (menos volando bajo, §7.2); tiene que fijarte antes de lanzar (§7.5); lanza cada 8–12 s y luego cambia de sitio (§7.4); recarga los dos misiles a los 18 s. |
| Soldado | 10 | Algo exagerado para verse desde el aire. Patrulla cerca de su posición (1,6 m/s) y dispara si estás a menos de 48 m (1 de daño, cada 1,2–3,4 s). Al morir cae al suelo. |
| Helicóptero | 90 | Fuselaje, cabina, motores, botalón, alas cortas con cohetes, patines y cañón de morro; rotor y rotor de cola giratorios. Patrulla en círculo de 140 m; si te ve a menos de 320 m te rodea a 110 m (al menos a 18 m y 6 m por encima de ti) y dispara ráfagas de 7 disparos a menos de 230 m, cada 3–5 s. Al derribarlo cae y arde. |
| Cuartel | 280 | Nave con tejado, puerta, sacos terreros y bandera; es un obstáculo. |
| Refinería | depósitos 120, columna 150 | Tres depósitos y una columna de destilación unidos por tuberías; al destruir uno hay reacción en cadena. |
| Radar | 160 | Torre de celosía con antena parabólica giratoria y caseta. Avisa a las defensas antiaéreas y da más alcance a los SAM (§7.4). Al destruirlo: «RADAR DESTRUIDO · ANTIAÉREOS SIN GUÍA». |
| Rehén | 4 | Civil con las manos en alto que agita los brazos; aro verde. |

- **Línea de visión (`sees`):** soldados, tanques, antiaéreos y helicópteros solo te ven (y por tanto se alertan, avisan y disparan) si nada se interpone, como las lanzaderas SAM: ni obstáculos duros (rocas, edificios…) ni bosque (dos árboles o más, §3.2) entre sus ojos y tú. Los ojos: el soldado a 1,5 m, el tanque a 2,2 m (la torreta), el antiaéreo a 2,5 m y el helicóptero a su altura. Se mira cada 0,25 s y solo a menos de su alcance de visión.
- **Contra los blindados** (§4.6; las misiones son las mismas):
  - **Tanques:** te ven a 450 m y disparan a menos de **380 m** si tienen línea de tiro libre (sin obstáculos duros, rocas incluidas, ni bosque —dos árboles o más, §3.2— entre su cañón, a 2,2 m, y tu torreta, a 0,5 m sobre el punto de impacto; muestras cada 2 m, la misma línea de visión de arriba): proyectil de 30 de daño a 220 m/s, dispersión 0,006, cada 4,5–6,5 s. Alertados, solo buscan cobertura más allá de ese alcance.
  - **Soldados:** te ven a 160 m. Uno de cada tres (al azar, 35 %) lleva **lanzacohetes (RPG)**: a menos de 110 m y si te ve (línea de visión desde 1,5 m), cada 7–11 s, un cohete que sale a 70 m/s (hasta 75), corrige poco (giro 0,5), dura 3 s y hace 18 de daño.
  - **Helicópteros:** además de las ráfagas, un **misil contracarro** cada 10–14 s si estás a menos de 450 m y te ve (si estás a cubierto, lo vuelve a intentar al cabo de 1 s): sale a 40 m/s y acelera hasta 85, giro 2,2, vida 9 s, daño 30.
  - Antiaéreos y helicópteros disparan como siempre (armas ligeras: apenas les hacen daño). Las lanzaderas SAM y el radar no los ven (van pegados al suelo) y los cazas no los atacan.
  - Disparos y misiles apuntan al centro del vehículo (≈ 1 m sobre el suelo); las balas aciertan a menos de 2,6 m de él y los misiles a menos de 2,6 m. Los ecos del suelo no les hacen perder misiles (§7.2).
  - El **humo** (§6.3) los oculta; en el parque de blindados (60 m alrededor) no les disparan, como en la base.
  - Aviso «BAJO FUEGO ENEMIGO» en lugar de «AMENAZA ANTIAÉREA».
- **Destrucción:** materiales calcinados, torreta desplazada, restos que arden de 10 a 16 s y luego dejan siempre una columna de humo. Edificios, refinería y radar se aplastan.
- **Disparo enemigo:**
  - Trazadoras naranjas (un grupo de 140) que apuntan al punto de adelanto del blanco.
  - Dispersión según la dificultad.
  - En el tanque, el proyectil es más grueso.
- **Vista nocturna del enemigo (`nightSight`):**
  - De día: alcance ×1 y dispersión ×1.
  - De noche: alcance ×0,7 y dispersión ×1,5. Los vehículos del jugador **no llevan luces** (ni foco, ni luces de navegación, ni faros): siempre se vuela a oscuras.
  - El alcance al que te ven y te disparan las unidades de tierra, los helicópteros y el radar se multiplica además por el de la dificultad (**×0,85 / ×1 / ×1,3**, §16). El detector (§13.1) usa el mismo alcance.
- **Avisos:**
  - Pitido de radar mientras hay una amenaza antiaérea (salvo si alguna te sigue para lanzar: entonces suenan los tonos de §7.5).
  - Aviso «AMENAZA ANTIAÉREA» en el toast.

### 7.2 Misiles enemigos y bengalas

> Código: `js/airhud.js` (`drawMissileWarn`), `js/enemies.js` (`LOW_AGL`, `samMissiles`, `near`)
- **Misil SAM:**
  - Sale a 30 m/s y acelera hasta 110 m/s.
  - Gira 1,9/s; vida 11 s; daño 32.
  - Deja estela de humo y fuego.
- **Aviso de misil:**
  - Pitido mientras te persigue, más rápido y agudo cuanto más cerca está el más próximo: cada 0,36 s a 1200 m o más y cada 0,06 s encima, de 1600 a 2500 Hz (en el F-14, tono suave cada 0,55 a 0,15 s, de 900 a 1400 Hz).
  - **En pantalla** (HUD, todos los vehículos): cada misil que te persigue, si está a la vista, con un rombo rojo encima y su distancia; si no, una flecha roja en el borde de la pantalla (una elipse a 46 px de los lados y 70 px de arriba y abajo) en su dirección respecto a la cámara (arriba, delante; abajo, detrás), con «MISIL» y la distancia. A menos de 400 m parpadea.
  - Toast «¡MISIL! · X BENGALAS» (o «SIN BENGALAS · ESQUIVA»); en los blindados, «¡MISIL! · X HUMO» (o «SIN HUMO · CÚBRETE»).
  - Por radio, «¡Misil, misil! Bengalas».
- **Bengalas (X):** (en los blindados, X lanza humo, §6.3)
  - Un par por pulsación, cada 0,45 s como mínimo; duran 3,2 s.
  - Cada misil a menos de 900 m se desvía con la probabilidad de la dificultad (95 %, 85 % o 55 %).
- **En táctil las bengalas salen solas:** una tanda con el misil a 480 m y otra a 220 m.
- **Vuelo bajo** (cuenta la altura sobre el suelo o el obstáculo que tengas debajo):
  - **Ocultación:** un obstáculo duro (edificio, roca, barco…) o un bosque (dos árboles o más, §3.2) más alto que la línea entre el raíl de la lanzadera (3 m sobre ella) y la aeronave le corta la vista: ni te sigue ni dispara. Se comprueba cada 0,25 s, con muestras cada 6 m, a menos de 480 m.
  - **Ecos del suelo:** por debajo de 20 m el radar ve peor, en proporción hasta 5 m: el alcance baja hasta la mitad (240 m) y el fijado (§7.5) tarda hasta 2,5 s más. A 5 m o menos no te ve.
  - **Misiles que te persiguen** (de las lanzaderas y de los cazas): por debajo de 20 m pueden perder el blanco, con una probabilidad de hasta el 20 % por segundo pegado al suelo (en proporción entre 20 y 5 m). Se suma a las bengalas y al tonel. No afecta a los que van a por el Black Hawk.

### 7.3 Cazas enemigos (Sukhoi)

> Código: `js/fighters.js` (`MANEUVERS`, `waves`)
- **Modelo Flanker:**
  - Morro largo y caído con radomo grande y cabina alta con lomo de «cobra».
  - LERX curvas, alas trapezoidales con misil en la punta.
  - Motores separados con el «aguijón» de cola, vigas de cola con derivas rectas y estrella roja.
  - El Su-30 lleva canards y cabina biplaza; el Su-35, toberas mayores.

| Tipo | Vida | Giro | Velocidad | Misiles | Alcance de misil | Bengalas | Color |
|---|---|---|---|---|---|---|---|
| Su-27 | 220 | 0,62 | 78 m/s | 2 | 800 m | 25 % | `#6f8fb3` |
| Su-30 | 260 | 0,72 | 82 m/s | 3 | 950 m | 35 % | `#5c636b` |
| Su-35 | 300 | 0,86 | 88 m/s | 4 | 1100 m | 45 % | `#a7b9c8` |

- **Pericia según la dificultad:** 0,62, 0,85 o 1,05. Escala el viraje, las esperas entre disparos y la puntería.
- **Comportamiento:**
  - Patrulla en círculo hasta que despegas.
  - Ataca apuntando por delante de ti (más adelanto cuanto más diestro); si te tiene a la cola, iguala tu velocidad.
- **Defensa (ruptura o maniobra):**
  - Si le llega un misil (y no está ya en una maniobra evasiva: ruptura, tonel o picado en S), o si lo tienes a la cola (a menos de 420 m, con una probabilidad de 0,8 × pericia por segundo y pasada la espera de 4–6,5 s de la anterior), elige al azar entre la ruptura y las maniobras que sabe y puede hacer.
  - **Ruptura (break):** viraje cerrado (×1,25) hasta un rumbo fijo (1,6–2,6 rad), subiendo 40 m o bajando 30; luego recto hasta los 4,5 s. Peso 2.
  - Las demás pesan lo indicado × su factor de maniobra × pericia, y cada una espera lo suyo × (1,2 − 0,3 × pericia) antes de repetirse.
- **Maniobras** (repertorio y factor: Su-27 tonel, picado en S y yo-yo alto, ×0,8; Su-30 todas, ×1; Su-35 todas, ×1,4):

| Maniobra | Cuándo | Peso | Dura | Espera | Qué hace |
|---|---|---|---|---|---|
| Tonel | misil, o a menos de 380 m | 1,4 | 1,3 s | 6 s | Vuelta completa sobre su eje, recto, desplazándose de lado hasta 20 m/s: tus balas fallan. |
| Picado en S | a más de 170 m del suelo | 1,2 (con misil, 2) | 3,2 s | 12 s | Primer cuarto: medio tonel hasta quedar invertido. Luego media vuelta de rumbo hacia abajo (hasta −50 m/s de descenso), acelerando a ×1,25. Nivela a 40 m del suelo. |
| Tijeras | sin misil, a menos de 320 m | 1,5 | 5 s | 12 s | Virajes cerrados (×1,3) alternos cada 1,25 s, a ×0,55 de su velocidad (al menos 45 m/s), para que te pases. |
| Cobra | sin misil, a menos de 280 m y acercándote más deprisa que el 90 % de su velocidad | 2,5 | 2,6 s | 16 s | Rumbo fijo; el morro sube hasta 1,65 rad (pasa la vertical) en el primer 30 %, se mantiene hasta el 55 % y vuelve. Frena a ×0,3 y luego recupera a ×0,75. Al acabar, el cañón queda listo. |
| Yo-yo alto | atacando, a 120–420 m, con el F-14 a 0,5–1,4 rad de su morro y a menos de 380 m del suelo; probabilidad 0,7 × factor × pericia por segundo | — | 3,2 s | 9 s | Primera mitad: sube 60 m virando hacia ti (×1,35) a ×0,75 de velocidad; segunda: cae a tu altura por dentro de tu viraje (×1,15) a ×1,1. Cuenta como ataque en el detector. |

- En el entrenamiento, con AVISO DE MANIOBRAS (§10), cada maniobra se anuncia al empezar («SU-35 · COBRA», amarillo, 1,8 s, sin radio) si el caza está a menos de 1500 m.
- **Evitar el círculo de Lufbery:**
  - Tras cruzarse sigue recto unos segundos.
  - Si se cruzan dos veces o lleva un rato sin poder apuntarte, se aleja trepando («extender») y vuelve a entrar.
- **Límites de vuelo:** nunca por debajo de 30 m sobre el suelo ni por encima de 480 m; nunca dentro del escudo de la base; nunca fuera del mapa.
- **Armas:**
  - Misil: a más de 220 m, dentro de su alcance, con un ángulo menor de 0,35 rad y **tras fijarte** (§7.5). Hasta 135 m/s, giro 1,6, daño 34. Espera de (9–14 s)/pericia.
  - Cañón: a menos de 380 m y con un ángulo menor de 0,14 rad. Ráfagas de 6 a 300 m/s, daño 2,5.
- **Defensa contra tus misiles:** una vez por misil, cerca, suelta bengalas y puede engañarlo (el Sidewinder es el más fácil de engañar).
- **Avisos:** mientras haya uno en combate, «BANDIDO EN COMBATE»; el seguimiento y el fijado de su radar, §7.5.
- **Oleadas:**
  - Cada oleada **despega de la pista de la base enemiga** (§3.6), uno cada 4 s, y va hacia ti: su zona de patrulla, a 1300–1700 m por delante de ti (o al norte si estás en pista). A más de 1200 m de ella vuelan a ×1,35 de su velocidad. Si te alejas más de 2600 m, la zona se va contigo cada 15 s.
  - En la pista ya son blanco.
  - La siguiente oleada sale 4 s después de derribar la anterior.
  - Avisos «CONTACTO · n × SU-27» y «NUEVOS CONTACTOS …».

---

### 7.4 Coordinación y tácticas

> Código: `js/enemies.js` (`SAM_R`), `js/tactics.js` (`AMB_R`)

- **Red de alerta:**
  - Una unidad armada (lanzadera SAM, antiaéreo, tanque, soldado, helicóptero o camión) que te ve se alerta y avisa por radio a las que tiene a menos de **150 / 300 / 500 m** (fácil / normal / difícil), como mucho cada 3 s.
  - Te ven: el SAM y el antiaéreo cuando te tienen a tiro (el antiaéreo, aunque esté en silencio); el tanque a 150 m; el soldado a 90 m; el helicóptero cuando va a por ti.
  - Al destruir una unidad armada, o al dañarla sin destruirla, las cercanas también se alertan.
  - Alertada (25 s, que se renuevan mientras te vean), sabe dónde te vieron: la lanzadera SAM y los antiaéreos giran hacia ese punto y la lanzadera fija en el 40 % del tiempo; el tanque gira la torreta hacia allí.
  - Aviso «TE HAN DETECTADO · EL ENEMIGO ESTÁ ALERTA» en amarillo cuando un aviso alerta a dos o más unidades (como mucho cada 40 s).
- **Radar:**
  - Te ve a 900 m (×0,7 de noche, como el resto), menos volando bajo (como los SAM, §7.2), nunca a 5 m o menos ni con un obstáculo en medio; cada segundo avisa a las lanzaderas SAM y antiaéreos a menos de 1500 m.
  - Con él en pie, las lanzaderas SAM alcanzan **600 m** en vez de 480 y el vuelo bajo les afecta la mitad.
- **Lanzaderas SAM: disparar y moverse.** 1,5 s después de lanzar se mueven a 6 m/s a otro sitio libre (sin agua ni obstáculos) a 25–40 m, alejándose de ti y a menos de 70 m de su posición inicial; mientras, no disparan, y al llegar tardan 2 s en desplegarse.
- **Antiaéreos en emboscada:**
  - Con el radar apagado (no gira ni sale en el detector, §13.1, ni da el aviso de amenaza) te siguen con los cañones en silencio.
  - Abren fuego cuando estás a menos del 60 % de su alcance o si les has dañado; desde entonces disparan con normalidad hasta perderte 10 s.
- **Convoyes:**
  - Llevan un **antiaéreo de escolta** en cabeza, a 30 m, que va con ellos por la ruta.
  - Alertados, aceleran hasta ×1,6 y se separan al doble de distancia entre vehículos.
- **Tanques:**
  - Alertados y con la aeronave a más de 75 m: cada 4 s buscan cubrirse tras el obstáculo (edificio o árbol de al menos 2,5 m) más cercano a menos de 60 m, del lado contrario a donde te vieron y a menos de 70 m de su posición inicial; van a 4 m/s.
  - Al fijarlos con un Hellfire o un Maverick, lanzan humo con la probabilidad de la dificultad (**30 / 50 / 80 %**; un intento cada 20 s): una nube que dura 7 s. Un misil guiado que va a por un tanque en el humo pierde el blanco la mitad de las veces y sigue recto.
- **Infantería:** alertada, corre (3,5 m/s) a cubrirse tras el obstáculo de al menos 1,5 m más cercano a menos de 25 m, del lado contrario a donde te vieron; si no hay, se dispersa a 8–15 m alejándose de ti. Allí se queda, mirando hacia ti y disparando si estás a tiro, hasta que pasa la alerta.
- **Fuego y movimiento** (contra una amenaza de tierra: tu blindado, si te tiene localizado, las tropas propias o los blindados de la pareja, el apoyo y el modo Mando, la más cercana a menos de 700 m):
  - **Tanques:** con dos o más libres en su complejo y la amenaza a más de 120 m, se turnan cada 6 s: la mitad avanza (a 4 m/s) hasta 50 m hacia ella, a la cobertura más cercana a ese punto (a menos de 35 m; si no hay, a un punto libre), sin alejarse más de 220 m de su posición; la otra mitad se queda quieta cubriéndola y disparando. Mira cada 2 s; mientras, no busca la cobertura de siempre.
  - **Infantería a cubierto:** cada 6 s, con la amenaza a 60–400 m, la mitad (fija por soldado) salta a la cobertura más cercana a un punto 25 m más cerca de ella (o a un punto libre), sin alejarse más de 120 m de su posición.
- **Emboscadas** (misiones con tropas propias; las aposta el mando enemigo, §7.6, en su primer paso): nivel de dificultad + 1 puestos. Cada uno, en el punto con más árboles a menos de 18 m de 30 tomados al azar entre el 30 y el 75 % del camino de la base al objetivo de las tropas y a 50–110 m a un lado (en suelo libre y a más de 250 m de otro puesto). Van allí los tanques libres más cercanos (2; 1 en fácil) y 4 soldados, a menos de 2000 m. Apostados, esperan **quietos y sin disparar** (ni a ti, ni a las tropas, ni a las unidades del modo Mando) hasta que una fuerza propia pasa a menos de **180 m** de alguno o le dan; entonces se alertan todos a la vez hacia ella y abren fuego: «¡EMBOSCADA!» (en rojo). Los emboscados no cuentan como reservas del mando enemigo. Las emboscadas, y a cuál pertenece cada unidad, viajan en el relevo.
- **Helicópteros:**
  - Alertados, van a buscarte donde te vieron (en círculo de 70 m), si está a menos de 900 m de su zona.
  - Con dos o más atacándote a la vez: el más cercano se pone delante de tu rumbo y el siguiente detrás (a 110 m, oscilando ±0,7 rad), en vez de rodearte.
- **Apoyo mutuo** (normal y difícil):
  - Una unidad armada dañada que sigue en pie se alerta, avisa a las cercanas y pide apoyo (como mucho una petición por zona cada 12 s).
  - Acuden las unidades de **otras** zonas a menos de **400 / 650 m** (normal / difícil; en fácil no hay apoyo; la infantería, a menos de 300 m), empezando por las más cercanas y por cupo: **1 / 2 tanques**, 1 antiaéreo y **4 / 6 soldados**. No acuden las que van en convoy, en marcha o los camiones.
  - Van a un sitio libre a 12–40 m de la unidad atacada (tanques y antiaéreos a 8 m/s, la infantería corriendo a 3,5 m/s) y se quedan a defender esa zona. El antiaéreo dispara mientras va; la infantería, no.
  - Los helicópteros a menos del doble de esa distancia se alertan y salen a buscarte.
  - Aviso «EL ENEMIGO ENVÍA APOYO A LA ZONA» en amarillo (como mucho cada 45 s).
- **Refuerzos:**
  - Si caen tres unidades armadas (**dos en difícil**) en 90 s a menos de 350 m unas de otras, el enemigo pide ayuda a esa zona.
  - Una petición sí y otra no (en normal y difícil) llega una **columna de tierra**: 1 / 2 tanques (normal / difícil) y un camión con infantería salen del parque de blindados de la base enemiga (§3.6), por la carretera, y se plantan allí; aviso «EL ENEMIGO PIDE REFUERZOS · BLINDADOS EN CAMINO».
  - Las demás veces, **1 / 2 / 3 helicópteros** que despegan del helipuerto de la base enemiga, patrullan allí y llegan alertados; aviso «EL ENEMIGO PIDE REFUERZOS · HELICÓPTEROS EN CAMINO».
  - Como mucho una petición cada 100 s × el factor de cadencia de la dificultad (150 / 100 / 55 s) y **1 / 3 / 6** por misión; no en el vuelo libre ni el entrenamiento, ni con el F-14.
  - Avisos en rojo. Cuentan para los objetivos, como los demás refuerzos (§9.4).
- **Cambio de aeronave:** la alerta de cada unidad, las bajas recientes, las peticiones de refuerzos y de apoyo y adónde iba cada unidad que acudía en apoyo se conservan; las lanzaderas SAM, los tanques y los antiaéreos que se movieron siguen donde estaban.

### 7.5 Aviso de radar: seguimiento y fijado

> Código: `js/airhud.js` (`drawSpikeCue`), `js/enemies.js` (`SAM_LOCK`, `missile`), `js/fighters.js` (`TRACK_AIM`)
- **Antes de lanzar un misil, te fijan.** Dos niveles: **te sigue** (el radar te tiene, va fijando) y **te ha fijado** (lanzará en cuanto pueda).
- **Lanzadera SAM:** te sigue mientras te tiene a tiro (§7.1, §7.2). Tarda **1,5 s** en fijarte, más hasta 2,5 s volando bajo (§7.2); alertada (§7.4), el 40 % de ese tiempo. Sin misil en el raíl, desplegándose o en el entrenamiento pasivo, solo te sigue.
- **Caza:** te sigue con un misil a bordo, a más de 150 m, a menos de 1,2 × su alcance de misil y con el morro a menos de 0,6 rad de ti. Tarda **2,4 s / pericia** en fijarte (×1 a ×2 volando bajo, por debajo de 20 m); si te pierde, el fijado se va soltando (×1,5 de deprisa) y un **tonel** lo deshace (×4). Solo lanza fijado.
- **Avisos** (de la peor amenaza; la más cercana si hay varias iguales). Con un misil en el aire contra ti mandan los avisos de misil (§7.2):
  - **Sonido:** mientras te sigue, doble pitido grave (720 Hz) cada 1,1 s, que se acelera hasta 0,5 s según avanza el fijado; fijado, gorjeo continuo de dos tonos (1250 / 950 Hz cada 0,12 s). Sustituyen al pitido de amenaza antiaérea.
  - **Detector (RWR, §13.1):** la unidad, en un cuadrado con una línea discontinua hasta el centro: ámbar mientras te sigue, rojo y parpadeando al fijarte (su letra también en rojo); abajo, **TRK** o **LOCK** parpadeando.
  - **HUD (§13.3):** un arco en un círculo alrededor del centro de la pantalla en la dirección de la amenaza, como en el detector (arriba, delante; abajo, detrás): ámbar y fino, que se alarga según avanza el fijado, con su letra (F o S); fijado, rojo, grueso y parpadeando con **LOCK**.
  - **Toast (§13.2):** fijado, «¡CAZA TE FIJA! · ROMPE O TONEL (teclas)» o «¡SAM TE FIJA! · VUELA BAJO O CÚBRETE», en rojo; mientras te sigue, «RADAR · UN CAZA TE SIGUE» o «UN SAM TE SIGUE», en amarillo.


### 7.6 Mando enemigo

> Código: `js/tactics.js` (`CMDR_T`)

- Por encima de cada unidad (§7.4), un **mando enemigo** mira el frente entero cada 3 s (no en el vuelo libre ni en los entrenamientos, ni con el enemigo pasivo).
- **Zonas:** cada complejo es una zona, con su centro (la media de las posiciones de casa de sus unidades de tierra), su **fuerza** (tanque 3, antiaéreo 2, SAM 2, camión 1, soldado 0,5) y la fuerza más alta que ha tenido. Su **amenaza**: el peso de las fuerzas propias a menos de 500 m de su centro (tú, si no estás en la base, 3; tanques del avance 3; soldados propios 0,6; blindados de la pareja, el apoyo o el modo Mando 3; aeronaves 2) más sus bajas de los últimos 30 s. Su **presión**: amenaza / fuerza (al menos 1). Zona tranquila: sin amenaza.
- **Reservas:** a la zona con más presión (0,8 o más, con fuerza, una vez cada 30 s × el factor de cadencia de la dificultad por zona) acuden unidades libres (en pie, sin alerta, quietas, fuera de los convoyes y sin otra misión) de las zonas tranquilas a menos de 1500 m, las más cercanas primero: tanques (tantos como el nivel de dificultad: 0, 1 o 2), un antiaéreo (no en fácil) y 2 + 2 × nivel soldados. Van a un punto libre a 15–50 m del centro y se quedan a defenderla. «EL ENEMIGO REFUERZA LA ZONA ATACADA».
- **Contraataque:** si las tropas propias ya avanzan, cada 150 s × el factor de cadencia y como mucho nivel + 1 veces por misión, los tanques libres de zonas tranquilas a menos de 1800 m de las tropas (nivel + 1; hacen falta 2, o 1 en fácil) van a cortarles el paso: a un punto 220 m al norte del centro de las tropas y 120 m a un lado (al azar), junto a la cobertura más cercana si la hay (como al cubrirse, §7.4), en fila cada 14 m. «EL ENEMIGO CONTRAATACA · BLINDADOS HACIA LAS TROPAS» (en rojo).
- **Repliegue:** un tanque, antiaéreo o soldado que se queda con menos del 35 % de vida y sin ninguna compañera de su zona a menos de 100 m, o todas las de una zona amenazada con menos del 25 % de la fuerza que tuvo, se retiran a la zona tranquila más fuerte (fuerza 3 o más) a menos de 1500 m, a 15–50 m de su centro, y se quedan a defenderla (una sola vez). «EL ENEMIGO SE REPLIEGA».
- **Defensa por capas:** cuando una zona que tenía antiaéreos o SAM se queda sin ninguno (y le queda algo en pie), el helicóptero enemigo libre (sin atacar) más cercano pasa a patrullar sobre ella (una vez por zona). «HELICÓPTEROS ENEMIGOS CUBREN SUS DEFENSAS CAÍDAS».
- Se mueven como las del apoyo mutuo (§7.4): a su velocidad, sin dejar de disparar los antiaéreos, y al llegar esa pasa a ser su posición. Los avisos, uno cada 30 s como mucho (el del contraataque siempre) y no si estás derribado.
- El estado del mando (fuerzas que tuvo cada zona, contraataques, esperas) viaja en el relevo con el resto de la coordinación (§7.4).

## 8. Aliados

### 8.1 Black Hawk (UH-60), en las misiones de rescate

> Código: `js/blackhawk.js`, `js/secondary.js` (`rescued`)
- **Modelo:** fuselaje alto con la puerta corredera abierta, botalón largo y rotor de 4 palas.
- **Parámetros:** 100 de blindaje, 24 m/s (40 a más de 600 m de su destino), crucero a 30 m sobre el suelo. Tiene su propio helipuerto en la base.
- **Ciclo del rescate:**
  - Despega cuando un grupo de rehenes tiene la zona despejada (ningún enemigo armado cerca).
  - Aterriza a unos 20 m de los rehenes, por el lado de la base.
  - Los rehenes corren a la puerta (3,2 m/s) y suben, con un pitido creciente por cada uno.
  - Vuelve a la base; al llegar, los rehenes quedan rescatados.
- **Si la zona se calienta:** espera dando vueltas.
- **Fuego enemigo contra él:**
  - Antiaéreo: 380 m.
  - Helicóptero: 230 m.
  - Tanque: 260 m, si vuela por debajo de 25 m.
  - Soldado: 130 m.
  - SAM: 480 m.
- **Bengalas:** las suelta solo y desvían el misil con la probabilidad de la dificultad × 0,75.
- **Si lo derriban:** se pierden los rehenes a bordo y sale otro a los **40 s**.
- **HUD del Black Hawk:**
  - Rombo blanco con barra de blindaje (o flecha en el borde de la pantalla).
  - Rojo y parpadeando cuando le disparan, con el aviso «¡BLACK HAWK BAJO FUEGO! · BLINDAJE n%».
  - Rombo en el minimapa y su ruta en el mapa.
- **Fuego amigo:** si matas a un rehén, aviso «REHÉN ABATIDO».

### 8.2 Tropas propias (todas las misiones de la lista)

> Código: `js/landing.js`
- **Columna:** tres carriles, cada uno con un tanque y cuatro soldados, con un **aro verde**.
- **En tierra:**
  - Forman 150 m al norte de la base.
  - Al empezar se acercan al frente (`ENEMY_MAX_Z + 70`), «LA COLUMNA PROPIA SE ACERCA AL FRENTE», y avanzan: «LAS TROPAS AVANZAN · APÓYALAS».
  - Lejos de su objetivo (a más de 500 m) y sin fuego encima, marchan a 9 m/s; cerca, 1,5 veces más rápido que en la playa.
  - Cruzan el río por los puentes (§3.9).
- **En el Pacífico:**
  - Tres **lanchas de desembarco** (casco plano, bordas, rampa y puente; 160 de blindaje, 7 m/s) esperan junto al portaaviones.
  - Salen 10 s después de empezar: «LAS LANCHAS DE DESEMBARCO SALEN HACIA LA PLAYA · CÚBRELAS».
  - En la arena bajan la rampa y desembarcan un tanque y cuatro soldados: «UNA LANCHA HA DESEMBARCADO» y luego «TROPAS EN TIERRA · CABEZA DE PLAYA ESTABLECIDA».
  - Una lancha hundida se repone a los 30 s.
- **Destino del avance:** la base enemiga; en el rescate, los rehenes pendientes más cercanos a la base.
- **Captura:** cuando un aliado llega a 95 m del cuartel enemigo sin enemigos armados cerca: «BASE ENEMIGA TOMADA».
- **Combate:**
  - Disparan a tanques, camiones, antiaéreos, SAM y soldados.
  - Sus bajas no cuentan como tuyas y su fuego solo daña a su blanco.
  - El enemigo les dispara con las mismas balas.
  - Tus armas no les hacen daño.
- **Reposición:** si caen todas las tropas, sale otra columna u oleada a los 35 s («NUEVA COLUMNA EN CAMINO» o «NUEVA OLEADA DE DESEMBARCO EN CAMINO»).
- **Aviso al perder un tanque:** «TANQUE PROPIO DESTRUIDO».

### 8.3 Flota y relevo de aeronave (tecla T)

> Código: `index.html`, `js/aircraft.js` (`vehKits`), `js/armor.js` (`driveToward`), `js/command.js` (`cmdSwap`), `js/ferry.js`, `js/menus.js`, `js/missions.js` (`AIRCRAFT`), `js/objectives.js` (`SWAP_ORDER`, `swapAircraft`)

- **Cuándo se puede cambiar:** en cualquier misión y en cualquier momento, también en vuelo (no muerto, no en autorrotación, sin menú abierto).
- **Menú de aeronaves (T, o PAUSA › CAMBIAR DE AERONAVE):** pausa el juego y lista las tres (F-14, A-10, Apache), y después los dos blindados (M1A1, M2), cada uno con su estado: **EN VUELO** (la tuya: elegirla vuelve al vuelo; en un blindado, **EN MARCHA**), **EN LA BASE**, **VOLVIENDO A LA BASE** o **EN APOYO** (§8.5). El foco empieza en la siguiente a la tuya. CONTINUAR o Esc vuelven al vuelo.
- **Cómo funciona:** al instante, sin recargar la página ni fundido.
  - El vehículo del jugador cambia en caliente (`setVehicle`): la física, el modelo (uno por tipo, construido la primera vez que se lleva y guardado para las siguientes), las armas y la munición, el esquema de daños, el panel (el radar solo en el F-14), las vistas de cámara, el sonido del motor y los alcances del enemigo contra lo que llevas. Lo que depende del vehículo se recalcula en cada cambio (`onVehicle`).
  - La misión sigue tal cual: enemigos, cazas, oleadas, Black Hawk y rehenes, refuerzos, tropas, árboles caídos, punto de referencia (M), tiempo y marcador.
  - Aviso en pantalla y por radio («Relevo en A-10 · el Apache vuelve a la base»; en el modo Mando, «· el Apache sigue con su orden»).
  - La armadura, el combustible y la munición del que tomas son los suyos: el que estaba en el campo, como estaba; el de la base, reparado, rearmado y con el depósito lleno.
  - Lo que se tenía pulsado se suelta, y la mira del artillero o del tirador se cierra.
  - Las rocas son coberturas con cualquier vehículo (§4.6): el terreno no se rehace.
  - El caminante (mech, §5.7, oculto) se queda con las medidas del vehículo con el que se cargó la página.
- **Modo Mando (§8.6):** la tuya pasa a la IA con su orden (en reserva, vuelve a la base; posada en la base, se queda) y tomas una del otro tipo: la elegida en la vista de mando o, si no, una en el campo, una que vuelve o una de la base (nunca una destruida: «… EN REPARACIÓN»). La que estaba en el campo se toma donde está.
- **La aeronave que dejas** la toma el piloto automático y vuelve sola a la base:
  - Apache: crucero a 28 m/s y 30 m de altura, recto al helipuerto, donde se posa.
  - A-10: crucero a 45 m/s y 60 m de altura; aterriza a 34 m/s.
  - F-14: crucero a 65 m/s y 70 m de altura; aterriza a 46 m/s.
  - Los aviones hacen la aproximación por el sur: van a un punto a 900 m de la cabecera, bajan por el eje de la pista hasta la toma y ruedan hasta parar. Si llegan mal alineados, dan otra vuelta.
  - Blindados: por tierra hasta su parque (§4.6), a 11 m/s el M1A1 y 12 m/s el M2. Rodean los edificios, las rocas y el agua (§3.9); si les corta el paso un vehículo, prueban rumbos a los lados (0, ±0,6, ±1,2, ±1,8 rad); los árboles los atraviesan. Si llevan más de 60 s atascados, llegan igualmente (los recoge una grúa).
  - Un blindado retomado aparece en el suelo, parado y con la torreta al frente.
- **El que dejas en su parque** (o la aeronave en la base) se queda allí, listo.
- **Mientras regresa:** no la atacan y se ve en el minimapa y en el mapa con un punto amarillo.
- **Al llegar:** «… EN LA BASE · REPARADO Y REARMADO».
- **Si la retomas antes de que llegue:** sigue donde esté, con su blindaje y su munición.

### 8.4 Pareja (wingman)

> Código: `js/wingman.js` (`groundAllies`, `heliAllies`)
- **Cuándo:** ya en ningún modo: no hay opción ni en las misiones ni en el entrenamiento (se quitó PAREJA de sus opciones); está la fuerza del modo Mando (§8.6). Las tablas y el vuelo de abajo valen también para el apoyo (§8.5) y el modo Mando.
- **Tipo y aparición:**
  - Es del mismo tipo que tu aeronave (con T cambia con ella).
  - Aparece a tu lado al despegar: «PAREJA EN FORMACIÓN». Vuela en formación a tu derecha y algo por detrás; aviso «PAREJA: ATACO …».

| | Apache | A-10 | F-14 |
|---|---|---|---|
| Crucero / máxima | 26 / 38 m/s | 70 / 84 m/s | 120 / 160 m/s |
| Giro | 1,4 | 0,75 | 0,9 |
| Altura de crucero | 26 m | 140 m | 260 m |
| Hueco en formación (derecha, detrás) | 16, 14 m | 45, 40 m | 55, 50 m |
| Alcance de ataque | 300 m (se queda a 170 m) | 900 m | 1400 m |
| Cañón | ráfagas de 10, daño 3 | ráfagas de 22, daño 6 | ráfagas de 16, daño 5 |
| Misil guiado | cada 7 s, daño 70 | cada 9 s, daño 90 | cada 6 s, daño 120 |
| Ataca | tierra y helicópteros | tierra y helicópteros | solo cazas |

| Blindados | M1A1 | M2 |
|---|---|---|
| Crucero / máxima | 12 / 17 m/s | 12 / 17 m/s |
| Giro | 0,8 | 0,9 |
| Hueco en formación (derecha, detrás) | 14, 16 m | 14, 16 m |
| Alcance de ataque | 600 m (se queda a 320 m) | 500 m (se queda a 280 m) |
| Ametralladora / cañón | ráfagas de 12, daño 2 | ráfagas de 6, daño 10 |
| Cañón principal / TOW | cada 7 s, daño 220 | cada 14 s, daño 300 |
| Ataca | tierra y helicópteros | tierra y helicópteros |

- **Vuelo de la pareja:**
  - Helicóptero: vuela a su punto y, en formación, suma tu velocidad. Con un blanco de tierra se queda al alcance de sus misiles (0,85 × su alcance: 255 m el Apache, fuera del de los tanques y la infantería; contra uno que vuela, a su distancia de ataque), encarándolo. Tras cada misil se desplaza de lado (0,15–0,3 rad alrededor del blanco, hasta 0,5 de su sitio): dispara y cambia de posición. Se aparta de los otros helicópteros propios que tenga a menos de 45 m.
  - Aviones: pasadas de ataque (correr y extender), persecución de cazas y ajuste de velocidad en formación. Varios del modo Mando con la misma orden: sin blanco, cada uno en su punto del círculo (repartidos, no superpuestos); en la pasada, lejos (a más de 700 m), cada uno apunta a un lado del blanco (250 m entre ellos), para llegar por rumbos distintos.
  - Blindados: por tierra (como los que vuelven a su parque, §8.3) hasta su sitio de tiro o su hueco en la formación, con la torreta hacia el blanco; disparan cuando la torreta lo apunta (0,1 rad). Lo mismo para los del apoyo y los del modo Mando (§8.6):
    - **Línea de tiro:** solo disparan si la ven libre (las rocas y los edificios la cortan, como a los enemigos; un árbol suelto no; se mira cada segundo); no gastan munición contra una roca.
    - **Sitio de tiro** (cada segundo): si desde donde están ya ven el blanco a menos de 1,15 × su distancia de ataque, se quedan. Si no, buscan alrededor del blanco, a su distancia de ataque o un 25 % más cerca y girando hasta 1,4 rad a cada lado de su ángulo, un punto de suelo libre con línea de tiro; prefieren el más cercano a su ángulo y, a igualdad, el que tiene una cobertura (roca o edificio de más de 2 m) a menos de 14 m. Sin ninguno, van a su distancia por su ángulo.
    - **A cubierto:** mientras recargan el cañón principal o el TOW (más de 2,5 s) o con el blindaje por debajo de 55, si el blanco los tiene a tiro (a menos de 1,4 × su distancia), se ponen detrás de la roca o el edificio más cercano (a menos de 30 m, del lado contrario al blanco) y, al tenerlo listo, vuelven a salir a tirar.
    - **Sin amontonarse:** su destino se aparta de los otros blindados propios que tenga a menos de 12 m.
- **Limitaciones:** el enemigo no le dispara y sus derribos no cuentan como tuyos.
- **Indicadores:** rombo azul en pantalla con «PAREJA» y la distancia (flecha en el borde si está fuera de la vista) y punto azul en el minimapa.

### 8.5 Apoyo conjunto (A-10, Apache y F-14)

> Código: `js/support.js`

- **Cuándo:** nunca sale por su cuenta: en todas las misiones y entrenamientos está la fuerza del modo Mando (§8.6), y **todas sus aeronaves y vehículos esperan tus órdenes** en la base (orden BASE). El código del apoyo (`supports`) solo se activaría en una misión conjunta sin modo Mando, que hoy no hay. Lo que sigue describe cómo se comportaría.
- **En difícil, las tres siempre en el aire:** pilotes la que pilotes (también el F-14), las otras dos vuelan todo el tiempo.
  - F-14: protección aérea; sale sin esperar a que aparezca nadie y no se vuelve con el cielo despejado.
  - A-10: limpia el terreno.
  - Apache: apoya a las tropas.
  - Salen a los 5 s aunque estés en tierra, si no ocupas su pista o su helipuerto.
  - Cada salida dura hasta 240 s o 4 misiles. Al volver una, a los 2 s sale otra a relevarla, sin esperar a que la primera aterrice.
  - Solo se avisa de la primera salida de cada una (la del F-14, «… · PROTECCIÓN AÉREA»), y de los ataques como mucho cada 15 s.
  - Si cambias la dificultad en vuelo, se aplica al momento.
- **F-14 de refuerzo (fácil y normal):**
  - Sale cuando llevan 4 s en vuelo cazas Sukhoi (estén donde estén) o helicópteros enemigos a menos de 1500 m de ti o de las tropas propias: «APOYO F-14 EN CAMINO · AERONAVES ENEMIGAS EN LA ZONA».
  - Además de por misiles o por tiempo, vuelve a los 8 s de no quedar ninguno: «APOYO F-14: CIELO DESPEJADO, VUELVO A LA BASE». Sale de nuevo si aparecen más.
  - A los cazas los persigue; a los helicópteros los ataca en pasadas.
- **Son las aeronaves de la flota (§8.3):**
  - Sale cuando está en la base, han pasado 5 s y estás en el aire (con un blindado, a más de 50 m de su parque): «APOYO A-10 EN CAMINO · MISIÓN CONJUNTA». Los aviones, de uno en uno, hacen la carrera desde la cabecera de la pista (16 m/s², sube a partir de 50 m/s) y el Apache se eleva del helipuerto a 6 m/s.
  - Con 4 misiles por salida: al gastarlos, o a los 100 s, vuelve con el piloto automático: «APOYO A-10: VUELVO A LA BASE A REARMAR». A los 25 s de llegar sale otra vez.
  - Si la eliges con T, la tomas donde esté (en el menú, «EN APOYO»), con toda su munición; la que dejas vuelve a la base y, al llegar, sale como tu apoyo. Las demás que apoyen también a la nueva siguen donde estaban, con sus misiles; las que no, vuelven a la base.
  - Al cumplir (o fracasar) la misión, vuelve a la base.
- **Blancos,** por este orden:
  1. El que ya tenía, hasta destruirlo (el F-14, también hasta que un helicóptero se aleje a más de 2100 m de ti y de las tropas).
  2. **El A-10 y el Apache no te siguen:** cada uno elige el suyo por todo el frente, el más cercano a él, contando cada puesto de su lista como un 35 % más de distancia y lo que está a menos de 300 m de las tropas propias como la mitad. Nunca eligen dos el mismo.
  3. El F-14, los cazas estén donde estén y los helicópteros a menos de 1500 m de ti o de las tropas.

| | De lo que mejor a lo que peor se le da |
|---|---|
| A-10 | tanque, SAM, antiaéreo, radar, camión, soldado, helicóptero |
| Apache | helicóptero, soldado, camión, antiaéreo, tanque, SAM, radar |
| F-14 | cazas (todos por igual), helicóptero |

- **Sin blanco:** el F-14 espera donde estés (o con las tropas, si estás en la base o derribado); el A-10 y el Apache, con las tropas. Los aviones, en círculo de 600 m.
- **Vuelo, armas y limitaciones:** los de la pareja de su tipo (§8.4); no gasta misiles en soldados, el enemigo no le dispara y sus derribos no cuentan como tuyos, pero sí para los objetivos.
- **Indicadores:** «APOYO A-10: ATACO TANQUE» al cambiar de grupo enemigo (si no hay otro aviso), rombo azul con «APOYO A-10» y la distancia, punto azul en el minimapa y en el mapa, y su estado en la ventana del mapa (§13.4).

### 8.6 Modo Mando

> Código: `index.html`, `js/cmdkeys.js` (`CMD_KB_HINTS`), `js/command.js` (`cmdFirst`, `CMD_AD`, `CMD_CHAINS`, `CMD_GTHREAT`, `CMD_STANCES`, `cmdTypeCombos`, `cmdHasGoal`, `cmdNextUnit`, `drawCmdKeys`, `cmdAlertStep`, `CMD_DOCK_NAME`, `CMD_GROUPS_N`, `CMD_GOALS_OLD`, `cwSide`, `CMD_HELP_FONT`, `cmdKbCap`, `cmdHelpReadPaint`), `js/missions.js`

> **Estado: experimental.** Funciona como se describe aquí, pero todavía no es el modo de estrategia en tiempo real que se busca; se deja así de momento. Lo pendiente: que se maneje con la soltura de un juego de estrategia (elegir y ordenar grupos grandes con fluidez) y cazas enemigos en el entrenamiento. No se ha probado a fondo en el navegador.

- **Cuándo:** en todas las misiones de la lista, siempre (no hay opción) y en los entrenamientos (§10: como apoyo que mandas tú); nunca en el vuelo libre. Convive con la pareja del entrenamiento (§8.4); con ella no hay apoyo conjunto (§8.5): todas las aeronaves y vehículos esperan tus órdenes. Se manda desde la **vista de mando**: tecla **Y**, o **MANDO** en tu mapa (§13.4: a todo el ancho, encima de SEGUIR).
- **La fuerza:** 3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14; una de las de tu tipo es la tuya. Cada una se llama por su tipo y su número («M2·2»; la única de un tipo, solo por el tipo). Las demás empiezan **en la base, en reserva** (orden BASE) y salen al recibir cualquier otra orden; la IA las lleva (vuelo, conducción y armas de la pareja de su tipo, §8.4), cada una con su **orden**. Sin ninguna en el campo, se juega como siempre.
- **Relevo (T, §8.3):** tomas una del tipo elegido: la elegida en la vista de mando o, si no, una que esté en el campo, una que vuelva o una de la base (no una destruida), donde esté, con su blindaje, su combustible y su munición (la de tu aeronave, en la misma fracción que le quedaba de misiles). La que dejas **sigue con su orden** donde estaba (si estabas posado en la base, queda en la base): «… · EL M1A1 SIGUE CON SU ORDEN»; si no tenía (BASE), vuelve a la base por sí misma («… · EL M1A1 VUELVE A LA BASE»). En el menú de T, un tipo con unidades en el campo o en reparación lo dice («2 EN EL CAMPO · 1 EN LA BASE · 1 EN REPARACIÓN»); si no, lo de siempre. No se puede tomar un tipo con todas destruidas («M2 EN REPARACIÓN»). El estado de todas, con sus órdenes, viaja con el relevo.
- **Salidas:** al recibir una orden, escalonadas (1,2 s entre una y la siguiente de las que la reciben juntas). Los blindados salen de su parque, cada uno de su sitio: en filas de 6, a 7 m uno de otro delante del recuadro (9 m entre filas), y esperan si hay alguien encima; el Apache, del helipuerto, de uno en uno y sin nadie a menos de 8 m; los aviones, de uno en uno desde la cabecera de la pista, y no mientras estés en tierra con tu avión.
- **Recursos por salida:**

| | Misiles o proyectiles | Combustible | Daño que recibe |
|---|---|---|---|
| Apache | 8 | 420 s | ×1 |
| A-10 | 6 | 480 s | ×0,6 |
| F-14 | 6 | 420 s | ×1 |
| M1A1 | 30 | — | ×0,4 |
| M2 | 7 | — | ×0,8 |

  - Las armas ligeras (menos de 5 de daño) solo hacen un 10 % a los blindados.
  - Con menos de 30 de blindaje, sin misiles, sin combustible o con la orden BASE, vuelve sola a la base: «M2·2: VUELVO A LA BASE · DAÑADO» (SIN MUNICIÓN, SIN COMBUSTIBLE). Va con su propio vuelo o conducción (sin atacar ni recibir fuego) y, al llegar (los blindados a 12 m de su sitio del parque, el Apache a 30 m de la base, los aviones, que dan vueltas de 600 m alrededor, a 750 m del centro de la pista), se retira del campo. A los 20 s sale otra vez, reparada y rearmada, y sigue con su orden (con BASE se queda en reserva).
  - Por debajo de 60 de blindaje avisa una vez: «M2: ME HAN DADO · BLINDAJE 54 %».
  - **Derribada o destruida:** explota, «M2 DESTRUIDO · EN LA BASE EN 60 s» (las aeronaves, DERRIBADO) y, a los 60 s, «M2 REPARADO EN LA BASE»; sale de nuevo con su orden.
  - Al cumplir (o fracasar) la misión, vuelven todas a la base.
- **Órdenes** (cada medio segundo cada unidad elige blanco y punto al que ir según la suya):

| Orden | Qué hace |
|---|---|
| TAREAS (tipos de blanco) | Sin zona, va a por los blancos de esos tipos por todo el frente, el más cercano a ella primero (con su lista de preferencias). **Con zona** (si al darle la tarea defendía una zona o tenía la orden IR, o si con tareas se le da ZONA, que las conserva), solo los que estén a menos de su radio de esa zona, el más cercano a su centro primero. Sin ninguno, se defiende y espera en su sitio (de la zona o del frente): «M2: SIN BLANCOS DE MIS TAREAS». Al quitarle la última tarea, vuelve a DEFENDER LA ZONA (sin zona, LIBRE). Tipos: CAZAS, HELICÓPTEROS, SAM, RADAR, ANTIAÉREOS, BLINDADOS (tanques y camiones) e INFANTERÍA; cada unidad, solo los que puede atacar (el F-14, cazas y helicópteros). |
| LIBRE | Como el apoyo: el blanco más cercano a ella por todo el frente (a menos de 2500 m; el F-14, los cazas estén donde estén), con su lista de preferencias; sin blanco, con las tropas propias (el F-14, contigo). |
| ESCOLTAR a X | Ataca lo que esté a menos de 0,7 × su radio de X y va a su lado: los blindados, a 12 m a un lado y 14 m (más 6 por cada otro que escolte lo mismo) detrás; el Apache, a 25 m y 35 m detrás; los aviones, en círculo sobre X (para ellos es CUBRIR). |
| CUBRIR a X (o a varias) | Ataca lo que esté a menos de su radio del centro de las cubiertas, desde más lejos: blindados a 22 m y 45 m detrás, Apache a 40 m y 140 m detrás, aviones en círculo de 600 m. |
| ATACAR un complejo | Va a por las unidades de ese complejo que puede atacar, la más cercana primero. Al no quedar ninguna, espera («… · ESPERO ÓRDENES»: se queda donde está, defendiéndose, con la orden ESPERA ÓRDENES). |
| DEFENDER LA ZONA (el F-14, PATRULLA AÉREA) | Va a ese punto y ataca lo que esté a menos del radio de la zona: el que se marcó al darla (con ZONA, arrastrando desde el centro: 40–2 500 m) o, si no, el de su tipo. Las tareas con zona usan el mismo. |
| (Sitio en la zona) | Las que comparten zona (o, con tareas sin zona, el frente) no se amontonan en el centro: cada una espera en su sitio de un corro alrededor (las de tierra en uno y las que vuelan en otro), de radio 22 m por unidad (las que vuelan, 70) entre 40 m (150) y el 40 % de su radio de acción; una sola, en el centro. |
| IR / MANTENER | Va a ese punto (MANTENER: donde está) y se queda; solo se defiende. Varias a la vez no se amontonan: cada una a su hueco, en filas de tres hacia el sur del punto (16 m entre blindados; 60 m entre las que vuelan), y su destino se ve en la vista con un aro y una cruz sobre el suelo (también el de las que aún están en la base). |
| BASE | Vuelve a la base y se queda allí, en reserva. |

  - Radio: Apache 600 m, A-10 900, F-14 2500, M1A1 450, M2 400. Si no tiene blanco por su orden, se defiende de lo que esté a menos de 0,6 × su alcance de ataque; con OBJETIVOS elegidos, solo de esos tipos y de lo que puede dispararle (a las aeronaves: cazas, helicópteros, antiaéreos y SAM; a los blindados: tanques, antiaéreos, infantería y helicópteros), nunca de camiones ni radares si no están entre ellos. Con TODO, de cualquier cosa.
  - Si lo que escolta o cubre no está en misión, actúa como LIBRE.
  - El F-14 solo ataca cazas y helicópteros; los demás, lo de su lista (§8.4). Entre varias, cada una evita el blanco de otra (cuenta como un 60 % más lejos).
  - Preferencias de los blindados: M1A1 tanque, helicóptero, antiaéreo, soldado, camión, SAM, radar; M2 soldado, helicóptero, camión, antiaéreo, tanque, SAM, radar. Las aeronaves, las del apoyo (§8.5).
  - Al cambiar de blanco (salvo en LIBRE) lo dice en el aviso, sin radio: «M2: ATACO SOLDADO».
  - **TAREAS POR TIPO** (solo en la fuerza automática del móvil, §15.3): A-10 SAM y RADAR, Apache TANQUES y CAMIONES, F-14 CAZAS y HELICÓPTEROS (todo el espacio aéreo), M1A1 y M2 INFANTERÍA, TANQUES y CAMIONES.
  - Tu unidad también tiene orden: la que seguirá al dejarla (al abrir la vista de mando, si no tenía, MANTENER donde está).
- **El enemigo también les dispara** (además de a ti), a la más cercana de las que puede, con línea de tiro libre donde se indica (las rocas y los edificios cubren; los árboles, solo en grupo, §3.2):

| Enemigo | Contra | Alcance | Cada | Daño |
|---|---|---|---|---|
| Tanque | blindados (línea libre) | 380 m | 6 s | 22, proyectil a 220 m/s |
| Tanque | aeronaves a menos de 14 m | 75 m | 6 s | 14 |
| Antiaéreo | aeronaves | 350 m | 0,8 s | 3 |
| Antiaéreo | blindados (línea libre) | 300 m | 1,2 s | 3 |
| Soldado con lanzacohetes (35 %) | blindados (línea libre) | 110 m | 9 s | 18, cohete (75 m/s, gira 0,6, 3 s) |
| Soldado | aeronaves a menos de 14 m | 110 m | 2,5 s | 1 |
| Helicóptero | todas | 300 m | 1,6 s | 3 |
| Helicóptero | blindados | 450 m | 12 s | 30, misil (85 m/s) |
| SAM | aeronaves a más de 25 m | 700 m | 14 s | 45, misil (180 m/s) |
| Caza | aeronaves | 900 m | 12 s | 40, misil (230 m/s) |

  - Alcances por la dificultad (`D().see`); cadencia (`D().rate`), puntería (`D().acc`) y daño (`D().dmg`) también. En el entrenamiento pasivo, nada.
  - Los misiles van guiados (giro 3; el cohete 0,6) y nueve segundos como mucho; contra una aeronave, que suelta bengalas, el 45 % se engaña al cabo de 0,6–1,6 s y sigue recto. Explotan al acercarse a menos de 4 m o al tocar el suelo.
- **Los blindados no se atraviesan:** los de la IA se apartan entre sí y de ti (a menos de 3,4 m más su radio), y tú no puedes atravesarlos.
- **Indicadores:** rombo azul con su nombre («M2·2») y la distancia en pantalla, punto azul en el minimapa y en el mapa de objetivos.
- **Vista de mando (tecla Y, también desde tu mapa; no en el móvil, §15.3):** como un juego de estrategia en tiempo real: el **campo de batalla real**, en 3D, a pantalla completa, con una cámara libre sobre el terreno y una capa con las marcas encima. Todo el cuadro de mando va en la **consola**, semitransparente: una columna a la **derecha** (o a la izquierda, en Opciones) y, en vertical, abajo (40 % del alto); el campo queda despejado al lado. (Abajo, por filas: la **cabecera** (el mensaje y, en táctil, PAUSA y MENÚ); el aviso pendiente, si lo hay (§8.6, avisos con acción), en una línea; la fuerza y lo elegido; las órdenes; y la lista de ENEMIGOS.) Todo cabe en la pantalla: nada se desplaza. La consola **se ve siempre** (no se pliega: es el cuadro de mando). El HUD de puntería (§13.1) no se ve (tampoco al abrirla en pausa).
  - **En vivo:** el juego sigue y se ve moverse todo (la capa de marcas, a cada fotograma; la consola, cada medio segundo). **Espacio** o **PAUSA** lo paran («EN PAUSA» arriba, en el centro; el botón dice REANUDAR); en pausa la cámara se sigue moviendo. Los avisos (§13.2) siguen visibles, encima.
  - **Posición de la consola:** **DERECHA** (la de siempre) o **IZQUIERDA**, solo en Opciones («Consola del Mando»; se guarda). En vertical, abajo. A un lado es **una sola barra** de todo el alto (27 % del ancho, entre 300 y 390 px), **sin pestañas**, con **arriba lo fijo y siempre a la vista y abajo lo que cambia**, para que nada salte: el título (que puede ocupar dos líneas); en táctil, los botones PAUSA y MENÚ (con teclado no hay: Espacio y X); la fuerza (una fila por tipo); las órdenes (siempre, también con un objetivo elegido), en dos filas: ATACAR, LIBRE y **CONTROL** (Y, en amarillo) arriba, e IR, ZONA y BASE abajo; debajo de ellas, siempre, **ACTITUD** (J; apagada sin nada elegido) y **OBJETIVOS** (O: TODO, AIRE, DEFENSAS y TIERRA), una fila de opciones cada una, con la de lo elegido resaltada y apagadas sin nada elegido; la **lista de enemigos**, que se queda con el sitio que sobra; y debajo, lo que cambia: lo elegido (o quién va a por el objetivo), el aviso pendiente si lo hay y, al pie, separado por una raya, el mensaje (las teclas de ahora; hasta dos líneas siempre reservadas). El centro de la vista y la cruz de las órdenes se van al centro de lo que queda a la vista.
  - **El título:** «MANDO · 4:12»; con la pausa, «· PAUSA». Es lo imprescindible de la misión: la ficha con los objetivos está en tu mapa (O, al pilotar). Sin botones de ALCANCES, AYUDA ni PAUSA: los alcances se ven siempre, y la ayuda y la pausa van con H y Espacio (en táctil, PAUSA sí tiene botón).
  - **Los grupos enemigos** son los que se ven en el mapa: si el mando enemigo (§7.6) manda unidades de un complejo a otra zona, las que se separan más de 180 m del grueso cuentan aparte (su fila, su nombre y su aro), hasta que se paran a menos de 100 m de otro grupo, al que se unen. Se mira cada segundo; las que vuelan siguen siempre con el suyo. ATACAR va al grupo tal como se ve.
  - **Su nombre dice lo que es,** no de dónde viene: lo que tiene, lo más peligroso primero y dos tipos como mucho («◆ LANZADERA SAM, ANTIAÉREO», «TANQUE ×2, CAMIÓN…»), en el mapa, en las órdenes y en los avisos. Los sitios fijos llevan el suyo: BASE ENEMIGA, REFINERÍA, PUESTO DE MANDO y COMPLEJO (en la lista y en lo elegido, seguido de todo lo que tiene). Bajo el ratón, cada enemigo dice su tipo («TANQUE · BASE ENEMIGA»).
  - **La lista de ENEMIGOS** (con «N» en su título): cada complejo enemigo a la vista, del más cercano a tu base al más lejano (un orden que no cambia al mover la vista). Cada fila, una sola línea que se lee de un vistazo: **lo que tiene** («◆ TANQUE ×3, ANTIAÉREO», lo más peligroso primero), en el color de su **amenaza** (suma por unidad: SAM y caza 3; antiaéreo, tanque y helicóptero 2; radar 1; camión 0,5; soldado 0,3; desde 6, rojo; desde 3, amarillo; si no, rosa), con **▲** si tiene SAM o antiaéreos y, si van ya, «← 2 M2» a la derecha. La elegida, con borde amarillo. No se desplaza: si no cabe, se encoge (hasta el 85 %, para que se lea) y, si aún no cabe, se quitan las filas del final (las más lejanas; nunca la elegida) y una línea dice cuántas faltan («+3 MÁS»). Se rehace con la consola (cada medio segundo).
    - **N** (Mayús + N, al revés) pasa a la fila siguiente, lleva la vista allí y elige su enemigo como objetivo (ver «Elegir el objetivo primero»); un clic (o toque) en una fila, igual.
  - **Grupos:** **G y un número (1–9)**. G espera el número 1,5 s («G + 1–9: GUARDAR LO ELEGIDO EN ESE GRUPO» o, sin nada elegido, «G + 1–9: ELEGIR ESE GRUPO»); otra tecla lo deja estar y hace lo suyo (Esc, solo eso). **Con unidades elegidas**, G 1 las guarda como grupo 1 (lo sustituye; «GRUPO 1 GUARDADO: 2 M1A1, M2·1»; **una unidad puede estar en varios grupos**). **Sin nada elegido**, G 1 elige el grupo 1 (no las destruidas; «GRUPO 1: …»; vacío: «GRUPO 1: VACÍO · ELIGE UNIDADES Y PULSA G 1»). Si lo elegido ya es ese grupo, G 1 **centra la vista** en él (G 1 G 1: elegir y centrar). Para pasar de un grupo a otro, Esc y G 2. **0** (sin G) elige todas tus unidades (no las destruidas; «TODAS») y, si ya lo estaban, ninguna. 6–9 no hacen nada. **F** centra la vista en lo elegido. Los números de sus grupos salen en la esquina de las fichas («13»). Se guardan en el navegador, para todas las misiones (ver Guardado en el navegador).
  - **Alcances**, siempre a la vista (sin botón ni tecla): unos dibujos de ayuda que no cambian nada del juego, sobre el suelo, el alcance de cada SAM (700 m, contra lo que vuela alto; rojo con un relleno tenue), de cada antiaéreo (350 m; naranja) y, con la cámara a menos de 900 m, de cada tanque (380 m; rojo discontinuo), solo los que pueden alcanzar lo que se ve; el círculo de la zona de todas tus unidades (las no elegidas, azul tenue); una punta de flecha al final de cada línea de orden y, si la unidad tiene su blanco dentro de su alcance, **línea de fuego** continua y más gruesa en lugar de discontinua.
  - **AYUDA** (**H**; en táctil, desde el menú): una ventana centrada que pausa el juego (al cerrarla vuelve como estaba), con **🔊 ESCUCHAR** (**L**) junto a CERRAR, que lee en voz alta la pestaña abierta (§14), ordenada en **pestañas** en el orden en que se aprende: **TECLADO** (la primera: el teclado dibujado, cada tecla del Mando en el color de su grupo —VISTA, ELEGIR, ÓRDENES, ENEMIGO Y OBJETIVO, CONSOLA—, con su rótulo abajo y, arriba en naranja, lo que hace con Mayús; las que no usa, apagadas; a la derecha RePág, AvPág y las flechas; debajo, por grupos, qué hace cada una en una línea; los datos, en `js/cmdkeys.js`, son los mismos del teclado de la documentación, §20), PRIMEROS PASOS (elegir, ordenar, zona y objetivos, seguir la batalla, volver; primero con el teclado y luego el ratón), LA VISTA, ELEGIR Y GRUPOS, ÓRDENES (también encadenarlas), ZONA, OBJETIVOS Y ACTITUD, ATACAR UN OBJETIVO (con un ejemplo), LA CONSOLA (la barra, las fichas, la lista, los alcances, los avisos y cada mensaje de teclas con cuándo sale), EJEMPLOS, con el teclado (asalto blindado con escolta de Apache, zonas por tipo, abrir el cielo con un A-10 contra SAM y radares, cobertura aérea con el F-14, defender la base con un M1A1 y un M2 en cada esquina, varios enemigos juntos) y MISIÓN, PAUSA Y VOLVER. Cada bloque: la acción, debajo (en amarillo) sus teclas, ratón y gestos, y la explicación. **Sin desplazamiento:** la ventana mide siempre lo mismo (96 % del ancho, hasta 1320 px, y 94 % del alto, hasta 860), los bloques van en las columnas que quepan y la letra es la más grande (de 15 a 11 px) con la que cabe todo; si ni así, en una ventana pequeña, va en páginas («1 / 2») con ↑ ↓, RePág y AvPág o sus botones. Los avisos del juego (§13.2) no se ven mientras está abierta. Se cambia de pestaña tocándola, con ← → o con 1–9 y 0 (la décima; cada una lleva su número); se abre en la última vista. Mientras está abierta, las teclas no mueven la cámara. CERRAR, Esc, H o tocar fuera la cierran.
  - Al abrirla sin ninguna unidad fuera de la base: «TU FUERZA ESTÁ EN LA BASE: ELIGE UNIDADES Y DALES UNA ORDEN PARA DESPLEGARLAS».
  - **Cámara de mando:** mira a un punto del suelo desde 45–4 200 m (empieza a 420 sobre tu unidad o, si está en la base, 220 m al norte de ella), con el norte arriba y un campo de visión de 60° (en táctil, el de siempre, §11); inclinada 0,95 rad sobre la horizontal hasta 300 m y, al alejarse, cada vez más cenital (1,3 rad desde 2 500 m), más lo que se incline con **R** (más cenital) y **V** (más rasante) a 0,8 rad/s, entre 0,6 y 1,5 rad en total (al abrir la vista, sin inclinación propia); el centro de la imagen sube la mitad del alto de la consola, para quedar en el centro de lo que se ve. **WASD o flechas** la desplazan (a 1,3 veces la distancia por segundo; con Mayús, 2,5 veces más); **arrastrar con el botón derecho** (en táctil, con un dedo) arrastra el suelo; la **rueda** (en táctil, **pellizcar**) acerca y aleja hacia el punto señalado (un paso de rueda, ×1,18); con el teclado, **RePág** (o + del teclado numérico) acerca y **AvPág** (o −) aleja hacia el centro mientras se mantienen (×4,5 por segundo); **Q y E** la giran; **arrastrar con el botón central** (o **Alt** + el izquierdo) la gira (en horizontal, 0,006 rad por píxel) y la inclina (en vertical, 0,004; hacia arriba, más rasante); en táctil, **girar dos dedos** la gira; **F** o **CENTRAR** la llevan a las elegidas (sin ninguna, a tu unidad). Se mueve por el frente (±2300 m) y, si alguna de tus unidades está más lejos, hasta ella (`cmdKeepIn`); nunca baja a menos de 15 m del suelo. El plano lejano se aleja con la distancia (4 veces más 800 m, y como mucho 3000 m más que ella), la niebla de la tormenta de arena se aparta (empieza al 0,9 de la distancia; vuelve como estaba al salir) y la sombra del sol sigue al punto que se mira.
  - **Tu unidad también la lleva la IA** mientras mandas: al abrir la vista pasa a la fuerza donde está, con su blindaje, su combustible y la fracción de munición que le queda (si estaba posada en la base, o en tierra con un avión o el Apache, queda en la base; si estaba derribada, en reparación). Para el enemigo no estás en el campo (`S.away`): no te ve ni te dispara, no reapareces y las oleadas de cazas siguen.
  - **Avisos con acción:** cuando una unidad en el campo (sin orden de volver) pasa a tener el blindaje por debajo de 40 o el combustible por debajo del 20 % (antes de que vuelva sola, §8.6: sin munición o sin combustible ya vuelve), se avisa una vez por unidad y aviso, en la cabecera de la consola y con un pitido: «A-10·2: COMBUSTIBLE BAJO · ⌫ A LA BASE». **⌫ (Retroceso)** la manda a la base sin tocar lo elegido; mientras siga en el campo con el problema, una línea de la consola bajo su cabecera lo ofrece («⌫ A-10·2 A LA BASE»; no en táctil); sin aviso, esa línea no está.
  - **Sin leyenda de teclas:** la consola no lleva una línea con las teclas; cada botón lleva la suya y todas, con ejemplos, están en la AYUDA (H) y en la ayuda del juego (§16).
  - **El teclado es la base:** en escritorio, el mensaje de la consola (sin otro que mostrar) dice qué teclas sirven ahora, nunca el ratón: sin nada elegido, «NADA ELEGIDO · 1–5: POR TIPO · U: UNA A UNA · 0: TODAS · G + 1–9: UN GRUPO · N: ENEMIGO · H: AYUDA»; con unidades elegidas, «T ATACAR · I IR · Z ZONA · L LIBRE · B BASE · N ENEMIGO · G + 1–9 GRUPO · ESC VACIAR»; con una orden a medias, por ejemplo «ATACAR: W A S D LLEVAN LA CRUZ AL ENEMIGO · INTRO: ATACARLO · ESC: CANCELAR» (ZONA: «… INTRO: DEFENDERLA (LUEGO , . SU RADIO) …»); con un enemigo elegido, «1–5, 0, G + 1–9: QUIÉN VA · T O INTRO: ATACAR · N: SIGUIENTE · ESC: CANCELAR». En táctil, qué tocar. Estos mensajes están en `js/cmdkeys.js` (`CMD_KB_HINTS`, con cuándo sale cada uno) y se listan en la AYUDA (pestaña TECLADO, al pie: «LO QUE DICE LA CONSOLA») y en `docs/HOWTO.md`.
  - **Todo con el teclado:** cada botón del cuadro de mando lleva su tecla en la esquina (en táctil, no), dibujada como una tecla: recuadrada (borde claro, más grueso abajo, fondo oscuro), en blanco y negrita, de 10 px (11 en las órdenes), sin transparencia; Mayús se escribe con letras («Mayús º», «Mayús 6»; en inglés, «Shift»), no con ⇧, que no se lee. Sin botón: **H** AYUDA, **Espacio** PAUSA y **X** MENÚ (en táctil, botones); con botón, **Y** CONTROL (junto a ATACAR y LIBRE). Tab, º y K no hacen nada en la vista de mando. Además de la cámara y las órdenes (con sus teclas):
    - **1–5** (1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2) recorren las combinaciones de ese tipo **sin tocar lo elegido de los demás tipos**: TODAS → una a una (·1, ·2, ·3) → de dos en dos (·1·2, ·1·3, ·2·3) → NINGUNA → TODAS (con dos: TODAS → ·1 → ·2 → NINGUNA; con una: TODAS ↔ NINGUNA), en el orden de su número, sin las destruidas. **Mayús + 1–5**, lo mismo hacia atrás (de TODAS a NINGUNA, una pulsación). Si lo elegido de ese tipo no es ninguna de ellas (con el ratón), la siguiente es TODAS (Mayús: NINGUNA). La consola dice cómo queda: «M2: M2·1, M2·3», «M2: TODAS», «M2: NINGUNA». Con un objetivo elegido, lo mismo solo entre las que pueden atacarlo (sus − n/total + cambian con ello). Ejemplo, un M1A1 y un M2: Esc, 4 4 4 (M1A1·2) y 5 5 (M2·1).
    - **Esc**, por pasos: primero olvida la orden a medias, el objetivo o la posición elegidos; luego vacía lo elegido («NADA ELEGIDO»); la siguiente cierra la vista.
    - Las órdenes que esperan un toque (ATACAR, ZONA, IR) dibujan una **cruz** en el centro de lo que se ve (el de la consola fuera): **Intro** da la orden ahí, como un clic derecho (ATACAR, al enemigo más cercano a la cruz, a menos de 70 px). En la barra, «· INTRO: EN LA CRUZ DEL CENTRO».
    - **O y un número** (0–8) activan o quitan cada tipo de los OBJETIVOS de lo elegido (ver Objetivos) y **J** pasa la ACTITUD a la siguiente. Sin ninguna elegida: «ELIGE ANTES UNA UNIDAD».
    - **Coma** y **punto** son el − y el + del radio de la zona (sin nada elegido, el de las que acaban de recibir la orden).
    - **G y un número (1–9)**, los grupos; **0**, todas o ninguna (ver Grupos).
    - **U** recorre tus unidades **una a una** (Mayús + U, hacia atrás), en el orden de la fuerza (F-14, A-10, Apache, M1A1, M2; las destruidas no, la que pilotas sí): deja elegida solo esa, lleva la vista a ella (si está en el campo) y la consola dice su nombre y qué hace («M2·2 · DEFIENDE LA ZONA»).
  - **Volver al juego:** Y, Esc (sin nada a medias ni elegido) o CONTROL te devuelven al juego, a los mandos de una unidad donde esté (si está en la base, sales de ella reparado y rearmado; si está destruida, no se puede: «TU UNIDAD ESTÁ EN REPARACIÓN: TOMA EL MANDO DE OTRA»). **Y** (o CONTROL) con **una unidad elegida** te lleva a sus mandos; **sin nada elegido**, a **la unidad con la que empezaste la misión**, aunque hayas tomado después los mandos de otra (viaja en el relevo; si está destruida, a la que llevas); con varias elegidas, «ELIGE UNA SOLA UNIDAD (O NINGUNA: LA TUYA)». Esc (sin nada a medias ni elegido), a la que empezaste. Un **doble clic** (o doble toque) en su marca también te lleva a ella (TOMAR EL MANDO): si es de tu tipo, al momento; si es de otro, con el relevo de T (§8.3). La que dejas sigue con la IA.
  - **Las marcas:** cada unidad tuya en el campo, con un aro sobre ella (azul; la tuya, amarilla; la que vuelve a la base, más clara; las elegidas, verde y más grueso) de un tamaño que crece al acercarse (9–22 px), su nombre (hasta 900 m de distancia; las elegidas, siempre) y una barrita de blindaje encima (roja por debajo de 40); las que vuelan, con un palo hasta una elipse en el suelo bajo ellas. Cada enemigo, con el **icono de su tipo** encima (tanque, lanzadera SAM, antiaéreo, camión, radar, soldado, edificio, helicóptero, caza: los del minimapa, §13.1), en rojo con borde negro, de 30 px de ancho (20 los soldados), más claro si no está en alerta; con el ratón encima, un aro rojo y su tipo («TANQUE»). Una línea discontinua por el suelo a lo que hace cada una (más marcada en las elegidas): roja a su blanco, azul a su zona, su punto o lo que escolta; de las elegidas, el círculo de su zona (DEFENDER o TAREAS con zona: su radio de acción; ATACAR: 60 m) sobre el suelo, con el tipo y el radio en su borde norte («M1A1 450 m»), y un punto en su sitio dentro de la zona.
  - **La fuerza:** una fila por tipo, con su tecla y su nombre en una sola línea, sin cortarlo («3 M2», en el orden de T; una columna de 98 px, 76 en pantallas estrechas, igual en todas las filas para que las fichas queden alineadas) y una ficha pequeña por unidad: su número, una barrita de blindaje y el color de su estado (en el campo, azul; saliendo, rayada; volviendo, azul claro; en reserva o rearmándose, oscura; destruida, roja y apagada); la tuya, con borde amarillo; las elegidas, con borde verde; con un aviso (blindaje por debajo de 40, sin munición o combustible por debajo del 20 %), un **!** rojo arriba a la derecha. Con el ratón encima, su nombre, su estado y sus avisos («BLINDAJE BAJO»).
  - **Lo elegido:** con una, su nombre y estado (EN MISIÓN, ATACANDO TANQUE, DESPEGANDO, VOLVIENDO A LA BASE, SALIENDO, REARMANDO, EN RESERVA, DESTRUIDO · 34 s), su orden y su blindaje, misiles y combustible, con sus avisos en rojo; con varias, cuántas y cuáles («5 UNIDADES · 2 M1A1, 3 M2») y su orden (o «ÓRDENES DISTINTAS»). Debajo, si alguna defiende una zona (DEFENDER LA ZONA o tareas con zona), **ZONA − 350 m +**: su radio (el de todas; «VARIOS» si difieren), que − y + cambian (×0,8 y ×1,25, entre 40 y 2 500 m). Y **OBJETIVOS**: con zona, **TODOS** (resaltado si ninguna tiene tareas: atacan cualquier cosa de la zona; tocarlo les quita las tareas y siguen defendiéndola, «… TODOS LOS BLANCOS DE SU ZONA»), y las **tareas** que puede hacer alguna (resaltadas las que tienen todas las que pueden). Zona, radio y objetivos se combinan en cualquier orden: la zona conserva las tareas, las tareas conservan la zona y su radio, y se pueden marcar varias. Sin ninguna elegida, cómo elegir.
  - **Elegir:** clic en su ficha o su marca la elige sola (con Mayús, la añade o la quita; en táctil, cada toque añade o quita); clic en el nombre del tipo, todas las de ese tipo (no las destruidas; con Mayús, se añaden); **1–5**, por combinaciones (arriba); **arrastrar con el botón izquierdo** en la vista, las que quedan dentro del recuadro (verde; con Mayús, se añaden); clic izquierdo en el terreno, ninguna (y olvida el objetivo elegido). Doble clic en una ficha centra la vista en ella.
  - **Ordenar** con unidades elegidas: **clic derecho** (en táctil, tocar, salvo un enemigo, que se elige como objetivo; con ATACAR, ZONA o IR, también el clic izquierdo) según lo que hay debajo: un enemigo → ATACAR su complejo (las que no pueden atacar nada de él: «NO PUEDE»); el terreno (también bajo una unidad propia) (el punto del suelo bajo el puntero) → IR AHÍ Y MANTENER (con la herramienta ZONA, DEFENDER LA ZONA). Con ZONA, **arrastrar** con el botón izquierdo (en táctil, con un dedo) desde el centro marca además su **radio**: mientras se arrastra, un círculo azul relleno con un punto en el centro y «ZONA 350 m»; al soltar, la orden («DEFENDER LA ZONA · 350 m»). Un toque sin arrastrar da a cada una el radio de su tipo. En táctil, tocar una elegida (o cualquiera sin ninguna elegida) la añade o la quita.
  - **Primero las defensas antiaéreas:** si a un complejo con SAM o antiaéreos van aeronaves con ATACAR (no los F-14, que solo atacan cazas), los blindados y los aviones de esa orden eligen primero sus defensas (las que pueden atacar). Los helicópteros, si otra unidad de la orden (blindado o avión) puede con alguna, esperan fuera de su alcance (el de cada una desde el centro del complejo, 550 m el antiaéreo y 1 800 el SAM, más 200 m), por el lado por el que llegaron y defendiéndose, con «APACHE·1: ESPERO A QUE CAIGAN LAS DEFENSAS»; al caer todas, atacan. Si nadie más puede, van ellos.
  - **Rodear los alcances:** cada medio segundo, si el camino recto de una aeronave a su blanco o su sitio (también volviendo a la base) cruza el alcance de un SAM (700 m) o un antiaéreo (350 m), más 100 m, que no esté en su destino (a eso va: ver arriba) y en el que no esté ya, pasa antes por un punto a un lado de él, a 250 m del borde, por el lado del camino (el primero que cruza). Con el camino libre, va recto. Los blindados no rodean.
  - **Actitud** (en lo elegido, «ACTITUD» con tres botones; **J** pasa a la siguiente; se guarda en el relevo y en el navegador): **AGRESIVA** (la de siempre: busca blancos según su orden), **DEFENSIVA** (no los busca: solo se defiende de lo que tiene a menos de 0,6 × su alcance; los blindados no salen de su sitio a buscar ángulo, aunque siguen poniéndose a cubierto) o **NO DISPARAR** (ningún blanco: no se delata). La actitud no cambia adónde va, solo qué ataca. Con ATACAR no cuenta: ataca. Al cambiarla, «M1A1·2, M2·1: DEFENSIVA»; con varias de actitud distinta, ninguno resaltado. Qué ataca cada una (de lo que puede atacar), según los OBJETIVOS:

    | Actitud | Con TODO | Con tipos elegidos |
    |---|---|---|
    | AGRESIVA | LIBRE: lo que encuentre por todo el frente. ZONA: lo que haya en ella; si no hay nada, se defiende | LIBRE o ZONA: solo esos tipos, por todo el frente o en su zona; si no queda ninguno, se defiende (no pasa a otros tipos) |
    | DEFENSIVA | Lo que tenga cerca | Lo que tenga cerca, si es de esos tipos o puede dispararle |
    | NO DISPARAR | Nada | Nada |

    Con IR, AGRESIVA es como DEFENSIVA (solo se defiende), salvo que los blindados sí salen a buscar ángulo de tiro. Defenderse (cerca: 0,6 × su alcance): Apache 180 m, A-10 540, F-14 840, M1A1 360 y M2 300.
  - **Órdenes encadenadas:** **Mayús + clic derecho** (o **Mayús + Intro** en la cruz) da la orden como un paso más a las elegidas que tienen una que se acaba (IR, al llegar: a 30 m los blindados, 80 los helicópteros y 800 los aviones, que vuelan en círculo; ATACAR, al no quedarle nada que pueda atacar, en lugar de lo de AL TERMINAR) o ya tienen pasos esperando; a las demás se la da sin más. Al acabar una, pasa a la siguiente («M1A1·2: ATACAR BLINDADOS»). Mensaje: «M1A1·2: LUEGO IR AHÍ Y MANTENER». Una orden sin Mayús borra los pasos. En el campo, una línea amarilla de puntos de cada paso al siguiente, con su número (2, 3…); en lo elegido, «· LUEGO 2». Se guardan en el relevo.
  - **Retirada con cabeza:** un blindado que vuelve a su parque (por daños, sin munición o por orden), si un enemigo de tierra lo tiene a tiro (tanque a menos de 380 m, antiaéreo 300, infantería 110, con línea libre), va a la cobertura más cercana (a menos de 60 m y que no lo aleje de casa) que lo tape de él y, desde allí, a la siguiente; sin ninguna, se aleja de él camino de casa (80 m cada vez: 60 % alejándose, 40 % hacia casa). Sin amenaza, derecho a casa. Se mira cada medio segundo. Las aeronaves que vuelven rodean los alcances (arriba).
  - **Barras en el campo:** encima del aro de cada unidad propia, sobre fondo oscuro, una barra por dato: blindaje (verde; ámbar por debajo de 60; rojo por debajo de 40), munición (azul: misiles o proyectiles que le quedan de los que lleva) y, en las que vuelan, combustible (amarillo); con un aviso (§8.6, la ficha), un **!** rojo a la derecha. Encima, su nombre (con la cámara a menos de 900 m o elegida).
  - **Formación:** las del mismo tipo de vehículo (blindados, helicópteros o aviones) con la misma orden (al mismo sitio) se numeran entre ellas. Los helicópteros van también en cuña (35 m atrás y 45 de lado por fila) y atacan en abanico, 0,6 rad entre ellos alrededor del ángulo con que llegó el grupo (fijado al empezar el ataque); los aviones, como dice §8.4. Los blindados: Con IR o ATACAR (sin blanco a tiro) van en **cuña** hacia el destino: el primero en punta y los demás detrás, a cada lado (14 m atrás y 16 m de lado por fila), orientada como llegaron. Al atacar, cada uno busca su sitio de tiro con su propio ángulo (0,35 rad entre ellos): en **abanico** alrededor del blanco, no en fila. Usan la línea de tiro y las coberturas como dice §8.4; los enemigos ya se cubren de ellos (§7.1) y sus disparos los cortan las rocas y los edificios.
  - **Elegir el objetivo primero:** **N** (la lista de la barra) o un clic izquierdo (en táctil, tocar) en un enemigo lo elige como **objetivo** (su complejo): aro rojo en cada unidad suya, su nombre en el suelo. No se propone a nadie: **van las elegidas**, elegidas antes o después (1–5, 0, G + 1–9, las fichas, el recuadro; con un objetivo elegido, un clic en una ficha la añade o la quita). En **lo elegido**, en lugar de lo de siempre: el objetivo y lo que tiene («◆ BASE SAM · LANZADERA SAM ×3, RADAR»), las que ya van a por él («YA VAN: 2 M2») y las que irían ahora: «VAN: 2 M1A1, M2·1» (las elegidas que pueden atacarlo; si ninguna, «NINGUNA ELEGIDA PUEDE ATACARLO» o, sin nada elegido, «ELIGE QUIÉN VA: 1–5, G + 1–9, 0»). Una línea discontinua amarilla une cada elegida que puede ir (las de la base, desde su salida) con el objetivo. **ATACAR n**, **T** (al momento, sin cruz) o Intro, o clic derecho en el objetivo, les dan ATACAR ese complejo; al destruirlo esperan allí. **CANCELAR** o Esc lo olvidan (Esc, luego, cierra la vista). Al darse cualquier orden, se olvida. Si el complejo queda destruido, también. Para varios enemigos juntos, ZONA en medio de ellos.
  - **Objetivos** (fila OBJETIVOS, o **O y un número**): a por qué van las elegidas, **tipo a tipo**: **1 CAZAS**, **2 HELICÓPTEROS**, **3 SAM**, **4 RADAR**, **5 ANTIAÉREOS**, **6 TANQUES**, **7 CAMIONES** y **8 INFANTERÍA**, que se combinan (O 6 O 7: tanques y camiones); **O 0** (o el botón TODO), ninguno: **TODO** (lo que encuentren). Como G con los grupos, **O** espera el número 2,5 s con el mensaje «O + 0–8: ACTIVAR O QUITAR ESE OBJETIVO»; cada botón lleva siempre su número al lado del nombre (TODO 0, CAZAS 1… INFANTERÍA 8; en táctil, no), en amarillo mientras la O lo espera; otra tecla lo deja estar y hace lo suyo; sin ninguna elegida, «ELIGE ANTES UNA UNIDAD». Cada número (o cada botón) **activa o quita** ese tipo: si todas las elegidas que pueden con él ya lo tenían, se les quita; si no, se les añade. Solo a las que pueden con él (cada una, lo que puede atacar); si ninguna, «TANQUES: NINGUNA ELEGIDA PUEDE». Es una **preferencia de cada unidad**, no una orden: no las hace salir de la base. Con tipos, **LIBRE** pasa a TAREAS de esos tipos (los que cada una puede atacar) por todo el frente y **DEFENDER LA ZONA**, a TAREAS en esa zona (también al terminar un ATACAR); con TODO, LIBRE y DEFENDER LA ZONA como siempre. Al cambiarla, las que están en el campo con LIBRE, ZONA o TAREAS la aplican al momento (en su zona, si tenían); las demás, con su próxima orden LIBRE o ZONA. Resaltados, los tipos que tienen todas las elegidas (TODO, si ninguna tiene ninguno). Mensaje: «M1A1·2: OBJETIVOS TANQUES, CAMIONES». Su orden dice dónde: «TANQUES · CAMIONES · EN SU ZONA 450 m» o «· TODO EL FRENTE»; DEFENDER LA ZONA, también su radio («DEFIENDE LA ZONA · 400 m»). Viaja en el relevo y se guarda en el navegador (ver Guardado; lo guardado antes como AIRE, DEFENSAS o TIERRA pasa a sus tipos).
  - **Guardado en el navegador:** los **grupos** y, de cada unidad (por su id: «m2-1»), su **ACTITUD** y sus **OBJETIVOS** se guardan en `localStorage` (`apache-a10:cmd-prefs`) al cambiarlos y se cargan al empezar cualquier misión: siguen al recargar, al cambiar de misión y al cerrar el navegador. Las opciones del juego (también la consola del Mando) se guardan aparte, en los ajustes (§16).
  - **Órdenes:** solo **cinco**, las que más se usan (botones con su tecla en la esquina, salvo en táctil, en una rejilla de dos filas): en rojo, el combate: ATACAR (T) y LIBRE (L), media fila cada una; en azul, el movimiento: IR (I), ZONA (Z) y BASE (B), un tercio cada una. En vertical, la rejilla va debajo, de lado a lado. ATACAR, ZONA e IR fijan qué hace el siguiente clic (resaltados; con ATACAR, si no hay un enemigo debajo: «TOCA UN ENEMIGO PARA ATACARLO»); LIBRE y BASE se dan al momento a las elegidas. **ATACAR con OBJETIVOS:** sin enemigo elegido, si alguna elegida tiene tipos marcados, T (o el botón) da la orden al momento, sin cruz: cada una ataca el complejo a la vista más cercano a ella (las de la base, a la base) que tenga algo de sus tipos que pueda atacar —el complejo entero, no solo esos tipos—; las que están en TODO, el más cercano de esos complejos que puedan atacar; las que no tienen ninguno, «NO PUEDE». Mensaje: «M2·2: ATACAR CONVOY» o, si van a complejos distintos, «ATACAR CADA UNA, EL MÁS CERCANO». Si no hay ninguno a la vista, «ATACAR: NINGUNO DE SUS OBJETIVOS A LA VISTA» y la cruz de siempre; para otro enemigo, N, un clic en él o el clic derecho. Sin botón: **F** centra la vista en lo elegido e **Intro**, con una sola elegida, te pone a sus mandos (TOMAR EL MANDO; también doble clic en su marca). Sin ninguna elegida, apagadas. No se dan desde el Mando ESCOLTAR, CUBRIR, MANTENER ni TAREAS POR TIPO (sus teclas C, M y P no hacen nada); las tareas por tipo siguen en OBJETIVOS (O) y en la fuerza automática del móvil (§15.3).
    - **La orden que llevan las elegidas** (menos tú) ilumina su botón: relleno de su color (rojo o azul), con borde claro y un halo; si llevan órdenes distintas, se iluminan todos esos botones. IR AHÍ, MANTENER POSICIÓN (y ESPERA ÓRDENES, al acabar un ataque) iluminan IR; DEFENDER LA ZONA o PATRULLA AÉREA, ZONA; ATACAR y A LA BASE, el suyo; LIBRE, LIBRE; con tareas elegidas, ninguno. Se actualiza al cambiar la selección o la orden. El resaltado de una herramienta a medias (ATACAR, ZONA…: relleno azul claro) va por encima.
  - En la cabecera de la consola, qué hacer ahora o lo que se acaba de ordenar («2 M1A1, M2·3, APACHE·1: ATACAR BASE SAM»), con un pitido (grave si ninguna puede).
  - **Dada una orden, no queda nada elegido** (tampoco las que no podían): la siguiente se da eligiendo de nuevo, y Y vuelve a la unidad con la que empezaste. Lo elegido se queda si no pudo ninguna, con Mayús (órdenes encadenadas) y al cambiar OBJETIVOS, ACTITUD o el radio, que no son órdenes.


### 8.7 Coordinación del bando propio

> Código: `js/landing.js` (`cover`), `js/support.js` (`own`)

- **Blancos repartidos:** el apoyo (§8.5) y la pareja no eligen un blanco que ya lleve otra de ellas o una unidad del modo Mando; las del modo Mando lo cuentan como un 60 % más lejos (§8.6).
- **Prioridad común** del apoyo: al elegir, cada blanco cuenta como si estuviera más cerca (factores que se multiplican): ×0,3 si tiene una petición de apoyo; ×0,5 si está a menos de 300 m del centro de las tropas propias o, si no, ×0,7 si está alertado y a menos de 600 m de ti; ×0,85 si es de un tipo del objetivo de la fase en curso (se mira cada 2 s).
- **Peticiones de apoyo** (en las misiones, mirado cada segundo):
  - Si te han dado desde la última vez (el blindaje ha bajado), el enemigo alertado y armado más cercano a menos de 700 m de ti queda marcado: «LO QUE TE DISPARA». Si no, con las tropas bajo fuego, el de tierra más cercano a menos de 500 m de su centro: «LO QUE DISPARA A LAS TROPAS».
  - La marca dura 20 s (o hasta que cae). La primera aeronave del apoyo que puede atacarlo (y está en su zona) y que no ve que otra ya vaya, va a por él antes que a por nada. Lo dice por radio: «APOYO A-10: VOY A POR LO QUE TE DISPARA», como mucho uno cada 12 s.
- **Las tropas bajo fuego avanzan por turnos:** en el avance, mientras están bajo fuego (2 s desde el último impacto), cada 6 s la mitad de los carriles se para a cubrir (disparando a lo que tengan a tiro) y la otra avanza; luego al revés.

### 8.8 Bases avanzadas

> Código: `js/outposts.js`, `js/weapons.js` (`fob`)

- **Qué son:** en las misiones (no en el entrenamiento ni el vuelo libre), hasta **2** helipuertos junto a los pueblos más cercanos al punto medio entre las dos bases, separados 500 m o más y a más de 700 de la enemiga: explanada de 22 m, sacos, bidones, cajas y una bandera (blanca; azul si es tuya).
- **Se toman** con el Apache (a menos de 15 m de altura), un blindado, las tropas propias o un blindado del Mando a menos de 45 m durante **8 s**, sin enemigos armados a menos de 180 m: «TOMANDO LA AVANZADA · n %» y «AVANZADA TOMADA»; con enemigos, «AVANZADA · DESPEJA LA ZONA PARA TOMARLA». Los aviones no pueden.
- **Rearman, reparan y repostan** el Apache posado y los blindados parados a menos de 8 m de su centro, a la mitad de velocidad que la base (§6.2), si no hay enemigos armados a menos de 180 m («AVANZADA BAJO ATAQUE · NO SE PUEDE REARMAR»). No se cambia de aeronave al estilo de la base ni se reaparece en ellas, y las unidades de la IA no las usan.
- **Se pierden** si hay enemigos armados a menos de 70 m durante 12 s y nadie propio cerca. Con una tuya, la mitad de los refuerzos (§9.4) van a recuperarla.
- **En los mapas,** un banderín blanco o azul.

---

## 9. Misiones

### 9.1 Misiones aleatorias

> Código: `js/menus.js` (`misScenario`), `js/missions.js` (`MISSION_TYPES`)

- **Ya no hay misiones fijas.** En MISIONES se elige el escenario (desierto, selva, Pacífico o Ártico) y, al empezar, la partida sortea con su semilla (#s=, nueva en cada partida) el **tipo** de misión, su **nombre** («Operación …», de 16), sus **defensas**, si hay **oleadas de cazas** y el **mapa** (§3.2). Nunca son iguales.
- El id es `op-<escenario>`: los récords van por escenario. La semilla viaja en el hash: el relevo (T) sigue en la misma misión y el mismo mapa, sin recargar. En la pantalla final, **REPETIR ESTA MISIÓN** vuelve a empezarla con la misma semilla (el mismo tipo, defensas y mapa; con el vehículo que llevabas) y **OTRA MISIÓN** sortea una nueva en el mismo escenario.
- Todas son **conjuntas**: el A-10 apoya al Apache y el Apache al A-10, y un F-14 a los dos si aparecen aeronaves enemigas (§8.5).
- Todas se pueden hacer con cualquier aeronave o blindado. Sin fases ni aeronave recomendada.
- Al despegar, el tipo y lo que hay que hacer: «SUPERIORIDAD AÉREA · DESTRUIR LA BASE ENEMIGA» (en todas, ese mismo objetivo).

### 9.2 Tipos de misión

> Código: `js/fighters.js` (`waves`), `js/missions.js`, `js/objectives.js`
Cada tipo tiene su objetivo propio (o dos, que van juntos), pero **en todas el único principal es «Destruir la base enemiga»**: la misión se gana al destruir a todos sus defensores (tanques, antiaéreos, soldados, SAM) y su cuartel. Lo propio del tipo (la columna «Del tipo» de la tabla) y todo lo demás son **secundarios** (para la tercera estrella, §9.6) y no hacen falta. En el asalto, las tropas propias siguen avanzando hasta la base enemiga y pueden tomarla («Tomar la base enemiga», secundario).
- **El principal, en los mapas:** sus unidades son los defensores de la base enemiga (tanques, antiaéreos, soldados, SAM y el cuartel del grupo de la base): salen como principales (en rojo) en el minimapa y la ficha. Un tipo de unidad cuenta como principal solo en los grupos de su objetivo (los mismos tanques en otro sitio, secundarios).

| Tipo | Grupos del tipo | Del tipo (secundario) | Tropas propias |
|---|---|---|---|
| ASALTO | base enemiga (fortress); en el Pacífico, también las defensas de la playa | «Tomar la base enemiga» (en el Pacífico, antes, «Desembarcar las tropas») | sí: avanzan enseguida hasta la base |
| RESCATE | complejos A y B; en el Pacífico, también la playa | «Despejar la zona de recogida» y «Rescatar a los rehenes» | sí: avanzan hasta los rehenes |
| ATAQUE | uno de: refinería, puesto de mando o convoy, con su **escolta** al lado | «Destruir la refinería», «Destruir el puesto de mando» o «Destruir el convoy» (sus camiones) | no |
| SUPERIORIDAD AÉREA | helicópteros | «Derribar los cazas enemigos» (tres oleadas) y «Derribar los helicópteros» | no |

- **Defensas:** cada una de SAM, radar, antiaéreos, blindados N, blindados W, infantería y helicópteros sale con una probabilidad que depende de la dificultad: fácil 0,55, normal 0,7, difícil 0,85 (en SUPERIORIDAD AÉREA, 0,25 / 0,35 / 0,5); los antiaéreos, siempre. La dificultad entra en el sorteo: la misma semilla con otra dificultad da otra misión.
- **Oleadas de cazas:** en SUPERIORIDAD AÉREA, las dos del escenario y una tercera de Su-35 [1, 2, 2]; en las demás, con probabilidad 0,45 / 0,6 / 0,75 (fácil / normal / difícil), la primera o las dos. Las del escenario, con cantidades para fácil, normal y difícil:
  - Desierto: Su-27 [1, 2, 2] y luego Su-27 [1, 1, 2].
  - Selva: Su-27 [1, 2, 2] y luego Su-30 [1, 1, 2].
  - Pacífico: Su-27 [1, 2, 2] y luego Su-30 [1, 1, 2].
- **Secundarios:** lo que haya y no sea principal: derribar los cazas, destruir las defensas de la playa, las lanzaderas SAM, el radar, los antiaéreos y los tanques (también los de la escolta), derribar los helicópteros, abatir a la infantería (en el ATAQUE, siempre: la de la escolta) y destruir los cuarteles.
- **Fin de la misión:**
  - Se completa al destruir la base enemiga, su único principal: «MISIÓN CUMPLIDA» con cuatro notas. Cumplir lo del tipo no la acaba.
  - A los 3,5 s se abre la pantalla final.

### 9.3 Despliegue enemigo

> Código: `js/missions.js` (`LAYOUT_SEED`)
- **Aleatorio pero reproducible:** generador mulberry32 sembrado con la semilla de la partida (la misma del mapa y de la misión).
- **Restricciones de colocación:**
  - Dentro del frente (x ±1790), al norte de z = 1460, a menos de 1000 m de la recta que une las dos bases y a más de 330 m de la enemiga.
  - Fuera de los pueblos, la carretera, la torre, los depósitos y el agua.
  - Cada sitio reserva un radio que abarca todas sus unidades (así ninguna cae en un pueblo o el agua): cuña de 3 tanques 22 m, convoy 34 m (su antiaéreo de escolta va 30 m por delante), radar 38 m (con su antiaéreo), antiaéreo y escuadra de la playa 16 m. Lo comprueba `tools/maps-check.mjs` (§20).
  - Con separación entre sitios, que se relaja si el frente está lleno.
- **Grupos de cada misión:** los de su tipo, sus defensas (§9.2) y, en todas, la **base enemiga** (fortress; la última en desplegarse): destruirla gana la partida.

| Grupo | Contenido |
|---|---|
| Base enemiga (fortress) | En la base enemiga (§3.6): cuartel, 2 SAM, 4 antiaéreos, 2 tanques en su parque de blindados y 3 escuadras de 4 dentro del recinto. |
| Complejo A / B | Cuartel, 4 rehenes, escuadra de 4, antiaéreo y tanque. A menos de 1 km de la base enemiga en cada eje. |
| Blindados N / W | 3 tanques en cuña / 2 tanques. |
| SAM | 2 lanzaderas, cada una en su sitio. |
| Radar | Radar con un antiaéreo. |
| Antiaéreo | 3 baterías, cada una por su lado. |
| Infantería | 4 escuadras de 3 a 5. |
| Helicópteros | 2. |
| Escolta (ATAQUE) | 2 tanques, un antiaéreo y una escuadra de 4, a 70–110 m del objetivo (sin pisar otro sitio a menos de 60 m); si no cabe, en cualquier sitio libre. Con fortificaciones. |
| Defensas de la playa | 2 tanques de cara al mar, antiaéreo con escuadra de 3, 2 escuadras de 4 (entre la costa y 200 m tierra adentro). |

- Convoy, puesto de mando y refinería salen en el ATAQUE; los camiones de carretera no se usan. El menú principal muestra de fondo un despliegue completo del desierto con todos los grupos.

### 9.4 Eventos dinámicos (misiones)

> Código: `js/events.js`
- **Calendario** (fácil / normal / difícil): cada **140–190 / 85–125 / 50–80 s**, el primero al 80 % del mínimo (112 / 68 / 40 s); como máximo **3 / 6 / 10** por misión.
- **Elección:** a suertes con pesos 3 (refuerzos), 2 (incursión), 2 (SAM emergente) y 2 (contraataque, si puede); si el elegido no puede ocurrir, se prueba otro.
- **Refuerzos:**
  - Un camión sale del parque de blindados de la base enemiga (§3.6) hacia una zona limpia (de preferencia, unos rehenes que esperan al Black Hawk); en difícil, con un tanque de escolta.
  - Allí descarga una escuadra.
  - Avisos: «REFUERZOS ENEMIGOS EN CAMINO · INTERCEPTA EL CAMIÓN» y «LOS REFUERZOS HAN DESEMBARCADO».
- **Contraataque:**
  - Una vez por misión, a partir de los 150 s. No ocurre en el portaaviones.
  - Dos tanques (tres en difícil) y un camión con infantería salen de la base enemiga y se plantan ante la propia: «¡CONTRAATAQUE! BLINDADOS AVANZAN HACIA LA BASE».
  - Con enemigos armados a menos de 240 m de la base, no se rearma ni despega el Black Hawk: «BASE BAJO ATAQUE · NO SE PUEDE REARMAR».
- **Incursión:** 1 / 2 / 3 helicópteros despegan del helipuerto de la base enemiga, alertados, y patrullan donde estabas: «HELICÓPTEROS ENEMIGOS DESPEGAN DE SU BASE». No con el F-14 ni si estás en la base.
- **SAM emergente:** una lanzadera SAM y un antiaéreo se despliegan a 40–80 m de una posición enemiga de tierra (SAM, antiaéreo, tanque, radar o edificio) a más de 450 m de ti: «EL ENEMIGO DESPLIEGA UNA NUEVA LANZADERA SAM».
- Las unidades nuevas cuentan para los objetivos.
- **Los refuerzos por tierra** salen por la ciudad de su base y van por carretera, cada grupo por su ruta (§3.9), a ×2,4 de su velocidad; desde el último cruce, campo a través (igual de deprisa hasta los últimos 300 m), con el río por medio, por un puente. En la isla, su destino no queda a menos de 8 m de la orilla, tampoco en el entrenamiento.

### 9.5 Civiles y reglas de enfrentamiento

> Código: `js/civilians.js`
- **Sin tráfico civil:** los pueblos están evacuados; no hay vehículos civiles.
- **Daño civil:** hacer estallar munición propia dentro de un pueblo (a menos de 2 m de su recuadro; una ráfaga o un racimo, dentro de 3 s, cuentan como uno) avisa («¡DAÑOS EN UN PUEBLO! · NO ES UN OBJETIVO») y quita la estrella de misión limpia.

### 9.6 Valoración y progreso

> Código: `js/core.js` (`settings`), `js/menus.js` (`statsHtml`), `js/objectives.js` (`CLEAN_DMG`, `missionFailed`)
- **Estrellas:**
  - ★ cumplida.
  - ★ limpia: sin derribos, sin rehenes perdidos, sin daños civiles y con menos de 100 de daño recibido.
  - ★ completa: todos los objetivos secundarios.
- **Misión fallida** (solo en difícil, que da **3 aeronaves** por misión; no en el vuelo libre ni el entrenamiento):
  - Cada derribo avisa «DERRIBADO · QUEDAN n AERONAVES» («QUEDA 1 AERONAVE»). Un aterrizaje de emergencia no cuenta.
  - Al perder la última: «MISIÓN FALLIDA · SIN AERONAVES», no se reaparece y a los 4,5 s se abre la pantalla final.
- **Pantalla final:**
  - Datos: estrellas y criterios, tiempo («¡RÉCORD!» si lo es), dificultad, destruidos, secundarios, rehenes a salvo, derribos y daños civiles (ataques en pueblos).
  - Botones (sin SEGUIR VOLANDO: la misión ha acabado y no se vuelve a ella; Esc no cierra el menú): REPETIR MISIÓN (en las misiones aleatorias, REPETIR ESTA MISIÓN y OTRA MISIÓN, §9.1) y MENÚ PRINCIPAL.
  - Si ha fracasado: título «MISIÓN FALLIDA», «Sin aeronaves: n derribadas» en vez de las estrellas y sin guardar récord.
- **Progreso guardado:**
  - Por escenario (`op-<escenario>`): mejor tiempo, dificultad más alta superada y más estrellas.
  - La lista de escenarios no muestra récords ni estrellas: solo el nombre y «MISIÓN ALEATORIA».
  - Al cargar se borran los récords de misiones que ya no existen (las 8 fijas y las de la tundra de antes de las misiones aleatorias).

### 9.7 Objetivos de fuera del frente

> Código: `js/outposts.js` (`EXTRA_P`)

- **Dónde:** en las misiones, junto a la mitad de las ciudades de fuera del frente (§3.7; salen de la semilla), a más de 900 m de las bases. En el Pacífico no hay; con el F-14 no aparecen.
- **Tipos:** **convoy** (un antiaéreo y 3 camiones, por la carretera a la ciudad vecina, a 4,5 m/s), **puesto antiaéreo** (2 antiaéreos y una escuadra de 3, o 5 en normal y difícil; en difícil, además, un SAM) y **depósito** (3 camiones, un tanque y 4 soldados).
- **Aparecen** al llegar a menos de 1700 m de la ciudad («CONVOY ENEMIGO A 1,2 km · OPCIONAL») y se quitan a más de 2700; si los dejas a medias, vuelven enteros.
- **No cuentan** para los objetivos ni las estrellas, ni piden refuerzos.
- **Premio** al destruirlo entero: +40 de blindaje (y reparación), +40 % de combustible, la mitad de la munición de cada arma y el siguiente evento enemigo (§9.4), 45 s más tarde.

---

## 10. Entrenamiento y vuelo libre

> Código: `js/fighters.js` (`trainingFighter`), `js/freeflight.js`, `js/missions.js`, `js/targets.js` (`removeTargets`)

- **Entrenamiento** (menú › ENTRENAMIENTO › aeronave › escenario; id `entreno-<aeronave>-<escenario>`):
  - Funcionamiento: desde el principio, sin esperar a nada, hay siempre en el mapa tantos grupos enemigos como diga **Activos a la vez** (uno por defecto; en el F-14, un caza o los bandidos): al destruir uno, aparece otro enseguida (0,4 s entre uno y el siguiente), entre 380 y 850 m de la aeronave (con un blindado, entre 300 y 600 m). Al aparecer, un aviso dice qué es, su rumbo y su distancia («BATERÍA SAM · RUMBO 045° · 640 m»). En la vista de mando (§8.6) siguen apareciendo igual, sin que lleves ninguna unidad: los grupos de tierra, alrededor de donde esté la tuya, que lleva la IA (si no está en el campo, de donde la dejaste).
  - No se acaba: se sale desde la pausa.
  - **Restos:** los de los grupos ya destruidos (el grupo entero, ya contado en el marcador) se quitan del todo a los 40 s de caer y a más de 350 m de ti (se mira cada 5 s): de la escena, de los obstáculos y de la lista de enemigos, liberando la memoria gráfica de sus mallas. Como el entrenamiento no se acaba, si no, la escena y la memoria gráfica crecerían sin parar.
  - El único objetivo es «Blancos destruidos».
  - Variantes:
    - **Aire-aire (F-14):** un caza tras otro. Los 3 primeros son Su-27; hasta el 6.º, Su-30 (60 %) o Su-27; después, cualquiera.
    - **Ataque (A-10):** grupos de tanques, camiones, antiaéreos o SAM. Peso y número de unidades (fácil / normal / difícil): tanques peso 3 y 2/3/4; camiones peso 2 y 2/3/4; antiaéreo peso 2 y 1/1/2; SAM peso 2 y 1/1/2.
    - **Apoyo (Apache):** helicópteros (peso 3, 1/1/2), infantería (peso 3, 3/5/7), camiones (peso 2, 1/2/3) y tanque (peso 1, 1/1/2).
    - **Combate terrestre (M1A1 y M2, «Entrenamiento de carros»):** tanques (peso 4, 1/2/3), camiones (peso 2, 2/3/4), antiaéreo (peso 1, 1/1/2), infantería con lanzacohetes (peso 2, 3/5/7) y helicóptero (peso 1, 1/1/1).
  - Los enemigos disparan según la dificultad.
  - **Apoyo:** tienes la fuerza entera del modo Mando (§8.6), en la base y en reserva. Solo sale cuando tú la mandas, desde la vista de mando (Y u O, §8.6). Lo que destruye no cuenta en tu precisión; el grupo, sí, en el marcador.
  - **Opciones del entrenamiento** (tecla **I** en vuelo, o PAUSA › OPCIONES DEL ENTRENAMIENTO). Se aplican al momento y se guardan (`settings.train`); ← → o Intro cambian cada fila y Esc vuelve al vuelo:
    - **Dificultad:** la general (la misma de Opciones).
    - **Bandidos** (solo F-14): UNO o DOS a la vez; el segundo es del mismo nivel que el primero.
    - **Actitud:** AGRESIVA (como en las misiones) o PASIVA: el enemigo no dispara (ni cañón, ni misiles, ni SAM) y los cazas patrullan y esquivan sin atacar.
    - **Defensa de la base:** SÍ / NO (sus SAM y antiaéreos, §3.5). Los cazas siguen sin entrar en su escudo.
    - **Caza** (solo F-14): PROGRESIVO (por defecto, la secuencia de arriba) o siempre SU-27, SU-30 o SU-35.
    - **Inicio** (solo F-14): DE FRENTE (por defecto: lejos, como las oleadas), A SU COLA (aparece 300–420 m delante de ti, con tu rumbo), A TU COLA (600–750 m detrás, apuntándote; aviso «BANDIDO A TU COLA · ¡ROMPE!») o AL AZAR entre los tres. Enganchado, aparece a tu altura (entre 60 m sobre el suelo y 460 m) y a tu velocidad (entre 50 m/s y la suya); el segundo bandido, 60 m a un lado. En pista, en la vista de mando o si caería a menos de 200 m del escudo de la base, sale de frente.
    - **Aviso de maniobras** (solo F-14): SÍ (por defecto) / NO: el nombre de cada maniobra del caza al empezarla (§7.3).
    - **Blancos** (A-10, Apache y blindados): AL AZAR (por defecto) o un tipo. A-10: BLINDADOS (tanques y camiones) o DEFENSAS ANTIAÉREAS (antiaéreos y SAM). Apache: HELICÓPTEROS, INFANTERÍA o VEHÍCULOS (camiones y tanques). Blindados: CARROS, INFANTERÍA o HELICÓPTEROS.
    - **Tamaño del grupo** (A-10 y Apache): PEQUEÑO, NORMAL o GRANDE: ×0,5, ×1 o ×1,6 las unidades de la tabla (al menos una).
    - **Activos a la vez** (A-10, Apache y blindados): de 1 (por defecto) a 6 grupos enemigos en el mapa a la vez; al subirlo, los que faltan aparecen enseguida; al bajarlo, los que hay siguen hasta destruirlos. Cada grupo cuenta en el marcador por separado.
    - **Distancia** de aparición: CERCA, NORMAL o LEJOS: ×0,5, ×1 o ×1,7 (grupos de tierra: 380–850 m; cazas: 1300–1700 m).
    - **Munición infinita:** la munición, cohetes, misiles, bombas y bengalas, siempre al máximo.
    - **Blindaje infinito:** los impactos se notan (destello, temblor) pero el blindaje no baja. Los choques siguen destruyendo la aeronave.
    - **Marcador** (por aeronave, se guarda): blancos destruidos, precisión (aciertos / disparos: cada bala del cañón y cada cohete, misil o bomba; un racimo acierta si acierta alguna submunición) y tiempo medio por blanco desde que aparece. Se muestra en este menú; MARCADOR A CERO lo borra. Lo que aparece restaurado tras un relevo (T) no cuenta en el tiempo.
- **Vuelo libre** (menú › VUELO LIBRE; id `libre-<escenario>`):
  - Los 4 escenarios × las 3 aeronaves y los 2 blindados.
  - Sin objetivos ni enemigos.
- En los dos modos no hay eventos dinámicos ni fases, ni pareja.

## 11. Cámara

> Código: `js/camera.js` (`LOOK_KEYS`, `DRIVER_EYE`, `_decals`), `js/flight.js` (`ZOOMS`), `js/input.js` (`capsOn`)

En la vista de mando del modo Mando la cámara es otra, libre sobre el campo (§8.6).

- **Modos (tecla C, aviso con el nombre):**
  - **Persecución** (la de inicio): detrás y algo por encima.
    - Distancia 16 m (aviones 26 m, blindados 14 m) × zoom; altura 6 m (aviones 8 m, blindados 4,5 m) × zoom.
    - Mira por delante y algo hacia abajo; el F-14 mira casi al horizonte y los blindados algo por encima de la torreta.
    - En los blindados sigue a la **torreta**, no al casco.
  - **Vista del tirador** (blindados, B): en el visor de la torreta, con aumento (§6.4).
  - **Cenital con el norte fijo.**
  - **Cenital orientada al rumbo.**
  - **Cabina: PILOTO** (la cuarta: C pasa por cenital, orientada, persecución y piloto; Mayús + C, hacia atrás): la cámara en el puesto de quien conduce, con su actitud (cabeceo y alabeo incluidos), campo de visión el de siempre y plano lejano a 3000 m; el propio modelo se ve por fuera (desde dentro sus caras no se dibujan): el morro, las alas, el rotor o la torreta, al mirar a los lados o atrás; sus calcomanías y la llama de la postcombustión, no; el del caminante, tampoco (taparía la vista). El HUD, con sus miras proyectadas desde ahí. Aeronaves: el piloto (Apache, el del piloto, en la cabina trasera, a 0,98 m de alto y 0,75 m por delante del centro: el del copiloto-artillero, delante, es la mira del TADS, B; A-10, 0,78 y 2,75; F-14, 0,78 y 4,35). Blindados: ver abajo (conductor y jefe). El caminante (mech): su cabina, 1,6 m sobre él, hacia su mira. Las armas apuntan como en persecución. Muerto, como la persecución.
    - **Blindados: dos cabinas** (C pasa por cenital, orientada, persecución, **conductor** y **jefe**): CONDUCTOR, asomado por su escotilla del casco (M1A1: en el centro de delante, a 1,4 m; M2: a la izquierda, a 1,92 m, 1,15 m por delante del centro), mirando al frente del casco con su cabeceo y alabeo (la torreta y el cañón, si giran por encima, se ven); JEFE, la cúpula de la torreta, por la línea de mira (lo de arriba).
    - **Marco de la cabina:** unas piezas oscuras, fijas al vehículo (no giran al mirar alrededor), que dan la sensación de ir dentro sin tapar el centro: se dibujan encima de todo, sin luz ni niebla.
      - A-10 y F-14: el panel de instrumentos solo delante (1,2 m de ancho, unos 10 % del alto) con el cubre-reflejos y cuatro relojes; el cristal del HUD, casi transparente y con su marco; dos montantes finos del parabrisas que suben hacia atrás hasta el arco de la cúpula (por encima de la vista al frente); a cada lado, la consola y el borde de la cabina hasta detrás del asiento; detrás, el respaldo y el reposacabezas; el F-14, el retrovisor del arco.
      - Apache: el mismo panel (con dos pantallas en lugar de los relojes del centro), consolas, borde y respaldo; montantes rectos de los paneles planos, el marco de arriba y el de la puerta a cada lado; por delante asoma el morro con sus sensores (el modelo); el cristal y los marcos de la cabina en tándem no se ven desde dentro (taparían la vista al frente).
      - M1A1 y M2: ninguno: desde la cúpula se ve el propio blindado (la torreta, el cañón).
      - Caminante: el marco de su ventana (panel con cuatro pantallas azules, techo y montantes), los costados y el respaldo.
- **Zoom** (distancia de la cámara, ×1 la normal): en las cenitales (cenital y orientada), ×0,3, ×0,45, ×0,65, ×1, ×1,45, ×2, ×2,7, ×3,6, ×5 y ×7; en la persecución, de ×1 a ×2,7 (el paso se recorta al cambiar de vista y se recupera al volver). Empieza en ×1,45. **Z** acerca y **Mayús + Z** aleja; pasado el extremo, vuelven al otro (así el botón ZOOM de los mapas y el mando, que solo acercan, recorren todos). + − y la rueda acercan y alejan sin dar la vuelta. En las cenitales, la cámara va a una **distancia fija sobre la aeronave**: 34 m (aviones 46 m) × zoom por encima y un 38 % de eso por detrás, mirando a un punto por delante a su altura; al subir o bajar no se acerca ni se aleja sola (no hay zoom automático). Nunca baja de 8 m sobre el suelo, y el plano lejano llega al menos a 300 m y hasta el suelo (1,8 × su altura sobre él).
- **Mirar alrededor (teclado numérico, en persecución y en cabina):**
  - 8 delante, 2 atrás, 4 / 6 a los lados, 7 / 9 en diagonal delante, 1 / 3 en diagonal detrás.
  - 5 mira al suelo desde encima de la aeronave (en cabina, inclina la mirada 1,1 rad hacia abajo; los demás giran la mirada alrededor del techo del vehículo).
  - Con **Bloq Num activo**, la vista elegida se queda hasta volver al frente con 8; con Bloq Num apagado, solo mientras se mantiene la tecla. No depende del modo de pilotaje (asistido o manual).
  - El estado de Bloq Num se deduce de cada pulsación del bloque (cifra = activo; flechas, Inicio… = apagado), no de `getModifierState`. Pulsar Bloq Num vuelve al frente.
- **Táctil:** campo de visión de 72° (88° en vertical) y la cámara ×1,2 más lejos.
- **Plano lejano:** ajustado a cada vista.
- **Temblor:** al recibir impactos y en explosiones.

---

## 12. Visión, hora y meteorología

### 12.1 Hora del día (Opciones › HORA)

> Código: `js/daylight.js` (`TIMES`)
- **AMANECER:** cielo `#e7b9a0`, sol rasante anaranjado.
- **DÍA:** el cielo del escenario.
- **ATARDECER:** cielo `#d98a5f`, sol rasante.
- **NOCHE:** cielo `#0a1020`, luz azulada.
- Cada hora cambia el cielo, la luz hemisférica, el color, la intensidad y la dirección del sol, y la intensidad de las farolas de la base.
- Las luces apagadas se ocultan (no cuestan en cada píxel) y solo se recompilan los shaders al cambiar la hora.

### 12.2 Visión nocturna (tecla N)

> Código: `index.html`, `js/flir.js` (`NVG_GAIN`)
- **Imagen:** la escena se dibuja con más luz ambiente según la hora (amanecer ×1,8, día ×1,15, atardecer ×1,8, noche ×3,5).
- **Filtro CSS:** escala de grises → sepia → tono verde fósforo, con contraste; viñeta oscura y líneas de grano.
- La etiqueta superior pasa a verde.
- Es excluyente con la cámara térmica: activar una apaga la otra.

### 12.3 Cámara térmica FLIR (tecla V)

> Código: `index.html`, `js/flir.js`
- **Ciclo:** normal → «blanco caliente» → «negro caliente» (invertido) → normal.
- **Primera pasada:** el entorno se dibuja atenuado (×0,38) en blanco y negro con contraste, por filtro CSS.
- **Segunda pasada:** respeta la profundidad y pinta casi blanco lo «caliente», marcado en la capa 1 de three.js y revisado cada 0,5 s:
  - vehículos y soldados vivos,
  - restos que arden,
  - aeronaves,
  - rehenes.
- Las miras del HUD de puntería siguen en color.
- Etiqueta arriba a la izquierda y líneas de barrido finas.

### 12.4 Meteorología (Opciones)

> Código: `js/weather.js`
- **Ajustes:**
  - DESPEJADO.
  - VARIABLE: cada misión según su semilla (45 % despejado, 30 % viento, 25 % tormenta).
  - TORMENTA.
- **Viento:** 1,5, 8 o 14 m/s (±20 %) y de dirección aleatoria.
  - Desvía cohetes, bombas y submuniciones (0,55 de su velocidad). Las miras ya lo tienen en cuenta y los guiados se corrigen solos.
  - Hace derivar al Apache.
- **Tormenta:**
  - Tipo por escenario: de arena en el desierto, tropical en la selva y el Pacífico.
  - Niebla de 25 m hasta 240 m (aviones 330 m, F-14 520 m).
  - 1400 partículas en una caja de 140 m que acompaña a la cámara, arrastradas por el viento.
- **Sin tormenta**, una bruma del color del cielo: empieza a la mitad de lo que se ve (§18) y llega a taparlo del todo donde acaba el terreno (`hazeStep`).
- **Indicador:** arriba a la izquierda, por ejemplo «TORMENTA DE ARENA · VIENTO DEL NE 12 m/s».

---

## 13. HUD e interfaz en vuelo

> Código: `index.html`

### 13.1 Panel inferior

> Código: `js/armor.js` (`drawArmorGauges`), `js/cockpit.js` (`drawDamageZones`, `WM`, `tgpEl`), `js/flight.js` (`P`), `js/hud.js` (`mmc`), `js/sensors.js` (`RD`, `drawThrottle`, `drawFuelGauge`, `drawGearPanel`, `drawWindGauge`, `drawWind`, `weaponEnvelope`)
- Un panel único abajo y centrado que se escala para caber siempre en la ventana. **Los mismos instrumentos en las tres aeronaves**, en el mismo orden: altitud (cinta y altímetro), velocidad, brújula, viento, combustible, horizonte, gases y tren. En pantallas táctiles no aparece (§15.3).
- **Blindados** (§4.6): la cinta de altitud es la **elevación del cañón** (de su mínima a su máxima, marcas cada 10°, grados y «ELEV»; la línea de mira, en blanco) y el altímetro es el **indicador de la torreta** («TORRETA»): el casco con el morro arriba y la torreta con el cañón girada respecto a él; debajo, la distancia medida con el láser (en verde; sin medir, «B 500», la mira de combate, §6.4). El tren es el **cañón principal** («120»: una luz verde cargado, la recarga en segundos en ámbar) o el **TOW** («TOW»: una luz por misil listo en el lanzador; ABAJO con el lanzador recogido; la recarga). Gases como el Apache. Los km/h, × **1,25** (≈ 68 el M1A1, 72 el M2).
- **Instrumentos (lienzo 2D nítido en HiDPI):**
  - Cinta de altitud con marcas cada 20 m (40 m en el A-10, 100 m en el F-14), la altitud en metros y flecha de ascenso o descenso.
  - A su derecha, **altímetro analógico clásico:** esfera de 0 a 9 (decenas de metros) con marcas cada 2 m; aguja larga que da una vuelta cada 100 m y aguja corta y ancha que da una vuelta cada 1000 m; dentro, «ALT». Las agujas en amarillo, como la cinta; las dos en rojo pegado al suelo (menos de 4 m sin estar posado).
  - Velocímetro de 270° con aguja (km/h); en los aviones, con marcas de despegue (amarilla) y aterrizaje (verde).
  - **Los km/h que se muestran están a escala:** las aeronaves van más despacio que las reales (el mundo es pequeño), así que el número es la velocidad del juego en m/s × 3,6 × **2,5** (Apache y A-10) o × **4** (F-14). Así la máxima marca unos 290 km/h el Apache, 720 el A-10 y 1370 el F-14. La misma escala se usa en los avisos de despegue y aterrizaje y en la velocidad de la cámara del blanco; la física no cambia.
  - Brújula: rosa con el norte arriba (o girando con la cámara orientada) y flecha del rumbo.
  - **Viento:** recuadro estrecho (el ancho del de combustible) a la derecha de la brújula con «VIENTO», una flecha hacia donde empuja, orientada como la rosa, y su fuerza en m/s; en calma (menos de 2 m/s), «0» en vez de la flecha. También está en el minimapa.
  - **Horizonte artificial:**
    - Cielo y tierra que giran con el alabeo y se desplazan con el cabeceo.
    - Escalera de cabeceo cada 10°.
    - Escala de alabeo con índice (0°, ±30°, ±60°) y el símbolo del avión fijo.
  - **Tren:** recuadro estrecho (el ancho del de combustible) a la derecha de los gases con «TREN», tres luces pequeñas en el sitio de las ruedas (morro arriba, principales abajo) y el estado: **ABAJO** en verde (luces y borde verdes), **ARRIBA** en gris (luces apagadas), **↓** / **↑** en ámbar parpadeando mientras baja o sube; con el aviso de tren arriba en la aproximación, ARRIBA y todo en rojo parpadeando. El Apache tiene tren fijo: siempre en verde con **FIJO**.
  - **Combustible (las tres):** recuadro estrecho **en el mismo sitio en las tres aeronaves**, justo a la derecha del viento (antes del horizonte, los gases y el tren), con «COMB», una barra vertical con lo que queda, una raya en la reserva (25 %), el porcentaje y, debajo, la **autonomía**: el tiempo de vuelo que queda gastando como ahora (min:s; «--:--» en la base). Todo verde, ámbar por debajo del 25 % y rojo parpadeando por debajo del 10 %.
  - **Gases y postquemador:** rotulado «POT» (potencia, para no confundirlo con el combustible); en los aviones, la barra es la palanca de gases (de ralentí a fondo; naranja con el postquemador) con una flecha a su altura, no la velocidad: subir o picar no la mueve; con el motor dañado, raya roja en la potencia que da; «AB» encendido en naranja con el postquemador. En el Apache la barra es su velocidad horizontal (de 0 a la máxima) y la flecha el avance pedido (W/S; en medio mantiene), sin «AB».
- **Disposición del armamento y daños** (lienzo 2D, en lugar de las antiguas fichas y del blindaje):
  - La aeronave en planta, un solo esquema para las dos cosas:
    - **Daño por zonas** (§5.4): cada zona rellena y perfilada de verde a amarillo y rojo según su daño; la destruida parpadea y la alcanzada destella en blanco. En el Apache, el rotor es un aro discontinuo.
    - Debajo, la **integridad** (el blindaje, en %), verde, amarilla o roja, y parpadeando por debajo del 30 %.
  - Encima, **cada arma en su estación** (con contorno oscuro para leerse sobre el color del daño):
    - A-10: GAU-8 en el morro; bajo cada ala, de dentro afuera, MK-82, Maverick e Hydra.
    - F-14: M61 en el costado izquierdo del morro; Sidewinder en los guantes; Sparrow y Phoenix bajo el túnel.
    - Apache: M230 en la barbilla; en cada ala corta, Hellfire dentro, Hydra fuera y racimo en la punta.
    - Bengalas en la cola.
  - A los lados, una ficha por arma: tecla (**1** el cañón, **2 3 4** las del soporte, **X**; reasignables; con el **0**, ninguna resaltada), nombre, cantidad y barra de munición, unida por una línea a su estación.
  - Estados: seleccionada (amarillo, y sus estaciones laten), fijado (rojo), vacía (atenuada, estaciones en contorno), disparando y rearmando (verde).
  - Al tocar una ficha o una estación se elige el arma; la de bengalas las lanza.
  - **Blindados:** el vehículo en planta con sus zonas (§5.4); M1A1: coaxial M240 junto al cañón, APFSDS y HEAT en el tubo, M2 en la cúpula; M2: M242 y APDS en el tubo, TOW al costado izquierdo de la torreta, coaxial M240C; HUMO en los lanzafumígenos (ficha X).
- **Cámara del blanco** (200 × 96 px, entre el armamento y el minimapa), como un pod de designación:
  - **Blanco:** el fijado por el guiado; si no hay, el que elige el radar: el más cercano y centrado por delante (hasta 1,25 rad del rumbo) dentro de 1000 m (Apache), 1600 m (A-10), 1400 m (blindados, por delante de la torreta) o 2600 m (F-14), con los soldados después, y solo **a la vista** (`canSee`, §13.3: ni tras una loma, lo duro o el bosque; si el que sigue queda tapado, busca otro). El F-14 solo ve blancos aéreos; nunca rehenes. Se revisa cada 0,25 s y no cambia de blanco sin motivo.
  - **Imagen:** la misma escena, renderizada en un hueco del fondo del panel (tijera del `WebGLRenderer`, tras el fotograma), desde bajo el morro (1,2 m bajo la aeronave y 2 m por delante; nunca a menos de 1,5 m del suelo, para que posado no quede enterrada) y sin la propia aeronave. Las sombras no se recalculan y la niebla se aparta la distancia del blanco.
    - Gira y amplía con suavidad hacia el blanco (el campo de visión deja el blanco a un 80 % de la altura, entre 0,4° y 40°); al cambiar de blanco barre desde el morro y dice «ADQUIRIENDO».
    - Con FLIR o visión nocturna, la imagen pasa por el mismo filtro.
  - **Simbología:** líneas de barrido, retícula central, esquinas alrededor del blanco (rojas si está fijado) y:
    - arriba: modo (**TV**, **IR** o **NVG**) y aumento, coordenadas del blanco (E/N en metros) y **TRK** o **LOCK**;
    - abajo: tipo de blanco, distancia y rumbo hacia él; **velocidad** (km/h) y rumbo de marcha, y **altura** sobre el suelo.
  - **Sin blanco:** imagen apagada con ruido, «SIN BLANCO» y el alcance del radar; derribado, «SIN SEÑAL».
  - **Alcance del arma elegida:** barra vertical a la derecha de la imagen con la distancia al blanco (triángulo) y la franja verde en que el arma le alcanza:
    - Hellfire / Maverick: de 8 m a su alcance de fijado (1000 m; 1500 m con el TADS). Aire-aire: de 60 m a su alcance. Cañón contra blancos aéreos: 450 m.
    - Cañón contra tierra, cohetes y bomba: donde caen ahora (raya amarilla), con un margen de 10, 12 o 14 m; la distancia se mide en horizontal.
    - Debajo, «EN ALCANCE» (verde), «ACÉRCATE …» o «ALÉJATE …» con lo que falta o sobra, o «ARMA NO VÁLIDA» si el arma no sirve contra ese blanco; con la bomba, además, su **tiempo de caída**.
- **Detector de amenazas (RWR)** (96 px, junto al minimapa):
  - Círculo con la aeronave en el centro y el morro arriba; cada amenaza en su dirección, más hacia dentro cuanto más cerca (raíz de la distancia, hasta 1600 m o 3000 m en el F-14), con anillos a mitad y al borde.
  - Letras: **S** lanzador SAM (lo ve a 900 m), **A** antiaéreo (260 m; no sale mientras espera en silencio, §7.4), **F** caza, **H** helicóptero (500 m) y **M** misil que viene a por ti.
  - Atenuadas si solo te ven; amarillas y con rombo si te tienen a tiro (la lanzadera SAM y el antiaéreo, cuando te siguen para disparar, §7.2 y §7.4; el helicóptero a su alcance; el caza en ataque a menos de 1400 m); los misiles en rojo, parpadeando y con una línea hasta el centro (atenuados si ya persiguen una bengala).
  - Arriba a la derecha, cuántas te tienen a tiro (en rojo si hay un misil).
  - La que te sigue con el radar para lanzar, en un cuadrado ámbar (rojo parpadeando si te ha fijado) con línea discontinua al centro; abajo, **TRK** o **LOCK** (§7.5).
- **Radar (solo F-14)** (110 px, junto al detector): abanico de ±60° por delante hasta 3 km, con anillos cada kilómetro y un haz que barre.
  - Cada blanco aéreo con su rumbo relativo (una raya) y su altura relativa en decenas de metros (+ por encima); los cazas en amarillo y el fijado en rojo con un aro.
  - Arco discontinuo con el alcance del misil elegido y su cono, o el del cañón (450 m).
- **Minimapa:**
  - 110 px, con el norte arriba.
  - **Siempre centrado en la aeronave.** Por defecto, el cuadrado de **4 × 4 km** que la rodea (`AREA`), con iconos más pequeños: es lo más que abarca. Fuera del frente también salen el relieve, el río, las carreteras y las ciudades, en cuadros de 400 m que se dibujan la primera vez que asoman (`mapTile`).
  - **M amplía 5 veces**, cada vez a la mitad de lado (×2, ×4, ×8, ×16 y ×32: de 2 km a 125 m); la sexta pulsación vuelve a los 4 km. **Mayús + M** aleja un paso (desde los 4 km salta al más cercano).
  - Abajo a la izquierda, el lado (con el aumento, ×N, si lo hay) y la tecla.
  - Fondo pre-renderizado: suelo, agua, pueblos, carreteras (claras y algo más anchas de lo que son, para que se vean), la base enemiga (recuadro rojo) con su pista y la propia (en el portaaviones, sobre la cubierta).
  - Iconos de los objetivos:
    - rojos los principales, naranjas los secundarios, cian los rehenes;
    - Black Hawk: rombo blanco;
    - tropas y lanchas propias en verde;
    - aeronaves en regreso en amarillo;
    - pareja y apoyo conjunto en azul.
  - **Viento**, arriba a la derecha: flecha hacia donde empuja (norte arriba) y su fuerza en m/s («0» en calma).
  - Flecha verde en el borde hacia la base si queda fuera.
  - Al tocarlo se abre la ventana del mapa.

### 13.2 Avisos (toast)

> Código: `js/hud.js` (`toast`)
- Arriba y centrados, con el color del aviso. Solo se muestra uno, por esta **prioridad**:
  1. derribado (blindados: DESTRUIDO) o aterrizaje de emergencia;
  2. ¡misil! (blindados: «X HUMO»);
  3. te han fijado (§7.5);
  4. Black Hawk bajo fuego;
  5. mensaje puntual;
  6. sugerencia de relevo;
  7. estado del Black Hawk;
  8. estado de las tropas;
  9. ¡tren arriba! (aviones en aproximación con el tren recogido, en rojo);
  10. en pista o rodando (con las teclas y la velocidad de despegue);
  11. demasiado rápido para aterrizar;
  12. autorrotación;
  13. sin combustible (aviones en vuelo; blindados: «MOTOR PARADO · T PIDE RELEVO»), combustible mínimo y combustible bajo (fuera de la base);
  14. blindaje crítico;
  15. motor dañado;
  16. un radar te sigue (§7.5), en amarillo;
  17. bandido en combate;
  18. amenaza antiaérea (blindados: «BAJO FUEGO ENEMIGO»);
  19. base bajo ataque;
  20. rearmando o en base (con «T CAMBIA DE AERONAVE»);
  21. M2 con el TOW elegido y en marcha: «TOW · DETENTE PARA LANZAR»;
  22. tren abajo en vuelo, fuera de la aproximación («G SUBE EL TREN», en amarillo; no en táctil);
  23. sin munición.
- **Viñeta roja** al recibir impactos.

### 13.3 HUD de puntería (las tres aeronaves)

> Código: `js/airhud.js` (`hitMarks`, `drawDesig`), `js/flight.js` (`canSee`), `js/mapwin.js` (`DESIG_COL`), `js/weapons.js` (`predictGun`)
- **Estilo:** simbología 2D de tamaño fijo en un lienzo aparte, en rojo con contorno negro y brillo; nada se proyecta en el suelo.
- **Blancos:**
  - Cuadrado rojo con la distancia sobre los blancos aéreos y, en ataque a tierra, sobre el blanco fijado.
  - Fuera de la vista, un triángulo rojo en el borde.
- **Ataque a tierra (Apache y A-10):** cada mira se une a la aeronave con una línea fina.
  - Cañón: retículo (anillo, marcas y punto central) sobre el punto de impacto real.
  - Cohetes y racimo: rombo.
  - Bomba: círculo con cruz.
- **Blindados:** las mismas miras sobre el impacto real de cada arma (§6.3): retículo para el cañón, rombo para el cañón de 120 mm, las ametralladoras y el APDS; el TOW como los guiados. Sin pipper de adelanto contra helicópteros: el retículo marca dónde da la ráfaga.
- **Cañón contra un blanco aéreo:**
  - Retículo en el **punto de adelanto**, con un arco exterior que se acorta con la distancia y marca del alcance eficaz (450 m).
  - Línea del blanco al pipper.
  - El F-14 sin blanco lleva la mira a 350 m por delante.
- **Guiados:** cuadrado con rombo y **LOCK** sobre el fijado, sin parpadeo.
  - El F-14 añade el círculo del buscador, más amplio cuanto más abierto es el cono del misil.
- **Aviso de radar:** arco ámbar (seguimiento) o rojo con **LOCK** (fijado) alrededor del centro, en la dirección de la amenaza (§7.5).
- **En el punto de mira:** la mira **parpadea** (unos 7 Hz) y suena un pitido, repetido cada 0,5 s.
- **Impacto confirmado** (todos los vehículos; solo el daño de tus armas: balas, cohetes, misiles, bombas y su metralla, no el de la base, los aliados ni a los rehenes):
  - Cada acierto: un clic seco (2200 → 1600 Hz, 25 ms; como mucho cada 0,07 s) y cuatro marcas blancas en aspa alrededor del blanco (a media altura) durante 0,25 s, que se desvanecen.
  - Al destruirlo: las marcas en rojo, más grandes y gruesas, durante 0,8 s, un tono que sube (700 → 1500 Hz, 0,16 s) y, debajo, su nombre y **DESTRUIDO** («TANQUE DESTRUIDO»; **DERRIBADO** si vuela, **ABATIDO** si es un soldado; los cazas, con su modelo: «SU-27 DERRIBADO»).

### 13.4 Otros elementos

> Código: `js/airhud.js` (`needHome`, `_wp`), `js/command.js` (`view3d`, `cmdArea`), `js/mapwin.js` (`waypoint`, `mapKey`, `DESIG_COL`), `js/objectives.js`, `js/weapons.js` (`weaponReach`)

- **HUD de arriba (en todos los modos, también el vuelo libre, con la aeronave viva y fuera de los mapas y menús; la brújula y la vista, siempre; J enciende y apaga solo los objetivos, se guarda, encendidos por defecto):**
  - **Brújula horizontal**, arriba en el centro (la mitad del ancho, hasta 560 px; fondo oscuro semitransparente): 120° alrededor de hacia donde mira la cámara, con marcas cada 5° (más largas cada 15°, con los grados) y N, NE, E, SE, S, SO, O, NO (en inglés SW, W, NW; el N en rojo, los cardinales más grandes); más tenues hacia los bordes. En el centro, un triángulo y el rumbo con tres cifras debajo. Marcas: la **base** (con un blindado, su parque), «⌂» verde, y el **punto de referencia** (§13.4), «◎» turquesa, cada una con su distancia debajo; fuera de los 120°, en el borde con una flecha («◀⌂»).
  - **Objetivos**, arriba a la derecha (fondo oscuro, hasta 300 px): «OBJETIVOS · J» y una línea por objetivo de la misión con unidades (▸ y su cuenta, «2/5»; los principales en amarillo, los secundarios más tenues; cumplidos, ✓ en verde) En el vuelo libre, solo la brújula.
  - Con él encendido, los avisos (§13.2) bajan a 74 px del borde.
  - **Vuelta a la base:** sin munición (ni cañón ni armas), con menos del 25 % de combustible o con el blindaje por debajo de 30, y fuera de la base, la marca de la base en la brújula se agranda y parpadea (verde y blanco, cada 0,35 s) y, bajo el rumbo, una línea verde dice por qué y cómo volver: «⌂ SIN MUNICIÓN · 2,1 km · RUMBO 210° · 0:45» (el tiempo, a la velocidad de ahora; sin él si vas a menos de 3 m/s). Los avisos de siempre (§13.2) siguen.
  - **Alcance de cada enemigo** (contra lo que llevas, con la dificultad y la noche: el mismo que usa su IA, `enemyRange`): lanzadera SAM 480 m (600 con el radar en pie), antiaéreo 70 m (115 con radar), tanque 75 m contra una aeronave (380 contra un blindado), helicóptero 230 m (450 contra un blindado, con su misil), soldado 48 m (110 con lanzacohetes contra un blindado); camiones, edificios, radar y cazas, ninguno.
    - En las etiquetas, «· ALC 480 m»; si estás dentro, la etiqueta en rojo, con «⚠» delante y sin atenuar.
    - En tu mapa (O), solo de los enemigos que te alcanzan ahora y del que está bajo el ratón, un círculo rojo discontinuo en el suelo alrededor de cada uno con su valor encima («480 m»), más marcado y opaco si estás dentro.
  - **En tu mapa (O), con un objetivo designado** (N o Tab, §13.3): una recta magenta (`#ff5af0`) de tu aeronave a él, con «distancia · RUMBO 000° · EN ALCANCE» o «· ACÉRCATE n m» en su mitad (el rumbo, de 0 al norte en el sentido del reloj), y un círculo continuo en el suelo alrededor de ti con el alcance del arma elegida («HYDRA 70 · 800 m»), verde (`#8fe07a`) si el objetivo está dentro y ámbar (`#ffb84a`) si no (`weaponReach`): el cañón, lo que vuelan sus balas (los blindados, el proyectil elegido, hasta 2,5 km); los aire-aire, su alcance de fijado; los guiados, a cuánto fijan (1000 m, 1500 m con el TADS; TOW 500 m); los cohetes y el racimo, 800 m (el ordenador de tiro, §6.1); la bomba, a cuánto caería ahora desde tu altura y a tu velocidad (dar es estar a ±14 m de esa distancia: «ACÉRCATE» o «ALÉJATE» si no).
  - **Punto de referencia** (tu mapa, §13.4): todo con el teclado: en tu mapa, **M** lo pone en el suelo en el centro de la vista (o bajo el ratón, si está sobre el mapa; en táctil, el botón turquesa **◎**, bajo el ✕, que lo pone en el centro o lo quita si ya está a menos de 30 px de allí), con el aviso «PUNTO DE REFERENCIA · FLECHAS: MOVER · M: QUITAR». Con él puesto, las **flechas** lo mueven por el suelo respecto a la vista (a la mitad de la velocidad de la vista; Mayús, ×2,5) y la vista se mueve solo con W A S D; **M** lo quita. Solo hay uno. Te guía en las demás vistas, en turquesa (`#5ff0e0`):
    - En tu mapa y en la vista de mando, un rombo en el suelo con «◎ PUNTO · 1,2 km».
    - En pantalla, a la vista, un rombo con «◎» y la distancia; fuera de ella, una flecha en el borde en su dirección, como la de los misiles.
    - En la brújula (con el HUD de arriba), «◎» con su distancia; en el minimapa, un anillo (en el borde si queda fuera).
    - Al llegar (a 150 m en los aviones, 40 m en el Apache y 25 m en los blindados) se quita: «PUNTO DE REFERENCIA ALCANZADO». Viaja en el relevo (T).
  - **Lo que ves y lo que no** (`canSee`): lo mismo que te oculta de los enemigos (§7.1: lomas, lo duro y el bosque) te oculta a ellos, en sentido contrario, de tu posición (en los blindados, 2,5 m más arriba) a 1,2 m sobre su base (si vuela, a ella); se mira cada 0,25 s por unidad. Tapados, sus etiquetas salen atenuadas (opacidad 0,3) y el objetivo designado a 0,45 con «◆ OBJETIVO · TAPADO»; la cámara del blanco (§13.1), la puntería automática (§6.1) y el fijado de los guiados no van a ellos. En el minimapa y en tu mapa se ven todos.
  - **Objetivo designado:** una sola unidad enemiga, no su grupo (los camiones dispersos, cada uno por su lado). Pilotando, **Tab** (**Mayús + Tab**, hacia atrás) y, en tu mapa, **N** o **Tab** (**Mayús + N** o **Mayús + Tab**) recorren los enemigos a la vista uno a uno, del más cercano a ti al más lejano (la primera vez, el más cercano); el orden se fija al empezar a recorrerlos y se rehace si pasan más de 4 s sin pulsar. Aviso (sin radio) con un pitido: pilotando, «OBJETIVO 3/27: CAMIÓN · 1,2 km · RUMBO 045°» en magenta; en tu mapa, «ENEMIGO 3/27: CAMIÓN · 1,2 km · RUMBO 045° · N: SIGUIENTE · M: MARCAR», la vista va a él y queda señalado como el que está bajo el ratón (su nombre y su alcance). No pone el punto de referencia: eso es **M** (con la vista ya sobre él, cae encima). Sin ninguno: «SIN BLANCOS A LA VISTA». Solo hay uno. En magenta (`#ff5af0`), en todas las vistas (también la del tirador y la cabina):
    - A la vista: cuatro esquinas a su alrededor (más grandes cuanto más cerca: de 14 a 34 px) con «◆ OBJETIVO» y, debajo, lo que es, la distancia y, si vuela, la altura relativa («+40 m»).
    - Fuera de la vista: una flecha magenta en el borde en su dirección (como la del punto de referencia) con «◆ CAMIÓN» y la distancia y los grados que faltan para encararlo («1,2 km · ◀ 35°»).
    - En la brújula, «◆» con su distancia (fuera de los 120°, en el borde con una flecha); en el minimapa, un cuadrado (en el borde si queda fuera).
    - El pod de designación (§13.1) y los misiles guiados (Hellfire, Maverick, TOW y aire-aire) lo prefieren: a igual distancia y ángulo, cuenta como si estuviera a la mitad.
    - Destruido, se quita: «OBJETIVO DESIGNADO DESTRUIDO · TAB: SIGUIENTE».
  - **Etiquetas de los enemigos** (con el HUD encendido; **Mayús + J** cambia el filtro: TODOS, PELIGROSOS o NINGUNO, con su aviso; se guarda; empieza en TODOS): sobre cada enemigo vivo a la vista (sin los rehenes), a menos de 2500 m en los aviones o 1300 m en el Apache y los blindados (los soldados, 500 m), una marca «▾» y su nombre con la distancia («TANQUE 640 m»; los cazas, su modelo), como mucho los 14 más cercanos. Los peligrosos (lanzaderas SAM, antiaéreos, tanques, helicópteros y cazas) en rojo anaranjado, los demás en ámbar; más tenues con la distancia (del 100 % al 45 %).
- **Ventana del mapa: tu mapa** (tecla **O**, OBJETIVOS en la pausa, o al tocar el minimapa o, en el móvil, la línea de datos; en pausa solo con «Pausa en el mapa» en Opciones; O, Esc o Intro, o el **✕** de la esquina superior derecha, la cierran y vuelven a la vista de antes):
  - **Es tu mapa**, pilotes lo que pilotes y en todos los modos (también con la fuerza del modo Mando): es solo para mirar (con el ratón encima de un enemigo, su complejo, su tipo y su alcance); las demás unidades siguen con sus órdenes. El juego sigue mientras está abierta (en pausa solo con «Pausa en el mapa»); lo que pilotas sigue sin mandos (las teclas mueven la vista, no pilotan). Con la fuerza del modo Mando, la tecla **Y** la cierra y abre la vista de mando. **Sin panel lateral:** ni minimapa, ni ficha, ni botones; solo la vista 3D y el ✕; sin línea de ayuda (los gestos y las teclas están en la ayuda) (44 px, ámbar sobre fondo oscuro).
  - El **mismo mapa que la vista de mando** (§8.6), en todos los dispositivos: el **campo de batalla real, en 3D**, a pantalla completa, con la misma cámara libre (empieza sobre tu aeronave, a 420 m; sin ella, 220 m al norte de la base; WASD o arrastrar con cualquier botón desplazan, Mayús más rápido; la rueda o pellizcar acercan y alejan, desde 45 m; Q y E giran; la niebla se aparta). La vista **no sale del cuadrado de 4 × 4 km que rodea a tu aeronave** (`AREA`): al alejar del todo, ese cuadrado llena el alto de la pantalla con tu aeronave en el centro (unos 3460 m) y la misma capa de marcas (enemigos en rojo, con su nombre bajo el ratón). Además, tu aeronave con un aro amarillo y su nombre. El HUD de puntería (§13.1) no se ve.
- **Etiquetas en la esquina superior izquierda:** cámara térmica o visión nocturna y la meteorología.

---

## 14. Audio y radio

> Código: `js/core.js`, `js/fx.js`, `js/objectives.js` (`swapAircraft`), `js/radio.js` (`readingOn`)

- **Sonido sintetizado** con Web Audio, sin ficheros de audio:
  - Zumbido continuo de ruido grave filtrado y modulado: al ritmo de las palas en el Apache (16 Hz) y como reactor en los aviones (45 Hz, modulación suave); en los blindados, el traqueteo del motor y las cadenas (M1A1 32 Hz, suave; M2 24 Hz, más marcado; §6.3). Sube con el esfuerzo o la velocidad.
  - Ruido (`noise`) para disparos, explosiones, lanzamientos y bengalas.
  - Pitidos (`beep`) para el fijado, los avisos, el rearme, la selección de arma y la misión cumplida.
- **Voz de radio:** la síntesis de voz del navegador dice los avisos que se muestran 2 s o más.
  - Antes suena un chasquido de micrófono.
  - Velocidad 1,15 y tono 0,85.
  - Voz en es-ES o en-US según el idioma.
  - Lo urgente (en rojo) interrumpe; no repite el mismo aviso en 8 s ni acumula cola.
  - Se desactiva en Opciones, sin sonido, en los menús y con la pestaña oculta.
- **Leer la ayuda en voz alta (🔊 ESCUCHAR):** en cada tema de la AYUDA (§16) y en la AYUDA del Mando (§8.6), un botón con un altavoz lee el texto con la misma síntesis de voz y la voz del idioma del juego (el título y luego el texto, frase a frase; las marcas como « » ◆ ▲ no se leen; «·», una pausa). Mientras lee, el botón pasa a **■ PARAR**; pulsarlo otra vez, cambiar de tema o de pestaña, o salir de la ayuda, lo calla. Lo pide quien juega, así que habla aunque la voz de radio esté desactivada o el volumen a 0 (como mínimo, al volumen 3). Velocidad 1,05. Sin síntesis de voz en el navegador, no hay botón.

---

## 15. Controles

> Código: `js/input.js`

### 15.1 Teclado (reasignable)

> Código: `js/input.js` (`ACTIONS`)
| Acción | Tecla | Grupo |
|---|---|---|
| Apache: avanzar · aviones: bajar el morro · blindados: avanzar | W | Vuelo |
| Apache: frenar · aviones: subir el morro · blindados: frenar y marcha atrás | S | Vuelo |
| Girar a la izquierda / derecha | A / D | Vuelo |
| Apache: subir · aviones: más gas · blindados: subir el cañón | R | Vuelo |
| Apache: bajar · aviones: menos gas (y frenar en pista) · blindados: fijar la torreta al casco o liberarla | F | Vuelo |
| Apache: desplazarse · aviones: tonel · blindados: torreta (izquierda / derecha) | Q / E | Vuelo |
| Control manual: nivelar o estabilizar · blindados y mech: torreta o torso al frente | L | Vuelo |
| Mech de las aeronaves (§5.7): girar el torso / subir o bajar la mira | ← → / ↑ ↓ | Vuelo |
| Aviones: bajar o subir el tren de aterrizaje · blindados: láser (sigue al blanco) | G | Vuelo |
| Disparar | Espacio | Armas |
| Siguiente arma (Mayús: anterior) | º | Armas |
| Sin arma / cañón / armas 1, 2, 3 | 0 / 1 / 2 / 3 / 4 | Armas |
| Bengalas (blindados: humo) | X | Armas |
| Cambiar de cámara (Mayús: la anterior) | C | Vista |
| HUD de objetivos (Mayús: etiquetas de enemigos) | J | Vista |
| Zoom de la cámara: acercar (Mayús: alejar; vista del tirador: aumento) | Z | Vista |
| Blindados: vista del tirador (mira) | B | Vista |
| Cámara térmica | V | Vista |
| Visión nocturna | N | Vista |
| Objetivo designado: el siguiente enemigo, del más cercano al más lejano (Mayús: el anterior) | Tab | Armas |
| Zoom del minimapa (Mayús: alejar) | M (Mayús + M aleja) | Vista |
| Objetivos y mapa | O | Misión |
| Modo Mando: vista de mando | Y | Misión |
| Elegir otra aeronave o blindado | T | Misión |
| Opciones del entrenamiento | I | Misión |

- **Teclas fijas (no se reasignan):**
  - Las de la vista de mando (§8.6): llegan tal cual aunque se hayan reasignado las de vuelo; solo la que abre la vista (Y o la que tenga su acción) la cierra.
  - Esc: pausa y menú.
  - Flechas y AvPág/RePág: alternativas de vuelo; en los blindados, las flechas apuntan (← → torreta, ↑ ↓ mira) y no conducen (§5.6).
  - \+ − y rueda del ratón: zoom de la cámara.
  - Teclado numérico: mirar alrededor.
  - Mayús o Bloq Mayús: control manual (en los blindados, Mayús: puntería fina; §6.4).
- **Reasignación (página TECLADO):**
  - Una columna por grupo; se elige la acción y se pulsa la tecla nueva (Esc cancela).
  - Si otra acción ya la usaba, se intercambian.
  - Cada acción tiene una tecla canónica; la tecla física se traduce a ella, y la tecla de fábrica de una acción reasignada deja de hacer nada.
  - Hay un botón para restablecer las teclas.
  - Los nombres de las teclas se muestran según el idioma (teclado español o estadounidense).
  - En táctil la página no aparece.
- Al perder el foco la ventana, se sueltan todas las teclas.

### 15.2 Mando (Gamepad API, mapeo estándar)

> Código: `js/input.js` (`PAD_BTN`)
- **Ejes (zona muerta de 0,15):**
  - Apache: stick izquierdo para avanzar y girar; stick derecho para desplazarse y subir o bajar.
  - Aviones: stick izquierdo como palanca (viraje y cabeceo); stick derecho vertical para la potencia.
  - Blindados: stick izquierdo para avanzar y girar el casco; stick derecho para girar la torreta y subir o bajar el cañón.
- **Botones:**
  - RT: disparar.
  - LB / RB: arma anterior / siguiente.
  - A: bengalas (blindados: humo).
  - B: cambiar de aeronave.
  - X: zoom del mapa.
  - Y: cámara.
  - Back: objetivos.
  - Start: pausa.
  - Pulsar el stick izquierdo: nivelar.
  - Pulsar el stick derecho: tren de aterrizaje (aviones) o láser (blindados).
  - Cruceta arriba / abajo: zoom de la cámara.
  - Cruceta izquierda: FLIR.
  - Cruceta derecha: vista del tirador (blindados).
- **En los menús:** cruceta o stick para moverse (con repetición), A acepta y B o Start vuelven.
- Al conectarse: «MANDO CONECTADO».

### 15.3 Pantalla táctil

> Código: `index.html`, `js/command.js` (`cmdAutoT`), `js/core.js`, `js/flir.js`, `js/hud.js` (`mhudEl`), `js/input.js` (`touchEl`)
- **Aparición:** los controles aparecen al tocar la pantalla (o si el dispositivo es táctil), solo en vuelo.
- **Versión móvil, reducida y simple** (`MOBILE`: el puntero principal del dispositivo es un dedo, `pointer: coarse`; un portátil con pantalla táctil y ratón no lo es): pocos botones y poca información.
  - **Sin vista de mando** (§8.6): Y no hace nada y Opciones no tiene «Consola del Mando». **La fuerza va sola:** cada 3 s, las unidades en reserva salen a sus TAREAS POR TIPO por todo el frente (F-14, cazas y helicópteros; A-10, SAM y radares; Apache, blindados; M1A1 y M2, infantería y blindados), escalonadas (1,2 s). La ayuda (Modo Mando) lo explica.
  - **De noche, la visión nocturna va puesta** desde el principio.
  - Sin cámara, zoom, FLIR, visión nocturna ni vista del tirador a mano: la cámara de siempre y, en los blindados, la mira sigue sola al blanco (§6.4).
- **Disposición:**
  - **Sin panel inferior:** en su lugar, abajo y centrada, una **línea de datos** con la velocidad (km/h a escala), la altura, el combustible (COMB, con el porcentaje y la autonomía) y la integridad (INT), en ámbar o rojo parpadeando como en el panel. Al tocarla se abre la ventana del mapa (solo con ✕ y ◎, §13.4). Los mandos quedan justo encima de ella.
  - **Stick:** a la derecha.
    - Apache: arriba avanza y los lados giran.
    - Aviones: es la palanca (los lados viran, arriba sube y abajo baja).
    - Blindados: como el Apache (arriba avanza, abajo marcha atrás, los lados giran el casco).
  - **Barra vertical:** encima del stick.
    - Apache: altura; al soltarla mantiene la altura.
    - Aviones: velocidad, con + y −; al soltarla la mantiene.
    - Blindados: sube o baja la línea de mira. La torreta y la mira siguen solas al blanco de la cámara, que se mide solo (§6.4).
  - **Botón FUEGO:** a la izquierda, con el arma elegida y su munición rotuladas debajo (nombre corto: CAÑÓN, HYDRA, HELLFIRE, AIM-9…).
  - **Botón ARMA:** a la derecha de FUEGO, redondo y más pequeño (54 px, ámbar): pasa a la siguiente arma, como º.
  - **Botón ☰:** arriba a la izquierda (42 px): pausa y abre el menú de pausa (CONTINUAR, OBJETIVOS, CAMBIAR DE AERONAVE, OPCIONES, AYUDA…), como Esc. La etiqueta de la visión (FLIR, VISIÓN NOCTURNA) pasa a su derecha.
- **Tren de aterrizaje:** automático (§5.2).
- Las bengalas (o el humo de los blindados) salen solas cuando se acerca un misil.
- **Ficha de la misión en táctil:** como en escritorio (§16), con márgenes, letra y botones más compactos.
- Sin control manual ni página TECLADO.

---

## 16. Menús y opciones

> Código: `index.html`, `js/core.js` (`settings`, `DIFFS`), `js/daylight.js` (`renderDpr`), `js/fx.js` (`masterGain`), `js/menus.js` (`HELP`, `aboutBack`, `setRes`, `bar`), `js/release.js`, `tools/sw-version.mjs` (`RELEASE`)

- **Menú principal** (logo «APACHE · A-10», lema «ATAQUE AÉREO ARCADE»; fondo: la base con la cámara girando):
  - Entradas: MISIONES, ENTRENAMIENTO, VUELO LIBRE, OPCIONES, AYUDA, TECLADO (no en táctil) y ACERCA DE. El modo Mando no tiene entrada propia: va integrado en las misiones y los entrenamientos y se abre desde tu mapa o con Y (§8.6).
- **Navegación:** ↑ ↓ eligen, ← → ajustan o cambian de columna, Intro acepta y Esc vuelve. También se usa con el ratón y con el mando.
- **MISIONES:** en dos niveles, como el vuelo libre. Primero, una línea que lo explica y los escenarios (solo el nombre y «MISIÓN ALEATORIA», sin récords ni estrellas); luego el vehículo, con el escenario en el título: las 3 aeronaves («AH-64 APACHE · DESPEGAR»…), y los 2 blindados («… · EN MARCHA»); sin opción de pareja (§8.4). Se empieza directamente, sin ficha: la misión es sorpresa hasta despegar (la ficha, con O). VOLVER o Esc vuelven al escenario.
- **ENTRENAMIENTO:** aeronave (aire-aire F-14, ataque A-10, apoyo Apache, combate terrestre M1A1 y M2) → escenario.
- **VUELO LIBRE:** en dos niveles. Primero el escenario (los 3); luego el vehículo, con el escenario en el título: las 3 aeronaves («AH-64 APACHE · DESPEGAR»…) y los 2 blindados («… · EN MARCHA»). VOLVER o Esc vuelven al nivel anterior, con el escenario elegido marcado (igual que Esc en el escenario del entrenamiento vuelve a su aeronave).
- **PAUSA** (Esc en vuelo): CONTINUAR, OBJETIVOS (la ventana del mapa, §13.4), OPCIONES DEL ENTRENAMIENTO (solo en el entrenamiento), OPCIONES, AYUDA, TECLADO, ACERCA DE, REINICIAR MISIÓN y MENÚ PRINCIPAL.
- **ACERCA DE:** una línea sobre el juego y una tabla con la versión publicada: «Versión: compilación N» (el número de commits de la rama), «Publicada» (fecha y hora del commit, en la hora local del jugador), «Sobre el commit» (el id corto del commit anterior, sobre el que se hizo, enlazado a GitHub: un commit no puede llevar su propio id), «Código» (el hash de `sw.js`, `VERSION`), «Motor 3D» (three.js y su revisión) y «Sin conexión» (si el service worker ya sirve el juego desde la caché); debajo, el enlace al repositorio. Los datos, en `RELEASE` (`js/release.js`, §20). VOLVER regresa a la entrada.
- **OPCIONES** (se guardan):

| Opción | Valores (por defecto) |
|---|---|
| Hora | Amanecer, DÍA, Atardecer, Noche |
| Calidad gráfica | Barra de 3: BAJA, Media, Alta (BAJA) |
| Resolución | Barra de 4: 100 %, 85 %, 70 %, 50 % (50 %). Fracción de la resolución interna, forzada sobre la de la calidad y la rebaja automática |
| Calidad automática | SÍ / NO (muestra «REBAJADA n» si ha bajado) |
| Sonido | Volumen general: NO, 1–5 en barra (4). Afecta a todos los sonidos y a la voz de radio |
| Dificultad | Fácil, NORMAL, Difícil |
| Meteorología | DESPEJADO, Variable, Tormenta (en misión muestra el tiempo actual) |
| Voz de radio | SÍ / NO (o NO DISPONIBLE) |
| Idioma · Language | Español / English (por defecto, el del navegador) |
| Consola del Mando | DERECHA / IZQUIERDA (dónde va la consola de la vista de mando, §8.6; en vertical, abajo) |
| Pausa en el mapa | NO (por defecto) / SÍ: si tu mapa (tecla O, el minimapa u OBJETIVOS) pone el juego en pausa (§13.4) |
| Control manual | SÍ / NO (no en táctil) |

- En calidad, resolución y sonido (barras) y en la hora, ← → bajan o suben el valor; Intro o un clic pasan al siguiente (del máximo vuelve al mínimo).

- **Gráficos ligeros por defecto:** calidad BAJA y resolución 50 %. Se aplican una vez también a quien tenía otros guardados (`gfxRev`); luego se pueden subir en Opciones.
- **Calidades:**
  - BAJA: resolución ×1, sombras de 1024, sin antialiasing, árboles sin sombra y el fondo del panel sin desenfoque (más opaco).
  - MEDIA: resolución ×1,25, sombras de 2048, antialiasing, árboles con sombra.
  - ALTA: resolución ×2, sombras suaves de 2048.
- **Dificultad** (daño recibido / tiempo entre ráfagas / dispersión / cadencia de los SAM / eficacia de las bengalas / alcance enemigo / radio de la red de alerta / radio de apoyo / humo de los tanques / peticiones de refuerzos / helicópteros por petición / eventos / aeronaves; §7.4, §9.4, §9.6):
  - Fácil: 0,55 / 1,5 / 1,5 / 1,6 / 95 % / ×0,85 / 150 m / sin apoyo / 30 % / 1 / 1 / 3 cada 140–190 s / sin límite.
  - Normal: 1 / 1 / 1 / 1 / 85 % / ×1 / 300 m / 400 m / 50 % / 3 / 2 / 6 cada 85–125 s / sin límite.
  - Difícil: 1,8 / 0,55 / 0,5 / 0,55 / 55 % / ×1,3 / 500 m / 650 m / 80 % / 6 / 3 / 10 cada 50–80 s / 3.
- **AYUDA:** un índice en cuatro columnas y una página por tema (Esc o VOLVER regresan al índice, al mismo tema; **🔊 ESCUCHAR**, encima de VOLVER, la lee en voz alta, §14):
  - **MISIONES:** Misión, Misiones, Relevo de aeronave, Base, Pacífico, Rehenes, Apoyo conjunto, Modo Mando, Pareja (entrenamiento), Civiles, Dificultad, Entrenamiento.
  - **VUELO:** Control manual (no en táctil), Tonel, Cámara, Colisiones, Averías, Combustible, Energía y techo, Blindados.
  - **COMBATE:** Puntería de los blindados, Armas de los blindados, Qué ataca cada aeronave (lo que mejor se le da a cada una y los blancos comunes del Apache y el A-10), Armas, F-14, Amenazas, Misiles SAM.
  - **ENTORNO:** De noche, Meteorología, Radio, Calidad automática.
  - Los textos citan las teclas asignadas en cada momento (TECLADO). En español y en inglés.

---

## 17. Idioma

> Código: `js/i18n.js`

- **Mecanismo:**
  - El código y los datos están en español.
  - `tr(texto, vars)` devuelve la traducción del diccionario `EN` (la clave es el texto en español; `{n}` se sustituye por las variables).
- **Avisos y radio:**
  - Se traducen enteros.
  - Si no están tal cual en el diccionario, se traducen por tramos separados por « · ».
  - Los que llevan números, nombres o teclas usan expresiones regulares (`EN_PATTERNS`).
- **Radio:** pronuncia «A-10» y los porcentajes en el idioma elegido.

---

## 18. Rendimiento

> Código: `js/camera.js` (`VIEW_FAR`), `js/daylight.js` (`renderDpr`, `AUTO_Q`), `js/hud.js` (`panelLast`), `js/menus.js` (`setRes`), `js/terrain.js` (`CULL_PX`)

- **Calidad automática** (activada por defecto):
  - Mide los fps en ventanas de 2 s en vuelo; tras reanudar, los primeros fotogramas no cuentan.
  - Por debajo de 50 fps baja un escalón: resolución ×0,8; luego ×0,65 y vegetación ×0,6; luego ×0,5 y vegetación ×0,35.
  - Con 12 s seguidos de holgura, recupera un escalón.
  - Al bajar avisa con «n FPS · QUALITY REDUCED» y no cambia la calidad guardada.
- **Optimizaciones:**
  - Vegetación y rocas en `InstancedMesh` por casillas.
  - Modelos de enemigos fundidos por material.
  - Plano lejano ajustado a la vista: 2000 m a ras de suelo, hasta 3000 al ganar altura (`viewDist`); el terreno de más allá no existe (§3.7).
  - **Lo que se vería más pequeño que 2 píxeles no se dibuja** (`CULL_PX`, `scene.onBeforeRender`): árboles, rocas, coches, postes y líneas de la carretera, casilla a casilla; los enemigos enteros; y, a más de 150 m, sus piezas menudas (menos de la mitad de la mayor). Solo se ocultan mientras se dibuja: para el juego siguen ahí.
  - Las matrices de las piezas repetidas, que no se mueven, no se rehacen en cada fotograma; las piezas fijas de las bases, en una malla por material.
  - Luces apagadas ocultas.
  - Sin redibujar en pausa; fondo del menú a 30 fps.
  - Solo la aeronave proyecta sombra: el escenario y los objetivos la reciben.
  - **Resolución interna** = la de la calidad × la rebaja automática × la forzada en Opciones (RESOLUCIÓN).
  - **Cámara del blanco:** la escena se dibuja en una textura de 200 × 96 solo 8, 15 o 24 veces por segundo (calidad BAJA, MEDIA o ALTA; en seguida al cambiar de blanco), sin recalcular sombras; en cada fotograma solo se copia al hueco del panel con un rectángulo. La posición del hueco se guarda y se refresca cada 0,5 s o al cambiar la ventana.
  - **Panel inferior:** sus lienzos 2D (instrumentos, armamento y daños, cámara, RWR, radar y minimapa) se redibujan a unos 30 fps; los avisos, en cada fotograma.
  - **Minimapa:** el mapa de fondo se guarda también a la mitad, la cuarta parte… de tamaño, y cada vista copia del más pequeño que aún tenga detalle (con los 4 km, 300 px en lugar de 2400).
  - El detector de amenazas usa lo que cada lanzadera SAM y antiaéreo calculó en su paso (`tracking`), sin repetirlo.
  - La línea de vista de cada lanzadera SAM, soldado, tanque, antiaéreo y helicóptero se mira cada 0,25 s y solo a su alcance; la del radar, cada segundo; las coberturas de los tanques, cada 4 s.
- **Fondo y capas planas:** con la niebla de las tormentas o, sin ellas, la bruma del horizonte (§12.4). Las capas planas superpuestas (isla, ríos, carretera, pista y sus líneas) usan `polygonOffset` para no dar rayas al ganar altura.

---

## 19. Sin conexión e instalación

> Código: `js/boot.js`, `sw.js`

- **Service worker (`sw.js`):**
  - Cada versión (`VERSION`, un hash del contenido) es una caché completa: al instalarse descarga todos los ficheros del juego de la red, sin la caché HTTP del navegador, y después no cambia. Responde desde ella; lo que no tenga lo pide a la red sin guardarlo. Nunca se mezclan ficheros de dos versiones.
  - Una versión nueva se instala en segundo plano, se activa sola (borra las cachés viejas) y se ve en la visita siguiente.
- **Manifiesto:** nombre «Apache · A-10», pantalla completa, horizontal, iconos de 192 y 512 px y SVG.
- **Iconos:** favicon, icono SVG e icono para iOS.

---

## 20. Herramientas de desarrollo

> Código: `tools/capturas.mjs`, `tools/maps-check.mjs`, `tools/req-refs.mjs`, `tools/smoke.mjs`, `tools/sw-version.mjs`, `tools/teclado.mjs`

- **Formato y lint:**
  - Node.js con ESLint y Prettier (`npm run format`, `lint` y `check`).
  - ESLint da a cada fichero como globales los nombres declarados en los demás.
- **Relación requisitos ↔ código (`tools/req-refs.mjs`):**
  - `npm run refs` reescribe las líneas `> Código:` de este documento a partir de los comentarios `// → spec.md §N Título` del código; el nombre entre paréntesis es la función o constante que sigue al comentario.
  - Avisa (y falla) si un comentario cita una sección que no existe o con un título distinto del de aquí.
  - `npm run check` incluye `--check`: falla si este documento no está al día con el código (y el del teclado del Mando, si sus SVG no lo están).
- **Prueba de los mapas (`tools/maps-check.mjs`, `npm run maps`; también dentro de `npm run check`):**
  - Sin navegador: carga `js/missions.js` en un contexto de Node y, para 300 semillas por escenario (`MAPS_N` cambia cuántas), genera el mapa, la misión aleatoria y su despliegue.
  - Falla si hay menos de 9 pueblos (4 en la isla), las bases están enfrentadas, la carretera o la ciudad de una base están mal puestas, una ciudad de fuera pisa la carretera o el agua, un pueblo sobre la carretera o en el agua (en el centro o las esquinas), dos pueblos a menos de 20 m, una unidad enemiga (salvo los camiones de carretera) fuera del mapa, al sur del frente, en un pueblo o en el agua, un grupo de la misión sin desplegar, la base enemiga a otra distancia, en el agua o con un pueblo o un enemigo ajeno encima, o un objetivo principal sin su grupo; dice la semilla y qué falla.
- **Capturas de pantalla (`tools/capturas.mjs`, `npm run capturas`):**
  - En un Chromium sin ventana (WebGL por software), a 1280 × 720, en dificultad normal, de día (salvo las de noche), en español y sin calidad automática.
  - Fotografía los menús, cada vehículo (en marcha y desde la cabina), las cámaras, cada arma de cada vehículo disparando hacia el objetivo, las miras del tirador, los cuatro tipos de misión (en vuelo y en tu mapa), la vista de mando, el entrenamiento, la noche (visión nocturna y FLIR) y la pausa.
  - Escribe las imágenes en `docs/capturas/`; la guía **`docs/HOWTO.md` (cómo jugar)**, escrita a mano, las enlaza por su nombre y explica cómo funciona cada cosa (empezar, el objetivo, pilotar, armas, cámaras, tu mapa, el modo Mando con su teclado, posiciones y relevos, la base, el entrenamiento y el teclado del vehículo). Pesado (varios minutos): no lo pasa la CI.
- **Teclado del Mando (`tools/teclado.mjs`, `npm run teclado`):** lee `js/cmdkeys.js` (los mismos datos que dibuja la AYUDA del Mando, pestaña TECLADO, §8.6) y escribe `docs/teclado-mando.svg` y, en inglés, `docs/keyboard-command.svg`: el teclado con cada tecla del Mando en el color de su grupo y lo que hace con Mayús. `npm run check` incluye `--check`: falla si no están al día o si `docs/HOWTO.md` no recoge, tal cual, cada mensaje de teclas de la consola (`CMD_KB_HINTS`).
- **Hook `pre-commit`:** `tools/sw-version.mjs` calcula un hash del contenido, lo pone como `VERSION` en `sw.js` y actualiza la lista de ficheros. Si la versión cambia, escribe también `js/release.js` (`RELEASE`: esa versión, el número de compilación —los commits de la rama más el que se hace—, la fecha y hora en UTC y el id corto del commit anterior), que no entra en el hash y lo muestra ACERCA DE (§16).
- **CI (`.github/workflows/ci.yml`):** desactivada en los push y los pull request; solo se lanza a mano (`workflow_dispatch`).
  - Comprueba el formato, ESLint, que `sw.js` esté al día y una prueba de humo (`tools/smoke.mjs`).
  - La prueba de humo carga cada misión con cada aeronave (Apache, A-10 y los dos blindados; las de una sola, con la suya) en un Chromium sin ventana y falla ante errores de JavaScript, si no se dibuja nada, si el bucle no avanza, si te derriban al empezar o si no hay objetivos (salvo en el vuelo libre, que no los tiene).
  - No publica nada.
- **Publicación:** GitHub Pages, desplegado por defecto desde la rama `main` (raíz), sin Jekyll (`.nojekyll`): cada push a `main` se publica tal cual.

---

## 21. Criterios de aceptación (resumen)

1. Abre con `file://` y por http(s), sin conexión, y se puede instalar como aplicación.
2. Las misiones aleatorias de cada escenario y tipo arrancan con las aeronaves y los blindados, y se completan con sus objetivos principales; dos partidas seguidas tienen mapas distintos.
3. T abre el menú para elegir F-14, A-10 o Apache en cualquier momento. La aeronave dejada vuelve sola, aterriza (los aviones por el sur) y queda reparada; la misión conserva su estado.
4. En el asalto y el rescate, las tropas propias forman, se acercan y avanzan (por el puente si hay río) y toman la base. En el Pacífico desembarcan de las lanchas. Si caen todas, sale otra columna.
5. El Black Hawk rescata a los rehenes con la zona despejada.
6. El entrenamiento genera blancos sin fin para cada aeronave; el vuelo libre no tiene enemigos.
7. Los vehículos no llevan luces; de noche el enemigo detecta peor. N y V son excluyentes.
8. El Apache y el A-10 llevan el camuflaje de cada escenario (el A-10, librea de escuadrón en el Pacífico) y el F-14 su librea, todos con sus calcomanías.
9. En el entrenamiento, las opciones (I) no tienen PAREJA y nunca aparece una pareja.
10. Con el Apache sale de la base un A-10 de apoyo y con el A-10, un Apache, y si aparecen Sukhoi o helicópteros, también un F-14; ataca, vuelve a rearmarse, sale otra vez y se puede tomar con T.
11. El tonel funciona en los dos aviones con sus tiempos.
12. Todas las teclas se pueden reasignar; el mando y la pantalla táctil funcionan.
13. Las opciones se guardan y el idioma cambia todos los textos y la radio.
14. No hay rayas de z-fighting en las capas planas al volar alto.
15. El M1A1 y el M2 se apuntan con precisión: ajuste fino, láser con computadora de tiro y vista del tirador con aumento.
16. El M1A1 y el M2 salen del parque de blindados en todas las misiones y escenarios, se conducen con la torreta estabilizada, disparan todas sus armas (el TOW solo parado), el enemigo los ataca (tanques, lanzacohetes y misiles de helicóptero), el humo los oculta, se rearman en su parque y se pueden elegir con T.
