import mongoose from 'mongoose';

/**
 * Sessions Collection
 *
 * Instead of storing raw session tokens in MongoDB or encoding session state
 * in a client-readable JWT, we store a SHA-256 hash of a random opaque token.
 * The raw token lives ONLY inside the browser's HTTP-only cookie.
 *
 * The TTL index automatically deletes expired session documents in MongoDB,
 * while requireAuth() also checks expiresAt immediately on every request.
 */
const sessionSchema = new mongoose.Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

// MongoDB TTL index: document expires automatically when expiresAt is reached
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model('Session', sessionSchema);
