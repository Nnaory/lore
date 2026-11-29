/**
 * Tests: music-score (the background song as data).
 *
 * Checks the properties that matter without listening: loop length, every note inside its
 * layer's range, nothing running past the end of the loop, harmony per bar, and determinism.
 */

import { describe, expect, it } from "vitest";
import {
  BARS_PER_LOOP,
  BEATS_PER_BAR,
  BPM,
  LAYER_RANGES,
  loopLengthBeats,
  midiToHz,
  scheduleBar,
  scheduleLoop,
  wrapBarIndex,
  type Layer,
} from "@/lib/audio/music-score";

describe("music-score", () => {
  it("is a 16-bar waltz in 3/4 at 84 BPM (48 beats)", () => {
    expect(BPM).toBe(84);
    expect(BEATS_PER_BAR).toBe(3);
    expect(BARS_PER_LOOP).toBe(16);
    expect(loopLengthBeats).toBe(48);
  });

  it("puts every note inside the range of its layer", () => {
    for (const e of scheduleLoop()) {
      const range = LAYER_RANGES[e.layer];
      expect(e.midi, `${e.layer} ${e.midi}`).toBeGreaterThanOrEqual(range.min);
      expect(e.midi, `${e.layer} ${e.midi}`).toBeLessThanOrEqual(range.max);
      expect(Number.isInteger(e.midi)).toBe(true);
    }
  });

  it("keeps every event inside its own bar start and inside the loop", () => {
    for (let bar = 0; bar < BARS_PER_LOOP; bar++) {
      for (const e of scheduleBar(bar)) {
        expect(e.startBeat).toBeGreaterThanOrEqual(bar * BEATS_PER_BAR);
        expect(e.startBeat).toBeLessThan((bar + 1) * BEATS_PER_BAR);
        expect(e.durationBeats).toBeGreaterThan(0);
        // Nothing is written to ring past the end of its bar, so nothing crosses the loop end.
        expect(e.startBeat + e.durationBeats).toBeLessThanOrEqual((bar + 1) * BEATS_PER_BAR + 1e-9);
        expect(e.startBeat + e.durationBeats).toBeLessThanOrEqual(loopLengthBeats + 1e-9);
        expect(e.velocity).toBeGreaterThan(0);
        expect(e.velocity).toBeLessThanOrEqual(1);
      }
    }
  });

  it("has every layer, melody in every bar and a bass pluck on beat 1 of every bar", () => {
    const layers = new Set<Layer>(scheduleLoop().map((e) => e.layer));
    expect([...layers].sort()).toEqual(["arp", "bass", "bell", "melody", "pad"]);
    for (let bar = 0; bar < BARS_PER_LOOP; bar++) {
      const events = scheduleBar(bar);
      expect(events.some((e) => e.layer === "melody")).toBe(true);
      expect(events.some((e) => e.layer === "bass" && e.startBeat === bar * BEATS_PER_BAR)).toBe(true);
    }
  });

  it("rings a low bell only at the start of each phrase (bars 0 and 8)", () => {
    const bellBars = new Set<number>();
    for (let bar = 0; bar < BARS_PER_LOOP; bar++) {
      if (scheduleBar(bar).some((e) => e.layer === "bell")) bellBars.add(bar);
    }
    expect([...bellBars]).toEqual([0, 8]);
  });

  it("follows the progression through the bass roots (Am F Dm E Am F Dm/E Am | C G F E7 C G F E)", () => {
    const rootOf = (bar: number) => scheduleBar(bar).filter((e) => e.layer === "bass").map((e) => e.midi % 12);
    const A = 9, F = 5, D = 2, E = 4, C = 0, G = 7;
    const expected = [[A], [F], [D], [E], [A], [F], [D, E], [A], [C], [G], [F], [E], [C], [G], [F], [E]];
    for (let bar = 0; bar < BARS_PER_LOOP; bar++) expect(rootOf(bar)).toEqual(expected[bar]);
  });

  it("uses the harmonic-minor dominant: G# in the E chord bars", () => {
    const padPitchClasses = (bar: number) => new Set(scheduleBar(bar).filter((e) => e.layer === "pad").map((e) => e.midi % 12));
    expect(padPitchClasses(3).has(8)).toBe(true); // G#
    expect(padPitchClasses(11).has(2)).toBe(true); // E7 has the D
  });

  it("is deterministic: the same bar always gives the same events", () => {
    for (let bar = 0; bar < BARS_PER_LOOP; bar++) {
      expect(scheduleBar(bar)).toEqual(scheduleBar(bar));
    }
    expect(scheduleLoop()).toEqual(scheduleLoop());
  });

  it("wraps bar indices around the loop and survives odd input", () => {
    expect(scheduleBar(16)).toEqual(scheduleBar(0));
    expect(scheduleBar(-1)).toEqual(scheduleBar(15));
    expect(wrapBarIndex(35)).toBe(3);
    expect(wrapBarIndex(Number.NaN)).toBe(0);
    expect(wrapBarIndex(2.9)).toBe(2);
  });

  it("converts MIDI to Hz (A4 = 440, an octave doubles)", () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(midiToHz(81)).toBeCloseTo(880, 6);
  });
});
