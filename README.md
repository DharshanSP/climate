# Weather Data Collection & Gemini AI Summary (n8n Workflow)

This folder contains the import-ready n8n workflow JSON and documentation for automating weather collection every 30 minutes using OpenWeatherMap, Google Gemini, and Google Sheets.

## Files

- `weather-automation-workflow.json` — Exported/importable n8n workflow JSON.
- `PROMPT_HISTORY.md` — Log of the AI prompts, architecture decisions, and debugging checks for submission.
- `index.html`, `styles.css`, `app.js` — ClimatePulse web dashboard UI to visualize stored Google Sheets weather records, trends, and Gemini AI summaries.

## System & Workflow Architecture

```mermaid
flowchart LR
    UI["ClimatePulse Web UI (index.html)"]
    WH["Connect Sheet Webhook (POST /webhook/climate-sync)"]
    SCH["Schedule Trigger (Every 30 Mins)"]
    MAN["Manual Trigger (Test workflow)"]
    RES["Resolve Sheet & City (Code Node + Static Data)"]
    OWM["Fetch Weather (OpenWeatherMap API - Metric)"]
    EXT["Extract Weather Fields (Set Node)"]
    LLM["Generate Weather Summary (Basic LLM Chain)"]
    GEM["Google Gemini Chat Model (models/gemini-3.5-flash-lite)"]
    FMT["Format Sheet Record (Set Node)"]
    GS["Append to Google Sheets (Sheet1)"]
    SHEET[("Google Sheets (Sheet1)")]

    UI -->|"1. Connect Sheet (runs immediately)"| WH
    WH --> RES
    SCH -->|"2. Auto-run every 30 mins"| RES
    MAN --> RES
    RES --> OWM
    OWM --> EXT
    EXT --> LLM
    GEM -.->|"ai_languageModel"| LLM
    LLM --> FMT
    FMT --> GS
    GS -->|"Append row"| SHEET
    SHEET -->|"CSV sync (gviz/tq)"| UI
```

### Architecture Breakdown

1. **Triggers (3 Entry Points):**
   - **Connect Sheet Webhook** (`n8n-nodes-base.webhook`): Receives `{ spreadsheetId, sheetUrl, city }` from the ClimatePulse UI when you connect a sheet, running the pipeline immediately.
   - **Schedule Trigger (Every 30 Mins)** (`n8n-nodes-base.scheduleTrigger`): Automatically executes the pipeline every 30 minutes when the workflow is active.
   - **When clicking 'Test workflow'** (`n8n-nodes-base.manualTrigger`): Allows one-click testing in the n8n editor.
2. **State & Routing — Resolve Sheet & City** (`n8n-nodes-base.code`):
   - Extracts the Spreadsheet ID from the incoming URL/ID, persists it in `$getWorkflowStaticData('global')` for future 30-minute scheduled runs, and passes `{ spreadsheetId, city }` downstream.
3. **Weather Collection — Fetch Weather (OpenWeatherMap)** (`n8n-nodes-base.openWeatherMap`):
   - Queries OpenWeatherMap Current Weather API in `metric` units (°C, m/s) for the configured city (`Bengaluru,IN` by default).
4. **Normalization — Extract Weather Fields** (`n8n-nodes-base.set`):
   - Extracts `timestamp`, `city_name`, `temperature_c`, `humidity_pct`, `weather_condition`, and `wind_speed_ms`.
5. **AI Summarization — Generate Weather Summary + Google Gemini Chat Model** (`@n8n/n8n-nodes-langchain.chainLlm` + `lmChatGoogleGemini`):
   - Uses `models/gemini-3.5-flash-lite` (`temperature: 0.4`) to generate a grounded 1–2 sentence summary with practical advice.
6. **Storage — Format Sheet Record & Append to Google Sheets** (`n8n-nodes-base.set` → `n8n-nodes-base.googleSheets`):
   - Maps all 7 fields (`Timestamp`, `City`, `Temperature (°C)`, `Humidity (%)`, `Weather Condition`, `Wind Speed (m/s)`, `AI Summary`) to `Sheet1` using automatic column mapping.
7. **Visualization — ClimatePulse Dashboard** (`index.html`, `styles.css`, `app.js`):
   - Triggers the initial webhook run on connect, displays KPI cards, the latest Gemini AI summary, an SVG Temperature & Humidity trend chart, a searchable records table, and auto-refreshes from the public Google Sheet CSV feed.

---

## Step-by-Step Local Setup & Execution

### 1. Start n8n Locally

Choose either **npx** or **Docker**:

**Option A — Using npx (Node.js):**
```powershell
npx n8n
```

**Option B — Using Docker:**
```powershell
docker run -it --rm --name n8n -p 5678:5678 -v n8n_data:/home/node/.n8n docker.n8n.io/n8nio/n8n
```

Then open [http://localhost:5678](http://localhost:5678) in your browser and complete initial local account setup.

### 2. Create the Google Sheet

1. Create a new Google Sheet in Google Drive (keep the tab named `Sheet1`).
2. Add the following exact headers in Row 1 (`A1:G1`):

   | Timestamp | City | Temperature (°C) | Humidity (%) | Weather Condition | Wind Speed (m/s) | AI Summary |
   |---|---|---|---|---|---|---|

3. Copy the **Spreadsheet ID** from the sheet URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
4. Set sharing to **Anyone with the link → Viewer** if your assignment submission requires a publicly viewable Google Sheet link.

### 3. Import the Workflow

1. In n8n, create a new workflow (or open the menu `⋮` → **Import from File...**).
2. Select `weather-automation-workflow.json`.

### 4. Connect Credentials in n8n

Configure credentials on these three nodes:

1. **Fetch Weather (OpenWeatherMap)**:
   - Create an **OpenWeatherMap API** credential with your API key from [openweathermap.org/api](https://openweathermap.org/api).
2. **Google Gemini Chat Model**:
   - Create a **Google Gemini (PaLM) Api** credential using your API key from [aistudio.google.com](https://aistudio.google.com/).
   - Select `models/gemini-3.5-flash-lite` (or an active Gemini Flash model available to your key) from the **Model** dropdown.
3. **Append to Google Sheets**:
   - Create a **Google Sheets OAuth2 API** credential in Google Cloud Console (enable Google Sheets API & Google Drive API, add `http://localhost:5678/rest/oauth2-credential/callback` as an Authorized Redirect URI, and add your email under **Test users**).
   - The **Document** field dynamically uses `{{ $('Resolve Sheet & City').item.json.spreadsheetId }}` (falling back to the default Spreadsheet ID in **Resolve Sheet & City**).

### 5. Test, Activate, and Export Final Deliverable

1. Click **Test workflow** in n8n and verify all nodes turn green and a new row appears in your Google Sheet.
2. Toggle the workflow **Active** (top-right switch) so the 30-minute schedule runs automatically.
3. Let it execute at least once on schedule (or run a couple tests) to collect multiple rows in Google Sheets.
4. Capture your deliverables:
   - **Exported n8n workflow JSON**: In n8n, click `⋮` → **Download** after linking your real Spreadsheet ID / nodes (n8n strips secret values on export).
   - **Google Sheet link**: Copy the shareable URL of your populated sheet.
   - **Screenshots / Loom video**: Capture the workflow canvas, a successful execution view showing node outputs, and the populated Google Sheet rows.
   - **Prompt history**: Update `PROMPT_HISTORY.md` with any extra debugging steps you encountered during live credential setup.

---

## ClimatePulse Web Dashboard UI

Open `index.html` using a local static server (or enable **GitHub Pages** on `main` in your repository settings):

```powershell
npx --yes serve .
```

1. On first load, the dashboard displays sample Bengaluru weather records, KPI summary cards, a Temperature/Humidity trend chart, and the Gemini AI summary card.
2. Make sure the latest `weather-automation-workflow.json` is imported and toggled **Active** in n8n (`http://localhost:5678`) with your OpenWeatherMap, Gemini, and Google Sheets credentials connected.
3. Paste your **Google Sheet URL** (shared as *Anyone with the link → Viewer*, tab `Sheet1`) into ClimatePulse and click **Connect & Run Automation**:
   - **First:** ClimatePulse calls the n8n Webhook (`POST http://localhost:5678/webhook/climate-sync`) to fetch weather, generate the Gemini summary, and append the first row immediately, then refreshes the dashboard.
   - **Every 30 minutes after:** n8n's **Schedule Trigger (Every 30 Mins)** automatically runs and appends to the same connected Spreadsheet ID saved in workflow static data.


demo:
<img width="1751" height="186" alt="Screenshot 2026-12-17 143755" src="https://github.com/user-attachments/assets/20ddc994-44d3-4ade-85c1-b45530dd3438" />

<img width="1073" height="473" alt="Screenshot 2026-12-17 143654" src="https://github.com/user-attachments/assets/36b6f51b-50f8-4901-9820-53d1e720bc62" />

<img width="943" height="455" alt="Screenshot 2026-12-17 143641" src="https://github.com/user-attachments/assets/0eaa6bdf-d93e-4cb3-ab14-1acf04460ed9" />

<img width="1165" height="936" alt="Screenshot 2026-12-17 143633" src="https://github.com/user-attachments/assets/b123fb32-f98c-4232-81dd-0f5edcd82c79" />


