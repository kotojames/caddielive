# Implementation Plan — LongeGolf Club Live-Score Enhancements

## DB Schema Assumptions
- The `tournaments` table already has columns: id, name, date, holes, format, status, par_total, created_at.
- The `players` table has: id, name, handicap.
- The `scores` table has: id, tournament_id, player_id, hole, strokes, par with UNIQUE(tournament_id, player_id, hole).
- The `pars` table has: id, tournament_id, hole, par with UNIQUE(tournament_id, hole).
- The `tournament_players` table has: id, tournament_id, player_id with UNIQUE(tournament_id, player_id).
- **No schema migrations required** — all new features use the existing schema. The `player_count` on tournament list items is computed with a `COUNT + LEFT JOIN` in the query, not a new column.

---

## FEAT-001 — Backend new routes (server/server.js)

- [ ] 1. Add `PATCH /api/tournaments/:id` after the existing `PATCH /api/tournaments/:id/status` route.
      Accepts `{ name, date }` in req.body. Runs `UPDATE tournaments SET name=?, date=? WHERE id=?`, re-reads the row, calls `io.emit('tournament_update', { tournament })`, returns the updated row. Protected by `requireAuth`.
      Files: `server/server.js` (modify)
      Verify: `cd server && node server.js` — server starts with no thrown errors; stop it.

- [ ] 2. Add `DELETE /api/tournaments/:id` after the PATCH route above.
      Uses `db.transaction()` to run four deletes in order: scores, pars, tournament_players, then tournaments. Emits `'tournament_deleted'` with `{ tournamentId }`. Returns `{ ok: true }`. Protected by `requireAuth`.
      Files: `server/server.js` (modify)
      Verify: `cd server && node server.js` — server starts cleanly.

- [ ] 3. Add `PATCH /api/players/:id` after the existing `POST /api/players` route.
      Accepts `{ name, handicap }`. Runs `UPDATE players SET name=?, handicap=? WHERE id=?`. Returns the updated player row. Protected by `requireAuth`.
      Files: `server/server.js` (modify)
      Verify: server starts cleanly.

- [ ] 4. Add `DELETE /api/players/:id` after PATCH /api/players/:id.
      Uses `db.transaction()`: delete from `tournament_players WHERE player_id=?`, then `DELETE FROM players WHERE id=?`. Returns `{ ok: true }`. Protected by `requireAuth`.
      Files: `server/server.js` (modify)
      Verify: server starts cleanly.

- [ ] 5. Add `POST /api/tournaments/:id/scores/batch` after the existing single-score POST route.
      Accepts `{ scores: [{ player_id, hole, strokes }] }`. For each entry, looks up par from the pars table (default 4), then runs the same `INSERT ... ON CONFLICT DO UPDATE` upsert used by the single-score route. After all upserts, calls `computeLeaderboard` and emits `'score_update'`. Returns `{ ok: true, leaderboard }`. Protected by `requireAuth`.
      Files: `server/server.js` (modify)
      Verify: server starts cleanly.

- [ ] 6. Modify `GET /api/tournaments` to include player count.
      Change the SQL to: `SELECT t.*, COUNT(tp.player_id) as player_count FROM tournaments t LEFT JOIN tournament_players tp ON tp.tournament_id = t.id GROUP BY t.id ORDER BY t.created_at DESC`. This adds `player_count` without breaking any existing consumers.
      Files: `server/server.js` (modify)
      Verify: `cd server && node server.js` — starts cleanly.

---

## FEAT-002 — Shared components and api.js helpers (client)

- [ ] 7. Create `client/src/components/Spinner.jsx` (new file).
      A centered animated green ring: `<div className="flex justify-center items-center py-12"><div className="w-10 h-10 border-4 border-green-900 border-t-transparent rounded-full animate-spin" /></div>`. Export default.
      Files: `client/src/components/Spinner.jsx` (create)
      Verify: `cd client && npm run build` — exits 0.

- [ ] 8. Create `client/src/components/ErrorBanner.jsx` (new file).
      Accepts `message` prop. If falsy returns null. Otherwise renders a red pill banner. Export default.
      Files: `client/src/components/ErrorBanner.jsx` (create)
      Verify: `cd client && npm run build` — exits 0.

- [ ] 9. Create `client/src/components/MobileNav.jsx` (new file).
      Fixed bottom bar (`fixed bottom-0 left-0 right-0 md:hidden z-50 bg-green-900 text-white flex`). Three links using `react-router-dom Link`: 🏠 Home (/), 🏆 Leaderboard (/), ⚙️ Admin (/admin/dashboard). Each link: `flex flex-col items-center py-2 px-4 text-xs text-gold-300 hover:text-gold-500 flex-1`. Export default.
      Files: `client/src/components/MobileNav.jsx` (create)
      Verify: `cd client && npm run build` — exits 0.

- [ ] 10. Modify `client/src/App.jsx` — import and render MobileNav.
       Add `import MobileNav from './components/MobileNav'`. Render `<MobileNav />` inside `<BrowserRouter>` after `</main>`. Add `pb-16 md:pb-0` to the `<main>` className to prevent content hiding behind the fixed bar.
       Files: `client/src/App.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 11. Modify `client/src/components/Header.jsx` — hamburger menu.
       Add `useState` for `menuOpen`. Add a hamburger button (`☰`, visible only on mobile: `md:hidden`) that toggles `menuOpen`. Existing nav links get `hidden md:flex gap-4` so they hide on mobile. When `menuOpen` is true, render a dropdown overlay below the header with the same links. Close the menu on link click by adding `onClick={() => setMenuOpen(false)}` to each dropdown link. The brand text already uses `text-gold-500`; confirm it is correct.
       Files: `client/src/components/Header.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 12. Modify `client/index.html` — golf emoji favicon.
       Replace the existing `<link rel="icon" ...>` line with:
       `<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>⛳</text></svg>" />`.
       Files: `client/index.html` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 13. Add named API helpers to `client/src/api.js`.
       Append after `export default api;`:
       ```js
       export const patchTournament = (id, data) => api.patch(`/tournaments/${id}`, data);
       export const deleteTournament = (id) => api.delete(`/tournaments/${id}`);
       export const patchPlayer = (id, data) => api.patch(`/players/${id}`, data);
       export const deletePlayer = (id) => api.delete(`/players/${id}`);
       export const batchScores = (tournamentId, scores) =>
         api.post(`/tournaments/${tournamentId}/scores/batch`, { scores });
       ```
       Files: `client/src/api.js` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 14. Add print CSS to `client/src/index.css`.
       Append at the bottom:
       ```css
       @media print {
         header, nav, .no-print { display: none !important; }
         body { background: white; }
       }
       ```
       Files: `client/src/index.css` (modify)
       Verify: `cd client && npm run build` — exits 0.

---

## FEAT-003 — Page rewrites (client/src/pages/)

All pages import `Spinner` from `'../components/Spinner'` and `ErrorBanner` from `'../components/ErrorBanner'`.

- [ ] 15. Rewrite `client/src/pages/Home.jsx`.
       (a) Loading → `<Spinner />`. Add `error` state; on catch set it and show `<ErrorBanner message="Could not load tournaments." />`.
       (b) Hero banner above card lists: `<div className="bg-green-900 text-gold-500 rounded-2xl px-8 py-6 mb-8 text-center">` with `<h1 className="text-3xl font-bold">LongeGolf Club</h1>` and `<p className="text-gold-300 mt-1">Live Tournament Scores</p>`.
       (c) Tournament cards: add `shadow`, `rounded-xl`, `hover:shadow-lg`, `hover:-translate-y-0.5`, `transition-all`. Add format badge pill (stroke=`bg-blue-100 text-blue-700`, stableford=`bg-purple-100 text-purple-700`, `px-2 py-0.5 rounded-full text-xs font-medium`). Add player count (`{t.player_count} player{t.player_count !== 1 ? 's' : ''}`). Add status badge pill (active=`bg-green-100 text-green-700`, completed=`bg-gray-100 text-gray-500`).
       Files: `client/src/pages/Home.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 16. Rewrite `client/src/pages/Leaderboard.jsx`.
       (a) Loading → `<Spinner />`. Add `error` state.
       (b) Table columns: **Pos | Player | Thru | Today | Total Strokes** (+ **Points** column if stableford). "Today" = `toParDisplay` (E / −N / +N).
       (c) ScoreCell colors: under par → `text-red-600 font-bold`; even → `text-gray-900`; over par → `text-gray-500`.
       (d) Top-3 medals: Pos cell shows 🥇/🥈/🥉 for positions 1/2/3, bare number otherwise.
       (e) Position change: add `prevPositions` useRef (map of playerId→position). On each socket `score_update`, compare new position to stored; render `▲` (`text-green-600 text-xs`) or `▼` (`text-red-500 text-xs`) inline in Pos cell; then update the ref.
       (f) Last updated: `<p className="text-xs text-gray-400 mt-2 text-right">Last updated: {lastUpdate}</p>` below table (only when `lastUpdate` is set).
       (g) Empty state: single `<tr><td colSpan={...} className="text-center py-8 text-gray-400">No scores recorded yet — check back soon.</td></tr>`.
       (h) Table wrapper: `<div className="overflow-x-auto">`.
       Files: `client/src/pages/Leaderboard.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 17. Rewrite `client/src/pages/Scorecard.jsx`.
       (a) Loading → `<Spinner />`. Add `error` state.
       (b) Header: player name (`text-2xl font-bold text-green-900`), tournament name (`text-sm text-gray-500`), handicap if > 0 (`text-xs text-gray-400 ml-1 "(HCP X)"`).
       (c) Cell className (applied to `<td>`):
           - eagle or better (strokes ≤ par − 2): `bg-red-700 text-white rounded`
           - birdie (strokes = par − 1): `bg-red-100 text-red-700 font-bold rounded`
           - par: `bg-white`
           - bogey (strokes = par + 1): `bg-yellow-100 text-yellow-700 rounded`
           - double bogey+ (strokes ≥ par + 2): `bg-orange-100 text-orange-700 rounded`
       (d) Score-vs-par label: tiny `<div className="text-xs mt-0.5">` inside each score cell showing E / +N / −N.
       (e) Keep existing HoleGroup with Front 9 / Back 9 subtotals. Ensure groupStrokes and groupPar sums are correct.
       (f) Print button: `<button onClick={() => window.print()} className="no-print bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800 mt-4">Print Scorecard</button>`.
       (g) Wrap the table in `<div className="overflow-x-auto">`.
       Files: `client/src/pages/Scorecard.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 18. Rewrite `client/src/pages/AdminDashboard.jsx`.
       (a) Loading → `<Spinner />`. Add `error` state.
       (b) **Tournament edit**: add `editingTournament` state (null or `{ id, name, date }`). Each tournament row gets an **Edit** button that sets `editingTournament` to that row. When editing that row, show two inputs (name, date) and Save/Cancel. On Save call `patchTournament(id, { name, date })` imported from `'../api'`, update local state, clear `editingTournament`.
       (c) **Tournament delete**: each row gets a **Delete** button. On click `confirm('Delete tournament and all its data?')`; if confirmed call `deleteTournament(id)` from `'../api'`, filter it from local state.
       (d) **Player edit**: add `editingPlayer` state. Same pattern — Edit button shows inline name + handicap inputs; Save calls `patchPlayer(id, { name, handicap })` from `'../api'`, updates state.
       (e) **Player delete**: Delete button with `confirm('Delete player?')`; calls `deletePlayer(id)` from `'../api'`, filters from state.
       (f) Handicap always shown next to player name in the list (already in source; ensure it renders for HCP=0 too by removing the `> 0` guard, or keep it and show 'HCP 0' — keep existing `> 0` guard per existing behavior).
       (g) Wrap player grid and tournament list in `overflow-x-auto` divs.
       Files: `client/src/pages/AdminDashboard.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 19. Rewrite `client/src/pages/AdminTournament.jsx`.
       (a) Loading → `<Spinner />`. Add `error` state.
       (b) **Player search filter**: add `playerSearch` state (string). Above the existing `<select>`, add `<input placeholder="Search players..." value={playerSearch} onChange={e => setPlayerSearch(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-2 ..." />`. Filter `available` to `available.filter(p => p.name.toLowerCase().includes(playerSearch.toLowerCase()))`.
       (c) **Unified grid**: replace the per-player score cards with one `<div className="bg-white rounded-xl shadow p-4 overflow-x-auto">`. Inside: a single `<table className="min-w-max w-full">`.
           - Header row 1 (bg-green-900 text-white): `Player | H1 | H2 | ... | HN | Total`.
           - Header row 2 (bg-green-50): `Par | p1 | p2 | ... | pN | total_par`.
           - One `<tbody>` row per enrolled player: player name cell, then one `<td>` per hole containing `<input type="number" min="1" max="10" className="w-10 min-h-[44px] border rounded text-center text-sm ..." />`, then a Total cell.
       (d) **Local pending state**: `const [pending, setPending] = useState({})` keyed by `"playerId-hole"`. Input onChange: `setPending(p => ({ ...p, [`${player.id}-${h}`]: Number(e.target.value) }))`. Input value: `pending[key] ?? scores[player.id]?.[h] ?? ''`.
       (e) **Cell bg color**: compute effective score = `pending[key] ?? scores[player.id]?.[h]`. If no score, `bg-white`. Else compare to `parMap[h]`: birdie or better → `bg-red-100`, par → `bg-white`, bogey → `bg-yellow-100`, double bogey+ → `bg-orange-100`.
       (f) **Running total** per row: sum over all holes of `(pending[`${player.id}-${h}`] ?? scores[player.id]?.[h] ?? 0)`.
       (g) **Save All button**: `<button disabled={Object.keys(pending).length === 0 || saving} onClick={handleSaveAll} className="bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800 disabled:opacity-40">`. `handleSaveAll` builds array `[{ player_id, hole, strokes }]` from pending entries, calls `batchScores(id, array)` from `'../api'`, on success merges pending into scores state, clears pending.
       (h) `saving` boolean state; set true before the batch call, false in finally. Show "Saving..." in button text while saving.
       (i) Remove the old per-player `saveScore` function (replaced by batch). Keep add/remove player functions.
       Files: `client/src/pages/AdminTournament.jsx` (modify)
       Verify: `cd client && npm run build` — exits 0.

- [ ] 20. Final build check.
       Confirm everything builds clean together.
       Files: none
       Verify: `cd client && npm run build` — exits 0 with no warnings about missing imports.
