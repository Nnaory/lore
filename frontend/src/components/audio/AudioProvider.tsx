/**
 * AudioProvider: one place that owns the sound preferences and the audio engine.
 *
 * Why: music and effects are page-wide, so a single provider in the root layout holds the
 * `music` / `sfx` switches (saved in localStorage) and one lazily created engine. Rules it keeps:
 *   - Server render and first client render use the defaults; the saved preferences are read in
 *     an effect, so nothing touches localStorage while rendering on the server.
 *   - Browsers block audio until the user acts, so the music starts on the first pointerdown or
 *     keydown (if `music` is on), and stops when the switch is turned off.
 *   - Effects are played only from event handlers via `useSfx().play`, and only when `sfx` is on.
 *   - Without a provider (existing tests, isolated components) `useSfx().play` does nothing and
 *     `useAudioPreferences().available` is false, so nothing throws and no switch is drawn in the
 *     settings dialog.
 * The engine never throws; this file adds no error handling beyond that.
 */

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createAudioEngine, type AudioEngine } from "@/lib/audio/audio-engine";
import {
  DEFAULT_AUDIO_PREFERENCES,
  loadAudioPreferences,
  saveAudioPreferences,
  type AudioPreferences,
} from "@/lib/audio/preferences";
import type { SfxName } from "@/lib/audio/sfx-defs";

type PlaySfx = (name: SfxName, delaySeconds?: number) => void;

type AudioContextValue = {
  preferences: AudioPreferences;
  setMusic: (on: boolean) => void;
  setSfx: (on: boolean) => void;
  play: PlaySfx;
};

const AudioReactContext = createContext<AudioContextValue | null>(null);

const NOOP_PLAY: PlaySfx = () => {};
const NOOP_SET = () => {};

export function AudioProvider({
  children,
  engineFactory = createAudioEngine,
}: {
  children: ReactNode;
  /** Replaced in tests with a fake engine. */
  engineFactory?: () => AudioEngine;
}) {
  const [preferences, setPreferences] = useState<AudioPreferences>(DEFAULT_AUDIO_PREFERENCES);
  const [gestured, setGestured] = useState(false);
  const prefsRef = useRef<AudioPreferences>(DEFAULT_AUDIO_PREFERENCES);
  const engineRef = useRef<AudioEngine | null>(null);

  const getEngine = useCallback((): AudioEngine => {
    if (!engineRef.current) {
      const engine = engineFactory();
      engine.setMusicEnabled(prefsRef.current.music);
      engine.setSfxEnabled(prefsRef.current.sfx);
      engineRef.current = engine;
    }
    return engineRef.current;
  }, [engineFactory]);

  // Saved preferences, read in the browser only.
  useEffect(() => {
    const saved = loadAudioPreferences();
    prefsRef.current = saved;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreferences(saved);
  }, []);

  // Audio may start only after the first user gesture.
  useEffect(() => {
    if (gestured) return;
    function onGesture() {
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      void getEngine().resume();
      setGestured(true);
    }
    window.addEventListener("pointerdown", onGesture, true);
    window.addEventListener("keydown", onGesture, true);
    return () => {
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
    };
  }, [gestured, getEngine]);

  // Keep the music in step with the switch and the gesture.
  useEffect(() => {
    if (!gestured) return;
    const engine = getEngine();
    engine.setMusicEnabled(preferences.music);
    if (preferences.music) engine.startMusic();
    else engine.stopMusic();
  }, [gestured, preferences.music, getEngine]);

  useEffect(() => {
    engineRef.current?.setSfxEnabled(preferences.sfx);
  }, [preferences.sfx]);

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  const update = useCallback((next: AudioPreferences) => {
    prefsRef.current = next;
    setPreferences(next);
    saveAudioPreferences(next);
  }, []);

  const setMusic = useCallback((on: boolean) => update({ ...prefsRef.current, music: on }), [update]);

  const setSfx = useCallback(
    (on: boolean) => {
      update({ ...prefsRef.current, sfx: on });
      if (on) {
        // A tap confirms that effects are back on.
        const engine = getEngine();
        engine.setSfxEnabled(true);
        engine.playSfx("toggle");
      }
    },
    [update, getEngine],
  );

  const play = useCallback<PlaySfx>(
    (name, delaySeconds) => {
      if (!prefsRef.current.sfx) return;
      getEngine().playSfx(name, delaySeconds);
    },
    [getEngine],
  );

  const value = useMemo<AudioContextValue>(
    () => ({ preferences, setMusic, setSfx, play }),
    [preferences, setMusic, setSfx, play],
  );

  return <AudioReactContext.Provider value={value}>{children}</AudioReactContext.Provider>;
}

/** `play(name)` for event handlers. A no-op without a provider or when `sfx` is off. */
export function useSfx(): { play: PlaySfx } {
  const ctx = useContext(AudioReactContext);
  return useMemo(() => ({ play: ctx ? ctx.play : NOOP_PLAY }), [ctx]);
}

/** The switches and their setters. `available` is false without a provider. */
export function useAudioPreferences(): {
  available: boolean;
  preferences: AudioPreferences;
  setMusic: (on: boolean) => void;
  setSfx: (on: boolean) => void;
} {
  const ctx = useContext(AudioReactContext);
  if (!ctx) {
    return { available: false, preferences: DEFAULT_AUDIO_PREFERENCES, setMusic: NOOP_SET, setSfx: NOOP_SET };
  }
  return { available: true, preferences: ctx.preferences, setMusic: ctx.setMusic, setSfx: ctx.setSfx };
}
