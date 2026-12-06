import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { batchScores } from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';

function scoreCellBg(strokes, par) {
  if (!strokes || !par) return 'bg-white';
  const diff = strokes - par;
  if (diff <= -1) return 'bg-red-100';
  if (diff === 0) return 'bg-white';
  if (diff === 1) return 'bg-yellow-100';
  return 'bg-orange-100';
}

export default function AdminTournament() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [allPlayers, setAllPlayers] = useState([]);
  const [scores, setScores] = useState({});   // { [playerId]: { [hole]: strokes } }
  const [pending, setPending] = useState({}); // { [`${playerId}_${hole}`]: strokes }
  const [selectedPlayer, setSelectedPlayer] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${id}`),
      api.get('/players'),
      api.get(`/tournaments/${id}/scores`)
    ])
      .then(([tRes, pRes, sRes]) => {
        setTournament(tRes.data);
        setAllPlayers(pRes.data);
        const scoreMap = {};
        sRes.data.forEach(s => {
          if (!scoreMap[s.player_id]) scoreMap[s.player_id] = {};
          scoreMap[s.player_id][s.hole] = s.strokes;
        });
        setScores(scoreMap);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load tournament data.');
        setLoading(false);
      });
  }, [id]);

  async function addPlayer() {
    if (!selectedPlayer) return;
    await api.post(`/tournaments/${id}/players`, { player_id: Number(selectedPlayer) });
    const tRes = await api.get(`/tournaments/${id}`);
    setTournament(tRes.data);
    setSelectedPlayer('');
    setSearchTerm('');
  }

  async function removePlayer(playerId) {
    if (!confirm('Remove player from tournament?')) return;
    await api.delete(`/tournaments/${id}/players/${playerId}`);
    const tRes = await api.get(`/tournaments/${id}`);
    setTournament(tRes.data);
  }

  function handleCellChange(playerId, hole, value) {
    const key = `${playerId}_${hole}`;
    if (value === '' || value === null) {
      setPending(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } else {
      setPending(prev => ({ ...prev, [key]: Number(value) }));
    }
  }

  async function handleSaveAll() {
    const entries = Object.entries(pending).map(([key, strokes]) => {
      const [playerId, hole] = key.split('_');
      return { player_id: Number(playerId), hole: Number(hole), strokes };
    });
    if (entries.length === 0) return;
    setSaving(true);
    try {
      await batchScores(id, entries);
      // Merge pending into scores
      setScores(prev => {
        const next = { ...prev };
        entries.forEach(({ player_id, hole, strokes }) => {
          if (!next[player_id]) next[player_id] = {};
          next[player_id][hole] = strokes;
        });
        return next;
      });
      setPending({});
    } catch (err) {
      alert('Error saving scores: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Spinner />;

  if (error) return (
    <div className="max-w-5xl mx-auto">
      <ErrorBanner message={error} />
    </div>
  );

  if (!tournament) return <div className="text-center py-12 text-red-500">Tournament not found.</div>;

  const holes = Array.from({ length: tournament.holes }, (_, i) => i + 1);
  const parMap = {};
  (tournament.pars || []).forEach(p => { parMap[p.hole] = p.par; });
  const totalPar = holes.reduce((s, h) => s + (parMap[h] || 0), 0);

  const enrolled = tournament.players || [];
  const enrolledIds = new Set(enrolled.map(p => p.id));
  const available = allPlayers
    .filter(p => !enrolledIds.has(p.id))
    .filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));

  const hasPending = Object.keys(pending).length > 0;

  function getRunningTotal(player) {
    return holes.reduce((sum, h) => {
      const key = `${player.id}_${h}`;
      const val = pending[key] !== undefined ? pending[key] : (scores[player.id]?.[h] || 0);
      return sum + val;
    }, 0);
  }

  function getCellValue(playerId, hole) {
    const key = `${playerId}_${hole}`;
    if (pending[key] !== undefined) return pending[key];
    return scores[playerId]?.[hole] || '';
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link to="/admin/dashboard" className="text-green-700 hover:underline text-sm">← Dashboard</Link>
          <h1 className="text-2xl font-bold text-green-900 mt-1">{tournament.name}</h1>
          <p className="text-sm text-gray-500">{tournament.date} · {tournament.holes} holes · {tournament.format}</p>
        </div>
        <Link to={`/leaderboard/${id}`} className="text-sm text-green-700 hover:underline">View Leaderboard →</Link>
      </div>

      {/* Add player */}
      <div className="bg-white rounded-xl shadow p-4">
        <h2 className="font-semibold text-green-900 mb-3">Players</h2>
        <div className="flex flex-col gap-2 mb-3">
          <input
            type="text"
            placeholder="Search players..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
          />
          <div className="flex gap-2">
            <select
              value={selectedPlayer}
              onChange={e => setSelectedPlayer(e.target.value)}
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
            >
              <option value="">Select player to add...</option>
              {available.map(p => (
                <option key={p.id} value={p.id}>{p.name} {p.handicap > 0 ? `(HCP ${p.handicap})` : ''}</option>
              ))}
            </select>
            <button
              onClick={addPlayer}
              disabled={!selectedPlayer}
              className="bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800 disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {enrolled.map(p => (
            <span key={p.id} className="bg-green-50 text-green-900 border border-green-200 px-3 py-1 rounded-full text-sm flex items-center gap-1">
              {p.name}
              <button onClick={() => removePlayer(p.id)} className="text-red-400 hover:text-red-600 ml-1 font-bold">×</button>
            </span>
          ))}
          {enrolled.length === 0 && <span className="text-gray-400 text-sm">No players added yet.</span>}
        </div>
      </div>

      {/* Unified score grid */}
      {enrolled.length > 0 && (
        <div className="bg-white rounded-xl shadow p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-green-900">Score Entry</h2>
            <div className="flex items-center gap-2">
              {saving && (
                <div className="w-5 h-5 border-2 border-green-900 border-t-transparent rounded-full animate-spin" />
              )}
              <button
                onClick={handleSaveAll}
                disabled={!hasPending || saving}
                className="bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800 disabled:opacity-40"
              >
                Save All
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="border-collapse min-w-max">
              <thead>
                {/* Header: Player | H1..HN | Total */}
                <tr className="bg-green-900 text-white text-sm">
                  <th className="px-3 py-2 text-left font-semibold sticky left-0 bg-green-900 z-10 min-w-[120px]">Player</th>
                  {holes.map(h => (
                    <th key={h} className="px-1 py-2 text-center w-12 font-medium">{h}</th>
                  ))}
                  <th className="px-3 py-2 text-center font-semibold">Total</th>
                </tr>
                {/* Par row */}
                <tr className="bg-green-50 text-sm">
                  <td className="px-3 py-1 font-medium text-gray-600 sticky left-0 bg-green-50">Par</td>
                  {holes.map(h => (
                    <td key={h} className="px-1 py-1 text-center text-xs text-gray-500">{parMap[h] || '—'}</td>
                  ))}
                  <td className="px-3 py-1 text-center text-xs font-semibold text-gray-600">{totalPar || '—'}</td>
                </tr>
              </thead>
              <tbody>
                {enrolled.map(player => {
                  const runningTotal = getRunningTotal(player);
                  return (
                    <tr key={player.id} className="border-t border-gray-100 hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-green-900 text-sm sticky left-0 bg-white">
                        <Link to={`/scorecard/${id}/${player.id}`} className="hover:underline">{player.name}</Link>
                      </td>
                      {holes.map(h => {
                        const key = `${player.id}_${h}`;
                        const val = getCellValue(player.id, h);
                        const par = parMap[h];
                        const hasPendingCell = pending[key] !== undefined;
                        return (
                          <td key={h} className={`px-1 py-1 ${scoreCellBg(val || 0, par)}`}>
                            <input
                              type="number"
                              min="1"
                              max="10"
                              value={val}
                              onChange={e => handleCellChange(player.id, h, e.target.value === '' ? '' : e.target.value)}
                              className={`w-10 border rounded text-center text-sm focus:outline-none min-h-[44px] md:min-h-0 ${
                                hasPendingCell
                                  ? 'border-blue-400 focus:ring-2 focus:ring-blue-400'
                                  : 'border-gray-200 focus:ring-1 focus:ring-green-700'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-center font-bold text-green-900 text-sm">
                        {runningTotal || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
