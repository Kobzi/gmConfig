// IIFE entry point — exposes the `gmConfig` class as a global. Shared by BOTH builds:
// full and lite differ only in the esbuild --define:FULL flag (see package.json scripts),
// so userscripts swap builds via the @require URL only.
import { gmConfig } from "./gmConfig";
(globalThis as any).gmConfig = gmConfig;
