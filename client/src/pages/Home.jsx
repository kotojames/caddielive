import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';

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
          <img
            src="/jingle-tournamen.png"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-[1.06] object-cover object-[center_52%] blur-[5px] brightness-[0.72]"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#062829]/55 via-[#23777a]/35 to-[#062829]/55" />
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
              style={isLive ? { backgroundColor: '#2d9ea3' } : {}}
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
                  ? 'text-white border-[#23777a] hover:brightness-110'
                  : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
              style={isLive ? { backgroundColor: '#2d9ea3' } : {}}
            >
              {isLive ? 'View Live Board →' : 'View Results →'}
            </Link>

            {isLive && (
              <img
                src="/hisense.jpg"
                alt="Hisense"
                className="h-9 w-auto max-w-[120px] object-contain rounded-md bg-white px-2 py-1 shrink-0"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | completed
  const [expandedMonths, setExpandedMonths] = useState({});

  useEffect(() => {
    api.get('/tournaments')
      .then(r => {
        setTournaments(r.data);
        const initialOpen = {};
        if (r.data.length > 0) {
          initialOpen[getMonthKey(r.data[0].date)] = true;
          r.data.forEach(t => {
            if (t.status === 'active') initialOpen[getMonthKey(t.date)] = true;
          });
        }
        setExpandedMonths(initialOpen);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load tournaments.');
        setLoading(false);
      });

    const socket = io('/', { path: '/socket.io' });
    socket.on('tournament_created', ({ tournament }) => {
      if (!tournament) return;
      setTournaments(prev => [tournament, ...prev]);
      setExpandedMonths(prev => ({ ...prev, [getMonthKey(tournament.date)]: true }));
    });
    socket.on('tournament_update', ({ tournament }) => {
      if (!tournament) return;
      setTournaments(prev => prev.map(t => (t.id === tournament.id ? { ...t, ...tournament } : t)));
    });
    socket.on('tournament_deleted', ({ tournamentId }) => {
      setTournaments(prev => prev.filter(t => t.id !== tournamentId));
    });

    return () => socket.disconnect();
  }, []);

  if (loading) return <Spinner />;

  const liveCount = tournaments.filter(t => t.status === 'active').length;
  const doneCount = tournaments.filter(t => t.status === 'completed').length;

  const filtered = tournaments.filter(t => {
    const q = search.toLowerCase();
    const matchSearch =
      t.name.toLowerCase().includes(q) ||
      (t.date || '').includes(search) ||
      (t.format || '').toLowerCase().includes(q) ||
      (t.location || '').toLowerCase().includes(q);
    const matchFilter = filter === 'all' || t.status === filter;
    return matchSearch && matchFilter;
  });

  const grouped = [];
  const monthIndex = {};
  filtered.forEach(t => {
    const key = getMonthKey(t.date);
    if (monthIndex[key] === undefined) {
      monthIndex[key] = grouped.length;
      grouped.push({ key, label: formatMonthHeading(key), items: [] });
    }
    grouped[monthIndex[key]].items.push(t);
  });

  function toggleMonth(key) {
    setExpandedMonths(prev => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Prestigious Club Hero */}
      <section
        className="rounded-3xl px-5 py-8 sm:px-8 sm:py-10 text-center text-white relative overflow-hidden backdrop-blur-md border border-white/20 shadow-[0_14px_40px_rgba(10,40,40,0.28)]"
        style={{ background: '#062829' }}
      >
        <img
          src="/jingle-tournamen.png"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-[1.05] object-cover object-center blur-[4px] brightness-[0.88]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#062829]/55 via-[#23777a]/35 to-[#062829]/55" />

        <div className="relative z-10">
          <div className="inline-block bg-white rounded-2xl px-4 py-3 mb-4 shadow-lg">
            <img src="/logo.png" alt=" Golf Club" className="h-20 sm:h-24 w-auto mx-auto" />
          </div>

          <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-teal-100 mb-1">
             Live Scoring Portal
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[0.1em] uppercase text-white">
      
          </h1>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[0.1em] uppercase text-white">
          CADDIES  OPEN
          </h1>

          <p className="text-xs sm:text-sm font-normal tracking-[0.18em] uppercase text-white/90 mt-1">
           MaryLouise Simkins Memorial Golf Club · Namulonge
          </p>

          {/* Compact stats bar */}
          <div className="mt-6 grid grid-cols-2 gap-2 sm:gap-3 max-w-lg mx-auto">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5">
              <div className="text-lg sm:text-xl font-semibold text-white">{tournaments.length}</div>
              <div className="text-[10px] font-medium tracking-[0.14em] uppercase text-teal-100">Events</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5">
              <div className="text-lg sm:text-xl font-semibold text-white">Par 70</div>
              <div className="text-[10px] font-medium tracking-[0.14em] uppercase text-teal-100">5,085 Yds</div>
            </div>
          </div>
        </div>
      </section>

      <ErrorBanner message={error} />

      {/* Search + filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search tournaments by name, date or format…"
            className="w-full min-h-[44px] pl-4 pr-9 py-2.5 border border-white/70 rounded-2xl text-sm font-normal focus:outline-none focus:ring-2 bg-white/90 backdrop-blur-md shadow-sm"
            style={{ '--tw-ring-color': '#23727a' }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-600 text-lg"
            >
              ×
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 w-full sm:w-auto rounded-2xl border border-white/100 overflow-hidden bg-white/50 backdrop-blur-md shadow-sm shrink-0">
          {[
            ['all', `All (${tournaments.length})`],
            ['completed', `Done (${doneCount})`],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className="min-h-[44px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium tracking-wide transition-colors whitespace-nowrap"
              style={
                filter === val
                  ? { backgroundColor: '#2d9ea3', color: 'white' }
                  : { color: '#4b5563' }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {search && (
        <p className="inline-block px-3 py-1 rounded-full bg-white/90 backdrop-blur-md border border-white/70 shadow-sm text-xs font-medium text-gray-700">
          {filtered.length === 0
            ? `No tournaments match "${search}"`
            : `${filtered.length} tournament${filtered.length !== 1 ? 's' : ''} found`}
        </p>
      )}

      {/* Month-grouped collapsible accordions */}
      <div className="space-y-5">
        {grouped.map(group => {
          const isOpen = Boolean(search) || Boolean(expandedMonths[group.key]);
          const hasLive = group.items.some(t => t.status === 'active');
          return (
            <section key={group.key}>
              <button
                type="button"
                onClick={() => toggleMonth(group.key)}
                className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-2xl bg-white/90 backdrop-blur-md border border-white/70 shadow-sm hover:bg-white/95 transition-colors text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-1 h-7 rounded-full shrink-0 transition-colors"
                    
                  />
                  <span
                    className={`text-base sm:text-lg  tracking-[0.12em] truncate ${
                      isOpen ? 'text-gray-900' : 'text-gray-500 group-hover:text-gray-700'
                    }`}
                  >
                    {group.label}
                  </span>
                  {hasLive && (
                    <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] font-medium text-gray-500 tracking-wider shrink-0 ml-2">
                  <span>{group.items.length} EVENT{group.items.length !== 1 ? 'S' : ''}</span>
                  <span>{isOpen ? '▴' : '▾'}</span>
                </div>
              </button>

              {isOpen && (
                <div className="space-y-3 mt-2">
                  {group.items.map(t => (
                    <TournamentCard key={t.id} t={t} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Empty state */}
      {!error && filtered.length === 0 && !search && (
        <div className="bg-white/50 backdrop-blur-md rounded-3xl border border-white/70 text-center py-14 px-6 text-gray-500 shadow-sm">
          <img src="/logo.png" alt="" className="h-16 w-auto mx-auto mb-4 opacity-40" />
          <p className="text-lg font-normal text-gray-700">No tournaments yet.</p>
        </div>
      )}

      <footer className=" border-gray-200 pt-4 pb-4 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <img src="/logo.png" alt="MaryLouise Simkins Memorial Golf Club" className="h-12 w-auto opacity-100" />
        </div>
        <p className="text-xs text-gray-100 font-light tracking-wider uppercase">
          MaryLouise Simkins Memorial Golf Club · Namulonge
        </p>
      </footer>
    </div>

    
  );

  
}
