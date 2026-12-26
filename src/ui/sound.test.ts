import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUND_MUTE_KEY, readMuted, writeMuted } from "./sound";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return key in data ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
    data,
  };
}

describe("answer sound mute preference", () => {
  it("defaults to unmuted and remembers mute and unmute", () => {
    const store = memoryStore();
    expect(readMuted(store)).toBe(false);
    writeMuted(true, store);
    expect(store.data[SOUND_MUTE_KEY]).toBe("1");
    expect(readMuted(store)).toBe(true);
    writeMuted(false, store);
    expect(readMuted(store)).toBe(false);
  });
});

function readWav(path: string) {
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString("ascii")).toBe("WAVE");
  const channels = bytes.readUInt16LE(22);
  const sampleRate = bytes.readUInt32LE(24);
  const bits = bytes.readUInt16LE(34);
  const dataSize = bytes.readUInt32LE(40);
  const samples: number[] = [];
  for (let offset = 44; offset + 1 < 44 + dataSize; offset += 2) {
    samples.push(bytes.readInt16LE(offset));
  }
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
  return { bytes, channels, sampleRate, bits, samples, peak, duration: samples.length / sampleRate };
}

describe("answer sound files", () => {
  it("keeps a compact original correct chime balanced with the unchanged miss cue", () => {
    const correct = readWav(resolve("public/sounds/correct.wav"));
    const wrong = readWav(resolve("public/sounds/wrong.wav"));

    expect(correct.channels).toBe(1);
    expect(correct.sampleRate).toBe(44100);
    expect(correct.bits).toBe(16);
    expect(correct.duration).toBeGreaterThanOrEqual(1.3);
    expect(correct.duration).toBeLessThanOrEqual(1.4);
    expect(correct.bytes.length).toBeGreaterThanOrEqual(110_000);
    expect(correct.bytes.length).toBeLessThanOrEqual(130_000);
    expect(correct.peak).toBeGreaterThan(8_000);
    expect(correct.peak).toBeLessThan(32_767);
    expect(correct.samples[0]).toBe(0);
    expect(Math.abs(correct.samples.at(-1) ?? 1)).toBeLessThan(40);

    expect(wrong.channels).toBe(1);
    expect(wrong.sampleRate).toBe(22050);
    expect(wrong.duration).toBeCloseTo(0.345, 2);
    expect(Math.abs(correct.peak - wrong.peak) / wrong.peak).toBeLessThan(0.08);
  });
});

type FakeAudio = {
  src: string;
  preload: string;
  muted: boolean;
  paused: boolean;
  currentTime: number;
  playCalls: number;
  pauseCalls: number;
  loadCalls: number;
  playImpl: () => Promise<void>;
  setAttribute: (name: string, value: string) => void;
  pause: () => void;
  play: () => Promise<void>;
  load: () => void;
};

describe("answer sound playback", () => {
  const audios: FakeAudio[] = [];
  let store: ReturnType<typeof memoryStore>;

  beforeEach(() => {
    audios.length = 0;
    store = memoryStore();
    vi.resetModules();
    vi.stubGlobal("window", {
      localStorage: store,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal(
      "Audio",
      class {
        src: string;
        preload = "";
        muted = false;
        paused = true;
        currentTime = 0.42;
        playCalls = 0;
        pauseCalls = 0;
        loadCalls = 0;
        playImpl: () => Promise<void> = async () => {
          this.paused = false;
        };
        constructor(src: string) {
          this.src = src;
          audios.push(this as unknown as FakeAudio);
        }
        setAttribute() {}
        pause() {
          this.pauseCalls += 1;
          this.paused = true;
        }
        play() {
          this.playCalls += 1;
          this.paused = false;
          return this.playImpl();
        }
        load() {
          this.loadCalls += 1;
        }
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("restarts the correct chime from the start while the previous tail is still playing", async () => {
    const { playAnswerSound, unlockAudio } = await import("./sound");
    unlockAudio();
    playAnswerSound(true);
    const first = audios.find((audio) => audio.src.includes("correct.wav") && audio.playCalls > 0);
    expect(first).toBeTruthy();
    first!.currentTime = 0.9;
    first!.paused = false;

    playAnswerSound(true);
    const playing = audios.filter((audio) => audio.src.includes("correct.wav") && !audio.paused);
    expect(playing).toHaveLength(1);
    expect(playing[0]?.currentTime).toBe(0);
    expect(first!.paused).toBe(true);
  });

  it("does not treat an interrupted play() as an iOS unlock failure", async () => {
    const { playAnswerSound, unlockAudio } = await import("./sound");
    unlockAudio();
    const correctVoices = () => audios.filter((audio) => audio.src.includes("correct.wav"));

    playAnswerSound(true);
    const first = correctVoices().find((audio) => !audio.paused);
    expect(first).toBeTruthy();
    first!.playImpl = () => Promise.reject(Object.assign(new Error("interrupted"), { name: "AbortError" }));

    playAnswerSound(true);
    await Promise.resolve();
    await Promise.resolve();

    playAnswerSound(true);
    const playing = correctVoices().filter((audio) => !audio.paused);
    expect(playing.length).toBeGreaterThan(0);
    expect(playing.every((audio) => audio.muted === false)).toBe(true);
  });
});
