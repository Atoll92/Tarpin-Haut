/* Pilot names: 2 to 24 characters (letters of any language, digits, space, - _ ' .), no insults, no slurs, no names that pass for the game's
   own staff. A refused name is not an error for the player: the server puts « Pilote-XXXX » in its place and says so (`nameRejected`).
   Matching: accents dropped, lower case, l33t digits read as letters, letters repeated three times or more counted once; short words
   are matched as whole words (« pute » but not « député », « con » but not « Constant »), long ones that are in no ordinary word (not « nazi »: Nazim; not « negre »: Negresco) anywhere in the name with spaces
   and punctuation removed (« s.a.l.o.p.e »). */

const WORDS = [
  // French
  'con', 'cons', 'conne', 'connes', 'pute', 'putes', 'bite', 'bites', 'cul', 'pd', 'pede', 'pedes', 'fdp', 'ntm', 'tg', 'nique', 'niquer', 'suce', 'sucer', 'viol', 'violer',
  'chatte', 'gouine', 'tafiole', 'raton', 'bicot', 'negre', 'negro', 'feuj', 'youpin', 'chinetoque', 'chintok', 'bougnoul', 'bougnoule', 'bamboula', 'zob', 'teub', 'teubs', 'tepu',
  'merde', 'kys', 'nazi', 'nazis', 'ss', 'kkk', 'hitler', 'daech', 'sexe', 'sex', 'porn', 'porno', 'anus', 'penis', 'vagin', 'zizi',
  'salope', 'salopes', 'salaud', 'batard', 'connard', 'connasse', 'enculer', 'encule', 'enfoire', 'branleur', 'tapette', 'pedophile', 'pedo', 'mongol', 'gogol', 'trisomique', 'attarde',
  // English
  'fuck', 'fucker', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'nigger', 'nigga', 'fag', 'faggot', 'whore', 'slut', 'rape', 'retard',
];
const ANYWHERE = [
  'connard', 'connasse', 'salope', 'enculer', 'encule', 'enfoire', 'branleur', 'branlette', 'putain', 'niquetamere', 'niquetonpere', 'ntamere', 'filsdepute', 'fdpute',
  'tapette', 'pedophile', 'bougnoul', 'chinetoque', 'youpin', 'nigger', 'nigga', 'faggot', 'fuck', 'motherfuck', 'bitch', 'hitler', 'siegheil',
  'whitepower', 'heilhitler', 'suceboule', 'tagueule', 'fermetagueule', 'trouducul', 'tdc', 'grossemerde', 'petitemerde', 'salenoir', 'salearabe', 'salejuif', 'salebeur', 'salerebeu',
  'porno', 'pornhub', 'xvideo', 'onlyfans', 'violeur',
];
/* names that would pass for the game's own people */
const RESERVED = ['admin', 'administrateur', 'moderateur', 'modo', 'tarpinhaut', 'officiel', 'staff', 'support', 'system', 'systeme', 'anthropic', 'claude'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '€': 'e', '!': 'i', '|': 'i' };

const squeeze = (s: string) => s.replace(/(.)\1{2,}/g, '$1');
const wordSet = new Set(WORDS);
const anywhere = ANYWHERE.map(squeeze);

/** lower case, no accents, l33t read as letters */
export function fold(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[0-9@$€!|]/g, (c) => LEET[c] ?? c);
}

/** the name as it will be kept, or '' when nothing usable is left */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, '')   // control, zero-width and direction marks
    .replace(/[^\p{L}\p{M}\p{N} _.'’-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
    .trim();
}

export function nameProblem(name: string): string | null {
  if (name.length < 2) return 'trop court';
  const f = fold(name);
  const words = f.split(/[^a-z]+/).filter(Boolean).map(squeeze);
  for (const w of words) if (wordSet.has(w) || wordSet.has(w.replace(/s$/, ''))) return 'mot interdit';
  const joined = squeeze(f.replace(/[^a-z]+/g, ''));
  for (const w of anywhere) if (joined.includes(w)) return 'mot interdit';
  for (const w of RESERVED) if (joined.includes(w)) return 'nom réservé';
  return null;
}

export function defaultName(pilotId: string): string {
  return pilotId ? `Pilote-${pilotId.slice(-4).toUpperCase()}` : 'Minot Anonyme';
}

/** the name to keep for a pilot, and whether the one asked for was refused */
export function acceptName(raw: unknown, pilotId: string): { name: string; rejected: boolean; reason?: string } {
  const c = cleanName(raw);
  if (!c) return { name: defaultName(pilotId), rejected: typeof raw === 'string' && raw.trim() !== '' };
  const why = nameProblem(c);
  if (why) return { name: defaultName(pilotId), rejected: true, reason: why };
  return { name: c, rejected: false };
}
