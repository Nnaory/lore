/**
 * chapter-choices.test.ts - property test for the five CHAPTERS boxes.
 *
 * Why: every box 1..5 is selectable and the chosen number is the chapter count,
 * so exactly one box is selected and all are enabled. Invalid input is reported
 * as `{ ok: false, reason }` (repo result-union convention), never thrown.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { chapterSquares } from "@/lib/prep/chapter-choices";

const RUNS = { numRuns: 100 };
const chaptersArb = fc.constantFrom(1, 2, 3, 4, 5);

describe("CHAPTERS boxes", () => {
  it("returns 5 enabled boxes numbered 1..5 with exactly the chosen one selected", () => {
    fc.assert(
      fc.property(chaptersArb, (chapters) => {
        const r = chapterSquares(chapters);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.squares.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
        expect(r.squares.every((s) => s.enabled)).toBe(true);
        const selected = r.squares.filter((s) => s.selected);
        expect(selected.map((s) => s.n)).toEqual([chapters]);
      }),
      RUNS,
    );
  });

  it("returns ok:false for anything but an integer 1..5", () => {
    fc.assert(
      fc.property(fc.oneof(fc.integer(), fc.double(), fc.constantFrom(0, 6, -1, 2.5)), (n) => {
        fc.pre(!(Number.isInteger(n) && n >= 1 && n <= 5));
        expect(chapterSquares(n)).toEqual({ ok: false, reason: "invalid_chapters" });
      }),
      RUNS,
    );
    expect(chapterSquares("3" as unknown as number).ok).toBe(false);
  });
});
