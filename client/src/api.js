import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use(config => {
  if (!config.headers.Authorization) {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/')) {
      if (window.location.pathname.startsWith('/admin') && window.location.pathname !== '/admin') {
        localStorage.removeItem('token');
        window.location.href = '/admin';
      }
    }
    return Promise.reject(err);
  }
);

export default api;

export const getTournamentAdmin = (id) => api.get(`/tournaments/${id}/admin`);
export const patchTournament = (id, data) => api.patch(`/tournaments/${id}`, data);
export const deleteTournament = (id) => api.delete(`/tournaments/${id}`);
export const lockTournament = (id, scores_locked) => api.patch(`/tournaments/${id}/lock`, { scores_locked });
export const getTournamentAudit = (id) => api.get(`/tournaments/${id}/audit`);

export const patchPlayer = (id, data) => api.patch(`/players/${id}`, data);
export const deletePlayer = (id) => api.delete(`/players/${id}`);
export const lockPlayer = (id, is_locked) => api.patch(`/players/${id}/lock`, { is_locked });

export const patchTournamentPlayer = (tournamentId, playerId, data) =>
  api.patch(`/tournaments/${tournamentId}/players/${playerId}`, data);

export const addTournamentRound = (id, pars, courseNine) =>
  api.post(
    `/tournaments/${id}/rounds`,
    pars || courseNine ? { pars: pars || undefined, courseNine: courseNine || undefined } : {}
  );
export const removeTournamentRound = (id, roundNumber) =>
  api.delete(`/tournaments/${id}/rounds/${roundNumber}`);

export const applyTournamentCut = (id, data) => api.patch(`/tournaments/${id}/cut`, data);
export const setTournamentPlayerStatus = (id, playerId, status) =>
  api.patch(`/tournaments/${id}/players/${playerId}/status`, { status });

export const saveTournamentDraw = (tournamentId, assignments) =>
  api.post(`/tournaments/${tournamentId}/draw`, { assignments });

export const batchScores = (tournamentId, scores, customToken) =>
  api.post(
    `/tournaments/${tournamentId}/scores/batch`,
    { scores },
    customToken ? { headers: { Authorization: `Bearer ${customToken}` } } : undefined
  );

export const markerLogin = (tournamentId, pin) =>
  api.post(`/tournaments/${tournamentId}/marker-login`, { pin });

// Scorer auth & admin management
export const scorerLogin = (username, pin) => api.post('/auth/scorer-login', { username, pin });
export const getScorerMe = (scorerToken) =>
  api.get('/scorer/me', { headers: { Authorization: `Bearer ${scorerToken}` } });

export const getScorers = () => api.get('/scorers');
export const createScorer = (data) => api.post('/scorers', data);
export const presetThreeScorers = () => api.post('/scorers/preset-three');
export const patchScorer = (id, data) => api.patch(`/scorers/${id}`, data);
export const lockScorer = (id, isLocked) => api.patch(`/scorers/${id}/lock`, { isLocked });
export const deleteScorer = (id) => api.delete(`/scorers/${id}`);

// ── Admin account helpers ──────────────────────────────────────────────────
export const getAdmins      = ()           => api.get('/admins');
export const createAdmin    = (data)       => api.post('/admins', data);
export const updateAdmin    = (id, data)   => api.patch(`/admins/${id}`, data);
export const deleteAdmin    = (id)         => api.delete(`/admins/${id}`);
