# M1A1 Abrams

Carro de combate. Lento en girar la torreta pero **muy blindado de frente** y con un cañón de 120 mm que destruye un tanque de un disparo directo. Es el mejor contra **tanques, vehículos y edificios**; contra helicópteros, solo tiene sus ametralladoras.

Las cifras salen del código y de [spec.md](../spec.md) (§4.6, §5.6, §6.3 y §6.4). Las velocidades están en m/s del juego; el panel las muestra en km/h a escala (15 m/s ≈ 68 km/h).

## Cómo se maneja

Se conduce con **W A S D** y se apunta con las **flechas** (o Q/E y R). La torreta está estabilizada: mantiene su rumbo aunque gire el casco.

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

Con **Mayús** mantenida, la puntería va fina (al 20 %). Con **Bloq Mayús** o «Control manual», el avance se queda al soltar W/S, como un control de crucero; **L** lo quita.

### Cifras

| | |
|---|---|
| Velocidad máxima | 15 m/s adelante, 6 m/s atrás |
| Aceleración | 6 m/s²; sin gas frena a 4 m/s² y al cambiar de sentido a 14 m/s² |
| Giro del casco | 0,7 rad/s (a toda velocidad, un 30 % más despacio) |
| Giro de la torreta | 0,75 rad/s |
| Elevación del cañón | de −9° a +20° |
| Combustible | 15 min a toda potencia |
| Blindaje | 100; el daño se multiplica por ×0,35 de frente, ×0,7 de costado y ×1,1 por detrás, y por ×0,1 contra armas ligeras (daño menor de 5) |
| Humo | 6 salvas |

### Torreta fijada (F)

**F** fija la torreta al casco en el ángulo que lleva respecto a él: desde entonces gira con el casco (útil para ir disparando de lado o hacia atrás mientras maniobras), y Q/E o ← → mueven ese ángulo. **F** otra vez la libera y vuelve a estar estabilizada. **L**, con ella fijada, la lleva al frente y la deja fijada ahí.

### Lo que tiene y lo que no

- Sube y baja las lomas, y se inclina con la pendiente; el morro sube al acelerar y baja al frenar.
- **Choques:** lo paran edificios, muros, rocas, vehículos enemigos, el mar y el río (salvo por los puentes). Los árboles los derriba a su paso, frenando. Los lagos helados se cruzan.
- No hay derribo: sin blindaje queda **DESTRUIDO**.

## Armamento

| Tecla | Arma | Munición | Cadencia | Daño | Alcance |
|---|---|---|---|---|---|
| 1 | Coaxial M240 de 7,62 mm | 2400 | 10 disparos/s | 2,5 por bala, metralla de 0,8 m (1,5); ×0,1 contra tanques | ~560 m |
| 2 | APFSDS M829 (perforante) | 22 | recarga de 4 s | impacto 320 (la mitad contra edificios) + explosión pequeña de 3,5 m (27) | ~1340 m |
| 3 | HEAT M830 (explosivo) | 18 | recarga de 4 s | impacto 220 (×0,7 contra tanques) + explosión de 5,6 m (84) | ~1000 m |
| 4 | M2 de 12,7 mm | 900 | cada 0,14 s | 6 por bala; ×0,25 contra tanques | ~650 m |
| X | Humo | 6 salvas | | | |

**0** deja sin arma: no dispara ni muestra retícula (útil para no gastar munición sin querer). **º** pasa a la siguiente (Mayús, a la anterior); en el mando, LB y RB.

Las dos municiones del cañón de 120 mm comparten la recarga de 4 s. La vida de los enemigos: soldado 10, camión 50, helicóptero 90, antiaéreo 110, SAM 120, tanque 160.

| Contra | Lo mejor |
|---|---|
| Tanques | APFSDS: un impacto directo (320) lo destruye |
| Antiaéreos, SAM, camiones, edificios | HEAT: su explosión sirve contra todo |
| Infantería | la coaxial |
| Helicópteros | la M2 de 12,7 mm (la ráfaga va a su punto de adelanto) |

### Cada arma

- **Proyectiles del 120 mm:** balísticos, con trazadora. El APFSDS sale a 420 m/s con una caída de 3 m/s²; el HEAT, a 280 m/s con 5 m/s². Al disparar: fogonazo, polvo alrededor del casco, retroceso del cañón y sacudida de la cámara.
- **Ametralladoras:** la coaxial sale de la torreta (280 m/s, caída 6 m/s², 2 s); la M2, de la cúpula del jefe (260 m/s, 2,5 s). Contra helicópteros cerca de la línea de la torreta (0,25 rad y 380 m), la ráfaga va a su punto de adelanto.
- **Humo (X):** cada salva (como mucho cada 1,5 s) levanta una cortina por delante de la torreta que dura unos 9 s. Mientras estés a menos de 16 m de ella, los enemigos a más de 30 m no te ven ni te disparan, y un misil que viene a por ti puede perder el blanco.

### La puntería

- **Línea de mira y computadora de tiro:** mueves la línea de mira y la computadora eleva el cañón sobre ella lo que pide la distancia, para que el arma elegida dé justo en la mira con la caída de su proyectil. Cambiar de arma lo recalcula.
- **Distancia:** la que mide el **láser** (G), hasta 4000 m; sin medir, la mira de combate, 500 m.
- **Seguimiento (G):** con un blanco elegido (el designado o el de la cámara del blanco) a la vista, o con un blanco en la mira, el láser fija la mira en él y lo sigue: la torreta gira sola hacia él, la mira se centra y la distancia se mide sin parar («LÁSER · SIGUE · 1240 m»). Lo sueltan G otra vez, mover la mira, L o F; si el blanco queda tapado o se destruye, «LÁSER · BLANCO PERDIDO». Apuntando al suelo o a un edificio, solo mide («LÁSER · 1240 m»).
- **Ajuste fino:** un toque corto mueve muy poco y, mantenida, la tecla acelera hasta la máxima en un segundo; con Mayús, todo al 20 %.
- **Vista del tirador (B):** el visor de la torreta, estabilizado, con aumento ×3, ×6 o ×12 (**Z** más, **Mayús + Z** menos), una retícula con escala en milésimas y, a los lados, el arma, la munición, el estado del cañón («CARGADO» o «RECARGANDO»), la distancia medida y la elevación.

### Rearme

En su parque, delante de la base: el recuadro amarillo de rearme repone las armas, repara y reposta. Con la base bajo ataque no se rearma.

## Consejos

- **Da siempre el frente:** de frente recibes un tercio del daño; por detrás, más del normal.
- Mide con el láser antes de disparar el 120 mm a más de 500 m.
- APFSDS contra tanques, HEAT contra todo lo demás.
- Si te fijan un misil, humo (X) y muévete.
