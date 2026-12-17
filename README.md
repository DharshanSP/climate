# Weather Data Collection & Gemini AI Summary (n8n Workflow)

This folder contains the import-ready n8n workflow JSON and documentation for automating weather collection every 30 minutes using OpenWeatherMap, Google Gemini, and Google Sheets.

## Files

- `weather-automation-workflow.json` — Exported/importable n8n workflow JSON.
- `PROMPT_HISTORY.md` — Log of the AI prompts, architecture decisions, and debugging checks for submission.
- `index.html`, `styles.css`, `app.js` — ClimatePulse web dashboard UI to visualize stored Google Sheets weather records, trends, and Gemini AI summaries.

## Workflow Architecture

1. **Schedule Trigger (Every 30 Mins)** (`n8n-nodes-base.scheduleTrigger`) — Runs the workflow automatically every 30 minutes.
2. **When clicking 'Test workflow'** (`n8n-nodes-base.manualTrigger`) — Allows one-click manual execution while testing.
3. **Fetch Weather (OpenWeatherMap)** (`n8n-nodes-base.openWeatherMap`) — Fetches current weather for `Bengaluru,IN` in `metric` (°C, m/s) units.
4. **Extract Weather Fields** (`n8n-nodes-base.set`) — Extracts `timestamp`, `city_name`, `temperature_c`, `humidity_pct`, `weather_condition`, and `wind_speed_ms`.
5. **Generate Weather Summary (Gemini)** (`@n8n/n8n-nodes-langchain.chainLlm`) + **Google Gemini Chat Model** (`@n8n/n8n-nodes-langchain.lmChatGoogleGemini`, `models/gemini-2.5-flash`) — Generates a concise 1–2 sentence weather summary with practical advice.
6. **Format Sheet Record** (`n8n-nodes-base.set`) — Combines the extracted weather fields and the AI summary into clean sheet columns.
7. **Append to Google Sheets** (`n8n-nodes-base.googleSheets`) — Appends each record to `Sheet1` using automatic column mapping.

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
   - If your API key uses a different Gemini model availability, select `models/gemini-2.5-flash` or `models/gemini-2.0-flash` from the **Model** dropdown.
3. **Append to Google Sheets**:
   - Create a **Google Sheets OAuth2 API** credential in Google Cloud Console (enable Google Sheets API & Google Drive API, add `http://localhost:5678/rest/oauth2-credential/callback` as an Authorized Redirect URI).
   - Paste your **Spreadsheet ID** into the **Document** field (replace `REPLACE_WITH_GOOGLE_SPREADSHEET_ID`).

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
