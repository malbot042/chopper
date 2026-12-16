# Apache · A-10

Juego arcade de ataque aéreo en el navegador, hecho con [three.js](https://threejs.org/).

Pilota un helicóptero **AH-64 Apache**, un avión **A-10 Thunderbolt II** o un caza **F-14 Tomcat**. Cumple misiones en el desierto, la selva y la tundra helada: destruye blindados, antiaéreos y radares, escolta al Black Hawk que rescata a los rehenes y gánale el cielo a los Su-27, Su-30 y Su-35.

**▶ Jugar:** https://malbot042.github.io/chopper/

## Aeronaves

| | AH-64 Apache | A-10 Thunderbolt II | F-14 Tomcat |
|---|---|---|---|
| Papel | Ataque a tierra | Ataque a tierra | Combate aéreo |
| Vuelo | Estacionario, avance y desplazamiento lateral | Ala fija, siempre en movimiento | Ala de flecha variable, rápido y ágil; techo de 520 m |
| Cañón | M230 de 30 mm | GAU-8 de 30 mm | M61 Vulcan de 20 mm |
| Armas | Hydra 70, Hellfire guiado, racimo | Hydra 70, Maverick guiado, bombas MK-82 | Misiles aire-aire AIM-9 Sidewinder, AIM-7 Sparrow y AIM-54 Phoenix |
| Despegue y aterrizaje | En cualquier sitio llano | Solo en la pista, partiendo de parado | Solo en la pista, partiendo de parado |
| Rearme | Posado en el helipuerto | Parado en la pista | Parado en la pista |

**Pinturas:** el Apache y el A-10 llevan **camuflaje según el escenario** (arena en el desierto, verdes en la selva, blanco y grises en la tundra, gris azulado en el Pacífico; allí el A-10 lleva en cambio la librea del escuadrón embarcado, como el F-14: gris claro, morro negro, derivas negras con la punta amarilla y calaveras en derivas y motores), con insignias de baja visibilidad, rótulos y líneas de paneles. El F-14 lleva la librea de un escuadrón embarcado: gris claro, derivas negras con la punta amarilla y la calavera y tibias, flecha amarilla e insignia en el costado, número 200 y, en las alas, flaps blancos, insignia y líneas de paneles.

**Pareja (wingman):** en la ficha de la misión, **PAREJA** elige entre volar solo, que **te acompañe** una aeronave de tu mismo tipo o ser **el punto** de un líder que controla el juego. Aparece a tu lado al despegar. Si te acompaña, vuela en formación a tu derecha y ataca lo que tengas a tiro cerca; si lidera, va a por los objetivos de la fase en curso (que quedan como preferentes para ti) y te avisa si te separas. Ataca con el cañón y con misiles guiados, el enemigo no le dispara y sus derribos no cuentan como tuyos. En pantalla la señala un rombo azul con la distancia y en el minimapa, un punto azul.

Todas las misiones se pueden volar con las tres aeronaves, y con la tecla **T** cambias de una a otra **en cualquier momento**, también en vuelo: rota siempre entre las tres en el orden de las fases (F-14 → A-10 → Apache → F-14), y la misión sigue donde estaba. La que dejas la toma el piloto automático y **vuelve sola a la base**: el Apache se posa en el helipuerto y los aviones hacen la aproximación por el sur y aterrizan en la pista (en el minimapa y en el mapa, un punto amarillo). Al llegar queda reparada y rearmada; mientras regresa no la atacan. Si vuelves a ella antes de que llegue, la retomas donde esté, con su blindaje y su munición. El Black Hawk, con los rehenes que lleve, sigue donde estaba.

**F-14:** sus tres misiles son **solo aire-aire** (no sirven contra blancos de tierra; el cañón sí dispara a todo). Cada uno fija dentro de su alcance y su cono: el Sidewinder de cerca y con un cono amplio, el Sparrow a media distancia y el Phoenix muy lejos pero bien centrado; el blanco fijado lleva un aro rojo. Su **HUD aire-aire** no proyecta nada en el suelo: cada caza va en un **cuadrado rojo** con su distancia y, si está fuera de la vista, un **triángulo rojo** en el borde señala hacia él; con el cañón, un **retículo rojo** (anillo con marcas y punto central, y un arco exterior que se acorta con la distancia al caza) marca el punto de adelanto (donde estará el caza cuando lleguen las balas) y **parpadea con un pitido** cuando la ráfaga va a acertar (al fijar un misil, en cambio, no parpadea: cuadrado con rombo superpuesto, LOCK y pitido). Las miras se ven en color también con la cámara térmica (sin blanco, el mismo retículo en la línea de tiro); con los misiles, el **círculo del buscador** y un rombo **LOCK** sobre el caza fijado. Los cazas enemigos no se quedan girando en círculo: tras romper siguen recto, y si se cruzan dos veces o llevan un rato sin poder apuntarte se alejan trepando y vuelven a entrar. Las **alas** se abren despacio (despegue, aterrizaje, virajes lentos, en los que vira mejor) y se pliegan hacia atrás al ganar velocidad. Su control manual es el general (ver **Control manual**; en el mando, L es pulsar el stick izquierdo). En el panel, el **horizonte artificial** (también en el A-10) muestra el alabeo y el cabeceo. **Q / E** hacen un **tonel** a la izquierda o a la derecha: una vuelta completa sobre su eje que acaba nivelado y lo desplaza a un lado; mientras dura, las balas enemigas fallan más y, con **bengalas (X)** en el aire, los misiles se van tras ellas. El **A-10** también hace el tonel con Q / E, algo más despacio (1,5 s en vez de 1,1) y desplazándose menos.

## Misiones

Hay 8 misiones, dos por escenario: en una se **rescatan rehenes** y en la otra se **toma una base enemiga**. Todas son **combinadas**, con las mismas tres fases:

1. **F-14:** derriba los cazas Sukhoi que defienden el cielo.
2. **A-10:** limpia el terreno: lanzaderas SAM, radar, antiaéreos y blindados (en el Pacífico, además, las defensas de la playa mientras desembarcan las tropas).
3. **Apache:** apoya el avance de las **tropas y tanques propios** (aro verde) hasta la base enemiga, que toman, o hasta los rehenes, que saca el Black Hawk; y derriba los helicópteros.

La base enemiga y los complejos de los rehenes están en el norte, a más de un kilómetro de la base propia, y bien defendidos (antiaéreos, lanzadera SAM, tanques e infantería). En tierra, la columna propia forma al norte de la base, se acerca al frente en la fase del A-10 y avanza en la del Apache (si hay río, por el puente); en el Pacífico llega en lanchas desde el portaaviones. Si caen todas las tropas, sale otra columna.

- **Desierto:** Rescate en el desierto, Operación Escorpión.
- **Selva:** La aldea, Río Negro.
- **Tundra helada:** Aurora, Ojo polar.
- **Pacífico** (desde un portaaviones): Arrecife, Tormenta del Pacífico.

Además, desde el menú principal:

- **Entrenamiento**, en cualquiera de los cuatro escenarios: **aire-aire** con el F-14 (un caza tras otro, cada vez mejores), **ataque al suelo** con el A-10 (blindados, camiones, antiaéreos y lanzaderas SAM) y **apoyo** con el Apache (helicópteros, infantería y vehículos ligeros). Aparece un blanco y, al destruirlo, otro; se sale desde la pausa.
- **Vuelo libre**, en cualquiera de los cuatro escenarios y con cualquier aeronave: sin objetivos ni enemigos.

Cada misión tiene objetivos principales, que hay que cumplir para completarla, y secundarios.

- **Enemigos:** tanques, camiones, antiaéreos, infantería, cuarteles, refinerías y radares; lanzaderas **SAM**, cuyos misiles te persiguen hasta que los desvías con **bengalas (X)**; **helicópteros** que patrullan y, al verte, te rodean y disparan; y **convoyes** que recorren su ruta de ida y vuelta.
- **Fases:** cada fase recomienda una aeronave, sin obligar: puedes hacerlo todo con una sola o cambiar con **T** cuando quieras; al cumplir una fase, el juego sugiere el relevo. El Black Hawk solo despega al llegar a la fase 3. La ficha y el panel de objetivos (O) agrupan los objetivos por fases.
- **Rescate de rehenes:** ni el Apache ni el A-10 llevan pasajeros; los recoge un **UH-60 Black Hawk** aliado que controla el juego. Cuando eliminas a los enemigos armados que rodean un grupo de rehenes, el Black Hawk despega de su helipuerto en la base, aterriza junto a ellos, los sube a bordo y vuelve. Antiaéreos, lanzaderas SAM, helicópteros, tanques e infantería le disparan por el camino: escóltalo. Si la zona vuelve a tener enemigos, espera dando vueltas; si lo derriban, se pierden los rehenes a bordo y sale otro de la base al cabo de 40 segundos. En vuelo lo señala un rombo blanco en pantalla con su blindaje (o una flecha en el borde si queda fuera de la vista), que se vuelve rojo y parpadea cuando le disparan, junto al aviso «¡BLACK HAWK BAJO FUEGO!». También aparece en el minimapa como un rombo blanco y en el mapa (O) con su ruta.
- **Eventos dinámicos:** el enemigo reacciona durante la misión. Cada dos o tres minutos manda **refuerzos**: un camión sale del norte hacia una zona que has limpiado (de preferencia, la de unos rehenes que esperan al Black Hawk) y descarga allí una escuadra; intercéptalo antes de que llegue. Una vez por misión puede llegar un **contraataque**: dos tanques y un camión con infantería se plantan delante de la base y, mientras sigan ahí, no se puede rearmar ni despega el Black Hawk. Las unidades nuevas cuentan para los objetivos.
- **Calidad automática** (Opciones, activada por defecto): si en vuelo los fps se quedan por debajo de 50, baja la resolución y luego la densidad de vegetación y rocas; cuando vuelven a sobrar fps, lo recupera poco a poco. No cambia la calidad elegida, solo rebaja sobre ella.
- **Idioma** (Opciones › IDIOMA · LANGUAGE): español o inglés; por defecto, el del navegador. Se traducen los menús, las fichas, el mapa, los avisos y la voz de radio (con una voz en inglés). Los textos están en `js/i18n.js`: la clave es el texto en español.
- **Voz de radio:** los avisos importantes (zona despejada, Black Hawk derribado, refuerzos, ¡misil!…) se dicen en voz alta con la síntesis de voz del navegador, en español. Se desactiva en Opciones › VOZ DE RADIO.
- **Meteorología** (Opciones): despejado, variable (cada misión, según su despliegue) o tormenta: de arena en el desierto, tropical en la selva y ventisca en la nieve, con niebla que reduce la visibilidad. El viento desvía cohetes, bombas y submuniciones (las retículas ya lo tienen en cuenta; los Hellfire se corrigen solos) y hace derivar al Apache. Arriba a la izquierda se indica el tiempo y el viento.
- **De noche** (Opciones › HORA): el foco bajo el morro y las luces de navegación **delatan** la aeronave, así que salen apagadas y se encienden y apagan con **H**. A oscuras el enemigo te ve más tarde (sus alcances, ×0,7) y apunta peor; con las luces encendidas te ve desde más lejos (×1,15). De día no cambia nada.
- **Visión nocturna (N):** intensificador de luz: la escena se aclara (mucho más de noche) y se ve en verde fósforo, con grano y viñeta. Activarla apaga la cámara térmica y al revés.
- **Cámara térmica (V):** vista en blanco y negro donde los vehículos, los soldados, las aeronaves y los restos que arden destacan en blanco (o en negro, en el segundo modo). Sirve para encontrar blancos entre los árboles de la selva o de noche.
- **Daños por sistemas:** por debajo del 50 % de blindaje el motor pierde potencia (menos velocidad y ascenso); por debajo del 30 % la aeronave echa humo. Si el Apache se queda sin blindaje con algo de altura, el motor se para y entra en **autorrotación**: cae despacio y, si lo posas lento y en suelo llano, la tripulación se salva y no cuenta como derribo.
- **Reglas de enfrentamiento:** por los pueblos circulan coches civiles (puntos blancos en el minimapa, sin aro rojo) y los pueblos no son objetivo. Destruir un coche o hacer estallar munición dentro de un pueblo cuenta como daño civil: salta un aviso y pierdes la estrella de misión limpia. Los misiles guiados no fijan coches civiles.
- **Valoración:** al cumplir una misión recibes de 1 a 3 estrellas: ★ cumplida, ★ limpia (sin derribos, sin rehenes perdidos, sin daños civiles y con menos de 100 de daño recibido) y ★ completa (todos los objetivos secundarios).
- **Vuelo libre** (menú principal): modo de pruebas sin misión, en cualquier escenario y con cualquier aeronave. Aparece un grupo enemigo al azar (tanques, antiaéreo, SAM, helicóptero, camiones o infantería) a unos cientos de metros, marcado como objetivo preferente; al destruirlo aparece otro. Disparan según la dificultad, que también decide cuántas unidades trae cada grupo. Con el F-14 solo hay blancos aéreos: es el entrenamiento.
- **Combate aéreo:** los cazas enemigos (**Su-27**, **Su-30** biplaza con canards y **Su-35**, cada uno más ágil, resistente y con más misiles) patrullan hasta que despegas; entonces te persiguen apuntando por delante, disparan el cañón de cerca y misiles de lejos (bengalas, X), y rompen en viraje cerrado soltando bengalas si los tienes a la cola o les llega un misil. La dificultad decide su pericia: cuánto viran, cada cuánto disparan y cuánto aciertan sus bengalas. En las misiones llegan por **oleadas** (dos, según el escenario); en el **entrenamiento**, uno tras otro, cada vez mejores (Su-27, Su-30, Su-35). Mientras hay uno en combate, el aviso es «BANDIDO EN COMBATE».
- **Misiones coordinadas con fase aérea** (Cielo cerrado, Paso del norte): en la fase 1 el **F-14** derriba los cazas enemigos; después el A-10 y el Apache atacan en tierra. Los cazas atacan a cualquier aeronave que despegue, así que conviene empezar por el F-14 y cambiar con T. Los derribos y las oleadas se conservan al cambiar de aeronave.
- **Misiones:** el menú las lista todas, sin elegir antes la aeronave; en la ficha se despega con cualquiera de las que admita la misión y en la base se puede cambiar (T).
- **Progreso:** la lista de misiones muestra el mejor resultado de cada una (estrellas, tiempo y dificultad superada), con cualquier aeronave. Se guarda en el navegador.

- **Puntería** (las tres aeronaves): la misma simbología 2D roja de tamaño fijo en pantalla, con contorno negro, que también se ve con la cámara térmica. En el **Apache y el A-10** las miras marcan el **punto de impacto real** de cada arma, con la caída y el viento: un retículo para el cañón, un rombo para los cohetes y el racimo, y un círculo con cruz para la bomba, unidos a la aeronave por una línea fina. Si van a dar en un blanco enemigo **parpadean y suena un pitido**. Los guiados (Hellfire, Maverick) muestran sobre el blanco fijado un cuadrado con rombo y **LOCK**, sin parpadeo. Contra helicópteros o cazas, el cañón pasa al **punto de adelanto**, como en el F-14. Los blancos aéreos y el objetivo preferente van en un **cuadrado rojo** con su distancia, o un **triángulo rojo** en el borde si quedan fuera de la vista.
- **Tormenta del Pacífico** (misión mixta): una isla tropical en el océano y, al sur, la base es un **portaaviones** con dos escoltas. Los aviones despegan y aterrizan en la cubierta, a 9 m sobre el mar (si te quedas corto, chocas con el casco), y el Apache se posa en el helipuerto de popa; la defensa antiaérea va en los barcos y alcanza menos que la de una base en tierra. Fase 1: el **F-14** derriba los cazas. Fase 2: salen tres **lanchas de desembarco**, cada una con un tanque y una escuadra propios (aro verde); el **A-10** destruye las defensas de la playa mientras llegan. Fase 3: las tropas avanzan hacia el **puesto de mando** enemigo y lo toman cuando llegan sin enemigos armados cerca; el **Apache** las apoya y derriba los helicópteros. El enemigo dispara a las lanchas y a las tropas, y ellas responden (sus bajas no cuentan como tuyas). Si hunden una lancha sale otra; si caen todas las tropas, una nueva oleada. En el minimapa y en el mapa (O) las fuerzas propias van en verde.
- **Rearme de los aviones:** al aterrizar y detenerse en la pista, el A-10 y el F-14 se rearman y reparan; al terminar (o si no hacía falta) se colocan en la **cabecera de la pista**, en posición de despegue, con el aviso «LISTO PARA DESPEGAR». Con la base bajo ataque no se rearma ni se mueve.
- **Colisiones:** cualquier choque con un árbol, un edificio, un muro u otro obstáculo **destruye la aeronave**. El Apache puede posarse encima de un tejado, pero no sobre un árbol.
- **Control manual** (teclado): por defecto las tres aeronaves se **estabilizan solas** al soltar las teclas. Con la opción **Control manual** en Opciones, o mientras mantengas **Mayús** o tengas **Bloq Mayús** activo, lo que marcas se mantiene al soltar: en el **A-10 y el F-14**, el alabeo (A/D) y la subida o bajada (W/S); en el **Apache**, el avance (W/S), el giro (A/D) y la subida o bajada (R/F). Al entrar congela lo que llevas; se corrige pulsando hacia el otro lado, de seguido (pasa por el centro sin pararse), y **L** nivela o estabiliza suavemente. En pantallas táctiles no existe: los sticks vuelven solos al centro.
- **Defensa de la base:** dos lanzadores **SAM** (tres misiles cada uno, que recargan de uno en uno) y cuatro **antiaéreos** bitubo de 35 mm rodean la base y la pista y disparan a los cazas y helicópteros enemigos que se acercan; los cazas pueden engañar a sus misiles con bengalas. Además hacen de **escudo**: los cazas enemigos no entran en su paraguas (unos 850 m de la base) y aparecen siempre lejos de él, así que volver a la base te quita a los perseguidores de encima. Lo que derriban cuenta para el objetivo de cazas, pero no como derribo tuyo.
- **Campo de batalla:** el frente terrestre mide 2,4 × 2,4 km, con varios pueblos, ríos o lagos según el escenario, dentro de un espacio aéreo de 4 × 4 km para el combate aéreo. La base propia está al sur, a más de medio kilómetro del frente.
- **Despliegue aleatorio:** en cada partida los grupos enemigos aparecen en sitios distintos y repartidos por todo el frente.
- **Ficha de la misión:** en el menú, cada misión tiene una ficha con el mapa del despliegue que encontrarás al despegar. Cada grupo aparece con su icono, su nombre y sus unidades. En pleno juego, la tecla O muestra el mismo mapa con el estado real.
- **Objetivo preferente:** en la ficha del menú (antes de despegar) o en el mapa de la tecla O, un clic sobre un grupo enemigo lo marca en azul en sus aros del suelo, y el HUD lo encuadra en rojo (o un triángulo rojo en el borde si queda fuera de la vista). El minimapa traza una línea hacia él con el rumbo y la distancia, la brújula muestra una marca azul en ese rumbo y los misiles guiados (Hellfire o Maverick) lo fijan antes que a otros blancos. Otro clic lo quita, y se anula solo cuando el grupo queda destruido.

## Controles

| Tecla | Apache | A-10 y F-14 |
|---|---|---|
| W / S | Avanzar / frenar | Bajar / subir |
| R / F · AvPág / RePág | Subir / bajar | Acelerar / frenar |
| A / D | Girar | Virar (alabeo) |
| Q / E | Desplazamiento lateral | Tonel a la izquierda / a la derecha |
| L | Control manual: estabilizar | Control manual: nivelar |
| Mayús (mantenida) / Bloq Mayús | Control manual mientras dure | Control manual mientras dure |
| Teclado numérico | Mirar alrededor: 8 delante, 2 atrás, 4 / 6 a los lados, 7 / 9 en diagonal delante, 1 / 3 en diagonal detrás, 5 al suelo. Mientras se mantiene; en control manual la vista se queda hasta volver al frente con 8 | (igual) |
| Espacio | Disparar el arma seleccionada | Disparar el arma seleccionada |
| Tab · Mayús+Tab | Siguiente / anterior arma | Siguiente / anterior arma |
| X | Bengalas | Bengalas |
| V | Cámara térmica (FLIR): blanco caliente / negro caliente / normal | |
| 0 | Cañón | Cañón |
| 1 2 3 | Hydra · Hellfire · racimo | A-10: Hydra · Maverick · MK-82 · F-14: Sidewinder · Sparrow · Phoenix |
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
| Cruceta izquierda | Cámara térmica (FLIR) | |
| Back · Start | Objetivos · pausa | |
| Cruceta | Zoom de la cámara; en los menús, moverse | |

En los menús: cruceta o stick para moverse, A para aceptar y B para volver.

**Reasignar teclas:** en *Teclado* (menú principal o pausa), cada acción en su columna (Vuelo, Armas, Vista, Misión): elígela, pulsa la tecla nueva (Esc cancela) y queda guardada; si otra acción la usaba, se intercambian. *Restablecer teclas* vuelve a las de fábrica. Esc, las flechas, AvPág/RePág, + − y la rueda no se reasignan. En móvil esta página no aparece.

**Pantalla táctil:** aparecen controles en pantalla al tocarla. A la derecha, encima del minimapa, el **stick** y, encima, la **barra vertical**; a la izquierda, **FUEGO**. En el Apache el stick avanza (arriba) y gira, y la barra sube y baja (al soltarla mantiene la altura). En el A-10 y el F-14 el stick es la palanca de vuelo (los lados viran, arriba sube y abajo baja) y la barra es la velocidad (+ acelera, − frena; al soltarla la mantiene). El arma se elige tocando su ficha en el panel inferior. Las **bengalas se lanzan solas** cuando se acerca un misil (también se pueden lanzar tocando su ficha). Se ve con un ángulo más abierto que en el ordenador.

**Ventana del mapa:** tocando (o pulsando) el minimapa se abre el mapa de la misión a pantalla completa, con el juego en pausa: los objetivos y su progreso, y los botones de cambiar de aeronave (T), cámara, zoom, cámara térmica y pausa. Tocar un complejo lo marca como objetivo preferente; SEGUIR (o Esc) vuelve al vuelo.

## Opciones

- **Modo CRT:** niveles del 0 al 5.
- **Hora:** amanecer, día, atardecer o noche.
- **Control manual:** sí / no (por defecto). Con sí, las tres aeronaves conservan al soltar las teclas lo que marcas y L las nivela o estabiliza (ver **Control manual**).
- **Calidad gráfica:** baja (por defecto: sin antialiasing, sombras de 1024 y árboles sin sombra, para que los mandos respondan al momento), media o alta.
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
  `boot` (comprobaciones, manifiesto y service worker, con el índice general en la cabecera), `core` (ajustes, render y escena), `i18n` (idiomas), `missions`, `terrain`, `aircraft`, `input` (teclado, mando y táctil), `flight`, `fx` (audio y partículas), `targets`, `enemies` (IA, misiles SAM y bengalas), `fighters` (cazas Su-27/30/35, oleadas y entrenamiento), `secondary`, `blackhawk` (el UH-60 aliado del rescate), `events` (refuerzos y contraataque), `freeflight` (vuelo libre), `weapons`, `camera`, `hud`, `daylight`, `menus`, `objectives`, `mapwin` (ventana del mapa) y `loop` (bucle principal).
  Lo que un fichero ejecuta al cargar solo puede usar lo definido en los anteriores.
- `tools/sw-version.mjs` y `.githooks/pre-commit`: ponen al día la versión de caché y la lista de ficheros de `sw.js` en cada commit.

Puedes abrir directamente una misión con la URL, por ejemplo `index.html#m=escorpion&a=a10` o `index.html#m=patrulla&a=f14`. Añade `&s=<número>` para repetir siempre el mismo despliegue.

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

## Integración continua

`.github/workflows/ci.yml` pasa en cada push y pull request el formato (Prettier), ESLint, la comprobación de que `sw.js` está al día y una prueba de humo (`npm run smoke`, `tools/smoke.mjs`): carga cada misión con cada aeronave en un Chromium sin ventana y falla si hay errores de JavaScript o el juego no arranca. Solo si todo pasa, un push a `main` se publica en GitHub Pages (en *Settings › Pages › Source* tiene que estar «GitHub Actions»).

En local, con el Chromium del sistema: `CHROME_PATH=/usr/bin/chromium npm run smoke`.
