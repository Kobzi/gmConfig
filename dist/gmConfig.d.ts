export type Vals = Record<string, unknown>;
type SecObj = {
    title: string;
    desc?: string;
    collapsible?: boolean;
    collapsed?: boolean;
};
/** A section heading: a plain title string, or an object enabling a description and collapsible behavior. */
export type Section = string | SecObj;
export type FieldTypeName = "text" | "number" | "checkbox" | "textarea" | "select" | "radio" | "multicheck" | "color" | "range" | "file" | "button" | "hidden" | "list" | (string & {});
export interface Field {
    type?: FieldTypeName;
    label?: string;
    default?: unknown;
    /** select / radio / multicheck choices — a list, a value→label map, or a sync/async provider. */
    options?: string[] | Record<string, string> | (() => (string[] | Record<string, string>) | Promise<string[] | Record<string, string>>);
    section?: Section;
    tab?: string;
    row?: string;
    labelPos?: "top" | "left" | "right" | "bottom";
    title?: string;
    /** Static help text under the control, or a function of live values for a live readout. */
    description?: string | ((values: Vals) => string);
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    pattern?: string | RegExp;
    min?: number;
    max?: number;
    step?: number | "any";
    minLength?: number;
    maxLength?: number;
    accept?: string;
    rows?: number;
    /** Native autocomplete suggestions for a text-like input (static list or a sync/async provider). */
    datalist?: string[] | (() => string[] | Promise<string[]>);
    /** Extra attributes spread onto the native control — unlocks anything HTML supports
     *  (autocomplete, inputmode, spellcheck, autocapitalize, size, …) with no per-attr API. */
    attrs?: Record<string, string | number | boolean>;
    /** Show this field only while the predicate returns truthy. Re-evaluated on every change. */
    depends?: (values: Vals) => boolean;
    /** Declarative shorthand for `depends`: visible only when every listed key strictly equals its value. */
    showWhen?: Vals;
    /** Async/sync custom validation. Return an error string to block Save (shown inline), or falsy if valid. */
    validate?: (value: unknown) => string | void | Promise<string | void>;
    /** Exclude from persistence (still rendered, never stored). */
    save?: boolean;
    click?: () => void;
    /** type:"file" — receives the picked File and a setter to persist a processed result. */
    onFile?: (file: File, set: (v: unknown) => void) => void;
    /** Sub-schema for one record: a map of field defs (same Field shape, incl. nested lists). */
    item?: Settings;
    /** Label for the add button (default "+ Add"). */
    addLabel?: string;
    /** Header text for an item, computed from its values + index (default "#N"). */
    itemTitle?: (values: Vals, index: number) => string;
    /** Show ↑/↓ reorder controls on each item. */
    reorder?: boolean;
    /** Build your own control. `get`/`set` default to `el.value`; label/persistence come free. */
    render?: (field: Field & {
        value?: unknown;
    }) => HTMLElement;
    get?: (el: HTMLElement) => unknown;
    set?: (el: HTMLElement, value: unknown) => void;
    /** Cleanup on teardown (dialog close / setField / reinit / destroy): timers, observers, subscriptions. */
    destroy?: (el: HTMLElement) => void;
}
export type Settings = Record<string, Field>;
/** Reusable custom field-type: the control hooks of a field, spreadable onto any field definition. */
export type FieldType = Pick<Field, "render" | "get" | "set" | "destroy">;
export interface Options {
    title?: string;
    storageKey?: string;
    closeOnSave?: boolean;
    onSave?: () => void | Promise<void>;
    onOpen?: () => void;
    onClose?: (saved: boolean) => void;
    onReset?: () => void | Promise<void>;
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
declare class gmConfig {
    /** Identity helper to define a reusable field type with full TS inference — spread onto any field definition. */
    static type(def: FieldType): FieldType;
    private _title;
    private _storageKey;
    private _fields;
    private _hooks;
    private _tabs;
    private _dlg;
    private _ac;
    private _activate;
    private _base;
    private _clean;
    private _pickAt;
    private _uid;
    private _ready;
    get ready(): Promise<Vals>;
    get title(): string;
    get isOpen(): boolean;
    /** Initialize with field definitions and options. Loads persisted values from GM storage. */
    init(settings: Settings, opts?: Options): Promise<Vals>;
    /** Build _fields from raw defs: clone each, normalize showWhen→depends once. Shared by init/reinit. */
    private _define;
    /** Hot-swap field definitions, carrying over current live values; re-renders in place if open (keeping the active tab). Full-only. */
    reinit(settings: Settings, title?: string): void;
    /** Show the settings dialog, optionally on a specific tab. Returns true if user saved, false if cancelled. */
    open(tab?: string): Promise<boolean>;
    /** Get one value by key (optionally typed: `get<string>("name")`), or all persistable values as an object. */
    get<T = unknown>(key: string): T;
    get(): Vals;
    /** Programmatically set a field value (updates DOM if open). Returns false if the key is unknown or not settable (button / save:false). */
    set(key: string, val: unknown): boolean;
    /** Get a field's live DOM element (the control, or the radio/multicheck container). Null if closed or unknown key. */
    getElement(key: string): HTMLElement | null;
    /** Set the accent color live (any CSS color), or clear it (null → default). Auto-picks black/white text for contrast. Full-only. */
    setAccent(color: string | null): void;
    /** Force the panel's light/dark theme, or follow the OS ("system"). Full-only. */
    setTheme(theme: "light" | "dark" | "system"): void;
    /** Merge new props into a field (label, options, disabled, placeholder…) and re-render it in place if open. */
    setField(key: string, props: Partial<Field>): void;
    /** Persist current values to GM storage. */
    save(): Promise<void>;
    /** save() + fire the onSave hook. */
    private _persist;
    /** Reset all fields to defaults, update DOM, and persist. */
    reset(): Promise<void>;
    /**
     * Combined import/export in one prompt: the current settings JSON is shown pre-filled.
     * Copy it to back up, or replace it with new JSON and confirm to import.
     * Returns true if JSON was applied (OK), false if cancelled or the text wasn't valid JSON.
     */
    importExport(): Promise<boolean>;
    /** Close dialog and release all resources. */
    destroy(): void;
    /** JSON snapshot of values (live or persisted) — shared by dirty baselines, persistence, export. */
    private _json;
    /** Snapshot live values as the clean dirty-check baseline (for onBeforeClose). Full-only. */
    private _mark;
    /** Overlay values from a plain object onto fields by key (reinit + dismiss-revert; full-only). */
    private _overlay;
    /** Tear down every field's control (fire destroy hooks + release refs). */
    private _killAll;
    /** Capture live DOM values back into each field's persisted state. */
    private _capture;
    /** True when live values differ from the open-time baseline (onBeforeClose + beforeunload; full-only). */
    private _dirty;
    /** Fire a field's destroy hook (custom controls, full) and release its DOM refs. */
    private _kill;
    /** Set a field's value (coerced) and reflect it to the DOM (no-op if not mounted). */
    private _setVal;
    private _vals;
    /** Tear down the open dialog (idempotent): destroy hooks, window listeners, DOM node. */
    private _close;
    private _commitAndClose;
    private _load;
    /** Apply present keys from a data object into fields (coerced), updating the DOM if open. */
    private _apply;
    /** Resolve footerContent (node/string/factory) into a node pinned left of the action buttons, or null. Full-only. */
    private _footerNode;
    /** Show/hide a field (depends visibility). display:none does NOT bar HTML5 validation,
     *  so hidden controls must be disabled too — otherwise a hidden `required`/`validate`
     *  field could block Save unreachably. The wrap is a <fieldset>, so native `disabled`
     *  does that in one assignment, without touching the controls' own `disabled` attributes
     *  (a per-sub `disabled` inside a list now survives hide/show cycles). */
    private _toggle;
    /** On any change: toggle depends() visibility and refresh computed descriptions. No-op when closed. */
    private _evalDepends;
    /** Show or clear a field's inline error message (lazily creates the <div> under the control). Full-only. */
    private _showErr;
    /** Run every (visible) field's async/sync validate(); show inline errors. Returns true if all pass. Full-only. */
    private _validate;
    private _renderBody;
    /** Create (lazily) + fill a field's description node, returning it (or null if the field has none).
     *  Used at render (create+fill), on re-render, and by _evalDepends (refill computed text). */
    private _desc;
    private _renderField;
    /** Resolve a field's `options` (static list/map, or a sync/async provider) and paint them
     *  via `fill`. Async providers fill in later, then the field re-applies its stored value
     *  (the extra _writeVal on the sync path is a no-op — _el isn't assigned yet). */
    private _opts;
    /** Wire a (possibly async) suggestion list to a native input via a generated <datalist>. Full-only. */
    private _attachDatalist;
    /** Notify listeners that a list field changed, and re-run global depends (the form's
     *  oninput climbs to the inner sub-control id, which isn't a top-level field key). */
    private _onListChange;
    /** Render a `type:"list"` control: a repeatable list of records, each a mini-form built
     *  from `s.item`. The container owns its own read/write (parked on `_read`/`_write`),
     *  so the standard value pipeline (_readVal/_writeVal/dirty/persist) works unchanged. */
    private _renderList;
    private _writeVal;
    private _readVal;
}
export { gmConfig };
