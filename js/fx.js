// APACHE · A-10 — Audio sintetizado y partículas
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ AUDIO (sintetizado)
// → requirements.md §14 Audio y radio
let audio = null,
  master = null, // volumen general (Opciones › SONIDO): todo pasa por aquí
  rotorFilter = null,
  noiseBuf = null;
// → requirements.md §16 Menús y opciones
// ganancia de cada escalón del volumen: 4 (por defecto) = la de antes, 5 algo más alto; en curva
// porque el oído percibe el volumen de forma logarítmica
const masterGain = () => (settings.volume ? Math.pow(settings.volume / 4, 1.6) : 0);
// el ritmo del zumbido según lo que llevas (blindados: el traqueteo de las cadenas y el motor; el diésel del
// M2, más marcado); se cambia con el vehículo
let engLfo = null,
  engDepth = null;
function engineTone() {
  if (!engLfo) return;
  engLfo.frequency.value = PLANE ? 45 : GROUND ? (AIRCRAFT === 'm2' ? 24 : 32) : 16;
  engDepth.gain.value = PLANE ? 0.06 : GROUND ? (AIRCRAFT === 'm2' ? 0.3 : 0.15) : 0.45;
}
onVehicle(engineTone);
function unlockAudio() {
  if (!settings.sound) return;
  if (audio) {
    if (audio.state !== 'running') audio.resume();
    return;
  }
  try {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = masterGain();
    master.connect(audio.destination);
    noiseBuf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // zumbido del rotor: ruido grave modulado al ritmo de las palas
    const src = audio.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    rotorFilter = audio.createBiquadFilter();
    rotorFilter.type = 'lowpass';
    rotorFilter.frequency.value = 200;
    const am = audio.createGain();
    am.gain.value = 0.5;
    engLfo = audio.createOscillator();
    engDepth = audio.createGain();
    engineTone();
    engLfo.connect(engDepth).connect(am.gain);
    const vol = audio.createGain();
    vol.gain.value = 0.22;
    src.connect(rotorFilter).connect(am).connect(vol).connect(master);
    src.start();
    engLfo.start();
  } catch {}
}
function noise(sec, vol, tone, toneEnd = tone) {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime,
    s = audio.createBufferSource(),
    f = audio.createBiquadFilter(),
    g = audio.createGain();
  s.buffer = noiseBuf;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(tone, t);
  f.frequency.exponentialRampToValueAtTime(toneEnd, t + sec);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 1.5, sec);
}
function beep(freq, sec, type = 'square', vol = 0.05, freqEnd = freq) {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime,
    o = audio.createOscillator(),
    g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freqEnd, t + sec);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + sec);
}

// ================================================================ PARTÍCULAS
// → requirements.md §6.1 Arsenal
// Un sistema de puntos con tamaño (en metros) y transparencia por partícula.
function makeParticles(max, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3),
    col = new Float32Array(max * 3),
    size = new Float32Array(max),
    alpha = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('pcolor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('psize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('palpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: renderer.domElement.height / 2 } },
    vertexShader: `
    attribute vec3 pcolor; attribute float psize; attribute float palpha;
    uniform float scale; varying vec3 vC; varying float vA;
    void main() {
      vC = pcolor; vA = palpha;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = palpha <= 0.0 ? 0.0 : psize * projectionMatrix[1][1] * scale / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: `
    varying vec3 vC; varying float vA;
    void main() {
      float r = length(gl_PointCoord - 0.5);
      if (r > 0.5) discard;
      gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.1, r));
    }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = additive ? 3 : 2;
  scene.add(points);
  const sys = {
    max,
    pos,
    col,
    size,
    alpha,
    geo,
    mat,
    next: 0,
    vel: new Float32Array(max * 3),
    life: new Float32Array(max),
    maxLife: new Float32Array(max),
    s0: new Float32Array(max),
    s1: new Float32Array(max),
    a0: new Float32Array(max),
    grav: new Float32Array(max),
    drag: new Float32Array(max),
    c0: new Float32Array(max * 3),
    c1: new Float32Array(max * 3),
  };
  return sys;
}
const fire = makeParticles(2500, true);
const smoke = makeParticles(2500, false);
addEventListener('resize', () => {
  fire.mat.uniforms.scale.value = smoke.mat.uniforms.scale.value = renderer.domElement.height / 2;
});

// emit(sistema, posición, velocidad, vida, tamaño inicial→final, alfa, color inicial→final, gravedad, rozamiento)
function emit(sys, p, v, life, s0, s1, a0, c0, c1 = c0, grav = 0, drag = 0) {
  const i = sys.next;
  sys.next = (sys.next + 1) % sys.max;
  sys.pos.set([p.x, p.y, p.z], i * 3);
  sys.vel.set([v.x, v.y, v.z], i * 3);
  sys.life[i] = sys.maxLife[i] = life;
  sys.s0[i] = s0;
  sys.s1[i] = s1;
  sys.a0[i] = a0;
  sys.c0.set(c0, i * 3);
  sys.c1.set(c1, i * 3);
  sys.grav[i] = grav;
  sys.drag[i] = drag;
}
function stepParticles(sys, dt) {
  for (let i = 0; i < sys.max; i++) {
    if (sys.life[i] <= 0) {
      sys.alpha[i] = 0;
      continue;
    }
    sys.life[i] -= dt;
    const t = 1 - Math.max(0, sys.life[i]) / sys.maxLife[i],
      k = Math.max(0, 1 - sys.drag[i] * dt);
    sys.vel[i * 3] *= k;
    sys.vel[i * 3 + 2] *= k;
    sys.vel[i * 3 + 1] = sys.vel[i * 3 + 1] * k - sys.grav[i] * dt;
    for (let a = 0; a < 3; a++) {
      sys.pos[i * 3 + a] += sys.vel[i * 3 + a] * dt;
      sys.col[i * 3 + a] = sys.c0[i * 3 + a] + (sys.c1[i * 3 + a] - sys.c0[i * 3 + a]) * t;
    }
    if (sys.pos[i * 3 + 1] < 0.05) {
      sys.pos[i * 3 + 1] = 0.05;
      sys.vel[i * 3 + 1] *= -0.3;
    }
    sys.size[i] = sys.s0[i] + (sys.s1[i] - sys.s0[i]) * t;
    sys.alpha[i] = sys.a0[i] * (1 - t) * (1 - t * 0.3);
  }
  for (const name of ['position', 'pcolor', 'psize', 'palpha']) sys.geo.attributes[name].needsUpdate = true;
}

const _v = new THREE.Vector3(),
  _p = new THREE.Vector3();
const rv = (s = 1) => (Math.random() * 2 - 1) * s;
function randomDir(out) {
  do out.set(rv(), rv(), rv());
  while (out.lengthSq() > 1 || out.lengthSq() < 0.01);
  return out.normalize();
}
