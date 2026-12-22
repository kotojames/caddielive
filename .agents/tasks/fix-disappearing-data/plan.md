# Implementation Plan — fix disappearing data (Turso HTTP client), remove yards, admin UX polish

Repo root: `c:\Users\HACK\Desktop\LONGE-LIVE` (branch `master`, tracking `origin/master`).
Build/test commands discovered from manifests:
- Server: plain Node (`node server.js` from `server/`), no test framework, no build step. `server/package.json` deps include `@libsql/client` 0.18.0 (installed; `./http` export resolves to `lib-cjs/http.js`, which exists — verified in `server/node_modules/@libsql/client/package.json`).
- Client: Vite; build = `npm run build` inside `client/` (script `vite build`). No test framework.
- Root `package.json`: `npm run build` = `cd client && npm run build`; `npm run server` = `cd server && node server.js`.
- Shell is PowerShell on Windows — use `;` between commands, never `&&`.
- `.gitignore` already excludes `server/.env`, `server/golf.db`, `node_modules`, `dist/`. Do not stage secrets.

Ground truth from code reading (do not re-derive):
- `server/server.js` lines 1-13: requires `createHttpClient` from `@libsql/client/http` AND `createClient` from `@libsql/client`; the `db` const (~line 31) is built solely with the WebSocket-mode `createClient` for both remote and `file:` URLs. All DB access goes through helpers `dbGet` / `dbAll` / `dbRun` plus one `db.batch(statements.map(sql => ({ sql })))` in `initDb()`. Both clients support `execute({sql,args})` and `batch`, so no other server change is needed.
- `server/.env` defines keys: PORT, ADMIN_USERNAME, ADMIN_PASSWORD, TURSO_DATABASE_URL, TURSO_AUTH_TOKEN (values are secrets — never print or commit them). With this file present, a local `node server.js` runs against the remote Turso DB in HTTP mode after item 1.
- `client/src/pages/Leaderboard.jsx`: inside `InlinePlayerCard` → `renderNineBlock`, a `{/* Yards */}` `<tr>` block spans roughly lines 108-119 (cells read `h.yards_men` / `h.yards_ladies`). HOLE, PAR, and stacked ROUND rows surround it and must be kept. The `ALL_HOLES` import stays — it supplies hole numbers/pars/SI used elsewhere in the file.
- Other yardage UI the user reported as "still there": `client/src/pages/NewTournament.jsx` (`NineHoleParBlock` renders a "Yds" grid row, lines ~20-23) and `client/src/pages/AdminDashboard.jsx` (add-player gender buttons labeled `Male (5,085 yds)` / `Female (4,223 yds)`, ~lines 778-790). `client/src/utils/golf.js` keeps `yards_men`/`yards_ladies` data fields — leave the data intact, only remove the displays.
- Back buttons already exist and are correct in the current working tree: AdminDashboard header `Link to="/"` labeled `← Back`; AdminTournament header `Link to="/admin/dashboard"` labeled `← Dashboard`; NewTournament header `Link to="/admin/dashboard"` labeled `← Dashboard`. Item 5 is therefore verify-only — only edit if a build/manual pass shows one missing or mislinked.
- AdminDashboard handicap quick-edit is HALF implemented (uncommitted working-tree changes): `const [hcpEdit, setHcpEdit] = useState(null)` and `async function handleQuickHcpSave(id, value)` exist (validated 0-54, calls `patchPlayer(id, { name, handicap, gender, country })` — `patchPlayer` is exported from `client/src/api.js` and the server `PATCH /api/players/:id` handler accepts exactly those fields). Missing piece: the player-card render still shows `{p.handicap > 0 && <span ...>HCP {p.handicap}</span>}` with no pencil/input/save/cancel UI.
- Working tree already contains uncommitted modifications (`client/src/index.css`, `client/src/pages/AdminDashboard.jsx`) and untracked `score.png`; the final commit intentionally sweeps these in via `git add -A`.

- [ ] 1. Switch Turso to the HTTP client in `server/server.js` (root cause of tournaments/players/scores disappearing).
      Keep the existing `const { createClient: createHttpClient } = require('@libsql/client/http');` import, rename the local-file import to `const { createClient: createFileClient } = require('@libsql/client');`, and replace the `const db = createClient(...)` block with:
      `const db = process.env.TURSO_DATABASE_URL`
      `  ? createHttpClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })`
      `  : createFileClient({ url: \`file:${path.join(__dirname, 'golf.db')}\` });`
      Change nothing else: `dbGet`/`dbAll`/`dbRun`, `db.batch` in `initDb()`, `safeExec`, schema/migrations, and all routes stay exactly as they are (both clients implement `execute` and `batch`). Rationale: `@libsql/client`'s Node entry speaks Hrana over WebSocket for remote URLs, which hangs on INSERT/UPDATE from this Windows network; the `./http` entry uses plain HTTPS request/response against Turso and is the supported fix. The `file:` fallback must stay on the Node/`sqlite3` client because the HTTP client cannot open local files.
      Files: `c:\Users\HACK\Desktop\LONGE-LIVE\server\server.js`
      Verify: `node --check c:\Users\HACK\Desktop\LONGE-LIVE\server\server.js` exits clean; then runtime write-hang verification happens in item 6 (do not claim this fixed from reading code alone).

- [ ] 2. Remove the YARDS row from the leaderboard inline scorecard.
      In `client/src/pages/Leaderboard.jsx`, inside `renderNineBlock` (in `InlinePlayerCard`), delete the entire `{/* Yards */}` `<tr>` block (~lines 108-119) including its per-hole `<td>`s and the yards-total `<td>`. Keep the HOLE header row, the PAR row, and the stacked ROUND rows untouched.
      Files: `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\Leaderboard.jsx`
      Verify: `Set-Location c:\Users\HACK\Desktop\LONGE-LIVE\client; npm run build` succeeds (item 6 covers the full build; here confirm no JSX syntax break by reaching that build cleanly).

- [ ] 3. Remove the remaining yardage displays the user flagged as temporary.
      (a) `client/src/pages/NewTournament.jsx`: delete the "Yds" grid row in `NineHoleParBlock` (the `grid grid-cols-10` div containing `<div className="text-left pl-1">Yds</div>` and the `{holesSlice.map(h => <div key={h.hole}>{h.yards_men}</div>)}` row). Keep the Hole, S.I., and Par rows.
      (b) `client/src/pages/AdminDashboard.jsx`: change the add-player gender toggle labels from `<span>Male (5,085 yds)</span>` / `<span>Female (4,223 yds)</span>` to `<span>Male</span>` / `<span>Female</span>`, leaving the toggle logic and styling untouched.
      Leave `client/src/utils/golf.js` data (`yards_men`/`yards_ladies`) in place — only the rendered yardage goes away.
      Files: `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\NewTournament.jsx`, `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\AdminDashboard.jsx`
      Verify: `Set-Location c:\Users\HACK\Desktop\LONGE-LIVE\client; npm run build` succeeds.

- [ ] 4. Admin back buttons — verify, fix only if broken.
      Code reading confirms all three already exist and link correctly: AdminDashboard `← Back` → `/`; AdminTournament `← Dashboard` → `/admin/dashboard`; NewTournament `← Dashboard` → `/admin/dashboard`. During implementation, re-read each header block before editing; add the missing `<Link>` only if one is absent after your edits (pattern to copy: the `Link to="/admin/dashboard"` with `className="text-sm hover:underline" style={{ color: '#2d9ea3' }}` used in AdminTournament's header card).
      Files (verify-only unless a link is missing): `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\AdminDashboard.jsx`, `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\AdminTournament.jsx`, `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\NewTournament.jsx`
      Verify: client build succeeds and, during item 6's served run, navigate `/`, `/admin/dashboard`, `/admin/tournament/new`, `/admin/tournament/:id` and confirm each page shows its back/dashboard link that returns to the previous screen.

- [ ] 5. Finish the AdminDashboard handicap quick-edit UI.
      The state (`hcpEdit`) and handler (`handleQuickHcpSave`) already exist uncommitted in `client/src/pages/AdminDashboard.jsx` — keep them, do not duplicate. In the non-editing branch of the player card (the `div` holding `{p.handicap > 0 && <span className="text-xs text-gray-400">HCP {p.handicap}</span>}`), replace that single badge line with a conditional inline editor:
      - When `hcpEdit?.id === p.id`: render a `<input type="number" min="0" max="54" step="0.1" value={hcpEdit.value} onChange={e => setHcpEdit(h => ({ ...h, value: e.target.value }))} />` styled like the existing edit-form inputs (`className="w-[60px] border border-gray-200 rounded-lg px-1.5 py-0.5 text-xs bg-white text-gray-900"`), plus a ✓ button `onClick={() => handleQuickHcpSave(p.id, hcpEdit.value)}` and a × button `onClick={() => setHcpEdit(null)}` (copy the small `text-xs px-1` button styling used by the adjacent Lock/Edit/Delete buttons).
      - Otherwise: render the `HCP {p.handicap}` badge for every player (drop the `p.handicap > 0 &&` guard so HCP 0 is still editable), immediately followed by a pencil button `✏️` with `onClick={() => setHcpEdit({ id: p.id, value: p.handicap ?? 0 })}`, styled like the admin-card pencil (`className="text-xs text-sky-700 hover:text-blue-700 px-0.5"`). Save must go through the existing `handleQuickHcpSave`, which already calls `patchPlayer(id, { name, handicap, gender, country })`.
      Files: `c:\Users\HACK\Desktop\LONGE-LIVE\client\src\pages\AdminDashboard.jsx`
      Verify: client build succeeds; during item 6's served run, log in as admin, click ✏️ on a player, change the value, save, and confirm the badge updates without a page reload.

- [ ] 6. Build the client, run the server locally, and prove writes no longer hang and data persists.
      (a) Build: `Set-Location c:\Users\HACK\Desktop\LONGE-LIVE\client; npm run build` — must exit 0 and emit `client/dist`. Fix any build errors before continuing.
      (b) Stop anything on the API port, then start the server with the real `.env` (Turso HTTP mode):
      `Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`
      `Set-Location c:\Users\HACK\Desktop\LONGE-LIVE\server; $p = Start-Process node -ArgumentList 'server.js' -PassThru -RedirectStandardOutput srv-out.log -RedirectStandardError srv-err.log; Start-Sleep -Seconds 4; Get-Content srv-out.log -Tail 5` — expect `Database ready` and `LongeGolf server running on http://localhost:3001` (check `srv-err.log` if not).
      (c) Login and create a tournament over HTTP with timeouts so a hang is detectable:
      `$login = Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/auth/login -ContentType 'application/json' -Body (@{ username = $env:ADMIN_USERNAME; password = $env:ADMIN_PASSWORD } | ConvertTo-Json) -TimeoutSec 15` — if the .env values are not visible as process env vars, read them from `server/.env` into variables without printing them; alternatively use the seeded fallback admin (`admin` / value of ADMIN_PASSWORD in `.env`). Expect a `token` in the response within seconds.
      `$h = @{ Authorization = "Bearer $($login.token)" }; $t = Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/tournaments -Headers $h -ContentType 'application/json' -Body (@{ name = 'ZZ plan-smoke-test'; date = (Get-Date -Format 'yyyy-MM-dd'); rounds = 1; holesPerRound = 9; pars = @(4,3,4,4,5,3,6,4,3) } | ConvertTo-Json) -TimeoutSec 20` — expect HTTP 201 and an id within seconds (a hang here means item 1 is not actually fixed; stop and re-diagnose).
      (d) Prove persistence, then clean up: `Invoke-RestMethod -Uri http://localhost:3001/api/tournaments -TimeoutSec 15` must list `ZZ plan-smoke-test`; also POST one score (`/api/tournaments/$id/scores` with `{ player_id, hole: 1, strokes: 4 }`) and confirm it appears in `GET /api/tournaments/$id/scores`; then `Invoke-RestMethod -Method Delete -Uri http://localhost:3001/api/tournaments/$($t.id) -Headers $h` and confirm the smoke tournament is gone from the list. Because `.env` points at the deployed Turso DB, these writes touch the live database — the dedicated `ZZ plan-smoke-test` name plus mandatory delete keeps that safe; never delete anything else.
      (e) Stop the server afterwards: `Stop-Process -Id $p.Id -Force`.
      Files: no source changes (verification only); logs `server/srv-out.log`, `server/srv-err.log` are throwaway — do not commit them.
      Verify: all steps above return within their timeouts; the created tournament and the posted score are readable back; the smoke-test tournament is deleted.

- [ ] 7. Commit and push everything on `master`.
      From the repo root: `Set-Location c:\Users\HACK\Desktop\LONGE-LIVE; git add -A; git commit -m 'fix: use HTTP client for Turso, remove yards from leaderboard, back buttons, handicap quick-edit'; git push origin master`.
      `git add -A` intentionally includes the pre-existing uncommitted edits (`client/src/index.css`, `client/src/pages/AdminDashboard.jsx`) and untracked `score.png`; `.gitignore` already keeps `server/.env`, `server/golf.db`, `node_modules`, and `client/dist` out of the commit — verify with `git status --porcelain` before committing that no secret or log file is staged (delete `server/srv-out.log` / `srv-err.log` first if present). Do not push with `--force`.
      Files: repository-level commit; no further edits.
      Verify: `git log --oneline -1` shows the new commit and `git status` reports the branch in sync with `origin/master` after the push.

## User-reported symptoms — required verification mapping (do not close any from code reading alone)

- "Tournaments/players/scores disappear" (messages 4 and 12): root cause addressed by item 1; proven only by item 6 steps (c) and (d) — write, read-back, and cross-restart persistence check.
- "Created tournament disappeared in admin dashboard / some entered scores disappeared": the dashboard and tournament admin pages only read `GET /api/tournaments`, `GET /api/tournaments/:id`, and `GET /api/tournaments/:id/scores`, so after item 1 their data source is the same fixed write path; during item 6 also open `/admin/dashboard` and the `Manage` view for the smoke tournament and confirm it lists with `9H · stroke` and the posted score shows in the score grid.
- "Login as admin shows other admins" (message 8): already implemented server-side (`/api/admins`, seeded admins table, `/api/auth/login` checking `admins` first) and client-side (Admin Accounts card); during item 6 confirm logging in with an `.env`/seeded admin returns `role: 'admin'` and the dashboard's Admin Accounts section lists the seeded accounts — needs verification during implementation, no code change planned.
- "Yards still on the livescore scorecard" (message 12): the livescore board is `Leaderboard.jsx` (`/live/:id` and `/leaderboard/:id` share it) — items 2 and 3 remove every rendered yardage (`Leaderboard.jsx`, `NewTournament.jsx`, `AdminDashboard.jsx`); `Scorecard.jsx` and `MarkerScoring.jsx` were grepped and contain no yardage rendering, so no change there.
- "Front 9 = Round 1, then add Round 2 (back 9) later": already supported — `NewTournament.jsx` rounds/holes-per-round selectors and the server's `rounds`/`holes_per_round` columns with stacked ROUND rows per round in the leaderboard scorecard; no new work, but during item 6 confirm a `holesPerRound: 9, rounds: 2`-shaped tournament renders ROUND 1 (front) and ROUND 2 (back) rows in the expanded player card.
