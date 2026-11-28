import Scan from "../models/Scan.js";
import QrCode from "../models/QrCode.js";
import Campaign from "../models/Campaign.js";
import RewardClaim from "../models/RewardClaim.js";
import { User } from "../models/user.model.js";
import {
  POINTS_PER_TOKEN,
  deriveCampaignPda,
  deriveClaimReceiptPda,
  deriveProgramAddresses,
  ensureCampaignOnChain,
  fetchCampaignOnChain,
  getExplorerAddressUrl,
  isValidSolanaAddress,
  pointsToBaseUnits,
  submitOrVerifyRewardClaim,
} from "../utils/solanaService.js";
import { convertPoints } from "./wallet.controller.js";

// 1. CHECK PRODUCT SAFETY (Free for everyone — off-chain)
export const checkProductSafety = async (req, res) => {
  try {
    const { hash } = req.body;
    if (!hash || typeof hash !== "string") {
      return res.status(400).json({ message: "Bottle code is required." });
    }
    const bottleHash = hash.trim().toUpperCase();

    const qr = await QrCode.findOne({ hash: bottleHash });
    if (!qr) {
      return res.status(404).json({
        message: "This bottle code was not found. Check it and try again.",
      });
    }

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

// 2. LIST RECYCLING CAMPAIGNS (Customer view — with live stats & QR availability)
export const listCampaigns = async (req, res) => {
  try {
    const campaigns = await Campaign.find().sort({ createdAt: -1 });

    const enriched = await Promise.all(
      campaigns.map(async (c) => {
        const [totalCodes, availableCodes, onChain] = await Promise.all([
          QrCode.countDocuments({ batchNumber: c.campaignCode }),
          QrCode.countDocuments({ batchNumber: c.campaignCode, isActive: true }),
          fetchCampaignOnChain(c.campaignCode),
        ]);

        return {
          ...c.toObject(),
          totalCodes,
          availableCodes,
          explorerUrl: getExplorerAddressUrl(c.campaignPda),
          onChain,
        };
      })
    );

    res.status(200).json({ success: true, campaigns: enriched });
  } catch (error) {
    console.error("listCampaigns error:", error);
    res.status(500).json({ message: "Could not load recycling campaigns" });
  }
};

// 3. REDEEM BOTTLE QR CODE (Validates QR, prevents duplicates, mints SPL reward if wallet linked)
export const scanQr = async (req, res) => {
  try {
    const { hash, isAiVerified, walletAddress, mode } = req.body;
    if (!hash || typeof hash !== "string") {
      return res.status(400).json({ message: "Please enter or scan a valid QR code." });
    }

    const qrHash = hash.trim().toUpperCase();
    const existingQr = await QrCode.findOne({ hash: qrHash });
    if (!existingQr) {
      return res.status(400).json({ message: "Invalid bottle code." });
    }
    if (!existingQr.isActive) {
      return res.status(400).json({ message: "This QR code has already been redeemed." });
    }

    if (existingQr.expiresAt && existingQr.expiresAt < new Date()) {
      return res.status(400).json({ message: "This QR code has expired." });
    }

    // If the code is a BODY code but the request is NOT from an AI Smart Bin
    if (existingQr.codeType === "BODY" && !isAiVerified) {
      return res.status(403).json({
        message: "This is a bottle body code. Please visit an AI Smart Bin to recycle and earn.",
      });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    // If a walletAddress was supplied in the scan request, ensure it matches the user's linked wallet
    if (walletAddress) {
      if (!isValidSolanaAddress(walletAddress)) {
        return res.status(400).json({ message: "Invalid Solana wallet address." });
      }
      if (!user.walletAddress) {
        return res.status(400).json({
          message: "Please verify and link your Phantom wallet in My Wallet before claiming on-chain.",
        });
      }
      if (user.walletAddress !== walletAddress.trim()) {
        return res.status(403).json({
          message: "Connected wallet does not match the Phantom wallet linked to your T2T account.",
        });
      }
    }

    // Verify campaign eligibility BEFORE marking QR inactive
    const campaignCode = existingQr.batchNumber.toUpperCase();
    let campaignDoc = await Campaign.findOne({ campaignCode });
    if (campaignDoc && !campaignDoc.isActive) {
      return res.status(403).json({
        message: `Campaign "${campaignDoc.name}" is currently disabled.`,
      });
    }

    const onChainCampaignCheck = await fetchCampaignOnChain(campaignCode);
    if (onChainCampaignCheck && !onChainCampaignCheck.isActive) {
      if (campaignDoc) {
        campaignDoc.isActive = false;
        await campaignDoc.save();
      }
      return res.status(403).json({
        message: `Campaign "${campaignCode}" is currently inactive on-chain.`,
      });
    }

    // Atomically lock the QR code so concurrent scans can never double-redeem
    const claimedQr = await QrCode.findOneAndUpdate(
      { _id: existingQr._id, isActive: true },
      { $set: { isActive: false } },
      { new: true }
    );
    if (!claimedQr) {
      return res.status(400).json({ message: "This QR code has already been redeemed." });
    }

    // Duplicate check per user (Unique Index on { user, qrHash })
    let scanDoc;
    try {
      scanDoc = await Scan.create({
        user: req.userId,
        qrHash,
        rewardPoints: claimedQr.rewardPoints,
        status: "valid",
        campaignCode,
      });
    } catch (e) {
      if (e.code === 11000) {
        return res.status(400).json({ message: "You already claimed the reward for this bottle." });
      }
      // Unexpected DB failure -> restore QR active flag
      await QrCode.updateOne({ _id: claimedQr._id }, { $set: { isActive: true } });
      throw e;
    }

    const shouldClaimOnChain = Boolean(user.walletAddress) && mode !== "points";

    if (!shouldClaimOnChain) {
      // Preserve custodial points flow when user has no Phantom wallet linked
      user.points += claimedQr.rewardPoints;
      await user.save();

      return res.status(200).json({
        success: true,
        mode: "points",
        pointsAdded: claimedQr.rewardPoints,
        newPoints: user.points,
        campaignCode,
        message:
          claimedQr.codeType === "CAP"
            ? "Points added to your wallet!"
            : "Recycling points added!",
      });
    }

    // Direct Solana SPL Token claim flow (Part 2 & Part 5)
    let ensuredCampaign;
    try {
      ensuredCampaign = await ensureCampaignOnChain({
        campaignCode,
        name: campaignDoc?.name || campaignCode,
        defaultRewardPoints: claimedQr.rewardPoints,
        maxTotalTokens: campaignDoc?.maxTotalTokens || 0,
      });

      if (!campaignDoc) {
        campaignDoc = await Campaign.create({
          campaignCode,
          campaignIdHex: ensuredCampaign.campaignIdHex,
          campaignPda: ensuredCampaign.campaignPda.toBase58(),
          name: campaignCode,
          rewardPoints: claimedQr.rewardPoints,
          isActive: true,
          onChainInitialized: true,
          initTxSignature: ensuredCampaign.txSignature,
        });
      } else if (!campaignDoc.onChainInitialized) {
        campaignDoc.onChainInitialized = true;
        campaignDoc.initTxSignature = campaignDoc.initTxSignature || ensuredCampaign.txSignature;
        await campaignDoc.save();
      }
    } catch (campaignErr) {
      // Campaign could not be initialized on-chain — restore QR & Scan so user isn't penalized
      await Scan.deleteOne({ _id: scanDoc._id });
      await QrCode.updateOne({ _id: claimedQr._id }, { $set: { isActive: true } });
      return res.status(502).json({
        message: `Could not prepare Solana campaign "${campaignCode}": ${campaignErr.message}`,
      });
    }

    const claimKey = `qr:${qrHash}`;
    const amountBaseUnits = pointsToBaseUnits(claimedQr.rewardPoints);
    const rewardTokens = claimedQr.rewardPoints / POINTS_PER_TOKEN;
    const receiptInfo = deriveClaimReceiptPda(ensuredCampaign.campaignPda, claimKey);

    let claimDoc;
    try {
      claimDoc = await RewardClaim.create({
        claimKey,
        claimIdHex: receiptInfo.claimIdHex,
        claimReceiptPda: receiptInfo.claimReceiptPda.toBase58(),
        user: req.userId,
        campaignCode,
        campaignPda: ensuredCampaign.campaignPda.toBase58(),
        qrHash,
        recipientWallet: user.walletAddress,
        destinationType: "phantom",
        amountTokens: rewardTokens,
        amountBaseUnits: amountBaseUnits.toString(),
        pointsEquivalent: claimedQr.rewardPoints,
        status: "pending",
      });
    } catch (dupErr) {
      if (dupErr.code === 11000) {
        return res.status(400).json({ message: "Reward for this QR code has already been claimed." });
      }
      throw dupErr;
    }

    try {
      const txResult = await submitOrVerifyRewardClaim(claimDoc);

      scanDoc.rewardTokens = rewardTokens;
      scanDoc.claimStatus = "confirmed";
      scanDoc.txSignature = txResult.txSignature;
      scanDoc.recipientWallet = user.walletAddress;
      await scanDoc.save();

      await Campaign.updateOne(
        { _id: campaignDoc._id },
        { $inc: { totalClaims: 1, totalTokensDistributed: rewardTokens } }
      );

      return res.status(200).json({
        success: true,
        mode: "solana",
        pointsAdded: 0,
        rewardPointsEquivalent: claimedQr.rewardPoints,
        tokensMinted: rewardTokens,
        campaignCode,
        campaignPda: ensuredCampaign.campaignPda.toBase58(),
        claimId: claimDoc._id,
        claimReceiptPda: txResult.claimReceiptPda,
        claimStatus: txResult.status,
        txSignature: txResult.txSignature,
        explorerUrl: txResult.explorerUrl,
        recipientWallet: user.walletAddress,
        message: `Verified! ${rewardTokens} T2T (CODA) minted to your Phantom wallet.`,
      });
    } catch (chainError) {
      scanDoc.claimStatus = claimDoc.status;
      scanDoc.recipientWallet = user.walletAddress;
      await scanDoc.save();

      return res.status(502).json({
        success: false,
        message: `QR verified, but Solana reward mint failed: ${chainError.message}. Retry safely without re-scanning.`,
        claimId: claimDoc._id,
        claimStatus: claimDoc.status,
        retryable: true,
      });
    }
  } catch (error) {
    console.error("Scan error:", error);
    return res.status(500).json({ message: "Server error during redemption" });
  }
};

// 4. RETRY FAILED OR SUBMITTED REWARD CLAIM (Idempotent, never double-mints)
export const retryRewardClaim = async (req, res) => {
  try {
    const { claimId } = req.params;
    const claimDoc = await RewardClaim.findOne({ _id: claimId, user: req.userId });
    if (!claimDoc) {
      return res.status(404).json({ message: "Reward claim not found." });
    }

    const wasAlreadyConfirmed = claimDoc.status === "confirmed";
    const txResult = await submitOrVerifyRewardClaim(claimDoc);

    if (!wasAlreadyConfirmed && txResult.status === "confirmed") {
      if (claimDoc.qrHash) {
        await Scan.updateOne(
          { user: req.userId, qrHash: claimDoc.qrHash },
          {
            $set: {
              rewardTokens: claimDoc.amountTokens,
              claimStatus: "confirmed",
              txSignature: txResult.txSignature,
              recipientWallet: claimDoc.recipientWallet,
            },
          }
        );
      }
      await Campaign.updateOne(
        { campaignCode: claimDoc.campaignCode },
        { $inc: { totalClaims: 1, totalTokensDistributed: claimDoc.amountTokens } }
      );
    }

    res.status(200).json({
      success: true,
      claimId: claimDoc._id,
      claimStatus: txResult.status,
      txSignature: txResult.txSignature,
      explorerUrl: txResult.explorerUrl,
      claimReceiptPda: txResult.claimReceiptPda,
      tokensMinted: claimDoc.amountTokens,
      alreadyProcessed: txResult.alreadyProcessed,
      message: `Reward claim confirmed on Solana (${claimDoc.amountTokens} T2T).`,
    });
  } catch (error) {
    console.error("retryRewardClaim error:", error);
    res.status(502).json({
      success: false,
      message: error.message || "Retry failed",
    });
  }
};

// 5. CONVERT POINTS TO T2T TOKENS (delegates to shared wallet controller)
export const convertPointsToTokens = convertPoints;

// 6. GET WALLET SUMMARY (kept for compatibility)
export const getWalletSummary = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    const totalScans = await Scan.countDocuments({ user: req.userId, status: "valid" });
    const { mintPda } = deriveProgramAddresses();
    const { campaignPda } = deriveCampaignPda("T2T-DEVNET-CAMPAIGN-2026");

    res.status(200).json({
      success: true,
      points: user.points,
      tokenBalance: user.tokenBalance,
      totalRecycled: totalScans,
      pointsPerToken: POINTS_PER_TOKEN,
      walletAddress: user.walletAddress || null,
      mintAddress: mintPda.toBase58(),
      defaultCampaignPda: campaignPda.toBase58(),
    });
  } catch (error) {
    res.status(500).json({ message: "Could not load wallet" });
  }
};
