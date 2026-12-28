# Cómo funcionan las misiones y las unidades

Esta guía explica qué pasa en una partida: cómo se arma cada misión y cómo se comporta cada unidad, amiga o enemiga, en las misiones y en el entrenamiento. Las teclas y el manejo están en [Cómo jugar](HOWTO.md). Las cifras exactas de todo están en [spec.md](../spec.md) (§7 Enemigos, §8 Aliados, §9 Misiones y §10 Entrenamiento).

## Índice

1. [Los tres modos de juego](#1-los-tres-modos-de-juego)
2. [Las misiones](#2-las-misiones)
3. [El entrenamiento](#3-el-entrenamiento)
4. [Las unidades enemigas](#4-las-unidades-enemigas)
5. [Cómo se coordina el enemigo](#5-cómo-se-coordina-el-enemigo)
6. [El mando enemigo](#6-el-mando-enemigo)
7. [Tu fuerza: las unidades del modo Mando](#7-tu-fuerza-las-unidades-del-modo-mando)
8. [Los demás aliados](#8-los-demás-aliados)
9. [La dificultad](#9-la-dificultad)
10. [Qué cambia entre misión y entrenamiento](#10-qué-cambia-entre-misión-y-entrenamiento)

---

## 1. Los tres modos de juego

| | Misión | Entrenamiento | Vuelo libre |
|---|---|---|---|
| Enemigos | Un despliegue entero, sorteado | Grupos que aparecen sin parar cerca de ti | Ninguno |
| Objetivo | Destruir la base enemiga | Ninguno: «Blancos destruidos» | Ninguno |
| Se acaba | Al destruir la base enemiga (o, en difícil, al perder 3 aeronaves) | Nunca: se sale desde la pausa | Nunca |
| Tu fuerza (modo Mando, Y) | Sí, en la base | Sí, en la base | No |
| Coordinación enemiga (alerta, apoyo, coberturas) | Sí | Sí | — |
| Mando enemigo, refuerzos y eventos | Sí | No | — |
| Cambio de vehículo (T) | Sí, al instante | Sí, al instante | Sí, al instante |

En los tres puedes llevar cualquiera de los cinco vehículos: **Apache**, **A-10**, **F-14**, **M1A1** y **M2**.

---

## 2. Las misiones

### 2.1 Cada misión es distinta

En MISIONES solo eliges el **escenario**: desierto, selva, Pacífico o Ártico. Al empezar, la partida sortea con una **semilla** nueva:

- el **tipo** de misión;
- su **nombre** («Operación …»);
- sus **defensas**;
- si hay **oleadas de cazas**;
- el **mapa**: relieve, pueblos, carreteras, bosques y rocas.

La semilla va en la dirección de la página. Por eso, al cambiar de vehículo (T) sigues en la misma misión y en el mismo mapa. En la pantalla final:

- **REPETIR ESTA MISIÓN** la vuelve a empezar igual: mismo tipo, mismas defensas y mismo mapa.
- **OTRA MISIÓN** sortea otra en el mismo escenario.

La dificultad entra en el sorteo: la misma semilla con otra dificultad da otra misión.

### 2.2 El objetivo es siempre el mismo

En todas las misiones el **único objetivo principal es destruir la base enemiga**. Hay que acabar con todos sus defensores (tanques, antiaéreos, soldados y SAM) y con su cuartel. En el minimapa y en la ficha del mapa (O), los defensores salen en **rojo**.

Todo lo demás es **secundario**: no hace falta para ganar, pero da la tercera estrella.

### 2.3 Los cuatro tipos

| Tipo | Qué tiene de propio (secundario) | Tropas propias |
|---|---|---|
| **ASALTO** | «Tomar la base enemiga». En el Pacífico, antes, «Desembarcar las tropas» y las defensas de la playa | Sí: avanzan enseguida hasta la base enemiga |
| **RESCATE** | Complejos A y B con rehenes: «Despejar la zona de recogida» y «Rescatar a los rehenes» (con el Black Hawk) | Sí: avanzan hasta los rehenes |
| **ATAQUE** | Una refinería, un puesto de mando o un convoy, con su **escolta** al lado | No |
| **SUPERIORIDAD AÉREA** | Tres oleadas de cazas y los helicópteros | No |

Al despegar, un aviso dice el tipo y lo que hay que hacer: «SUPERIORIDAD AÉREA · DESTRUIR LA BASE ENEMIGA».

### 2.4 El despliegue enemigo

El enemigo está siempre **al norte** de tu base, entre ella y la suya, fuera de los pueblos, la carretera y el agua. Cada misión lleva:

- **la base enemiga**, siempre: igual que la tuya, a unos 4 km, a un lado y junto a su propia ciudad (en el Pacífico, en el norte de la isla), con el cuartel, 2 SAM, 4 antiaéreos, 2 tanques en su parque de blindados y 3 escuadras de 4 soldados;
- **los grupos de su tipo**: complejos con rehenes, refinería, convoy, etc.;
- **sus defensas**, cada una con una probabilidad según la dificultad.

Las defensas posibles son:

| Defensa | Contenido |
|---|---|
| SAM | 2 lanzaderas, cada una en su sitio |
| Radar | Radar con un antiaéreo al lado |
| Antiaéreos | 3 baterías, siempre presentes |
| Blindados N | 3 tanques en cuña |
| Blindados W | 2 tanques |
| Infantería | 4 escuadras de 3 a 5 soldados |
| Helicópteros | 2 |

Probabilidad de cada defensa:

- fácil 55 %, normal 70 % y difícil 85 %;
- en SUPERIORIDAD AÉREA, 25 %, 35 % y 50 %.

**Oleadas de cazas:**
- en SUPERIORIDAD AÉREA salen siempre tres;
- en las demás misiones salen una o dos, con probabilidad 45 %, 60 % o 75 % según la dificultad.

Cada oleada despega de la pista de la base enemiga, un caza cada 4 s, y va hacia ti. La siguiente sale 4 s después de derribar la anterior.

### 2.5 Lo que pasa durante la misión (eventos)

Los refuerzos, las columnas y el contraataque van **por carretera** y cada grupo elige su ruta. Si destruyes un puente dan un rodeo hasta que se repara (4 minutos); sin ninguno en pie, esperan en la orilla. Si tienes una avanzada, la mitad de los refuerzos van a recuperarla.

Cada cierto tiempo pasa algo nuevo:

- **cada cuánto:** cada 140–190 s en fácil, 85–125 s en normal y 50–80 s en difícil;
- **cuántas veces:** como mucho 3, 6 o 10 por misión.

Los eventos posibles:

- **Refuerzos:** un camión sale de la base enemiga, por la carretera, hacia una zona limpia y descarga una escuadra. En difícil lo escolta un tanque. Aviso: «REFUERZOS ENEMIGOS EN CAMINO · INTERCEPTA EL CAMIÓN».
- **Incursión:** de 1 a 3 helicópteros despegan de la base enemiga y van a por ti, ya alertados. No ocurre si llevas el F-14 ni si estás en la base.
- **SAM emergente:** una lanzadera SAM y un antiaéreo nuevos se despliegan junto a una posición enemiga lejos de ti.
- **Contraataque:** una vez por misión, a partir de los 150 s. Dos o tres tanques y un camión con infantería salen de la base enemiga y se plantan ante la tuya: «¡CONTRAATAQUE!». Mientras haya enemigos armados a menos de 240 m de la base, **no se puede rearmar** ni despega el Black Hawk.

Las unidades nuevas cuentan para los objetivos.

### 2.6 Cómo acaba

- **Cumplida:** al destruir la base enemiga. A los 3,5 s se abre la pantalla final.
- **Fallida:** solo en difícil, que da **3 aeronaves** por misión. Cada derribo avisa «DERRIBADO · QUEDAN n AERONAVES». Al perder la última, «MISIÓN FALLIDA · SIN AERONAVES». Un aterrizaje de emergencia no cuenta.
- **Al acabar,** todas tus unidades vuelven a la base. La pantalla final solo deja **repetir** la misión u otra, o volver al **MENÚ PRINCIPAL**: no se puede seguir volando en una misión terminada.

### 2.7 Las estrellas

| Estrella | Cómo se gana |
|---|---|
| ★ Cumplida | Destruir la base enemiga |
| ★ Limpia | Sin derribos, sin rehenes perdidos, sin daños en pueblos y con menos de 100 de daño recibido |
| ★ Completa | Todos los objetivos secundarios |

Los pueblos están evacuados, pero si tu munición estalla dentro de uno sale el aviso «¡DAÑOS EN UN PUEBLO! · NO ES UN OBJETIVO» y pierdes la estrella de misión limpia.

---

## 3. El entrenamiento

Se elige vehículo y escenario. **No se acaba**: se sale desde la pausa.

### 3.1 Cómo aparecen los enemigos

Desde el principio hay siempre en el mapa tantos **grupos enemigos** como diga *Activos a la vez* (uno por defecto, hasta 6):

- Al destruir uno, aparece otro enseguida, de 380 a 850 m de ti; de 300 a 600 m si vas en un blindado.
- En la vista de mando (Y) siguen apareciendo aunque no lleves ninguna unidad: los de tierra, alrededor de la tuya, que lleva la IA.
- Un aviso dice qué es, su rumbo y su distancia: «BATERÍA SAM · RUMBO 045° · 640 m».
- Los restos de los grupos destruidos desaparecen a los 40 s, cuando estás a más de 350 m: así la memoria gráfica no crece sin parar en una sesión larga.

Qué aparece depende del vehículo:

| Vehículo | Variante | Enemigos |
|---|---|---|
| F-14 | Aire-aire | Un caza tras otro: 3 Su-27; luego, hasta el 6.º, Su-30 o Su-27; después, cualquiera (también Su-35) |
| A-10 | Ataque | Grupos de tanques, camiones, antiaéreos o SAM |
| Apache | Apoyo | Helicópteros, infantería, camiones y algún tanque |
| M1A1 y M2 | Combate terrestre | Tanques, camiones, antiaéreo, infantería con lanzacohetes y algún helicóptero |

### 3.2 Opciones (tecla I)

Se aplican al momento y se guardan.

| Opción | Qué hace |
|---|---|
| Dificultad | La general |
| Actitud | AGRESIVA (como en misión) o **PASIVA**: el enemigo no dispara y los cazas solo patrullan y esquivan |
| Defensa de la base | Activa o quita los SAM y antiaéreos de tu base |
| Blancos | AL AZAR o un tipo concreto (blindados, defensas, helicópteros, infantería…) |
| Tamaño del grupo | PEQUEÑO, NORMAL o GRANDE (×0,5, ×1 o ×1,6) |
| Activos a la vez | De 1 a 6 grupos enemigos a la vez |
| Distancia | CERCA, NORMAL o LEJOS |
| Munición / blindaje infinitos | Siempre al máximo. Los choques siguen destruyendo |
| F-14: Bandidos | UNO o DOS a la vez |
| F-14: Caza | PROGRESIVO o siempre Su-27, Su-30 o Su-35 |
| F-14: Inicio | DE FRENTE, A SU COLA, A TU COLA o AL AZAR |
| F-14: Aviso de maniobras | Anuncia cada maniobra del caza («SU-35 · COBRA») |

El **marcador** guarda, por vehículo, los blancos destruidos, la precisión y el tiempo medio por blanco.

### 3.3 Tu fuerza en el entrenamiento

Tienes la **fuerza entera del modo Mando**, en la base y en reserva. Solo sale si tú la mandas (Y). Lo que destruye no cuenta en tu precisión, pero el grupo sí cuenta en el marcador.

---

## 4. Las unidades enemigas

### 4.1 Lo que todas tienen en común

- **Solo te ven si nada se interpone.** Una roca, un edificio o un bosque (dos árboles o más) entre ellas y tú las ciega. Lo comprueban cada 0,25 s.
- **De noche ven menos:** su alcance baja a ×0,7 y fallan más (dispersión ×1,5). Tus vehículos no llevan luces.
- **La dificultad** multiplica el alcance al que te ven: ×0,85 en fácil, ×1 en normal y ×1,3 en difícil.
- Todas llevan un **aro rojo** en el suelo mientras viven.

### 4.2 Contra aeronaves (Apache, A-10, F-14)

| Unidad | Vida | Cómo ataca |
|---|---|---|
| **Soldado** | 10 | Patrulla cerca de su sitio. Dispara a menos de 48 m (poco daño) |
| **Tanque** | 160 | Solo te alcanza si vuelas **por debajo de 14 m** y a menos de 75 m |
| **Camión** | 50 | Desarmado. Algunos circulan en convoy, escoltados por un antiaéreo |
| **Antiaéreo** | 110 | Ráfagas de 9 disparos a 70 m, o 115 m con un radar en pie. **Embosca:** te sigue en silencio, con el radar apagado, y abre fuego cuando estás al 60 % de su alcance o si le dañas |
| **Lanzadera SAM** | 120 | Alcance 480 m (600 m con el radar en pie). Tiene que **fijarte** antes de lanzar (1,5 s). Lanza cada 8–12 s y luego **cambia de sitio** a 25–40 m |
| **Radar** | 160 | No dispara. Te ve a 900 m y avisa a los SAM y antiaéreos a menos de 1500 m. Les da más alcance. Destruirlo deja a los antiaéreos «SIN GUÍA» |
| **Helicóptero** | 90 | Patrulla en círculo. Si te ve a menos de 320 m, te rodea a 110 m y dispara ráfagas a menos de 230 m |
| **Cuartel / refinería** | 280 / 120–150 | Edificios. La refinería estalla en cadena |

**Cómo escapar de un SAM:**

- **Vuela bajo.** Por debajo de 20 m su radar ve peor: alcance hasta la mitad y fijado más lento. A **5 m o menos no te ve**. Los misiles que te persiguen pueden perderte pegado al suelo.
- **Cúbrete.** Un obstáculo o un bosque entre la lanzadera y tú le corta la vista.
- **Bengalas (X).** Desvían el misil: 95 %, 85 % o 55 % según la dificultad.

### 4.3 Contra blindados (M1A1, M2)

Con un blindado, el enemigo cambia de armas:

- **Tanques:** te ven a 450 m y disparan a menos de **380 m** si tienen línea libre. Proyectil de 30 de daño.
- **Soldados:** te ven a 160 m. **Uno de cada tres lleva lanzacohetes (RPG)**: a menos de 110 m, un cohete de 18 de daño cada 7–11 s.
- **Helicópteros:** además de las ráfagas, un **misil contracarro** cada 10–14 s a menos de 450 m.
- **SAM y radar** no te ven (vas pegado al suelo) y los cazas no te atacan.
- Tu **humo** (X) te oculta. En tu parque (60 m alrededor) no te disparan.

### 4.4 Cazas enemigos (Sukhoi)

| Tipo | Vida | Velocidad | Misiles | Alcance de misil | Maniobras |
|---|---|---|---|---|---|
| Su-27 | 220 | 78 m/s | 2 | 800 m | Tonel, picado en S, yo-yo alto (×0,8) |
| Su-30 | 260 | 82 m/s | 3 | 950 m | Todas (×1) |
| Su-35 | 300 | 88 m/s | 4 | 1100 m | Todas (×1,4) |

**Cómo combaten:**

- Patrullan hasta que despegas. Luego te atacan apuntando por delante de ti.
- Para disparar un misil tienen que **fijarte**: 2,4 s divididos por su pericia, más volando bajo. Un **tonel** deshace el fijado.
- **Se defienden** cuando les llega un misil o te tienen a la cola. Rompen o hacen una maniobra:
  - **tonel**: tus balas fallan;
  - **picado en S**;
  - **tijeras**: para que te pases;
  - **cobra**: frenazo con el morro vertical;
  - **yo-yo alto**.
- **Evitan el círculo eterno:** tras cruzarse, siguen recto; si no logran apuntarte, se alejan trepando y vuelven a entrar.
- **Límites de vuelo:** nunca por debajo de 30 m ni por encima de 480 m, y **nunca dentro del escudo de tu base** (850 m; 620 m en el portaaviones).

---

## 5. Cómo se coordina el enemigo

Cada unidad no lucha sola. En misión y en entrenamiento:

**Red de alerta**
- La unidad que te ve se alerta y **avisa por radio** a las que tiene a menos de 150, 300 o 500 m (según la dificultad).
- Las alertadas saben dónde te vieron durante 25 s:
  - los SAM y antiaéreos giran hacia allí;
  - la lanzadera fija en el 40 % del tiempo;
  - el tanque gira la torreta.
- Aviso: «TE HAN DETECTADO · EL ENEMIGO ESTÁ ALERTA».

**Coberturas**
- **Tanques alertados:** se esconden tras el edificio o el árbol más cercano, del lado contrario a donde te vieron. Si los fijas con un Hellfire o un Maverick, pueden **lanzar humo** (30, 50 u 80 %), y el misil pierde el blanco la mitad de las veces.
- **Infantería alertada:** corre a cubrirse tras un obstáculo cercano o se dispersa. Desde allí te dispara.

**Fuego y movimiento** (contra tus blindados o tus tropas)
- **Tanques:** la mitad avanza hacia la amenaza, de cobertura en cobertura, y la otra mitad cubre disparando. Se turnan cada 6 s.
- **Infantería:** salta de cobertura en cobertura de la misma forma.

**Convoyes**
- Alertados, aceleran y se separan.

**Helicópteros**
- Alertados, van a buscarte donde te vieron.
- Si son dos, uno se pone delante de tu rumbo y otro detrás.

**Apoyo mutuo** (normal y difícil)
- Una unidad dañada pide ayuda.
- Acuden tanques, un antiaéreo y soldados de **otras** zonas cercanas (400 m en normal, 650 m en difícil) y se quedan a defenderla.
- Los helicópteros cercanos salen a buscarte.
- Aviso: «EL ENEMIGO ENVÍA APOYO A LA ZONA».

**Refuerzos** (solo en misión, no con el F-14)
- Si caen tres unidades (dos en difícil) en 90 s en la misma zona, el enemigo pide refuerzos.
- Sale por turnos de la base enemiga una **columna de tierra** (tanques y un camión con infantería) o un grupo de **helicópteros**.
- Como mucho 1, 3 o 6 por misión.

**Emboscadas** (misiones con tropas propias)
- Tanques y soldados esperan **quietos y sin disparar**, entre árboles, a un lado del camino de tus tropas.
- Cuando una fuerza tuya pasa a menos de 180 m, abren fuego todos a la vez: «¡EMBOSCADA!».
- Hay tantos puestos como el nivel de dificultad más uno.

---

## 6. El mando enemigo

**Solo en misión.** No actúa en el entrenamiento, en el vuelo libre ni con el enemigo pasivo.

Por encima de cada unidad, un mando enemigo mira **el frente entero cada 3 s**:

1. **Zonas:** cada complejo es una zona.
   - **Fuerza** de la zona: tanque 3, antiaéreo 2, SAM 2, camión 1, soldado 0,5.
   - **Amenaza:** cuántas fuerzas tuyas tiene cerca, más sus bajas recientes.
2. **Reservas:** a la zona más presionada acuden unidades libres de zonas tranquilas a menos de 1500 m. Aviso: «EL ENEMIGO REFUERZA LA ZONA ATACADA».
3. **Contraataque:** si tus tropas avanzan, envía tanques a cortarles el paso, 220 m por delante de ellas. Aviso: «EL ENEMIGO CONTRAATACA · BLINDADOS HACIA LAS TROPAS».
4. **Repliegue:** una unidad muy dañada y sola, o una zona casi destruida, se retira a la zona tranquila más fuerte. Aviso: «EL ENEMIGO SE REPLIEGA».
5. **Defensa por capas:** si una zona se queda sin antiaéreos ni SAM, un helicóptero pasa a patrullar sobre ella.

---

## 7. Tu fuerza: las unidades del modo Mando

En **todas las misiones y entrenamientos** (nunca en el vuelo libre) tienes a tu mando:

| | Unidades | Radio de acción | Munición por salida | Combustible | Daño que recibe |
|---|---|---|---|---|---|
| F-14 | 2 | 2500 m | 6 | 420 s | ×1 |
| A-10 | 2 | 900 m | 6 | 480 s | ×0,6 |
| Apache | 2 | 600 m | 8 | 420 s | ×1 |
| M1A1 | 3 | 450 m | 30 | — | ×0,4 |
| M2 | 3 | 400 m | 7 | — | ×0,8 |

Una de las de tu tipo es la tuya. Las demás **empiezan en la base, en reserva**, y no hacen nada hasta que les das una orden desde la vista de mando (**Y**).

### 7.1 Qué ataca cada una

| Unidad | Puede atacar | Prefiere (de más a menos) |
|---|---|---|
| F-14 | Solo cazas y helicópteros | Cazas, helicópteros |
| A-10 | Todo lo de tierra y helicópteros | Tanque, SAM, antiaéreo, radar, camión, soldado, helicóptero |
| Apache | Tierra y helicópteros | Helicóptero, soldado, camión, antiaéreo, tanque, SAM, radar |
| M1A1 | Tierra y helicópteros | Tanque, helicóptero, antiaéreo, soldado, camión, SAM, radar |
| M2 | Tierra y helicópteros | Soldado, helicóptero, camión, antiaéreo, tanque, SAM, radar |

Entre varias, cada una **evita el blanco de otra** (lo cuenta como un 60 % más lejos), para repartirse el trabajo.

### 7.2 Las órdenes

Cada medio segundo, cada unidad elige blanco y destino según su orden:

| Orden (tecla) | Qué hace |
|---|---|
| **ATACAR** (T) | Va a por las unidades de ese complejo que puede atacar, la más cercana primero. Al acabar, espera allí defendiéndose («ESPERO ÓRDENES») |
| **LIBRE** (L) | Busca el blanco más cercano a ella por todo el frente, a menos de 2500 m (el F-14, los cazas estén donde estén). Sin blanco, va con las tropas propias |
| **IR** (I) | Va a ese punto y se queda; solo se defiende. Varias se colocan en filas de tres |
| **ZONA** (Z) | Defiende esa zona: ataca lo que entre en su radio (40–2500 m; se cambia con , y .). Las que comparten zona se reparten en corro |
| **BASE** (B) | Vuelve a la base y se queda en reserva |

### 7.3 Actitud (J) y objetivos (O)

- **ACTITUD** (J, cada pulsación la siguiente):
  - **AGRESIVA:** sale a buscar blancos según su orden y sus OBJETIVOS;
  - **DEFENSIVA:** no los busca, solo se defiende de lo que tiene cerca; los blindados no salen de su sitio;
  - **NO DISPARAR:** no ataca nada, para no delatarse.
  - No cambia adónde va, solo qué ataca. Con ATACAR no cuenta: ataca el grupo entero que le señales.
- **OBJETIVOS** (O + número): a por qué tipos va con LIBRE o ZONA.
  - **1** cazas, **2** helicópteros, **3** SAM, **4** radar, **5** antiaéreos, **6** tanques, **7** camiones, **8** infantería.
  - Se combinan: **O 6 O 7** son tanques y camiones. **O 0** es TODO.
  - Cada unidad solo toma los tipos que puede atacar.
  - Con tipos elegidos, al defenderse (de camino, esperando o en DEFENSIVA) solo ataca esos tipos y lo que puede dispararle: deja en paz a los camiones y los radares si no los has marcado.
  - Es una preferencia, no una orden: no la saca de la base.
  - **T** (ATACAR) sin enemigo elegido manda a cada una, al momento, al grupo a la vista más cercano que tenga algo de sus tipos. Ataca el grupo entero, no solo esos tipos. Si no hay ninguno, sale la cruz.

Qué ataca cada unidad, de lo que puede atacar, al combinar las dos:

| Actitud | Con TODO | Con tipos elegidos |
|---|---|---|
| **AGRESIVA** | Con LIBRE, lo que encuentre por todo el frente; con ZONA, lo que haya en ella | Con LIBRE o ZONA, solo esos tipos. Si no queda ninguno, espera y se defiende: no pasa a otros tipos |
| **DEFENSIVA** | Lo que tenga cerca | Lo que tenga cerca, si es de esos tipos o puede dispararle |
| **NO DISPARAR** | Nada | Nada |

- **Cerca** es a menos de 180 m el Apache, 540 el A-10, 840 el F-14, 360 el M1A1 y 300 el M2.
- **Pueden dispararle**, a las aeronaves: cazas, helicópteros, antiaéreos y SAM; a los blindados: tanques, antiaéreos, infantería y helicópteros.
- Con **IR**, también en AGRESIVA solo se defiende.

Ejemplo: un A-10 en LIBRE y AGRESIVA con TANQUES y HELICÓPTEROS va a por ellos por todo el frente y deja en paz a los camiones. Para que ataque de todo, TODO (O 0).

Actitud, objetivos y grupos (G + número) **se guardan en el navegador** para las siguientes misiones.

### 7.4 Cómo luchan

**Aeronaves**
- **Primero las defensas:** si van con ATACAR a un complejo con SAM o antiaéreos, los blindados y aviones de esa orden atacan primero las defensas. Los Apache esperan fuera de su alcance («ESPERO A QUE CAIGAN LAS DEFENSAS»), salvo que nadie más pueda con ellas.
- **Rodean los alcances:** si su camino cruza el alcance de un SAM o un antiaéreo que no van a atacar, lo rodean por un lado.
- **Apache:** se queda al alcance de sus misiles (unos 255 m, fuera del de tanques e infantería). Tras cada misil se desplaza de lado.
- **Formación de los Apache:** van en cuña y atacan en abanico.
- **Aviones:** atacan en pasadas (correr y extender). Varios llegan por rumbos distintos y, sin blanco, dan vueltas repartidos en el círculo.

**Blindados**
- **Marcha:** van en **cuña** hacia el destino.
- **Al atacar:**
  - cada uno busca un **sitio de tiro** con línea libre, en **abanico** alrededor del blanco;
  - prefieren uno con una roca o un edificio cerca;
  - las rocas y los edificios cortan su línea de tiro; un árbol suelto no.
- **A cubierto:** mientras recargan, o si tienen poco blindaje, se esconden tras una cobertura y vuelven a salir a tirar.
- **Retirada:** si vuelven a casa con un enemigo de tierra a tiro, van de cobertura en cobertura.
- No se atraviesan entre sí ni contigo.

### 7.5 Cuándo vuelven a la base

Una unidad vuelve sola a la base en estos casos:

- **blindaje por debajo de 30**;
- **sin munición**;
- **sin combustible**;
- **con la orden BASE**.

Va sin atacar ni recibir fuego. A los 20 s sale otra vez, reparada y rearmada, y sigue con su orden.

Los avisos:

- **Blindaje bajo:** por debajo de 60 avisa una vez («M2: ME HAN DADO · BLINDAJE 54 %»).
- **Aviso con acción:** por debajo de 40 de blindaje o del 20 % de combustible, la consola lo avisa con un pitido: «A-10·2: COMBUSTIBLE BAJO · ⌫ A LA BASE». Retroceso la manda a casa.
- **Destruida:** «M2 DESTRUIDO · EN LA BASE EN 60 s». A los 60 s está reparada y sale de nuevo con su orden.

### 7.6 El enemigo también les dispara

A la más cercana que puede, con línea de tiro libre:

| Enemigo | Contra | Alcance | Daño |
|---|---|---|---|
| Tanque | blindados | 380 m | 22 |
| Tanque | aeronaves por debajo de 14 m | 75 m | 14 |
| Antiaéreo | aeronaves / blindados | 350 / 300 m | 3 por disparo |
| Soldado con RPG | blindados | 110 m | 18 |
| Helicóptero | todas / blindados (misil) | 300 / 450 m | 3 / 30 |
| SAM | aeronaves a más de 25 m | 700 m | 45 |
| Caza | aeronaves | 900 m | 40 |

Las armas ligeras apenas hacen daño a los blindados (un 10 %). Contra los misiles, las aeronaves sueltan bengalas: el 45 % se engaña.

### 7.7 Tu unidad y el cambio de vehículo

- **Al abrir la vista de mando (Y),** la IA lleva también tu unidad, donde esté y con su orden. Para el enemigo no estás en el campo: no te ve ni te dispara.
- **Al volver (Y, Esc o CONTROL),** vas a los mandos de la unidad elegida o, sin nada elegido, de la que empezaste la misión.
- **Al cambiar de vehículo (T),** es al instante y la misión sigue tal cual:
  - tomas una unidad del tipo elegido donde esté, con su blindaje y su munición;
  - la que dejas **sigue con su orden**;
  - si no tenía orden, vuelve sola a la base.

---

## 8. Los demás aliados

### 8.1 Tropas propias (ASALTO y RESCATE)

**La columna:**
- Tres carriles, cada uno con un tanque y cuatro soldados, con **aro verde**.
- Forman 150 m al norte de la base, se acercan al frente y avanzan: «LAS TROPAS AVANZAN · APÓYALAS».
- En el ASALTO van a la base enemiga; en el RESCATE, a los rehenes.

**En el Pacífico:**
- Tres **lanchas de desembarco** salen del portaaviones a los 10 s.
- Cada una desembarca un tanque y cuatro soldados.
- Una lancha hundida se repone a los 30 s.

**En combate:**
- Disparan a tanques, camiones, antiaéreos, SAM y soldados. El enemigo les dispara igual que a ti.
- Tus armas no les hacen daño, y sus bajas no cuentan como tuyas.
- **Bajo fuego avanzan por turnos:** cada 6 s, la mitad de los carriles se para a cubrir y la otra avanza.

**Captura y reposición:**
- Si un aliado llega a 45 m del cuartel enemigo sin enemigos armados cerca: «BASE ENEMIGA TOMADA».
- Si caen todas, sale otra columna a los 35 s.

**Peticiones de apoyo:**
- Si te dan, el enemigo que te dispara queda marcado 20 s: «LO QUE TE DISPARA».
- Si disparan a las tropas, se marca el enemigo que les dispara: «LO QUE DISPARA A LAS TROPAS».
- Las aeronaves amigas van a por él primero.

### 8.2 Black Hawk (RESCATE)

1. Despega cuando un grupo de rehenes tiene la zona despejada.
2. Aterriza a unos 20 m de ellos; los rehenes suben corriendo.
3. Vuelve a la base: rescatados.

**Si las cosas se tuercen:**
- Si la zona se calienta, espera dando vueltas.
- El enemigo le dispara: antiaéreo 380 m, SAM 480 m, helicóptero 230 m, tanque 260 m si vuela bajo, soldado 130 m.
- Suelta bengalas solo.
- **Si lo derriban,** se pierden los rehenes a bordo y sale otro a los 40 s.
- Si matas a un rehén: «REHÉN ABATIDO».

### 8.3 Defensa de la base

Tu base tiene su propia defensa antiaérea:

| | En tierra | En el portaaviones |
|---|---|---|
| Lanzadores SAM | 2 | 1 en cada escolta |
| Antiaéreos de 35 mm | 4 | Varios, en escoltas y portaaviones |
| Alcance del SAM | 1150 m | 720 m |
| Alcance del antiaéreo | 600 m | 460 m |
| Escudo | 850 m | 620 m |

- Solo dispara a cazas y helicópteros enemigos.
- Los cazas **nunca entran en su escudo**: volver a casa es ponerse a salvo de ellos.
- En el entrenamiento se puede quitar (tecla I).

### 8.4 Pareja y apoyo automático

Ya no salen: la pareja y el apoyo conjunto que antes despegaban solos los sustituye tu fuerza del modo Mando. Toda aeronave o blindado amigo espera tus órdenes.

---

## 9. La dificultad

| | Fácil | Normal | Difícil |
|---|---|---|---|
| Alcance al que te ven | ×0,85 | ×1 | ×1,3 |
| Bengalas que desvían un misil | 95 % | 85 % | 55 % |
| Radio de la red de alerta | 150 m | 300 m | 500 m |
| Apoyo mutuo | No | Sí (400 m) | Sí (650 m) |
| Tanques que lanzan humo | 30 % | 50 % | 80 % |
| Pericia de los cazas | 0,62 | 0,85 | 1,05 |
| Probabilidad de cada defensa | 55 % | 70 % | 85 % |
| Eventos por misión | 3 | 6 | 10 |
| Refuerzos por misión | 1 | 3 | 6 |
| Puestos de emboscada | 1 | 2 | 3 |
| Aeronaves por misión | Sin límite | Sin límite | 3 (misión fallida) |

---

## 10. Qué cambia entre misión y entrenamiento

| | Misión | Entrenamiento |
|---|---|---|
| Enemigos | Despliegue completo, sorteado con la semilla | Grupos que reaparecen cerca de ti, del tipo que elijas |
| Objetivo y final | Destruir la base enemiga; se acaba | Sin final; marcador por vehículo |
| Red de alerta, coberturas, apoyo mutuo | Sí | Sí |
| Mando enemigo (reservas, contraataque, repliegue) | Sí | No |
| Refuerzos y eventos dinámicos | Sí | No |
| Emboscadas, tropas propias, Black Hawk | Según el tipo | No |
| Oleadas de cazas | Según el sorteo | Solo con el F-14, un caza tras otro |
| Actitud PASIVA, munición o blindaje infinitos | No | Opcional |
| Tu fuerza del modo Mando | Sí | Sí |
| Misión fallida (difícil) | Sí | No |
| Estrellas y récords | Sí | No (marcador) |
