# Cómo jugar

Una guía de cómo funciona el juego, de la primera misión a la destrucción de la base enemiga. Todas las teclas se pueden cambiar en **Menú › TECLADO**; aquí van las de fábrica. Cómo funcionan las misiones y cómo se comporta cada unidad, amiga o enemiga: [MISIONES.md](MISIONES.md). La referencia completa del comportamiento está en [spec.md](../spec.md).

## Índice

1. [Empezar](#empezar)
2. [El objetivo: destruir la base enemiga](#el-objetivo-destruir-la-base-enemiga)
3. [Pilotar](#pilotar)
4. [Armas y puntería](#armas-y-punteria)
5. [Cámaras y visión](#camaras-y-vision)
6. [Tu mapa (O)](#tu-mapa-o)
7. [El modo Mando (Y)](#el-modo-mando-y)
8. [La base, el rearme y el relevo de aeronave](#la-base-el-rearme-y-el-relevo-de-aeronave)
9. [Puentes, ciudades y objetivos opcionales](#puentes-ciudades-y-objetivos-opcionales)
10. [Entrenamiento, noche y opciones](#entrenamiento-noche-y-opciones)
11. [En el móvil (pantalla táctil)](#en-el-movil-pantalla-tactil)
12. [Teclado del vehículo](#teclado-del-vehiculo)

## Empezar

Todo el menú va con el teclado: **↑ ↓** eligen, **← →** ajustan, **Intro** acepta y **Esc** vuelve. También con el ratón, el mando o la pantalla táctil.

![Menú principal](capturas/01-menu-principal.jpg)

**MISIONES** pide dos cosas: el escenario (desierto, selva, Pacífico o Ártico) y el vehículo. La misión se sortea al empezar y no se repite: el tipo, el mapa (dónde está la base, las curvas de la carretera y las carreteras entre los pueblos, la torre y los depósitos, lomas y montículos, río, lagos, costa, pueblos, bosques; la mitad de las veces, reflejado de este a oeste) y las defensas enemigas.

![Misiones: escenario](capturas/02-misiones-escenario.jpg)

Hay cinco vehículos:

- tres aeronaves: el **AH-64 Apache**, el **A-10** y el **F-14**, que despegan desde la base;
- dos blindados: el **M1A1 Abrams** y el **M2 Bradley**, que salen en marcha del parque de blindados.

Antes de despegar, la ficha de la misión enseña el mapa.

**El mundo no tiene límites:** puedes volar o conducir en cualquier dirección y el terreno se va generando. Hay ciudades por todas partes, unidas por carretera: varias rutas llevan a cada sitio. La misión ocurre entre las dos bases, que están a unos **4 km**, nunca una frente a otra: cada una, junto a su propia ciudad.

![Misiones: vehículo](capturas/03-misiones-vehiculo.jpg)

Otras opciones del menú:

- **ENTRENAMIENTO:** blancos sin fin para cada vehículo.
- **VUELO LIBRE:** sin enemigos.
- **OPCIONES:** dificultad, hora del día, idioma, calidad (de fábrica, BAJA y resolución 50 %), sonido, controles…
- **AYUDA:** la ayuda del juego, por apartados. En cada apartado, **🔊 ESCUCHAR** lo lee en voz alta (otra vez, PARAR).
- **TECLADO:** cambia cualquier tecla.

## El objetivo: destruir la base enemiga

En todas las misiones **ganas al destruir la base enemiga**: sus defensas (tanques, antiaéreos, soldados, SAM) y su cuartel.

Es **igual que la tuya**, con bandera roja: recinto amurallado, helipuerto, pista y parque de blindados, a unos 4 km al norte y a un lado, junto a su ciudad (en el Pacífico, en el norte de la isla); la puerta puede mirar a cualquier rumbo menos al sur. Y está en uso: de ella despegan los cazas y los helicópteros y salen las columnas de refuerzo. En blindado son unos 4 o 5 minutos de marcha por la carretera.

Cada tipo de misión añade además su objetivo propio, que es secundario y suma a la nota:

| Tipo | Objetivo propio |
| --- | --- |
| **ASALTO** | Tus tropas (aro verde) avanzan hacia la base enemiga; cúbrelas. |
| **RESCATE** | Limpia la zona de rehenes para que el Black Hawk los saque, y escóltalo. |
| **ATAQUE** | Destruye una refinería, un puesto de mando o un convoy. |
| **SUPERIORIDAD AÉREA** | Derriba tres oleadas de cazas y sus helicópteros. |

![Asalto: en vuelo](capturas/44-asalto-en-vuelo.jpg)

Arriba, el HUD lleva una brújula con la base (⌂) y el punto de referencia (◎). A la derecha van los objetivos con su cuenta; **J** los enciende y los apaga. Sobre cada enemigo salen su nombre, su distancia y su alcance; en rojo con ⚠ si estás dentro de su alcance.

**Tu objetivo:** pilotando, **Tab** (Mayús + Tab, hacia atrás) elige el **objetivo designado**, un enemigo cada vez, del más cercano a ti al más lejano (también **N** o **Tab** en el mapa). En pantalla lo rodean cuatro esquinas magenta con «◆ OBJETIVO», lo que es y la distancia. Si no está a la vista, una flecha magenta en el borde te dice hacia dónde girar y cuántos grados faltan. También sale en la brújula y en el minimapa. El pod y los misiles guiados lo prefieren; al destruirlo, se quita. **Si está tapado** (tras una loma, un edificio o el bosque), el rombo se atenúa y pone «TAPADO»: igual que él no te ve, tú no tienes tiro, y ni la cámara del blanco ni la puntería automática van a él; las etiquetas de los enemigos tapados también salen atenuadas. **El ordenador de tiro apunta solo a él** (o, sin él, al que sigue la cámara del blanco), en el Apache y en el A-10: los cohetes, con él casi delante del morro (7°) y a menos de 800 m; el cañón del Apache, aunque esté a un lado (el del A-10 va fijo en el morro). La retícula se pone sobre él y la caída del cohete va compensada. No son guiados: se apuntan al disparar, y si el blanco se mueve o giras, fallan. Sin blanco, los dos soportes convergen en el rombo, así que cada pareja de cohetes cae junta.

**Alcances**, en proporción: cañón ~300 m, cohetes 800 m, Hellfire y Maverick 1000 m (1500 m con la mira del TADS). La bomba cae donde marca su círculo: más lejos cuanto más alto y más rápido vas.

## Pilotar

**Por defecto, las aeronaves se estabilizan solas al soltar las teclas.** Con Mayús pulsada, Bloq Mayús o «Control manual» en Opciones, lo que marcas se queda; **L** nivela.

| | Apache | A-10 y F-14 | M1A1 y M2 |
| --- | --- | --- | --- |
| **W / S** | avanzar / frenar | bajar / subir el morro | avanzar / frenar y atrás |
| **A / D** | girar | alabear | girar el casco |
| **R / F** | subir / bajar | más / menos gas (R a fondo: postquemador) | R sube el cañón · **F fija la torreta al casco** (otra vez, la libera) |
| **Q / E** | desplazarse de lado | tonel a un lado | girar la torreta |
| **G** | — | tren de aterrizaje | láser: fija la mira en el blanco elegido y lo sigue |

![AH-64 Apache](capturas/09-ah-64-apache.jpg)

Lo que conviene saber de cada uno (la ficha completa, con cómo se maneja, sus cifras y su armamento: [Apache](apache.md), [A-10](a10.md), [F-14](tomcat.md), [M1A1 Abrams](abrams.md) y [M2 Bradley](bradley.md)):

- **Apache:** se queda quieto en el aire, apunta con calma y se esconde tras árboles y edificios. Es el mejor contra helicópteros, infantería y camiones. Techo: 120 m.
- **A-10:** blindado (le hacen un 40 % menos de daño) y demoledor contra tanques, SAM, antiaéreos y edificios. Pasa deprisa: no puede quedarse sobre el blanco. Despega y aterriza en la pista con el tren bajado (**G**).
- **F-14:** solo combate aéreo. Sus misiles no sirven contra tierra.

![A-10 Thunderbolt II](capturas/11-a-10-thunderbolt-ii.jpg)

En los aviones, **R** y **F** mueven la palanca de gases y la velocidad va aparte. Subir cuesta velocidad, picar la da, y los virajes cerrados frenan. Hay combustible para unos 6 a 9 minutos a toda potencia; con menos del 25 % suena un aviso.

**Blindados:** las flechas también apuntan la torreta (**← →**) y la mira (**↑ ↓**). No cruzan el río salvo por los puentes, ni el mar. Las rocas los cubren; un bosque los oculta.

![M1A1 Abrams](capturas/15-m1a1-abrams.jpg)

**Cualquier choque con un árbol, un edificio o un obstáculo destruye la aeronave.**

## Armas y puntería

- **Espacio** dispara.
- **º** pasa al arma siguiente; **1** es el cañón y **2–4**, las armas del soporte. **0** deja sin arma: no dispara (útil para no gastar munición sin querer).
- **X** suelta bengalas; en los blindados, humo.

Las miras rojas del HUD marcan dónde impacta cada arma: el retículo del cañón, el rombo de los cohetes y el círculo de la bomba. Si van a dar en un blanco, parpadean y suena un pitido. El Hellfire y el Maverick fijan solos el blanco que tienes delante: verás un cuadrado con LOCK.

![A-10: GAU-8](capturas/26-a-10-thunderbolt-ii-gau-8.jpg)

**B** abre la mira del tirador:

- **Apache:** la mira TADS, con aumento ×3, ×6 o ×12 (**Z** más, **Mayús + Z** menos). Las flechas apuntan mientras W A S D siguen pilotando.
- **Blindados:** la mira del tirador, con aumento ×3, ×6 o ×12 (**Z** más, **Mayús + Z** menos). El láser (**G**) fija la mira en el blanco elegido (o en el que tengas en la mira) y lo sigue: la torreta gira sola y el cañón se eleva solo. **G** otra vez, o mover la mira, lo suelta.

![Apache: mira del tirador (TADS)](capturas/42-apache-mira-del-tirador-tads.jpg)

**Las amenazas.** El detector de la izquierda señala de dónde vienen: S SAM, A antiaéreo, F caza, H helicóptero, M misil.

Antes de lanzarte un misil, el SAM y el caza te siguen con el radar: oyes un doble pitido y ves un arco ámbar con TRK. Al fijarte, el pitido se vuelve un gorjeo continuo y el arco se pone rojo con LOCK. Entonces, rompe:

- **contra un caza:** un viraje fuerte o un tonel;
- **contra un SAM:** vuela bajo o ponte tras un obstáculo.

Contra un misil ya lanzado, las bengalas (**X**). Por debajo de 5 m del suelo, el radar no te ve. Destruir el radar enemigo deja ciegos a sus antiaéreos y SAM.

## Cámaras y visión

**C** cambia de cámara (Mayús + C, la anterior): cenital con el norte arriba, cenital orientada al rumbo, persecución y cabina. **Z** acerca y Mayús + Z aleja (también la rueda). En persecución y cabina, el teclado numérico mira alrededor.

![Cámara de persecución](capturas/21-camara-de-persecucion.jpg)

De noche los vehículos van sin luces y el enemigo te ve más tarde. **N** pone la visión nocturna y **V**, la cámara térmica.

![Cámara térmica (FLIR)](capturas/57-camara-termica-flir.jpg)

## Tu mapa (O)

**O** abre el campo de batalla en 3D visto desde arriba. **W A S D** lo recorren, la rueda acerca y **Q** y **E** lo giran. Abarca los **4 × 4 km** que te rodean y se mueve contigo, igual que el minimapa: lo que quede más lejos saldrá cuando te acerques.

El relieve se lee como en un mapa cartográfico: **curvas de nivel** cada 2,5 m de altura, con una más gruesa cada 10 m, en anillos alrededor de cada loma (más juntos cuanto más empinada). Salen aquí, en la vista de mando y en el minimapa.

- **Con el ratón encima de un enemigo** ves qué es y su alcance; también salen los alcances de los que te pueden dar.
- **M** pone un punto de referencia en el centro, que te guía hasta que llegas; las flechas lo mueven.
- **Con un objetivo designado** (N o Tab), una **recta magenta** va de tu aeronave a él con la distancia y el rumbo al que girar, y alrededor de ti un **círculo con el alcance del arma que llevas elegida** (su nombre y los metros): verde si el objetivo está dentro («EN ALCANCE»); ámbar si no, y la recta dice cuánto te falta («ACÉRCATE 320 m»). Con la bomba, el círculo es a cuánto caería ahora (cambia con tu altura y tu velocidad), y la recta dice «ACÉRCATE» o «ALÉJATE» hasta que el objetivo queda en él.
- **N** o **Tab** recorren los enemigos a la vista uno a uno, del más cercano al más lejano (Mayús, hacia atrás): llevan la vista a cada uno y lo señala con su alcance. Para marcarlo, **M** pone ahí el punto de referencia. El que eliges queda como tu **objetivo designado**.
- **O** o **Esc** vuelven.

Es solo tuyo: tus otras unidades siguen con sus órdenes.

![Asalto: tu mapa](capturas/45-asalto-tu-mapa.jpg)

## El modo Mando (Y)

En todas las misiones tienes una fuerza a tu mando: **3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14**. Una de esas unidades es la tuya. Las demás esperan en la base hasta que les das una orden.

**Y** abre la vista de mando: el campo de batalla en vivo, desde arriba, como en un juego de estrategia. A un lado (en Opciones, derecha o izquierda) va **una sola barra, sin pestañas**, con lo imprescindible para ir rápido. **Arriba, lo fijo y siempre a la vista; abajo, lo que cambia**, para que nada salte de sitio:

1. **El título:** el tiempo («MANDO · 4:12»), y PAUSA cuando lo está. El menú de pausa se abre con X (sin botón). CONTROL (Y), en amarillo, va junto a ATACAR y LIBRE.
2. **Tu fuerza:** una línea por tipo con su número (1–5) y una ficha por unidad, con su estado, su barra de blindaje, las letras de sus grupos y un ! si va mal de blindaje, munición o combustible.
3. **Las órdenes**, con su tecla; se iluminan con la que llevan las elegidas. Debajo, siempre en su sitio, **ACTITUD** (J) y **OBJETIVOS** (O y un número): TODO y cada tipo de blanco, con su número al lado. Cada J pasa a la siguiente actitud.
4. **ENEMIGOS:** la lista de los complejos enemigos a la vista, del más cercano a tu base al más lejano. Cada enemigo, en una línea: lo que tiene («◆ TANQUE ×3, ANTIAÉREO»; los sitios fijos, con su nombre delante: «BASE ENEMIGA: …»), en el color de su amenaza (rojo, alta; amarillo, media), ▲ si tiene SAM o antiaéreos y quién va ya («← 2 M2»). Si no cabe todo, los más lejanos se resumen en «+3 MÁS». Si el enemigo manda unidades de un grupo a otra zona, salen en su propia línea hasta que se unen a otro grupo. En el mapa, cada enemigo lleva el icono de su tipo (tanque, SAM, camión, soldado…), en rojo.
5. **Lo que cambia, abajo:** lo elegido o, con un enemigo elegido, **quién va** a por él (o la posición elegida); el aviso pendiente; y, al pie, **el mensaje** con las teclas que sirven ahora.

Los alcances enemigos se dibujan siempre en el campo.

![Vista de mando](capturas/52-vista-de-mando.jpg)

### Todo con el teclado

**El modo Mando se maneja entero con el teclado.** Cada botón de la consola lleva su tecla, y este es el teclado completo; la misma figura está en el juego, en **AYUDA (H) › TECLADO**:

![Teclado del modo Mando](teclado-mando.svg)

Los colores agrupan las teclas por función: **vista** (azul), **elegir** (verde), **órdenes** (amarillo), **enemigo y objetivo** (rojo) y **consola** (violeta). En naranja, arriba de la tecla, va lo que hace con **Mayús**. En inglés: [keyboard-command.svg](keyboard-command.svg).

**El mensaje**, al pie de la barra, dice en cada momento qué teclas sirven (en la ayuda del juego, en la pestaña LA CONSOLA):

| Cuándo | Qué dice |
| --- | --- |
| Sin nada elegido (en el recuadro de lo elegido) | `NADA ELEGIDO · 1–5: POR TIPO · U: UNA A UNA · 0: TODAS · G + 1–9: UN GRUPO · N: ENEMIGO · H: AYUDA` |
| Con unidades elegidas | `T ATACAR · I IR · Z ZONA · L LIBRE · B BASE · N ENEMIGO · G + 1–9 GRUPO · ESC VACIAR` |
| Tras T (ATACAR) | `ATACAR: W A S D LLEVAN LA CRUZ AL ENEMIGO · INTRO: ATACARLO · ESC: CANCELAR` |
| Tras I (IR) | `IR: W A S D LLEVAN LA CRUZ ADONDE IR · INTRO: IR AHÍ · ESC: CANCELAR` |
| Tras Z (ZONA) | `ZONA: W A S D LLEVAN LA CRUZ AL CENTRO · INTRO: DEFENDERLA (LUEGO , . SU RADIO) · ESC: CANCELAR` |
| Con un enemigo elegido (N, o un clic en él) | `1–5, 0, G + 1–9: QUIÉN VA · T O INTRO: ATACAR · N: SIGUIENTE · ESC: CANCELAR` |
| Tras G, con unidades elegidas | `G + 1–9: GUARDAR LO ELEGIDO EN ESE GRUPO` |
| Tras G, sin nada elegido | `G + 1–9: ELEGIR ESE GRUPO` |

### 1. Elegir unidades: 1–5, U, 0, G + 1–9 y Esc

Cada tipo tiene su número:

| 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- |
| F-14 | A-10 | Apache | M1A1 | M2 |

**Cada pulsación de ese número cambia cuáles de ese tipo van elegidas, sin tocar las de los demás tipos.** Va recorriendo todas, una a una, de dos en dos y ninguna:

> 4 → M1A1: TODAS · 4 → M1A1·1 · 4 → M1A1·2 · 4 → M1A1·3 · 4 → M1A1·1, M1A1·2 · … · 4 → NINGUNA

**Mayús + número** recorre lo mismo hacia atrás: de TODAS pasa a NINGUNA de una vez. La consola dice siempre cómo ha quedado («M2: M2·1, M2·3»).

**Esc** va por pasos:

1. olvida la orden a medias o el objetivo elegido;
2. luego vacía lo elegido;
3. la siguiente pulsación cierra la vista.

Ejemplos, desde nada elegido (si tienes algo elegido, Esc lo vacía; con nada elegido, Esc cierra la vista):

- **Un M1A1 y un M2:** 4 4 4 (M1A1·2) y 5 5 (M2·1).
- **Todos los blindados:** 4 y 5.
- **Los dos A-10 y un Apache:** 2 y 3 3.

**U** recorre tus unidades una a una: deja elegida solo la siguiente y lleva la vista a ella (Mayús + U, hacia atrás).

**0** elige todas tus unidades; otra vez, ninguna.

**Los grupos: G y un número (1–9).**

- **Con unidades elegidas, G 1** las guarda como grupo 1 (lo que tuviera antes, fuera).
- **Sin nada elegido, G 1** elige el grupo 1.
- **G 1 otra vez** (con el grupo 1 elegido) centra la vista en él.
- Para pasar de un grupo a otro: **Esc G 2**.
- Si tras G no pulsas un número en 1,5 s, se olvida.
- Una unidad puede estar en varios grupos. Sus números salen en la esquina de su ficha.

Con el ratón: un clic en una ficha o en una marca (con Mayús, se añade) o arrastrar un recuadro.

### 2. Dar órdenes: la tecla, la cruz e Intro

Solo hay **cinco órdenes**: ATACAR, IR, ZONA, LIBRE y BASE. Dos se dan al momento: **L** LIBRE (buscan blancos por su cuenta por todo el frente) y **B** BASE (vuelven y quedan en reserva).

Las otras tres necesitan un sitio y usan **la cruz del centro de la vista**: **T** ATACAR, **I** IR (van y se quedan allí) y **Z** ZONA (defienden la zona).

1. Pulsa la tecla de la orden.
2. Lleva la cruz al sitio con **W A S D** (mueven la vista).
3. **Intro** da la orden: ATACAR, al enemigo más cercano a la cruz; IR y ZONA, en ese punto.

**Esc** la cancela.

**T con tipos marcados en OBJETIVOS (O) no usa la cruz**: sin enemigo elegido, cada unidad ataca al momento el grupo a la vista más cercano que tenga algo de esos tipos. Por ejemplo, **O 7** y **T**: a por los camiones más cercanos (y lo que los acompañe). Si no hay ninguno a la vista, la consola lo avisa y sale la cruz. Para atacar a otro, elígelo antes con **N** o con un clic.

**Dada la orden, no queda nada elegido**: elige las siguientes unidades directamente, sin Esc (con nada elegido, Esc cierra la vista). Con **Mayús** (encadenar órdenes), lo elegido se queda.

- Con ZONA, **,** y **.** achican o agrandan después su radio, aunque ya no haya nada elegido.
- Antes de dar la orden, **O y un número** eligen qué atacan, tipo a tipo: **1** cazas, **2** helicópteros, **3** SAM, **4** radar, **5** antiaéreos, **6** tanques, **7** camiones y **8** infantería. Cada número activa o quita ese tipo, y se pueden juntar varios: **O 6 O 7** manda a por tanques y camiones. **O 0** vuelve a TODO. Es una preferencia de cada unidad, no una orden: la siguen con LIBRE (por todo el frente) y con ZONA (en ella), y no las hace salir de la base.
- **J** cambia la actitud (con ATACAR no cuenta: atacan siempre):
  - **AGRESIVA:** salen a buscar blancos según su orden; con tipos elegidos en OBJETIVOS, solo esos.
  - **DEFENSIVA:** no los buscan; solo se defienden de lo que tienen cerca.
  - **NO DISPARAR:** no atacan nada, para no delatarse.

  Qué ataca cada una con cada orden, en [Cómo funcionan las misiones](MISIONES.md#73-actitud-j-y-objetivos-o).
- Los grupos, la actitud y los objetivos de cada unidad **se guardan en el navegador**: siguen al recargar, en las próximas misiones y al cerrar el navegador.

Los botones de las órdenes se iluminan con la que ya llevan las elegidas.

### 3. A por un enemigo: N, 1–5 e Intro

1. **N** baja por la lista ENEMIGOS (Mayús + N, sube), lleva allí la vista y lo elige como objetivo.
2. **Quién va:** las unidades elegidas, antes o después de elegir el objetivo (1–5, 0, G + 1–9). La consola dice cuáles van: las que pueden atacarlo.
3. **T** o **Intro** les dan ATACAR ese complejo, al momento. Al acabar, esperan allí.

Para ir a por varios enemigos juntos, usa **ZONA** en medio de ellos y ajusta el radio con **,** y **.**.

Ejemplo, desde nada elegido: el M1A1·1 y todos los M2 contra el segundo enemigo de la lista: 4 4, 5, N N e Intro.

### 4. Seguir la batalla

- **Espacio** pausa y puedes seguir mandando.
- **F** centra la vista en lo elegido.

Una línea discontinua une cada unidad con lo que hace: roja, hasta su blanco; azul, hasta su sitio.

**Avisos.** Cuando una unidad se queda con poco blindaje o combustible, la consola avisa con un pitido («A-10·2: COMBUSTIBLE BAJO · ⌫ A LA BASE»). **⌫** la manda a la base sin tocar lo elegido.

Las unidades sin munición o sin combustible vuelven solas a rearmarse y luego siguen con su orden. Las destruidas están de nuevo en la base al cabo de 60 s.

### 5. Volver o tomar el mando

- **Y**, con una unidad elegida, te pone a sus mandos; la que dejas sigue con su orden.
- **Y** sin nada elegido (o **Esc**) te devuelve a la unidad con la que empezaste la misión.
- **H** abre la ayuda del Mando, con ejemplos (**L** o 🔊 ESCUCHAR la lee en voz alta), y **X** el menú.

## La base, el rearme y el relevo de aeronave

La base está al sur, amurallada. La defienden dos SAM y cuatro antiaéreos, y los cazas enemigos no se atreven a entrar en su paraguas: es tu refugio.

Para rearmar, reparar y repostar:

- **Apache:** pósalo en el helipuerto.
- **A-10:** aterriza en la pista con el tren bajado y detente.
- **Blindados:** párate en el recuadro amarillo del parque.

En el Pacífico, la base es un portaaviones.

**T**, o el menú de pausa (**Esc**), cambia de aeronave o de blindado en cualquier momento. La que dejas vuelve sola a la base.

![Cambiar de aeronave](capturas/59-cambiar-de-aeronave.jpg)

### Las avanzadas

A mitad de camino entre las dos bases hay hasta dos **avanzadas**: un helipuerto junto a un pueblo, con un banderín en los mapas. Limpia de enemigos los alrededores y quédate **8 segundos** a su lado, en Apache o en blindado (tus tropas también valen): la bandera se pone azul y podrás **rearmar, reparar y repostar** en ella, a la mitad de velocidad que en la base. Los aviones necesitan pista y no pueden usarlas. El enemigo mandará refuerzos a recuperarla.

## Puentes, ciudades y objetivos opcionales

- **Puentes:** las columnas enemigas van por carretera. Destruye un puente con dos bombas o tres misiles y darán un rodeo; a los 4 minutos lo reparan. Cuidado: tampoco lo cruzan tus blindados.
- **Ciudades:** los edificios se derrumban con cohetes, misiles y bombas, pero es daño civil y pierdes la estrella de misión limpia.
- **Objetivos opcionales:** lejos de la misión, junto a algunas ciudades, hay convoyes, puestos antiaéreos y depósitos. Destruir uno entero te trae blindaje, combustible y munición, y retrasa los refuerzos enemigos.

## Entrenamiento, noche y opciones

**ENTRENAMIENTO** tiene blancos sin fin para cada vehículo. **I** abre sus opciones, que se aplican al momento: el tipo de blanco, cuántos grupos, la actitud enemiga, munición o blindaje infinitos…

![Entrenamiento: apoyo con el Apache](capturas/53-entrenamiento-apoyo-con-el-apache.jpg)

**De noche**, el enemigo te ve más tarde y apunta peor, pero tú también ves menos. Usa la visión nocturna (**N**) o la térmica (**V**).

![Visión nocturna](capturas/56-vision-nocturna.jpg)

**La dificultad** cambia el daño, la puntería y el alcance enemigos, y cuántos refuerzos llegan. En difícil tienes 3 vidas.

![Opciones](capturas/06-opciones.jpg)

## En el móvil (pantalla táctil)

En el móvil y en la tableta el juego es **más sencillo**: pocos botones, tú pilotas y tu fuerza va sola. Los mandos táctiles salen solos. En horizontal se juega mejor.

**Los menús** se usan tocando cada opción.

### Los mandos

| Mando | Apache | A-10 y F-14 | M1A1 y M2 |
| --- | --- | --- | --- |
| **Stick** (a la derecha) | arriba avanza, los lados giran | es la palanca: los lados viran, arriba sube y abajo baja | arriba avanza, abajo marcha atrás, los lados giran el casco |
| **Barra vertical** (encima del stick) | la altura; al soltarla, la mantiene | la velocidad (+ y −); al soltarla, la mantiene | sube o baja la mira |

Y solo tres botones más:

- **FUEGO** (abajo a la izquierda) dispara el arma elegida, rotulada debajo con su munición.
- **ARMA** (a su derecha) pasa a la siguiente arma.
- **☰** (arriba a la izquierda) pausa y abre el menú: OBJETIVOS (tu mapa), CAMBIAR DE AERONAVE, OPCIONES, AYUDA…

Abajo, en lugar del panel de instrumentos, va una **línea de datos**: velocidad, altura, combustible (con su autonomía) e integridad. Se pone en ámbar o en rojo parpadeando cuando algo va mal. **Tócala** para ver tu mapa: un dedo desplaza la vista, pellizcar acerca, girar dos dedos la gira, **◎** pone el punto de referencia y **✕** vuelve.

### Lo que se hace solo

- **El tren de aterrizaje** baja y sube solo.
- **Las bengalas**, o el humo en los blindados, salen solas cuando se acerca un misil.
- **De noche**, la visión nocturna va puesta.
- **En los blindados**, la torreta y la mira siguen solas al blanco de la cámara, y la distancia se mide sola.
- **Tu fuerza va sola.** En el móvil no hay vista de mando:
  - todas salen a lo suyo por todo el frente: el F-14, a por cazas y helicópteros; el A-10, a por SAM y radares; el Apache, a por blindados; los M1A1 y los M2, a por infantería y blindados.

  Tú pilotas y los apoyas: despeja el camino a los blindados y la base enemiga caerá.

La cámara, el zoom, la cámara térmica y la vista del tirador no están en el móvil.

## Teclado del vehículo

Las teclas de fábrica cuando pilotas. Todas se cambian en **Menú › TECLADO**.

![Teclado](capturas/08-teclado.jpg)

| Tecla | Qué hace |
| --- | --- |
| W S A D | Avanzar, frenar y girar (en los aviones, morro y alabeo) |
| R F | Subir y bajar (en los aviones, gases; en los blindados, el cañón) |
| Q E | De lado (en los aviones, tonel; en los blindados, la torreta) |
| L | Nivelar (blindados: torreta al frente) |
| Espacio | Disparar |
| º | Arma siguiente (Mayús: anterior) |
| 0 | Sin arma (no dispara) |
| 1 · 2 · 3 · 4 | Cañón y armas del soporte |
| X | Bengalas (blindados: humo) |
| C | Cámara (Mayús: la anterior) |
| Z | Zoom (Mayús: alejar) |
| B | Mira del tirador (Apache y blindados) |
| V · N | Cámara térmica · visión nocturna |
| Tab | Objetivo designado: el siguiente enemigo, del más cercano al más lejano (Mayús + Tab, el anterior) |
| G | Tren de aterrizaje (blindados: láser, sigue al blanco) |
| J | HUD de objetivos (Mayús: etiquetas de enemigos) |
| M | Zoom del minimapa |
| O | Tu mapa |
| Y | Modo Mando |
| T | Cambiar de aeronave o de blindado |
| I | Opciones del entrenamiento |
| Esc | Pausa |

---

Las capturas se generan con `npm run capturas` (tools/capturas.mjs), en dificultad normal y a 1280 × 720. Los dos teclados del Mando, con `npm run teclado` (tools/teclado.mjs), a partir de `js/cmdkeys.js`, los mismos datos que dibuja la ayuda del juego.
