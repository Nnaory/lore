/**
 * Audio preferences: music and sound-effect switches saved in localStorage (`lore:audio`).
 *
 * Why: the player's choice has to survive a reload. This is the second localStorage key in the
 * app on purpose (the other is `lore:pacing`); it holds two booleans and nothing else.
 * The stored value is checked with Zod because localStorage is a trust boundary (anyone can edit
 * it). Reading and writing never throw: storage can be missing (SSR, privacy mode) or full, and
 * then the defaults apply and the change simply is not remembered.
 */

import { z } from "zod";

export const AUDIO_STORAGE_KEY = "lore:audio";

export const AudioPreferencesSchema = z.object({
  music: z.boolean(),
  sfx: z.boolean(),
});

export type AudioPreferences = z.infer<typeof AudioPreferencesSchema>;

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = { music: true, sfx: true };

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // access itself can throw when storage is disabled
  }
}

/** The saved preferences, or the defaults when nothing valid is saved. Never throws. */
export function loadAudioPreferences(): AudioPreferences {
  try {
    const raw = storage()?.getItem(AUDIO_STORAGE_KEY);
    if (raw === null || raw === undefined) return { ...DEFAULT_AUDIO_PREFERENCES };
    const parsed = AudioPreferencesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { ...DEFAULT_AUDIO_PREFERENCES };
  } catch {
    return { ...DEFAULT_AUDIO_PREFERENCES };
  }
}

export type SaveResult = { ok: true } | { ok: false };

/** Saves the preferences. `{ ok: false }` when storage is missing or refuses; never throws. */
export function saveAudioPreferences(preferences: AudioPreferences): SaveResult {
  try {
    const s = storage();
    if (!s) return { ok: false };
    s.setItem(AUDIO_STORAGE_KEY, JSON.stringify(preferences));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
