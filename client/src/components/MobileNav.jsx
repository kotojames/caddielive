import { Link, useLocation } from 'react-router-dom';

export default function MobileNav() {
  const { pathname } = useLocation();
  const isPublicBoard = pathname.startsWith('/leaderboard') || pathname.startsWith('/live/') || pathname.startsWith('/scorecard');
  if (isPublicBoard) return null;

  const isHome = pathname === '/';
  const isScorer = pathname.startsWith('/scorer');
  const isAdmin = pathname.startsWith('/admin');
  const isManagementPage = pathname.startsWith('/admin') || pathname.startsWith('/scorer');
  if (!isManagementPage) return null;

  const itemClass = (active) =>
    `flex items-center justify-center min-h-[50px] px-3 text-xs tracking-wider uppercase flex-1 border-t-2 transition-colors ${
      active ? 'font-semibold border-[#25a52a] text-[#25a52a]' : 'text-gray-600 font-normal border-transparent'
    }`;

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 flex bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-6px_20px_rgba(10,40,40,0.10)] pb-[env(safe-area-inset-bottom)]">
      <Link to="/" className={itemClass(isHome)}>Tournaments</Link>
      <Link to="/scorer" className={itemClass(isScorer)}>Scorer</Link>
      <Link to="/admin" className={itemClass(isAdmin)}>Admin</Link>
    </nav>
  );
}
