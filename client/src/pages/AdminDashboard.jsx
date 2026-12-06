import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { patchTournament, deleteTournament, patchPlayer, deletePlayer } from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';

export default function AdminDashboard() {
  const [tournaments, setTournaments] = useState([]);
  const [players, setPlayers] = useState([]);
  const [newPlayer, setNewPlayer] = useState({ name: '', handicap: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Inline edit state for tournaments: { id, name, date } or null
  const [editingTournament, setEditingTournament] = useState(null);
  // Inline edit state for players: { id, name, handicap } or null
  const [editingPlayer, setEditingPlayer] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/tournaments'), api.get('/players')])
      .then(([t, p]) => {
        setTournaments(t.data);
        setPlayers(p.data);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load data.');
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

  async function saveTournamentEdit(e) {
    e.preventDefault();
    try {
      const r = await patchTournament(editingTournament.id, {
        name: editingTournament.name,
        date: editingTournament.date
      });
      setTournaments(prev => prev.map(t => t.id === editingTournament.id ? { ...t, ...r.data } : t));
      setEditingTournament(null);
    } catch (err) {
      alert('Error saving tournament: ' + err.message);
    }
  }

  async function handleDeleteTournament(id) {
    if (!confirm('Delete tournament and all its data?')) return;
    try {
      await deleteTournament(id);
      setTournaments(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      alert('Error deleting tournament: ' + err.message);
    }
  }

  async function savePlayerEdit(e) {
    e.preventDefault();
    try {
      const r = await patchPlayer(editingPlayer.id, {
        name: editingPlayer.name,
        handicap: parseFloat(editingPlayer.handicap)
      });
      setPlayers(prev => prev.map(p => p.id === editingPlayer.id ? { ...p, ...r.data } : p));
      setEditingPlayer(null);
    } catch (err) {
      alert('Error saving player: ' + err.message);
    }
  }

  async function handleDeletePlayer(id) {
    if (!confirm('Delete player?')) return;
    try {
      await deletePlayer(id);
      setPlayers(prev => prev.filter(p => p.id !== id));
    } catch (err) {
      alert('Error deleting player: ' + err.message);
    }
  }

  if (loading) return <Spinner />;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <ErrorBanner message={error} />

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
        <div className="overflow-x-auto">
          <div className="space-y-3 min-w-[480px]">
            {tournaments.map(t => (
              <div key={t.id}>
                {editingTournament?.id === t.id ? (
                  <form onSubmit={saveTournamentEdit} className="flex items-center gap-2 p-3 border border-blue-200 rounded-lg bg-blue-50">
                    <input
                      value={editingTournament.name}
                      onChange={e => setEditingTournament(et => ({ ...et, name: e.target.value }))}
                      className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                      required
                    />
                    <input
                      type="date"
                      value={editingTournament.date}
                      onChange={e => setEditingTournament(et => ({ ...et, date: e.target.value }))}
                      className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                      required
                    />
                    <button type="submit" className="bg-green-900 text-white px-3 py-1 rounded text-sm hover:bg-green-800">Save</button>
                    <button type="button" onClick={() => setEditingTournament(null)} className="text-gray-500 hover:text-gray-700 text-sm px-2 py-1">Cancel</button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between p-3 border border-gray-100 rounded-lg hover:bg-gray-50">
                    <div>
                      <span className="font-semibold text-green-900">{t.name}</span>
                      <span className="text-sm text-gray-400 ml-2">{t.date} · {t.holes}H · {t.format}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        t.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                      }`}>{t.status}</span>
                      <Link to={`/admin/tournament/${t.id}`} className="text-sm text-green-700 hover:underline">Manage</Link>
                      {t.status === 'active'
                        ? <button onClick={() => setStatus(t.id, 'completed')} className="text-xs text-gray-500 hover:text-gray-700 underline">Complete</button>
                        : <button onClick={() => setStatus(t.id, 'active')} className="text-xs text-green-600 hover:text-green-800 underline">Reactivate</button>
                      }
                      <button
                        onClick={() => setEditingTournament({ id: t.id, name: t.name, date: t.date })}
                        className="text-xs text-blue-600 hover:text-blue-800 underline"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        onClick={() => handleDeleteTournament(t.id)}
                        className="text-xs text-red-500 hover:text-red-700 underline"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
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
        <div className="overflow-x-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {players.map(p => (
              <div key={p.id}>
                {editingPlayer?.id === p.id ? (
                  <form onSubmit={savePlayerEdit} className="flex items-center gap-2 p-2 border border-blue-200 rounded-lg bg-blue-50">
                    <input
                      value={editingPlayer.name}
                      onChange={e => setEditingPlayer(ep => ({ ...ep, name: e.target.value }))}
                      className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                      required
                    />
                    <input
                      type="number" min="0" max="54" step="0.1"
                      value={editingPlayer.handicap}
                      onChange={e => setEditingPlayer(ep => ({ ...ep, handicap: e.target.value }))}
                      className="w-16 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                    />
                    <button type="submit" className="bg-green-900 text-white px-2 py-1 rounded text-xs hover:bg-green-800">Save</button>
                    <button type="button" onClick={() => setEditingPlayer(null)} className="text-gray-500 hover:text-gray-700 text-xs px-1 py-1">✕</button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between text-sm bg-gray-50 rounded-lg px-3 py-2">
                    <div>
                      <span className="font-medium">{p.name}</span>
                      {p.handicap > 0 && <span className="text-gray-400 ml-1">HCP {p.handicap}</span>}
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      <button
                        onClick={() => setEditingPlayer({ id: p.id, name: p.name, handicap: p.handicap })}
                        className="text-blue-600 hover:text-blue-800 text-xs"
                      >✏️</button>
                      <button
                        onClick={() => handleDeletePlayer(p.id)}
                        className="text-red-500 hover:text-red-700 text-xs"
                      >🗑️</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
