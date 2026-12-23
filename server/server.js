require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { createClient: createHttpClient } = require('@libsql/client/http');
const { createClient: createFileClient } = require('@libsql/client');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] }
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3001;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'longegolf2026';
const TOKEN_SECRET = process.env.TOKEN_SECRET || crypto.createHash('sha256').update(`longegolf:${ADMIN_USERNAME}:${ADMIN_PASSWORD}`).digest('hex');

// ── Database ──────────────────────────────────────────────────────────────────
const db = process.env.TURSO_DATABASE_URL
  ? createHttpClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })
  : createFileClient({ url: `file:${path.join(__dirname, 'golf.db')}` });

// Helper: single row
async function dbGet(sql, args = []) {
  const r = await db.execute({ sql, args });
  return r.rows[0] || null;
}
// Helper: all rows
async function dbAll(sql, args = []) {
  const r = await db.execute({ sql, args });
  return r.rows;
}
// Helper: run (insert/update/delete)
async function dbRun(sql, args = []) {
  const r = await db.execute({ sql, args });
  return { lastInsertRowid: Number(r.lastInsertRowid), changes: r.rowsAffected };
}

// ── Schema setup ──────────────────────────────────────────────────────────────
async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function safeExec(sql, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try { await db.execute(sql); return; } 
    catch (e) {
      if (i < retries - 1) await sleep(500);
      else throw e;
    }
  }
}

async function initDb() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS tournaments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      date TEXT NOT NULL,
      holes INTEGER DEFAULT 18,
      holes_per_round INTEGER DEFAULT 18,
      rounds INTEGER DEFAULT 1,
      format TEXT DEFAULT 'stroke',
      status TEXT DEFAULT 'active',
      cut_score INTEGER,
      par_total INTEGER,
      location TEXT DEFAULT 'MaryLouise Simkins Memorial Golf Club',
      weather_temp TEXT,
      weather_condition TEXT,
      scoring_freq TEXT DEFAULT 'Hole-by-Hole',
      sponsors TEXT DEFAULT '[]',
      winners TEXT DEFAULT '{}',
      marker_pin TEXT,
      scores_locked INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      handicap REAL DEFAULT 0,
      gender TEXT DEFAULT 'male',
      country TEXT DEFAULT 'UG',
      club TEXT,
      is_locked INTEGER DEFAULT 0,
      handicap_type TEXT DEFAULT 'subtract'
    )`,
    `CREATE TABLE IF NOT EXISTS tournament_players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL,
      player_id INTEGER NOT NULL,
      tee_time TEXT,
      tee TEXT DEFAULT '1',
      group_name TEXT,
      status TEXT DEFAULT 'active',
      scorecard_locked INTEGER DEFAULT 0,
      UNIQUE(tournament_id, player_id)
    )`,
    `CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL,
      player_id INTEGER NOT NULL,
      hole INTEGER NOT NULL,
      strokes INTEGER NOT NULL,
      par INTEGER NOT NULL,
      UNIQUE(tournament_id, player_id, hole)
    )`,
    `CREATE TABLE IF NOT EXISTS pars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL,
      hole INTEGER NOT NULL,
      par INTEGER NOT NULL,
      UNIQUE(tournament_id, hole)
    )`,
    `CREATE TABLE IF NOT EXISTS scorers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      pin TEXT NOT NULL,
      assigned_holes TEXT NOT NULL DEFAULT '[1,2,3]',
      is_locked INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      is_locked INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS score_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL,
      player_id INTEGER NOT NULL,
      hole INTEGER NOT NULL,
      strokes INTEGER,
      actor_type TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    )`
  ];

  // Run all CREATE TABLE statements in one batch
  try {
    await db.batch(statements.map(sql => ({ sql })));
  } catch (e) {
    // Fallback: run one by one
    for (const sql of statements) {
      try { await safeExec(sql); } catch (_) {}
    }
  }

  // Safe migrations - run in one batch, ignore errors (column already exists)
  const migrations = [
    `ALTER TABLE tournaments ADD COLUMN rounds INTEGER DEFAULT 1`,
    `ALTER TABLE tournaments ADD COLUMN holes_per_round INTEGER DEFAULT 18`,
    `ALTER TABLE tournaments ADD COLUMN location TEXT DEFAULT 'MaryLouise Simkins Memorial Golf Club'`,
    `ALTER TABLE tournaments ADD COLUMN weather_temp TEXT`,
    `ALTER TABLE tournaments ADD COLUMN weather_condition TEXT`,
    `ALTER TABLE tournaments ADD COLUMN scoring_freq TEXT DEFAULT 'Hole-by-Hole'`,
    `ALTER TABLE tournaments ADD COLUMN sponsors TEXT DEFAULT '[]'`,
    `ALTER TABLE tournaments ADD COLUMN marker_pin TEXT`,
    `ALTER TABLE tournaments ADD COLUMN scores_locked INTEGER DEFAULT 0`,
    `ALTER TABLE tournaments ADD COLUMN winners TEXT DEFAULT '{}'`,
    `ALTER TABLE tournaments ADD COLUMN cut_score INTEGER`,
    `ALTER TABLE players ADD COLUMN gender TEXT DEFAULT 'male'`,
    `ALTER TABLE players ADD COLUMN country TEXT DEFAULT 'UG'`,
    `ALTER TABLE players ADD COLUMN club TEXT`,
    `ALTER TABLE players ADD COLUMN is_locked INTEGER DEFAULT 0`,
    `ALTER TABLE players ADD COLUMN handicap_type TEXT DEFAULT 'subtract'`,
    `ALTER TABLE tournament_players ADD COLUMN tee TEXT DEFAULT '1'`,
    `ALTER TABLE tournament_players ADD COLUMN group_name TEXT`,
    `ALTER TABLE tournament_players ADD COLUMN status TEXT DEFAULT 'active'`,
    `ALTER TABLE tournament_players ADD COLUMN scorecard_locked INTEGER DEFAULT 0`,
  ];
  for (const sql of migrations) {
    try { await safeExec(sql); } catch (_) {}
  }

  // Seed default admin if none exists
  try {
    const existing = await dbGet('SELECT id FROM admins LIMIT 1');
    if (!existing) {
      await dbRun(
        'INSERT OR IGNORE INTO admins (name, username, password) VALUES (?, ?, ?)',
        ['Administrator', (ADMIN_USERNAME || 'admin').toLowerCase(), ADMIN_PASSWORD || 'longegolf2026']
      );
      console.log('Default admin account seeded');
    }
  } catch (_) {}

  console.log('Database ready');
}

// ── Auth helpers ──────────────────────────────────────────────────────────────
function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch { return null; }
}

function extractBearer(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function requireAuth(req, res, next) {
  const decoded = verifyToken(extractBearer(req));
  if (decoded && decoded.role === 'admin') { req.user = decoded; return next(); }
  return res.status(401).json({ error: 'Unauthorized' });
}

function parseAssignedHoles(raw) {
  try {
    const arr = Array.isArray(raw) ? raw : JSON.parse(raw || '[]');
    return [...new Set(arr.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 9))].sort((a, b) => a - b);
  } catch { return []; }
}

async function getActiveScorer(scorerId) {
  const s = await dbGet('SELECT * FROM scorers WHERE id = ?', [scorerId]);
  if (!s) return { error: 'Scorer account not found', status: 401 };
  if (s.is_locked) return { error: 'Your scorer account is locked by Admin', status: 403 };
  return { scorer: { id: s.id, name: s.name, username: s.username, assignedHoles: parseAssignedHoles(s.assigned_holes), isLocked: Boolean(s.is_locked) } };
}

function requireScoreAuth(req, res, next) {
  const decoded = verifyToken(extractBearer(req));
  if (!decoded) return res.status(401).json({ error: 'Unauthorized' });
  if (decoded.role === 'admin') { req.user = decoded; return next(); }
  if (decoded.role === 'marker' && Number(decoded.tournamentId) === Number(req.params.id)) { req.user = decoded; return next(); }
  if (decoded.role === 'scorer') {
    getActiveScorer(decoded.scorerId).then(check => {
      if (check.error) return res.status(check.status).json({ error: check.error });
      req.user = decoded; req.scorer = check.scorer; return next();
    }).catch(() => res.status(500).json({ error: 'Auth error' }));
    return;
  }
  return res.status(401).json({ error: 'Unauthorized' });
}

function requireScorerAuth(req, res, next) {
  const decoded = verifyToken(extractBearer(req));
  if (!decoded || decoded.role !== 'scorer') return res.status(401).json({ error: 'Unauthorized' });
  getActiveScorer(decoded.scorerId).then(check => {
    if (check.error) return res.status(check.status).json({ error: check.error });
    req.user = decoded; req.scorer = check.scorer; return next();
  }).catch(() => res.status(500).json({ error: 'Auth error' }));
}

// ── Course constants ──────────────────────────────────────────────────────────
const DEFAULT_PARS_18 = [4,3,4,3,5,4,4,4,4, 4,3,4,3,5,4,4,4,4];
const DEFAULT_SI_18   = [1,2,3,4,5,6,7,8,9, 10,11,12,13,14,15,16,17,18];

// ── Scoring helpers ───────────────────────────────────────────────────────────
function autoGroupFromHandicap(handicap) {
  const hcp = Number(handicap) || 0;
  if (hcp <= 9) return 'Group A';
  if (hcp <= 18) return 'Group B';
  return 'Group C';
}
function formatToPar(diff) {
  if (diff === null || diff === undefined) return '—';
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}
function getShotsReceived(handicap, si) {
  const hcp = Math.round(Number(handicap) || 0);
  if (hcp === 0) return 0;
  if (hcp < 0) return -getShotsReceived(-hcp, si);
  return Math.floor(hcp / 18) + (si <= (hcp % 18) ? 1 : 0);
}
function calcStableford(strokes, par) {
  const diff = par - strokes;
  if (diff >= 2) return 4;
  if (diff === 1) return 3;
  if (diff === 0) return 2;
  if (diff === -1) return 1;
  return 0;
}
function parseSponsors(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try { const p = JSON.parse(raw); return Array.isArray(p) ? p : []; } catch { return []; }
}
function parseWinners(raw) {
  if (!raw) return {};
  try { const p = JSON.parse(raw); return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {}; } catch { return {}; }
}
function formatTournamentRow(t) {
  if (!t) return null;
  const { marker_pin, ...safe } = t;
  return { ...safe, holes_per_round: t.holes_per_round || (t.holes === 9 ? 9 : 18), sponsors: parseSponsors(t.sponsors), has_marker_pin: Boolean(marker_pin), scores_locked: Boolean(t.scores_locked), winners: parseWinners(t.winners) };
}
function formatScorerRow(s) {
  return { id: s.id, name: s.name, username: s.username, pin: s.pin, assignedHoles: parseAssignedHoles(s.assigned_holes), isLocked: Boolean(s.is_locked), created_at: s.created_at };
}

// ── Leaderboard computation ───────────────────────────────────────────────────
async function computeLeaderboard(tournamentId) {
  const tournament = await dbGet('SELECT * FROM tournaments WHERE id = ?', [tournamentId]);
  if (!tournament) return [];

  const holesPerRound = tournament.holes_per_round || (tournament.holes === 9 ? 9 : 18);
  const rounds = tournament.rounds || Math.max(1, Math.ceil((tournament.holes || 18) / holesPerRound));
  const isStableford = tournament.format === 'stableford';

  const players = await dbAll(`
    SELECT p.id, p.name, p.handicap, p.gender, p.country, p.club, p.is_locked, p.handicap_type,
           tp.tee_time, tp.tee, tp.group_name, tp.status as player_status, tp.scorecard_locked
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ?
  `, [tournamentId]);

  const scores = await dbAll('SELECT * FROM scores WHERE tournament_id = ? ORDER BY hole ASC', [tournamentId]);
  const pars = await dbAll('SELECT * FROM pars WHERE tournament_id = ?', [tournamentId]);
  const parMap = {};
  pars.forEach(p => { parMap[p.hole] = p.par; });

  const rows = players.map(player => {
    const playerScores = scores.filter(s => s.player_id === player.id);
    const hcp = Number(player.handicap) || 0;
    const hcpType = player.handicap_type || 'subtract'; // 'subtract' = normal, 'add' = penalty
    let totalStrokes = 0, netStrokes = 0, totalPar = 0, points = 0, netPoints = 0;
    const stats = { eagles: 0, birdies: 0, pars: 0, bogeys: 0, doublesPlus: 0 };

    const enrichedScores = playerScores.map(s => {
      const idx18 = (s.hole - 1) % 18;
      const holePar = parMap[s.hole] || s.par || DEFAULT_PARS_18[idx18];
      const si = DEFAULT_SI_18[idx18];
      // For 'add' type: shots are ADDED to score (penalty), so flip the sign
      const rawShots = getShotsReceived(Math.abs(hcp), si);
      const shots = hcpType === 'add' ? -rawShots : (hcp < 0 ? -rawShots : rawShots);
      const net = Math.max(1, s.strokes - shots);
      totalStrokes += s.strokes; netStrokes += net; totalPar += holePar;
      const diff = s.strokes - holePar;
      if (diff <= -2) stats.eagles++;
      else if (diff === -1) stats.birdies++;
      else if (diff === 0) stats.pars++;
      else if (diff === 1) stats.bogeys++;
      else stats.doublesPlus++;
      points += calcStableford(s.strokes, holePar);
      netPoints += calcStableford(net, holePar);
      return { ...s, par: holePar, netStrokes: net, shotsReceived: shots };
    });

    const roundsSummary = [];
    for (let r = 1; r <= rounds; r++) {
      const minH = (r - 1) * holesPerRound + 1, maxH = r * holesPerRound;
      const rScores = enrichedScores.filter(s => s.hole >= minH && s.hole <= maxH);
      const rStrokes = rScores.reduce((s, x) => s + x.strokes, 0);
      const rNet = rScores.reduce((s, x) => s + x.netStrokes, 0);
      const rPar = rScores.reduce((s, x) => s + x.par, 0);
      const rPts = rScores.reduce((s, x) => s + calcStableford(x.strokes, x.par), 0);
      const rNetPts = rScores.reduce((s, x) => s + calcStableford(x.netStrokes, x.par), 0);
      const rToPar = rScores.length > 0 ? rStrokes - rPar : null;
      const rNetToPar = rScores.length > 0 ? rNet - rPar : null;
      roundsSummary.push({ round: r, thru: rScores.length, strokes: rStrokes, netStrokes: rNet, par: rPar, toPar: rToPar, toParDisplay: formatToPar(rToPar), netToPar: rNetToPar, netToParDisplay: formatToPar(rNetToPar), points: rPts, netPoints: rNetPts });
    }
    const activeRound = [...roundsSummary].reverse().find(r => r.thru > 0) || roundsSummary[0];
    const thru = enrichedScores.length;
    const toPar = thru > 0 ? totalStrokes - totalPar : null;
    const netToPar = thru > 0 ? netStrokes - totalPar : null;

    return {
      playerId: player.id, name: player.name, handicap: hcp,
      gender: player.gender || 'male', country: player.country || 'UG', club: player.club || null,
      groupName: player.group_name || autoGroupFromHandicap(hcp),
      teeTime: player.tee_time || null, tee: player.tee || '1',
      playerStatus: player.player_status || 'active',
      scorecardLocked: Boolean(player.scorecard_locked || player.is_locked),
      thru, totalStrokes, netStrokes,
      toPar: toPar ?? 0, toParDisplay: thru > 0 ? formatToPar(toPar) : '—',
      netToPar: netToPar ?? 0, netToParDisplay: thru > 0 ? formatToPar(netToPar) : '—',
      points, netPoints,
      todayToPar: activeRound ? activeRound.toPar : null,
      todayToParDisplay: activeRound ? activeRound.toParDisplay : '—',
      todayStrokes: activeRound ? activeRound.strokes : 0,
      todayThru: activeRound ? activeRound.thru : 0,
      roundsSummary, stats, scores: enrichedScores
    };
  });

  rows.sort((a, b) => {
    const aA = a.playerStatus === 'active', bA = b.playerStatus === 'active';
    if (aA !== bA) return aA ? -1 : 1;
    if (a.thru === 0 && b.thru === 0) return a.name.localeCompare(b.name);
    if (a.thru === 0) return 1;
    if (b.thru === 0) return -1;
    if (isStableford) return b.points - a.points || b.thru - a.thru || a.totalStrokes - b.totalStrokes;
    return a.toPar - b.toPar || b.thru - a.thru || a.totalStrokes - b.totalStrokes;
  });

  const activeScored = rows.filter(r => r.playerStatus === 'active' && r.thru > 0);
  const scoreKey = r => (isStableford ? r.points : r.toPar);
  const countByScore = {};
  activeScored.forEach(r => { const k = scoreKey(r); countByScore[k] = (countByScore[k] || 0) + 1; });

  let rankCounter = 0, lastKey = null, currentRank = 0;
  return rows.map(r => {
    if (r.playerStatus !== 'active') return { ...r, position: null, posDisplay: r.playerStatus };
    if (r.thru === 0) return { ...r, position: null, posDisplay: '—' };
    rankCounter++;
    const k = scoreKey(r);
    if (k !== lastKey) { currentRank = rankCounter; lastKey = k; }
    return { ...r, position: currentRank, posDisplay: countByScore[k] > 1 ? `T${currentRank}` : `${currentRank}` };
  });
}

// Wrap async route handlers to catch errors
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    if (!cleanUser || !cleanPass) return res.status(401).json({ error: 'Username and password required' });

    // Check admins table first
    const adminRow = await dbGet('SELECT * FROM admins WHERE lower(username) = ?', [cleanUser]);
    if (adminRow) {
      if (adminRow.is_locked) return res.status(403).json({ error: 'This admin account is locked' });
      if (adminRow.password !== cleanPass) return res.status(401).json({ error: 'Invalid username or password' });
      const token = signToken({ role: 'admin', username: adminRow.username, adminId: adminRow.id, iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 });
      return res.json({ token, role: 'admin', username: adminRow.username, name: adminRow.name });
    }

    // Fallback: env-based admin (backwards compat)
    const validUsername = cleanUser === 'admin' || cleanUser === (ADMIN_USERNAME || 'admin').toLowerCase();
    const validPassword = cleanPass === 'longegolf2026' || cleanPass === (ADMIN_PASSWORD || 'longegolf2026').trim();
    if (validUsername && validPassword) {
      const token = signToken({ role: 'admin', username: ADMIN_USERNAME, iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 });
      return res.json({ token, role: 'admin', username: ADMIN_USERNAME });
    }

    return res.status(401).json({ error: 'Invalid username or password' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tournaments/:id/marker-login', async (req, res) => {
  try {
    const { pin } = req.body || {};
    const tournament = await dbGet('SELECT id, name, marker_pin FROM tournaments WHERE id = ?', [req.params.id]);
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
    if (!tournament.marker_pin) return res.status(403).json({ error: 'Marker PIN is not enabled for this tournament' });
    if (String(pin || '').trim() !== String(tournament.marker_pin).trim()) return res.status(401).json({ error: 'Invalid marker PIN' });
    const token = signToken({ role: 'marker', tournamentId: tournament.id, iat: Date.now(), exp: Date.now() + 24 * 3600 * 1000 });
    res.json({ token, role: 'marker', tournamentId: tournament.id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/scorer-login', async (req, res) => {
  try {
    const { username, pin } = req.body || {};
    const uname = String(username || '').trim().toLowerCase();
    const s = await dbGet('SELECT * FROM scorers WHERE lower(username) = ?', [uname]);
    if (!s || String(s.pin).trim() !== String(pin || '').trim()) return res.status(401).json({ error: 'Invalid scorer username or PIN' });
    if (s.is_locked) return res.status(403).json({ error: 'Your scorer account is locked by Admin' });
    const token = signToken({ role: 'scorer', scorerId: s.id, iat: Date.now(), exp: Date.now() + 24 * 3600 * 1000 });
    res.json({ token, role: 'scorer', scorer: { id: s.id, name: s.name, username: s.username, assignedHoles: parseAssignedHoles(s.assigned_holes), isLocked: false } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/scorer/me', requireScorerAuth, async (req, res) => {
  try {
    const rows = await dbAll(`SELECT t.*, COUNT(tp.player_id) as player_count FROM tournaments t LEFT JOIN tournament_players tp ON tp.tournament_id = t.id WHERE t.status = 'active' GROUP BY t.id ORDER BY t.date DESC, t.created_at DESC`);
    res.json({ scorer: req.scorer, tournaments: rows.map(formatTournamentRow) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Scorer admin routes ───────────────────────────────────────────────────────
app.get('/api/scorers', requireAuth, async (req, res) => {
  try { res.json((await dbAll('SELECT * FROM scorers ORDER BY id ASC')).map(formatScorerRow)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/scorers', requireAuth, async (req, res) => {
  try {
    const { name, username, pin, assignedHoles = [1,2,3] } = req.body || {};
    const cleanName = String(name || '').trim(), cleanUser = String(username || '').trim().toLowerCase(), cleanPin = String(pin || '').trim();
    const holes = parseAssignedHoles(assignedHoles);
    if (!cleanName || !cleanUser || !cleanPin) return res.status(400).json({ error: 'Name, username, and PIN are required' });
    if (holes.length === 0) return res.status(400).json({ error: 'Select at least one course hole (1–9)' });
    const result = await dbRun('INSERT INTO scorers (name, username, pin, assigned_holes) VALUES (?, ?, ?, ?)', [cleanName, cleanUser, cleanPin, JSON.stringify(holes)]);
    const created = await dbGet('SELECT * FROM scorers WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json(formatScorerRow(created));
  } catch (e) { res.status(400).json({ error: 'Username already exists' }); }
});

app.post('/api/scorers/preset-three', requireAuth, async (req, res) => {
  try {
    const presets = [
      { name: 'Scorer 1 (Holes 1-3 & 10-12)', username: 'scorer1', pin: '1111', holes: [1,2,3] },
      { name: 'Scorer 2 (Holes 4-6 & 13-15)', username: 'scorer2', pin: '2222', holes: [4,5,6] },
      { name: 'Scorer 3 (Holes 7-9 & 16-18)', username: 'scorer3', pin: '3333', holes: [7,8,9] }
    ];
    for (const p of presets) {
      try { await dbRun('INSERT OR IGNORE INTO scorers (name, username, pin, assigned_holes) VALUES (?, ?, ?, ?)', [p.name, p.username, p.pin, JSON.stringify(p.holes)]); } catch (_) {}
    }
    res.json((await dbAll('SELECT * FROM scorers ORDER BY id ASC')).map(formatScorerRow));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/scorers/:id', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM scorers WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Scorer not found' });
    const { name = existing.name, username = existing.username, pin = existing.pin, assignedHoles, isLocked } = req.body || {};
    const holes = assignedHoles !== undefined ? parseAssignedHoles(assignedHoles) : parseAssignedHoles(existing.assigned_holes);
    if (holes.length === 0) return res.status(400).json({ error: 'Select at least one course hole (1–9)' });
    await dbRun('UPDATE scorers SET name = ?, username = ?, pin = ?, assigned_holes = ?, is_locked = ? WHERE id = ?',
      [String(name).trim(), String(username).trim().toLowerCase(), String(pin).trim(), JSON.stringify(holes), isLocked !== undefined ? (isLocked ? 1 : 0) : existing.is_locked, req.params.id]);
    res.json(formatScorerRow(await dbGet('SELECT * FROM scorers WHERE id = ?', [req.params.id])));
  } catch (e) { res.status(400).json({ error: 'Could not update scorer (duplicate username?)' }); }
});

app.patch('/api/scorers/:id/lock', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM scorers WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Scorer not found' });
    const nextLock = req.body?.isLocked !== undefined ? (req.body.isLocked ? 1 : 0) : (existing.is_locked ? 0 : 1);
    await dbRun('UPDATE scorers SET is_locked = ? WHERE id = ?', [nextLock, req.params.id]);
    res.json(formatScorerRow(await dbGet('SELECT * FROM scorers WHERE id = ?', [req.params.id])));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/scorers/:id', requireAuth, async (req, res) => {
  try { await dbRun('DELETE FROM scorers WHERE id = ?', [req.params.id]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Admin account management routes ─────────────────────────────────────────
app.get('/api/admins', requireAuth, async (req, res) => {
  try {
    const rows = await dbAll('SELECT id, name, username, is_locked, created_at FROM admins ORDER BY id ASC');
    res.json(rows.map(a => ({ ...a, is_locked: Boolean(a.is_locked) })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admins', requireAuth, async (req, res) => {
  try {
    const { name, username, password } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    if (!cleanName || !cleanUser || !cleanPass) return res.status(400).json({ error: 'Name, username and password are required' });
    if (cleanPass.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const result = await dbRun('INSERT INTO admins (name, username, password) VALUES (?, ?, ?)', [cleanName, cleanUser, cleanPass]);
    const created = await dbGet('SELECT id, name, username, is_locked, created_at FROM admins WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json({ ...created, is_locked: Boolean(created.is_locked) });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Username already exists' });
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/admins/:id', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM admins WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Admin not found' });
    const { name = existing.name, password, is_locked } = req.body || {};
    const newPass = password ? String(password).trim() : existing.password;
    if (password && newPass.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const nextLock = is_locked !== undefined ? (is_locked ? 1 : 0) : existing.is_locked;
    await dbRun('UPDATE admins SET name = ?, password = ?, is_locked = ? WHERE id = ?', [String(name).trim(), newPass, nextLock, req.params.id]);
    const updated = await dbGet('SELECT id, name, username, is_locked, created_at FROM admins WHERE id = ?', [req.params.id]);
    res.json({ ...updated, is_locked: Boolean(updated.is_locked) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/admins/:id', requireAuth, async (req, res) => {
  try {
    const all = await dbAll('SELECT id FROM admins');
    if (all.length <= 1) return res.status(400).json({ error: 'Cannot delete the last admin account' });
    await dbRun('DELETE FROM admins WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Tournament routes ─────────────────────────────────────────────────────────
app.get('/api/tournaments', async (req, res) => {
  try {
    const rows = await dbAll(`SELECT t.*, COUNT(tp.player_id) as player_count FROM tournaments t LEFT JOIN tournament_players tp ON tp.tournament_id = t.id GROUP BY t.id ORDER BY t.date DESC, t.created_at DESC`);
    res.json(rows.map(formatTournamentRow));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tournaments', requireAuth, async (req, res) => {
  try {
    const { name, date, rounds = 1, holesPerRound = 18, format = 'stroke', pars: parsArr, location = 'MaryLouise Simkins Memorial Golf Club', scoring_freq = 'Hole-by-Hole', sponsors = [], marker_pin = null } = req.body || {};
    if (!name || !date) return res.status(400).json({ error: 'Name and date are required' });
    const hpr = Number(holesPerRound) === 9 ? 9 : 18;
    const numRounds = Math.max(1, Math.min(4, Number(rounds) || 1));
    const totalHoles = numRounds * hpr;
    const parTotal = Array.isArray(parsArr) && parsArr.length ? parsArr.slice(0, totalHoles).reduce((a, b) => a + Number(b), 0) : null;
    const result = await dbRun(
      `INSERT INTO tournaments (name, date, holes, holes_per_round, rounds, format, par_total, location, scoring_freq, sponsors, marker_pin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), date, totalHoles, hpr, numRounds, format === 'stableford' ? 'stableford' : 'stroke', parTotal, location, scoring_freq, JSON.stringify(Array.isArray(sponsors) ? sponsors : []), marker_pin ? String(marker_pin).trim() : null]
    );
    const id = result.lastInsertRowid;
    if (Array.isArray(parsArr) && parsArr.length) {
      for (let i = 0; i < Math.min(parsArr.length, totalHoles); i++) {
        await dbRun('INSERT OR REPLACE INTO pars (tournament_id, hole, par) VALUES (?, ?, ?)', [id, i + 1, Number(parsArr[i]) || 4]);
      }
    }
    const created = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [id]));
    io.emit('tournament_created', { tournament: created });
    res.status(201).json(created);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tournaments/:id/rounds', requireAuth, async (req, res) => {
  try {
    const tournament = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!tournament) return res.status(404).json({ error: 'Not found' });
    const hpr = Number(tournament.holes_per_round) || (Number(tournament.holes) === 9 ? 9 : 18);
    const currentRounds = Number(tournament.rounds) || Math.max(1, Math.ceil((Number(tournament.holes) || hpr) / hpr));
    if (currentRounds >= 4) return res.status(400).json({ error: 'Cannot add more than 4 rounds' });
    const newRounds = Math.min(4, currentRounds + 1);
    const oldHoles = Number(tournament.holes) || currentRounds * hpr;
    const newHoles = newRounds * hpr;
    await dbRun('UPDATE tournaments SET rounds = ?, holes = ? WHERE id = ?', [newRounds, newHoles, req.params.id]);

    const bodyPars = Array.isArray(req.body?.pars) ? req.body.pars : null;
    const courseNine = req.body?.courseNine === 'front9' ? 'front9' : 'back9';
    for (let hole = oldHoles + 1; hole <= newHoles; hole++) {
      const offset = hole - oldHoles - 1;
      const supplied = bodyPars ? bodyPars[offset] : undefined;
      let par;
      if (supplied !== undefined && supplied !== null) {
        par = Number(supplied) || 4;
      } else if (hpr === 9) {
        const courseOffset = courseNine === 'front9' ? 0 : 9;
        par = DEFAULT_PARS_18[courseOffset + (offset % 9)];
      } else {
        par = DEFAULT_PARS_18[(hole - 1) % 18];
      }
      await dbRun('INSERT OR REPLACE INTO pars (tournament_id, hole, par) VALUES (?, ?, ?)', [req.params.id, hole, par]);
    }

    const parRows = await dbAll('SELECT par FROM pars WHERE tournament_id = ?', [req.params.id]);
    const parTotal = parRows.reduce((sum, r) => sum + Number(r.par), 0);
    await dbRun('UPDATE tournaments SET par_total = ? WHERE id = ?', [parTotal, req.params.id]);

    const updated = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]));
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('tournament_update', { tournament: updated });
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.status(201).json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/tournaments/:id/rounds', requireAuth, async (req, res) => {
  try {
    const tournament = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!tournament) return res.status(404).json({ error: 'Not found' });

    const hpr = Number(tournament.holes_per_round) || (Number(tournament.holes) === 9 ? 9 : 18);
    const currentRounds = Number(tournament.rounds) || Math.max(1, Math.ceil((Number(tournament.holes) || hpr) / hpr));
    if (currentRounds <= 1) return res.status(400).json({ error: 'Cannot remove the only round' });

    const newRounds = currentRounds - 1;
    const newHoles = newRounds * hpr;
    await dbRun('DELETE FROM scores WHERE tournament_id = ? AND hole > ?', [req.params.id, newHoles]);
    await dbRun('DELETE FROM score_audit WHERE tournament_id = ? AND hole > ?', [req.params.id, newHoles]);
    await dbRun('DELETE FROM pars WHERE tournament_id = ? AND hole > ?', [req.params.id, newHoles]);
    await dbRun('UPDATE tournaments SET rounds = ?, holes = ? WHERE id = ?', [newRounds, newHoles, req.params.id]);

    const parRows = await dbAll('SELECT par FROM pars WHERE tournament_id = ? AND hole <= ?', [req.params.id, newHoles]);
    const parTotal = parRows.reduce((sum, r) => sum + Number(r.par), 0);
    await dbRun('UPDATE tournaments SET par_total = ? WHERE id = ?', [parTotal, req.params.id]);

    const updated = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]));
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('tournament_update', { tournament: updated });
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/tournaments/:id/rounds/:round', requireAuth, async (req, res) => {
  try {
    const tournament = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!tournament) return res.status(404).json({ error: 'Not found' });

    const hpr = Number(tournament.holes_per_round) || (Number(tournament.holes) === 9 ? 9 : 18);
    const currentRounds = Number(tournament.rounds) || Math.max(1, Math.ceil((Number(tournament.holes) || hpr) / hpr));
    const roundNumber = Number(req.params.round);
    if (currentRounds <= 1) return res.status(400).json({ error: 'Cannot remove the only round' });
    if (!Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > currentRounds) {
      return res.status(400).json({ error: 'Invalid round number' });
    }

    const startHole = (roundNumber - 1) * hpr + 1;
    const endHole = roundNumber * hpr;
    const newRounds = currentRounds - 1;
    const newHoles = newRounds * hpr;

    await dbRun('DELETE FROM scores WHERE tournament_id = ? AND hole >= ? AND hole <= ?', [req.params.id, startHole, endHole]);
    await dbRun('DELETE FROM score_audit WHERE tournament_id = ? AND hole >= ? AND hole <= ?', [req.params.id, startHole, endHole]);
    await dbRun('DELETE FROM pars WHERE tournament_id = ? AND hole >= ? AND hole <= ?', [req.params.id, startHole, endHole]);

    await dbRun('UPDATE scores SET hole = hole - ? WHERE tournament_id = ? AND hole > ?', [hpr, req.params.id, endHole]);
    await dbRun('UPDATE score_audit SET hole = hole - ? WHERE tournament_id = ? AND hole > ?', [hpr, req.params.id, endHole]);
    await dbRun('UPDATE pars SET hole = hole - ? WHERE tournament_id = ? AND hole > ?', [hpr, req.params.id, endHole]);

    await dbRun('UPDATE tournaments SET rounds = ?, holes = ? WHERE id = ?', [newRounds, newHoles, req.params.id]);
    const parRows = await dbAll('SELECT par FROM pars WHERE tournament_id = ? AND hole <= ?', [req.params.id, newHoles]);
    const parTotal = parRows.reduce((sum, r) => sum + Number(r.par), 0);
    await dbRun('UPDATE tournaments SET par_total = ? WHERE id = ?', [parTotal, req.params.id]);

    const updated = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]));
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('tournament_update', { tournament: updated });
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/tournaments/:id', async (req, res) => {
  try {
    const raw = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!raw) return res.status(404).json({ error: 'Not found' });
    const tournament = formatTournamentRow(raw);
    const players = await dbAll(`SELECT p.*, tp.tee_time, tp.tee, tp.group_name, tp.status as player_status, tp.scorecard_locked FROM tournament_players tp JOIN players p ON p.id = tp.player_id WHERE tp.tournament_id = ? ORDER BY p.name ASC`, [req.params.id]);
    const pars = await dbAll('SELECT * FROM pars WHERE tournament_id = ? ORDER BY hole', [req.params.id]);
    const leaderboard = await computeLeaderboard(req.params.id);
    res.json({ ...tournament, players, pars, leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/tournaments/:id/admin', requireAuth, async (req, res) => {
  try {
    const raw = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!raw) return res.status(404).json({ error: 'Not found' });
    res.json({ ...formatTournamentRow(raw), marker_pin: raw.marker_pin || '' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/tournaments/:id/status', requireAuth, async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!['active', 'completed'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    await dbRun('UPDATE tournaments SET status = ? WHERE id = ?', [status, req.params.id]);
    const updated = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]));
    io.emit('tournament_update', { tournament: updated });
    res.json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/tournaments/:id/cut', requireAuth, async (req, res) => {
  try {
    const tournament = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!tournament) return res.status(404).json({ error: 'Not found' });
    const cutScore = Number(req.body?.cut_score);
    if (!Number.isFinite(cutScore)) return res.status(400).json({ error: 'cut_score must be a finite number' });
    const { format } = req.body || {};
    const cutFormat = format === 'stableford' || format === 'stroke' ? format : (tournament.format === 'stableford' ? 'stableford' : 'stroke');
    await dbRun('UPDATE tournaments SET cut_score = ? WHERE id = ?', [cutScore, req.params.id]);

    const rows = await computeLeaderboard(req.params.id);
    const statusMap = {};
    (await dbAll('SELECT player_id, status FROM tournament_players WHERE tournament_id = ?', [req.params.id])).forEach(r => { statusMap[r.player_id] = r.status; });

    const missed = [];
    const toRestore = [];
    rows.forEach(row => {
      const st = statusMap[row.playerId] || 'active';
      if (row.thru === 0) return; // never auto-mark players with no scores
      const missedCut = cutFormat === 'stableford' ? Number(row.points) < cutScore : Number(row.toPar) > cutScore;
      if (missedCut) {
        if (st === 'active') missed.push(row);
      } else if (st === 'MC') {
        toRestore.push(row); // never touch WD/DQ rows when clearing
      }
    });
    for (const row of missed) await dbRun(`UPDATE tournament_players SET status = 'MC' WHERE tournament_id = ? AND player_id = ?`, [req.params.id, row.playerId]);
    for (const row of toRestore) await dbRun(`UPDATE tournament_players SET status = 'active' WHERE tournament_id = ? AND player_id = ?`, [req.params.id, row.playerId]);

    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json({ ok: true, cut_score: cutScore, missed: missed.map(r => r.name), leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/tournaments/:id', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const { name = existing.name, date = existing.date, format = existing.format, location = existing.location, scoring_freq = existing.scoring_freq, sponsors, marker_pin, winners } = req.body || {};
    const sponsorsStr = sponsors !== undefined ? JSON.stringify(Array.isArray(sponsors) ? sponsors : []) : existing.sponsors;
    const pinVal = marker_pin !== undefined ? (marker_pin ? String(marker_pin).trim() : null) : existing.marker_pin;
    const winnersStr = winners !== undefined ? JSON.stringify(winners && typeof winners === 'object' && !Array.isArray(winners) ? winners : {}) : existing.winners;
    await dbRun(`UPDATE tournaments SET name = ?, date = ?, format = ?, location = ?, scoring_freq = ?, sponsors = ?, winners = ?, marker_pin = ? WHERE id = ?`,
      [name, date, format, location, scoring_freq, sponsorsStr, winnersStr, pinVal, req.params.id]);
    const updated = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]));
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('tournament_update', { tournament: updated });
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/tournaments/:id', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await dbRun('DELETE FROM score_audit WHERE tournament_id = ?', [id]);
    await dbRun('DELETE FROM scores WHERE tournament_id = ?', [id]);
    await dbRun('DELETE FROM pars WHERE tournament_id = ?', [id]);
    await dbRun('DELETE FROM tournament_players WHERE tournament_id = ?', [id]);
    await dbRun('DELETE FROM tournaments WHERE id = ?', [id]);
    io.emit('tournament_deleted', { tournamentId: Number(id) });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Player routes ─────────────────────────────────────────────────────────────
app.get('/api/players', async (req, res) => {
  try { res.json(await dbAll('SELECT * FROM players ORDER BY name')); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/players', requireAuth, async (req, res) => {
  try {
    const { name, handicap = 0, gender = 'male', country = 'UG', club = null, handicap_type = 'subtract' } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Name is required' });
    const result = await dbRun('INSERT INTO players (name, handicap, gender, country, club, handicap_type) VALUES (?, ?, ?, ?, ?, ?)', [String(name).trim(), Number(handicap) || 0, gender || 'male', country || 'UG', club, handicap_type === 'add' ? 'add' : 'subtract']);
    res.status(201).json(await dbGet('SELECT * FROM players WHERE id = ?', [result.lastInsertRowid]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/players/:id', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM players WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const { name = existing.name, handicap = existing.handicap, gender = existing.gender, country = existing.country, club = existing.club, handicap_type } = req.body || {};
    const hcpType = handicap_type !== undefined ? (handicap_type === 'add' ? 'add' : 'subtract') : (existing.handicap_type || 'subtract');
    await dbRun('UPDATE players SET name = ?, handicap = ?, gender = ?, country = ?, club = ?, handicap_type = ? WHERE id = ?', [String(name).trim(), Number(handicap) || 0, gender || 'male', country || 'UG', club, hcpType, req.params.id]);
    res.json(await dbGet('SELECT * FROM players WHERE id = ?', [req.params.id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/players/:id', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await dbRun('DELETE FROM scores WHERE player_id = ?', [id]);
    await dbRun('DELETE FROM tournament_players WHERE player_id = ?', [id]);
    await dbRun('DELETE FROM players WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/players/:id/lock', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM players WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const nextLock = req.body?.is_locked !== undefined ? (req.body.is_locked ? 1 : 0) : (existing.is_locked ? 0 : 1);
    await dbRun('UPDATE players SET is_locked = ? WHERE id = ?', [nextLock, req.params.id]);
    res.json(await dbGet('SELECT * FROM players WHERE id = ?', [req.params.id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tournaments/:id/players', requireAuth, async (req, res) => {
  try {
    const { player_id, tee_time = null, tee = '1', group_name = null, status = 'active' } = req.body || {};
    await dbRun(`INSERT OR IGNORE INTO tournament_players (tournament_id, player_id, tee_time, tee, group_name, status) VALUES (?, ?, ?, ?, ?, ?)`,
      [req.params.id, player_id, tee_time || null, tee || '1', group_name || null, status || 'active']);
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.status(201).json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tournaments/:id/draw', requireAuth, async (req, res) => {
  try {
    const tid = req.params.id;
    const { assignments } = req.body || {};
    if (!Array.isArray(assignments) || assignments.length === 0) return res.status(400).json({ error: 'assignments array is required' });
    for (const item of assignments) {
      const pid = Number(item.player_id);
      if (!Number.isInteger(pid) || pid <= 0) continue;
      await dbRun(`INSERT INTO tournament_players (tournament_id, player_id, tee_time, tee, group_name, status) VALUES (?, ?, ?, ?, ?, 'active') ON CONFLICT(tournament_id, player_id) DO UPDATE SET tee_time = excluded.tee_time, tee = excluded.tee, group_name = COALESCE(excluded.group_name, tournament_players.group_name)`,
        [tid, pid, item.tee_time ? String(item.tee_time).trim() : null, item.tee === '10' ? '10' : '1', item.group_name ? String(item.group_name).trim() : null]);
    }
    const leaderboard = await computeLeaderboard(tid);
    io.emit('score_update', { tournamentId: Number(tid), leaderboard });
    res.json({ ok: true, leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/tournaments/:id/players/:player_id/status', requireAuth, async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!['active', 'MC', 'WD', 'DQ'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const existing = await dbGet('SELECT * FROM tournament_players WHERE tournament_id = ? AND player_id = ?', [req.params.id, req.params.player_id]);
    if (!existing) return res.status(404).json({ error: 'Player not enrolled' });
    await dbRun('UPDATE tournament_players SET status = ? WHERE tournament_id = ? AND player_id = ?', [status, req.params.id, req.params.player_id]);
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json({ ok: true, leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/tournaments/:id/players/:player_id', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM tournament_players WHERE tournament_id = ? AND player_id = ?', [req.params.id, req.params.player_id]);
    if (!existing) return res.status(404).json({ error: 'Player not enrolled' });
    const { tee_time, tee, group_name, status, scorecard_locked } = req.body || {};
    await dbRun(`UPDATE tournament_players SET tee_time = ?, tee = ?, group_name = ?, status = ?, scorecard_locked = ? WHERE tournament_id = ? AND player_id = ?`,
      [tee_time !== undefined ? (tee_time || null) : existing.tee_time, tee !== undefined ? (tee || '1') : existing.tee, group_name !== undefined ? (group_name || null) : existing.group_name, status !== undefined ? (status || 'active') : existing.status, scorecard_locked !== undefined ? (scorecard_locked ? 1 : 0) : existing.scorecard_locked, req.params.id, req.params.player_id]);
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json({ ok: true, leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/tournaments/:id/lock', requireAuth, async (req, res) => {
  try {
    const existing = await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const nextLock = req.body?.scores_locked !== undefined ? (req.body.scores_locked ? 1 : 0) : (existing.scores_locked ? 0 : 1);
    await dbRun('UPDATE tournaments SET scores_locked = ? WHERE id = ?', [nextLock, req.params.id]);
    const updated = formatTournamentRow(await dbGet('SELECT * FROM tournaments WHERE id = ?', [req.params.id]));
    io.emit('tournament_update', { tournament: updated });
    res.json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/tournaments/:id/audit', requireAuth, async (req, res) => {
  try {
    const rows = await dbAll(`SELECT a.*, p.name as player_name FROM score_audit a LEFT JOIN players p ON p.id = a.player_id WHERE a.tournament_id = ? ORDER BY a.id DESC LIMIT 60`, [req.params.id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/tournaments/:id/players/:player_id', requireAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM scores WHERE tournament_id = ? AND player_id = ?', [req.params.id, req.params.player_id]);
    await dbRun('DELETE FROM tournament_players WHERE tournament_id = ? AND player_id = ?', [req.params.id, req.params.player_id]);
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Score routes ──────────────────────────────────────────────────────────────
app.get('/api/tournaments/:id/scores', async (req, res) => {
  try { res.json(await dbAll('SELECT * FROM scores WHERE tournament_id = ?', [req.params.id])); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

async function validateScoreAccess(req, tournament, playerId, holeNum) {
  if (req.user.role === 'admin') return null;
  if (tournament.status !== 'active') return { status: 403, error: 'Tournament is completed and closed for scoring' };
  if (tournament.scores_locked) return { status: 403, error: 'Tournament scoring is locked by Admin' };
  const enrolled = await dbGet(`SELECT tp.scorecard_locked, p.is_locked, p.name FROM tournament_players tp JOIN players p ON p.id = tp.player_id WHERE tp.tournament_id = ? AND tp.player_id = ?`, [tournament.id, playerId]);
  if (!enrolled) return { status: 403, error: 'Player is not enrolled in this tournament' };
  if (enrolled.is_locked || enrolled.scorecard_locked) return { status: 403, error: `${enrolled.name}'s scorecard is locked by Admin` };
  if (req.user.role === 'scorer') {
    const courseHole9 = ((holeNum - 1) % 9) + 1;
    if (!req.scorer.assignedHoles.includes(courseHole9)) return { status: 403, error: `Hole ${holeNum} is outside your assigned holes` };
  }
  return null;
}
function getActorInfo(req) {
  if (req.user.role === 'admin') return { type: 'admin', name: 'Admin' };
  if (req.user.role === 'scorer') return { type: 'scorer', name: req.scorer.name };
  return { type: 'marker', name: 'Marker' };
}

app.post('/api/tournaments/:id/scores', requireScoreAuth, async (req, res) => {
  try {
    const { player_id, hole, strokes } = req.body || {};
    const tournament = await dbGet('SELECT id, holes, status, scores_locked FROM tournaments WHERE id = ?', [req.params.id]);
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
    const holeNum = Number(hole);
    if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > tournament.holes) return res.status(400).json({ error: `Hole must be between 1 and ${tournament.holes}` });
    const accessErr = await validateScoreAccess(req, tournament, player_id, holeNum);
    if (accessErr) return res.status(accessErr.status).json({ error: accessErr.error });
    const actor = getActorInfo(req);
    if (strokes === null || strokes === '' || Number(strokes) === 0) {
      await dbRun('DELETE FROM scores WHERE tournament_id = ? AND player_id = ? AND hole = ?', [req.params.id, player_id, holeNum]);
      await dbRun('INSERT INTO score_audit (tournament_id, player_id, hole, strokes, actor_type, actor_name) VALUES (?, ?, ?, ?, ?, ?)', [req.params.id, player_id, holeNum, null, actor.type, actor.name]);
    } else {
      const strokeNum = Number(strokes);
      if (!Number.isInteger(strokeNum) || strokeNum < 1 || strokeNum > 20) return res.status(400).json({ error: 'Strokes must be between 1 and 20' });
      const parRow = await dbGet('SELECT par FROM pars WHERE tournament_id = ? AND hole = ?', [req.params.id, holeNum]);
      const par = parRow ? parRow.par : DEFAULT_PARS_18[(holeNum - 1) % 18];
      await dbRun(`INSERT INTO scores (tournament_id, player_id, hole, strokes, par) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tournament_id, player_id, hole) DO UPDATE SET strokes = excluded.strokes, par = excluded.par`, [req.params.id, player_id, holeNum, strokeNum, par]);
      await dbRun('INSERT INTO score_audit (tournament_id, player_id, hole, strokes, actor_type, actor_name) VALUES (?, ?, ?, ?, ?, ?)', [req.params.id, player_id, holeNum, strokeNum, actor.type, actor.name]);
    }
    const leaderboard = await computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.json({ ok: true, leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tournaments/:id/scores/batch', requireScoreAuth, async (req, res) => {
  try {
    const { scores } = req.body || {};
    const tid = req.params.id;
    const tournament = await dbGet('SELECT id, holes, status, scores_locked FROM tournaments WHERE id = ?', [tid]);
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
    if (!Array.isArray(scores)) return res.status(400).json({ error: 'scores array is required' });
    const actor = getActorInfo(req);
    for (const entry of scores) {
      const holeNum = Number(entry.hole);
      if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > tournament.holes) continue;
      const accessErr = await validateScoreAccess(req, tournament, entry.player_id, holeNum);
      if (accessErr) continue;
      if (entry.strokes === null || entry.strokes === '' || Number(entry.strokes) === 0) {
        await dbRun('DELETE FROM scores WHERE tournament_id = ? AND player_id = ? AND hole = ?', [tid, entry.player_id, holeNum]);
        await dbRun('INSERT INTO score_audit (tournament_id, player_id, hole, strokes, actor_type, actor_name) VALUES (?, ?, ?, ?, ?, ?)', [tid, entry.player_id, holeNum, null, actor.type, actor.name]);
        continue;
      }
      const strokeNum = Number(entry.strokes);
      if (!Number.isInteger(strokeNum) || strokeNum < 1 || strokeNum > 20) continue;
      const parRow = await dbGet('SELECT par FROM pars WHERE tournament_id = ? AND hole = ?', [tid, holeNum]);
      const par = parRow ? parRow.par : DEFAULT_PARS_18[(holeNum - 1) % 18];
      await dbRun(`INSERT INTO scores (tournament_id, player_id, hole, strokes, par) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tournament_id, player_id, hole) DO UPDATE SET strokes = excluded.strokes, par = excluded.par`, [tid, entry.player_id, holeNum, strokeNum, par]);
      await dbRun('INSERT INTO score_audit (tournament_id, player_id, hole, strokes, actor_type, actor_name) VALUES (?, ?, ?, ?, ?, ?)', [tid, entry.player_id, holeNum, strokeNum, actor.type, actor.name]);
    }
    const leaderboard = await computeLeaderboard(tid);
    io.emit('score_update', { tournamentId: Number(tid), leaderboard });
    res.json({ ok: true, leaderboard });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Leaderboard route ─────────────────────────────────────────────────────────
app.get('/api/tournaments/:id/leaderboard', async (req, res) => {
  try { res.json(await computeLeaderboard(req.params.id)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Serve built client in production ─────────────────────────────────────────
const distDir = path.join(__dirname, '..', 'client', 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// ── Socket.io ─────────────────────────────────────────────────────────────────
io.on('connection', socket => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Route error:', err.message);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Start ─────────────────────────────────────────────────────────────────────
initDb().then(() => {
  server.listen(PORT, () => {
    console.log(`LongeGolf server running on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Failed to initialise database:', err);
  process.exit(1);
});
