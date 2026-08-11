// gmConfig — a lightweight settings dialog for userscripts. Native HTML5 inputs, no dependencies.
// Self-contained: helpers below are inlined and size-specialized.
//
// SINGLE SOURCE, TWO BUILDS. The `FULL` compile-time constant (esbuild --define:FULL=true/false)
// selects the build: full keeps everything; lite drops tabs, rows, labelPos, radio, multicheck,
// list, custom controls, validate/inline errors, computed descriptions, async/map options,
// datalist, accent/width/theme, footerContent, onBefore* guards, dirty-tracking/beforeunload,
// reinit, and the localStorage fallback. Every lite-dropped feature sits behind `FULL &&` /
// `if (!FULL) return` guards that esbuild+terser fold away as dead code; unused top-level
// helpers then drop out via tree-shaking. Unused class METHODS are not removed by terser —
// they are gutted to ~10 B stubs by internal guards, which keeps the API shape identical
// across builds (calling reinit() in lite is a harmless no-op, not a crash).

declare const FULL: boolean;  // injected per build by esbuild --define (never defined at runtime)

import SHEET_FULL from "./sheet.gen";  // minified CSS string, generated from sheet.css by `build:css`

// Lite ships its own tiny inline sheet (no tabs/rows/lists/accent/focus polish). The unused
// branch — including the sheet.gen import above — is dead-code-eliminated per build.
const SHEET = FULL ? SHEET_FULL : ".gc-p{color-scheme:light dark;width:clamp(320px,90%,460px);padding:0;border:0;border-radius:6px;box-shadow:0 10px 40px #0005;font:14px/1.5 system-ui,sans-serif}.gc-p>form,.gc-b,.gc-g,.gc-sec{display:flex;flex-direction:column}.gc-sec{gap:10px}.gc-sec:not(:has(.gc-g:not([hidden]))){display:none}.gc-p>form{max-height:85dvh}.gc-hd,.gc-ck,.gc-f{display:flex;align-items:center;gap:8px}.gc-r{display:flex;flex-wrap:wrap;gap:10px}.gc-hd{padding:12px 16px;border-bottom:1px solid;font-weight:700}.gc-hd>span{flex:1}.gc-b{padding:12px 16px;overflow-y:auto;overscroll-behavior:contain;gap:10px}.gc-g{gap:4px;border:0;margin:0;padding:0;min-width:0}.gc-g>label:first-child{font-size:12px;font-weight:600;opacity:.8}.gc-c{width:100%;padding:5px 8px;font:inherit}.gc-c[type=color]{width:42px;padding:2px}.gc-h,.gc-st{font-size:11px;opacity:.6}.gc-st{margin-top:4px;padding:6px 0 2px;border-top:1px solid;font-weight:700;text-transform:uppercase}.gc-f{justify-content:flex-end;padding:10px 16px;border-top:1px solid}.gc-bp{font-weight:600}.gc-ib{padding:0;border:0;background:0 0;cursor:pointer;font-size:16px}.gc-p [hidden]{display:none}";

export type Vals = Record<string, unknown>;

const doc = document;

// Aliases for repeatedly-accessed Object statics. Terser can't shorten `Object.values` itself
// (a property access it must preserve), but a toplevel-mangled const collapses each call site
// to ~1 char. With 8+ `Object.values` / 5+ `Object.entries` uses, this is a real raw-size win.
const oVals = Object.values, oEntries = Object.entries, oKeys = Object.keys;

// DOM micro-helpers. `querySelectorAll` / `addEventListener` are long property names terser
// must preserve at every call site; routing all ~13 querySelector(All) uses and ~7 listener
// hookups through one mangled helper collapses each site to ~1 char. `qa(x, s)[0]` replaces
// single querySelector too (undefined when absent, same as null for our `?.`/truthy checks).
const qa = (el: ParentNode, s: string) => el.querySelectorAll<HTMLInputElement>(s);
const on = (el: EventTarget, ev: string, fn: (e: any) => void, o?: AddEventListenerOptions) => el.addEventListener(ev, fn, o);
const disp = (n: HTMLElement, show: boolean) => n.toggleAttribute("hidden", !show);

// Size-specialized DOM builder, shorn of two branches this library never needs:
// (1) attrs here are always internal object literals (never user-supplied), so `for…in`
// is safe and beats `Object.keys`; (2) only `true` booleans are ever passed, all
// presence-based, so a `toggleAttribute` branch collapses into plain `setAttribute`.
const h = (tag: string, attrs?: Record<string, unknown> | null, children?: unknown): HTMLElement => {
  const el = doc.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null) continue;
    if (k === "class") el.className = v as string;
    else if (typeof v === "function") (el as any)[k] = v;
    else el.setAttribute(k, String(v));
  }
  if (children != null) for (const c of [children].flat()) if (c != null) el.append(c as string | Node);
  return el;
};

/** Normalize `options` (array — or, in full, a label-map) into `[value, label]` pairs. */
const normOpts = (opts: string[] | Record<string, string> = []): [string, string][] =>
  Array.isArray(opts) ? opts.map(v => [String(v), String(v)]) : FULL ? oEntries(opts) : [];

/** Coerce to a number; blank/nullish → NaN (so HTML5 `required` can catch empties).
 *  parseFloat natively covers every guard Number() needed: ""/null/"  " are all NaN. */
const toNum = (v: unknown): number => parseFloat(v as string);

/** Apply HTML5 validation/constraint attributes to a native input element. */
const applyConstraints = (inp: HTMLInputElement, s: Field) => {
  if (s.required) inp.required = true;
  for (const a of ["min", "max", "step", "minLength", "maxLength"] as const) {
    const v = s[a];
    if (v != null) inp.setAttribute(a, String(v));  // setAttribute lowercases names in HTML docs
  }
  if (s.pattern) inp.pattern = s.pattern instanceof RegExp ? s.pattern.source : String(s.pattern);
  if (s.disabled) inp.disabled = true;
  if (s.readonly) inp.readOnly = true;
};

// ─── Types ───────────────────────────────────────────────────────────────────

type SecObj = { title: string; desc?: string; collapsible?: boolean; collapsed?: boolean };
/** A section heading: a plain title string, or an object enabling a description and collapsible behavior. */
export type Section = string | SecObj;

// Known field types — union gives autocomplete + typo-catching while `(string & {})` keeps
// any native HTML5 input type (date, email, url, tel, week, …) valid.
export type FieldTypeName =
  | "text" | "number" | "checkbox" | "textarea" | "select" | "radio"
  | "multicheck" | "color" | "range" | "file" | "button" | "hidden" | "list" | (string & {});

export interface Field {
  // ── Core ──
  type?: FieldTypeName; label?: string; default?: unknown;
  /** select / radio / multicheck choices — a list, a value→label map, or a sync/async provider. */
  options?: string[] | Record<string, string> | (() => (string[] | Record<string, string>) | Promise<string[] | Record<string, string>>);

  // ── Layout ──
  section?: Section;  // group under a heading (string, or { title, desc, collapsible, collapsed })
  tab?: string;           // group into a tab (fields without one render above the bar)
  row?: string;           // place consecutive fields sharing this id on one line
  labelPos?: "top" | "left" | "right" | "bottom";  // label above (default), beside the control, or below it (caption-style)
  title?: string;             // native tooltip on hover
  /** Static help text under the control, or a function of live values for a live readout. */
  description?: string | ((values: Vals) => string);

  // ── Constraints (native HTML5 validation) ──
  placeholder?: string; required?: boolean; disabled?: boolean; readonly?: boolean;
  pattern?: string | RegExp; min?: number; max?: number; step?: number | "any";
  minLength?: number; maxLength?: number; accept?: string; rows?: number;
  /** Native autocomplete suggestions for a text-like input (static list or a sync/async provider). */
  datalist?: string[] | (() => string[] | Promise<string[]>);
  /** Extra attributes spread onto the native control — unlocks anything HTML supports
   *  (autocomplete, inputmode, spellcheck, autocapitalize, size, …) with no per-attr API. */
  attrs?: Record<string, string | number | boolean>;

  // ── Logic ──
  /** Show this field only while the predicate returns truthy. Re-evaluated on every change. */
  depends?: (values: Vals) => boolean;
  /** Declarative shorthand for `depends`: visible only when every listed key strictly equals its value. */
  showWhen?: Vals;
  /** Async/sync custom validation. Return an error string to block Save (shown inline), or falsy if valid. */
  validate?: (value: unknown) => string | void | Promise<string | void>;
  /** Exclude from persistence (still rendered, never stored). */
  save?: boolean;

  // ── Per-type hooks ──
  click?: () => void;  // type:"button" — click handler
  /** type:"file" — receives the picked File and a setter to persist a processed result. */
  onFile?: (file: File, set: (v: unknown) => void) => void;

  // ── List (type:"list") — a repeatable array of records ──
  /** Sub-schema for one record: a map of field defs (same Field shape, incl. nested lists). */
  item?: Settings;
  /** Label for the add button (default "+ Add"). */
  addLabel?: string;
  /** Header text for an item, computed from its values + index (default "#N"). */
  itemTitle?: (values: Vals, index: number) => string;
  /** Show ↑/↓ reorder controls on each item. */
  reorder?: boolean;

  // ── Custom control (the FieldType trio + cleanup) ──
  /** Build your own control. `get`/`set` default to `el.value`; label/persistence come free. */
  render?: (field: Field & { value?: unknown }) => HTMLElement;
  get?: (el: HTMLElement) => unknown;
  set?: (el: HTMLElement, value: unknown) => void;
  /** Cleanup on teardown (dialog close / setField / reinit / destroy): timers, observers, subscriptions. */
  destroy?: (el: HTMLElement) => void;
}
export type Settings = Record<string, Field>;
/** Reusable custom field-type: the control hooks of a field, spreadable onto any field definition. */
export type FieldType = Pick<Field, "render" | "get" | "set" | "destroy">;
export interface Options {
  title?: string; storageKey?: string; closeOnSave?: boolean;
  onSave?: () => void | Promise<void>; onOpen?: () => void;
  onClose?: (saved: boolean) => void; onReset?: () => void | Promise<void>;
  /** Guard fired on Save after native validation, before persisting. Return `false` to block the save. */
  onBeforeSave?: (values: Vals) => boolean | void | Promise<boolean | void>;
  /** Guard fired on dismiss (Cancel / X / Esc / backdrop) only when values changed since open. Return `false` to keep the panel open. */
  onBeforeClose?: (values: Vals) => boolean | void | Promise<boolean | void>;
  /** Footer content shown left of the action buttons: a node, string, or factory. */
  footerContent?: Node | string | ((cfg: gmConfig) => Node | string | null) | null;
  /** Accent color (CSS color). Tints native controls, the active tab, and the Save button. */
  accent?: string;
  /** Panel width (CSS length or px number). Overrides the default clamp(320px,90%,460px). */
  width?: string | number;
  /** Fires on every live field edit (and programmatic `set`). */
  onChange?: (key: string, value: unknown) => void;
  /** Register a userscript menu command that opens this dialog — `true` uses the dialog
   *  title as the label, a string sets a custom one. Replaces the usual
   *  `GM_registerMenuCommand(..., () => cfg.open())` boilerplate. Needs the grant. */
  menu?: boolean | string;
}
// ─── Internal ────────────────────────────────────────────────────────────────

type InternalField = Field & { value?: unknown; _el?: HTMLElement | null; _wrap?: HTMLElement | null; _err?: HTMLElement | null; _desc?: HTMLElement | null };
const CB = "checkbox", RADIO = "radio", FILE = "file", NUMBER = "number", BUTTON = "button", MULTI = "multicheck";  // hoisted: terser mangles each to 1 char
// Tag names passed to h() repeatedly — hoisted so terser mangles each to 1 char (it never dedupes string literals).
const T_DIV = "div", T_INPUT = "input", T_LABEL = "label", T_SUM = "summary", T_FS = "fieldset";
// Class strings reused across the JS (terser never shrinks string contents; a mangled
// const identifier does). Single-use classes stay inline — hoisting them wouldn't pay off.
const C_C = "gc-c", C_G = "gc-g", C_CK = "gc-ck", C_H = "gc-h", C_E = "gc-e", C_IB = "gc-ib", C_R = "gc-r";
const canPersist = (s: InternalField) => s.save !== false && s.type !== BUTTON;
/** Effective value: live state falling back to the field default. */
const val = (s: InternalField) => s.value ?? s.default;
/** Compile a field's `showWhen` map into a `depends` predicate (once). Shared by init + list items. */
const normDep = (s: InternalField) => { if (s.showWhen && !s.depends) { const c = s.showWhen; s.depends = v => oKeys(c).every(x => v[x] === c[x]); } };
/** Shared <button type=button> factory — used for footer actions and `button` fields. */
const btn = (label: unknown, onclick: () => void, cls?: string) => h(BUTTON, { type: BUTTON, class: cls, onclick }, label as string);
/** A `<label class=gc-ck>` wrapping a control + its text — used by checkbox, radio, and multicheck rows. */
const ckLabel = (control: HTMLElement, label: unknown) => h(T_LABEL, { class: C_CK }, [control, label as string]);
/** Build `<label class=gc-ck>` option rows from resolved options (radio/multicheck share this). */
const optRows = (opts: string[] | Record<string, string>, type: string, name?: string) =>
  normOpts(opts).map(([v, l]) => ckLabel(h(T_INPUT, { type, name, value: v }), l));
/** Parse a string/value into a plain settings object, or null if it isn't one. */
const parseObj = (raw: unknown): Vals | null => {
  try {
    const p = typeof raw === "string" ? JSON.parse(raw) : raw;
    return p && typeof p === "object" && !Array.isArray(p) ? p as Vals : null;
  } catch { return null; }
};
/** Resolve a static value or a sync/async provider (full-only), handing the result to `cb`. */
const resolveSrc = (src: unknown, cb: (v: any) => void) => {
  if (!FULL) return cb(src);  // lite: static values only
  const r = typeof src === "function" ? (src as () => unknown)() : src;
  r instanceof Promise ? r.then(cb, () => cb([])) : cb(r);
};

const CHK = "input:checked";  // selector shared by multicheck summary/read + radio read
/** Refresh a multicheck <details>'s summary with the "N/M selected" count. */
const mcSummary = (el: HTMLElement) =>
  qa(el, T_SUM)[0].textContent = `${qa(el, CHK).length}/${qa(el, T_INPUT).length} selected`;

// ─── CSS ─────────────────────────────────────────────────────────────────────
// The stylesheet is authored readably in `sheet.css` and minified at build time into
// `sheet.gen.ts` (see the `build:css` script). Edit sheet.css, never sheet.gen.ts.
//
// Why the panel needs so little CSS — it leans on native browser behavior instead of
// restyling it (do NOT "style over" these): <dialog> (modal/focus-trap/backdrop),
// color-scheme (OS light/dark surface), accent-color (tinted controls), <details>/<summary>
// (disclosure toggle), raw inputs (native pickers), :focus-visible (UA focus heuristics).
// Everything in sheet.css is therefore just layout + the accent feature.

let injected = false;

// Storage: prefer the GM API (cross-page, larger quota); full falls back to localStorage
// when GM storage is unavailable (@grant none, a bookmarklet, a plain page injection).
// No existence guards needed: an undeclared GM throws ReferenceError, a GM without
// getValue throws TypeError — the try/catch routes both to the fallback. Lite is GM-only.
const LS_PREFIX = "gmcfg:";
// `GM!` is a type-only assertion for tsc (ambient GM is `... | undefined`). Runtime stays
// unchanged: a missing GM throws (ReferenceError/TypeError) into the catch → fallback.
// Do NOT "fix" this with `GM?.` — that would return undefined without throwing, silently
// skipping the localStorage fallback.
const gmGet = async (key: string): Promise<unknown> => {
  try { return await GM!.getValue(key); } catch {}
  try { if (FULL) return localStorage.getItem(LS_PREFIX + key); } catch {}
  return null;
};
const gmSet = async (key: string, val: string): Promise<void> => {
  try { await GM!.setValue(key, val); return; } catch {}
  try { if (FULL) localStorage.setItem(LS_PREFIX + key, val); } catch {}
};

// Constructed stylesheet: CSP-immune (style-src governs <style> tags, not CSSOM), so no
// GM_addStyle grant is needed. Falls back to a plain <style> on engines without support.
function injectCSS() {
  if (injected) return;
  injected = true;
  try {
    const ss = new CSSStyleSheet();
    ss.replaceSync(SHEET);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, ss];
  } catch { (doc.head ?? doc.documentElement).append(h("style", null, SHEET)); }
}

// ─── Class ───────────────────────────────────────────────────────────────────

class gmConfig {
  /** Identity helper to define a reusable field type with full TS inference — spread onto any field definition. */
  static type(def: FieldType): FieldType { return def; }

  private _title = "";
  private _storageKey = "";
  private _fields: Record<string, InternalField> = {};
  private _hooks: Options = {};
  // Tab name + button + pane paired with their fields, so an empty tab hides entirely.
  // (Sections need no such bookkeeping: they self-hide via CSS :has() when every field
  // inside is [hidden] — tabs can't, because switching the active tab requires JS.)
  private _tabs: { name: string; btn: HTMLElement; pane: HTMLElement; fields: InternalField[] }[] = [];
  private _dlg: HTMLDialogElement | null = null;
  private _ac: AbortController | null = null;  // scopes window listeners (beforeunload) to the open dialog
  private _activate: ((tab: string, focus?: boolean) => void) | null = null;  // active-tab switcher (set when tabs render)
  private _base = "";  // JSON snapshot of live values at open — gates onBeforeClose (dirty-check)
  private _clean = "";  // JSON snapshot of the last PERSISTED values (load/save) — restored on dismiss to discard edits
  private _pickAt = 0;  // timestamp of the last file-picker close — to ignore the Escape that a cancelled picker emits
  private _uid = 0;     // monotonic counter for namespacing list-item sub-control ids
  private _ready: Promise<Vals> = Promise.resolve({});

  get ready() { return this._ready; }
  get title() { return this._title; }
  get isOpen() { return !!this._dlg; }

  /** Initialize with field definitions and options. Loads persisted values from GM storage. */
  async init(settings: Settings, opts: Options = {}): Promise<Vals> {
    this._title = opts.title || typeof GM_info != "undefined" && GM_info.script?.name || "Settings";
    this._storageKey = opts.storageKey ?? this._title;
    this._hooks = opts;
    // Menu-command shortcut: undeclared GM_registerMenuCommand (missing grant) throws → ignored.
    if (opts.menu) try { GM_registerMenuCommand(opts.menu === true ? this._title : opts.menu, () => this.open()); } catch {}
    this._define(settings);
    this._ready = this._load().then(() => this.get() as Vals);
    return this._ready;
  }

  /** Build _fields from raw defs: clone each, normalize showWhen→depends once. Shared by init/reinit. */
  private _define(settings: Settings) {
    this._fields = {};
    for (const k of oKeys(settings)) {
      const s: InternalField = this._fields[k] = { ...settings[k] };
      normDep(s);
    }
  }

  /** Hot-swap field definitions, carrying over current live values; re-renders in place if open (keeping the active tab). Full-only. */
  reinit(settings: Settings, title?: string) {
    if (!FULL) return;
    const prev = this._vals(!!this._dlg);  // carry live edits when open, else persisted
    const tabIdx = this._tabs.findIndex(t => t.btn.classList.contains("on"));  // remember active tab by index (survives label/lang changes)
    this._killAll();  // tear down old controls before swap (no-op when closed: _kill self-guards on _el)
    if (title) this._title = title;
    this._define(settings);
    this._overlay(prev);  // carry preserved values onto the new field set
    if (this._dlg) {
      qa(this._dlg, ".gc-b")[0].replaceWith(this._renderBody());  // rebuilds _tabs too
      const t = qa(this._dlg, ".gc-hd>span")[0]; if (t) t.textContent = this._title;
      this._tabs[tabIdx]?.btn.click();  // restore the tab the user was on (by index; no-op if gone)
      this._evalDepends();
    }
  }

  /** Show the settings dialog, optionally on a specific tab. Returns true if user saved, false if cancelled. */
  async open(tab?: string): Promise<boolean> {
    if (this._dlg) return false;
    injectCSS();

    const dlg = h("dialog", { class: "gc-p" }) as HTMLDialogElement;
    this._dlg = dlg;
    if (FULL && this._hooks.width != null) { const w = this._hooks.width; dlg.style.width = typeof w === "number" ? w + "px" : w; dlg.style.maxWidth = "95vw"; }  // wider panel opt-in
    if (FULL && this._hooks.accent) this.setAccent(this._hooks.accent);  // apply configured accent
    const { promise, resolve } = Promise.withResolvers<boolean>();
    // Dismiss (Cancel/X/Esc/backdrop): run onBeforeClose (full) only if values changed since open; `false` keeps it open.
    const dismiss = async () => {
      if (FULL) {
        const g = this._hooks.onBeforeClose;
        if (g && this._dirty() && await g(this._vals(true)) === false) return;
      }
      this._commitAndClose(false, resolve);
    };

    const saveBtn = h(BUTTON, { class: "gc-bp" }, "Save") as HTMLButtonElement;  // type=submit (default) → form onsubmit
    const form = h("form", { novalidate: true, oninput: (e: Event) => {
      // Live onChange: climb to the nearest id'd element (field control, or the radio/
      // multicheck container whose inner inputs carry no id). resolve and report.
      const key = (e.target as HTMLElement).closest<HTMLElement>("[id]")?.id;
      const s = key ? this._fields[key] : null;
      if (s) { if (FULL) this._showErr(s); this._hooks.onChange?.(key!, this._readVal(s)); }  // editing clears a stale inline error
      this._evalDepends();  // any edit may flip a depends() predicate
    }, onsubmit: async (e: Event) => {
      e.preventDefault();
      const f = e.target as HTMLFormElement;
      if (f.inert) return;                       // ignore re-entrant submits while an async save is in flight
      // A required/invalid field on an inactive tab can't show its bubble (not focusable).
      // Reveal the tab holding the first invalid control so reportValidity() can anchor to it.
      if (FULL && this._activate) {
        const bad = qa(f, ":invalid")[0];
        const t = bad && this._tabs.find(x => x.pane.contains(bad));
        if (t) this._activate(t.name);
      }
      if (!f.reportValidity()) return;           // native HTML5 constraints first
      f.inert = true;
      try {
        if (FULL && !await this._validate()) return;                          // then async/custom validate() → inline errors
        if (FULL && await this._hooks.onBeforeSave?.(this._vals(true)) === false) return;  // guard may block the save
        if (!FULL || this._hooks.closeOnSave !== false) { this._commitAndClose(true, resolve); return; }  // lite always closes on save
        this._capture();  // _readVal returns s.value when unmounted
        await this._persist();
        saveBtn.textContent = "Saved \u2713";  // brief confirmation (stay-open mode)
        setTimeout(() => { saveBtn.textContent = "Save"; }, 1500);
      } finally { f.inert = false; }
    } }, [
      h(T_DIV, { class: "gc-hd" }, [h("span", null, this._title), btn("\u2715", dismiss, C_IB)]),
      this._renderBody(),
      h(T_DIV, { class: "gc-f" }, [
        FULL ? this._footerNode() : null,
        h(BUTTON, { type: BUTTON, class: C_IB, title: "Import / Export", onclick: () => this.importExport() }, "\u21C5"),
        btn("Reset", () => this.reset()),
        btn("Cancel", dismiss),
        saveBtn,
      ]),
    ]);

    dlg.append(form);
    on(dlg, "cancel", e => { e.preventDefault(); if (Date.now() - this._pickAt < 700) return; dismiss(); });
    on(dlg, "click", e => { if (e.target === dlg) dismiss(); });
    // Warn on browser navigation (link/refresh/close) while there are unsaved edits (full).
    if (FULL) {
      this._ac = new AbortController();
      on(window, "beforeunload", e => { if (this._dirty()) e.preventDefault(); }, { signal: this._ac.signal });
    }
    doc.body.append(dlg);
    dlg.showModal();
    if (FULL && tab) this._activate?.(tab);  // open on a specific tab (falls back to first if unknown)
    this._evalDepends();  // honor initial depends() state before first paint settles
    this._mark();  // dirty baseline for onBeforeClose (stub in lite)
    this._hooks.onOpen?.();
    return promise;
  }

  /** Get one value by key (optionally typed: `get<string>("name")`), or all persistable values as an object. */
  get<T = unknown>(key: string): T;
  get(): Vals;
  get(key?: string | null): unknown {
    if (key != null) { const s = this._fields[key]; return s ? val(s) : undefined; }
    return this._vals();
  }

  /** Programmatically set a field value (updates DOM if open). Returns false if the key is unknown or not settable (button / save:false). */
  set(key: string, val: unknown): boolean {
    const s = this._fields[key];
    if (!s || !canPersist(s)) return false;
    this._setVal(s, val, key);
    return true;
  }

  /** Get a field's live DOM element (the control, or the radio/multicheck container). Null if closed or unknown key. */
  getElement(key: string): HTMLElement | null { return this._fields[key]?._el ?? null; }

  /** Set the accent color live (any CSS color), or clear it (null → default). Auto-picks black/white text for contrast. Full-only. */
  setAccent(color: string | null) {
    if (!FULL) return;
    this._hooks.accent = color ?? undefined;
    const st = this._dlg?.style;
    if (!st) return;
    if (!color) { st.removeProperty("--gc-a"); st.removeProperty("--gc-af"); return; }  // back to sheet defaults
    st.setProperty("--gc-a", color);
    // Resolve to rgb via the browser, then YIQ brightness → readable text color.
    const probe = h("span", { style: `color:${color}` });
    doc.body.append(probe);
    const m = getComputedStyle(probe).color.match(/\d+/g);
    probe.remove();
    const [r, g, b] = m ? m.map(Number) : [0, 0, 0];
    st.setProperty("--gc-af", r * 299 + g * 587 + b * 114 > 14e4 ? "#000" : "#fff");
  }

  /** Force the panel's light/dark theme, or follow the OS ("system"). Full-only. */
  setTheme(theme: "light" | "dark" | "system") {
    if (FULL && this._dlg) this._dlg.style.colorScheme = theme === "system" ? "light dark" : theme;
  }

  /** Merge new props into a field (label, options, disabled, placeholder…) and re-render it in place if open. */
  setField(key: string, props: Partial<Field>) {
    const s = this._fields[key];
    if (!s) return;
    Object.assign(s, props);
    if (s._wrap) {  // open: tear down the old control, then rebuild from the merged def, preserving its value
      const old = s._wrap, oldDesc = s._desc;  // oldDesc may live in the row container (lifted there at render)
      this._kill(s);  // fire destroy hook + clear refs (re-set immediately below)
      const w = this._renderField(key, s);
      old.replaceWith(s._wrap = w);
      if (FULL && s.row != null && s._desc) { oldDesc?.remove(); w.parentElement?.append(s._desc); }  // keep the description full-width below the row
      this._writeVal(s);
      this._evalDepends();
    }
  }

  /** Persist current values to GM storage. */
  async save() {
    this._mark();  // persisting makes current state the clean dirty-check baseline (harmless when closed; open() re-marks)
    const j = this._json();
    await gmSet(this._storageKey, j);
    if (FULL) this._clean = j;  // new persisted baseline (restored if a later edit is dismissed)
  }

  /** save() + fire the onSave hook. */
  private async _persist() {
    await this.save();
    await this._hooks.onSave?.();
    this._mark();  // re-baseline AFTER onSave (it may set() values, e.g. a _lastSave stamp)
  }

  /** Reset all fields to defaults, update DOM, and persist. */
  async reset() {
    for (const s of oVals(this._fields))
      if (canPersist(s)) { s.value = s.default; this._writeVal(s); }  // _writeVal self-guards on _el
    this._evalDepends();  // defaults may change which dependent fields are visible
    await this.save();
    await this._hooks.onReset?.();
  }

  /**
   * Combined import/export in one prompt: the current settings JSON is shown pre-filled.
   * Copy it to back up, or replace it with new JSON and confirm to import.
   * Returns true if JSON was applied (OK), false if cancelled or the text wasn't valid JSON.
   */
  async importExport(): Promise<boolean> {
    const txt = prompt(this._title, this._json());
    const data = parseObj(txt);  // handles Cancel (null) too — non-string input returns null
    if (data) { this._apply(data); await this._persist(); }
    return !!data;
  }

  /** Close dialog and release all resources. */
  destroy() {
    this._close();      // hooks, listeners, dialog DOM (safe when already closed)
    this._fields = {};  // drops all field objects for GC
  }

  // ── Private ──

  /** JSON snapshot of values (live or persisted) — shared by dirty baselines, persistence, export. */
  private _json(live?: boolean) { return JSON.stringify(this._vals(live)); }

  /** Snapshot live values as the clean dirty-check baseline (for onBeforeClose). Full-only. */
  private _mark() { if (FULL) this._base = this._json(true); }

  /** Overlay values from a plain object onto fields by key (reinit + dismiss-revert; full-only). */
  private _overlay(o: Vals) { if (FULL) for (const [k, s] of oEntries(this._fields)) if (k in o) s.value = o[k]; }

  /** Tear down every field's control (fire destroy hooks + release refs). */
  private _killAll() { for (const s of oVals(this._fields)) this._kill(s); }

  /** Capture live DOM values back into each field's persisted state. */
  private _capture() { for (const s of oVals(this._fields)) s.value = this._readVal(s); }

  /** True when live values differ from the open-time baseline (onBeforeClose + beforeunload; full-only). */
  private _dirty() { return FULL && this._json(true) !== this._base; }

  /** Fire a field's destroy hook (custom controls, full) and release its DOM refs. */
  private _kill(s: InternalField) {
    if (FULL) {
      (s._el as any)?._kill?.();  // containers (type:"list") tear down their items' custom controls first
      if (s.destroy && s._el) s.destroy(s._el);
    }
    s._el = s._wrap = s._err = s._desc = null;
  }

  /** Set a field's value (coerced) and reflect it to the DOM (no-op if not mounted). */
  private _setVal(s: InternalField, v: unknown, key?: string) {
    s.value = s.type === NUMBER ? toNum(v) : v;
    this._writeVal(s);  // self-guards on s._el
    this._evalDepends();  // a programmatic change may flip another field's depends()
    if (key) this._hooks.onChange?.(key, s.value);
  }

  private _vals(live?: boolean): Vals {
    const o: Vals = {};
    for (const [k, s] of oEntries(this._fields))
      if (live) o[k] = this._readVal(s);
      else if (canPersist(s)) o[k] = val(s);  // persisted snapshot skips buttons / save:false
    return o;
  }

  /** Tear down the open dialog (idempotent): destroy hooks, window listeners, DOM node. */
  private _close() {
    const d = this._dlg; this._dlg = null;
    this._ac?.abort(); this._ac = this._activate = null;  // remove the beforeunload guard + tab switcher
    this._killAll();                                      // destroy hooks + ref release
    d?.close(); d?.remove();
  }

  private async _commitAndClose(save: boolean, resolve: (v: boolean) => void) {
    if (!this._dlg) return;
    if (save) this._capture();  // pull live DOM values into persisted state before teardown
    this._close();
    if (save) await this._persist();
    else if (FULL) { const b = parseObj(this._clean); if (b) this._overlay(b); }  // dismiss → discard in-memory edits (revert to the last persisted state)
    this._hooks.onClose?.(save);
    resolve(save);
  }

  private async _load() {
    const raw = await gmGet(this._storageKey);
    const stored = parseObj(raw) ?? {};
    for (const [k, s] of oEntries(this._fields))
      s.value = k in stored ? stored[k] : s.default;  // stored is a clean object from parseObj
    if (FULL) this._clean = this._json();  // remember the persisted state to restore on dismiss
  }

  /** Apply present keys from a data object into fields (coerced), updating the DOM if open. */
  private _apply(data: Vals) {
    for (const [k, s] of oEntries(this._fields))
      if (canPersist(s) && k in data) this._setVal(s, data[k]);
  }

  /** Resolve footerContent (node/string/factory) into a node pinned left of the action buttons, or null. Full-only. */
  private _footerNode(): HTMLElement | null {
    if (!FULL) return null;
    let c = this._hooks.footerContent;
    if (typeof c === "function") c = c(this);
    return c == null ? null : h(T_DIV, { style: "margin-right:auto", class: C_H }, c);  // append() takes string|Node
  }

  /** Show/hide a field (depends visibility). display:none does NOT bar HTML5 validation,
   *  so hidden controls must be disabled too — otherwise a hidden `required`/`validate`
   *  field could block Save unreachably. The wrap is a <fieldset>, so native `disabled`
   *  does that in one assignment, without touching the controls' own `disabled` attributes
   *  (a per-sub `disabled` inside a list now survives hide/show cycles). */
  private _toggle(f: InternalField, show: boolean) {
    const w = f._wrap as HTMLFieldSetElement;
    if (w) { disp(w, show); w.disabled = !show; }
  }

  /** On any change: toggle depends() visibility and refresh computed descriptions. No-op when closed. */
  private _evalDepends() {
    if (!this._dlg) return;
    let vals: Vals | null = null;
    const visible = (f: InternalField) => f.type !== "hidden" && (!f.depends || !!f.depends(vals ??= this._vals(true)));
    for (const s of oVals(this._fields)) {
      if (s.depends) this._toggle(s, visible(s));  // _toggle self-guards on _wrap
      if (FULL && typeof s.description === "function") this._desc(s, vals ??= this._vals(true));
    }
    // Hide a tab button + pane when every field on it is hidden; if the active
    // tab just became empty, switch to the first tab that still has fields.
    if (FULL && this._tabs.length) {
      let empty = false;  // did the active tab just lose its last visible field?
      for (const t of this._tabs) {
        const show = t.fields.some(visible);
        disp(t.btn, show);
        if (!show && t.btn.classList.contains("on")) empty = true;
      }
      // switch to the first tab whose button stayed visible (disp() above set btn.hidden)
      if (empty) this._tabs.find(t => !t.btn.hidden)?.btn.click();
    }
  }

  /** Show or clear a field's inline error message (lazily creates the <div> under the control). Full-only. */
  private _showErr(s: InternalField, msg?: string) {
    if (!FULL || !s._wrap) return;
    if (msg) (s._err ??= s._wrap.appendChild(h(T_DIV, { class: C_E }))).textContent = msg;
    else if (s._err) { s._err.remove(); s._err = null; }
  }

  /** Run every (visible) field's async/sync validate(); show inline errors. Returns true if all pass. Full-only. */
  private async _validate(): Promise<boolean> {
    if (!FULL) return true;
    let ok = true;
    for (const s of oVals(this._fields)) {
      if (!s.validate || !s._el || s._wrap?.hidden) continue;  // skip unset + depends-hidden
      const msg = await s.validate(this._readVal(s));
      this._showErr(s, msg || undefined);
      if (msg) ok = false;
    }
    // Mirror the native-validation behavior: reveal the tab holding the first inline error,
    // otherwise an error on an inactive tab blocks Save invisibly.
    if (!ok) { const bad = oVals(this._fields).find(f => f._err); if (bad?.tab) this._activate?.(bad.tab); }
    return ok;
  }

  private _renderBody(): HTMLElement {
    const body = h(T_DIV, { class: "gc-b" });
    this._tabs = [];  // rebuilt below; lets _evalDepends hide a tab when all its fields are hidden
    // Tabs (full-only): collect ordered unique tab names; one {name, btn, pane, fields} record
    // each — the single source for activation, keyboard nav, field routing, emptiness checks.
    const tabNames = FULL ? [...new Set(oVals(this._fields).map(s => s.tab).filter(Boolean) as string[])] : [];
    let bar: HTMLElement | null = null;
    if (FULL && tabNames.length) {
      const activate = (n: string, focus?: boolean) => {
        if (!tabNames.includes(n)) return;          // ignore unknown tab names (e.g. open("Bad"))
        for (const t of this._tabs) {
          const on = t.name === n;
          t.pane.hidden = !on;
          t.btn.classList.toggle("on", on);
          t.btn.tabIndex = on ? 0 : -1;             // roving tabindex (ARIA tab pattern)
          t.btn.setAttribute("aria-selected", "" + on);
          if (on && focus) t.btn.focus();
        }
      };
      this._activate = activate;  // submit-validation reveals an invalid field's tab via this
      this._tabs = tabNames.map(n => ({ name: n, btn: btn(n, () => activate(n)), pane: h(T_DIV, { role: "tabpanel" }), fields: [] }));
      bar = h(T_DIV, { class: "gc-tb", role: "tablist" }, this._tabs.map(t => (t.btn.setAttribute("role", "tab"), t.btn)));
      // Keyboard nav: ←/→ cycle, Home/End jump to first/last.
      on(bar, "keydown", e => {
        const i = this._tabs.findIndex(t => t.btn.classList.contains("on")), n = this._tabs.length;
        const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n
          : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
        if (j >= 0) { e.preventDefault(); activate(this._tabs[j].name, true); }
      });
    }
    let box: HTMLElement = body;  // section container (collapsible <details> or current pane/body)
    let rowEl: HTMLElement | null = null, rowId: string | undefined;  // active side-by-side row container + its id
    let rowDesc: HTMLElement | null = null;  // first description lifted into the current row — controls insert before it, so descs stay at the end
    let curTab: string | undefined | null = null;  // tracks tab changes to reset section/row context
    for (const [key, s] of oEntries(this._fields)) {
      if (s.type === "hidden") continue;  // value lives in s.value; no DOM element needed
      const tb = FULL && s.tab ? this._tabs.find(t => t.name === s.tab) : undefined;
      const root = tb ? tb.pane : body;  // tabbed fields nest into their pane; untabbed into body
      if (FULL && s.tab !== curTab) { curTab = s.tab; box = root; rowEl = null; rowId = undefined; rowDesc = null; }  // new tab → reset section/row context
      tb?.fields.push(s);  // record field for tab-emptiness check
      if (s.section) {
        rowEl = null; rowId = undefined; rowDesc = null;  // a heading breaks any open row
        const o = FULL && typeof s.section != "string" ? s.section as SecObj : { title: s.section as string };  // object sections (desc/collapsible) are full-only
        // Section container (<details> when collapsible, plain <div> otherwise). Fields nest
        // INSIDE it, so CSS :has() can auto-hide the whole section — title, desc and all —
        // once every field in it is depends-hidden. No JS bookkeeping needed.
        box = h(FULL && o.collapsible ? "details" : T_DIV, { class: "gc-sec", open: FULL && o.collapsible && !o.collapsed || null },
          h(FULL && o.collapsible ? T_SUM : T_DIV, { class: "gc-st" }, o.title));
        root.append(box);
        if (FULL && o.desc) box.append(h(T_DIV, { class: C_H }, o.desc));  // reuses hint style; hides with the section
      }
      // Rows (full-only): group consecutive same-`row` fields into one flex-wrap container.
      if (FULL) {
        if (s.row == null) { rowEl = null; rowDesc = null; }
        else if (s.row !== rowId) { box.append(rowEl = h(T_DIV, { class: C_R })); rowDesc = null; }
        rowId = s.row;
      }
      s._wrap = this._renderField(key, s);
      if (rowEl) rowEl.insertBefore(s._wrap, rowDesc);  // controls go before any lifted descriptions (rowDesc = anchor, null → append)
      else box.append(s._wrap);
      if (FULL && rowEl && s._desc) { rowEl.append(s._desc); rowDesc ??= s._desc; }  // lift the description onto its own full-width line at the end of the row
      if (canPersist(s)) this._writeVal(s);
    }
    if (bar) { body.append(bar, ...this._tabs.map(t => t.pane)); (bar.firstChild as HTMLButtonElement)?.click(); }  // mount bar+panes, open first tab
    return body;
  }

  /** Create (lazily) + fill a field's description node, returning it (or null if the field has none).
   *  Used at render (create+fill), on re-render, and by _evalDepends (refill computed text). */
  private _desc(s: InternalField, vals?: Vals): HTMLElement | null {
    const d = s.description;
    if (d == null) return null;
    const el = s._desc ??= h("span", { class: C_H });
    el.textContent = FULL && typeof d === "function" ? d(vals ?? this._vals(true)) : d as string;  // computed descriptions are full-only
    return el;
  }

  private _renderField(key: string, s: InternalField): HTMLElement {
    const type = s.type ?? "text";
    if (type === BUTTON)  // standalone action; no label/value — reuses the shared btn() factory
      return h(T_FS, { class: C_G + " gc-gb", title: s.title }, btn(s.label, () => s.click?.()));
    let input: HTMLElement;
    if (FULL && s.render) input = s.render(s);  // custom control — flows through the standard label/desc/title wrap
    else if (type === CB) input = h(T_INPUT, { id: key, type: CB });
    else if (type === "select") {
      const sel = h("select", { id: key, class: C_C, ...s.attrs });
      input = sel;
      this._opts(s, opts => sel.replaceChildren(
        ...(FULL && s.placeholder ? [h("option", { value: "", disabled: true, selected: true }, s.placeholder)] : []),
        ...normOpts(opts).map(([v, l]) => h("option", { value: v }, l)),
      ));
    }
    else if (FULL && type === RADIO) {
      const rg = h(T_DIV, { id: key, class: "gc-rg" });
      input = rg;
      this._opts(s, opts => rg.replaceChildren(...optRows(opts, RADIO, key)));
    }
    else if (FULL && type === MULTI) {  // <details> dropdown of checkboxes; summary (styled like a control) shows N/M selected
      const listDiv = h(T_DIV, { class: "gc-mc", onchange: () => mcSummary(input) });
      input = h("details", { id: key }, [h(T_SUM, { class: C_C }), listDiv]);
      this._opts(s, opts => listDiv.replaceChildren(...optRows(opts, CB)));
    }
    else if (type === FILE) {  // hidden native input + styled trigger button + filename readout
      const fi = h(T_INPUT, { id: key, type: FILE, accept: s.accept, hidden: true }) as HTMLInputElement;
      const name = h("span", { class: C_H }, String(val(s) ?? ""));
      // Stamp on the picker's CLOSE (cancel or change) — the dialog's matching Escape lands right
      // after, so the cancel handler can ignore it. (Stamping on open would expire if the user
      // browsed the picker for a while before cancelling.)
      const stamp = () => this._pickAt = Date.now();
      on(fi, "cancel", stamp);
      on(fi, "change", () => {
        stamp();
        const f = fi.files?.[0];
        // set() handles top-level fields; a list sub-field's key is namespaced (not in _fields),
        // so fall back to writing the sub-field directly — its value persists via the list's _read.
        if (f) { name.textContent = f.name; s.onFile?.(f, v => { if (!this.set(key, v)) this._setVal(s, v); }); }
      });
      s._el = fi;  // value tracking points at the native input
      return h(T_FS, { class: C_G, title: s.title }, [
        h(T_DIV, { class: C_R }, [btn(s.label ?? "Choose file\u2026", () => fi.showPicker()), name]),
        fi,
        this._desc(s),
      ]);
    }
    else if (type === "textarea") input = h("textarea", { id: key, class: C_C, placeholder: s.placeholder, rows: s.rows ?? 3, ...s.attrs });
    else if (FULL && type === "list") input = this._renderList(key, s);  // repeatable array of records (self-managed read/write)
    else input = h(T_INPUT, { id: key, type, class: C_C, placeholder: s.placeholder, accept: s.accept, ...s.attrs });
    s._el = input;
    if (FULL && s.datalist && ["text", "search", "url", "tel", "email", NUMBER].includes(type))
      this._attachDatalist(input as HTMLInputElement, s.datalist);
    if (!(FULL && (s.render || type === RADIO || type === MULTI || type === "list"))) applyConstraints(input as HTMLInputElement, s);  // custom/radio/multicheck/list have no single native control
    else if (s.disabled && (type === RADIO || type === MULTI)) {  // no single native control to carry `disabled` → grey the group + bar its inputs
      qa(input, T_INPUT).forEach(i => i.disabled = true);
      input.style.cssText = "opacity:.5;pointer-events:none";
    }

    // labelPos (full-only): "left"/"right" → label beside the control (gc-gi); "bottom" → under
    // it, styled as a caption (reuses the hint class — no extra CSS). "right"/"bottom" put the
    // control first. Inline layout is not meaningful for a checkbox (its label already
    // sits beside the box), so it falls back to the default.
    const inline = FULL && (s.labelPos === "left" || s.labelPos === "right") && type !== CB;
    const lbl = h(T_LABEL, { for: key, class: FULL && s.labelPos === "bottom" ? C_H : null }, s.label);
    const wrap = type === CB ? [ckLabel(input, s.label)]
      : FULL && (s.labelPos === "right" || s.labelPos === "bottom") ? [input, lbl]  // type !== CB here (CB took the first branch)
      : [lbl, input];
    const cls = inline ? C_G + " gc-gi" : C_G;
    return h(T_FS, { class: cls, title: s.title }, [...wrap, this._desc(s)]);
  }

  /** Resolve a field's `options` (static list/map, or a sync/async provider) and paint them
   *  via `fill`. Async providers fill in later, then the field re-applies its stored value
   *  (the extra _writeVal on the sync path is a no-op — _el isn't assigned yet). */
  private _opts(s: InternalField, fill: (opts: string[] | Record<string, string>) => void) {
    resolveSrc(s.options, o => { fill((o ?? []) as string[] | Record<string, string>); this._writeVal(s); });
  }

  /** Wire a (possibly async) suggestion list to a native input via a generated <datalist>. Full-only. */
  private _attachDatalist(input: HTMLInputElement, src: string[] | (() => string[] | Promise<string[]>)) {
    if (!FULL) return;
    const id = "gc-dl-" + ++this._uid;
    const dl = h("datalist", { id });
    input.setAttribute("list", id);
    // The input has no parent yet at render time; park the <datalist> beside it once mounted
    // (scoped to the same subtree, so it's torn down with the field — no orphan leak).
    queueMicrotask(() => (input.parentNode ?? doc.body).append(dl));
    resolveSrc(src, (opts: string[]) => dl.replaceChildren(...opts.map(o => h("option", { value: o }))));
  }

  /** Notify listeners that a list field changed, and re-run global depends (the form's
   *  oninput climbs to the inner sub-control id, which isn't a top-level field key). */
  private _onListChange(key: string) {
    if (!FULL) return;
    const s = this._fields[key];
    if (s) this._hooks.onChange?.(key, this._readVal(s));
    this._evalDepends();
  }

  /** Render a `type:"list"` control: a repeatable list of records, each a mini-form built
   *  from `s.item`. The container owns its own read/write (parked on `_read`/`_write`),
   *  so the standard value pipeline (_readVal/_writeVal/dirty/persist) works unchanged. */
  private _renderList(key: string, s: InternalField): HTMLElement {
    if (!FULL) return null as never;  // unreachable in lite (call site is FULL-gated); guts the body
    const schema = s.item ?? {};
    const subKeys = oKeys(schema);
    const items = h(T_DIV, { class: "gc-list-items" });
    // paint: refresh every item (headers, indexes, showWhen) + re-check the add-button cap.
    const paint = () => { for (const n of items.children) (n as any)._refresh(); cap(); };
    const sync = () => { paint(); this._onListChange(key); };

    // Build one record's controls. Each sub-field is a throwaway InternalField reusing the
    // standard renderer; ids are namespaced so duplicate keys across items never collide.
    const buildItem = (data: Vals): HTMLElement => {
      const ns = "gcli" + ++this._uid;
      const fields: Record<string, InternalField> = {};
      const body = h(T_DIV, { class: "gc-li-b" });
      let rowEl: HTMLElement | null = null, rowId: string | undefined;
      for (const sk of subKeys) {
        const sub: InternalField = fields[sk] = { ...schema[sk] };
        normDep(sub);
        sub.value = data && sk in data ? data[sk] : sub.default;
        sub._wrap = this._renderField(ns + "_" + sk, sub);
        this._writeVal(sub);
        if (sub.row == null) rowEl = null;                                            // ungrouped → own line
        else if (sub.row !== rowId) body.append(rowEl = h(T_DIV, { class: C_R }));  // new row group
        rowId = sub.row;
        (rowEl ?? body).append(sub._wrap);
      }
      const title = h("span", { class: "gc-li-t" });
      const head = h(T_DIV, { class: "gc-li-h" }, title);
      const node = h(T_DIV, { class: "gc-li" }, [head, body]);

      const read = (): Vals => { const o: Vals = {}; for (const sk of subKeys) o[sk] = this._readVal(fields[sk]); return o; };
      // Re-eval each sub-field's showWhen against this record's values, and refresh the header.
      const refresh = () => {
        const vals = read();
        for (const sk of subKeys) if (fields[sk].depends) this._toggle(fields[sk], !!fields[sk].depends!(vals));
        const i = [...items.children].indexOf(node);
        title.textContent = s.itemTitle ? s.itemTitle(vals, i) : "#" + (i + 1);
      };
      (node as any)._read = read;
      (node as any)._refresh = refresh;
      // Tear down this record's controls (custom destroy hooks, incl. nested lists) —
      // fired on item removal, list rewrite, and dialog close (via _kill's container chain).
      // Reuses the class-level _kill (same hook chain; the ref-nulling is fine on teardown).
      (node as any)._kill = () => { for (const sk of subKeys) this._kill(fields[sk]); };

      if (s.reorder) head.append(
        btn("\u2191", () => { const p = node.previousElementSibling; if (p) { items.insertBefore(node, p); sync(); } }, C_IB),
        btn("\u2193", () => { const n = node.nextElementSibling; if (n) { items.insertBefore(n, node); sync(); } }, C_IB),
      );
      head.append(btn("\u2715", () => { (node as any)._kill(); node.remove(); sync(); }, C_IB + " gc-bd"));

      // `input` alone suffices (native controls, incl. checkbox/select/file, all emit it) and
      // matches the top-level form's oninput; a second `change` listener would double-fire
      // refresh + the onChange hook on every edit.
      on(node, "input", () => { refresh(); this._onListChange(key); });
      return node;
    };

    const addBtn = btn(s.addLabel ?? "+ Add", () => { items.append(buildItem({})); sync(); }, "gc-list-add") as HTMLButtonElement;
    // `max` on a list field caps the item count (the add button disables at the cap).
    const cap = () => { addBtn.disabled = items.children.length >= (s.max ?? Infinity); };
    const wrap = h(T_DIV, { class: "gc-list", id: key }, [items, addBtn]);
    const killItems = () => { for (const n of items.children) (n as any)._kill(); };
    (wrap as any)._read = (): Vals[] => [...items.children].map(n => (n as any)._read());
    (wrap as any)._kill = killItems;  // lets the class-level _kill chain reach item sub-controls
    (wrap as any)._write = (arr: unknown) => {
      killItems();
      items.replaceChildren(...(Array.isArray(arr) ? arr : []).map(d => buildItem(d as Vals)));
      paint();
    };
    return wrap;
  }

  private _writeVal(s: InternalField) {
    const el = s._el as HTMLInputElement;  // _el IS the control for native fields; a container for radio/multicheck/custom
    if (!el) return;
    const v = val(s);
    if (FULL && s.set) s.set(el, v);  // custom control — author-owned write (render/get/set trio)
    else if (FULL && s.type === "list") (el as any)._write?.(Array.isArray(v) ? v : []);
    else if (FULL && s.type === MULTI) { const a = Array.isArray(v) ? v.map(String) : []; qa(el, T_INPUT).forEach(i => i.checked = a.includes(i.value)); mcSummary(el); }
    else if (s.type === CB) el.checked = !!v;
    else if (FULL && s.type === RADIO) { const r = qa(el, `[value="${CSS.escape(String(v))}"]`)[0]; if (r) r.checked = true; }
    else if (s.type !== FILE) el.value = String(v ?? "");  // file inputs are read-only; value lives in s.value
  }

  private _readVal(s: InternalField): unknown {
    const el = s._el as HTMLInputElement;
    if (!el) return s.value;
    if (FULL && s.get) return s.get(el);  // custom control — author-owned read (render/get/set trio)
    const type = s.type ?? "text";
    if (FULL && type === "list") return (el as any)._read?.() ?? [];
    if (FULL && type === MULTI) return Array.from(qa(el, CHK), i => i.value);
    if (type === CB) return el.checked;
    if (FULL && type === RADIO) return qa(el, CHK)[0]?.value;
    if (type === FILE) return s.value;  // processed result set via onFile, not the fakepath
    const v = el.value;  // covers text/select/textarea/number/range/etc.
    return (type === NUMBER || type === "range") ? toNum(v) : v;
  }
}

export { gmConfig };
