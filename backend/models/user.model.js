import crypto from "crypto";
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    // --- 1. AUTHENTICATION & IDENTITY ---
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    name: { type: String, required: true },
    lastLogin: { type: Date, default: Date.now },

    // Email Verification logic
    verificationToken: { type: String },
    verificationTokenExpiresAt: { type: Date },
    isVerified: { type: Boolean, default: false },

    // Role Control (User vs Admin)
    role: { type: String, enum: ["user", "admin"], default: "user" },

    // T2T-ID: Digital ID for Smart Bin Handshakes (e.g., T2T-5590)
    recyclerId: {
      type: String,
      unique: true,
      default: () => "T2T-" + crypto.randomInt(1000, 10000),
    },

    // Password Recovery
    resetPasswordToken: { type: String },
    resetPasswordExpiresAt: { type: Date },

    // --- 2. SOLANA WALLET LINKING (Phantom / Wallet Standard) ---
    walletAddress: {
      type: String,
      default: null,
      trim: true,
    },
    walletVerifiedAt: {
      type: Date,
      default: null,
    },
    walletAuthNonce: {
      type: String,
      default: null,
    },
    walletAuthNonceExpiresAt: {
      type: Date,
      default: null,
    },

    // --- 3. T2T ECONOMY (Points -> T2T SPL tokens) ---
    // Points are earned by scanning caps (sip & earn) and recycling bottles
    points: { type: Number, default: 0 },
    // T2T token balance. 100 points = 1 T2T. Every conversion also mints
    // real T2T SPL tokens on Solana (see utils/solanaService.js). Tokens are
    // spent on marketplace items and lottery tickets.
    tokenBalance: { type: Number, default: 0 },

    // --- 4. ACCESS TRACKING (paid with T2T tokens) ---
    hasMarketplaceAccess: { type: Boolean, default: false },
    marketplaceAccessExpiresAt: { type: Date },
    hasLotteryAccess: { type: Boolean, default: false },
    lotteryAccessExpiresAt: { type: Date },

    // --- 5. INDUSTRIAL IOT (SMART BIN) ---
    isSmartBinLocked: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.index(
  { walletAddress: 1 },
  { unique: true, partialFilterExpression: { walletAddress: { $type: "string" } } }
);

export const User = mongoose.model("User", userSchema);
