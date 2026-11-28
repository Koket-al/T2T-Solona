import mongoose from "mongoose";

const rewardClaimSchema = new mongoose.Schema(
  {
    claimKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    claimIdHex: {
      type: String,
      required: true,
      unique: true,
    },
    claimReceiptPda: {
      type: String,
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    campaignCode: {
      type: String,
      required: true,
      index: true,
    },
    campaignPda: {
      type: String,
      required: true,
    },
    qrHash: {
      type: String,
      default: null,
    },
    recipientWallet: {
      type: String,
      required: true,
    },
    destinationType: {
      type: String,
      enum: ["phantom", "treasury"],
      required: true,
    },
    amountTokens: {
      type: Number,
      required: true,
      min: 0,
    },
    amountBaseUnits: {
      type: String,
      required: true,
    },
    pointsEquivalent: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["pending", "submitted", "confirmed", "failed"],
      default: "pending",
      index: true,
    },
    txSignature: {
      type: String,
      default: null,
    },
    explorerUrl: {
      type: String,
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent two claims for the same QR hash (only when qrHash is non-null)
rewardClaimSchema.index(
  { qrHash: 1 },
  { unique: true, partialFilterExpression: { qrHash: { $type: "string" } } }
);
rewardClaimSchema.index(
  { txSignature: 1 },
  { unique: true, partialFilterExpression: { txSignature: { $type: "string" } } }
);

export default mongoose.model("RewardClaim", rewardClaimSchema);

