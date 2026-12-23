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
  formatHandicap,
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

function ScoreRow({ holeData, scoreMap, showNet, handicap, handicapType, format, teeGender, roundLabel }) {
  const totStrokes = holeData.reduce((s, h) => s + (scoreMap[h.hole] || 0), 0);
  const totPar     = holeData.reduce((s, h) => s + h.par, 0);
  const totPts = format === 'stableford'
    ? holeData.reduce((s, h) => s + stablefordPoints(scoreMap[h.hole], h.par), 0)
    : null;

  // Map absolute hole number back to course hole 1-9
  const displayHole = h => ((h.hole - 1) % 9) + 1;
  const isFront = ((holeData[0].hole - 1) % 18) < 9;
  const label = isFront ? 'OUT' : 'IN';

  return (
    <>
      {/* HOLE row — dark green header matching scorecard */}
      <tr style={{ backgroundColor: '#1a4731' }} className="text-white text-xs font-bold tracking-wider">
        <td className="px-3 py-2.5 uppercase font-black text-white w-24 border border-gray-800">HOLE</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-2.5 text-center font-black border border-gray-800">
            {displayHole(h)}
          </td>
        ))}
        <td className="px-3 py-2.5 text-center font-black border border-gray-800">{label}</td>
      </tr>

      {/* TEE row — blue background matching scorecard */}
      <tr style={{ backgroundColor: '#1a56a0' }} className="text-white text-xs font-semibold">
        <td className="px-3 py-2 uppercase font-bold text-white border border-gray-800">TEE</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-2 text-center text-xs border border-gray-800">
            {h.tee || `Tee-${displayHole(h)}`}
          </td>
        ))}
        <td className="px-3 py-2 text-center border border-gray-800">—</td>
      </tr>

      {/* GREEN row — white background */}
      <tr className="bg-white text-xs text-gray-700">
        <td className="px-3 py-2 uppercase font-bold border border-gray-300" style={{ color: '#1a4731' }}>GREEN</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-2 text-center border border-gray-300">
            {h.green || `Green-${displayHole(h)}`}
          </td>
        ))}
        <td className="px-3 py-2 text-center border border-gray-300">—</td>
      </tr>

      {/* PAR row — bright green matching scorecard */}
      <tr style={{ backgroundColor: '#22a84a' }} className="text-white text-xs font-bold">
        <td className="px-3 py-2.5 uppercase font-black text-white border border-gray-800">PAR</td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-2.5 text-center font-black border border-gray-800">{h.par}</td>
        ))}
        <td className="px-3 py-2.5 text-center font-black border border-gray-800">{totPar}</td>
      </tr>

      {/* Score row — gray background matching scorecard */}
      <tr className="border-b-2 border-gray-400 text-sm" style={{ backgroundColor: '#d4d4d4' }}>
        <td className="px-3 py-2.5 font-bold text-gray-800 uppercase tracking-wider text-xs border border-gray-400">
          {roundLabel || 'SCORE'}
        </td>
        {holeData.map(h => (
          <td key={h.hole} className="px-1 py-1.5 text-center border border-gray-400">
            <ScoreBadge strokes={scoreMap[h.hole]} par={h.par} />
          </td>
        ))}
        <td className="px-3 py-2.5 text-center font-bold border border-gray-400" style={{ color: '#1a4731' }}>
          <div className="text-base">{totStrokes || '—'}</div>
          {totStrokes > 0 && (
            <div className="text-[11px] text-gray-600 font-normal">
              {formatToPar(totStrokes - totPar)}
            </div>
          )}
        </td>
      </tr>

      {format === 'stableford' && (
        <tr className="bg-purple-50 text-xs border-b border-purple-100">
          <td className="px-3 py-1.5 text-purple-600 uppercase tracking-wider font-medium border border-purple-200">Pts</td>
          {holeData.map(h => {
            const pts = stablefordPoints(scoreMap[h.hole], h.par);
            return (
              <td key={h.hole} className={`px-1 py-1.5 text-center border border-purple-100 ${
                pts >= 3 ? 'text-red-600 font-semibold' : pts === 0 ? 'text-gray-300' : 'text-purple-700'
              }`}>
                {scoreMap[h.hole] ? pts : '—'}
              </td>
            );
          })}
          <td className="px-3 py-1.5 text-center font-semibold text-purple-700 border border-purple-100">{totPts}</td>
        </tr>
      )}

      {showNet && handicap !== 0 && (
        <tr className="bg-blue-50 text-xs border-b border-blue-100">
          <td className="px-3 py-1.5 text-blue-600 uppercase tracking-wider font-medium border border-blue-200">Net</td>
          {holeData.map(h => {
            const net = calcNetStrokes(scoreMap[h.hole], handicap, h.si, handicapType);
            return (
              <td key={h.hole} className="px-1 py-1.5 text-center text-blue-700 border border-blue-100">
                {net !== null ? net : '—'}
              </td>
            );
          })}
          <td className="px-3 py-1.5 text-center font-semibold text-blue-700 border border-blue-100">
            {holeData.reduce((s, h) => s + (calcNetStrokes(scoreMap[h.hole], handicap, h.si, handicapType) || 0), 0) || '—'}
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
        setData({ tournament, player, scoreMap, allScores: sRes.data });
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
  const handicapType = player.handicap_type || 'subtract';

  // Each round is always 9 holes:
  // Round 1 (index 0) = Front 9  → holes 1–9  (COURSE.front9)
  // Round 2 (index 1) = Back 9   → holes 10–18 (COURSE.back9)
  function getHoleDataForRound(roundIndex) {
    // Always 9 holes per round — front9 or back9 from course data
    const nineHoles = roundIndex === 0 ? ALL_HOLES.slice(0, 9) : ALL_HOLES.slice(9, 18);
    return nineHoles.map(h => {
      const absHole = roundIndex === 0 ? h.hole : h.hole; // holes 1-9 or 10-18 as stored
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

  if (holesPerRound === 9 && rounds === 1) {
    return (
      <>
        <style>{printStyles}</style>
        <div className="max-w-5xl mx-auto py-2">
          <NineHoleScorecard
            tournament={tournament}
            player={player}
            allScores={data.allScores || []}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <style>{printStyles}</style>
      <div className="max-w-5xl mx-auto">
        <div className="mb-6 bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4 print:bg-white print:border-0 print:shadow-none print:p-0">
          <div>
            <Link to={`/leaderboard/${tournamentId}`} className="text-xs tracking-wider no-print hover:underline" style={{ color: '#25a52a' }}>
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
                  <span>HCP {formatHandicap(hcp)}</span>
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
                  style={teeGender === v ? { backgroundColor: '#25a52a', color: 'white' } : { color: '#6b7280' }}
                >
                  {l}
                </button>
              ))}
            </div>
            {hcp !== 0 && (
              <button
                onClick={() => setShowNet(n => !n)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors"
                style={
                  showNet
                    ? { borderColor: '#25a52a', color: '#25a52a', backgroundColor: '#f0fafb' }
                    : { borderColor: '#d1d5db', color: '#9ca3af' }
                }
              >
                {showNet ? 'Net Score: On' : 'Net Score: Off'}
              </button>
            )}
            <button
              onClick={() => window.print()}
              className="text-xs font-medium px-4 py-2 rounded-lg text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#25a52a' }}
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
                style={{ color: totalStrokes < playedPar ? '#dc2626' : totalStrokes === playedPar ? '#25a52a' : '#d97706' }}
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
          // Round 1 = Front 9 (holes 1-9), Round 2 = Back 9 (holes 10-18)
          // Each round is exactly 9 holes — the full physical scorecard card
          const roundHoles = getHoleDataForRound(roundIdx);
          const isRound1 = roundIdx === 0; // Front 9
          const isRound2 = roundIdx === 1; // Back 9
          const roundLabel = isRound1 ? 'ROUND 1 (Front 9)' : isRound2 ? 'ROUND 2 (Back 9)' : `ROUND ${roundIdx + 1}`;

          const played = roundHoles.filter(h => scoreMap[h.hole]);
          const roundStrokes  = played.reduce((s, h) => s + scoreMap[h.hole], 0);
          const roundPlayedPar = played.reduce((s, h) => s + h.par, 0);
          const roundCoursePar = roundHoles.reduce((s, h) => s + h.par, 0);

          return (
            <div key={roundIdx} className="mb-8">
              {/* Round header — matches scorecard branding */}
              <div className="flex items-center gap-3 mb-2">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl shadow-sm"
                  style={{ backgroundColor: '#1a4731', color: 'white' }}>
                  <span className="text-xs font-black tracking-widest uppercase">{roundLabel}</span>
                  <span className="text-xs opacity-70">Par {roundCoursePar}</span>
                </div>
                {played.length > 0 && (
                  <span className="text-sm font-bold" style={{ color: '#1a4731' }}>
                    {roundStrokes} ({formatToPar(roundStrokes - roundPlayedPar)})
                  </span>
                )}
              </div>

              {/* Scorecard header — Crazy Golf Kwaacha branding */}
              <div className="bg-white rounded-t-2xl border border-gray-300 px-4 py-3 flex items-start justify-between">
                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-sm font-black uppercase tracking-tighter" style={{ color: '#333' }}>CRAZY</span>
                  </div>
                  <div className="text-3xl font-black italic leading-none" style={{ color: '#22a84a', fontFamily: 'Impact, Arial Black, sans-serif' }}>
                    GOLF
                  </div>
                  <div className="text-xs font-black tracking-widest" style={{ color: '#1a4731' }}>
                    KWAACHA
                  </div>
                  <div className="text-[10px] font-bold tracking-widest text-gray-600 uppercase mt-0.5">
                    SCORECARD — {isRound1 ? 'FRONT 9' : isRound2 ? 'BACK 9' : `ROUND ${roundIdx + 1}`}
                  </div>
                </div>
                <div className="text-right text-xs text-gray-600">
                  <div className="font-bold text-gray-800 text-sm">{data?.player?.name}</div>
                  <div className="text-[10px] text-gray-500">HCP {formatHandicap(hcp)} · {data?.tournament?.date}</div>
                </div>
              </div>

              <div className="border border-t-0 border-gray-300 overflow-x-auto rounded-b-2xl shadow-sm print-scorecard">
                <table className="border-collapse min-w-max w-full text-sm">
                  <tbody>
                    <ScoreRow
                      holeData={roundHoles}
                      scoreMap={scoreMap}
                      showNet={showNet}
                      handicap={hcp}
                      handicapType={handicapType}
                      format={format}
                      teeGender={teeGender}
                      roundLabel={`SCORE`}
                    />
                  </tbody>
                </table>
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

function NineHoleScorecard({ tournament, player, allScores }) {
  const parMap = buildTournamentParMap(tournament);
  const teeNames = ['Tee-1', 'Old Tee-4', 'Tee-8', 'Tee-3', 'Tee-5', 'Tee-7', 'Tee-6', 'Tee-4', 'Tee-3-ladies'];
  const greenNames = ['Green-7', 'Green-4', 'Green-2', 'Green-1', 'Green-6', 'Green-5', 'Green-3', 'Green-8', 'Green-9'];
  const displayedPlayers = [
    player,
    ...(tournament.players || []).filter(p => p.id !== player.id),
  ].slice(0, 4);

  while (displayedPlayers.length < 4) displayedPlayers.push(null);

  return (
    <div className="nine-hole-card mx-auto bg-white text-gray-950 overflow-hidden" style={{ width: '100%', maxWidth: '1080px' }}>
      <div className="no-print flex justify-end mb-3">
        <button
          onClick={() => window.print()}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
          style={{ backgroundColor: '#16a34a' }}
        >
          Print Scorecard
        </button>
      </div>

      <div className="relative flex items-end justify-between px-4 sm:px-7 pt-3 pb-2">
        <div className="text-left leading-none">
          <div className="poster-crazy text-[16px] sm:text-[24px] tracking-[0.28em]">CRAZY</div>
          <div className="poster-golf text-[52px] sm:text-[76px] leading-[0.72] text-[#20a83a]">GOLF</div>
          <div className="poster-kwaacha text-[18px] sm:text-[24px] mt-2 ml-24 sm:ml-32">KWAACHA</div>
        </div>

        <div className="hidden sm:flex absolute left-[38%] right-[26%] top-8 flex-col gap-6 text-green-700 poster-crazy text-xl">
          {['P1', 'P2', 'P3', 'P4'].map((label, i) => (
            <div key={label} className="flex items-center gap-3">
              <b>{label}</b>
              <span className="h-[3px] flex-1 bg-green-600" />
            </div>
          ))}
        </div>

        <div className="text-right poster-live text-[#0796aa] text-[8px] sm:text-[11px] leading-tight max-w-[190px]">
          <div className="poster-golf text-[#129cc0] text-[20px] sm:text-[30px] leading-none mb-1">●</div>
          <b className="block">MARYLOUISE<br />SIMKINS MEMORIAL</b>
          <span>GOLF CLUB · NAMULONGE</span>
        </div>
      </div>

      <div className="px-2 sm:px-6 pb-4">
        <div className="poster-crazy text-[#07964f] text-center text-[18px] sm:text-[26px] tracking-[0.12em] mb-2">
          SCORECARD
        </div>

        <table className="nine-hole-table w-full border-collapse border-[3px] border-black text-center text-xs sm:text-base">
          <thead>
            <tr>
              <th className="bg-[#07964f] text-white border border-black w-[76px] sm:w-[96px] py-2">HOLE</th>
              {Array.from({ length: 9 }, (_, i) => (
                <th key={i} className="border border-black py-2 text-base sm:text-xl">{i + 1}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th className="bg-[#07964f] text-white border border-black py-3">TEE</th>
              {teeNames.map((tee, i) => (
                <td key={tee} className="bg-[#143c80] text-white border border-black px-1 py-3 sm:text-base">
                  {tee}
                </td>
              ))}
            </tr>
            <tr>
              <th className="bg-[#07964f] text-white border border-black py-3">GREEN</th>
              {greenNames.map(green => (
                <td key={green} className="border border-black py-3 sm:text-base">{green}</td>
              ))}
            </tr>
            <tr>
              <th className="bg-[#07964f] text-white border border-black py-3">PAR</th>
              {Array.from({ length: 9 }, (_, i) => {
                const hole = i + 1;
                return (
                  <td key={hole} className="bg-[#07964f] text-white border border-black py-3 text-base sm:text-lg font-semibold">
                    {parMap[hole] || [4, 3, 4, 4, 5, 3, 6, 4, 3][i]}
                  </td>
                );
              })}
            </tr>
            {displayedPlayers.map((p, index) => (
              <tr key={p?.id || `empty-${index}`}>
                <th className="bg-[#07964f] text-white border border-black py-4 sm:text-lg">
                  P{index + 1}
                </th>
                {Array.from({ length: 9 }, (_, i) => {
                  const hole = i + 1;
                  const stroke = p
                    ? allScores.find(s => s.player_id === p.id && s.hole === hole)?.strokes
                    : null;
                  return (
                    <td key={hole} className="border border-black h-10 sm:h-14 text-center font-semibold">
                      {stroke || ''}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-4 gap-2 sm:gap-5 mt-4">
          {displayedPlayers.map((p, index) => (
            <div key={p?.id || `box-${index}`} className="border-[3px] border-[#07964f] grid grid-cols-[52px_1fr_1fr] min-h-[58px] text-left">
              <div className="bg-[#07964f] text-white px-2 flex items-center font-bold">P{index + 1}</div>
              <div className="border-l border-gray-300 px-1 py-1 text-[8px] sm:text-xs overflow-hidden">
                {p?.name || ''}
              </div>
              <div />
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @media print {
          body { background: white !important; }
          .nine-hole-card { max-width: none !important; width: 100% !important; }
          .nine-hole-table { font-size: 12px; }
          @page { size: landscape; margin: 8mm; }
        }
      `}</style>
    </div>
  );
}
