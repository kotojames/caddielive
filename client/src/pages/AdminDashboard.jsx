import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

export default function AdminDashboard() {
  const [tournaments, setTournaments] = useState([]);
  const [players, setPlayers] = useState([]);
  const [newPlayer, setNewPlayer] = useState({ name: '', handicap: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/tournaments'), api.get('/players')]).then(([t, p]) => {
      setTournaments(t.data);
      setPlayers(p.data);
      setLoading(false);
    });
  }, []);

  async function addPlayer(e) {
    e.preventDefault();
    try {
      const r = await api.post('/players', newPlayer);
      setPlayers(prev => [...prev, r.data]);
      setNewPlayer({ name: '', handicap: 0 });
    } catch (err) {
      alert('Error: ' + err.message);
    }
  }

  async function setStatus(id, status) {
    await api.patch(`/tournaments/${id}/status`, { status });
    setTournaments(prev => prev.map(t => t.id === id ? { ...t, status } : t));
  }

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-green-900">Admin Dashboard</h1>
        <Link to="/admin/tournament/new" className="bg-gold-500 text-white px-4 py-2 rounded-lg hover:bg-gold-400 font-semibold transition-colors">
          + New Tournament
        </Link>
      </div>

      {/* Tournaments */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold text-green-900 mb-4">Tournaments</h2>
        {tournaments.length === 0 && <p className="text-gray-400">No tournaments yet.</p>}
        <div className="space-y-3">
          {tournaments.map(t => (
            <div key={t.id} className="flex items-center justify-between p-3 border border-gray-100 rounded-lg hover:bg-gray-50">
              <div>
                <span className="font-semibold text-green-900">{t.name}</span>
                <span className="text-sm text-gray-400 ml-2">{t.date} · {t.holes}H · {t.format}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs px-2 py-1 rounded-full ${
                  t.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                }`}>{t.status}</span>
                <Link to={`/admin/tournament/${t.id}`} className="text-sm text-green-700 hover:underline">Manage</Link>
                {t.status === 'active'
                  ? <button onClick={() => setStatus(t.id, 'completed')} className="text-xs text-gray-500 hover:text-gray-700 underline">Complete</button>
                  : <button onClick={() => setStatus(t.id, 'active')} className="text-xs text-green-600 hover:text-green-800 underline">Reactivate</button>
                }
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Players */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold text-green-900 mb-4">Players ({players.length})</h2>
        <form onSubmit={addPlayer} className="flex gap-2 mb-4">
          <input
            value={newPlayer.name}
            onChange={e => setNewPlayer(p => ({ ...p, name: e.target.value }))}
            placeholder="Player name"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
            required
          />
          <input
            type="number" min="0" max="54" step="0.1"
            value={newPlayer.handicap}
            onChange={e => setNewPlayer(p => ({ ...p, handicap: parseFloat(e.target.value) }))}
            placeholder="HCP"
            className="w-20 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
          />
          <button type="submit" className="bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800">Add</button>
        </form>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {players.map(p => (
            <div key={p.id} className="text-sm bg-gray-50 rounded-lg px-3 py-2">
              <span className="font-medium">{p.name}</span>
              {p.handicap > 0 && <span className="text-gray-400 ml-1">HCP {p.handicap}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
