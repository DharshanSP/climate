const STORAGE_KEY = "climatepulse_sheet_source";
const WEBHOOK_STORAGE_KEY = "climatepulse_webhook_url";
const CITY_STORAGE_KEY = "climatepulse_city";
const NEXT_RUN_STORAGE_KEY = "climatepulse_next_run_ms";
const THIRTY_MIN_MS = 30 * 60 * 1000;

const SAMPLE_RECORDS = [
  {
    timestamp: "2026-12-17T07:00:00.000Z",
    city: "Bengaluru",
    temp: 24.6,
    humidity: 58,
    condition: "Clouds - scattered clouds",
    wind: 3.4,
    summary:
      "Bengaluru is experiencing mild weather at 24.6 °C with scattered clouds and a light 3.4 m/s breeze. Comfortable conditions overall, though keeping a light layer handy for shaded areas is ideal."
  },
  {
    timestamp: "2026-12-17T06:30:00.000Z",
    city: "Bengaluru",
    temp: 23.8,
    humidity: 62,
    condition: "Clouds - few clouds",
    wind: 3.1,
    summary:
      "Pleasant morning conditions in Bengaluru at 23.8 °C with 62% humidity and gentle winds. Great weather for commuting or outdoor errands."
  },
  {
    timestamp: "2026-12-17T06:00:00.000Z",
    city: "Bengaluru",
    temp: 22.9,
    humidity: 66,
    condition: "Mist - light mist",
    wind: 2.6,
    summary:
      "Cool and slightly misty in Bengaluru at 22.9 °C with 66% humidity. Allow a little extra visibility caution on early roads."
  },
  {
    timestamp: "2026-12-17T05:30:00.000Z",
    city: "Bengaluru",
    temp: 21.8,
    humidity: 70,
    condition: "Clear - clear sky",
    wind: 2.2,
    summary:
      "Clear skies and crisp 21.8 °C air in Bengaluru with 70% humidity and calm winds. A light jacket is recommended if heading out early."
  },
  {
    timestamp: "2026-12-17T05:00:00.000Z",
    city: "Bengaluru",
    temp: 21.1,
    humidity: 74,
    condition: "Clear - clear sky",
    wind: 1.9,
    summary:
      "Calm, clear pre-dawn conditions in Bengaluru at 21.1 °C with moderate 74% humidity and light 1.9 m/s winds."
  }
];

const els = {
  form: document.getElementById("connectForm"),
  sheetInput: document.getElementById("sheetInput"),
  cityInput: document.getElementById("cityInput"),
  webhookInput: document.getElementById("webhookInput"),
  triggerOnConnectToggle: document.getElementById("triggerOnConnectToggle"),
  demoBtn: document.getElementById("demoBtn"),
  runNowBtn: document.getElementById("runNowBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  autoRefreshToggle: document.getElementById("autoRefreshToggle"),
  countdownText: document.getElementById("countdownText"),
  statusBadge: document.getElementById("statusBadge"),
  statusText: document.getElementById("statusText"),
  noticeBanner: document.getElementById("noticeBanner"),
  errorBanner: document.getElementById("errorBanner"),
  latestCity: document.getElementById("latestCity"),
  latestTimestamp: document.getElementById("latestTimestamp"),
  latestConditionBadge: document.getElementById("latestConditionBadge"),
  latestTemp: document.getElementById("latestTemp"),
  latestHumidity: document.getElementById("latestHumidity"),
  latestWind: document.getElementById("latestWind"),
  latestSummary: document.getElementById("latestSummary"),
  kpiCount: document.getElementById("kpiCount"),
  kpiAvgTemp: document.getElementById("kpiAvgTemp"),
  kpiRangeTemp: document.getElementById("kpiRangeTemp"),
  kpiAvgHumidity: document.getElementById("kpiAvgHumidity"),
  kpiAvgWind: document.getElementById("kpiAvgWind"),
  trendChart: document.getElementById("trendChart"),
  chartTooltip: document.getElementById("chartTooltip"),
  searchInput: document.getElementById("searchInput"),
  recordsBody: document.getElementById("recordsBody")
};

let allRecords = [];
let autoRefreshTimer = null;
let countdownTimer = null;

function setStatus(mode, text) {
  els.statusBadge.className = `status-pill status-${mode}`;
  els.statusText.textContent = text;
}

function showNotice(message) {
  if (!message) {
    els.noticeBanner.hidden = true;
    els.noticeBanner.textContent = "";
    return;
  }
  els.noticeBanner.hidden = false;
  els.noticeBanner.textContent = message;
}

function showError(message) {
  if (!message) {
    els.errorBanner.hidden = true;
    els.errorBanner.textContent = "";
    return;
  }
  els.errorBanner.hidden = false;
  els.errorBanner.textContent = message;
}

function extractSheetId(rawInput) {
  const input = (rawInput || "").trim();
  const idMatch = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (idMatch) return idMatch[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(input) ? input : "";
}

function buildCsvUrl(rawInput) {
  const input = rawInput.trim();
  if (!input) return null;

  if (input.includes("output=csv") || input.includes("tqx=out:csv") || input.endsWith(".csv")) {
    return input;
  }

  const sheetId = extractSheetId(input);
  if (!sheetId) {
    throw new Error("Could not find a valid Google Spreadsheet ID or CSV URL.");
  }

  return `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Sheet1`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((v) => v !== ""));
}

function mapCsvRowsToRecords(rows) {
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase());
  const findCol = (patterns, fallbackIdx) => {
    const idx = headers.findIndex((h) => patterns.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const idxTs = findCol(["timestamp", "time", "date"], 0);
  const idxCity = findCol(["city"], 1);
  const idxTemp = findCol(["temp"], 2);
  const idxHum = findCol(["humid"], 3);
  const idxCond = findCol(["condition", "weather"], 4);
  const idxWind = findCol(["wind"], 5);
  const idxSummary = findCol(["summary", "ai"], 6);

  return rows
    .slice(1)
    .map((cols) => ({
      timestamp: cols[idxTs] || "",
      city: cols[idxCity] || "Unknown",
      temp: Number.parseFloat(cols[idxTemp]),
      humidity: Number.parseFloat(cols[idxHum]),
      condition: cols[idxCond] || "Unknown",
      wind: Number.parseFloat(cols[idxWind]),
      summary: cols[idxSummary] || ""
    }))
    .filter((r) => r.city || !Number.isNaN(r.temp));
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatNumber(n, suffix = "", decimals = 1) {
  return Number.isFinite(n) ? `${n.toFixed(decimals)}${suffix}` : "—";
}

function sortRecordsDesc(records) {
  return [...records].sort((a, b) => {
    const ta = Date.parse(a.timestamp);
    const tb = Date.parse(b.timestamp);
    if (!Number.isNaN(ta) && !Number.isNaN(tb)) return tb - ta;
    return 0;
  });
}

function renderHeroAndKpis(records) {
  if (records.length === 0) {
    els.latestCity.textContent = "No records found";
    els.latestTimestamp.textContent = "Run your n8n workflow to log the first row";
    els.latestConditionBadge.textContent = "—";
    els.latestTemp.textContent = "—";
    els.latestHumidity.textContent = "—";
    els.latestWind.textContent = "—";
    els.latestSummary.textContent = "No AI summaries yet.";
    els.kpiCount.textContent = "0";
    els.kpiAvgTemp.textContent = "—";
    els.kpiRangeTemp.textContent = "—";
    els.kpiAvgHumidity.textContent = "—";
    els.kpiAvgWind.textContent = "—";
    return;
  }

  const latest = records[0];
  els.latestCity.textContent = latest.city;
  els.latestTimestamp.textContent = `Updated ${formatDate(latest.timestamp)}`;
  els.latestConditionBadge.textContent = latest.condition;
  els.latestTemp.textContent = Number.isFinite(latest.temp) ? latest.temp.toFixed(1) : "—";
  els.latestHumidity.textContent = formatNumber(latest.humidity, "%", 0);
  els.latestWind.textContent = formatNumber(latest.wind, " m/s", 1);
  els.latestSummary.textContent = latest.summary || "No summary recorded for this entry.";

  const temps = records.map((r) => r.temp).filter(Number.isFinite);
  const hums = records.map((r) => r.humidity).filter(Number.isFinite);
  const winds = records.map((r) => r.wind).filter(Number.isFinite);
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN);

  els.kpiCount.textContent = String(records.length);
  els.kpiAvgTemp.textContent = formatNumber(avg(temps), " °C", 1);
  els.kpiRangeTemp.textContent = temps.length
    ? `${Math.min(...temps).toFixed(1)}° / ${Math.max(...temps).toFixed(1)}°`
    : "—";
  els.kpiAvgHumidity.textContent = formatNumber(avg(hums), "%", 0);
  els.kpiAvgWind.textContent = formatNumber(avg(winds), " m/s", 1);
}

function renderChart(records) {
  const svg = els.trendChart;
  svg.innerHTML = "";
  els.chartTooltip.hidden = true;

  const series = [...records].slice(0, 20).reverse();
  if (series.length < 2) {
    const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
    txt.setAttribute("x", "430");
    txt.setAttribute("y", "130");
    txt.setAttribute("text-anchor", "middle");
    txt.setAttribute("fill", "#94a3b8");
    txt.setAttribute("font-size", "14");
    txt.textContent = "Need at least 2 records to plot a trend chart.";
    svg.appendChild(txt);
    return;
  }

  const W = 860;
  const H = 260;
  const pad = { top: 20, right: 44, bottom: 34, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const temps = series.map((r) => (Number.isFinite(r.temp) ? r.temp : 0));
  const hums = series.map((r) => (Number.isFinite(r.humidity) ? r.humidity : 0));
  const minT = Math.floor(Math.min(...temps) - 2);
  const maxT = Math.ceil(Math.max(...temps) + 2);
  const minH = 0;
  const maxH = 100;

  const xAt = (i) => pad.left + (i / (series.length - 1)) * plotW;
  const yTemp = (v) => pad.top + ((maxT - v) / (maxT - minT || 1)) * plotH;
  const yHum = (v) => pad.top + ((maxH - v) / (maxH - minH)) * plotH;

  const ns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };

  for (let g = 0; g <= 4; g++) {
    const y = pad.top + (g / 4) * plotH;
    svg.appendChild(
      el("line", {
        x1: pad.left,
        y1: y,
        x2: W - pad.right,
        y2: y,
        stroke: "rgba(148,163,184,0.14)",
        "stroke-dasharray": "4 4"
      })
    );
    const tLabel = (maxT - (g / 4) * (maxT - minT)).toFixed(0);
    const hLabel = (100 - g * 25).toFixed(0);
    const leftTxt = el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#fb923c", "font-size": "11" });
    leftTxt.textContent = `${tLabel}°`;
    svg.appendChild(leftTxt);

    const rightTxt = el("text", { x: W - pad.right + 8, y: y + 4, "text-anchor": "start", fill: "#38bdf8", "font-size": "11" });
    rightTxt.textContent = `${hLabel}%`;
    svg.appendChild(rightTxt);
  }

  const buildPath = (vals, yFn) =>
    vals.map((v, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yFn(v).toFixed(1)}`).join(" ");

  svg.appendChild(
    el("path", {
      d: buildPath(hums, yHum),
      fill: "none",
      stroke: "#38bdf8",
      "stroke-width": "2.5",
      "stroke-linecap": "round"
    })
  );

  svg.appendChild(
    el("path", {
      d: buildPath(temps, yTemp),
      fill: "none",
      stroke: "#fb923c",
      "stroke-width": "3",
      "stroke-linecap": "round"
    })
  );

  series.forEach((rec, i) => {
    const cx = xAt(i);
    const cyT = yTemp(temps[i]);
    const cyH = yHum(hums[i]);

    svg.appendChild(el("circle", { cx, cy: cyH, r: "3.5", fill: "#38bdf8" }));
    const dotT = el("circle", { cx, cy: cyT, r: "4.5", fill: "#fb923c", stroke: "#0b1220", "stroke-width": "1.5" });
    dotT.style.cursor = "pointer";

    dotT.addEventListener("mouseenter", () => {
      els.chartTooltip.hidden = false;
      els.chartTooltip.innerHTML = `<strong>${formatDate(rec.timestamp)}</strong><br/>Temp: ${temps[i].toFixed(1)} °C · Humidity: ${hums[i].toFixed(0)}%`;
      els.chartTooltip.style.left = `${Math.min((cx / W) * 100, 78)}%`;
      els.chartTooltip.style.top = `${Math.max((cyT / H) * 100 - 20, 4)}%`;
    });
    dotT.addEventListener("mouseleave", () => {
      els.chartTooltip.hidden = true;
    });
    svg.appendChild(dotT);

    if (i === 0 || i === series.length - 1 || i === Math.floor(series.length / 2)) {
      const xTxt = el("text", { x: cx, y: H - 10, "text-anchor": "middle", fill: "#94a3b8", "font-size": "11" });
      xTxt.textContent = formatDate(rec.timestamp);
      svg.appendChild(xTxt);
    }
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderTable(records) {
  const query = els.searchInput.value.trim().toLowerCase();
  const filtered = query
    ? records.filter((r) =>
        `${r.city} ${r.condition} ${r.summary} ${r.timestamp}`.toLowerCase().includes(query)
      )
    : records;

  if (filtered.length === 0) {
    els.recordsBody.innerHTML = `<tr><td colspan="7" class="muted">No matching weather records.</td></tr>`;
    return;
  }

  els.recordsBody.innerHTML = filtered
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(formatDate(r.timestamp))}</td>
        <td><strong>${escapeHtml(r.city)}</strong></td>
        <td>${escapeHtml(formatNumber(r.temp, " °C", 1))}</td>
        <td>${escapeHtml(formatNumber(r.humidity, "%", 0))}</td>
        <td>${escapeHtml(r.condition)}</td>
        <td>${escapeHtml(formatNumber(r.wind, " m/s", 1))}</td>
        <td class="summary-cell">${escapeHtml(r.summary)}</td>
      </tr>`
    )
    .join("");
}

function renderAll(records) {
  const sorted = sortRecordsDesc(records);
  allRecords = sorted;
  renderHeroAndKpis(sorted);
  renderChart(sorted);
  renderTable(sorted);
}

function scheduleNextCountdown() {
  const nextRunMs = Date.now() + THIRTY_MIN_MS;
  localStorage.setItem(NEXT_RUN_STORAGE_KEY, String(nextRunMs));
  updateCountdownDisplay();
}

function updateCountdownDisplay() {
  const raw = Number(localStorage.getItem(NEXT_RUN_STORAGE_KEY) || 0);
  if (!raw) {
    els.countdownText.textContent = "30-min cycle: waiting for first run";
    return;
  }
  const diff = raw - Date.now();
  if (diff <= 0) {
    const next = Date.now() + THIRTY_MIN_MS;
    localStorage.setItem(NEXT_RUN_STORAGE_KEY, String(next));
    els.countdownText.textContent = "Next 30-min n8n run: ~30:00";
    return;
  }
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  els.countdownText.textContent = `Next 30-min n8n run in ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

async function triggerN8nAutomation(rawSource) {
  const webhookUrl = els.webhookInput.value.trim();
  const city = els.cityInput.value.trim() || "Bengaluru,IN";
  const spreadsheetId = extractSheetId(rawSource);

  if (!webhookUrl) {
    throw new Error("Enter an n8n Webhook URL (e.g. http://localhost:5678/webhook/climate-sync).");
  }
  if (!spreadsheetId) {
    throw new Error("Paste a Google Sheet URL or Spreadsheet ID before running the automation.");
  }

  localStorage.setItem(WEBHOOK_STORAGE_KEY, webhookUrl);
  localStorage.setItem(CITY_STORAGE_KEY, city);

  setStatus("demo", "Running n8n...");
  showNotice("Running n8n workflow (OpenWeatherMap → Gemini AI → Google Sheets)...");

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spreadsheetId,
      sheetUrl: rawSource.trim(),
      city
    })
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(
      `n8n Webhook returned HTTP ${res.status}. Make sure the updated workflow is imported and toggled ACTIVE in http://localhost:5678. ${bodyText}`.trim()
    );
  }

  scheduleNextCountdown();
  showNotice("First weather record logged to Google Sheets! n8n Schedule Trigger will continue running automatically every 30 minutes.");
}

async function loadFromSheet(rawSource, { preserveNotice = false } = {}) {
  showError("");
  if (!preserveNotice) showNotice("");

  try {
    const csvUrl = buildCsvUrl(rawSource);
    if (!csvUrl) return;

    setStatus("demo", "Syncing sheet...");
    const res = await fetch(csvUrl, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Google Sheets returned HTTP ${res.status}. Ensure the sheet is shared as Anyone with link (Viewer).`);
    }
    const text = await res.text();
    if (text.trim().startsWith("<!DOCTYPE html") || text.includes("<html")) {
      throw new Error("Received an HTML sign-in page instead of CSV. Make sure the Google Sheet is shared as Anyone with the link → Viewer.");
    }

    const rows = parseCsv(text);
    const records = mapCsvRowsToRecords(rows);
    localStorage.setItem(STORAGE_KEY, rawSource.trim());
    setStatus("live", `Live Sheet (${records.length} rows)`);
    renderAll(records);
  } catch (err) {
    setStatus("error", "Sheet Sync Failed");
    showError(err.message);
  }
}

async function connectAndRun(rawSource, runAutomationFirst) {
  showError("");
  showNotice("");

  if (runAutomationFirst) {
    try {
      await triggerN8nAutomation(rawSource);
    } catch (err) {
      showNotice("");
      showError(`Automation trigger failed (${err.message}) — loading existing sheet rows instead.`);
      await loadFromSheet(rawSource, { preserveNotice: true });
      return;
    }
  }

  await loadFromSheet(rawSource, { preserveNotice: runAutomationFirst });
}

function loadSampleData() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(NEXT_RUN_STORAGE_KEY);
  els.sheetInput.value = "";
  showNotice("");
  showError("");
  setStatus("demo", "Sample Data");
  updateCountdownDisplay();
  renderAll(SAMPLE_RECORDS);
}

function resetAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  if (!els.autoRefreshToggle.checked) return;
  autoRefreshTimer = setInterval(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) loadFromSheet(saved, { preserveNotice: true });
  }, 60000);
}

els.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const val = els.sheetInput.value.trim();
  if (!val) {
    showError("Paste a Google Sheet URL, Spreadsheet ID, or Published CSV link first.");
    return;
  }
  connectAndRun(val, els.triggerOnConnectToggle.checked);
});

els.runNowBtn.addEventListener("click", () => {
  const val = els.sheetInput.value.trim() || localStorage.getItem(STORAGE_KEY) || "";
  if (!val) {
    showError("Paste your Google Sheet URL first, then click Connect & Run Automation.");
    return;
  }
  connectAndRun(val, true);
});

els.demoBtn.addEventListener("click", loadSampleData);
els.refreshBtn.addEventListener("click", () => {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) loadFromSheet(saved);
  else loadSampleData();
});
els.searchInput.addEventListener("input", () => renderTable(allRecords));
els.autoRefreshToggle.addEventListener("change", resetAutoRefresh);

const savedWebhook = localStorage.getItem(WEBHOOK_STORAGE_KEY);
if (savedWebhook) els.webhookInput.value = savedWebhook;

const savedCity = localStorage.getItem(CITY_STORAGE_KEY);
if (savedCity) els.cityInput.value = savedCity;

const savedSource = localStorage.getItem(STORAGE_KEY);
if (savedSource) {
  els.sheetInput.value = savedSource;
  loadFromSheet(savedSource);
} else {
  loadSampleData();
}

updateCountdownDisplay();
countdownTimer = setInterval(updateCountdownDisplay, 1000);
resetAutoRefresh();
