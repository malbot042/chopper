// APACHE · A-10 — HUD de puntería (las tres aeronaves)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ HUD DE PUNTERÍA
// → requirements.md §13.3 HUD de puntería (las tres aeronaves)
// Simbología 2D de tamaño fijo en pantalla, la misma en el Apache, el A-10 y el F-14 (nada se proyecta
// en el suelo):
//  · blancos: cuadrado rojo con su distancia sobre los blancos aéreos y, en ataque a tierra, sobre el
//    objetivo preferente; fuera de la vista, un triángulo rojo en el borde señala hacia dónde girar;
//  · cañón contra un blanco aéreo: retículo en el punto de adelanto, con arco de distancia;
//  · ataque a tierra (Apache, A-10): retículo sobre el punto de impacto real de la ráfaga, rombo sobre
//    el de los cohetes y círculo con línea de caída sobre el de la bomba (weapons.js, aim);
//  · guiados (Hellfire, Maverick, aire-aire): cuadrado con rombo superpuesto y LOCK sobre el fijado;
//    en el F-14, además, el círculo del buscador; sin blanco, el F-14 lleva una cruz en la línea de tiro.
// En el punto de mira (la ráfaga o el arma van a dar en un blanco) la mira parpadea y suena un pitido;
// el fijado de un guiado no parpadea.
const airHud = document.createElement('canvas');
airHud.id = 'airHud';
document.body.appendChild(airHud);
const AH = { ctx: airHud.getContext('2d'), w: 0, h: 0, r: 1 };
// toda la simbología en rojo, con contorno negro y brillo para leerse sobre cualquier fondo (y con la
// cámara térmica: index.html deja este lienzo fuera de su filtro). En el punto de mira suena un pitido
// (onTargetCue); la mira del cañón parpadea si la ráfaga va a acertar; el misil fijado no parpadea:
// cuadrado con rombo superpuesto y LOCK.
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

// cuadrado sobre un punto 3D (centro del blanco) con su distancia; locked: rombo y LOCK; fuera de la
// vista, triángulo en el borde (si edge)
function drawTargetBox(ctx, p, locked, edge = true) {
  const s = toScreen(p),
    d = S.pos.distanceTo(p);
  let { nx, ny } = s;
  if (s.behind) ((nx = -nx), (ny = -ny));
  const off = s.behind || Math.abs(nx) > 0.94 || Math.abs(ny) > 0.9;
  if (off) {
    if (!edge) return false;
    // triángulo en el borde, apuntando hacia el blanco (sin tapar el panel de abajo)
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
    return false;
  }
  const B = 11;
  hudStroke(ctx, HUD_RED, 2, () => ctx.rect(s.x - B, s.y - B, B * 2, B * 2));
  hudText(ctx, fmtDist(d), s.x, s.y + (locked ? 32 : B + 11), HUD_RED);
  if (locked) {
    // fijado: rombo fijo superpuesto al cuadrado, y LOCK (sin parpadeo)
    const R = 21;
    hudStroke(ctx, HUD_RED, 2, () => {
      for (let i = 0; i <= 4; i++) {
        const q = (i * Math.PI) / 2;
        ctx[i ? 'lineTo' : 'moveTo'](s.x + Math.cos(q) * R, s.y + Math.sin(q) * R);
      }
    });
    hudText(ctx, 'LOCK', s.x, s.y - R - 8, HUD_RED);
  }
  return true;
}
const _ahT = new THREE.Vector3();
// centro de un blanco: los de tierra, a media altura
const targetCenter = t =>
  t.air ? _ahT.copy(t.group.position) : _ahT.copy(t.group.position).setY(t.group.position.y + (t.h ?? 2) / 2);
// ¿cae el impacto sobre un blanco enemigo de tierra? (ni civiles ni rehenes)
function groundHit(p, extra) {
  return targets.some(
    t =>
      t.alive &&
      !t.air &&
      t.kind !== 'rehén' &&
      Math.hypot(t.group.position.x - p.x, t.group.position.z - p.z) < (t.r ?? 2) + extra,
  );
}
// línea fina del avión a la mira: por dónde pasa la ráfaga o cae la bomba
function aimLine(ctx, s, c) {
  if (gunner.on) return; // en la vista del tirador, la mira ya es la línea de tiro
  const a = toScreen(S.pos);
  const dx = s.x - a.x,
    dy = s.y - a.y,
    L = Math.hypot(dx, dy);
  if (a.behind || L < 60) return;
  hudStroke(ctx, c, 1, () => {
    ctx.moveTo(a.x + (dx / L) * 24, a.y + (dy / L) * 24);
    ctx.lineTo(s.x - (dx / L) * 34, s.y - (dy / L) * 34);
  });
}
// rombo de los cohetes sobre su punto de impacto
function rocketSight(ctx, x, y, c) {
  const R = 18;
  ctx.lineJoin = 'round';
  hudStroke(
    ctx,
    c,
    2.5,
    () => {
      for (let i = 0; i <= 4; i++) {
        const q = (i * Math.PI) / 2 - Math.PI / 2;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * R, y + Math.sin(q) * R);
      }
    },
    6,
  );
  ctx.fillStyle = c;
  ctx.fillRect(x - 2, y - 2, 4, 4);
}
// círculo de la bomba (con cruz) sobre su punto de impacto
function bombSight(ctx, x, y, c) {
  hudStroke(ctx, c, 2.5, () => ctx.arc(x, y, 14, 0, Math.PI * 2), 6);
  hudStroke(ctx, c, 2, () => {
    ctx.moveTo(x - 22, y);
    ctx.lineTo(x - 8, y);
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + 22, y);
  });
  ctx.fillStyle = c;
  ctx.fillRect(x - 2, y - 2, 4, 4);
}
// → requirements.md §5.7 Transformación en mech (prototipo)
// mira del mech: cuatro esquinas sobre el punto de la mira, la distancia medida y, si el torso está girado,
// cuánto y hacia dónde (en rojo, con un blanco en la mira)
function drawMechSight(ctx) {
  const s = toScreen(mechAimPoint(_ah2));
  if (s.behind) return;
  const c = maim.t ? HUD_RED : HUD_OWN,
    R = 26,
    L = 9;
  hudStroke(
    ctx,
    c,
    2,
    () => {
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        ctx.moveTo(s.x + sx * R, s.y + sy * (R - L));
        ctx.lineTo(s.x + sx * R, s.y + sy * R);
        ctx.lineTo(s.x + sx * (R - L), s.y + sy * R);
      }
    },
    5,
  );
  hudText(ctx, maim.range ? `${Math.round(maim.range)} m` : '— m', s.x, s.y + R + 12, c);
  const tw = Math.round((maim.yaw * 180) / Math.PI);
  if (Math.abs(tw) >= 3) hudText(ctx, `TORSO ${tw > 0 ? '◀' : '▶'} ${Math.abs(tw)}°`, s.x, s.y - R - 12, c);
}
// pipper de adelanto del cañón contra un blanco aéreo (air: gunAirTarget, punto en _ah2)
function drawLeadPipper(ctx, air) {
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
}

// → requirements.md §7.5 Aviso de radar: seguimiento y fijado
// de dónde te siguen con el radar (enemies.js, spike): un arco en un círculo alrededor del centro de
// la pantalla, en la dirección de la amenaza como en el detector (arriba, delante; abajo, detrás).
// Ámbar y fino mientras te sigue, con lo que lleva de fijado; rojo, grueso y parpadeando con LOCK
// al fijarte. Nunca con un misil en el aire contra ti: entonces manda el aviso de misil.
function drawSpikeCue(ctx) {
  if (!spike.lvl || samIncoming()) return;
  const lock = spike.lvl > 1;
  if (lock && ((performance.now() / 150) | 0) % 2) return; // parpadeo a ~3 Hz
  const gp = spike.t.group.position,
    rel = Math.atan2(-(gp.x - S.pos.x), -(gp.z - S.pos.z)) - S.yaw,
    cx = AH.w / 2,
    cy = AH.h / 2,
    R = Math.min(AH.w, AH.h) * 0.36,
    a = -Math.PI / 2 - rel, // ángulo del canvas: arriba es -π/2; rel crece hacia la izquierda
    half = lock ? 0.22 : 0.1 + 0.12 * spike.k,
    col = lock ? HUD_RED : '#ffd76a';
  hudStroke(ctx, col, lock ? 4 : 2, () => ctx.arc(cx, cy, R, a - half, a + half), lock ? 1 : 0);
  const tx = cx + Math.cos(a) * (R - 18),
    ty = cy + Math.sin(a) * (R - 18);
  hudText(ctx, lock ? 'LOCK' : spike.t.fighter ? 'F' : 'S', tx, ty, col);
}

function drawAirHud() {
  const show = !S.dead && !menuMode && !mapOpen && !cmdOpen; // (en la vista de mando, tampoco)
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
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 12px ui-monospace, monospace';

  if (gunner.on) drawGunnerSight(ctx, AH.w, AH.h); // vista del tirador (armor.js; el Apache, tads.js)
  drawSpikeCue(ctx);
  if (mechAiming() && !gunner.on) drawMechSight(ctx); // la mira del mech (mech.js)
  // blancos: los aéreos y, en ataque a tierra, el objetivo preferente y el fijado por el guiado
  for (const t of targets) if (t.alive && t.air) drawTargetBox(ctx, targetCenter(t), t === lockTarget);
  if (!F14) {
    const pref = prefUnits().filter(t => !t.air);
    let seen = false;
    for (const t of pref) seen = drawTargetBox(ctx, targetCenter(t), t === lockTarget, false) || seen;
    const pp = pref.length && !seen ? prefPoint() : null;
    if (pp) drawTargetBox(ctx, _ahT.set(pp.x, groundHeightAt(pp.x, pp.z, 0) + 2, pp.z), false); // triángulo
    if (lockTarget && !lockTarget.air && !pref.includes(lockTarget)) drawTargetBox(ctx, targetCenter(lockTarget), true);
  }

  let on = false;
  if (gunSel) {
    const air = GROUND ? null : gunAirTarget(_ah2); // blindados: el retículo en el punto de impacto
    if (air) {
      drawLeadPipper(ctx, air);
      on = air.hit;
    } else if (F14) {
      // sin blanco: el retículo en la línea de tiro, sin arco de distancia
      const s = toScreen(predictGunAt(PIPPER_FREE / BULLET_SPEED, _ah2));
      if (!s.behind) gunSight(ctx, s.x, s.y, HUD_OWN, null);
    } else if (aim.gun) {
      // ataque a tierra: retículo sobre el punto de impacto de la ráfaga
      const s = toScreen(aim.gun);
      on = groundHit(aim.gun, 1.5);
      if (!s.behind) {
        if (on) ctx.globalAlpha = blinkOn() ? 1 : 0.2;
        aimLine(ctx, s, HUD_OWN);
        gunSight(ctx, s.x, s.y, HUD_OWN, null);
        ctx.globalAlpha = 1;
      }
    }
    return onTargetCue(on, false);
  }
  if (aim.guided) {
    onTargetCue(!!lockTarget, true);
    if (F14) drawSeeker(ctx);
    return;
  }
  // cohetes, racimo o bomba: su punto de impacto
  if (aim.wpn) {
    const s = toScreen(aim.wpn);
    on = groundHit(aim.wpn, aim.bomb ? 5 : 2);
    if (!s.behind) {
      if (on) ctx.globalAlpha = blinkOn() ? 1 : 0.2;
      aimLine(ctx, s, HUD_OWN);
      (aim.bomb ? bombSight : rocketSight)(ctx, s.x, s.y, HUD_OWN);
      ctx.globalAlpha = 1;
    }
  }
  onTargetCue(on, false);
}
// F-14: círculo del buscador centrado en el morro; más amplio cuanto más abierto es el cono del misil
// (Sidewinder > Sparrow > Phoenix), con un tamaño contenido en pantalla
function drawSeeker(ctx) {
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
  hudStroke(ctx, lockTarget ? HUD_RED : HUD_OWN, 1.5, () => ctx.arc(s.x, s.y, R, 0, Math.PI * 2));
  ctx.setLineDash([]);
  hudText(ctx, ROCKETS[rocketSel].name.split(' ')[0], s.x, s.y + R + 12, lockTarget ? HUD_RED : HUD_OWN);
}
