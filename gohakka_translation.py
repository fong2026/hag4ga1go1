"""Server-side client for GoHakka Pro text translation."""
from __future__ import annotations

import os

import httpx

DEFAULT_URL = "https://api.gohakka.org/v3/pro/text/translations"
MAX_TEXT_LENGTH = 1000


async def translate_mandarin_to_hailu(text: str) -> str:
    if not text.strip():
        raise ValueError("請先輸入新譯詩詞。")
    if len(text) > MAX_TEXT_LENGTH:
        raise ValueError(f"GoHakka 單次最多接受 {MAX_TEXT_LENGTH} 字，請分段轉譯。")

    api_key = os.getenv("GOHAKKA_API_KEY", "").strip() or os.getenv("GOHAKKA_TTS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("尚未設定 GoHakka API 金鑰，請在 Render 設定 GOHAKKA_API_KEY 或 GOHAKKA_TTS_API_KEY。")

    url = os.getenv("GOHAKKA_TRANSLATION_API_URL", DEFAULT_URL).strip() or DEFAULT_URL
    translated_lines: list[str] = []
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            for original_line in text.split("\n"):
                source_line = original_line.rstrip("\r")
                if not source_line.strip():
                    translated_lines.append("")
                    continue
                fields = {
                    "text": source_line.strip(),
                    "dialectCode": "hailu",
                    "targetCode": "hak",
                    "engine": "model",
                }
                files = {name: (None, value) for name, value in fields.items()}
                response = await client.post(
                    url,
                    files=files,
                    headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
                )
                response.raise_for_status()
                payload = response.json()
                data = payload.get("data") or {}
                segments = data.get("hak")
                if not payload.get("success") or not isinstance(segments, list) or not segments:
                    raise RuntimeError("GoHakka 未能產生海陸客語譯文，原有歌詞未變更。")
                # GoHakka returns tokenized Hakka text; concatenate tokens per source line.
                translated_line = "".join(str(segment) for segment in segments).strip()
                if not translated_line:
                    raise RuntimeError("GoHakka 回應中沒有海陸客語譯文，原有歌詞未變更。")
                translated_lines.append(translated_line)
    except (httpx.HTTPError, ValueError):
        raise RuntimeError("GoHakka 翻譯服務連線失敗，請稍後重試；原有歌詞未變更。") from None
    return "\n".join(translated_lines)
