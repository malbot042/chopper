// APACHE · A-10 — Voz de radio
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VOZ DE RADIO (síntesis de voz del navegador)
// Los avisos importantes (los que flashMsg muestra 2 s o más) se dicen por radio, con un chasquido
// de micrófono antes. Opciones › VOZ DE RADIO lo activa o desactiva; sin sonido no habla.
// Si el navegador no tiene síntesis de voz (o ninguna voz), simplemente no suena.
settings.voice ??= true;
const radioOk = 'speechSynthesis' in window;
let radioVoice = null,
  lastSaid = '',
  lastSaidT = 0;
function pickVoice() {
  const vs = radioOk ? speechSynthesis.getVoices() : [];
  radioVoice = vs.find(v => /^es[-_]ES/i.test(v.lang)) ?? vs.find(v => /^es/i.test(v.lang)) ?? null;
}
if (radioOk) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}
// «ZONA DESPEJADA · EL BLACK HAWK DESPEGA» → «zona despejada, el black hawk despega»
const radioText = t =>
  t
    .replace(/\s*·\s*/g, ', ')
    .replace(/A-10/g, 'A diez')
    .replace(/(\d+)\s*%/g, '$1 por ciento')
    .toLowerCase();
function radio(text, urgent = false) {
  if (!radioOk || !settings.voice || !settings.sound || menuMode || document.hidden) return;
  const now = performance.now();
  if (text === lastSaid && now - lastSaidT < 8000) return; // no repetir el mismo aviso seguido
  lastSaid = text;
  lastSaidT = now;
  if (urgent)
    speechSynthesis.cancel(); // lo urgente pasa delante
  else if (speechSynthesis.pending) return; // no acumular una cola de avisos atrasados
  const u = new SpeechSynthesisUtterance(radioText(text));
  u.lang = radioVoice?.lang ?? 'es-ES';
  if (radioVoice) u.voice = radioVoice;
  u.rate = 1.15;
  u.pitch = 0.85;
  u.volume = 0.9;
  beep(1800, 0.04, 'square', 0.025); // chasquido del micrófono
  speechSynthesis.speak(u);
}
function radioStop() {
  if (radioOk) speechSynthesis.cancel();
}
// aviso de misil: al empezar a acercarse uno
let samWarned = false;
function radioStep() {
  const inc = !S.dead && samIncoming();
  if (inc && !samWarned) radio('¡Misil, misil! Bengalas', true);
  samWarned = inc;
}
