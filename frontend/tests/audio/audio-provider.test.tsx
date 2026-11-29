/**
 * Tests: AudioProvider and the switches of SettingsDialog.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AudioProvider, useSfx } from "@/components/audio/AudioProvider";
import { SettingsDialog } from "@/components/audio/SettingsDialog";
import { AUDIO_STORAGE_KEY } from "@/lib/audio/preferences";
import { makeFakeEngine, played } from "./fake-engine";

function Player({ name }: { name: "select" | "toggle" }) {
  const { play } = useSfx();
  return (
    <button type="button" data-testid="play" onClick={() => play(name)}>
      play
    </button>
  );
}

function mount(engine = makeFakeEngine()) {
  const view = render(
    <AudioProvider engineFactory={() => engine}>
      <SettingsDialog onClose={() => {}} />
      <Player name="select" />
    </AudioProvider>,
  );
  return { engine, view };
}

describe("AudioProvider / SettingsDialog switches", () => {
  beforeEach(() => {
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
  });
  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
  });

  it("shows both switches on by default with the required test ids", () => {
    mount();
    expect(screen.getByTestId("audio-music-toggle")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("audio-sfx-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  it("does not start the music before the first user gesture", () => {
    const { engine } = mount();
    expect(engine.startMusic).not.toHaveBeenCalled();
  });

  it("starts the music on the first pointerdown, once", () => {
    const { engine } = mount();
    act(() => {
      fireEvent.pointerDown(document.body);
    });
    expect(engine.resume).toHaveBeenCalledTimes(1);
    expect(engine.startMusic).toHaveBeenCalledTimes(1);
    act(() => {
      fireEvent.pointerDown(document.body);
    });
    expect(engine.startMusic).toHaveBeenCalledTimes(1);
  });

  it("starts the music on the first keydown too", () => {
    const { engine } = mount();
    act(() => {
      fireEvent.keyDown(document.body, { key: "a" });
    });
    expect(engine.startMusic).toHaveBeenCalledTimes(1);
  });

  it("turning music off stops it and saves; turning it on starts it again", () => {
    const { engine } = mount();
    act(() => {
      fireEvent.pointerDown(document.body);
    });
    fireEvent.click(screen.getByTestId("audio-music-toggle"));
    expect(screen.getByTestId("audio-music-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(engine.stopMusic).toHaveBeenCalled();
    expect(JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? "null")).toEqual({ music: false, sfx: true });
    fireEvent.click(screen.getByTestId("audio-music-toggle"));
    expect(engine.startMusic).toHaveBeenCalledTimes(2);
    expect(JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? "null")).toEqual({ music: true, sfx: true });
  });

  it("does not start the music at the first gesture when music was saved as off", () => {
    window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({ music: false, sfx: true }));
    const { engine } = mount();
    expect(screen.getByTestId("audio-music-toggle")).toHaveAttribute("aria-pressed", "false");
    act(() => {
      fireEvent.pointerDown(document.body);
    });
    expect(engine.startMusic).not.toHaveBeenCalled();
  });

  it("plays effects through useSfx, and stops when sfx is off", () => {
    const { engine } = mount();
    fireEvent.click(screen.getByTestId("play"));
    expect(played(engine)).toEqual(["select"]);
    fireEvent.click(screen.getByTestId("audio-sfx-toggle"));
    expect(screen.getByTestId("audio-sfx-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? "null")).toEqual({ music: true, sfx: false });
    fireEvent.click(screen.getByTestId("play"));
    expect(played(engine)).toEqual(["select"]); // nothing new
  });

  it("taps once when effects are switched back on", () => {
    const { engine } = mount();
    fireEvent.click(screen.getByTestId("audio-sfx-toggle")); // off
    fireEvent.click(screen.getByTestId("audio-sfx-toggle")); // on
    expect(played(engine)).toEqual(["toggle"]);
  });

  it("disposes the engine on unmount", () => {
    const { engine, view } = mount();
    fireEvent.click(screen.getByTestId("play"));
    view.unmount();
    expect(engine.dispose).toHaveBeenCalledTimes(1);
  });

  it("does not create the engine before it is needed", () => {
    let created = 0;
    render(
      <AudioProvider
        engineFactory={() => {
          created++;
          return makeFakeEngine();
        }}
      >
        <SettingsDialog onClose={() => {}} />
      </AudioProvider>,
    );
    expect(created).toBe(0);
  });

  it("without a provider play is a no-op and the toggle draws nothing", () => {
    render(
      <>
        <SettingsDialog onClose={() => {}} />
        <Player name="toggle" />
      </>,
    );
    expect(screen.queryByTestId("audio-music-toggle")).toBeNull();
    expect(screen.queryByTestId("audio-sfx-toggle")).toBeNull();
    expect(() => fireEvent.click(screen.getByTestId("play"))).not.toThrow();
  });

  it("switches keep their accessible names and on/off text", () => {
    render(
      <AudioProvider engineFactory={() => makeFakeEngine()}>
        <SettingsDialog onClose={() => {}} />
      </AudioProvider>,
    );
    expect(screen.getByRole("button", { name: "Music" })).toHaveTextContent("on");
    expect(screen.getByRole("button", { name: "Sound effects" })).toHaveTextContent("on");
  });
});
