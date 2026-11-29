/**
 * Tests: game components trigger the right sound effects, from the results they already have.
 *
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AudioProvider } from "@/components/audio/AudioProvider";
import { StageDialogue } from "@/components/stage/StageDialogue";
import { StagePuzzle } from "@/components/stage/StagePuzzle";
import { dummyStory } from "@/data/dummy-campaign";
import { RESULT_SFX_DELAY_SECONDS } from "@/lib/audio/sfx-defs";
import { makeFakeEngine, played } from "./fake-engine";

const puzzle = dummyStory.puzzles[0];
const right = puzzle.correct_choice_id;
const wrong = puzzle.choices.find((c) => c.choice_id !== right)!.choice_id;

function puzzleView(engine = makeFakeEngine()) {
  render(
    <AudioProvider engineFactory={() => engine}>
      <StagePuzzle puzzle={puzzle} pacing="fast" seed={1} onComplete={vi.fn()} />
    </AudioProvider>,
  );
  return engine;
}

afterEach(cleanup);

describe("sound effects from the puzzle", () => {
  it("plays select when an option is picked", () => {
    const engine = puzzleView();
    fireEvent.click(screen.getByTestId(`choice-${wrong}`));
    expect(played(engine)).toEqual(["select"]);
  });

  it("plays no sound for a submit with nothing chosen", () => {
    const engine = puzzleView();
    fireEvent.click(screen.getByTestId("puzzle-submit"));
    expect(played(engine)).toEqual([]);
  });

  it("plays confirm then correct exactly once for a right answer", () => {
    const engine = puzzleView();
    fireEvent.click(screen.getByTestId(`choice-${right}`));
    fireEvent.click(screen.getByTestId("puzzle-submit"));
    expect(played(engine)).toEqual(["select", "confirm", "correct"]);
    expect(engine.playSfx).toHaveBeenLastCalledWith("correct", RESULT_SFX_DELAY_SECONDS);
    // Locked after a right answer: more clicks make no more sounds.
    fireEvent.click(screen.getByTestId(`choice-${wrong}`));
    expect(played(engine)).toEqual(["select", "confirm", "correct"]);
  });

  it("plays confirm then wrong exactly once for a wrong answer, and again on a retry", () => {
    const engine = puzzleView();
    fireEvent.click(screen.getByTestId(`choice-${wrong}`));
    fireEvent.click(screen.getByTestId("puzzle-submit"));
    expect(played(engine)).toEqual(["select", "confirm", "wrong"]);
    fireEvent.click(screen.getByTestId(`choice-${wrong}`));
    fireEvent.click(screen.getByTestId("puzzle-submit"));
    expect(played(engine).filter((n) => n === "wrong")).toHaveLength(2);
  });

  it("the same flow works with no provider (no sound, same result)", () => {
    render(<StagePuzzle puzzle={puzzle} pacing="fast" seed={1} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByTestId(`choice-${right}`));
    fireEvent.click(screen.getByTestId("puzzle-submit"));
    expect(screen.getByTestId("puzzle-continue")).toBeTruthy();
  });
});
describe("sound effects from the dialogue", () => {
  function dialogue(onAdvance = vi.fn(), canAdvance = true) {
    const engine = makeFakeEngine();
    render(
      <AudioProvider engineFactory={() => engine}>
        <StageDialogue
          layout="desktop"
          entry={{ kind: "narration", text: "The gate creaks open." }}
          entryKey="k1"
          mode="fast"
          onModeChange={vi.fn()}
          canAdvance={canAdvance}
          onAdvance={onAdvance}
          onOpenLog={vi.fn()}
        />
      </AudioProvider>,
    );
    return { engine, onAdvance };
  }

  it("plays advance when the player moves to the next line", () => {
    const { engine, onAdvance } = dialogue();
    fireEvent.click(screen.getByTestId("story-main"));
    expect(onAdvance).toHaveBeenCalledTimes(1);
    expect(played(engine)).toEqual(["advance"]);
  });

  it("plays no advance sound when the story cannot advance", () => {
    const { engine, onAdvance } = dialogue(vi.fn(), false);
    fireEvent.click(screen.getByTestId("story-main"));
    expect(onAdvance).not.toHaveBeenCalled();
    expect(played(engine)).toEqual([]);
  });

  it("plays nothing while the typewriter runs (no per-letter sound)", () => {
    const { engine } = dialogue();
    expect(played(engine)).toEqual([]);
  });
});
