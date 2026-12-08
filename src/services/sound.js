import { getSettings } from './settings.js';

/**
 * Original sound effects synthesised with the Web Audio API — no audio files
 * to download or license. Each effect is a few short envelopes: wooden knocks
 * are band-passed noise with a low "thump", tones are soft sine/triangle bells.
 */
let ctx = null;
let master = null;
let noise = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  const len = Math.floor(ctx.sampleRate * 0.25);
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return ctx;
}

/** Browsers require a user gesture before audio; call from the first tap. */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

function knock(t, { freq = 1700, q = 1.3, gain = 0.9, thump = 170, dur = 0.07 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);

  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(thump, t);
  o.frequency.exponentialRampToValueAtTime(thump * 0.55, t + dur);
  const og = ctx.createGain();
  og.gain.setValueAtTime(gain * 0.7, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + dur * 1.2);
  o.connect(og).connect(master);
  o.start(t);
  o.stop(t + dur * 1.3);
}

function tone(t, freq, { dur = 0.35, gain = 0.25, type = 'sine' } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const EFFECTS = {
  move: (t) => knock(t),
  capture: (t) => {
    knock(t, { freq: 1200, gain: 1, thump: 140, dur: 0.09 });
    knock(t + 0.035, { freq: 2600, gain: 0.45, dur: 0.05 });
  },
  castle: (t) => {
    knock(t);
    knock(t + 0.11, { freq: 1500 });
  },
  check: (t) => {
    knock(t, { gain: 0.8 });
    tone(t + 0.02, 987.8, { dur: 0.4, gain: 0.12, type: 'triangle' });
    tone(t + 0.02, 1318.5, { dur: 0.3, gain: 0.06 });
  },
  promote: (t) => {
    knock(t);
    [523.3, 659.3, 784].forEach((f, i) => tone(t + 0.06 + i * 0.06, f, { dur: 0.25, gain: 0.1, type: 'triangle' }));
  },
  start: (t) => {
    tone(t, 392, { dur: 0.4, gain: 0.12, type: 'triangle' });
    tone(t + 0.12, 523.3, { dur: 0.5, gain: 0.12, type: 'triangle' });
  },
  win: (t) => [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(t + i * 0.09, f, { dur: 0.6, gain: 0.12, type: 'triangle' })),
  loss: (t) => [440, 392, 329.6].forEach((f, i) => tone(t + i * 0.14, f, { dur: 0.6, gain: 0.12, type: 'triangle' })),
  draw: (t) => {
    tone(t, 440, { dur: 0.5, gain: 0.1, type: 'triangle' });
    tone(t + 0.16, 440, { dur: 0.6, gain: 0.1, type: 'triangle' });
  },
  lowtime: (t) => tone(t, 1046.5, { dur: 0.08, gain: 0.12, type: 'square' }),
  illegal: (t) => tone(t, 140, { dur: 0.12, gain: 0.12, type: 'sawtooth' }),
  select: (t) => knock(t, { freq: 3200, gain: 0.15, thump: 400, dur: 0.03 }),
};

export function playSound(name) {
  const s = getSettings();
  if (!s.sound) return;
  const c = ensure();
  if (!c || !EFFECTS[name]) return;
  if (c.state === 'suspended') c.resume();
  master.gain.value = s.volume;
  EFFECTS[name](c.currentTime + 0.005);
}

export function haptic(ms = 12) {
  if (getSettings().haptics && navigator.vibrate) navigator.vibrate(ms);
}

/** Pick the right sound for a chess.js verbose move. */
export function soundForMove(mv) {
  if (mv.san.includes('+') || mv.san.includes('#')) return 'check';
  if (mv.promotion) return 'promote';
  if (mv.flags.includes('k') || mv.flags.includes('q')) return 'castle';
  if (mv.captured) return 'capture';
  return 'move';
}
