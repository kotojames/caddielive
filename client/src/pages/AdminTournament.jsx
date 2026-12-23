import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, {
  addTournamentRound,
  removeTournamentRound,
  applyTournamentCut,
  batchScores,
  getTournamentAudit,
  lockPlayer,
  lockTournament,
  patchTournament,
  patchTournamentPlayer,
  saveTournamentDraw,
  setTournamentPlayerStatus
} from '../api';
import Spinner from '../components/Spinner';
import ErrorBanner from '../components/ErrorBanner';
import { DEFAULT_PARS_18, buildTournamentParMap, formatHandicap } from '../utils/golf';

function addMinutesToTime(timeStr, minsToAdd) {
  const base = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '07:30';
  const [h, m] = base.split(':').map(Number);
  const total = (h * 60 + m + minsToAdd + 1440) % 1440;
  const nh = String(Math.floor(total / 60)).padStart(2, '0');
  const nm = String(total % 60).padStart(2, '0');
  return `${nh}:${nm}`;
}

function buildAutoDrawAssignments(playersList, { startTime, intervalMins, flightSize, twoTee, orderMode }) {
  const ordered = [...playersList];
  if (orderMode === 'handicap') {
    ordered.sort((a, b) => (Number(a.handicap) || 0) - (Number(b.handicap) || 0) || a.name.localeCompare(b.name));
  } else if (orderMode === 'division') {
    ordered.sort(
      (a, b) =>
        (a.gender || 'male').localeCompare(b.gender || 'male') ||
        (Number(a.handicap) || 0) - (Number(b.handicap) || 0) ||
        a.name.localeCompare(b.name)
    );
  } else if (orderMode === 'random') {
    for (let i = ordered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    }
  } else {
    ordered.sort((a, b) => a.name.localeCompare(b.name));
  }

  const size = Math.max(2, Math.min(4, Number(flightSize) || 4));
  const step = Math.max(5, Number(intervalMins) || 10);
  const assignments = [];

  for (let idx = 0; idx < ordered.length; idx += size) {
    const groupIndex = Math.floor(idx / size);
    const slotIndex = twoTee ? Math.floor(groupIndex / 2) : groupIndex;
    const tee = twoTee && groupIndex % 2 === 1 ? '10' : '1';
    const teeTime = addMinutesToTime(startTime, slotIndex * step);
    const slice = ordered.slice(idx, idx + size);
    slice.forEach(p => {
      assignments.push({
        player_id: p.id,
        tee_time: teeTime,
        tee,
        group_name: p.group_name || null,
      });
    });
  }
  return assignments;
}

function scoreCellBg(strokes, par) {
  if (!strokes || !par) return 'bg-white';
  const diff = strokes - par;
  if (diff <= -2) return 'bg-amber-100';
  if (diff === -1) return 'bg-red-100';
  if (diff === 0) return 'bg-white';
  if (diff === 1) return 'bg-blue-50';
  return 'bg-gray-200';
}

function PlayerStatusBadge({ status }) {
  if (!status || status === 'active') return null;
  const styles = {
    MC: 'bg-red-50 text-red-600',
    WD: 'bg-amber-50 text-amber-700',
    DQ: 'bg-gray-100 text-gray-500',
  };
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${styles[status] || styles.DQ}`}>
      {status}
    </span>
  );
}

export default function AdminTournament() {
  const { id } = useParams();
  const [tournament, setTournament] = useState(null);
  const [allPlayers, setAllPlayers] = useState([]);
  const [scores, setScores] = useState({});   // { [playerId]: { [hole]: strokes } }
  const [pending, setPending] = useState({}); // { [`${playerId}_${hole}`]: number | null }
  const [audit, setAudit] = useState([]);
  const [showAudit, setShowAudit] = useState(false);

  const [selectedIds, setSelectedIds] = useState([]);
  const [pickerFilter, setPickerFilter] = useState('all'); // all | available | unscheduled
  const [teeTimeInput, setTeeTimeInput] = useState('08:00');
  const [teeInput, setTeeInput] = useState('1');
  const [groupInput, setGroupInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [playersView, setPlayersView] = useState('flights'); // flights | table
  const [savingDraw, setSavingDraw] = useState(false);
  const [removingPlayerId, setRemovingPlayerId] = useState(null);
  const [bulkAction, setBulkAction] = useState('');
  const [drawNotice, setDrawNotice] = useState('');

  const [cutScore, setCutScore] = useState('');
  const [cutFormat, setCutFormat] = useState('');
  const [cutNotice, setCutNotice] = useState('');
  const [showRoundSetup, setShowRoundSetup] = useState(false);
  const [showRoundManager, setShowRoundManager] = useState(false);
  const [roundNineChoice, setRoundNineChoice] = useState('back9');
  const [roundPars, setRoundPars] = useState(() => DEFAULT_PARS_18.slice(9, 18));
  const [selectedRoundToRemove, setSelectedRoundToRemove] = useState(2);
  const [removingRound, setRemovingRound] = useState(false);

  const [showAutoDraw, setShowAutoDraw] = useState(false);
  const [autoStartTime, setAutoStartTime] = useState('07:30');
  const [autoInterval, setAutoInterval] = useState(10);
  const [autoFlightSize, setAutoFlightSize] = useState(4);
  const [autoTwoTee, setAutoTwoTee] = useState(false);
  const [autoOrder, setAutoOrder] = useState('handicap');
  const [autoScope, setAutoScope] = useState('unscheduled'); // unscheduled | all_enrolled

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [winnerSelections, setWinnerSelections] = useState({});
  const [winnersTab, setWinnersTab] = useState('male');
  const [savingWinners, setSavingWinners] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get(`/tournaments/${id}`),
      api.get('/players'),
      api.get(`/tournaments/${id}/scores`),
      getTournamentAudit(id),
    ])
      .then(([tRes, pRes, sRes, aRes]) => {
        setTournament(tRes.data);
        setAllPlayers(pRes.data);
        setAudit(aRes.data || []);
        const scoreMap = {};
        sRes.data.forEach(s => {
          if (!scoreMap[s.player_id]) scoreMap[s.player_id] = {};
          scoreMap[s.player_id][s.hole] = s.strokes;
        });
        setScores(scoreMap);
        setWinnerSelections(tRes.data.winners || {});
        setLoading(false);
      })
      .catch(() => {
        setError('Could not load tournament data.');
        setLoading(false);
      });
  }, [id]);

  async function refreshTournament() {
    const [tRes, aRes] = await Promise.all([
      api.get(`/tournaments/${id}`),
      getTournamentAudit(id),
    ]);
    setTournament(tRes.data);
    setAudit(aRes.data || []);
    setWinnerSelections(tRes.data.winners || {});
  }

  // Seed the Set Cut panel inputs from the tournament's stored cut/format
  useEffect(() => {
    if (!tournament) return;
    setCutScore(tournament.cut_score != null ? String(tournament.cut_score) : '');
    setCutFormat(tournament.format === 'stableford' ? 'stableford' : 'stroke');
  }, [tournament?.id, tournament?.cut_score, tournament?.format]);

  async function handleApplyCut() {
    const value = Number(cutScore);
    if (cutScore === '' || !Number.isFinite(value)) {
      alert('Enter a numeric cut score first.');
      return;
    }
    const describe = cutFormat === 'stableford'
      ? `at least ${value} Stableford points`
      : `${value > 0 ? `+${value}` : value} to par or better`;
    if (!confirm(`Apply cut at ${describe}? Players outside the cut line will be marked MC.`)) return;
    setCutNotice('');
    try {
      const r = await applyTournamentCut(id, { cut_score: value, format: cutFormat });
      await refreshTournament();
      setCutNotice(`Cut applied — ${r.data.missed.length} player${r.data.missed.length === 1 ? '' : 's'} marked MC.`);
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not apply cut');
    }
  }

  async function handleStatusChange(p, value) {
    try {
      await setTournamentPlayerStatus(id, p.id, value);
      await refreshTournament();
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not update player status');
    }
  }

  async function handleAddRound() {
    const nextRound = (Number(tournament.rounds) || 1) + 1;
    const hpr = Number(tournament.holes_per_round) || (Number(tournament.holes) === 9 ? 9 : 18);
    const first = (nextRound - 1) * hpr + 1;
    const last = nextRound * hpr;
    try {
      const pars = hpr === 9 ? roundPars : undefined;
      await addTournamentRound(id, pars, hpr === 9 ? roundNineChoice : undefined);
      await refreshTournament();
      setShowRoundSetup(false);
      setDrawNotice(`Round ${nextRound} added — holes ${first}-${last} are now open for scoring.`);
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not add round');
    }
  }

  async function handleRemoveRound() {
    const currentRounds = Number(tournament.rounds) || 1;
    const roundNumber = Number(selectedRoundToRemove);
    if (currentRounds <= 1) return;
    if (!Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > currentRounds) return;
    if (!confirm(`Remove Round ${roundNumber}? All scores and par data for this round will be deleted.`)) return;
    setRemovingRound(true);
    try {
      await removeTournamentRound(id, roundNumber);
      await refreshTournament();
      setShowRoundSetup(false);
      setShowRoundManager(false);
      setSelectedRoundToRemove(Math.min(roundNumber, currentRounds - 1));
      setDrawNotice(`Round ${roundNumber} removed.`);
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not remove round');
    } finally {
      setRemovingRound(false);
    }
  }

  async function handleToggleScoringLock() {
    const r = await lockTournament(id, !tournament.scores_locked);
    setTournament(prev => ({ ...prev, scores_locked: r.data.scores_locked }));
  }

  function toggleSelectPlayer(playerId) {
    setDrawNotice('');
    setSelectedIds(prev =>
      prev.includes(playerId) ? prev.filter(x => x !== playerId) : [...prev, playerId]
    );
  }

  function selectAllVisible() {
    const visibleIds = pickerPlayers.map(p => p.id);
    setSelectedIds(prev => Array.from(new Set([...prev, ...visibleIds])));
  }

  async function enrollAllAvailable() {
    const available = allPlayers.filter(p => !enrolledMap.has(p.id));
    if (available.length === 0) {
      setDrawNotice('All available players are already enrolled.');
      return;
    }
    if (!confirm(`Enroll all ${available.length} available players?`)) return;

    setBulkAction('enrolling');
    try {
      await Promise.all(available.map(p => api.post(`/tournaments/${id}/players`, {
        player_id: p.id,
        tee_time: null,
        tee: '1',
        group_name: null,
        status: 'active',
      })));
      await refreshTournament();
      setSelectedIds([]);
      setDrawNotice(`Enrolled ${available.length} player${available.length > 1 ? 's' : ''}.`);
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not enroll players');
    } finally {
      setBulkAction('');
    }
  }

  async function removeSelectedPlayers() {
    if (selectedIds.length === 0) return;
    if (!confirm(`Remove ${selectedIds.length} selected player${selectedIds.length > 1 ? 's' : ''} from this tournament and delete their scores?`)) return;

    setBulkAction('removing');
    try {
      await Promise.all(selectedIds.map(playerId =>
        api.delete(`/tournaments/${id}/players/${playerId}`)
      ));
      setScores(prev => {
        const next = { ...prev };
        selectedIds.forEach(playerId => delete next[playerId]);
        return next;
      });
      await refreshTournament();
      setSelectedIds([]);
      setDrawNotice('Selected players removed from this tournament.');
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not remove selected players');
    } finally {
      setBulkAction('');
    }
  }

  async function assignSelectedToFlight() {
    if (selectedIds.length === 0) return;
    setSavingDraw(true);
    setDrawNotice('');
    try {
      const assignments = selectedIds.map(pid => ({
        player_id: pid,
        tee_time: teeTimeInput || null,
        tee: teeInput || '1',
        group_name: groupInput || null,
      }));
      await saveTournamentDraw(id, assignments);
      await refreshTournament();
      const labelTime = teeTimeInput ? `${teeTimeInput} · Tee ${teeInput}` : 'Unscheduled';
      setDrawNotice(`Grouped ${assignments.length} player${assignments.length > 1 ? 's' : ''} into ${labelTime}`);
      setSelectedIds([]);
      setPlayersView('flights');
    } catch (err) {
      alert('Error saving flight draw: ' + (err.response?.data?.error || err.message));
    } finally {
      setSavingDraw(false);
    }
  }

  async function handleAutoGenerateDraw() {
    const enrolledList = tournament?.players || [];
    const targetPlayers =
      autoScope === 'unscheduled'
        ? enrolledList.filter(p => !p.tee_time)
        : enrolledList;

    if (targetPlayers.length === 0) {
      alert(
        autoScope === 'unscheduled'
          ? 'No unscheduled enrolled players found. Enroll players first or switch scope to "All enrolled".'
          : 'No enrolled players in this tournament yet.'
      );
      return;
    }

    const assignments = buildAutoDrawAssignments(targetPlayers, {
      startTime: autoStartTime,
      intervalMins: autoInterval,
      flightSize: autoFlightSize,
      twoTee: autoTwoTee,
      orderMode: autoOrder,
    });

    setSavingDraw(true);
    setDrawNotice('');
    try {
      await saveTournamentDraw(id, assignments);
      await refreshTournament();
      const flightCount = Math.ceil(assignments.length / Math.max(2, Math.min(4, Number(autoFlightSize) || 4)));
      setDrawNotice(`Generated ${flightCount} flight${flightCount > 1 ? 's' : ''} for ${assignments.length} players starting at ${autoStartTime}`);
      setShowAutoDraw(false);
      setPlayersView('flights');
    } catch (err) {
      alert('Error generating draw: ' + (err.response?.data?.error || err.message));
    } finally {
      setSavingDraw(false);
    }
  }

  async function updateEnrollment(playerId, patch) {
    await patchTournamentPlayer(id, playerId, patch);
    await refreshTournament();
  }

  async function handleTogglePlayerLock(p) {
    const locked = Boolean(p.is_locked || p.scorecard_locked);
    try {
      await patchTournamentPlayer(id, p.id, { scorecard_locked: !locked });
      await lockPlayer(p.id, !locked);
      await refreshTournament();
      const pRes = await api.get('/players');
      setAllPlayers(pRes.data);
      setDrawNotice(`${p.name} ${locked ? 'unlocked' : 'locked'} — player lock and scorecard lock updated.`);
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not update player lock');
    }
  }

  async function removePlayer(playerId) {
    if (!confirm('Remove player and their tournament scores?')) return;
    setRemovingPlayerId(playerId);
    try {
      await api.delete(`/tournaments/${id}/players/${playerId}`);
      setScores(prev => {
        const next = { ...prev };
        delete next[playerId];
        return next;
      });
      await refreshTournament();
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not remove player');
    } finally {
      setRemovingPlayerId(null);
    }
  }

  function handleCellChange(playerId, hole, rawValue) {
    const key = `${playerId}_${hole}`;
    const hadSaved = scores[playerId]?.[hole] !== undefined;

    if (rawValue === '') {
      if (hadSaved) {
        setPending(prev => ({ ...prev, [key]: null }));
      } else {
        setPending(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
      return;
    }

    const num = Number(rawValue);
    if (Number.isNaN(num)) return;
    setPending(prev => ({ ...prev, [key]: num }));
  }

  async function handleSaveAll() {
    const entries = Object.entries(pending).map(([key, strokes]) => {
      const [playerId, hole] = key.split('_');
      return {
        player_id: Number(playerId),
        hole: Number(hole),
        strokes: strokes === null ? null : Number(strokes),
      };
    });
    if (entries.length === 0) return;
    setSaving(true);
    try {
      await batchScores(id, entries);
      setScores(prev => {
        const next = { ...prev };
        entries.forEach(({ player_id, hole, strokes }) => {
          if (!next[player_id]) next[player_id] = {};
          if (strokes === null) delete next[player_id][hole];
          else next[player_id][hole] = strokes;
        });
        return next;
      });
      setPending({});
      const aRes = await getTournamentAudit(id);
      setAudit(aRes.data || []);
    } catch (err) {
      alert('Error saving scores: ' + (err.response?.data?.error || err.message));
    } finally {
      setSaving(false);
    }
  }

  async function saveWinners() {
    setSavingWinners(true);
    try {
      const r = await patchTournament(id, { winners: winnerSelections });
      setTournament(r.data);
      setWinnerSelections(r.data.winners || winnerSelections);
      alert('Tournament winners saved.');
    } catch (err) {
      alert(err.response?.data?.error || err.message || 'Could not save winners');
    } finally {
      setSavingWinners(false);
    }
  }

  if (loading) return <Spinner />;
  if (error) return <div className="max-w-5xl mx-auto"><ErrorBanner message={error} /></div>;
  if (!tournament) {
    return (
      <div className="max-w-md mx-auto text-center py-12 px-6 bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm text-red-500">
        Tournament not found.
      </div>
    );
  }

  const holes = Array.from({ length: tournament.holes }, (_, i) => i + 1);
  const parMap = buildTournamentParMap(tournament);
  const totalPar = holes.reduce((s, h) => s + (parMap[h] || DEFAULT_PARS_18[(h - 1) % 18]), 0);

  const enrolled = tournament.players || [];
  const enrolledMap = new Map(enrolled.map(p => [p.id, p]));
  const pickerPlayers = allPlayers.filter(p => {
    const enrolledInfo = enrolledMap.get(p.id);
    if (pickerFilter === 'available' && enrolledInfo) return false;
    if (pickerFilter === 'unscheduled' && (!enrolledInfo || enrolledInfo.tee_time)) return false;
    return p.name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Group enrolled players by shared tee_time + tee for Draw Flights view
  const drawFlights = [];
  const drawFlightMap = {};
  enrolled.forEach(p => {
    const key = p.tee_time ? `${p.tee_time}__${p.tee || '1'}` : 'UNSCHEDULED';
    if (!drawFlightMap[key]) {
      drawFlightMap[key] = {
        key,
        teeTime: p.tee_time || null,
        tee: p.tee || '1',
        players: [],
      };
      drawFlights.push(drawFlightMap[key]);
    }
    drawFlightMap[key].players.push(p);
  });
  drawFlights.sort((a, b) => {
    if (!a.teeTime && !b.teeTime) return 0;
    if (!a.teeTime) return -1;
    if (!b.teeTime) return 1;
    return a.teeTime.localeCompare(b.teeTime) || Number(a.tee) - Number(b.tee);
  });

  const hasPending = Object.keys(pending).length > 0;

  function getRunningTotal(player) {
    return holes.reduce((sum, h) => {
      const key = `${player.id}_${h}`;
      const val = key in pending ? (pending[key] || 0) : (scores[player.id]?.[h] || 0);
      return sum + val;
    }, 0);
  }

  function getCellValue(playerId, hole) {
    const key = `${playerId}_${hole}`;
    if (key in pending) return pending[key] === null ? '' : pending[key];
    return scores[playerId]?.[hole] ?? '';
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/dashboard" className="text-sm hover:underline" style={{ color: '#25a52a' }}>
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-semibold text-gray-900 mt-1">{tournament.name}</h1>
          <p className="text-sm text-gray-500">
            {tournament.date} · {tournament.rounds || 1} round(s) · {tournament.holes} holes · {tournament.format}
          </p>
          {tournament.cut_score != null && (
            <span className="mt-1 inline-block text-[11px] px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-medium border border-red-100">
              Cut: {tournament.cut_score}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleScoringLock}
            className={`text-xs px-3 py-2 rounded-xl font-medium border ${
              tournament.scores_locked
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {tournament.scores_locked ? 'Scoring Locked (Unlock)' : 'Scoring Open (Lock)'}
          </button>
          <Link
            to="/scorer"
            className="text-xs px-3 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-medium"
          >
            Scorer Portal
          </Link>
          <Link
            to={`/score/${id}`}
            className="text-xs px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 text-teal-700 font-medium"
          >
            Marker View
          </Link>
          {tournament.status === 'active' && (tournament.rounds || 1) < 4 && (
            <button
              type="button"
              onClick={() => {
                if ((tournament.holes_per_round || (tournament.holes === 9 ? 9 : 18)) === 9) {
                  setShowRoundSetup(v => !v);
                } else {
                  handleAddRound();
                }
              }}
              className="text-xs px-3 py-2 rounded-xl font-medium text-white"
              style={{ backgroundColor: '#25a52a' }}
            >
              Add Round
            </button>
          )}
          {(tournament.rounds || 1) > 1 && (
            <button
              type="button"
              onClick={() => setShowRoundManager(v => !v)}
              className="text-xs px-3 py-2 rounded-xl font-medium border border-red-200 bg-red-50 text-red-700"
            >
              Manage Rounds
            </button>
          )}
          <Link to={`/leaderboard/${id}`} className="text-sm font-medium hover:underline ml-1" style={{ color: '#25a52a' }}>
            View Leaderboard →
          </Link>
        </div>
      </div>

      {showRoundManager && (
        <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-red-200 shadow-sm p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-900">Manage Tournament Rounds</h2>
              <p className="text-xs text-gray-500">Select a round to remove it and all of its scores.</p>
            </div>
            <button type="button" onClick={() => setShowRoundManager(false)} className="text-xs text-gray-500 hover:text-gray-800">Close</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: tournament.rounds || 1 }, (_, i) => i + 1).map(roundNumber => (
              <button
                key={roundNumber}
                type="button"
                onClick={() => setSelectedRoundToRemove(roundNumber)}
                className="px-4 py-2 rounded-xl border text-xs font-semibold"
                style={selectedRoundToRemove === roundNumber
                  ? { backgroundColor: '#25a52a', color: 'white', borderColor: '#25a52a' }
                  : { backgroundColor: 'white', color: '#4b5563', borderColor: '#e5e7eb' }}
              >
                Round {roundNumber}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleRemoveRound}
            disabled={removingRound || (tournament.rounds || 1) <= 1}
            className="text-xs px-4 py-2 rounded-xl font-medium border border-red-200 bg-red-50 text-red-700 disabled:opacity-50"
          >
            {removingRound ? 'Removing…' : `Remove Round ${selectedRoundToRemove}`}
          </button>
        </div>
      )}

      {showRoundSetup && (
        <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-[#25a52a]/30 shadow-sm p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-900">Add Round {(tournament.rounds || 1) + 1}</h2>
              <p className="text-xs text-gray-500">Choose the course nine and confirm its par values.</p>
            </div>
            <button type="button" onClick={() => setShowRoundSetup(false)} className="text-xs text-gray-500 hover:text-gray-800">Cancel</button>
          </div>
          <div className="flex gap-2">
            {[
              ['front9', 'Front 9'],
              ['back9', 'Back 9'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setRoundNineChoice(value);
                  setRoundPars(value === 'front9' ? DEFAULT_PARS_18.slice(0, 9) : DEFAULT_PARS_18.slice(9, 18));
                }}
                className="px-3 py-2 rounded-xl border text-xs font-medium"
                style={roundNineChoice === value
                  ? { backgroundColor: '#25a52a', color: 'white', borderColor: '#25a52a' }
                  : { backgroundColor: 'white', color: '#4b5563', borderColor: '#e5e7eb' }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-9 gap-1 max-w-xl">
            {roundPars.map((par, index) => (
              <label key={index} className="text-center text-[10px] text-gray-500">
                {roundNineChoice === 'front9' ? index + 1 : index + 10}
                <input
                  type="number"
                  min="3"
                  max="6"
                  value={par}
                  onChange={e => setRoundPars(prev => prev.map((value, i) => i === index ? Number(e.target.value) : value))}
                  className="mt-1 w-full border border-gray-200 rounded-lg px-1 py-1.5 text-center text-sm"
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            Round {(tournament.rounds || 1) + 1} par:
            <strong className="ml-1 text-[#25a52a]">
              {roundPars.reduce((total, par) => total + Number(par || 0), 0)}
            </strong>
          </p>
          <button
            type="button"
            onClick={handleAddRound}
            className="text-xs px-4 py-2 rounded-xl font-medium text-white"
            style={{ backgroundColor: '#25a52a' }}
          >
            Add Round {(tournament.rounds || 1) + 1}
          </button>
        </div>
      )}

      {/* Set Cut panel */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-gray-900">Set Cut</h2>
            <p className="text-xs text-gray-500">
              Applies the cut line and marks every scored player outside it as MC (missed cut). Players with no scores are never auto-marked.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Cut Score</label>
            <input
              type="number"
              step="1"
              value={cutScore}
              onChange={e => setCutScore(e.target.value)}
              placeholder="e.g. 4"
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white w-32"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Format</label>
            <select
              value={cutFormat}
              onChange={e => setCutFormat(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="stroke">{`To Par: at ${cutScore || 0} or better`}</option>
              <option value="stableford">{`Stableford: at least ${cutScore || 0} pts`}</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleApplyCut}
            className="text-white px-4 py-2 rounded-xl text-xs font-semibold tracking-wide"
            style={{ backgroundColor: '#25a52a' }}
          >
            Apply Cut
          </button>
        </div>
        {cutNotice && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
            {cutNotice}
          </div>
        )}
      </div>

      {/* Add & manage players + Tournament Draw */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-sm border border-white/70 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-gray-900">Tournament Draw, Tee Times &amp; Players</h2>
            <p className="text-xs text-gray-500">
              Select multiple players to group them into the same tee time &amp; tee, or auto-generate flights.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAutoDraw(v => !v)}
            className={`text-xs px-3 py-2 rounded-xl border font-medium transition-colors ${
              showAutoDraw
                ? 'bg-teal-50 border-teal-300 text-teal-800'
                : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {showAutoDraw ? 'Hide Auto-Draw' : 'Auto-Generate Draw'}
          </button>
        </div>

        {showAutoDraw && (
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Auto-Pair Enrolled Players into Tee-Time Flights
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-gray-600 mb-1">Start Time</label>
                <input
                  type="time"
                  value={autoStartTime}
                  onChange={e => setAutoStartTime(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-gray-600 mb-1">Interval</label>
                <select
                  value={autoInterval}
                  onChange={e => setAutoInterval(Number(e.target.value))}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                >
                  <option value={8}>8 min</option>
                  <option value={10}>10 min</option>
                  <option value={12}>12 min</option>
                  <option value={15}>15 min</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-gray-600 mb-1">Per Flight</label>
                <select
                  value={autoFlightSize}
                  onChange={e => setAutoFlightSize(Number(e.target.value))}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                >
                  <option value={2}>2-Ball</option>
                  <option value={3}>3-Ball</option>
                  <option value={4}>4-Ball</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-gray-600 mb-1">Tees</label>
                <select
                  value={autoTwoTee ? 'two' : 'one'}
                  onChange={e => setAutoTwoTee(e.target.value === 'two')}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                >
                  <option value="one">Tee 1 Only</option>
                  <option value="two">Tee 1 &amp; Tee 10</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-gray-600 mb-1">Order</label>
                <select
                  value={autoOrder}
                  onChange={e => setAutoOrder(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                >
                  <option value="handicap">By Handicap</option>
                  <option value="division">By Division</option>
                  <option value="random">Random Shuffle</option>
                  <option value="name">Alphabetical</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-gray-600 mb-1">Apply To</label>
                <select
                  value={autoScope}
                  onChange={e => setAutoScope(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                >
                  <option value="unscheduled">Unscheduled Only</option>
                  <option value="all_enrolled">All Enrolled ({enrolled.length})</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAutoGenerateDraw}
                disabled={savingDraw}
                className="text-white px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
                style={{ backgroundColor: '#25a52a' }}
              >
                {savingDraw ? 'Generating…' : 'Generate & Save Draw'}
              </button>
            </div>
          </div>
        )}

        {/* Group Players into a Flight (Multi-Select Draw Builder) */}
        <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Flight Tee Time</label>
              <div className="flex items-center gap-1">
                <input
                  type="time"
                  value={teeTimeInput}
                  onChange={e => setTeeTimeInput(e.target.value)}
                  className="border border-gray-200 rounded-lg px-2.5 py-2 text-sm bg-white"
                  title="Tee time"
                />
                <button
                  type="button"
                  onClick={() => setTeeTimeInput(t => addMinutesToTime(t, 10))}
                  className="px-2.5 py-2 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-100"
                  title="Advance tee time by 10 minutes"
                >
                  +10m
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Tee</label>
              <select
                value={teeInput}
                onChange={e => setTeeInput(e.target.value)}
                className="border border-gray-200 rounded-lg px-2.5 py-2 text-sm bg-white"
              >
                <option value="1">Tee 1</option>
                <option value="10">Tee 10</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Group</label>
              <select
                value={groupInput}
                onChange={e => setGroupInput(e.target.value)}
                className="border border-gray-200 rounded-lg px-2.5 py-2 text-sm bg-white"
              >
                <option value="">Auto (HCP / Keep)</option>
                <option value="Group A">Group A</option>
                <option value="Group B">Group B</option>
                <option value="Group C">Group C</option>
              </select>
            </div>

            <div className="flex-1 min-w-[180px]">
              <label className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Search Players</label>
              <input
                type="text"
                placeholder="Filter by player name…"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>

          {/* Filter pills for multi-select checklist */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                ['all', `All Players (${allPlayers.length})`],
                ['available', `Not Enrolled (${allPlayers.length - enrolled.length})`],
                ['unscheduled', `Enrolled No Time (${enrolled.filter(p => !p.tee_time).length})`],
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPickerFilter(val)}
                  className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                    pickerFilter === val
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs text-gray-500 hover:text-gray-700"
                >
                  Clear ({selectedIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={assignSelectedToFlight}
                disabled={selectedIds.length === 0 || savingDraw}
                className="text-white px-4 py-2 rounded-xl text-xs font-semibold tracking-wide disabled:opacity-40"
                style={{ backgroundColor: '#25a52a' }}
              >
                {savingDraw
                  ? 'Saving…'
                  : selectedIds.length > 0
                  ? `Group ${selectedIds.length} Player${selectedIds.length > 1 ? 's' : ''} (${teeTimeInput || 'No Time'} · T${teeInput})`
                  : 'Select Players Below'}
              </button>
            </div>
          </div>

          {/* Inline bulk toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={selectAllVisible} className="px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800">Select All Visible</button>
            <button type="button" onClick={enrollAllAvailable} className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800">Enroll All</button>
            {selectedIds.length > 0 && <button type="button" onClick={removeSelectedPlayers} className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700">Remove Selected</button>}
          </div>

          {/* Multi-select player grid */}
          <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
            {pickerPlayers.length === 0 ? (
              <div className="col-span-full text-xs text-gray-400 py-4 text-center">
                No matching players found.
              </div>
            ) : (
              pickerPlayers.map(p => {
                const isSelected = selectedIds.includes(p.id);
                const info = enrolledMap.get(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSelectPlayer(p.id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50 text-teal-950 ring-1 ring-teal-400'
                        : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 border ${
                          isSelected
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'border-gray-300 bg-white text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium truncate">{p.name}</div>
                        <div className="text-[10px] text-gray-400">
                          {p.gender === 'female' ? 'Ladies' : 'Men'}
                          {` · HCP ${formatHandicap(p.handicap ?? 0)}`}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 font-medium ${
                        !info
                          ? 'bg-gray-100 text-gray-500'
                          : info.tee_time
                          ? 'bg-teal-100 text-teal-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {!info ? 'New' : info.tee_time ? `${info.tee_time} T${info.tee || '1'}` : 'No Time'}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {drawNotice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
              {drawNotice}
            </div>
          )}
        </div>

        {/* Enrolled Players: Draw Flights vs Table View */}
        {enrolled.length === 0 ? (
          <p className="text-gray-400 text-sm">No players added yet. Select players above and click Group to build the draw.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setPlayersView('flights')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    playersView === 'flights' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                  }`}
                >
                  Draw Flights ({drawFlights.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPlayersView('table')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    playersView === 'table' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                  }`}
                >
                  Player Table ({enrolled.length})
                </button>
              </div>
              <span className="text-xs text-gray-400">
                Flights grouped by same Tee Time &amp; Tee sync directly to the live Tee-Times board.
              </span>
            </div>

            {playersView === 'flights' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {drawFlights.map(fl => (
                  <div
                    key={fl.key}
                    className={`rounded-2xl border p-3.5 ${
                      fl.teeTime ? 'border-gray-200 bg-white' : 'border-amber-200 bg-amber-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-gray-100">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            fl.teeTime ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {fl.teeTime ? `${fl.teeTime} · Tee ${fl.tee}` : 'Unscheduled'}
                        </span>
                        <span className="text-xs text-gray-500">
                          {fl.players.length} player{fl.players.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      {fl.teeTime && (
                        <button
                          type="button"
                          onClick={() => {
                            setTeeTimeInput(fl.teeTime);
                            setTeeInput(fl.tee);
                          }}
                          className="text-[11px] font-medium hover:underline"
                          style={{ color: '#25a52a' }}
                        >
                          Use This Slot
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {fl.players.map(p => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-100 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-gray-200 text-gray-600 font-semibold shrink-0">
                              {(p.country || 'UG').toUpperCase()}
                            </span>
                            <span className="font-medium text-gray-900 truncate">{p.name}</span>
                            <span className="text-gray-400 shrink-0">HCP {formatHandicap(p.handicap ?? 0)}</span>
                            <PlayerStatusBadge status={p.player_status} />
                            {p.is_locked || p.scorecard_locked ? (
                              <>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600 font-medium shrink-0">
                                  🔒 Locked
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePlayerLock(p)}
                                  className="px-2 py-0.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold shrink-0"
                                  title="Clears both the player lock and this tournament's scorecard lock"
                                >
                                  Unlock
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleTogglePlayerLock(p)}
                                className="px-2 py-0.5 rounded-lg border border-gray-200 bg-gray-50 text-gray-500 text-[11px] font-semibold shrink-0"
                                title="Locks both the player and this tournament's scorecard"
                              >
                                Lock
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {fl.teeTime && (
                              <button
                                type="button"
                                onClick={() => updateEnrollment(p.id, { tee_time: null })}
                                className="text-[11px] text-gray-400 hover:text-amber-700"
                                title="Clear tee time"
                              >
                                Unassign
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removePlayer(p.id)}
                              disabled={removingPlayerId === p.id}
                              className="min-h-[32px] rounded-lg border border-red-200 bg-red-50 px-3 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {removingPlayerId === p.id ? 'Removing…' : 'Remove'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500 uppercase text-left">
                      <th className="py-2 pr-3">Player</th>
                      <th className="py-2 px-2">Tee Time</th>
                      <th className="py-2 px-2">Tee</th>
                      <th className="py-2 px-2">Group</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2">Scorecard Lock</th>
                      <th className="py-2 pl-2 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {enrolled.map(p => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-medium text-gray-800">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-semibold mr-1.5">
                            {(p.country || 'UG').toUpperCase()}
                          </span>
                          {p.name}
                          <PlayerStatusBadge status={p.player_status} />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            key={`${p.id}_${p.tee_time || ''}`}
                            type="time"
                            defaultValue={p.tee_time || ''}
                            onBlur={e => updateEnrollment(p.id, { tee_time: e.target.value || null })}
                            className="border border-gray-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={p.tee || '1'}
                            onChange={e => updateEnrollment(p.id, { tee: e.target.value })}
                            className="border border-gray-200 rounded px-2 py-1"
                          >
                            <option value="1">1</option>
                            <option value="10">10</option>
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={p.group_name || ''}
                            onChange={e => updateEnrollment(p.id, { group_name: e.target.value || null })}
                            className="border border-gray-200 rounded px-2 py-1"
                          >
                            <option value="">Auto (HCP)</option>
                            <option value="Group A">Group A</option>
                            <option value="Group B">Group B</option>
                            <option value="Group C">Group C</option>
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={p.player_status || 'active'}
                            onChange={e => handleStatusChange(p, e.target.value)}
                            className="border border-gray-200 rounded px-2 py-1"
                          >
                            <option value="active">Active</option>
                            <option value="MC">MC (Missed Cut)</option>
                            <option value="WD">WD (Withdrawn)</option>
                            <option value="DQ">DQ (Disqualified)</option>
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <button
                            type="button"
                            onClick={() => handleTogglePlayerLock(p)}
                            title="Clears both the player lock and this tournament's scorecard lock"
                            className={`px-2.5 py-1 rounded-lg border font-medium ${
                              p.is_locked || p.scorecard_locked
                                ? 'bg-red-50 border-red-200 text-red-700'
                                : 'bg-gray-50 border-gray-200 text-gray-600'
                            }`}
                          >
                            {p.is_locked || p.scorecard_locked ? 'Locked' : 'Open'}
                          </button>
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            onClick={() => removePlayer(p.id)}
                            className="text-red-400 hover:text-red-600 font-semibold"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Unified score grid (Admin always retains full override) */}
      {enrolled.length > 0 && (
        <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-white/70 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-semibold text-gray-900">Admin Score Entry (All Holes)</h2>
              <p className="text-xs text-gray-400">Admin can override any hole even when scorer locks are active.</p>
            </div>
            <div className="flex items-center gap-2">
              {saving && (
                <div className="w-5 h-5 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: '#25a52a', borderTopColor: 'transparent' }} />
              )}
              <button
                onClick={handleSaveAll}
                disabled={!hasPending || saving}
                className="text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40"
                style={{ backgroundColor: '#25a52a' }}
              >
                Save All
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="border-collapse min-w-max">
              <thead>
                <tr className="text-white text-xs" style={{ backgroundColor: '#1a4731' }}>
                  <th className="px-3 py-2 text-left font-semibold sticky left-0 z-10 min-w-[140px]" style={{ backgroundColor: '#1a4731' }}>
                    Player
                  </th>
                  {holes.map(h => (
                    <th key={h} className="px-1 py-2 text-center w-12 font-medium">{h}</th>
                  ))}
                  <th className="px-3 py-2 text-center font-semibold">Total</th>
                </tr>
                <tr className="bg-teal-50 text-xs">
                  <td className="px-3 py-1 font-medium text-gray-600 sticky left-0 bg-teal-50">Par</td>
                  {holes.map(h => (
                    <td key={h} className="px-1 py-1 text-center text-gray-600">
                      {parMap[h] || DEFAULT_PARS_18[(h - 1) % 18]}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-center font-semibold text-gray-700">{totalPar}</td>
                </tr>
              </thead>
              <tbody>
                {enrolled.map(player => {
                  const runningTotal = getRunningTotal(player);
                  return (
                    <tr key={player.id} className="border-t border-gray-100 hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-900 text-sm sticky left-0 bg-white">
                        <Link to={`/scorecard/${id}/${player.id}`} className="hover:underline">
                          {player.name}
                        </Link>
                      </td>
                      {holes.map(h => {
                        const key = `${player.id}_${h}`;
                        const val = getCellValue(player.id, h);
                        const par = parMap[h] || DEFAULT_PARS_18[(h - 1) % 18];
                        const hasPendingCell = key in pending;
                        return (
                          <td key={h} className={`px-1 py-1 ${scoreCellBg(Number(val) || 0, par)}`}>
                            <input
                              type="number"
                              min="1"
                              max="20"
                              value={val}
                              onChange={e => handleCellChange(player.id, h, e.target.value)}
                              className={`w-10 border rounded text-center text-sm focus:outline-none min-h-[40px] md:min-h-0 ${
                                hasPendingCell
                                  ? 'border-blue-500 ring-1 ring-blue-400'
                                  : 'border-gray-200 focus:ring-1 focus:ring-teal-500'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-center font-bold text-gray-900 text-sm">
                        {runningTotal || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tournament Winners */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">Tournament Winners</h2>
            <p className="text-xs text-gray-500">Select a winner for every Men and Ladies handicap group.</p>
          </div>
          <button
            type="button"
            onClick={saveWinners}
            disabled={savingWinners}
            className="min-h-[40px] rounded-xl bg-[#25a52a] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {savingWinners ? 'Saving…' : 'Save Winners'}
          </button>
        </div>

        <div className="flex rounded-xl border border-gray-200 bg-gray-50 p-1 max-w-sm">
          {[
            ['male', 'Men'],
            ['female', 'Ladies']
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setWinnersTab(value)}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${winnersTab === value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {['Group A', 'Group B', 'Group C'].map(groupName => {
            const key = `${winnersTab}_${groupName}`;
            const candidates = (tournament.players || []).filter(p => {
              const handicap = Number(p.handicap) || 0;
              const derivedGroup = p.group_name || (handicap <= 9 ? 'Group A' : handicap <= 18 ? 'Group B' : 'Group C');
              return p.gender === winnersTab && derivedGroup === groupName;
            });

            return (
              <div key={groupName} className="rounded-xl border border-gray-200 bg-gray-50/70 p-3">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  {winnersTab === 'female' ? 'Ladies' : 'Men'} · {groupName}
                </label>
                <select
                  value={winnerSelections[key] || ''}
                  onChange={e => setWinnerSelections(prev => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800"
                >
                  <option value="">Select winner</option>
                  {candidates.map(p => {
                    const boardRow = (tournament.leaderboard || []).find(r => r.playerId === p.id);
                    const result = boardRow?.toParDisplay && boardRow?.thru > 0
                      ? ` · ${boardRow.toParDisplay}`
                      : '';
                    return (
                      <option key={p.id} value={String(p.id)}>
                        {p.name}{result}
                      </option>
                    );
                  })}
                </select>
                {candidates.length === 0 && (
                  <p className="mt-2 text-[11px] text-gray-400">No players in this group.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Score Audit Log */}
      <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-sm border border-white/70 p-5">
        <button
          type="button"
          onClick={() => setShowAudit(s => !s)}
          className="w-full flex items-center justify-between text-left"
        >
          <span className="font-semibold text-gray-900">Score Entry Audit Log ({audit.length})</span>
          <span className="text-xs text-gray-400">{showAudit ? 'Hide ▴' : 'Show ▾'}</span>
        </button>
        {showAudit && (
          <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-gray-100 text-xs">
            {audit.length === 0 ? (
              <p className="text-gray-400 py-3">No score edits logged yet.</p>
            ) : (
              audit.map(a => (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-gray-800">{a.actor_name}</span>
                    <span className="text-gray-400"> ({a.actor_type})</span>
                    {' · '}
                    <span className="text-gray-700">{a.player_name || `Player #${a.player_id}`}</span>
                    {' · '}
                    <span>Hole {a.hole}: </span>
                    <strong className="text-gray-900">{a.strokes === null ? 'Cleared' : a.strokes}</strong>
                  </div>
                  <span className="text-gray-400 shrink-0">{a.created_at}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
