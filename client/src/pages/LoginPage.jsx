import { useState } from 'react';
import { apiRequest } from '../api/client.js';
import { logger } from '../utils/logger.js';

export default function LoginPage({ onAuthSuccess, onSwitchToRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      logger.info('Auth', 'Submitting email/password login');
      // Never log password values
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      logger.info('Auth', 'Login succeeded, HTTP-only session cookie active', {
        userId: data.user.id,
        sessionExpiresAt: data.sessionExpiresAt,
      });
      onAuthSuccess(data.user, data.sessionExpiresAt);
    } catch (err) {
      logger.error('Auth', 'Login failed', { message: err.message });
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card">
      <h1>Sign In</h1>
      <p className="subtitle">
        Sign in with your email and password. Passkey login flows will be added in Phases 4 &amp; 5.
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit} className="form">
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="alex@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <div className="phase-note">
        <strong>Coming next:</strong> Email-first passkey login (Phase 4) and usernameless
        discoverable passkey login (Phase 5).
      </div>

      <p className="footer-link">
        New here?{' '}
        <button type="button" className="link-btn" onClick={onSwitchToRegister}>
          Create an account
        </button>
      </p>
    </section>
  );
}
