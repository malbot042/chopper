// APACHE · A-10 — Cuadro de mandos: detector de amenazas, radar del F-14, gases, viento y alcance
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ DETECTOR DE AMENAZAS (RWR)
// → spec.md §13.1 Panel inferior
// Círculo con la aeronave en el centro y el morro arriba: cada amenaza en su dirección y, cuanto más
// cerca, más hacia dentro. Letras: S lanzador SAM, A antiaéreo, F caza, H helicóptero, M misil que viene
// a por ti. Atenuadas si solo te ven; brillantes y con rombo si te tienen a tiro (o el caza va a por ti);
// los misiles, en rojo y parpadeando, con una línea hasta el centro. El que te sigue con el radar para
// lanzar (enemies.js, spike) lleva un cuadrado: ámbar mientras te sigue, rojo y parpadeando al fijarte,
// con una línea discontinua hasta el centro; abajo, TRK o LOCK.
// el radar solo lo lleva el F-14: en los demás vehículos se oculta su lienzo y el panel se reajusta
const radarEl = $('radar');
let RWR_RANGE;
onVehicle(() => {
  radarEl.style.display = F14 ? '' : 'none';
  fitPanel();
  RWR_RANGE = F14 ? 3000 : 1600;
});
const RWC = hiDPI($('rwr'));
const RWR_COL = '#8fe07a',
  RWR_HOT = '#ffd76a';
// amenazas que el detector ve ahora: { x, z, d, sym, hot, missile }
function rwrContacts() {
  const out = [];
  if (S.dead) return out;
  const nr = sightR(),
    safe = Math.hypot(S.pos.x - BASE.x, S.pos.z - BASE.z) < SAFE_RADIUS;
  for (const t of targets) {
    if (!t.alive) continue;
    const gp = t.group.position,
      d = Math.hypot(gp.x - S.pos.x, gp.y - S.pos.y, gp.z - S.pos.z);
    let sym, hot;
    if (t.fighter) {
      if (d > RWR_RANGE) continue;
      sym = 'F';
      hot = (t.mode === 'attack' || t.mode === 'yoyo') && d < 1400; // el yo-yo alto también es ataque
    } else if (t.kind === 'sam') {
      if (d > 900) continue;
      sym = 'S';
      hot = !safe && t.tracking; // la misma condición con la que dispara (enemies.js)
    } else if (t.kind === 'antiaéreo') {
      if (d > 260 || t.silent) continue; // en emboscada, con el radar apagado, no se le ve
      sym = 'A';
      hot = !safe && t.tracking;
    } else if (t.kind === 'helicóptero') {
      if (d > 500) continue;
      sym = 'H';
      hot = !safe && d < 320 * nr;
    } else continue;
    const lock = spikers.get(t) ?? 0;
    out.push({ x: gp.x, z: gp.z, d, sym, hot: hot || lock > 0, missile: false, lock });
  }
  for (const m of samMissiles)
    if (!m.tgt && !m.lost)
      out.push({ x: m.pos.x, z: m.pos.z, d: m.pos.distanceTo(S.pos), sym: 'M', hot: !m.decoy, missile: true });
  return out;
}
// del mundo al círculo: el morro arriba; r según la raíz de la distancia (más detalle cerca)
function rwrPoint(x, z, d, cx, cy, R) {
  const rel = Math.atan2(-(x - S.pos.x), -(z - S.pos.z)) - S.yaw,
    r = 9 + (R - 9) * Math.min(1, Math.sqrt(d / RWR_RANGE));
  return [cx - Math.sin(rel) * r, cy - Math.cos(rel) * r];
}
function drawRwr() {
  const { ctx, w, h } = RWC,
    cx = w / 2,
    cy = h / 2,
    R = h / 2 - 4,
    blink = Math.sin(performance.now() / 90) > 0;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143,224,122,.3)';
  ctx.lineWidth = 1;
  for (const f of [0.5, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 9 + (R - 9) * Math.sqrt(f), 0, 7);
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.moveTo(cx + Math.sin(a) * (R - 3), cy - Math.cos(a) * (R - 3));
    ctx.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R);
  }
  ctx.stroke();
  // la aeronave en el centro
  ctx.fillStyle = 'rgba(143,224,122,.7)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 5);
  ctx.lineTo(cx + 4, cy + 4);
  ctx.lineTo(cx - 4, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(143,224,122,.55)';
  ctx.fillText('RWR', 2, 6);
  const list = rwrContacts();
  let hot = 0;
  ctx.textAlign = 'center';
  ctx.font = 'bold 10px ui-monospace, monospace';
  for (const c of list) {
    const [x, y] = rwrPoint(c.x, c.z, c.d, cx, cy, R);
    if (c.hot) hot++;
    if (c.missile) {
      if (c.hot && !blink) continue;
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }
    const col = c.missile || c.lock > 1 ? C.red : c.hot ? RWR_HOT : 'rgba(143,224,122,.6)';
    if (c.lock) {
      // te sigue (ámbar) o te ha fijado (rojo, parpadeando): cuadrado y línea discontinua al centro
      const lc = c.lock > 1 ? C.red : RWR_HOT;
      if (c.lock < 2 || blink) {
        ctx.strokeStyle = lc;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 8, y - 8, 16, 16);
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (c.hot && !c.missile) {
      // rombo: te tiene a tiro
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 8, y);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,.8)';
    ctx.fillText(c.sym, x + 1, y + 1);
    ctx.fillStyle = col;
    ctx.fillText(c.sym, x, y);
  }
  if (hot) {
    ctx.font = 'bold 8px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = list.some(c => c.missile && c.hot) ? C.red : RWR_HOT;
    ctx.fillText(hot, w - 3, 6);
  }
  // abajo: TRK (te siguen) o LOCK (te han fijado, parpadeando)
  if (spike.lvl && (spike.lvl < 2 || blink)) {
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = spike.lvl > 1 ? C.red : RWR_HOT;
    ctx.fillText(spike.lvl > 1 ? 'LOCK' : 'TRK', cx, h - 7);
  }
  ctx.fillStyle = RWR_COL;
  ctx.textAlign = 'left';
}

// ================================================================ RADAR DEL F-14
// → spec.md §13.1 Panel inferior
// Abanico de ±60° por delante, hasta 3 km: cada caza enemigo con su rumbo y su altura relativa (en
// decenas de metros, + por encima), el fijado en rojo con un aro, el arco del alcance del misil elegido
// (con su cono) o el del cañón (450 m) y un haz que barre.
const RD = hiDPI(radarEl),
  RADAR_R = 3000,
  RADAR_FOV = Math.PI / 3;
function drawRadar() {
  if (!F14) return;
  const { ctx, w, h } = RD,
    ox = w / 2,
    oy = h - 5,
    R = h - 12,
    now = performance.now();
  ctx.clearRect(0, 0, w, h);
  const wedge = (r, a0, a1) => {
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.arc(ox, oy, r, -Math.PI / 2 + a0, -Math.PI / 2 + a1);
    ctx.closePath();
  };
  wedge(R, -RADAR_FOV, RADAR_FOV);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(143,224,122,.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (const f of [1 / 3, 2 / 3]) {
    ctx.beginPath();
    ctx.arc(ox, oy, R * f, -Math.PI / 2 - RADAR_FOV, -Math.PI / 2 + RADAR_FOV);
    ctx.stroke();
  }
  // haz que barre de un lado a otro
  const sweep = Math.sin(now / 700) * RADAR_FOV;
  ctx.strokeStyle = 'rgba(143,224,122,.5)';
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox + Math.sin(sweep) * R, oy - Math.cos(sweep) * R);
  ctx.stroke();
  // alcance del arma elegida
  const id = ROCKETS[rocketSel].id,
    m = !safeSel && !gunSel && AAM[id],
    reach = m ? m.range : 450;
  if (reach < RADAR_R) {
    const rr = (reach / RADAR_R) * R,
      cone = m ? Math.min(RADAR_FOV, m.cone) : RADAR_FOV;
    ctx.strokeStyle = 'rgba(255,215,106,.7)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(ox, oy, rr, -Math.PI / 2 - cone, -Math.PI / 2 + cone);
    ctx.stroke();
    if (m) {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox - Math.sin(cone) * rr, oy - Math.cos(cone) * rr);
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.sin(cone) * rr, oy - Math.cos(cone) * rr);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(143,224,122,.55)';
  ctx.fillText(`RDR ${RADAR_R / 1000} km`, 2, 6);
  if (S.dead) return;
  // contactos
  for (const t of targets) {
    if (!t.alive || !t.air) continue;
    const gp = t.group.position,
      dx = gp.x - S.pos.x,
      dz = gp.z - S.pos.z,
      d = Math.hypot(dx, dz);
    if (d > RADAR_R) continue;
    const rel = -(Math.atan2(-dx, -dz) - S.yaw); // a la derecha, positivo
    const a = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (Math.abs(a) > RADAR_FOV) continue;
    const r = (d / RADAR_R) * R,
      x = ox + Math.sin(a) * r,
      y = oy - Math.cos(a) * r,
      locked = t === lockTarget,
      col = locked ? C.red : t.fighter ? RWR_HOT : RWR_COL;
    ctx.fillStyle = col;
    ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
    // rumbo del blanco (relativo al nuestro)
    const hd = t.yaw !== undefined ? -(t.yaw - S.yaw) : null;
    if (hd !== null) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(hd) * 8, y - Math.cos(hd) * 8);
      ctx.stroke();
    }
    if (locked) {
      ctx.strokeStyle = C.red;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, 7);
      ctx.stroke();
    }
    const dAlt = Math.round((gp.y - S.pos.y) / 10);
    ctx.fillStyle = col;
    ctx.font = '7px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${dAlt > 0 ? '+' : ''}${dAlt}`, x + 5, y + 4);
  }
}

// ================================================================ GASES Y POSTQUEMADOR (aviones)
// → spec.md §13.1 Panel inferior
// Aviones: la barra es la palanca de gases (S.throttle, de ralentí a fondo), no la velocidad: subir o
// picar no la mueve; con el motor dañado, raya roja en la potencia que da; «AB» en naranja con el
// postquemador (R con la palanca a fondo). En el Apache, la barra es su velocidad horizontal y la flecha
// el avance pedido (W/S, en medio mantiene), sin «AB».
function drawThrottle(ctx, x, h) {
  const top = 14,
    bot = h - 16,
    H = bot - top,
    bx = x + 12,
    vTop = PLANE ? 1 : P.maxSpeed,
    yAt = v => bot - (H * Math.min(v, vTop)) / vTop,
    v = PLANE ? (S.throttle ?? 0) : Math.hypot(S.vel.x, S.vel.z); // aviones: la palanca; Apache: su velocidad
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(tr('POT'), x + 15, 5); // potencia: la palanca de gases (no es el combustible)
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(bx, top, 8, H);
  const abk = ab.k;
  ctx.fillStyle = abk > 0.1 ? '#ff9a3a' : C.yel;
  ctx.fillRect(bx, yAt(v), 8, bot - yAt(v));
  const mark = (v, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(bx - 1, yAt(v) - 0.5, 10, 1.5);
  };
  if (engine() < 1) mark(vTop * engine(), C.red);
  // flecha: aviones, a la altura de la palanca; Apache, del avance pedido (en medio mantiene)
  const ly = PLANE ? yAt(v) : top + H / 2 - (throttleIn * H) / 2;
  ctx.fillStyle = C.txt;
  if (!PLANE) ctx.fillRect(x + 1, top + H / 2 - 0.5, 9, 1); // punto medio
  ctx.beginPath();
  ctx.moveTo(x + 10, ly);
  ctx.lineTo(x + 3, ly - 4);
  ctx.lineTo(x + 3, ly + 4);
  ctx.closePath();
  ctx.fill();
  // postquemador (el Apache no tiene)
  if (!PLANE) return;
  ctx.font = 'bold 9px ui-monospace, monospace';
  if (abk > 0.1) {
    ctx.shadowColor = '#ff7a2a';
    ctx.shadowBlur = 6 * abk;
    ctx.fillStyle = '#ffb050';
  } else ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillText('AB', x + 15, h - 6);
  ctx.shadowBlur = 0;
}

// ================================================================ COMBUSTIBLE (las tres aeronaves)
// → spec.md §13.1 Panel inferior · §5.5 Combustible
// Recuadro estrecho con «COMB», una barra vertical con el combustible que queda, el porcentaje y, debajo,
// la autonomía al gasto actual (min:s; --:-- en la base): verde,
// ámbar por debajo de FUEL_LOW y rojo parpadeando por debajo de FUEL_CRIT (y vacío). Raya en FUEL_LOW.
function drawFuelGauge(ctx, x, h) {
  const w = 34,
    f = Math.max(0, S.fuel),
    blink = Math.sin(performance.now() / 120) > 0,
    crit = f < FUEL_CRIT,
    col = crit ? C.red : f < FUEL_LOW ? '#ffb84a' : C.grn;
  ctx.fillStyle = crit && blink ? 'rgba(255,90,74,.18)' : 'rgba(0,0,0,.3)';
  ctx.strokeStyle = crit ? C.red : 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, 4.5, w - 1, h - 9, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(tr('COMB'), x + w / 2, 13);
  const top = 21,
    bot = h - 30,
    H = bot - top,
    bx = x + w / 2 - 5;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(bx, top, 10, H);
  if (!crit || blink || f <= 0) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, bot - H * f, 10, H * f);
  }
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  ctx.fillRect(bx - 2, bot - H * FUEL_LOW - 0.5, 14, 1); // reserva
  ctx.font = 'bold 9px ui-monospace, monospace';
  ctx.fillStyle = col;
  ctx.fillText(`${Math.ceil(f * 100)}%`, x + w / 2, h - 22);
  // autonomía al gasto actual (min:s)
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = fuelTime() === null ? C.dim : col;
  ctx.fillText(fuelTimeText(), x + w / 2, h - 11);
}

// ================================================================ TREN DE ATERRIZAJE (aviones)
// → spec.md §13.1 Panel inferior
// Recuadro estrecho (el ancho del de combustible) a la derecha de los gases: «TREN», tres luces pequeñas
// en el sitio de las ruedas (morro arriba, principales abajo) y el estado: ABAJO en verde, ARRIBA en
// gris, ↓ / ↑ en ámbar parpadeando mientras se mueve; con el aviso de tren arriba en la aproximación,
// ARRIBA y todo en rojo parpadeando. El Apache tiene tren fijo: siempre en verde, con «FIJO».
function drawGearPanel(ctx, x, h) {
  if (GROUND) return drawGunReady(ctx, x, h); // blindados: el cañón principal o el TOW (armor.js)
  const w = 34,
    blink = Math.sin(performance.now() / 120) > 0,
    warn = gearWarning(),
    moving = gear.k > 0 && gear.k < 1,
    col = warn ? C.red : gear.k >= 1 ? C.grn : moving ? '#ffb84a' : 'rgba(233,228,207,.55)',
    lit = warn ? blink : moving ? blink : gear.k >= 1;
  ctx.fillStyle = warn && blink ? 'rgba(255,90,74,.18)' : 'rgba(0,0,0,.3)';
  ctx.strokeStyle = warn ? C.red : gear.k >= 1 ? 'rgba(143,224,122,.6)' : 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, 4.5, w - 1, h - 9, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(tr('TREN'), x + w / 2, 13);
  // las tres ruedas: morro arriba, principales abajo
  const cx = x + w / 2,
    cy = h / 2;
  for (const [dx, dy] of [
    [0, -7],
    [-7, 5],
    [7, 5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 3.5, 0, 7);
    ctx.fillStyle = lit ? col : 'rgba(0,0,0,.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.stroke();
  }
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = col;
  const state = !PLANE ? 'FIJO' : warn || gear.k <= 0 ? 'ARRIBA' : gear.k >= 1 ? 'ABAJO' : gear.down ? '↓' : '↑';
  ctx.fillText(tr(state), cx, h - 12);
}

// ================================================================ VIENTO (junto a la brújula y en el minimapa)
// flecha hacia donde empuja el viento, centrada en (x, y); rot: giro de la rosa; k: tamaño
function windArrow(ctx, x, y, rot, k) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(wind.x, -wind.z) + rot); // 0 = hacia el norte
  ctx.scale(k, k);
  ctx.strokeStyle = ctx.fillStyle = '#9fe2ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(0, -3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(3.5, -2);
  ctx.lineTo(-3.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
// → spec.md §13.1 Panel inferior
// Recuadro estrecho (el ancho del de combustible) a la derecha de la brújula: «VIENTO», la flecha, orientada
// como la rosa (norte arriba o girando con la cámara), y la fuerza en m/s; en calma, «0» sin flecha.
function drawWindGauge(ctx, x, h) {
  const w = 34,
    cx = x + w / 2,
    cy = h / 2 - 2,
    calm = WX.speed < 2;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.strokeStyle = 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, 4.5, w - 1, h - 9, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillStyle = C.dim;
  ctx.fillText(tr('VIENTO'), cx, 13);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, 7);
  ctx.fill();
  if (calm) {
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.fillText('0', cx, cy);
  } else windArrow(ctx, cx, cy, camMode ? camYaw : 0, 1.7);
  ctx.font = 'bold 9px ui-monospace, monospace';
  ctx.fillStyle = '#9fe2ff';
  ctx.fillText(Math.round(WX.speed), cx, h - 22);
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.fillText('m/s', cx, h - 11);
}
// → spec.md §13.1 Panel inferior
// Arriba a la derecha del minimapa: flecha hacia donde empuja el viento (norte arriba) y su fuerza.
function drawWind(ctx, MM) {
  const s = WX.speed,
    x = MM - 12,
    y = 13;
  ctx.save(); // sin tocar la alineación del texto del minimapa
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, 7);
  ctx.fill();
  ctx.font = 'bold 7px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (s < 2) {
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.fillText('0', x, y);
  } else windArrow(ctx, x, y, 0, 1);
  ctx.fillStyle = '#9fe2ff';
  ctx.fillText(`${Math.round(s)} m/s`, x - 2, y + 15);
  ctx.restore();
}

// ================================================================ ALCANCE DEL ARMA (en la cámara del blanco)
// → spec.md §13.1 Panel inferior
// Barra vertical a la derecha de la imagen: distancia al blanco (triángulo) frente a la franja verde en
// que el arma elegida le alcanza. Guiados y aire-aire: su alcance de fijado; cañón contra aviones: 450 m
// eficaces; cañón contra tierra, cohetes y bomba: donde caen ahora (raya amarilla), con margen. Debajo,
// «EN ALCANCE» o lo que falta (o sobra); con la bomba, su tiempo de caída.
function weaponEnvelope(t) {
  if (safeSel) return null;
  const id = gunSel ? 'gun' : ROCKETS[rocketSel].id,
    m = AAM[id];
  if (m) return t.air ? { min: 60, max: m.range } : null;
  if (id === 'hellfire') {
    if (t.air) return null;
    return { min: 8, max: tadsOn() ? 1500 : GUIDED_RANGE };
  }
  if (id === 'gun' && t.air) return { min: 0, max: 450 };
  if (F14) return id === 'gun' ? { min: 0, max: 450 } : null;
  // no guiados: el punto de impacto de ahora
  const p = id === 'gun' ? aim.gun : aim.wpn;
  if (!p) return null;
  const at = Math.hypot(p.x - S.pos.x, p.z - S.pos.z),
    tol = id === 'bomb' ? 14 : id === 'gun' ? 10 : 12;
  return { min: at - tol, max: at + tol, impact: at, horiz: true };
}
function drawRangeCue(ctx, w, h, t, dist) {
  const env = weaponEnvelope(t),
    gp = t.group.position,
    d = env?.horiz ? Math.hypot(gp.x - S.pos.x, gp.z - S.pos.z) : dist;
  const x = w - 9,
    top = 20,
    bot = h - 30,
    full = Math.max(400, (env?.max ?? 0) * 1.6, d * 1.15),
    yAt = v => bot - ((bot - top) * THREE.MathUtils.clamp(v, 0, full)) / full;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(x, top, 4, bot - top);
  let txt, col;
  if (env) {
    ctx.fillStyle = 'rgba(143,224,122,.75)';
    ctx.fillRect(x, yAt(env.max), 4, yAt(Math.max(0, env.min)) - yAt(env.max));
    if (env.impact !== undefined) {
      ctx.fillStyle = C.yel;
      ctx.fillRect(x - 3, yAt(env.impact) - 0.75, 10, 1.5);
    }
    const inside = d >= env.min && d <= env.max;
    txt = inside
      ? tr('EN ALCANCE')
      : d > env.max
        ? `${tr('ACÉRCATE')} ${fmtDist(d - env.max)}`
        : `${tr('ALÉJATE')} ${fmtDist(env.min - d)}`;
    col = inside ? C.grn : TGP_COL;
  } else {
    txt = tr(safeSel ? 'SIN ARMA' : 'ARMA NO VÁLIDA'); // p. ej. aire-aire contra tierra
    col = 'rgba(207,238,192,.6)';
  }
  // el blanco: triángulo a su distancia
  const ty = yAt(d);
  ctx.fillStyle = col === C.grn ? C.grn : TGP_COL;
  ctx.beginPath();
  ctx.moveTo(x - 1, ty);
  ctx.lineTo(x - 6, ty - 3.5);
  ctx.lineTo(x - 6, ty + 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  let line = txt;
  if (!gunSel && ROCKETS[rocketSel].id === 'bomb' && !F14) {
    const tf = (2 + Math.sqrt(4 + 44 * Math.max(0, S.pos.y - terrainH(S.pos.x, S.pos.z) - 0.8))) / 22; // la misma caída que weapons.js
    line += ` · ${tr('CAÍDA')} ${tf.toFixed(1).replace('.', ',')} s`;
  }
  tgpText(ctx, line, w / 2, h - 30, col, 'center');
}
