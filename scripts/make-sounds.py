#!/usr/bin/env python3
"""Write original short WAV cues for correct and wrong answers."""

from __future__ import annotations

import math
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 22050
CORRECT_SAMPLE_RATE = 44100
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "sounds"

# Original correct-answer chime: a light F3 foundation under a rising
# F-major pentatonic arpeggio (F4–G4–A4–C5) with a clean C5/C6 ring-out.
CORRECT_DURATION = 1.35
CORRECT_ATTACK = 0.0045
CORRECT_RELEASE = 0.070
CORRECT_PEAK = 0.40
BASS_HZ = 174.61
ARPEGGIO = (
    # frequency, onset seconds, decay tau, mix volume
    (349.23, 0.03, 0.30, 0.50),
    (392.00, 0.17, 0.32, 0.52),
    (440.00, 0.30, 0.36, 0.54),
    (523.25, 0.43, 0.82, 0.60),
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


def partial(local: float, freq: float, harmonic: float, amp: float, tau: float, sample_rate: int) -> float:
    if freq * harmonic >= sample_rate * 0.45:
        return 0.0
    return amp * math.exp(-local / tau) * math.sin(2.0 * math.pi * freq * harmonic * local)


def bass_voice(t: float) -> float:
    env = cosine_attack(t, 0.008)
    body = (
        partial(t, BASS_HZ, 1.0, 1.00, 0.55, CORRECT_SAMPLE_RATE)
        + partial(t, BASS_HZ, 2.0, 0.12, 0.28, CORRECT_SAMPLE_RATE)
    )
    return 0.11 * env * body


def chime_voice(t: float, freq: float, onset: float, tau: float, volume: float, top: bool = False) -> float:
    local = t - onset
    if local < 0.0:
        return 0.0

    attack_env = cosine_attack(local, CORRECT_ATTACK)
    h2_amp = 0.58 if top else 0.50
    h2_tau = tau * (0.82 if top else 0.50)
    body = (
        partial(local, freq, 1.0, 1.00, tau, CORRECT_SAMPLE_RATE)
        + partial(local, freq, 2.0, h2_amp, h2_tau, CORRECT_SAMPLE_RATE)
        + partial(local, freq, 3.0, 0.28, tau * 0.30, CORRECT_SAMPLE_RATE)
        + partial(local, freq, 4.0, 0.15, 0.036, CORRECT_SAMPLE_RATE)
        + partial(local, freq, 5.0, 0.09, 0.024, CORRECT_SAMPLE_RATE)
    )

    # Keep the strike dry; add only a very light tail shimmer.
    tail = 0.0 if local < 0.14 else min(1.0, (local - 0.14) / 0.22)
    detuned = math.exp(-local / (tau * 1.02)) * math.sin(2.0 * math.pi * (freq + 0.45) * local)
    chorus = 0.045 * tail
    body = (1.0 - chorus) * body + chorus * detuned
    return volume * attack_env * body


def synthesize_correct() -> list[int]:
    total = int(CORRECT_SAMPLE_RATE * CORRECT_DURATION)
    mixed = [0.0] * total
    for i in range(total):
        t = i / CORRECT_SAMPLE_RATE
        value = bass_voice(t)
        for freq, onset, tau, volume in ARPEGGIO:
            value += chime_voice(t, freq, onset, tau, volume, top=(freq > 500.0))
        mixed[i] = math.tanh(value * 1.04) / math.tanh(1.04)

    fade_start = CORRECT_DURATION - CORRECT_RELEASE
    for i in range(total):
        t = i / CORRECT_SAMPLE_RATE
        if t >= fade_start:
            x = max(0.0, min(1.0, (CORRECT_DURATION - t) / CORRECT_RELEASE))
            mixed[i] *= 0.5 - 0.5 * math.cos(math.pi * x)

    peak = max(abs(sample) for sample in mixed) or 1.0
    scale = CORRECT_PEAK / peak
    return [max(-32767, min(32767, int(round(sample * scale * 32767)))) for sample in mixed]


def write_wav(path: Path, samples: list[int], sample_rate: int = SAMPLE_RATE) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "w") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(b"".join(struct.pack("<h", sample) for sample in samples))


def main() -> None:
    correct = synthesize_correct()
    wrong = tone(196.00, 0.14, 0.40, 0.35) + silence(0.025) + tone(146.83, 0.18, 0.38, 0.45)
    write_wav(OUT / "correct.wav", correct, CORRECT_SAMPLE_RATE)
    write_wav(OUT / "wrong.wav", wrong)
    print(f"wrote {OUT / 'correct.wav'} and {OUT / 'wrong.wav'}")


if __name__ == "__main__":
    main()
