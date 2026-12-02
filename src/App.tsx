import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Flag,
  Flame,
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
  PlayerRanked,
  StreetEntry,
  TarpinState,
} from './types/tarpin';

type ActiveModal = 'none' | 'spots' | 'players' | 'daily' | 'daily-result' | 'grand-tour';

const GRAND_TOUR_STAGES = [
  "01 · Sous L'Ombrière",
  '02–05 · Vieux-Port, Fort Saint-Jean & MUCEM',
  '06–10 · Cap du Pharo → Basilique Bonne Mère',
  '11–13 · Plongeon Vauban, Castellane & Le Kiosque',
  '14–16 · Cours Julien, La Plaine & Les Réformés',
  '17–19 · Palais Longchamp, La Friche & Saint-Charles',
  "20–21 · Passage dans l'arche de la Porte d'Aix",
  '22–24 · Le Panier, La Major & Sprint Vieux-Port',
];

interface SpotCard {
  id: string;
  title: string;
  subtitle: string;
  level: 'global' | 'marseille' | 'monde' | 'bureau';
  lieu?: string;
  craft?: 'quad' | 'plane' | 'car';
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

const DAILY_THEMES = [
  {
    id: 'vieux-port-ombriere',
    title: 'Slalom du Vieux-Port',
    subtitle: 'Passez sous l’Ombrière et filez au ras des mâts à pleine vitesse',
    level: 'global',
    lieu: 'vieux-port',
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 1200,
    durationSec: 60,
    spot: { x: -83, z: 75.8, yOffset: 10 },
  },
  {
    id: 'plongeon-bonne-mere',
    title: 'Plongeon de la Bonne Mère',
    subtitle: 'Décollez de la colline de Vauban et enchaînez les plongeons vers le port',
    level: 'global',
    lieu: 'bonne-mere',
    craft: 'quad' as const,
    ambiance: 'crepuscule',
    targetScore: 1500,
    durationSec: 60,
    spot: { x: -140.6, z: 389, yOffset: 24 },
  },
  {
    id: 'soiree-velodrome',
    title: 'Nuit au Vélodrome',
    subtitle: 'Plongez dans l’arène illuminée et frôlez la couverture du stade',
    level: 'global',
    lieu: 'velodrome',
    craft: 'quad' as const,
    ambiance: 'match',
    targetScore: 1400,
    durationSec: 60,
    spot: { x: 337.5, z: 747.1, yOffset: 18 },
  },
  {
    id: 'rues-panier-major',
    title: 'Rues du Panier & Major',
    subtitle: 'Enchaînez les passages étroits entre les façades historiques',
    level: 'global',
    lieu: 'panier',
    craft: 'quad' as const,
    ambiance: 'matin',
    targetScore: 1300,
    durationSec: 60,
    spot: { x: -230.9, z: -49, yOffset: 12 },
  },
  {
    id: 'arches-vallon',
    title: 'Arches du Vallon des Auffes',
    subtitle: 'Passez sous le viaduc et rasez les flots de la Corniche',
    level: 'global',
    lieu: 'vallon-des-auffes',
    craft: 'quad' as const,
    ambiance: 'mistral',
    targetScore: 1600,
    durationSec: 60,
    spot: { x: -560, z: 357, yOffset: 14 },
  },
  {
    id: 'rue-italie-express',
    title: "Sprint Rue d'Italie",
    subtitle: 'Accès rapide : rase-mottes et frôlements au cœur du 6e arrondissement',
    level: 'marseille',
    lieu: 'rue-italie',
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 1000,
    durationSec: 60,
    spot: { x: 0, z: 0, yOffset: 8 },
  },
];

const LOCAL_PLAYERS_KEY = 'tarpin-local-players';
const localDailyKey = (day: string) => `tarpin-local-daily-${day}`;

function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function localDailyChallenge(dateStr = utcDayKey()) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % DAILY_THEMES.length;
  return { date: dateStr, ...DAILY_THEMES[idx] };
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

async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

let engineBootPromise: Promise<unknown> | null = null;
function bootGameEngine(): Promise<unknown> {
  if (!engineBootPromise) {
    const engineUrl = new URL('tarpin-engine.js', document.baseURI).href;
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
  const [spotCraft, setSpotCraft] = useState<'quad' | 'plane' | 'car'>('quad');
  const [raceCraft, setRaceCraft] = useState<'quad' | 'plane'>('quad');
  const [raceRivals, setRaceRivals] = useState<number>(2);
  const [raceAmbiance, setRaceAmbiance] = useState<string>('doree');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [spotlightDismissed, setSpotlightDismissed] = useState(false);

  const [pilotName, setPilotName] = useState<string>(() => {
    try {
      return localStorage.getItem('tarpin-pilot-name') || '';
    } catch {
      return '';
    }
  });
  const [nameSaved, setNameSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ isNewRecord: boolean; done: boolean } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isStaticMode, setIsStaticMode] = useState(false);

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

  const refreshDaily = useCallback(async () => {
    const json = await fetchJsonSafe<DailyResponse>('./api/daily');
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
      leaderboard: bucket.runs.slice(0, 10),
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
      const json = await fetchJsonSafe<{ players: PlayerRanked[] }>('./api/players/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(detail),
      });
      if (json && Array.isArray(json.players)) {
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
      await window.__tarpin.startDailyChallenge(dailyData);
    } finally {
      setLaunchingId(null);
    }
  };

  const handleLaunchGrandTour = async (opts?: {
    craft?: 'quad' | 'plane';
    withRivals?: number;
    ambiance?: string;
  }) => {
    if (!window.__tarpin || launchingId) return;
    setLaunchingId('grand-tour');
    setModal('none');
    try {
      await window.__tarpin.startDefaultRace({
        craft: opts?.craft ?? raceCraft,
        withRivals: opts?.withRivals ?? raceRivals,
        ambiance: opts?.ambiance ?? raceAmbiance,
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
      const json = await fetchJsonSafe<{ isNewRecord: boolean }>('./api/daily/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pilotId,
          pilotName: cleanName,
          score: dailyFinish.score,
          bestCombo: dailyFinish.bestCombo,
          maxKmh: dailyFinish.maxKmh,
          ghost: dailyFinish.ghost,
        }),
      });
      if (json) {
        setSubmitResult({ isNewRecord: json.isNewRecord, done: true });
        await Promise.all([refreshDaily(), refreshLeaderboard()]);
        return;
      }

      const day = dailyFinish.challenge?.date || utcDayKey();
      const bucket = readLocalDailyBucket(day);
      const prevTop = bucket.runs[0]?.score ?? 0;
      bucket.runs.push({
        pilotId,
        pilotName: cleanName,
        score: dailyFinish.score,
        bestCombo: dailyFinish.bestCombo,
        maxKmh: dailyFinish.maxKmh,
        createdAt: new Date().toISOString(),
      });
      bucket.runs.sort((a, b) => b.score - a.score || b.bestCombo - a.bestCombo);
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

      setSubmitResult({ isNewRecord, done: true });
      await Promise.all([refreshDaily(), refreshLeaderboard()]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyChallengeLink = async () => {
    const ch = dailyFinish?.challenge || dailyData?.challenge;
    const url = new URL(window.location.href);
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

  const topPlayer = players[0];
  const myRank = gameState?.pilotId
    ? players.findIndex((p) => p.pilotId === gameState.pilotId) + 1
    : 0;
  const topDailyRun = dailyData?.leaderboard[0];
  const inFlight = gameState?.state === 'play' || gameState?.state === 'replay';
  const showMenuWidgets = !inFlight;

  return (
    <>
      {/* Live Daily Challenge HUD Strip during active flight */}
      {inFlight && gameState?.dailyActive && (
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
            {gameState.hasGhost && (
              <>
                <div className="h-4 w-px bg-[#2b4558] hidden sm:block" />
                <div className="hidden font-osd text-xs text-[#35d4ff] sm:block">
                  FANTÔME : {gameState.ghostPilot || '#1'}
                </div>
              </>
            )}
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

      {/* Live Grand Tour Checkpoint Strip during active race flight */}
      {inFlight && !gameState?.dailyActive && gameState?.play === 'course' && gameState?.nextGateName && (
        <div className="pointer-events-none fixed top-3 left-1/2 z-30 -translate-x-1/2">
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

      {/* Desktop Top-Right Viral Action Bar (clear of left #menu sheet) */}
      {showMenuWidgets && (
        <div className="pointer-events-none fixed top-4 right-4 z-30 hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModal('grand-tour')}
            className="pointer-events-auto flex items-center gap-2 rounded border border-[#86dba8]/80 bg-[#091118]/95 px-3.5 py-2 text-left transition hover:border-[#ffd23a] hover:bg-[#142736]"
          >
            <Flag className="h-4 w-4 shrink-0 text-[#86dba8]" />
            <div>
              <div className="font-osd text-[11px] uppercase tracking-wider text-[#86dba8]">
                Circuit Officiel · 24 Portes
              </div>
              <div className="font-display text-base font-bold leading-none text-[#f3efe4] uppercase">
                Grand Tour{gameState?.grandTourBest ? ` · ${formatRaceTime(gameState.grandTourBest)}` : ' · 11 km'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              refreshDaily();
              setModal('daily');
            }}
            className="pointer-events-auto flex items-center gap-2 rounded border border-[#ff7a1a]/70 bg-[#091118]/95 px-3.5 py-2 text-left transition hover:border-[#ffd23a] hover:bg-[#142736]"
          >
            <Flame className="h-4 w-4 shrink-0 text-[#ff7a1a]" />
            <div>
              <div className="font-osd text-[11px] uppercase tracking-wider text-[#ff7a1a]">
                Défi du Jour
              </div>
              <div className="font-display text-base font-bold leading-none text-[#f3efe4] uppercase">
                {dailyData?.challenge.title || 'Chargement…'}
                {topDailyRun ? ` · ${topDailyRun.score} pts` : ''}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              refreshLeaderboard();
              setModal('players');
            }}
            className="pointer-events-auto flex items-center gap-2 rounded border border-[#2b4558] bg-[#091118]/95 px-3.5 py-2 text-left transition hover:border-[#ff7a1a] hover:bg-[#142736]"
          >
            <Trophy className="h-4 w-4 shrink-0 text-[#ffd23a]" />
            <div>
              <div className="font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                Classement Pilotes
              </div>
              <div className="font-display text-base font-bold leading-none text-[#f3efe4] uppercase">
                {topPlayer && topPlayer.score > 0
                  ? `#1 ${topPlayer.pilotName} · ${topPlayer.score} pts`
                  : myRank > 0
                  ? `Votre rang : #${myRank}`
                  : 'Scores en direct'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setModal('spots')}
            className="pointer-events-auto flex items-center gap-2 rounded border border-[#2b4558] bg-[#091118]/95 px-3.5 py-2 text-left transition hover:border-[#ff7a1a] hover:bg-[#142736]"
          >
            <MapPin className="h-4 w-4 shrink-0 text-[#86dba8]" />
            <div>
              <div className="font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                Marseille 3D
              </div>
              <div className="font-display text-base font-bold leading-none text-[#f3efe4] uppercase">
                Départ Express & Rues
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => window.__tarpin?.exportPostcard()}
            title="Exporter une carte postale Marseille 1200×630 PNG"
            className="pointer-events-auto flex items-center gap-1.5 rounded border border-[#2b4558] bg-[#091118]/95 px-3 py-2.5 font-osd text-xs uppercase tracking-wider text-[#f3efe4] transition hover:border-[#ff7a1a] hover:text-[#ff7a1a]"
          >
            <Camera className="h-4 w-4" />
            <span>Carte</span>
          </button>
        </div>
      )}

      {/* Mobile Floating Marseille Launcher */}
      {showMenuWidgets && modal === 'none' && (
        <div className="fixed right-3 bottom-3 z-30 flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setModal('grand-tour')}
            className="flex items-center gap-1.5 rounded border border-[#86dba8] bg-[#091118]/95 px-3 py-2 font-osd text-xs uppercase tracking-wider text-[#86dba8] shadow-lg"
          >
            <Flag className="h-3.5 w-3.5" />
            <span>Circuit</span>
          </button>
          <button
            type="button"
            onClick={() => {
              refreshLeaderboard();
              setModal('players');
            }}
            className="flex items-center gap-1.5 rounded border border-[#2b4558] bg-[#091118]/95 px-3 py-2 font-osd text-xs uppercase tracking-wider text-[#ffd23a] shadow-lg"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Scores</span>
          </button>
          <button
            type="button"
            onClick={() => {
              refreshDaily();
              setModal('daily');
            }}
            className="flex items-center gap-1.5 rounded border border-[#ff7a1a] bg-[#091118]/95 px-3 py-2 font-osd text-xs uppercase tracking-wider text-[#ff7a1a] shadow-lg"
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Défi</span>
          </button>
          <button
            type="button"
            onClick={() => setModal('spots')}
            className="flex items-center gap-1.5 rounded border border-[#2b4558] bg-[#091118]/95 px-3 py-2 font-osd text-xs uppercase tracking-wider text-[#f3efe4] shadow-lg"
          >
            <MapPin className="h-3.5 w-3.5 text-[#86dba8]" />
            <span>Rues</span>
          </button>
        </div>
      )}

      {/* Desktop Bottom-Right Quick-Drop Spotlight Card (when still in Bureau test) */}
      {showMenuWidgets && modal === 'none' && gameState && !gameState.city && !spotlightDismissed && (
        <div className="pointer-events-auto fixed right-5 bottom-5 z-30 hidden w-[420px] max-w-[calc(100vw-505px)] rounded border border-[#2b4558] bg-[#091118]/95 p-4 text-[#f3efe4] shadow-2xl md:block">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-osd text-[11px] uppercase tracking-[0.12em] text-[#ff7a1a]">
                Décollage instantané · 20 km²
              </div>
              <h2 className="font-display text-2xl font-black leading-tight uppercase">
                Plongez directement dans Marseille
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSpotlightDismissed(true)}
              aria-label="Masquer cet encart"
              className="rounded border border-transparent p-1 text-[#9fb2bf] hover:border-[#2b4558] hover:text-[#f3efe4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-3">
            <div className="flex items-center rounded border border-[#2b4558] bg-[#142736] px-2.5 py-1.5 focus-within:border-[#ff7a1a]">
              <Search className="mr-2 h-4 w-4 shrink-0 text-[#9fb2bf]" />
              <input
                type="search"
                value={streetQuery}
                onChange={(e) => setStreetQuery(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                onKeyUp={(e) => e.stopPropagation()}
                placeholder="Cherche ta rue (Canebière, Corniche, Panier…)"
                className="w-full bg-transparent font-body text-sm text-[#f3efe4] placeholder-[#9fb2bf] focus:outline-none"
              />
            </div>
            {streetMatches.length > 0 && (
              <ul className="mt-1.5 max-h-44 overflow-y-auto rounded border border-[#2b4558] bg-[#0c1822]">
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
                      className="flex w-full items-center justify-between border-b border-[#2b4558]/60 px-3 py-2 text-left text-sm hover:bg-[#142736]"
                    >
                      <span className="font-medium text-[#f3efe4]">{st.n}</span>
                      <span className="font-osd text-[11px] uppercase text-[#ff7a1a]">
                        {st.district} →
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {CURATED_SPOTS.slice(0, 3).map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() =>
                  handleLaunchSpot({
                    id: spot.id,
                    level: spot.level,
                    lieu: spot.lieu,
                    ambiance: spot.ambiance,
                  })
                }
                className="group relative overflow-hidden rounded border border-[#2b4558] bg-[#142736] text-left transition hover:border-[#ff7a1a]"
              >
                <img
                  src={spot.image}
                  alt={spot.title}
                  className="h-20 w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="bg-[#091118]/95 px-2 py-1.5">
                  <div className="truncate font-display text-sm font-bold uppercase text-[#f3efe4]">
                    {spot.title}
                  </div>
                  <div className="font-osd text-[10px] uppercase text-[#ff7a1a]">
                    {spot.badge}
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                handleLaunchSpot({
                  id: 'rue-italie',
                  level: 'marseille',
                  ambiance: 'doree',
                })
              }
              className="flex items-center gap-1.5 rounded border border-[#2b4558] bg-[#142736] px-2.5 py-1.5 font-osd text-xs uppercase text-[#9fb2bf] hover:border-[#86dba8] hover:text-[#86dba8]"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>9 Mo</span>
            </button>
            <button
              type="button"
              disabled={!!launchingId}
              onClick={() => handleLaunchGrandTour({ craft: 'quad', withRivals: 2, ambiance: 'doree' })}
              className="flex items-center gap-1.5 rounded border border-[#86dba8] bg-[#142736] px-3 py-1.5 font-osd text-xs font-bold uppercase tracking-wider text-[#86dba8] hover:bg-[#86dba8] hover:text-[#091118]"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>Grand Tour (24 portes)</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchDaily}
              className="flex items-center gap-1.5 rounded bg-[#ff7a1a] px-3 py-1.5 font-osd text-xs font-bold uppercase tracking-wider text-[#091118] hover:bg-[#ff9447]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Défi du Jour</span>
            </button>
          </div>
        </div>
      )}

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
                  Décollage Express · Marseille 3D
                </div>
                <h2 className="font-display text-3xl font-black uppercase">
                  Choisissez votre rue ou monument
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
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
                      placeholder="Rechercher n'importe quelle rue de Marseille (ex: Rue de Rome, Corniche, Prado…)"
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
                      ['plane', 'Avion'],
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
                  Score Cumulé · En direct
                </div>
                <h2 className="font-display text-3xl font-black uppercase">
                  Classement des Pilotes
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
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
                {nameSaved ? 'Enregistré' : 'Valider pseudo'}
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b4558] bg-[#0c1822] px-5 py-2 font-osd text-[11px] uppercase text-[#9fb2bf]">
              <span>Barème : points de style + 120 pts/km volé + 15 pts/€ livré + 40 pts/sardine</span>
              {isStaticMode && (
                <span className="text-[#ffd23a]">Mode autonome · scores enregistrés sur cet appareil</span>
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
          </div>
        </div>
      )}

      {/* MODAL 3: DÉFI DU JOUR & DRONE FANTÔME */}
      {modal === 'daily' && dailyData && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setModal('none');
          }}
        >
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded border border-[#ff7a1a]/70 bg-[#091118] text-[#f3efe4] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#2b4558] bg-[#142736] px-5 py-4">
              <div>
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ff7a1a]">
                  Défi du Jour · {dailyData.challenge.date}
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
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#ff7a1a] hover:text-[#f3efe4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center font-osd tabular-nums">
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#9fb2bf]">Chrono</div>
                  <div className="mt-0.5 text-xl text-[#ffd23a]">
                    {dailyData.challenge.durationSec} s
                  </div>
                </div>
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#9fb2bf]">Objectif</div>
                  <div className="mt-0.5 text-xl text-[#86dba8]">
                    {dailyData.challenge.targetScore} pts
                  </div>
                </div>
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#9fb2bf]">Fantôme #1</div>
                  <div className="mt-0.5 truncate text-sm text-[#35d4ff]">
                    {dailyData.ghostPilot || 'Place libre !'}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">
                  Top 10 du Jour
                </div>
                {dailyData.leaderboard.length === 0 ? (
                  <div className="rounded border border-[#2b4558] bg-[#0c1822] p-4 text-center text-sm text-[#9fb2bf]">
                    Aucun chrono enregistré aujourd’hui. Signez le premier vol pour devenir le Drone Fantôme #1 à battre !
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
                        </div>
                        <div className="flex items-center gap-4 text-xs">
                          <span className="text-[#9fb2bf]">×{run.bestCombo}</span>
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
                  <Play className="h-4 w-4 fill-current" />
                  <span>Lancer le Défi ({dailyData.challenge.durationSec}s)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: RÉSULTAT DÉFI DU JOUR & PARTAGE VIRAL */}
      {modal === 'daily-result' && dailyFinish && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setModal('none');
          }}
        >
          <div className="w-full max-w-lg rounded border border-[#ff7a1a] bg-[#091118] p-5 text-[#f3efe4] shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ff7a1a]">
                  Run Terminé · {dailyFinish.challenge.title}
                </div>
                <h2 className="font-display text-4xl font-black uppercase">
                  {dailyFinish.score} Points de Style
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:text-[#f3efe4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center font-osd tabular-nums">
              <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                <div className="text-[11px] uppercase text-[#9fb2bf]">Combo Max</div>
                <div className="mt-0.5 text-2xl text-[#ffd23a]">×{dailyFinish.bestCombo}</div>
              </div>
              <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                <div className="text-[11px] uppercase text-[#9fb2bf]">Pointe</div>
                <div className="mt-0.5 text-2xl text-[#86dba8]">{dailyFinish.maxKmh} km/h</div>
              </div>
              <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                <div className="text-[11px] uppercase text-[#9fb2bf]">Objectif</div>
                <div className="mt-0.5 text-lg text-[#f3efe4]">
                  {dailyFinish.score >= dailyFinish.challenge.targetScore ? 'VALIDÉ' : `${dailyFinish.challenge.targetScore} pts`}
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
                  <span>{submitting ? 'Publication…' : 'Publier & Sauver Fantôme'}</span>
                </button>
              </form>
            ) : (
              <div className="mt-4 rounded border border-[#86dba8] bg-[#142736] p-3 text-center font-osd text-sm text-[#86dba8]">
                {submitResult.isNewRecord
                  ? 'NOUVEAU RECORD ! Votre vol est maintenant le Drone Fantôme #1 à battre.'
                  : 'Score publié au classement du jour et ajouté à votre profil pilote !'}
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  window.__tarpin?.exportPostcard({
                    title: `DÉFI DU JOUR · ${dailyFinish.challenge.title.toUpperCase()}`,
                    scoreText: `${dailyFinish.score} PTS · COMBO ×${dailyFinish.bestCombo}`,
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded border border-[#2b4558] bg-[#142736] px-3 py-2 font-osd text-xs uppercase text-[#f3efe4] hover:border-[#ff7a1a]"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Carte PNG</span>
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
                className="flex items-center justify-center gap-1.5 rounded border border-[#ff7a1a] bg-[#0c1822] px-3 py-2 font-osd text-xs uppercase text-[#ff7a1a] hover:bg-[#ff7a1a] hover:text-[#091118]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Rejouer</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 5: GRAND TOUR DE MARSEILLE (CIRCUIT PAR DÉFAUT 24 PORTES) */}
      {modal === 'grand-tour' && (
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
                <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#86dba8]">
                  Circuit Officiel par Défaut · 24 Portes · 11,1 km
                </div>
                <h2 className="font-display text-3xl font-black uppercase">
                  Grand Tour de Marseille
                </h2>
                <p className="mt-1 text-sm text-[#9fb2bf]">
                  Départ sous l’Ombrière, rase-mottes sur le Vieux-Port, ascension de la Bonne Mère, Palais Longchamp, La Friche et passage dans l’arche de la Porte d’Aix.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="rounded border border-[#2b4558] p-2 text-[#9fb2bf] hover:border-[#86dba8] hover:text-[#f3efe4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center font-osd tabular-nums">
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#ffd23a]">Médaille d’Or</div>
                  <div className="mt-0.5 text-xl text-[#ffd23a]">
                    {raceCraft === 'plane' ? '06:30' : '06:00'}
                  </div>
                </div>
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#cfd6da]">Argent</div>
                  <div className="mt-0.5 text-xl text-[#cfd6da]">
                    {raceCraft === 'plane' ? '07:45' : '07:15'}
                  </div>
                </div>
                <div className="rounded border border-[#2b4558] bg-[#142736] p-3">
                  <div className="text-[11px] uppercase text-[#9fb2bf]">Votre Record</div>
                  <div className="mt-0.5 text-xl text-[#86dba8]">
                    {gameState?.grandTourBest ? formatRaceTime(gameState.grandTourBest) : '—'}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">
                  Tracé des 24 portes · sans coupure
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {GRAND_TOUR_STAGES.map((stage) => (
                    <div
                      key={stage}
                      className="rounded border border-[#2b4558] bg-[#0c1822] px-3 py-1.5 font-osd text-xs text-[#f3efe4]"
                    >
                      {stage}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <div className="mb-1.5 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                    Engin
                  </div>
                  <div className="flex overflow-hidden rounded border border-[#2b4558] bg-[#142736]">
                    {(
                      [
                        ['quad', 'Drone'],
                        ['plane', 'Avion'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setRaceCraft(id)}
                        className={`flex-1 py-2 font-osd text-xs uppercase transition ${
                          raceCraft === id
                            ? 'bg-[#86dba8] font-bold text-[#091118]'
                            : 'text-[#9fb2bf] hover:text-[#f3efe4]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
                    Rivaux IA (Drone)
                  </div>
                  <div className="flex overflow-hidden rounded border border-[#2b4558] bg-[#142736]">
                    {[0, 1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={raceCraft !== 'quad'}
                        onClick={() => setRaceRivals(n)}
                        className={`flex-1 py-2 font-osd text-xs uppercase transition disabled:opacity-40 ${
                          raceRivals === n && raceCraft === 'quad'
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
                  onClick={() => handleLaunchGrandTour()}
                  className="flex items-center gap-2 rounded bg-[#86dba8] px-5 py-2.5 font-osd text-sm font-bold uppercase tracking-wider text-[#091118] hover:bg-[#9fe8bd]"
                >
                  <Flag className="h-4 w-4" />
                  <span>Lancer le Grand Tour (24 portes)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
