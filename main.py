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
from gemini_service import generate_text
from external_phonetic_table import ExternalPhoneticTable
from gohakka_translation import translate_mandarin_to_hailu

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
external_phonetic_table = ExternalPhoneticTable(DATA / "域外對音表.txt")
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
    targetScheme: Literal["table"] = "table"


def suno_tags(text: str) -> list[str]:
    return re.findall(r"\[[^\]\r\n]+\]", text)


@app.on_event("startup")
def startup() -> None:
    lookup.load()
    hailu_pronunciation.load()
    external_phonetic_table.load()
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
        "external_phonetic_table": external_phonetic_table.status,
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


@app.post("/api/translate-poem")
async def translate_poem(req: PoemTranslationRequest) -> dict:
    if not req.poem.strip():
        raise HTTPException(status_code=422, detail="請先輸入古詩詞內容。")
    prose_instruction = (
        "你是古典詩詞的白話譯者。先把輸入的文言詩詞完整譯寫成清楚、忠實的繁體中文白話散文，作為後續新詩創作的底稿。"
        "逐一保留詩中的人物、景物、動作、時序、意象關係與情感轉折，不可只摘錄關鍵詞或先行濃縮成摘要。"
        "不添加原詩沒有的重要情節。只輸出完整散文，不押韻、不分行寫詩，也不加標題或註解。"
    )
    prose_draft = await generate_text(prose_instruction, req.poem, temperature=0.3)
    poem_instruction = (
        "你是一位有成熟文學修養的現代詩人。輸入包含古詩原文和完整白話散文底稿；散文底稿是主要創作依據，古詩原文只供核對意義。"
        "請根據散文中的完整情境與情感，重新創作繁體中文現代詩。不可照抄古詩原句、沿用原句型，或只把原詩切短、換行、替換少數詞語。"
        "也不要逐句改寫散文；要先讀懂散文的意象、情境與情感發展，再以新的現代詩語重新組織。"
        "保留足以呈現原意的主要意象與情感脈絡，寫得精鍊但不可因求短而刪成只剩幾個景物。"
        "安排至少一組自然的句尾同韻或近韻，讓兩行以上押韻；押韻不可扭曲語意或硬湊用詞。"
        "使用有內涵、含蓄而具畫面感的現代詩語，適當分行與留白。只輸出詩正文，不加標題、註解或創作說明。"
    )
    poem_input = (
        f"【古詩原文（只供核對，不可照抄）】\n{req.poem}\n\n"
        f"【完整白話散文底稿（主要創作依據）】\n{prose_draft}"
    )
    modern_poem = await generate_text(poem_instruction, poem_input, temperature=0.85)
    return {"modernPoem": modern_poem}


@app.post("/api/translate-to-hakka")
async def translate_to_hakka(req: HakkaTranslationRequest) -> dict:
    if not req.modernPoem.strip():
        raise HTTPException(status_code=422, detail="請先輸入新譯詩詞。")
    try:
        lyrics = await translate_mandarin_to_hailu(req.modernPoem)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from None
    except RuntimeError as error:
        raise HTTPException(status_code=502, detail=str(error)) from None
    return {"hakkaLyrics": lyrics}


@app.post("/api/pinyin-to-phonetic")
def pinyin_to_phonetic(req: PhoneticTranslationRequest) -> dict:
    if not req.pinyin.strip():
        raise HTTPException(status_code=422, detail="請先輸入客語拼音內容。")
    if req.dialect != "海陸":
        raise HTTPException(status_code=422, detail="目前提供的域外對音表只對應海陸腔拼音；原有文字未變更。")
    if not external_phonetic_table.mapping:
        raise HTTPException(status_code=503, detail="域外對音表尚未載入；原有文字未變更。")
    converted = external_phonetic_table.convert(req.pinyin)
    return {
        "phoneticLyrics": converted["text"],
        "oov": converted["oov"],
        "table": external_phonetic_table.status,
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
