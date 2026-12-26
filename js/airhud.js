// APACHE · A-10 — HUD de puntería (las tres aeronaves)
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ HUD DE PUNTERÍA
// → requirements.md §13.3 HUD de puntería (las tres aeronaves)
// Simbología 2D de tamaño fijo en pantalla, la misma en el Apache, el A-10 y el F-14 (nada se proyecta
// en el suelo):
//  · blancos: cuadrado rojo con su distancia sobre los blancos aéreos y, en ataque a tierra, sobre el
//    fijado por el guiado; fuera de la vista, un triángulo rojo en el borde señala hacia dónde girar;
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
// → requirements.md §5.7 Transformación en mech (oculta)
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
  drawTopHud(ctx); // brújula, vista y objetivos (J)
  drawTags(ctx); // etiquetas de los enemigos (J; Mayús + J, el filtro)
  drawDesig(ctx); // el objetivo designado (Tab, o N en el mapa: mapwin.js)
  drawHitMarks(ctx); // impacto confirmado
  drawMissileWarn(ctx); // misiles contra ti
  drawWaypoint(ctx); // el punto de referencia (M en tu mapa)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 12px ui-monospace, monospace';

  if (gunner.on) drawGunnerSight(ctx, AH.w, AH.h); // vista del tirador (armor.js; el Apache, tads.js)
  drawSpikeCue(ctx);
  if (mechAiming() && !gunner.on) drawMechSight(ctx); // la mira del mech (mech.js)
  // blancos: los aéreos y, en ataque a tierra, el fijado por el guiado
  for (const t of targets) if (t.alive && t.air) drawTargetBox(ctx, targetCenter(t), t === lockTarget);
  if (!F14 && lockTarget && !lockTarget.air) drawTargetBox(ctx, targetCenter(lockTarget), true);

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

// ---- HUD de arriba: brújula y objetivos (J) ----
// → requirements.md §13.3 HUD de puntería (las tres aeronaves)
// Arriba en el centro, una brújula horizontal como la de muchos juegos: 120° alrededor de hacia donde mira
// la cámara, con N, NE, E… y los grados cada 15°, el rumbo en el centro y dos marcas: la base (o el parque
// de los blindados), verde, y el punto de referencia, turquesa, cada una con su distancia (fuera de la
// brújula, en su borde, con una flecha): siempre, en todos los modos. Arriba a la derecha, los objetivos
// de la misión con su cuenta: J los enciende y los apaga (se guarda). Los avisos bajan un poco (body.top-hud)
settings.topHud ??= true;
const COMPASS_SPAN = 120, // grados que se ven
  COMPASS_ES = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
  COMPASS_EN = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const _thd = new THREE.Vector3();
const bearingTo = (x, z) => ((Math.atan2(x - S.pos.x, -(z - S.pos.z)) * 180) / Math.PI + 360) % 360;
function toggleTopHud() {
  settings.topHud = !settings.topHud;
  saveSettings();
  flashMsg(settings.topHud ? 'HUD DE OBJETIVOS' : 'HUD DE OBJETIVOS APAGADO', C.yel, 1.2, false);
}
function drawTopHud(ctx) {
  const on = !!MISSION; // (la brújula, siempre; J solo quita los objetivos)
  document.body.classList.toggle('top-hud', on);
  if (!on) return;
  ctx.save();
  const W = Math.min(560, AH.w * 0.5),
    cx = AH.w / 2,
    x0 = cx - W / 2,
    y0 = 6,
    H = 30,
    k = W / COMPASS_SPAN;
  camera.getWorldDirection(_thd);
  const hdg = ((Math.atan2(_thd.x, -_thd.z) * 180) / Math.PI + 360) % 360;
  const rel = a => ((a - hdg + 540) % 360) - 180; // −180…180 respecto al centro
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.roundRect(x0 - 8, y0, W + 16, H, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.rect(x0 - 8, y0, W + 16, H + 40);
  ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const names = isEN() ? COMPASS_EN : COMPASS_ES;
  for (let a = Math.ceil((hdg - COMPASS_SPAN / 2) / 5) * 5; a <= hdg + COMPASS_SPAN / 2; a += 5) {
    const x = cx + (a - hdg) * k,
      n = ((a % 360) + 360) % 360,
      card = n % 45 === 0,
      fade = 1 - Math.abs(a - hdg) / (COMPASS_SPAN / 2);
    ctx.globalAlpha = 0.35 + 0.65 * fade;
    ctx.fillStyle = card ? '#ffd76a' : '#e8f0e8';
    ctx.fillRect(x - 0.5, y0 + 2, 1, card ? 9 : n % 15 === 0 ? 6 : 3);
    if (card) {
      ctx.font = `bold ${n % 90 === 0 ? 14 : 11}px ui-monospace, monospace`;
      hudText(ctx, names[n / 45], x, y0 + 20, n === 0 ? '#ff6a5a' : '#ffd76a');
    } else if (n % 15 === 0) {
      ctx.font = '10px ui-monospace, monospace';
      hudText(ctx, String(n), x, y0 + 20, '#cfd8cf');
    }
  }
  ctx.globalAlpha = 1;
  // marcas: la base (o el parque) y el punto de referencia; fuera de la vista, en el borde con una flecha
  const mark = (x, z, col, sym, big = false) => {
    const r = rel(bearingTo(x, z)),
      out = Math.abs(r) > COMPASS_SPAN / 2,
      mx = cx + THREE.MathUtils.clamp(r, -COMPASS_SPAN / 2, COMPASS_SPAN / 2) * k,
      d = Math.hypot(x - S.pos.x, z - S.pos.z);
    ctx.font = `bold ${big ? 17 : 13}px ui-monospace, monospace`;
    hudText(ctx, out ? (r < 0 ? `◀${sym}` : `${sym}▶`) : sym, mx, y0 + 9, col);
    ctx.font = 'bold 10px ui-monospace, monospace';
    hudText(ctx, fmtDist(d), mx, y0 + H + 8, col);
  };
  const home = GROUND ? DEPOT : BASE,
    back = needHome(),
    pulse = back && Math.floor(performance.now() / 350) % 2;
  mark(home.x, home.z, pulse ? '#ffffff' : '#7ee07e', '⌂', back);
  if (waypoint) mark(waypoint.x, waypoint.z, WP_COL, '◎'); // el punto de referencia (mapwin.js)
  const dg = desigUnit(); // el objetivo designado (mapwin.js)
  if (dg) mark(dg.group.position.x, dg.group.position.z, DESIG_COL, '◆');
  // el rumbo, en el centro
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(cx - 6, y0 + H);
  ctx.lineTo(cx + 6, y0 + H);
  ctx.lineTo(cx, y0 + H - 7);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px ui-monospace, monospace';
  hudText(ctx, String(Math.round(hdg) % 360).padStart(3, '0'), cx, y0 + H + 22, '#ffd76a');
  // vuelta a la base: por qué, a cuánto, el rumbo y el tiempo a la velocidad de ahora
  if (back) {
    const d = Math.hypot(home.x - S.pos.x, home.z - S.pos.z),
      v = Math.hypot(S.vel.x, S.vel.z),
      eta = v > 3 ? Math.round(d / v) : null,
      brg = String(Math.round(bearingTo(home.x, home.z)) % 360).padStart(3, '0');
    ctx.font = 'bold 12px ui-monospace, monospace';
    hudText(
      ctx,
      `⌂ ${tr(back)} · ${fmtDist(d)} · ${tr('RUMBO')} ${brg}°${eta != null ? ` · ${Math.floor(eta / 60)}:${String(eta % 60).padStart(2, '0')}` : ''}`,
      cx,
      y0 + H + 40,
      '#7ee07e',
    );
  }
  // la vista en la que estás, a la izquierda de la brújula (C la cambia; Mayús, hacia atrás)
  ctx.textAlign = 'right';
  ctx.font = 'bold 10px ui-monospace, monospace';
  hudText(ctx, `${tr('VISTA')} · ${keyLabel('cam')}`, x0 - 16, y0 + 9, '#cfd8cf');
  ctx.font = 'bold 13px ui-monospace, monospace';
  hudText(ctx, tr(viewName()), x0 - 16, y0 + 23, '#ffd76a');
  ctx.restore();
  drawObjHud(ctx);
}
// los objetivos, arriba a la derecha: los principales (y los secundarios, más tenues) con su cuenta
function drawObjHud(ctx) {
  if (MISSION.free || !settings.topHud) return;
  const objs = objectivesOf(MISSION, AIRCRAFT)
    .map(o => ({ o, st: objectiveStatus(o) }))
    .filter(x => x.st.total);
  const lines = objs.map(({ o, st }) => ({
    t: `${st.done ? '✓' : '▸'} ${tr(o.label)}`,
    n: st.done ? '' : `${st.count}/${st.total}`,
    col: st.done ? '#7ee07e' : o.primary ? '#ffd76a' : 'rgba(232,240,232,.7)',
  }));
  if (!lines.length) return;
  ctx.save();
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  const lh = 17,
    w = Math.min(300, Math.max(...lines.map(l => ctx.measureText(l.t).width + ctx.measureText(l.n).width)) + 40),
    x = AH.w - w - 12,
    y = 60;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, lines.length * lh + 22, 8);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = 'bold 10px ui-monospace, monospace';
  hudText(ctx, `${tr('OBJETIVOS')} · ${keyLabel('hud')}`, x + 10, y + 11, '#cfd8cf');
  ctx.font = 'bold 12px ui-monospace, monospace';
  lines.forEach((l, i) => {
    const ly = y + 28 + i * lh;
    ctx.textAlign = 'left';
    hudText(ctx, l.t, x + 10, ly, l.col);
    ctx.textAlign = 'right';
    if (l.n) hudText(ctx, l.n, x + w - 10, ly, l.col);
  });
  ctx.restore();
}

// ---- Impacto confirmado ----
// → requirements.md §13.3 HUD de puntería (las tres aeronaves)
// Cada acierto de tus armas: un clic seco (como mucho cada 0,07 s) y cuatro marcas en aspa blancas
// alrededor del blanco durante 0,25 s. Al destruirlo, las marcas en rojo, más grandes, 0,8 s, un tono
// que sube y, debajo, su nombre y DESTRUIDO (DERRIBADO si volaba, ABATIDO si es un soldado)
const hitMarks = [];
let hitSndT = 0;
function hitConfirm(t, kill) {
  const now = performance.now() / 1000,
    m = hitMarks.find(h => h.t === t);
  const name = t.fighter?.name ?? SINGULAR[t.kind] ?? t.kind,
    verb =
      t.kind === 'soldado' ? 'ABATIDO' : t.air || t.fighter || t.kind === 'helicóptero' ? 'DERRIBADO' : 'DESTRUIDO';
  if (m) Object.assign(m, { at: now, kill: m.kill || kill });
  else hitMarks.push({ t, at: now, kill, name, verb });
  if (hitMarks.length > 12) hitMarks.shift();
  if (kill) beep(700, 0.16, 'triangle', 0.06, 1500);
  else if (now - hitSndT > 0.07) {
    hitSndT = now;
    beep(2200, 0.025, 'square', 0.025, 1600);
  }
}
const _hm = new THREE.Vector3();
function drawHitMarks(ctx) {
  const now = performance.now() / 1000;
  for (let i = hitMarks.length - 1; i >= 0; i--) {
    const h = hitMarks[i],
      life = h.kill ? 0.8 : 0.25,
      a = 1 - (now - h.at) / life;
    if (a <= 0) {
      hitMarks.splice(i, 1);
      continue;
    }
    const s = toScreen(_hm.copy(h.t.group.position).setY(h.t.group.position.y + (h.t.h ?? 2) * 0.5));
    if (s.behind) continue;
    const r = h.kill ? 16 : 10,
      g = h.kill ? 9 : 6,
      col = h.kill ? HUD_RED : '#ffffff';
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 1.5);
    hudStroke(ctx, col, h.kill ? 3 : 2, () => {
      for (const [dx, dy] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        ctx.moveTo(s.x + dx * g, s.y + dy * g);
        ctx.lineTo(s.x + dx * (g + r * 0.6), s.y + dy * (g + r * 0.6));
      }
    });
    if (h.kill) {
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      hudText(ctx, `${tr(h.name).toUpperCase()} ${tr(h.verb)}`, s.x, s.y + g + r * 0.6 + 6, HUD_RED);
    }
    ctx.restore();
  }
}

// ---- Misiles contra ti, en pantalla ----
// → requirements.md §7.2 Misiles enemigos y bengalas
// Cada misil que te persigue: a la vista, un rombo rojo encima con su distancia; fuera de la vista, una
// flecha roja en el borde de la pantalla en su dirección (arriba, delante de la cámara; abajo, detrás),
// con la distancia. A menos de 400 m parpadea
function drawMissileWarn(ctx) {
  if (!samIncoming()) return;
  camera.getWorldDirection(_thd);
  const camHdg = Math.atan2(_thd.x, -_thd.z),
    blink = Math.floor(performance.now() / 110) % 2;
  ctx.save();
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const m of samMissiles) {
    if (!threatMissile(m)) continue;
    const d = m.pos.distanceTo(S.pos);
    if (d < 400 && blink) continue;
    const sp = toScreen(m.pos),
      on = !sp.behind && sp.x > 30 && sp.x < AH.w - 30 && sp.y > 60 && sp.y < AH.h - 30;
    if (on) {
      hudStroke(ctx, HUD_RED, 2, () => {
        ctx.moveTo(sp.x, sp.y - 11);
        ctx.lineTo(sp.x + 11, sp.y);
        ctx.lineTo(sp.x, sp.y + 11);
        ctx.lineTo(sp.x - 11, sp.y);
        ctx.closePath();
      });
      hudText(ctx, fmtDist(d), sp.x, sp.y + 22, HUD_RED);
      continue;
    }
    const rel = Math.atan2(m.pos.x - S.pos.x, -(m.pos.z - S.pos.z)) - camHdg,
      rx = AH.w / 2 - 46,
      ry = AH.h / 2 - 70,
      x = AH.w / 2 + Math.sin(rel) * rx,
      y = AH.h / 2 - Math.cos(rel) * ry;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rel);
    ctx.fillStyle = HUD_RED;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 6);
    ctx.lineTo(-11, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    hudText(ctx, `${tr('MISIL')} ${fmtDist(d)}`, x - Math.sin(rel) * 26, y + Math.cos(rel) * 26, HUD_RED);
  }
  ctx.restore();
}

// ---- Etiquetas de los enemigos ----
// → requirements.md §13.4 Otros elementos
// Con el HUD de arriba (J), sobre cada enemigo vivo a la vista y a su alcance, una marca ▾ y su nombre con
// la distancia: los peligrosos (SAM, antiaéreos, tanques, helicópteros y cazas) en rojo anaranjado, los
// demás en ámbar. Mayús + J cambia el filtro: TODOS, PELIGROSOS o
// NINGUNO (se guarda). Como mucho los 14 más cercanos
settings.tags ??= 0; // 0 todos, 1 peligrosos, 2 ninguno
const TAG_MODES = ['TODOS', 'PELIGROSOS', 'NINGUNO'],
  TAG_DANGER = new Set(['sam', 'antiaéreo', 'aa', 'tanque', 'helicóptero']),
  TAG_MAX = 14;
const tagDanger = t => !!t.fighter || TAG_DANGER.has(t.kind);
function cycleTags() {
  settings.tags = (settings.tags + 1) % TAG_MODES.length;
  saveSettings();
  flashMsg(`${tr('ETIQUETAS')} · ${tr(TAG_MODES[settings.tags])}`, C.yel, 1.2, false);
}
const _tg = new THREE.Vector3();
function drawTags(ctx) {
  if (!settings.topHud || settings.tags === 2 || !MISSION) return;
  const range = PLANE ? 2500 : 1300,
    list = [];
  for (const t of targets) {
    if (!t.alive || !t.group.visible || t.kind === 'rehén') continue;
    if (settings.tags === 1 && !tagDanger(t)) continue;
    const d = t.group.position.distanceTo(S.pos);
    if (d > (t.kind === 'soldado' ? 500 : range) || d < 8) continue;
    list.push({ t, d });
  }
  list.sort((a, b) => a.d - b.d);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.font = 'bold 10px ui-monospace, monospace';
  let n = 0;
  for (const { t, d } of list) {
    if (n >= TAG_MAX) break;
    const s = toScreen(_tg.copy(t.group.position).setY(t.group.position.y + (t.h ?? 2) + 1));
    if (s.behind || s.x < 20 || s.x > AH.w - 20 || s.y < 60 || s.y > AH.h - 20) continue;
    n++;
    // su alcance contra ti (enemies.js); dentro de él, en rojo, con ⚠ y sin atenuar
    const ar = t.fighter ? 0 : enemyRange(t),
      inside = ar > 0 && d < ar,
      col = inside ? HUD_RED : tagDanger(t) ? '#ff7a45' : '#ffd76a';
    ctx.globalAlpha = inside ? 1 : THREE.MathUtils.clamp(1.3 - d / range, 0.45, 1);
    hudText(ctx, '▾', s.x, s.y, col);
    hudText(
      ctx,
      `${inside ? '⚠ ' : ''}${tr(t.fighter?.name ?? SINGULAR[t.kind] ?? t.kind).toUpperCase()} ${fmtDist(d)}${ar ? ` · ${tr('ALC')} ${fmtDist(ar)}` : ''}`,
      s.x,
      s.y - 11,
      col,
    );
  }
  ctx.restore();
}

// ---- Vuelta a la base ----
// → requirements.md §13.4 Otros elementos
// por qué hay que volver (null: no hace falta): sin munición, con poco combustible o con el blindaje crítico
function needHome() {
  if (S.dead || atBase || !MISSION) return null;
  if (S.fuel < FUEL_LOW) return 'POCO COMBUSTIBLE';
  if (S.armor < 30) return 'BLINDAJE CRÍTICO';
  if (ammo.gun <= 0 && ROCKETS.every(w => ammo[w.id] <= 0)) return 'SIN MUNICIÓN';
  return null;
}

// ---- Punto de referencia (M en tu mapa, mapwin.js) ----
// → requirements.md §13.4 Otros elementos
// a la vista, un rombo turquesa en el suelo con «◎» y la distancia; fuera de ella, una flecha turquesa en
// el borde de la pantalla en su dirección (como la de los misiles) con la distancia
const _wp = new THREE.Vector3();
// → requirements.md §13.3 HUD de puntería (las tres aeronaves)
// El objetivo designado (Tab, o N en el mapa: mapwin.js), en magenta y en todas las vistas: a la vista,
// cuatro esquinas alrededor de su unidad más cercana con «◆ OBJETIVO», lo que es (+n si el grupo tiene
// más), la distancia, la altura relativa si vuela y, debajo, la orientación que falta («◀ 35°»), y
// esquinas pequeñas sobre las demás unidades del grupo; fuera de la vista, una flecha en el borde de la
// pantalla hacia él con lo que es y la distancia. En la brújula, ◆ con su distancia
const _dg = new THREE.Vector3();
function drawDesig(ctx) {
  desigCheck();
  const t = desigUnit();
  if (!t) return;
  const list = desigUnits(),
    p = targetCenter(t),
    d = p.distanceTo(S.pos),
    name = `${tr(t.fighter?.name ?? SINGULAR[t.kind] ?? t.kind).toUpperCase()}${list.length > 1 ? ` +${list.length - 1}` : ''}`,
    sp = toScreen(p),
    on = !sp.behind && sp.x > 30 && sp.x < AH.w - 30 && sp.y > 60 && sp.y < AH.h - 30;
  const corners = (x, y, r, w) =>
    hudStroke(ctx, DESIG_COL, w, () => {
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        ctx.moveTo(x + sx * r, y + sy * r * 0.45);
        ctx.lineTo(x + sx * r, y + sy * r);
        ctx.lineTo(x + sx * r * 0.45, y + sy * r);
      }
    });
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // las demás del grupo, pequeñas
  for (const u of list) {
    if (u === t) continue;
    const s = toScreen(targetCenter(u));
    if (!s.behind && s.x > 0 && s.x < AH.w && s.y > 0 && s.y < AH.h) corners(s.x, s.y, 7, 1.5);
  }
  camera.getWorldDirection(_thd);
  const rel = Math.atan2(p.x - S.pos.x, -(p.z - S.pos.z)) - Math.atan2(_thd.x, -_thd.z),
    deg = ((rel * 180) / Math.PI) % 360,
    off = Math.round(((deg + 540) % 360) - 180); // −180…180: lo que falta girar
  if (on) {
    const r = THREE.MathUtils.clamp(2200 / Math.max(d, 1), 14, 34);
    corners(sp.x, sp.y, r, 2.5);
    ctx.font = 'bold 11px ui-monospace, monospace';
    hudText(ctx, `◆ ${tr('OBJETIVO')}`, sp.x, sp.y - r - 24, DESIG_COL);
    const alt = t.air ? ` · ${p.y - S.pos.y >= 0 ? '+' : ''}${Math.round(p.y - S.pos.y)} m` : '';
    hudText(ctx, `${name} ${fmtDist(d)}${alt}`, sp.x, sp.y - r - 11, DESIG_COL);
  } else {
    // fuera de la vista: flecha en el borde hacia él (arriba, delante de la cámara; abajo, detrás)
    const x = AH.w / 2 + Math.sin(rel) * (AH.w / 2 - 46),
      y = AH.h / 2 - Math.cos(rel) * (AH.h / 2 - 70);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rel);
    ctx.fillStyle = DESIG_COL;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(12, 6);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    ctx.font = 'bold 11px ui-monospace, monospace';
    const lx = x - Math.sin(rel) * 30,
      ly = y + Math.cos(rel) * 30;
    hudText(ctx, `◆ ${name}`, lx, ly - 7, DESIG_COL);
    hudText(ctx, `${fmtDist(d)} · ${off < 0 ? `◀ ${-off}°` : `${off}° ▶`}`, lx, ly + 7, DESIG_COL);
  }
  ctx.restore();
}
function drawWaypoint(ctx) {
  if (!waypoint) return;
  const gy = groundHeightAt(waypoint.x, waypoint.z, 0),
    d = Math.hypot(waypoint.x - S.pos.x, waypoint.z - S.pos.z),
    sp = toScreen(_wp.set(waypoint.x, gy + 1, waypoint.z)),
    on = !sp.behind && sp.x > 30 && sp.x < AH.w - 30 && sp.y > 60 && sp.y < AH.h - 30;
  ctx.save();
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (on) {
    hudStroke(ctx, WP_COL, 2, () => {
      ctx.moveTo(sp.x, sp.y - 12);
      ctx.lineTo(sp.x + 12, sp.y);
      ctx.lineTo(sp.x, sp.y + 12);
      ctx.lineTo(sp.x - 12, sp.y);
      ctx.closePath();
    });
    hudText(ctx, `◎ ${fmtDist(d)}`, sp.x, sp.y - 22, WP_COL);
  } else {
    camera.getWorldDirection(_thd);
    const rel = Math.atan2(waypoint.x - S.pos.x, -(waypoint.z - S.pos.z)) - Math.atan2(_thd.x, -_thd.z),
      x = AH.w / 2 + Math.sin(rel) * (AH.w / 2 - 46),
      y = AH.h / 2 - Math.cos(rel) * (AH.h / 2 - 70);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rel);
    ctx.fillStyle = WP_COL;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 5);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    hudText(ctx, `◎ ${fmtDist(d)}`, x - Math.sin(rel) * 24, y + Math.cos(rel) * 24, WP_COL);
  }
  ctx.restore();
}
