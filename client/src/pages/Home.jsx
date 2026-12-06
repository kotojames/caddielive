import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

export default function Home() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/tournaments').then(r => {
      setTournaments(r.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-12 text-gray-500">Loading tournaments...</div>;

  const active = tournaments.filter(t => t.status === 'active');
  const completed = tournaments.filter(t => t.status === 'completed');

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold text-green-900 mb-6">Tournaments</h1>
      {active.length > 0 && (
        <>
          <h2 className="text-xl font-semibold text-green-800 mb-3">Active</h2>
          <div className="space-y-3 mb-8">
            {active.map(t => (
              <div key={t.id} className="bg-white rounded-xl shadow p-4 flex items-center justify-between border-l-4 border-gold-500">
                <div>
                  <div className="font-bold text-lg text-green-900">{t.name}</div>
                  <div className="text-sm text-gray-500">{t.date} · {t.holes} holes · {t.format}</div>
                </div>
                <Link to={`/leaderboard/${t.id}`} className="bg-green-900 text-white px-4 py-2 rounded-lg hover:bg-green-800 transition-colors text-sm font-medium">
                  Leaderboard
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
      {completed.length > 0 && (
        <>
          <h2 className="text-xl font-semibold text-gray-600 mb-3">Completed</h2>
          <div className="space-y-3">
            {completed.map(t => (
              <div key={t.id} className="bg-white rounded-xl shadow p-4 flex items-center justify-between opacity-70">
                <div>
                  <div className="font-bold text-lg text-gray-700">{t.name}</div>
                  <div className="text-sm text-gray-400">{t.date} · {t.holes} holes · {t.format}</div>
                </div>
                <Link to={`/leaderboard/${t.id}`} className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600 transition-colors text-sm font-medium">
                  Results
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
      {tournaments.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <div className="text-5xl mb-4">⛳</div>
          <p className="text-lg">No tournaments yet.</p>
          <Link to="/admin/dashboard" className="mt-4 inline-block text-green-800 underline">Create one in Admin</Link>
        </div>
      )}
    </div>
  );
}
