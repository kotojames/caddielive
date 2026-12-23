import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const isPublicPage =
    pathname === '/' ||
    pathname.startsWith('/live/') ||
    pathname.startsWith('/leaderboard') ||
    pathname.startsWith('/scorecard');
  const isManagementPage = pathname.startsWith('/admin') || pathname.startsWith('/scorer');

  return (
    <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-white/60 shadow-[0_4px_20px_rgba(10,40,40,0.08)]">
      <div className="container mx-auto px-4 py-2.5 flex items-center justify-between">
        {/* Compact public title */}
        <Link
          to="/"
          className="text-sm font-semibold tracking-[0.16em] uppercase hover:opacity-80 transition-opacity"
          style={{ color: '#25a52a' }}
        >
          Live Scoring
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          <Link
            to="/"
            className="text-sm font-medium tracking-wider uppercase transition-colors hover:opacity-70"
            style={{ color: '#25a52a', letterSpacing: '0.1em' }}
          >
            Tournaments
          </Link>
          {isManagementPage && (
            <>
              <Link
                to="/scorer"
                className="text-sm font-medium tracking-wider uppercase transition-colors hover:opacity-70"
                style={{ color: '#25a52a', letterSpacing: '0.1em' }}
              >
                Scorer
              </Link>
              <Link
                to="/admin"
                className="text-sm font-medium tracking-wider uppercase px-4 py-2 rounded-xl transition-opacity hover:opacity-90"
                style={{
                  color: 'white',
                  backgroundColor: '#25a52a',
                  letterSpacing: '0.1em',
                }}
              >
                Admin
              </Link>
            </>
          )}
        </nav>

        {/* Mobile hamburger */}
        <button
          type="button"
          className="md:hidden w-11 h-11 flex items-center justify-center rounded-xl text-2xl focus:outline-none active:bg-gray-100"
          style={{ color: '#25a52a' }}
          onClick={() => setMenuOpen(o => !o)}
          aria-label="Toggle menu"
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden bg-white/95 backdrop-blur-md border-t border-gray-100 px-4 py-3 flex flex-col gap-1 shadow-lg">
          <Link
            to="/"
            className="text-sm font-medium tracking-widest uppercase py-3 px-2 rounded-lg active:bg-gray-50"
            style={{ color: '#25a52a' }}
            onClick={() => setMenuOpen(false)}
          >
            Tournaments
          </Link>
          {isManagementPage && (
            <>
              <Link
                to="/scorer"
                className="text-sm font-medium tracking-widest uppercase py-3 px-2 rounded-lg active:bg-gray-50"
                style={{ color: '#25a52a' }}
                onClick={() => setMenuOpen(false)}
              >
                Scorer Portal
              </Link>
              <Link
                to="/admin"
                className="text-sm font-medium tracking-widest uppercase py-3 px-2 rounded-lg active:bg-gray-50"
                style={{ color: '#25a52a' }}
                onClick={() => setMenuOpen(false)}
              >
                Admin
              </Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}
