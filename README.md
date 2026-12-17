# 客韻新唱——海陸客語歌曲創作平台

以 FastAPI、SQLite 與原生 HTML/CSS/JavaScript 建立的海陸客語歌曲創作平台。前端不需編譯。

## 本地啟動

建議使用 Python 3.11 或 3.12。

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python init_sample_excel.py
uvicorn main:app --reload
```

瀏覽 `http://127.0.0.1:8000`。健康檢查：`http://127.0.0.1:8000/health`。

## 首頁：古詩詞新譯

首頁目前是一頁式「古詩詞新譯」工具，只提供古詩詞與華語新詩兩個可編輯文字區、字數統計、清空、範例載入及轉譯操作。轉譯使用 `POST /api/translate-poem`；編輯古詩詞不會自動覆蓋華語新詩，需手動按轉譯按鈕同步。

客語字音、域外對音、Suno 提示詞及創作集錦的既有後端、資料檔與程式仍保留於專案，但目前不顯示在首頁。

## Gemini API 設定

AI 轉換使用伺服器端 Gemini REST API，金鑰由 `GEMINI_API_KEY` 環境變數讀取。Render Blueprint 已宣告此環境變數為私密設定，請在 Render Environment 中填入金鑰；本機可在 `.env` 設定，`.env.example` 不含金鑰。`httpx` 已是現有依賴，不需新增套件。

首頁上方只有「古詩詞新譯」一個頁籤；其他後端 API 仍依下方清單保留。

域外對音表使用兩欄 TSV：「HL音節」與「域外轉譯」，來源檔已複製到 `data/域外對音表.txt`；表格拼法會原樣輸出，不改寫調值或轉譯規則。

## 舊版功能

原五階段工作室仍保留於 [`/legacy`](http://127.0.0.1:8000/legacy)，相關前端在 `static/app.js`，不會和新版功能導覽共用前端狀態。舊版包括 Excel Demo 查表、拼音對齊匯出、越語 Demo 對音、TTS 代理及舊作品集。此處的字音/對音仍是示範資料，不能當作正式標準。

## API 與儲存

- `GET /health`：健康檢查。
- `GET /api/hailu-dictionary/status`：回報新字表載入筆數及資料品質摘要。
- `POST /api/hailu/hanzi-to-pinyin`：依 `HL客語標音檔.txt` 做最長詞條查找，回傳拼音、雙字幕配對單位、未收錄字及對齊提示。
- `POST /api/translate-poem`、`POST /api/translate-to-hakka`：Gemini 古詩詞／華語新詩轉寫 API。
- `POST /api/pinyin-to-phonetic`：依 `data/域外對音表.txt` 將海陸客語拼音查表轉成域外對音；未收錄音節保留並回傳提示。
- `POST /api/tts`：使用 Gohakka Pro `/v3/pro/audio/speech`。客語朗讀提交客語漢字；華語欄位使用 `zh-TW` 模式；客語拼音不直接送出，因官方 schema 未列拼音輸入模式。
- `POST /api/works`、`GET /api/works`、`GET /api/works/{id}`：新增及瀏覽創作集錦。
- Suno 提示詞標籤及英文映射集中於 `static/tags_config.json`，組裝與防呆邏輯位於 `static/suno_prompt.js`。
- 舊版相關 API（包含 `/api/hanzi-to-pinyin`、`/api/pinyin-to-viet`）仍保留；舊版 TTS 的拼音按鈕會提示服務不支援文件未列出的拼音來源模式。

新版未發布草稿暫存在瀏覽器 `localStorage`；發布後作品寫入 `data/works.db`。新增的作品欄位為 `creator_name` 與 `suno_romanization`；舊 SQLite 資料庫會在啟動時以加欄位方式相容升級，不會刪除既有作品。

安裝依賴後，FastAPI 會載入專案根目錄的 `.env`。`GOHAKKA_TTS_API_KEY` 與 `GEMINI_API_KEY` 僅放在本機 `.env`（已列入 `.gitignore`）；`.env.example` 不含金鑰。Render Blueprint 將兩個金鑰宣告為需在 Render Environment 設定的私密值，部署前請確認已填入。

## 海陸客語字音表及舊版 Excel Demo 資料

字音服務讀取 `data/HL客語標音檔.txt`，格式為每列一筆漢字詞條、Tab 分隔、後接空白分隔的拼音音節。較長詞條先查；相同詞條以檔案中首次出現者為準；程式保留表中拼法，不自行改寫調值或音節。「幾下」按兩字合一音計數；含「番茄／蕃茄」的外來語不列入字音數量不一致提示。未收錄漢字不推測讀音，並在拼音欄保留原字。其他字數與音節數不一致時，雙字幕整詞配對以免錯置。

執行 `python init_sample_excel.py` 會在 `data/` 建立舊版使用的範例漢字/拼音和拼音/越語 Excel 對照表。它們僅供舊版流程展示，不代表正式海陸字音或 Suno 外譯規則。舊版 Excel 格式說明見 [`data/README_data.md`](data/README_data.md)。

## Render

專案保留 `render.yaml` Blueprint 設定。它提供 Python Web Service 的建置、啟動及 `/health` 檢查命令；是否已連接 Render、實際環境變數與持久化磁碟，需在 Render 專案設定中另外確認。SQLite 與音檔若放在非持久化檔案系統，重啟或重新部署後可能遺失。
