/* The scores server, as the shell sees it. VITE_API_BASE at build (e.g. https://46-62-226-166.sslip.io) sends './api/…' there; without it
   the API is asked beside the page (npm run dev, or the site served by server.ts), except on GitHub Pages, which has none.
   Two kinds of failure are kept apart (review of 2 December 2026):
     offline  no server: the network failed, a timeout, a 404 that is not the server's JSON (GitHub Pages), a 5xx: the shell falls back
              to what the device keeps;
     refused  the server answered no (403, 409, 422, 429…): nothing is pretended, the player is told why, and nothing is lost.
   A POST also carries what the engine adds (window.__tarpin.apiExtras: the device key, the replay sample of a race). */

const API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');
// the engine's own client (game-src/42-communaute.js) reads the same address
(window as unknown as { TARPIN_API_BASE?: string }).TARPIN_API_BASE = API_BASE;

type ApiExtras = { apiExtras?: (path: string) => Record<string, unknown> | null };

/** AbortSignal.timeout is missing before Safari 16 (iOS 15) */
function timeoutSignal(ms: number): { signal?: AbortSignal; done: () => void } {
  if (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as { timeout?: unknown }).timeout === 'function') return { signal: AbortSignal.timeout(ms), done: () => {} };
  if (typeof AbortController === 'function') {
    const c = new AbortController();
    const t = window.setTimeout(() => c.abort(), ms);
    return { signal: c.signal, done: () => window.clearTimeout(t) };
  }
  return { done: () => {} };
}

function resolve(url: string): string | null {
  if (!url.startsWith('./api/')) return url;
  if (API_BASE) return `${API_BASE}/api/${url.slice(6)}`;
  if (/\.github\.io$/i.test(location.hostname)) return null;
  return url;
}

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; offline: true; status?: number }
  | { ok: false; offline: false; status: number; code: string; message: string; data: Record<string, unknown> };

/** a call to the API (or any JSON file): ok, offline, or refused with the server's French message */
export async function apiCall<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const target = resolve(url);
  if (!target) return { ok: false, offline: true };
  let req = init;
  if (url.startsWith('./api/') && req?.method && req.method !== 'GET' && typeof req.body === 'string') {
    const extras = (window.__tarpin as unknown as ApiExtras | undefined)?.apiExtras?.(target);
    if (extras) req = { ...req, body: JSON.stringify({ ...extras, ...JSON.parse(req.body) }) };
  }
  const t = timeoutSignal(10000);
  let res: Response;
  try {
    res = await fetch(target, { ...req, signal: req?.signal ?? t.signal });
  } catch {
    return { ok: false, offline: true };
  } finally {
    t.done();
  }
  let data: unknown = null;
  try { if ((res.headers.get('content-type') || '').includes('application/json')) data = await res.json(); } catch { data = null; }
  if (res.ok && data !== null) return { ok: true, status: res.status, data: data as T };
  if (data === null || typeof data !== 'object' || res.status >= 500) return { ok: false, offline: true, status: res.status };
  const body = data as Record<string, unknown>;
  return { ok: false, offline: false, status: res.status, code: String(body.code || ''), message: String(body.error || refusalText(res.status)), data: body };
}

/** GET for the boards and files: the data, or null (offline or refused: the shell shows what the device has) */
export async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<T | null> {
  const r = await apiCall<T>(url, init);
  return r.ok ? r.data : null;
}

/** POST JSON */
export function apiPost<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  return apiCall<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

export function refusalText(status: number, code = ''): string {
  if (code === 'autre-appareil' || (status === 403 && !code)) return 'Ce pilote appartient à un autre appareil : liez cet appareil depuis « Mes données ».';
  if (code === 'efface') return 'Ce pilote a été effacé.';
  if (status === 422) return 'Temps refusé par le contrôle du serveur.';
  if (status === 409) return 'Ce vol n’est pas celui du défi du jour : il reste sur cet appareil.';
  if (status === 429) return 'Trop de requêtes : vos chiffres partiront au prochain envoi.';
  return 'Refusé par le serveur.';
}

/* a short message for the player (AvisServeur.tsx shows it) */
export function avis(message: string, tone: 'info' | 'refus' = 'refus'): void {
  window.dispatchEvent(new CustomEvent('tarpin:avis-serveur', { detail: { message, tone } }));
}

/* ---- the tally sync (tarpin:player-sync): a refusal keeps the tallies for the next sync */
type Comm = { restoreSync?: (d: unknown) => void; adopt?: (id: string, name?: string) => void };
const comm = () => (window.__tarpin as unknown as { comm?: Comm } | undefined)?.comm;
let lastNameRefused = '';
const told = new Set<string>();

/** what the shell does with a sync's answer: the players to show, or null when it must fall back to the device (offline) */
export async function sendSync<P>(detail: Record<string, unknown>): Promise<{ players: P[] } | 'refused' | null> {
  const r = await apiPost<{ players: P[]; pilotId?: string; pilotName?: string; nameRejected?: boolean }>('./api/players/sync', detail);
  if (r.ok) {
    if (r.data.pilotId && r.data.pilotId !== detail.pilotId) comm()?.adopt?.(r.data.pilotId, r.data.pilotName);   // this device's pilot was merged into another
    if (r.data.nameRejected && detail.pilotName !== lastNameRefused) {
      lastNameRefused = String(detail.pilotName || '');
      avis(`Nom « ${lastNameRefused} » refusé : vous restez « ${r.data.pilotName || 'Pilote'} » au classement.`);
    }
    return Array.isArray(r.data.players) ? { players: r.data.players } : null;
  }
  if (r.offline) return null;
  comm()?.restoreSync?.(detail);
  const why = r.code || String(r.status);
  if (r.status !== 429 && !told.has(why)) { told.add(why); avis(r.message || refusalText(r.status, r.code)); }
  return 'refused';
}

/* ---- a result of the « Défi du jour » screen (also the « Défi Chrono IA » of an official course, which uses the same screen) */
type Challenge = { date?: string; courseId?: string; mode?: string } | null | undefined;
export type DailyOutcome =
  | { kind: 'published'; isNewRecord: boolean }
  | { kind: 'held'; message: string }                     // 202: kept, shown once the owner approves it
  | { kind: 'refused'; message: string }                  // 403, 422, 429…: nothing is pretended
  | { kind: 'course'; message: string }                   // a Chrono IA of another course: sent to that course's records
  | { kind: 'local'; message?: string };                  // no server, or not today's challenge: the device keeps it

export async function submitDaily(
  finish: { challenge?: Challenge; mode?: string; won?: boolean; timeSec?: number; maxKmh?: number },
  today: Challenge,
  body: Record<string, unknown>,
): Promise<DailyOutcome> {
  const ch = finish.challenge;
  const isToday = !!ch && !!today && ch.courseId === today.courseId && ch.date === today.date && (ch.mode || 'race') === (today.mode || 'race');
  if (!isToday && today) {
    // « Défi Chrono IA » of the Grand Tour (or of any course other than today's): its time goes to that course's records, if won
    if (finish.mode === 'race' && finish.won && ch?.courseId) {
      const r = await apiPost<{ status: string; rank: number }>('./api/runs', { pilotId: body.pilotId, courseId: ch.courseId, craft: 'quad', timeSec: finish.timeSec, maxKmh: finish.maxKmh });
      if (r.ok) return r.status === 202 ? { kind: 'held', message: 'Temps reçu : en attente de vérification avant d’entrer au classement du parcours.' }
        : { kind: 'course', message: r.data.rank ? `Temps classé ${r.data.rank}${r.data.rank === 1 ? 'er' : 'e'} au classement du parcours.` : 'Temps envoyé au classement du parcours.' };
      if (r.offline) return { kind: 'local' };
      return { kind: 'refused', message: r.message || refusalText(r.status, r.code) };
    }
    return { kind: 'local', message: 'Ce n’est pas le défi du jour : résultat gardé sur cet appareil.' };
  }
  const r = await apiPost<{ isNewRecord: boolean; status: string }>('./api/daily/submit', body);
  if (r.ok) return r.status === 202 ? { kind: 'held', message: 'Résultat reçu : en attente de vérification avant d’entrer au classement.' } : { kind: 'published', isNewRecord: !!r.data.isNewRecord };
  if (r.offline) return { kind: 'local' };
  if (r.status === 409) return { kind: 'local', message: r.message };
  return { kind: 'refused', message: r.message || refusalText(r.status, r.code) };
}
