// APACHE · A-10 — Reglas de enfrentamiento: tráfico civil y daños en los pueblos
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ REGLAS DE ENFRENTAMIENTO
// → requirements.md §9.5 Civiles y reglas de enfrentamiento
// Por los pueblos circulan coches civiles (blancos en el minimapa, sin aro rojo) y los pueblos
// no son objetivo. Destruir un coche civil o hacer estallar munición dentro de un pueblo cuenta
// como daño civil: avisa y quita la estrella de misión limpia. Los misiles guiados no fijan coches.
let civHits = 0, // coches civiles destruidos
  collateral = 0, // ataques dentro de un pueblo
  collateralCd = 0;
const CIV_COLORS = ['#d9d6cf', '#3f6fa8', '#a8423a', '#c9b04a', '#5c5f63'];
function makeCar(x, z, color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35 });
  box(1.9, 0.75, 4.2, paint, 0, 0.75, 0, g); // carrocería
  box(1.7, 0.6, 2.1, paint, 0, 1.4, 0.25, g); // habitáculo
  box(1.72, 0.45, 1.9, glassMat, 0, 1.42, 0.25, g);
  for (const s of [-1, 1])
    for (const zz of [-1.35, 1.35]) cyl(0.36, 0.36, 0.3, 10, trackMat, s * 0.95, 0.36, zz, g, 'x');
  box(0.3, 0.14, 0.05, lampMat, -0.6, 0.85, -2.11, g);
  box(0.3, 0.14, 0.05, lampMat, 0.6, 0.85, -2.11, g);
  const t = addTarget(g, x, z, 0, { kind: 'civil', hp: 12, r: 2.1, h: 1.8 });
  t.mark.visible = false; // no es un objetivo: sin aro rojo
  return t;
}
// dos coches por pueblo, dando vueltas por la calle que lo rodea
const civCars = [];
TOWNS.forEach((tw, i) => {
  const hw = tw.hw + 7,
    hd = tw.hd + 7,
    per = 4 * (hw + hd);
  for (let k = 0; k < 2; k++) {
    const c = makeCar(0, 0, CIV_COLORS[(i * 2 + k) % CIV_COLORS.length]);
    Object.assign(c, { loop: { x: tw.x * MX, z: tw.z, hw, hd, per }, s: (per * (k + 0.3 * i)) / 2, dir: k ? 1 : -1 });
    civCars.push(c);
  }
});
// punto del contorno del pueblo a la distancia s (recorrido rectangular)
function loopPoint(l, s, out) {
  s = THREE.MathUtils.euclideanModulo(s, l.per);
  const w = 2 * l.hw,
    d = 2 * l.hd;
  if (s < w) return out.set(l.x - l.hw + s, 0, l.z - l.hd);
  if ((s -= w) < d) return out.set(l.x + l.hw, 0, l.z - l.hd + s);
  if ((s -= d) < w) return out.set(l.x + l.hw - s, 0, l.z + l.hd);
  return out.set(l.x - l.hw, 0, l.z + l.hd - (s - w));
}
const _cv = new THREE.Vector3();
function civiliansStep(dt) {
  collateralCd -= dt;
  for (const c of civCars) {
    if (!c.alive) continue;
    c.s += c.dir * 8 * dt;
    loopPoint(c.loop, c.s, c.group.position);
    loopPoint(c.loop, c.s + c.dir * 3, _cv);
    c.group.rotation.y = Math.atan2(-(_cv.x - c.group.position.x), -(_cv.z - c.group.position.z));
  }
}
civiliansStep(0); // colocarlos antes del primer fotograma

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
