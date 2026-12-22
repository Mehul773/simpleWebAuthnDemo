import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { isoUint8Array } from '@simplewebauthn/server/helpers';
import { Passkey } from '../models/Passkey.js';
import { Challenge } from '../models/Challenge.js';
import { env } from '../config/env.js';
import { logger, preview } from '../utils/logger.js';

function serializePasskey(passkey) {
  return {
    id: String(passkey._id),
    displayName: passkey.displayName,
    credentialIdPreview: preview(passkey.credentialId, 8, 6),
    deviceType: passkey.deviceType,
    backedUp: passkey.backedUp,
    counter: passkey.counter,
    transports: passkey.transports || [],
    createdAt: passkey.createdAt,
  };
}

/**
 * POST /api/passkeys/register/options (requires active session)
 *
 * Step 1-3 of Flow A:
 * 1. Load this user's existing passkeys so excludeCredentials prevents duplicates.
 * 2. Use @simplewebauthn/server to generate a fresh CSPRNG challenge + WebAuthn options.
 * 3. Save the challenge temporarily in MongoDB with expiration & type: 'registration'.
 */
export async function getRegistrationOptions(req, res) {
  const existingPasskeys = await Passkey.find({ userId: req.user._id })
    .select('credentialId transports')
    .lean();

  const options = await generateRegistrationOptions({
    rpName: env.RP_NAME,
    rpID: env.RP_ID,
    userName: req.user.email,
    userDisplayName: req.user.name,
    // Opaque user handle (not email/PII) encoded as Uint8Array as required by v14
    userID: isoUint8Array.fromUTF8String(String(req.user._id)),
    attestationType: 'none',
    // Prevent re-registering an authenticator already attached to this account
    excludeCredentials: existingPasskeys.map((passkey) => ({
      id: passkey.credentialId,
      transports: passkey.transports,
    })),
    authenticatorSelection: {
      // 'required' creates a discoverable credential so Phase 5 usernameless login works
      residentKey: 'required',
      userVerification: 'preferred',
    },
  });

  const expiresAt = new Date(Date.now() + env.CHALLENGE_TTL_MS);
  const challengeDoc = await Challenge.create({
    challenge: options.challenge,
    type: 'registration',
    userId: req.user._id,
    expiresAt,
  });

  logger.info('WebAuthn][Register', 'Generated registration options & stored challenge', {
    userId: String(req.user._id),
    rpId: env.RP_ID,
    excludeCount: existingPasskeys.length,
    challengePreview: preview(options.challenge),
    challengeExpiresAt: expiresAt.toISOString(),
  });

  return res.json({
    challengeId: String(challengeDoc._id),
    optionsJSON: options,
  });
}

/**
 * POST /api/passkeys/register/verify (requires active session)
 *
 * Step 8-10 of Flow A:
 * 1. Atomically pop the challenge from MongoDB (single-use + owner + type check).
 * 2. Check expiration explicitly (MongoDB's background TTL sweep runs every ~60s).
 * 3. Verify attestation, challenge, origin, and RP ID via verifyRegistrationResponse().
 * 4. Store credential ID, raw public key bytes, counter, and metadata in Passkeys.
 */
export async function verifyRegistration(req, res) {
  const { challengeId, displayName, response } = req.body;

  // Atomic single-use deletion prevents replay attacks even under concurrent requests
  const challengeDoc = await Challenge.findOneAndDelete({
    _id: challengeId,
    userId: req.user._id,
    type: 'registration',
  });

  if (!challengeDoc) {
    logger.warn('Challenge', 'Registration challenge missing or already used', {
      userId: String(req.user._id),
      challengeId,
    });
    return res.status(400).json({
      error: 'Registration challenge is invalid or has already been used. Please try again.',
    });
  }

  if (challengeDoc.expiresAt.getTime() <= Date.now()) {
    logger.warn('Challenge', 'Registration challenge expired', {
      userId: String(req.user._id),
      challengePreview: preview(challengeDoc.challenge),
    });
    return res.status(400).json({
      error: 'Registration challenge has expired. Please try again.',
    });
  }

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challengeDoc.challenge,
      expectedOrigin: env.ORIGIN,
      expectedRPID: env.RP_ID,
      // Matches userVerification: 'preferred' sent in getRegistrationOptions()
      requireUserVerification: false,
    });
  } catch (error) {
    logger.warn('WebAuthn][Register', 'Registration verification failed', {
      userId: String(req.user._id),
      reason: error.message,
    });
    return res.status(400).json({
      error: `Passkey verification failed: ${error.message}`,
    });
  }

  if (!verification.verified || !verification.registrationInfo) {
    logger.warn('WebAuthn][Register', 'Registration response was not verified', {
      userId: String(req.user._id),
    });
    return res.status(400).json({ error: 'Passkey registration could not be verified.' });
  }

  const {
    credential,
    credentialDeviceType,
    credentialBackedUp,
  } = verification.registrationInfo;

  const existingCredential = await Passkey.findOne({ credentialId: credential.id }).lean();
  if (existingCredential) {
    logger.warn('WebAuthn][Register', 'Rejected duplicate credential ID', {
      userId: String(req.user._id),
      credentialIdPreview: preview(credential.id, 8, 6),
    });
    return res.status(409).json({ error: 'This passkey is already registered.' });
  }

  const savedPasskey = await Passkey.create({
    userId: req.user._id,
    credentialId: credential.id,
    // Convert Uint8Array -> Buffer for MongoDB binary storage
    publicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports || response.response?.transports || [],
    deviceType: credentialDeviceType,
    backedUp: credentialBackedUp,
    displayName,
  });

  logger.info('WebAuthn][Register', 'Verified and saved new passkey', {
    userId: String(req.user._id),
    passkeyId: String(savedPasskey._id),
    credentialIdPreview: preview(savedPasskey.credentialId, 8, 6),
    deviceType: savedPasskey.deviceType,
    backedUp: savedPasskey.backedUp,
    counter: savedPasskey.counter,
    transports: savedPasskey.transports,
  });

  return res.status(201).json({
    passkey: serializePasskey(savedPasskey),
  });
}

/**
 * GET /api/passkeys (requires active session)
 * Lists metadata for all passkeys belonging to the signed-in user.
 */
export async function listPasskeys(req, res) {
  const passkeys = await Passkey.find({ userId: req.user._id }).sort({ createdAt: -1 });
  return res.json({
    passkeys: passkeys.map(serializePasskey),
  });
}

/**
 * DELETE /api/passkeys/:id (requires active session)
 * Deletes a passkey owned by the signed-in user.
 */
export async function deletePasskey(req, res) {
  const { id } = req.params;

  const deleted = await Passkey.findOneAndDelete({
    _id: id,
    userId: req.user._id,
  });

  if (!deleted) {
    return res.status(404).json({ error: 'Passkey not found.' });
  }

  logger.info('WebAuthn][Register', 'Deleted passkey', {
    userId: String(req.user._id),
    passkeyId: String(deleted._id),
    credentialIdPreview: preview(deleted.credentialId, 8, 6),
  });

  return res.json({ message: 'Passkey deleted.' });
}
