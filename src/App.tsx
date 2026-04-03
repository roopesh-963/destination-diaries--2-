import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { HomeFeed } from './pages/HomeFeed';
import { BlogDetailsPage } from './pages/BlogDetailsPage';
import { VideoPostPage } from './pages/VideoPostPage';
import { ProfilePage } from './pages/ProfilePage';
import { CreatePostPage } from './pages/CreatePostPage';
import { MessagesPage } from './pages/MessagesPage';

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-[#050505] text-white selection:bg-indigo-500/30">
          <Navbar />
          <main>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/feed" element={<HomeFeed />} />
              <Route path="/explore" element={<HomeFeed />} />
              <Route path="/blog/:id" element={<BlogDetailsPage />} />
              <Route path="/video/:id" element={<VideoPostPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/:id" element={<ProfilePage />} />
              <Route path="/create" element={<CreatePostPage />} />
              <Route path="/messages" element={<MessagesPage />} />
            </Routes>
          </main>
        </div>
      </Router>
    </AuthProvider>
  );
}
