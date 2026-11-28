import mongoose from "mongoose";

const campaignSchema = new mongoose.Schema(
  {
    campaignCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    campaignIdHex: {
      type: String,
      required: true,
      unique: true,
    },
    campaignPda: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    companyName: {
      type: String,
      default: "T2T Technologies",
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    // Points awarded per valid scan (100 points = 1 T2T/CODA token)
    rewardPoints: {
      type: Number,
      default: 100,
      min: 1,
    },
    // Optional token cap (0 = unlimited)
    maxTotalTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    onChainInitialized: {
      type: Boolean,
      default: false,
    },
    initTxSignature: {
      type: String,
      default: null,
    },
    totalClaims: {
      type: Number,
      default: 0,
    },
    totalTokensDistributed: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Campaign", campaignSchema);

