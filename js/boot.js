// =============================================================================
//  APACHE · A-10 — ataque aéreo arcade en vista cenital (three.js)
// → requirements.md §2 Plataforma y requisitos técnicos · §19 Sin conexión e instalación
// =============================================================================
//
//  El juego está repartido en js/*.js, uno o dos de estos apartados por fichero, cargados en este
//  orden desde index.html (busca las cabeceras "// ===="):
//
//    1. Ajustes guardados y calidad gráfica      11. Fuego enemigo y blindaje del jugador
//    2. Render, escena, luces                    12. Objetivos secundarios, rehenes y base propia
//    3. Escenarios y misiones (datos)            13. Armas: cañón, cohetes, misiles, bombas
//    4. Terreno: suelo, agua, pista, pueblo,     14. Cámara
//       rocas y vegetación (instanciadas)        15. HUD inferior y minimapa
//    5. Aeronaves: modelos Apache y A-10         16. Hora del día, calidad, luces de noche
//    6. Entrada (teclado)                        17. Menús: principal, pausa, opciones, fichas
//    7. Vuelo arcade (Apache y A-10)             18. Objetivos de misión (tecla O), fin de misión
//    8. Audio sintetizado (Web Audio)            19. Bucle principal (paso fijo de 1/120 s)
//    9. Partículas (fuego y humo)
//   10. Objetivos enemigos: tanques, camiones, antiaéreos, soldados
//
//  Rendimiento (GPU): vegetación y rocas en InstancedMesh por zonas de 400 m (se descartan fuera de
//  cámara), plano lejano ajustado a cada vista, luces apagadas ocultas, sin redibujar en pausa, y un
//  ajuste de calidad (resolución interna y mapa de sombras) en Opciones.
//
//  Parámetros de URL (los pone el menú y recarga la página):
//    #m=<misión>&a=<apache|a10>     sin #m se muestra el menú principal
//
//  Unidades: 1 unidad ≈ 1,5 m en los modelos; distancias del mapa en metros de juego.
//  Ejes: el morro de las aeronaves apunta a -Z (norte). La base propia está al sur (+Z).
//
//  Son scripts clásicos (no módulos) para que funcione abriendo index.html con file://: comparten
//  el ámbito global, así que una constante o función de un fichero se usa en los siguientes.
//  Lo que se ejecuta al cargar solo puede usar lo definido en ficheros anteriores.
//  three.js va incluido en vendor/three.min.js (global THREE), así que no hace falta conexión.
//  Servido por http(s), sw.js guarda todo en caché para poder jugar sin conexión (y la página se
//  puede instalar como aplicación).
'use strict';

if (!window.THREE) {
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div style="position:fixed;inset:0;display:grid;place-items:center;color:#ffd76a;font:16px ui-monospace,monospace;text-align:center">
    No se pudo cargar three.js.<br>Falta vendor/three.min.js.</div>`,
  );
}
// manifiesto (instalar como aplicación) y caché sin conexión: solo servido por http(s), no con file://
if (location.protocol.startsWith('http')) {
  document.head.insertAdjacentHTML('beforeend', '<link rel="manifest" href="manifest.webmanifest">');
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () =>
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('sin modo offline:', err)),
  );
}
