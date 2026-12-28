# M2 Bradley

Vehículo de combate de infantería. Algo más rápido y ágil que el Abrams y menos blindado. Su cañón Bushmaster de 25 mm sirve contra **infantería, camiones y helicópteros**, y sus misiles **TOW** destruyen tanques.

Las cifras salen del código y de [spec.md](../spec.md) (§4.6, §5.6, §6.3 y §6.4). Las velocidades están en m/s del juego; el panel las muestra en km/h a escala (16 m/s ≈ 72 km/h).

## Cómo se maneja

Igual que el Abrams: se conduce con **W A S D** y se apunta con las **flechas** (o Q/E y R). La torreta está estabilizada.

| Movimiento | Teclado | Mando |
|---|---|---|
| Avanzar / frenar y marcha atrás | W / S | stick izquierdo ↕ |
| Girar el casco | A / D (también parado) | stick izquierdo ↔ |
| Girar la torreta | ← → o Q / E | stick derecho ↔ |
| Subir / bajar la mira | ↑ ↓ (R también sube) | stick derecho ↕ |
| Fijar la torreta al casco / liberarla | F | |
| Láser: fija la mira en el blanco y lo sigue (otra vez, lo suelta) | G | pulsar el stick derecho |
| Vista del tirador | B | cruceta derecha |
| Torreta al frente | L | |
| Humo | X | A |

**F** fija la torreta al casco en el ángulo de ahora (gira con él); **F** otra vez la libera (como en el Abrams).

Con **Mayús** mantenida, la puntería va fina (al 20 %). Con **Bloq Mayús** o «Control manual», el avance se queda al soltar W/S; **L** lo quita.

### Cifras

| | |
|---|---|
| Velocidad máxima | 16 m/s adelante, 7 m/s atrás |
| Aceleración | 7 m/s² |
| Giro del casco | 0,85 rad/s (a toda velocidad, un 30 % más despacio) |
| Giro de la torreta | 1 rad/s |
| Elevación del cañón | de −9° a +52° (apunta alto: helicópteros) |
| Combustible | 18 min a toda potencia |
| Blindaje | 100; el daño se multiplica por ×0,7 de frente, ×1 de costado y ×1,25 por detrás, y por ×0,35 contra armas ligeras (daño menor de 5) |
| Humo | 6 salvas |

Sube y baja las lomas, derriba árboles a su paso y lo paran edificios, rocas, vehículos, el mar y el río (salvo por los puentes). Sin blindaje queda **DESTRUIDO**.

## Armamento

| Tecla | Arma | Munición | Cadencia | Daño | Alcance |
|---|---|---|---|---|---|
| 1 | Bushmaster M242 de 25 mm, explosiva | 600 | 4 disparos/s | 12 por bala, metralla de 2,2 m (8); ×0,35 contra tanques | ~780 m |
| 2 | APDS de 25 mm (perforante) | 300 | cada 0,25 s | 24 por bala; ×1 contra tanques (×0,5 contra edificios) | ~990 m |
| 3 | TOW (guiado) | 7 | cada 1,5 s, dos en el lanzador | impacto 400 + explosión de 6,5 m (108) | 500 m |
| 4 | Coaxial M240C de 7,62 mm | 1600 | cada 0,1 s | 2,5 por bala; ×0,1 contra tanques | ~560 m |
| X | Humo | 6 salvas | | | |

**0** deja sin arma: no dispara ni muestra retícula (útil para no gastar munición sin querer). **º** pasa a la siguiente (Mayús, a la anterior); en el mando, LB y RB.

La vida de los enemigos: soldado 10, camión 50, helicóptero 90, antiaéreo 110, SAM 120, tanque 160.

| Contra | Lo mejor |
|---|---|
| Tanques | TOW (un impacto lo destruye) o ráfagas de APDS (7 impactos) |
| Helicópteros | la Bushmaster: la ráfaga va a su punto de adelanto |
| Infantería y camiones | la Bushmaster explosiva o la coaxial |
| Antiaéreos y SAM | TOW o APDS |

### Cada arma

- **Bushmaster explosiva:** 260 m/s, caída 5 m/s², 3 s. Su metralla sirve contra infantería.
- **APDS:** 330 m/s, caída 4 m/s², 3 s. Perfora: hace el mismo daño a un tanque que a lo demás.
- **TOW:** guiado como el Hellfire, hasta 80 m/s. Solo con el vehículo **parado** (menos de 0,5 m/s) y el lanzador **arriba**: se levanta solo en ~1,25 s al elegir el TOW parado y baja al moverte («DETENTE PARA LANZAR EL TOW»). Hay dos listos en el lanzador; gastados los dos, recarga en 10 s («TOW RECARGADO»). Fija el blanco más cercano y centrado en la dirección de la torreta, a menos de 500 m.
- **Coaxial:** 280 m/s, caída 6 m/s², 2 s.
- **Humo (X):** como el del Abrams: una cortina de unos 9 s que te oculta de los enemigos a más de 30 m mientras estés a menos de 16 m de ella.
- Contra helicópteros cerca de la línea de la torreta (0,25 rad y 380 m), las ráfagas van a su punto de adelanto.

### La puntería

Como en el Abrams: mueves la **línea de mira** y la **computadora de tiro** eleva el cañón según la distancia medida con el **láser** (G; sin medir, 500 m; con un blanco elegido o en la mira, fija la mira en él y lo sigue hasta que vuelves a pulsar G o mueves la mira), para que el arma elegida dé en la mira. La **vista del tirador** (B) tiene aumento ×3, ×6 o ×12 y muestra el estado del TOW («TOW LISTO ×2», «LANZADOR ABAJO», «RECARGANDO…»).

### Rearme

En su parque, delante de la base: el recuadro amarillo de rearme repone las armas, repara y reposta. Con la base bajo ataque no se rearma.

## Consejos

- Para lanzar el TOW, detente detrás de algo que te cubra: mientras el misil vuela, eres un blanco quieto.
- La elevación de +52° le deja disparar a los helicópteros que vuelan encima.
- Menos blindado que el Abrams: no te quedes de costado ni de espaldas a un tanque.
