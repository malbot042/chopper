# F-14 Tomcat

Caza de superioridad aérea: rápido, ágil y alto. Su trabajo es **derribar cazas y helicópteros**. Sus misiles no sirven contra tierra; el cañón sí dispara a todo.

Las cifras salen del código y de [spec.md](../spec.md) (§4.4, §5.2 y §6.1). Las velocidades están en m/s del juego; el panel las muestra en km/h a escala (95 m/s ≈ 1370 km/h).

## Cómo se maneja

Siempre avanza: el alabeo manda el viraje, la palanca de gases la velocidad y, a diferencia del A-10, **cabecea de verdad**: pica hasta la vertical y hace loops. Despega y aterriza en la pista (o en la cubierta del portaaviones).

| Movimiento | Teclado | Mando |
|---|---|---|
| Bajar / subir el morro | W / S (como una palanca: S tira) | stick izquierdo ↕ |
| Alabear y virar | A / D | stick izquierdo ↔ |
| Más / menos gas | R / F (R a fondo: postquemador) | stick derecho ↕ |
| Tonel a un lado | Q / E | |
| Tren de aterrizaje | G | pulsar el stick derecho |
| Nivelar | L | pulsar el stick izquierdo |

Por defecto, al soltar las teclas el avión se nivela solo. Con **Mayús**, **Bloq Mayús** o «Control manual», el alabeo y el ángulo de subida o de picado se quedan donde los dejas; **L** nivela.

### Cifras

| | |
|---|---|
| Velocidad | de 36 m/s (mínima en vuelo) a 95 m/s; ×1,3 con el postquemador (123,5 m/s) |
| Aceleración | 30 m/s² |
| Viraje | hasta 1,0 rad/s (×0,9, y hasta ×1,15 con las alas abiertas), con un alabeo máximo de unos 65° |
| Alabeo | suave: entra poco a poco y como mucho a 1,6 rad/s |
| Cabeceo | hasta 1,15 rad/s, sin límite (menos despacio); entra y sale suave, como el alabeo |
| Altura | de 3 m sobre el suelo a 520 m |
| Despegue / aterrizaje | rota a 38 m/s; aterriza a menos de 52 m/s |
| Combustible | 6 min a toda potencia |
| Blindaje | 100 |
| Bengalas | 30 |

### Picados y loops

- **La palanca cambia el ángulo de la trayectoria**, sin límite: con **W** picas hasta la vertical (−90°) y con **S** subes. Es progresivo: el morro empieza a moverse despacio y va cogiendo ritmo (a fondo, unos 37° en un segundo), y al soltar sigue un poco antes de volver.
- **Loop:** mantén **S**. Al pasar de la vertical sigue por el otro lado, invertido, y vuelve a bajar hasta salir nivelado. Una vuelta dura unos 5,5 s, sube unos 125 m y acaba más o menos a la altura de la que salió.
- **Invertido**, si sueltas la palanca, empujas o viras, se endereza solo con medio tonel en un segundo. Invertido no vira, no hace toneles y no aterriza.
- **Sin palanca y derecho**, la trayectoria vuelve sola a nivel (en manual se conserva).
- Tirar cuesta velocidad; subir también, y picar la da. A la altura mínima o en el techo sale nivelado.
- En vertical apenas cambia de rumbo: el viraje va con el coseno de la trayectoria.

### Gas, velocidad y energía

- **La palanca de gases** (R/F) se queda donde la dejas. En vuelo nivelado el avión tiende a la velocidad que marca.
- **Subir cuesta velocidad y picar la da.** Picando puede pasar de su máxima hasta ×1,3.
- **Virar cuesta velocidad:** unos 5 m/s² al alabeo máximo.
- **Alas de flecha variable:** abiertas despacio (despegue, aterrizaje, virajes lentos) y plegadas hacia atrás al ganar velocidad (de 48 a 82 m/s, en ~1,7 s). Abiertas, vira mejor.
- **Postquemador:** con la palanca a fondo, mantén R. Velocidad máxima +30 % y aceleración +50 %; gasta más combustible.
- **Tonel (Q/E):** una vuelta completa en 1,1 s, con 16 m/s de desplazamiento lateral; espera 1,2 s antes de repetirlo. Mientras dura, el 75 % de las balas enemigas falla, y con bengalas en el aire un misil cercano se va tras ellas el 95 % de las veces.
- **Tren, aterrizaje y choques:** como el A-10 (tren con G, aterriza solo en la pista con el tren abajo; cualquier obstáculo fuera de la pista lo destruye).

## Armamento

| Arma | Munición | Cadencia | Daño | Alcance |
|---|---|---|---|---|
| Cañón M61 Vulcan de 20 mm | 675 | 40 disparos/s | 6 por bala, metralla de 1,5 m (4) | 450 m |
| AIM-9 Sidewinder | 4 | cada 0,6 s | 260 | 700 m, cono de 0,5 rad |
| AIM-7 Sparrow | 4 | cada 1 s | 320 | 1200 m, cono de 0,3 rad |
| AIM-54 Phoenix | 2 | cada 1,5 s | 420 | 1900 m, cono de 0,18 rad |
| Bengalas | 30 | | | |

| Misil | Velocidad máxima | Giro | Vida |
|---|---|---|---|
| AIM-9 | 190 m/s | 6,5 | 5 s |
| AIM-7 | 210 m/s | 4 | 8 s |
| AIM-54 | 230 m/s | 2,6 | 13 s |

### Cada arma

- **Cañón:** por donde apunta el morro (también en picado y en el loop). Las balas salen a 280 m/s más la velocidad del avión (también la vertical) y duran 1,6 s. Si hay un blanco aéreo cerca de la línea de tiro (a 0,12 rad y 450 m), la ráfaga va a su punto de adelanto. Es el único arma del F-14 que sirve contra tierra.
- **Misiles aire-aire:** solo contra blancos aéreos. Fijan solos el blanco aéreo más centrado dentro de su alcance, su cono y una elevación de 0,6 rad (el círculo del HUD es su cono: discontinuo buscando, continuo y rojo con el blanco fijado). Salen a tu velocidad más 20 m/s, aceleran 120 m/s², van al punto de intercepción y estallan a 7 m del blanco (espoleta de proximidad). No hacen daño en tierra.
- **Cuál usar:** el AIM-9 de cerca, ágil, contra un caza que vira; el AIM-7 a media distancia; el AIM-54 desde lejos, contra lo que vuela recto.

### Rearme

Aterriza y rueda hasta el recuadro de rearme: una unidad de cada arma y de bengalas cada 0,07 s, y repara y reposta. Al terminar se coloca en la cabecera de la pista. Con la base bajo ataque no se rearma.

## Consejos

- Gana altura y velocidad antes de entrar: la energía es lo que te deja virar y subir.
- Un caza que se te pega: un loop o un viraje cerrado con el postquemador te pone detrás de él.
- Si un misil viene a por ti: bengalas (X) y un tonel.
- Contra helicópteros, el cañón o el AIM-9; contra tierra, solo el cañón.
