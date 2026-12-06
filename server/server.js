require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const Database = require('better-sqlite3');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] }
});

const PORT = process.env.PORT || 3001;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'longegolf2026';

app.use(cors());
app.use(express.json());

// ── Database setup ────────────────────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'golf.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS tournaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    holes INTEGER DEFAULT 18,
    format TEXT DEFAULT 'stroke',
    status TEXT DEFAULT 'active',
    par_total INTEGER,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    handicap REAL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS tournament_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    tee_time TEXT,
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
`);

// ── Auth middleware ────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (auth === 'Bearer ok') return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

// ── Leaderboard helper ────────────────────────────────────────────────────────
function computeLeaderboard(tournamentId) {
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tournamentId);
  if (!tournament) return [];

  const players = db.prepare(`
    SELECT p.id, p.name, p.handicap
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ?
  `).all(tournamentId);

  const scores = db.prepare('SELECT * FROM scores WHERE tournament_id = ?').all(tournamentId);
  const pars = db.prepare('SELECT * FROM pars WHERE tournament_id = ?').all(tournamentId);
  const parMap = {};
  pars.forEach(p => { parMap[p.hole] = p.par; });

  const isStableford = tournament.format === 'stableford';

  const rows = players.map(player => {
    const playerScores = scores.filter(s => s.player_id === player.id);
    const totalStrokes = playerScores.reduce((s, r) => s + r.strokes, 0);
    const totalPar = playerScores.reduce((s, r) => s + r.par, 0);
    const thru = playerScores.length;

    let points = 0;
    if (isStableford) {
      playerScores.forEach(s => {
        const diff = s.par - s.strokes;
        if (diff >= 2) points += 4;        // eagle or better
        else if (diff === 1) points += 3;  // birdie
        else if (diff === 0) points += 2;  // par
        else if (diff === -1) points += 1; // bogey
        // double bogey or worse: 0
      });
    }

    const toPar = totalStrokes - totalPar;
    const toParDisplay = toPar === 0 ? 'E' : (toPar > 0 ? `+${toPar}` : `${toPar}`);

    return {
      playerId: player.id,
      name: player.name,
      handicap: player.handicap,
      thru,
      totalStrokes,
      toPar,
      toParDisplay,
      points,
      scores: playerScores
    };
  });

  if (isStableford) {
    rows.sort((a, b) => b.points - a.points || b.thru - a.thru);
  } else {
    rows.sort((a, b) => {
      if (a.thru === 0 && b.thru === 0) return 0;
      if (a.thru === 0) return 1;
      if (b.thru === 0) return -1;
      return a.totalStrokes - b.totalStrokes || b.thru - a.thru;
    });
  }

  return rows.map((r, i) => ({ ...r, position: i + 1 }));
}

// ── Auth routes ───────────────────────────────────────────────────────────────
app.post('/api/auth/login', (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    return res.json({ token: 'ok' });
  }
  return res.status(401).json({ error: 'Invalid password' });
});

// ── Tournament routes ─────────────────────────────────────────────────────────
app.get('/api/tournaments', (req, res) => {
  const rows = db.prepare('SELECT t.*, COUNT(tp.player_id) as player_count FROM tournaments t LEFT JOIN tournament_players tp ON tp.tournament_id = t.id GROUP BY t.id ORDER BY t.created_at DESC').all();
  res.json(rows);
});

app.post('/api/tournaments', requireAuth, (req, res) => {
  const { name, date, holes = 18, format = 'stroke', pars: parsArr } = req.body;
  const parTotal = parsArr ? parsArr.reduce((a, b) => a + b, 0) : null;
  const stmt = db.prepare(
    'INSERT INTO tournaments (name, date, holes, format, par_total) VALUES (?, ?, ?, ?, ?)'
  );
  const result = stmt.run(name, date, holes, format, parTotal);
  const id = result.lastInsertRowid;

  if (parsArr && parsArr.length) {
    const insP = db.prepare('INSERT OR REPLACE INTO pars (tournament_id, hole, par) VALUES (?, ?, ?)');
    parsArr.forEach((par, idx) => insP.run(id, idx + 1, par));
  }

  const created = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(id);
  res.status(201).json(created);
});

app.get('/api/tournaments/:id', (req, res) => {
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!tournament) return res.status(404).json({ error: 'Not found' });
  const players = db.prepare(`
    SELECT p.*, tp.tee_time
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ?
  `).all(req.params.id);
  const pars = db.prepare('SELECT * FROM pars WHERE tournament_id = ? ORDER BY hole').all(req.params.id);
  const leaderboard = computeLeaderboard(req.params.id);
  res.json({ ...tournament, players, pars, leaderboard });
});

app.patch('/api/tournaments/:id/status', requireAuth, (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE tournaments SET status = ? WHERE id = ?').run(status, req.params.id);
  const updated = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  io.emit('tournament_update', { tournament: updated });
  res.json(updated);
});

app.patch('/api/tournaments/:id', requireAuth, (req, res) => {
  const { name, date } = req.body;
  db.prepare('UPDATE tournaments SET name = ?, date = ? WHERE id = ?').run(name, date, req.params.id);
  const updated = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  io.emit('tournament_update', { tournament: updated });
  res.json(updated);
});

app.delete('/api/tournaments/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const deleteTournament = db.transaction((tid) => {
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
  const { name, handicap = 0 } = req.body;
  const result = db.prepare('INSERT INTO players (name, handicap) VALUES (?, ?)').run(name, handicap);
  const created = db.prepare('SELECT * FROM players WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(created);
});

app.patch('/api/players/:id', requireAuth, (req, res) => {
  const { name, handicap } = req.body;
  db.prepare('UPDATE players SET name = ?, handicap = ? WHERE id = ?').run(name, handicap, req.params.id);
  const updated = db.prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.delete('/api/players/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const deletePlayer = db.transaction((pid) => {
    db.prepare('DELETE FROM tournament_players WHERE player_id = ?').run(pid);
    db.prepare('DELETE FROM players WHERE id = ?').run(pid);
  });
  deletePlayer(id);
  res.json({ ok: true });
});

app.post('/api/tournaments/:id/players', requireAuth, (req, res) => {
  const { player_id, tee_time } = req.body;
  try {
    db.prepare(
      'INSERT OR IGNORE INTO tournament_players (tournament_id, player_id, tee_time) VALUES (?, ?, ?)'
    ).run(req.params.id, player_id, tee_time || null);
    res.status(201).json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.delete('/api/tournaments/:id/players/:player_id', requireAuth, (req, res) => {
  db.prepare(
    'DELETE FROM tournament_players WHERE tournament_id = ? AND player_id = ?'
  ).run(req.params.id, req.params.player_id);
  res.json({ ok: true });
});

// ── Score routes ──────────────────────────────────────────────────────────────
app.get('/api/tournaments/:id/scores', (req, res) => {
  const rows = db.prepare('SELECT * FROM scores WHERE tournament_id = ?').all(req.params.id);
  res.json(rows);
});

app.post('/api/tournaments/:id/scores', requireAuth, (req, res) => {
  const { player_id, hole, strokes } = req.body;
  const pars = db.prepare('SELECT par FROM pars WHERE tournament_id = ? AND hole = ?').get(req.params.id, hole);
  const par = pars ? pars.par : 4;
  db.prepare(
    'INSERT INTO scores (tournament_id, player_id, hole, strokes, par) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tournament_id, player_id, hole) DO UPDATE SET strokes = excluded.strokes, par = excluded.par'
  ).run(req.params.id, player_id, hole, strokes, par);
  const leaderboard = computeLeaderboard(req.params.id);
  io.emit('score_update', { tournamentId: Number(req.params.id), leaderboard });
  res.json({ ok: true, leaderboard });
});

app.post('/api/tournaments/:id/scores/batch', requireAuth, (req, res) => {
  const { scores } = req.body;
  const tid = req.params.id;
  const upsert = db.prepare(
    'INSERT INTO scores (tournament_id, player_id, hole, strokes, par) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tournament_id, player_id, hole) DO UPDATE SET strokes = excluded.strokes, par = excluded.par'
  );
  const getPar = db.prepare('SELECT par FROM pars WHERE tournament_id = ? AND hole = ?');
  const batchUpsert = db.transaction((entries) => {
    for (const entry of entries) {
      const parRow = getPar.get(tid, entry.hole);
      const par = parRow ? parRow.par : 4;
      upsert.run(tid, entry.player_id, entry.hole, entry.strokes, par);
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

// ── Socket.io ─────────────────────────────────────────────────────────────────
io.on('connection', socket => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

// ── Start ─────────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`LongeGolf server running on http://localhost:${PORT}`);
});
