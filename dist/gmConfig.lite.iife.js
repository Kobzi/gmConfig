"use strict";
(() => {
  // src/gmConfig.ts
  var SHEET = false ? SHEET_FULL : ".gc-p{color-scheme:light dark;width:clamp(320px,90%,460px);padding:0;border:0;border-radius:6px;box-shadow:0 10px 40px #0005;font:14px/1.5 system-ui,sans-serif}.gc-p>form,.gc-b,.gc-g,.gc-sec{display:flex;flex-direction:column}.gc-sec{gap:10px}.gc-sec:not(:has(.gc-g:not([hidden]))){display:none}.gc-p>form{max-height:85dvh}.gc-hd,.gc-ck,.gc-f{display:flex;align-items:center;gap:8px}.gc-r{display:flex;flex-wrap:wrap;gap:10px}.gc-hd{padding:12px 16px;border-bottom:1px solid;font-weight:700}.gc-hd>span{flex:1}.gc-b{padding:12px 16px;overflow-y:auto;overscroll-behavior:contain;gap:10px}.gc-g{gap:4px;border:0;margin:0;padding:0;min-width:0}.gc-g>label:first-child{font-size:12px;font-weight:600;opacity:.8}.gc-c{width:100%;padding:5px 8px;font:inherit}.gc-c[type=color]{width:42px;padding:2px}.gc-h,.gc-st{font-size:11px;opacity:.6}.gc-st{margin-top:4px;padding:6px 0 2px;border-top:1px solid;font-weight:700;text-transform:uppercase}.gc-f{justify-content:flex-end;padding:10px 16px;border-top:1px solid}.gc-bp{font-weight:600}.gc-ib{padding:0;border:0;background:0 0;cursor:pointer;font-size:16px}.gc-p [hidden]{display:none}";
  var doc = document;
  var oVals = Object.values;
  var oEntries = Object.entries;
  var oKeys = Object.keys;
  var qa = (el, s) => el.querySelectorAll(s);
  var on = (el, ev, fn, o) => el.addEventListener(ev, fn, o);
  var disp = (n, show) => n.toggleAttribute("hidden", !show);
  var h = (tag, attrs, children) => {
    const el = doc.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null) continue;
      if (k === "class") el.className = v;
      else if (typeof v === "function") el[k] = v;
      else el.setAttribute(k, String(v));
    }
    if (children != null) {
      for (const c of [children].flat()) if (c != null) el.append(c);
    }
    return el;
  };
  var normOpts = (opts = []) => Array.isArray(opts) ? opts.map((v) => [String(v), String(v)]) : false ? oEntries(opts) : [];
  var toNum = (v) => parseFloat(v);
  var applyConstraints = (inp, s) => {
    if (s.required) inp.required = true;
    for (const a of ["min", "max", "step", "minLength", "maxLength"]) {
      const v = s[a];
      if (v != null) inp.setAttribute(a, String(v));
    }
    if (s.pattern) inp.pattern = s.pattern instanceof RegExp ? s.pattern.source : String(s.pattern);
    if (s.disabled) inp.disabled = true;
    if (s.readonly) inp.readOnly = true;
  };
  var CB = "checkbox";
  var FILE = "file";
  var NUMBER = "number";
  var BUTTON = "button";
  var T_DIV = "div";
  var T_INPUT = "input";
  var T_LABEL = "label";
  var T_FS = "fieldset";
  var C_C = "gc-c";
  var C_G = "gc-g";
  var C_CK = "gc-ck";
  var C_H = "gc-h";
  var C_E = "gc-e";
  var C_IB = "gc-ib";
  var C_R = "gc-r";
  var canPersist = (s) => s.save !== false && s.type !== BUTTON;
  var val = (s) => s.value ?? s.default;
  var normDep = (s) => {
    if (s.showWhen && !s.depends) {
      const c = s.showWhen;
      s.depends = (v) => oKeys(c).every((x) => v[x] === c[x]);
    }
  };
  var btn = (label, onclick, cls) => h(BUTTON, { type: BUTTON, class: cls, onclick }, label);
  var ckLabel = (control, label) => h(T_LABEL, { class: C_CK }, [control, label]);
  var parseObj = (raw) => {
    try {
      const p = typeof raw === "string" ? JSON.parse(raw) : raw;
      return p && typeof p === "object" && !Array.isArray(p) ? p : null;
    } catch {
      return null;
    }
  };
  var resolveSrc = (src, cb) => {
    if (true) return cb(src);
    const r = typeof src === "function" ? src() : src;
    r instanceof Promise ? r.then(cb, () => cb([])) : cb(r);
  };
  var injected = false;
  var gmGet = async (key) => {
    try {
      return await GM.getValue(key);
    } catch {
    }
    try {
      if (false) return localStorage.getItem(LS_PREFIX + key);
    } catch {
    }
    return null;
  };
  var gmSet = async (key, val2) => {
    try {
      await GM.setValue(key, val2);
      return;
    } catch {
    }
    try {
      if (false) localStorage.setItem(LS_PREFIX + key, val2);
    } catch {
    }
  };
  function injectCSS() {
    if (injected) return;
    injected = true;
    try {
      const ss = new CSSStyleSheet();
      ss.replaceSync(SHEET);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, ss];
    } catch {
      (doc.head ?? doc.documentElement).append(h("style", null, SHEET));
    }
  }
  var gmConfig = class {
    /** Identity helper to define a reusable field type with full TS inference — spread onto any field definition. */
    static type(def) {
      return def;
    }
    _title = "";
    _storageKey = "";
    _fields = {};
    _hooks = {};
    // Tab name + button + pane paired with their fields, so an empty tab hides entirely.
    // (Sections need no such bookkeeping: they self-hide via CSS :has() when every field
    // inside is [hidden] — tabs can't, because switching the active tab requires JS.)
    _tabs = [];
    _dlg = null;
    _ac = null;
    // scopes window listeners (beforeunload) to the open dialog
    _activate = null;
    // active-tab switcher (set when tabs render)
    _base = "";
    // JSON snapshot of live values at open — gates onBeforeClose (dirty-check)
    _clean = "";
    // JSON snapshot of the last PERSISTED values (load/save) — restored on dismiss to discard edits
    _pickAt = 0;
    // timestamp of the last file-picker close — to ignore the Escape that a cancelled picker emits
    _uid = 0;
    // monotonic counter for namespacing list-item sub-control ids
    _ready = Promise.resolve({});
    get ready() {
      return this._ready;
    }
    get title() {
      return this._title;
    }
    get isOpen() {
      return !!this._dlg;
    }
    /** Initialize with field definitions and options. Loads persisted values from GM storage. */
    async init(settings, opts = {}) {
      this._title = opts.title || typeof GM_info != "undefined" && GM_info.script?.name || "Settings";
      this._storageKey = opts.storageKey ?? this._title;
      this._hooks = opts;
      if (opts.menu) try {
        GM_registerMenuCommand(opts.menu === true ? this._title : opts.menu, () => this.open());
      } catch {
      }
      this._define(settings);
      this._ready = this._load().then(() => this.get());
      return this._ready;
    }
    /** Build _fields from raw defs: clone each, normalize showWhen→depends once. Shared by init/reinit. */
    _define(settings) {
      this._fields = {};
      for (const k of oKeys(settings)) {
        const s = this._fields[k] = { ...settings[k] };
        normDep(s);
      }
    }
    /** Hot-swap field definitions, carrying over current live values; re-renders in place if open (keeping the active tab). Full-only. */
    reinit(settings, title) {
      if (true) return;
      const prev = this._vals(!!this._dlg);
      const tabIdx = this._tabs.findIndex((t) => t.btn.classList.contains("on"));
      this._killAll();
      if (title) this._title = title;
      this._define(settings);
      this._overlay(prev);
      if (this._dlg) {
        qa(this._dlg, ".gc-b")[0].replaceWith(this._renderBody());
        const t = qa(this._dlg, ".gc-hd>span")[0];
        if (t) t.textContent = this._title;
        this._tabs[tabIdx]?.btn.click();
        this._evalDepends();
      }
    }
    /** Show the settings dialog, optionally on a specific tab. Returns true if user saved, false if cancelled. */
    async open(tab) {
      if (this._dlg) return false;
      injectCSS();
      const dlg = h("dialog", { class: "gc-p" });
      this._dlg = dlg;
      if (false) {
        const w = this._hooks.width;
        dlg.style.width = typeof w === "number" ? w + "px" : w;
        dlg.style.maxWidth = "95vw";
      }
      if (false) this.setAccent(this._hooks.accent);
      const { promise, resolve } = Promise.withResolvers();
      const dismiss = async () => {
        if (false) {
          const g = this._hooks.onBeforeClose;
          if (g && this._dirty() && await g(this._vals(true)) === false) return;
        }
        this._commitAndClose(false, resolve);
      };
      const saveBtn = h(BUTTON, { class: "gc-bp" }, "Save");
      const form = h("form", { novalidate: true, oninput: (e) => {
        const key = e.target.closest("[id]")?.id;
        const s = key ? this._fields[key] : null;
        if (s) {
          if (false) this._showErr(s);
          this._hooks.onChange?.(key, this._readVal(s));
        }
        this._evalDepends();
      }, onsubmit: async (e) => {
        e.preventDefault();
        const f = e.target;
        if (f.inert) return;
        if (false) {
          const bad = qa(f, ":invalid")[0];
          const t = bad && this._tabs.find((x) => x.pane.contains(bad));
          if (t) this._activate(t.name);
        }
        if (!f.reportValidity()) return;
        f.inert = true;
        try {
          if (false) return;
          if (false) return;
          if (true) {
            this._commitAndClose(true, resolve);
            return;
          }
          this._capture();
          await this._persist();
          saveBtn.textContent = "Saved ✓";
          setTimeout(() => {
            saveBtn.textContent = "Save";
          }, 1500);
        } finally {
          f.inert = false;
        }
      } }, [
        h(T_DIV, { class: "gc-hd" }, [h("span", null, this._title), btn("✕", dismiss, C_IB)]),
        this._renderBody(),
        h(T_DIV, { class: "gc-f" }, [
          false ? this._footerNode() : null,
          h(BUTTON, { type: BUTTON, class: C_IB, title: "Import / Export", onclick: () => this.importExport() }, "⇅"),
          btn("Reset", () => this.reset()),
          btn("Cancel", dismiss),
          saveBtn
        ])
      ]);
      dlg.append(form);
      on(dlg, "cancel", (e) => {
        e.preventDefault();
        if (Date.now() - this._pickAt < 700) return;
        dismiss();
      });
      on(dlg, "click", (e) => {
        if (e.target === dlg) dismiss();
      });
      if (false) {
        this._ac = new AbortController();
        on(window, "beforeunload", (e) => {
          if (this._dirty()) e.preventDefault();
        }, { signal: this._ac.signal });
      }
      doc.body.append(dlg);
      dlg.showModal();
      if (false) this._activate?.(tab);
      this._evalDepends();
      this._mark();
      this._hooks.onOpen?.();
      return promise;
    }
    get(key) {
      if (key != null) {
        const s = this._fields[key];
        return s ? val(s) : void 0;
      }
      return this._vals();
    }
    /** Programmatically set a field value (updates DOM if open). Returns false if the key is unknown or not settable (button / save:false). */
    set(key, val2) {
      const s = this._fields[key];
      if (!s || !canPersist(s)) return false;
      this._setVal(s, val2, key);
      return true;
    }
    /** Get a field's live DOM element (the control, or the radio/multicheck container). Null if closed or unknown key. */
    getElement(key) {
      return this._fields[key]?._el ?? null;
    }
    /** Set the accent color live (any CSS color), or clear it (null → default). Auto-picks black/white text for contrast. Full-only. */
    setAccent(color) {
      if (true) return;
      this._hooks.accent = color ?? void 0;
      const st = this._dlg?.style;
      if (!st) return;
      if (!color) {
        st.removeProperty("--gc-a");
        st.removeProperty("--gc-af");
        return;
      }
      st.setProperty("--gc-a", color);
      const probe = h("span", { style: `color:${color}` });
      doc.body.append(probe);
      const m = getComputedStyle(probe).color.match(/\d+/g);
      probe.remove();
      const [r, g, b] = m ? m.map(Number) : [0, 0, 0];
      st.setProperty("--gc-af", r * 299 + g * 587 + b * 114 > 14e4 ? "#000" : "#fff");
    }
    /** Force the panel's light/dark theme, or follow the OS ("system"). Full-only. */
    setTheme(theme) {
      if (false) this._dlg.style.colorScheme = theme === "system" ? "light dark" : theme;
    }
    /** Merge new props into a field (label, options, disabled, placeholder…) and re-render it in place if open. */
    setField(key, props) {
      const s = this._fields[key];
      if (!s) return;
      Object.assign(s, props);
      if (s._wrap) {
        const old = s._wrap, oldDesc = s._desc;
        this._kill(s);
        const w = this._renderField(key, s);
        old.replaceWith(s._wrap = w);
        if (false) {
          oldDesc?.remove();
          w.parentElement?.append(s._desc);
        }
        this._writeVal(s);
        this._evalDepends();
      }
    }
    /** Persist current values to GM storage. */
    async save() {
      this._mark();
      const j = this._json();
      await gmSet(this._storageKey, j);
      if (false) this._clean = j;
    }
    /** save() + fire the onSave hook. */
    async _persist() {
      await this.save();
      await this._hooks.onSave?.();
      this._mark();
    }
    /** Reset all fields to defaults, update DOM, and persist. */
    async reset() {
      for (const s of oVals(this._fields))
        if (canPersist(s)) {
          s.value = s.default;
          this._writeVal(s);
        }
      this._evalDepends();
      await this.save();
      await this._hooks.onReset?.();
    }
    /**
     * Combined import/export in one prompt: the current settings JSON is shown pre-filled.
     * Copy it to back up, or replace it with new JSON and confirm to import.
     * Returns true if JSON was applied (OK), false if cancelled or the text wasn't valid JSON.
     */
    async importExport() {
      const txt = prompt(this._title, this._json());
      const data = parseObj(txt);
      if (data) {
        this._apply(data);
        await this._persist();
      }
      return !!data;
    }
    /** Close dialog and release all resources. */
    destroy() {
      this._close();
      this._fields = {};
    }
    // ── Private ──
    /** JSON snapshot of values (live or persisted) — shared by dirty baselines, persistence, export. */
    _json(live) {
      return JSON.stringify(this._vals(live));
    }
    /** Snapshot live values as the clean dirty-check baseline (for onBeforeClose). Full-only. */
    _mark() {
      if (false) this._base = this._json(true);
    }
    /** Overlay values from a plain object onto fields by key (reinit + dismiss-revert; full-only). */
    _overlay(o) {
      if (false) {
        for (const [k, s] of oEntries(this._fields)) if (k in o) s.value = o[k];
      }
    }
    /** Tear down every field's control (fire destroy hooks + release refs). */
    _killAll() {
      for (const s of oVals(this._fields)) this._kill(s);
    }
    /** Capture live DOM values back into each field's persisted state. */
    _capture() {
      for (const s of oVals(this._fields)) s.value = this._readVal(s);
    }
    /** True when live values differ from the open-time baseline (onBeforeClose + beforeunload; full-only). */
    _dirty() {
      return false;
    }
    /** Fire a field's destroy hook (custom controls, full) and release its DOM refs. */
    _kill(s) {
      if (false) {
        s._el?._kill?.();
        if (s.destroy && s._el) s.destroy(s._el);
      }
      s._el = s._wrap = s._err = s._desc = null;
    }
    /** Set a field's value (coerced) and reflect it to the DOM (no-op if not mounted). */
    _setVal(s, v, key) {
      s.value = s.type === NUMBER ? toNum(v) : v;
      this._writeVal(s);
      this._evalDepends();
      if (key) this._hooks.onChange?.(key, s.value);
    }
    _vals(live) {
      const o = {};
      for (const [k, s] of oEntries(this._fields))
        if (live) o[k] = this._readVal(s);
        else if (canPersist(s)) o[k] = val(s);
      return o;
    }
    /** Tear down the open dialog (idempotent): destroy hooks, window listeners, DOM node. */
    _close() {
      const d = this._dlg;
      this._dlg = null;
      this._ac?.abort();
      this._ac = this._activate = null;
      this._killAll();
      d?.close();
      d?.remove();
    }
    async _commitAndClose(save, resolve) {
      if (!this._dlg) return;
      if (save) this._capture();
      this._close();
      if (save) await this._persist();
      else if (false) {
        const b = parseObj(this._clean);
        if (b) this._overlay(b);
      }
      this._hooks.onClose?.(save);
      resolve(save);
    }
    async _load() {
      const raw = await gmGet(this._storageKey);
      const stored = parseObj(raw) ?? {};
      for (const [k, s] of oEntries(this._fields))
        s.value = k in stored ? stored[k] : s.default;
      if (false) this._clean = this._json();
    }
    /** Apply present keys from a data object into fields (coerced), updating the DOM if open. */
    _apply(data) {
      for (const [k, s] of oEntries(this._fields))
        if (canPersist(s) && k in data) this._setVal(s, data[k]);
    }
    /** Resolve footerContent (node/string/factory) into a node pinned left of the action buttons, or null. Full-only. */
    _footerNode() {
      if (true) return null;
      let c = this._hooks.footerContent;
      if (typeof c === "function") c = c(this);
      return c == null ? null : h(T_DIV, { style: "margin-right:auto", class: C_H }, c);
    }
    /** Show/hide a field (depends visibility). display:none does NOT bar HTML5 validation,
     *  so hidden controls must be disabled too — otherwise a hidden `required`/`validate`
     *  field could block Save unreachably. The wrap is a <fieldset>, so native `disabled`
     *  does that in one assignment, without touching the controls' own `disabled` attributes
     *  (a per-sub `disabled` inside a list now survives hide/show cycles). */
    _toggle(f, show) {
      const w = f._wrap;
      if (w) {
        disp(w, show);
        w.disabled = !show;
      }
    }
    /** On any change: toggle depends() visibility and refresh computed descriptions. No-op when closed. */
    _evalDepends() {
      if (!this._dlg) return;
      let vals = null;
      const visible = (f) => f.type !== "hidden" && (!f.depends || !!f.depends(vals ??= this._vals(true)));
      for (const s of oVals(this._fields)) {
        if (s.depends) this._toggle(s, visible(s));
        if (false) this._desc(s, vals ??= this._vals(true));
      }
      if (false) {
        let empty = false;
        for (const t of this._tabs) {
          const show = t.fields.some(visible);
          disp(t.btn, show);
          if (!show && t.btn.classList.contains("on")) empty = true;
        }
        if (empty) this._tabs.find((t) => !t.btn.hidden)?.btn.click();
      }
    }
    /** Show or clear a field's inline error message (lazily creates the <div> under the control). Full-only. */
    _showErr(s, msg) {
      if (true) return;
      if (msg) (s._err ??= s._wrap.appendChild(h(T_DIV, { class: C_E }))).textContent = msg;
      else if (s._err) {
        s._err.remove();
        s._err = null;
      }
    }
    /** Run every (visible) field's async/sync validate(); show inline errors. Returns true if all pass. Full-only. */
    async _validate() {
      if (true) return true;
      let ok = true;
      for (const s of oVals(this._fields)) {
        if (!s.validate || !s._el || s._wrap?.hidden) continue;
        const msg = await s.validate(this._readVal(s));
        this._showErr(s, msg || void 0);
        if (msg) ok = false;
      }
      if (!ok) {
        const bad = oVals(this._fields).find((f) => f._err);
        if (bad?.tab) this._activate?.(bad.tab);
      }
      return ok;
    }
    _renderBody() {
      const body = h(T_DIV, { class: "gc-b" });
      this._tabs = [];
      const tabNames = false ? [...new Set(oVals(this._fields).map((s) => s.tab).filter(Boolean))] : [];
      let bar = null;
      if (false) {
        const activate = (n, focus) => {
          if (!tabNames.includes(n)) return;
          for (const t of this._tabs) {
            const on2 = t.name === n;
            t.pane.hidden = !on2;
            t.btn.classList.toggle("on", on2);
            t.btn.tabIndex = on2 ? 0 : -1;
            t.btn.setAttribute("aria-selected", "" + on2);
            if (on2 && focus) t.btn.focus();
          }
        };
        this._activate = activate;
        this._tabs = tabNames.map((n) => ({ name: n, btn: btn(n, () => activate(n)), pane: h(T_DIV, { role: "tabpanel" }), fields: [] }));
        bar = h(T_DIV, { class: "gc-tb", role: "tablist" }, this._tabs.map((t) => (t.btn.setAttribute("role", "tab"), t.btn)));
        on(bar, "keydown", (e) => {
          const i = this._tabs.findIndex((t) => t.btn.classList.contains("on")), n = this._tabs.length;
          const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
          if (j >= 0) {
            e.preventDefault();
            activate(this._tabs[j].name, true);
          }
        });
      }
      let box = body;
      let rowEl = null, rowId;
      let rowDesc = null;
      let curTab = null;
      for (const [key, s] of oEntries(this._fields)) {
        if (s.type === "hidden") continue;
        const tb = false ? this._tabs.find((t) => t.name === s.tab) : void 0;
        const root = tb ? tb.pane : body;
        if (false) {
          curTab = s.tab;
          box = root;
          rowEl = null;
          rowId = void 0;
          rowDesc = null;
        }
        tb?.fields.push(s);
        if (s.section) {
          rowEl = null;
          rowId = void 0;
          rowDesc = null;
          const o = false ? s.section : { title: s.section };
          box = h(
            false ? "details" : T_DIV,
            { class: "gc-sec", open: null },
            h(false ? T_SUM : T_DIV, { class: "gc-st" }, o.title)
          );
          root.append(box);
          if (false) box.append(h(T_DIV, { class: C_H }, o.desc));
        }
        if (false) {
          if (s.row == null) {
            rowEl = null;
            rowDesc = null;
          } else if (s.row !== rowId) {
            box.append(rowEl = h(T_DIV, { class: C_R }));
            rowDesc = null;
          }
          rowId = s.row;
        }
        s._wrap = this._renderField(key, s);
        if (rowEl) rowEl.insertBefore(s._wrap, rowDesc);
        else box.append(s._wrap);
        if (false) {
          rowEl.append(s._desc);
          rowDesc ??= s._desc;
        }
        if (canPersist(s)) this._writeVal(s);
      }
      if (bar) {
        body.append(bar, ...this._tabs.map((t) => t.pane));
        bar.firstChild?.click();
      }
      return body;
    }
    /** Create (lazily) + fill a field's description node, returning it (or null if the field has none).
     *  Used at render (create+fill), on re-render, and by _evalDepends (refill computed text). */
    _desc(s, vals) {
      const d = s.description;
      if (d == null) return null;
      const el = s._desc ??= h("span", { class: C_H });
      el.textContent = false ? d(vals ?? this._vals(true)) : d;
      return el;
    }
    _renderField(key, s) {
      const type = s.type ?? "text";
      if (type === BUTTON)
        return h(T_FS, { class: C_G + " gc-gb", title: s.title }, btn(s.label, () => s.click?.()));
      let input;
      if (false) input = s.render(s);
      else if (type === CB) input = h(T_INPUT, { id: key, type: CB });
      else if (type === "select") {
        const sel = h("select", { id: key, class: C_C, ...s.attrs });
        input = sel;
        this._opts(s, (opts) => sel.replaceChildren(
          ...false ? [h("option", { value: "", disabled: true, selected: true }, s.placeholder)] : [],
          ...normOpts(opts).map(([v, l]) => h("option", { value: v }, l))
        ));
      } else if (false) {
        const rg = h(T_DIV, { id: key, class: "gc-rg" });
        input = rg;
        this._opts(s, (opts) => rg.replaceChildren(...optRows(opts, RADIO, key)));
      } else if (false) {
        const listDiv = h(T_DIV, { class: "gc-mc", onchange: () => mcSummary(input) });
        input = h("details", { id: key }, [h(T_SUM, { class: C_C }), listDiv]);
        this._opts(s, (opts) => listDiv.replaceChildren(...optRows(opts, CB)));
      } else if (type === FILE) {
        const fi = h(T_INPUT, { id: key, type: FILE, accept: s.accept, hidden: true });
        const name = h("span", { class: C_H }, String(val(s) ?? ""));
        const stamp = () => this._pickAt = Date.now();
        on(fi, "cancel", stamp);
        on(fi, "change", () => {
          stamp();
          const f = fi.files?.[0];
          if (f) {
            name.textContent = f.name;
            s.onFile?.(f, (v) => {
              if (!this.set(key, v)) this._setVal(s, v);
            });
          }
        });
        s._el = fi;
        return h(T_FS, { class: C_G, title: s.title }, [
          h(T_DIV, { class: C_R }, [btn(s.label ?? "Choose file…", () => fi.showPicker()), name]),
          fi,
          this._desc(s)
        ]);
      } else if (type === "textarea") input = h("textarea", { id: key, class: C_C, placeholder: s.placeholder, rows: s.rows ?? 3, ...s.attrs });
      else if (false) input = this._renderList(key, s);
      else input = h(T_INPUT, { id: key, type, class: C_C, placeholder: s.placeholder, accept: s.accept, ...s.attrs });
      s._el = input;
      if (false)
        this._attachDatalist(input, s.datalist);
      if (true) applyConstraints(input, s);
      else if (s.disabled && (type === RADIO || type === MULTI)) {
        qa(input, T_INPUT).forEach((i) => i.disabled = true);
        input.style.cssText = "opacity:.5;pointer-events:none";
      }
      const inline = false;
      const lbl = h(T_LABEL, { for: key, class: false ? C_H : null }, s.label);
      const wrap = type === CB ? [ckLabel(input, s.label)] : false ? [input, lbl] : [lbl, input];
      const cls = inline ? C_G + " gc-gi" : C_G;
      return h(T_FS, { class: cls, title: s.title }, [...wrap, this._desc(s)]);
    }
    /** Resolve a field's `options` (static list/map, or a sync/async provider) and paint them
     *  via `fill`. Async providers fill in later, then the field re-applies its stored value
     *  (the extra _writeVal on the sync path is a no-op — _el isn't assigned yet). */
    _opts(s, fill) {
      resolveSrc(s.options, (o) => {
        fill(o ?? []);
        this._writeVal(s);
      });
    }
    /** Wire a (possibly async) suggestion list to a native input via a generated <datalist>. Full-only. */
    _attachDatalist(input, src) {
      if (true) return;
      const id = "gc-dl-" + ++this._uid;
      const dl = h("datalist", { id });
      input.setAttribute("list", id);
      queueMicrotask(() => (input.parentNode ?? doc.body).append(dl));
      resolveSrc(src, (opts) => dl.replaceChildren(...opts.map((o) => h("option", { value: o }))));
    }
    /** Notify listeners that a list field changed, and re-run global depends (the form's
     *  oninput climbs to the inner sub-control id, which isn't a top-level field key). */
    _onListChange(key) {
      if (true) return;
      const s = this._fields[key];
      if (s) this._hooks.onChange?.(key, this._readVal(s));
      this._evalDepends();
    }
    /** Render a `type:"list"` control: a repeatable list of records, each a mini-form built
     *  from `s.item`. The container owns its own read/write (parked on `_read`/`_write`),
     *  so the standard value pipeline (_readVal/_writeVal/dirty/persist) works unchanged. */
    _renderList(key, s) {
      if (true) return null;
      const schema = s.item ?? {};
      const subKeys = oKeys(schema);
      const items = h(T_DIV, { class: "gc-list-items" });
      const paint = () => {
        for (const n of items.children) n._refresh();
        cap();
      };
      const sync = () => {
        paint();
        this._onListChange(key);
      };
      const buildItem = (data) => {
        const ns = "gcli" + ++this._uid;
        const fields = {};
        const body = h(T_DIV, { class: "gc-li-b" });
        let rowEl = null, rowId;
        for (const sk of subKeys) {
          const sub = fields[sk] = { ...schema[sk] };
          normDep(sub);
          sub.value = data && sk in data ? data[sk] : sub.default;
          sub._wrap = this._renderField(ns + "_" + sk, sub);
          this._writeVal(sub);
          if (sub.row == null) rowEl = null;
          else if (sub.row !== rowId) body.append(rowEl = h(T_DIV, { class: C_R }));
          rowId = sub.row;
          (rowEl ?? body).append(sub._wrap);
        }
        const title = h("span", { class: "gc-li-t" });
        const head = h(T_DIV, { class: "gc-li-h" }, title);
        const node = h(T_DIV, { class: "gc-li" }, [head, body]);
        const read = () => {
          const o = {};
          for (const sk of subKeys) o[sk] = this._readVal(fields[sk]);
          return o;
        };
        const refresh = () => {
          const vals = read();
          for (const sk of subKeys) if (fields[sk].depends) this._toggle(fields[sk], !!fields[sk].depends(vals));
          const i = [...items.children].indexOf(node);
          title.textContent = s.itemTitle ? s.itemTitle(vals, i) : "#" + (i + 1);
        };
        node._read = read;
        node._refresh = refresh;
        node._kill = () => {
          for (const sk of subKeys) this._kill(fields[sk]);
        };
        if (s.reorder) head.append(
          btn("↑", () => {
            const p = node.previousElementSibling;
            if (p) {
              items.insertBefore(node, p);
              sync();
            }
          }, C_IB),
          btn("↓", () => {
            const n = node.nextElementSibling;
            if (n) {
              items.insertBefore(n, node);
              sync();
            }
          }, C_IB)
        );
        head.append(btn("✕", () => {
          node._kill();
          node.remove();
          sync();
        }, C_IB + " gc-bd"));
        on(node, "input", () => {
          refresh();
          this._onListChange(key);
        });
        return node;
      };
      const addBtn = btn(s.addLabel ?? "+ Add", () => {
        items.append(buildItem({}));
        sync();
      }, "gc-list-add");
      const cap = () => {
        addBtn.disabled = items.children.length >= (s.max ?? Infinity);
      };
      const wrap = h(T_DIV, { class: "gc-list", id: key }, [items, addBtn]);
      const killItems = () => {
        for (const n of items.children) n._kill();
      };
      wrap._read = () => [...items.children].map((n) => n._read());
      wrap._kill = killItems;
      wrap._write = (arr) => {
        killItems();
        items.replaceChildren(...(Array.isArray(arr) ? arr : []).map((d) => buildItem(d)));
        paint();
      };
      return wrap;
    }
    _writeVal(s) {
      const el = s._el;
      if (!el) return;
      const v = val(s);
      if (false) s.set(el, v);
      else if (false) el._write?.(Array.isArray(v) ? v : []);
      else if (false) {
        const a = Array.isArray(v) ? v.map(String) : [];
        qa(el, T_INPUT).forEach((i) => i.checked = a.includes(i.value));
        mcSummary(el);
      } else if (s.type === CB) el.checked = !!v;
      else if (false) {
        const r = qa(el, `[value="${CSS.escape(String(v))}"]`)[0];
        if (r) r.checked = true;
      } else if (s.type !== FILE) el.value = String(v ?? "");
    }
    _readVal(s) {
      const el = s._el;
      if (!el) return s.value;
      if (false) return s.get(el);
      const type = s.type ?? "text";
      if (false) return el._read?.() ?? [];
      if (false) return Array.from(qa(el, CHK), (i) => i.value);
      if (type === CB) return el.checked;
      if (false) return qa(el, CHK)[0]?.value;
      if (type === FILE) return s.value;
      const v = el.value;
      return type === NUMBER || type === "range" ? toNum(v) : v;
    }
  };

  // src/gmConfig.iife.ts
  globalThis.gmConfig = gmConfig;
})();
