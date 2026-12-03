// « Circuits de la communauté » and « Créer un parcours »: the courses players made with the editor (game-src/49-editeur.js) and published.
// The list comes from window.__tarpin.comm (game-src/42-communaute.js, the server work stream); when it is missing or offline (GitHub Pages),
// the screen never looks dead: the official courses and a call to create the first course. The engine side is window.__tarpin.editeur.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Flag, Heart, Link2, Pencil, Play, Plus, Shuffle, Trash2, TriangleAlert, Users, X } from 'lucide-react';
import type { TarpinState } from './types/tarpin';

type Gate = [number, number, number, number, string?];
export interface CommCircuit {
  id: string | number;
  slug?: string;
  nom: string;
  auteur?: string;
  niveau: string;
  gates: number | Gate[];
  km?: number;
  plays?: number;
  likes?: number;
  best?: { sec: number; nom?: string } | null;
  created?: string;
  spawn?: [number, number];
  sizes?: number[];
  statut?: string;
  moderation?: { statut?: string; motif?: string } | null;
}
type CommRes<T> = { ok: true; data: T } | { ok: false; reason?: string; message?: string };
type Tri = 'selection' | 'populaires' | 'recent' | 'records';
interface CommApi {
  commList?(o: { niveau: string; tri: Tri; page: number }): Promise<CommRes<CommCircuit[]>>;
  commGet?(id: string | number): Promise<CommRes<CommCircuit>>;
  commLike?(id: string | number): Promise<CommRes<unknown>>;
  commReport?(id: string | number, motif?: string): Promise<CommRes<unknown>>;
  commDelete?(id: string | number): Promise<CommRes<unknown>>;
}
interface Mine { id: string; slug?: string; nom: string; niveau: string; gates?: number; km?: number; created?: string; statut?: string }
interface EditeurApi {
  ouvrir(o?: { niveau?: string; circuit?: CommCircuit; remix?: boolean }): Promise<boolean>;
  voler(cc: CommCircuit, o?: { rivals?: number }): Promise<boolean>;
  remixer(cc: CommCircuit): Promise<boolean>;
  lien(cc: CommCircuit): string;
  finis(): string[];
  miens(): Mine[];
  oublier(id: string): void;
  LEGAL: string;
}
interface Bridge { comm?: CommApi; editeur?: EditeurApi; startDefaultRace?(o: { courseId?: string; withRivals?: number | null }): Promise<void> }
const bridge = (): Bridge | undefined => (typeof window !== 'undefined' ? (window.__tarpin as unknown as Bridge | undefined) : undefined);

const TABS: Array<[Tri | 'miens', string]> = [['selection', 'Sélection'], ['populaires', 'Populaires'], ['recent', 'Récents'], ['records', 'Records'], ['miens', 'Mes parcours']];
const LEVELS: Array<[string, string]> = [['global', 'Marseille global'], ['bb', 'Marseille BB'], ['marseille', "Rue d'Italie"]];
const MOTIFS: Array<[string, string]> = [['injurieux', 'Nom injurieux ou choquant'], ['vie-privee', 'Vise une personne ou un domicile'], ['lieu-sensible', 'Lieu sensible'], ['autre', 'Autre raison']];
const LIKED_KEY = 'tarpin-commu-aime';
const lsList = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const fmt = (t: number) => { const m = Math.floor(t / 60), s = t - m * 60; return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };
const fmtKm = (km?: number) => (km == null ? '' : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`);
const nGates = (c: CommCircuit) => (Array.isArray(c.gates) ? c.gates.length : c.gates || 0);

function Trace({ c }: { c: CommCircuit }) {                                    // the line of the course, as seen from above
  if (!Array.isArray(c.gates) || c.gates.length < 2) return <div className="h-16 w-20 shrink-0 rounded bg-[#0c1822]" />;
  const P = c.gates.map((g) => [g[0], g[2]]); if (c.spawn) P.unshift([c.spawn[0], c.spawn[1]]);
  const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), s = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0, 1);
  const pt = (p: number[]) => `${6 + ((p[0] - x0) / s) * 68},${6 + ((p[1] - z0) / s) * 52}`;
  return (
    <svg viewBox="0 0 80 64" className="h-16 w-20 shrink-0 rounded bg-[#0c1822]" aria-hidden="true">
      <polyline points={P.map(pt).join(' ')} fill="none" stroke="#ff9a4a" strokeWidth="2" strokeLinejoin="round" />
      {c.gates.map((g, i) => { const [x, y] = pt([g[0], g[2]]).split(',').map(Number); return <circle key={i} cx={x} cy={y} r={i ? 2.2 : 3} fill={i ? '#f3efe4' : '#ff7a1a'} />; })}
    </svg>
  );
}

export default function Communaute({ gameState }: { gameState: TarpinState | null }) {
  const slot = useMemo(() => (typeof document !== 'undefined' ? document.getElementById('menu-commu') : null), []);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tri | 'miens'>('selection');
  const [niveau, setNiveau] = useState<string>('global');
  const [items, setItems] = useState<CommCircuit[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ok' | 'offline' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [rivals, setRivals] = useState<number>(() => { const n = Number(localStorage.getItem('drone-bureau-ia-n')); return n >= 0 && n <= 3 ? n : 0; });
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [liked, setLiked] = useState<string[]>(() => lsList(LIKED_KEY));
  const [finis, setFinis] = useState<string[]>([]);
  const [mine, setMine] = useState<Mine[]>([]);
  const [mineInfo, setMineInfo] = useState<Record<string, CommCircuit | null>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const comm = () => bridge()?.comm;
  const ed = () => bridge()?.editeur;
  useEffect(() => { if (gameState?.cityId && LEVELS.some(([k]) => k === gameState.cityId)) setNiveau(gameState.cityId); }, [gameState?.cityId]);

  const load = useCallback(async (p: number) => {
    if (tab === 'miens') return;
    const c = comm();
    if (!c || typeof c.commList !== 'function') { setStatus('offline'); setItems([]); setMore(false); return; }
    setStatus('loading');
    try {
      const r = await c.commList({ niveau, tri: tab, page: p });
      if (r && r.ok && Array.isArray(r.data)) { setItems((old) => (p ? [...old, ...r.data] : r.data)); setMore(r.data.length >= 20); setPage(p); setStatus('ok'); }
      else { setStatus(r && !r.ok && r.reason === 'hors-ligne' ? 'offline' : 'error'); if (!p) setItems([]); setMsg(r && !r.ok && r.message ? r.message : ''); }
    } catch { setStatus('offline'); if (!p) setItems([]); }
  }, [tab, niveau]);

  useEffect(() => { if (!open) return; setMsg(''); setReportFor(null); setFinis(ed()?.finis() || []); if (tab === 'miens') { const L = ed()?.miens() || []; setMine(L); } else load(0); }, [open, tab, niveau, load]);
  useEffect(() => {                                                          // the state of one's own courses: waiting, visible, hidden and why
    if (!open || tab !== 'miens') return; const c = comm(); if (!c || typeof c.commGet !== 'function') return; let alive = true;
    (async () => { for (const m of mine) { try { const r = await c.commGet!(m.id); if (!alive) return; setMineInfo((o) => ({ ...o, [m.id]: r && r.ok ? r.data : null })); } catch { /* offline */ } } })();
    return () => { alive = false; };
  }, [open, tab, mine]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); if (reportFor) setReportFor(null); else setOpen(false); };
    window.addEventListener('keydown', onKey, true); return () => window.removeEventListener('keydown', onKey, true);
  }, [open, reportFor]);
  useEffect(() => { if (gameState && gameState.state !== 'menu' && open) setOpen(false); }, [gameState?.state]);

  const fly = async (c: CommCircuit) => { const E = ed(); if (!E) return; setBusy(String(c.id)); setOpen(false); localStorage.setItem('drone-bureau-ia-n', String(rivals)); try { await E.voler(c, { rivals }); } finally { setBusy(null); } };
  const remix = async (c: CommCircuit) => { const E = ed(); if (!E) return; let full = c; if (!Array.isArray(c.gates)) { const r = await comm()?.commGet?.(c.id).catch(() => null); if (r && r.ok) full = r.data; } setOpen(false); await E.remixer(full); };
  const edit = async (c: CommCircuit) => { const E = ed(); if (!E) return; setOpen(false); await E.ouvrir({ circuit: c, niveau: c.niveau }); };
  const create = async () => { const E = ed(); setOpen(false); if (E) await E.ouvrir({ niveau }); };
  const copyLink = async (c: CommCircuit) => { const E = ed(); if (!E || !Array.isArray(c.gates)) return; try { await navigator.clipboard.writeText(E.lien(c)); setMsg(`Lien de « ${c.nom} » copié`); } catch { setMsg(E.lien(c)); } };
  const like = async (c: CommCircuit) => {
    const id = String(c.id); if (liked.includes(id)) return; const r = await comm()?.commLike?.(c.id).catch(() => null);
    if (r && r.ok) { const L = [...liked, id]; setLiked(L); localStorage.setItem(LIKED_KEY, JSON.stringify(L.slice(-500))); setItems((o) => o.map((x) => (String(x.id) === id ? { ...x, likes: (x.likes || 0) + 1 } : x))); }
    else setMsg('Le « J\'aime » n\'a pas pu partir : serveur injoignable');
  };
  const report = async (id: string, motif: string) => { setReportFor(null); const r = await comm()?.commReport?.(id, motif).catch(() => null); setMsg(r && r.ok ? 'Merci : le parcours sera examiné.' : 'Le signalement n\'a pas pu partir : serveur injoignable'); };
  const remove = async (m: Mine) => {
    if (!window.confirm(`Supprimer « ${m.nom} » de la communauté ? Son lien continuera d'ouvrir le parcours.`)) return;
    const r = await comm()?.commDelete?.(m.id).catch(() => null);
    if (r && r.ok) { ed()?.oublier(m.id); setMine(ed()?.miens() || []); setMsg('Parcours retiré de la communauté'); } else setMsg('La suppression n\'a pas pu partir : serveur injoignable');
  };
  const official = async (courseId: string) => { setOpen(false); await bridge()?.startDefaultRace?.({ courseId, withRivals: rivals }); };

  const showQuick = !!slot && gameState?.state === 'menu';
  const empty = tab !== 'miens' && (status === 'offline' || status === 'error' || (status === 'ok' && items.length === 0));
  const btn = 'inline-flex items-center gap-1 rounded border px-2 py-1 font-osd text-[11px] uppercase tracking-wider transition disabled:cursor-default disabled:opacity-40';

  return (
    <>
      {showQuick && slot && createPortal(
        <div className="grid grid-cols-2 gap-1.5 font-body text-[#f3efe4]">
          <button type="button" onClick={create} title="Poser des portes en vol ou sur la carte, les nommer, tester, vérifier avec l'IA, publier"
            className="flex flex-col items-start rounded border border-[#ffd23a]/70 bg-[#142736] px-2.5 py-2 text-left transition hover:border-[#ffd23a] hover:bg-[#183246]">
            <span className="flex items-center gap-1.5 font-display text-[19px] font-extrabold uppercase leading-none tracking-wide text-[#ffd23a]"><Plus className="h-4 w-4 shrink-0" />Créer un parcours</span>
            <span className="mt-1 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">Éditeur · tester · publier</span>
          </button>
          <button type="button" onClick={() => setOpen(true)} title="Les parcours publiés par les autres pilotes"
            className="flex flex-col items-start rounded border border-[#2b4558] bg-[#142736] px-2.5 py-2 text-left transition hover:border-[#ffd23a]">
            <span className="flex items-center gap-1.5 font-display text-[19px] font-extrabold uppercase leading-none tracking-wide"><Users className="h-4 w-4 shrink-0 text-[#ffd23a]" />Communauté</span>
            <span className="mt-1 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">Parcours des pilotes</span>
          </button>
        </div>,
        slot,
      )}

      {open && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-4" onKeyDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="commu-t">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded border border-[#2b4558] bg-[#091118] text-[#f3efe4] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#2b4558] bg-[#142736] px-4 py-3 sm:px-5">
              <div>
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ffd23a]">Parcours créés par les pilotes</div>
                <h2 id="commu-t" className="font-display text-2xl font-black uppercase sm:text-3xl">Circuits de la communauté</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#ffd23a] hover:text-[#f3efe4]"><X className="h-5 w-5" /></button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#2b4558] px-4 py-2 sm:px-5" role="tablist">
              {TABS.map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`rounded border px-2.5 py-1 font-osd text-[12px] uppercase tracking-wider ${tab === k ? 'border-[#ffd23a] text-[#ffd23a]' : 'border-[#2b4558] text-[#9fb2bf] hover:border-[#ffd23a]'}`}>{label}</button>
              ))}
              <span className="flex-1" />
              <select value={niveau} onChange={(e) => setNiveau(e.target.value)} aria-label="Niveau" className="rounded border border-[#2b4558] bg-[#0c1822] px-2 py-1 font-osd text-[12px] uppercase">
                {LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <label className="flex items-center gap-1 font-osd text-[12px] uppercase text-[#9fb2bf]" title="Des drones pilotés par l'IA courent avec vous">
                <Bot className="h-4 w-4" />
                <select value={rivals} onChange={(e) => setRivals(Number(e.target.value))} aria-label="Rivaux IA" className="rounded border border-[#2b4558] bg-[#0c1822] px-1.5 py-1">
                  {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n ? `${n} rival${n > 1 ? 's' : ''}` : 'Seul'}</option>)}
                </select>
              </label>
            </div>

            <div className="min-h-[220px] overflow-y-auto px-4 py-3 sm:px-5">
              {msg && <p className="mb-2 font-osd text-[12px] uppercase tracking-wider text-[#ff7a1a]" role="status">{msg}</p>}
              {tab !== 'miens' && status === 'loading' && items.length === 0 && <p className="text-[#9fb2bf]">Chargement…</p>}

              {tab !== 'miens' && items.length > 0 && (
                <ul className="space-y-2">
                  {items.filter((c) => !niveau || !c.niveau || c.niveau === niveau).map((c) => {
                    const id = String(c.id), done = finis.includes(id), isLiked = liked.includes(id);
                    return (
                      <li key={id} className="flex gap-3 rounded border border-[#2b4558] bg-[#0c1822]/70 p-2.5">
                        <Trace c={c} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-xl font-extrabold uppercase leading-tight">{c.nom}</div>
                          <div className="font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                            {c.auteur ? `par ${c.auteur} · ` : ''}{nGates(c)} portes{c.km != null ? ` · ${fmtKm(c.km)}` : ''}{c.plays ? ` · ${c.plays} vol${c.plays > 1 ? 's' : ''}` : ''} · {c.likes || 0} ♥
                          </div>
                          <div className="font-osd text-[12px] uppercase tracking-wider text-[#86dba8]">{c.best && c.best.sec > 0 ? `Record ${fmt(c.best.sec)}${c.best.nom ? ' · ' + c.best.nom : ''}` : 'Pas encore de record'}</div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <button type="button" disabled={!!busy} onClick={() => fly(c)} className={`${btn} border-[#ff9447] bg-[#ff7a1a] text-[#140a01] hover:brightness-110`}><Play className="h-3.5 w-3.5" />Voler</button>
                            <button type="button" onClick={() => remix(c)} title="Une copie dans l'éditeur, à changer et publier sous votre nom" className={`${btn} border-[#2b4558] hover:border-[#ffd23a]`}><Shuffle className="h-3.5 w-3.5" />Remixer</button>
                            <button type="button" disabled={!done || isLiked} onClick={() => like(c)} title={isLiked ? 'Vous aimez ce parcours' : done ? 'J\'aime ce parcours' : 'Bouclez ce parcours une fois pour pouvoir l\'aimer'} className={`${btn} border-[#2b4558] hover:border-[#ff5a8a] ${isLiked ? 'text-[#ff5a8a]' : ''}`}><Heart className="h-3.5 w-3.5" />{isLiked ? 'Aimé' : 'J\'aime'}</button>
                            {Array.isArray(c.gates) && <button type="button" onClick={() => copyLink(c)} className={`${btn} border-[#2b4558] hover:border-[#ffd23a]`}><Link2 className="h-3.5 w-3.5" />Lien</button>}
                            <button type="button" onClick={() => setReportFor(reportFor === id ? null : id)} aria-expanded={reportFor === id} className={`${btn} border-[#2b4558] text-[#9fb2bf] hover:border-[#ff5a4d]`}><Flag className="h-3.5 w-3.5" />Signaler</button>
                          </div>
                          {reportFor === id && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5 rounded border border-[#ff5a4d]/60 p-1.5" role="group" aria-label="Pourquoi signaler ce parcours ?">
                              {MOTIFS.map(([k, l]) => <button key={k} type="button" onClick={() => report(id, k)} className={`${btn} border-[#2b4558] hover:border-[#ff5a4d]`}>{l}</button>)}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {tab !== 'miens' && more && status === 'ok' && <button type="button" onClick={() => load(page + 1)} className={`${btn} mt-2 border-[#2b4558] hover:border-[#ffd23a]`}>Plus de parcours</button>}

              {empty && (
                <div className="space-y-3">
                  <p className="text-[#9fb2bf]">{status === 'ok' ? 'Pas encore de parcours ici.' : 'La liste des parcours n\'est pas joignable d\'ici (pas de serveur). Les parcours s\'échangent quand même par leur lien.'}</p>
                  <button type="button" onClick={create} className="flex w-full items-center justify-center gap-2 rounded border border-[#ff9447] bg-[#ff7a1a] px-3 py-2.5 font-display text-xl font-extrabold uppercase text-[#140a01] hover:brightness-110"><Plus className="h-5 w-5" />Crée le premier parcours</button>
                  <div className="font-osd text-[11px] uppercase tracking-[0.14em] text-[#9fb2bf]">En attendant, les circuits officiels :</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={() => official('corniche-velodrome-cma')} className="rounded border border-[#2b4558] bg-[#0c1822] p-2.5 text-left hover:border-[#86dba8]"><div className="font-display text-lg font-bold uppercase">La Corniche</div><div className="font-osd text-[11px] uppercase text-[#9fb2bf]">26 portes · 10,5 km · Vélodrome → CMA CGM</div></button>
                    <button type="button" onClick={() => official('grand-tour-marseille')} className="rounded border border-[#2b4558] bg-[#0c1822] p-2.5 text-left hover:border-[#86dba8]"><div className="font-display text-lg font-bold uppercase">Grand Tour de Marseille</div><div className="font-osd text-[11px] uppercase text-[#9fb2bf]">24 portes · 11,1 km · Vieux-Port → Bonne Mère</div></button>
                  </div>
                </div>
              )}

              {tab === 'miens' && (
                mine.length === 0 ? (
                  <div className="space-y-3">
                    <p className="text-[#9fb2bf]">Vous n'avez rien publié depuis cet appareil.</p>
                    <button type="button" onClick={create} className="flex w-full items-center justify-center gap-2 rounded border border-[#ff9447] bg-[#ff7a1a] px-3 py-2.5 font-display text-xl font-extrabold uppercase text-[#140a01] hover:brightness-110"><Plus className="h-5 w-5" />Créer un parcours</button>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {mine.map((m) => {
                      const info = mineInfo[m.id], mod = info?.moderation, st = (mod?.statut || info?.statut || m.statut || '').toLowerCase(), hidden = /masqu|cach|refus|hidden|retir/.test(st), wait = /attente|pending/.test(st);
                      return (
                        <li key={m.id} className="flex gap-3 rounded border border-[#2b4558] bg-[#0c1822]/70 p-2.5">
                          {info ? <Trace c={info} /> : <div className="h-16 w-20 shrink-0 rounded bg-[#0c1822]" />}
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-display text-xl font-extrabold uppercase leading-tight">{m.nom}</div>
                            <div className="font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">{LEVELS.find(([k]) => k === m.niveau)?.[1] || m.niveau} · {m.gates ?? (info ? nGates(info) : '?')} portes{m.km != null ? ` · ${fmtKm(m.km)}` : ''}{info ? ` · ${info.plays || 0} vols · ${info.likes || 0} ♥` : ''}</div>
                            <div className={`font-osd text-[12px] uppercase tracking-wider ${hidden ? 'text-[#ff8a7e]' : wait ? 'text-[#ffd23a]' : 'text-[#86dba8]'}`}>
                              {hidden ? <span className="inline-flex items-center gap-1"><TriangleAlert className="h-3.5 w-3.5" />Masqué{mod?.motif ? ` : ${mod.motif}` : ''}</span> : wait ? 'En attente de validation · son lien marche déjà' : info ? 'En ligne' : 'Publié'}
                              {info?.best && info.best.sec > 0 ? ` · record ${fmt(info.best.sec)}${info.best.nom ? ' · ' + info.best.nom : ''}` : ''}
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {info && <button type="button" onClick={() => fly(info)} className={`${btn} border-[#ff9447] bg-[#ff7a1a] text-[#140a01]`}><Play className="h-3.5 w-3.5" />Voler</button>}
                              {info && <button type="button" onClick={() => edit(info)} className={`${btn} border-[#2b4558] hover:border-[#ffd23a]`}><Pencil className="h-3.5 w-3.5" />Modifier</button>}
                              {info && Array.isArray(info.gates) && <button type="button" onClick={() => copyLink(info)} className={`${btn} border-[#2b4558] hover:border-[#ffd23a]`}><Link2 className="h-3.5 w-3.5" />Lien</button>}
                              <button type="button" onClick={() => remove(m)} className={`${btn} border-[#2b4558] text-[#9fb2bf] hover:border-[#ff5a4d]`}><Trash2 className="h-3.5 w-3.5" />Supprimer</button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )
              )}
            </div>
            <p className="border-t border-[#2b4558] px-4 py-2 text-[12px] italic text-[#9fb2bf] sm:px-5">{ed()?.LEGAL || 'Parcours virtuel : ne vole pas ici en vrai, le centre de Marseille est réglementé pour les drones.'}</p>
          </div>
        </div>
      )}
    </>
  );
}
