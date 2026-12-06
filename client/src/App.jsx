import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Leaderboard from './pages/Leaderboard';
import Scorecard from './pages/Scorecard';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import AdminTournament from './pages/AdminTournament';
import NewTournament from './pages/NewTournament';
import AdminRoute from './components/AdminRoute';
import Header from './components/Header';
import MobileNav from './components/MobileNav';

export default function App() {
  return (
    <BrowserRouter>
      <Header />
      <main className="container mx-auto px-4 py-6 pb-16 md:pb-0">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/leaderboard/:id" element={<Leaderboard />} />
          <Route path="/scorecard/:tournamentId/:playerId" element={<Scorecard />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin/tournament/new" element={<AdminRoute><NewTournament /></AdminRoute>} />
          <Route path="/admin/tournament/:id" element={<AdminRoute><AdminTournament /></AdminRoute>} />
        </Routes>
      </main>
      <MobileNav />
    </BrowserRouter>
  );
}
