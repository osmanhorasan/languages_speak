#!/usr/bin/env python3
"""NLLB-200 distilled 600M via CTranslate2 — stdin JSON → stdout JSON."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

LANG_MAP = {
    "en": "eng_Latn",
    "tr": "tur_Latn",
    "de": "deu_Latn",
    "fr": "fra_Latn",
    "es": "spa_Latn",
}

_translator = None
_tokenizer = None
_model_dir: str | None = None


def get_translator(model_dir: str, device: str):
    global _translator, _tokenizer, _model_dir
    if _translator is not None and _model_dir == model_dir:
        return _translator, _tokenizer

    import ctranslate2
    from transformers import AutoTokenizer

    # Yerel tokenizer varsa onu kullan (HF indirmesini atla).
    tok_name = os.environ.get("NLLB_TOKENIZER")
    if not tok_name:
        local_tok = Path(model_dir)
        if (local_tok / "tokenizer.json").exists() or (local_tok / "sentencepiece.bpe.model").exists():
            tok_name = str(local_tok)
        else:
            tok_name = "facebook/nllb-200-distilled-600M"
    _tokenizer = AutoTokenizer.from_pretrained(tok_name)
    _translator = ctranslate2.Translator(model_dir, device=device)
    _model_dir = model_dir
    return _translator, _tokenizer


def translate_text(text: str, source: str, target: str, model_dir: str, device: str) -> str:
    src = LANG_MAP.get(source, source)
    tgt = LANG_MAP.get(target, target)
    translator, tokenizer = get_translator(model_dir, device)
    tokenizer.src_lang = src
    tokens = tokenizer.convert_ids_to_tokens(tokenizer.encode(text))
    results = translator.translate_batch(
        [tokens],
        target_prefix=[[tgt]],
        beam_size=1,
        max_decoding_length=256,
    )
    out_tokens = results[0].hypotheses[0]
    if out_tokens and out_tokens[0] == tgt:
        out_tokens = out_tokens[1:]
    return tokenizer.decode(tokenizer.convert_tokens_to_ids(out_tokens)).strip()


def main() -> int:
    req = json.loads(sys.stdin.read())
    text = (req.get("text") or "").strip()
    source = req.get("source") or "en"
    target = req.get("target") or "tr"
    model_dir = req.get("modelDir") or os.environ.get("NLLB_MODEL_DIR")
    device = req.get("device") or os.environ.get("NLLB_DEVICE", "cuda")

    if not text:
        print(json.dumps({"ok": True, "translated": ""}))
        return 0
    if not model_dir or not Path(model_dir).exists():
        print(json.dumps({"ok": False, "error": "NLLB model dizini yok"}))
        return 1

    try:
        try:
            translated = translate_text(text, source, target, model_dir, device)
        except Exception:
            if device != "cpu":
                translated = translate_text(text, source, target, model_dir, "cpu")
                device = "cpu"
            else:
                raise
        print(json.dumps({"ok": True, "translated": translated, "device": device}, ensure_ascii=False))
        return 0
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
