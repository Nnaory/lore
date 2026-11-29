/**
 * chapter-choices.ts — the five CHAPTERS boxes on the Prep screen.
 *
 * Why: the canvas draws boxes 1..5 (default 3). Every box is selectable and the
 * chosen number is the chapter count itself (form state `chapters`), so there is
 * no mapping and no disabled box. Pure function that returns a result union and
 * never throws; the caller turns a click into the `chapters_set` action.
 */

/** Number of boxes drawn. */
export const CHAPTER_BOX_COUNT = 5;

export interface ChapterSquare {
  /** Chapter count shown in the box, 1..5. */
  n: number;
  /** true for exactly the box that matches the current chapter count. */
  selected: boolean;
  /** Always true: every box can be chosen. */
  enabled: true;
}

export type ChapterSquaresResult =
  | { ok: true; squares: readonly ChapterSquare[] }
  | { ok: false; reason: "invalid_chapters" };

export function chapterSquares(chapters: number): ChapterSquaresResult {
  if (
    typeof chapters !== "number" ||
    !Number.isInteger(chapters) ||
    chapters < 1 ||
    chapters > CHAPTER_BOX_COUNT
  ) {
    return { ok: false, reason: "invalid_chapters" };
  }
  const squares = Array.from({ length: CHAPTER_BOX_COUNT }, (_, i): ChapterSquare => {
    const n = i + 1;
    return { n, selected: n === chapters, enabled: true };
  });
  return { ok: true, squares };
}
