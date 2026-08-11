// ==UserScript==
// @name        gmConfig Demo — Feature Showcase
// @namespace   gmconfig-demo
// @description Live demo of gmConfig — every field type incl. type:"list" (repeatable records, reorder, max), tabs, sections, rows, validation, depends chains, computed descriptions, async options/datalist providers, attrs passthrough, custom controls (stars / tag-input / live-clock with destroy), setField, reinit (language), menu command, live theming (accent / dark / font / density)
// @version     1.4.0
// @match       https://github.com/Kobzi/*
// @grant       GM.getValue
// @grant       GM.setValue
// @grant       GM.xmlHttpRequest
// @grant       GM_registerMenuCommand
// @connect     support.staffbase.com
// @connect     *
// @require     https://cdn.jsdelivr.net/npm/@kobzi/gmconfig@latest/dist/gmConfig.iife.min.js
// ==/UserScript==

/* global gmConfig */

(async () => {
"use strict";

// ═══════════════════════════════════════════════════════════════════════════════
// Reusable custom field type — a 5-star rating (render / get / set).
// ═══════════════════════════════════════════════════════════════════════════════

const stars = gmConfig.type({
  render: (f) => {
    const el = document.createElement("div");
    el.style.cssText = "font-size:22px;cursor:pointer;user-select:none;letter-spacing:3px";
    const paint = (n) => { el.dataset.value = String(n); [...el.children].forEach((c, i) => c.textContent = i < n ? "\u2605" : "\u2606"); };
    for (let i = 0; i < 5; i++) { const s = document.createElement("span"); s.onclick = () => { paint(i + 1); el.dispatchEvent(new Event("input", { bubbles: true })); }; el.append(s); }
    paint(Number(f.value) || 0);
    return el;
  },
  get: (el) => Number(el.dataset.value) || 0,
  set: (el, v) => { const n = Number(v) || 0; el.dataset.value = String(n); [...el.children].forEach((c, i) => c.textContent = i < n ? "\u2605" : "\u2606"); },
});

// ── Tag/chip input — a custom control whose value is a string[]. Type + Enter to add,
//    ✕ to remove. Shows a non-trivial render + get + set returning an array. ───────────
const tags = gmConfig.type({
  render: (f) => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;align-items:center;border:1px solid #8884;border-radius:4px;padding:4px 6px";
    const input = document.createElement("input");
    input.placeholder = "type + Enter\u2026";
    input.style.cssText = "border:0;outline:0;background:0 0;color:inherit;font:inherit;flex:1;min-width:70px";
    const fire = () => wrap.dispatchEvent(new Event("input", { bubbles: true }));
    const addChip = (text) => {
      const chip = document.createElement("span");
      chip.style.cssText = "display:inline-flex;align-items:center;gap:4px;padding:1px 4px 1px 8px;border-radius:10px;background:var(--gc-a);color:var(--gc-af);font-size:12px";
      chip.append(text);
      const x = document.createElement("button");
      x.type = "button"; x.textContent = "\u00D7";
      x.style.cssText = "border:0;background:0 0;color:inherit;cursor:pointer;font:inherit;line-height:1";
      x.onclick = () => { chip.remove(); fire(); };
      chip.append(x);
      wrap.insertBefore(chip, input);   // input is always the last child, so chips land before it
    };
    wrap._add = addChip;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && input.value.trim()) { e.preventDefault(); addChip(input.value.trim()); input.value = ""; fire(); }
    });
    wrap.append(input);                 // append input FIRST so addChip's insertBefore has a reference
    (Array.isArray(f.value) ? f.value : []).forEach(addChip);
    return wrap;
  },
  get: (el) => [...el.querySelectorAll("span")].map((s) => s.firstChild.textContent),
  set: (el, v) => { el.querySelectorAll("span").forEach((s) => s.remove()); (Array.isArray(v) ? v : []).forEach(el._add); },
});

// ── Live clock — display-only (save:false). Demonstrates the `destroy` hook: the interval
//    is cleared when the panel closes / reinits, so nothing leaks. ──────────────────────
const clock = gmConfig.type({
  render: () => {
    const el = document.createElement("div");
    el.style.cssText = "font-variant-numeric:tabular-nums;font-size:13px;opacity:.8";
    const tick = () => el.textContent = "\u{1F552} " + new Date().toLocaleTimeString();
    tick(); el._id = setInterval(tick, 1000);
    return el;
  },
  get: () => null,
  destroy: (el) => clearInterval(el._id),
});

// ── Hotkey recorder — click, press a combo (e.g. Ctrl+Shift+K), and it captures it as a string.
//    A real userscript need (keybindings), and a neat keyboard-driven custom control. ──────────
const hotkey = gmConfig.type({
  render: (f) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText = "padding:5px 10px;border:1px solid var(--gc-a);border-radius:4px;background:0 0;color:inherit;cursor:pointer;font:inherit;min-width:140px";
    const paint = () => btn.textContent = btn.dataset.value || "\u2014 none \u2014";
    btn.dataset.value = String(f.value || "");
    paint();
    btn.onclick = () => {
      btn.textContent = "Press keys\u2026";
      const onKey = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;   // wait for a non-modifier
        const parts = [];
        if (e.metaKey) parts.push("Meta"); if (e.ctrlKey) parts.push("Ctrl");
        if (e.altKey) parts.push("Alt");  if (e.shiftKey) parts.push("Shift");
        parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
        btn.dataset.value = parts.join("+");
        paint(); cleanup(); btn.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const cleanup = () => removeEventListener("keydown", onKey, true);
      addEventListener("keydown", onKey, true);
      btn._cleanup = cleanup;   // so destroy() can detach a half-finished capture
    };
    return btn;
  },
  get: (el) => el.dataset.value || "",
  set: (el, v) => { el.dataset.value = String(v || ""); el.textContent = el.dataset.value || "\u2014 none \u2014"; },
  destroy: (el) => el._cleanup?.(),
});

// ── CSV data manager — a real-world custom control modeled on FCLMMaster's `permMgr`:
//    upload a CSV, parse it, show data-date + row count + "loaded X ago", clear with confirm,
//    and a live status line. It manages its OWN persistence (GM.setValue) independently of the
//    panel. Below we show the SAME idea (upload CSV → show stats + "loaded X ago" → clear)
//    built ENTIRELY from BUILT-IN fields — no custom type needed (see the Tools tab). ──
const CSV_KEY = "gmconfig-demo-csv";
let csvMeta = await GM.getValue(CSV_KEY, null);   // { fileName, rows, cols, dataDate, loadedAt } | null

const fmtDate = (ts) => ts ? new Date(ts).toLocaleString() : "\u2014";
const fmtAge = (ts) => {
  if (!ts) return "";
  const h = Math.floor((Date.now() - ts) / 3.6e6);
  return h < 1 ? "(just now)" : h < 24 ? `(${h}h ago)` : `(${Math.floor(h / 24)}d ago)`;
};
// Build the one-line summary shown as the file field's live description.
const csvSummary = () => csvMeta
  ? `\u2713 ${csvMeta.fileName} \u00B7 ${csvMeta.rows} rows \u00B7 ${csvMeta.cols} cols \u00B7 date ${csvMeta.dataDate || "\u2014"}`
    + `\u00B7 modified ${fmtDate(csvMeta.modified)} \u00B7 loaded ${fmtDate(csvMeta.loadedAt)} ${fmtAge(csvMeta.loadedAt)}`
  : "No data loaded \u2014 pick a file or fetch a URL";

// Parse raw CSV text → meta (shared by both the file upload and the URL fetch paths).
// `modified` = source file's last-modified time (file.lastModified, or the Last-Modified header).
// NOTE: this only updates the in-memory copy — it is persisted to GM storage in onSave (below),
// and reverted on close-without-save, so loading a file is a *preview* until you click Save.
const parseCsv = (txt, fileName, modified) => {
  const rows = txt.split(/\r?\n/).filter(Boolean);
  const columns = rows[0] ? rows[0].split(/[;,]/).map((c) => c.trim()) : [];
  const dataDate = rows[1] ? rows[1].split(/[;,]/)[0] : "";
  csvMeta = { fileName, rows: Math.max(0, rows.length - 1), cols: columns.length, columns, dataDate, modified: modified || null, loadedAt: Date.now() };
};

// Fetch CSV over the network via GM.xmlHttpRequest (works cross-origin, unlike fetch()).
const fetchCsv = (url) => new Promise((resolve, reject) => {
  GM.xmlHttpRequest({
    method: "GET", url,
    onload: (r) => (r.status >= 200 && r.status < 300)
      ? resolve({ text: r.responseText, modified: Date.parse((/last-modified:\s*(.+)/i.exec(r.responseHeaders) || [])[1] || "") || null })
      : reject(new Error("HTTP " + r.status)),
    onerror: () => reject(new Error("Network error")),
    ontimeout: () => reject(new Error("Timeout")),
    timeout: 15000,
  });
});

// Password strength as a computed description (re-evaluates live as you type).
const strength = (pw) => {
  const score = [/.{10,}/, /[A-Z]/, /[a-z]/, /\d/, /[^\w]/].filter((r) => r.test(pw || "")).length;
  return ["\u{1F480} empty", "\u{1F534} weak", "\u{1F7E0} fair", "\u{1F7E1} ok", "\u{1F7E2} good", "\u{1F7E2} strong"][pw ? score : 0];
};

// A long option list — perfect for `multicheck`, which packs them into a scrollable
// dropdown so the panel layout stays compact no matter how many options.
const TIMEZONES = {};
for (const z of ["UTC","Europe/London","Europe/Paris","Europe/Warsaw","Europe/Moscow",
  "America/New_York","America/Chicago","America/Denver","America/Los_Angeles","America/Sao_Paulo",
  "Asia/Dubai","Asia/Kolkata","Asia/Shanghai","Asia/Tokyo","Asia/Singapore","Australia/Sydney",
  "Pacific/Auckland","Africa/Cairo","Africa/Johannesburg","America/Toronto"]) TIMEZONES[z] = z;

// ═══════════════════════════════════════════════════════════════════════════════
// Settings, built by a function so we can hot-swap labels via reinit() (language switch).
// ═══════════════════════════════════════════════════════════════════════════════

const STR = {
  en: { profile:"\u{1F464} Profile", appearance:"\u{1F3A8} Appearance", schedule:"\u{1F4C5} Schedule", network:"\u{1F310} Network", rules:"\u{1F4CF} Rules", tools:"\u{1F6E0}\uFE0F Tools", columns:"\u{1F5C2}\uFE0F Columns",
        name:"Full Name", email:"Email", phone:"Phone", bio:"Bio", rate:"Rate this demo",
        theme:"Theme", accent:"Accent color", density:"Density", font:"Font size", feats:"Experimental features",
        zones:"Watched timezones", lang:"Language", left:(n)=>`${n} characters left` },
  pl: { profile:"\u{1F464} Profil", appearance:"\u{1F3A8} Wygląd", schedule:"\u{1F4C5} Harmonogram", network:"\u{1F310} Sieć", rules:"\u{1F4CF} Reguły", tools:"\u{1F6E0}\uFE0F Narzędzia", columns:"\u{1F5C2}\uFE0F Kolumny",
        name:"Imię i nazwisko", email:"E-mail", phone:"Telefon", bio:"O mnie", rate:"Oceń to demo",
        theme:"Motyw", accent:"Kolor akcentu", density:"Gęstość", font:"Rozmiar czcionki", feats:"Funkcje eksperymentalne",
        zones:"Obserwowane strefy", lang:"Język", left:(n)=>`pozostało znaków: ${n}` },
};

const buildSettings = (lang) => {
  const t = STR[lang] || STR.en;
  const cols = csvMeta?.columns || [];                                 // header names from the loaded CSV
  const colOpts = Object.fromEntries(cols.map((c) => [c, c]));         // multicheck options
  return {
    // ── Tab: Profile ──
    lang:    { type: "select", label: "\u{1F5E3}\uFE0F " + t.lang, options: { en: "English", pl: "Polski" }, default: lang,
               labelPos: "left", section: "Identity", tab: t.profile },
    name:    { type: "text", label: "\u{1F4DB} " + t.name, default: "", required: true, placeholder: "Jane Doe", tab: t.profile },
    email:   { type: "email", label: "\u2709\uFE0F " + t.email, default: "", placeholder: "jane@example.com", tab: t.profile,
               validate: (v) => !v || /^\S+@\S+\.\S+$/.test(v) ? undefined : "Enter a valid email" },
    phone:   { type: "tel", label: "\u{1F4DE} " + t.phone, default: "", placeholder: "+1 555 0100", tab: t.profile,
               attrs: { inputmode: "tel", autocomplete: "tel", spellcheck: false },   // `attrs` passthrough → any native attribute
               title: "Numeric keypad on mobile via attrs:{inputmode}" },
    bio:     { type: "textarea", label: "\u{1F4DD} " + t.bio, default: "", rows: 3, maxLength: 200, tab: t.profile,
               description: (v) => t.left(200 - String(v.bio).length) },
    interests: { label: "\u{1F3F7}\uFE0F Interests", default: ["userscripts", "css"], tab: t.profile, ...tags,
                 description: "Custom control — value is a string[]" },
    rating:  { label: "\u2B50 " + t.rate, default: 4, section: "Feedback", tab: t.profile, ...stars,
               title: "Hover tooltips via the `title` prop \u2014 click the stars!" },
    openKey: { label: "\u2328\uFE0F Open-panel hotkey", default: "Ctrl+Shift+K", tab: t.profile, ...hotkey,
               description: "Click, then press a key combo \u2014 custom keyboard-driven control" },

    // ── Tab: Appearance ──
    theme:    { type: "radio", label: "\u{1F313} " + t.theme, options: ["light", "dark", "system"], default: "system",
                section: "Appearance", tab: t.appearance },
    accent:   { type: "color", label: "\u{1F3A8} " + t.accent, default: "#3b82f6", labelPos: "left", tab: t.appearance },
    density:  { type: "select", label: "\u2195\uFE0F " + t.density, options: { compact: "Compact", cozy: "Cozy", roomy: "Roomy" },
                default: "cozy", labelPos: "left", tab: t.appearance },
    fontSize: { type: "range", label: "\u{1F524} " + t.font, default: 14, min: 10, max: 22, step: 1, labelPos: "left",
                tab: t.appearance, description: (v) => `${v.fontSize}px` },
    features: { type: "multicheck", label: "\u{1F9EA} " + t.feats,
                options: { ai: "AI assist", beta: "Beta UI", sync: "Cloud sync" }, default: ["beta"],
                section: { title: "Advanced", collapsible: true, collapsed: true }, tab: t.appearance },
    clock:    { label: "\u23F0 Server time", save: false, tab: t.appearance, ...clock },

    // ── Tab: Schedule (big multicheck + date/time rows) ──
    zones:    { type: "multicheck", label: "\u{1F30D} " + t.zones, options: TIMEZONES, default: ["UTC"],
                description: "20 options, scrollable — panel stays compact", section: "Window", tab: t.schedule },
    startDate:{ type: "date", label: "\u{1F4C6} Start date", default: "", row: "when", tab: t.schedule },
    startTime:{ type: "time", label: "Start", default: "09:00", row: "when", tab: t.schedule },
    endTime:  { type: "time", label: "End", default: "17:00", row: "when", tab: t.schedule },
    search:   { type: "search", label: "async datalist \u2192 type e.g. \u201Cdep\u2026\u201D", default: "", placeholder: "type to filter…",
                labelPos: "bottom",                       // caption-style label BELOW the control (new)
                datalist: () => new Promise((r) => setTimeout(() => r(["error", "warning", "deprecated", "TODO", "FIXME", "HACK"]), 300)),
                tab: t.schedule },

    // ── Tab: Network ──
    useProxy: { type: "checkbox", label: "Use proxy", default: false, section: "Connection", tab: t.network },
    proxyUrl: { type: "url", label: "\u{1F517} Proxy URL", default: "", placeholder: "https://proxy.example.com",
                showWhen: { useProxy: true }, tab: t.network },
    region:   { type: "select", label: "\u{1F5FA}\uFE0F Region", default: "", placeholder: "pick a region\u2026",
                // async options provider — the select fills itself when the Promise resolves
                options: () => new Promise((r) => setTimeout(() => r({ eu: "Europe", us: "Americas", asia: "Asia-Pacific" }), 400)),
                depends: (v) => v.useProxy === true, tab: t.network, description: "Async options provider (resolves ~400 ms after render)" },
    minDelay: { type: "number", label: "Min delay (ms)", default: 100, min: 0, row: "delay", tab: t.network },
    maxDelay: { type: "number", label: "Max delay (ms)", default: 500, min: 0, row: "delay", tab: t.network },
    // Dependency chain: the auth mode reveals a different field set for each choice.
    authMode: { type: "select", label: "\u{1F510} Auth method", options: { none: "None", token: "API token", basic: "User + password" },
                default: "none", section: "Auth", tab: t.network },
    token:    { type: "password", label: "\u{1F511} API Token", default: "", minLength: 8, tab: t.network,
                showWhen: { authMode: "token" }, description: "Min 8 chars",
                validate: async (v) => !v || v.length >= 8 ? undefined : "Token too short" },
    user:     { type: "text", label: "\u{1F464} Username", default: "", tab: t.network, showWhen: { authMode: "basic" } },
    pass:     { type: "password", label: "\u{1F512} Password", default: "", tab: t.network, showWhen: { authMode: "basic" },
                description: (v) => "Strength: " + strength(v.pass) },

    // ── Tab: Rules — type:"list": a repeatable array of records. Each item is a mini-form
    //    (rows, showWhen and even custom controls work INSIDE items). Value = object[].
    //    reorder:true adds ↑/↓, max caps the add button, itemTitle computes each header. ──
    rules: {
      type: "list", label: "\u{1F3AF} Highlight rules", tab: t.rules,
      section: { title: "Content rules", desc: "Order matters \u2014 first matching rule wins. Drag \u2191\u2193 to prioritize. Max 5 rules." },
      addLabel: "\u2795 Add rule", reorder: true, max: 5,
      itemTitle: (v, i) => `#${i + 1} ${v.enabled ? "\u{1F7E2}" : "\u26AA"} ${v.match || "(empty)"} \u2192 ${v.action}`,
      default: [
        { match: "error",      mode: "contains", action: "highlight", color: "#ef4444", enabled: true },
        { match: "TODO|FIXME", mode: "regex",    action: "badge",     color: "#f59e0b", enabled: true },
      ],
      item: {
        match:   { type: "text", label: "Pattern", placeholder: "text or /regex/", required: true, row: "r1" },
        mode:    { type: "select", label: "Match", options: { contains: "Contains", regex: "RegExp", exact: "Exact" }, default: "contains", row: "r1" },
        action:  { type: "select", label: "Action", options: { highlight: "Highlight", hide: "Hide", badge: "Badge" }, default: "highlight", row: "r2" },
        color:   { type: "color", label: "Color", default: "#ef4444", row: "r2",
                   showWhen: { action: "highlight" } },              // per-item showWhen — hides with the action choice
        enabled: { type: "checkbox", label: "Enabled", default: true },
      },
      description: "Everything nests: rows, showWhen, validation \u2014 all inside each record",
    },
    ruleScope: { type: "radio", label: "Apply rules to", options: { page: "Whole page", posts: "Posts only", comments: "Comments only" },
                 default: "page", tab: t.rules, section: "Scope" },

    // ── Tab: Tools — file import with live preview + action buttons ──
    importFile: { type: "file", label: "\u{1F4C2} Import .txt word list", accept: ".txt,.csv", tab: t.tools,
                  section: "Import",
                  onFile: (file, set) => file.text().then((txt) => {
                    const lines = txt.split(/\r?\n/).filter(Boolean);
                    const words = txt.split(/\s+/).filter(Boolean);
                    set(file.name);                                       // persist the filename
                    cfg.setField("importInfo", {                         // live preview beside the picker
                      render: () => mkInfo(`\u{1F4C4} ${file.name}`, `${lines.length} lines \u00B7 ${words.length} words \u00B7 ${(file.size/1024).toFixed(1)} KB`),
                    });
                  }) },
    importInfo: { label: "", save: false, tab: t.tools, render: () => mkInfo("No file loaded", "Pick a .txt to see stats") },

    // Same idea as a "data manager" widget, but built from BUILT-IN fields only — no custom type.
    // The file field's computed description shows live stats; the buttons fetch/clear the store.
    csvUrl:     { type: "url", label: "\u{1F517} CSV URL", save: true, tab: t.tools, section: "Data source",
                  default: "https://support.staffbase.com/hc/en-us/article_attachments/360009197031/username.csv",
                  placeholder: "https://\u2026/data.csv", description: "Used by the Fetch button" },
    csvFile:    { type: "file", label: "\u{1F4C2} Load file", accept: ".csv,.txt", save: false, tab: t.tools,
                  description: () => csvSummary(), row: "csv",
                  onFile: (file) => file.text().then((txt) => { parseCsv(txt, file.name, file.lastModified); syncCsvFields(); }) },
    csvFetch:   { type: "button", label: "\u{1F310} Fetch data", tab: t.tools, row: "csv",
                  click: async () => {
                    const url = cfg.get("csvUrl"); if (!url) return alert("Enter a CSV URL first.");
                    cfg.setField("csvFile", { description: "Fetching\u2026" });
                    try { const { text, modified } = await fetchCsv(url); parseCsv(text, url.split("/").pop() || "remote.csv", modified); syncCsvFields(); }
                    catch (e) { cfg.setField("csvFile", { description: "\u2717 " + e.message }); }
                  } },
    csvClear:   { type: "button", label: "\u{1F5D1}\uFE0F Clear", tab: t.tools, row: "csv",
                  depends: () => !!csvMeta,               // only shown once data is loaded
                  click: () => { if (!confirm("Clear stored CSV data?")) return; csvMeta = null; syncCsvFields(); } },

    // ── Tab: Columns — pick which CSV columns to use. Greyed out (disabled) until a CSV is loaded. ──
    pickCols:   { type: "multicheck", label: "\u{1F5C2}\uFE0F Columns to use", tab: t.columns, section: "Mapping",
                  options: colOpts, default: [], disabled: !csvMeta,
                  description: csvMeta ? `${cols.length} columns available from ${csvMeta.fileName}` : "\u26A0\uFE0F Load a CSV first (Tools tab)" },
    keyCol:     { type: "select", label: "\u{1F511} Key column", tab: t.columns, options: cols.length ? colOpts : { "": "\u2014" },
                  default: "", disabled: !csvMeta, labelPos: "left" },

    actions:    { label: "\u{1F6E0}\uFE0F Quick actions", save: false, tab: t.tools, section: "Actions",
                  render: () => mkActions() },
    runAction:  { type: "button", label: "\u25B6\uFE0F Run action", tab: t.tools, click: () => alert("Action executed!") },

    _lastSave: { type: "hidden", default: "" },
  };
};

// ═══════════════════════════════════════════════════════════════════════════════
// Initialize
// ═══════════════════════════════════════════════════════════════════════════════

const cfg = new gmConfig();

/** After a CSV load/clear, refresh all CSV-dependent fields in place via setField — lighter
 *  than a full reinit() when only a few fields' options/disabled/description changed. */
const syncCsvFields = () => {
  const cols = csvMeta?.columns || [];
  const colOpts = Object.fromEntries(cols.map((c) => [c, c]));
  cfg.setField("csvFile", { description: () => csvSummary() });        // restore computed description + reveal/hide Clear (depends)
  cfg.setField("pickCols", { options: colOpts, disabled: !csvMeta,
    description: csvMeta ? `${cols.length} columns available from ${csvMeta.fileName}` : "\u26A0\uFE0F Load a CSV first (Tools tab)" });
  cfg.setField("keyCol", { options: cols.length ? colOpts : { "": "\u2014" }, disabled: !csvMeta });
};

/** Small two-line info card (used as the file-import preview). */
const mkInfo = (title, sub) => {
  const el = document.createElement("div");
  el.style.cssText = "border:1px solid #8884;border-radius:6px;padding:8px 10px;font-size:12px;line-height:1.4";
  el.innerHTML = `<div style="font-weight:600">${title}</div><div style="opacity:.7">${sub}</div>`;
  return el;
};

/** A row of creative action buttons (clear data, refresh options, randomize, surprise). */
const mkActions = () => {
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
  const mk = (txt, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = txt;
    b.style.cssText = "padding:4px 10px;border:1px solid #8884;border-radius:4px;background:0 0;color:inherit;cursor:pointer;font:inherit"; b.onclick = fn; return b; };
  row.append(
    mk("\u{1F5D1}\uFE0F Clear all", async () => { if (confirm("Reset every field to defaults?")) await cfg.reset(); }),
    mk("\u{1F504} Refresh regions", () => cfg.setField("region", { options: { eu: "Europe", us: "Americas", asia: "Asia-Pacific", af: "Africa" } })),
    mk("\u{1F3B2} Randomize accent", () => { const c = "#" + Math.floor(Math.random()*0xffffff).toString(16).padStart(6,"0"); cfg.set("accent", c); cfg.setAccent(c); }),
    mk("\u{1F389} Surprise", () => { cfg.set("rating", 5); cfg.set("interests", ["awesome","gmConfig","\u2B50"]); alert("Maxed out the rating & tags!"); }),
  );
  return row;
};

/** Scale the whole panel uniformly. `zoom` scales every element (incl. fixed-px text), unlike
 *  font-size which only affects inherited fonts. Baseline is 14px → zoom = px / 14. */
const applyFontSize = (px) => { const p = document.querySelector(".gc-p"); if (p) p.style.zoom = String(Number(px) / 14); };

/** Density → body padding/gap, via a CSS var override on the panel. */
const applyDensity = (d) => {
  const p = document.querySelector(".gc-p"); if (!p) return;
  const b = p.querySelector(".gc-b");
  if (b) b.style.gap = ({ compact: "6px", cozy: "10px", roomy: "16px" })[d] || "10px";
};

const opts = {
  title: "gmConfig Demo",
  storageKey: "gmconfig-demo",
  closeOnSave: false,
  accent: "#3b82f6",
  width: 520,                                    // wider panel — the Rules list breathes better
  menu: "\u2699\uFE0F Open settings",            // auto-registers the Tampermonkey menu command (new)
  footerContent: () => `v1.4 \u00B7 gmConfig`,

  onOpen: () => {
    cfg.setTheme(cfg.get("theme"));                          // apply saved theme on open
    applyFontSize(cfg.get("fontSize"));                      // apply saved font size on open
    applyDensity(cfg.get("density"));                        // apply saved density on open
    setTimeout(() => cfg.setField("region", {               // simulate fetching dynamic options
      options: { eu: "Europe", us: "Americas", asia: "Asia-Pacific" },
    }), 300);
  },
  onChange: (key, value) => {
    if (key === "accent")   cfg.setAccent(String(value));    // live accent
    if (key === "theme")    cfg.setTheme(value);             // live light/dark/system
    if (key === "fontSize") applyFontSize(value);            // live panel font scaling
    if (key === "density")  applyDensity(value);             // live spacing
    if (key === "lang")     cfg.reinit(buildSettings(value));// hot-swap all labels
  },
  onBeforeSave: (v) => Number(v.minDelay) <= Number(v.maxDelay) || (alert("Min delay must be \u2264 Max delay"), false),
  onBeforeClose: () => confirm("Discard unsaved changes?"),
  onSave: async () => {
    cfg.set("_lastSave", new Date().toISOString());
    await GM.setValue(CSV_KEY, csvMeta);                     // commit the previewed CSV only on Save
    console.log("[Demo] saved:", cfg.get());
  },
  onClose: async (saved) => {
    if (saved) return;                                       // closed without saving → undo every live preview
    cfg.setAccent(String(cfg.get("accent")));                // reset accent to the reverted (persisted) value
    csvMeta = await GM.getValue(CSV_KEY, null);              // drop the previewed CSV, reload the stored one
    cfg.reinit(buildSettings(cfg.get("lang")));              // restore labels for the reverted language
  },
};

await cfg.init(buildSettings("en"), opts);

// ═══════════════════════════════════════════════════════════════════════════════
// Tampermonkey menu — entry points after the first run
// ═══════════════════════════════════════════════════════════════════════════════

// "⚙️ Open settings" is registered automatically by `menu:` in the options above — no boilerplate.
if (typeof GM_registerMenuCommand === "function") {
  GM_registerMenuCommand("\u{1F6E0}\uFE0F Open on Tools tab", () => cfg.open((STR[cfg.get("lang")] || STR.en).tools));  // open(tab) — jump straight to a tab
  GM_registerMenuCommand("\u{1F310} Switch language (reinit)", () => cfg.reinit(buildSettings(cfg.get("lang") === "pl" ? "en" : "pl")));
  GM_registerMenuCommand("\u{1F3B2} Random accent", () => {
    const c = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
    cfg.set("accent", c); cfg.setAccent(c);
  });
  GM_registerMenuCommand("\u{1F4E4} Import / Export", () => cfg.importExport());
  GM_registerMenuCommand("\u21BA Reset settings", async () => {
    if (confirm("Reset all settings to defaults?")) { await cfg.reset(); alert("Settings reset to defaults."); }
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Auto-open on first run only (afterwards use the Tampermonkey menu)
// ═══════════════════════════════════════════════════════════════════════════════

if (!cfg.get("name")) cfg.open();

})();
