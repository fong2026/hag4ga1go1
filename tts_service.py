"""Gohakka Pro text-to-speech proxy.

The provider documents Hakka Hanzi and Traditional Chinese as source modes;
Hakka pinyin input is deliberately not sent because no pinyin source mode is
documented.
"""
import base64
import binascii
import os

import httpx

DEFAULT_URL = "https://api.gohakka.org/v3/pro/audio/speech"
MAX_TEXT_LENGTH = 300


def _media_type(audio: bytes) -> str:
    if audio.startswith(b"RIFF") and audio[8:12] == b"WAVE":
        return "audio/wav"
    if audio.startswith(b"OggS"):
        return "audio/ogg"
    if audio.startswith(b"fLaC"):
        return "audio/flac"
    return "audio/mpeg"


async def synthesize(text: str, input_type: str):
    if input_type == "pinyin":
        return {
            "demo": True,
            "status": "unsupported_input",
            "message": "Gohakka 文件未列出客語拼音輸入模式；拼音未送至服務。",
        }
    if not text.strip():
        return {"demo": True, "status": "empty", "message": "請輸入要朗讀的文字。"}
    if len(text) > MAX_TEXT_LENGTH:
        return {
            "demo": True,
            "status": "too_long",
            "message": f"Gohakka 單次最多接受 {MAX_TEXT_LENGTH} 字，請分段朗讀。",
        }

    key = os.getenv("GOHAKKA_TTS_API_KEY", "").strip()
    if not key:
        return {"demo": True, "status": "not_configured", "message": "尚未設定 Gohakka API 金鑰。"}

    url = os.getenv("GOHAKKA_TTS_API_URL", DEFAULT_URL).strip() or DEFAULT_URL
    dialect = os.getenv("GOHAKKA_TTS_ACCENT", "hailu").strip() or "hailu"
    source = "zh-TW" if input_type == "zh-TW" else (os.getenv("GOHAKKA_TTS_SOURCE_CODE", "hak").strip() or "hak")
    form = {"text": text, "dialectCode": dialect, "sourceCode": source}
    files = {name: (None, value) for name, value in form.items()}
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}

    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(url, files=files, headers=headers)
        response.raise_for_status()
        payload = response.json()
        if not payload.get("success"):
            return {
                "demo": True,
                "status": "provider_error",
                "message": "Gohakka 未能產生朗讀音訊，請稍後重試或確認帳戶設定。",
            }
        encoded = (payload.get("data") or {}).get("audioBase64", "")
        if not encoded:
            return {"demo": True, "status": "empty_audio", "message": "Gohakka 回應中沒有音訊資料。"}
        # Accept either raw base64 or a data URI while never returning provider
        # response details (which could include sensitive request metadata).
        if encoded.startswith("data:") and "," in encoded:
            encoded = encoded.split(",", 1)[1]
        audio = base64.b64decode(encoded, validate=True)
        if not audio:
            return {"demo": True, "status": "empty_audio", "message": "Gohakka 回傳的音訊是空的。"}
        return {"demo": False, "content": audio, "media_type": _media_type(audio)}
    except (httpx.HTTPError, ValueError, binascii.Error):
        return {
            "demo": True,
            "status": "connection_error",
            "message": "Gohakka 朗讀服務暫時無法使用，請稍後重試。",
        }
