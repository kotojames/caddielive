import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { ALL_HOLES, DEFAULT_PARS_18, DEFAULT_PARS_9 } from '../utils/golf';

function makePars(rounds, holesPerRound) {
  const base = holesPerRound === 9 ? DEFAULT_PARS_9 : DEFAULT_PARS_18;
  return Array.from({ length: rounds }, () => [...base]).flat();
}

function NineHoleParBlock({ holesSlice, startIndex, pars, onChange }) {
  return (
    <div className="mb-3 overflow-x-auto">
      <div className="min-w-[460px]">
        <div className="grid grid-cols-10 gap-1 mb-1 text-center text-xs text-gray-400">
          <div className="text-left pl-1">Hole</div>
          {holesSlice.map(h => <div key={h.hole}>{h.hole}</div>)}
        </div>
        <div className="grid grid-cols-10 gap-1 mb-1 text-center text-xs text-gray-300">
          <div className="text-left pl-1">Yds</div>
          {holesSlice.map(h => <div key={h.hole}>{h.yards_men}</div>)}
        </div>
        <div className="grid grid-cols-10 gap-1 mb-1 text-center text-xs text-gray-300">
          <div className="text-left pl-1">S.I.</div>
          {holesSlice.map(h => <div key={h.hole}>{h.si}</div>)}
        </div>
        <div className="grid grid-cols-10 gap-1">
          <div className="text-xs text-gray-500 flex items-center pl-1">Par</div>
          {holesSlice.map((h, i) => {
            const idx = startIndex + i;
            return (
              <div key={idx} className="text-center">
                <input
                  type="number"
                  min="3"
                  max="6"
                  value={pars[idx] ?? h.par}
                  onChange={e => onChange(idx, Number(e.target.value))}
                  className="w-full border border-gray-200 rounded px-1 py-1 text-center text-sm focus:outline-none focus:ring-1"
                  style={{ '--tw-ring-color': '#2d9ea3' }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function RoundParGrid({ roundIndex, holesPerRound, pars, onChange }) {
  const start = roundIndex * holesPerRound;
  const front = ALL_HOLES.slice(0, Math.min(9, holesPerRound));
  const back = holesPerRound === 18 ? ALL_HOLES.slice(9, 18) : [];
  const roundSlice = pars.slice(start, start + holesPerRound);

  return (
    <div className="mb-5 p-3 rounded-xl border border-gray-100 bg-gray-50/50">
      <h3 className="text-xs font-semibold tracking-wider uppercase mb-2" style={{ color: '#2d9ea3' }}>
        Round {roundIndex + 1} — {holesPerRound} Holes
      </h3>
      <NineHoleParBlock holesSlice={front} startIndex={start} pars={pars} onChange={onChange} />
      {back.length > 0 && (
        <NineHoleParBlock holesSlice={back} startIndex={start + 9} pars={pars} onChange={onChange} />
      )}
      <p className="text-xs text-gray-400">
        Round {roundIndex + 1} par: <strong>{roundSlice.reduce((a, b) => a + Number(b || 0), 0)}</strong>
      </p>
    </div>
  );
}

export default function NewTournament() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    date: '',
    format: 'stroke',
    location: 'MaryLouise Simkins Memorial Golf Club',
    weather_temp: '',
    scoring_freq: 'Hole-by-Hole',
    sponsorsText: '',
    marker_pin: '',
  });
  const [rounds, setRounds] = useState(1);
  const [holesPerRound, setHolesPerRound] = useState(18);
  const [pars, setPars] = useState(() => makePars(1, 18));
  const [loading, setLoading] = useState(false);

  function updateStructure(nextRounds, nextHpr) {
    const r = Math.max(1, Math.min(4, Number(nextRounds)));
    const hpr = Number(nextHpr) === 9 ? 9 : 18;
    setRounds(r);
    setHolesPerRound(hpr);
    const fresh = makePars(r, hpr);
    for (let i = 0; i < Math.min(pars.length, fresh.length); i++) {
      fresh[i] = pars[i];
    }
    setPars(fresh);
  }

  function setPar(holeIndex, val) {
    setPars(prev => {
      const a = [...prev];
      a[holeIndex] = val;
      return a;
    });
  }

  const totalHoles = rounds * holesPerRound;
  const totalPar = pars.reduce((a, b) => a + Number(b || 0), 0);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const sponsors = form.sponsorsText
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .map(name => ({ name }));

      const r = await api.post('/tournaments', {
        name: form.name,
        date: form.date,
        format: form.format,
        location: form.location,
        weather_temp: form.weather_temp || null,
        scoring_freq: form.scoring_freq,
        marker_pin: form.marker_pin || null,
        sponsors,
        rounds,
        holesPerRound,
        pars,
      });
      navigate(`/admin/tournament/${r.data.id}`);
    } catch (err) {
      alert('Error creating tournament: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-sm border border-white/70 px-5 py-4 mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-wide" style={{ color: '#2d9ea3' }}>
          New Tournament
        </h1>
        <Link to="/admin/dashboard" className="text-xs font-medium hover:underline" style={{ color: '#2d9ea3' }}>
          ← Dashboard
        </Link>
      </div>

      <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-sm border border-white/70 p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">
              Tournament Name
            </label>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': '#2d9ea3' }}
              placeholder="e.g. Equity Naro Golf Open"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
                required
              />
            </div>
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Format</label>
              <select
                value={form.format}
                onChange={e => setForm(f => ({ ...f, format: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
              >
                <option value="stroke">Stroke Play</option>
                <option value="stableford">Stableford</option>
              </select>
            </div>
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Holes / Round</label>
              <select
                value={holesPerRound}
                onChange={e => updateStructure(rounds, e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
              >
                <option value={18}>18 Holes</option>
                <option value={9}>9 Holes</option>
              </select>
            </div>
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Rounds</label>
              <select
                value={rounds}
                onChange={e => updateStructure(e.target.value, holesPerRound)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
              >
                <option value={1}>1 Round</option>
                <option value={2}>2 Rounds</option>
                <option value={3}>3 Rounds</option>
                <option value={4}>4 Rounds</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Host Club / Location</label>
              <input
                value={form.location}
                onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">
                Mobile Marker PIN <span className="normal-case text-gray-400">(optional)</span>
              </label>
              <input
                value={form.marker_pin}
                onChange={e => setForm(f => ({ ...f, marker_pin: e.target.value }))}
                placeholder="e.g. 2026"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Weather Temp (°C)</label>
              <input
                type="number"
                value={form.weather_temp}
                onChange={e => setForm(f => ({ ...f, weather_temp: e.target.value }))}
                placeholder="e.g. 29"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Update Freq</label>
              <select
                value={form.scoring_freq}
                onChange={e => setForm(f => ({ ...f, scoring_freq: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              >
                <option value="Hole-by-Hole">Hole-by-Hole</option>
                <option value="Three Holes">Three Holes</option>
                <option value="Per Round">Per Round</option>
              </select>
            </div>
            <div>
              <label className="block text-xs tracking-widest uppercase text-gray-500 mb-1">Sponsors</label>
              <input
                value={form.sponsorsText}
                onChange={e => setForm(f => ({ ...f, sponsorsText: e.target.value }))}
                placeholder="Britam, Equity, Naro"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-lg" style={{ backgroundColor: '#f0fafb' }}>
            <div>
              <div className="text-sm" style={{ color: '#2d9ea3' }}>
                <strong>{rounds}</strong> round{rounds > 1 ? 's' : ''} ·{' '}
                <strong>{totalHoles}</strong> holes · Par <strong>{totalPar}</strong>
              </div>
              <div className="text-xs text-gray-400">
                {holesPerRound} holes per round
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs tracking-widest uppercase text-gray-500 mb-3">
              Par Per Hole
            </label>
            {Array.from({ length: rounds }, (_, i) => (
              <RoundParGrid
                key={i}
                roundIndex={i}
                holesPerRound={holesPerRound}
                pars={pars}
                onChange={setPar}
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full text-white py-3 rounded-xl tracking-widest uppercase text-sm font-medium transition-opacity disabled:opacity-50 hover:opacity-90"
            style={{ backgroundColor: '#2d9ea3' }}
          >
            {loading ? 'Creating…' : 'Create Tournament'}
          </button>
        </form>
      </div>
    </div>
  );
}
