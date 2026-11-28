import mongoose from "mongoose";

const appConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
    },
    pointsPerToken: {
      type: Number,
      required: true,
      default: 100,
      min: [1, "Conversion rate must be at least 1 point per T2T token"],
      max: [1000000, "Conversion rate cannot exceed 1,000,000 points per T2T token"],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    lastOnChainSyncTx: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model("AppConfig", appConfigSchema);

