export const SOUND_MUTE_KEY = "master-study-sound-muted";
export const CORRECT_SOUND_SRC = "./sounds/correct.wav";
export const WRONG_SOUND_SRC = "./sounds/wrong.wav";

type SoundKind = "correct" | "wrong";

let unlocked = false;
let unlockInstalled = false;
let correctAudio: HTMLAudioElement | null = null;
let wrongAudio: HTMLAudioElement | null = null;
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

function elementFor(kind: SoundKind): HTMLAudioElement {
  if (kind === "correct") {
    correctAudio ??= makeAudio(CORRECT_SOUND_SRC);
    return correctAudio;
  }
  wrongAudio ??= makeAudio(WRONG_SOUND_SRC);
  return wrongAudio;
}

function getAudioContext(): AudioContext | null {
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  audioContext ??= new Ctor();
  return audioContext;
}

function unlockElement(audio: HTMLAudioElement) {
  const previousMuted = audio.muted;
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
  unlockElement(elementFor("correct"));
  unlockElement(elementFor("wrong"));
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

export function playAnswerSound(correct: boolean) {
  if (typeof window === "undefined" || readMuted()) return;
  if (!unlocked) unlockAudio();
  const audio = elementFor(correct ? "correct" : "wrong");
  audio.pause();
  audio.currentTime = 0;
  audio.muted = false;
  void audio.play().catch(() => {
    unlocked = false;
  });
}
