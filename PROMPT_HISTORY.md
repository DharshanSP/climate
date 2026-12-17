# Prompt History & Debugging Log

This document records the AI prompts, design iterations, and verification/debugging notes for the **n8n Weather Automation & Gemini Summary** task.

---

## 1. AI System / Workflow Prompt (Used inside n8n `Generate Weather Summary (Gemini)` Node)

**Prompt Template (`@n8n/n8n-nodes-langchain.chainLlm`):**

```text
You are a concise weather assistant. Write a short, clear 1-2 sentence weather summary based strictly on the following live weather metrics:

- City: {{ $json.city_name }}
- Temperature: {{ $json.temperature_c }} °C
- Humidity: {{ $json.humidity_pct }}%
- Condition: {{ $json.weather_condition }}
- Wind Speed: {{ $json.wind_speed_ms }} m/s

Include brief practical advice (such as carrying an umbrella, staying hydrated, or wearing a light layer) if relevant. Output plain text only and do not invent numbers.
```

**Why this prompt was structured this way:**
- Grounds the Gemini response strictly in the extracted numeric/string fields so the model does not hallucinate forecasts or extra metrics.
- Enforces plain-text, 1–2 sentence output so each row in Google Sheets stays readable and uniform.
- Uses `temperature: 0.4` on `Google Gemini Chat Model` (`models/gemini-2.5-flash`) for consistent, factual summaries.

---

## 2. Build & Design Decisions / Debugging Notes

1. **Metric units in OpenWeatherMap (`format: "metric"`):**
   - *Potential pitfall:* OpenWeatherMap defaults to Kelvin (`standard`) unless metric units are explicitly set. In `n8n-nodes-base.openWeatherMap` (`typeVersion: 1`), the parameter name is `format: "metric"` (not `options.units`), returning Celsius and m/s.
2. **Preserving weather fields after the LLM node:**
   - *Issue solved:* `@n8n/n8n-nodes-langchain.chainLlm` outputs only the generated text (`text` / `output` / `response.text`), dropping the upstream OpenWeatherMap fields.
   - *Solution:* Added `Extract Weather Fields` before the LLM node and `Format Sheet Record` after the LLM node, referencing `$('Extract Weather Fields').item.json.*` alongside `($json.text ?? $json.output ?? $json.response?.text ?? '').trim()`.
3. **Google Sheets column mapping:**
   - *Solution:* Formatted exact human-readable keys (`Timestamp`, `City`, `Temperature (°C)`, `Humidity (%)`, `Weather Condition`, `Wind Speed (m/s)`, `AI Summary`) in `Format Sheet Record` and used `autoMapInputData` in `Append to Google Sheets` (`typeVersion: 4.5`).
4. **Dual Triggers (Schedule + Manual):**
   - Connected both `Schedule Trigger (Every 30 Mins)` (`minutesInterval: 30`) and `When clicking 'Test workflow'` (`manualTrigger`) to `Fetch Weather (OpenWeatherMap)` so the workflow can be tested immediately in the UI and also run unattended every 30 minutes when activated.

---

## 3. Live Execution Notes (Fill in after running in n8n)

- **Test Run Timestamp:** *(Add timestamp after first manual test)*
- **Credential / API Troubleshooting Observed:** *(Note any OAuth redirect URI, API key activation delay, or Gemini model selection adjustments made in n8n)*
- **Google Sheet Link:** *(Paste your Google Sheet URL here)*
