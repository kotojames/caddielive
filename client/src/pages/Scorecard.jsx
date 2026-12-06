import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';

export default function Scorecard() {
  const { tournamentId, playerId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${tournamentId}`),
      api.get(`/tournaments/${tournamentId}/scores`)
    ]).then(([tRes, sRes]) => {
      const tournament = tRes.data;
      const allScores = sRes.data;
      const playerScores = allScores.filter(s => s.player_id === Number(playerId));
      const player = tournament.players?.find(p => p.id === Number(playerId));
      const scoreMap = {};
      playerScores.forEach(s => { scoreMap[s.hole] = s.strokes; });
      setData({ tournament, player, scoreMap });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [tournamentId, playerId]);

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;
  if (!data || !data.player) return <div className="text-center py-12 text-red-500">Player not found.</div>;

  const { tournament, player, scoreMap } = data;
  const pars = tournament.pars || [];
  const parMap = {};
  pars.forEach(p => { parMap[p.hole] = p.par; });
  const holes = Array.from({ length: tournament.holes }, (_, i) => i + 1);

  const totalStrokes = holes.reduce((s, h) => s + (scoreMap[h] || 0), 0);
  const totalPar = pars.reduce((s, p) => s + p.par, 0);

  function cellColor(strokes, par) {
    if (!strokes || !par) return '';
    const diff = strokes - par;
    if (diff <= -1) return 'text-red-600 font-bold';
    if (diff === 0) return 'text-gray-800';
    return 'text-gray-400';
  }

  const front9 = holes.slice(0, 9);
  const back9 = holes.slice(9);

  function HoleGroup({ holeList, label }) {
    const groupPar = holeList.reduce((s, h) => s + (parMap[h] || 0), 0);
    const groupStrokes = holeList.reduce((s, h) => s + (scoreMap[h] || 0), 0);
    return (
      <>
        <tr className="bg-green-900 text-white text-sm">
          <td className="px-3 py-2 font-semibold">{label}</td>
          {holeList.map(h => (
            <td key={h} className="px-2 py-2 text-center w-10">{h}</td>
          ))}
          <td className="px-3 py-2 text-center font-semibold">Tot</td>
        </tr>
        <tr className="bg-green-50 text-sm">
          <td className="px-3 py-2 text-gray-600">Par</td>
          {holeList.map(h => (
            <td key={h} className="px-2 py-2 text-center text-gray-600">{parMap[h] || '—'}</td>
          ))}
          <td className="px-3 py-2 text-center font-semibold text-gray-700">{groupPar || '—'}</td>
        </tr>
        <tr className="bg-white">
          <td className="px-3 py-2 font-medium text-green-900">Score</td>
          {holeList.map(h => (
            <td key={h} className="px-2 py-2 text-center">
              <span className={cellColor(scoreMap[h], parMap[h])}>
                {scoreMap[h] || '—'}
              </span>
            </td>
          ))}
          <td className="px-3 py-2 text-center font-bold text-green-900">{groupStrokes || '—'}</td>
        </tr>
      </>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6 flex items-center gap-4">
        <Link to={`/leaderboard/${tournamentId}`} className="text-green-700 hover:underline text-sm">← Leaderboard</Link>
        <div>
          <h1 className="text-2xl font-bold text-green-900">{player.name}</h1>
          <p className="text-sm text-gray-500">{tournament.name}</p>
        </div>
      </div>
      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full min-w-max">
          <tbody>
            <HoleGroup holeList={front9} label="Front 9" />
            {tournament.holes > 9 && <HoleGroup holeList={back9} label="Back 9" />}
            <tr className="bg-gold-500/10 border-t-2 border-gold-500">
              <td className="px-3 py-3 font-bold text-green-900" colSpan={tournament.holes + 1}>Total</td>
              <td className="px-3 py-3 text-center font-bold text-green-900 text-lg">{totalStrokes || '—'}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-4 text-center text-sm text-gray-500">
        Par {totalPar} · {totalStrokes ? `${totalStrokes > totalPar ? '+' : ''}${totalStrokes - totalPar} vs par` : 'No scores yet'}
      </div>
    </div>
  );
}
