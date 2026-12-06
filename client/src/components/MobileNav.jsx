import { Link } from 'react-router-dom';

export default function MobileNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-green-900 text-white flex md:hidden z-50">
      <Link to="/" className="flex flex-col items-center py-2 px-4 text-xs text-gold-300 hover:text-gold-500 flex-1">
        <span>🏠</span>
        <span>Home</span>
      </Link>
      <Link to="/" className="flex flex-col items-center py-2 px-4 text-xs text-gold-300 hover:text-gold-500 flex-1">
        <span>🏆</span>
        <span>Leaderboard</span>
      </Link>
      <Link to="/admin/dashboard" className="flex flex-col items-center py-2 px-4 text-xs text-gold-300 hover:text-gold-500 flex-1">
        <span>⚙️</span>
        <span>Admin</span>
      </Link>
    </nav>
  );
}
