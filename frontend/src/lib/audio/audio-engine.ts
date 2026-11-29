/**
 * audio-engine: the Web Audio player for the procedural music and sound effects.
 *
 * Why: music and effects are synthesised (see music-score and sfx-defs), so something has to turn
 * those tables into oscillators, filters and gains. This file is that player and nothing else: it
 * does not know about React, the game or the preferences UI.
 *
 * Shape: master gain -> soft lowpass -> destination, plus a cheap "reverb" (a short feedback delay
 * mixed in at low level). Music and effects have separate buses so each has its own volume. Music
 * is scheduled with the standard lookahead pattern (a 25 ms timer schedules whatever falls in the
 * next 0.2 s), fades in and out over 1.5 s, and the context is suspended while the tab is hidden.
 *
 * Safety: without an AudioContext (SSR, jsdom, very old browsers) every function is a no-op that
 * returns `{ ok: false, reason: "unsupported" }`. Nothing here throws; every public function wraps
 * its work and answers with a result union. The context is created lazily on first use, which
 * happens inside a user gesture, because browsers refuse to start audio before one.
 *
 * The AudioContext can be injected (`deps.createContext`) so tests run with a fake.
 */

import {
  BAR_SECONDS,
  BARS_PER_LOOP,
  BEATS_PER_BAR,
  BEAT_SECONDS,
  midiToHz,
  scheduleBar,
  type Layer,
  type ScoreEvent,
} from "./music-score";
import { SFX_DEFS, type SfxDef, type SfxName } from "./sfx-defs";

// ---------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------

export const MUSIC_VOLUME = 0.18;
export const SFX_VOLUME = 0.35;
export const MUSIC_FADE_SECONDS = 1.5;
/** Timer period of the music scheduler. */
export const SCHEDULER_INTERVAL_MS = 25;
/** How far ahead of the clock notes are handed to Web Audio. */
export const SCHEDULE_AHEAD_SECONDS = 0.2;
/** Most sound effects sounding at once; extra ones are dropped. */
export const MAX_ACTIVE_SFX = 6;

const SILENCE = 0.0001;

// ---------------------------------------------------------------------------
// Minimal structural types for the part of Web Audio used here. Tests implement them.
// ---------------------------------------------------------------------------

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
  cancelScheduledValues(time: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: unknown): unknown;
  disconnect(): unknown;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: string;
  frequency: AudioParamLike;
  detune: AudioParamLike;
  start(when?: number): unknown;
  stop(when?: number): unknown;
  onended: ((ev?: unknown) => unknown) | null;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: string;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface DelayNodeLike extends AudioNodeLike {
  delayTime: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface BufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  start(when?: number): unknown;
  stop(when?: number): unknown;
  onended: ((ev?: unknown) => unknown) | null;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: unknown;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createDelay(maxDelayTime?: number): DelayNodeLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): BufferSourceNodeLike;
  resume(): Promise<unknown>;
  suspend(): Promise<unknown>;
  close(): Promise<unknown>;
}

/** The part of `document` the engine listens to. */
export interface VisibilityTarget {
  readonly visibilityState?: string;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

export interface AudioEngineDeps {
  /** Returns a context, or null when the platform has none. Called at most once. */
  createContext?: () => AudioContextLike | null;
  /** Where `visibilitychange` is heard. Defaults to `document` when it exists. */
  visibility?: VisibilityTarget | null;
}

export type EngineResult =
  | { ok: true }
  | { ok: false; reason: "unsupported" | "disabled" | "busy" | "error" };

export interface AudioEngine {
  /** True when this platform can make sound at all (does not create the context). */
  isSupported(): boolean;
  /** Starts the looping music with a fade-in. Needs `music` enabled. */
  startMusic(): EngineResult;
  /** Fades the music out over 1.5 s and stops the scheduler right away. */
  stopMusic(): EngineResult;
  /** Plays one effect, `delaySeconds` from now. */
  playSfx(name: SfxName, delaySeconds?: number): EngineResult;
  setMusicEnabled(enabled: boolean): void;
  setSfxEnabled(enabled: boolean): void;
  /** Call from a user gesture: creates the context and resumes it. */
  resume(): Promise<EngineResult>;
  /** Stops everything and releases the context. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Default context factory (feature-detected; Safari older than 14.1 uses webkitAudioContext)
// ---------------------------------------------------------------------------

type ContextCtor = new () => AudioContextLike;

export function createBrowserContext(): AudioContextLike | null {
  try {
    if (typeof window === "undefined") return null;
    const w = window as unknown as { AudioContext?: ContextCtor; webkitAudioContext?: ContextCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    return Ctor ? new Ctor() : null;
  } catch {
    return null;
  }
}

function defaultVisibilityTarget(): VisibilityTarget | null {
  return typeof document === "undefined" ? null : (document as unknown as VisibilityTarget);
}

// ---------------------------------------------------------------------------
// Instrument table: how each score layer sounds. Partials are oscillators per note.
// ---------------------------------------------------------------------------

type Voice = { wave: string; ratio: number; gain: number; detuneCents?: number; decayScale?: number };
type Instrument = {
  partials: readonly Voice[];
  attack: number;
  /** Seconds the note takes to die away (pads use `release` instead). */
  decay: number;
  /** Pads hold for the note length and then release. */
  sustained?: boolean;
  release?: number;
  /** Master level of the layer. */
  level: number;
  lowpass?: { freq: number; q: number };
};

const INSTRUMENTS: Record<Layer, Instrument> = {
  // Music box: a clean tone and a bright, quickly fading tine two octaves up.
  melody: {
    partials: [
      { wave: "sine", ratio: 1, gain: 1 },
      { wave: "sine", ratio: 4, gain: 0.22, decayScale: 0.3 },
    ],
    attack: 0.003,
    decay: 1.3,
    level: 0.5,
  },
  // Celesta: soft, short, damped.
  arp: {
    partials: [
      { wave: "sine", ratio: 1, gain: 1 },
      { wave: "triangle", ratio: 2, gain: 0.2, decayScale: 0.5 },
    ],
    attack: 0.004,
    decay: 0.55,
    level: 0.3,
  },
  // Plucked bass.
  bass: {
    partials: [
      { wave: "triangle", ratio: 1, gain: 1 },
      { wave: "sine", ratio: 0.5, gain: 0.4 },
    ],
    attack: 0.006,
    decay: 0.9,
    level: 0.55,
    lowpass: { freq: 700, q: 0.7 },
  },
  // Pad: two slightly detuned oscillators through a lowpass, slow attack and release.
  pad: {
    partials: [
      { wave: "sawtooth", ratio: 1, gain: 1, detuneCents: -7 },
      { wave: "sawtooth", ratio: 1, gain: 1, detuneCents: 7 },
    ],
    attack: 0.7,
    decay: 0,
    sustained: true,
    release: 0.9,
    level: 0.16,
    lowpass: { freq: 650, q: 0.5 },
  },
  // Low bell: inharmonic partials, long ring.
  bell: {
    partials: [
      { wave: "sine", ratio: 1, gain: 1 },
      { wave: "sine", ratio: 2.76, gain: 0.3, decayScale: 0.6 },
      { wave: "sine", ratio: 5.4, gain: 0.12, decayScale: 0.3 },
    ],
    attack: 0.005,
    decay: 2.6,
    level: 0.45,
  },
};

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

type Graph = {
  ctx: AudioContextLike;
  master: GainNodeLike;
  musicBus: GainNodeLike;
  musicFade: GainNodeLike;
  sfxBus: GainNodeLike;
  noise: AudioBufferLike;
};

type Stoppable = { stop(when?: number): unknown; onended: ((ev?: unknown) => unknown) | null };

export function createAudioEngine(deps: AudioEngineDeps = {}): AudioEngine {
  const makeContext = deps.createContext ?? createBrowserContext;

  let graph: Graph | null = null;
  let unsupported = false;
  let musicEnabled = true;
  let sfxEnabled = true;

  // Music scheduler state.
  let timer: ReturnType<typeof setInterval> | null = null;
  let nextBar = 0;
  let nextBarTime = 0;
  const musicVoices = new Set<Stoppable>();

  // SFX state: end times (context clock) of the effects still sounding.
  let sfxEnds: number[] = [];

  // Visibility handling.
  let visibilityTarget: VisibilityTarget | null = null;
  let suspendedByVisibility = false;
  let disposed = false;

  function ensureGraph(): Graph | null {
    if (graph) return graph;
    if (unsupported || disposed) return null;
    const ctx = makeContext();
    if (!ctx) {
      unsupported = true;
      return null;
    }
    const master = ctx.createGain();
    master.gain.value = 1;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 7000;
    tone.Q.value = 0.5;
    master.connect(tone);
    tone.connect(ctx.destination);

    // Cheap reverb: a short delay that feeds itself quietly, mixed in low.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.23;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    tone.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = MUSIC_VOLUME;
    const musicFade = ctx.createGain();
    musicFade.gain.value = 0;
    musicBus.connect(musicFade);
    musicFade.connect(master);
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_VOLUME;
    sfxBus.connect(master);

    graph = { ctx, master, musicBus, musicFade, sfxBus, noise: makeNoise(ctx) };
    attachVisibility();
    return graph;
  }

  /** One second of white noise from a fixed-seed generator (so it is the same every run). */
  function makeNoise(ctx: AudioContextLike): AudioBufferLike {
    const length = Math.max(1, Math.floor(ctx.sampleRate));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let s = 0x2f6e2b1;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      data[i] = (s / 4294967296) * 2 - 1;
    }
    return buffer;
  }

  function attachVisibility(): void {
    const target = deps.visibility === undefined ? defaultVisibilityTarget() : deps.visibility;
    if (!target) return;
    visibilityTarget = target;
    target.addEventListener("visibilitychange", onVisibility);
  }

  function onVisibility(): void {
    try {
      if (!graph || !visibilityTarget) return;
      const { ctx } = graph;
      if (visibilityTarget.visibilityState === "hidden") {
        suspendedByVisibility = true;
        void Promise.resolve(ctx.suspend()).catch(() => {});
      } else if (suspendedByVisibility) {
        suspendedByVisibility = false;
        void Promise.resolve(ctx.resume()).catch(() => {});
      }
    } catch {
      // never throw from an event listener
    }
  }

  // ---- music ---------------------------------------------------------------

  function playNote(g: Graph, event: ScoreEvent, when: number): void {
    const inst = INSTRUMENTS[event.layer];
    const { ctx } = g;
    const hz = midiToHz(event.midi);
    const noteSeconds = event.durationBeats * BEAT_SECONDS;
    const peak = Math.max(SILENCE, event.velocity * inst.level);
    const holdEnd = when + noteSeconds;
    const end = inst.sustained ? holdEnd + (inst.release ?? 0.5) : when + inst.decay;

    let filter: BiquadFilterNodeLike | null = null;
    let out: AudioNodeLike = g.musicBus;
    if (inst.lowpass) {
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = inst.lowpass.freq;
      filter.Q.value = inst.lowpass.q;
      filter.connect(g.musicBus);
      out = filter;
    }

    for (const partial of inst.partials) {
      const osc = ctx.createOscillator();
      osc.type = partial.wave;
      osc.frequency.value = hz * partial.ratio;
      if (partial.detuneCents) osc.detune.value = partial.detuneCents;
      const env = ctx.createGain();
      const top = Math.max(SILENCE, peak * partial.gain);
      env.gain.setValueAtTime(0, when);
      env.gain.linearRampToValueAtTime(top, when + inst.attack);
      let stopAt: number;
      if (inst.sustained) {
        env.gain.setValueAtTime(top, Math.max(when + inst.attack, holdEnd));
        env.gain.linearRampToValueAtTime(0, end);
        stopAt = end + 0.05;
      } else {
        const decayEnd = when + inst.decay * (partial.decayScale ?? 1);
        env.gain.exponentialRampToValueAtTime(SILENCE, decayEnd);
        stopAt = decayEnd + 0.05;
      }
      osc.connect(env);
      env.connect(out);
      osc.start(when);
      osc.stop(stopAt);
      musicVoices.add(osc);
      osc.onended = () => {
        musicVoices.delete(osc);
        safe(() => {
          osc.disconnect();
          env.disconnect();
          if (filter && musicVoices.size === 0) filter.disconnect();
        });
      };
    }
  }

  function scheduleBarAt(g: Graph, barIndex: number, barStart: number): void {
    for (const event of scheduleBar(barIndex)) {
      const barOffsetBeats = event.startBeat - barIndex * BEATS_PER_BAR;
      playNote(g, event, barStart + barOffsetBeats * BEAT_SECONDS);
    }
  }

  function tick(): void {
    try {
      if (!graph) return;
      const { ctx } = graph;
      // After a long stall (tab asleep) do not replay the bars that were missed.
      if (nextBarTime < ctx.currentTime - BAR_SECONDS) nextBarTime = ctx.currentTime + 0.05;
      while (nextBarTime < ctx.currentTime + SCHEDULE_AHEAD_SECONDS) {
        scheduleBarAt(graph, nextBar % BARS_PER_LOOP, nextBarTime);
        nextBar = (nextBar + 1) % BARS_PER_LOOP;
        nextBarTime += BAR_SECONDS;
      }
    } catch {
      // keep the timer alive; the next tick tries again
    }
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function startMusic(): EngineResult {
    try {
      if (!musicEnabled) return { ok: false, reason: "disabled" };
      const g = ensureGraph();
      if (!g) return { ok: false, reason: "unsupported" };
      const { ctx, musicFade } = g;
      const now = ctx.currentTime;
      const resuming = timer !== null;
      if (ctx.state === "suspended" && !suspendedByVisibility) void Promise.resolve(ctx.resume()).catch(() => {});

      const current = musicFade.gain.value;
      musicFade.gain.cancelScheduledValues(now);
      musicFade.gain.setValueAtTime(current, now);
      musicFade.gain.linearRampToValueAtTime(1, now + MUSIC_FADE_SECONDS);

      if (!resuming) {
        nextBar = 0;
        nextBarTime = now + 0.1;
        timer = setInterval(tick, SCHEDULER_INTERVAL_MS);
        tick();
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  function stopMusic(): EngineResult {
    try {
      const wasRunning = timer !== null;
      clearTimer();
      if (!graph) return unsupported ? { ok: false, reason: "unsupported" } : { ok: true };
      if (!wasRunning) return { ok: true };
      const { ctx, musicFade } = graph;
      const now = ctx.currentTime;
      const current = musicFade.gain.value;
      musicFade.gain.cancelScheduledValues(now);
      musicFade.gain.setValueAtTime(current, now);
      musicFade.gain.linearRampToValueAtTime(0, now + MUSIC_FADE_SECONDS);
      // Notes already handed to Web Audio would otherwise play on after the fade.
      const cutoff = now + MUSIC_FADE_SECONDS + 0.05;
      for (const voice of musicVoices) safe(() => voice.stop(cutoff));
      return { ok: true };
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  // ---- sound effects -------------------------------------------------------

  function playSfxDef(g: Graph, def: SfxDef, t0: number): void {
    const { ctx } = g;
    for (const o of def.oscillators) {
      const start = t0 + o.delay;
      const end = start + o.duration;
      const osc = ctx.createOscillator();
      osc.type = o.wave;
      osc.frequency.setValueAtTime(o.freqStart, start);
      if (o.freqEnd !== o.freqStart) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, end);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(o.gain, start + o.attack);
      env.gain.exponentialRampToValueAtTime(SILENCE, end);
      let filter: BiquadFilterNodeLike | null = null;
      osc.connect(env);
      if (o.filter) {
        filter = ctx.createBiquadFilter();
        filter.type = o.filter.type;
        filter.frequency.value = o.filter.freq;
        filter.Q.value = o.filter.q;
        env.connect(filter);
        filter.connect(g.sfxBus);
      } else {
        env.connect(g.sfxBus);
      }
      osc.start(start);
      osc.stop(end + 0.03);
      osc.onended = () => safe(() => {
        osc.disconnect();
        env.disconnect();
        filter?.disconnect();
      });
    }
    for (const n of def.noise) {
      const start = t0 + n.delay;
      const end = start + n.duration;
      const src = ctx.createBufferSource();
      src.buffer = g.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = n.filter.type;
      filter.Q.value = n.filter.q;
      filter.frequency.setValueAtTime(n.filter.freqStart, start);
      if (n.filter.freqEnd !== n.filter.freqStart) filter.frequency.exponentialRampToValueAtTime(n.filter.freqEnd, end);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(n.gain, start + n.attack);
      env.gain.exponentialRampToValueAtTime(SILENCE, end);
      src.connect(filter);
      filter.connect(env);
      env.connect(g.sfxBus);
      src.start(start);
      src.stop(end + 0.03);
      src.onended = () => safe(() => {
        src.disconnect();
        filter.disconnect();
        env.disconnect();
      });
    }
  }

  function playSfx(name: SfxName, delaySeconds = 0): EngineResult {
    try {
      if (!sfxEnabled) return { ok: false, reason: "disabled" };
      const def = SFX_DEFS[name];
      if (!def) return { ok: false, reason: "error" };
      const g = ensureGraph();
      if (!g) return { ok: false, reason: "unsupported" };
      const now = g.ctx.currentTime;
      sfxEnds = sfxEnds.filter((end) => end > now);
      if (sfxEnds.length >= MAX_ACTIVE_SFX) return { ok: false, reason: "busy" };
      const delay = Number.isFinite(delaySeconds) && delaySeconds > 0 ? delaySeconds : 0;
      const t0 = now + delay + 0.005;
      let longest = 0;
      for (const o of def.oscillators) longest = Math.max(longest, o.delay + o.duration);
      for (const n of def.noise) longest = Math.max(longest, n.delay + n.duration);
      sfxEnds.push(t0 + longest);
      if (g.ctx.state === "suspended" && !suspendedByVisibility) void Promise.resolve(g.ctx.resume()).catch(() => {});
      playSfxDef(g, def, t0);
      return { ok: true };
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  // ---- lifecycle -----------------------------------------------------------

  async function resume(): Promise<EngineResult> {
    try {
      const g = ensureGraph();
      if (!g) return { ok: false, reason: "unsupported" };
      if (g.ctx.state === "suspended") await g.ctx.resume();
      return { ok: true };
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  function dispose(): void {
    disposed = true;
    clearTimer();
    safe(() => visibilityTarget?.removeEventListener("visibilitychange", onVisibility));
    visibilityTarget = null;
    const g = graph;
    graph = null;
    musicVoices.clear();
    sfxEnds = [];
    if (g) safe(() => void Promise.resolve(g.ctx.close()).catch(() => {}));
  }

  /** Without creating a context: can this platform make one? (Injected factories are assumed to.) */
  function makeContextAvailable(): boolean {
    if (deps.createContext) return true;
    if (typeof window === "undefined") return false;
    const w = window as unknown as { AudioContext?: unknown; webkitAudioContext?: unknown };
    return Boolean(w.AudioContext ?? w.webkitAudioContext);
  }

  return {
    isSupported: () => {
      if (graph) return true;
      if (unsupported) return false;
      return makeContextAvailable();
    },
    startMusic,
    stopMusic,
    playSfx,
    setMusicEnabled(enabled) {
      musicEnabled = enabled;
      if (!enabled) stopMusic();
    },
    setSfxEnabled(enabled) {
      sfxEnabled = enabled;
    },
    resume,
    dispose,
  };


}

function safe(fn: () => void): void {
  try {
    fn();
  } catch {
    // cleanup is best effort
  }
}
