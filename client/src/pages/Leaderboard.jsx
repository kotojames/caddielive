import { Fragment, useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';
import ScoreBadge from '../components/ScoreBadge';
import CountryFlag from '../components/CountryFlag';
import {
  ALL_HOLES,
  DEFAULT_PARS_18,
  buildTournamentParMap,
  getCountryName,
  loadFavorites,
  saveFavorites
} from '../utils/golf';

function getCurrentRoundDisplay(row) {
  if (!row || !row.thru) return '—';
  const active = [...(row.roundsSummary || [])].reverse().find(r => r.thru > 0);
  return active ? `R${active.round}` : 'R1';
}

function formatPlayerName(name) {
  const fullName = String(name || '').trim();
  if (fullName.length <= 16) return fullName;
  const parts = fullName.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return fullName;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function ToParText({ value, display }) {
  if (display === '—' || value === null || value === undefined) {
    return <span className="text-gray-300">—</span>;
  }
  if (value < 0) return <span className="text-red-600 font-semibold">{display}</span>;
  if (value === 0) return <span className="text-emerald-600 font-semibold">E</span>;
  return <span className="text-gray-800 font-medium">{display}</span>;
}

function MoveCell({ change }) {
  if (!change) {
    // No movement recorded yet — show neutral dash
    return <span className="inline-flex items-center justify-center w-7 h-7 text-gray-300 text-xs font-medium">—</span>;
  }
  if (change.dir === 'up') {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-1 rounded text-[11px] font-bold text-emerald-700 bg-emerald-50">
        ▲{change.diff}
      </span>
    );
  }
  if (change.dir === 'down') {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-1 rounded text-[11px] font-bold text-red-600 bg-red-50">
        ▼{change.diff}
      </span>
    );
  }
  // dir === 'same' or fallback
  return (
    <span className="inline-flex items-center justify-center w-7 h-6 rounded text-[11px] font-semibold text-gray-400 bg-gray-100">
      =
    </span>
  );
}

function InlinePlayerCard({ row, tournament, parMap, netMode, change }) {
  const [subTab, setSubTab] = useState('scorecard'); // scorecard | stats
  const holesPerRound = tournament.holes_per_round || (tournament.holes === 9 ? 9 : 18);
  const rounds = tournament.rounds || 1;
  const isStableford = tournament.format === 'stableford';

  const scoreByHole = {};
  (row.scores || []).forEach(s => {
    scoreByHole[s.hole] = s;
  });

  const frontCount = Math.min(9, holesPerRound);
  const hasBack = holesPerRound > 9;
  const frontTemplate = ALL_HOLES.slice(0, frontCount);
  const backTemplate = hasBack ? ALL_HOLES.slice(9, 18) : [];

  function renderNineBlock(template, offsetLabel) {
    return (
      <div className="overflow-x-auto mb-4">
        <table className="w-full border-collapse text-center text-xs min-w-[460px]">
          <thead>
            <tr className="border-b border-gray-200 text-gray-500">
              <th className="py-2 px-2 text-left font-medium w-24">HOLE</th>
              {template.map(h => (
                <th key={h.hole} className="py-2 px-1 font-medium">{h.hole}</th>
              ))}
              <th className="py-2 px-2 font-semibold text-gray-700">{offsetLabel}</th>
            </tr>
          </thead>
          <tbody>
            {/* Par */}
            <tr className="border-b border-gray-100 text-gray-600 bg-gray-50/70">
              <td className="py-1.5 px-2 text-left font-medium text-gray-400">PAR</td>
              {template.map(h => (
                <td key={h.hole} className="py-1.5 px-1">{parMap[h.hole] || h.par}</td>
              ))}
              <td className="py-1.5 px-2 font-semibold">
                {template.reduce((s, h) => s + (parMap[h.hole] || h.par), 0)}
              </td>
            </tr>
            {/* Yards */}
            <tr className="border-b border-gray-200 text-gray-400">
              <td className="py-1.5 px-2 text-left font-medium">YARDS</td>
              {template.map(h => {
                const y = row.gender === 'female' ? h.yards_ladies : h.yards_men;
                return <td key={h.hole} className="py-1.5 px-1">{y}</td>;
              })}
              <td className="py-1.5 px-2 font-semibold text-gray-500">
                {template.reduce((s, h) => s + (row.gender === 'female' ? h.yards_ladies : h.yards_men), 0)}
              </td>
            </tr>
            {/* Stacked Rounds */}
            {Array.from({ length: rounds }, (_, rIdx) => {
              const rOffset = rIdx * holesPerRound;
              const rTotal = template.reduce((s, h) => {
                const sc = scoreByHole[rOffset + h.hole];
                return s + (sc ? (netMode ? sc.netStrokes : sc.strokes) : 0);
              }, 0);
              return (
                <tr key={rIdx} className="border-b border-gray-100">
                  <td className="py-2 px-2 text-left font-semibold text-gray-700">ROUND {rIdx + 1}</td>
                  {template.map(h => {
                    const absHole = rOffset + h.hole;
                    const sc = scoreByHole[absHole];
                    const holePar = parMap[absHole] || h.par;
                    const val = sc ? (netMode ? sc.netStrokes : sc.strokes) : null;
                    return (
                      <td key={h.hole} className="py-1.5 px-1">
                        <ScoreBadge strokes={val} par={holePar} size="sm" />
                      </td>
                    );
                  })}
                  <td className="py-2 px-2 font-semibold text-gray-800">{rTotal || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="bg-[#062829] border-t border-b border-[#2a6264] p-4 sm:p-5 max-w-[calc(100vw-2rem)] sm:max-w-none">
      {/* Player Bio details (Division, Group, Handicap, Country, Tee Time) + Scorecard Link */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
          <div className="flex items-center gap-2 pr-1">
            <CountryFlag code={row.country} size="md" />
            <span className="font-semibold text-gray-900">{row.name}</span>
            <span className="text-gray-400">({getCountryName(row.country)})</span>
          </div>
          <span
            className="px-2 py-0.5 rounded-full text-[11px] font-medium"
            style={
              row.gender === 'female'
                ? { backgroundColor: '#fce7f3', color: '#be185d' }
                : { backgroundColor: '#e0f2fe', color: '#0369a1' }
            }
          >
            {row.gender === 'female' ? 'Ladies' : 'Men'}
          </span>
          {row.groupName && (
            <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-medium">
              {row.groupName}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-100 text-[11px] font-medium">
            HCP {row.handicap ?? 0}
          </span>
          {row.teeTime && (
            <span className="px-2 py-0.5 rounded-full bg-gray-50 border border-gray-200 text-gray-600 text-[11px]">
              Tee {row.tee || '1'} · {row.teeTime}
            </span>
          )}
        </div>
        <Link
          to={`/scorecard/${tournament.id}/${row.playerId}`}
          className="text-xs font-medium hover:underline shrink-0"
          style={{ color: '#2d9ea3' }}
        >
          Open Printable Scorecard →
        </Link>
      </div>

      {/* Summary card */}
      <div className="bg-[#0b3a3c] rounded-2xl border border-[#2a6264] shadow-sm p-4 mb-4">
        <div className="grid grid-cols-4 gap-2 text-center">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-gray-400">POS</div>
            <div className="text-2xl font-medium text-gray-900 mt-0.5">{row.posDisplay}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-gray-400">
              {isStableford ? (netMode ? 'NET PTS' : 'POINTS') : (netMode ? 'NET TO PAR' : 'TOTAL TO PAR')}
            </div>
            <div className="text-2xl font-medium text-gray-900 mt-0.5">
              {isStableford
                ? (netMode ? row.netPoints : row.points)
                : (row.thru > 0 ? (netMode ? row.netToParDisplay : row.toParDisplay) : '—')}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-gray-400">MOVE</div>
            <div className="text-2xl font-medium text-gray-700 mt-0.5">
              <MoveCell change={change} />
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-gray-400">
              {netMode ? 'NET STROKES' : 'STROKES'}
            </div>
            <div className="text-2xl font-medium text-gray-900 mt-0.5">
              {row.thru > 0 ? (netMode ? row.netStrokes : row.totalStrokes) : '—'}
            </div>
          </div>
        </div>

        {rounds > 1 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-gray-100 text-center">
            {(row.roundsSummary || []).map(rs => (
              <div key={rs.round}>
                <div className="text-[10px] uppercase tracking-wider text-gray-400">R{rs.round}</div>
                <div className="text-lg font-medium text-gray-800">
                  {rs.thru > 0 ? (netMode ? rs.netStrokes : rs.strokes) : '—'}
                  {rs.thru > 0 && (
                    <sup className="text-[11px] ml-1 text-gray-500">
                      {netMode ? rs.netToParDisplay : rs.toParDisplay}
                    </sup>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Scorecard / Stats Toggle */}
      <div className="flex bg-gray-100 p-1 rounded-xl max-w-xs mx-auto mb-4">
        {[['scorecard', 'Scorecard'], ['stats', 'Stats']].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k)}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all ${
              subTab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {subTab === 'scorecard' ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          {renderNineBlock(frontTemplate, 'OUT')}
          {hasBack && renderNineBlock(backTemplate, 'IN')}
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-gray-500 pt-2">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" /> EAGLE OR BETTER
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> BIRDIE
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-blue-600 inline-block" /> BOGEY
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-gray-900 inline-block" /> DOUBLE BOGEY OR WORSE
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <div className="p-3 rounded-xl bg-amber-50">
            <div className="text-xl font-semibold text-amber-600">{row.stats?.eagles || 0}</div>
            <div className="text-[11px] uppercase tracking-wider text-amber-700 mt-0.5">Eagles+</div>
          </div>
          <div className="p-3 rounded-xl bg-red-50">
            <div className="text-xl font-semibold text-red-600">{row.stats?.birdies || 0}</div>
            <div className="text-[11px] uppercase tracking-wider text-red-700 mt-0.5">Birdies</div>
          </div>
          <div className="p-3 rounded-xl bg-gray-50">
            <div className="text-xl font-semibold text-gray-700">{row.stats?.pars || 0}</div>
            <div className="text-[11px] uppercase tracking-wider text-gray-500 mt-0.5">Pars</div>
          </div>
          <div className="p-3 rounded-xl bg-blue-50">
            <div className="text-xl font-semibold text-blue-600">{row.stats?.bogeys || 0}</div>
            <div className="text-[11px] uppercase tracking-wider text-blue-700 mt-0.5">Bogeys</div>
          </div>
          <div className="p-3 rounded-xl bg-gray-100 col-span-2 sm:col-span-1">
            <div className="text-xl font-semibold text-gray-900">{row.stats?.doublesPlus || 0}</div>
            <div className="text-[11px] uppercase tracking-wider text-gray-600 mt-0.5">Double+</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Leaderboard() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [deletedNotice, setDeletedNotice] = useState(false);

  // Controls & tabs
  const [activeTab, setActiveTab] = useState('leaderboard'); // leaderboard | holebyhole | teetimes
  const [divisionFilter, setDivisionFilter] = useState('all'); // all | male | female
  const [groupFilter, setGroupFilter] = useState('all'); // all | Group A | Group B | Group C
  const [netMode, setNetMode] = useState(false);
  const [search, setSearch] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [favorites, setFavorites] = useState(() => loadFavorites());
  const [expandedPlayerId, setExpandedPlayerId] = useState(null);
  const [selectedRound, setSelectedRound] = useState(1);

  const prevPositions = useRef(null);
  const STORAGE_KEY = `posChanges_${id}`;
  const [posChanges, setPosChanges] = useState(() => {
    // Restore last known movements from localStorage so arrows survive refresh
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });

  // Persist posChanges to localStorage whenever they change
  const savePosChanges = (changes) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(changes)); } catch {}
    setPosChanges(changes);
  };

  useEffect(() => {
    api.get(`/tournaments/${id}`)
      .then(r => {
        const data = r.data;
        setTournament(data);
        const rows = data.leaderboard || [];
        setLeaderboard(rows);

        // Seed initial positions so first live update shows ▲ / ▼
        const posMap = {};
        rows.forEach(row => {
          if (row.position != null) posMap[row.playerId] = row.position;
        });
        prevPositions.current = posMap;
        setSelectedRound(data.rounds || 1);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load leaderboard.');
        setLoading(false);
      });

    const socket = io('/', { path: '/socket.io' });

    socket.on('score_update', data => {
      if (data.tournamentId === Number(id)) {
        const incoming = data.leaderboard || [];
        if (prevPositions.current !== null) {
          // Load whatever we had before (from localStorage) and only update changed ones
          let existing = {};
          try {
            const saved = localStorage.getItem(STORAGE_KEY);
            existing = saved ? JSON.parse(saved) : {};
          } catch {}

          const changes = { ...existing };
          incoming.forEach(row => {
            const oldPos = prevPositions.current[row.playerId];
            if (oldPos !== undefined && row.position != null) {
              if (row.position < oldPos) {
                changes[row.playerId] = { dir: 'up',   diff: oldPos - row.position };
              } else if (row.position > oldPos) {
                changes[row.playerId] = { dir: 'down', diff: row.position - oldPos };
              }
              // If same position — keep the previous arrow, don't reset to 'same'
              // so arrows only clear when explicitly tied/overtaken back
            }
          });
          savePosChanges(changes);
        }
        const newPosMap = {};
        incoming.forEach(row => {
          if (row.position != null) newPosMap[row.playerId] = row.position;
        });
        prevPositions.current = newPosMap;
        setLeaderboard(incoming);
        setLastUpdate(new Date().toLocaleTimeString());
      }
    });

    socket.on('tournament_update', data => {
      if (data.tournament?.id === Number(id)) {
        setTournament(prev => ({ ...prev, ...data.tournament }));
      }
    });

    socket.on('tournament_deleted', data => {
      if (data.tournamentId === Number(id)) {
        setDeletedNotice(true);
      }
    });

    return () => socket.disconnect();
  }, [id]);

  function toggleFavorite(e, playerId) {
    e.stopPropagation();
    setFavorites(prev => {
      const next = prev.includes(playerId)
        ? prev.filter(x => x !== playerId)
        : [...prev, playerId];
      saveFavorites(next);
      return next;
    });
  }

  if (loading) return <Spinner />;
  if (deletedNotice) {
    return (
      <div className="max-w-3xl mx-auto text-center py-12 px-6 bg-white/100 backdrop-blur-md rounded-2xl border border-white/100 shadow-sm">
        <p className="text-lg text-gray-700 mb-3">This tournament has been removed by an administrator.</p>
        <Link to="/" className="text-sm font-medium underline" style={{ color: '#2d9ea3' }}>
          ← Back to Tournaments
        </Link>
      </div>
    );
  }

  const parMap = buildTournamentParMap(tournament);
  const isStableford = tournament?.format === 'stableford';
  const holesPerRound = tournament?.holes_per_round || (tournament?.holes === 9 ? 9 : 18);
  const rounds = tournament?.rounds || 1;

  const configuredSponsors = tournament?.sponsors || [];
  const additionalSponsors = configuredSponsors.filter(sp => {
    const name = typeof sp === 'string' ? sp : sp?.name;
    return String(name || '').trim().toLowerCase() !== 'hisense';
  });
  const displaySponsors = [{ name: 'Hisense', logoUrl: '/hisense.jpg', lead: true }, ...additionalSponsors];

  // Filter rows
  const filteredRows = leaderboard
    .filter(r => {
      if (divisionFilter !== 'all' && r.gender !== divisionFilter) return false;
      if (groupFilter !== 'all' && r.groupName !== groupFilter) return false;
      if (favOnly && !favorites.includes(r.playerId)) return false;
      if (search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .map(r => r);

  // Re-sort when viewing Net Mode
  const displayRows = netMode
    ? [...filteredRows].sort((a, b) => {
        const aAct = a.playerStatus === 'active';
        const bAct = b.playerStatus === 'active';
        if (aAct !== bAct) return aAct ? -1 : 1;
        if (a.thru === 0 && b.thru === 0) return a.name.localeCompare(b.name);
        if (a.thru === 0) return 1;
        if (b.thru === 0) return -1;
        return isStableford
          ? b.netPoints - a.netPoints || b.thru - a.thru
          : a.netToPar - b.netToPar || b.thru - a.thru;
      })
    : filteredRows;

  const activeRows = displayRows.filter(r => r.playerStatus === 'active');
  const inactiveRows = displayRows.filter(r => r.playerStatus !== 'active');

  // Group tee-times for TEE-TIMES tab
  const teeFlights = [];
  const flightMap = {};
  filteredRows.forEach(r => {
    const key = r.teeTime ? `${r.teeTime}__${r.tee || '1'}` : 'UNASSIGNED';
    if (!flightMap[key]) {
      flightMap[key] = {
        key,
        time: r.teeTime || 'TBD',
        tee: r.tee || '1',
        players: []
      };
      teeFlights.push(flightMap[key]);
    }
    flightMap[key].players.push(r);
  });
  teeFlights.sort((a, b) => {
    if (a.time === 'TBD') return 1;
    if (b.time === 'TBD') return -1;
    return a.time.localeCompare(b.time) || String(a.tee).localeCompare(String(b.tee));
  });

  // Hole range for Hole-by-Hole tab
  const roundStartHole = (selectedRound - 1) * holesPerRound + 1;
  const roundHoles = Array.from({ length: holesPerRound }, (_, i) => roundStartHole + i);

  return (
    <div
      className="leaderboard-page max-w-5xl mx-auto w-full px-1 sm:px-2 py-2 rounded-3xl overflow-visible"
      style={{
        background: 'rgba(255,255,255,.78)',
        backdropFilter: 'blur(2px)',
      }}
    >
      <ErrorBanner message={error} />

      {tournament && (
        <div className="mb-5">
          {/* Top bar: club, title, weather */}
          <div className="bg-white/100 backdrop-blur-md rounded-2xl border border-white/100 shadow-sm p-4 sm:p-5 mb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-1 flex-wrap">
                  <Link to="/" className="hover:underline shrink-0" style={{ color: '#2d9ea3' }}>← Tournaments</Link>
                  <span>·</span>
                  <span className="truncate">{tournament.location || 'MaryLouise Simkins Memorial Golf Club'}</span>
                </div>
                <h1 className="text-xl sm:text-3xl font-semibold text-gray-900 break-words">{tournament.name}</h1>
                <p className="text-xs sm:text-sm text-gray-500 mt-1 flex flex-wrap items-center gap-2">
                  <span>{tournament.date}</span>
                  <span>·</span>
                  <span className="capitalize">{tournament.format}</span>
                  <span>·</span>
                  <span>{rounds} round{rounds > 1 ? 's' : ''} ({tournament.holes} holes)</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {tournament.weather_temp && (
                  <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 text-xs font-medium">
                    {tournament.weather_temp}°C {tournament.weather_condition || ''}
                  </span>
                )}
                <span
                  className={`inline-block px-3 py-1 rounded-full text-xs font-medium uppercase tracking-wider ${
                    tournament.status === 'active' ? 'text-white' : 'bg-gray-100 text-gray-600'
                  }`}
                  style={tournament.status === 'active' ? { backgroundColor: '#2d9ea3' } : {}}
                >
                  {tournament.status === 'active' ? 'Live' : 'Completed'}
                </span>
              </div>
            </div>

            {/* Sponsor Strip */}
            {displaySponsors.length > 0 && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <p className="text-[10px] uppercase tracking-widest text-gray-400 mb-3">Sponsors</p>
                <div className="flex flex-wrap items-center gap-3">
                  {displaySponsors.map((sp, i) => (
                    <div
                      key={`${sp.name || sp}-${i}`}
                      className={`flex items-center justify-center gap-2 rounded-xl border bg-white px-4 shadow-sm
                        ${sp.lead
                          ? 'h-16 border-2 border-gray-300 px-5'
                          : 'h-11 border border-gray-200 px-3'
                        }`}
                    >
                      {sp.logoUrl
                        ? <img
                            src={sp.logoUrl}
                            alt={sp.name}
                            className={sp.lead ? 'h-10 w-auto max-w-[160px] object-contain' : 'h-6 w-auto max-w-[80px] object-contain'}
                          />
                        : <span className={`font-medium text-gray-700 ${sp.lead ? 'text-sm' : 'text-xs'}`}>
                            {typeof sp === 'string' ? sp : sp.name}
                          </span>
                      }
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 mb-4 backdrop-blur-sm">
            <div className="flex flex-wrap items-center gap-2">
              {/* Division select */}
              <select
                value={divisionFilter}
                onChange={e => setDivisionFilter(e.target.value)}
                className="border border-white/100 rounded-xl px-3 py-2 text-xs font-medium bg-white/100 backdrop-blur-md shadow-sm focus:outline-none"
              >
                <option value="all">All Divisions</option>
                <option value="male">Men</option>
                <option value="female">Ladies</option>
              </select>

              {/* Gross / Net toggle */}
              <div className="flex rounded-xl border border-white/100 overflow-hidden bg-white/100 backdrop-blur-md shadow-sm text-xs">
                <button
                  type="button"
                  onClick={() => setNetMode(false)}
                  className="px-3 py-2 font-medium"
                  style={!netMode ? { backgroundColor: '#2d9ea3', color: 'white' } : { color: '#6b7280' }}
                >
                  Gross
                </button>
                <button
                  type="button"
                  onClick={() => setNetMode(true)}
                  className="px-3 py-2 font-medium"
                  style={netMode ? { backgroundColor: '#2d9ea3', color: 'white' } : { color: '#6b7280' }}
                >
                  Net (HCP)
                </button>
              </div>

              {/* Favorites filter */}
              <button
                type="button"
                onClick={() => setFavOnly(f => !f)}
                className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors shadow-sm ${
                  favOnly
                    ? 'bg-amber-50/95 border-amber-300 text-amber-700'
                    : 'bg-white/100 backdrop-blur-md border-white/100 text-gray-600'
                }`}
              >
                {favOnly ? 'Favorites Only' : 'All Players'}
              </button>

              {/* Round selector for Hole-by-Hole */}
              {activeTab === 'holebyhole' && rounds > 1 && (
                <select
                  value={selectedRound}
                  onChange={e => setSelectedRound(Number(e.target.value))}
                  className="ml-auto border border-white/100 rounded-xl px-3 py-2 text-xs font-medium bg-white/100 backdrop-blur-md shadow-sm"
                >
                  {Array.from({ length: rounds }, (_, i) => (
                    <option key={i + 1} value={i + 1}>Round {i + 1}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search player name…"
                  className="w-full pl-3.5 pr-8 py-2 border border-white/100 rounded-xl text-sm bg-white/100 backdrop-blur-md shadow-sm focus:outline-none focus:ring-2"
                  style={{ '--tw-ring-color': '#2d9ea3' }}
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Handicap Group Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {['all', 'Group A', 'Group B', 'Group C'].map(grp => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setGroupFilter(grp)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors shadow-sm ${
                      groupFilter === grp
                        ? 'bg-gray-900 text-white border-gray-900'
                        : 'bg-white/100 backdrop-blur-md text-gray-700 border-white/100 hover:bg-white'
                    }`}
                  >
                    {grp === 'all' ? 'All Groups' : grp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main Tabs + Freq Label */}
          <div className="flex items-center justify-between bg-white/80 backdrop-blur-md rounded-t-2xl px-3 pt-1.5 border border-white/100 border-b-white mb-0 shadow-sm">
            <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
              {[
                ['leaderboard', 'LEADERBOARD'],
                ['holebyhole', 'HOLE-BY-HOLE'],
                ['teetimes', 'TEE-TIMES']
              ].map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`px-3 sm:px-4 py-2.5 text-[11px] sm:text-xs tracking-wider font-semibold whitespace-nowrap border-b-2 transition-colors rounded-t-lg ${
                    activeTab === tabKey
                      ? 'border-[#2d9ea3] text-white bg-[#2d9ea3] shadow-sm'
                      : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-white/70'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-xs text-gray-600 pb-1 shrink-0">
              Freq: {tournament.scoring_freq || 'Hole-by-Hole'}
            </span>
          </div>
        </div>
      )}

      {/* ── TAB 1: LEADERBOARD ── */}
      {!error && tournament && activeTab === 'leaderboard' && (() => {
        const colCount = rounds > 1 ? 8 : 7;
        return (
          <div className="leaderboard-white relative rounded-b-2xl shadow-lg border-2 border-solid border-white overflow-hidden bg-white">
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <img
                src="/jingle-tournamen.png"
                alt=""
                className="h-full w-full scale-[1.05] object-cover object-center blur-[3px] brightness-[1.08]"
              />
              <div className="absolute inset-0 bg-white/72" />
            </div>
            <div className="relative z-10 overflow-x-auto">
              <table className="w-full min-w-[360px] table-fixed sm:min-w-full sm:table-auto border-collapse border border-solid border-gray-300">
                <thead className="bg-gray-50 text-gray-600 text-[10px] sm:text-xs uppercase tracking-wider border-b-2 border-gray-200">
                  <tr>
                    <th className="px-0.5 text-center align-middle w-[34px] border-r border-gray-200">POS</th>
                    <th className="px-1 text-center w-[28px]">⇅</th>
                    <th className="px-1 text-left w-[105px] border-r border-gray-200">PLAYER</th>
                    <th className="px-0.5 text-center w-[40px] border-r border-gray-200">{isStableford ? 'PTS' : 'PAR'}</th>
                    <th className="px-0.5 text-center w-[38px] border-r border-gray-200">TOT</th>
                    <th className="px-0.5 text-center w-[38px] border-r border-gray-200">THRU</th>
                    {rounds > 1 && <th className="px-0.5 text-center w-[38px] border-r border-gray-200">DAY</th>}
                    <th className="px-0.5 text-center w-[38px]">RND</th>
                  </tr>
                </thead>
                <tbody>
                  {displayRows.length === 0 ? (
                    <tr>
                      <td colSpan={colCount} className="text-center py-10 text-gray-400 text-sm">
                        No players match the current filter.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {activeRows.map((row, idx) => {
                        const change = posChanges[row.playerId];
                        const isExpanded = expandedPlayerId === row.playerId;
                        const isFav = favorites.includes(row.playerId);
                        const rankPos = netMode ? idx + 1 : row.position;

                        return (
                          <Fragment key={row.playerId}>
                            <tr
                              className={`border-b border-gray-200 transition-colors ${
                                isExpanded ? 'bg-teal-50/40' : idx % 2 === 0 ? 'bg-white hover:bg-gray-50' : 'bg-gray-50/50 hover:bg-gray-100/60'
                              }`}                            >
                              <td className="px-0.5 sm:px-3 py-2.5 sm:py-3 text-center align-middle font-semibold text-xs sm:text-sm text-gray-800 whitespace-nowrap border border-solid border-gray-300">
                                <span className={rankPos === 1 ? 'text-[#1e8e92] font-bold' : ''}>
                                  {netMode ? (row.thru > 0 ? rankPos : '—') : row.posDisplay}
                                </span>
                              </td>
                              <td className="px-0 sm:px-2 py-2.5 sm:py-3 text-center">
                                <MoveCell change={change} />
                              </td>
                              <td className="px-1 sm:px-3 py-2.5 sm:py-3 border-r border-gray-200 overflow-hidden">
                                <div className="flex items-center gap-1 min-w-0">
                                  <CountryFlag code={row.country} />
                                  <button
                                    type="button"
                                    onClick={() => setExpandedPlayerId(isExpanded ? null : row.playerId)}
                                    title={row.name}
                                    className="font-medium text-[11px] sm:text-sm text-gray-900 truncate hover:underline text-left max-w-[68px] sm:max-w-none"
                                  >
                                    {formatPlayerName(row.name)}
                                  </button>
                                </div>
                              </td>
                              <td className="px-0.5 sm:px-3 py-2.5 sm:py-3 text-center font-semibold text-xs sm:text-sm whitespace-nowrap border-r border-gray-200">
                                {row.thru === 0 ? <span className="text-gray-300">—</span> : isStableford ? (
                                  <span className="text-gray-900">{netMode ? row.netPoints : row.points}</span>
                                ) : (
                                  <ToParText value={netMode ? row.netToPar : row.toPar} display={netMode ? row.netToParDisplay : row.toParDisplay} />
                                )}
                              </td>
                              <td className="px-0.5 sm:px-3 py-2.5 sm:py-3 text-center font-semibold text-gray-900 text-xs sm:text-sm whitespace-nowrap border-r border-gray-200">
                                {row.thru > 0 ? (netMode ? row.netStrokes : row.totalStrokes) : '—'}
                              </td>
                              <td className="px-0.5 sm:px-3 py-2.5 sm:py-3 text-center text-xs sm:text-sm text-gray-600 whitespace-nowrap border-r border-gray-200">
                                {row.thru === tournament.holes ? <span className="font-semibold text-gray-900">F</span> : row.thru > 0 ? row.thru : (row.teeTime || '—')}
                              </td>
                              {rounds > 1 && (
                                <td className="px-0.5 sm:px-3 py-2.5 sm:py-3 text-center text-xs sm:text-sm whitespace-nowrap border-r border-gray-200">
                                  <ToParText value={row.todayToPar} display={row.todayToParDisplay} />
                                </td>
                              )}
                              <td className="px-0.5 sm:px-3 py-2.5 sm:py-3 text-center text-xs sm:text-sm whitespace-nowrap">
                                {row.thru > 0 ? <span className="inline-block px-1.5 py-0.5 rounded font-semibold text-[11px] text-gray-700 bg-gray-100/80">{getCurrentRoundDisplay(row)}</span> : <span className="text-gray-300">—</span>}
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr>
                                <td colSpan={colCount} className="p-0">
                                  <InlinePlayerCard
                                    row={row}
                                    tournament={tournament}
                                    parMap={parMap}
                                    netMode={netMode}
                                    change={change}
                                  />
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}

                      {/* Cut / MC / WD / DQ Section */}
                      {inactiveRows.length > 0 && (
                        <tr>
                          <td colSpan={colCount} className="bg-gray-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                            Missed Cut / Withdrawn
                          </td>
                        </tr>
                      )}
                      {inactiveRows.map(row => (
                        <tr
                          key={row.playerId}
                          onClick={() => setExpandedPlayerId(expandedPlayerId === row.playerId ? null : row.playerId)}
                          className="border-b border-gray-100 text-gray-400 bg-gray-50/40 cursor-pointer hover:bg-gray-50"
                        >
                          <td className="px-2.5 sm:px-3 py-2.5 font-medium text-xs sm:text-sm whitespace-nowrap">{row.playerStatus}</td>
                          <td className="px-1.5 sm:px-2 py-2.5 text-center">-</td>
                          <td className="px-2.5 sm:px-3 py-2.5 text-xs sm:text-sm">
                            <div className="flex items-center gap-2">
                              <CountryFlag code={row.country} />
                              <span className="whitespace-nowrap">{row.name}</span>
                            </div>
                          </td>
                          <td className="px-2 sm:px-3 py-2.5 text-center text-xs sm:text-sm whitespace-nowrap">
                            {getCurrentRoundDisplay(row)}
                          </td>
                          <td className="px-2 sm:px-3 py-2.5 text-center text-xs sm:text-sm whitespace-nowrap">
                            {isStableford ? row.points : row.toParDisplay}
                          </td>
                          <td className="px-2 sm:px-3 py-2.5 text-center text-xs sm:text-sm whitespace-nowrap">{row.thru || '—'}</td>
                          {rounds > 1 && <td className="px-2.5 sm:px-3 py-2.5 text-center text-xs sm:text-sm">-</td>}
                          <td className="px-2.5 sm:px-3 py-2.5 text-center text-xs sm:text-sm whitespace-nowrap">{row.totalStrokes || '—'}</td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ── TAB 2: HOLE-BY-HOLE ── */}
      {!error && tournament && activeTab === 'holebyhole' && (
        <div className="overflow-x-auto bg-white/100 backdrop-blur-md rounded-b-2xl shadow-sm border border-t-0 border-white/100">
          <table className="holebyhole-table w-full border-collapse min-w-max text-xs border-2 border-solid border-gray-300">
            <thead className="bg-gray-50 text-gray-500 uppercase tracking-wider border-b border-gray-200">
              <tr>
                <th className="px-3 py-3 text-left w-12">POS</th>
                <th className="px-2 py-3 text-center w-8">⇅</th>
                <th className="px-3 py-3 text-left sticky left-0 bg-gray-50 z-10 min-w-[140px]">PLAYER</th>
                <th className="px-3 py-3 text-center w-16">{isStableford ? 'PTS' : 'TTPAR'}</th>
                {roundHoles.map(h => (
                  <th key={h} className="px-1.5 py-3 text-center w-9">
                    {((h - 1) % holesPerRound) + 1}
                  </th>
                ))}
              </tr>
              <tr className="bg-gray-50/70 border-b border-gray-200 text-gray-400">
                <td className="px-3 py-2 font-medium" colSpan={2}>PAR</td>
                <td className="px-3 py-2 sticky left-0 bg-gray-50/70 z-10"></td>
                <td className="px-3 py-2 text-center font-medium">
                  {roundHoles.reduce((s, h) => s + (parMap[h] || DEFAULT_PARS_18[(h - 1) % 18]), 0)}
                </td>
                {roundHoles.map(h => (
                  <td key={h} className="px-1.5 py-2 text-center">
                    {parMap[h] || DEFAULT_PARS_18[(h - 1) % 18]}
                  </td>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayRows.map(row => {
                const change = posChanges[row.playerId];
                const scoreMap = {};
                (row.scores || []).forEach(s => {
                  scoreMap[s.hole] = netMode ? s.netStrokes : s.strokes;
                });
                return (
                  <tr key={row.playerId} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-3 py-2.5 font-semibold text-gray-700">{row.posDisplay}</td>
                    <td className="px-2 py-2.5 text-center"><MoveCell change={change} /></td>
                    <td className="px-3 py-2.5 font-medium text-gray-900 sticky left-0 bg-white z-10">
                      <Link to={`/scorecard/${id}/${row.playerId}`} className="hover:underline flex items-center gap-2">
                        <CountryFlag code={row.country} />
                        <span className="whitespace-nowrap">{row.name}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold">
                      {isStableford
                        ? (netMode ? row.netPoints : row.points)
                        : <ToParText
                            value={netMode ? row.netToPar : row.toPar}
                            display={row.thru > 0 ? (netMode ? row.netToParDisplay : row.toParDisplay) : '—'}
                          />}
                    </td>
                    {roundHoles.map(h => {
                      const holePar = parMap[h] || DEFAULT_PARS_18[(h - 1) % 18];
                      return (
                        <td key={h} className="px-1 py-2 text-center">
                          <ScoreBadge strokes={scoreMap[h]} par={holePar} size="sm" />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── TAB 3: TEE-TIMES ── */}
      {!error && tournament && activeTab === 'teetimes' && (
        <div className="bg-white/100 backdrop-blur-md rounded-b-2xl shadow-sm border border-t-0 border-white/100 overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[440px] sm:min-w-0">
              <div className="grid grid-cols-12 px-3 sm:px-4 py-3 bg-gray-50 border-b border-gray-200 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-gray-500">
                <div className="col-span-3 sm:col-span-2">TIME</div>
                <div className="col-span-1 sm:col-span-2 text-center">TEE</div>
                <div className="col-span-5 sm:col-span-5">PLAYERS</div>
                <div className="col-span-3 sm:col-span-3 text-right">STATUS</div>
              </div>
              {teeFlights.length === 0 ? (
                <div className="text-center py-10 text-gray-400 text-sm">No players enrolled yet.</div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {teeFlights.map(fl => {
                    const anyFinished = fl.players.every(p => p.thru === tournament.holes);
                    const anyStarted = fl.players.some(p => p.thru > 0);
                    const statusText = anyFinished ? 'Finished' : anyStarted ? 'On Course' : 'Scheduled';
                    return (
                      <div key={fl.key} className="grid grid-cols-12 items-center px-3 sm:px-4 py-3 text-xs sm:text-sm hover:bg-gray-50 gap-1">
                        <div className="col-span-3 sm:col-span-2 font-medium text-blue-600">{fl.time}</div>
                        <div className="col-span-1 sm:col-span-2 text-center text-gray-700">{fl.tee}</div>
                        <div className="col-span-5 sm:col-span-5 space-y-1 min-w-0">
                          {fl.players.map(p => (
                            <div key={p.playerId} className="flex items-center gap-2 min-w-0">
                              <CountryFlag code={p.country} />
                              <Link
                                to={`/scorecard/${id}/${p.playerId}`}
                                className="text-gray-900 hover:underline font-medium truncate"
                              >
                                {p.name}
                              </Link>
                            </div>
                          ))}
                        </div>
                        <div className="col-span-3 sm:col-span-3 text-right text-[11px] sm:text-xs text-gray-500">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full whitespace-nowrap ${
                              statusText === 'On Course'
                                ? 'bg-emerald-50 text-emerald-700'
                                : statusText === 'Finished'
                                ? 'bg-gray-100 text-gray-600'
                                : 'text-gray-400'
                            }`}
                          >
                            {statusText}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lastUpdate && (
        <div className="mt-3 flex justify-end">
          <span className="inline-block px-3 py-1 rounded-full bg-white/100 backdrop-blur-md border border-white/100 shadow-sm text-xs text-gray-600">
            Last updated: {lastUpdate}
          </span>
        </div>
      )}

      {/* ── Footer — stops overscroll ── */}
      <footer className="border-gray-200 pt-4 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <img src="/logo.png" alt="MaryLouise Simkins Memorial Golf Club" className="h-12 w-auto opacity-80" />
        </div>
        <p className="text-xs text-gray-400 font-light tracking-wider uppercase">
          MaryLouise Simkins Memorial Golf Club · Namulonge
        </p>
      </footer>
    </div>
  );
}
