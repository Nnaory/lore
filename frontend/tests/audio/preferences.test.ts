/**
 * Tests: audio preferences (localStorage `lore:audio`).
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_PREFERENCES,
  loadAudioPreferences,
  saveAudioPreferences,
} from "@/lib/audio/preferences";

function installStorage(impl: Partial<Storage>) {
  Object.defineProperty(window, "localStorage", { configurable: true, value: impl });
}

describe("audio preferences", () => {
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    installStorage({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => {
    if (original) Object.defineProperty(window, "localStorage", original);
  });

  it("defaults to music and sfx on", () => {
    expect(DEFAULT_AUDIO_PREFERENCES).toEqual({ music: true, sfx: true });
    expect(loadAudioPreferences()).toEqual({ music: true, sfx: true });
  });

  it("uses the key lore:audio", () => {
    expect(AUDIO_STORAGE_KEY).toBe("lore:audio");
  });

  it("falls back to the defaults for broken JSON", () => {
    store.set(AUDIO_STORAGE_KEY, "{not json");
    expect(loadAudioPreferences()).toEqual(DEFAULT_AUDIO_PREFERENCES);
  });

  it.each([
    ['{"music":"yes","sfx":true}'],
    ['{"music":true}'],
    ["null"],
    ["[]"],
    ["42"],
    ['{"music":1,"sfx":0}'],
  ])("falls back to the defaults for %s", (raw) => {
    store.set(AUDIO_STORAGE_KEY, raw);
    expect(loadAudioPreferences()).toEqual(DEFAULT_AUDIO_PREFERENCES);
  });

  it("writes and reads back", () => {
    expect(saveAudioPreferences({ music: false, sfx: true })).toEqual({ ok: true });
    expect(store.get(AUDIO_STORAGE_KEY)).toBe('{"music":false,"sfx":true}');
    expect(loadAudioPreferences()).toEqual({ music: false, sfx: true });
  });

  it("does not throw when storage throws on read or write", () => {
    installStorage({
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
    });
    expect(loadAudioPreferences()).toEqual(DEFAULT_AUDIO_PREFERENCES);
    expect(saveAudioPreferences({ music: false, sfx: false })).toEqual({ ok: false });
  });

  it("does not throw when reaching localStorage itself throws", () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    expect(loadAudioPreferences()).toEqual(DEFAULT_AUDIO_PREFERENCES);
    expect(saveAudioPreferences(DEFAULT_AUDIO_PREFERENCES)).toEqual({ ok: false });
    vi.restoreAllMocks();
  });
});
