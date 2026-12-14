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
const HUD_GRN = '#6dff7a',
  HUD_RED = '#ff4a3a';
const _ah = new THREE.Vector3(),
  _ah2 = new THREE.Vector3();

// punto 3D → pantalla (px CSS); behind: detrás de la cámara
function toScreen(p) {
  _ah.copy(p).project(camera);
  const behind = _ah.z > 1;
  return { nx: _ah.x, ny: _ah.y, behind, x: ((_ah.x + 1) / 2) * AH.w, y: ((1 - _ah.y) / 2) * AH.h };
}
// trazo con borde oscuro para que se lea sobre el cielo claro y sobre el suelo
function hudStroke(ctx, color, width, draw) {
  ctx.beginPath();
  draw();
  ctx.strokeStyle = 'rgba(0,0,0,.55)';
  ctx.lineWidth = width + 2;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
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
    // fijado: rombo alrededor del cuadrado, que late, y LOCK
    const R = 21 + Math.sin(performance.now() / 110) * 1.5;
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
  if (!show) return;
  // tamaño del lienzo al de la ventana, nítido en HiDPI
  const r = Math.min(devicePixelRatio || 1, 2);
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

  if (gunSel) {
    const air = gunAirTarget(_ah2);
    if (air) {
      // pipper: círculo con punto en el punto de adelanto
      const s = toScreen(_ah2);
      if (s.behind) return;
      const c = air.hit ? HUD_RED : HUD_GRN;
      hudStroke(ctx, c, 2, () => ctx.arc(s.x, s.y, 14, 0, Math.PI * 2));
      ctx.fillStyle = c;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
      // línea del blanco al pipper: hacia dónde llevar el morro
      const ts = toScreen(air.t.group.position);
      const dx = s.x - ts.x,
        dy = s.y - ts.y,
        L = Math.hypot(dx, dy);
      if (!ts.behind && L > 30)
        hudStroke(ctx, c, 1, () => {
          ctx.moveTo(ts.x + (dx / L) * 13, ts.y + (dy / L) * 13);
          ctx.lineTo(s.x - (dx / L) * 15, s.y - (dy / L) * 15);
        });
    } else {
      // cruz del cañón en la línea de tiro
      const s = toScreen(predictGunAt(PIPPER_FREE / BULLET_SPEED, _ah2));
      if (s.behind) return;
      hudStroke(ctx, HUD_GRN, 2, () => {
        for (const [ax, ay] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          ctx.moveTo(s.x + ax * 4, s.y + ay * 4);
          ctx.lineTo(s.x + ax * 11, s.y + ay * 11);
        }
      });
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
  ctx.setLineDash(lockTarget ? [] : [7, 6]);
  hudStroke(ctx, lockTarget ? HUD_RED : HUD_GRN, 1.5, () => ctx.arc(s.x, s.y, R, 0, Math.PI * 2));
  ctx.setLineDash([]);
  hudText(ctx, ROCKETS[rocketSel].name.split(' ')[0], s.x, s.y + R + 12, lockTarget ? HUD_RED : HUD_GRN);
}
