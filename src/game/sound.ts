// Tiny WebAudio synth for game SFX (no external files needed)
let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}
export function isMuted() {
  return muted;
}

export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
  if (muted || !ctx) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function note(freq: number, delay: number, dur: number, type: OscillatorType, vol: number) {
  if (muted || !ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

let combo = 0;
let lastCollect = 0;
export const sfx = {
  collect() {
    const now = performance.now();
    combo = now - lastCollect < 500 ? Math.min(combo + 1, 6) : 0;
    lastCollect = now;
    const f = 1318 * Math.pow(1.0595, combo); // bright "ting", rises with combos
    tone(f, 0.09, "triangle", 0.28, f * 1.34);
    tone(f * 2, 0.05, "sine", 0.12);
  },
  lead() {
    note(659, 0, 0.12, "triangle", 0.22);
    note(784, 0.09, 0.12, "triangle", 0.22);
    note(988, 0.18, 0.24, "triangle", 0.24);
  },
  milestone() {
    note(880, 0, 0.14, "sine", 0.22);
    note(1175, 0.1, 0.26, "sine", 0.2);
  },
  thud() {
    tone(130, 0.16, "sine", 0.32, 55);
  },
  go() {
    note(784, 0, 0.1, "square", 0.14);
    note(1046, 0.12, 0.32, "square", 0.18);
  },
  jump() {
    tone(300, 0.18, "triangle", 0.15, 620);
  },
  land() {
    tone(180, 0.08, "sine", 0.08, 120);
  },
  crash() {
    tone(160, 0.45, "sawtooth", 0.25, 40);
    tone(90, 0.5, "square", 0.12, 30);
  },
  fall() {
    tone(600, 0.6, "sine", 0.15, 80);
  },
  click() {
    tone(520, 0.07, "square", 0.08);
  },
};
