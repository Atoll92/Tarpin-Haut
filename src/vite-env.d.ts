/// <reference types="vite/client" />

declare module '/tarpin-engine.js' {
  const _default: Record<string, unknown>;
  export default _default;
}

/** The build this page comes from (scripts/build-game.mjs writes public/version.json, vite.config.ts reads it back). id 'dev' when not built. */
declare const __TARPIN_BUILD__: { id: string; commit: string; date: string };
