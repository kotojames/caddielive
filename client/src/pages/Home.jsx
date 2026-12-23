import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../api';
import Spinner from '../components/Spinner';

function FormatBadge({ format }) {
  if (format === 'stableford') {
    return (
      <span className="inline-flex items-center text-[11px] px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-100 font-medium tracking-wide">
        Stableford
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-[11px] px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-100 font-medium tracking-wide">
      Stroke Play
    </span>
  );
}

function formatLongDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
}

function getMonthKey(dateStr) {
  if (!dateStr) return 'UPCOMING';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 'OTHER';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthHeading(monthKey) {
  if (monthKey === 'UPCOMING' || monthKey === 'OTHER') return monthKey;
  const [y, m] = monthKey.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
}

function TournamentCard({ t }) {
  const rounds = t.rounds || 1;
  const isLive = t.status === 'active';

  return (
    <div
      className={`relative rounded-2xl shadow-[0_6px_24px_rgba(10,40,40,0.12)] border overflow-hidden transition-shadow hover:shadow-[0_10px_30px_rgba(10,40,40,0.16)] ${
        isLive ? 'border-white/50' : 'bg-white/80 border-white/70 backdrop-blur-md'
      }`}
    >
      {isLive && (
        <>
          <div className="absolute inset-0 bg-[#062829]" />
        </>
      )}

      <div className="relative z-10 flex">
        {/* Accent stripe */}
        <div
          className="w-1.5 shrink-0"
        />

        <div className="flex-1 p-4 sm:p-5 min-w-0">
          {/* Date & Status */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className={`text-[11px] font-medium tracking-[0.12em] ${isLive ? 'text-white' : 'text-gray-500'}`}>
              {formatLongDate(t.date)}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] px-3 py-0.5 rounded-full font-medium tracking-wider uppercase ${
                isLive ? 'text-white' : 'bg-gray-100 text-gray-600'
              }`}
              style={isLive ? { backgroundColor: '#25a52a' } : {}}
            >
              {isLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />}
              {isLive ? 'Live' : 'Completed'}
            </span>
          </div>

          {/* Title */}
          <h3 className={`font-semibold text-xl tracking-wide leading-snug mb-4 break-words ${isLive ? 'text-white' : 'text-gray-900'}`}>
            {t.name}
          </h3>

          {/* Metadata pills */}
          <div className={`flex flex-wrap items-center gap-2 text-xs font-normal mb-4 ${isLive ? 'text-white' : 'text-gray-600'}`}>
            <FormatBadge format={t.format} />
            <span className={`px-2.5 py-0.5 rounded-full border ${isLive ? 'bg-[#062829]/45 text-white border-white/30' : 'bg-gray-50 text-gray-600 border-gray-100'}`}>
              {rounds} Round{rounds > 1 ? 's' : ''} · {t.holes} Holes
            </span>
            <span className={`px-2.5 py-0.5 rounded-full border ${isLive ? 'bg-white/15 text-white border-white/30' : 'bg-gray-50 text-gray-600 border-gray-100'}`}>
              {t.player_count ?? 0} Players
            </span>
            {t.weather_temp && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50/70 text-amber-800 border border-amber-100">
                {t.weather_temp}
              </span>
            )}
          </div>

          {/* Card footer */}
          <div className="pt-5 flex flex-col sm:flex sm:items-center justify-between gap-3">
            <div className={`flex items-center gap-2 text-xs font-normal min-w-0 ${isLive ? 'text-white' : 'text-gray-600'}`}>
              <img src="/logo.png" alt="" className="h-6 w-6 object-contain shrink-0" />
              <span className="truncate">{t.location || 'MaryLouise Simkins Memorial Golf Club'}</span>
            </div>

            {/* Results link - only show on completed tournaments */}
            <Link
              to={`/live/${t.id}`}
              className={`inline-flex items-center justify-center min-h-[42px] text-xs font-medium tracking-[0.12em] uppercase px-5 py-2 rounded-xl border transition-opacity shrink-0 ${
                isLive
                  ? 'text-white border-[#25a52a] hover:brightness-110'
                  : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
              style={isLive ? { backgroundColor: '#25a52a' } : {}}
            >
              {isLive ? 'View Live Board →' : 'View Results →'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/tournaments')
      .then(r => {
        setTournaments(r.data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });

    const socket = io('/', { path: '/socket.io' });
    socket.on('tournament_created', ({ tournament }) => {
      if (tournament) setTournaments(prev => [tournament, ...prev]);
    });
    socket.on('tournament_update', ({ tournament }) => {
      if (tournament) setTournaments(prev => prev.map(t => (t.id === tournament.id ? { ...t, ...tournament } : t)));
    });
    socket.on('tournament_deleted', ({ tournamentId }) => {
      setTournaments(prev => prev.filter(t => t.id !== tournamentId));
    });

    return () => socket.disconnect();
  }, []);

  if (loading) return <Spinner />;

  const featuredTournament = tournaments.find(t => t.status === 'active') || tournaments[0] || null;

  return (
    <div className="max-w-3xl mx-auto w-full min-h-[100dvh] flex items-center justify-center py-2">
      {/* Tournament Hero */}
      <section
        className="w-full rounded-3xl px-5 py-3 sm:px-8 sm:py-4 text-center text-white relative overflow-hidden border-2 border-white/70 bg-white/90 backdrop-blur-md shadow-[0_18px_50px_rgba(6,40,41,.32)]"
      >
        <div className="relative z-10">
          <div className="inline-block bg-white rounded-2xl px-4 py-3 mb-5 shadow-lg">
            <img src="/logo.png" alt="MaryLouise Golf Club" className="h-12 sm:h-14 w-auto mx-auto" />
          </div>

          <p className="poster-live text-[11px] font-medium tracking-[0.24em] uppercase text-[#25a52a] mb-2">
            Live Scoring
          </p>
          <div className="text-[#062829]">
            <div className="poster-crazy text-2xl sm:text-3xl leading-none mb-2 sm:mb-3">
              CRAZY
            </div>
            <h1 className="poster-golf text-5xl sm:text-6xl leading-[0.95] text-[#25a52a]">
              GOLF
            </h1>
            <div className="poster-kwaacha mt-4 sm:mt-5 text-2xl sm:text-4xl leading-none">
              KWAACHA
            </div>
          </div>

          <div className="mt-5 space-y-1">
            <p className="poster-course text-sm sm:text-base font-semibold text-[#062829] uppercase">
              MaryLouise Simkins Memorial Golf Club
            </p>
            {featuredTournament?.date && (
              <p className="poster-date text-lg sm:text-xl text-[#062829] uppercase">
                {formatLongDate(featuredTournament.date)}
              </p>
            )}
          </div>

          {featuredTournament && (
            <Link
              to={`/live/${featuredTournament.id}`}
              aria-label="Open live score leaderboard"
              className="inline-flex items-center justify-center mt-5 min-h-[46px] px-6 py-3 rounded-xl text-sm font-semibold tracking-[0.12em] uppercase text-white shadow-lg transition-all hover:scale-[1.02]"
              style={{ backgroundColor: '#25a52a' }}
            >
              Live Score Leaderboard →
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
