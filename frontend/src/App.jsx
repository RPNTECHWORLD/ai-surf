import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import './index.css';
import LandingPage from './pages/LandingPage';
import SchoolRegistration from './pages/SchoolRegistration';
import SchoolDashboard from './pages/SchoolDashboard';
import InstructorManagement from './pages/InstructorManagement';
import InstructorProfile from './pages/InstructorProfile';
import StudentsManagement from './pages/StudentsManagement';
import StudentProfile from './pages/StudentProfile';
import Analytics from './pages/Analytics';
import Sessions from './pages/Sessions';
import NewSession from './pages/NewSession';
import SessionConfigure from './pages/SessionConfigure';
import Competitions from './pages/Competitions';
import VideoAnalysis from './pages/VideoAnalysis';
import CoachingReport from './pages/CoachingReport';
import AuthPage from './pages/AuthPage';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import AthleteIntelligence from './pages/AthleteIntelligence';
import MyAchievements from './pages/MyAchievements';
import OurServices from './pages/OurServices';
import PublicBookingPage from './pages/PublicBookingPage';
import PublicServiceBooking from './pages/PublicServiceBooking';
import PublicManageBooking from './pages/PublicManageBooking';
import BookingsPage from './pages/BookingsPage';
import FinancePage from './pages/FinancePage';
import StudentFinance from './pages/StudentFinance';
import JudgeScoring from './pages/JudgeScoring';
import StudentPortal from './pages/StudentPortal';
import CoachPortal from './pages/CoachPortal';
import JoinJudge from './pages/JoinJudge';
import JudgeLogin from './components/aquaticx/JudgeLogin';
import JudgeDashboard from './components/aquaticx/JudgeDashboard';

const FinanceRoute = () => {
  try {
    const u = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || '{}');
    const r = (u?.role || '').toLowerCase().trim();
    if (r === 'athlete' || r === 'student' || r === 'user') {
      return <StudentFinance />;
    }
  } catch {
    // fallback to FinancePage
  }
  return <FinancePage />;
};

const PrivateRoute = ({ children }) => {
  const location = useLocation();
  const token = sessionStorage.getItem('token') || localStorage.getItem('token');
  if (token) {
    // If session lost in mobile browser tab sleep, auto-restore from persistent storage
    if (!sessionStorage.getItem('token')) {
      sessionStorage.setItem('token', token);
      const user = localStorage.getItem('user');
      if (user) sessionStorage.setItem('user', user);
      const activeSchool = localStorage.getItem('activeSchool');
      if (activeSchool) sessionStorage.setItem('activeSchool', activeSchool);
    }
    return children;
  }
  const nextPath = `${location.pathname}${location.search || ''}`;
  return <Navigate to={`/auth?redirect=${encodeURIComponent(nextPath)}`} replace />;
};

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/register" element={<SchoolRegistration />} />
        <Route path="/judge-scoring" element={<JudgeScoring />} />
        <Route path="/student-portal" element={<StudentPortal />} />
        <Route path="/coach-portal" element={<CoachPortal />} />
        <Route path="/join" element={<JoinJudge />} />
        <Route path="/judge/login" element={<JudgeLogin />} />
        <Route path="/judge/dashboard" element={<JudgeDashboard />} />
        <Route path="/book/:schoolSlug" element={<PublicBookingPage />} />
        <Route path="/book/:schoolSlug/manage" element={<PublicManageBooking />} />
        <Route path="/book/:schoolSlug/manage/:bookingRef" element={<PublicManageBooking />} />
        <Route path="/book/:schoolSlug/:serviceSlug" element={<PublicServiceBooking />} />

        {/* Protected Routes */}
        <Route path="/dashboard" element={<PrivateRoute><SchoolDashboard /></PrivateRoute>} />
        <Route path="/instructors" element={<PrivateRoute><InstructorManagement /></PrivateRoute>} />
        <Route path="/instructors/:id" element={<PrivateRoute><InstructorProfile /></PrivateRoute>} />
        <Route path="/students" element={<PrivateRoute><StudentsManagement /></PrivateRoute>} />
        <Route path="/students/:id" element={<PrivateRoute><StudentProfile /></PrivateRoute>} />
        <Route path="/analytics" element={<PrivateRoute><Analytics /></PrivateRoute>} />
        <Route path="/sessions" element={<PrivateRoute><Sessions /></PrivateRoute>} />
        <Route path="/sessions/new" element={<PrivateRoute><NewSession /></PrivateRoute>} />
        <Route path="/sessions/configure" element={<PrivateRoute><SessionConfigure /></PrivateRoute>} />
        <Route path="/sessions/:id/edit" element={<PrivateRoute><NewSession /></PrivateRoute>} />
        <Route path="/competitions" element={<PrivateRoute><Competitions /></PrivateRoute>} />
        <Route path="/mock-heat" element={<Navigate to="/competitions" replace />} />
        <Route path="/mockheat" element={<Navigate to="/competitions" replace />} />
        <Route path="/achievements" element={<PrivateRoute><MyAchievements /></PrivateRoute>} />
        <Route path="/my-achievements" element={<Navigate to="/achievements" replace />} />
        <Route path="/services" element={<PrivateRoute><OurServices /></PrivateRoute>} />
        <Route path="/our-services" element={<Navigate to="/services" replace />} />
        <Route path="/bookings" element={<PrivateRoute><BookingsPage /></PrivateRoute>} />
        <Route path="/bookings/:bookingRef" element={<PrivateRoute><BookingsPage /></PrivateRoute>} />
        <Route path="/finance" element={<PrivateRoute><FinanceRoute /></PrivateRoute>} />
        <Route path="/analysis" element={<PrivateRoute><VideoAnalysis /></PrivateRoute>} />
        <Route path="/sessions/report" element={<PrivateRoute><CoachingReport /></PrivateRoute>} />
        <Route path="/athlete-intelligence" element={<PrivateRoute><AthleteIntelligence /></PrivateRoute>} />
        <Route path="/rpnsa" element={<SuperAdminDashboard />} />
        <Route path="/srpnsa" element={<Navigate to="/rpnsa" replace />} />
        <Route path="/superadmin" element={<Navigate to="/rpnsa" replace />} />
        <Route path="/rpnsuperadmin" element={<Navigate to="/rpnsa" replace />} />
        <Route path="*" element={<Navigate to="/competitions" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
