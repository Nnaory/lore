/**
 * Tests: sfx-defs (declarative sound effects).
 */

import { describe, expect, it } from "vitest";
import {
  MAX_SFX_SECONDS,
  SFX_DEFS,
  SFX_NAMES,
  sfxDuration,
  validateSfxDef,
  type SfxDef,
  type SfxName,
} from "@/lib/audio/sfx-defs";

const EXPECTED: SfxName[] = [
  "select", "confirm", "correct", "wrong", "advance", "logOpen", "logClose", "toggle", "complete", "step",
];

describe("sfx-defs", () => {
  it("defines every effect name, once", () => {
    expect([...SFX_NAMES].sort()).toEqual([...EXPECTED].sort());
    for (const name of EXPECTED) expect(SFX_DEFS[name].name).toBe(name);
  });

  it.each(EXPECTED)("%s is valid and shorter than 1.2 s", (name) => {
    const def = SFX_DEFS[name];
    expect(validateSfxDef(def)).toEqual({ ok: true });
    expect(sfxDuration(def)).toBeGreaterThan(0);
    expect(sfxDuration(def)).toBeLessThan(MAX_SFX_SECONDS);
  });

  it("keeps effects quiet: no layer above gain 1", () => {
    for (const def of Object.values(SFX_DEFS)) {
      for (const o of def.oscillators) expect(o.gain).toBeLessThanOrEqual(1);
      for (const n of def.noise) expect(n.gain).toBeLessThanOrEqual(1);
    }
  });

  it("rejects bad definitions", () => {
    const good = SFX_DEFS.toggle;
    const osc = good.oscillators[0];
    const bad = (patch: Partial<typeof osc>): SfxDef => ({ ...good, oscillators: [{ ...osc, ...patch }] });
    expect(validateSfxDef(bad({ freqStart: 0 })).ok).toBe(false);
    expect(validateSfxDef(bad({ freqEnd: Number.NaN })).ok).toBe(false);
    expect(validateSfxDef(bad({ attack: 1, duration: 0.5 })).ok).toBe(false);
    expect(validateSfxDef(bad({ gain: 0 })).ok).toBe(false);
    expect(validateSfxDef(bad({ duration: 2 })).ok).toBe(false);
    expect(validateSfxDef({ ...good, oscillators: [], noise: [] }).ok).toBe(false);
  });
});
