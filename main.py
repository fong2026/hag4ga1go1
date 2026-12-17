from __future__ import annotations

import json
import logging
import os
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
