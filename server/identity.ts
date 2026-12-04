/* A pilot and the ways it is recognised (table pilot_identities), and « Jouer sur un autre appareil ».
   Kinds of identity:
     device  the SHA-256 of a device key (tarpin-device-key, made by the game on each device), as before migration 2;
     steam   (not yet) the desktop edition planned for 2027: the game gets a session ticket from Steam (GetAuthSessionTicket), sends it,
             and the server asks Steam who it is (ISteamUserAuth/AuthenticateUserTicket, verifySteamTicket below); the identity kept is
             the hash of the SteamID. Settings: STEAM_WEB_API_KEY (a publisher Web API key) and STEAM_APP_ID;
     email   (maybe, later) a magic link.
   A pilot may hold several; a subject belongs to one pilot. All key checks of the API go through ownerOf / has (pilotFor in app.ts).

   The transfer: on the first device, POST /api/me/transfert gives a code of 8 characters (« K7Q-M2X-9P », no 0/O, 1/I/L), valid 15
   minutes, once; the second device sends it to POST /api/me/lier with its own device key, which becomes an identity of the first
   device's pilot. If the second device already had a pilot of its own, its tallies, runs, circuits and identities are merged into the
   first one and it is retired (the response says what was merged). Wrong codes are counted per address (5, then one an hour) and for
   the whole server: with 31^8 codes and a handful alive, guessing is pointless. */
import crypto from 'node:crypto';
import type { Request, Response, Router } from 'express';
import { bump, cleanKey, hashKey, type DB } from './db.ts';
import type { Ctx, PlayerRow } from './app.ts';
import type { Circuits } from './circuits.ts';
import { mergeGhosts } from './fantomes.ts';

export type IdentityKind = 'device' | 'steam' | 'email';

export function identityStore(db: DB) {
  const owner = db.prepare('SELECT pilot_id FROM pilot_identities WHERE kind = ? AND subject_hash = ?');
  const count = db.prepare('SELECT count(*) AS n FROM pilot_identities WHERE pilot_id = ?');
  const add = db.prepare('INSERT INTO pilot_identities (pilot_id, kind, subject_hash, created_at, last_seen) VALUES (?, ?, ?, ?, ?)');
  const touch = db.prepare('UPDATE pilot_identities SET last_seen = ? WHERE kind = ? AND subject_hash = ? AND last_seen < ?');
  return {
    ownerOf: (kind: IdentityKind, h: string): string | null => (owner.get(kind, h) as { pilot_id: string } | undefined)?.pilot_id ?? null,
    has: (pilotId: string): boolean => (count.get(pilotId) as { n: number }).n > 0,
    count: (pilotId: string): number => (count.get(pilotId) as { n: number }).n,
    add: (pilotId: string, kind: IdentityKind, h: string, at: string) => { add.run(pilotId, kind, h, at, at); },
    /** last_seen, written at most once an hour */
    touch: (kind: IdentityKind, h: string, at: string) => { touch.run(at, kind, h, new Date(Date.parse(at) - 3600_000).toISOString()); },
  };
}
export type Identities = ReturnType<typeof identityStore>;

/* ------------------------------------------------------------------ Steam (not wired yet) */
export interface SteamConfig { webApiKey: string; appId: string }
export function steamConfig(env = process.env): SteamConfig | null {
  return env.STEAM_WEB_API_KEY && env.STEAM_APP_ID ? { webApiKey: env.STEAM_WEB_API_KEY, appId: env.STEAM_APP_ID } : null;
}
/** the SteamID a session ticket (hex, from GetAuthSessionTicket) stands for, asked of Steam itself:
    GET https://partner.steam-api.com/ISteamUserAuth/AuthenticateUserTicket/v1/?key=<STEAM_WEB_API_KEY>&appid=<STEAM_APP_ID>&ticket=<hex>&identity=tarpin-haut
    → response.params.result === 'OK', response.params.steamid (also check ownersteamid, vacbanned, publisherbanned).
    To do with the desktop edition; the identity to keep is steamSubject(steamid), kind 'steam'. */
export async function verifySteamTicket(cfg: SteamConfig | null, _ticketHex: string): Promise<{ steamId: string }> {
  if (!cfg) throw new Error('Steam non configuré (STEAM_WEB_API_KEY, STEAM_APP_ID)');
  throw new Error('Steam : vérification des tickets pas encore écrite');
}
export const steamSubject = (steamId: string) => hashKey('steam:' + steamId);

/* ------------------------------------------------------------------ transfer codes */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LEN = 8;
/** 15 minutes (TRANSFER_CODE_TTL_SEC changes it, for the end-to-end test) */
const codeTtl = () => Math.max(1, Number(process.env.TRANSFER_CODE_TTL_SEC) || 900) * 1000;
export function makeCode(): string { let s = ''; for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)]; return s; }
export const showCode = (c: string) => `${c.slice(0, 3)}-${c.slice(3, 6)}-${c.slice(6)}`;
export function readCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const c = raw.toUpperCase().replace(/[\s-]/g, '');
  return c.length === CODE_LEN && [...c].every((ch) => ALPHABET.includes(ch)) ? c : '';
}
const codeHash = (c: string) => hashKey('code:' + c);

export function mountIdentity(api: Router, ctx: Ctx, ids: Identities, circuits: Circuits): void {
  const { db, limits, limited, pilotFor, ipOf, now, iso } = ctx;
  const getPlayer = db.prepare('SELECT * FROM players WHERE id = ?');

  /** a pilot asked for by its own device (never a pilot without a key) */
  function own(req: Request, res: Response): PlayerRow | null {
    const r = pilotFor(req, res, { create: false, bind: false });
    if (!r.ok) return null;
    if (!r.p) { res.status(404).json({ error: 'Pilote inconnu du serveur : volez un peu, puis réessayez', code: 'inconnu' }); return null; }
    if (r.keyless) { res.status(403).json({ error: 'Pilote sans clé d’appareil', code: 'sans-cle' }); return null; }
    return r.p;
  }

  /** wrong codes: refused at once once the address (or the whole server) has spent its tries */
  function locked(req: Request, res: Response): boolean {
    const wait = Math.max(limits.codeFail.peek('ip:' + ipOf(req)), limits.codeFailAll.peek('all'));
    if (!wait) return false;
    res.setHeader('Retry-After', String(Math.ceil(wait / 1000)));
    res.status(429).json({ error: 'Trop de codes faux : réessayez plus tard', code: 'bloque' });
    return true;
  }
  function wrong(req: Request, res: Response) {
    limits.codeFail.take('ip:' + ipOf(req));
    limits.codeFailAll.take('all');
    bump(db, 'code-wrong');
    res.status(404).json({ error: 'Code inconnu ou expiré', code: 'code' });
  }
  const findCode = db.prepare('SELECT pilot_id, expires_at FROM transfer_codes WHERE code_hash = ?');
  function lookup(code: string): { pilot_id: string; expires_at: number } | null {
    if (!code) return null;
    const row = findCode.get(codeHash(code)) as { pilot_id: string; expires_at: number } | undefined;
    return row && row.expires_at > now() ? row : null;
  }

  api.post('/me/transfert', (req, res) => {
    if (limited(res, limits.codeMake, 'ip:' + ipOf(req))) return;
    const p = own(req, res);
    if (!p) return;
    if (limited(res, limits.codeMake, 'p:' + p.id)) return;
    const code = makeCode(), exp = now() + codeTtl();
    db.transaction(() => {
      db.prepare('DELETE FROM transfer_codes WHERE pilot_id = ?').run(p.id);              // one code alive a pilot
      db.prepare('INSERT INTO transfer_codes (code_hash, pilot_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(codeHash(code), p.id, exp, iso());
    })();
    bump(db, 'code-made');
    res.json({ code: showCode(code), expiresAt: new Date(exp).toISOString(), validSec: codeTtl() / 1000, path: 'play.html?transfert=' + code });
  });

  /* the name of the pilot a code would link to, to ask « Lier cet appareil au pilote … ? » (wrong codes counted as for /me/lier) */
  api.post('/me/transfert/voir', (req, res) => {
    if (locked(req, res)) return;
    const row = lookup(readCode((req.body as Record<string, unknown>).code));
    if (!row) return wrong(req, res);
    const p = getPlayer.get(row.pilot_id) as PlayerRow | undefined;
    if (!p) return wrong(req, res);
    res.json({ pilotName: p.name, expiresInSec: Math.round((row.expires_at - now()) / 1000) });
  });

  api.post('/me/lier', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (locked(req, res)) return;
    const key = cleanKey(body.deviceKey);
    if (!key) return void res.status(400).json({ error: 'Clé d’appareil requise', code: 'cle' });
    const code = readCode(body.code);
    const row = lookup(code);
    if (!row) return wrong(req, res);
    db.prepare('DELETE FROM transfer_codes WHERE code_hash = ?').run(codeHash(code));    // once
    const target = getPlayer.get(row.pilot_id) as PlayerRow | undefined;
    if (!target) return wrong(req, res);
    const kh = hashKey(key);
    const owner = ids.ownerOf('device', kh);
    if (owner === target.id) return void res.json({ pilotId: target.id, pilotName: target.name, already: true, merged: null, message: 'Cet appareil vole déjà pour ce pilote.' });
    // the pilot this device flew for until now: the one its key belongs to, or a pilot without any key that it names
    let source: string | null = owner;
    const asked = typeof body.pilotId === 'string' ? body.pilotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    if (!source && asked && asked !== target.id && getPlayer.get(asked) && !ids.has(asked)) source = asked;
    let merged: Record<string, number> | null = null;
    db.transaction(() => {
      if (source) merged = mergePilots(source, target.id);
      if (ids.ownerOf('device', kh) !== target.id) ids.add(target.id, 'device', kh, iso());
    })();
    ctx.dirty();
    bump(db, 'pilot-linked');
    const t = getPlayer.get(target.id) as PlayerRow;
    const m = merged as Record<string, number> | null;
    res.json({ pilotId: t.id, pilotName: t.name, merged: m,
      message: m ? `Cet appareil vole maintenant pour ${t.name}. Ses ${m.km.toFixed(1)} km, ${m.runs} course(s) et ${m.circuits} circuit(s) ont rejoint ce pilote.`
        : `Cet appareil vole maintenant pour ${t.name}.` });
  });

  /** everything of pilot `src` goes to `dst`, then `src` is removed; what was moved */
  function mergePilots(src: string, dst: string): Record<string, number> {
    const s = getPlayer.get(src) as PlayerRow, d = getPlayer.get(dst) as PlayerRow;
    db.prepare(`UPDATE players SET km = km + ?, eur = eur + ?, sard = sard + ?, style = style + ?, best_combo = max(best_combo, ?), max_kmh = max(max_kmh, ?),
      banned = max(banned, ?), quartier = coalesce(quartier, ?), updated_at = ? WHERE id = ?`)
      .run(s.km, s.eur, s.sard, s.style, s.best_combo, s.max_kmh, s.banned, s.quartier, iso(), dst);
    db.prepare(`INSERT INTO quartier_tallies (quartier, player_id, km, eur, sard) SELECT quartier, ?, km, eur, sard FROM quartier_tallies WHERE player_id = ?
      ON CONFLICT(quartier, player_id) DO UPDATE SET km = km + excluded.km, eur = eur + excluded.eur, sard = sard + excluded.sard`).run(dst, src);
    const runs = db.prepare('UPDATE runs SET player_id = ?, pilot_name = ? WHERE player_id = ?').run(dst, d.name, src).changes;
    db.prepare('UPDATE ghosts SET pilot_name = ? WHERE run_id IN (SELECT id FROM runs WHERE player_id = ?)').run(d.name, dst);
    mergeGhosts(db, src, dst);                                         // the rivals' ghosts: the faster of the two a board (server/fantomes.ts)
    const moved = circuits.mergePilot(src, dst);
    db.prepare('UPDATE pilot_identities SET pilot_id = ? WHERE pilot_id = ?').run(dst, src);
    db.prepare('DELETE FROM players WHERE id = ?').run(src);
    return { km: s.km, eur: s.eur, sard: s.sard, style: s.style, runs, circuits: moved };
  }

  api.post('/me/identites', (req, res) => {
    if (limited(res, limits.privacy, 'priv:' + ipOf(req))) return;
    const p = own(req, res);
    if (!p) return;
    const mine = hashKey(cleanKey((req.body as Record<string, unknown>).deviceKey));
    const rows = db.prepare('SELECT id, kind, subject_hash, created_at, last_seen FROM pilot_identities WHERE pilot_id = ? ORDER BY id').all(p.id) as
      { id: number; kind: string; subject_hash: string; created_at: string; last_seen: string }[];
    res.json({ identites: rows.map((r) => ({ id: r.id, kind: r.kind, createdAt: r.created_at, lastSeen: r.last_seen, current: r.kind === 'device' && r.subject_hash === mine })) });
  });

  api.delete('/me/identites/:id', (req, res) => {
    if (limited(res, limits.privacy, 'priv:' + ipOf(req))) return;
    const p = own(req, res);
    if (!p) return;
    const id = Number(req.params.id);
    const row = Number.isInteger(id) ? db.prepare('SELECT id, kind, subject_hash FROM pilot_identities WHERE id = ? AND pilot_id = ?').get(id, p.id) as { id: number; kind: string; subject_hash: string } | undefined : undefined;
    if (!row) return void res.status(404).json({ error: 'Appareil inconnu', code: 'inconnu' });
    if (ids.count(p.id) <= 1) return void res.status(409).json({ error: 'C’est le seul appareil de ce pilote : il reste', code: 'dernier' });
    db.prepare('DELETE FROM pilot_identities WHERE id = ?').run(row.id);
    const mine = hashKey(cleanKey((req.body as Record<string, unknown>).deviceKey));
    res.json({ removed: true, current: row.kind === 'device' && row.subject_hash === mine });
  });
}
