import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, {
  getTournamentAdmin,
  patchTournament,
  deleteTournament,
  lockTournament,
  patchPlayer,
  deletePlayer,
  lockPlayer,
  getScorers,
  createScorer,
  presetThreeScorers,
  patchScorer,
  lockScorer,
  deleteScorer,
  getAdmins,
  createAdmin,
  updateAdmin,
  deleteAdmin,
} from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';
import { COUNTRIES, formatHandicap } from '../utils/golf';

const HOLE_PRESETS = [
  { label: '1-3 (Front-9) 10-12 (Back-9)', holes: [1, 2, 3] },
  { label: '4-6 (Front-9) 13-15 (Back-9)', holes: [4, 5, 6] },
  { label: '7-9 (Front-9) 16-18 (Back-9)', holes: [7, 8, 9] },
  { label: 'All (1-9,10-18)', holes: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
];

function HoleSelector({ selected, onChange }) {
  function toggle(h) {
    if (selected.includes(h)) {
      onChange(selected.filter(x => x !== h));
    } else {
      onChange([...selected, h].sort((a, b) => a - b));
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {HOLE_PRESETS.map(pr => (
          <button
            key={pr.label}
            type="button"
            onClick={() => onChange(pr.holes)}
            className="text-[12px] px-2.5 py-1 rounded-full border border-gray-200 bg-white hover:bg-gray-100 text-gray-500"
          >
            {pr.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => {
          const active = selected.includes(h);
          return (
            <button
              key={h}
              type="button"
              onClick={() => toggle(h)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                active ? 'text-gray-900 border-transparent' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-100'
              }`}
              style={active ? { backgroundColor: '#25a52a', color: 'white' } : {}}
              title={`Front ${h} & Back ${h + 9}`}
            >
              H{h} / H{h + 9}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GenderTabs({ players, genderFilter, setGenderFilter }) {
  const men = players.filter(p => p.gender !== 'female').length;
  const ladies = players.filter(p => p.gender === 'female').length;
  return (
    <div className="flex items-center gap-2 mb-3 flex-wrap">
      {[
        ['all', `All (${players.length})`, null],
        ['male', `Men (${men})`, '#538a8d'],
        ['female', `Ladies (${ladies})`, '#e879a0'],
      ].map(([val, label, color]) => (
        <button
          key={val}
          onClick={() => setGenderFilter(val)}
          className="px-3 py-1 rounded-full text-xs border transition-colors"
          style={
            genderFilter === val
              ? { backgroundColor: color || '#3c8597', color: 'white', borderColor: color || '#4b5563' }
              : { borderColor: '#404040', backgroundColor: '#428b9d', color: '#d1d5db' }
          }
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export default function AdminDashboard() {
  const [tournaments, setTournaments] = useState([]);
  const [players, setPlayers] = useState([]);
  const [scorers, setScorers] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [newAdminForm, setNewAdminForm] = useState({ name: '', username: '', password: '' });
  const [editingAdmin, setEditingAdmin] = useState(null);

  const [newPlayer, setNewPlayer] = useState({ name: '', handicap: '', gender: 'male', country: 'UG', handicap_type: 'subtract' });
  const [newScorer, setNewScorer] = useState({ name: '', username: '', pin: '', assignedHoles: [1, 2, 3] });

  const [playerSearch, setPlayerSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState('all');
  const [tournamentSearch, setTournamentSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [editingTournament, setEditingTournament] = useState(null);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [hcpEdit, setHcpEdit] = useState(null); // { id, value } — inline handicap quick-update
  const [editingScorer, setEditingScorer] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/tournaments'), api.get('/players'), getScorers(), getAdmins()])
      .then(([t, p, s, a]) => {
        setTournaments(t.data);
        setPlayers(p.data);
        setScorers(s.data);
        setAdmins(a.data);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load admin data.');
        setLoading(false);
      });
  }, []);

  // ── Scorer actions ──
  async function handleAddScorer(e) {
    e.preventDefault();
    try {
      const r = await createScorer(newScorer);
      setScorers(prev => [...prev, r.data]);
      setNewScorer({ name: '', username: '', pin: '', assignedHoles: [1, 2, 3] });
    } catch (err) {
      alert('Error: ' + (err.response?.data?.error || err.message));
    }
  }

  async function handlePresetThree() {
    try {
      const r = await presetThreeScorers();
      setScorers(r.data);
    } catch (err) {
      alert('Error creating preset scorers: ' + (err.response?.data?.error || err.message));
    }
  }

  async function handleToggleScorerLock(s) {
    try {
      const r = await lockScorer(s.id, !s.isLocked);
      setScorers(prev => prev.map(x => (x.id === s.id ? r.data : x)));
    } catch (err) {
      alert('Error updating scorer lock: ' + err.message);
    }
  }

  async function handleSaveScorerEdit(e) {
    e.preventDefault();
    try {
      const r = await patchScorer(editingScorer.id, {
        name: editingScorer.name,
        username: editingScorer.username,
        pin: editingScorer.pin,
        assignedHoles: editingScorer.assignedHoles,
      });
      setScorers(prev => prev.map(x => (x.id === editingScorer.id ? r.data : x)));
      setEditingScorer(null);
    } catch (err) {
      alert('Error saving scorer: ' + (err.response?.data?.error || err.message));
    }
  }

  async function handleDeleteScorer(id) {
    if (!confirm('Delete this scorer account?')) return;
    await deleteScorer(id);
    setScorers(prev => prev.filter(x => x.id !== id));
  }

  // ── Player actions ──
  async function addPlayer(e) {
    e.preventDefault();
    try {
      const r = await api.post('/players', { ...newPlayer, handicap: parseFloat(newPlayer.handicap) || 0 });
      setPlayers(prev => [...prev, r.data]);
      setNewPlayer({ name: '', handicap: '', gender: 'male', country: 'UG', handicap_type: 'subtract' });
    } catch (err) {
      alert('Error: ' + (err.response?.data?.error || err.message));
    }
  }

  async function handleTogglePlayerLock(p) {
    try {
      const r = await lockPlayer(p.id, !p.is_locked);
      setPlayers(prev => prev.map(x => (x.id === p.id ? r.data : x)));
    } catch (err) {
      alert('Error updating player lock: ' + err.message);
    }
  }

  // ── Tournament actions ──
  async function setStatus(id, status) {
    await api.patch(`/tournaments/${id}/status`, { status });
    setTournaments(prev => prev.map(t => (t.id === id ? { ...t, status } : t)));
  }

  async function handleToggleTournamentLock(t) {
    try {
      const r = await lockTournament(t.id, !t.scores_locked);
      setTournaments(prev => prev.map(x => (x.id === t.id ? { ...x, ...r.data } : x)));
    } catch (err) {
      alert('Error toggling tournament lock: ' + err.message);
    }
  }

  async function startTournamentEdit(t) {
    try {
      const res = await getTournamentAdmin(t.id);
      const data = res.data;
      setEditingTournament({
        id: data.id,
        name: data.name,
        date: data.date,
        format: data.format || 'stroke',
                scoring_freq: data.scoring_freq || 'Hole-by-Hole',
        sponsorsText: (data.sponsors || []).map(s => (typeof s === 'string' ? s : s.name)).join(', '),
        marker_pin: data.marker_pin || '',
      });
    } catch {
      setEditingTournament({
        id: t.id,
        name: t.name,
        date: t.date,
        format: t.format || 'stroke',
                scoring_freq: t.scoring_freq || 'Hole-by-Hole',
        sponsorsText: (t.sponsors || []).map(s => (typeof s === 'string' ? s : s.name)).join(', '),
        marker_pin: '',
      });
    }
  }

  async function saveTournamentEdit(e) {
    e.preventDefault();
    try {
      const sponsors = editingTournament.sponsorsText
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .map(name => ({ name }));

      const r = await patchTournament(editingTournament.id, {
        name: editingTournament.name,
        date: editingTournament.date,
        format: editingTournament.format,
                scoring_freq: editingTournament.scoring_freq,
        sponsors,
        marker_pin: editingTournament.marker_pin || null,
      });
      setTournaments(prev => prev.map(t => (t.id === editingTournament.id ? { ...t, ...r.data } : t)));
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
        handicap: parseFloat(editingPlayer.handicap) || 0,
        gender: editingPlayer.gender || 'male',
        country: editingPlayer.country || 'UG',
        handicap_type: editingPlayer.handicap_type || 'subtract',
      });
      setPlayers(prev => prev.map(p => (p.id === editingPlayer.id ? { ...p, ...r.data } : p)));
      setEditingPlayer(null);
    } catch (err) {
      alert('Error saving player: ' + err.message);
    }
  }

  async function handleDeletePlayer(id) {
    if (!confirm('Delete player and all their scores?')) return;
    try {
      await deletePlayer(id);
      setPlayers(prev => prev.filter(p => p.id !== id));
    } catch (err) {
      alert('Error deleting player: ' + err.message);
    }
  }

  async function handleQuickHcpSave(id, value) {
    const hcp = parseFloat(value);
    if (isNaN(hcp) || hcp < -10 || hcp > 54) {
      alert('Handicap must be between -10 and 54');
      return;
    }
    try {
      const r = await patchPlayer(id, { handicap: hcp });
      setPlayers(prev => prev.map(p => p.id === id ? { ...p, ...r.data } : p));
      setHcpEdit(null);
    } catch (err) {
      alert('Error updating handicap: ' + err.message);
    }
  }

  if (loading) return <Spinner />;

  const filteredPlayers = players.filter(p => {
    const matchSearch = p.name.toLowerCase().includes(playerSearch.toLowerCase());
    const matchGender =
      genderFilter === 'all' ||
      p.gender === genderFilter ||
      (!p.gender && genderFilter === 'male');
    return matchSearch && matchGender;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-8" style={{ colorScheme: "light" }}>
      <ErrorBanner message={error} />

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 font-medium"
          >
            ← Back
          </Link>
          <h1 className="text-2xl font-semibold tracking-wide" style={{ color: '#25a52a' }}>
            Admin Dashboard
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/scorer"
            className="px-4 py-2 rounded-xl text-sm font-medium border border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-100"
          >
            Scorer Portal
          </Link>
          <Link
            to="/admin/tournament/new"
            className="text-gray-900 px-4 py-2 rounded-xl text-sm font-medium transition-opacity hover:opacity-90"
            style={{ backgroundColor: '#25a52a' }}
          >
            + New Tournament
          </Link>
        </div>
      </div>

      {/* ── Scorers Management ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 text-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-medium text-gray-900">
              Course Scorers <span className="text-gray-400 text-sm">({scorers.length})</span>
            </h2>
            <p className="text-xs text-gray-400">
              Scorers can only enter scores for their assigned Front 9 &amp; Back 9 holes on already-enrolled players.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePresetThree}
            className="text-xs px-3 py-2 rounded-xl border border-teal-300 bg-teal-50 text-teal-700 font-medium hover:bg-teal-100"
          >
            Quick Setup: 3 Scorers (1-3 / 4-6 / 7-9)
          </button>
        </div>

        {/* Add Scorer Form */}
        <form onSubmit={handleAddScorer} className="border border-gray-200 rounded-2xl p-4 mb-5 bg-gray-50 space-y-3">
          <div className="text-xs tracking-widest uppercase font-medium" style={{ color: '#25a52a' }}>
            Add Scorer Account
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={newScorer.name}
              onChange={e => setNewScorer(s => ({ ...s, name: e.target.value }))}
              placeholder="Account Name"
              className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
              required
            />
            <input
              value={newScorer.username}
              onChange={e => setNewScorer(s => ({ ...s, username: e.target.value }))}
              placeholder="Username"
              className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
              required
            />
            <input
              value={newScorer.pin}
              onChange={e => setNewScorer(s => ({ ...s, pin: e.target.value }))}
              placeholder="Password"
              className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
              required
            />
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1.5">Assigned Holes</div>
            <HoleSelector
              selected={newScorer.assignedHoles}
              onChange={holes => setNewScorer(s => ({ ...s, assignedHoles: holes }))}
            />
          </div>
          <button
            type="submit"
            className="text-gray-900 px-4 py-2 rounded-xl text-xs font-medium uppercase tracking-wider"
            style={{ backgroundColor: '#a1cfd0' }}
          >
            Add Scorer
          </button>
        </form>

        {/* Scorers List */}
        {scorers.length === 0 ? (
          <p className="text-sm text-gray-400">
            No scorers yet. Click <strong>Quick Setup: 3 Scorers</strong> above to create Scorer 1 (1–3 &amp; 10–12), Scorer 2 (4–6 &amp; 13–15), and Scorer 3 (7–9 &amp; 16–18).
          </p>
        ) : (
          <div className="space-y-2">
            {scorers.map(s => (
              <div key={s.id}>
                {editingScorer?.id === s.id ? (
                  <form onSubmit={handleSaveScorerEdit} className="p-4 border border-teal-300 rounded-xl bg-gray-50 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        value={editingScorer.name}
                        onChange={e => setEditingScorer(es => ({ ...es, name: e.target.value }))}
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-900"
                        required
                      />
                      <input
                        value={editingScorer.username}
                        onChange={e => setEditingScorer(es => ({ ...es, username: e.target.value }))}
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-900"
                        required
                      />
                      <input
                        value={editingScorer.pin}
                        onChange={e => setEditingScorer(es => ({ ...es, pin: e.target.value }))}
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-900"
                        required
                      />
                    </div>
                    <HoleSelector
                      selected={editingScorer.assignedHoles}
                      onChange={holes => setEditingScorer(es => ({ ...es, assignedHoles: holes }))}
                    />
                    <div className="flex gap-2">
                      <button type="submit" className="text-gray-900 px-3 py-1.5 rounded-lg text-xs" style={{ backgroundColor: '#25a52a' }}>
                        Save
                      </button>
                      <button type="button" onClick={() => setEditingScorer(null)} className="text-gray-400 hover:text-gray-700 text-xs px-2">
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className={`flex flex-wrap items-center justify-between gap-2 p-3 border rounded-xl ${
                    s.isLocked ? 'border-red-500/40 bg-red-50' : 'border-gray-200 bg-gray-50'
                  }`}>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm text-gray-900">{s.name}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-gray-50 border border-gray-200 text-gray-500">
                          @{s.username} · PIN: {s.pin}
                        </span>
                        {s.isLocked && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-medium">
                            Locked
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        Front: <strong className="text-gray-700">{s.assignedHoles.join(', ')}</strong> · Back: <strong className="text-gray-700">{s.assignedHoles.map(h => h + 9).join(', ')}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleScorerLock(s)}
                        className={`text-xs px-3 py-1.5 rounded-lg font-medium border ${
                          s.isLocked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                            : 'bg-amber-50 border-amber-300 text-amber-700'
                        }`}
                      >
                        {s.isLocked ? 'Unlock' : 'Lock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingScorer({ ...s })}
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-sky-700 hover:bg-gray-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteScorer(s.id)}
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Tournaments ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 text-gray-800">
        <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
          <h2 className="text-lg font-medium text-gray-900">Tournaments</h2>
          <div className="relative">
            <input
              type="text"
              value={tournamentSearch}
              onChange={e => setTournamentSearch(e.target.value)}
              placeholder="Search tournaments…"
              className="pl-3 pr-8 py-1.5 border border-gray-200 rounded-lg text-sm bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
            />
            {tournamentSearch && (
              <button
                onClick={() => setTournamentSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {tournaments.length === 0 && <p className="text-gray-400 text-sm">No tournaments yet.</p>}

        <div className="space-y-2">
          {tournaments
            .filter(
              t =>
                t.name.toLowerCase().includes(tournamentSearch.toLowerCase()) ||
                (t.date || '').includes(tournamentSearch)
            )
            .map(t => (
              <div key={t.id}>
                {editingTournament?.id === t.id ? (
                  <form onSubmit={saveTournamentEdit} className="p-4 border border-teal-300 rounded-xl bg-gray-50 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        value={editingTournament.name}
                        onChange={e => setEditingTournament(et => ({ ...et, name: e.target.value }))}
                        placeholder="Tournament name"
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-800 placeholder-gray-400"
                        required
                      />
                      <input
                        type="date"
                        value={editingTournament.date}
                        onChange={e => setEditingTournament(et => ({ ...et, date: e.target.value }))}
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-900"
                        required
                      />
                      <select
                        value={editingTournament.format}
                        onChange={e => setEditingTournament(et => ({ ...et, format: e.target.value }))}
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-900"
                      >
                        <option value="stroke">Stroke Play</option>
                        <option value="stableford">Stableford</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={editingTournament.scoring_freq}
                        onChange={e => setEditingTournament(et => ({ ...et, scoring_freq: e.target.value }))}
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-900"
                      >
                        <option value="Hole-by-Hole">Hole-by-Hole</option>
                        <option value="Three Holes">Three Holes</option>
                        <option value="Per Round">Per Round</option>
                      </select>
                      <input
                        value={editingTournament.marker_pin}
                        onChange={e => setEditingTournament(et => ({ ...et, marker_pin: e.target.value }))}
                        placeholder="Marker PIN"
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-800 placeholder-gray-400"
                      />
                      <input
                        value={editingTournament.sponsorsText}
                        onChange={e => setEditingTournament(et => ({ ...et, sponsorsText: e.target.value }))}
                        placeholder="Sponsors (comma-sep)"
                        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white text-gray-800 placeholder-gray-400"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="text-gray-900 px-4 py-1.5 rounded-lg text-xs font-medium"
                        style={{ backgroundColor: '#25a52a' }}
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTournament(null)}
                        className="text-gray-400 hover:text-gray-700 text-xs px-3 py-1.5"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 border border-gray-200 rounded-xl bg-gray-50 hover:bg-gray-50 transition-colors">
                    <div>
                      <span className="font-medium text-gray-900">{t.name}</span>
                      <span className="text-xs text-gray-400 ml-2">
                        {t.date} · {t.holes}H · {t.format} · {t.player_count ?? 0} players
                      </span>
                      {t.scores_locked && (
                        <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
                          Scores Locked
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                          t.status === 'active' ? 'text-gray-900' : 'bg-gray-50 text-gray-500'
                        }`}
                        style={t.status === 'active' ? { backgroundColor: '#25a52a' } : {}}
                      >
                        {t.status === 'active' ? 'Live' : 'Done'}
                      </span>
                      <Link to={`/admin/tournament/${t.id}`} className="text-sm hover:underline font-medium" style={{ color: '#25a52a' }}>
                        Manage
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleToggleTournamentLock(t)}
                        className="text-xs px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                        title={t.scores_locked ? 'Unlock scoring' : 'Lock scoring for scorers'}
                      >
                        {t.scores_locked ? 'Unlock' : 'Lock'}
                      </button>
                      {t.status === 'active' ? (
                        <button onClick={() => setStatus(t.id, 'completed')} className="text-xs text-gray-400 hover:text-gray-700 underline">
                          Complete
                        </button>
                      ) : (
                        <button onClick={() => setStatus(t.id, 'active')} className="text-xs hover:underline" style={{ color: '#25a52a' }}>
                          Reactivate
                        </button>
                      )}
                      <button onClick={() => startTournamentEdit(t)} className="text-xs text-sky-700 hover:underline px-1">
                        Edit
                      </button>
                      <button onClick={() => handleDeleteTournament(t.id)} className="text-xs text-red-600 hover:underline px-1">
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>

      {/* ── Players ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 text-gray-800">
        <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
          <h2 className="text-lg font-medium text-gray-900">
            Players <span className="text-gray-400 text-sm">({players.length})</span>
          </h2>
          <div className="relative">
            <input
              type="text"
              value={playerSearch}
              onChange={e => setPlayerSearch(e.target.value)}
              placeholder="Search players…"
              className="pl-3 pr-8 py-1.5 border border-gray-200 rounded-lg text-sm bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#25a52a' }}
            />
            {playerSearch && (
              <button
                onClick={() => setPlayerSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Add player form */}
        <div className="border border-gray-200 rounded-2xl p-4 mb-5 bg-gray-50">
          <p className="text-xs tracking-widest uppercase mb-3 font-medium" style={{ color: '#25a52a' }}>
            Add New Player
          </p>
          <form onSubmit={addPlayer}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <input
                value={newPlayer.name}
                onChange={e => setNewPlayer(p => ({ ...p, name: e.target.value }))}
                placeholder="Full name"
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2"
                style={{ '--tw-ring-color': '#25a52a' }}
                required
              />
              <div className="flex gap-1">
                <input
                  type="number"
                  min="0"
                  max="54"
                  step="0.1"
                  value={newPlayer.handicap}
                  onChange={e => setNewPlayer(p => ({ ...p, handicap: e.target.value }))}
                  placeholder="Handicap"
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2"
                  style={{ '--tw-ring-color': '#25a52a' }}
                />
                {/* − subtract (normal) or + add (penalty) toggle */}
                <div className="flex rounded-xl border border-gray-200 overflow-hidden text-xs shrink-0">
                  <button
                    type="button"
                    title="Handicap subtracted from score (normal)"
                    onClick={() => setNewPlayer(p => ({ ...p, handicap_type: 'subtract' }))}
                    className="px-2.5 py-1 font-bold transition-colors"
                    style={newPlayer.handicap_type !== 'add'
                      ? { backgroundColor: '#25a52a', color: 'white' }
                      : { color: '#6b7280', backgroundColor: 'white' }}
                  >−</button>
                  <button
                    type="button"
                    title="Handicap added to score (penalty)"
                    onClick={() => setNewPlayer(p => ({ ...p, handicap_type: 'add' }))}
                    className="px-2.5 py-1 font-bold transition-colors"
                    style={newPlayer.handicap_type === 'add'
                      ? { backgroundColor: '#dc2626', color: 'white' }
                      : { color: '#6b7280', backgroundColor: 'white' }}
                  >+</button>
                </div>
              </div>
              <select
                value={newPlayer.country}
                onChange={e => setNewPlayer(p => ({ ...p, country: e.target.value }))}
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-900"
              >
                {COUNTRIES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-3 mb-4">
              <button
                type="button"
                onClick={() => setNewPlayer(p => ({ ...p, gender: 'male' }))}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 text-sm transition-all"
                style={
                  newPlayer.gender === 'male'
                    ? { borderColor: 'white', backgroundColor: 'rgba(23, 25, 25, 0.18)', color: '#445254' }
                    : { borderColor: '#404040', backgroundColor: '#000000', color: '#9ca3af' }
                }
              >
                <span>Male</span>
              </button>
              <button
                type="button"
                onClick={() => setNewPlayer(p => ({ ...p, gender: 'female' }))}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 text-sm transition-all"
                style={
                  newPlayer.gender === 'female'
                    ? { borderColor: '', backgroundColor: 'rgba(30, 53, 67, 0.18)', color: '#3b393a' }
                    : { borderColor: '#404040', backgroundColor: '#000000', color: '#9ca3af' }
                }
              >
                <span>Female</span>
              </button>
            </div>

            <button
              type="submit"
              className="w-full text-gray-900 py-2.5 rounded-xl text-sm tracking-wider uppercase font-medium transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#25a52a' }}
            >
              + Add {newPlayer.gender === 'female' ? 'Lady' : 'Male'} Player
            </button>
          </form>
        </div>

        <GenderTabs players={players} genderFilter={genderFilter} setGenderFilter={setGenderFilter} />

        {filteredPlayers.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6">No players found.</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {filteredPlayers.map(p => (
            <div key={p.id}>
              {editingPlayer?.id === p.id ? (
                <form onSubmit={savePlayerEdit} className="flex flex-wrap items-center gap-2 p-3 border border-teal-300 rounded-xl bg-gray-50">
                  <input
                    value={editingPlayer.name}
                    onChange={e => setEditingPlayer(ep => ({ ...ep, name: e.target.value }))}
                    className="flex-1 min-w-[100px] border border-gray-200 rounded-lg px-2 py-1 text-sm bg-white text-gray-900"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    max="54"
                    step="0.1"
                    value={editingPlayer.handicap}
                    onChange={e => setEditingPlayer(ep => ({ ...ep, handicap: e.target.value }))}
                    className="w-14 border border-gray-200 rounded-lg px-2 py-1 text-sm bg-white text-gray-900"
                    placeholder="HCP"
                  />
                  {/* −/+ toggle for edit form */}
                  <div className="flex rounded border border-gray-200 overflow-hidden text-xs">
                    <button type="button"
                      title="Subtract handicap (normal)"
                      onClick={() => setEditingPlayer(ep => ({ ...ep, handicap_type: 'subtract' }))}
                      className="px-1.5 py-1 font-bold transition-colors"
                      style={(editingPlayer.handicap_type || 'subtract') !== 'add'
                        ? { backgroundColor: '#25a52a', color: 'white' }
                        : { color: '#6b7280', backgroundColor: 'white' }}>−</button>
                    <button type="button"
                      title="Add handicap (penalty)"
                      onClick={() => setEditingPlayer(ep => ({ ...ep, handicap_type: 'add' }))}
                      className="px-1.5 py-1 font-bold transition-colors"
                      style={(editingPlayer.handicap_type || 'subtract') === 'add'
                        ? { backgroundColor: '#dc2626', color: 'white' }
                        : { color: '#6b7280', backgroundColor: 'white' }}>+</button>
                  </div>
                  <select
                    value={editingPlayer.country}
                    onChange={e => setEditingPlayer(ep => ({ ...ep, country: e.target.value }))}
                    className="border border-gray-200 rounded-lg px-2 py-1 text-xs bg-white text-gray-900"
                  >
                    {COUNTRIES.map(c => (
                      <option key={c.code} value={c.code}>{c.code}</option>
                    ))}
                  </select>
                  <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs bg-white">
                    <button
                      type="button"
                      onClick={() => setEditingPlayer(ep => ({ ...ep, gender: 'male' }))}
                      className="px-2 py-1"
                      style={editingPlayer.gender === 'male' ? { backgroundColor: '#25a52a', color: 'white' } : { color: '#9ca3af' }}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPlayer(ep => ({ ...ep, gender: 'female' }))}
                      className="px-2 py-1"
                      style={editingPlayer.gender === 'female' ? { backgroundColor: '#e879a0', color: 'white' } : { color: '#9ca3af' }}
                    >
                      F
                    </button>
                  </div>
                  <button type="submit" className="text-gray-900 px-3 py-1 rounded-lg text-xs" style={{ backgroundColor: '#25a52a' }}>
                    Save
                  </button>
                  <button type="button" onClick={() => setEditingPlayer(null)} className="text-gray-400 hover:text-gray-700 text-xs px-1">
                    Cancel
                  </button>
                </form>
              ) : (
                <div className={`flex items-center justify-between rounded-xl px-3 py-2.5 border transition-colors ${
                  p.is_locked ? 'bg-red-50 border-red-500/40' : 'bg-gray-50 border-gray-200 hover:border-gray-200'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-gray-200 text-gray-500 font-semibold">
                      {(p.country || 'UG').toUpperCase()}
                    </span>
                    <div>
                      <span className="font-medium text-sm text-gray-900">{p.name}</span>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span
                          className="text-xs px-2 py-0.5 rounded-full"
                          style={
                            p.gender === 'female'
                              ? { backgroundColor: 'rgba(20, 20, 24, 0.2)', color: '#6496a0' }
                              : { backgroundColor: 'rgba(14, 165, 233, 0.2)', color: '#266b8c' }
                          }
                        >
                          {p.gender === 'female' ? 'Ladies' : 'Men'}
                        </span>
                        {hcpEdit?.id === p.id ? (
                          <>
                            <input
                              type="number"
                              min="-10"
                              max="54"
                              step="0.1"
                              value={hcpEdit.value}
                              onChange={e => setHcpEdit(h => ({ ...h, value: e.target.value }))}
                              className="w-[60px] border border-gray-200 rounded-lg px-1.5 py-0.5 text-xs bg-white text-gray-900"
                            />
                            <button
                              type="button"
                              onClick={() => handleQuickHcpSave(p.id, hcpEdit.value)}
                              className="text-xs px-1"
                              title="Save handicap"
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              onClick={() => setHcpEdit(null)}
                              className="text-xs px-1"
                              title="Cancel"
                            >
                              ×
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-xs text-gray-400">
                              HCP {formatHandicap(p.handicap ?? 0)}
                              {p.handicap_type === 'add' && (
                                <span className="ml-1 text-[10px] px-1 py-0.5 rounded bg-red-50 text-red-600 font-medium">+added</span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => setHcpEdit({ id: p.id, value: p.handicap ?? 0 })}
                              className="text-xs text-sky-700 hover:text-blue-700 px-0.5"
                              title="Change handicap"
                            >
                              ✏️
                            </button>
                          </>
                        )}
                        {p.is_locked ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600 font-medium">
                            Locked
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTogglePlayerLock(p)}
                      className="text-xs px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                      title={p.is_locked ? 'Unlock player scoring' : 'Lock player scoring'}
                    >
                      {p.is_locked ? 'Unlock' : 'Lock'}
                    </button>
                    <button
                      onClick={() =>
                        setEditingPlayer({
                          id: p.id,
                          name: p.name,
                          handicap: p.handicap,
                          gender: p.gender || 'male',
                          country: p.country || 'UG',
                          handicap_type: p.handicap_type || 'subtract',
                        })
                      }
                      className="text-sky-700 hover:underline text-xs px-1"
                    >
                      Edit
                    </button>
                    <button onClick={() => handleDeletePlayer(p.id)} className="text-red-600 hover:underline text-xs px-1">
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ── Admin Accounts ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-light tracking-wide text-gray-700">Admin Accounts</h2>
            <p className="text-xs text-gray-400 mt-0.5">Each admin can log in independently with their own credentials.</p>
          </div>
        </div>

        {/* Add admin form */}
        <div className="border border-gray-100 rounded-2xl p-4 mb-5" style={{ backgroundColor: '#f8fdfd' }}>
          <p className="text-xs font-light tracking-widest uppercase mb-3" style={{ color: '#25a52a' }}>Add New Admin</p>
          <form onSubmit={async e => {
            e.preventDefault();
            try {
              const r = await createAdmin(newAdminForm);
              setAdmins(prev => [...prev, r.data]);
              setNewAdminForm({ name: '', username: '', password: '' });
            } catch (err) {
              alert(err.response?.data?.error || err.message);
            }
          }}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
              <input
                value={newAdminForm.name}
                onChange={e => setNewAdminForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Full name"
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-light focus:outline-none focus:ring-2"
                required
              />
              <input
                value={newAdminForm.username}
                onChange={e => setNewAdminForm(f => ({ ...f, username: e.target.value }))}
                placeholder="Username"
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-light focus:outline-none focus:ring-2"
                required
              />
              <input
                type="password"
                value={newAdminForm.password}
                onChange={e => setNewAdminForm(f => ({ ...f, password: e.target.value }))}
                placeholder="Password (min 6 chars)"
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-light focus:outline-none focus:ring-2"
                required
              />
            </div>
            <button type="submit"
              className="text-white px-6 py-2.5 rounded-xl text-sm font-light tracking-wider uppercase transition-opacity hover:opacity-80"
              style={{ backgroundColor: '#25a52a' }}>
              + Add Admin
            </button>
          </form>
        </div>

        {/* Admin list */}
        <div className="space-y-2">
          {admins.map(a => (
            <div key={a.id}>
              {editingAdmin?.id === a.id ? (
                <form onSubmit={async e => {
                  e.preventDefault();
                  try {
                    const r = await updateAdmin(editingAdmin.id, {
                      name: editingAdmin.name,
                      password: editingAdmin.password || undefined,
                    });
                    setAdmins(prev => prev.map(x => x.id === editingAdmin.id ? r.data : x));
                    setEditingAdmin(null);
                  } catch (err) { alert(err.response?.data?.error || err.message); }
                }} className="flex flex-wrap items-center gap-2 p-3 border border-teal-200 rounded-xl bg-teal-50">
                  <input
                    value={editingAdmin.name}
                    onChange={e => setEditingAdmin(ea => ({ ...ea, name: e.target.value }))}
                    className="flex-1 min-w-[120px] border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm font-light"
                    placeholder="Name"
                    required
                  />
                  <input
                    type="password"
                    value={editingAdmin.password || ''}
                    onChange={e => setEditingAdmin(ea => ({ ...ea, password: e.target.value }))}
                    className="w-40 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm font-light"
                    placeholder="New password (optional)"
                  />
                  <button type="submit" className="text-white px-3 py-1.5 rounded-lg text-xs font-light" style={{ backgroundColor: '#25a52a' }}>Save</button>
                  <button type="button" onClick={() => setEditingAdmin(null)} className="text-gray-400 hover:text-gray-600 text-xs px-2">Cancel</button>
                </form>
              ) : (
                <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-medium" style={{ backgroundColor: '#25a52a' }}>
                      {a.name[0].toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-light text-gray-800">{a.name}</div>
                      <div className="text-xs text-gray-400 font-light">@{a.username}</div>
                    </div>
                    {a.is_locked && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-light">Locked</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        try {
                          const r = await updateAdmin(a.id, { is_locked: !a.is_locked });
                          setAdmins(prev => prev.map(x => x.id === a.id ? r.data : x));
                        } catch (err) { alert(err.response?.data?.error || err.message); }
                      }}
                      className="text-xs px-2.5 py-1.5 rounded-lg border font-light transition-colors"
                      style={a.is_locked
                        ? { borderColor: '#6ee7b7', color: '#065f46', backgroundColor: '#f0fdf4' }
                        : { borderColor: '#fca5a5', color: '#991b1b', backgroundColor: '#fef2f2' }}>
                      {a.is_locked ? 'Unlock' : 'Lock'}
                    </button>
                    <button onClick={() => setEditingAdmin({ ...a, password: '' })}
                      className="text-xs text-blue-500 hover:text-blue-700 px-2">✏️</button>
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete admin @${a.username}?`)) return;
                        try {
                          await deleteAdmin(a.id);
                          setAdmins(prev => prev.filter(x => x.id !== a.id));
                        } catch (err) { alert(err.response?.data?.error || err.message); }
                      }}
                      className="text-xs text-red-400 hover:text-red-600 px-2">🗑️</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
