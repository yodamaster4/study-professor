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

# Original correct-answer chime: F3 root under a rising F-major pentatonic
# arpeggio (F4–G4–A4–C5) that overlaps into a warm Fadd9 ring-out.
CORRECT_DURATION = 1.50
CORRECT_ATTACK = 0.012
CORRECT_RELEASE = 0.080
CORRECT_PEAK = 0.40
BASS_HZ = 174.61
ARPEGGIO = (
    # frequency, onset seconds, decay tau, mix volume
    (349.23, 0.03, 0.50, 0.48),
    (392.00, 0.17, 0.54, 0.51),
    (440.00, 0.30, 0.58, 0.53),
    (523.25, 0.43, 0.72, 0.58),
)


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


def cosine_attack(local: float, attack: float) -> float:
    if local <= 0.0:
        return 0.0
    if local >= attack:
        return 1.0
    return 0.5 - 0.5 * math.cos(math.pi * local / attack)


def partial(local: float, freq: float, harmonic: float, amp: float, tau: float) -> float:
    return amp * math.exp(-local / tau) * math.sin(2.0 * math.pi * freq * harmonic * local)


def chime_voice(t: float, freq: float, onset: float, tau: float, volume: float, bass: bool = False) -> float:
    local = t - onset
    if local < 0.0:
        return 0.0

    attack = 0.015 if bass else CORRECT_ATTACK
    attack_env = cosine_attack(local, attack)

    if bass:
        body = (
            partial(local, freq, 1.0, 1.00, tau)
            + partial(local, freq, 2.0, 0.20, tau * 0.58)
            + partial(local, freq, 3.0, 0.05, tau * 0.36)
        )
    else:
        # Harmonics die faster than the fundamental so the tail stays warm.
        body = (
            partial(local, freq, 1.0, 1.00, tau)
            + partial(local, freq, 2.0, 0.40, tau * 0.50)
            + partial(local, freq, 3.0, 0.15, tau * 0.32)
            + partial(local, freq, 4.0, 0.07, 0.050)
        )

    # Subtle 0.6 Hz chorus on the sustained tail.
    tail = 0.0 if local < 0.07 else min(1.0, (local - 0.07) / 0.16)
    detuned = math.exp(-local / (tau * 1.05)) * math.sin(2.0 * math.pi * (freq + 0.6) * local)
    chorus = 0.18 * tail
    body = (1.0 - chorus) * body + chorus * detuned
    shimmer = 1.0 + 0.03 * tail * math.sin(2.0 * math.pi * 0.6 * local)
    return volume * attack_env * body * shimmer


def synthesize_correct() -> list[int]:
    total = int(SAMPLE_RATE * CORRECT_DURATION)
    mixed = [0.0] * total
    for i in range(total):
        t = i / SAMPLE_RATE
        value = chime_voice(t, BASS_HZ, 0.0, 0.95, 0.28, bass=True)
        for freq, onset, tau, volume in ARPEGGIO:
            value += chime_voice(t, freq, onset, tau, volume)
        mixed[i] = math.tanh(value * 1.12) / math.tanh(1.12)

    fade_start = CORRECT_DURATION - CORRECT_RELEASE
    for i in range(total):
        t = i / SAMPLE_RATE
        if t >= fade_start:
            x = max(0.0, min(1.0, (CORRECT_DURATION - t) / CORRECT_RELEASE))
            mixed[i] *= 0.5 - 0.5 * math.cos(math.pi * x)

    peak = max(abs(sample) for sample in mixed) or 1.0
    scale = CORRECT_PEAK / peak
    return [max(-32767, min(32767, int(round(sample * scale * 32767)))) for sample in mixed]


def write_wav(path: Path, samples: list[int]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "w") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(b"".join(struct.pack("<h", sample) for sample in samples))


def main() -> None:
    correct = synthesize_correct()
    wrong = tone(196.00, 0.14, 0.40, 0.35) + silence(0.025) + tone(146.83, 0.18, 0.38, 0.45)
    write_wav(OUT / "correct.wav", correct)
    write_wav(OUT / "wrong.wav", wrong)
    print(f"wrote {OUT / 'correct.wav'} and {OUT / 'wrong.wav'}")


if __name__ == "__main__":
    main()
