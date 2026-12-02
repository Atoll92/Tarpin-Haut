/* « Circuits de la communauté »: a circuit laid in the game, published by its author, raced by anyone with its own board.
   The API (all JSON; the client is game-src/42-communaute.js, window.__tarpin.comm):
     POST   /api/circuits               {pilotId, deviceKey, niveau, nom, gates: [[x, y, z, yaw, label?], …], sol?, spawn?: [x, z], km?, bestSec?, replay?,
                                         sizes?: [r, …] (hoop radii, 0.3 to 1.2, parallel to gates), iaSec? (the AI's time), remixDe? (id of the source
                                         circuit), remplace? (id of one of the author's own circuits: same id and slug, new gates, its board starts again,
                                         back to 'en-attente' under pre-moderation)}
                                        → 201 {id, slug, statut, km, lien} (200 when replacing; lien: 'play.html?niveau=…&parcours=<slug>').
                                        Game units and radians, as circ.gates in 32-circuit.js. Checks: the device key
                                        (as for runs), niveau among the levels with circuits, 2 to 64 gates inside the level, 8 m at least between
                                        two gates, 40 km at most in all, the name (1 to 40 characters) and gate labels (40) through the name
                                        filter, 5 a pilot a day, 50 kept a pilot, CIRCUITS_PER_HOUR for the server. km is computed here.
     GET    /api/circuits?niveau=global&tri=selection|recent|populaires|records&page=0
                                        → {circuits: [{id, slug, nom, auteur, niveau, sol, portes, km, plays, likes, bestSec, bestPilot, createdAt,
                                        selection}], page, suivant}. Only circuits the admin let into the lists (statut 'visible'; with
                                        CIRCUITS_PREMODERATION=1, the default, a new circuit waits as 'en-attente'). selection: the admin's
                                        picks; recent: newest first; populaires: likes, then runs; records: the latest record beaten first.
     GET    /api/circuits/:id           (id or slug) → the circuit with its gates, sizes, iaSec, remixDe and its board (runs); playable at once, even
                                        before approval. 410 {statut} once hidden or removed.
     POST   /api/circuits/:id/voir      {pilotId?, deviceKey?} the same, and for its author (recognised by the device key alone) also
                                        moderation: {statut, motif}, with a 200 even when hidden or removed (then without runs).
     POST   /api/circuits/mes           {pilotId, deviceKey} → the author's own circuits, with their statut and the admin's reason (motif)
     POST   /api/circuits/:id/like      {pilotId, deviceKey} → {likes}; once a pilot, and only from a pilot who finished a run on it
     POST   /api/circuits/:id/signaler  {pilotId, deviceKey, raison (or motif): injurieux|vie-privee|lieu-sensible|autre, detail?} → {recu: true}; once a
                                        pilot. A report counts only from a pilot at least a day old who has flown, and once per address
                                        prefix (/24, /64); three that count hide the circuit until the admin decides.
     DELETE /api/circuits/:id           {pilotId, deviceKey} by its author → {deleted: true}
     Runs: POST /api/runs with courseId 'c:<id>' (app.ts): this circuit's gates are the anti-cheat's reference; its record is the best run
     that passed it. Admin (Authorization: Bearer ADMIN_TOKEN): GET /api/admin/circuits?statut=en-attente|signale|masque|visible|retire|supprime,
     POST /api/admin/circuits/:id {action: approuver|restaurer|retirer|supprimer|selection|deselection, motif?, label?}. */
import crypto from 'node:crypto';
import type { Request, Response, Router } from 'express';
import { bump, cleanId, cleanKey, hashKey, int, secret, type DB } from './db.ts';
import { communityCourse, insideLevel, type Course } from './gamedata.ts';
import type { Ctx, PlayerRow } from './app.ts';
import { acceptText } from './names.ts';
import { ipPrefix } from './ratelimit.ts';
import type { Status } from './anticheat.ts';

export const CIRCUIT = {
  MIN_GATES: 2, MAX_GATES: 64, MIN_GAP_M: 8, MAX_KM: 40, NAME_MAX: 40, LABEL_MAX: 40, PER_DAY: 5, KEPT: 50, REPLAY_MAX: 256 * 1024,
  PAGE: 20, REPORTS_TO_HIDE: 3, REPORTER_MIN_AGE_H: 24, MOTIF_MAX: 300,
};
export const RAISONS = ['injurieux', 'vie-privee', 'lieu-sensible', 'autre'] as const;
const PUBLIC = new Set(['visible', 'en-attente']);              // playable by its id or link

interface CircuitRow {
  id: number; slug: string; author_id: string | null; niveau: string; nom: string; sol: number; gates: string; spawn: string | null; km: number;
  author_sec: number | null; replay: string | null; sizes: string | null; ia_sec: number | null; remix_de: number | null; plays: number; likes: number; best_sec: number | null; best_player: string | null; best_at: string | null;
  statut: string; motif: string | null; selection: number; selection_label: string | null; selected_at: string | null; created_at: string; updated_at: string;
}
type ListRow = CircuitRow & { auteur: string | null; best_pilot: string | null; portes: number };

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function listOut(r: ListRow) {
  return { id: r.id, slug: r.slug, nom: r.nom, auteur: r.auteur || 'Pilote effacé', niveau: r.niveau, sol: !!r.sol, portes: r.portes, km: r.km, plays: r.plays,
    likes: r.likes, bestSec: r.best_sec, bestPilot: r.best_sec !== null ? r.best_pilot || '' : null, createdAt: r.created_at,
    selection: r.selection ? r.selection_label || 'Sélection' : null };
}

export function makeCircuits(ctx: Ctx) {
  const { db, game, cfg, limits, limited, pilotFor, iso, now, ipOf } = ctx;
  const salt = secret(db, 'ip-salt');
  const ipHash = (req: Request) => crypto.createHmac('sha256', salt).update(ipPrefix(req.ip)).digest('hex').slice(0, 32);
  const LIST_SQL = `SELECT c.*, p.name AS auteur, b.name AS best_pilot, json_array_length(c.gates) AS portes
    FROM circuits c LEFT JOIN players p ON p.id = c.author_id LEFT JOIN players b ON b.id = c.best_player`;
  const byId = db.prepare(`${LIST_SQL} WHERE c.id = ?`);
  const bySlug = db.prepare(`${LIST_SQL} WHERE c.slug = ?`);
  const lists = {
    selection: db.prepare(`${LIST_SQL} WHERE c.niveau = ? AND c.selection = 1 AND c.statut = 'visible' ORDER BY c.selected_at DESC LIMIT ? OFFSET ?`),
    recent: db.prepare(`${LIST_SQL} WHERE c.niveau = ? AND c.statut = 'visible' ORDER BY c.created_at DESC LIMIT ? OFFSET ?`),
    populaires: db.prepare(`${LIST_SQL} WHERE c.niveau = ? AND c.statut = 'visible' ORDER BY c.likes DESC, c.plays DESC LIMIT ? OFFSET ?`),
    records: db.prepare(`${LIST_SQL} WHERE c.niveau = ? AND c.statut = 'visible' AND c.best_at IS NOT NULL ORDER BY c.best_at DESC LIMIT ? OFFSET ?`),
  };
  const TRIS = new Map(Object.entries(lists));

  function find(raw: string): ListRow | null {
    if (/^\d{1,12}$/.test(raw)) return (byId.get(Number(raw)) as ListRow | undefined) || null;
    if (/^[a-z0-9]{6,16}$/.test(raw)) return (bySlug.get(raw) as ListRow | undefined) || null;
    return null;
  }

  /* the anti-cheat's view of a circuit, kept while its gates do not change (they never do once published) */
  const courses = new Map<number, Course>();
  function courseOf(r: CircuitRow): Course {
    let c = courses.get(r.id);
    if (!c) {
      if (courses.size > 2000) courses.clear();
      c = communityCourse(r.id, r.nom, JSON.parse(r.gates) as number[][], r.spawn ? (JSON.parse(r.spawn) as [number, number]) : null, r.km,
        r.sizes ? (JSON.parse(r.sizes) as number[]) : null);
      courses.set(r.id, c);
    }
    return c;
  }

  const bestQ = db.prepare(`SELECT r.time_sec, r.player_id, r.created_at FROM runs r JOIN players p ON p.id = r.player_id
    WHERE r.board = ? AND r.status = 'ok' AND p.banned = 0 AND r.time_sec IS NOT NULL ORDER BY r.time_sec ASC, r.id ASC LIMIT 1`);
  function refreshBest(cid: number) {
    const b = bestQ.get('course:c:' + cid) as { time_sec: number; player_id: string; created_at: string } | undefined;
    const cur = db.prepare('SELECT best_sec, best_player FROM circuits WHERE id = ?').get(cid) as { best_sec: number | null; best_player: string | null } | undefined;
    if (!cur) return;
    if (!b) { if (cur.best_sec !== null) db.prepare('UPDATE circuits SET best_sec = NULL, best_player = NULL, best_at = NULL WHERE id = ?').run(cid); return; }
    if (cur.best_sec !== b.time_sec || cur.best_player !== b.player_id) db.prepare('UPDATE circuits SET best_sec = ?, best_player = ?, best_at = ? WHERE id = ?').run(b.time_sec, b.player_id, iso(), cid);
  }
  const boardCid = (board: string) => { const m = /^course:c:(\d+)$/.exec(board); return m ? Number(m[1]) : null; };
  const relike = (ids: number[]) => { for (const id of ids) db.prepare('UPDATE circuits SET likes = (SELECT count(*) FROM circuit_likes WHERE circuit_id = ?) WHERE id = ?').run(id, id); };

  /** a pilot that may act: known, its key checked, not banned */
  function actor(req: Request, res: Response, create: boolean): PlayerRow | null {
    const r = pilotFor(req, res, { create, bind: true });
    if (!r.ok) return null;
    if (!r.p) { res.status(create ? 400 : 403).json({ error: create ? 'pilotId requis' : 'Pilote inconnu : volez un peu avant', code: 'inconnu' }); return null; }
    if (r.p.banned) { res.status(403).json({ error: 'Ce pilote ne peut plus publier', code: 'banni' }); return null; }
    return r.p;
  }

  /* ---------------------------------------------------------------- what a published circuit must be */
  function validate(body: Record<string, unknown>): { error: string; field: string } | {
    niveau: string; nom: string; sol: boolean; gates: (number | string)[][]; spawn: [number, number] | null; km: number; authorSec: number | null; replay: string | null;
    sizes: number[] | null; iaSec: number | null; remixDe: number | null; remplace: number | null } {
    const niveau = typeof body.niveau === 'string' ? body.niveau : '';
    const lv = game.levels.get(niveau);
    if (!lv) return { error: 'Niveau inconnu', field: 'niveau' };
    const nom = acceptText(body.nom, CIRCUIT.NAME_MAX);
    if (nom.reason || !nom.text) return { error: nom.reason ? 'Nom refusé : choisissez-en un autre' : 'Donnez un nom au circuit', field: 'nom' };
    const raw = body.gates;
    if (!Array.isArray(raw) || raw.length < CIRCUIT.MIN_GATES || raw.length > CIRCUIT.MAX_GATES) return { error: `De ${CIRCUIT.MIN_GATES} à ${CIRCUIT.MAX_GATES} portes`, field: 'gates' };
    const gates: (number | string)[][] = [];
    for (let i = 0; i < raw.length; i++) {
      const g = raw[i];
      if (!Array.isArray(g) || g.length < 4 || g.length > 5 || !g.slice(0, 4).every(fin)) return { error: `Porte ${i + 1} illisible`, field: 'gates' };
      const [x, y, z, yaw] = g as number[];
      if (Math.abs(yaw) > 4 * Math.PI) return { error: `Porte ${i + 1} : orientation en radians`, field: 'gates' };
      if (!insideLevel(lv, x, y, z)) return { error: `Porte ${i + 1} hors du niveau`, field: 'gates' };
      const q = (v: number) => Math.round(v * 100) / 100;
      const out: (number | string)[] = [q(x), q(y), q(z), Math.round(yaw * 1e4) / 1e4];
      if (g.length === 5 && g[4] !== '' && g[4] !== null) {
        const lab = acceptText(g[4], CIRCUIT.LABEL_MAX);
        if (lab.reason) return { error: `Nom de la porte ${i + 1} refusé`, field: 'gates' };
        if (lab.text) out.push(lab.text);
      }
      gates.push(out);
    }
    let spawn: [number, number] | null = null;
    if (body.spawn !== undefined && body.spawn !== null) {
      const sp = body.spawn;
      if (!Array.isArray(sp) || sp.length !== 2 || !sp.every(fin) || !insideLevel(lv, sp[0], 0, sp[1])) return { error: 'Départ hors du niveau', field: 'spawn' };
      spawn = [Math.round(sp[0] * 100) / 100, Math.round(sp[1] * 100) / 100];
    }
    let len = 0;
    for (let i = 1; i < gates.length; i++) {
      const a = gates[i - 1] as number[], b = gates[i] as number[];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (d * lv.S < CIRCUIT.MIN_GAP_M) return { error: `Portes ${i} et ${i + 1} trop proches (${CIRCUIT.MIN_GAP_M} m au moins)`, field: 'gates' };
      len += d;
    }
    if (spawn) len += Math.hypot((gates[0][0] as number) - spawn[0], (gates[0][2] as number) - spawn[1]);
    const km = Math.round(len * lv.S) / 1000;
    if (km > CIRCUIT.MAX_KM) return { error: `${CIRCUIT.MAX_KM} km au plus`, field: 'gates' };
    const authorSec = fin(body.bestSec) && body.bestSec > 0 && body.bestSec <= 3600 ? Math.round(body.bestSec * 100) / 100 : null;
    let replay: string | null = null;
    if (body.replay !== undefined && body.replay !== null) {
      replay = JSON.stringify(body.replay);
      if (replay.length > CIRCUIT.REPLAY_MAX) return { error: 'Vol enregistré trop long', field: 'replay' };
    }
    let sizes: number[] | null = null;
    if (body.sizes !== undefined && body.sizes !== null) {
      const sz = body.sizes;
      if (!Array.isArray(sz) || sz.length !== gates.length || !sz.every((r) => fin(r) && r >= 0.3 && r <= 1.2)) return { error: 'Tailles des portes : de 0.3 à 1.2, une par porte', field: 'sizes' };
      sizes = sz.map((r: number) => Math.round(r * 100) / 100);
      if (sizes.every((r) => r === 0.5)) sizes = null;
    }
    const iaSec = fin(body.iaSec) && body.iaSec > 0 && body.iaSec <= 3600 ? Math.round(body.iaSec * 100) / 100 : null;
    const idOf = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : typeof v === 'string' && /^\d{1,12}$/.test(v) ? Number(v) : null);
    let remixDe: number | null = null;
    if (body.remixDe !== undefined && body.remixDe !== null && body.remixDe !== '') {
      remixDe = idOf(body.remixDe) ?? (typeof body.remixDe === 'string' ? find(body.remixDe)?.id ?? null : null);
      if (remixDe === null || !db.prepare('SELECT 1 FROM circuits WHERE id = ?').get(remixDe)) return { error: 'Circuit d’origine inconnu', field: 'remixDe' };
    }
    let remplace: number | null = null;
    if (body.remplace !== undefined && body.remplace !== null && body.remplace !== '') {
      remplace = idOf(body.remplace) ?? (typeof body.remplace === 'string' ? find(body.remplace)?.id ?? null : null);
      if (remplace === null) return { error: 'Circuit à remplacer inconnu', field: 'remplace' };
    }
    return { niveau, nom: nom.text, sol: body.sol === true, gates, spawn, km, authorSec, replay, sizes, iaSec, remixDe, remplace };
  }

  const lienOf = (r: { niveau: string; slug: string }) => `play.html?niveau=${encodeURIComponent(r.niveau)}&parcours=${r.slug}`;
  /** the pilot a device key belongs to, without answering anything (POST /circuits/:id/voir) */
  const ownerQ = db.prepare("SELECT pilot_id FROM pilot_identities WHERE kind = 'device' AND subject_hash = ?");
  const keyOwner = (raw: unknown): string | null => { const k = cleanKey(raw); return k ? (ownerQ.get(hashKey(k)) as { pilot_id: string } | undefined)?.pilot_id ?? null : null; };

  function newSlug(): string {
    for (;;) {
      const s = crypto.randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
      if (s.length >= 6 && /^[a-z]/.test(s) && !db.prepare('SELECT 1 FROM circuits WHERE slug = ?').get(s)) return s;
    }
  }

  function full(r: ListRow, withReplay: boolean) {
    return { ...listOut(r), gates: JSON.parse(r.gates), spawn: r.spawn ? JSON.parse(r.spawn) : null, sizes: r.sizes ? JSON.parse(r.sizes) : null,
      iaSec: r.ia_sec, remixDe: r.remix_de, authorSec: r.author_sec, statut: r.statut, lien: lienOf(r),
      ...(withReplay && r.replay ? { replay: JSON.parse(r.replay) } : {}), runs: ctx.courseTop('course:c:' + r.id, 20) };
  }

  return {
    /** the course of a 'c:<id>' run, or null; `gone` when it may no longer be raced */
    courseFor(id: string): { c: Course; circuitId: number; sol: boolean; gone?: string } | null {
      const m = /^c:(\d{1,12})$/.exec(id);
      if (!m) return null;
      const r = db.prepare('SELECT * FROM circuits WHERE id = ?').get(Number(m[1])) as CircuitRow | undefined;
      if (!r) return null;
      if (!PUBLIC.has(r.statut)) return { c: courseOf(r), circuitId: r.id, sol: !!r.sol, gone: r.statut };
      return { c: courseOf(r), circuitId: r.id, sol: !!r.sol };
    },
    afterRun(cid: number, status: Status) {
      if (status !== 'rejected') db.prepare('UPDATE circuits SET plays = plays + 1 WHERE id = ?').run(cid);
      if (status === 'ok') refreshBest(cid);
    },
    refreshBoard(board: string) { const cid = boardCid(board); if (cid !== null) refreshBest(cid); },
    refreshHeldBy(pid: string) {
      for (const r of db.prepare('SELECT id FROM circuits WHERE best_player = ?').all(pid) as { id: number }[]) refreshBest(r.id);
      for (const r of db.prepare("SELECT DISTINCT CAST(substr(board, 10) AS INTEGER) AS id FROM runs WHERE player_id = ? AND board LIKE 'course:c:%' AND status = 'ok'").all(pid) as { id: number }[]) refreshBest(r.id);
    },
    /** before a pilot is deleted: what to put right afterwards */
    beforePilotGone(pid: string) {
      return {
        liked: (db.prepare('SELECT circuit_id FROM circuit_likes WHERE player_id = ?').all(pid) as { circuit_id: number }[]).map((r) => r.circuit_id),
        held: (db.prepare('SELECT id FROM circuits WHERE best_player = ?').all(pid) as { id: number }[]).map((r) => r.id),
      };
    },
    afterPilotGone(b: { liked: number[]; held: number[] }) { relike(b.liked); for (const id of b.held) refreshBest(id); },
    /** a pilot merged into another (server/identity.ts): its circuits, likes, reports and records follow; the number of circuits moved */
    mergePilot(src: string, dst: string): number {
      const n = db.prepare('UPDATE circuits SET author_id = ? WHERE author_id = ?').run(dst, src).changes;
      const liked = (db.prepare('SELECT circuit_id FROM circuit_likes WHERE player_id = ?').all(src) as { circuit_id: number }[]).map((r) => r.circuit_id);
      db.prepare('INSERT OR IGNORE INTO circuit_likes (circuit_id, player_id, created_at) SELECT circuit_id, ?, created_at FROM circuit_likes WHERE player_id = ?').run(dst, src);
      db.prepare('DELETE FROM circuit_likes WHERE player_id = ?').run(src);
      db.prepare(`INSERT OR IGNORE INTO circuit_reports (circuit_id, player_id, raison, detail, ip_hash, compte, traite, created_at)
        SELECT circuit_id, ?, raison, detail, ip_hash, compte, traite, created_at FROM circuit_reports WHERE player_id = ?`).run(dst, src);
      db.prepare('DELETE FROM circuit_reports WHERE player_id = ?').run(src);
      relike(liked);
      db.prepare('UPDATE circuits SET best_player = ? WHERE best_player = ?').run(dst, src);
      return n;
    },
    exportFor(pid: string) {
      return {
        circuits: (db.prepare('SELECT id, slug, niveau, nom, sol, gates, spawn, sizes, ia_sec, remix_de, km, author_sec, plays, likes, statut, motif, selection, created_at, updated_at FROM circuits WHERE author_id = ?').all(pid) as CircuitRow[])
          .map((r) => ({ ...r, gates: JSON.parse(r.gates), spawn: r.spawn ? JSON.parse(r.spawn) : null, sizes: r.sizes ? JSON.parse(r.sizes) : null })),
        circuitLikes: db.prepare('SELECT circuit_id, created_at FROM circuit_likes WHERE player_id = ?').all(pid),
        circuitReports: db.prepare('SELECT circuit_id, raison, detail, ip_hash AS empreinte_adresse, created_at FROM circuit_reports WHERE player_id = ?').all(pid),
      };
    },

    mount(api: Router) {
      api.post('/circuits', (req, res) => {
        const body = req.body as Record<string, unknown>;
        if (!cleanId(body.pilotId)) return void res.status(400).json({ error: 'pilotId requis' });
        const v = validate(body);
        if ('error' in v) return void res.status(422).json({ error: v.error, field: v.field });
        if (limited(res, limits.circuitIp, 'pub:' + ipOf(req))) return;
        const p = actor(req, res, true);
        if (!p) return;
        if (v.remplace !== null) {
          // the author's new version of one of his circuits: same id and slug; the runs flown on the old gates no longer stand
          const old = db.prepare('SELECT * FROM circuits WHERE id = ?').get(v.remplace) as CircuitRow | undefined;
          if (!old || old.statut === 'supprime') return void res.status(404).json({ error: 'Circuit à remplacer inconnu', code: 'inconnu' });
          if (old.author_id !== p.id) return void res.status(403).json({ error: 'Seul son auteur peut le remplacer', code: 'pas-auteur' });
          if (old.statut === 'retire' || old.statut === 'masque') return void res.status(409).json({ error: 'Circuit retenu par la modération : publiez-en un nouveau', code: 'modere' });
          if (old.niveau !== v.niveau) return void res.status(422).json({ error: 'Le circuit remplacé est dans un autre niveau', field: 'niveau' });
          const statut = cfg.circuitsPremoderation ? 'en-attente' : 'visible', at = iso();
          db.transaction(() => {
            db.prepare(`UPDATE circuits SET nom = ?, sol = ?, gates = ?, spawn = ?, km = ?, author_sec = ?, replay = ?, sizes = ?, ia_sec = ?,
              remix_de = COALESCE(?, remix_de), plays = 0, best_sec = NULL, best_player = NULL, best_at = NULL, statut = ?, motif = NULL,
              selection = CASE WHEN ? = 'visible' THEN selection ELSE 0 END, updated_at = ? WHERE id = ?`)
              .run(v.nom, v.sol ? 1 : 0, JSON.stringify(v.gates), v.spawn ? JSON.stringify(v.spawn) : null, v.km, v.authorSec, v.replay,
                v.sizes ? JSON.stringify(v.sizes) : null, v.iaSec, v.remixDe === old.id ? null : v.remixDe, statut, statut, at, old.id);
            db.prepare('DELETE FROM runs WHERE board = ?').run('course:c:' + old.id);
          })();
          courses.delete(old.id);
          ctx.dirty();
          bump(db, 'circuit-replaced');
          return void res.status(200).json({ id: old.id, slug: old.slug, statut, km: v.km, lien: lienOf(old), remplace: true });
        }
        const day = new Date(now() - 86400_000).toISOString();
        const today = (db.prepare('SELECT count(*) AS n FROM circuits WHERE author_id = ? AND created_at > ?').get(p.id, day) as { n: number }).n;
        if (today >= CIRCUIT.PER_DAY) return void res.status(429).json({ error: `${CIRCUIT.PER_DAY} circuits par jour au plus`, code: 'quota-jour' });
        const kept = (db.prepare("SELECT count(*) AS n FROM circuits WHERE author_id = ? AND statut != 'supprime'").get(p.id) as { n: number }).n;
        if (kept >= CIRCUIT.KEPT) return void res.status(409).json({ error: `${CIRCUIT.KEPT} circuits publiés au plus : retirez-en un`, code: 'quota' });
        if (limited(res, limits.circuitAll, 'all')) return;
        const at = iso(), slug = newSlug(), statut = cfg.circuitsPremoderation ? 'en-attente' : 'visible';
        const info = db.prepare(`INSERT INTO circuits (slug, author_id, niveau, nom, sol, gates, spawn, km, author_sec, replay, sizes, ia_sec, remix_de, statut, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(slug, p.id, v.niveau, v.nom, v.sol ? 1 : 0, JSON.stringify(v.gates), v.spawn ? JSON.stringify(v.spawn) : null,
          v.km, v.authorSec, v.replay, v.sizes ? JSON.stringify(v.sizes) : null, v.iaSec, v.remixDe, statut, at, at);
        bump(db, 'circuit-new');
        res.status(201).json({ id: Number(info.lastInsertRowid), slug, statut, km: v.km, lien: lienOf({ niveau: v.niveau, slug }) });
      });

      api.get('/circuits', (req, res) => {
        const niveau = typeof req.query.niveau === 'string' ? req.query.niveau : 'global';
        if (!game.levels.has(niveau)) return void res.status(404).json({ error: 'Niveau inconnu' });
        const tri = typeof req.query.tri === 'string' && TRIS.has(req.query.tri) ? req.query.tri : 'selection';
        const page = int(req.query.page, 0, 500, 0);
        const rows = TRIS.get(tri)!.all(niveau, CIRCUIT.PAGE + 1, page * CIRCUIT.PAGE) as ListRow[];
        res.json({ niveau, tri, page, suivant: rows.length > CIRCUIT.PAGE, circuits: rows.slice(0, CIRCUIT.PAGE).map(listOut) });
      });

      api.post('/circuits/mes', (req, res) => {
        const r = pilotFor(req, res, { create: false, bind: false });
        if (!r.ok) return;
        if (!r.p || r.keyless) return void res.json({ circuits: [] });
        const rows = db.prepare(`${LIST_SQL} WHERE c.author_id = ? ORDER BY c.created_at DESC`).all(r.p.id) as ListRow[];
        res.json({ circuits: rows.map((x) => ({ ...listOut(x), statut: x.statut, motif: x.motif })) });
      });

      api.get('/circuits/:id', (req, res) => {
        const r = find(String(req.params.id));
        if (!r) return void res.status(404).json({ error: 'Circuit inconnu' });
        if (!PUBLIC.has(r.statut)) return void res.status(410).json({ error: r.statut === 'masque' ? 'Circuit signalé, en attente de vérification' : 'Circuit retiré', statut: r.statut, id: r.id });
        res.json(full(r, req.query.replay === '1'));
      });
      api.post('/circuits/:id/voir', (req, res) => {
        const body = req.body as Record<string, unknown>;
        const r = find(String(req.params.id));
        if (!r) return void res.status(404).json({ error: 'Circuit inconnu' });
        const mine = !!r.author_id && keyOwner(body.deviceKey) === r.author_id;
        if (!PUBLIC.has(r.statut) && !mine) return void res.status(410).json({ error: r.statut === 'masque' ? 'Circuit signalé, en attente de vérification' : 'Circuit retiré', statut: r.statut, id: r.id });
        const out: Record<string, unknown> = PUBLIC.has(r.statut) ? full(r, body.replay === true) : { ...listOut(r), gates: JSON.parse(r.gates), statut: r.statut, lien: lienOf(r), runs: [] };
        if (mine) out.moderation = { statut: r.statut, motif: r.motif };
        res.json(out);
      });

      api.post('/circuits/:id/like', (req, res) => {
        const r = find(String(req.params.id));
        if (!r || !PUBLIC.has(r.statut)) return void res.status(404).json({ error: 'Circuit inconnu' });
        const p = actor(req, res, false);
        if (!p) return;
        if (limited(res, limits.circuitAct, 'act:' + p.id)) return;
        if (r.author_id === p.id) return void res.status(403).json({ error: 'Pas sur son propre circuit', code: 'auteur' });
        const flown = db.prepare("SELECT 1 FROM runs WHERE board = ? AND player_id = ? AND status != 'rejected' AND won = 1 LIMIT 1").get('course:c:' + r.id, p.id);
        if (!flown) return void res.status(403).json({ error: 'Finissez une fois le circuit pour l’aimer', code: 'pas-vole' });
        const n = db.prepare('INSERT OR IGNORE INTO circuit_likes (circuit_id, player_id, created_at) VALUES (?, ?, ?)').run(r.id, p.id, iso()).changes;
        if (n) db.prepare('UPDATE circuits SET likes = likes + 1 WHERE id = ?').run(r.id);
        res.json({ likes: r.likes + n, liked: true, already: !n });
      });

      api.post('/circuits/:id/signaler', (req, res) => {
        const body = req.body as Record<string, unknown>;
        const r = find(String(req.params.id));
        if (!r || r.statut === 'supprime') return void res.status(404).json({ error: 'Circuit inconnu' });
        const asked = typeof body.raison === 'string' ? body.raison : body.motif;
        const raison = typeof asked === 'string' && (RAISONS as readonly string[]).includes(asked) ? asked : '';
        if (!raison) return void res.status(400).json({ error: 'raison : ' + RAISONS.join(' | ') });
        const p = actor(req, res, false);
        if (!p) return;
        if (limited(res, limits.circuitAct, 'act:' + p.id)) return;
        if (r.author_id === p.id) return void res.status(403).json({ error: 'Pas sur son propre circuit', code: 'auteur' });
        const detail = typeof body.detail === 'string' ? body.detail.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300) || null : null;
        const h = ipHash(req);
        const old = Date.parse(p.created_at) <= now() - CIRCUIT.REPORTER_MIN_AGE_H * 3600_000;
        const flew = p.km > 0 || p.style > 0 || !!db.prepare('SELECT 1 FROM runs WHERE player_id = ? LIMIT 1').get(p.id);
        const fresh = !db.prepare('SELECT 1 FROM circuit_reports WHERE circuit_id = ? AND ip_hash = ? AND compte = 1').get(r.id, h);
        const counts = old && flew && fresh ? 1 : 0;
        db.transaction(() => {
          const n = db.prepare('INSERT OR IGNORE INTO circuit_reports (circuit_id, player_id, raison, detail, ip_hash, compte, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .run(r.id, p.id, raison, detail, h, counts, iso()).changes;
          if (!n) return;
          bump(db, 'circuit-report');
          const k = (db.prepare('SELECT count(*) AS n FROM circuit_reports WHERE circuit_id = ? AND compte = 1 AND traite = 0').get(r.id) as { n: number }).n;
          if (k >= CIRCUIT.REPORTS_TO_HIDE && PUBLIC.has(r.statut)) {
            db.prepare("UPDATE circuits SET statut = 'masque', updated_at = ? WHERE id = ?").run(iso(), r.id);
            bump(db, 'circuit-hidden');
          }
        })();
        res.json({ recu: true });
      });

      api.delete('/circuits/:id', (req, res) => {
        const r = find(String(req.params.id));
        if (!r || r.statut === 'supprime') return void res.status(404).json({ error: 'Circuit inconnu' });
        const p = actor(req, res, false);
        if (!p) return;
        if (r.author_id !== p.id) return void res.status(403).json({ error: 'Seul son auteur peut le retirer', code: 'pas-auteur' });
        db.prepare('DELETE FROM circuits WHERE id = ?').run(r.id);
        courses.delete(r.id);
        res.json({ deleted: true });
      });
    },

    mountAdmin(admin: Router) {
      admin.get('/circuits', (req, res) => {
        const st = String(req.query.statut || 'en-attente');
        const lim = int(req.query.limit, 1, 500, 100);
        const sql = st === 'signale'
          ? `${LIST_SQL} WHERE c.id IN (SELECT circuit_id FROM circuit_reports WHERE traite = 0) ORDER BY c.updated_at DESC LIMIT ?`
          : `${LIST_SQL} WHERE c.statut = ? ORDER BY c.updated_at DESC LIMIT ?`;
        const rows = (st === 'signale' ? db.prepare(sql).all(lim) : db.prepare(sql).all(st, lim)) as ListRow[];
        const rep = db.prepare('SELECT raison, detail, compte, traite, created_at FROM circuit_reports WHERE circuit_id = ? ORDER BY created_at');
        res.json({ circuits: rows.map((r) => ({ ...listOut(r), statut: r.statut, motif: r.motif, authorId: r.author_id, gates: JSON.parse(r.gates), signalements: rep.all(r.id) })) });
      });
      admin.post('/circuits/:id', (req, res) => {
        const body = req.body as Record<string, unknown>;
        const r = find(String(req.params.id));
        if (!r) return void res.status(404).json({ error: 'Circuit inconnu' });
        const action = String(body.action || '');
        const motif = typeof body.motif === 'string' ? body.motif.trim().slice(0, CIRCUIT.MOTIF_MAX) : '';
        const at = iso();
        switch (action) {
          case 'approuver': case 'restaurer':
            db.prepare("UPDATE circuits SET statut = 'visible', motif = NULL, updated_at = ? WHERE id = ?").run(at, r.id);
            db.prepare('UPDATE circuit_reports SET traite = 1 WHERE circuit_id = ?').run(r.id);
            break;
          case 'retirer':
            if (!motif) return void res.status(400).json({ error: 'motif requis : l’auteur le lira' });
            db.prepare("UPDATE circuits SET statut = 'retire', motif = ?, selection = 0, updated_at = ? WHERE id = ?").run(motif, at, r.id);
            db.prepare('UPDATE circuit_reports SET traite = 1 WHERE circuit_id = ?').run(r.id);
            break;
          case 'supprimer':      // the gates go; the row and its reason stay 180 days for the author to read
            if (!motif) return void res.status(400).json({ error: 'motif requis : l’auteur le lira' });
            db.prepare("UPDATE circuits SET statut = 'supprime', motif = ?, gates = '[]', replay = NULL, selection = 0, updated_at = ? WHERE id = ?").run(motif, at, r.id);
            db.prepare('UPDATE circuit_reports SET traite = 1 WHERE circuit_id = ?').run(r.id);
            courses.delete(r.id);
            break;
          case 'selection':
            if (r.statut !== 'visible') return void res.status(409).json({ error: 'Approuvez-le d’abord' });
            db.prepare('UPDATE circuits SET selection = 1, selection_label = ?, selected_at = ? WHERE id = ?')
              .run(typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 40) : 'Circuit de la semaine', at, r.id);
            break;
          case 'deselection':
            db.prepare('UPDATE circuits SET selection = 0, selection_label = NULL, selected_at = NULL WHERE id = ?').run(r.id);
            break;
          default:
            return void res.status(400).json({ error: 'action : approuver | restaurer | retirer | supprimer | selection | deselection' });
        }
        const after = find(String(r.id))!;
        res.json({ id: r.id, statut: after.statut, motif: after.motif, selection: listOut(after).selection });
      });
    },
  };
}
export type Circuits = ReturnType<typeof makeCircuits>;
