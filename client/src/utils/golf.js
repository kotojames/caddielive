// Official Crazy Golf Kwaacha - MaryLouise Simkins Memorial GC course data
export const COURSE = {
  front9: [
    { hole: 1, par: 4, si: 1,  tee: 'Tee-1',       green: 'Green-7', yards_men: 260, yards_ladies: 240 },
    { hole: 2, par: 3, si: 2,  tee: 'Old Tee-4',    green: 'Green-4', yards_men: 172, yards_ladies: 172 },
    { hole: 3, par: 4, si: 3,  tee: 'Tee-8',        green: 'Green-2', yards_men: 260, yards_ladies: 180 },
    { hole: 4, par: 4, si: 4,  tee: 'Tee-3',        green: 'Green-1', yards_men: 166, yards_ladies: 160 },
    { hole: 5, par: 5, si: 5,  tee: 'Tee-5',        green: 'Green-6', yards_men: 511, yards_ladies: 429 },
    { hole: 6, par: 3, si: 6,  tee: 'Tee-7',        green: 'Green-5', yards_men: 248, yards_ladies: 194 },
    { hole: 7, par: 6, si: 7,  tee: 'Tee-6',        green: 'Green-3', yards_men: 424, yards_ladies: 340 },
    { hole: 8, par: 4, si: 8,  tee: 'Tee-4',        green: 'Green-8', yards_men: 247, yards_ladies: 220 },
    { hole: 9, par: 3, si: 9,  tee: 'Tee-3 ladies', green: 'Green-9', yards_men: 260, yards_ladies: 200 },
  ],
  back9: [
    { hole: 10, par: 4, si: 10, tee: 'Tee-1',       green: 'Green-7', yards_men: 260, yards_ladies: 240 },
    { hole: 11, par: 3, si: 11, tee: 'Old Tee-4',   green: 'Green-4', yards_men: 155, yards_ladies: 125 },
    { hole: 12, par: 4, si: 12, tee: 'Tee-8',       green: 'Green-2', yards_men: 250, yards_ladies: 180 },
    { hole: 13, par: 3, si: 13, tee: 'Tee-3',       green: 'Green-1', yards_men: 175, yards_ladies: 160 },
    { hole: 14, par: 5, si: 14, tee: 'Tee-5',       green: 'Green-6', yards_men: 511, yards_ladies: 429 },
    { hole: 15, par: 4, si: 15, tee: 'Tee-7',       green: 'Green-5', yards_men: 255, yards_ladies: 194 },
    { hole: 16, par: 4, si: 16, tee: 'Tee-6',       green: 'Green-3', yards_men: 424, yards_ladies: 340 },
    { hole: 17, par: 4, si: 17, tee: 'Tee-4',       green: 'Green-8', yards_men: 247, yards_ladies: 220 },
    { hole: 18, par: 4, si: 18, tee: 'Tee-3 ladies',green: 'Green-9', yards_men: 260, yards_ladies: 200 },
  ],
};

export const ALL_HOLES       = [...COURSE.front9, ...COURSE.back9];
export const DEFAULT_PARS_18 = ALL_HOLES.map(h => h.par);       // [4,3,4,4,5,3,6,4,3, 4,3,4,3,5,4,4,4,4]
export const DEFAULT_PARS_9  = COURSE.front9.map(h => h.par);   // [4,3,4,4,5,3,6,4,3]
export const FRONT9_PAR      = COURSE.front9.reduce((s, h) => s + h.par, 0);  // 36
export const BACK9_PAR       = COURSE.back9.reduce((s, h) => s + h.par, 0);   // 35

export const COUNTRIES = [
  { code: 'UG', name: 'Uganda' },
  { code: 'KE', name: 'Kenya' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'RW', name: 'Rwanda' },
  { code: 'BI', name: 'Burundi' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'GH', name: 'Ghana' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'ZW', name: 'Zimbabwe' },
  { code: 'ZM', name: 'Zambia' },
  { code: 'CM', name: 'Cameroon' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'IN', name: 'India' },
];

export function getCountryFlag(code) {
  const clean = (code || 'UG').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return clean;
  return String.fromCodePoint(
    0x1f1e6 + clean.charCodeAt(0) - 65,
    0x1f1e6 + clean.charCodeAt(1) - 65
  );
}

export function getCountryName(code) {
  const found = COUNTRIES.find(c => c.code === (code || 'UG').toUpperCase());
  return found ? found.name : (code || 'Uganda');
}

export function getShotsReceived(handicap, si) {
  const hcp = Math.round(Number(handicap) || 0);
  if (hcp === 0) return 0;
  if (hcp < 0) return -getShotsReceived(-hcp, si);
  const base = Math.floor(hcp / 18);
  const extra = si <= (hcp % 18) ? 1 : 0;
  return base + extra;
}

export function formatHandicap(hcp) {
  const n = Number(hcp) || 0;
  return n < 0 ? `+${Math.abs(n)}` : `${n}`;
}

export function calcNetStrokes(strokes, handicap, si, handicapType = 'subtract') {
  if (!strokes) return null;
  const hcp = Number(handicap) || 0;
  const rawShots = getShotsReceived(Math.abs(hcp), si);
  const shots = handicapType === 'add' ? -rawShots : (hcp < 0 ? -rawShots : rawShots);
  return Math.max(1, strokes - shots);
}

export function stablefordPoints(strokes, par) {
  if (!strokes || !par) return 0;
  const diff = par - strokes;
  if (diff >= 2) return 4;
  if (diff === 1) return 3;
  if (diff === 0) return 2;
  if (diff === -1) return 1;
  return 0;
}

export function formatToPar(diff) {
  if (diff === null || diff === undefined) return '—';
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function buildTournamentParMap(tournament) {
  const map = {};
  (tournament?.pars || []).forEach(p => {
    map[p.hole] = p.par;
  });
  return map;
}

export function getHoleTemplate(holeNumber) {
  const idx = (holeNumber - 1) % 18;
  return ALL_HOLES[idx];
}

// LocalStorage favorites helpers
const FAV_KEY = 'longegolf_favorites';

export function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(ids));
  } catch (_) {}
}
