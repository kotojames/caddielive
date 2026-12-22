# Verification — fix disappearing data (Turso HTTP client), yards removal, admin UX

Date: run on the local working tree of `master`, Windows/PowerShell, port 3001.

## Code changes verified before runtime

- `server/server.js`: `node --check server/server.js` exited clean after switching the DB construction to
  `createHttpClient` from `@libsql/client/http` when `TURSO_DATABASE_URL` is set, and to the renamed
  `createFileClient` (`@libsql/client`) with `file:golf.db` otherwise. No route, helper, or schema code changed.
- `client`: `npm run build` in `client/` exited 0 (Vite 5, 140 modules, dist emitted).

## Runtime persistence proof (server started with real `server/.env`, Turso HTTP mode)

Startup: killed any listener on 3001, then `node server.js` from `server/`. Startup took roughly 30-40 s
(remote schema batch + migrations over HTTP); it then printed `Database ready` and
`LongeGolf server running on http://localhost:3001`. No errors in stderr logs.

Commands run (all via `Invoke-RestMethod` with `-TimeoutSec`, credentials read from `server/.env` into
variables and never printed):

1. `POST /api/auth/login` (admin username/password from `.env`) → completed in ~1 s, response `role=admin`
   with a token. No hang.
2. `POST /api/tournaments` with `{ name: 'ZZ plan-smoke-test', date: <today>, rounds: 1, holesPerRound: 9,
   pars: [4,3,4,4,5,3,6,4,3] }` and the bearer token → HTTP 201 semantics, completed in ~3 s, returned
   `id=13, holes=9, holes_per_round=9`. This is the request that used to hang on the WebSocket client.
3. `GET /api/tournaments` → lists `ZZ plan-smoke-test` (id 13) alongside the pre-existing tournaments.
4. `GET /api/tournaments/13` → returns the created tournament (`id=13`, name `ZZ plan-smoke-test`).
5. `GET /api/players` → first row picked: id 12, name ABUDALLAH KAKOOZA.
6. `POST /api/tournaments/13/scores` with `{ player_id: 12, hole: 2, strokes: 5 }` → `{ ok: true }` in ~2 s.
7. `GET /api/tournaments/13/scores` → the posted row reads back with `strokes=5` for player 12, hole 2.
   (An earlier exploratory POST with a bogus player id also wrote and read back cleanly; those rows were
   removed with the tournament in step 9 because tournament deletion clears all its scores.)
8. Server restart persistence check: stopped the node process, started `node server.js` again, waited for
   port 3001 to listen, then `GET /api/tournaments` again listed `ZZ plan-smoke-test` (id 13) and
   `GET /api/tournaments/13/scores` still returned the score row for player 12, hole 2, strokes 5
   (2 total score rows for tournament 13 at that point). Data survives a full server restart, i.e. writes
   are actually reaching Turso and are not held in a hung transaction.
9. Cleanup: `DELETE /api/tournaments/13` with the admin token → `GET /api/tournaments` no longer lists
   `ZZ plan-smoke-test`. Nothing else was created or deleted in the live database.
10. Test server processes were stopped afterwards; throwaway `srv-*.log` files were deleted.

## UI changes covered by the successful build

- `client/src/pages/Leaderboard.jsx`: the YARDS `<tr>` block in `renderNineBlock` (inline player scorecard)
  was deleted; HOLE header, PAR row, and the stacked ROUND rows remain.
- `client/src/pages/NewTournament.jsx`: the "Yds" grid row in `NineHoleParBlock` was deleted; Hole, S.I.,
  and Par rows remain.
- `client/src/pages/AdminDashboard.jsx`: add-player gender toggles now read plain `Male` / `Female`
  (yardage text removed); player cards show an always-visible `HCP {handicap}` badge with a ✏️ button
  that swaps in a 60px number input plus ✓ save / × cancel, saving through the existing
  `handleQuickHcpSave` → `patchPlayer(id, { name, handicap, gender, country })`.
- Back buttons verified present and correctly linked (no edit needed): AdminDashboard header
  `← Back` → `/`; AdminTournament header `← Dashboard` → `/admin/dashboard`; NewTournament header
  `← Dashboard` → `/admin/dashboard`.

## Acceptance-criterion mapping

- "Tournaments/players/scores disappear": proven fixed by steps 2-8 — tournament create completes in
  seconds, is retrievable by list and by id, a score write completes and reads back, and both survive a
  server restart against the deployed Turso database.
- "Yards still on the livescore scorecard": every rendered yardage removed from Leaderboard,
  NewTournament, and AdminDashboard (data fields in `utils/golf.js` left intact).
- "Back buttons missing in admin dashboard": verified all three admin pages link back correctly.
- "Section for changing/updating handicap": quick-edit pencil UI added to the player cards and built
  successfully; it reuses the existing PATCH player endpoint exercised by the full player edit form.
