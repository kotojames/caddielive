import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';

function scoreCellClass(strokes, par) {
  if (!strokes || !par) return '';
  const diff = strokes - par;
  if (diff <= -2) return 'bg-red-700 text-white rounded';
  if (diff === -1) return 'bg-red-100 text-red-700 font-bold rounded';
  if (diff === 0) return '';
  if (diff === 1) return 'bg-yellow-100 text-yellow-700 rounded';
  return 'bg-orange-100 text-orange-700 rounded';
}

function scoreVsPar(strokes, par) {
  if (!strokes || !par) return null;
  const diff = strokes - par;
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export default function Scorecard() {
  const { tournamentId, playerId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${tournamentId}`),
      api.get(`/tournaments/${tournamentId}/scores`)
    ])
      .then(([tRes, sRes]) => {
        const tournament = tRes.data;
        const allScores = sRes.data;
        const playerScores = allScores.filter(s => s.player_id === Number(playerId));
        const player = tournament.players?.find(p => p.id === Number(playerId));
        const scoreMap = {};
        playerScores.forEach(s => { scoreMap[s.hole] = s.strokes; });
        setData({ tournament, player, scoreMap });
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load scorecard.');
        setLoading(false);
      });
  }, [tournamentId, playerId]);

  if (loading) return <Spinner />;

  if (error) return (
    <div className="max-w-4xl mx-auto">
      <ErrorBanner message={error} />
    </div>
  );

  if (!data || !data.player) return <div className="text-center py-12 text-red-500">Player not found.</div>;

  const { tournament, player, scoreMap } = data;
  const pars = tournament.pars || [];
  const parMap = {};
  pars.forEach(p => { parMap[p.hole] = p.par; });
  const holes = Array.from({ length: tournament.holes }, (_, i) => i + 1);

  const totalStrokes = holes.reduce((s, h) => s + (scoreMap[h] || 0), 0);
  const totalPar = pars.reduce((s, p) => s + p.par, 0);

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
          {holeList.map(h => {
            const label = scoreVsPar(scoreMap[h], parMap[h]);
            return (
              <td key={h} className={`px-2 py-2 text-center ${scoreCellClass(scoreMap[h], parMap[h])}`}>
                {scoreMap[h] || '—'}
                {label && (
                  <div className="text-xs text-current opacity-70">{label}</div>
                )}
              </td>
            );
          })}
          <td className="px-3 py-2 text-center font-bold text-green-900">{groupStrokes || '—'}</td>
        </tr>
      </>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6 flex items-center gap-4 flex-wrap">
        <Link to={`/leaderboard/${tournamentId}`} className="text-green-700 hover:underline text-sm no-print">← Leaderboard</Link>
        <div>
          <h1 className="text-2xl font-bold text-green-900">{player.name}</h1>
          <p className="text-sm text-gray-500">{tournament.name}</p>
          {player.handicap > 0 && (
            <p className="text-xs text-gray-400">HCP {player.handicap}</p>
          )}
        </div>
        <div className="ml-auto no-print">
          <button
            onClick={() => window.print()}
            className="bg-green-900 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-800 no-print"
          >
            Print Scorecard
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="bg-white rounded-xl shadow min-w-max">
          <table className="w-full">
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
      </div>

      <div className="mt-4 text-center text-sm text-gray-500">
        Par {totalPar} · {totalStrokes ? `${totalStrokes > totalPar ? '+' : ''}${totalStrokes - totalPar} vs par` : 'No scores yet'}
      </div>
    </div>
  );
}
