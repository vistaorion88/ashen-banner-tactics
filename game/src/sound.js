// Tiny WebAudio synth: every sound is generated, no audio files ship.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx && typeof window !== 'undefined' && window.AudioContext) {
    ctx = new window.AudioContext();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.08, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sound = {
  get muted() { return muted; },
  toggle() { muted = !muted; return muted; },
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { tone(220, 0.12, 'sine', 0.05, 330); noise(0.08, 0.03); },
  sword() { noise(0.14, 0.12); tone(1180, 0.16, 'square', 0.03, 420); },
  bow() { tone(900, 0.14, 'sawtooth', 0.04, 300); noise(0.1, 0.05); },
  magic() { tone(520, 0.3, 'sine', 0.09, 1240); tone(780, 0.26, 'triangle', 0.06, 1560, 0.05); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.09)); },
  miss() { noise(0.16, 0.06); tone(340, 0.14, 'sine', 0.04, 210); },
  death() { tone(196, 0.4, 'triangle', 0.11, 82); noise(0.25, 0.07); },
  turn() { tone(392, 0.16, 'triangle', 0.08); tone(587, 0.22, 'triangle', 0.08, null, 0.12); },
  foeTurn() { tone(311, 0.18, 'triangle', 0.08); tone(233, 0.26, 'triangle', 0.08, null, 0.13); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.18)); },
};
