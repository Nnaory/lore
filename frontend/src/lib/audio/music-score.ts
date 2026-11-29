/**
 * music-score: the background song as plain data (pure, no Web Audio).
 *
 * Why: the music is synthesised in the browser (no audio files, no licences), and nobody can
 * hear it while writing the code. So the song is kept as a small, readable table of music
 * theory that tests can check (loop length, note ranges, nothing running past the loop end)
 * and the audio engine only turns events into sound. Keeping it pure also keeps it
 * deterministic: the same bar always gives the same events.
 *
 * The song: a music-box waltz in 3/4 at 84 BPM, A minor (Aeolian, with the E major chord
 * from harmonic minor as the dominant), 16 bars = phrase A (8 bars) + phrase B (8 bars).
 *   Phrase A: Am | F | Dm | E | Am | F | Dm E | Am
 *   Phrase B: C  | G | F  | E7 | C | G | F    | E   (the last E leads back into Am)
 * Layers: `melody` (music box, high, short decay), `arp` (celesta, an octave above the pad
 * chord, damped), `bass` (plucked, beat 1), `pad` (very quiet, one note per chord tone) and
 * `bell` (a low bell at the start of each phrase).
 *
 * Times are in beats from the start of the loop (not seconds), so tempo lives in one place.
 * Only the tiny velocity variation uses a PRNG, and it is seeded by the bar index.
 */

export const BPM = 84;
export const BEATS_PER_BAR = 3;
export const BARS_PER_LOOP = 16;
/** Beats in one pass of the song. */
export const loopLengthBeats = BEATS_PER_BAR * BARS_PER_LOOP;
export const BEAT_SECONDS = 60 / BPM;
export const BAR_SECONDS = BEAT_SECONDS * BEATS_PER_BAR;

export type Layer = "melody" | "arp" | "bass" | "pad" | "bell";

export type ScoreEvent = {
  layer: Layer;
  /** MIDI note number (69 = A4 = 440 Hz). */
  midi: number;
  /** Start, in beats from the start of the loop. */
  startBeat: number;
  durationBeats: number;
  /** 0..1 loudness inside its layer. */
  velocity: number;
};

/** Allowed MIDI range per layer (checked by tests). */
export const LAYER_RANGES: Record<Layer, { min: number; max: number }> = {
  melody: { min: 72, max: 96 },
  arp: { min: 66, max: 96 },
  bass: { min: 36, max: 55 },
  pad: { min: 48, max: 72 },
  bell: { min: 48, max: 72 },
};

/** MIDI note number to frequency in Hz. */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---------------------------------------------------------------------------
// Chords. `tones` sit around A3..G4 (the pad plays them as written; the arp plays them an
// octave higher). `bass` is the root, low.
// ---------------------------------------------------------------------------

type Chord = { name: string; bass: number; tones: readonly number[] };

const CHORDS = {
  Am: { name: "Am", bass: 45, tones: [57, 60, 64] }, // A C E
  F: { name: "F", bass: 41, tones: [57, 60, 65] }, // F A C
  Dm: { name: "Dm", bass: 38, tones: [57, 62, 65] }, // D F A
  E: { name: "E", bass: 40, tones: [56, 59, 64] }, // E G# B (harmonic minor dominant)
  E7: { name: "E7", bass: 40, tones: [56, 59, 62, 64] }, // E G# B D
  C: { name: "C", bass: 48, tones: [55, 60, 64] }, // C E G
  G: { name: "G", bass: 43, tones: [55, 59, 62] }, // G B D
} as const satisfies Record<string, Chord>;

/** One chord for a stretch of a bar: from `at` (beats into the bar) for `beats`. */
type Harmony = { chord: Chord; at: number; beats: number };

const whole = (chord: Chord): Harmony[] => [{ chord, at: 0, beats: BEATS_PER_BAR }];

/** The 16 bars' harmony. Bar 6 changes chord halfway (Dm then E). */
const HARMONY: readonly (readonly Harmony[])[] = [
  // Phrase A
  whole(CHORDS.Am),
  whole(CHORDS.F),
  whole(CHORDS.Dm),
  whole(CHORDS.E),
  whole(CHORDS.Am),
  whole(CHORDS.F),
  [
    { chord: CHORDS.Dm, at: 0, beats: 1.5 },
    { chord: CHORDS.E, at: 1.5, beats: 1.5 },
  ],
  whole(CHORDS.Am),
  // Phrase B
  whole(CHORDS.C),
  whole(CHORDS.G),
  whole(CHORDS.F),
  whole(CHORDS.E7),
  whole(CHORDS.C),
  whole(CHORDS.G),
  whole(CHORDS.F),
  whole(CHORDS.E),
];

// ---------------------------------------------------------------------------
// Melody: [start in bar (beats), duration (beats), MIDI note], one row per bar.
// ---------------------------------------------------------------------------

type MelodyNote = readonly [number, number, number];

const MELODY: readonly (readonly MelodyNote[])[] = [
  // Phrase A
  [[0, 1, 81], [1, 1, 84], [2, 1, 88]], // Am: A5 C6 E6 (rising)
  [[0, 1, 84], [1, 1, 81], [2, 1, 77]], // F: C6 A5 F5
  [[0, 1.5, 86], [1.5, 0.5, 84], [2, 1, 81]], // Dm: D6 . C6 A5
  [[0, 1, 83], [1, 0.5, 80], [1.5, 0.5, 83], [2, 1, 88]], // E: B5 G#5 B5 E6
  [[0, 2, 88], [2, 1, 84]], // Am: E6 (long) C6
  [[0, 1, 89], [1, 1, 84], [2, 1, 81]], // F: F6 C6 A5
  [[0, 1.5, 86], [1.5, 1.5, 80]], // Dm: D6 . | E: G#5 .
  [[0, 3, 81]], // Am: A5 held, the phrase resolves
  // Phrase B
  [[0, 1, 88], [1, 1, 91], [2, 1, 88]], // C: E6 G6 E6
  [[0, 1, 86], [1, 1, 83], [2, 1, 79]], // G: D6 B5 G5
  [[0, 1, 84], [1, 1, 89], [2, 1, 84]], // F: C6 F6 C6
  [[0, 1, 83], [1, 1, 86], [2, 1, 80]], // E7: B5 D6 G#5
  [[0, 1, 91], [1, 1, 88], [2, 1, 84]], // C: G6 E6 C6
  [[0, 1, 83], [1, 1, 86], [2, 1, 91]], // G: B5 D6 G6
  [[0, 1.5, 89], [1.5, 0.5, 88], [2, 1, 84]], // F: F6 . E6 C6
  [[0, 1, 83], [1, 0.5, 80], [1.5, 0.5, 83], [2, 1, 88]], // E: B5 G#5 B5 E6 (into Am)
];

/** Low bell at the start of each phrase: [bar, MIDI notes]. */
const BELLS: readonly (readonly [number, readonly number[]])[] = [
  [0, [57, 64]], // A3 + E4
  [8, [60, 67]], // C4 + G4
];

// ---------------------------------------------------------------------------
// Deterministic tiny PRNG for velocity variation only (mulberry32).
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Velocity with up to +-0.04 of variation, clamped to 0.05..1. */
function vary(base: number, rand: () => number): number {
  const v = base + (rand() - 0.5) * 0.08;
  return Math.min(1, Math.max(0.05, Math.round(v * 1000) / 1000));
}

/** Wraps any integer bar index into 0..BARS_PER_LOOP-1. */
export function wrapBarIndex(barIndex: number): number {
  const n = Math.trunc(Number.isFinite(barIndex) ? barIndex : 0);
  return ((n % BARS_PER_LOOP) + BARS_PER_LOOP) % BARS_PER_LOOP;
}

/**
 * Every note of one bar, sorted by start. `barIndex` wraps around the loop; `startBeat` is in
 * beats from the start of the loop (bar * 3 + offset), so the engine can place the loop on its
 * clock directly.
 */
export function scheduleBar(barIndex: number): ScoreEvent[] {
  const bar = wrapBarIndex(barIndex);
  const base = bar * BEATS_PER_BAR;
  const rand = mulberry32(0x10e + bar);
  const events: ScoreEvent[] = [];

  for (const [at, dur, midi] of MELODY[bar]) {
    events.push({
      layer: "melody",
      midi,
      startBeat: base + at,
      durationBeats: dur,
      velocity: vary(at === 0 ? 0.7 : 0.6, rand),
    });
  }

  for (const { chord, at, beats } of HARMONY[bar]) {
    // Bass: one pluck on the chord's first beat.
    events.push({
      layer: "bass",
      midi: chord.bass,
      startBeat: base + at,
      durationBeats: Math.min(1.5, beats),
      velocity: vary(0.55, rand),
    });
    // Pad: the chord tones for as long as the chord lasts.
    for (const tone of chord.tones) {
      events.push({
        layer: "pad",
        midi: tone,
        startBeat: base + at,
        durationBeats: beats,
        velocity: vary(0.25, rand),
      });
    }
    // Celesta arpeggio: one eighth note per step, an octave above the pad chord.
    const steps = Math.round(beats / 0.5);
    for (let k = 0; k < steps; k++) {
      events.push({
        layer: "arp",
        midi: chord.tones[k % chord.tones.length] + 12,
        startBeat: base + at + k * 0.5,
        durationBeats: 0.5,
        velocity: vary(k === 0 ? 0.42 : 0.32, rand),
      });
    }
  }

  for (const [bellBar, notes] of BELLS) {
    if (bellBar !== bar) continue;
    for (const midi of notes) {
      events.push({ layer: "bell", midi, startBeat: base, durationBeats: BEATS_PER_BAR, velocity: vary(0.5, rand) });
    }
  }

  return events.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
}

/** All events of the whole loop (bars 0..15). */
export function scheduleLoop(): ScoreEvent[] {
  const all: ScoreEvent[] = [];
  for (let bar = 0; bar < BARS_PER_LOOP; bar++) all.push(...scheduleBar(bar));
  return all;
}
