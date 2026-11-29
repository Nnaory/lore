/**
 * Test helper: a fake AudioEngine that records calls, for provider and component tests.
 */

import { vi } from "vitest";
import type { AudioEngine } from "@/lib/audio/audio-engine";

export function makeFakeEngine() {
  const engine = {
    isSupported: vi.fn(() => true),
    startMusic: vi.fn(() => ({ ok: true }) as const),
    stopMusic: vi.fn(() => ({ ok: true }) as const),
    playSfx: vi.fn<(name: string, delay?: number) => { ok: true }>(() => ({ ok: true })),
    setMusicEnabled: vi.fn(),
    setSfxEnabled: vi.fn(),
    resume: vi.fn(async () => ({ ok: true }) as const),
    dispose: vi.fn(),
  };
  return engine satisfies AudioEngine as typeof engine & AudioEngine;
}

/** Names passed to playSfx, in order. */
export function played(engine: ReturnType<typeof makeFakeEngine>): string[] {
  return engine.playSfx.mock.calls.map((c) => c[0]);
}
