"""Unified Neural TTS HTTP Service for AI Widget.

Integrates three language-specific open-source TTS engines:
  - AZ & EN: HuseynliIlqar/Inflect_Micro_v2_Azerbaijan (AzTTS + EnVoice, 24 kHz)
  - TR:      muhammedsaban/coqui-xtts-v2-turkish-local (Coqui XTTS v2, speaker Chandra MacFarland)
  - RU:      zxcq544/russian_text_to_speech (Silero v3_1_ru, translit + num2words, speaker xenia)
"""

from __future__ import annotations

import hashlib
import io
import os
import re
import sys
import tempfile
import threading
import time
import wave
from collections import OrderedDict
from pathlib import Path
from typing import Any

# Agree to Coqui XTTS v2 non-interactive terms inside headless containers
os.environ.setdefault("COQUI_TOS_AGREED", "1")

import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

# PyTorch 2.6+ compatibility patch required by Coqui XTTS v2 (from coqui-xtts-v2-turkish-local)
_orig_torch_load = torch.load


def _patched_torch_load(*args: Any, **kwargs: Any) -> Any:
    kwargs.setdefault("weights_only", False)
    return _orig_torch_load(*args, **kwargs)


torch.load = _patched_torch_load  # type: ignore[assignment]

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
DEFAULT_EN_SPEED = float(os.getenv("TTS_EN_SPEED", "1.0"))
DEFAULT_TR_SPEAKER = os.getenv("TTS_TR_SPEAKER", "Chandra MacFarland")
DEFAULT_TR_SPEED = float(os.getenv("TTS_TR_SPEED", "1.2"))
DEFAULT_RU_SPEAKER = os.getenv("TTS_RU_SPEAKER", "xenia")
DEFAULT_RU_SAMPLE_RATE = int(os.getenv("TTS_RU_SAMPLE_RATE", "24000"))

RU_ALLOWED_SPEAKERS = {"aidar", "baya", "kseniya", "xenia", "eugene", "random"}
RU_ALLOWED_RATES = {8000, 24000, 48000}


def split_sentences(text: str, max_chars: int = 220) -> list[str]:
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
        for word in sentence.split():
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


def float_audio_to_wav_bytes(waveform: np.ndarray, sample_rate: int) -> bytes:
    arr = np.asarray(waveform, dtype=np.float32)
    arr = np.clip(arr, -1.0, 1.0)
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


class InflectAzEnEngine:
    """Wrapper around HuseynliIlqar/Inflect_Micro_v2_Azerbaijan (AzTTS + EnVoice)."""

    def __init__(self, repo_dir: Path, device: str) -> None:
        self.repo_dir = repo_dir
        self.device = device
        self.az_model: Any = None
        self.en_model: Any = None
        self.az_lock = threading.Lock()
        self.en_lock = threading.Lock()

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

    def _get_en(self) -> Any:
        if self.en_model is None:
            self._ensure_importable()
            from aztts import EnVoice  # type: ignore

            self.en_model = EnVoice(
                self.repo_dir / "model-en",
                runtime_dir=self.repo_dir / "model",
                device=self.device,
            )
        return self.en_model

    def synthesize_az(self, text: str, speed: float = DEFAULT_AZ_SPEED) -> tuple[bytes, int]:
        with self.az_lock:
            tts = self._get_az()
            clamped = max(0.5, min(2.0, float(speed)))
            waveform = tts.synthesize(text, speed=clamped, variation=0.3, seed=7)
            return float_audio_to_wav_bytes(waveform, tts.sample_rate), int(tts.sample_rate)

    def synthesize_en(self, text: str, speed: float = DEFAULT_EN_SPEED) -> tuple[bytes, int]:
        with self.en_lock:
            tts = self._get_en()
            clamped = max(0.5, min(2.0, float(speed)))
            waveform = tts.synthesize(text, speed=clamped, variation=0.3, seed=7)
            return float_audio_to_wav_bytes(waveform, tts.sample_rate), int(tts.sample_rate)


class CoquiTurkishXTTSEngine:
    """Wrapper based on muhammedsaban/coqui-xtts-v2-turkish-local (Coqui XTTS v2)."""

    MODEL_NAME = "tts_models/multilingual/multi-dataset/xtts_v2"

    def __init__(self, device: str) -> None:
        self.device = device
        self.tts: Any = None
        self.lock = threading.Lock()

    def _load(self) -> Any:
        if self.tts is None:
            from TTS.api import TTS  # type: ignore

            self.tts = TTS(model_name=self.MODEL_NAME).to(self.device)
        return self.tts

    @staticmethod
    def _extract_speakers(tts: Any) -> list[str]:
        names: list[str] = []
        raw = getattr(tts, "speakers", None)
        if isinstance(raw, dict):
            names.extend(str(k) for k in raw.keys())
        elif isinstance(raw, (list, tuple, set)):
            names.extend(str(x) for x in raw)

        tts_model = getattr(getattr(tts, "synthesizer", None), "tts_model", None)
        sm = getattr(tts_model, "speaker_manager", None)
        if sm is not None:
            for attr in ("speakers", "name_to_id"):
                val = getattr(sm, attr, None)
                if isinstance(val, dict):
                    names.extend(str(k) for k in val.keys())
                elif isinstance(val, (list, tuple, set)):
                    names.extend(str(x) for x in val)
        seen: set[str] = set()
        out: list[str] = []
        for n in names:
            clean = n.strip()
            if clean and clean not in seen:
                seen.add(clean)
                out.append(clean)
        return out

    def _resolve_speaker(self, tts: Any, requested: str | None) -> str | None:
        speakers = self._extract_speakers(tts)
        if requested and requested in speakers:
            return requested
        if DEFAULT_TR_SPEAKER in speakers:
            return DEFAULT_TR_SPEAKER
        if speakers:
            return speakers[0]
        return requested or DEFAULT_TR_SPEAKER

    def synthesize_tr(
        self,
        text: str,
        speaker: str | None = None,
        speed: float = DEFAULT_TR_SPEED,
    ) -> tuple[bytes, int]:
        clean = " ".join((text or "").split())
        if not clean:
            raise ValueError("Empty text")

        clamped_speed = max(0.7, min(1.6, float(speed)))
        parts = split_sentences(clean, max_chars=220)

        with self.lock:
            tts = self._load()
            chosen_speaker = self._resolve_speaker(tts, speaker)
            all_audio: list[np.ndarray] = []
            sample_rate = 24000

            with tempfile.TemporaryDirectory(prefix="xtts_tr_") as tmpdir:
                tmp_path = Path(tmpdir)
                for idx, part in enumerate(parts, start=1):
                    out_file = tmp_path / f"part_{idx}.wav"
                    kwargs: dict[str, Any] = {
                        "text": part,
                        "language": "tr",
                        "file_path": str(out_file),
                        "speed": clamped_speed,
                        "split_sentences": False,
                    }
                    if chosen_speaker:
                        kwargs["speaker"] = chosen_speaker
                    tts.tts_to_file(**kwargs)
                    audio, sr = sf.read(out_file, dtype="float32")
                    sample_rate = int(sr)
                    all_audio.append(audio)
                    if idx < len(parts):
                        gap_len = int(sr * 0.12)
                        if audio.ndim == 1:
                            all_audio.append(np.zeros(gap_len, dtype=np.float32))
                        else:
                            all_audio.append(np.zeros((gap_len, audio.shape[1]), dtype=np.float32))

            merged = all_audio[0] if len(all_audio) == 1 else np.concatenate(all_audio)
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
        # Keep characters Silero handles cleanly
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
                merged = merged * (32767.0 / peak) * 0.95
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


inflect_engine = InflectAzEnEngine(INFLECT_DIR, DEVICE)
turkish_engine = CoquiTurkishXTTSEngine(DEVICE)
russian_engine = SileroRussianEngine(SILERO_MODEL_PATH, SILERO_MODEL_URL, DEVICE)
audio_cache = AudioLRUCache(CACHE_MAX_ITEMS)

app = FastAPI(title="AI Widget Neural TTS Service", version="2.0.0")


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
        wav_bytes, sr = inflect_engine.synthesize_az(clean_text, speed=speed or DEFAULT_AZ_SPEED)
        engine_name = "inflect-micro-v2-az"
    elif norm_lang == "en":
        wav_bytes, sr = inflect_engine.synthesize_en(clean_text, speed=speed or DEFAULT_EN_SPEED)
        engine_name = "inflect-micro-v2-en"
    elif norm_lang == "tr":
        wav_bytes, sr = turkish_engine.synthesize_tr(
            clean_text,
            speaker=speaker or DEFAULT_TR_SPEAKER,
            speed=speed or DEFAULT_TR_SPEED,
        )
        engine_name = "coqui-xtts-v2-tr"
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
            print(f"[TTS] Preloading language: {lang} ...")
            if lang == "az":
                inflect_engine._get_az()
            elif lang == "en":
                inflect_engine._get_en()
            elif lang == "tr":
                turkish_engine._load()
            elif lang == "ru":
                russian_engine._load()
            print(f"[TTS] Preloaded: {lang}")
        except Exception as exc:
            print(f"[TTS] Warning: failed to preload {lang}: {exc}")


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "device": DEVICE,
        "enabledLangs": sorted(ENABLED_LANGS),
        "engines": {
            "az": {
                "repo": "HuseynliIlqar/Inflect_Micro_v2_Azerbaijan",
                "available": (INFLECT_DIR / "model" / "model.pth").is_file(),
                "loaded": inflect_engine.az_model is not None,
            },
            "en": {
                "repo": "HuseynliIlqar/Inflect_Micro_v2_Azerbaijan",
                "available": (INFLECT_DIR / "model-en" / "model.pth").is_file(),
                "loaded": inflect_engine.en_model is not None,
            },
            "tr": {
                "repo": "muhammedsaban/coqui-xtts-v2-turkish-local",
                "speaker": DEFAULT_TR_SPEAKER,
                "loaded": turkish_engine.tts is not None,
            },
            "ru": {
                "repo": "zxcq544/russian_text_to_speech",
                "speaker": DEFAULT_RU_SPEAKER,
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
