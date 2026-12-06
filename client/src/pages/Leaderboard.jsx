import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

function ScoreCell({ toPar }) {
  if (toPar === null || toPar === undefined) return <span className="text-gray-400">—</span>;
  if (toPar < 0) return <span className="text-red-600 font-bold">{toPar}</span>;
  if (toPar === 0) return <span className="text-gray-900">E</span>;
  return <span className="text-gray-500">+{toPar}</span>;
}

export default function Leaderboard() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);

  // Track previous positions for change indicators
  const prevPositions = useRef(null);
  const [posChanges, setPosChanges] = useState({});

  useEffect(() => {
    api.get(`/tournaments/${id}`)
      .then(r => {
        setTournament(r.data);
        setLeaderboard(r.data.leaderboard || []);
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load leaderboard.');
        setLoading(false);
      });

    const socket = io('/', { path: '/socket.io' });

    socket.on('score_update', data => {
      if (data.tournamentId === Number(id)) {
        setLeaderboard(prev => {
          // Build change map
          if (prevPositions.current !== null) {
            const changes = {};
            data.leaderboard.forEach(row => {
              const oldPos = prevPositions.current[row.playerId];
              if (oldPos !== undefined) {
                if (row.position < oldPos) changes[row.playerId] = 'up';
                else if (row.position > oldPos) changes[row.playerId] = 'down';
                else changes[row.playerId] = 'same';
              }
            });
            setPosChanges(changes);
          }
          // Store new positions
          const newPosMap = {};
          data.leaderboard.forEach(row => { newPosMap[row.playerId] = row.position; });
          prevPositions.current = newPosMap;

          return data.leaderboard;
        });
        setLastUpdate(new Date().toLocaleTimeString());
      }
    });

    socket.on('tournament_update', data => {
      if (data.tournament?.id === Number(id)) {
        setTournament(prev => ({ ...prev, ...data.tournament }));
      }
    });

    return () => socket.disconnect();
  }, [id]);

  if (loading) return <Spinner />;

  return (
    <div className="max-w-4xl mx-auto">
      <ErrorBanner message={error} />

      {tournament && (
        <div className="mb-6">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold text-green-900">{tournament.name}</h1>
              <p className="text-gray-500 mt-1">
                {tournament.date} · {tournament.format} · {tournament.holes} holes
              </p>
            </div>
            <div className="text-right">
              <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                tournament.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
              }`}>
                {tournament.status}
              </span>
            </div>
          </div>
        </div>
      )}

      {!error && tournament && (
        <div className="overflow-x-auto">
          <div className="bg-white rounded-xl shadow overflow-hidden min-w-[480px]">
            <table className="w-full">
              <thead className="bg-green-900 text-white">
                <tr>
                  <th className="px-4 py-3 text-left w-16">Pos</th>
                  <th className="px-4 py-3 text-left">Player</th>
                  <th className="px-4 py-3 text-center w-16">Thru</th>
                  <th className="px-4 py-3 text-center w-20">Today</th>
                  <th className="px-4 py-3 text-center w-24">Total Strokes</th>
                  {tournament.format === 'stableford' && (
                    <th className="px-4 py-3 text-center w-20">Points</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={tournament.format === 'stableford' ? 6 : 5} className="text-center py-8 text-gray-400">
                      No scores recorded yet — check back soon.
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((row, i) => {
                    const change = posChanges[row.playerId];
                    return (
                      <tr key={row.playerId} className={`border-b border-gray-100 hover:bg-gray-50 ${
                        i === 0 ? 'bg-gold-300/10' : ''
                      }`}>
                        <td className="px-4 py-3">
                          <span className={`font-bold ${i === 0 ? 'text-gold-500' : 'text-gray-500'}`}>
                            {MEDALS[row.position] || row.position}
                          </span>
                          {change === 'up' && <span className="ml-1 text-green-600 text-xs">▲</span>}
                          {change === 'down' && <span className="ml-1 text-red-500 text-xs">▼</span>}
                        </td>
                        <td className="px-4 py-3">
                          <Link to={`/scorecard/${id}/${row.playerId}`} className="font-medium text-green-900 hover:underline">
                            {row.name}
                          </Link>
                          {row.handicap > 0 && <span className="text-xs text-gray-400 ml-1">(HCP {row.handicap})</span>}
                        </td>
                        <td className="px-4 py-3 text-center text-gray-600">
                          {tournament && row.thru === tournament.holes
                            ? <span className="font-semibold">F</span>
                            : row.thru}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {row.thru > 0 ? <ScoreCell toPar={row.toPar} /> : <span className="text-gray-300">—</span>}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-green-900">
                          {row.thru > 0 ? row.totalStrokes : '—'}
                        </td>
                        {tournament.format === 'stableford' && (
                          <td className="px-4 py-3 text-center font-bold text-green-900">
                            {row.thru > 0 ? row.points : '—'}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {lastUpdate && (
        <p className="text-xs text-gray-400 mt-2 text-right">Last updated: {lastUpdate}</p>
      )}
    </div>
  );
}
