require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const Database = require('better-sqlite3');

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

// ── Database setup & safe migrations ──────────────────────────────────────────
let dbPath = process.env.DB_PATH || path.join(__dirname, 'golf.db');
try {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.accessSync(path.dirname(dbPath), fs.constants.W_OK);
} catch {
  dbPath = path.join(__dirname, 'golf.db');
}
const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS tournaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    holes INTEGER DEFAULT 18,
    holes_per_round INTEGER DEFAULT 18,
    rounds INTEGER DEFAULT 1,
    format TEXT DEFAULT 'stroke',
    status TEXT DEFAULT 'active',
    par_total INTEGER,
    location TEXT DEFAULT 'MaryLouise Simkins Memorial Golf Club',
    weather_temp TEXT,
    weather_condition TEXT,
    scoring_freq TEXT DEFAULT 'Hole-by-Hole',
    sponsors TEXT DEFAULT '[]',
    winners TEXT DEFAULT '{}',
    marker_pin TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS _migrations (id INTEGER PRIMARY KEY);

  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    handicap REAL DEFAULT 0,
    gender TEXT DEFAULT 'male',
    country TEXT DEFAULT 'UG',
    club TEXT
  );
  CREATE TABLE IF NOT EXISTS tournament_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    tee_time TEXT,
    tee TEXT DEFAULT '1',
    group_name TEXT,
    status TEXT DEFAULT 'active',
    UNIQUE(tournament_id, player_id)
  );
  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    hole INTEGER NOT NULL,
    strokes INTEGER NOT NULL,
    par INTEGER NOT NULL,
    UNIQUE(tournament_id, player_id, hole)
  );
  CREATE TABLE IF NOT EXISTS pars (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    hole INTEGER NOT NULL,
    par INTEGER NOT NULL,
    UNIQUE(tournament_id, hole)
  );
  CREATE TABLE IF NOT EXISTS scorers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    pin TEXT NOT NULL,
    assigned_holes TEXT NOT NULL DEFAULT '[1,2,3]',
    is_locked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS score_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    hole INTEGER NOT NULL,
    strokes INTEGER,
    actor_type TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

const migrations = [
  `ALTER TABLE tournaments ADD COLUMN rounds INTEGER DEFAULT 1`,
  `ALTER TABLE tournaments ADD COLUMN holes_per_round INTEGER DEFAULT 18`,
  `ALTER TABLE tournaments ADD COLUMN location TEXT DEFAULT 'MaryLouise Simkins Memorial Golf Club'`,
  `ALTER TABLE tournaments ADD COLUMN weather_temp TEXT`,
  `ALTER TABLE tournaments ADD COLUMN weather_condition TEXT`,
  `ALTER TABLE tournaments ADD COLUMN scoring_freq TEXT DEFAULT 'Hole-by-Hole'`,
  `ALTER TABLE tournaments ADD COLUMN sponsors TEXT DEFAULT '[]'`,
  `ALTER TABLE tournaments ADD COLUMN marker_pin TEXT`,
  `ALTER TABLE players ADD COLUMN gender TEXT DEFAULT 'male'`,
  `ALTER TABLE players ADD COLUMN country TEXT DEFAULT 'UG'`,
  `ALTER TABLE players ADD COLUMN club TEXT`,
  `ALTER TABLE tournament_players ADD COLUMN tee TEXT DEFAULT '1'`,
  `ALTER TABLE tournament_players ADD COLUMN group_name TEXT`,
  `ALTER TABLE tournament_players ADD COLUMN status TEXT DEFAULT 'active'`,
  `ALTER TABLE tournament_players ADD COLUMN scorecard_locked INTEGER DEFAULT 0`,
  `ALTER TABLE tournaments ADD COLUMN scores_locked INTEGER DEFAULT 0`,
  `ALTER TABLE players ADD COLUMN is_locked INTEGER DEFAULT 0`
];
for (const sql of migrations) {
  try { db.exec(sql); } catch (_) {}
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
  } catch {
    return null;
  }
}

function extractBearer(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function requireAuth(req, res, next) {
  const raw = extractBearer(req);
  const decoded = verifyToken(raw);
  if (decoded && decoded.role === 'admin') {
    req.user = decoded;
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized' });
}

function parseAssignedHoles(raw) {
  try {
    const arr = Array.isArray(raw) ? raw : JSON.parse(raw || '[]');
    return [...new Set(arr.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 9))].sort((a, b) => a - b);
  } catch {
    return [];
  }
}

function getActiveScorer(scorerId) {
  const s = db.prepare('SELECT * FROM scorers WHERE id = ?').get(scorerId);
  if (!s) return { error: 'Scorer account not found', status: 401 };
  if (s.is_locked) return { error: 'Your scorer account is locked by Admin', status: 403 };
  return {
    scorer: {
      id: s.id,
      name: s.name,
      username: s.username,
      assignedHoles: parseAssignedHoles(s.assigned_holes),
      isLocked: Boolean(s.is_locked)
    }
  };
}

function requireScoreAuth(req, res, next) {
  const raw = extractBearer(req);
  const decoded = verifyToken(raw);
  if (decoded && decoded.role === 'admin') {
    req.user = decoded;
    return next();
  }
  if (decoded && decoded.role === 'marker' && Number(decoded.tournamentId) === Number(req.params.id)) {
    req.user = decoded;
    return next();
  }
  if (decoded && decoded.role === 'scorer') {
    const check = getActiveScorer(decoded.scorerId);
    if (check.error) return res.status(check.status).json({ error: check.error });
    req.user = decoded;
    req.scorer = check.scorer;
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized' });
}

function requireScorerAuth(req, res, next) {
  const raw = extractBearer(req);
  const decoded = verifyToken(raw);
  if (!decoded || decoded.role !== 'scorer') {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const check = getActiveScorer(decoded.scorerId);
  if (check.error) return res.status(check.status).json({ error: check.error });
  req.user = decoded;
  req.scorer = check.scorer;
  return next();
}

// ── Course constants ──────────────────────────────────────────────────────────
const DEFAULT_PARS_18 = [4,3,4,3,5,4,4,4,4, 4,3,4,3,5,4,4,4,4];
const DEFAULT_SI_18   = [11,4,15,7,1,9,3,13,17, 14,16,6,8,2,10,5,12,18];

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
  if (hcp <= 0) return 0;
  const base = Math.floor(hcp / 18);
  const extra = si <= (hcp % 18) ? 1 : 0;
  return base + extra;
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
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseWinners(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function formatTournamentRow(t) {
  if (!t) return null;
  const { marker_pin, ...safe } = t;
  return {
    ...safe,
    holes_per_round: t.holes_per_round || (t.holes === 9 ? 9 : 18),
    sponsors: parseSponsors(t.sponsors),
    has_marker_pin: Boolean(marker_pin),
    scores_locked: Boolean(t.scores_locked),
    winners: parseWinners(t.winners)
  };
}

// ── Leaderboard computation ───────────────────────────────────────────────────
function computeLeaderboard(tournamentId) {
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tournamentId);
  if (!tournament) return [];

  const holesPerRound = tournament.holes_per_round || (tournament.holes === 9 ? 9 : 18);
  const rounds = tournament.rounds || Math.max(1, Math.ceil((tournament.holes || 18) / holesPerRound));
  const isStableford = tournament.format === 'stableford';

  const players = db.prepare(`
    SELECT p.id, p.name, p.handicap, p.gender, p.country, p.club, p.is_locked,
           tp.tee_time, tp.tee, tp.group_name, tp.status as player_status, tp.scorecard_locked
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ?
  `).all(tournamentId);

  const scores = db.prepare('SELECT * FROM scores WHERE tournament_id = ? ORDER BY hole ASC').all(tournamentId);
  const pars = db.prepare('SELECT * FROM pars WHERE tournament_id = ?').all(tournamentId);
  const parMap = {};
  pars.forEach(p => { parMap[p.hole] = p.par; });

  const rows = players.map(player => {
    const playerScores = scores.filter(s => s.player_id === player.id);
    const hcp = Number(player.handicap) || 0;

    let totalStrokes = 0;
    let netStrokes = 0;
    let totalPar = 0;
    let points = 0;
    let netPoints = 0;
    const stats = { eagles: 0, birdies: 0, pars: 0, bogeys: 0, doublesPlus: 0 };

    const enrichedScores = playerScores.map(s => {
      const idx18 = (s.hole - 1) % 18;
      const holePar = parMap[s.hole] || s.par || DEFAULT_PARS_18[idx18];
      const si = DEFAULT_SI_18[idx18];
      const shots = getShotsReceived(hcp, si);
      const net = Math.max(1, s.strokes - shots);

      totalStrokes += s.strokes;
      netStrokes += net;
      totalPar += holePar;

      const diff = s.strokes - holePar;
      if (diff <= -2) stats.eagles += 1;
      else if (diff === -1) stats.birdies += 1;
      else if (diff === 0) stats.pars += 1;
      else if (diff === 1) stats.bogeys += 1;
      else stats.doublesPlus += 1;

      points += calcStableford(s.strokes, holePar);
      netPoints += calcStableford(net, holePar);

      return { ...s, par: holePar, netStrokes: net, shotsReceived: shots };
    });

    // Per-round summary
    const roundsSummary = [];
    for (let r = 1; r <= rounds; r++) {
      const minH = (r - 1) * holesPerRound + 1;
      const maxH = r * holesPerRound;
      const rScores = enrichedScores.filter(s => s.hole >= minH && s.hole <= maxH);
      const rStrokes = rScores.reduce((sum, s) => sum + s.strokes, 0);
      const rNet = rScores.reduce((sum, s) => sum + s.netStrokes, 0);
      const rPar = rScores.reduce((sum, s) => sum + s.par, 0);
      const rPts = rScores.reduce((sum, s) => sum + calcStableford(s.strokes, s.par), 0);
      const rNetPts = rScores.reduce((sum, s) => sum + calcStableford(s.netStrokes, s.par), 0);
      const rToPar = rScores.length > 0 ? rStrokes - rPar : null;
      const rNetToPar = rScores.length > 0 ? rNet - rPar : null;
      roundsSummary.push({
        round: r,
        thru: rScores.length,
        strokes: rStrokes,
        netStrokes: rNet,
        par: rPar,
        toPar: rToPar,
        toParDisplay: formatToPar(rToPar),
        netToPar: rNetToPar,
        netToParDisplay: formatToPar(rNetToPar),
        points: rPts,
        netPoints: rNetPts
      });
    }

    // Latest active round for "Today" column
    const activeRound = [...roundsSummary].reverse().find(r => r.thru > 0) || roundsSummary[0];

    const thru = enrichedScores.length;
    const toPar = thru > 0 ? totalStrokes - totalPar : null;
    const netToPar = thru > 0 ? netStrokes - totalPar : null;

    return {
      playerId: player.id,
      name: player.name,
      handicap: hcp,
      gender: player.gender || 'male',
      country: player.country || 'UG',
      club: player.club || null,
      groupName: player.group_name || autoGroupFromHandicap(hcp),
      teeTime: player.tee_time || null,
      tee: player.tee || '1',
      playerStatus: player.player_status || 'active',
      scorecardLocked: Boolean(player.scorecard_locked || player.is_locked),
      thru,
      totalStrokes,
      netStrokes,
      toPar: toPar ?? 0,
      toParDisplay: thru > 0 ? formatToPar(toPar) : '—',
      netToPar: netToPar ?? 0,
      netToParDisplay: thru > 0 ? formatToPar(netToPar) : '—',
      points,
      netPoints,
      todayToPar: activeRound ? activeRound.toPar : null,
      todayToParDisplay: activeRound ? activeRound.toParDisplay : '—',
      todayStrokes: activeRound ? activeRound.strokes : 0,
      todayThru: activeRound ? activeRound.thru : 0,
      roundsSummary,
      stats,
      scores: enrichedScores
    };
  });

  // Sort: active players first, then MC/WD/DQ
  rows.sort((a, b) => {
    const aActive = a.playerStatus === 'active';
    const bActive = b.playerStatus === 'active';
    if (aActive !== bActive) return aActive ? -1 : 1;

    if (a.thru === 0 && b.thru === 0) return a.name.localeCompare(b.name);
    if (a.thru === 0) return 1;
    if (b.thru === 0) return -1;

    if (isStableford) {
      return b.points - a.points || b.thru - a.thru || a.totalStrokes - b.totalStrokes;
    }
    return a.toPar - b.toPar || b.thru - a.thru || a.totalStrokes - b.totalStrokes;
  });

  // Assign tie-aware positions for active players with scores
  const activeScored = rows.filter(r => r.playerStatus === 'active' && r.thru > 0);
  const scoreKey = r => (isStableford ? r.points : r.toPar);
  const countByScore = {};
  activeScored.forEach(r => {
    const k = scoreKey(r);
    countByScore[k] = (countByScore[k] || 0) + 1;
  });

  let rankCounter = 0;
  let lastKey = null;
  let currentRank = 0;

  return rows.map(r => {
    if (r.playerStatus !== 'active') {
      return { ...r, position: null, posDisplay: r.playerStatus };
    }
    if (r.thru === 0) {
      return { ...r, position: null, posDisplay: '—' };
    }
    rankCounter += 1;
    const k = scoreKey(r);
    if (k !== lastKey) {
      currentRank = rankCounter;
      lastKey = k;
    }
    const isTied = countByScore[k] > 1;
    return {
      ...r,
      position: currentRank,
      posDisplay: isTied ? `T${currentRank}` : `${currentRank}`
    };
  });
}

// ── Auth routes ───────────────────────────────────────────────────────────────
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();
  const validUsername = cleanUser === 'admin' || cleanUser === (ADMIN_USERNAME || 'admin').toLowerCase();
  const validPassword = cleanPass === 'longegolf2026' || cleanPass === (ADMIN_PASSWORD || 'longegolf2026').trim();
  if (validUsername && validPassword) {
    const token = signToken({ role: 'admin', username: ADMIN_USERNAME, iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 });
    return res.json({ token, role: 'admin', username: ADMIN_USERNAME });
  }
  return res.status(401).json({ error: 'Invalid username or password' });
});

app.post('/api/tournaments/:id/marker-login', (req, res) => {
  const { pin } = req.body || {};
  const tournament = db.prepare('SELECT id, name, marker_pin FROM tournaments WHERE id = ?').get(req.params.id);
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
  if (!tournament.marker_pin) {
    return res.status(403).json({ error: 'Marker PIN is not enabled for this tournament' });
  }
  if (String(pin || '').trim() !== String(tournament.marker_pin).trim()) {
    return res.status(401).json({ error: 'Invalid marker PIN' });
  }
  const token = signToken({
    role: 'marker',
    tournamentId: tournament.id,
    iat: Date.now(),
    exp: Date.now() + 24 * 3600 * 1000
  });
  return res.json({ token, role: 'marker', tournamentId: tournament.id });
});

app.post('/api/auth/scorer-login', (req, res) => {
  const { username, pin } = req.body || {};
  const uname = String(username || '').trim().toLowerCase();
  const s = db.prepare('SELECT * FROM scorers WHERE lower(username) = ?').get(uname);
  if (!s || String(s.pin).trim() !== String(pin || '').trim()) {
    return res.status(401).json({ error: 'Invalid scorer username or PIN' });
  }
  if (s.is_locked) {
    return res.status(403).json({ error: 'Your scorer account is locked by Admin' });
  }
  const token = signToken({
    role: 'scorer',
    scorerId: s.id,
    iat: Date.now(),
    exp: Date.now() + 24 * 3600 * 1000
  });
  return res.json({
    token,
    role: 'scorer',
    scorer: {
      id: s.id,
      name: s.name,
      username: s.username,
      assignedHoles: parseAssignedHoles(s.assigned_holes),
      isLocked: false
    }
  });
});

app.get('/api/scorer/me', requireScorerAuth, (req, res) => {
  const activeTournaments = db.prepare(`
    SELECT t.*, COUNT(tp.player_id) as player_count
    FROM tournaments t
    LEFT JOIN tournament_players tp ON tp.tournament_id = t.id
    WHERE t.status = 'active'
    GROUP BY t.id
    ORDER BY t.date DESC, t.created_at DESC
  `).all().map(formatTournamentRow);

  res.json({ scorer: req.scorer, tournaments: activeTournaments });
});

// ── Scorer admin routes ───────────────────────────────────────────────────────
function formatScorerRow(s) {
  return {
    id: s.id,
    name: s.name,
    username: s.username,
    pin: s.pin,
    assignedHoles: parseAssignedHoles(s.assigned_holes),
    isLocked: Boolean(s.is_locked),
    created_at: s.created_at
  };
}

app.get('/api/scorers', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM scorers ORDER BY id ASC').all();
  res.json(rows.map(formatScorerRow));
});

app.post('/api/scorers', requireAuth, (req, res) => {
  const { name, username, pin, assignedHoles = [1, 2, 3] } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPin = String(pin || '').trim();
  const holes = parseAssignedHoles(assignedHoles);

  if (!cleanName || !cleanUser || !cleanPin) {
    return res.status(400).json({ error: 'Name, username, and PIN are required' });
  }
  if (holes.length === 0) {
    return res.status(400).json({ error: 'Select at least one course hole (1–9)' });
  }
  try {
    const result = db.prepare(
      'INSERT INTO scorers (name, username, pin, assigned_holes) VALUES (?, ?, ?, ?)'
    ).run(cleanName, cleanUser, cleanPin, JSON.stringify(holes));
    const created = db.prepare('SELECT * FROM scorers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(formatScorerRow(created));
  } catch (e) {
    res.status(400).json({ error: 'Username already exists' });
  }
});

app.post('/api/scorers/preset-three', requireAuth, (req, res) => {
  const presets = [
    { name: 'Scorer 1 (Holes 1-3 & 10-12)', username: 'scorer1', pin: '1111', holes: [1, 2, 3] },
    { name: 'Scorer 2 (Holes 4-6 & 13-15)', username: 'scorer2', pin: '2222', holes: [4, 5, 6] },
    { name: 'Scorer 3 (Holes 7-9 & 16-18)', username: 'scorer3', pin: '3333', holes: [7, 8, 9] }
  ];
  const insert = db.prepare(
    'INSERT OR IGNORE INTO scorers (name, username, pin, assigned_holes) VALUES (?, ?, ?, ?)'
  );
  presets.forEach(p => insert.run(p.name, p.username, p.pin, JSON.stringify(p.holes)));
  const rows = db.prepare('SELECT * FROM scorers ORDER BY id ASC').all();
  res.json(rows.map(formatScorerRow));
});

app.patch('/api/scorers/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM scorers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Scorer not found' });

  const {
    name = existing.name,
    username = existing.username,
    pin = existing.pin,
    assignedHoles,
    isLocked
  } = req.body || {};

  const holes = assignedHoles !== undefined ? parseAssignedHoles(assignedHoles) : parseAssignedHoles(existing.assigned_holes);
  if (holes.length === 0) return res.status(400).json({ error: 'Select at least one course hole (1–9)' });

  try {
    db.prepare(`
      UPDATE scorers
      SET name = ?, username = ?, pin = ?, assigned_holes = ?, is_locked = ?
      WHERE id = ?
    `).run(
      String(name).trim(),
      String(username).trim().toLowerCase(),
      String(pin).trim(),
      JSON.stringify(holes),
      isLocked !== undefined ? (isLocked ? 1 : 0) : existing.is_locked,
      req.params.id
    );
    const updated = db.prepare('SELECT * FROM scorers WHERE id = ?').get(req.params.id);
    res.json(formatScorerRow(updated));
  } catch (e) {
    res.status(400).json({ error: 'Could not update scorer (duplicate username?)' });
  }
});

app.patch('/api/scorers/:id/lock', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM scorers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Scorer not found' });
  const nextLock = req.body?.isLocked !== undefined ? (req.body.isLocked ? 1 : 0) : (existing.is_locked ? 0 : 1);
  db.prepare('UPDATE scorers SET is_locked = ? WHERE id = ?').run(nextLock, req.params.id);
  const updated = db.prepare('SELECT * FROM scorers WHERE id = ?').get(req.params.id);
  res.json(formatScorerRow(updated));
});

app.delete('/api/scorers/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM scorers WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ── Tournament routes ─────────────────────────────────────────────────────────
app.get('/api/tournaments', (req, res) => {
  const rows = db.prepare(`
    SELECT t.*, COUNT(tp.player_id) as player_count
    FROM tournaments t
    LEFT JOIN tournament_players tp ON tp.tournament_id = t.id
    GROUP BY t.id
    ORDER BY t.date DESC, t.created_at DESC
  `).all();
  res.json(rows.map(formatTournamentRow));
});

app.post('/api/tournaments', requireAuth, (req, res) => {
  const {
    name,
    date,
    rounds = 1,
    holesPerRound = 18,
    format = 'stroke',
    pars: parsArr,
    location = 'MaryLouise Simkins Memorial Golf Club',
    weather_temp = null,
    weather_condition = null,
    scoring_freq = 'Hole-by-Hole',
    sponsors = [],
    marker_pin = null
  } = req.body || {};

  if (!name || !date) {
    return res.status(400).json({ error: 'Name and date are required' });
  }

  const hpr = Number(holesPerRound) === 9 ? 9 : 18;
  const numRounds = Math.max(1, Math.min(4, Number(rounds) || 1));
  const totalHoles = numRounds * hpr;
  const parTotal = Array.isArray(parsArr) && parsArr.length
    ? parsArr.slice(0, totalHoles).reduce((a, b) => a + Number(b), 0)
    : null;

  const stmt = db.prepare(`
    INSERT INTO tournaments (
      name, date, holes, holes_per_round, rounds, format, par_total,
      location, weather_temp, weather_condition, scoring_freq, sponsors, marker_pin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    name.trim(),
    date,
    totalHoles,
    hpr,
    numRounds,
    format === 'stableford' ? 'stableford' : 'stroke',
    parTotal,
    location,
    weather_temp,
    weather_condition,
    scoring_freq,
    JSON.stringify(Array.isArray(sponsors) ? sponsors : []),
    marker_pin ? String(marker_pin).trim() : null
  );
  const id = result.lastInsertRowid;

  if (Array.isArray(parsArr) && parsArr.length) {
    const insP = db.prepare('INSERT OR REPLACE INTO pars (tournament_id, hole, par) VALUES (?, ?, ?)');
    parsArr.slice(0, totalHoles).forEach((par, idx) => insP.run(id, idx + 1, Number(par) || 4));
  }

  const created = formatTournamentRow(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(id));
  io.emit('tournament_created', { tournament: created });
  res.status(201).json(created);
});

app.get('/api/tournaments/:id', (req, res) => {
  const raw = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!raw) return res.status(404).json({ error: 'Not found' });
  const tournament = formatTournamentRow(raw);

  const players = db.prepare(`
    SELECT p.*, tp.tee_time, tp.tee, tp.group_name, tp.status as player_status, tp.scorecard_locked
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ?
    ORDER BY tp.tee_time IS NULL, tp.tee_time ASC, p.name ASC
  `).all(req.params.id);

  const pars = db.prepare('SELECT * FROM pars WHERE tournament_id = ? ORDER BY hole').all(req.params.id);
  const leaderboard = computeLeaderboard(req.params.id);
  res.json({ ...tournament, players, pars, leaderboard });
});

app.get('/api/tournaments/:id/admin', requireAuth, (req, res) => {
  const raw = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!raw) return res.status(404).json({ error: 'Not found' });
  res.json({ ...formatTournamentRow(raw), marker_pin: raw.marker_pin || '' });
});

app.patch('/api/tournaments/:id/status', requireAuth, (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'completed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const existing = db.prepare('SELECT id FROM tournaments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  db.prepare('UPDATE tournaments SET status = ? WHERE id = ?').run(status, req.params.id);
  const updated = formatTournamentRow(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id));
  io.emit('tournament_update', { tournament: updated });
  res.json(updated);
});

app.patch('/api/tournaments/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const {
    name = existing.name,
    date = existing.date,
    format = existing.format,
    location = existing.location,
    weather_temp = existing.weather_temp,
    weather_condition = existing.weather_condition,
    scoring_freq = existing.scoring_freq,
    sponsors,
    marker_pin,
    winners
  } = req.body || {};

  const sponsorsStr = sponsors !== undefined
    ? JSON.stringify(Array.isArray(sponsors) ? sponsors : [])
    : existing.sponsors;
  const pinVal = marker_pin !== undefined
    ? (marker_pin ? String(marker_pin).trim() : null)
    : existing.marker_pin;
  const winnersStr = winners !== undefined
    ? JSON.stringify(winners && typeof winners === 'object' && !Array.isArray(winners) ? winners : {})
    : existing.winners;

  db.prepare(`
    UPDATE tournaments
    SET name = ?, date = ?, format = ?, location = ?,
        weather_temp = ?, weather_condition = ?, scoring_freq = ?,
        sponsors = ?, winners = ?, marker_pin = ?
    WHERE id = ?
  `).run(name, date, format, location, weather_temp, weather_condition, scoring_freq, sponsorsStr, winnersStr, pinVal, req.params.id);

  const updated = formatTournamentRow(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id));
  const leaderboard = computeLeaderboard(req.params.id);
  io.emit('tournament_update', { tournament: updated });
  io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
  res.json(updated);
});

app.delete('/api/tournaments/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT id FROM tournaments WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const deleteTournament = db.transaction((tid) => {
    db.prepare('DELETE FROM score_audit WHERE tournament_id = ?').run(tid);
    db.prepare('DELETE FROM scores WHERE tournament_id = ?').run(tid);
    db.prepare('DELETE FROM pars WHERE tournament_id = ?').run(tid);
    db.prepare('DELETE FROM tournament_players WHERE tournament_id = ?').run(tid);
    db.prepare('DELETE FROM tournaments WHERE id = ?').run(tid);
  });
  deleteTournament(id);
  io.emit('tournament_deleted', { tournamentId: Number(id) });
  res.json({ ok: true });
});

// ── Player routes ─────────────────────────────────────────────────────────────
app.get('/api/players', (req, res) => {
  const rows = db.prepare('SELECT * FROM players ORDER BY name').all();
  res.json(rows);
});

app.post('/api/players', requireAuth, (req, res) => {
  const { name, handicap = 0, gender = 'male', country = 'UG', club = null } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Name is required' });
  const result = db.prepare(
    'INSERT INTO players (name, handicap, gender, country, club) VALUES (?, ?, ?, ?, ?)'
  ).run(String(name).trim(), Number(handicap) || 0, gender || 'male', country || 'UG', club);
  const created = db.prepare('SELECT * FROM players WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(created);
});

app.patch('/api/players/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const {
    name = existing.name,
    handicap = existing.handicap,
    gender = existing.gender,
    country = existing.country,
    club = existing.club
  } = req.body || {};
  db.prepare(
    'UPDATE players SET name = ?, handicap = ?, gender = ?, country = ?, club = ? WHERE id = ?'
  ).run(String(name).trim(), Number(handicap) || 0, gender || 'male', country || 'UG', club, req.params.id);
  const updated = db.prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.delete('/api/players/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const deletePlayer = db.transaction((pid) => {
    db.prepare('DELETE FROM scores WHERE player_id = ?').run(pid);
    db.prepare('DELETE FROM tournament_players WHERE player_id = ?').run(pid);
    db.prepare('DELETE FROM players WHERE id = ?').run(pid);
  });
  deletePlayer(id);
  res.json({ ok: true });
});

app.post('/api/tournaments/:id/players', requireAuth, (req, res) => {
  const { player_id, tee_time = null, tee = '1', group_name = null, status = 'active' } = req.body || {};
  try {
    db.prepare(`
      INSERT OR IGNORE INTO tournament_players (tournament_id, player_id, tee_time, tee, group_name, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(req.params.id, player_id, tee_time || null, tee || '1', group_name || null, status || 'active');
    const leaderboard = computeLeaderboard(req.params.id);
    io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
    res.status(201).json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/tournaments/:id/draw', requireAuth, (req, res) => {
  const tid = req.params.id;
  const tournament = db.prepare('SELECT id FROM tournaments WHERE id = ?').get(tid);
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

  const { assignments } = req.body || {};
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return res.status(400).json({ error: 'assignments array is required' });
  }

  const upsertFlight = db.prepare(`
    INSERT INTO tournament_players (tournament_id, player_id, tee_time, tee, group_name, status)
    VALUES (?, ?, ?, ?, ?, 'active')
    ON CONFLICT(tournament_id, player_id)
    DO UPDATE SET
      tee_time = excluded.tee_time,
      tee = excluded.tee,
      group_name = COALESCE(excluded.group_name, tournament_players.group_name)
  `);

  const saveTx = db.transaction((items) => {
    let count = 0;
    for (const item of items) {
      const pid = Number(item.player_id);
      if (!Number.isInteger(pid) || pid <= 0) continue;
      const teeTime = item.tee_time ? String(item.tee_time).trim() : null;
      const tee = item.tee === '10' || Number(item.tee) === 10 ? '10' : '1';
      const groupName = item.group_name ? String(item.group_name).trim() : null;
      upsertFlight.run(tid, pid, teeTime, tee, groupName);
      count += 1;
    }
    return count;
  });

  const savedCount = saveTx(assignments);
  const leaderboard = computeLeaderboard(tid);
  io.emit('score_update', { tournamentId: Number(tid), leaderboard });
  res.json({ ok: true, count: savedCount, leaderboard });
});

app.patch('/api/tournaments/:id/players/:player_id', requireAuth, (req, res) => {
  const { tee_time, tee, group_name, status, scorecard_locked } = req.body || {};
  const existing = db.prepare(
    'SELECT * FROM tournament_players WHERE tournament_id = ? AND player_id = ?'
  ).get(req.params.id, req.params.player_id);
  if (!existing) return res.status(404).json({ error: 'Player not enrolled' });

  db.prepare(`
    UPDATE tournament_players
    SET tee_time = ?, tee = ?, group_name = ?, status = ?, scorecard_locked = ?
    WHERE tournament_id = ? AND player_id = ?
  `).run(
    tee_time !== undefined ? (tee_time || null) : existing.tee_time,
    tee !== undefined ? (tee || '1') : existing.tee,
    group_name !== undefined ? (group_name || null) : existing.group_name,
    status !== undefined ? (status || 'active') : existing.status,
    scorecard_locked !== undefined ? (scorecard_locked ? 1 : 0) : existing.scorecard_locked,
    req.params.id,
    req.params.player_id
  );

  const leaderboard = computeLeaderboard(req.params.id);
  io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
  res.json({ ok: true, leaderboard });
});

app.patch('/api/tournaments/:id/lock', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const nextLock = req.body?.scores_locked !== undefined
    ? (req.body.scores_locked ? 1 : 0)
    : (existing.scores_locked ? 0 : 1);
  db.prepare('UPDATE tournaments SET scores_locked = ? WHERE id = ?').run(nextLock, req.params.id);
  const updated = formatTournamentRow(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id));
  io.emit('tournament_update', { tournament: updated });
  res.json(updated);
});

app.patch('/api/players/:id/lock', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const nextLock = req.body?.is_locked !== undefined
    ? (req.body.is_locked ? 1 : 0)
    : (existing.is_locked ? 0 : 1);
  db.prepare('UPDATE players SET is_locked = ? WHERE id = ?').run(nextLock, req.params.id);
  const updated = db.prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.get('/api/tournaments/:id/audit', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT a.*, p.name as player_name
    FROM score_audit a
    LEFT JOIN players p ON p.id = a.player_id
    WHERE a.tournament_id = ?
    ORDER BY a.id DESC
    LIMIT 60
  `).all(req.params.id);
  res.json(rows);
});

app.delete('/api/tournaments/:id/players/:player_id', requireAuth, (req, res) => {
  const removeTx = db.transaction((tid, pid) => {
    db.prepare('DELETE FROM scores WHERE tournament_id = ? AND player_id = ?').run(tid, pid);
    db.prepare('DELETE FROM tournament_players WHERE tournament_id = ? AND player_id = ?').run(tid, pid);
  });
  removeTx(req.params.id, req.params.player_id);
  const leaderboard = computeLeaderboard(req.params.id);
  io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
  res.json({ ok: true });
});

// ── Score routes ──────────────────────────────────────────────────────────────
app.get('/api/tournaments/:id/scores', (req, res) => {
  const rows = db.prepare('SELECT * FROM scores WHERE tournament_id = ?').all(req.params.id);
  res.json(rows);
});

function validateScoreAccess(req, tournament, playerId, holeNum) {
  if (req.user.role === 'admin') return null;

  if (tournament.status !== 'active') {
    return { status: 403, error: 'Tournament is completed and closed for scoring' };
  }
  if (tournament.scores_locked) {
    return { status: 403, error: 'Tournament scoring is locked by Admin' };
  }

  const enrolled = db.prepare(`
    SELECT tp.scorecard_locked, p.is_locked, p.name
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ? AND tp.player_id = ?
  `).get(tournament.id, playerId);

  if (!enrolled) {
    return { status: 403, error: 'Player is not enrolled in this tournament' };
  }
  if (enrolled.is_locked || enrolled.scorecard_locked) {
    return { status: 403, error: `${enrolled.name}'s scorecard is locked by Admin` };
  }

  if (req.user.role === 'scorer') {
    const courseHole9 = ((holeNum - 1) % 9) + 1;
    if (!req.scorer.assignedHoles.includes(courseHole9)) {
      return {
        status: 403,
        error: `Hole ${holeNum} (Course Hole ${courseHole9}) is outside your assigned holes (${req.scorer.assignedHoles.join(', ')})`
      };
    }
  }
  return null;
}

function getActorInfo(req) {
  if (req.user.role === 'admin') return { type: 'admin', name: 'Admin' };
  if (req.user.role === 'scorer') return { type: 'scorer', name: req.scorer.name };
  return { type: 'marker', name: 'Marker' };
}

app.post('/api/tournaments/:id/scores', requireScoreAuth, (req, res) => {
  const { player_id, hole, strokes } = req.body || {};
  const tournament = db.prepare('SELECT id, holes, status, scores_locked FROM tournaments WHERE id = ?').get(req.params.id);
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

  const holeNum = Number(hole);
  if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > tournament.holes) {
    return res.status(400).json({ error: `Hole must be between 1 and ${tournament.holes}` });
  }

  const accessErr = validateScoreAccess(req, tournament, player_id, holeNum);
  if (accessErr) return res.status(accessErr.status).json({ error: accessErr.error });

  const actor = getActorInfo(req);
  const auditIns = db.prepare(
    'INSERT INTO score_audit (tournament_id, player_id, hole, strokes, actor_type, actor_name) VALUES (?, ?, ?, ?, ?, ?)'
  );

  if (strokes === null || strokes === '' || Number(strokes) === 0) {
    db.prepare('DELETE FROM scores WHERE tournament_id = ? AND player_id = ? AND hole = ?')
      .run(req.params.id, player_id, holeNum);
    auditIns.run(req.params.id, player_id, holeNum, null, actor.type, actor.name);
  } else {
    const strokeNum = Number(strokes);
    if (!Number.isInteger(strokeNum) || strokeNum < 1 || strokeNum > 20) {
      return res.status(400).json({ error: 'Strokes must be between 1 and 20' });
    }
    const parRow = db.prepare('SELECT par FROM pars WHERE tournament_id = ? AND hole = ?').get(req.params.id, holeNum);
    const par = parRow ? parRow.par : DEFAULT_PARS_18[(holeNum - 1) % 18];
    db.prepare(`
      INSERT INTO scores (tournament_id, player_id, hole, strokes, par)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(tournament_id, player_id, hole)
      DO UPDATE SET strokes = excluded.strokes, par = excluded.par
    `).run(req.params.id, player_id, holeNum, strokeNum, par);
    auditIns.run(req.params.id, player_id, holeNum, strokeNum, actor.type, actor.name);
  }

  const leaderboard = computeLeaderboard(req.params.id);
  io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
  res.json({ ok: true, leaderboard });
});

app.post('/api/tournaments/:id/scores/batch', requireScoreAuth, (req, res) => {
  const { scores } = req.body || {};
  const tid = req.params.id;
  const tournament = db.prepare('SELECT id, holes, status, scores_locked FROM tournaments WHERE id = ?').get(tid);
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
  if (!Array.isArray(scores)) return res.status(400).json({ error: 'scores array is required' });

  for (const entry of scores) {
    const holeNum = Number(entry.hole);
    if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > tournament.holes) {
      return res.status(400).json({ error: `Invalid hole ${entry.hole}` });
    }
    const accessErr = validateScoreAccess(req, tournament, entry.player_id, holeNum);
    if (accessErr) return res.status(accessErr.status).json({ error: accessErr.error });
  }

  const upsert = db.prepare(`
    INSERT INTO scores (tournament_id, player_id, hole, strokes, par)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(tournament_id, player_id, hole)
    DO UPDATE SET strokes = excluded.strokes, par = excluded.par
  `);
  const delScore = db.prepare('DELETE FROM scores WHERE tournament_id = ? AND player_id = ? AND hole = ?');
  const getPar = db.prepare('SELECT par FROM pars WHERE tournament_id = ? AND hole = ?');
  const auditIns = db.prepare(
    'INSERT INTO score_audit (tournament_id, player_id, hole, strokes, actor_type, actor_name) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const actor = getActorInfo(req);

  const batchUpsert = db.transaction((entries) => {
    for (const entry of entries) {
      const holeNum = Number(entry.hole);
      if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > tournament.holes) continue;

      if (entry.strokes === null || entry.strokes === '' || Number(entry.strokes) === 0) {
        delScore.run(tid, entry.player_id, holeNum);
        auditIns.run(tid, entry.player_id, holeNum, null, actor.type, actor.name);
        continue;
      }
      const strokeNum = Number(entry.strokes);
      if (!Number.isInteger(strokeNum) || strokeNum < 1 || strokeNum > 20) continue;

      const parRow = getPar.get(tid, holeNum);
      const par = parRow ? parRow.par : DEFAULT_PARS_18[(holeNum - 1) % 18];
      upsert.run(tid, entry.player_id, holeNum, strokeNum, par);
      auditIns.run(tid, entry.player_id, holeNum, strokeNum, actor.type, actor.name);
    }
  });

  batchUpsert(scores);
  const leaderboard = computeLeaderboard(tid);
  io.emit('score_update', { tournamentId: Number(tid), leaderboard });
  res.json({ ok: true, leaderboard });
});

// ── Leaderboard route ─────────────────────────────────────────────────────────
app.get('/api/tournaments/:id/leaderboard', (req, res) => {
  const leaderboard = computeLeaderboard(req.params.id);
  res.json(leaderboard);
});

// ── Serve built client in production if present ───────────────────────────────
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

// ── Start ─────────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`LongeGolf server running on http://localhost:${PORT}`);
});
