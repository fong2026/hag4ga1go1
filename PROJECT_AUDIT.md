# 客韻新唱——現有專案診斷

檢查日期：2026-12-14
檢查範圍：目前工作目錄中的程式、設定與資料檔；指定的 GitHub repository 頁面。

## 檢查範圍與證據限制

指定的 [GitHub repository](https://github.com/fong2026/hag4ga1go1) 檢查時顯示為空 repository。本機 `.git` 目錄則顯示 `master` 分支、尚無任何 commit，所有專案檔均為未追蹤檔案，且沒有設定 remote。因此本報告的程式診斷是依據本機工作目錄中的實際檔案，而非 GitHub 上可取得的原始碼；目前無法證明這批檔案已推送至該 GitHub repository，也無法核實遠端部署狀態。

## 1. 現有技術架構

| 層次 | 實際檢查到的技術 |
|---|---|
| 後端 | Python、FastAPI（`main.py` 建立 `FastAPI` app）、Uvicorn ASGI server、Pydantic request model |
| 前端 | Jinja 未用於頁面模板渲染；FastAPI 直接讀取 `templates/index.html`。頁面用原生 HTML、CSS、JavaScript，無前端編譯工具或前端框架 |
| 查表資料 | `openpyxl` 讀取 Excel；`excel_loader.py` 實作漢字到拼音、拼音到越語對音及 OOV 標示 |
| 資料庫 | Python 標準函式庫 `sqlite3`，`works_db.py` 建立作品表 |
| 檔案儲存 | `static/uploads/` 儲存上傳音檔；`data/` 放 Excel 與執行時 SQLite 資料庫 |
| 瀏覽器狀態 | `static/app.js` 將創作流程狀態寫入 `localStorage`（key 為 `hakkaStudio.v1`） |

目前 README 標示建議 Python 3.11/3.12；Render 設定指定 Python 3.12.8。

## 2. 現有目錄結構

```text
.
├── .env.example                 # Gohakka TTS 環境變數範例
├── .gitignore                   # 忽略 .env、SQLite、上傳檔等
├── README.md                    # 啟動、功能、部署及限制說明
├── PROJECT_AUDIT.md             # 本診斷文件
├── main.py                      # FastAPI app、頁面路由與 API
├── works_db.py                  # SQLite schema、CRUD 與示範作品
├── excel_loader.py              # Excel 載入、轉換與未收錄標記
├── init_sample_excel.py         # 產生範例 Excel 對照表
├── style_dictionary.py          # 英文曲風詞彙轉中文
├── tts_service.py               # 外部 TTS HTTP 代理與 Demo 降級
├── requirements.txt             # Python 相依套件
├── render.yaml                  # Render Blueprint 設定
├── data/
│   ├── README_data.md           # Excel 格式及轉換說明
│   ├── hakka_hanzi_to_pinyin.xlsx
│   └── hakka_pinyin_to_viet.xlsx
├── templates/
│   └── index.html               # 共用頁面殼與導覽
└── static/
    ├── app.js                   # 五階段工作室、API 呼叫、作品集 UI
    ├── style.css
    ├── demo.wav                 # 示範音訊
    └── uploads/
        └── .gitkeep
```

本機另有 `__pycache__/` 執行快取與 `.git/`。`data/works.db` 不在目前列出的檔案中；程式於啟動時建立，且 `.gitignore` 忽略該檔案。沒有 `package.json`、`requirements-dev.txt`、`.github/workflows/` 或其他已檢查到的 CI 設定。

## 3. 依賴設定

`requirements.txt` 實際列出：

- `fastapi>=0.110,<1`
- `uvicorn[standard]>=0.27,<1`
- `python-multipart>=0.0.9`
- `pandas>=2.1`
- `openpyxl>=3.1`
- `httpx>=0.27`

前端沒有 Node/npm 依賴。`pandas` 在本次所見程式片段中未見直接使用；如後續整理依賴，應先以程式實際引用情形確認，這份診斷不移除套件。

## 4. 現有首頁及主要功能

首頁 `/` 和 `/works`、`/works/{work_id}` 都回傳同一份 `templates/index.html`，由 `static/app.js` 根據網址呈現內容。首頁是五階段「客韻工作室」：

1. **華語轉客語**：貼入華語歌詞、手動貼入或編輯客語漢字；內有《靜夜思》及桐花示範。程式明示示範非完整翻譯，沒有華語轉海陸客語翻譯引擎。
2. **歌詞轉拼音**：呼叫本地 Excel 查表，漢字和拼音兩欄可人工修訂；顯示未收錄內容；提供朗讀按鈕。
3. **對齊與匯出**：漢字、拼音及選填華語對照，可預覽注音樣式或三層排列，匯出 TXT、LRC、SRT 或列印。
4. **Suno 標音**：將拼音透過本地 Excel 對照成越語標音，另有英語拼讀提示的前端規則；可編輯歌詞段落、複製或下載。
5. **曲風與發布**：以中文曲風關鍵詞按鈕及前端規則產生英文 Suno Style Prompt；可編輯並發布作品及音檔。

`/works` 為依點閱數排序的歷史作品集，`/works/{id}` 顯示單一作品詳情；讀取詳情會增加點閱數。作品建立時會有創作者欄位需求，但現有表單及資料表均沒有創作者名稱欄位。

## 5. 現有 API 串接

`main.py` 定義下列 API：

| 路徑 | 實際行為 |
|---|---|
| `GET /health` | 回報狀態、腔調字串與 Excel 載入狀態 |
| `GET /api/lookup/status` | 回報查表狀態 |
| `POST /api/hanzi-to-pinyin` | 以本地 `ExcelLookup` 對照，不是外部 API |
| `POST /api/pinyin-to-viet` | 以本地 Excel 對照，不是外部 API |
| `POST /api/translate-style-zh` | 呼叫內建詞典，不是外部翻譯 API |
| `POST /api/tts` | 透過 `httpx` 代理設定的 Gohakka TTS URL；未設定或錯誤時回傳 Demo JSON |
| `GET /api/works`、`GET /api/works/{id}`、`POST /api/works` | SQLite 作品清單、詳情及新增作品 |

TTS 外部呼叫程式已存在，但是否可用取決於未提供的端點與金鑰；程式在未設定時會回 Demo 狀態。README 說明瀏覽器 `speechSynthesis` 可作為示範朗讀，但這不等同客語語音服務。沒有看到 AI 歌詞生成、Suno 歌曲生成或華語翻譯 API。`/api/pinyin-to-viet` 是越語對音查表，不可直接視為未來 Suno 域外拼音的正式轉換規則。

## 6. 資料庫及資料儲存

- `works_db.py` 使用 SQLite 單一 `works` 資料表，欄位包括 `id`、`title`、`icon`、`audio_url`、`hanzi`、`pinyin`、`style_prompt`、`lyric_prompt`、`style_zh`、`view_count`、`created_at`。
- 首次啟動資料表為空時，會自動插入三筆程式內建示範作品。
- 創作中的未發布內容存在個別使用者瀏覽器 `localStorage`；不會自動存進後端資料庫。
- 音檔寫入本機 `static/uploads`，資料庫只記錄路徑/URL。上傳程式限制副檔名，但目前程式中未見檔案大小限制或持久化物件儲存。
- 拼音與越語對音字典放在 Excel；缺檔或欄位不符時 `excel_loader.py` 會改用內建 demo 對照。
- 創作者名稱、使用者/登入、作品編輯刪除、作品版本或有正式來源的字音詞典管理，均未見於現有 schema/API。

## 7. GitHub Actions 與自動部署

本機目錄沒有 `.github/workflows/`；GitHub 頁面檢查時顯示 repository 為空，且本機 `.git` 無 commit、無 remote。因此目前沒有可核實的 GitHub Actions 工作流程，也無法從遠端檢查 branch protection、部署 hook 或實際自動部署狀態。`render.yaml` 的存在代表專案提供 Render Blueprint 描述，不足以證明已連接 GitHub 或部署成功。

## 8. Render 部署評估

`render.yaml` 設定一個 Python Web Service：安裝 `requirements.txt` 並執行 `python init_sample_excel.py`；以 Uvicorn 在 `0.0.0.0:$PORT` 啟動；健康檢查 `/health`；設定 Python 3.12.8 與 TTS 環境變數。

從設定可判斷專案**具備可供 Render Blueprint 使用的設定**，但無法確認目前存在 Render service、是否成功部署或 production 環境值。需注意：

- SQLite 位於專案 `data/works.db`，上傳音檔位於 `static/uploads/`。若執行環境的磁碟不是持久化磁碟，重啟/重新部署可能遺失資料；檔案系統持久性需按實際 Render service 設定核實。
- `buildCommand` 會產生範例 Excel；範例對照不可當正式客語標音依據。
- 若未來作品需持續保存，應規劃受支援的持久化資料庫及音檔儲存，或經驗證的持久化磁碟設定。這是架構建議，不代表已改部署設定。
- `.env.example` 只是範本，不是正式環境設定；本階段未讀取或修改雲端環境值。

## 9. 可保留的程式

以下可作為同一 FastAPI/原生前端架構下的起點，經需求調整後保留：

- `main.py` 的 FastAPI app、健康檢查、基本 request validation 與靜態檔案掛載概念。
- `excel_loader.py` 的表格載入、最長匹配/OOV 回報機制；須改成正式且經確認的字音資料及規則後才能供正式轉譯使用。
- `works_db.py` 的 SQLite 初期 CRUD 概念；資料欄位需擴充，持久化需求也須另評估。
- `tts_service.py` 的外部服務代理邊界與 Demo 降級行為；需依實際供應商規格、錯誤處理及個資/金鑰管理調整。
- `style_dictionary.py` 的詞典查找雛形，以及前端各欄位手動編輯、階段間傳遞、localStorage 暫存、複製/下載等互動。
- `templates/index.html`、`static/style.css` 的頁面殼與視覺樣式，可依新四大功能重新整理。

以上是可沿用的元件或模式，不代表其目前 demo 語料、規則或流程已符合新平台的正式需求。

## 10. 必須修改的程式

1. **首頁資訊架構**：`static/app.js` 的五階段工作流與導覽應重組為歌詞生成、客語字音轉譯、歌曲生成、創作集錦四個清楚區塊；不是更換 FastAPI 或前端技術。
2. **華語新詩/歌詞流程**：現有 Stage 1 是手動輸入或示範，沒有從古詩詞生成華語新詩或主題提示生成歌詞的明確編輯流程。建立無 AI API 的提示/手動創作介面。
3. **字音資料可信度**：`init_sample_excel.py` 產生的映射是 demo；`excel_loader.py` 的逐字/最長匹配方式需依正式客語標音字音表確認。不得把 demo 規則當標準，也不得自行推導拼音規則。
4. **Suno 標音**：目前的越語表與簡單英語規則不是已確認的 Suno 域外拼音標準。保留資料轉換界面，但須在取得規則/對照表後實作並標示未收錄內容。
5. **作者及作品欄位**：現有作品資料表缺 `creator_name`，UI 也缺創作者欄位；應依新需求增加作者名稱、歌曲名稱、客語歌詞、客語拼音與 Suno 提示詞。
6. **作品集範圍**：現有發布、音檔上傳、點閱排序與作品詳情比「暫不開發完整作品管理」的 MVP 範圍更廣。新流程應定義為簡單創作集錦所需的最小檢視/保存功能；既有程式先保留，依後續確認決定是否隱藏或停止使用，不在本診斷刪除。
7. **Render 資料持久化**：如預期線上保留作品，需補足持久化儲存方案，並將程式設定與實際 service 狀態分開驗證。

## 11. 建議新增的程式模組

維持現有 FastAPI + 原生 HTML/CSS/JavaScript，不引入新框架。可逐步將目前集中於 `main.py` 與 `static/app.js` 的功能分責：

```text
main.py                     # app 建立與共用掛載
routes/
  lyrics.py                 # 手動華語歌詞/新詩工作流程端點（無 AI）
  pronunciation.py          # 漢字、拼音編輯與本地查表端點
  suno.py                   # Suno 外譯拼音/曲風提示詞工具端點
  works.py                  # 簡單集錦新增與讀取
services/
  pronunciation_lookup.py   # 依核定資料表的字音查找
  suno_prompt.py            # 中文曲風關鍵詞到英文提示詞規則
repositories/
  works_repository.py       # 作品資料存取
data/                       # 經核定的對照資料、欄位文件及版本資訊
templates/、static/         # 四區塊頁面與前端模組
```

這是建議拆分方式，現有檔案尚未採用此目錄。拆分時可用相容呼叫逐步遷移，不須更換技術框架。

## 12. 建議資料庫架構

MVP 可沿用 SQLite 及現有作品 CRUD 概念，先明確定義作品欄位：

| 欄位 | 用途 |
|---|---|
| `id` | 作品識別碼 |
| `creator_name` | 創作者名稱（現況缺少） |
| `song_title` | 歌曲名稱 |
| `hakka_lyrics` | 客語漢字歌詞 |
| `hakka_pinyin` | 客語拼音 |
| `suno_prompt` | Suno 提示詞（可保存曲風提示或另拆欄位） |
| `created_at` | 建立時間 |

必要時加 `mandarin_lyrics`、`style_keywords_zh`、`suno_romanization` 和資料字典版本欄位；只有產品需要保留這些內容時再納入。`audio_url`、點閱數、帳號/權限、編輯歷程及完整作品管理不屬於目前明列的 MVP 必要欄位。字音表可先用現有 Excel 管理，但需記錄資料來源、版本、腔調、欄位定義及人工校核狀態；待確定編輯/查詢需求後再決定是否移入獨立資料表。線上持久化方案需在部署需求確認後選定，這份建議不表示已更換資料庫或設定。

## 13. 四大功能區塊重構建議

### A. 歌詞生成

- 提供「古詩詞轉華語新詩」與「主題提示寫華語歌詞」兩種入口；在不接 AI API 的前提下，採輸入、提示範本、手動編修與複製/暫存。
- 可將現有 Stage 1 華語輸入框、編輯框、範例載入及 localStorage 狀態保留並重新命名；需明確標示產文由創作者編修完成，不呈現為 AI 生成。
- 目前無檢查到古詩改寫或主題歌詞生成 API/演算法。

### B. 客語字音轉譯

- 流程應支援華語詩詞/歌詞輸入、客語漢字欄位、依核定海陸腔字音表自動標注拼音，以及漢字與拼音逐行人工修改。
- 可沿用 `ExcelLookup` 的資料載入/OOV 概念、目前的雙欄編輯 UI 及 `tts_service.py` 作為未來語音服務的整合邊界。
- 現有資料是程式產生的 demo 範例，不是可據以認定的海陸腔標音字音表。正式轉譯規則和異讀處理須依使用者提供或核定的資料，不能自行假設。
- 語音朗讀先預留服務介面與 UI 狀態；目前 `/api/tts` 可代理外部端點但沒有可確認可用的正式設定。瀏覽器繁中語音屬示範，不宣稱是客語朗讀。

### C. 歌曲生成

- 將功能定義為歌曲生成前的 Suno 素材準備：以核定的客語外譯表轉換拼音、中文曲風關鍵詞選擇、以本地對照規則產生可手動修改的英文 Suno 提示詞。
- `style_dictionary.py` 現有用途是英文到中文的詞彙查找；`static/app.js` 內才有中文曲風到英文關鍵詞的簡單條件規則。兩者可參考，但須按新詞彙清單整理方向與測試案例。
- 現有「拼音轉越語標音」及英語拼讀提示不代表正式 Suno 外譯拼音；等正式對照表與規則確認後再轉換。
- 不實作 Suno 生成 API，也不把提示詞產生描述成已連接 Suno。

### D. 創作集錦

- 以創作者名稱、歌曲名稱、客語歌詞、客語拼音、Suno 提示詞為主要欄位，提供輕量新增及檢視即可。
- `works_db.py` 的 SQLite 存取可作原型；需補作者欄位並重新命名/整理歌詞與提示詞欄位。前端發布表單可保留部分欄位互動，但現有音檔、點閱、示範音訊及完整詳情功能不是必需條件。
- 暫不增加登入、編輯/刪除工作流、完整作品管理或音樂生成串接；避免在需求未定時把 demo 作品當真實使用者作品。

## 14. 海陸客語字音與語音功能適配評估

現有系統在**技術接點**上適合漸進擴充：FastAPI 可提供本機查表及未來 TTS 代理，瀏覽器具備可編輯雙欄 UI，Excel 可作為早期詞典資料來源。但目前**語料與規則尚未足以支援正式功能**：程式內建 Excel 是 demo、未見正式字音來源/授權/版本資訊，也未見足以處理異讀、詞語上下文、人工覆核的規格。Suno 外譯表亦為 demo 越語對音。故架構方向可保留，正式客語字音品質需以核定資料與明確校核流程補齊；TTS 則需確認服務規格及正式設定後才可判為可用。

## 15. 建議分階段開發順序

1. **需求與資料規格確認**：確立四區塊的輸入/輸出欄位、作品保存範圍，取得海陸客語字音表及 Suno 外譯表的來源、欄位定義與校核方式；不自行補寫語言規則。
2. **資訊架構與資料模型**：在原 FastAPI/原生前端架構內，把五階段 UI 整理成四區塊，設計作品欄位及舊流程保留/停用策略。
3. **A 歌詞編輯 MVP**：實作古詩與主題兩種手動創作入口、暫存與複製，不接 AI API。
4. **B 字音資料與人工修訂**：建立經核定資料載入、拼音標注、OOV 提示、漢字及拼音編輯；新增 TTS 介面預留，但未設定正式服務前清楚顯示未啟用。
5. **C Suno 素材工具**：依核定外譯表轉換；整理中文曲風選擇與英文提示詞本地規則；不串接 Suno API。
6. **D 輕量創作集錦**：補入創作者名稱及新欄位，先採必要的新增與瀏覽流程；確認線上保存需求後再決定 SQLite 持久化或外部儲存。
7. **部署核對與發布準備**：確認 GitHub repository 實際內容、Render service 與持久化設定，再進行部署設定調整。這些須在後續階段明確授權並完成驗證，本次未執行。

## 總結

本機現有專案已具備可沿用的 FastAPI 後端、原生前端、Excel 查表、人工編輯、TTS 代理雛形與 SQLite 作品展示，但目前產品流程是五階段創作工作室，和「客韻新唱」四大功能定位不完全相同。歌詞生成、客語字音及 Suno 外譯皆有 demo/手動性質，不能視為已完成正式生成或語言轉換。建議維持原技術框架，以四區塊重新整理 UI/API 與作品欄位，並以核定的海陸字音資料作為客語轉譯功能的前置條件。

本診斷階段未修改既有程式、未刪除檔案、未改正式環境設定，也未提交或推送 GitHub；只新增本文件。
