import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../api';

function ScoreCell({ toPar }) {
  if (toPar === null || toPar === undefined) return <span className="text-gray-400">—</span>;
  if (toPar < 0) return <span className="text-red-600 font-bold">{toPar}</span>;
  if (toPar === 0) return <span className="text-gray-800">E</span>;
  return <span className="text-gray-500">+{toPar}</span>;
}

export default function Leaderboard() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);

  useEffect(() => {
    api.get(`/tournaments/${id}`).then(r => {
      setTournament(r.data);
      setLeaderboard(r.data.leaderboard || []);
      setLoading(false);
    }).catch(() => setLoading(false));

    const socket = io('/', { path: '/socket.io' });
    socket.on('score_update', data => {
      if (data.tournamentId === Number(id)) {
        setLeaderboard(data.leaderboard);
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

  if (loading) return <div className="text-center py-12 text-gray-500">Loading leaderboard...</div>;
  if (!tournament) return <div className="text-center py-12 text-red-500">Tournament not found.</div>;

  const isStableford = tournament.format === 'stableford';

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-green-900">{tournament.name}</h1>
            <p className="text-gray-500 mt-1">{tournament.date} · {tournament.holes} holes · {tournament.format}</p>
          </div>
          <div className="text-right">
            <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
              tournament.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
            }`}>
              {tournament.status}
            </span>
            {lastUpdate && <p className="text-xs text-gray-400 mt-1">Updated {lastUpdate}</p>}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-hidden">
        <table className="w-full">
          <thead className="bg-green-900 text-white">
            <tr>
              <th className="px-4 py-3 text-left w-12">Pos</th>
              <th className="px-4 py-3 text-left">Player</th>
              <th className="px-4 py-3 text-center w-16">Thru</th>
              {!isStableford && <th className="px-4 py-3 text-center w-20">Score</th>}
              <th className="px-4 py-3 text-center w-20">{isStableford ? 'Points' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.length === 0 && (
              <tr><td colSpan="5" className="text-center py-8 text-gray-400">No scores yet</td></tr>
            )}
            {leaderboard.map((row, i) => (
              <tr key={row.playerId} className={`border-b border-gray-100 hover:bg-gray-50 ${
                i === 0 ? 'bg-gold-300/10' : ''
              }`}>
                <td className="px-4 py-3">
                  <span className={`font-bold ${
                    i === 0 ? 'text-gold-500' : 'text-gray-500'
                  }`}>{row.position}</span>
                </td>
                <td className="px-4 py-3">
                  <Link to={`/scorecard/${id}/${row.playerId}`} className="font-medium text-green-900 hover:underline">
                    {row.name}
                  </Link>
                  {row.handicap > 0 && <span className="text-xs text-gray-400 ml-1">(HCP {row.handicap})</span>}
                </td>
                <td className="px-4 py-3 text-center text-gray-600">
                  {row.thru === tournament.holes ? <span className="font-semibold">F</span> : row.thru}
                </td>
                {!isStableford && (
                  <td className="px-4 py-3 text-center">
                    {row.thru > 0 ? <ScoreCell toPar={row.toPar} /> : <span className="text-gray-300">—</span>}
                  </td>
                )}
                <td className="px-4 py-3 text-center font-bold text-green-900">
                  {row.thru > 0 ? (isStableford ? row.points : row.totalStrokes) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
