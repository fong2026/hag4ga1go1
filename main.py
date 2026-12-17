from __future__ import annotations

import json
import logging
import os
import re
import shutil
import sqlite3
import uuid
from pathlib import Path
from typing import Literal

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from excel_loader import ExcelLookup
from works_db import WorksDB
from tts_service import synthesize
from pronunciation_service import HailuPronunciation
from external_romanization import ExternalRomanization
from gemini_service import generate_text

ROOT = Path(__file__).parent
load_dotenv(ROOT / ".env")
DATA = ROOT / "data"
UPLOADS = ROOT / "static" / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)
DATA.mkdir(parents=True, exist_ok=True)
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger("hakka-studio")
lookup = ExcelLookup(DATA)
db = WorksDB(DATA / "works.db")
hailu_pronunciation = HailuPronunciation(DATA / "HL客語標音檔.txt")
external_romanization = ExternalRomanization(ROOT / "域外拼音對照表.txt")
app = FastAPI(title="客韻新唱 Hakka Songwriting Studio", version="1.0.0")
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


class TextRequest(BaseModel):
    text: str = Field(max_length=10000)


class TTSRequest(TextRequest):
    accent: str = "海陸腔"
    input_type: Literal["hanzi", "pinyin", "zh-TW"] = "hanzi"


class PublishRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    creator_name: str = Field(default="", max_length=120)
    icon: str = "🎵"
    audio_url: str = ""
    hanzi: str = ""
    pinyin: str = ""
    suno_romanization: str = ""
    style_prompt: str = ""
    lyric_prompt: str = ""
    style_zh: str = ""


class StyleRequest(BaseModel):
    prompt: str = Field(max_length=1000)


class PoemTranslationRequest(BaseModel):
    poem: str = Field(min_length=1, max_length=10000)


class HakkaTranslationRequest(BaseModel):
    modernPoem: str = Field(min_length=1, max_length=10000)
    dialect: Literal["海陸", "四縣"] = "海陸"
    addSunoTags: bool = False


class PhoneticTranslationRequest(BaseModel):
    pinyin: str = Field(min_length=1, max_length=10000)
    dialect: Literal["海陸", "四縣"] = "海陸"
    targetScheme: Literal["vietnamese"] = "vietnamese"


def suno_tags(text: str) -> list[str]:
    return re.findall(r"\[[^\]\r\n]+\]", text)


@app.on_event("startup")
def startup() -> None:
    lookup.load()
    hailu_pronunciation.load()
    external_romanization.load()
    db.initialize()


@app.get("/", response_class=HTMLResponse)
def home() -> str:
    return (ROOT / "templates" / "index.html").read_text(encoding="utf-8")


@app.get("/legacy", response_class=HTMLResponse)
def legacy_studio() -> str:
    return (ROOT / "templates" / "legacy.html").read_text(encoding="utf-8")


@app.get("/legacy/works", response_class=HTMLResponse)
def legacy_gallery() -> str:
    return (ROOT / "templates" / "legacy.html").read_text(encoding="utf-8")


@app.get("/legacy/works/{work_id}", response_class=HTMLResponse)
def legacy_work_page(work_id: int) -> str:
    return (ROOT / "templates" / "legacy.html").read_text(encoding="utf-8")


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "accent": "海陸腔",
        "excel": lookup.status,
        "hailu_dictionary": hailu_pronunciation.status,
        "external_romanization": external_romanization.status,
    }


@app.get("/api/lookup/status")
def lookup_status() -> dict:
    return lookup.status


@app.get("/api/hailu-dictionary/status")
def hailu_dictionary_status() -> dict:
    return hailu_pronunciation.status


@app.post("/api/hailu/hanzi-to-pinyin")
def hailu_hanzi_to_pinyin(req: TextRequest) -> dict:
    converted = [hailu_pronunciation.convert_line(line) for line in req.text.splitlines()]
    return {
        "lines": [item["text"] for item in converted],
        "units": [item["units"] for item in converted],
        "oov": list(dict.fromkeys(char for item in converted for char in item["oov"])),
        "ambiguous": list(dict.fromkeys(word for item in converted for word in item["ambiguous"])),
        "alignment_warnings": [warning for item in converted for warning in item["alignment_warnings"]],
        "dictionary": hailu_pronunciation.status,
    }


@app.post("/api/hanzi-to-pinyin")
def hanzi_to_pinyin(req: TextRequest) -> dict:
    lines = req.text.splitlines()
    converted = [lookup.hanzi_line(line) for line in lines]
    return {"lines": [item["text"] for item in converted], "oov": [item["oov"] for item in converted]}


@app.post("/api/pinyin-to-viet")
def pinyin_to_viet(req: TextRequest) -> dict:
    lines = req.text.splitlines()
    converted = [lookup.viet_line(line) for line in lines]
    return {"lines": [item["text"] for item in converted], "oov": [item["oov"] for item in converted]}


@app.post("/api/hailu/pinyin-to-external")
def hailu_pinyin_to_external(req: TextRequest) -> dict:
    converted = [external_romanization.convert_line(line) for line in req.text.splitlines()]
    return {
        "lines": [item["text"] for item in converted],
        "oov": list(dict.fromkeys(token for item in converted for token in item["oov"])),
        "table": external_romanization.status,
    }


@app.post("/api/translate-poem")
async def translate_poem(req: PoemTranslationRequest) -> dict:
    if not req.poem.strip():
        raise HTTPException(status_code=422, detail="請先輸入古詩詞內容。")
    system_instruction = (
        "你是一位精通古典文學與現代新詩的詩人。請將使用者輸入的文言古詩詞，轉譯為『白話現代新詩』。"
        "要求：1. 保留原詩的核心意象與情感，不可生硬直譯。"
        "2. 使用自然的繁體中文現代口語，適當分行與留白，具有詩歌節奏感。"
        "3. 僅輸出轉譯後的新詩正文，不要附加標題、解釋或前言後語。"
    )
    return {"modernPoem": await generate_text(system_instruction, req.poem, temperature=0.7)}


@app.post("/api/translate-to-hakka")
async def translate_to_hakka(req: HakkaTranslationRequest) -> dict:
    if not req.modernPoem.strip():
        raise HTTPException(status_code=422, detail="請先輸入華語新詩內容。")
    dialect_name = "海陸腔" if req.dialect == "海陸" else "四縣腔"
    tags_instruction = (
        "適當段落請加上英文 Suno 標籤，標籤各自獨立一行，例如 [Verse 1]、[Chorus]。"
        if req.addSunoTags else "不要加上段落標籤。"
    )
    system_instruction = (
        f"你是一位熟悉台灣客家語與歌曲創作的寫作者。請將輸入的繁體中文現代新詩，轉寫成自然、易唱的{dialect_name}客語漢字歌詞。"
        "保留原詩核心意象與情感，使用適合歌唱的分行與節奏。"
        f"{tags_instruction}若輸入已有英文方括號 Suno 標籤，必須原樣保留所有標籤。僅輸出歌詞正文，不附加解釋、拼音或前言。"
        "不要把客語拼音混入漢字歌詞。"
    )
    lyrics = await generate_text(system_instruction, req.modernPoem, temperature=0.55)
    original_tags = suno_tags(req.modernPoem)
    if original_tags and suno_tags(lyrics) != original_tags:
        raise HTTPException(status_code=502, detail="客語歌詞轉寫未能保留原有 Suno 段落標籤，請重試；原有文字未變更。")
    if req.addSunoTags and not suno_tags(lyrics):
        raise HTTPException(status_code=502, detail="客語歌詞轉寫未能產生 Suno 段落標籤，請重試；原有文字未變更。")
    return {"hakkaLyrics": lyrics}


@app.post("/api/pinyin-to-phonetic")
async def pinyin_to_phonetic(req: PhoneticTranslationRequest) -> dict:
    if not req.pinyin.strip():
        raise HTTPException(status_code=422, detail="請先輸入客語拼音內容。")
    system_instruction = (
        "你是一位精通客家話（海陸腔／四縣腔）語音學與越南語國語字（Chữ Quốc ngữ）拼寫的專家。"
        "請將使用者輸入的客語拼音，逐行轉換為最適合讓 Suno AI 演唱出該客語發音的域外對音（預設為越南語國語字風格）。"
        "要求：1. 嚴格保留所有英文方括號段落標籤（例如 [Verse 1]、[Pre-Chorus]、[Chorus]、[Instrumental Break]、[Outro]），不可翻譯、改寫或刪除標籤。"
        "2. 特別注意保留客語的入聲塞音韻尾（-p, -t, -k）與聲母、韻母、聲調的聽覺近似對應。"
        "3. 保持原本的換行與空白結構。4. 僅輸出轉換後的對音歌詞，不要附加任何解釋、對照表或前言後語。"
    )
    phonetic = await generate_text(
        system_instruction,
        f"腔調：{req.dialect}腔\n目標拼寫：越南語國語字（Chữ Quốc ngữ）\n\n待轉換拼音：\n{req.pinyin}",
        temperature=0.2,
    )
    original_tags = suno_tags(req.pinyin)
    converted_tags = suno_tags(phonetic)
    if original_tags != converted_tags:
        raise HTTPException(status_code=502, detail="轉換結果未能保留原有 Suno 段落標籤，請重試；原有文字未變更。")
    original_blank_lines = [index for index, line in enumerate(req.pinyin.splitlines()) if not line.strip()]
    converted_blank_lines = [index for index, line in enumerate(phonetic.splitlines()) if not line.strip()]
    if req.pinyin.count("\n") != phonetic.count("\n") or original_blank_lines != converted_blank_lines:
        raise HTTPException(status_code=502, detail="轉換結果未能保留原有換行與空白段落，請重試；原有文字未變更。")
    return {"phoneticLyrics": phonetic}


@app.post("/api/translate-style-zh")
def translate_style(req: StyleRequest) -> dict:
    from style_dictionary import translate_style_zh
    return {"style_zh": translate_style_zh(req.prompt)}


@app.post("/api/tts")
async def tts(req: TTSRequest):
    result = await synthesize(req.text, req.input_type)
    if result.get("demo"):
        return JSONResponse(result, status_code=200)
    return Response(result["content"], media_type=result["media_type"], headers={"Content-Disposition": "inline"})


@app.get("/api/works")
def list_works() -> list[dict]:
    return db.list_works()


@app.get("/api/works/{work_id}")
def get_work(work_id: int) -> dict:
    work = db.get_work(work_id, increment=True)
    if not work:
        raise HTTPException(404, "找不到這筆作品")
    return work


@app.post("/api/works")
async def create_work(payload: str = Form(...), audio: UploadFile | None = File(None)) -> dict:
    try:
        item = PublishRequest.model_validate_json(payload)
    except Exception as exc:
        raise HTTPException(422, "作品資料格式不正確") from exc
    audio_url = item.audio_url.strip()
    if audio:
        suffix = Path(audio.filename or "").suffix.lower()
        if suffix not in {".mp3", ".wav", ".ogg", ".m4a"}:
            raise HTTPException(400, "音檔僅支援 MP3、WAV、OGG 或 M4A")
        target = UPLOADS / f"{uuid.uuid4().hex}{suffix}"
        with target.open("wb") as out:
            shutil.copyfileobj(audio.file, out)
        audio_url = f"/static/uploads/{target.name}"
    data = item.model_dump()
    data["audio_url"] = audio_url
    if not data["style_zh"] and data["style_prompt"]:
        from style_dictionary import translate_style_zh
        data["style_zh"] = translate_style_zh(data["style_prompt"])
    return db.create_work(data)


@app.get("/works", response_class=HTMLResponse)
def gallery() -> str:
    return (ROOT / "templates" / "index.html").read_text(encoding="utf-8")


@app.get("/works/{work_id}", response_class=HTMLResponse)
def work_page(work_id: int) -> str:
    return (ROOT / "templates" / "index.html").read_text(encoding="utf-8")
