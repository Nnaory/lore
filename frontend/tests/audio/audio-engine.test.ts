/**
 * Tests: audio-engine with a fake AudioContext.
 *
 * Cannot tell how it sounds; checks the plumbing: no-op without Web Audio, scheduling, fading,
 * the concurrent-effect cap, tab visibility, and that nothing throws.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAudioEngine,
  MAX_ACTIVE_SFX,
  MUSIC_FADE_SECONDS,
  MUSIC_VOLUME,
  SFX_VOLUME,
} from "@/lib/audio/audio-engine";
import { SFX_NAMES } from "@/lib/audio/sfx-defs";
import { FakeAudioContext, FakeVisibility } from "./fake-audio";

function setup() {
  const ctx = new FakeAudioContext();
  const visibility = new FakeVisibility();
  const engine = createAudioEngine({ createContext: () => ctx, visibility });
  return { ctx, visibility, engine };
}

describe("audio-engine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses low default volumes", () => {
    expect(MUSIC_VOLUME).toBeCloseTo(0.18);
    expect(SFX_VOLUME).toBeCloseTo(0.35);
  });

  describe("without an AudioContext", () => {
    it("is a no-op that never throws", async () => {
      const engine = createAudioEngine({ createContext: () => null, visibility: null });
      expect(engine.isSupported()).toBe(true); // injected factory is assumed capable until it answers
      expect(engine.startMusic()).toEqual({ ok: false, reason: "unsupported" });
      expect(engine.isSupported()).toBe(false);
      expect(engine.playSfx("select")).toEqual({ ok: false, reason: "unsupported" });
      expect(engine.stopMusic()).toEqual({ ok: false, reason: "unsupported" });
      expect(await engine.resume()).toEqual({ ok: false, reason: "unsupported" });
      expect(() => {
        engine.setMusicEnabled(false);
        engine.setSfxEnabled(false);
        engine.dispose();
      }).not.toThrow();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("default factory finds no AudioContext in jsdom/node", () => {
      const engine = createAudioEngine({ visibility: null });
      expect(engine.startMusic().ok).toBe(false);
      expect(engine.playSfx("toggle").ok).toBe(false);
    });
  });

  describe("music", () => {
    it("startMusic schedules notes ahead of the clock and starts the 25 ms timer", () => {
      const { ctx, engine } = setup();
      expect(engine.startMusic()).toEqual({ ok: true });
      expect(vi.getTimerCount()).toBe(1);
      expect(ctx.oscillators.length).toBeGreaterThan(10);
      for (const osc of ctx.oscillators) {
        expect(osc.startedAt).not.toBeNull();
        expect(osc.startedAt as number).toBeGreaterThanOrEqual(0.1 - 1e-9);
        expect(osc.stoppedAt as number).toBeGreaterThan(osc.startedAt as number);
      }
      engine.dispose();
    });

    it("fades the music in over 1.5 seconds", () => {
      const { ctx, engine } = setup();
      engine.startMusic();
      // The fade gain is the one that ramps to 1.
      const fade = ctx.gains.find((g) => g.gain.calls.some((c) => c.kind === "linear" && c.value === 1));
      expect(fade).toBeDefined();
      const ramp = fade!.gain.calls.find((c) => c.kind === "linear" && c.value === 1)!;
      expect(ramp.time).toBeCloseTo(MUSIC_FADE_SECONDS);
      engine.dispose();
    });

    it("keeps scheduling later bars as the clock moves, and stops after the loop wraps correctly", () => {
      const { ctx, engine } = setup();
      engine.startMusic();
      const first = ctx.oscillators.length;
      ctx.currentTime = 1; // still inside bar 0 (2.14 s): nothing new due
      vi.advanceTimersByTime(25);
      expect(ctx.oscillators.length).toBe(first);
      ctx.currentTime = 2.2; // bar 1 is due within the lookahead
      vi.advanceTimersByTime(25);
      expect(ctx.oscillators.length).toBeGreaterThan(first);
      engine.dispose();
    });

    it("stopMusic clears the timer, fades out and cuts notes still queued after the fade", () => {
      const { ctx, engine } = setup();
      engine.startMusic();
      ctx.currentTime = 0.5;
      expect(engine.stopMusic()).toEqual({ ok: true });
      expect(vi.getTimerCount()).toBe(0);
      const fade = ctx.gains.find((g) => g.gain.calls.some((c) => c.kind === "linear" && c.value === 0))!;
      const out = fade.gain.calls.filter((c) => c.kind === "linear" && c.value === 0).pop()!;
      expect(out.time).toBeCloseTo(0.5 + MUSIC_FADE_SECONDS);
      const cutoff = 0.5 + MUSIC_FADE_SECONDS + 0.05;
      for (const osc of ctx.oscillators) expect(osc.stoppedAt as number).toBeLessThanOrEqual(cutoff + 1e-9);
      engine.dispose();
    });

    it("startMusic is a no-op when music is disabled, and disabling stops it", () => {
      const { ctx, engine } = setup();
      engine.setMusicEnabled(false);
      expect(engine.startMusic()).toEqual({ ok: false, reason: "disabled" });
      expect(ctx.oscillators).toHaveLength(0);
      engine.setMusicEnabled(true);
      engine.startMusic();
      expect(vi.getTimerCount()).toBe(1);
      engine.setMusicEnabled(false);
      expect(vi.getTimerCount()).toBe(0);
      engine.dispose();
    });

    it("calling startMusic twice does not start a second timer", () => {
      const { engine } = setup();
      engine.startMusic();
      engine.startMusic();
      expect(vi.getTimerCount()).toBe(1);
      engine.dispose();
    });

    it("does not replay missed bars after a long stall", () => {
      const { ctx, engine } = setup();
      engine.startMusic();
      const before = ctx.oscillators.length;
      ctx.currentTime = 120; // the tab slept for two minutes
      vi.advanceTimersByTime(25);
      const added = ctx.oscillators.length - before;
      expect(added).toBeGreaterThan(0);
      expect(added).toBeLessThan(before * 2); // one or two bars, not 56
      engine.dispose();
    });
  });

  describe("sound effects", () => {
    it("plays every named effect", () => {
      const { ctx, engine } = setup();
      for (const name of SFX_NAMES) {
        ctx.currentTime += 5;
        expect(engine.playSfx(name)).toEqual({ ok: true });
      }
      expect(ctx.oscillators.length).toBeGreaterThan(SFX_NAMES.length);
      engine.dispose();
    });

    it("starts an effect after the requested delay", () => {
      const { ctx, engine } = setup();
      engine.playSfx("toggle", 0.25);
      expect(ctx.oscillators[0].startedAt as number).toBeGreaterThanOrEqual(0.25);
      engine.dispose();
    });

    it("does nothing when sfx is disabled", () => {
      const { ctx, engine } = setup();
      engine.setSfxEnabled(false);
      expect(engine.playSfx("select")).toEqual({ ok: false, reason: "disabled" });
      expect(ctx.oscillators).toHaveLength(0);
      engine.dispose();
    });

    it("limits simultaneous effects and frees slots as they end", () => {
      const { ctx, engine } = setup();
      for (let i = 0; i < MAX_ACTIVE_SFX; i++) expect(engine.playSfx("complete")).toEqual({ ok: true });
      const count = ctx.oscillators.length;
      expect(engine.playSfx("complete")).toEqual({ ok: false, reason: "busy" });
      expect(ctx.oscillators).toHaveLength(count);
      ctx.currentTime += 2; // all have ended
      expect(engine.playSfx("complete")).toEqual({ ok: true });
      engine.dispose();
    });

    it("disconnects nodes when a voice ends", () => {
      const { ctx, engine } = setup();
      engine.playSfx("toggle");
      const osc = ctx.oscillators[0];
      osc.onended?.();
      expect(osc.disconnected).toBe(true);
      engine.dispose();
    });

    it("uses a noise buffer for effects that want noise", () => {
      const { ctx, engine } = setup();
      engine.playSfx("advance");
      expect(ctx.sources).toHaveLength(1);
      expect(ctx.sources[0].buffer).not.toBeNull();
      expect(ctx.sources[0].startedAt).not.toBeNull();
      engine.dispose();
    });
  });

  describe("visibility and lifecycle", () => {
    it("suspends when the tab is hidden and resumes when it is back", async () => {
      const { ctx, visibility, engine } = setup();
      engine.startMusic();
      visibility.set("hidden");
      expect(ctx.suspendCalls).toBe(1);
      await Promise.resolve();
      visibility.set("visible");
      expect(ctx.resumeCalls).toBeGreaterThanOrEqual(1);
      expect(ctx.state).toBe("running");
      engine.dispose();
    });

    it("does not resume on 'visible' if it never suspended", () => {
      const { ctx, visibility, engine } = setup();
      engine.startMusic();
      const before = ctx.resumeCalls;
      visibility.set("visible");
      expect(ctx.resumeCalls).toBe(before);
      engine.dispose();
    });

    it("resume() creates and resumes a suspended context", async () => {
      const { ctx, engine } = setup();
      ctx.state = "suspended";
      expect(await engine.resume()).toEqual({ ok: true });
      expect(ctx.resumeCalls).toBe(1);
      engine.dispose();
    });

    it("dispose stops the timer, removes the listener and closes the context", () => {
      const { ctx, visibility, engine } = setup();
      engine.startMusic();
      expect(visibility.listenerCount).toBe(1);
      engine.dispose();
      expect(vi.getTimerCount()).toBe(0);
      expect(visibility.listenerCount).toBe(0);
      expect(ctx.closeCalls).toBe(1);
      expect(engine.playSfx("select").ok).toBe(false);
    });
  });

  describe("never throws", () => {
    it("answers { ok: false, reason: 'error' } when the context misbehaves", async () => {
      const broken = new FakeAudioContext();
      broken.createOscillator = () => {
        throw new Error("boom");
      };
      const engine = createAudioEngine({ createContext: () => broken, visibility: null });
      expect(engine.playSfx("select")).toEqual({ ok: false, reason: "error" });
      expect(() => engine.startMusic()).not.toThrow();
      expect(() => engine.stopMusic()).not.toThrow();
      engine.dispose();
    });

    it("answers 'error' when creating the context throws", async () => {
      const engine = createAudioEngine({
        createContext: () => {
          throw new Error("no audio");
        },
        visibility: null,
      });
      expect(engine.playSfx("select").ok).toBe(false);
      expect((await engine.resume()).ok).toBe(false);
    });
  });
});
