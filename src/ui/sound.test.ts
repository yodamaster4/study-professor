import { describe, expect, it } from "vitest";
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
