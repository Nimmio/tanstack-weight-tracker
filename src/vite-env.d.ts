/// <reference types="vite/client" />

/**
 * App version read from package.json and injected at build time by Vite's
 * `define`. Vitest does not apply `define`, so runtime code treats it as
 * optional and falls back to `"dev"`.
 */
declare const __APP_VERSION__: string | undefined;
