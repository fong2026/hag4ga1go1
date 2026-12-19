"""Server-side Gemini text generation helpers."""
from __future__ import annotations

import logging
import os

import httpx
from fastapi import HTTPException

logger = logging.getLogger("hakka-studio.gemini")
MODEL = "gemini-3.5-flash-lite"
ENDPOINT = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"


async def generate_text(system_instruction: str, user_text: str, *, temperature: float = 0.5) -> str:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="尚未設定 GEMINI_API_KEY，AI 轉換功能目前無法使用。")

    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": user_text}]}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": 4096},
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
            response = await client.post(
                ENDPOINT,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json=payload,
            )
        if response.status_code == 429:
            raise HTTPException(status_code=503, detail="Gemini 目前忙碌或已達使用額度，請稍後再試。")
        response.raise_for_status()
        data = response.json()
        parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        result = "".join(part.get("text", "") for part in parts if isinstance(part.get("text"), str)).strip()
        if not result:
            raise HTTPException(status_code=502, detail="Gemini 沒有回傳可用文字，請保留原稿並重試。")
        return result
    except HTTPException:
        raise
    except httpx.TimeoutException as exc:
        logger.warning("Gemini request timed out")
        raise HTTPException(status_code=504, detail="Gemini 回應逾時，原有文字未變更，請稍後重試。") from exc
    except (httpx.HTTPError, ValueError, KeyError, IndexError) as exc:
        status_code = getattr(getattr(exc, "response", None), "status_code", None)
        logger.warning("Gemini request failed (HTTP status %s)", status_code)
        raise HTTPException(status_code=502, detail="Gemini 文字服務暫時無法完成轉換，原有文字未變更。") from exc
