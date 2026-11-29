/**
 * Tests: the settings dialog and where its gear sits (Stage HUD, Home hero, generation screen).
 *
 * The audio switches live only inside the dialog; the gear opens it; Esc, the backdrop and Close
 * shut it and return focus to the gear; the exit button exists on the Stage only; Stage shortcuts
 * are muted while it is open.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AudioProvider } from "@/components/audio/AudioProvider";
import { SettingsDialog } from "@/components/audio/SettingsDialog";
import { SettingsLauncher } from "@/components/audio/SettingsGear";
import { HomeHero } from "@/components/home/HomeHero";
import { GenerationScreen } from "@/components/setup/GenerationScreen";
import { StageHud } from "@/components/stage/StageHud";
import { StoryViewer } from "@/components/story/StoryViewer";
import { dummyCampaign } from "@/data/dummy-campaign";
import { AUDIO_STORAGE_KEY } from "@/lib/audio/preferences";
import { initialGenerationState } from "@/lib/generation/generation";
import { linearStory } from "../fixtures/linear-story";
import { makeFakeEngine } from "./fake-engine";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  window.localStorage.removeItem(AUDIO_STORAGE_KEY);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  window.matchMedia = ((query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const withAudio = (ui: React.ReactNode) => <AudioProvider engineFactory={makeFakeEngine}>{ui}</AudioProvider>;
const saved = () => JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? "null");

describe("SettingsDialog", () => {
  it("opens from the gear with dialog semantics and the two switches", () => {
    render(withAudio(<SettingsLauncher />));
    expect(screen.queryByTestId("settings-dialog")).toBeNull();
    fireEvent.click(screen.getByTestId("settings-open"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby") ?? "")).toHaveTextContent("SETTINGS");
    expect(screen.getByTestId("audio-music-toggle")).toHaveTextContent("on");
    expect(screen.getByTestId("audio-sfx-toggle")).toHaveTextContent("on");
    expect(screen.getByTestId("audio-music-toggle").className).toContain("min-h-11");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("changes and saves the preferences from the switches", () => {
    render(withAudio(<SettingsLauncher />));
    fireEvent.click(screen.getByTestId("settings-open"));
    fireEvent.click(screen.getByTestId("audio-music-toggle"));
    expect(screen.getByTestId("audio-music-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("audio-music-toggle")).toHaveTextContent("off");
    expect(saved()).toEqual({ music: false, sfx: true });
    fireEvent.click(screen.getByTestId("audio-sfx-toggle"));
    expect(screen.getByTestId("audio-sfx-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(saved()).toEqual({ music: false, sfx: false });
  });

  it("closes with Escape, the backdrop and Close, returning focus to the gear", () => {
    render(withAudio(<SettingsLauncher />));
    const gear = screen.getByTestId("settings-open");
    const open = () => {
      gear.focus();
      fireEvent.click(gear);
    };

    open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("settings-dialog")).toBeNull();
    expect(document.activeElement).toBe(gear);

    open();
    fireEvent.click(screen.getByTestId("settings-dialog-scrim"));
    expect(screen.queryByTestId("settings-dialog")).toBeNull();
    expect(document.activeElement).toBe(gear);

    open();
    fireEvent.click(screen.getByTestId("settings-close"));
    expect(screen.queryByTestId("settings-dialog")).toBeNull();
    expect(document.activeElement).toBe(gear);
  });

  it("traps Tab inside the dialog", () => {
    render(withAudio(<SettingsDialog onClose={() => {}} exit={{ label: "Exit story", onExit: () => {} }} />));
    const exit = screen.getByTestId("settings-exit");
    exit.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(exit);
  });

  it("has no exit button unless one is given, and calls it when pressed", () => {
    const onExit = vi.fn();
    const { rerender } = render(withAudio(<SettingsDialog onClose={() => {}} />));
    expect(screen.queryByTestId("settings-exit")).toBeNull();
    rerender(withAudio(<SettingsDialog onClose={() => {}} exit={{ label: "Back to home", onExit }} />));
    const exit = screen.getByTestId("settings-exit");
    expect(exit).toHaveTextContent("Back to home");
    expect(exit.className).toContain("min-h-11");
    fireEvent.click(exit);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("shows a note instead of switches without an AudioProvider", () => {
    render(<SettingsDialog onClose={() => {}} />);
    expect(screen.queryByTestId("audio-music-toggle")).toBeNull();
    expect(screen.getByTestId("settings-no-audio")).toBeTruthy();
  });
});

describe("Stage HUD", () => {
  const hud = (layout: "desktop" | "phone", onOpenSettings?: () => void) => (
    <StageHud layout={layout} storyTitle="T" chapterIndex={0} chapterCount={3} hp={5} onOpenSettings={onOpenSettings} />
  );

  it.each(["desktop", "phone"] as const)("%s: renders a 44 px gear and no audio switches or back arrow", (layout) => {
    const onOpen = vi.fn();
    render(withAudio(hud(layout, onOpen)));
    expect(screen.queryByTestId("audio-music-toggle")).toBeNull();
    expect(screen.queryByTestId("audio-sfx-toggle")).toBeNull();
    expect(screen.queryByTestId("sidebar-exit-button")).toBeNull();
    expect(document.querySelector('[data-icon="back"]')).toBeNull();
    const gear = screen.getByTestId("settings-open");
    expect(gear.className).toContain("h-11");
    expect(gear.className).toContain("w-11");
    expect(screen.getByTestId("hp-display")).toBeTruthy();
    fireEvent.click(gear);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe("Stage settings", () => {
  const press = (k: string) =>
    act(() => {
      fireEvent.keyDown(window, { key: k, code: k === " " ? "Space" : `Key${k.toUpperCase()}` });
    });

  it("exit button runs the same confirmation and exit as the old back arrow", () => {
    const onExit = vi.fn();
    render(withAudio(<StoryViewer story={linearStory} characters={dummyCampaign.characters} onExit={onExit} />));
    fireEvent.click(screen.getByTestId("settings-open"));
    expect(screen.getByTestId("sidebar-exit-button")).toHaveTextContent("Exit story");
    fireEvent.click(screen.getByTestId("sidebar-exit-button"));
    expect(screen.queryByTestId("settings-dialog")).toBeNull();
    expect(onExit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("exit-confirm-accept"));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("has no exit button when the viewer has no onExit", () => {
    render(withAudio(<StoryViewer story={linearStory} characters={dummyCampaign.characters} />));
    fireEvent.click(screen.getByTestId("settings-open"));
    expect(screen.queryByTestId("sidebar-exit-button")).toBeNull();
  });

  it("mutes SPACE, F and L while open and restores them after Escape", () => {
    render(withAudio(<StoryViewer story={linearStory} characters={dummyCampaign.characters} onExit={() => {}} />));
    fireEvent.click(screen.getByTestId("settings-open"));
    const before = screen.getByTestId("scene-content").textContent;
    press(" ");
    press("f");
    press("l");
    expect(screen.getByTestId("scene-content").textContent).toBe(before);
    expect(screen.getByTestId("pacing-animate").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("chat-log")).toBeNull();

    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(screen.queryByTestId("settings-dialog")).toBeNull();
    press("f");
    expect(screen.getByTestId("pacing-animate").getAttribute("aria-pressed")).toBe("false");
    press("l");
    expect(screen.getByTestId("chat-log")).toBeTruthy();
  });
});

describe("Home and generation screens", () => {
  it("Home: one gear, no switches outside the dialog, no exit button inside it", () => {
    render(withAudio(<HomeHero />));
    expect(screen.getAllByTestId("settings-open")).toHaveLength(1);
    expect(screen.queryByTestId("audio-music-toggle")).toBeNull();
    fireEvent.click(screen.getByTestId("settings-open"));
    expect(screen.getByTestId("audio-music-toggle")).toBeTruthy();
    expect(screen.queryByTestId("settings-exit")).toBeNull();
    expect(screen.queryByTestId("sidebar-exit-button")).toBeNull();
  });

  it("Generation: one gear beside the clock, no switches outside the dialog, no exit button", () => {
    render(
      withAudio(
        <GenerationScreen
          state={initialGenerationState}
          sourceLabel="3 pages"
          onToggleConcept={vi.fn()}
          onConfirmConcepts={vi.fn()}
          onRetry={vi.fn()}
          onBack={vi.fn()}
        />,
      ),
    );
    expect(screen.getAllByTestId("settings-open")).toHaveLength(1);
    expect(screen.queryByTestId("audio-music-toggle")).toBeNull();
    fireEvent.click(screen.getByTestId("settings-open"));
    expect(screen.getByTestId("audio-sfx-toggle")).toBeTruthy();
    expect(screen.queryByTestId("settings-exit")).toBeNull();
  });
});
