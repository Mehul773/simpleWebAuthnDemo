import { useState } from 'react';
import { apiRequest } from '../api/client.js';
import { logger } from '../utils/logger.js';

export default function RegisterPage({ onAuthSuccess, onSwitchToLogin }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      logger.info('Auth', 'Submitting registration form');
      // Never log password values
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: { name, email, password },
      });
      logger.info('Auth', 'Registration succeeded, session cookie set by server', {
        userId: data.user.id,
        sessionExpiresAt: data.sessionExpiresAt,
      });
      onAuthSuccess(data.user, data.sessionExpiresAt);
    } catch (err) {
      logger.error('Auth', 'Registration failed', { message: err.message });
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card">
      <h1>Create Account</h1>
      <p className="subtitle">
        Start with email and password. After signing in, you&apos;ll register passkeys in Phase 3.
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit} className="form">
        <label className="field">
          <span>Full Name</span>
          <input
            type="text"
            name="name"
            autoComplete="name"
            placeholder="Alex Rivera"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
          />
        </label>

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
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
          />
        </label>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="footer-link">
        Already have an account?{' '}
        <button type="button" className="link-btn" onClick={onSwitchToLogin}>
          Sign in
        </button>
      </p>
    </section>
  );
}
