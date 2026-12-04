import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

/*
 * « Nouvelle version disponible » : the page knows the build it comes from (__TARPIN_BUILD__, from public/version.json at build time)
 * and looks at the site's version.json when the tab comes back to the front, and every five minutes. When they differ, a page left
 * open since an older deploy offers to reload. Never during a flight or a replay (quiet): it waits for the menu.
 */
const CHECK_EVERY_MS = 5 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;

export default function VersionNotice({ quiet }: { quiet: boolean }) {
  const [newer, setNewer] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const lastCheck = useRef(0);

  useEffect(() => {
    const mine = __TARPIN_BUILD__.id;
    if (!mine || mine === 'dev') return;
    let alive = true;
    const check = async () => {
      const now = Date.now();
      if (!alive || document.visibilityState !== 'visible' || now - lastCheck.current < MIN_GAP_MS) return;
      lastCheck.current = now;
      try {
        const url = new URL('version.json', document.baseURI);
        url.searchParams.set('t', String(now));
        const res = await fetch(url.href, { cache: 'no-store' });
        if (!res.ok) return;
        const json = (await res.json()) as { id?: unknown };
        if (alive && typeof json.id === 'string' && json.id && json.id !== mine) setNewer(json.id);
      } catch {
        /* offline, or the file is not there: say nothing */
      }
    };
    const onFront = () => {
      if (document.visibilityState === 'visible') void check();
    };
    const first = window.setTimeout(() => void check(), 30 * 1000);
    const every = window.setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onFront);
    window.addEventListener('focus', onFront);
    return () => {
      alive = false;
      window.clearTimeout(first);
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', onFront);
      window.removeEventListener('focus', onFront);
    };
  }, []);

  if (!newer || quiet || dismissed === newer) return null;
  return (
    <div
      role="status"
      data-pad-extra=""
      className="fixed bottom-[max(16px,env(safe-area-inset-bottom))] left-1/2 z-[80] flex w-[min(94vw,520px)] -translate-x-1/2 items-center gap-3 rounded border border-[#ff7a1a]/80 bg-[#091118]/95 px-3.5 py-2.5 text-[#f3efe4] shadow-2xl"
    >
      <RefreshCw className="h-4 w-4 shrink-0 text-[#ff7a1a]" />
      <div className="min-w-0 flex-1">
        <div className="font-display text-lg font-bold uppercase leading-tight tracking-wide">Nouvelle version disponible</div>
        <div className="font-body text-xs text-[#9fb2bf]">Le jeu a été mis à jour depuis l’ouverture de cette page.</div>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="shrink-0 rounded bg-[#ff7a1a] px-3 py-1.5 font-osd text-xs font-bold uppercase tracking-wider text-[#091118] hover:bg-[#ff9447]"
      >
        Recharger
      </button>
      <button
        type="button"
        aria-label="Plus tard"
        title="Plus tard"
        onClick={() => setDismissed(newer)}
        className="shrink-0 rounded border border-[#2b4558] p-1.5 text-[#9fb2bf] hover:text-[#f3efe4]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
