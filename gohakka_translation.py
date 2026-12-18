"""Server-side client for GoHakka Pro text translation."""
from __future__ import annotations

import os

import httpx

DEFAULT_URL = "https://api.gohakka.org/v3/pro/text/translations"
MAX_TEXT_LENGTH = 1000


async def translate_mandarin_to_hailu(text: str) -> str:
    text = text.strip()
    if not text:
        raise ValueError("請先輸入新譯詩詞。")
    if len(text) > MAX_TEXT_LENGTH:
        raise ValueError(f"GoHakka 單次最多接受 {MAX_TEXT_LENGTH} 字，請分段轉譯。")

    api_key = os.getenv("GOHAKKA_API_KEY", "").strip() or os.getenv("GOHAKKA_TTS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("尚未設定 GoHakka API 金鑰，請在 Render 設定 GOHAKKA_API_KEY 或 GOHAKKA_TTS_API_KEY。")

    url = os.getenv("GOHAKKA_TRANSLATION_API_URL", DEFAULT_URL).strip() or DEFAULT_URL
    fields = {
        "text": text,
        "dialectCode": "hailu",
        "targetCode": "hak",
        "engine": "model",
    }
    files = {name: (None, value) for name, value in fields.items()}
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                url,
                files=files,
                headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
            )
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        raise RuntimeError("GoHakka 翻譯服務連線失敗，請稍後重試；原有歌詞未變更。") from None

    data = payload.get("data") or {}
    translations = data.get("hak")
    if not payload.get("success") or not isinstance(translations, list) or not translations:
        raise RuntimeError("GoHakka 未能產生海陸客語譯文，原有歌詞未變更。")
    lines = [str(item).strip() for item in translations if str(item).strip()]
    if not lines:
        raise RuntimeError("GoHakka 回應中沒有海陸客語譯文，原有歌詞未變更。")
    return "\n".join(lines)
