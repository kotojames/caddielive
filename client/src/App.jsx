import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Leaderboard from './pages/Leaderboard';
import Scorecard from './pages/Scorecard';
import MarkerScoring from './pages/MarkerScoring';
import ScorerPortal from './pages/ScorerPortal';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import AdminTournament from './pages/AdminTournament';
import NewTournament from './pages/NewTournament';
import AdminRoute from './components/AdminRoute';
import GolfBackdrop from './components/GolfBackdrop';
import Header from './components/Header';
import MobileNav from './components/MobileNav';

export default function App() {
  return (
    <BrowserRouter>
      <GolfBackdrop />
      <Header />
      <main className="container mx-auto w-full px-3 sm:px-4 py-3 sm:py-5 pb-[calc(1rem+env(safe-area-inset-bottom))] min-w-0">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/leaderboard/:id" element={<Leaderboard />} />
          <Route path="/scorecard/:tournamentId/:playerId" element={<Scorecard />} />
          <Route path="/score/:id" element={<MarkerScoring />} />
          <Route path="/scorer" element={<ScorerPortal />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin/tournament/new" element={<AdminRoute><NewTournament /></AdminRoute>} />
          <Route path="/admin/tournament/:id" element={<AdminRoute><AdminTournament /></AdminRoute>} />
          <Route path="/live/:id" element={<Leaderboard />} />
        </Routes>
      </main>
      <MobileNav />
    </BrowserRouter>
  );
}
