// APACHE · A-10 — HUD de combate aéreo del F-14
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ HUD AIRE-AIRE
// Simbología 2D de tamaño fijo en pantalla, como en el HUD de un caza (nada se proyecta en el suelo):
//  · cada caza enemigo, en un cuadrado rojo con su distancia; fuera de la vista, un triángulo rojo en
//    el borde señala hacia dónde girar;
//  · cañón: pipper verde en el punto de adelanto del caza más cercano a la línea de tiro (rojo si la
//    ráfaga va a acertar) o, sin blanco, una cruz en la línea de tiro;
//  · misiles: círculo del buscador (el cono del misil elegido) y rombo «LOCK» sobre el caza fijado.
const airHud = document.createElement('canvas');
airHud.id = 'airHud';
document.body.appendChild(airHud);
const AH = { ctx: airHud.getContext('2d'), w: 0, h: 0, r: 1 };
// toda la simbología en rojo, con contorno negro y brillo para leerse sobre cualquier fondo (y con la
// cámara térmica: index.html deja este lienzo fuera de su filtro). En el punto de mira (la ráfaga va a
// acertar o hay un misil fijado) parpadea y suena un pitido (onTargetCue).
const HUD_OWN = '#ff3b30',
  HUD_RED = '#ff4a3a';
const blinkOn = () => ((performance.now() / 70) | 0) % 2 === 0; // ~7 Hz
// pitido al entrar en el punto de mira y, mientras siga, cada medio segundo; al fijar un misil el primer
// pitido ya lo da weapons.js
const cue = { on: false, next: 0 };
function onTargetCue(on, missile) {
  const now = performance.now();
  if (on && !cue.on) {
    if (!missile) beep(1500, 0.07, 'square', 0.04);
    cue.next = now + 500;
  } else if (on && now >= cue.next) {
    beep(1500, 0.05, 'square', 0.03);
    cue.next = now + 500;
  }
  cue.on = on;
}
const _ah = new THREE.Vector3(),
  _ah2 = new THREE.Vector3();

// punto 3D → pantalla (px CSS); behind: detrás de la cámara
function toScreen(p) {
  _ah.copy(p).project(camera);
  const behind = _ah.z > 1;
  return { nx: _ah.x, ny: _ah.y, behind, x: ((_ah.x + 1) / 2) * AH.w, y: ((1 - _ah.y) / 2) * AH.h };
}
// trazo con borde oscuro para que se lea sobre el cielo claro y sobre el suelo
function hudStroke(ctx, color, width, draw, glow = 0) {
  ctx.beginPath();
  draw();
  ctx.strokeStyle = 'rgba(0,0,0,.6)';
  ctx.lineWidth = width + (glow ? 3 : 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (glow) ((ctx.shadowColor = color), (ctx.shadowBlur = glow));
  ctx.stroke();
  ctx.shadowBlur = 0;
}
// retículo del cañón: anillo con cuatro marcas hacia fuera, punto central y, con un caza cerca, un arco
// exterior que se acorta con la distancia (completo a 0 m, vacío al límite de la mira) con la marca del
// alcance eficaz (450 m). Contorno negro y brillo para leerse sobre el cielo, la arena o la selva.
const SIGHT_R = 20;
function gunSight(ctx, x, y, c, dist) {
  const R = SIGHT_R,
    TAU = Math.PI * 2;
  ctx.lineCap = 'round';
  hudStroke(ctx, c, 2.5, () => ctx.arc(x, y, R, 0, TAU), 6);
  hudStroke(
    ctx,
    c,
    2.5,
    () => {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.moveTo(x + Math.cos(a) * (R + 4), y + Math.sin(a) * (R + 4));
        ctx.lineTo(x + Math.cos(a) * (R + 13), y + Math.sin(a) * (R + 13));
      }
    },
    6,
  );
  // marcas pequeñas cada 30° dentro del anillo
  hudStroke(ctx, c, 1.5, () => {
    for (let i = 0; i < 12; i++) {
      if (i % 3 === 0) continue;
      const a = (i * Math.PI) / 6;
      ctx.moveTo(x + Math.cos(a) * (R - 5), y + Math.sin(a) * (R - 5));
      ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    }
  });
  // punto central con borde
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, TAU);
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, TAU);
  ctx.fillStyle = c;
  ctx.fill();
  if (dist !== null) {
    // arco de distancia desde las 12 en sentido horario, y marca del alcance eficaz
    const f = THREE.MathUtils.clamp(1 - dist / PIPPER_RANGE, 0, 1),
      a0 = -Math.PI / 2,
      Ra = R + 8;
    if (f > 0) hudStroke(ctx, c, 4, () => ctx.arc(x, y, Ra, a0, a0 + f * TAU), 6);
    const ae = a0 + (1 - 450 / PIPPER_RANGE) * TAU;
    hudStroke(ctx, c, 2, () => {
      ctx.moveTo(x + Math.cos(ae) * (Ra - 4), y + Math.sin(ae) * (Ra - 4));
      ctx.lineTo(x + Math.cos(ae) * (Ra + 5), y + Math.sin(ae) * (Ra + 5));
    });
  }
  ctx.lineCap = 'butt';
}
function hudText(ctx, text, x, y, color) {
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawTargetBox(ctx, t) {
  const p = t.group.position,
    s = toScreen(p),
    d = S.pos.distanceTo(p);
  let { nx, ny } = s;
  if (s.behind) ((nx = -nx), (ny = -ny));
  const off = s.behind || Math.abs(nx) > 0.94 || Math.abs(ny) > 0.9;
  if (off) {
    // triángulo en el borde, apuntando hacia el caza (sin tapar el panel de abajo)
    const k = Math.min(0.92 / Math.abs(nx || 1e-6), (ny < 0 ? 0.5 : 0.84) / Math.abs(ny || 1e-6));
    const x = ((nx * k + 1) / 2) * AH.w,
      y = ((1 - ny * k) / 2) * AH.h,
      a = Math.atan2(-ny, nx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fillStyle = HUD_RED;
    ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    hudText(ctx, fmtDist(d), x - Math.cos(a) * 22, y - Math.sin(a) * 22 + 4, HUD_RED);
    return;
  }
  const B = 11;
  hudStroke(ctx, HUD_RED, 2, () => ctx.rect(s.x - B, s.y - B, B * 2, B * 2));
  hudText(ctx, fmtDist(d), s.x, s.y + (t === lockTarget ? 32 : B + 11), HUD_RED);
  if (t === lockTarget) {
    // fijado: rombo alrededor del cuadrado, que parpadea, y LOCK
    if (!blinkOn()) return;
    const R = 21;
    hudStroke(ctx, HUD_RED, 2, () => {
      for (let i = 0; i <= 4; i++) {
        const q = (i * Math.PI) / 2;
        ctx[i ? 'lineTo' : 'moveTo'](s.x + Math.cos(q) * R, s.y + Math.sin(q) * R);
      }
    });
    hudText(ctx, 'LOCK', s.x, s.y - R - 8, HUD_RED);
  }
}

function drawAirHud() {
  const show = F14 && !S.dead && !menuMode && !mapOpen;
  airHud.style.display = show ? 'block' : 'none';
  if (!show) return onTargetCue(false);
  // tamaño del lienzo al de la ventana, nítido en HiDPI
  const r = settings.quality ? Math.min(devicePixelRatio || 1, 1.5) : 1; // en BAJA, a resolución CSS
  if (AH.w !== innerWidth || AH.h !== innerHeight || AH.r !== r) {
    Object.assign(AH, { w: innerWidth, h: innerHeight, r });
    airHud.width = innerWidth * r;
    airHud.height = innerHeight * r;
  }
  const ctx = AH.ctx;
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.clearRect(0, 0, AH.w, AH.h);
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const t of targets) if (t.alive && t.air) drawTargetBox(ctx, t);
  drawAttitudeHold(ctx);
  const air = gunSel ? gunAirTarget(_ah2) : null;
  onTargetCue(gunSel ? !!air?.hit : !!lockTarget, !gunSel);

  if (gunSel) {
    if (air) {
      // pipper en el punto de adelanto, con el arco de distancia al caza
      const s = toScreen(_ah2);
      if (s.behind) return;
      const c = air.hit ? HUD_RED : HUD_OWN,
        d = S.pos.distanceTo(air.t.group.position);
      if (air.hit) ctx.globalAlpha = blinkOn() ? 1 : 0.2; // en el punto de mira: parpadea
      gunSight(ctx, s.x, s.y, c, d);
      // línea del blanco al pipper: hacia dónde llevar el morro
      const ts = toScreen(air.t.group.position);
      const dx = s.x - ts.x,
        dy = s.y - ts.y,
        L = Math.hypot(dx, dy);
      if (!ts.behind && L > 50)
        hudStroke(ctx, c, 1.5, () => {
          ctx.moveTo(ts.x + (dx / L) * 14, ts.y + (dy / L) * 14);
          ctx.lineTo(s.x - (dx / L) * 34, s.y - (dy / L) * 34);
        });
      ctx.globalAlpha = 1;
    } else {
      // sin blanco: el mismo retículo en la línea de tiro, sin arco de distancia
      const s = toScreen(predictGunAt(PIPPER_FREE / BULLET_SPEED, _ah2));
      if (s.behind) return;
      gunSight(ctx, s.x, s.y, HUD_OWN, null);
    }
    return;
  }
  // misil: círculo del buscador centrado en el morro; más amplio cuanto más abierto es su cono
  // (Sidewinder > Sparrow > Phoenix), con un tamaño contenido en pantalla
  const id = ROCKETS[rocketSel].id,
    m = AAM[id];
  if (!m || ammo[id] <= 0) return;
  const s = toScreen(
    _ah2
      .copy(S.pos)
      .addScaledVector(fwd, 600)
      .setY(S.pos.y + Math.sin(S.pitch) * 600),
  );
  if (s.behind) return;
  const R = AH.h * (0.06 + 0.2 * m.cone);
  if (lockTarget) ctx.globalAlpha = blinkOn() ? 1 : 0.2;
  ctx.setLineDash(lockTarget ? [] : [7, 6]);
  hudStroke(ctx, lockTarget ? HUD_RED : HUD_OWN, 1.5, () => ctx.arc(s.x, s.y, R, 0, Math.PI * 2));
  ctx.setLineDash([]);
  hudText(ctx, ROCKETS[rocketSel].name.split(' ')[0], s.x, s.y + R + 12, lockTarget ? HUD_RED : HUD_OWN);
  ctx.globalAlpha = 1;
}

// actitud mantenida (flight.js, attitudeHold): arriba, el alabeo y la subida o bajada que el avión
// conserva aunque se suelten las teclas, y la tecla que lo nivela
function drawAttitudeHold(ctx) {
  if (S.onGround || (!manualOn && !holdRoll && !holdVy)) return;
  const parts = [tr('MANUAL')];
  if (holdRoll) parts.push(`${holdRoll > 0 ? '◄' : '►'} ${Math.round(Math.abs((holdRoll * 180) / Math.PI))}°`);
  if (holdVy) parts.push(`${holdVy > 0 ? '▲' : '▼'} ${Math.round(Math.abs(holdVy))} m/s`);
  parts.push(leveling ? tr('NIVELANDO') : `${keyLabel('level')} ${tr('NIVELAR')}`);
  ctx.font = 'bold 13px ui-monospace, monospace';
  hudText(ctx, parts.join('   '), AH.w / 2, 64, HUD_OWN);
}
