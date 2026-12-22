import mongoose from 'mongoose';

/**
 * Challenges Collection (Temporary, Single-Use, TTL)
 *
 * Every WebAuthn ceremony (registration or authentication) gets a fresh random
 * challenge stored here with a short expiration time.
 *
 * During /verify we consume the challenge atomically with findOneAndDelete(),
 * guaranteeing single-use enforcement and preventing replay attacks.
 */
const challengeSchema = new mongoose.Schema(
  {
    challenge: {
      type: String,
      required: true,
      unique: true,
    },
    type: {
      type: String,
      enum: ['registration', 'authentication'],
      required: true,
    },
    // Bound to the user for registration & email-first login; null for usernameless login
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// MongoDB TTL index: automatically cleans up expired challenges
challengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Challenge = mongoose.model('Challenge', challengeSchema);
