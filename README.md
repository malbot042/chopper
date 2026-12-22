# Apache · A-10

Juego arcade de ataque aéreo en el navegador, hecho con [three.js](https://threejs.org/). Pilota un **AH-64 Apache**, un **A-10 Thunderbolt II** o un **F-14 Tomcat**, o conduce un **M1A1 Abrams** o un **M2 Bradley**, en misiones combinadas por el desierto, la selva, la tundra y el Pacífico. En el **modo Mando** diriges una fuerza de 12 unidades desde una vista de estrategia sobre el campo de batalla (experimental: ver requirements.md §8.6).

**▶ Jugar:** https://malbot042.github.io/chopper/

Todo lo que hace el juego (aeronaves, armas, enemigos, misiones, modos, controles, opciones…) está descrito en [requirements.md](requirements.md).

## Ejecutar

No hace falta compilar ni instalar nada: abre `index.html` en el navegador. three.js va incluido en `vendor/`, así que funciona sin conexión. Servido por http(s), además se puede instalar como aplicación.

## Desarrollo

Requiere Node.js:

```bash
npm install        # ESLint, Prettier y el hook de git (.githooks)
npm run format     # formatea con Prettier
npm run lint       # revisa con ESLint
npm run check      # las dos comprobaciones y que requirements.md esté al día, sin cambiar nada
npm run refs       # regenera en requirements.md las referencias al código
```

Si clonas sin `npm install`, activa el hook con `git config core.hooksPath .githooks`.

## Licencia de terceros

three.js 0.180 (`vendor/three.min.js`), licencia MIT.
