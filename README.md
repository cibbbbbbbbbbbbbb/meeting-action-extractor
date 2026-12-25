# 會議行動項萃取工具 Meeting Action Extractor

貼上會議逐字稿／筆記（中文、英文或中英混雜），自動萃取行動項（負責人、期限、待辦內容）與決議事項，產生可複製／下載的 Markdown 清單。零依賴單頁 web app，核心邏輯是純函式，可在瀏覽器與 Node 共用。

Paste meeting notes or a transcript (Chinese, English, or mixed) and automatically extract action items (owner, deadline, task) and decisions as a Markdown checklist you can copy or download. A zero-dependency single-page web app whose core logic is pure functions shared by the browser and Node.

---

## 中文說明

### 功能

- 從逐字稿／筆記逐行萃取行動項：負責人、期限、待辦內容。
- 萃取決議事項（「決議：…」「Decision: …」開頭的行）。
- 期限正規化為 `YYYY-MM-DD`；相對期限（明天、週五、tomorrow、Friday…）以可調整的基準日換算。
- 重複的行動項與決議自動去重（只保留第一筆）。
- 一般討論句與帶日期的標題（如「會議紀錄 2026-12-25」）不會被誤判成行動項。
- 產生 Markdown 勾選清單，可一鍵複製或下載 `.md` 檔；含範例資料、空狀態與錯誤提示。
- 所有處理都在瀏覽器內完成，貼上的文字不會送到任何伺服器（頁面與核心程式都沒有任何外部網路請求）。

支援的寫法（範例）：

| 類型 | 範例 |
| --- | --- |
| 中文負責 | `王小明負責整理訪談摘要，期限：2026-12-30` |
| 中文請託 | `請李小華在週五前完成登入頁測試` |
| 中文要在 | `陳大文要在 2027年1月5日前提交 API 文件` |
| 結構化欄位 | `行動項：負責人：Carol，待辦：更新部署文件，期限：2027/01/06` |
| 英文 will/to | `Bob will prepare the demo slides by Friday`、`TODO: Alice to send the email by Dec 30, 2026` |
| 英文欄位 | `Owner: Eve, Task: update changelog, Due: 2027-01-10` |
| @handle | `@dave fix the export bug by tomorrow` |
| 無負責人 | `12/30 前寄出報告`、`TODO: 更新文件 by Friday` |
| 決議 | `決議：下週先上線 MVP。`、`Decision: Ship the MVP first.` |

支援的期限格式：`YYYY-MM-DD`、`YYYY/MM/DD`、`YYYY年M月D日`、`M月D日`（年份取基準日）、`MM/DD`（月/日）、`Dec 30, 2026`／`December 30`、今天／明天／後天、today／tomorrow、週X／星期X（即將到來的該星期幾，含今天）、本週X（同一週）、下週X 與 `next Monday`（下一個日曆週，週一起算）、英文星期幾（即將到來的，含今天）。不存在的日期（如 `2026-13-40`、`2026-02-30`）會被忽略，期限顯示為「未定」。

### 為什麼做

會議開完最怕「誰要做什麼、什麼時候交」散落在逐字稿裡，整理成清單又花時間。這個工具用規則式解析（不是 AI 模型）把常見的中英寫法直接變成可追蹤的 Markdown 清單，貼到 Notion、GitHub issue 或聊天室就能用；因為零依賴、純前端，公司內部會議內容也不用上傳到任何服務。

### 技術

- `index.html`：單頁介面（原生 HTML/CSS/JS，無框架、無外部資源）。
- `src/actions.js`：純函式核心（ES module），匯出 `extractActions`、`findDeadline`、`toMarkdown`、`SAMPLE_TEXT`；瀏覽器與 Node 共用同一份邏輯。
- `test/actions.test.js`：Node 內建 test runner，17 項測試，零測試依賴。
- 需要 Node ≥ 18（僅跑測試時）；使用網頁只需要瀏覽器與一個靜態檔案伺服器。

### 快速開始

```bash
# 在專案目錄下啟動靜態伺服器（任選其一）
python3 -m http.server 8000
# 或
npm start
```

然後開啟 <http://localhost:8000>。注意：直接用 `file://` 開啟 `index.html` 時，部分瀏覽器會擋 ES module 載入，請用上面的方式以 http 開啟。

### 使用教學（步驟）

1. 開啟頁面，把會議逐字稿／筆記貼進文字框（一行一項效果最好）。
2. 需要時調整「相對期限的基準日」（預設今天）；「明天／週五」等會以此換算。
3. 按「萃取行動項」，下方會列出行動項表格、決議事項與 Markdown 清單。
4. 按「複製 Markdown」貼到你的工具，或「下載 .md 檔」存檔。
5. 不確定格式時，先按「載入範例資料」看一遍支援的寫法，再對照自己的筆記微調。

更詳細的教學（含疑難排解）見 [`docs/tutorial-zh-TW.md`](docs/tutorial-zh-TW.md)。

### 測試

```bash
node --test
# 或
npm test
```

17 項測試涵蓋：中英負責人寫法、結構化欄位、@handle、多種期限格式與相對日期換算、無效日期、決議萃取、無行動項不誤判、空輸入與非字串輸入、重複項去重、Markdown 輸出、範例資料完整萃取。

### 限制

- 規則式解析，不是 AI／NLP：只認得上表這類寫法，口語化、跨行或代名詞指涉（「他下週處理那個」）抓不到；一行一項、寫明負責人與期限效果最好。
- 中文負責人姓名以 2–4 個中文字為限；英文負責人需為首字母大寫的 1–2 個單字，或 `@handle`。
- 結構化欄位（負責人：…，待辦：…）以逗號／分號切分，待辦內容本身含逗號時會被截斷。
- 沒有負責人、也沒有「前／期限／by／due」等期限線索的一般句子不會被當成行動項（避免誤判）；需要時請加上 `TODO:` 或「待辦：」開頭。
- `MM/DD` 一律解讀為月/日；`M月D日` 與無年份的英文日期，年份取基準日年份，不會自動進位到明年。
- 相對星期定義：裸「週五／Friday」＝即將到來的週五（含今天）；「下週一／next Monday」＝下一個日曆週的週一（週一起算）；「本週三」＝本週的週三（可能是過去的日期）。
- 一行只萃取一個行動項；同一行寫兩件待辦只會抓到第一件的負責人與期限。

---

## English

### Features

- Extracts action items line by line from notes/transcripts: owner, deadline, task.
- Extracts decisions (lines starting with `決議：` or `Decision:`).
- Normalizes deadlines to `YYYY-MM-DD`; relative deadlines (明天, 週五, tomorrow, Friday…) are resolved against an adjustable reference date.
- Deduplicates repeated action items and decisions (first occurrence wins).
- Ordinary discussion sentences and dated headers (e.g. `會議紀錄 2026-12-25`) are not mistaken for action items.
- Produces a Markdown checklist you can copy or download as a `.md` file; includes sample data, an empty state, and error messages.
- Everything runs in your browser; pasted text is never sent to any server (the page and core code make no external network requests).

Supported phrasings (examples):

| Kind | Example |
| --- | --- |
| Chinese owner | `王小明負責整理訪談摘要，期限：2026-12-30` |
| Chinese request | `請李小華在週五前完成登入頁測試` |
| Chinese "by" | `陳大文要在 2027年1月5日前提交 API 文件` |
| Structured fields | `行動項：負責人：Carol，待辦：更新部署文件，期限：2027/01/06` |
| English will/to | `Bob will prepare the demo slides by Friday`, `TODO: Alice to send the email by Dec 30, 2026` |
| English fields | `Owner: Eve, Task: update changelog, Due: 2027-01-10` |
| @handle | `@dave fix the export bug by tomorrow` |
| No owner | `12/30 前寄出報告`, `TODO: 更新文件 by Friday` |
| Decisions | `決議：下週先上線 MVP。`, `Decision: Ship the MVP first.` |

Supported deadline formats: `YYYY-MM-DD`, `YYYY/MM/DD`, `YYYY年M月D日`, `M月D日` (year from the reference date), `MM/DD` (month/day), `Dec 30, 2026` / `December 30`, 今天/明天/後天, today/tomorrow, 週X/星期X (the upcoming such weekday, including today), 本週X (same calendar week), 下週X and `next Monday` (the next calendar week, weeks starting Monday), and bare English weekdays (upcoming, including today). Non-existent dates (e.g. `2026-13-40`, `2026-02-30`) are ignored and the deadline is shown as unset.

### Why

After a meeting, "who does what by when" is usually buried in the transcript, and turning it into a checklist by hand takes time. This tool uses rule-based parsing (not an AI model) to turn common Chinese/English phrasings directly into a trackable Markdown checklist for Notion, GitHub issues, or chat. Being zero-dependency and front-end only, internal meeting content never has to be uploaded anywhere.

### Tech

- `index.html`: single-page UI (vanilla HTML/CSS/JS, no framework, no external resources).
- `src/actions.js`: pure-function core (ES module) exporting `extractActions`, `findDeadline`, `toMarkdown`, and `SAMPLE_TEXT`; the same logic runs in the browser and Node.
- `test/actions.test.js`: Node's built-in test runner, 17 tests, zero test dependencies.
- Node ≥ 18 is only needed to run tests; using the page needs just a browser and a static file server.

### Quick start

```bash
# Serve the project folder (either command)
python3 -m http.server 8000
# or
npm start
```

Then open <http://localhost:8000>. Note: opening `index.html` via `file://` may block ES module loading in some browsers, so serve it over http as above.

### How to use

1. Open the page and paste your meeting notes/transcript (one item per line works best).
2. Adjust the reference date if needed (defaults to today); relative deadlines are resolved from it.
3. Click 「萃取行動項」 (Extract) to see the action table, decisions, and Markdown checklist.
4. Click 「複製 Markdown」 to copy, or 「下載 .md 檔」 to download.
5. Unsure about formats? Click 「載入範例資料」 (Load sample) first and mirror those phrasings.

A detailed tutorial (in Traditional Chinese, with troubleshooting) is in [`docs/tutorial-zh-TW.md`](docs/tutorial-zh-TW.md).

### Tests

```bash
node --test
# or
npm test
```

The 17 tests cover Chinese/English owner phrasings, structured fields, @handles, deadline formats and relative-date resolution, invalid dates, decision extraction, no-action-item inputs, empty/non-string input, deduplication, Markdown output, and full extraction of the sample text.

### Limitations

- Rule-based parsing, not AI/NLP: only the phrasings above are recognized. Colloquial, multi-line, or pronoun-based items ("he'll handle that next week") are missed. One item per line with an explicit owner and deadline works best.
- Chinese owner names are limited to 2–4 CJK characters; English owners must be 1–2 capitalized words or an `@handle`.
- Structured fields (`Owner: …, Task: …`) are split on commas/semicolons, so a task containing a comma is truncated.
- A plain sentence with no owner and no deadline cue （前/期限/by/due…) is not treated as an action item (to avoid false positives); prefix it with `TODO:` or `待辦：` if needed.
- `MM/DD` is always month/day; `M月D日` and year-less English dates take the reference year and never roll over to next year automatically.
- Relative weekday semantics: a bare 週五/Friday means the upcoming Friday (including today); 下週一/`next Monday` means Monday of the next calendar week (weeks start Monday); 本週三 means this week's Wednesday (which may be in the past).
- One action item per line: two tasks on one line yield only the first owner/deadline.

## License

MIT — see [LICENSE](LICENSE).
