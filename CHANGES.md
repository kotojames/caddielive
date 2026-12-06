# LongeGolf Club — Changes Summary

All changes are part of the live-score feature enhancement task (`task-golf-enhancements`).

---

## Backend (`server/server.js`)

- **PATCH `/api/tournaments/:id`** — update tournament name and date; emits `tournament_update` via Socket.IO.
- **DELETE `/api/tournaments/:id`** — cascade-deletes scores, pars, player associations, and the tournament row in a single transaction; emits `tournament_deleted`.
- **PATCH `/api/players/:id`** — update player name and handicap.
- **DELETE `/api/players/:id`** — removes the player from all tournament rosters then deletes the player row.
- **POST `/api/tournaments/:id/scores/batch`** — accepts an array of `{ player_id, hole, strokes }` entries, upserts them in a transaction, recomputes the leaderboard, and emits `score_update`.
- **GET `/api/tournaments`** — now includes `player_count` via `LEFT JOIN tournament_players … COUNT(player_id)`.

All new mutating routes are protected by the existing `requireAuth` middleware.

---

## Client shared components

| File | What changed |
|---|---|
| `src/components/Spinner.jsx` | New — centered animated green ring shown during data fetches. |
| `src/components/ErrorBanner.jsx` | New — red pill banner that renders only when an error message is present. |
| `src/components/MobileNav.jsx` | New — fixed bottom navigation bar (Home / Leaderboard / Admin), hidden on `md` and larger screens. |
| `src/components/Header.jsx` | Hamburger button added for mobile; nav links collapse to a dropdown overlay on small screens. |
| `src/App.jsx` | Imports and renders `MobileNav`; adds `pb-16 md:pb-0` to `<main>` to prevent content hiding behind the fixed bar. |
| `index.html` | Favicon replaced with inline golf-emoji SVG (`⛳`). |
| `src/index.css` | Print CSS appended: hides `header`, `nav`, and `.no-print` elements; forces white background. |

---

## Client API helpers (`src/api.js`)

Five named exports added after `export default api;`:

- `patchTournament(id, data)` — PATCH `/tournaments/:id`
- `deleteTournament(id)` — DELETE `/tournaments/:id`
- `patchPlayer(id, data)` — PATCH `/players/:id`
- `deletePlayer(id)` — DELETE `/players/:id`
- `batchScores(tournamentId, scores)` — POST `/tournaments/:id/scores/batch`

---

## Client pages

### `Home.jsx`
- Shows `<Spinner />` while loading; `<ErrorBanner />` on fetch failure.
- Hero banner with club name and tagline above tournament list.
- Tournament cards gain shadow, rounded corners, hover lift animation.
- Format badge pill (stroke = blue, stableford = purple).
- Player count label on each card.
- Status badge pill (active = green, completed = gray).

### `Leaderboard.jsx`
- Shows `<Spinner />` while loading.
- Table columns: Pos | Player | Thru | Today (to-par) | Total Strokes, plus Points if stableford format.
- Medal icons (🥇🥈🥉) for top-3 positions.
- Position-change arrows (▲ green / ▼ red) updated on each Socket.IO `score_update`.
- "Last updated" timestamp below the table.
- Empty-state row when no scores are recorded yet.
- Table wrapped in `overflow-x-auto` for small screens.

### `Scorecard.jsx`
- Shows `<Spinner />` while loading.
- Color-coded score cells: eagle/better = dark red bg, birdie = light red, par = white, bogey = yellow, double bogey+ = orange.
- Score-vs-par label (E / +N / −N) inside each cell.
- Front 9 / Back 9 subtotals preserved.
- Print button (`.no-print` excluded from print CSS).
- Table wrapped in `overflow-x-auto`.

### `AdminDashboard.jsx`
- Shows `<Spinner />` while loading.
- Inline edit for tournaments (name, date inputs; Save/Cancel).
- Delete button for tournaments with confirmation dialog (cascade-deletes all data).
- Inline edit for players (name, handicap inputs; Save/Cancel).
- Delete button for players with confirmation dialog.

### `AdminTournament.jsx`
- Shows `<Spinner />` while loading.
- Player search filter input above the roster selector.
- Unified player × hole grid replacing per-player score cards: one table row per enrolled player, one input per hole.
- Color-coded input cells matching scorecard colors (birdie/par/bogey/double bogey).
- Running total column per player reflecting both saved and pending edits.
- `pending` state layer: edits are staged locally until **Save All** is clicked.
- **Save All** button calls the batch scores endpoint; button disabled while saving.

---

## Build status

- `cd client && npm run build` — exits 0, 135 modules, no warnings.
- `cd server && node --check server.js` — exits 0, no syntax errors.
