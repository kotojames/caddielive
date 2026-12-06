import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';

function FormatBadge({ format }) {
  if (format === 'stableford') {
    return (
      <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
        stableford
      </span>
    );
  }
  return (
    <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
      stroke
    </span>
  );
}

function TournamentCard({ t, linkLabel, linkClass, cardClass }) {
  return (
    <div className={`bg-white rounded-xl shadow p-4 flex items-center justify-between border-l-4 border-gold-500 hover:shadow-lg hover:-translate-y-0.5 transition-all ${cardClass || ''}`}>
      <div>
        <div className="font-bold text-lg text-green-900">{t.name}</div>
        <div className="text-sm text-gray-500 mt-0.5 flex items-center gap-2 flex-wrap">
          <span>{t.date}</span>
          <span>·</span>
          <FormatBadge format={t.format} />
          <span>·</span>
          <span>{t.holes} holes</span>
          <span>·</span>
          <span>{t.player_count ?? 0} players</span>
        </div>
        <div className="mt-1">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            t.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
          }`}>{t.status}</span>
        </div>
      </div>
      <Link to={`/leaderboard/${t.id}`} className={`ml-4 shrink-0 px-4 py-2 rounded-lg transition-colors text-sm font-medium ${linkClass}`}>
        {linkLabel}
      </Link>
    </div>
  );
}

export default function Home() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get('/tournaments')
      .then(r => {
        setTournaments(r.data);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load tournaments.');
        setLoading(false);
      });
  }, []);

  if (loading) return <Spinner />;

  const active = tournaments.filter(t => t.status === 'active');
  const completed = tournaments.filter(t => t.status === 'completed');

  return (
    <div className="max-w-3xl mx-auto">
      {/* Hero banner */}
      <div className="bg-green-900 text-gold-500 rounded-2xl px-8 py-6 mb-8 text-center">
        <h1 className="text-3xl font-bold">LongeGolf Club</h1>
        <p className="text-gold-300 mt-1">Live Tournament Scores</p>
      </div>

      <ErrorBanner message={error} />

      {active.length > 0 && (
        <>
          <h2 className="text-xl font-semibold text-green-800 mb-3">Active</h2>
          <div className="space-y-3 mb-8">
            {active.map(t => (
              <TournamentCard
                key={t.id}
                t={t}
                linkLabel="Leaderboard"
                linkClass="bg-green-900 text-white hover:bg-green-800"
              />
            ))}
          </div>
        </>
      )}

      {completed.length > 0 && (
        <>
          <h2 className="text-xl font-semibold text-gray-600 mb-3">Completed</h2>
          <div className="space-y-3">
            {completed.map(t => (
              <TournamentCard
                key={t.id}
                t={t}
                linkLabel="Results"
                linkClass="bg-gray-500 text-white hover:bg-gray-600"
                cardClass="opacity-70"
              />
            ))}
          </div>
        </>
      )}

      {!error && tournaments.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <div className="text-5xl mb-4">⛳</div>
          <p className="text-lg">No tournaments yet.</p>
          <Link to="/admin/dashboard" className="mt-4 inline-block text-green-800 underline">Create one in Admin</Link>
        </div>
      )}
    </div>
  );
}
