/* The « Défi du jour »: the themes, and the challenge of a day, fixed the first time it is asked for (a theme changed later does not change
   a day already being flown). The featured theme is the Corniche, as decided for the launch; DAILY_ROTATE=1 alternates the themes by day. */
import type { DB } from './db.ts';

export const DAILY_THEMES = [
  {
    id: 'corniche-velodrome-cma',
    title: 'Chrono IA · La Corniche (Vélodrome → CMA CGM)',
    subtitle: 'Décollage du Vélodrome, toute la route de la Corniche Kennedy, viaduc du Vallon des Auffes, Pharo, MUCEM, La Major et Tour CMA CGM avant 00:00 !',
    level: 'global',
    lieu: 'velodrome',
    courseId: 'corniche-velodrome-cma',
    mode: 'race',
    rivals: 2,
    craft: 'quad',
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 370,
    km: 9.2,
    gatesCount: 24,
    spot: { x: 372.8, z: 767.2, yOffset: 10 },
  },
  {
    id: 'grand-tour-chrono-ia',
    title: 'Chrono IA · Grand Tour de Marseille',
    subtitle: '24 portes de l’Ombrière à la Bonne Mère, Longchamp et l’arche de la Porte d’Aix contre le meilleur chrono IA !',
    level: 'global',
    lieu: 'vieux-port',
    courseId: 'grand-tour-marseille',
    mode: 'race',
    rivals: 2,
    craft: 'quad',
    ambiance: 'mistral',
    targetScore: 5000,
    durationSec: 365,
    km: 11.1,
    gatesCount: 24,
    spot: { x: -81.5, z: 93.6, yOffset: 10 },
  },
];

export type DailyChallenge = (typeof DAILY_THEMES)[number] & { date: string };

export function dailyChallengeFor(db: DB, day: string): DailyChallenge {
  const row = db.prepare('SELECT challenge FROM daily WHERE day = ?').get(day) as { challenge: string } | undefined;
  if (row) return JSON.parse(row.challenge) as DailyChallenge;
  const idx = process.env.DAILY_ROTATE === '1' ? Math.floor(Date.parse(day + 'T00:00:00Z') / 86400_000) % DAILY_THEMES.length : 0;
  const ch: DailyChallenge = { date: day, ...DAILY_THEMES[idx] };
  db.prepare('INSERT OR IGNORE INTO daily (day, challenge) VALUES (?, ?)').run(day, JSON.stringify(ch));
  return ch;
}

/** the score of a daily race, as the game computes it (finishDailyRace in game-src/41-viral.js), from checked values */
export function dailyRaceScore(won: boolean, timeLeft: number, gatesPassed: number, maxKmh: number): number {
  return won ? Math.max(1000, Math.round(5000 + timeLeft * 40 + maxKmh * 4)) : Math.max(100, Math.round(gatesPassed * 120 + maxKmh * 2));
}
