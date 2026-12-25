// APACHE · A-10 — Voz de radio
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ VOZ DE RADIO (síntesis de voz del navegador)
// → requirements.md §14 Audio y radio
// Los avisos importantes (los que flashMsg muestra 2 s o más) se dicen por radio, con un chasquido
// de micrófono antes. Opciones › VOZ DE RADIO lo activa o desactiva; sin sonido no habla.
// Si el navegador no tiene síntesis de voz (o ninguna voz), simplemente no suena.
settings.voice ??= true;
const radioOk = 'speechSynthesis' in window;
let radioVoice = null,
  lastSaid = '',
  lastSaidT = 0;
// una voz del idioma del juego (es-ES o en-US antes que otras variantes)
function pickVoice() {
  const vs = radioOk ? speechSynthesis.getVoices() : [],
    [pref, any] = isEN() ? [/^en[-_]US/i, /^en/i] : [/^es[-_]ES/i, /^es/i];
  radioVoice = vs.find(v => pref.test(v.lang)) ?? vs.find(v => any.test(v.lang)) ?? null;
}
if (radioOk) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}
// «ZONA DESPEJADA · EL BLACK HAWK DESPEGA» → «zona despejada, el black hawk despega»
const radioText = t =>
  trMsg(t)
    .replace(/\s*·\s*/g, ', ')
    .replace(/A-10/g, isEN() ? 'A ten' : 'A diez')
    .replace(/(\d+)\s*%/g, isEN() ? '$1 percent' : '$1 por ciento')
    .toLowerCase();
// devuelve la locución (para esperar a que acabe, ver swapAircraft) o null si no se dice
function radio(text, urgent = false) {
  if (!radioOk || !settings.voice || !settings.sound || menuMode || document.hidden) return null;
  const now = performance.now();
  if (text === lastSaid && now - lastSaidT < 8000) return null; // no repetir el mismo aviso seguido
  lastSaid = text;
  lastSaidT = now;
  if (urgent)
    speechSynthesis.cancel(); // lo urgente pasa delante
  else if (speechSynthesis.pending) return null; // no acumular una cola de avisos atrasados
  const u = new SpeechSynthesisUtterance(radioText(text));
  u.lang = radioVoice?.lang ?? (isEN() ? 'en-US' : 'es-ES');
  if (radioVoice) u.voice = radioVoice;
  u.rate = 1.15;
  u.pitch = 0.85;
  u.volume = Math.min(1, 0.25 + 0.15 * settings.volume); // sigue al volumen general (0,4 … 1)
  beep(1800, 0.04, 'square', 0.025); // chasquido del micrófono
  speechSynthesis.speak(u);
  return u;
}
function radioStop() {
  if (radioOk) speechSynthesis.cancel();
}
// → requirements.md §14 Audio y radio
// leer en voz alta (el botón 🔊 de las ayudas): el texto de un trozo de HTML, frase a frase (las locuciones
// largas se cortan en algunos navegadores), con la voz del idioma del juego y su volumen; lo pide quien
// juega, así que habla aunque la voz de radio esté desactivada. onEnd: al acabar o al pararla
let readingOn = false,
  readingEnd = null;
function readAloud(html, onEnd) {
  readStop();
  if (!radioOk) return false;
  const d = document.createElement('div');
  d.innerHTML = html;
  for (const k of d.querySelectorAll('kbd')) k.append(' '); // (las teclas, separadas del texto)
  const text = (d.textContent ?? '')
      .replace(/\s*·\s*/g, ', ')
      .replace(/A-10/g, isEN() ? 'A ten' : 'A diez')
      .replace(/(\d+)\s*%/g, isEN() ? '$1 percent' : '$1 por ciento')
      .replace(/[«»▲◆←→↵]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    parts =
      text
        .match(/[^.!?;:]+[.!?;:]*/g)
        ?.map(s => s.trim())
        .filter(Boolean) ?? [];
  if (!parts.length) return false;
  readingOn = true;
  readingEnd = onEnd;
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = radioVoice?.lang ?? (isEN() ? 'en-US' : 'es-ES');
    if (radioVoice) u.voice = radioVoice;
    u.rate = 1.05;
    u.volume = Math.min(1, 0.25 + 0.15 * Math.max(settings.volume, 3)); // (con el volumen a 0, también se oye)
    if (i === parts.length - 1) u.onend = u.onerror = () => readingOn && readStop();
    speechSynthesis.speak(u);
  });
  return true;
}
function readStop() {
  const was = readingOn,
    end = readingEnd;
  readingOn = false;
  readingEnd = null;
  if (was) radioStop();
  if (was) end?.();
}
// aviso de misil: al empezar a acercarse uno
let samWarned = false;
function radioStep() {
  const inc = !S.dead && samIncoming();
  if (inc && !samWarned) radio('¡Misil, misil! Bengalas', true);
  samWarned = inc;
}
