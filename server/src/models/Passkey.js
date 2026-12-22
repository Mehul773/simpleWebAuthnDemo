import mongoose from 'mongoose';

/**
 * Passkeys Collection (1-to-many with Users)
 *
 * Stores ONLY public credential material and metadata returned by
 * @simplewebauthn/server's verifyRegistrationResponse().
 * Never stores private keys or biometric data — those stay on the authenticator.
 */
const passkeySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Unique Base64URL identifier for this credential (lookup key during login)
    credentialId: {
      type: String,
      required: true,
      unique: true,
    },
    // Raw COSE public key bytes (converted back to Uint8Array during verification)
    publicKey: {
      type: Buffer,
      required: true,
      select: false, // Never leak raw public key bytes in list responses
    },
    // Signature counter (helps detect cloned single-device authenticators)
    counter: {
      type: Number,
      required: true,
      default: 0,
    },
    // Transport hints like ['internal'], ['usb'], ['hybrid']
    transports: {
      type: [String],
      default: [],
    },
    deviceType: {
      type: String,
      enum: ['singleDevice', 'multiDevice'],
      required: true,
    },
    // True when synced/backed up via iCloud Keychain, Google Password Manager, etc.
    backedUp: {
      type: Boolean,
      default: false,
    },
    // User-friendly label (e.g., "Work Laptop Windows Hello")
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
  },
  {
    timestamps: true,
  }
);

export const Passkey = mongoose.model('Passkey', passkeySchema);
