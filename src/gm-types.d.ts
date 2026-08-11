/**
 * Ambient type declarations for GM_* APIs used by gmConfig.
 * Provided by the userscript engine (Tampermonkey/Violentmonkey) at runtime.
 */

declare const GM_info: { script: { name: string } } | undefined;

// Methods declared non-optional on purpose: the code calls them inside try/catch (a GM
// without getValue throws TypeError → storage fallback), so optionality would only force
// pointless `!` noise at every call site while adding zero runtime safety.
declare const GM: {
  getValue(key: string): Promise<unknown>;
  setValue(key: string, value: unknown): Promise<void>;
} | undefined;

declare function GM_setValue(key: string, value: unknown): void;
declare function GM_getValue(key: string, defaultValue?: unknown): unknown;

declare function GM_registerMenuCommand(label: string, fn: () => void): string | number;
declare function GM_unregisterMenuCommand(id: string | number): void;

declare function GM_addStyle(css: string): HTMLStyleElement | void;

declare function GM_addValueChangeListener(
  key: string,
  fn: (key: string, oldVal: unknown, newVal: unknown, remote: boolean) => void
): string | number;
declare function GM_removeValueChangeListener(id: string | number): void;

/** Build-generated CSS string module (from sheet.css via `npm run build:css`). */
declare module "*/sheet.gen" {
  const css: string;
  export default css;
}
