import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';
import ScoreBadge from '../components/ScoreBadge';
import {
  ALL_HOLES,
  DEFAULT_PARS_18,
  buildTournamentParMap,
  calcNetStrokes,
  formatToPar,
  getCountryFlag,
  getCountryName,
  stablefordPoints
} from '../utils/golf';

const printStyles = `
@media print {
  .no-print { display: none !important; }
  body { background: white !important; }
  .print-scorecard { box-shadow: none !important; border: none !important; }
  @page { size: landscape; margin: 10mm; }
}
`;

function ScoreRow({ holeData, scoreMap, showNet, handicap, format, teeGender }) {
  const totStrokes = holeData.reduce((s, h) => s + (scoreMap[h.hole] || 0), 0);
  const totPar     = holeData.reduce((s, h) => s + h.par, 0);
  const totYards   = holeData.reduce(
    (s, h) => s + (teeGender === 'ladies' ? h.yards_ladies : h.yards_men),
    0
  );
  const totPts = format === 'stableford'
    ? holeData.reduce((s, h) => s + stablefordPoints(scoreMap[h.hole], h.par), 0)
    : null;

  const isFront = ((holeData[0].hole - 1) % 18) < 9;

  return (
    <>
      <tr className="bg-teal-700 text-white text-xs tracking-widest">
        <td className="px-3 py-2 uppercase text-teal-100 w-28 font-medium">HOLE</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-2 text-center w-10 font-medium">
            {((h.hole - 1) % 18) + 1}
          </td>
        ))}
        <td className="px-3 py-2 text-center font-semibold">{isFront ? 'OUT' : 'IN'}</td>
      </tr>

      <tr className="bg-gray-50 text-xs">
        <td className="px-3 py-1.5 text-gray-500 uppercase tracking-wider">
          Yards ({teeGender === 'ladies' ? 'Ladies' : 'Men'})
        </td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-1.5 text-center text-gray-600">
            {teeGender === 'ladies' ? h.yards_ladies : h.yards_men}
          </td>
        ))}
        <td className="px-3 py-1.5 text-center font-medium text-gray-700">{totYards}</td>
      </tr>

      <tr className="bg-teal-50 text-xs">
        <td className="px-3 py-1.5 text-teal-700 font-medium uppercase tracking-wider">Par</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-1.5 text-center text-teal-700 font-medium">{h.par}</td>
        ))}
        <td className="px-3 py-1.5 text-center font-semibold text-teal-700">{totPar}</td>
      </tr>

      <tr className="text-xs border-b border-gray-100">
        <td className="px-3 py-1.5 text-gray-400 uppercase tracking-wider">S.I.</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-1.5 text-center text-gray-400">{h.si}</td>
        ))}
        <td className="px-3 py-1.5 text-center text-gray-400">—</td>
      </tr>

      <tr className="border-b-2 border-teal-200 text-sm">
        <td className="px-3 py-2 font-medium text-gray-700 uppercase tracking-wider text-xs">Score</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-1.5 text-center">
            <ScoreBadge strokes={scoreMap[h.hole]} par={h.par} />
          </td>
        ))}
        <td className="px-3 py-2 text-center font-semibold text-teal-700">
          <div>{totStrokes || '—'}</div>
          {totStrokes > 0 && (
            <div className="text-[11px] text-gray-400 font-normal">
              {formatToPar(totStrokes - totPar)}
            </div>
          )}
        </td>
      </tr>

      {format === 'stableford' && (
        <tr className="bg-purple-50 text-xs border-b border-purple-100">
          <td className="px-3 py-1.5 text-purple-600 uppercase tracking-wider font-medium">Pts</td>
          {holeData.map(h => {
            const pts = stablefordPoints(scoreMap[h.hole], h.par);
            return (
              <td
                key={h.hole}
                className={`px-1 py-1.5 text-center ${
                  pts >= 3 ? 'text-red-600 font-semibold' : pts === 0 ? 'text-gray-300' : 'text-purple-700'
                }`}
              >
                {scoreMap[h.hole] ? pts : '—'}
              </td>
            );
          })}
          <td className="px-3 py-1.5 text-center font-semibold text-purple-700">{totPts}</td>
        </tr>
      )}

      {showNet && handicap > 0 && (
        <tr className="bg-blue-50 text-xs border-b border-blue-100">
          <td className="px-3 py-1.5 text-blue-600 uppercase tracking-wider font-medium">Net</td>
          {holeData.map(h => {
            const net = calcNetStrokes(scoreMap[h.hole], handicap, h.si);
            return (
              <td key={h.hole} className="px-1 py-1.5 text-center text-blue-700">
                {net !== null ? net : '—'}
              </td>
            );
          })}
          <td className="px-3 py-1.5 text-center font-semibold text-blue-700">
            {holeData.reduce((s, h) => s + (calcNetStrokes(scoreMap[h.hole], handicap, h.si) || 0), 0) || '—'}
          </td>
        </tr>
      )}
    </>
  );
}

export default function Scorecard() {
  const { tournamentId, playerId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showNet, setShowNet] = useState(true);
  const [teeGender, setTeeGender] = useState('men');

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${tournamentId}`),
      api.get(`/tournaments/${tournamentId}/scores`),
    ])
      .then(([tRes, sRes]) => {
        const tournament = tRes.data;
        const playerScores = sRes.data.filter(s => s.player_id === Number(playerId));
        const player = tournament.players?.find(p => p.id === Number(playerId));
        const scoreMap = {};
        playerScores.forEach(s => { scoreMap[s.hole] = s.strokes; });
        if (player?.gender === 'female') setTeeGender('ladies');
        setData({ tournament, player, scoreMap });
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load scorecard.');
        setLoading(false);
      });
  }, [tournamentId, playerId]);

  if (loading) return <Spinner />;
  if (error) return <div className="max-w-5xl mx-auto"><ErrorBanner message={error} /></div>;
  if (!data?.player) {
    return (
      <div className="max-w-md mx-auto text-center py-12 px-6 bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm text-red-500">
        Player not found.
      </div>
    );
  }

  const { tournament, player, scoreMap } = data;
  const parMap = buildTournamentParMap(tournament);
  const holesPerRound = tournament.holes_per_round || (tournament.holes === 9 ? 9 : 18);
  const rounds = tournament.rounds || 1;
  const format = tournament.format || 'stroke';
  const hcp = player.handicap || 0;

  function getHoleDataForRound(roundIndex) {
    return ALL_HOLES.slice(0, holesPerRound).map(h => {
      const absHole = h.hole + roundIndex * holesPerRound;
      return {
        ...h,
        hole: absHole,
        par: parMap[absHole] || h.par || DEFAULT_PARS_18[(h.hole - 1) % 18],
      };
    });
  }

  const allTournamentHoles = Array.from({ length: rounds }, (_, r) => getHoleDataForRound(r)).flat();
  const playedHoles = allTournamentHoles.filter(h => scoreMap[h.hole]);
  const totalStrokes = playedHoles.reduce((s, h) => s + scoreMap[h.hole], 0);
  const playedPar = playedHoles.reduce((s, h) => s + h.par, 0);
  const coursePar = allTournamentHoles.reduce((s, h) => s + h.par, 0);
  const totalPoints = format === 'stableford'
    ? playedHoles.reduce((s, h) => s + stablefordPoints(scoreMap[h.hole], h.par), 0)
    : null;

  const toParTotal = playedHoles.length > 0 ? formatToPar(totalStrokes - playedPar) : '—';

  return (
    <>
      <style>{printStyles}</style>
      <div className="max-w-5xl mx-auto">
        <div className="mb-6 bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4 print:bg-white print:border-0 print:shadow-none print:p-0">
          <div>
            <Link to={`/leaderboard/${tournamentId}`} className="text-xs tracking-wider no-print hover:underline" style={{ color: '#2d9ea3' }}>
              ← Leaderboard
            </Link>
            <div className="mt-2 flex items-center gap-3">
              <img src="/logo.png" alt="Club logo" className="h-16 w-auto" />
              <div>
                <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                  <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-600 font-semibold">
                    {player.country || 'UG'}
                  </span>
                  <span>{player.name}</span>
                </h1>
                <p className="text-sm text-gray-500">{tournament.name}</p>
                <div className="flex flex-wrap gap-3 mt-0.5 text-xs text-gray-400">
                  <span>{getCountryName(player.country)}</span>
                  {hcp > 0 && <span>HCP {hcp}</span>}
                  <span>{tournament.date}</span>
                  <span>{rounds} round{rounds > 1 ? 's' : ''} · {tournament.holes} holes</span>
                  <span className="capitalize">{format}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 items-end no-print">
            <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs bg-white">
              {[['men', 'Men Tees'], ['ladies', 'Ladies Tees']].map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setTeeGender(v)}
                  className="px-3 py-1.5 font-medium transition-colors"
                  style={teeGender === v ? { backgroundColor: '#2d9ea3', color: 'white' } : { color: '#6b7280' }}
                >
                  {l}
                </button>
              ))}
            </div>
            {hcp > 0 && (
              <button
                onClick={() => setShowNet(n => !n)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors"
                style={
                  showNet
                    ? { borderColor: '#2d9ea3', color: '#2d9ea3', backgroundColor: '#f0fafb' }
                    : { borderColor: '#d1d5db', color: '#9ca3af' }
                }
              >
                {showNet ? 'Net Score: On' : 'Net Score: Off'}
              </button>
            )}
            <button
              onClick={() => window.print()}
              className="text-xs font-medium px-4 py-2 rounded-lg text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#2d9ea3' }}
            >
              Print Scorecard
            </button>
          </div>
        </div>

        {totalStrokes > 0 && (
          <div className="mb-6 grid grid-cols-3 gap-3">
            <div className="bg-white/90 backdrop-blur-md rounded-xl border border-white/70 shadow-sm p-4 text-center">
              <div className="text-2xl font-semibold text-gray-800">{totalStrokes}</div>
              <div className="text-xs tracking-widest uppercase text-gray-400 mt-1">Total Strokes</div>
            </div>
            <div
              className="rounded-xl border shadow-sm p-4 text-center"
              style={{
                backgroundColor: totalStrokes < playedPar ? '#fef2f2' : totalStrokes === playedPar ? '#f0fafb' : '#fffbeb',
                borderColor: totalStrokes < playedPar ? '#fecaca' : totalStrokes === playedPar ? '#99d9db' : '#fde68a'
              }}
            >
              <div
                className="text-2xl font-semibold"
                style={{ color: totalStrokes < playedPar ? '#dc2626' : totalStrokes === playedPar ? '#2d9ea3' : '#d97706' }}
              >
                {toParTotal}
              </div>
              <div className="text-xs tracking-widest uppercase text-gray-400 mt-1">
                vs Par ({playedPar})
              </div>
            </div>
            {format === 'stableford' ? (
              <div className="bg-purple-50/95 backdrop-blur-md rounded-xl border border-purple-100 shadow-sm p-4 text-center">
                <div className="text-2xl font-semibold text-purple-700">{totalPoints}</div>
                <div className="text-xs tracking-widest uppercase text-purple-400 mt-1">Stableford Pts</div>
              </div>
            ) : (
              <div className="bg-white/90 backdrop-blur-md rounded-xl border border-white/70 shadow-sm p-4 text-center">
                <div className="text-2xl font-semibold text-gray-800">{coursePar}</div>
                <div className="text-xs tracking-widest uppercase text-gray-400 mt-1">Course Par</div>
              </div>
            )}
          </div>
        )}

        {Array.from({ length: rounds }, (_, roundIdx) => {
          const roundHoles = getHoleDataForRound(roundIdx);
          const front = roundHoles.slice(0, 9);
          const back = roundHoles.slice(9);
          const playedRound = roundHoles.filter(h => scoreMap[h.hole]);
          const roundStrokes = playedRound.reduce((s, h) => s + scoreMap[h.hole], 0);
          const roundPlayedPar = playedRound.reduce((s, h) => s + h.par, 0);
          const roundCoursePar = roundHoles.reduce((s, h) => s + h.par, 0);

          return (
            <div key={roundIdx} className="mb-8">
              {rounds > 1 && (
                <h2 className="inline-block px-3 py-1 rounded-full bg-white/90 backdrop-blur-md border border-white/70 shadow-sm text-xs font-semibold tracking-widest uppercase mb-3 print:bg-transparent print:border-0 print:shadow-none print:px-0" style={{ color: '#2d9ea3' }}>
                  Round {roundIdx + 1}
                </h2>
              )}
              <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-white/70 overflow-x-auto print-scorecard">
                <table className="border-collapse min-w-max w-full text-sm">
                  <tbody>
                    <ScoreRow
                      holeData={front}
                      scoreMap={scoreMap}
                      showNet={showNet}
                      handicap={hcp}
                      format={format}
                      teeGender={teeGender}
                    />
                    {back.length > 0 && (
                      <ScoreRow
                        holeData={back}
                        scoreMap={scoreMap}
                        showNet={showNet}
                        handicap={hcp}
                        format={format}
                        teeGender={teeGender}
                      />
                    )}
                  </tbody>
                </table>

                <div className="flex items-center justify-between px-6 py-3 border-t border-gray-100 bg-gray-50">
                  <span className="text-xs tracking-widest uppercase text-gray-400 font-medium">
                    {rounds > 1 ? `Round ${roundIdx + 1} Total` : 'Total'}
                  </span>
                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <div className="text-xs text-gray-400">Par</div>
                      <div className="font-medium text-gray-700">{roundCoursePar}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-gray-400">Strokes</div>
                      <div className="font-semibold text-gray-800">{roundStrokes || '—'}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-gray-400">vs Par</div>
                      <div className="font-semibold" style={{ color: '#2d9ea3' }}>
                        {playedRound.length > 0 ? formatToPar(roundStrokes - roundPlayedPar) : '—'}
                      </div>
                    </div>
                    {format === 'stableford' && (
                      <div className="text-center">
                        <div className="text-xs text-gray-400">Points</div>
                        <div className="font-semibold text-purple-700">
                          {roundHoles.reduce((s, h) => s + stablefordPoints(scoreMap[h.hole], h.par), 0)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <div className="mt-6 inline-flex flex-wrap gap-4 text-xs text-gray-700 bg-white/90 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/70 shadow-sm no-print">
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-400 inline-block" /> Eagle or better
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-full bg-red-600 inline-block" /> Birdie
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded border border-gray-300 bg-white inline-block" /> Par
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-blue-600 inline-block" /> Bogey
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-gray-900 inline-block" /> Double+
          </span>
        </div>
      </div>
    </>
  );
}
