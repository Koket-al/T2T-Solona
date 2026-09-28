import mongoose from "mongoose";

const qrCodeSchema = new mongoose.Schema(
  {
    hash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // ✅ NEW: DISTINGUISH BETWEEN CAP AND BOTTLE BODY
    codeType: { 
        type: String, 
        enum: ["CAP", "BODY"], 
        required: true 
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User", // Points to the Admin/Company
      required: false,
    },

    rewardPoints: {
      type: Number,
      default: 10,
    },

    // Reward in Birr kept for reference (legacy) - points are the active reward
    birrReward: {
      type: Number,
      default: 5,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // FOOD SAFETY & REGULATORY FIELDS (free to view)
    batchNumber: { type: String, required: true },
    mfgDate: { type: String, required: true },
    expDate: { type: String, required: true },
    ingredients: { type: String, required: true },
    isConformityApproved: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("QrCode", qrCodeSchema);