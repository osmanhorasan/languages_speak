#!/usr/bin/env python3
"""faster-whisper large-v3-turbo — stdin JSON → stdout JSON."""
from __future__ import annotations

import json
import os
import sys
import wave
from pathlib import Path

def main() -> int:
    raw = sys.stdin.read()
    req = json.loads(raw)
    wav_path = req["wavPath"]
    language = req.get("language") or None
    model_size = req.get("model") or "large-v3-turbo"
    device = req.get("device") or os.environ.get("WHISPER_DEVICE", "cuda")
    compute_type = req.get("computeType") or os.environ.get("WHISPER_COMPUTE", "float16")
    cache_dir = req.get("cacheDir") or os.environ.get("WHISPER_CACHE")

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print(json.dumps({"ok": False, "error": "faster-whisper yuklu degil (pip install faster-whisper)"}))
        return 1

    if device == "cuda":
        try:
            model = WhisperModel(
                model_size,
                device="cuda",
                compute_type=compute_type,
                download_root=cache_dir,
            )
        except Exception as exc:  # noqa: BLE001
            # CUDA yoksa CPU int8
            device = "cpu"
            compute_type = "int8"
            model = WhisperModel(
                model_size,
                device="cpu",
                compute_type="int8",
                download_root=cache_dir,
            )
            warn = str(exc)
        else:
            warn = None
    else:
        model = WhisperModel(
            model_size,
            device="cpu",
            compute_type="int8",
            download_root=cache_dir,
        )
        warn = None

    segments, info = model.transcribe(
        wav_path,
        language=language if language in ("tr", "en") else None,
        beam_size=1,
        vad_filter=False,
        condition_on_previous_text=False,
    )
    text = " ".join(seg.text.strip() for seg in segments).strip()
    out = {
        "ok": True,
        "text": text,
        "language": getattr(info, "language", language),
        "device": device,
        "computeType": compute_type,
    }
    if warn:
        out["warn"] = warn
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(exc)}))
        raise SystemExit(1)
