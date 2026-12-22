import mongoose from 'mongoose';

/**
 * Users Collection
 *
 * Stores core account info for email/password auth and links to Passkeys
 * via User._id (Passkey.userId). Never returns passwordHash in queries
 * unless explicitly selected.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name must be at most 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // Excluded by default so accidental leaks are impossible
    },
  },
  {
    timestamps: true,
  }
);

export const User = mongoose.model('User', userSchema);
