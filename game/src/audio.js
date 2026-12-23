// Small WebAudio voices: an engine hum whose pitch follows speed, a
// blister pop, a marble clatter and a finish chime. Everything is
// synthesized; no audio files ship with the game. Browsers require a
// user gesture, so the context wakes on the first key or touch.
let context = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function wakeAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  context = new Ctor();
  engineOsc = context.createOscillator();
  engineGain = context.createGain();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 70;
  engineGain.gain.value = 0;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 640;
  engineOsc.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(context.destination);
  engineOsc.start();
}

export function setEngine(speedRatio, tempC) {
  if (!context || !engineOsc) return;
  const heat = Math.max(0, Math.min(1, (tempC - 80) / 60));
  engineOsc.frequency.value = 65 + speedRatio * 165 + heat * 22;
  engineGain.gain.value = muted ? 0 : 0.018 + speedRatio * 0.03;
}

function blip(freq, seconds, type, gainValue, slideTo) {
  if (!context || muted) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(
      slideTo, context.currentTime + seconds);
  }
  gain.gain.setValueAtTime(gainValue, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.0001, context.currentTime + seconds);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start();
  osc.stop(context.currentTime + seconds);
}

export function blisterPop() {
  blip(190, 0.16, 'square', 0.08, 60);
  blip(720, 0.08, 'triangle', 0.05, 240);
}

export function marbleClatter() {
  for (let i = 0; i < 4; i += 1) {
    setTimeout(() => blip(900 + i * 170, 0.05, 'triangle', 0.04), i * 45);
  }
}

export function pickupChime() {
  blip(660, 0.12, 'sine', 0.07);
  setTimeout(() => blip(990, 0.16, 'sine', 0.07), 90);
}

export function warningTick() {
  blip(1240, 0.05, 'square', 0.03);
}

export function finishChime() {
  [523, 659, 784, 1046].forEach((freq, i) => {
    setTimeout(() => blip(freq, 0.32, 'triangle', 0.08), i * 140);
  });
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
