# Apache · A-10

Juego arcade de ataque aéreo en el navegador, hecho con [three.js](https://threejs.org/). Pilota un **AH-64 Apache**, un **A-10 Thunderbolt II** o un **F-14 Tomcat**, o conduce un **M1A1 Abrams** o un **M2 Bradley**, en misiones combinadas por el desierto, la selva y el Pacífico. En el **modo Mando** diriges una fuerza de 12 unidades desde una vista de estrategia sobre el campo de batalla (experimental: ver spec.md §8.6).

**▶ Jugar:** https://malbot042.github.io/chopper/

Todo lo que hace el juego (aeronaves, armas, enemigos, misiones, modos, controles, opciones…) está descrito en [spec.md](spec.md).

Cómo jugar, con capturas y el teclado del modo Mando: [docs/HOWTO.md](docs/HOWTO.md).

Cómo funcionan las misiones y el entrenamiento, y cómo se comporta cada unidad amiga y enemiga: [docs/MISIONES.md](docs/MISIONES.md).

Ficha de cada vehículo (cómo se maneja, sus cifras y su armamento): [Apache](docs/apache.md), [A-10](docs/a10.md), [F-14](docs/tomcat.md), [M1A1 Abrams](docs/abrams.md) y [M2 Bradley](docs/bradley.md).

## Características

### Vehículos
- **Cinco vehículos jugables:** tres aeronaves (AH-64 Apache, A-10 Thunderbolt II y F-14 Tomcat) y dos blindados (M1A1 Abrams y M2 Bradley), cada uno con su modelo de vuelo o conducción.
- **Arsenal propio de cada uno:** cañón y tres armas (Hydra, Hellfire, racimo, Maverick, MK-82, Sidewinder, Sparrow, Phoenix, el cañón y los misiles de los blindados…), bengalas o humo, rearme y repostaje en la base.
- **Daños, combustible y derribo:** autorrotación del Apache, tren de aterrizaje y postquemador.
- **Relevo de vehículo (T):** cambias a otro de la flota a mitad de misión y el que dejas vuelve solo a la base.
- **Mira del tirador:** la TADS del Apache y la mira de los blindados, con telémetro láser.

### Mundo y misiones
- **Cuatro escenarios:** desierto, selva (con río), Pacífico (una isla con un portaaviones como base) y Ártico (nieve, pinos y lagos helados). Cada mapa se genera con una semilla y nunca es igual: dónde está la base, las curvas de la carretera y las carreteras entre los pueblos, la torre y los depósitos, lomas y montículos, ríos, lagos, costa, pueblos y bosques.
- **Misiones aleatorias:** asalto, rescate de rehenes, ataque (refinería, puesto de mando o convoy) y superioridad aérea. Se sortean las defensas, las oleadas de cazas y el mapa.
- **Objetivos principales y secundarios**, eventos dinámicos, civiles y reglas de enfrentamiento.
- **Valoración con tres estrellas** (cumplida, limpia y completa), récords por escenario y tres dificultades.
- **Escenario destructible:** los árboles caen con los disparos.

### Enemigos y aliados
- **Enemigos de tierra con IA coordinada:** tanques, camiones, antiaéreos, lanzaderas SAM, radar, infantería y helicópteros. Tienen red de alerta, coberturas, refuerzos y un mando enemigo.
- **Cazas Sukhoi** (Su-27, Su-30, Su-35) con maniobras, misiles y aviso de radar (seguimiento y fijado).
- **Aliados:** Black Hawk en los rescates, tropas propias que avanzan, defensa antiaérea de la base y apoyo conjunto entre aeronaves.
- **Modo Mando** (experimental): diriges una fuerza de 12 unidades desde una vista de estrategia.
  - Órdenes encadenadas y actitud (agresiva, defensiva, no disparar).
  - Retirada inteligente y búsqueda de enemigos por tipo.
  - Velocidad ×2.

### Interfaz
- **Cámaras:** cenital, orientada, persecución y piloto en cabina; en los blindados, conductor y jefe. **C** pasa a la siguiente y **Mayús + C** a la anterior. Se puede mirar alrededor con el teclado numérico.
- **HUD de puntería**, panel inferior de instrumentos (armamento, daños, combustible, RWR, radar y minimapa) y avisos por prioridad.
- **HUD de arriba (J):**
  - una brújula horizontal con la base y el punto de referencia;
  - la vista actual;
  - los objetivos de la misión con su cuenta.
- **Visión:** hora del día (amanecer, día, atardecer, noche), visión nocturna, cámara térmica FLIR y meteorología variable (viento y tormenta).
- **Sonido sintetizado** con Web Audio, sin ficheros de audio, y radio.

### Controles y plataforma
- **Teclado reasignable,** mando (Gamepad API) y, en el móvil, una versión sencilla: stick, barra, FUEGO, ARMA y ☰; tu fuerza va sola.
- **Entrenamiento** por vehículo y escenario, y **vuelo libre**.
- **Español e inglés.**
- **Sin conexión:** funciona sin conexión y se puede instalar como aplicación (PWA). No hace falta compilar nada.

## Ejecutar

No hace falta compilar ni instalar nada: abre `index.html` en el navegador. three.js va incluido en `vendor/`, así que funciona sin conexión. Servido por http(s), además se puede instalar como aplicación.

## Desarrollo

Requiere Node.js:

```bash
npm install        # ESLint, Prettier y el hook de git (.githooks)
npm run format     # formatea con Prettier
npm run lint       # revisa con ESLint
npm run check      # las dos comprobaciones y que spec.md esté al día, sin cambiar nada
npm run refs       # regenera en spec.md las referencias al código
```

Si clonas sin `npm install`, activa el hook con `git config core.hooksPath .githooks`.

## Licencia de terceros

three.js 0.180 (`vendor/three.min.js`), licencia MIT.
