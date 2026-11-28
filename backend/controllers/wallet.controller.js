import crypto from "crypto";
import { User } from "../models/user.model.js";
import Scan from "../models/Scan.js";
import LotteryTicket from "../models/LotteryTicket.js";
import Campaign from "../models/Campaign.js";
import RewardClaim from "../models/RewardClaim.js";
import {
  POINTS_PER_TOKEN,
  BASE_UNITS_PER_TOKEN,
  buildWalletLinkMessage,
  deriveProgramAddresses,
  deriveClaimReceiptPda,
  ensureCampaignOnChain,
  getDefaultCampaignCode,
  getExplorerAddressUrl,
  getProgramOverview,
  getWalletOnChainBalances,
  isValidSolanaAddress,
  submitOrVerifyRewardClaim,
  verifyTransactionStatus,
  verifyWalletSignature,
} from "../utils/solanaService.js";

// GET /api/wallet/summary - points, token balance, linked Solana wallet & Devnet status
export const getWalletSummary = async (req, res) => {
  try {
    const [user, totalScans, tickets, recentClaims, programOverview] = await Promise.all([
      User.findById(req.userId),
      Scan.countDocuments({ user: req.userId, status: "valid" }),
      LotteryTicket.countDocuments({ user: req.userId }),
      RewardClaim.find({ user: req.userId }).sort({ createdAt: -1 }).limit(15),
      getProgramOverview(),
    ]);

    let onChainBalance = null;
    if (user.walletAddress) {
      onChainBalance = await getWalletOnChainBalances(user.walletAddress).catch(() => null);
    }

    res.status(200).json({
      success: true,
      points: user.points,
      tokenBalance: user.tokenBalance,
      totalRecycled: totalScans,
      lotteryTickets: tickets,
      pointsPerToken: POINTS_PER_TOKEN,
      recyclerId: user.recyclerId,
      walletAddress: user.walletAddress || null,
      walletVerifiedAt: user.walletVerifiedAt || null,
      onChainBalance,
      solana: programOverview,
      recentClaims,
    });
  } catch (error) {
    console.error("getWalletSummary error:", error);
    res.status(500).json({ message: "Could not load wallet" });
  }
};

// POST /api/wallet/challenge - issue an auth challenge message for Phantom signMessage
export const requestWalletChallenge = async (req, res) => {
  try {
    const { walletAddress } = req.body;
    if (!isValidSolanaAddress(walletAddress)) {
      return res.status(400).json({ message: "Invalid Solana wallet address." });
    }

    const nonce = crypto.randomBytes(16).toString("hex");
    const user = await User.findById(req.userId);
    user.walletAuthNonce = nonce;
    user.walletAuthNonceExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    const message = buildWalletLinkMessage({
      userId: req.userId.toString(),
      walletAddress: walletAddress.trim(),
      nonce,
    });

    res.status(200).json({
      success: true,
      nonce,
      message,
      walletAddress: walletAddress.trim(),
    });
  } catch (error) {
    console.error("requestWalletChallenge error:", error);
    res.status(500).json({ message: "Could not create wallet verification challenge" });
  }
};

// POST /api/wallet/link - verify Phantom signature and link wallet to T2T user
export const linkWallet = async (req, res) => {
  try {
    const { walletAddress, signature } = req.body;
    if (!isValidSolanaAddress(walletAddress)) {
      return res.status(400).json({ message: "Invalid Solana wallet address." });
    }

    const cleanAddress = walletAddress.trim();
    const user = await User.findById(req.userId);

    // Require signed authentication challenge if signature is provided,
    // or verify against stored nonce
    if (!signature) {
      return res.status(400).json({ message: "Wallet signature is required to verify ownership." });
    }

    if (!user.walletAuthNonce || !user.walletAuthNonceExpiresAt || user.walletAuthNonceExpiresAt < new Date()) {
      return res.status(400).json({ message: "Verification challenge expired. Please try connecting again." });
    }

    const isValidSig = verifyWalletSignature({
      userId: req.userId.toString(),
      walletAddress: cleanAddress,
      nonce: user.walletAuthNonce,
      signatureBase58: signature,
    });

    if (!isValidSig) {
      return res.status(401).json({ message: "Invalid Phantom wallet signature." });
    }

    // Check if wallet is already linked to a different user
    const existingOwner = await User.findOne({ walletAddress: cleanAddress, _id: { $ne: req.userId } });
    if (existingOwner) {
      return res.status(409).json({
        message: "This Solana wallet is already linked to another T2T account.",
      });
    }

    user.walletAddress = cleanAddress;
    user.walletVerifiedAt = new Date();
    user.walletAuthNonce = null;
    user.walletAuthNonceExpiresAt = null;
    await user.save();

    const onChainBalance = await getWalletOnChainBalances(cleanAddress).catch(() => null);

    res.status(200).json({
      success: true,
      message: "Phantom wallet verified and linked to your T2T account.",
      walletAddress: user.walletAddress,
      walletVerifiedAt: user.walletVerifiedAt,
      explorerUrl: getExplorerAddressUrl(user.walletAddress),
      onChainBalance,
    });
  } catch (error) {
    console.error("linkWallet error:", error);
    res.status(500).json({ message: "Could not link Phantom wallet" });
  }
};

// DELETE /api/wallet/link - unlink Phantom wallet from T2T account
export const unlinkWallet = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    user.walletAddress = null;
    user.walletVerifiedAt = null;
    user.walletAuthNonce = null;
    user.walletAuthNonceExpiresAt = null;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Solana wallet unlinked from your account.",
    });
  } catch (error) {
    console.error("unlinkWallet error:", error);
    res.status(500).json({ message: "Could not unlink wallet" });
  }
};

// POST /api/wallet/convert - turn points into T2T/CODA SPL tokens (100 points = 1 T2T)
export const convertPoints = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (user.points < POINTS_PER_TOKEN) {
      return res.status(400).json({ message: `You need at least ${POINTS_PER_TOKEN} points to convert.` });
    }

    const tokensEarned = Math.floor(user.points / POINTS_PER_TOKEN);
    const pointsSpent = tokensEarned * POINTS_PER_TOKEN;
    const amountBaseUnits = BigInt(tokensEarned) * BASE_UNITS_PER_TOKEN;

    const campaignCode = getDefaultCampaignCode();
    const ensured = await ensureCampaignOnChain({
      campaignCode,
      name: "T2T Points Conversion Pool",
      defaultRewardPoints: POINTS_PER_TOKEN,
      maxTotalTokens: 0,
    });

    let campaignDoc = await Campaign.findOne({ campaignCode });
    if (!campaignDoc) {
      campaignDoc = await Campaign.create({
        campaignCode,
        campaignIdHex: ensured.campaignIdHex,
        campaignPda: ensured.campaignPda.toBase58(),
        name: "T2T Points Conversion Pool",
        description: "Converts accumulated recycling points (100 pts = 1 T2T) into SPL tokens.",
        rewardPoints: POINTS_PER_TOKEN,
        onChainInitialized: true,
        initTxSignature: ensured.txSignature,
      });
    }

    const { configPda } = deriveProgramAddresses();
    const destinationType = user.walletAddress ? "phantom" : "treasury";
    const recipientWallet = user.walletAddress || configPda.toBase58();

    const conversionNonce = crypto.randomUUID();
    const claimKey = `convert:${user._id.toString()}:${conversionNonce}`;
    const receiptInfo = deriveClaimReceiptPda(ensured.campaignPda, claimKey);

    // Deduct points atomically before on-chain submit to prevent concurrent double-spend
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.userId, points: { $gte: pointsSpent } },
      {
        $inc: {
          points: -pointsSpent,
          tokenBalance: destinationType === "treasury" ? tokensEarned : 0,
        },
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(409).json({ message: "Points balance changed. Please try again." });
    }

    const claimDoc = await RewardClaim.create({
      claimKey,
      claimIdHex: receiptInfo.claimIdHex,
      claimReceiptPda: receiptInfo.claimReceiptPda.toBase58(),
      user: req.userId,
      campaignCode,
      campaignPda: ensured.campaignPda.toBase58(),
      qrHash: null,
      recipientWallet,
      destinationType,
      amountTokens: tokensEarned,
      amountBaseUnits: amountBaseUnits.toString(),
      pointsEquivalent: pointsSpent,
      status: "pending",
    });

    let txResult = null;
    try {
      txResult = await submitOrVerifyRewardClaim(claimDoc);
      await Campaign.updateOne(
        { _id: campaignDoc._id },
        { $inc: { totalClaims: 1, totalTokensDistributed: tokensEarned } }
      );
    } catch (chainError) {
      console.error("Solana convert mint failed:", chainError.message);
      return res.status(502).json({
        success: false,
        message: "Solana reward minting failed. Your claim is saved and can be retried safely.",
        claimId: claimDoc._id,
        claimStatus: claimDoc.status,
        retryable: true,
        newPoints: updatedUser.points,
        newTokenBalance: updatedUser.tokenBalance,
      });
    }

    res.status(200).json({
      success: true,
      newPoints: updatedUser.points,
      newTokenBalance: updatedUser.tokenBalance,
      tokensEarned,
      destination: destinationType,
      recipientWallet,
      txHash: txResult.txSignature,
      txSignature: txResult.txSignature,
      explorerUrl: txResult.explorerUrl,
      claimReceiptPda: txResult.claimReceiptPda,
      claimStatus: txResult.status,
      message:
        destinationType === "phantom"
          ? `Done! Minted ${tokensEarned} T2T (CODA) SPL token${tokensEarned === 1 ? "" : "s"} to your Phantom wallet.`
          : `Done! Minted ${tokensEarned} T2T token${tokensEarned === 1 ? "" : "s"} to your T2T treasury balance.`,
    });
  } catch (error) {
    console.error("convertPoints error:", error);
    res.status(500).json({ message: "Conversion failed" });
  }
};

// GET /api/wallet/claims - user's on-chain reward claim history
export const getRewardClaims = async (req, res) => {
  try {
    const claims = await RewardClaim.find({ user: req.userId }).sort({ createdAt: -1 }).limit(50);
    res.status(200).json({ success: true, claims });
  } catch (error) {
    console.error("getRewardClaims error:", error);
    res.status(500).json({ message: "Could not load reward claims" });
  }
};

// GET /api/wallet/tx/:signature - verify Solana transaction status
export const getSolanaTxStatus = async (req, res) => {
  try {
    const { signature } = req.params;
    const status = await verifyTransactionStatus(signature);
    res.status(200).json({ success: true, signature, ...status });
  } catch (error) {
    res.status(500).json({ message: "Could not verify transaction status" });
  }
};
