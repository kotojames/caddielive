# Turso HTTP transport, yardage removal, and admin dashboard UX fixes

The disappearing tournaments, players, and scores were caused by the server building its Turso client from the Node entry of `@libsql/client`, which speaks Hrana over WebSocket; on this deployment that transport hung on writes, so INSERTs and UPDATEs never committed and every "created" row vanished on the next read. The fix constructs the database from the HTTP client (`@libsql/client/http`) whenever `TURSO_DATABASE_URL` is set, and keeps a local `file:golf.db` client otherwise, with no WebSocket-mode client anywhere. Alongside this, the change finishes the admin dashboard work the user asked for: every rendered yardage row is gone from the livescore scorecard and tournament creation form, all three admin pages have working back navigation, and player cards gained an inline handicap quick-edit that saves through the existing PATCH player endpoint. The recorded verification shows the previously hanging requests now completing in seconds and surviving a full server restart against the live Turso database.

**Verdict**: APPROVED

## High-level view

The persistence fix is a transport swap, not a schema or route change: `db` is now `createHttpClient` in Turso mode and the renamed `createFileClient` locally, and nothing else in `server/server.js` moved. The verification evidence is the strongest part of this change: login, tournament creation, a score write, and reads all completed without hanging, and both the tournament and the score row were still present after a server restart, which rules out a hung-transaction explanation and proves writes reach Turso.

The handicap quick-edit is a small client-side addition that reuses the existing `PATCH /api/players/:id` route, which returns the full updated row, so the player list refreshes from the response without a refetch. Two narrow caveats sit around it: an out-of-range value silently does nothing, and the save re-sends name, gender, and country from the client's copy of the row, so a concurrent edit to those fields by another admin can be overwritten by a handicap-only save.

Yardage removal touched all three places it was still rendered; the yard numbers survive only as unused data in `utils/golf.js`, which is a reasonable keep in case yard rows are wanted back. The back buttons on AdminTournament and NewTournament were already present and correctly linked, so the only new link is the dashboard's own `← Back` to home. The 482 KB `score.png` committed at the repo root is the front-9 scorecard design reference; nothing in the client references it, and because it sits outside `client/public` it is not served by the build.

<details>
<summary>Issues (3)</summary>

1. **Silent handicap validation no-op** — an invalid or out-of-range value in the quick-edit input is ignored with no feedback; give the save button a disabled state or an error hint.
2. **Full-row overwrite on handicap-only save** — `handleQuickHcpSave` re-sends name, gender, and country from the client's stale copy of the row; a concurrent edit to those fields can be lost. Prefer sending only the changed field if the endpoint grows partial-update support.
3. **Unreferenced `score.png` at repo root** — the front-9 scorecard reference image is not referenced by any code and is not served by the client build; either move it under `client/public` if it will be displayed, or note it as design-only reference material.

</details>

<details>
<summary>Details</summary>

### Transport swap from WebSocket Hrana to HTTP for Turso

The root cause diagnosis is coherent and the fix matches it: the old single-`createClient` construction used the Node entry of `@libsql/client`, whose WebSocket Hrana writes hung on this network while reads kept working, which is exactly the "created tournament disappeared, entered scores vanished" symptom. The new code imports `createClient` from `@libsql/client/http` as `createHttpClient` and uses it only when `TURSO_DATABASE_URL` is set, falling back to the renamed local-file client otherwise. **Confirmed** from the diff that no other line of server code changed, so no route, auth, or schema behavior moved under the fix. The verification's restart persistence check is the decisive one: a write that merely looked successful would not survive a fresh process, and both the tournament and its score row did. The smoke tournament was deleted afterwards, so no test residue remains in the live database.

### Handicap quick-edit on admin player cards

The new `hcpEdit` state plus the ✏️ button swap the `HCP {handicap}` badge for a 60px number input with ✓ save and × cancel, saving through `handleQuickHcpSave` → `patchPlayer(id, { name, handicap, gender, country })` → `PATCH /api/players/:id`; the route returns the full updated row and the save merges it into the players list, so the badge refreshes without a refetch. Two gaps. **Confirmed**: when the entered value fails validation (NaN, negative, above 54), `handleQuickHcpSave` returns silently, leaving the input open with no indication why nothing happened; an error hint or disabled ✓ would fix it. **Likely**: because the save re-sends name, gender, and country taken from the client's loaded player list, a save performed while another admin has edited one of those fields overwrites the newer value; the PATCH route does a full-row UPDATE, so the blast radius is the whole player row, not just `handicap`. The badge now always renders `HCP {p.handicap ?? 0}`, where it previously hid for zero handicaps; that matches the "always visible" intent recorded in the verification, not a bug. Back navigation on this page is the new `← Back` link to `/`; the AdminTournament and NewTournament `← Dashboard` links to `/admin/dashboard` predate this change and are confirmed present in the current files.

### Yardage removal and front/back-9 scorecard shape

The inline livescore scorecard in `Leaderboard.jsx` (`renderNineBlock` inside `InlinePlayerCard`) lost its entire YARDS `<tr>` block while the HOLE header, PAR row, and stacked ROUND rows are untouched, which is exactly the requested shape; the NewTournament "Yds" grid row and the AdminDashboard gender-toggle yardage labels went the same way. **Confirmed** by diff and by search: the only remaining yard values are data fields in `utils/golf.js`, unreferenced by any rendered markup. The prior commit in the series reworked `Scorecard.jsx` and `golf.js` so Round 1 maps to the front 9 and Round 2 to the back 9 with the Crazy Golf Kwaacha pars and tee/green names, matching the behavior the user described around `score.png`. That image, however, was committed at the repo root and is referenced nowhere in the client; since it sits outside `client/public` it is not part of the built site, so it functions purely as design reference unless it is moved or wired up — worth a deliberate decision rather than an accident of placement.

### Test coverage

There is no automated test suite in the repo for the server transport or the admin UI; the verification file is the sole evidence, and for this change it exercises the right things: the previously hanging tournament POST, a score write with read-back, list and by-id retrieval, restart persistence, and authenticated admin login. Not tested: the local `file:golf.db` fallback path (all runtime checks ran in Turso HTTP mode) and the handicap quick-edit save path through the real PATCH endpoint (covered only by the successful build and code reading). Both are low risk — the fallback path is unchanged apart from the constructor rename — but they are the residual unverified surfaces.

</details>

<details>
<summary>Files changed (8)</summary>

- `server/server.js` — Turso client built from `@libsql/client/http` when `TURSO_DATABASE_URL` is set; local file client otherwise.
- `client/src/pages/Leaderboard.jsx` — YARDS row removed from the inline player scorecard; HOLE/PAR/ROUND rows kept.
- `client/src/pages/NewTournament.jsx` — "Yds" row removed from the nine-hole par-entry grid.
- `client/src/pages/AdminDashboard.jsx` — back link to `/`, gender toggle labels de-yarded, always-visible HCP badge with inline handicap quick-edit saving via `patchPlayer`.
- `client/src/index.css` — one blank line removed.
- `score.png` — front-9 scorecard reference image added at repo root; unreferenced by code.
- `.agents/tasks/fix-disappearing-data/plan.md`, `verification.md` — task plan and recorded runtime/build evidence.

Full diff: `git show 30c24cb` (plus `git show 800a482` for the scorecard front/back-9 semantics commit).

</details>
