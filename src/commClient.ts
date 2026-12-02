/* window.__tarpin.comm (game-src/42-communaute.js) as the shell uses it: the engine's own client of the scores server. Its contract is at
   the head of that file; the types the circuit screens need are in types/communaute.ts. */
import type { CommApi, CommResult } from './types/communaute';
export type { CommApi, CommResult };

/** the engine's client once the engine has booted (null after `waitMs`) */
export async function comm(waitMs = 60000): Promise<CommApi | null> {
  const t0 = Date.now();
  for (;;) {
    const c = (window.__tarpin as unknown as { comm?: CommApi } | undefined)?.comm;
    if (c) return c;
    if (Date.now() - t0 > waitMs) return null;
    await new Promise((r) => window.setTimeout(r, 250));
  }
}
