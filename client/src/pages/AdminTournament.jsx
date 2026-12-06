import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';

export default function AdminTournament() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [allPlayers, setAllPlayers] = useState([]);
  const [scores, setScores] = useState({});
  const [selectedPlayer, setSelectedPlayer] = useState('');
  const [saving, setSaving] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${id}`),
      api.get('/players'),
      api.get(`/tournaments/${id}/scores`)
    ]).then(([tRes, pRes, sRes]) => {
      setTournament(tRes.data);
      setAllPlayers(pRes.data);
      const scoreMap = {};
      sRes.data.forEach(s => {
        if (!scoreMap[s.player_id]) scoreMap[s.player_id] = {};
        scoreMap[s.player_id][s.hole] = s.strokes;
      });
      setScores(scoreMap);
      setLoading(false);
    });
  }, [id]);

  async function addPlayer() {
    if (!selectedPlayer) return;
    await api.post(`/tournaments/${id}/players`, { player_id: Number(selectedPlayer) });
    const tRes = await api.get(`/tournaments/${id}`);
    setTournament(tRes.data);
    setSelectedPlayer('');
  }

  async function removePlayer(playerId) {
    if (!confirm('Remove player from tournament?')) return;
    await api.delete(`/tournaments/${id}/players/${playerId}`);
    const tRes = await api.get(`/tournaments/${id}`);
    setTournament(tRes.data);
  }

  async function saveScore(playerId, hole, strokes) {
    if (!strokes || strokes < 1) return;
    const key = `${playerId}-${hole}`;
    setSaving(s => ({ ...s, [key]: true }));
    try {
      await api.post(`/tournaments/${id}/scores`, { player_id: playerId, hole, strokes: Number(strokes) });
      setScores(prev => ({ ...prev, [playerId]: { ...(prev[playerId] || {}), [hole]: Number(strokes) } }));
    } finally {
      setSaving(s => { const n = { ...s }; delete n[key]; return n; });
    }
  }

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;
  if (!tournament) return <div className="text-center py-12 text-red-500">Tournament not found.</div>;

  const holes = Array.from({ length: tournament.holes }, (_, i) => i + 1);
  const parMap = {};
  (tournament.pars || []).forEach(p => { parMap[p.hole] = p.par; });

  const enrolled = tournament.players || [];
  const enrolledIds = new Set(enrolled.map(p => p.id));
  const available = allPlayers.filter(p => !enrolledIds.has(p.id));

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
        <div className="flex gap-2 mb-3">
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
          <button onClick={addPlayer} disabled={!selectedPlayer} className="bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800 disabled:opacity-40">Add</button>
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

      {/* Score entry */}
      {enrolled.map(player => (
        <div key={player.id} className="bg-white rounded-xl shadow p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-green-900">{player.name}</h3>
            <Link to={`/scorecard/${id}/${player.id}`} className="text-xs text-green-700 hover:underline">View Scorecard</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max">
              <thead>
                <tr className="bg-gray-50">
                  <td className="px-2 py-1 text-xs text-gray-500 font-medium">Hole</td>
                  {holes.map(h => (
                    <td key={h} className="px-1 py-1 text-center text-xs text-gray-500 w-10">{h}</td>
                  ))}
                </tr>
                <tr className="bg-green-50">
                  <td className="px-2 py-1 text-xs text-gray-500">Par</td>
                  {holes.map(h => (
                    <td key={h} className="px-1 py-1 text-center text-xs text-gray-500">{parMap[h] || '—'}</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-2 py-1 text-xs font-medium text-gray-700">Score</td>
                  {holes.map(h => {
                    const key = `${player.id}-${h}`;
                    return (
                      <td key={h} className="px-1 py-1">
                        <input
                          type="number" min="1" max="15"
                          value={scores[player.id]?.[h] || ''}
                          onChange={e => saveScore(player.id, h, e.target.value)}
                          className={`w-10 border rounded px-1 py-1 text-center text-sm focus:outline-none focus:ring-1 focus:ring-green-700 ${
                            saving[key] ? 'bg-yellow-50' : ''
                          } ${
                            scores[player.id]?.[h] && parMap[h]
                              ? scores[player.id][h] < parMap[h] ? 'text-red-600 font-bold'
                              : scores[player.id][h] === parMap[h] ? 'text-gray-800'
                              : 'text-gray-400'
                              : ''
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
