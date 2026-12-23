import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { batchScores, getScorerMe, scorerLogin } from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';
import LoginBackdrop from '../components/LoginBackdrop';
import { DEFAULT_PARS_18, buildTournamentParMap, formatHandicap } from '../utils/golf';

const SCORER_TOKEN_KEY = 'scorer_token';
const AUTO_SAVE_DELAY  = 800; // ms after last keystroke

function formatAssignedSummary(assignedHoles = [], holesCount = 18) {
  if (holesCount <= 9) return `Holes ${assignedHoles.join(', ')}`;
  const front = assignedHoles.join(', ');
  const back  = assignedHoles.map(h => h + 9).join(', ');
  return `Front: ${front}  |  Back: ${back}`;
}

export default function ScorerPortal() {
  const [token, setToken]           = useState(() => localStorage.getItem(SCORER_TOKEN_KEY) || '');
  const [scorer, setScorer]         = useState(null);
  const [tournaments, setTournaments] = useState([]);
  const [selectedTid, setSelectedTid] = useState('');
  const [tournament, setTournament] = useState(null);
  const [scores, setScores]         = useState({});   // saved scores
  const [pending, setPending]       = useState({});   // unsaved edits
  const [search, setSearch]         = useState('');
  const [flightFilter, setFlightFilter] = useState('all');
  const [selectedRound, setSelectedRound] = useState(1);

  const [username, setUsername] = useState('');
  const [pin, setPin]           = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [loadingSession, setLoadingSession]       = useState(Boolean(token));
  const [loadingTournament, setLoadingTournament] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [error, setError]     = useState('');

  // Auto-save debounce timer
  const autoSaveTimer = useRef(null);
  // Ref to track pending without stale closure
  const pendingRef = useRef({});
  pendingRef.current = pending;

  // ── Input refs for auto-advance ──────────────────────────────────────────
  // keyed by `${playerId}_${hole}`
  const inputRefs = useRef({});

  async function loadSession(tok) {
    setLoadingSession(true);
    setError('');
    try {
      const res = await getScorerMe(tok);
      setScorer(res.data.scorer);
      setTournaments(res.data.tournaments || []);
      if (res.data.tournaments?.length > 0) {
        setSelectedTid(String(res.data.tournaments[0].id));
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Session invalid or locked.';
      setAuthError(msg);
      localStorage.removeItem(SCORER_TOKEN_KEY);
      setToken('');
      setScorer(null);
    } finally {
      setLoadingSession(false);
    }
  }

  useEffect(() => { if (token) loadSession(token); }, []);

  useEffect(() => {
    if (!selectedTid || !token) return;
    setLoadingTournament(true);
    setPending({});
    setSaveMsg('');
    setError('');
    Promise.all([
      api.get(`/tournaments/${selectedTid}`),
      api.get(`/tournaments/${selectedTid}/scores`),
    ])
      .then(([tRes, sRes]) => {
        setTournament(tRes.data);
        setSelectedRound(1);
        const map = {};
        sRes.data.forEach(s => {
          if (!map[s.player_id]) map[s.player_id] = {};
          map[s.player_id][s.hole] = s.strokes;
        });
        setScores(map);
        setLoadingTournament(false);
      })
      .catch(() => {
        setError('Could not load tournament details.');
        setLoadingTournament(false);
      });
  }, [selectedTid, token]);

  // ── Auto-save logic ───────────────────────────────────────────────────────
  const doAutoSave = useCallback(async (latestPending) => {
    const entries = Object.entries(latestPending).map(([key, strokes]) => {
      const [playerId, hole] = key.split('_');
      return { player_id: Number(playerId), hole: Number(hole), strokes };
    });
    if (entries.length === 0) return;

    setSaving(true);
    setError('');
    setSaveMsg('');
    try {
      await batchScores(selectedTid, entries, token);
      setScores(prev => {
        const next = { ...prev };
        entries.forEach(({ player_id, hole, strokes }) => {
          if (!next[player_id]) next[player_id] = {};
          if (strokes === null) delete next[player_id][hole];
          else next[player_id][hole] = strokes;
        });
        return next;
      });
      setPending({});
      setSaveMsg('✓ Saved');
      setTimeout(() => setSaveMsg(''), 2000);
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.error || err.message;
      setError(msg);
      if (status === 401 || (status === 403 && msg.toLowerCase().includes('scorer account'))) {
        localStorage.removeItem(SCORER_TOKEN_KEY);
        setAuthError(msg);
        setToken('');
        setScorer(null);
      }
    } finally {
      setSaving(false);
    }
  }, [selectedTid, token]);

  function scheduleAutoSave(newPending) {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      doAutoSave(newPending);
    }, AUTO_SAVE_DELAY);
  }

  // ── Cell change — auto-advance + auto-save ────────────────────────────────
  function handleCellChange(playerId, hole, rawVal, orderedKeys) {
    setSaveMsg('');
    setError('');

    if (rawVal === '') {
      const hadSaved = scores[playerId]?.[hole] !== undefined;
      setPending(prev => {
        const next = { ...prev };
        if (hadSaved) next[`${playerId}_${hole}`] = null;
        else delete next[`${playerId}_${hole}`];
        scheduleAutoSave(next);
        return next;
      });
      return;
    }

    const num = Number(rawVal);
    if (Number.isNaN(num) || num < 1 || num > 20) return;

    const newPending = { ...pendingRef.current, [`${playerId}_${hole}`]: num };
    setPending(newPending);
    scheduleAutoSave(newPending);

    // Auto-advance to next cell
    if (orderedKeys) {
      const currentKey = `${playerId}_${hole}`;
      const idx = orderedKeys.indexOf(currentKey);
      if (idx !== -1 && idx < orderedKeys.length - 1) {
        const nextKey = orderedKeys[idx + 1];
        const nextInput = inputRefs.current[nextKey];
        if (nextInput) {
          setTimeout(() => {
            nextInput.focus();
            nextInput.select();
          }, 0);
        }
      }
    }
  }

  function getCellValue(playerId, hole) {
    const key = `${playerId}_${hole}`;
    if (key in pending) return pending[key] === null ? '' : pending[key];
    return scores[playerId]?.[hole] ?? '';
  }

  async function handleLogin(e) {
    e.preventDefault();
    setLoggingIn(true);
    setAuthError('');
    try {
      const res = await scorerLogin(username, pin);
      localStorage.setItem(SCORER_TOKEN_KEY, res.data.token);
      setToken(res.data.token);
      setScorer(res.data.scorer);
      await loadSession(res.data.token);
    } catch (err) {
      setAuthError(err.response?.data?.error || 'Invalid username or PIN');
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    localStorage.removeItem(SCORER_TOKEN_KEY);
    setToken('');
    setScorer(null);
    setTournament(null);
    setPending({});
  }

  if (loadingSession) return <Spinner />;

  if (!token || !scorer) {
    return (
      <LoginBackdrop>
        <div className="text-center mb-6">
          <div className="inline-block bg-white/95 rounded-2xl p-2.5 shadow-md mb-3">
            <img src="/logo.png" alt="Club logo" className="h-14 w-auto mx-auto" />
          </div>
          <h1 className="text-2xl font-semibold text-white tracking-wide">Scorer Portal</h1>
          <p className="text-xs text-teal-200/80 mt-1">Enter scores for your assigned holes only</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-200 mb-1">Scorer Username</label>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Enter your USERNAME"
              className="w-full border border-white/20 bg-white/10 backdrop-blur-md rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-200 mb-1">PIN</label>
            <input
              type="password"
              value={pin}
              onChange={e => setPin(e.target.value)}
              placeholder="Enter your PIN"
              className="w-full border border-white/20 bg-white/10 backdrop-blur-md rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
              required
            />
          </div>
          {authError && (
            <div className="bg-red-500/20 border border-red-400/40 text-red-200 text-xs px-3 py-2 rounded-xl">{authError}</div>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="w-full text-white py-3 rounded-xl font-semibold text-sm tracking-wider uppercase shadow-lg transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: '#25a52a' }}
          >
            {loggingIn ? 'Signing in…' : 'Sign In as Scorer'}
          </button>
        </form>
      </LoginBackdrop>
    );
  }

  const holesPerRound   = tournament?.holes_per_round || (tournament?.holes === 9 ? 9 : 18);
  const rounds          = tournament?.rounds || 1;
  const parMap          = buildTournamentParMap(tournament);
  const assignedSet     = new Set(scorer.assignedHoles || []);
  const roundStart      = (selectedRound - 1) * holesPerRound + 1;
  const roundHoles      = tournament
    ? Array.from({ length: holesPerRound }, (_, i) => roundStart + i)
        .filter(h => assignedSet.has(((h - 1) % 9) + 1))
    : [];
  const frontAssigned   = roundHoles.filter(h => ((h - 1) % holesPerRound) < 9);
  const backAssigned    = roundHoles.filter(h => ((h - 1) % holesPerRound) >= 9);
  const enrolled        = tournament?.players || [];
  const flights         = [...new Set(enrolled.map(p => p.tee_time).filter(Boolean))].sort();
  const visiblePlayers  = enrolled.filter(p => {
    if (flightFilter !== 'all' && p.tee_time !== flightFilter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const isTournamentLocked = Boolean(tournament?.scores_locked);
  const pendingCount    = Object.keys(pending).length;

  // Build ordered list of all cell keys for auto-advance: row by row, hole by hole
  const orderedKeys = visiblePlayers.flatMap(p =>
    [...frontAssigned, ...backAssigned].map(h => `${p.id}_${h}`)
  );

  return (
    <div className="max-w-4xl mx-auto space-y-5">

      {/* Header */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: '#25a52a' }}>
            Scorer Station · {scorer.username}
          </div>
          <h1 className="text-xl font-semibold text-gray-900">{scorer.name}</h1>
          <div className="text-xs text-gray-500 mt-1">
            Assigned Holes:{' '}
            <span className="font-medium text-gray-800">
              {formatAssignedSummary(scorer.assignedHoles, holesPerRound)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Auto-save status indicator */}
          <div className="text-xs font-medium min-w-[80px] text-right">
            {saving ? (
              <span className="text-gray-400">Saving…</span>
            ) : saveMsg ? (
              <span className="text-emerald-600">{saveMsg}</span>
            ) : pendingCount > 0 ? (
              <span className="text-amber-600">{pendingCount} unsaved</span>
            ) : null}
          </div>
          {selectedTid && (
            <Link to={`/leaderboard/${selectedTid}`} className="text-xs font-medium hover:underline" style={{ color: '#25a52a' }}>
              Live Board →
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
          >
            Sign Out
          </button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {tournaments.length === 0 ? (
        <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-8 text-center text-gray-500 text-sm">
          No active tournaments available for scoring right now.
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-gray-400 mb-1">Tournament</label>
                <select
                  value={selectedTid}
                  onChange={e => setSelectedTid(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  {tournaments.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.date})</option>
                  ))}
                </select>
              </div>
              {rounds > 1 && (
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-gray-400 mb-1">Round</label>
                  <select
                    value={selectedRound}
                    onChange={e => setSelectedRound(Number(e.target.value))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white"
                  >
                    {Array.from({ length: rounds }, (_, i) => (
                      <option key={i + 1} value={i + 1}>Round {i + 1}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-gray-400 mb-1">Search Player</label>
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Filter players…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            {flights.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pt-1">
                <span className="text-[11px] uppercase text-gray-400 shrink-0">Tee Time:</span>
                {['all', ...flights].map(ft => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setFlightFilter(ft)}
                    className={`px-2.5 py-1 rounded-full text-xs border whitespace-nowrap ${
                      flightFilter === ft ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-200 text-gray-600'
                    }`}
                  >
                    {ft === 'all' ? 'All' : ft}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isTournamentLocked && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm font-medium">
              Scoring for this tournament is currently locked by Admin.
            </div>
          )}

          {loadingTournament ? <Spinner /> : enrolled.length === 0 ? (
            <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-8 text-center text-gray-500 text-sm">
              No players added to this tournament yet.
            </div>
          ) : (
            <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="text-xs text-gray-500">
                  Your holes: <span className="font-medium text-gray-800">{roundHoles.length}</span>
                  {' · '}Scores auto-save as you type
                </div>
                {/* Auto-save indicator strip */}
                <div className="text-xs font-medium">
                  {saving ? (
                    <span className="flex items-center gap-1.5 text-gray-400">
                      <span className="w-3 h-3 border-2 border-gray-300 border-t-transparent rounded-full animate-spin inline-block" />
                      Saving…
                    </span>
                  ) : saveMsg ? (
                    <span className="text-emerald-600">{saveMsg}</span>
                  ) : null}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-max text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
                      <th className="py-2.5 px-3 text-left sticky left-0 bg-gray-50 z-10 min-w-[140px]">Player</th>
                      {frontAssigned.map(h => (
                        <th key={h} className="py-2 px-2 text-center w-16">
                          <div className="font-semibold">H{h}</div>
                          <div className="text-[10px] font-normal text-gray-400">Par {parMap[h] || DEFAULT_PARS_18[(h - 1) % 18]}</div>
                        </th>
                      ))}
                      {backAssigned.length > 0 && frontAssigned.length > 0 && (
                        <th className="w-2 bg-gray-100" aria-hidden="true" />
                      )}
                      {backAssigned.map(h => (
                        <th key={h} className="py-2 px-2 text-center w-16">
                          <div className="font-semibold">H{h}</div>
                          <div className="text-[10px] font-normal text-gray-400">Par {parMap[h] || DEFAULT_PARS_18[(h - 1) % 18]}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {visiblePlayers.map(player => {
                      const playerLocked = Boolean(player.is_locked || player.scorecard_locked || isTournamentLocked);

                      const renderHoleInput = h => {
                        const key   = `${player.id}_${h}`;
                        const val   = getCellValue(player.id, h);
                        const isDirty = key in pending;
                        return (
                          <td key={h} className="py-2 px-1.5 text-center">
                            <input
                              ref={el => { inputRefs.current[key] = el; }}
                              type="number"
                              min="1"
                              max="20"
                              disabled={playerLocked}
                              value={val}
                              onChange={e => handleCellChange(player.id, h, e.target.value, orderedKeys)}
                              onKeyDown={e => {
                                // Enter or Tab → advance to next
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const idx = orderedKeys.indexOf(key);
                                  const next = inputRefs.current[orderedKeys[idx + 1]];
                                  if (next) { next.focus(); next.select(); }
                                }
                              }}
                              className={`w-12 h-11 border-2 rounded-lg text-center text-base font-semibold focus:outline-none disabled:bg-gray-100 disabled:text-gray-400 transition-colors ${
                                isDirty
                                  ? 'border-amber-400 bg-amber-50 text-amber-800'
                                  : val !== ''
                                  ? 'border-teal-300 bg-teal-50/40 text-gray-900'
                                  : 'border-gray-200 bg-white text-gray-900 focus:border-teal-400 focus:ring-2 focus:ring-teal-100'
                              }`}
                            />
                          </td>
                        );
                      };

                      return (
                        <tr key={player.id} className={playerLocked ? 'bg-gray-50/60' : 'hover:bg-gray-50/50'}>
                          <td className="py-3 px-3 sticky left-0 bg-white z-10">
                            <div className="flex items-center gap-1.5 font-medium text-gray-900 text-sm">
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-semibold shrink-0">
                                {player.country || 'UG'}
                              </span>
                              <span className="truncate max-w-[100px] sm:max-w-none">{player.name}</span>
                              {playerLocked && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600 font-semibold shrink-0">🔒</span>
                              )}
                            </div>
                            <div className="text-[11px] text-gray-400 mt-0.5">
                              {player.tee_time ? `Tee ${player.tee_time}` : 'Enrolled'}
                              {` · HCP ${formatHandicap(player.handicap ?? 0)}`}
                            </div>
                          </td>
                          {frontAssigned.map(renderHoleInput)}
                          {backAssigned.length > 0 && frontAssigned.length > 0 && <td className="bg-gray-100 w-2" />}
                          {backAssigned.map(renderHoleInput)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom hint */}
              <p className="mt-3 text-[11px] text-gray-400 text-center">
                Scores save automatically · Press <kbd className="px-1 py-0.5 rounded border border-gray-300 text-[10px]">Enter</kbd> or <kbd className="px-1 py-0.5 rounded border border-gray-300 text-[10px]">Tab</kbd> to move to next hole
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
