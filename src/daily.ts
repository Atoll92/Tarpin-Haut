/* The daily challenge, shared by the home screen (src/App.tsx) and the scores server (server.ts): the same theme for everyone on a given
   day, the day being the one of Marseille (Europe/Paris), and a number for each day (« Défi n° 37 »). The themes take turns, and the sky
   turns on a cycle of its own, so two days running never look alike. Kept free of browser and Node APIs: both sides import it. */

export const DAILY_THEMES = [
  {
    id: 'corniche-velodrome-cma',
    title: 'Chrono IA · La Corniche (Vélodrome → CMA CGM)',
    subtitle: 'Décollage du Vélodrome, crête du Roucas-Blanc, la Corniche Kennedy au ras du parapet, le Vallon des Auffes, la Porte de l’Orient, le Pharo, le Vieux-Port et la tour CMA CGM avant 00:00 !',
    level: 'global',
    lieu: 'velodrome',
    courseId: 'corniche-velodrome-cma' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'doree',
    targetScore: 5000,
    durationSec: 380,
    km: 10.5,
    gatesCount: 26,
    spot: { x: 372.8, z: 767.2, yOffset: 10 },
  },
  {
    id: 'grand-tour-chrono-ia',
    title: 'Chrono IA · Grand Tour de Marseille',
    subtitle: '24 portes de l’Ombrière à la Bonne Mère, Longchamp et l’arche de la Porte d’Aix contre le meilleur chrono IA !',
    level: 'global',
    lieu: 'vieux-port',
    courseId: 'grand-tour-marseille' as const,
    mode: 'race' as const,
    rivals: 2,
    craft: 'quad' as const,
    ambiance: 'mistral',
    targetScore: 5000,
    durationSec: 365,
    km: 11.1,
    gatesCount: 24,
    spot: { x: -81.5, z: 93.6, yOffset: 10 },
  },
];

/* the skies of the challenge, in turn (ids of AMB_ORDER in game-src/15-ambiance.js) */
const DAILY_SKIES = ['doree', 'mistral', 'jour', 'aube'];
/* challenge n° 1 was the day of Marseille that began on 1 December 2026 */
const DAILY_EPOCH = Date.UTC(2026, 11, 1);

/* today's date in Marseille, YYYY-MM-DD (the challenge changes at midnight there, not at midnight UTC) */
export function parisDayKey(at: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/* the number of the challenge of a day: 1 on 1 December 2026, then one more each day */
export function dailyNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const n = Math.round((Date.UTC(y, (m || 1) - 1, d || 1) - DAILY_EPOCH) / 86400000) + 1;
  return Number.isFinite(n) ? n : 1;
}

/* the challenge of a day: its theme and sky turn with its number, everything else is the theme's */
export function dailyChallengeFor(day: string = parisDayKey()) {
  const number = dailyNumber(day);
  const i = ((number - 1) % DAILY_THEMES.length + DAILY_THEMES.length) % DAILY_THEMES.length;
  const sky = DAILY_SKIES[((number - 1) % DAILY_SKIES.length + DAILY_SKIES.length) % DAILY_SKIES.length];
  return { date: day, number, ...DAILY_THEMES[i], ambiance: sky };
}
