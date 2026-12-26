# AH-64 Apache

Helicóptero de ataque. Es el más lento de los tres, pero el único que **se queda quieto en el aire**: se asoma tras un árbol o un edificio, apunta con calma y se vuelve a esconder. Es el mejor contra **helicópteros, infantería y camiones**, y con sus Hellfire también destruye tanques.

Las cifras salen del código y de [spec.md](../spec.md) (§5.1, §6.1 y §6.5). Las velocidades están en m/s del juego; el panel las muestra en km/h a escala (32 m/s ≈ 290 km/h).

## Cómo se maneja

Es un helicóptero arcade de tipo «deslizador»: cada tecla pide directamente una velocidad en un eje y, al soltar, se estabiliza solo y se queda quieto en el aire.

| Movimiento | Teclado | Mando | En un Apache de verdad |
|---|---|---|---|
| Avanzar / frenar y marcha atrás | W / S | stick izquierdo ↕ | cíclico adelante y atrás |
| Girar sobre sí mismo | A / D | stick izquierdo ↔ | pedales (rotor de cola) |
| Desplazarse de lado | Q / E | stick derecho ↔ | cíclico a los lados |
| Subir / bajar | R / F (o AvPág / RePág) | stick derecho ↕ | colectivo |
| Estabilizar | L | pulsar el stick izquierdo | mantener posición |

Con **Mayús**, **Bloq Mayús** o la opción «Control manual», el avance, el giro y la subida se quedan donde los dejas al soltar, como una palanca; **L** lo vuelve a estabilizar.

### Cifras

| | |
|---|---|
| Velocidad máxima | 32 m/s adelante, 14 m/s atrás, 16 m/s de lado |
| Aceleración | 40 m/s², con rozamiento de 1,2/s: llega a tope en un segundo y frena casi igual |
| Giro | 1,05 rad/s (~60°/s: una vuelta en 6 s), con algo de inercia al entrar y al salir |
| Subida / bajada | hasta 11 m/s |
| Altura | de 4 m sobre el suelo (o sobre lo que tenga debajo) a 120 m; solo se posa en el helipuerto o en una autorrotación |
| Combustible | 9 min a toda potencia |
| Blindaje | 100 |
| Bengalas | 20 |

### Lo que tiene y lo que no

- La inclinación es solo visual: baja el morro al acelerar y se ladea al girar y al desplazarse.
- Deriva un poco con el viento y hace un ligero vaivén cuando está quieto en el aire.
- Los ejes no se afectan entre sí: subir no cuesta velocidad, ni girar tampoco, y se puede avanzar, girar, desplazarse y subir a la vez a tope.
- No tiene par del rotor, efecto suelo ni límite de potencia, y la inercia es muy corta: se para casi en seco.
- **Choques:** entrar de lado en algo más alto que los patines lo destruye; viniendo desde arriba se posa en un tejado, pero posarse en un árbol también lo destruye.
- **Autorrotación:** sin blindaje (o sin combustible) a más de 8 m de altura, el motor se para y cae a 5,5 m/s (9 m/s con F). Si se posa a menos de 9 m/s en suelo llano, «ATERRIZAJE DE EMERGENCIA · TRIPULACIÓN A SALVO», y no cuenta como derribo.

## Armamento

| Tecla | Arma | Munición | Cadencia | Daño | Alcance |
|---|---|---|---|---|---|
| 1 | Cañón M230 de 30 mm | 1200 | 14 disparos/s | 7 por bala, metralla de 2,4 m (11) | ~300 m |
| 2 | Hydra 70 (cohetes) | 38 | cada 0,11 s | explosión de 4,7 m (60) | 800 m |
| 3 | Hellfire (guiado) | 8 | cada 0,9 s | impacto 400 + explosión de 6,5 m (108) | 1000 m (1500 m con el TADS) |
| 4 | Racimo | 6 | cada 1 s | 14 submuniciones de 3,9 m (39 cada una) | 800 m |
| X | Bengalas | 20 | | | |

**0** deja sin arma: no dispara ni muestra retícula (útil para no gastar munición sin querer). **º** pasa a la siguiente (Mayús, a la anterior); en el mando, LB y RB.

El daño de una explosión es completo pegado a la unidad y baja en línea recta hasta el 40 % en el borde de su radio. La distancia se mide desde el borde de la unidad, no desde su centro. La vida de los enemigos: soldado 10, camión 50, helicóptero 90, antiaéreo 110, SAM 120, tanque 160.

| Contra | Lo mejor |
|---|---|
| Infantería | Hydra o racimo: un cohete mata a un soldado a unos 5,5 m |
| Camiones | Hydra (uno pegado, tres en el borde) o el cañón |
| Helicópteros | el cañón, que se apunta solo a ellos |
| Tanques, SAM y antiaéreos | Hellfire: el impacto directo (400) destruye un tanque |
| Grupos | racimo: cubre unos 25–30 m |

### Cada arma

- **Cañón:** va en una torreta bajo el morro. 160 m/s más la velocidad del helicóptero, 1,9 s de vida y una caída de 6 m/s². Contra helicópteros cerca de la línea de tiro, la ráfaga va a su punto de adelanto.
- **Hydra:** sale a 25 m/s más tu velocidad de avance, acelera hasta 130 m/s, cae ligeramente y el viento lo desvía. Sale alternando los soportes izquierdo y derecho (a ±1,6 m) y los dos apuntan al mismo punto. **No es guiado:** se apunta al disparar y no corrige; si el blanco se mueve o giras justo al disparar, falla.
- **Hellfire:** se guía al blanco fijado hasta 120 m/s y vuela hasta 14 s. Fija solo el blanco más cercano y centrado (a 0,55 rad del morro) que esté a la vista, nunca soldados ni rehenes, con un pitido. Un tanque fijado puede soltar humo y, si el misil entra en él, pierde el blanco la mitad de las veces.
- **Racimo:** vuela como un Hydra y se abre en 14 submuniciones que caen con el viento. Con un blanco al que apuntarse, se abre justo encima; sin él, a 9 m del suelo o a los 1,1 s.

### El ordenador de tiro

- **Puntería automática:** el cañón y los cohetes se apuntan solos al **objetivo designado** (Tab) o, si no hay, al blanco que sigue la cámara del panel. El cañón lo hace aunque esté a un lado (hasta 1,9 rad del morro); los cohetes, con él casi delante del morro (7°) y a menos de 800 m. Compensa la caída y el viento (el cañón, también tu velocidad), y la retícula cae sobre él.
- **Sin blanco:** dispara por el morro. En la persecución y la cabina, con un picado fijo que depende de la altura (de 6° a 11°); en las vistas cenitales, a un punto del suelo por delante.
- **Mira del TADS (B):** la cámara de la torreta del morro, con aumento ×3, ×6 o ×12 (**Z** más, **Mayús + Z** menos). Las flechas la mueven, hasta 1,9 rad a cada lado, mientras W A S D, Q E y R F siguen pilotando. Un telémetro automático mide hasta 2500 m lo que hay en la cruz: el cañón y los cohetes van a ese punto, el racimo se abre sobre él y el Hellfire fija lo que hay en el centro, hasta 1500 m.

### Rearme

Se rearma, repara y reposta en su helipuerto de la base: una unidad de cada arma y de bengalas cada 0,15 s. Con la base bajo ataque no se rearma.

## Consejos

- Vuela bajo y despacio, asómate, dispara y escóndete: los tanques solo te alcanzan si vuelas **por debajo de 14 m** y a menos de 75 m.
- Designa el objetivo con **Tab** antes de entrar: los cohetes irán a por él solos.
- Contra un tanque, el Hellfire desde lejos; los Hydra necesitan tres impactos pegados.
- En tu mapa (**O**), con un objetivo designado, la recta magenta te da la distancia y el rumbo, y el círculo, el alcance del arma que llevas.
