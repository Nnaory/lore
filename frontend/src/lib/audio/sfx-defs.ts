/**
 * sfx-defs: every sound effect as a declarative description (pure, no Web Audio).
 *
 * Why: effects are synthesised, so each one is just numbers (waveform, pitch sweep, envelope,
 * filter, noise or not). Keeping them as data lets tests check that every effect exists, stays
 * short and quiet, and has sane parameters, while the engine stays a generic player.
 * Times are seconds relative to the start of the effect, frequencies are Hz.
 *
 * All effects are shorter than 1.2 s and low in level so they sit under the music.
 */

export type SfxName =
  | "select"
  | "confirm"
  | "correct"
  | "wrong"
  | "advance"
  | "logOpen"
  | "logClose"
  | "toggle"
  | "complete"
  | "step";

export const SFX_NAMES: readonly SfxName[] = [
  "select",
  "confirm",
  "correct",
  "wrong",
  "advance",
  "logOpen",
  "logClose",
  "toggle",
  "complete",
  "step",
];

export type SfxWave = "sine" | "triangle" | "square" | "sawtooth";
export type SfxFilterType = "lowpass" | "highpass" | "bandpass";

/** One oscillator: pitch glides from `freqStart` to `freqEnd` over `duration` (exponentially). */
export type SfxOscillator = {
  wave: SfxWave;
  freqStart: number;
  freqEnd: number;
  /** Seconds after the start of the effect. */
  delay: number;
  duration: number;
  /** Seconds of fade-in; the rest of `duration` decays to silence. */
  attack: number;
  gain: number;
  filter?: { type: SfxFilterType; freq: number; q: number };
};

/** One burst of filtered white noise; the filter sweeps from `freqStart` to `freqEnd`. */
export type SfxNoise = {
  delay: number;
  duration: number;
  attack: number;
  gain: number;
  filter: { type: SfxFilterType; freqStart: number; freqEnd: number; q: number };
};

export type SfxDef = {
  name: SfxName;
  oscillators: readonly SfxOscillator[];
  noise: readonly SfxNoise[];
};

/** A small bell: a fundamental and one inharmonic partial. */
function bell(freq: number, delay: number, duration: number, gain: number): SfxOscillator[] {
  return [
    { wave: "sine", freqStart: freq, freqEnd: freq, delay, duration, attack: 0.004, gain },
    { wave: "sine", freqStart: freq * 2.76, freqEnd: freq * 2.76, delay, duration: duration * 0.5, attack: 0.002, gain: gain * 0.25 },
  ];
}

export const SFX_DEFS: Readonly<Record<SfxName, SfxDef>> = {
  // Option picked: a wooden knock and a tiny bell.
  select: {
    name: "select",
    oscillators: [
      { wave: "sine", freqStart: 190, freqEnd: 95, delay: 0, duration: 0.09, attack: 0.002, gain: 0.8 },
      ...bell(1760, 0.04, 0.35, 0.16),
    ],
    noise: [{ delay: 0, duration: 0.04, attack: 0.001, gain: 0.22, filter: { type: "bandpass", freqStart: 900, freqEnd: 900, q: 1.2 } }],
  },
  // Answer submitted: two short rising notes.
  confirm: {
    name: "confirm",
    oscillators: [
      { wave: "triangle", freqStart: 523.25, freqEnd: 523.25, delay: 0, duration: 0.1, attack: 0.004, gain: 0.5 },
      { wave: "triangle", freqStart: 783.99, freqEnd: 783.99, delay: 0.09, duration: 0.18, attack: 0.004, gain: 0.5 },
    ],
    noise: [],
  },
  // Right answer: warm rising bells (E5, A5, E6).
  correct: {
    name: "correct",
    oscillators: [...bell(659.25, 0, 0.5, 0.4), ...bell(880, 0.1, 0.55, 0.4), ...bell(1318.5, 0.2, 0.8, 0.36)],
    noise: [],
  },
  // Wrong answer: low falling dissonance (a minor second apart) and a soft thud.
  wrong: {
    name: "wrong",
    oscillators: [
      { wave: "triangle", freqStart: 220, freqEnd: 110, delay: 0, duration: 0.5, attack: 0.01, gain: 0.45 },
      { wave: "triangle", freqStart: 233.08, freqEnd: 116.54, delay: 0, duration: 0.5, attack: 0.01, gain: 0.4 },
      { wave: "sine", freqStart: 90, freqEnd: 45, delay: 0.02, duration: 0.25, attack: 0.004, gain: 0.7 },
    ],
    noise: [{ delay: 0.02, duration: 0.12, attack: 0.002, gain: 0.25, filter: { type: "lowpass", freqStart: 400, freqEnd: 150, q: 0.7 } }],
  },
  // Next line: a soft tick and a page of paper.
  advance: {
    name: "advance",
    oscillators: [{ wave: "sine", freqStart: 1200, freqEnd: 900, delay: 0, duration: 0.03, attack: 0.001, gain: 0.25 }],
    noise: [{ delay: 0, duration: 0.09, attack: 0.004, gain: 0.2, filter: { type: "highpass", freqStart: 3000, freqEnd: 1500, q: 0.7 } }],
  },
  // Log opens: a door creak and a rising whoosh.
  logOpen: {
    name: "logOpen",
    oscillators: [
      { wave: "sawtooth", freqStart: 140, freqEnd: 280, delay: 0, duration: 0.5, attack: 0.08, gain: 0.18, filter: { type: "lowpass", freq: 600, q: 4 } },
    ],
    noise: [{ delay: 0, duration: 0.45, attack: 0.1, gain: 0.3, filter: { type: "bandpass", freqStart: 400, freqEnd: 1600, q: 1.5 } }],
  },
  // Log closes: the whoosh falls.
  logClose: {
    name: "logClose",
    oscillators: [{ wave: "sine", freqStart: 280, freqEnd: 140, delay: 0, duration: 0.3, attack: 0.02, gain: 0.2 }],
    noise: [{ delay: 0, duration: 0.35, attack: 0.04, gain: 0.28, filter: { type: "bandpass", freqStart: 1600, freqEnd: 400, q: 1.5 } }],
  },
  // Any toggle: one short tap.
  toggle: {
    name: "toggle",
    oscillators: [{ wave: "triangle", freqStart: 700, freqEnd: 500, delay: 0, duration: 0.06, attack: 0.002, gain: 0.5 }],
    noise: [],
  },
  // Story finished: a spooky bell arpeggio (A, C, E-flat, A: a diminished shape).
  complete: {
    name: "complete",
    oscillators: [
      ...bell(880, 0, 0.55, 0.36),
      ...bell(1046.5, 0.14, 0.55, 0.36),
      ...bell(1244.5, 0.28, 0.6, 0.36),
      ...bell(1760, 0.42, 0.7, 0.34),
    ],
    noise: [],
  },
  // A world-building step done, or a concept toggled: a short bubble pop from the cauldron.
  step: {
    name: "step",
    oscillators: [
      { wave: "sine", freqStart: 300, freqEnd: 900, delay: 0, duration: 0.09, attack: 0.004, gain: 0.55 },
      { wave: "sine", freqStart: 400, freqEnd: 1000, delay: 0.07, duration: 0.07, attack: 0.004, gain: 0.35 },
    ],
    noise: [],
  },
};

/** Seconds between the "confirm" tap and the right/wrong result sound that follows it. */
export const RESULT_SFX_DELAY_SECONDS = 0.25;

/** Longest allowed effect, in seconds. */
export const MAX_SFX_SECONDS = 1.2;

/** Total length of an effect: the end of its last oscillator or noise burst. */
export function sfxDuration(def: SfxDef): number {
  let end = 0;
  for (const o of def.oscillators) end = Math.max(end, o.delay + o.duration);
  for (const n of def.noise) end = Math.max(end, n.delay + n.duration);
  return end;
}

export type SfxValidation = { ok: true } | { ok: false; reason: string };

/** Checks that a definition is playable: finite, positive numbers, attack inside duration, short. */
export function validateSfxDef(def: SfxDef): SfxValidation {
  const layers = [
    ...def.oscillators.map((o) => ({ ...o, freqs: [o.freqStart, o.freqEnd] })),
    ...def.noise.map((n) => ({ ...n, freqs: [n.filter.freqStart, n.filter.freqEnd] })),
  ];
  if (layers.length === 0) return { ok: false, reason: "no layers" };
  for (const l of layers) {
    const nums = [l.delay, l.duration, l.attack, l.gain, ...l.freqs];
    if (!nums.every((n) => Number.isFinite(n))) return { ok: false, reason: "non-finite value" };
    if (l.freqs.some((f) => f <= 0 || f > 20000)) return { ok: false, reason: "frequency out of range" };
    if (l.delay < 0 || l.duration <= 0 || l.attack < 0 || l.attack >= l.duration) {
      return { ok: false, reason: "bad timing" };
    }
    if (l.gain <= 0 || l.gain > 1) return { ok: false, reason: "gain out of range" };
  }
  if (sfxDuration(def) >= MAX_SFX_SECONDS) return { ok: false, reason: "too long" };
  return { ok: true };
}
