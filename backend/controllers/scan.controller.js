import Scan from "../models/Scan.js";
import QrCode from "../models/QrCode.js";
import { User } from "../models/user.model.js";
import { mintTokensForConversion } from "./token.constants.js";
import { getPointsPerToken } from "../utils/conversionRate.js";

// 0. PUBLIC/AUTH CONVERSION RATE (reflects admin-configured rate)
export const getConversionRate = async (_req, res) => {
  try {
    const pointsPerToken = await getPointsPerToken();
    res.status(200).json({ success: true, pointsPerToken });
  } catch (error) {
    console.error("getConversionRate error:", error);
    res.status(500).json({ message: "Could not load conversion rate" });
  }
};

// 1. CHECK PRODUCT SAFETY (Free for everyone)
export const checkProductSafety = async (req, res) => {
  try {
    const { hash } = req.body;
    if (typeof hash !== "string" || !hash.trim()) {
      return res.status(400).json({ message: "Please provide a valid bottle code." });
    }
    const bottleHash = hash.trim().toUpperCase();

    const qr = await QrCode.findOne({ hash: bottleHash });
    if (!qr) return res.status(404).json({ message: "This bottle code was not found. Check it and try again." });

    // DATA FREE FOR ALL: Return the dynamic data entered by Admin
    res.status(200).json({
      success: true,
      safetyReport: {
        batch: qr.batchNumber,
        mfg: qr.mfgDate,
        exp: qr.expDate,
        ingredients: qr.ingredients,
        approved: qr.isConformityApproved,
        origin: "T2T Technologies Node - Ethiopia",
        certification: "Conformity Assessment Enterprise Certified",
        isRedeemed: !qr.isActive,
        type: qr.codeType,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Safety data connection error" });
  }
};

// 2. REDEEM BOTTLE (Earn points - Smart Bin behavior intentionally preserved)
export const scanQr = async (req, res) => {
  try {
    const { hash, isAiVerified } = req.body; // isAiVerified is sent by the Smart Bin
    if (typeof hash !== "string" || !hash.trim()) {
      return res.status(400).json({ message: "Invalid or used code" });
    }
    const bottleHash = hash.trim().toUpperCase();

    const qr = await QrCode.findOne({ hash: bottleHash });
    if (!qr || !qr.isActive) return res.status(400).json({ message: "Invalid or used code" });

    // If the code is a BODY code but the request is NOT from an AI Bin
    if (qr.codeType === "BODY" && !isAiVerified) {
      return res.status(403).json({
        message: "This is a bottle body code. Please visit an AI Smart Bin to recycle and earn.",
      });
    }

    // Safety check for duplicate scan by THIS user (Unique Index check)
    let createdScan = null;
    try {
      createdScan = await Scan.create({
        user: req.userId,
        qrHash: bottleHash,
        rewardPoints: qr.rewardPoints,
        status: "valid",
      });
    } catch (e) {
      if (e.code === 11000) return res.status(400).json({ message: "You already claimed the reward for this bottle." });
      throw e;
    }

    // Atomically deactivate the bottle code so concurrent requests cannot double-claim
    const claimedQr = await QrCode.findOneAndUpdate(
      { _id: qr._id, isActive: true },
      { $set: { isActive: false } },
      { new: true }
    );
    if (!claimedQr) {
      if (createdScan) await Scan.deleteOne({ _id: createdScan._id }).catch(() => {});
      return res.status(400).json({ message: "Invalid or used code" });
    }

    await User.updateOne({ _id: req.userId }, { $inc: { points: claimedQr.rewardPoints } });

    res.status(200).json({
      success: true,
      pointsAdded: claimedQr.rewardPoints,
      message: claimedQr.codeType === "CAP" ? "Points added to your wallet!" : "Recycling points added!",
    });
  } catch (error) {
    console.error("Scan error:", error);
    return res.status(500).json({ message: "Server error during redemption" });
  }
};

// 3. CONVERT POINTS TO T2T TOKENS (Admin-configured points = 1 T2T)
export const convertPointsToTokens = async (req, res) => {
  try {
    const pointsPerToken = await getPointsPerToken();
    const user = await User.findById(req.userId);
    if (!user || user.points < pointsPerToken) {
      return res.status(400).json({ message: `You need at least ${pointsPerToken} points to convert.` });
    }

    const tokensEarned = Math.floor(user.points / pointsPerToken);
    const pointsSpent = tokensEarned * pointsPerToken;

    const updatedUser = await User.findOneAndUpdate(
      { _id: req.userId, points: { $gte: pointsSpent } },
      { $inc: { points: -pointsSpent, tokenBalance: tokensEarned } },
      { new: true }
    );
    if (!updatedUser) {
      return res.status(409).json({ message: "Points balance changed. Please try again." });
    }

    // Mint the real tokens on Solana (never blocks the user if it fails)
    const txHash = await mintTokensForConversion(
      tokensEarned,
      `User ${updatedUser.recyclerId} converted ${pointsSpent} points`,
      updatedUser.walletAddress
    );

    res.status(200).json({
      success: true,
      newPoints: updatedUser.points,
      newTokenBalance: updatedUser.tokenBalance,
      tokensEarned,
      pointsPerToken,
      txHash,
      message: `Done! You got ${tokensEarned} T2T token${tokensEarned === 1 ? "" : "s"}.`,
    });
  } catch (e) {
    console.error("Convert error:", e);
    res.status(500).json({ message: "Conversion failed" });
  }
};

// 4. GET WALLET SUMMARY (kept for compatibility - the main one is wallet.controller)
export const getWalletSummary = async (req, res) => {
  try {
    const [user, totalScans, pointsPerToken] = await Promise.all([
      User.findById(req.userId),
      Scan.countDocuments({ user: req.userId, status: "valid" }),
      getPointsPerToken(),
    ]);

    res.status(200).json({
      success: true,
      points: user.points,
      tokenBalance: user.tokenBalance,
      totalRecycled: totalScans,
      pointsPerToken,
    });
  } catch (error) {
    res.status(500).json({ message: "Could not load wallet" });
  }
};
