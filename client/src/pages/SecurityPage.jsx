import { useCallback, useEffect, useState } from 'react';
import {
  browserSupportsWebAuthn,
  startRegistration,
} from '@simplewebauthn/browser';
import { apiRequest } from '../api/client.js';
import { logger } from '../utils/logger.js';

function getFriendlyRegistrationError(err) {
  if (err.name === 'InvalidStateError') {
    return 'This device or authenticator already has a passkey registered for this account.';
  }
  if (err.name === 'NotAllowedError') {
    return 'Passkey setup was cancelled or timed out before completing verification.';
  }
  if (err.name === 'SecurityError') {
    return 'Security error: make sure you are running on localhost or HTTPS matching RP ID.';
  }
  return err.message || 'Could not register passkey.';
}

export default function SecurityPage({ onBack }) {
  const [passkeys, setPasskeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [registering, setRegistering] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const webAuthnSupported = browserSupportsWebAuthn();

  const loadPasskeys = useCallback(async () => {
    setError('');
    try {
      const data = await apiRequest('/api/passkeys');
      setPasskeys(data.passkeys || []);
      logger.info('Passkey][Register', `Loaded ${data.passkeys?.length || 0} registered passkey(s)`);
    } catch (err) {
      logger.error('Passkey][Register', 'Failed to load passkeys', { message: err.message });
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPasskeys();
  }, [loadPasskeys]);

  async function handleSetupPasskey(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!webAuthnSupported) {
      setError('This browser does not support WebAuthn / Passkeys.');
      return;
    }

    setRegistering(true);
    const label = displayName.trim() || 'My Passkey';

    try {
      // Step 1: Request registration options + random challenge from Express
      logger.info('Passkey][Register', 'Step 1: Requesting registration options from backend');
      const { challengeId, optionsJSON } = await apiRequest('/api/passkeys/register/options', {
        method: 'POST',
      });

      logger.info('Passkey][Register', 'Step 2: Received optionsJSON from server', {
        rpId: optionsJSON.rp?.id,
        challengePreview: `${optionsJSON.challenge.slice(0, 6)}...${optionsJSON.challenge.slice(-4)}`,
        excludeCredentialsCount: optionsJSON.excludeCredentials?.length || 0,
        residentKey: optionsJSON.authenticatorSelection?.residentKey,
      });

      // Step 2: Hand optionsJSON to @simplewebauthn/browser -> navigator.credentials.create()
      logger.info('Passkey][Register', 'Step 3: Calling startRegistration() — waiting for device authenticator');
      const attestationResponse = await startRegistration({ optionsJSON });

      logger.info('Passkey][Register', 'Step 4: Authenticator returned signed attestation response', {
        credentialIdPreview: `${attestationResponse.id.slice(0, 8)}...${attestationResponse.id.slice(-6)}`,
        transports: attestationResponse.response?.transports || [],
      });

      // Step 3: Send attestation response + challengeId back to Express for verification
      logger.info('Passkey][Register', 'Step 5: Sending response to backend for cryptographic verification');
      const { passkey } = await apiRequest('/api/passkeys/register/verify', {
        method: 'POST',
        body: {
          challengeId,
          displayName: label,
          response: attestationResponse,
        },
      });

      logger.info('Passkey][Register', 'Step 6: Passkey verified and saved in MongoDB', {
        passkeyId: passkey.id,
        deviceType: passkey.deviceType,
        backedUp: passkey.backedUp,
      });

      setPasskeys((prev) => [passkey, ...prev]);
      setDisplayName('');
      setSuccess(`Passkey "${passkey.displayName}" registered successfully!`);
    } catch (err) {
      const friendlyMessage = getFriendlyRegistrationError(err);
      logger.error('Passkey][Register', 'Registration flow failed', {
        name: err.name,
        message: err.message,
      });
      setError(friendlyMessage);
    } finally {
      setRegistering(false);
    }
  }

  async function handleDelete(passkey) {
    setError('');
    setSuccess('');
    setDeletingId(passkey.id);

    try {
      logger.info('Passkey][Register', 'Deleting passkey', { passkeyId: passkey.id });
      await apiRequest(`/api/passkeys/${passkey.id}`, { method: 'DELETE' });
      setPasskeys((prev) => prev.filter((item) => item.id !== passkey.id));
      setSuccess(`Passkey "${passkey.displayName}" deleted.`);
    } catch (err) {
      logger.error('Passkey][Register', 'Failed to delete passkey', { message: err.message });
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="card card-wide">
      <div className="card-header">
        <div>
          <h1>Security Settings</h1>
          <p className="subtitle">
            Register multiple passkeys for this account (Windows Hello, Touch ID, Android, or security key).
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          &larr; Dashboard
        </button>
      </div>

      {!webAuthnSupported && (
        <div className="alert alert-error">
          WebAuthn is not supported in this browser context. Use a modern browser on localhost or HTTPS.
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <form onSubmit={handleSetupPasskey} className="inline-form">
        <label className="field inline-field">
          <span>Passkey Label (optional)</span>
          <input
            type="text"
            placeholder="e.g., Work Laptop Windows Hello"
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </label>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={registering || !webAuthnSupported}
        >
          {registering ? 'Waiting for device...' : 'Setup Passkey'}
        </button>
      </form>

      <div className="section-divider" />

      <h2 className="section-title">Registered Passkeys ({passkeys.length})</h2>

      {loading ? (
        <p className="subtitle">Loading passkeys...</p>
      ) : passkeys.length === 0 ? (
        <p className="subtitle">
          No passkeys registered yet. Click <strong>Setup Passkey</strong> above to create your first one.
        </p>
      ) : (
        <ul className="passkey-list">
          {passkeys.map((passkey) => (
            <li key={passkey.id} className="passkey-item">
              <div className="passkey-meta">
                <div className="passkey-title-row">
                  <strong>{passkey.displayName}</strong>
                  <span className="pill">
                    {passkey.deviceType === 'multiDevice' ? 'Synced' : 'Single-Device'}
                  </span>
                  {passkey.backedUp && <span className="pill pill-green">Backed Up</span>}
                </div>
                <div className="passkey-details">
                  <span>ID: {passkey.credentialIdPreview}</span>
                  <span>Counter: {passkey.counter}</span>
                  {passkey.transports?.length > 0 && (
                    <span>Transports: {passkey.transports.join(', ')}</span>
                  )}
                  <span>Added: {new Date(passkey.createdAt).toLocaleString()}</span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handleDelete(passkey)}
                disabled={deletingId === passkey.id}
              >
                {deletingId === passkey.id ? 'Deleting...' : 'Delete'}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="phase-note">
        <strong>Account recovery:</strong> Deleting passkeys never locks you out — your email &amp;
        password remain available as a recovery method. Passkey login arrives in Phases 4 &amp; 5.
      </div>
    </section>
  );
}
