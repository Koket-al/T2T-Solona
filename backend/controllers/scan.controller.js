import Scan from "../models/Scan.js";
import QrCode from "../models/QrCode.js";
import { User } from "../models/user.model.js";
import { mintTokensForConversion, POINTS_PER_TOKEN } from "./token.constants.js";

// 1. CHECK PRODUCT SAFETY (Free for everyone)
export const checkProductSafety = async (req, res) => {
  try {
    const { hash } = req.body;
    const bottleHash = hash.toUpperCase();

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
        type: qr.codeType
      }
    });
  } catch (error) { 
    res.status(500).json({ message: "Safety data connection error" }); 
  }
};

// 2. REDEEM BOTTLE (Earn points)
export const scanQr = async (req, res) => {
  try {
    const { hash, isAiVerified } = req.body; // isAiVerified is sent only by the Smart Bin
    const qr = await QrCode.findOne({ hash: hash.toUpperCase() });

    if (!qr || !qr.isActive) return res.status(400).json({ message: "Invalid or used code" });

    // If the code is a BODY code but the request is NOT from an AI Bin
    if (qr.codeType === "BODY" && !isAiVerified) {
        return res.status(403).json({ 
            message: "This is a bottle body code. Please visit an AI Smart Bin to recycle and earn." 
        });
    }

    const user = await User.findById(req.userId);
    
    // Safety check for duplicate scan by THIS user (Unique Index check)
    try {
        await Scan.create({ 
            user: req.userId, 
            qrHash: hash.toUpperCase(), 
            rewardPoints: qr.rewardPoints, 
            status: "valid" 
        });
    } catch (e) {
        if (e.code === 11000) return res.status(400).json({ message: "You already claimed the reward for this bottle." });
        throw e;
    }

    // Update User and Deactivate Code
    user.points += qr.rewardPoints;
    qr.isActive = false; 
    
    await user.save();
    await qr.save();

    res.status(200).json({ 
        success: true, 
        pointsAdded: qr.rewardPoints, 
        message: qr.codeType === "CAP" ? "Points added to your wallet!" : "Recycling points added!" 
    });
  } catch (error) {
    console.error("Scan error:", error);
    return res.status(500).json({ message: "Server error during redemption" });
  }
};

// 3. CONVERT POINTS TO T2T TOKENS (100 points = 1 T2T)
export const convertPointsToTokens = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (user.points < POINTS_PER_TOKEN) {
      return res.status(400).json({ message: `You need at least ${POINTS_PER_TOKEN} points to convert.` });
    }

    const tokensEarned = Math.floor(user.points / POINTS_PER_TOKEN);
    const pointsSpent = tokensEarned * POINTS_PER_TOKEN;

    user.points -= pointsSpent;
    user.tokenBalance += tokensEarned;
    await user.save();

    // Mint the real tokens on Solana (never blocks the user if it fails)
    const txHash = await mintTokensForConversion(tokensEarned, `User ${user.recyclerId} converted ${pointsSpent} points`, user.walletAddress);

    res.status(200).json({ 
        success: true, 
        newPoints: user.points, 
        newTokenBalance: user.tokenBalance, 
        tokensEarned,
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
    const user = await User.findById(req.userId);
    const totalScans = await Scan.countDocuments({ user: req.userId, status: "valid" });

    res.status(200).json({
      success: true,
      points: user.points,
      tokenBalance: user.tokenBalance,
      totalRecycled: totalScans,
      pointsPerToken: POINTS_PER_TOKEN
    });
  } catch (error) {
    res.status(500).json({ message: "Could not load wallet" });
  }
};
