import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

const DEFAULT_PARS_18 = [4,4,3,4,5,3,4,4,4,4,3,5,4,4,3,4,4,5];
const DEFAULT_PARS_9 = [4,4,3,4,5,3,4,4,4];

export default function NewTournament() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', date: '', holes: 18, format: 'stroke' });
  const [pars, setPars] = useState(DEFAULT_PARS_18);
  const [loading, setLoading] = useState(false);

  function handleHolesChange(holes) {
    setForm(f => ({ ...f, holes: Number(holes) }));
    setPars(Number(holes) === 9 ? DEFAULT_PARS_9 : DEFAULT_PARS_18);
  }

  function setPar(idx, val) {
    setPars(prev => { const a = [...prev]; a[idx] = Number(val); return a; });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await api.post('/tournaments', { ...form, pars });
      navigate(`/admin/tournament/${r.data.id}`);
    } catch (err) {
      alert('Error creating tournament: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-green-900 mb-6">New Tournament</h1>
      <div className="bg-white rounded-xl shadow p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tournament Name</label>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-700"
              placeholder="e.g. Club Championship 2026"
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
              <input
                type="date" value={form.date}
                onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-700"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Holes</label>
              <select
                value={form.holes}
                onChange={e => handleHolesChange(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-700"
              >
                <option value={18}>18</option>
                <option value={9}>9</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
              <select
                value={form.format}
                onChange={e => setForm(f => ({ ...f, format: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-700"
              >
                <option value="stroke">Stroke Play</option>
                <option value="stableford">Stableford</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Par per hole</label>
            <div className="grid grid-cols-9 gap-1">
              {pars.map((par, idx) => (
                <div key={idx} className="text-center">
                  <div className="text-xs text-gray-400 mb-1">{idx + 1}</div>
                  <input
                    type="number" min="3" max="6" value={par}
                    onChange={e => setPar(idx, e.target.value)}
                    className="w-full border border-gray-300 rounded px-1 py-1 text-center text-sm focus:outline-none focus:ring-1 focus:ring-green-700"
                  />
                </div>
              ))}
            </div>
            <p className="text-sm text-gray-400 mt-1">Total par: {pars.reduce((a, b) => a + b, 0)}</p>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-green-900 text-white py-2 rounded-lg font-semibold hover:bg-green-800 transition-colors disabled:opacity-50"
          >
            {loading ? 'Creating...' : 'Create Tournament'}
          </button>
        </form>
      </div>
    </div>
  );
}
