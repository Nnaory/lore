/**
 * A fake AudioContext for tests: records what the engine builds and when it starts and stops,
 * without making any sound. jsdom has no Web Audio.
 */

import type { AudioBufferLike, AudioContextLike, AudioParamLike } from "@/lib/audio/audio-engine";

export class FakeParam implements AudioParamLike {
  value = 0;
  calls: Array<{ kind: string; value?: number; time: number }> = [];
  setValueAtTime(value: number, time: number) {
    this.value = value;
    this.calls.push({ kind: "set", value, time });
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.calls.push({ kind: "linear", value, time });
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.calls.push({ kind: "exp", value, time });
  }
  cancelScheduledValues(time: number) {
    this.calls.push({ kind: "cancel", time });
  }
}

export class FakeNode {
  connections: unknown[] = [];
  disconnected = false;
  connect(dest: unknown) {
    this.connections.push(dest);
    return dest;
  }
  disconnect() {
    this.disconnected = true;
  }
}

export class FakeOsc extends FakeNode {
  type = "sine";
  frequency = new FakeParam();
  detune = new FakeParam();
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => unknown) | null = null;
  start(when = 0) {
    this.startedAt = when;
  }
  stop(when = 0) {
    this.stoppedAt = when;
  }
}

export class FakeGain extends FakeNode {
  gain = new FakeParam();
}

export class FakeFilter extends FakeNode {
  type = "lowpass";
  frequency = new FakeParam();
  Q = new FakeParam();
}

export class FakeDelay extends FakeNode {
  delayTime = new FakeParam();
}

export class FakeSource extends FakeNode {
  buffer: AudioBufferLike | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => unknown) | null = null;
  start(when = 0) {
    this.startedAt = when;
  }
  stop(when = 0) {
    this.stoppedAt = when;
  }
}

export class FakeAudioContext implements AudioContextLike {
  currentTime = 0;
  sampleRate = 8000;
  state = "running";
  destination = { fake: "destination" };
  oscillators: FakeOsc[] = [];
  sources: FakeSource[] = [];
  gains: FakeGain[] = [];
  suspendCalls = 0;
  resumeCalls = 0;
  closeCalls = 0;

  createGain() {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    const o = new FakeOsc();
    this.oscillators.push(o);
    return o;
  }
  createBiquadFilter() {
    return new FakeFilter();
  }
  createDelay() {
    return new FakeDelay();
  }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  async resume() {
    this.resumeCalls++;
    this.state = "running";
  }
  async suspend() {
    this.suspendCalls++;
    this.state = "suspended";
  }
  async close() {
    this.closeCalls++;
    this.state = "closed";
  }
}

/** Minimal `document` stand-in for visibility events. */
export class FakeVisibility {
  visibilityState = "visible";
  private listeners = new Set<() => void>();
  addEventListener(_t: "visibilitychange", l: () => void) {
    this.listeners.add(l);
  }
  removeEventListener(_t: "visibilitychange", l: () => void) {
    this.listeners.delete(l);
  }
  get listenerCount() {
    return this.listeners.size;
  }
  set(state: "hidden" | "visible") {
    this.visibilityState = state;
    for (const l of [...this.listeners]) l();
  }
}
