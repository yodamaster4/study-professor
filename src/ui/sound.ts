export const SOUND_MUTE_KEY = "master-study-sound-muted";
export const CORRECT_SOUND_SRC = "./sounds/correct.wav";
export const WRONG_SOUND_SRC = "./sounds/wrong.wav";

type SoundKind = "correct" | "wrong";

type VoiceBank = {
  voices: [HTMLAudioElement, HTMLAudioElement];
  next: 0 | 1;
};

let unlocked = false;
let unlockInstalled = false;
let playbackGeneration = 0;
let correctBank: VoiceBank | null = null;
let wrongBank: VoiceBank | null = null;
let audioContext: AudioContext | null = null;

function storage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readMuted(store: Pick<Storage, "getItem"> | null = storage()): boolean {
  return store?.getItem(SOUND_MUTE_KEY) === "1";
}

export function writeMuted(muted: boolean, store: Pick<Storage, "setItem"> | null = storage()) {
  store?.setItem(SOUND_MUTE_KEY, muted ? "1" : "0");
}

function makeAudio(src: string): HTMLAudioElement {
  const audio = new Audio(src);
  audio.preload = "auto";
  audio.setAttribute("playsinline", "true");
  audio.setAttribute("webkit-playsinline", "true");
  return audio;
}

function makeBank(src: string): VoiceBank {
  return { voices: [makeAudio(src), makeAudio(src)], next: 0 };
}

function bankFor(kind: SoundKind): VoiceBank {
  if (kind === "correct") {
    correctBank ??= makeBank(CORRECT_SOUND_SRC);
    return correctBank;
  }
  wrongBank ??= makeBank(WRONG_SOUND_SRC);
  return wrongBank;
}

function getAudioContext(): AudioContext | null {
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  audioContext ??= new Ctor();
  return audioContext;
}

function isAbortError(error: unknown): boolean {
  return !!error && typeof error === "object" && "name" in error && (error as { name: string }).name === "AbortError";
}

function resetAudio(audio: HTMLAudioElement) {
  try {
    audio.pause();
  } catch {
    // iOS can throw if the element is already torn down.
  }
  try {
    audio.currentTime = 0;
  } catch {
    try {
      audio.load();
      audio.currentTime = 0;
    } catch {
      // Ignore seek failures; the next play() still starts a fresh voice.
    }
  }
}

function unlockElement(audio: HTMLAudioElement) {
  const previousMuted = audio.muted;
  const generation = playbackGeneration;
  audio.muted = true;
  const play = audio.play();
  if (!play) {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = previousMuted;
    return;
  }
  void play
    .then(() => {
      if (generation !== playbackGeneration) {
        audio.muted = previousMuted;
        return;
      }
      audio.pause();
      audio.currentTime = 0;
      audio.muted = previousMuted;
    })
    .catch(() => {
      audio.muted = previousMuted;
    });
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const context = getAudioContext();
  if (context && context.state === "suspended") void context.resume();
  if (context) {
    const buffer = context.createBuffer(1, 1, context.sampleRate || 22050);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(0);
  }
  for (const audio of bankFor("correct").voices) unlockElement(audio);
  for (const audio of bankFor("wrong").voices) unlockElement(audio);
  unlocked = true;
}

export function installAudioUnlock() {
  if (typeof window === "undefined" || unlockInstalled) return;
  unlockInstalled = true;
  const onFirstGesture = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", onFirstGesture);
    window.removeEventListener("touchstart", onFirstGesture);
    window.removeEventListener("keydown", onFirstGesture);
  };
  window.addEventListener("pointerdown", onFirstGesture, { passive: true });
  window.addEventListener("touchstart", onFirstGesture, { passive: true });
  window.addEventListener("keydown", onFirstGesture);
}

function startPlayback(audio: HTMLAudioElement) {
  audio.muted = false;
  const play = audio.play();
  if (!play) return;
  void play.catch((error: unknown) => {
    if (isAbortError(error)) return;
    resetAudio(audio);
    audio.muted = false;
    const retry = audio.play();
    if (!retry) {
      unlocked = false;
      return;
    }
    void retry.catch((retryError: unknown) => {
      if (isAbortError(retryError)) return;
      unlocked = false;
    });
  });
}

export function playAnswerSound(correct: boolean) {
  if (typeof window === "undefined" || readMuted()) return;
  if (!unlocked) unlockAudio();
  playbackGeneration += 1;
  const bank = bankFor(correct ? "correct" : "wrong");
  const previous = bank.voices[bank.next === 0 ? 1 : 0];
  const current = bank.voices[bank.next];
  bank.next = bank.next === 0 ? 1 : 0;
  resetAudio(previous);
  resetAudio(current);
  startPlayback(current);
}
