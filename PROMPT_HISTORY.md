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

## 3. Live Execution & Debugging Steps

- **OpenWeatherMap `401 Invalid API key`:** Newly generated OpenWeatherMap keys returned `401` initially until activation completed (~10–20 minutes later, verified live at `27.29 °C` for `Bengaluru,IN`).
- **Google OAuth `403 access_denied`:** Resolved by adding `s.p.darshan0417@gmail.com` under **Test users** in Google Cloud Console (**OAuth consent screen / Audience**).
- **Gemini `404 Not Found` (`models/gemini-2.5-flash-lite`):** Google Generative AI API rejected `gemini-2.5-flash-lite` as unavailable for new users and instructed upgrading to `models/gemini-3.5-flash-lite`. Updated the **Google Gemini Chat Model** node to `models/gemini-3.5-flash-lite`.
- **Google Sheet Link:** `https://docs.google.com/spreadsheets/d/18rTkrgx6uMKUYtjqSSPJ291tv7vA3zR4WeHsqZo_QH0/edit?usp=sharing`
