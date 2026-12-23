#!/usr/bin/env python3
"""Write original short WAV cues for correct and wrong answers."""

from __future__ import annotations

import math
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 22050
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "sounds"


def envelope(index: int, total: int, attack: float = 0.02, release: float = 0.08) -> float:
    t = index / SAMPLE_RATE
    duration = total / SAMPLE_RATE
    if t < attack:
        return t / attack
    if t > duration - release:
        return max(0.0, (duration - t) / release)
    return 1.0


def tone(freq: float, duration: float, volume: float, wave_mix: float = 0.0) -> list[int]:
    total = int(SAMPLE_RATE * duration)
    samples: list[int] = []
    for i in range(total):
        t = i / SAMPLE_RATE
        sine = math.sin(2 * math.pi * freq * t)
        square = 1.0 if sine >= 0 else -1.0
        value = ((1.0 - wave_mix) * sine + wave_mix * square) * volume * envelope(i, total)
        samples.append(max(-32767, min(32767, int(value * 32767))))
    return samples


def silence(duration: float) -> list[int]:
    return [0] * int(SAMPLE_RATE * duration)


def write_wav(path: Path, samples: list[int]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "w") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(b"".join(struct.pack("<h", sample) for sample in samples))


def main() -> None:
    correct = tone(523.25, 0.11, 0.38) + silence(0.03) + tone(659.25, 0.16, 0.42)
    wrong = tone(196.00, 0.14, 0.40, 0.35) + silence(0.025) + tone(146.83, 0.18, 0.38, 0.45)
    write_wav(OUT / "correct.wav", correct)
    write_wav(OUT / "wrong.wav", wrong)
    print(f"wrote {OUT / 'correct.wav'} and {OUT / 'wrong.wav'}")


if __name__ == "__main__":
    main()
