import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;

export const patchTournament = (id, data) => api.patch(`/tournaments/${id}`, data);
export const deleteTournament = (id) => api.delete(`/tournaments/${id}`);
export const patchPlayer = (id, data) => api.patch(`/players/${id}`, data);
export const deletePlayer = (id) => api.delete(`/players/${id}`);
export const batchScores = (tournamentId, scores) => api.post(`/tournaments/${tournamentId}/scores/batch`, { scores });
