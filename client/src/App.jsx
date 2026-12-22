import { useEffect, useState } from 'react';
import { apiRequest } from './api/client.js';
import { logger } from './utils/logger.js';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null);
  const [authView, setAuthView] = useState('login'); // 'login' | 'register'
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        logger.info('Auth', 'Checking existing HTTP-only session via /api/auth/me');
        const data = await apiRequest('/api/auth/me');
        if (!active) return;
        setUser(data.user);
        setSessionExpiresAt(data.sessionExpiresAt);
        logger.info('Auth', 'Existing session restored', { userId: data.user.id });
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logger.info('Auth', 'No active session found (expected when logged out)');
        } else {
          logger.error('Auth', 'Session check failed unexpectedly', { message: err.message });
        }
        setUser(null);
        setSessionExpiresAt(null);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  function handleAuthSuccess(authenticatedUser, expiresAt) {
    setUser(authenticatedUser);
    setSessionExpiresAt(expiresAt);
  }

  function handleLogout() {
    setUser(null);
    setSessionExpiresAt(null);
    setAuthView('login');
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">SimpleWebAuthn Demo</div>
        <span className="badge">Phase 2 &bull; Email &amp; Password Auth</span>
      </header>

      <main className="main-content">
        {checkingSession ? (
          <section className="card">
            <p className="subtitle">Checking session...</p>
          </section>
        ) : user ? (
          <DashboardPage
            user={user}
            sessionExpiresAt={sessionExpiresAt}
            onLogout={handleLogout}
          />
        ) : authView === 'register' ? (
          <RegisterPage
            onAuthSuccess={handleAuthSuccess}
            onSwitchToLogin={() => setAuthView('login')}
          />
        ) : (
          <LoginPage
            onAuthSuccess={handleAuthSuccess}
            onSwitchToRegister={() => setAuthView('register')}
          />
        )}
      </main>
    </div>
  );
}
