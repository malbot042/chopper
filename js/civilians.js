// APACHE · A-10 — Reglas de enfrentamiento: daños en los pueblos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ REGLAS DE ENFRENTAMIENTO
// → requirements.md §9.5 Civiles y reglas de enfrentamiento
// Los pueblos no son objetivo: hacer estallar munición dentro de uno cuenta como daño civil, avisa y
// quita la estrella de misión limpia. (Ya no hay tráfico civil: los pueblos están evacuados.)
let collateral = 0, // ataques dentro de un pueblo
  collateralCd = 0;
function civiliansStep(dt) {
  collateralCd -= dt;
}

// una explosión de nuestras armas dentro de un pueblo (las llama explode con daño)
function checkCollateral(p) {
  if (!inTown(p.x * MX, p.z, 2) || collateralCd > 0) return;
  collateralCd = 3; // una ráfaga o un racimo cuentan como un solo ataque
  collateral++;
  civilianAlert('¡DAÑOS EN UN PUEBLO! · NO ES UN OBJETIVO');
}
function civilianAlert(text) {
  flashMsg(text, C.red, 3);
  beep(300, 0.35, 'sawtooth', 0.04, 140);
}
