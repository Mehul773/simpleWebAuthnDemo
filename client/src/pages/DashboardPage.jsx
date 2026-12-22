import { useState } from 'react';
import { apiRequest } from '../api/client.js';
import { logger } from '../utils/logger.js';

export default function DashboardPage({ user, sessionExpiresAt, onLogout }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  async function handleLogout() {
    setError('');
    setLoggingOut(true);

    try {
      logger.info('Auth', 'Logging out and destroying server session');
      await apiRequest('/api/auth/logout', { method: 'POST' });
      logger.info('Auth', 'Logout succeeded, session cookie cleared');
      onLogout();
    } catch (err) {
      logger.error('Auth', 'Logout failed', { message: err.message });
      setError(err.message);
    } finally {
      setLoggingOut(false);
    }
  }

  const formattedExpiry = sessionExpiresAt
    ? new Date(sessionExpiresAt).toLocaleString()
    : 'Unknown';

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h1>Dashboard</h1>
          <p className="subtitle">Signed in via HTTP-only session cookie</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? 'Signing out...' : 'Log Out'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <dl className="info-grid">
        <div>
          <dt>Name</dt>
          <dd>{user.name}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt>Session Expires</dt>
          <dd>{formattedExpiry}</dd>
        </div>
        <div>
          <dt>Cookie Protection</dt>
          <dd>HttpOnly &bull; SameSite=Lax &bull; Hashed in MongoDB</dd>
        </div>
      </dl>

      <div className="phase-note">
        <strong>Security Settings (Phase 3):</strong> Next we&apos;ll add passkey registration,
        viewing, and deletion here so you can attach multiple passkeys to this account.
      </div>
    </section>
  );
}
