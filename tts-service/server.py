"""Unified Neural TTS HTTP Service for AI Widget (v3.0 — 100% local fast CPU engines).

Integrates four language-specific open-source local neural TTS engines:
  - AZ: HuseynliIlqar/Inflect_Micro_v2_Azerbaijan (AzTTS, 24 kHz)
  - EN: Kokoro-82M ONNX (kokoro-onnx, voice af_heart, 24 kHz)
  - TR: Piper ONNX (rhasspy/piper-voices tr_TR-fahrettin-medium, 22.05 kHz)
  - RU: zxcq544/russian_text_to_speech (Silero v3_1_ru, translit + num2words, speaker xenia, 24 kHz)
"""

from __future__ import annotations

import hashlib
import io
import os
import re
import sys
import threading
import time
import unicodedata
import urllib.request
import wave
from collections import OrderedDict
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

# Defensive shim for PyTorch 2.10+ where torch.jit.script was removed (used by Inflect commons.py)
if not hasattr(torch.jit, "script"):
    def _jit_script_noop(obj: Any = None, *args: Any, **kwargs: Any) -> Any:
        if obj is None:
            return lambda fn: fn
        return obj
    torch.jit.script = _jit_script_noop  # type: ignore[attr-defined]

BASE_DIR = Path(__file__).resolve().parent
INFLECT_DIR = Path(os.getenv("INFLECT_AZ_DIR", str(BASE_DIR / "engines" / "inflect_az"))).resolve()
CACHE_DIR = Path(os.getenv("TTS_MODEL_CACHE_DIR", str(BASE_DIR / "cache"))).resolve()

SILERO_MODEL_PATH = Path(os.getenv("SILERO_RU_MODEL_PATH", str(CACHE_DIR / "silero_v3_1_ru.pt"))).resolve()
SILERO_MODEL_URL = os.getenv("SILERO_RU_MODEL_URL", "https://models.silero.ai/models/tts/ru/v3_1_ru.pt")

KOKORO_DIR = Path(os.getenv("KOKORO_EN_DIR", str(CACHE_DIR / "kokoro"))).resolve()
KOKORO_MODEL_URL = os.getenv(
    "KOKORO_EN_MODEL_URL",
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx",
)
KOKORO_VOICES_URL = os.getenv(
    "KOKORO_EN_VOICES_URL",
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin",
)

PIPER_DIR = Path(os.getenv("PIPER_TR_DIR", str(CACHE_DIR / "piper"))).resolve()
PIPER_TR_BASE_URL = os.getenv(
    "PIPER_TR_BASE_URL",
    "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/tr/tr_TR",
).rstrip("/")
PIPER_TR_VOICES: dict[str, str] = {
    "fahrettin": "fahrettin/medium/tr_TR-fahrettin-medium",
    "dfki": "dfki/medium/tr_TR-dfki-medium",
    "fettah": "fettah/medium/tr_TR-fettah-medium",
}

DEVICE_ENV = os.getenv("TTS_DEVICE", "auto").strip().lower()
DEVICE = ("cuda" if torch.cuda.is_available() else "cpu") if DEVICE_ENV == "auto" else DEVICE_ENV
if DEVICE.startswith("cuda") and not torch.cuda.is_available():
    DEVICE = "cpu"

TORCH_THREADS = int(os.getenv("TTS_TORCH_THREADS", "4"))
torch.set_num_threads(max(1, TORCH_THREADS))

ENABLED_LANGS = {
    x.strip().lower()
    for x in os.getenv("TTS_ENABLED_LANGS", "az,en,tr,ru").split(",")
    if x.strip()
}
PRELOAD_LANGS = [
    x.strip().lower()
    for x in os.getenv("TTS_PRELOAD_LANGS", "").split(",")
    if x.strip()
]
CACHE_MAX_ITEMS = max(0, int(os.getenv("TTS_CACHE_SIZE", "64")))

# Default per-language voice parameters
DEFAULT_AZ_SPEED = float(os.getenv("TTS_AZ_SPEED", "1.0"))
DEFAULT_EN_VOICE = os.getenv("TTS_EN_VOICE", "af_heart").strip() or "af_heart"
DEFAULT_EN_SPEED = float(os.getenv("TTS_EN_SPEED", "1.0"))
_raw_tr_speaker = os.getenv("TTS_TR_SPEAKER", "fahrettin").strip().lower()
DEFAULT_TR_SPEAKER = _raw_tr_speaker if _raw_tr_speaker in PIPER_TR_VOICES else "fahrettin"
DEFAULT_TR_SPEED = float(os.getenv("TTS_TR_SPEED", "1.0"))
DEFAULT_RU_SPEAKER = os.getenv("TTS_RU_SPEAKER", "xenia").strip().lower() or "xenia"
DEFAULT_RU_SAMPLE_RATE = int(os.getenv("TTS_RU_SAMPLE_RATE", "24000"))

RU_ALLOWED_SPEAKERS = {"aidar", "baya", "kseniya", "xenia", "eugene", "random"}
RU_ALLOWED_RATES = {8000, 24000, 48000}


def download_file_atomic(url: str, dest: Path, min_bytes: int = 1024) -> Path:
    """Download a file atomically via a .part temp file to prevent corrupted caches."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.is_file() and dest.stat().st_size >= min_bytes:
        return dest

    tmp = dest.with_name(dest.name + ".part")
    print(f"[TTS] Downloading {url} -> {dest} ...", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Flazer-TTS/3.0"})
    try:
        with urllib.request.urlopen(req, timeout=180) as resp, tmp.open("wb") as out:
            while True:
                buf = resp.read(1024 * 1024)
                if not buf:
                    break
                out.write(buf)
        if tmp.stat().st_size < min_bytes:
            raise RuntimeError(f"Downloaded file too small ({tmp.stat().st_size} bytes): {url}")
        os.replace(tmp, dest)
        print(f"[TTS] Downloaded {dest.name} ({dest.stat().st_size / 1048576:.1f} MB)", flush=True)
        return dest
    except Exception:
        try:
            if tmp.exists():
                tmp.unlink()
        except OSError:
            pass
        raise


def split_sentences(text: str, max_chars: int = 240) -> list[str]:
    text = " ".join((text or "").split())
    if not text:
        return []
    if len(text) <= max_chars:
        return [text]

    chunks: list[str] = []
    current = ""
    for sentence in re.split(r"(?<=[.!?…])\s+", text):
        if not sentence:
            continue
        candidate = f"{current} {sentence}".strip()
        if len(candidate) <= max_chars:
            current = candidate
            continue
        if current:
            chunks.append(current)
        current = ""
        # Try splitting long sentence on commas/semicolons first before hard word-wrapping
        sub_parts = re.split(r"(?<=[,;:])\s+", sentence) if len(sentence) > max_chars else [sentence]
        for sub in sub_parts:
            candidate = f"{current} {sub}".strip()
            if len(candidate) <= max_chars:
                current = candidate
                continue
            if current:
                chunks.append(current)
                current = ""
            for word in sub.split():
                candidate = f"{current} {word}".strip()
                if len(candidate) <= max_chars:
                    current = candidate
                else:
                    if current:
                        chunks.append(current)
                    current = word[:max_chars]
    if current:
        chunks.append(current)
    return chunks


def normalize_waveform(waveform: np.ndarray, target_peak: float = 0.90) -> np.ndarray:
    arr = np.asarray(waveform, dtype=np.float32)
    if arr.ndim > 1:
        arr = arr.mean(axis=1)
    if arr.size == 0:
        return arr
    arr = arr - float(np.mean(arr))
    peak = float(np.max(np.abs(arr)))
    if peak > 1e-4:
        gain = min(target_peak / peak, 8.0)
        arr = arr * gain
    return np.clip(arr, -1.0, 1.0)


def float_audio_to_wav_bytes(waveform: np.ndarray, sample_rate: int, normalize: bool = True) -> bytes:
    arr = normalize_waveform(waveform) if normalize else np.clip(np.asarray(waveform, dtype=np.float32), -1.0, 1.0)
    buf = io.BytesIO()
    sf.write(buf, arr, sample_rate, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def int16_audio_to_wav_bytes(samples: np.ndarray, sample_rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(samples.astype(np.int16).tobytes())
    return buf.getvalue()


def _format_phone_digits(match: re.Match[str], plus_word: str) -> str:
    raw = match.group(0).strip()
    has_plus = raw.startswith("+")
    groups = re.findall(r"\d+", raw)
    spoken_groups = [" ".join(list(g)) for g in groups if g]
    body = ", ".join(spoken_groups)
    return f"{plus_word} {body}" if has_plus else body


def preprocess_english(text: str) -> str:
    """Normalize English text for clean, natural Kokoro-82M speech synthesis."""
    s = unicodedata.normalize("NFC", text or "")
    s = s.replace("\u200b", "").replace("\ufeff", "")
    # Replace decorative arrows/bullets
    s = re.sub(r"[↗→•▪●◆★☆✓✔✕✖]", " ", s)
    s = s.replace("—", ", ").replace("–", " to ").replace("№", "number ")

    # Emails: sales@flazer.az -> sales at flazer dot az
    def _email_repl(m: re.Match[str]) -> str:
        user, domain = m.group(1), m.group(2)
        return f"{user.replace('.', ' dot ')} at {domain.replace('.', ' dot ')}"

    s = re.sub(r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b", _email_repl, s)

    # Bare domains like flazer.az or www.flazer.az
    def _domain_repl(m: re.Match[str]) -> str:
        dom = m.group(0).lstrip("www.")
        return dom.replace(".", " dot ")

    s = re.sub(r"\b(?:www\.)?[A-Za-z0-9-]+\.(?:az|com|net|org|ru|tr|eu|io)\b", _domain_repl, s, flags=re.I)

    # International / local phone numbers (+994 12 409 49 49, +994 (50) 123-45-67)
    s = re.sub(
        r"\+\d{1,3}[\s\-()]*(?:\d[\s\-()]*){6,12}\d",
        lambda m: _format_phone_digits(m, "plus"),
        s,
    )

    # Time ranges & times (09:00 - 18:00 -> 9 AM to 6 PM, 09:30 -> 9 30 AM)
    def _en_time(h: int, m: int) -> str:
        period = "AM" if h < 12 else "PM"
        h12 = h % 12 or 12
        return f"{h12} {period}" if m == 0 else f"{h12} {m:02d} {period}"

    def _en_time_range(match: re.Match[str]) -> str:
        h1, m1, h2, m2 = map(int, match.groups())
        if h1 <= 23 and h2 <= 23 and m1 <= 59 and m2 <= 59:
            return f"{_en_time(h1, m1)} to {_en_time(h2, m2)}"
        return match.group(0)

    s = re.sub(r"\b(\d{1,2}):(\d{2})\s*(?:-|to|–|—)\s*(\d{1,2}):(\d{2})\b", _en_time_range, s)

    def _en_single_time(match: re.Match[str]) -> str:
        h, m = int(match.group(1)), int(match.group(2))
        if h <= 23 and m <= 59:
            return _en_time(h, m)
        return match.group(0)

    s = re.sub(r"\b(\d{1,2}):(\d{2})\b", _en_single_time, s)

    # Product codes: FEFCO 426 -> Fefco 4 2 6
    s = re.sub(
        r"\bFEFCO[\s\-]?(\d{3,4})\b",
        lambda m: "Fefco " + " ".join(list(m.group(1))),
        s,
        flags=re.I,
    )

    # Dimensions: 300x300x40 -> 300 by 300 by 40
    s = re.sub(r"(\d)\s*[x×X]\s*(?=\d)", r"\1 by ", s)

    # Units & business acronyms
    s = re.sub(r"\bB2B\b", "B to B", s)
    s = re.sub(r"\bB2C\b", "B to C", s)
    s = re.sub(r"(\d)\s*mm\b", r"\1 millimeters", s, flags=re.I)
    s = re.sub(r"(\d)\s*cm\b", r"\1 centimeters", s, flags=re.I)
    s = re.sub(r"(\d)\s*kg\b", r"\1 kilograms", s, flags=re.I)
    s = re.sub(r"(\d)\s*(?:m²|m2)\b", r"\1 square meters", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def preprocess_turkish(text: str) -> str:
    """Normalize Turkish text for crisp Piper ONNX speech synthesis (preserving İ/i/I/ı)."""
    s = unicodedata.normalize("NFC", text or "")
    # Remove stray combining dot above (U+0307) that breaks Turkish eSpeak/Piper phonemization
    s = s.replace("\u0307", "").replace("\u200b", "").replace("\ufeff", "")
    s = re.sub(r"[↗→•▪●◆★☆✓✔✕✖]", " ", s)
    s = s.replace("—", ", ").replace("–", " ile ").replace("№", "numara ")

    # Emails: sales@flazer.az -> sales et flazer nokta az
    def _email_repl(m: re.Match[str]) -> str:
        user, domain = m.group(1), m.group(2)
        return f"{user.replace('.', ' nokta ')} et {domain.replace('.', ' nokta ')}"

    s = re.sub(r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b", _email_repl, s)

    # Bare domains like flazer.az
    def _domain_repl(m: re.Match[str]) -> str:
        dom = m.group(0).lstrip("www.")
        return dom.replace(".", " nokta ")

    s = re.sub(r"\b(?:www\.)?[A-Za-z0-9-]+\.(?:az|com|net|org|ru|tr|eu|io)\b", _domain_repl, s, flags=re.I)

    # Phone numbers (+994 12 409 49 49)
    s = re.sub(
        r"\+\d{1,3}[\s\-()]*(?:\d[\s\-()]*){6,12}\d",
        lambda m: _format_phone_digits(m, "artı"),
        s,
    )

    # Time ranges & single times (09:00 - 18:00 -> 9 ile 18, 09:30 -> 9 otuz)
    def _tr_time(h: int, m: int) -> str:
        return str(h) if m == 0 else f"{h} {m:02d}"

    def _tr_time_range(match: re.Match[str]) -> str:
        h1, m1, h2, m2 = map(int, match.groups())
        if h1 <= 23 and h2 <= 23 and m1 <= 59 and m2 <= 59:
            return f"{_tr_time(h1, m1)} ile {_tr_time(h2, m2)}"
        return match.group(0)

    s = re.sub(r"\b(\d{1,2}):(\d{2})\s*(?:-|ile|–|—)\s*(\d{1,2}):(\d{2})\b", _tr_time_range, s)

    def _tr_single_time(match: re.Match[str]) -> str:
        h, m = int(match.group(1)), int(match.group(2))
        if h <= 23 and m <= 59:
            return _tr_time(h, m)
        return match.group(0)

    s = re.sub(r"\b(\d{1,2}):(\d{2})\b", _tr_single_time, s)

    # Percentages: 20% or %20 -> yüzde 20
    s = re.sub(r"%\s*(\d+(?:[.,]\d+)?)", r"yüzde \1", s)
    s = re.sub(r"(\d+(?:[.,]\d+)?)\s*%", r"yüzde \1", s)

    # Product codes: FEFCO 426 -> Fefko 4 2 6
    s = re.sub(
        r"\bFEFCO[\s\-]?(\d{3,4})\b",
        lambda m: "Fefko " + " ".join(list(m.group(1))),
        s,
        flags=re.I,
    )

    # Dimensions & units
    s = re.sub(r"(\d)\s*[x×X]\s*(?=\d)", r"\1 çarpı ", s)
    s = re.sub(r"\bB2B\b", "B iki B", s)
    s = re.sub(r"\bB2C\b", "B iki C", s)
    s = re.sub(r"(\d)\s*mm\b", r"\1 milimetre", s, flags=re.I)
    s = re.sub(r"(\d)\s*cm\b", r"\1 santimetre", s, flags=re.I)
    s = re.sub(r"(\d)\s*kg\b", r"\1 kilogram", s, flags=re.I)
    s = re.sub(r"(\d)\s*(?:m²|m2)\b", r"\1 metrekare", s, flags=re.I)

    # Replace remaining bare hyphens between numbers (e.g. 3-5 -> 3 ile 5)
    s = re.sub(r"(\d)\s*-\s*(\d)", r"\1 ile \2", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


class InflectAzEngine:
    """Wrapper around HuseynliIlqar/Inflect_Micro_v2_Azerbaijan (AzTTS, 24 kHz)."""

    def __init__(self, repo_dir: Path, device: str) -> None:
        self.repo_dir = repo_dir
        self.device = device
        self.az_model: Any = None
        self.az_lock = threading.Lock()

    def _ensure_importable(self) -> None:
        if not self.repo_dir.is_dir():
            raise RuntimeError(
                f"Inflect_Micro_v2_Azerbaijan not found at {self.repo_dir}. "
                "Clone it with Git LFS: git lfs install && git clone "
                "https://github.com/HuseynliIlqar/Inflect_Micro_v2_Azerbaijan.git engines/inflect_az"
            )
        repo_str = str(self.repo_dir)
        if repo_str not in sys.path:
            sys.path.insert(0, repo_str)

    def _get_az(self) -> Any:
        if self.az_model is None:
            self._ensure_importable()
            from aztts import AzTTS  # type: ignore

            model_dir = self.repo_dir / "model"
            self.az_model = AzTTS(model_dir, device=self.device)
        return self.az_model

    def synthesize_az(self, text: str, speed: float = DEFAULT_AZ_SPEED) -> tuple[bytes, int]:
        with self.az_lock:
            tts = self._get_az()
            clamped = max(0.5, min(2.0, float(speed)))
            waveform = tts.synthesize(text, speed=clamped, variation=0.3, seed=7)
            return float_audio_to_wav_bytes(waveform, tts.sample_rate), int(tts.sample_rate)


class KokoroEnglishEngine:
    """Fast local CPU English Neural TTS powered by Kokoro-82M ONNX (24 kHz)."""

    def __init__(self, model_dir: Path, model_url: str, voices_url: str) -> None:
        self.model_dir = model_dir
        self.model_url = model_url
        self.voices_url = voices_url
        self.model_path = model_dir / "kokoro-v1.0.onnx"
        self.voices_path = model_dir / "voices-v1.0.bin"
        self.kokoro: Any = None
        self.available_voices: set[str] = set()
        self.lock = threading.Lock()

    def _load(self) -> Any:
        if self.kokoro is None:
            download_file_atomic(self.model_url, self.model_path, min_bytes=10_000_000)
            download_file_atomic(self.voices_url, self.voices_path, min_bytes=1_000_000)

            from kokoro_onnx import Kokoro  # type: ignore

            self.kokoro = Kokoro(str(self.model_path), str(self.voices_path))
            try:
                self.available_voices = set(self.kokoro.get_voices())
            except Exception:
                self.available_voices = {DEFAULT_EN_VOICE}
        return self.kokoro

    def _resolve_voice(self, requested: str | None) -> str:
        cand = (requested or DEFAULT_EN_VOICE).strip()
        if self.available_voices:
            if cand in self.available_voices:
                return cand
            if DEFAULT_EN_VOICE in self.available_voices:
                return DEFAULT_EN_VOICE
            return sorted(self.available_voices)[0]
        return cand or DEFAULT_EN_VOICE

    def synthesize_en(
        self,
        text: str,
        voice: str | None = None,
        speed: float = DEFAULT_EN_SPEED,
    ) -> tuple[bytes, int]:
        processed = preprocess_english(text)
        if not processed:
            raise ValueError("Empty English text after preprocessing")

        clamped_speed = max(0.6, min(1.8, float(speed)))
        chunks = split_sentences(processed, max_chars=240)

        with self.lock:
            kokoro = self._load()
            chosen_voice = self._resolve_voice(voice)
            lang_code = "en-gb" if chosen_voice.startswith("b") else "en-us"
            segments: list[np.ndarray] = []
            sample_rate = 24000

            for idx, chunk in enumerate(chunks):
                samples, sr = kokoro.create(
                    chunk,
                    voice=chosen_voice,
                    speed=clamped_speed,
                    lang=lang_code,
                )
                sample_rate = int(sr)
                arr = np.asarray(samples, dtype=np.float32)
                if arr.size > 0:
                    segments.append(arr)
                    if idx < len(chunks) - 1:
                        segments.append(np.zeros(int(sample_rate * 0.14), dtype=np.float32))

            if not segments:
                raise ValueError("No speakable English segments")

            merged = segments[0] if len(segments) == 1 else np.concatenate(segments)
            return float_audio_to_wav_bytes(merged, sample_rate), sample_rate


class PiperTurkishEngine:
    """Fast local CPU Turkish Neural TTS powered by Piper ONNX VITS (22.05 kHz)."""

    def __init__(self, model_dir: Path, base_url: str) -> None:
        self.model_dir = model_dir
        self.base_url = base_url
        self.voices: dict[str, Any] = {}
        self.lock = threading.Lock()

    @staticmethod
    def resolve_voice_key(requested: str | None) -> str:
        clean = (requested or DEFAULT_TR_SPEAKER).strip().lower()
        if clean in PIPER_TR_VOICES:
            return clean
        # Gracefully map legacy/unknown speaker names (e.g. "Chandra MacFarland")
        return DEFAULT_TR_SPEAKER

    def _voice_paths(self, voice_key: str) -> tuple[Path, Path]:
        stem = f"tr_TR-{voice_key}-medium"
        return self.model_dir / f"{stem}.onnx", self.model_dir / f"{stem}.onnx.json"

    def _load(self, voice_key: str | None = None) -> Any:
        key = self.resolve_voice_key(voice_key)
        if key not in self.voices:
            rel_prefix = PIPER_TR_VOICES[key]
            onnx_path, cfg_path = self._voice_paths(key)
            download_file_atomic(f"{self.base_url}/{rel_prefix}.onnx", onnx_path, min_bytes=5_000_000)
            download_file_atomic(f"{self.base_url}/{rel_prefix}.onnx.json", cfg_path, min_bytes=200)

            from piper import PiperVoice  # type: ignore

            self.voices[key] = PiperVoice.load(str(onnx_path), config_path=str(cfg_path), use_cuda=False)
        return self.voices[key]

    def synthesize_tr(
        self,
        text: str,
        speaker: str | None = None,
        speed: float = DEFAULT_TR_SPEED,
    ) -> tuple[bytes, int]:
        processed = preprocess_turkish(text)
        if not processed:
            raise ValueError("Empty Turkish text after preprocessing")

        clamped_speed = max(0.6, min(1.6, float(speed)))
        length_scale = round(1.0 / clamped_speed, 3)
        chunks = split_sentences(processed, max_chars=280)

        with self.lock:
            voice = self._load(speaker)
            sample_rate = int(getattr(getattr(voice, "config", None), "sample_rate", 22050))
            segments: list[np.ndarray] = []

            try:
                from piper.config import SynthesisConfig  # type: ignore

                syn_cfg = SynthesisConfig(
                    length_scale=length_scale,
                    noise_scale=0.667,
                    noise_w_scale=0.8,
                )
            except Exception:
                syn_cfg = None

            for idx, chunk in enumerate(chunks):
                if syn_cfg is not None:
                    part_arrays: list[np.ndarray] = []
                    for audio_chunk in voice.synthesize(chunk, syn_config=syn_cfg):
                        arr = getattr(audio_chunk, "audio_float_array", None)
                        if arr is not None:
                            part_arrays.append(np.asarray(arr, dtype=np.float32))
                        else:
                            raw = getattr(audio_chunk, "audio_int16_bytes", b"")
                            if raw:
                                part_arrays.append(np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0)
                        sr_chunk = getattr(audio_chunk, "sample_rate", None)
                        if sr_chunk:
                            sample_rate = int(sr_chunk)
                    if part_arrays:
                        segments.append(
                            part_arrays[0] if len(part_arrays) == 1 else np.concatenate(part_arrays)
                        )
                else:
                    # Compatibility fallback for older piper-tts <= 1.2
                    buf = io.BytesIO()
                    with wave.open(buf, "wb") as wf:
                        voice.synthesize(chunk, wf, length_scale=length_scale)
                    buf.seek(0)
                    arr, sr_read = sf.read(buf, dtype="float32")
                    sample_rate = int(sr_read)
                    segments.append(np.asarray(arr, dtype=np.float32))

                if idx < len(chunks) - 1 and segments:
                    segments.append(np.zeros(int(sample_rate * 0.14), dtype=np.float32))

            if not segments:
                raise ValueError("No speakable Turkish segments")

            merged = segments[0] if len(segments) == 1 else np.concatenate(segments)
            return float_audio_to_wav_bytes(merged, sample_rate), sample_rate


class SileroRussianEngine:
    """Wrapper based on zxcq544/russian_text_to_speech (Silero v3_1_ru + translit + num2words)."""

    def __init__(self, model_path: Path, model_url: str, device: str) -> None:
        self.model_path = model_path
        self.model_url = model_url
        self.device = device
        self.model: Any = None
        self.lock = threading.Lock()

    def _load(self) -> Any:
        if self.model is None:
            self.model_path.parent.mkdir(parents=True, exist_ok=True)
            if not self.model_path.is_file():
                torch.hub.download_url_to_file(self.model_url, str(self.model_path))
            importer = torch.package.PackageImporter(str(self.model_path))
            self.model = importer.load_pickle("tts_models", "model")
            self.model.to(torch.device(self.device))
        return self.model

    @staticmethod
    def _preprocess_ru(text: str) -> str:
        from num2words import num2words  # type: ignore
        from transliterate import translit  # type: ignore

        prepared = translit(text, "ru")

        def _replace_num(match: re.Match[str]) -> str:
            raw = match.group().replace(",", ".").strip("._")
            if not raw:
                return match.group()
            try:
                val = float(raw) if "." in raw else int(raw)
                return num2words(val, lang="ru")
            except Exception:
                return match.group()

        prepared = re.sub(r"-?[0-9][0-9,.]*", _replace_num, prepared)
        prepared = re.sub(r"[^\u0400-\u04FF0-9a-zA-Z\s.,!?;:\-–—()\"«»+]", " ", prepared)
        return " ".join(prepared.split())

    def synthesize_ru(
        self,
        text: str,
        speaker: str | None = None,
        sample_rate: int = DEFAULT_RU_SAMPLE_RATE,
    ) -> tuple[bytes, int]:
        chosen_speaker = (speaker or DEFAULT_RU_SPEAKER).strip().lower()
        if chosen_speaker not in RU_ALLOWED_SPEAKERS:
            chosen_speaker = DEFAULT_RU_SPEAKER
        rate = int(sample_rate) if int(sample_rate) in RU_ALLOWED_RATES else DEFAULT_RU_SAMPLE_RATE

        processed = self._preprocess_ru(text)
        if not processed:
            raise ValueError("Empty Russian text after preprocessing")

        chunks = split_sentences(processed, max_chars=520)
        with self.lock:
            model = self._load()
            segments: list[np.ndarray] = []
            for idx, chunk in enumerate(chunks):
                if len(chunk.strip()) < 2:
                    continue
                audio_tensor = model.apply_tts(
                    text=chunk,
                    speaker=chosen_speaker,
                    sample_rate=rate,
                )
                arr = audio_tensor.cpu().numpy().astype(np.float32)
                segments.append(arr)
                if idx < len(chunks) - 1:
                    segments.append(np.zeros(int(rate * 0.12), dtype=np.float32))

            if not segments:
                raise ValueError("No speakable Russian segments")

            merged = segments[0] if len(segments) == 1 else np.concatenate(segments)
            peak = float(np.max(np.abs(merged))) if merged.size else 0.0
            if peak > 0:
                merged = merged * (32767.0 / peak) * 0.90
            return int16_audio_to_wav_bytes(merged, rate), rate


class AudioLRUCache:
    def __init__(self, max_items: int = 64) -> None:
        self.max_items = max_items
        self._data: OrderedDict[str, tuple[bytes, str, int]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: str) -> tuple[bytes, str, int] | None:
        if self.max_items <= 0:
            return None
        with self._lock:
            item = self._data.get(key)
            if item is not None:
                self._data.move_to_end(key)
            return item

    def set(self, key: str, value: tuple[bytes, str, int]) -> None:
        if self.max_items <= 0:
            return
        with self._lock:
            self._data[key] = value
            self._data.move_to_end(key)
            while len(self._data) > self.max_items:
                self._data.popitem(last=False)


inflect_az_engine = InflectAzEngine(INFLECT_DIR, DEVICE)
kokoro_en_engine = KokoroEnglishEngine(KOKORO_DIR, KOKORO_MODEL_URL, KOKORO_VOICES_URL)
piper_tr_engine = PiperTurkishEngine(PIPER_DIR, PIPER_TR_BASE_URL)
russian_engine = SileroRussianEngine(SILERO_MODEL_PATH, SILERO_MODEL_URL, DEVICE)
audio_cache = AudioLRUCache(CACHE_MAX_ITEMS)

app = FastAPI(title="AI Widget Neural TTS Service", version="3.0.0")


class SynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=3000)
    lang: str = Field(default="ru")
    speaker: str | None = Field(default=None)
    speed: float | None = Field(default=None)
    sample_rate: int | None = Field(default=None)


def _synthesize_internal(
    text: str,
    lang: str,
    speaker: str | None = None,
    speed: float | None = None,
    sample_rate: int | None = None,
) -> tuple[bytes, str, int]:
    norm_lang = (lang or "ru").strip().lower()[:2]
    if norm_lang not in ("az", "en", "tr", "ru"):
        norm_lang = "en"
    if norm_lang not in ENABLED_LANGS:
        raise HTTPException(status_code=503, detail=f"Language '{norm_lang}' is disabled on this TTS node")

    clean_text = " ".join((text or "").split())
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text is empty")

    cache_key = hashlib.sha256(
        f"{norm_lang}|{speaker or ''}|{speed or ''}|{sample_rate or ''}|{clean_text}".encode("utf-8")
    ).hexdigest()
    cached = audio_cache.get(cache_key)
    if cached is not None:
        return cached

    t0 = time.perf_counter()
    if norm_lang == "az":
        wav_bytes, sr = inflect_az_engine.synthesize_az(clean_text, speed=speed or DEFAULT_AZ_SPEED)
        engine_name = "inflect-micro-v2-az"
    elif norm_lang == "en":
        wav_bytes, sr = kokoro_en_engine.synthesize_en(
            clean_text,
            voice=speaker or DEFAULT_EN_VOICE,
            speed=speed or DEFAULT_EN_SPEED,
        )
        engine_name = "kokoro-82m-en"
    elif norm_lang == "tr":
        wav_bytes, sr = piper_tr_engine.synthesize_tr(
            clean_text,
            speaker=speaker or DEFAULT_TR_SPEAKER,
            speed=speed or DEFAULT_TR_SPEED,
        )
        engine_name = "piper-tr"
    else:
        wav_bytes, sr = russian_engine.synthesize_ru(
            clean_text,
            speaker=speaker or DEFAULT_RU_SPEAKER,
            sample_rate=sample_rate or DEFAULT_RU_SAMPLE_RATE,
        )
        engine_name = "silero-v3_1-ru"

    elapsed = round(time.perf_counter() - t0, 2)
    print(f"[TTS] lang={norm_lang} engine={engine_name} chars={len(clean_text)} bytes={len(wav_bytes)} time={elapsed}s")

    result = (wav_bytes, engine_name, sr)
    audio_cache.set(cache_key, result)
    return result


@app.on_event("startup")
def _preload_on_startup() -> None:
    for lang in PRELOAD_LANGS:
        if lang not in ENABLED_LANGS:
            continue
        try:
            print(f"[TTS] Preloading language: {lang} ...", flush=True)
            if lang == "az":
                inflect_az_engine._get_az()
            elif lang == "en":
                kokoro_en_engine._load()
            elif lang == "tr":
                piper_tr_engine._load(DEFAULT_TR_SPEAKER)
            elif lang == "ru":
                russian_engine._load()
            print(f"[TTS] Preloaded: {lang}", flush=True)
        except Exception as exc:
            print(f"[TTS] Warning: failed to preload {lang}: {exc}", flush=True)


@app.get("/health")
def health() -> dict[str, Any]:
    tr_onnx, _ = piper_tr_engine._voice_paths(DEFAULT_TR_SPEAKER)
    return {
        "ok": True,
        "version": "3.0.0",
        "device": DEVICE,
        "enabledLangs": sorted(ENABLED_LANGS),
        "engines": {
            "az": {
                "repo": "HuseynliIlqar/Inflect_Micro_v2_Azerbaijan",
                "available": (INFLECT_DIR / "model" / "model.pth").is_file(),
                "loaded": inflect_az_engine.az_model is not None,
            },
            "en": {
                "repo": "hexgrad/Kokoro-82M (kokoro-onnx)",
                "voice": DEFAULT_EN_VOICE,
                "cached": kokoro_en_engine.model_path.is_file() and kokoro_en_engine.voices_path.is_file(),
                "loaded": kokoro_en_engine.kokoro is not None,
            },
            "tr": {
                "repo": f"rhasspy/piper-voices (tr_TR-{DEFAULT_TR_SPEAKER}-medium)",
                "speaker": DEFAULT_TR_SPEAKER,
                "cached": tr_onnx.is_file(),
                "loaded": DEFAULT_TR_SPEAKER in piper_tr_engine.voices,
            },
            "ru": {
                "repo": "zxcq544/russian_text_to_speech",
                "speaker": DEFAULT_RU_SPEAKER,
                "cached": SILERO_MODEL_PATH.is_file(),
                "loaded": russian_engine.model is not None,
            },
        },
    }


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest) -> Response:
    try:
        wav_bytes, engine_name, sr = _synthesize_internal(
            text=req.text,
            lang=req.lang,
            speaker=req.speaker,
            speed=req.speed,
            sample_rate=req.sample_rate,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"TTS synthesis failed: {exc}") from exc

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-TTS-Engine": engine_name,
            "X-TTS-Lang": req.lang.lower()[:2],
            "X-TTS-Sample-Rate": str(sr),
            "Cache-Control": "public, max-age=3600",
        },
    )


@app.get("/get_audio_file")
def get_audio_file(
    words: str = Query(..., min_length=1, max_length=3000),
    lang: str = Query("ru"),
    speaker: str | None = Query(None),
    sample_rate: int = Query(DEFAULT_RU_SAMPLE_RATE),
) -> Response:
    """GET endpoint compatible with zxcq544/russian_text_to_speech clients."""
    try:
        wav_bytes, engine_name, sr = _synthesize_internal(
            text=words,
            lang=lang,
            speaker=speaker,
            sample_rate=sample_rate,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"TTS synthesis failed: {exc}") from exc

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "Content-Disposition": 'inline; filename="speech.wav"',
            "X-TTS-Engine": engine_name,
            "X-TTS-Sample-Rate": str(sr),
        },
    )
