import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import LoginBackdrop from '../components/LoginBackdrop';

export default function AdminLogin() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const r = await api.post('/auth/login', { username, password });
      localStorage.setItem('token', r.data.token);
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid username or password. Try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <LoginBackdrop>
      <div className="text-center mb-6">
        <div className="inline-block bg-white/95 rounded-2xl p-2.5 shadow-md mb-3">
          <img src="/logo.png" alt="MaryLouise Simkins Memorial Golf Club" className="h-14 w-auto mx-auto" />
        </div>
        <h1 className="text-2xl font-semibold text-white tracking-wide">Admin Login</h1>
        <p className="text-xs text-teal-200/80 mt-1 tracking-wider uppercase">
          MaryLouise Simkins Memorial Golf Club
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-200 mb-1">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            className="w-full border border-white/20 bg-white/10 backdrop-blur-md rounded-xl px-3.5 py-2.5 text-sm font-normal text-white placeholder-gray-400 focus:outline-none focus:ring-2"
            style={{ '--tw-ring-color': '#25a52a' }}
            placeholder="Enter admin username"
            autoComplete="username"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-200 mb-1">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full border border-white/20 bg-white/10 backdrop-blur-md rounded-xl px-3.5 py-2.5 text-sm font-normal text-white placeholder-gray-400 focus:outline-none focus:ring-2"
            style={{ '--tw-ring-color': '#25a52a' }}
            placeholder="Enter admin password"
            autoComplete="current-password"
            required
          />
        </div>

        {error && (
          <div className="bg-red-500/20 border border-red-400/40 text-red-200 text-xs px-3 py-2 rounded-xl">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full text-white py-3 rounded-xl font-semibold text-sm tracking-wider uppercase shadow-lg transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: '#2f8690' }}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </LoginBackdrop>
  );
}
