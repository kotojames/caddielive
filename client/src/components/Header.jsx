import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="bg-green-900 text-white shadow-lg">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 hover:opacity-90">
          <span className="text-3xl">⛳</span>
          <span className="text-2xl font-bold text-gold-500">LongeGolf Club</span>
        </Link>
        <nav className="hidden md:flex gap-4">
          <Link to="/" className="text-gold-300 hover:text-gold-500 transition-colors">Tournaments</Link>
          <Link to="/admin" className="text-gold-300 hover:text-gold-500 transition-colors">Admin</Link>
        </nav>
        <button
          className="md:hidden text-2xl text-gold-300 hover:text-gold-500 focus:outline-none"
          onClick={() => setMenuOpen(o => !o)}
          aria-label="Toggle menu"
        >
          ☰
        </button>
      </div>
      {menuOpen && (
        <div className="md:hidden bg-green-900 border-t border-green-800 px-4 pb-4 flex flex-col gap-3">
          <Link to="/" className="text-gold-300 hover:text-gold-500 transition-colors" onClick={() => setMenuOpen(false)}>Tournaments</Link>
          <Link to="/admin" className="text-gold-300 hover:text-gold-500 transition-colors" onClick={() => setMenuOpen(false)}>Admin</Link>
        </div>
      )}
    </header>
  );
}
