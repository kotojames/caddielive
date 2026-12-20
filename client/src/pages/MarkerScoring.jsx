import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { batchScores, markerLogin } from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';
import ScoreBadge from '../components/ScoreBadge';
import LoginBackdrop from '../components/LoginBackdrop';
import { DEFAULT_PARS_18, buildTournamentParMap, formatToPar } from '../utils/golf';

export default function MarkerScoring() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [scores, setScores] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Marker auth (admin token also works)
  const [markerToken, setMarkerToken] = useState(() => {
    return localStorage.getItem('token') || sessionStorage.getItem(`marker_token_${id}`) || '';
  });
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  // Scoring state
  const [selectedHole, setSelectedHole] = useState(1);
  const [selectedFlight, setSelectedFlight] = useState('all');
  const [pending, setPending] = useState({}); // { [`${playerId}_${hole}`]: number|null }
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${id}`),
      api.get(`/tournaments/${id}/scores`),
    ])
      .then(([tRes, sRes]) => {
        setTournament(tRes.data);
        const map = {};
        sRes.data.forEach(s => {
          if (!map[s.player_id]) map[s.player_id] = {};
          map[s.player_id][s.hole] = s.strokes;
        });
        setScores(map);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load tournament.');
        setLoading(false);
      });
  }, [id]);

  async function handlePinSubmit(e) {
    e.preventDefault();
    setUnlocking(true);
    setPinError('');
    try {
      const r = await markerLogin(id, pin);
      sessionStorage.setItem(`marker_token_${id}`, r.data.token);
      setMarkerToken(r.data.token);
    } catch (err) {
      setPinError(err.response?.data?.error || 'Invalid marker PIN');
    } finally {
      setUnlocking(false);
    }
  }

  function getValue(playerId, hole) {
    const key = `${playerId}_${hole}`;
    if (key in pending) return pending[key];
    return scores[playerId]?.[hole] ?? '';
  }

  function setValue(playerId, hole, val) {
    const key = `${playerId}_${hole}`;
    setSavedMsg('');
    setPending(prev => ({ ...prev, [key]: val }));
  }

  function stepScore(playerId, hole, delta, defaultPar) {
    const cur = getValue(playerId, hole);
    const next = cur === '' || cur === null ? defaultPar : Math.max(1, Math.min(20, Number(cur) + delta));
    setValue(playerId, hole, next);
  }

  async function handleSave() {
    const entries = Object.entries(pending).map(([key, strokes]) => {
      const [playerId, hole] = key.split('_');
      return {
        player_id: Number(playerId),
        hole: Number(hole),
        strokes: strokes === '' || strokes === null ? null : Number(strokes),
      };
    });
    if (entries.length === 0) return;

    setSaving(true);
    try {
      await batchScores(id, entries, markerToken);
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
      setSavedMsg('Scores saved & live leaderboard updated!');
    } catch (err) {
      if (err.response?.status === 401) {
        sessionStorage.removeItem(`marker_token_${id}`);
        setMarkerToken('');
        setPinError('Session expired. Please enter Marker PIN again.');
      } else {
        alert('Error saving scores: ' + (err.response?.data?.error || err.message));
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Spinner />;
  if (error) return <div className="max-w-lg mx-auto"><ErrorBanner message={error} /></div>;
  if (!tournament) return null;

  const parMap = buildTournamentParMap(tournament);
  const holes = Array.from({ length: tournament.holes }, (_, i) => i + 1);
  const players = tournament.players || [];
  const flights = [...new Set(players.map(p => p.tee_time).filter(Boolean))].sort();
  const visiblePlayers = selectedFlight === 'all'
    ? players
    : players.filter(p => p.tee_time === selectedFlight);

  const holePar = parMap[selectedHole] || DEFAULT_PARS_18[(selectedHole - 1) % 18];
  const pendingCount = Object.keys(pending).length;

  if (!markerToken) {
    return (
      <LoginBackdrop>
        <div className="text-center mb-5">
          <div className="inline-block bg-white/95 rounded-2xl p-2 shadow-md mb-3">
            <img src="/logo.png" alt="Club logo" className="h-12 w-auto mx-auto" />
          </div>
          <h1 className="text-xl font-semibold text-white">{tournament.name}</h1>
          <p className="text-xs text-teal-200/80 mt-1">
            Enter the tournament Marker PIN to submit live scores.
          </p>
        </div>
        <form onSubmit={handlePinSubmit} className="space-y-3">
          <input
            type="password"
            value={pin}
            onChange={e => setPin(e.target.value)}
            placeholder="Enter Marker PIN"
            className="w-full border border-white/20 bg-white/10 backdrop-blur-md rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-400 focus:outline-none focus:ring-2"
            style={{ '--tw-ring-color': '#2d9ea3' }}
            required
          />
          {pinError && <p className="text-xs text-red-300">{pinError}</p>}
          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-3 rounded-xl text-white text-sm font-semibold tracking-wider uppercase shadow-lg disabled:opacity-50"
            style={{ backgroundColor: '#2d9ea3' }}
          >
            {unlocking ? 'Verifying…' : 'Unlock Mobile Scoring'}
          </button>
          <div className="text-center pt-1">
            <Link to={`/leaderboard/${id}`} className="text-xs font-medium text-teal-300 hover:underline">
              ← Back to Leaderboard
            </Link>
          </div>
        </form>
      </LoginBackdrop>
    );
  }

  return (
    <div className="max-w-lg mx-auto pb-20">
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 flex items-center justify-between mb-4">
        <div>
          <Link to={`/leaderboard/${id}`} className="text-xs hover:underline" style={{ color: '#2d9ea3' }}>
            ← Live Leaderboard
          </Link>
          <h1 className="text-xl font-semibold text-gray-900 mt-0.5">{tournament.name}</h1>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 font-medium">
          Marker Mode
        </span>
      </div>

      {/* Flight / Tee-time filter */}
      {flights.length > 0 && (
        <div className="mb-4">
          <select
            value={selectedFlight}
            onChange={e => setSelectedFlight(e.target.value)}
            className="w-full border border-white/70 rounded-xl px-3 py-2.5 text-sm bg-white/90 backdrop-blur-md shadow-sm"
          >
            <option value="all">All Players ({players.length})</option>
            {flights.map(ft => (
              <option key={ft} value={ft}>Tee Time {ft}</option>
            ))}
          </select>
        </div>
      )}

      {/* Hole selector strip */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-3 mb-4">
        <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
          <span className="uppercase tracking-wider font-medium">Select Hole</span>
          <span>Par {holePar}</span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {holes.map(h => (
            <button
              key={h}
              type="button"
              onClick={() => setSelectedHole(h)}
              className={`w-9 h-9 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                selectedHole === h
                  ? 'text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
              style={selectedHole === h ? { backgroundColor: '#2d9ea3' } : {}}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      {/* Player hole stepper cards */}
      <div className="space-y-2.5 mb-5">
        {visiblePlayers.map(p => {
          const val = getValue(p.id, selectedHole);
          const numericVal = val === '' || val === null ? null : Number(val);
          const diffText = numericVal ? formatToPar(numericVal - holePar) : '—';
          return (
            <div
              key={p.id}
              className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-medium text-gray-900 truncate">{p.name}</div>
                <div className="text-xs text-gray-400">
                  Hole {selectedHole} · Par {holePar} {numericVal ? `(${diffText})` : ''}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => stepScore(p.id, selectedHole, -1, holePar)}
                  className="w-10 h-10 rounded-xl border border-gray-200 text-lg font-semibold text-gray-700 hover:bg-gray-50"
                >
                  −
                </button>
                <div className="w-10 text-center">
                  {numericVal ? (
                    <ScoreBadge strokes={numericVal} par={holePar} />
                  ) : (
                    <span className="text-gray-300 text-sm">—</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => stepScore(p.id, selectedHole, 1, holePar)}
                  className="w-10 h-10 rounded-xl border border-gray-200 text-lg font-semibold text-gray-700 hover:bg-gray-50"
                >
                  +
                </button>
                {numericVal && (
                  <button
                    type="button"
                    onClick={() => setValue(p.id, selectedHole, null)}
                    className="text-xs text-gray-400 hover:text-red-500 px-1.5"
                    title="Clear hole score"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {savedMsg && (
        <div className="mb-3 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
          {savedMsg}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSelectedHole(h => Math.max(1, h - 1))}
          disabled={selectedHole <= 1}
          className="px-4 py-3 rounded-xl border border-white/70 bg-white/90 backdrop-blur-md shadow-sm text-sm font-medium text-gray-700 disabled:opacity-40"
        >
          ← Prev
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={pendingCount === 0 || saving}
          className="flex-1 py-3 rounded-xl text-white text-sm font-medium disabled:opacity-40"
          style={{ backgroundColor: '#2d9ea3' }}
        >
          {saving ? 'Saving…' : pendingCount > 0 ? `Save ${pendingCount} Change${pendingCount > 1 ? 's' : ''}` : 'All Saved'}
        </button>
        <button
          type="button"
          onClick={() => setSelectedHole(h => Math.min(tournament.holes, h + 1))}
          disabled={selectedHole >= tournament.holes}
          className="px-4 py-3 rounded-xl border border-white/70 bg-white/90 backdrop-blur-md shadow-sm text-sm font-medium text-gray-700 disabled:opacity-40"
        >
          Next →
        </button>
      </div>
    </div>
  );
}
