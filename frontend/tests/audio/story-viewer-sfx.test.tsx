/**
 * Tests: StoryViewer fires the story-level sound effects (log, pacing toggle, completion).
 *
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { AudioProvider } from "@/components/audio/AudioProvider";
import { StoryViewer } from "@/components/story/StoryViewer";
import { dummyCampaign } from "@/data/dummy-campaign";
import { linearStory } from "../fixtures/linear-story";
import { makeFakeEngine, played } from "./fake-engine";

afterEach(cleanup);

function mount() {
  const engine = makeFakeEngine();
  const view = render(
    <AudioProvider engineFactory={() => engine}>
      <StoryViewer story={linearStory} characters={dummyCampaign.characters} />
    </AudioProvider>,
  );
  return { engine, view };
}

const click = (el: Element) => act(() => void fireEvent.click(el));

describe("StoryViewer sound effects", () => {
  it("plays logOpen and logClose for the chat log", () => {
    const { engine, view } = mount();
    click(view.getByTestId("log-chat-button"));
    expect(played(engine)).toEqual(["logOpen"]);
    click(view.getByTestId("chat-log-close"));
    expect(played(engine)).toEqual(["logOpen", "logClose"]);
  });

  it("plays toggle when the text speed changes, not when the same one is clicked again", () => {
    const { engine, view } = mount();
    // jsdom has no matchMedia, so the text speed starts as "fast".
    click(view.getByTestId("pacing-animate"));
    expect(played(engine)).toEqual(["toggle"]);
    click(view.getByTestId("pacing-animate"));
    expect(played(engine)).toEqual(["toggle"]);
    click(view.getByTestId("pacing-fast"));
    expect(played(engine)).toEqual(["toggle", "toggle"]);
  });
  it("plays complete exactly once when the story-complete report appears", () => {
    const { engine, view } = mount();
    for (let i = 0; i < 150 && !view.queryByTestId("story-report"); i++) {
      const choice = view.queryByTestId("choice-choice_B");
      if (view.queryByTestId("puzzle-interaction") && choice) {
        click(choice);
        click(view.getByTestId("puzzle-submit"));
        const next = view.queryByTestId("puzzle-continue");
        if (next) click(next);
        continue;
      }
      click(view.getByTestId("story-main"));
    }
    expect(view.queryByTestId("story-report")).toBeTruthy();
    const names = played(engine);
    expect(names.filter((n) => n === "complete")).toHaveLength(1);
    expect(names.filter((n) => n === "correct")).toHaveLength(1);
    expect(names.filter((n) => n === "wrong")).toHaveLength(0);
    expect(names).toContain("advance");
    expect(names.indexOf("select")).toBeLessThan(names.indexOf("confirm"));
    expect(names.indexOf("correct")).toBeLessThan(names.indexOf("complete"));
  });
});
