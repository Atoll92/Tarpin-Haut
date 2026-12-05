import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import VersionNotice from './VersionNotice';
import Communaute from './Communaute';
import { dailyChallengeFor, parisDayKey } from './daily';
import DailyRivals, { useDailyRivals } from './DailyRivals';
import {
  Camera,
  Check,
  Copy,
  Flag,
  Flame,
  GraduationCap,
  MapPin,
  Navigation,
  Play,
  Search,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import type {
  DailyFinishPayload,
  DailyResponse,
  OfficialCourseId,
  PlayerRanked,
  StreetEntry,
  TarpinState,
} from './types/tarpin';
import { fetchJsonSafe, sendSync, submitDaily } from './serveur';
import { ArcadeBoard, CourseBoard, FlightBadge, FlightFilter, type Flight } from './Pilotage';
import { COURSE_INFO, COURSE_ORDER, courseInfo } from './courses';
import ServeurOverlay from './ServeurOverlay';
import PiloteDonnees from './PiloteDonnees';

type ActiveModal = 'none' | 'spots' | 'players' | 'daily' | 'daily-result' | 'grand-tour';

interface SpotCard {
  id: string;
  title: string;
  subtitle: string;
  level: 'global' | 'marseille' | 'monde' | 'bureau';
  lieu?: string;
  craft?: 'quad' | 'car';
  ambiance?: string;
  image: string;
  badge: string;
}

const CURATED_SPOTS: SpotCard[] = [
  {
    id: 'vieux-port',
    title: 'Vieux-Port & Ombrière',
    subtitle: '20 km² de Marseille en 3D · mâts, quais et Canebière',
    level: 'global',
    lieu: 'vieux-port',
    ambiance: 'doree',
    image: './landing/vieux-port.webp',
    badge: '20 km²',
  },
  {
    id: 'bonne-mere',
    title: 'Notre-Dame de la Garde',
    subtitle: 'Plongeon vertigineux depuis la basilique vers la mer',
    level: 'global',
    lieu: 'bonne-mere',
    ambiance: 'crepuscule',
    image: './landing/bonne-mere.webp',
    badge: 'Altitude',
  },
  {
    id: 'velodrome',
    title: 'Stade Vélodrome',
    subtitle: 'Survolez l’arène et plongez sous le toit illuminé',
    level: 'global',
    lieu: 'velodrome',
    ambiance: 'match',
    image: './landing/velodrome.webp',
    badge: 'Soir de match',
  },
  {
    id: 'vallon',
    title: 'Vallon des Auffes',
    subtitle: 'Arches du viaduc, pointus et vagues de la Corniche',
    level: 'global',
    lieu: 'vallon-des-auffes',
    ambiance: 'mistral',
    image: './landing/vallon.webp',
    badge: 'Corniche',
  },
  {
    id: 'la-plaine',
    title: 'La Plaine & Cours Ju',
    subtitle: 'Freestyle urbain au-dessus des toits et terrasses',
    level: 'global',
    lieu: 'la-plaine',
    ambiance: 'doree',
    image: './landing/plaine.webp',
    badge: 'Freestyle',
  },
  {
    id: 'refuge',
    title: 'Le Panier & La Major',
    subtitle: 'Ruelles étroites, cathédrale et vieux quartiers',
    level: 'global',
    lieu: 'refuge',
    ambiance: 'matin',
    image: './landing/refuge.webp',
    badge: 'Ruelles',
  },
  {
    id: 'rue-italie',
    title: "Rue d'Italie Express",
    subtitle: 'Chargement instantané (9 Mo) · idéal pour tester vite',
    level: 'marseille',
    ambiance: 'doree',
    image: './landing/carte.webp',
    badge: 'Rapide 9 Mo',
  },
  {
    id: 'prophete',
    title: 'Plage du Prophète',
    subtitle: 'Rase-mottes sur l’eau turquoise et criques du littoral',
    level: 'global',
    lieu: 'prophete',
    ambiance: 'mistral',
    image: './landing/prophete.webp',
    badge: 'Littoral',
  },
];

const LOCAL_PLAYERS_KEY = 'tarpin-local-players';
const localDailyKey = (day: string) => `tarpin-local-daily-${day}`;

const utcDayKey = parisDayKey;                                             // the day of Marseille: the challenge changes at midnight there (src/daily.ts)

function localDailyChallenge(dateStr = utcDayKey()) {
  return dailyChallengeFor(dateStr);
}

function computePlayerScore(p: Pick<PlayerRanked, 'style' | 'km' | 'eur' | 'sard'>): number {
  return Math.round(p.style + p.km * 120 + p.eur * 15 + p.sard * 40);
}

function readLocalPlayers(): Record<string, PlayerRanked> {
  try {
    const raw = localStorage.getItem(LOCAL_PLAYERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PlayerRanked>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function rankLocalPlayers(map: Record<string, PlayerRanked>): PlayerRanked[] {
  return Object.values(map)
    .map((p) => ({ ...p, score: computePlayerScore(p) }))
    .sort((a, b) => b.score - a.score || b.maxKmh - a.maxKmh || a.pilotName.localeCompare(b.pilotName, 'fr'))
    .slice(0, 50);
}

function writeLocalPlayers(map: Record<string, PlayerRanked>): PlayerRanked[] {
  try {
    localStorage.setItem(LOCAL_PLAYERS_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota errors */
  }
  return rankLocalPlayers(map);
}

interface LocalDailyBucket {
  runs: DailyResponse['leaderboard'];
  ghost: number[][] | null;
  ghostPilot: string;
}

function readLocalDailyBucket(day: string): LocalDailyBucket {
  try {
    const raw = localStorage.getItem(localDailyKey(day));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDailyBucket>;
      return {
        runs: Array.isArray(parsed.runs) ? parsed.runs : [],
        ghost: Array.isArray(parsed.ghost) ? parsed.ghost : null,
        ghostPilot: typeof parsed.ghostPilot === 'string' ? parsed.ghostPilot : '',
      };
    }
  } catch {
    /* ignore */
  }
  return { runs: [], ghost: null, ghostPilot: '' };
}

function writeLocalDailyBucket(day: string, bucket: LocalDailyBucket) {
  try {
    localStorage.setItem(localDailyKey(day), JSON.stringify(bucket));
  } catch {
    /* ignore quota errors */
  }
}

let engineBootPromise: Promise<unknown> | null = null;
function bootGameEngine(): Promise<unknown> {
  if (!engineBootPromise) {
    // the engine and its stylesheet have fixed names: the build's version in their address makes a reload after a deploy fetch the new ones.
    // play.html already asks for both at that address (scripts/build-game.mjs: the stylesheet's link and a modulepreload of the engine,
    // so neither is fetched twice); the link is corrected here only when the page was not written by the same build as this bundle.
    const v = __TARPIN_BUILD__.id && __TARPIN_BUILD__.id !== 'dev' ? `?v=${encodeURIComponent(__TARPIN_BUILD__.id)}` : '';
    if (v) {
      const css = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="tarpin-engine.css"]');
      const want = new URL('tarpin-engine.css' + v, document.baseURI).href;
      if (css && css.href !== want) css.href = want;
    }
    const engineUrl = new URL('tarpin-engine.js' + v, document.baseURI).href;
    engineBootPromise = import(/* @vite-ignore */ engineUrl);
  }
  return engineBootPromise;
}

function formatRaceTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function App() {
  const [gameState, setGameState] = useState<TarpinState | null>(null);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [players, setPlayers] = useState<PlayerRanked[]>([]);
  const [dailyData, setDailyData] = useState<DailyResponse | null>(null);
  const [dailyFinish, setDailyFinish] = useState<DailyFinishPayload | null>(null);
  const [streets, setStreets] = useState<StreetEntry[] | null>(null);
  const [streetQuery, setStreetQuery] = useState('');
  const [spotCraft, setSpotCraft] = useState<'quad' | 'car'>('quad');
  const raceCraft = 'quad' as const;                                        // the race is flown by drone (the plane was taken out on 2 December 2026)
  const [selectedCourse, setSelectedCourse] = useState<OfficialCourseId>('corniche-velodrome-cma');
  const [raceRivals, setRaceRivals] = useState<number>(2);
  const [raceAmbiance, setRaceAmbiance] = useState<string>('doree');
  const [dailyRivals, setDailyRivals] = useDailyRivals();
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  const [pilotName, setPilotName] = useState<string>(() => {
    try {
      return localStorage.getItem('tarpin-pilot-name') || '';
    } catch {
      return '';
    }
  });
  const [nameSaved, setNameSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ isNewRecord: boolean; done: boolean; message?: string; refused?: boolean } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isStaticMode, setIsStaticMode] = useState(false);
  const [dailyFlight, setDailyFlight] = useState<'' | Flight>('');           // the daily board's filter by way of flying (src/Pilotage.tsx)
  const dailyFlightRef = useRef<'' | Flight>('');

  const ruasFetching = useRef(false);

  const refreshLeaderboard = useCallback(async () => {
    const json = await fetchJsonSafe<{ players: PlayerRanked[] }>('./api/players');
    if (json && Array.isArray(json.players)) {
      setIsStaticMode(false);
      setPlayers(json.players);
      return;
    }
    setIsStaticMode(true);
    setPlayers(rankLocalPlayers(readLocalPlayers()));
  }, []);

  const refreshDaily = useCallback(async (flight: '' | Flight = dailyFlightRef.current) => {
    const json = await fetchJsonSafe<DailyResponse>(flight ? `./api/daily?flight=${flight}` : './api/daily');
    if (json && json.challenge) {
      setIsStaticMode(false);
      setDailyData(json);
      return;
    }
    setIsStaticMode(true);
    const challenge = localDailyChallenge();
    const bucket = readLocalDailyBucket(challenge.date);
    setDailyData({
      challenge,
      leaderboard: bucket.runs.filter((r) => !flight || r.flight === flight).slice(0, 10),
      ghost: bucket.ghost,
      ghostPilot: bucket.ghostPilot,
    });
  }, []);

  const loadStreets = useCallback(async () => {
    if (streets || ruasFetching.current) return;
    ruasFetching.current = true;
    try {
      type RawRues = { n: string[]; p: number[]; q?: number[]; d?: string[] };
      const raw =
        (await fetchJsonSafe<RawRues>('./api/rues')) ||
        (await fetchJsonSafe<RawRues>('./levels/maps/global-rues.json'));
      if (raw && Array.isArray(raw.n) && Array.isArray(raw.p)) {
        const parsed: StreetEntry[] = raw.n.map((name, i) => ({
          n: name,
          k: normalizeSearch(name),
          x: raw.p[2 * i],
          z: raw.p[2 * i + 1],
          district: raw.d && raw.q ? raw.d[raw.q[i]] || 'Marseille' : 'Marseille',
        }));
        setStreets(parsed);
      }
    } finally {
      ruasFetching.current = false;
    }
  }, [streets]);

  useEffect(() => {
    let alive = true;
    bootGameEngine().catch((err) => {
      console.error('Failed to boot game engine:', err);
    });

    const syncState = () => {
      if (!alive || !window.__tarpin) return;
      const st = window.__tarpin.getState();
      setGameState((prev) => {
        if (!prev) return st;
        const playing = st.state === 'play' && prev.state === 'play';
        if (
          prev.state === st.state &&
          prev.play === st.play &&
          prev.craft === st.craft &&
          prev.mode === st.mode &&
          prev.city === st.city &&
          prev.cityId === st.cityId &&
          prev.gateNext === st.gateNext &&
          prev.gateTotal === st.gateTotal &&
          prev.nextGateName === st.nextGateName &&
          prev.grandTourBest === st.grandTourBest &&
          JSON.stringify(prev.courses) === JSON.stringify(st.courses) &&
          prev.iaRivals === st.iaRivals &&
          prev.dailyActive === st.dailyActive &&
          (!st.dailyActive || (prev.dailyTimeLeft === st.dailyTimeLeft && prev.dailyScore === st.dailyScore && prev.combo === st.combo)) &&
          (playing || (prev.km === st.km && prev.eur === st.eur && prev.sard === st.sard && prev.style === st.style && prev.pilotName === st.pilotName && prev.street === st.street))
        ) {
          return prev;
        }
        return st;
      });
    };

    const onTick = () => syncState();
    const onDailyFinish = (ev: Event) => {
      const custom = ev as CustomEvent<DailyFinishPayload>;
      setDailyFinish(custom.detail);
      setSubmitResult(null);
      setModal('daily-result');
      syncState();
    };
    const onPlayerSync = async (ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail;
      const json = await sendSync<PlayerRanked>(detail);
      if (json === 'refused') return;                                     // kept for the next sync, the player told why (serveur.ts)
      if (json) {
        if (alive) {
          setIsStaticMode(false);
          setPlayers(json.players);
        }
        return;
      }

      const pilotId = typeof detail.pilotId === 'string' ? detail.pilotId.slice(0, 64) : '';
      if (!pilotId) return;
      const rawName = typeof detail.pilotName === 'string' ? detail.pilotName.trim().slice(0, 24) : '';
      const map = readLocalPlayers();
      const existing: PlayerRanked = map[pilotId] || {
        pilotId,
        pilotName: rawName || `Pilote-${pilotId.slice(-4).toUpperCase()}`,
        km: 0,
        eur: 0,
        sard: 0,
        style: 0,
        bestCombo: 1,
        maxKmh: 0,
        score: 0,
        updatedAt: new Date().toISOString(),
      };
      if (rawName) existing.pilotName = rawName;
      existing.km = +(existing.km + (Number(detail.km) || 0)).toFixed(3);
      existing.eur = +(existing.eur + (Number(detail.eur) || 0)).toFixed(2);
      existing.sard += Math.round(Number(detail.sard) || 0);
      existing.style += Math.round(Number(detail.style) || 0);
      existing.bestCombo = Math.max(existing.bestCombo, Math.round(Number(detail.bestCombo) || 1));
      existing.maxKmh = Math.max(existing.maxKmh, Math.round(Number(detail.maxKmh) || 0));
      existing.score = computePlayerScore(existing);
      existing.updatedAt = new Date().toISOString();
      map[pilotId] = existing;
      const ranked = writeLocalPlayers(map);
      if (alive) {
        setIsStaticMode(true);
        setPlayers(ranked);
      }
    };

    window.addEventListener('tarpin:tick', onTick);
    window.addEventListener('tarpin:daily-finish', onDailyFinish);
    window.addEventListener('tarpin:player-sync', onPlayerSync);

    const hydrateId = window.setInterval(() => {
      if (window.__tarpin) {
        syncState();
        window.clearInterval(hydrateId);
      }
    }, 120);

    refreshLeaderboard();
    refreshDaily();

    return () => {
      alive = false;
      window.clearInterval(hydrateId);
      window.removeEventListener('tarpin:tick', onTick);
      window.removeEventListener('tarpin:daily-finish', onDailyFinish);
      window.removeEventListener('tarpin:player-sync', onPlayerSync);
    };
  }, [refreshDaily, refreshLeaderboard]);

  // the end of the tutorial (game-src/48-tuto.js) opens one of the shell's windows: the circuits or the daily challenge
  useEffect(() => {
    const onOpen = (ev: Event) => {
      const what = (ev as CustomEvent<string>).detail;
      if (what === 'daily') refreshDaily();
      if (what === 'daily' || what === 'grand-tour') setModal(what);
    };
    window.addEventListener('tarpin:ouvrir', onOpen);
    return () => window.removeEventListener('tarpin:ouvrir', onOpen);
  }, [refreshDaily]);

  // Échap closes any window of the shell, wherever the focus is (and the engine does not also take it for « resume »)
  useEffect(() => {
    if (modal === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setModal('none');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [modal]);

  useEffect(() => {
    if (modal === 'spots' || streetQuery.trim().length > 0) {
      loadStreets();
    }
  }, [modal, streetQuery, loadStreets]);

  const streetMatches = useMemo(() => {
    const q = normalizeSearch(streetQuery);
    if (!q || !streets) return [];
    const words = q.split(' ');
    const scored: Array<{ entry: StreetEntry; rank: number }> = [];
    for (const entry of streets) {
      let ok = true;
      let rank = 0;
      for (const w of words) {
        const idx = (' ' + entry.k).indexOf(' ' + w);
        if (idx >= 0) {
          rank += idx === 0 ? 0 : 1;
        } else if (entry.k.includes(w)) {
          rank += 3;
        } else {
          ok = false;
          break;
        }
      }
      if (ok) scored.push({ entry, rank: rank + entry.k.length * 0.001 });
    }
    scored.sort((a, b) => a.rank - b.rank);
    return scored.slice(0, 7).map((item) => item.entry);
  }, [streetQuery, streets]);

  const handleLaunchSpot = async (opts: {
    id: string;
    level: string;
    lieu?: string;
    x?: number;
    z?: number;
    craft?: string;
    ambiance?: string;
  }) => {
    if (!window.__tarpin || launchingId) return;
    setLaunchingId(opts.id);
    setModal('none');
    try {
      await window.__tarpin.launchSpot({
        level: opts.level,
        lieu: opts.lieu,
        x: opts.x,
        z: opts.z,
        craft: opts.craft || spotCraft,
        ambiance: opts.ambiance || 'doree',
        startNow: true,
      });
    } finally {
      setLaunchingId(null);
    }
  };

  const handleLaunchDaily = async () => {
    if (!window.__tarpin || !dailyData || launchingId) return;
    setLaunchingId('daily');
    setModal('none');
    try {
      await window.__tarpin.startDailyChallenge(dailyData, { rivals: dailyRivals });
    } finally {
      setLaunchingId(null);
    }
  };

  const handleLaunchGrandTour = async (opts?: {
    courseId?: OfficialCourseId;
    craft?: 'quad';
    withRivals?: number;
    ambiance?: string;
    countdown?: boolean;
  }) => {
    if (!window.__tarpin || launchingId) return;
    const cid = opts?.courseId ?? selectedCourse;
    setLaunchingId(cid);
    setModal('none');
    try {
      await window.__tarpin.startDefaultRace({
        courseId: cid,
        craft: opts?.craft ?? raceCraft,
        withRivals: opts?.withRivals ?? raceRivals,
        ambiance: opts?.ambiance ?? raceAmbiance,
        countdown: !!opts?.countdown,
        startNow: true,
      });
    } finally {
      setLaunchingId(null);
    }
  };

  const handleSavePilotName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pilotName.trim().slice(0, 24) || 'Minot de Marseille';
    setPilotName(clean);
    window.__tarpin?.setPilotName(clean);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1800);
  };

  const handleSubmitDailyScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dailyFinish || submitting || submitResult?.done) return;
    setSubmitting(true);
    const cleanName = pilotName.trim().slice(0, 24) || 'Minot de Marseille';
    const pilotId = gameState?.pilotId || '';
    setPilotName(cleanName);
    window.__tarpin?.setPilotName(cleanName);
    try {
      const out = await submitDaily(dailyFinish, dailyData?.challenge, {
        pilotId,
        pilotName: cleanName,
        score: dailyFinish.score,
        bestCombo: dailyFinish.bestCombo,
        maxKmh: dailyFinish.maxKmh,
        timeSec: dailyFinish.timeSec,
        timeLeft: dailyFinish.timeLeft,
        gatesPassed: dailyFinish.gatesPassed,
        won: dailyFinish.won,
        ghost: dailyFinish.ghost,
      });
      if (out.kind !== 'local') {
        setSubmitResult(out.kind === 'published' ? { isNewRecord: out.isNewRecord, done: true }
          : { isNewRecord: false, done: true, message: out.message, refused: out.kind === 'refused' });
        await Promise.all([refreshDaily(), refreshLeaderboard()]);
        return;
      }
      const localNote = out.message;

      const day = dailyFinish.challenge?.date || utcDayKey();
      const bucket = readLocalDailyBucket(day);
      const prevTop = bucket.runs[0]?.score ?? 0;
      bucket.runs.push({
        pilotId,
        pilotName: cleanName,
        score: dailyFinish.score,
        bestCombo: dailyFinish.bestCombo,
        maxKmh: dailyFinish.maxKmh,
        timeSec: dailyFinish.timeSec,
        timeLeft: dailyFinish.timeLeft,
        gatesPassed: dailyFinish.gatesPassed,
        won: dailyFinish.won,
        flight: dailyFinish.flight,
        createdAt: new Date().toISOString(),
      });
      bucket.runs.sort((a, b) => b.score - a.score || (a.timeSec ?? 9999) - (b.timeSec ?? 9999) || b.bestCombo - a.bestCombo);
      bucket.runs = bucket.runs.slice(0, 25);

      let isNewRecord = false;
      if (dailyFinish.score > prevTop && Array.isArray(dailyFinish.ghost) && dailyFinish.ghost.length >= 10) {
        bucket.ghost = dailyFinish.ghost.slice(0, 900);
        bucket.ghostPilot = cleanName;
        isNewRecord = true;
      }
      writeLocalDailyBucket(day, bucket);

      if (pilotId) {
        const map = readLocalPlayers();
        const existing: PlayerRanked = map[pilotId] || {
          pilotId,
          pilotName: cleanName,
          km: 0,
          eur: 0,
          sard: 0,
          style: 0,
          bestCombo: 1,
          maxKmh: 0,
          score: 0,
          updatedAt: new Date().toISOString(),
        };
        existing.pilotName = cleanName;
        existing.style += Math.min(dailyFinish.score, 50000);
        existing.bestCombo = Math.max(existing.bestCombo, dailyFinish.bestCombo);
        existing.maxKmh = Math.max(existing.maxKmh, dailyFinish.maxKmh);
        existing.score = computePlayerScore(existing);
        existing.updatedAt = new Date().toISOString();
        map[pilotId] = existing;
        writeLocalPlayers(map);
      }

      setSubmitResult({ isNewRecord, done: true, message: localNote });
      await Promise.all([refreshDaily(), refreshLeaderboard()]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyChallengeLink = async () => {
    const ch = dailyFinish?.challenge || dailyData?.challenge;
    const url = new URL(/^(app|file):$/.test(window.location.protocol) ? 'https://atoll92.github.io/Tarpin-Haut/play.html' : window.location.href);      // the desktop build shares the public site
    url.search = '';
    if (ch) {
      url.searchParams.set('niveau', ch.level);
      if (ch.lieu && ch.level === 'global') url.searchParams.set('lieu', ch.lieu);
      url.searchParams.set('ciel', ch.ambiance);
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      /* clipboard blocked */
    }
  };

  const inFlight = gameState?.state === 'play' || gameState?.state === 'replay';
  const inPlay = gameState?.state === 'play';
  // the launchers sit in the engine's own menu sheet (#menu-quick), on its home screen only: not in the pause, not on a result
  const quickSlot = useMemo(() => (typeof document !== 'undefined' ? document.getElementById('menu-quick') : null), []);
  const showQuick = !!quickSlot && gameState?.state === 'menu';
  const isRaceCountdown = inFlight && !!gameState?.dailyActive && gameState?.dailyMode === 'race';
  const stress = isRaceCountdown ? (gameState?.dailyStress ?? 0) : 0;
  const cdLeft = gameState?.dailyTimeLeft ?? 0;
  const cdTarget = Math.max(1, gameState?.dailyTargetSec ?? 370);
  const cdCritical = isRaceCountdown && cdLeft <= 15 && !!gameState?.dailyRunning;
  const cdWarn = isRaceCountdown && cdLeft <= 35 && !cdCritical && !!gameState?.dailyRunning;
  const paceDelta = gameState?.dailyPaceDelta ?? 0;
  const pilotPct = Math.min(100, Math.max(0, ((gameState?.gateNext ?? 0) / Math.max(1, gameState?.gateTotal ?? 24)) * 100));
  const aiPct = Math.min(100, Math.max(0, ((cdTarget - cdLeft) / cdTarget) * 100));
  const dailyCourse = courseInfo(dailyData?.challenge?.courseId);
  const dailyAiTargetSec = gameState?.courses?.find((c) => c.id === dailyCourse.id)?.ai ?? dailyData?.challenge?.durationSec ?? 380;

  return (
    <>
      <ServeurOverlay />
      {/* Adrenaline Edge Vignette when AI Countdown tension rises */}
      {isRaceCountdown && stress > 0.05 && (
        <div
          className={`pointer-events-none fixed inset-0 z-20 transition-opacity duration-150 ${cdCritical ? 'animate-pulse' : ''}`}
          style={{
            boxShadow: `inset 0 0 ${Math.round(65 + stress * 120)}px rgba(255, ${cdCritical ? 28 : 76}, ${cdCritical ? 28 : 18}, ${(0.18 + stress * 0.52).toFixed(2)})`,
          }}
        />
      )}

      {/* High-Stakes AI Countdown HUD Strip (New Défi du Jour) */}
      {isRaceCountdown && inPlay && gameState && (
        <div className="pointer-events-none fixed top-14 left-1/2 z-30 w-[min(94vw,680px)] -translate-x-1/2 md:top-3">
          <div
            className={`pointer-events-auto overflow-hidden rounded border bg-[#091118]/94 text-[#f3efe4] shadow-2xl transition-colors ${
              cdCritical
                ? 'border-[#ff3b3b] shadow-[0_0_28px_rgba(255,59,59,0.55)]'
                : cdWarn
                  ? 'border-[#ffb020]'
                  : 'border-[#ff7a1a]/75'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
              <div className="flex items-center gap-2.5">
                <Flame className={`h-4 w-4 shrink-0 ${cdCritical ? 'animate-bounce text-[#ff3b3b]' : 'text-[#ff7a1a]'}`} />
                <div
                  className={`font-osd text-2xl font-bold tracking-tight tabular-nums leading-none ${
                    cdCritical
                      ? 'text-[#ff3b3b]'
                      : cdWarn
                        ? 'text-[#ffb020]'
                        : 'text-[#ffd23a]'
                  }`}
                >
                  {formatRaceTime(cdLeft)}
                </div>
                {!gameState.dailyRunning ? (
                  <span className="rounded bg-[#ff7a1a] px-2 py-0.5 font-osd text-[10px] font-bold uppercase tracking-wider text-[#091118]">
                    Décollez : le compte à rebours part
                  </span>
                ) : (
                  <span
                    className={`rounded px-2 py-0.5 font-osd text-xs font-bold tabular-nums uppercase ${
                      paceDelta <= 0
                        ? 'bg-[#123326] text-[#86dba8]'
                        : 'bg-[#3b1218] text-[#ff5c5c]'
                    }`}
                  >
                    {paceDelta <= 0
                      ? `−${Math.abs(paceDelta).toFixed(1)}s IA`
                      : `+${Math.abs(paceDelta).toFixed(1)}s IA`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 text-xs font-osd">
                {gameState.nextGateName && (
                  <span className="hidden sm:inline font-display text-sm font-bold uppercase tracking-wide text-[#f3efe4]">
                    {gameState.nextGateName}
                  </span>
                )}
                <span className="text-[#86dba8] tabular-nums">
                  {Math.min((gameState.gateNext ?? 0) + 1, gameState.gateTotal ?? 24)}/{gameState.gateTotal ?? 24}
                </span>
                {(gameState.iaTotal ?? 1) > 1 && (
                  <span className="rounded border border-[#2b4558] bg-[#142736] px-1.5 py-0.5 text-[11px] text-[#35d4ff] tabular-nums">
                    {gameState.iaRank === 1 ? '1er' : `${gameState.iaRank}e`}/{gameState.iaTotal}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => window.__tarpin?.finishDailyEarly()}
                  className="rounded border border-[#2b4558] bg-[#142736] px-2 py-0.5 text-[11px] uppercase tracking-wider text-[#9fb2bf] hover:border-[#ff7a1a] hover:text-[#f3efe4]"
                  title="Arrêter le défi ici et voir le résultat"
                >
                  Abandonner
                </button>
              </div>
            </div>

            {/* Live YOU vs AI Progress Duel Bar */}
            <div className="relative h-2 w-full bg-[#132230]">
              <div
                className="absolute inset-y-0 left-0 bg-[#35d4ff]/45 transition-all duration-100"
                style={{ width: `${aiPct.toFixed(1)}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-100 ${
                  pilotPct >= aiPct ? 'bg-[#86dba8]' : 'bg-[#ff7a1a]'
                }`}
                style={{ width: `${pilotPct.toFixed(1)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-1 bg-[#ff3b3b] shadow-[0_0_8px_#ff3b3b]"
                style={{ left: `calc(${aiPct.toFixed(1)}% - 2px)` }}
                title="Rythme meilleur temps IA"
              />
            </div>
          </div>
        </div>
      )}

      {/* Legacy Style Daily HUD Strip (fallback if style mode) */}
      {inPlay && gameState?.dailyActive && gameState?.dailyMode !== 'race' && (
        <div className="pointer-events-none fixed top-3 left-1/2 z-30 -translate-x-1/2">
          <div className="pointer-events-auto flex items-center gap-4 rounded border border-[#ff7a1a]/60 bg-[#091118]/92 px-4 py-1.5 text-[#f3efe4] shadow-lg">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#ff7a1a]" />
              <span className="font-display text-lg font-bold tracking-wide uppercase">
                {gameState.dailyTitle}
              </span>
            </div>
            <div className="h-4 w-px bg-[#2b4558]" />
            <div className="font-osd text-xl text-[#ffd23a] tabular-nums">
              {formatClock(gameState.dailyTimeLeft)}
            </div>
            <div className="h-4 w-px bg-[#2b4558]" />
            <div className="font-osd text-sm tabular-nums">
              <span className="text-[#9fb2bf]">SCORE </span>
              <span className="text-[#86dba8]">{gameState.dailyScore}</span>
            </div>
            <button
              type="button"
              onClick={() => window.__tarpin?.finishDailyEarly()}
              className="rounded border border-[#2b4558] bg-[#142736] px-2.5 py-0.5 font-osd text-xs uppercase tracking-wider text-[#f3efe4] hover:border-[#ff7a1a] hover:text-[#ff7a1a]"
            >
              Terminer
            </button>
          </div>
        </div>
      )}

      {/* Live Official Course Checkpoint Strip during normal race flight */}
      {inPlay && !gameState?.dailyActive && gameState?.play === 'course' && gameState?.nextGateName && (
        <div className="pointer-events-none fixed top-3 left-1/2 z-30 hidden -translate-x-1/2 md:block">
          <div className="flex items-center gap-3 rounded border border-[#86dba8]/60 bg-[#091118]/90 px-4 py-1.5 text-[#f3efe4] shadow-lg">
            <Flag className="h-4 w-4 text-[#86dba8]" />
            <div className="font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">
              Cap sur
            </div>
            <div className="font-display text-lg font-bold tracking-wide uppercase text-[#ffd23a]">
              {gameState.nextGateName}
            </div>
            <div className="h-4 w-px bg-[#2b4558]" />
            <div className="font-osd text-sm text-[#86dba8] tabular-nums">
              {(gameState.gateNext ?? 0) + 1}/{gameState.gateTotal ?? 24}
            </div>
          </div>
        </div>
      )}

      {/* The launchers, at the top of the engine's menu sheet (its home screen): one menu, on a computer as on a phone */}
      {showQuick && quickSlot && createPortal(
        <div className="font-body text-[#f3efe4]">
          <div className="mb-1.5 font-osd text-[11px] uppercase tracking-[0.14em] text-[#9fb2bf]">Jouer dans Marseille</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                refreshDaily();
                setModal('daily');
              }}
              title="Le défi du jour : un parcours de Marseille contre le chrono de l’IA, son fantôme et, si vous voulez, des rivaux IA"
              className="flex flex-col items-start rounded border border-[#ff9447] bg-[#ff7a1a] px-2.5 py-2 text-left text-[#140a01] transition hover:brightness-110"
            >
              <span className="flex items-center gap-1.5 font-display text-[19px] font-extrabold uppercase leading-none tracking-wide">
                <Flame className="h-4 w-4 shrink-0" />
                Défi du jour
              </span>
              <span className="mt-1 font-osd text-[11px] uppercase tracking-wider">{dailyData?.challenge?.number ? `N° ${dailyData.challenge.number} · ` : ''}Battre l’IA · {formatClock(dailyAiTargetSec)}</span>
            </button>
            <button
              type="button"
              onClick={() => setModal('grand-tour')}
              title="Les circuits officiels : La Corniche, le Grand Tour de Marseille et quatre sprints d’une minute, seul ou contre des rivaux IA"
              className="flex flex-col items-start rounded border border-[#86dba8]/70 bg-[#142736] px-2.5 py-2 text-left transition hover:border-[#86dba8] hover:bg-[#183246]"
            >
              <span className="flex items-center gap-1.5 font-display text-[19px] font-extrabold uppercase leading-none tracking-wide text-[#86dba8]">
                <Flag className="h-4 w-4 shrink-0" />
                Circuits
              </span>
              <span className="mt-1 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                {gameState?.cornicheBest
                  ? `Record ${formatRaceTime(gameState.cornicheBest)}`
                  : gameState?.grandTourBest
                    ? `Record ${formatRaceTime(gameState.grandTourBest)}`
                    : 'Corniche · Grand Tour · 4 sprints'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModal('spots')}
              title="Décoller d'un monument ou de n'importe quelle rue de Marseille"
              className="flex flex-col items-start rounded border border-[#2b4558] bg-[#142736] px-2.5 py-2 text-left transition hover:border-[#ff7a1a]"
            >
              <span className="flex items-center gap-1.5 font-display text-[19px] font-extrabold uppercase leading-none tracking-wide">
                <MapPin className="h-4 w-4 shrink-0 text-[#86dba8]" />
                Lieux & rues
              </span>
              <span className="mt-1 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">Vol libre où vous voulez</span>
            </button>
            <button
              type="button"
              onClick={() => {
                refreshLeaderboard();
                setModal('players');
              }}
              title="Le classement des pilotes"
              className="flex flex-col items-start rounded border border-[#2b4558] bg-[#142736] px-2.5 py-2 text-left transition hover:border-[#ffd23a]"
            >
              <span className="flex items-center gap-1.5 font-display text-[19px] font-extrabold uppercase leading-none tracking-wide">
                <Trophy className="h-4 w-4 shrink-0 text-[#ffd23a]" />
                Scores
              </span>
              <span className="mt-1 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">Classement des pilotes</span>
            </button>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#2b4558]/70 pt-2">
            <span className="font-osd text-[11px] uppercase tracking-[0.14em] text-[#9fb2bf]">Ou à votre façon :</span>
            <button
              type="button"
              onClick={() => window.__tarpin?.startTutorial?.()}
              title="Une minute au-dessus du Vieux-Port : décoller, tourner, monter, plonger, se poser"
              className="flex shrink-0 items-center gap-1 whitespace-nowrap font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf] hover:text-[#ff7a1a]"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Tutoriel
            </button>
            <button
              type="button"
              onClick={() => window.__tarpin?.exportPostcard()}
              title="Une carte postale de la vue, 1200 × 630, à partager"
              className="flex shrink-0 items-center gap-1 whitespace-nowrap font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf] hover:text-[#ff7a1a]"
            >
              <Camera className="h-3.5 w-3.5" />
              Carte postale
            </button>
          </div>
        </div>,
        quickSlot,
      )}

      <VersionNotice quiet={inFlight} />
      <Communaute gameState={gameState} />

      {/* MODAL 1: SPOTS MARSEILLE & RECHERCHE DE RUE */}
      {modal === 'spots' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setModal('none');
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded border border-[#2b4558] bg-[#091118] text-[#f3efe4] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2b4558] px-5 py-4">
              <div>
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ff7a1a]">
                  Vol libre · Marseille 3D
                </div>
                <h2 className="font-display text-3xl font-black uppercase">
                  D’où décoller ?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                aria-label="Fermer"
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#ff7a1a] hover:text-[#f3efe4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                <div className="relative">
                  <div className="flex items-center rounded border border-[#2b4558] bg-[#142736] px-3 py-2.5 focus-within:border-[#ff7a1a]">
                    <Search className="mr-2.5 h-4 w-4 shrink-0 text-[#ff7a1a]" />
                    <input
                      type="search"
                      value={streetQuery}
                      onChange={(e) => setStreetQuery(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      onKeyUp={(e) => e.stopPropagation()}
                      placeholder="Une rue de Marseille : rue de Rome, Corniche, Prado…"
                      className="w-full bg-transparent font-body text-sm text-[#f3efe4] placeholder-[#9fb2bf] focus:outline-none"
                    />
                  </div>
                  {streetMatches.length > 0 && (
                    <ul className="mt-2 max-h-52 overflow-y-auto rounded border border-[#2b4558] bg-[#0c1822]">
                      {streetMatches.map((st) => (
                        <li key={`${st.n}-${st.x}-${st.z}`}>
                          <button
                            type="button"
                            onClick={() =>
                              handleLaunchSpot({
                                id: st.n,
                                level: 'global',
                                x: st.x,
                                z: st.z,
                              })
                            }
                            className="flex w-full items-center justify-between border-b border-[#2b4558]/60 px-3.5 py-2.5 text-left hover:bg-[#142736]"
                          >
                            <div>
                              <div className="font-medium text-[#f3efe4]">{st.n}</div>
                              <div className="font-osd text-[11px] uppercase text-[#9fb2bf]">
                                {st.district}
                              </div>
                            </div>
                            <span className="font-osd text-xs uppercase text-[#ff7a1a]">
                              Décoller →
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex overflow-hidden rounded border border-[#2b4558] bg-[#142736]">
                  {(
                    [
                      ['quad', 'Drone'],
                      ['car', "Trott'"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSpotCraft(id)}
                      className={`px-3.5 py-2 font-osd text-xs uppercase tracking-wider transition ${
                        spotCraft === id
                          ? 'bg-[#ff7a1a] font-bold text-[#091118]'
                          : 'text-[#9fb2bf] hover:text-[#f3efe4]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {CURATED_SPOTS.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    disabled={!!launchingId}
                    onClick={() =>
                      handleLaunchSpot({
                        id: spot.id,
                        level: spot.level,
                        lieu: spot.lieu,
                        ambiance: spot.ambiance,
                      })
                    }
                    className="group flex flex-col overflow-hidden rounded border border-[#2b4558] bg-[#142736] text-left transition hover:border-[#ff7a1a]"
                  >
                    <div className="relative h-28 w-full overflow-hidden">
                      <img
                        src={spot.image}
                        alt={spot.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <span className="absolute top-2 right-2 rounded border border-[#2b4558] bg-[#091118]/90 px-2 py-0.5 font-osd text-[10px] uppercase text-[#ff7a1a]">
                        {spot.badge}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <h3 className="font-display text-lg font-bold uppercase text-[#f3efe4]">
                          {spot.title}
                        </h3>
                        <p className="mt-1 text-xs leading-snug text-[#9fb2bf]">
                          {spot.subtitle}
                        </p>
                      </div>
                      <div className="mt-2.5 flex items-center gap-1 font-osd text-[11px] uppercase text-[#86dba8]">
                        <Navigation className="h-3 w-3" />
                        <span>Décoller ici</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CLASSEMENT DES PILOTES (SCORE PAR JOUEUR) */}
      {modal === 'players' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setModal('none');
          }}
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded border border-[#2b4558] bg-[#091118] text-[#f3efe4] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2b4558] px-5 py-4">
              <div>
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ffd23a]">
                  Score cumulé
                </div>
                <h2 className="font-display text-3xl font-black uppercase">
                  Classement des Pilotes
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                aria-label="Fermer"
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#ff7a1a] hover:text-[#f3efe4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSavePilotName}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2b4558] bg-[#142736]/80 px-5 py-3"
            >
              <div className="flex flex-1 items-center gap-2 min-w-[220px]">
                <User className="h-4 w-4 shrink-0 text-[#ff7a1a]" />
                <input
                  type="text"
                  maxLength={24}
                  value={pilotName}
                  onChange={(e) => setPilotName(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onKeyUp={(e) => e.stopPropagation()}
                  placeholder="Votre pseudo de pilote (ex: Minot_13)"
                  className="w-full rounded border border-[#2b4558] bg-[#091118] px-3 py-1.5 font-body text-sm text-[#f3efe4] focus:border-[#ff7a1a] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded bg-[#ff7a1a] px-3.5 py-1.5 font-osd text-xs font-bold uppercase tracking-wider text-[#091118] hover:bg-[#ff9447]"
              >
                {nameSaved ? 'Enregistré' : 'Enregistrer'}
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b4558] bg-[#0c1822] px-5 py-2 font-osd text-[11px] uppercase text-[#9fb2bf]">
              <span>Barème : points de style, + 120 par km volé, + 15 par euro livré, + 40 par sardine</span>
              {isStaticMode && (
                <span className="text-[#ffd23a]">Scores gardés sur cet appareil seulement</span>
              )}
            </div>

            <div className="overflow-y-auto p-5">
              {players.length === 0 ? (
                <div className="rounded border border-[#2b4558] bg-[#0c1822] p-6 text-center text-sm text-[#9fb2bf]">
                  Aucun score enregistré pour l’instant. Décollez dans Marseille pour ouvrir le tableau !
                </div>
              ) : (
                <div className="space-y-2">
                  {players.map((p, idx) => {
                    const isMe = gameState?.pilotId === p.pilotId;
                    return (
                      <div
                        key={p.pilotId}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded border px-3.5 py-2.5 ${
                          isMe
                            ? 'border-[#ff7a1a] bg-[#142736]'
                            : 'border-[#2b4558] bg-[#0c1822]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-7 text-center font-osd text-base tabular-nums ${
                              idx === 0
                                ? 'text-[#ffd23a]'
                                : idx === 1
                                ? 'text-[#cfd6da]'
                                : idx === 2
                                ? 'text-[#cf8f5e]'
                                : 'text-[#9fb2bf]'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="flex items-center gap-2 font-display text-xl font-bold uppercase text-[#f3efe4]">
                              <span>{p.pilotName}</span>
                              {isMe && (
                                <span className="rounded border border-[#ff7a1a] px-1.5 py-0.5 font-osd text-[10px] text-[#ff7a1a]">
                                  VOUS
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-3 font-osd text-[11px] uppercase text-[#9fb2bf] tabular-nums">
                              <span>{p.style} style</span>
                              <span>{p.km.toFixed(1)} km</span>
                              <span>{p.eur.toFixed(0)} €</span>
                              <span>{p.sard} sard</span>
                              <span>×{p.bestCombo} combo</span>
                              <span>{p.maxKmh} km/h</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right font-osd tabular-nums">
                          <div className="text-lg text-[#86dba8]">{p.score}</div>
                          <div className="text-[10px] uppercase text-[#9fb2bf]">pts</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <PiloteDonnees />
          </div>
        </div>
      )}

      {/* MODAL 3: NOUVEAU DÉFI DU JOUR (CONTRE-LA-MONTRE IA) */}
      {modal === 'daily' && dailyData && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setModal('none');
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded border border-[#ff7a1a]/80 bg-[#091118] text-[#f3efe4] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#2b4558] bg-[#142736] px-5 py-4">
              <div>
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ff7a1a]">
                  Défi du jour{dailyData.challenge.number ? ` n° ${dailyData.challenge.number}` : ''} · contre la montre · {new Date(dailyData.challenge.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
                </div>
                <h2 className="font-display text-3xl font-black uppercase">
                  {dailyData.challenge.title}
                </h2>
                <p className="mt-1 text-sm text-[#9fb2bf]">
                  {dailyData.challenge.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                aria-label="Fermer"
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#ff7a1a] hover:text-[#f3efe4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center font-osd tabular-nums">
                <div className="rounded border border-[#ff3b3b]/50 bg-[#1e1217] p-3">
                  <div className="text-[11px] uppercase text-[#ff7a7a]">Temps IA à battre</div>
                  <div className="mt-0.5 text-2xl font-bold text-[#ffd23a]">
                    {formatRaceTime(dailyAiTargetSec)}
                  </div>
                </div>
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#9fb2bf]">Parcours</div>
                  <div className="mt-0.5 text-xl text-[#86dba8]">
                    {dailyData.challenge.gatesCount ?? 24} portes · {dailyData.challenge.km ?? 10.5} km
                  </div>
                </div>
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#9fb2bf]">Avec vous</div>
                  <div className="mt-0.5 truncate text-sm text-[#35d4ff]">
                    {[dailyData.ghostPilot ? `Fantôme de ${dailyData.ghostPilot}` : '', dailyRivals ? `${dailyRivals} IA fort${dailyRivals > 1 ? 's' : ''}` : 'Seul'].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>

              <div className="rounded border border-[#ff7a1a]/40 bg-[#141a22] p-3.5 text-xs text-[#d6dfe5] leading-relaxed">
                <strong className="font-osd uppercase tracking-wider text-[#ff7a1a]">La règle : </strong>
                {dailyCourse.rule}
                {' '}Le fantôme du meilleur pilote du jour vole avec vous ; un nouveau défi chaque jour à minuit.
              </div>

              <DailyRivals value={dailyRivals} onChange={setDailyRivals} ghostPilot={dailyData.ghostPilot} />

              <div>
                <div className="mb-2 font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">
                  Étapes clés · {dailyCourse.route}
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {dailyCourse.stages.map((stage) => (
                    <div
                      key={stage}
                      className="rounded border border-[#2b4558] bg-[#0c1822] px-3 py-1.5 font-osd text-[11px] text-[#f3efe4]"
                    >
                      {stage}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">Les 10 meilleurs du jour</div>
                  <FlightFilter
                    value={dailyFlight}
                    onChange={(f) => {
                      setDailyFlight(f);
                      dailyFlightRef.current = f;
                      refreshDaily(f);
                    }}
                  />
                </div>
                {dailyData.leaderboard.length === 0 ? (
                  <div className="rounded border border-[#2b4558] bg-[#0c1822] p-4 text-center text-sm text-[#9fb2bf]">
                    {dailyFlight ? 'Aucun pilote dans ce mode de pilotage aujourd’hui.' : 'Personne n’a encore battu l’IA aujourd’hui. À vous d’ouvrir le tableau : votre vol deviendra le fantôme à battre.'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {dailyData.leaderboard.map((run, i) => (
                      <div
                        key={`${run.pilotName}-${run.createdAt}-${i}`}
                        className="flex items-center justify-between rounded border border-[#2b4558] bg-[#0c1822] px-3 py-2 font-osd text-sm tabular-nums"
                      >
                        <div className="flex items-center gap-3">
                          <span className={i === 0 ? 'text-[#ffd23a]' : 'text-[#9fb2bf]'}>
                            #{i + 1}
                          </span>
                          <span className="font-body font-semibold text-[#f3efe4]">
                            {run.pilotName}
                          </span>
                          <FlightBadge flight={run.flight} />
                          {run.won && (
                            <span className="rounded bg-[#123326] px-1.5 py-0.5 text-[10px] uppercase text-[#86dba8]">
                              IA battue
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          {typeof run.timeSec === 'number' && run.won ? (
                            <span className="text-[#ffd23a]">{formatRaceTime(run.timeSec)}</span>
                          ) : typeof run.gatesPassed === 'number' ? (
                            <span className="text-[#9fb2bf]">{run.gatesPassed}/{dailyData?.challenge?.gatesCount ?? 24} portes</span>
                          ) : null}
                          <span className="text-[#9fb2bf]">{run.maxKmh} km/h</span>
                          <span className="text-sm text-[#86dba8]">{run.score} pts</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModal('none')}
                  className="rounded border border-[#2b4558] px-4 py-2.5 font-osd text-xs uppercase tracking-wider text-[#9fb2bf] hover:text-[#f3efe4]"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  disabled={!!launchingId}
                  onClick={handleLaunchDaily}
                  className="flex items-center gap-2 rounded bg-[#ff7a1a] px-5 py-2.5 font-osd text-sm font-bold uppercase tracking-wider text-[#091118] hover:bg-[#ff9447]"
                >
                  <Flame className="h-4 w-4 fill-current" />
                  <span>Battre l’IA ({formatClock(dailyAiTargetSec)})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: RÉSULTAT DÉFI DU JOUR (IA BATTUE vs TEMPS ÉCOULÉ) */}
      {modal === 'daily-result' && dailyFinish && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setModal('none');
          }}
        >
          <div
            className={`w-full max-w-lg rounded border bg-[#091118] p-5 text-[#f3efe4] shadow-2xl ${
              dailyFinish.won ? 'border-[#86dba8]' : 'border-[#ff3b3b]'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <div
                  className={`font-osd text-xs uppercase tracking-[0.14em] ${
                    dailyFinish.won ? 'text-[#86dba8]' : 'text-[#ff5c5c]'
                  }`}
                >
                  {dailyFinish.mode === 'race'
                    ? dailyFinish.won
                      ? `CHRONO IA BATTU · ${dailyFinish.challenge.title}`
                      : `TEMPS ÉCOULÉ · ${dailyFinish.challenge.title}`
                    : `Défi terminé · ${dailyFinish.challenge.title}`}
                </div>
                <h2 className="font-display text-4xl font-black uppercase">
                  {dailyFinish.mode === 'race'
                    ? dailyFinish.won
                      ? `IA battue de ${(dailyFinish.timeLeft ?? 0).toFixed(2).replace('.', ',')} s`
                      : `Arrêté à ${dailyFinish.gatesPassed ?? 0}/${dailyFinish.gatesTotal ?? 24} portes`
                    : `${dailyFinish.score} points de style`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                aria-label="Fermer"
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:text-[#f3efe4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center font-osd tabular-nums">
              <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                <div className="text-[11px] uppercase text-[#9fb2bf]">
                  {dailyFinish.mode === 'race' ? 'Votre temps' : 'Meilleur combo'}
                </div>
                <div className="mt-0.5 text-2xl text-[#ffd23a]">
                  {dailyFinish.mode === 'race'
                    ? formatRaceTime(dailyFinish.timeSec ?? 0)
                    : `×${dailyFinish.bestCombo}`}
                </div>
              </div>
              <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                <div className="text-[11px] uppercase text-[#9fb2bf]">Vitesse max.</div>
                <div className="mt-0.5 text-2xl text-[#86dba8]">{dailyFinish.maxKmh} km/h</div>
              </div>
              <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                <div className="text-[11px] uppercase text-[#9fb2bf]">
                  {dailyFinish.mode === 'race' ? 'Temps IA' : 'Objectif'}
                </div>
                <div className="mt-0.5 text-xl text-[#f3efe4]">
                  {dailyFinish.mode === 'race'
                    ? formatRaceTime(dailyFinish.targetSec ?? 370)
                    : dailyFinish.score >= dailyFinish.challenge.targetScore
                      ? 'VALIDÉ'
                      : `${dailyFinish.challenge.targetScore} pts`}
                </div>
              </div>
            </div>

            {!submitResult?.done ? (
              <form onSubmit={handleSubmitDailyScore} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block font-osd text-xs uppercase text-[#9fb2bf]">
                    Votre nom de pilote
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={pilotName}
                    onChange={(e) => setPilotName(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    onKeyUp={(e) => e.stopPropagation()}
                    placeholder="Ex: Minot_13"
                    className="w-full rounded border border-[#2b4558] bg-[#142736] px-3 py-2 font-body text-sm text-[#f3efe4] focus:border-[#ff7a1a] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting || dailyFinish.score <= 0}
                  className="flex w-full items-center justify-center gap-2 rounded bg-[#ff7a1a] py-2.5 font-osd text-sm font-bold uppercase tracking-wider text-[#091118] hover:bg-[#ff9447] disabled:opacity-50"
                >
                  <Flag className="h-4 w-4" />
                  <span>{submitting ? 'Publication…' : dailyFinish.won ? 'Publier mon temps et mon fantôme' : 'Enregistrer ma tentative'}</span>
                </button>
              </form>
            ) : (
              <div className={`mt-4 rounded border bg-[#142736] p-3 text-center font-osd text-sm ${submitResult.refused ? 'border-[#ffd23a] text-[#ffd23a]' : 'border-[#86dba8] text-[#86dba8]'}`}>
                {submitResult.message
                  ? submitResult.message
                  : submitResult.isNewRecord
                  ? 'Nouveau record : votre vol devient le drone fantôme à battre.'
                  : 'Résultat ajouté au classement du jour et à votre profil de pilote.'}
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  window.__tarpin?.exportPostcard({
                    title: `DÉFI DU JOUR · ${dailyFinish.challenge.title.toUpperCase()}`,
                    scoreText: dailyFinish.mode === 'race'
                      ? dailyFinish.won
                        ? `IA BATTUE · ${formatRaceTime(dailyFinish.timeSec ?? 0)}`
                        : `${dailyFinish.gatesPassed ?? 0}/${dailyFinish.challenge.gatesCount ?? 24} PORTES · ${dailyFinish.maxKmh} KM/H`
                      : `${dailyFinish.score} PTS · COMBO ×${dailyFinish.bestCombo}`,
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded border border-[#2b4558] bg-[#142736] px-3 py-2 font-osd text-xs uppercase text-[#f3efe4] hover:border-[#ff7a1a]"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Carte postale</span>
              </button>
              <button
                type="button"
                onClick={handleCopyChallengeLink}
                className="flex items-center justify-center gap-1.5 rounded border border-[#2b4558] bg-[#142736] px-3 py-2 font-osd text-xs uppercase text-[#f3efe4] hover:border-[#ff7a1a]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-[#86dba8]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedLink ? 'Copié' : 'Défier un ami'}</span>
              </button>
              <button
                type="button"
                onClick={handleLaunchDaily}
                className="flex items-center justify-center gap-1.5 rounded border border-[#ff7a1a] bg-[#0c1822] px-3 py-2 font-osd text-xs font-bold uppercase text-[#ff7a1a] hover:bg-[#ff7a1a] hover:text-[#091118]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Revanche</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: CIRCUITS OFFICIELS (LA CORNICHE + GRAND TOUR DE MARSEILLE) */}
      {modal === 'grand-tour' && (() => {
        const info = courseInfo(selectedCourse);
        const stages = info.stages;
        const live = gameState?.courses?.find((c) => c.id === info.id);
        const bestSec = live?.best;
        const aiSec = live?.ai ?? 380;
        return (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') setModal('none');
            }}
          >
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded border border-[#86dba8]/70 bg-[#091118] text-[#f3efe4] shadow-2xl">
              <div className="flex items-start justify-between border-b border-[#2b4558] bg-[#142736] px-5 py-4">
                <div>
                  <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#86dba8]">{info.kicker}</div>
                  <h2 className="font-display text-3xl font-black uppercase">{info.title}</h2>
                  <p className="mt-1 text-sm text-[#9fb2bf]">{info.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setModal('none')}
                  aria-label="Fermer"
                  className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#86dba8] hover:text-[#f3efe4]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto p-5 space-y-4">
                {/* Official Course Switcher: the two big courses, then the sprints */}
                <div className="grid grid-cols-2 gap-2">
                  {COURSE_ORDER.filter((id) => !COURSE_INFO[id].sprint).map((id) => {
                    const c = COURSE_INFO[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedCourse(id)}
                        className={`rounded border p-3 text-left transition ${selectedCourse === id ? 'border-[#ff7a1a] bg-[#1e2630]' : 'border-[#2b4558] bg-[#0c1822] hover:border-[#86dba8]'}`}
                      >
                        <div className="flex items-center justify-between font-osd text-[10px] uppercase tracking-wider">
                          <span className="text-[#ff7a1a]">{c.badge}</span>
                          <span className="text-[#9fb2bf]">{String(c.km).replace('.', ',')} km</span>
                        </div>
                        <div className="mt-0.5 font-display text-xl font-bold uppercase text-[#f3efe4]">{c.short}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {COURSE_ORDER.filter((id) => COURSE_INFO[id].sprint).map((id) => {
                    const c = COURSE_INFO[id];
                    const rec = gameState?.courses?.find((x) => x.id === id)?.best;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedCourse(id)}
                        className={`rounded border p-2.5 text-left transition ${selectedCourse === id ? 'border-[#ffd23a] bg-[#1e2630]' : 'border-[#2b4558] bg-[#0c1822] hover:border-[#ffd23a]'}`}
                      >
                        <div className="flex items-center justify-between font-osd text-[10px] uppercase tracking-wider">
                          <span className="text-[#ffd23a]">Sprint</span>
                          <span className="text-[#9fb2bf]">{rec ? formatRaceTime(rec) : `${c.gates} portes`}</span>
                        </div>
                        <div className="mt-0.5 font-display text-base font-bold uppercase leading-tight text-[#f3efe4]">{c.short}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center font-osd tabular-nums">
                  <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                    <div className="text-[11px] uppercase text-[#ffd23a]">Médaille d’or</div>
                    <div className="mt-0.5 text-xl text-[#ffd23a]">
                      {live?.gold ? formatRaceTime(live.gold) : '—'}
                    </div>
                  </div>
                  <div className="rounded border border-[#ff3b3b]/50 bg-[#1e1217] p-3">
                    <div className="text-[11px] uppercase text-[#ff7a7a]">Meilleur temps IA</div>
                    <div className="mt-0.5 text-xl text-[#ff7a1a]">
                      {formatRaceTime(aiSec)}
                    </div>
                  </div>
                  <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                    <div className="text-[11px] uppercase text-[#9fb2bf]">Votre record</div>
                    <div className="mt-0.5 text-xl text-[#86dba8]">
                      {bestSec ? formatRaceTime(bestSec) : '—'}
                    </div>
                  </div>
                </div>
                {/* the hidden fourth medal (game-src/68-tarpin-fort.js): its time only once gold is held on this course */}
                {live?.fort ? (
                  <div data-tarpin-fort={live.fortHeld ? 'obtenue' : 'revelee'} className="flex items-center justify-between rounded border border-[#ff5cbe]/60 bg-[#1e1220] px-3 py-2 font-osd text-xs uppercase tracking-wider tabular-nums">
                    <span className="text-[#ff5cbe]">Médaille Tarpin Fort · {formatRaceTime(live.fort)}</span>
                    <span className="text-[#f3efe4]">{live.fortHeld ? `Obtenue · ${formatRaceTime(live.fortHeld)}` : 'Révélée par votre or'}</span>
                  </div>
                ) : (
                  <div data-tarpin-fort="cachee" className="rounded border border-dashed border-[#2b4558] px-3 py-2 font-osd text-[11px] uppercase tracking-wider text-[#5f7684]">
                    Une médaille cachée attend au-delà de l’or
                  </div>
                )}

                <div>
                  <div className="mb-2 font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">
                    Les {info.gates} portes, dans l’ordre
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {stages.map((stage) => (
                      <div
                        key={stage}
                        className="rounded border border-[#2b4558] bg-[#0c1822] px-3 py-1.5 font-osd text-xs text-[#f3efe4]"
                      >
                        {stage}
                      </div>
                    ))}
                  </div>
                </div>

                <CourseBoard courseId={selectedCourse} pilotId={gameState?.pilotId} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                      Rivaux IA
                    </div>
                    <div className="flex overflow-hidden rounded border border-[#2b4558] bg-[#142736]">
                      {[0, 1, 2, 3].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRaceRivals(n)}
                          className={`flex-1 py-2 font-osd text-xs uppercase transition ${
                            raceRivals === n
                              ? 'bg-[#ff7a1a] font-bold text-[#091118]'
                              : 'text-[#9fb2bf] hover:text-[#f3efe4]'
                          }`}
                        >
                          {n === 0 ? 'Solo' : `${n} IA`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                      Ciel
                    </div>
                    <div className="flex overflow-hidden rounded border border-[#2b4558] bg-[#142736]">
                      {(
                        [
                          ['doree', 'Doré'],
                          ['mistral', 'Mistral'],
                          ['crepuscule', 'Soir'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setRaceAmbiance(id)}
                          className={`flex-1 py-2 font-osd text-xs uppercase transition ${
                            raceAmbiance === id
                              ? 'bg-[#ffd23a] font-bold text-[#091118]'
                              : 'text-[#9fb2bf] hover:text-[#f3efe4]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModal('none')}
                    className="rounded border border-[#2b4558] px-4 py-2.5 font-osd text-xs uppercase tracking-wider text-[#9fb2bf] hover:text-[#f3efe4]"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      refreshDaily();
                      setModal('daily');
                    }}
                    title="Le contre-la-montre contre l’IA, avec le fantôme du jour, est le Défi du jour"
                    className="flex items-center gap-2 rounded border border-[#ff7a1a] px-4 py-2.5 font-osd text-xs font-bold uppercase tracking-wider text-[#ff7a1a] hover:bg-[#ff7a1a] hover:text-[#091118]"
                  >
                    <Flame className="h-4 w-4" />
                    <span>Contre la montre : Défi du jour</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!launchingId}
                    onClick={() => handleLaunchGrandTour({ courseId: selectedCourse, countdown: false })}
                    className="flex items-center gap-2 rounded bg-[#86dba8] px-5 py-2.5 font-osd text-sm font-bold uppercase tracking-wider text-[#091118] hover:brightness-110"
                  >
                    <Flag className="h-4 w-4" />
                    <span>Course</span>
                  </button>
                </div>

                {/* « Livraison Tarpin Chaud » (game-src/71-arcade.js): the arcade mode, its two boards */}
                <div className="space-y-3 rounded border border-[#ff7a1a]/50 bg-[#1a120b] p-3" id="arcade-shell">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-osd text-xs uppercase tracking-wider text-[#ff7a1a]">Arcade</div>
                      <div className="font-body text-sm font-semibold text-[#f3efe4]">Livraison Tarpin Chaud</div>
                      <div className="text-[11px] text-[#9fb2bf]">3 minutes, des commandes à enchaîner : chaque livraison rallonge le chrono, sans casse le pourboire grimpe.</div>
                    </div>
                    <div className="flex gap-2">
                      {([['quad', 'Drone'], ['car', 'Trottinette']] as const).map(([craft, label]) => (
                        <button
                          key={craft}
                          type="button"
                          data-arc={craft}
                          disabled={!window.__tarpin?.arcade}
                          onClick={() => {
                            setModal('none');
                            void window.__tarpin?.arcade?.start(craft);
                          }}
                          className="rounded bg-[#ff7a1a] px-4 py-2 font-osd text-xs font-bold uppercase tracking-wider text-[#091118] hover:brightness-110 disabled:opacity-50"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ArcadeBoard craft="drone" pilotId={gameState?.pilotId} />
                    <ArcadeBoard craft="trott" pilotId={gameState?.pilotId} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
