import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Toaster } from 'react-hot-toast';
import ErrorBoundary from './components/ErrorBoundary';

import Navbar from './components/Navbar';
import Home from './pages/Home';
import Questions from './pages/Questions';
import QuestionDetail from './pages/QuestionDetail';
import AskQuestion from './pages/AskQuestion';
import Tags from './pages/Tags';
import TagDetail from './pages/TagDetail';
import Users from './pages/Users';
import UserProfile from './pages/UserProfile';
import Profile from './pages/Profile';
import Login from './pages/Login';
import Register from './pages/Register';
import GuruPortal from './pages/GuruPortal';
import Gurus from './pages/Gurus';
import AdminPanel from './pages/AdminPanel';
import AIChat from './pages/AIChat';
import ReviewQueues from './pages/ReviewQueues';
import Bounties from './pages/Bounties';
import AuthCallback from './pages/AuthCallback';
import Scriptures from './pages/Scriptures';
import Debates from './pages/Debates';
import DebateDetail from './pages/DebateDetail';
import CreateDebate from './pages/CreateDebate';

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Router>
          <div className="min-h-screen bg-gray-50">
            <Navbar />
            <main className="container mx-auto px-4 py-6">
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/questions" element={<Questions />} />
                <Route path="/questions/ask" element={<AskQuestion />} />
                <Route path="/questions/:id" element={<QuestionDetail />} />
                <Route path="/tags" element={<Tags />} />
                <Route path="/tags/:name" element={<TagDetail />} />
                <Route path="/users" element={<Users />} />
                <Route path="/users/:id" element={<UserProfile />} />
                <Route path="/profile/:id" element={<Profile />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="/guru" element={<GuruPortal />} />
                <Route path="/gurus" element={<Gurus />} />
                <Route path="/admin" element={<AdminPanel />} />
                <Route path="/chat" element={<AIChat />} />
                <Route path="/reviews" element={<ReviewQueues />} />
                <Route path="/scriptures" element={<Scriptures />} />
                <Route path="/debates" element={<Debates />} />
                <Route path="/debates/create" element={<CreateDebate />} />
                <Route path="/debates/:id" element={<DebateDetail />} />
                <Route path="/bounties" element={<Bounties />} />
              </Routes>
            </main>
          </div>
        </Router>
        <Toaster position="top-right" />
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
