import { User } from "../models/user.model.js";
import Scan from "../models/Scan.js";
import LotteryTicket from "../models/LotteryTicket.js";
import { POINTS_PER_TOKEN } from "./token.constants.js";
import { mintTokensForConversion } from "../utils/tokenService.js";

// GET /api/wallet/summary - points, token balance, and stats
export const getWalletSummary = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    const totalScans = await Scan.countDocuments({ user: req.userId, status: "valid" });
    const tickets = await LotteryTicket.countDocuments({ user: req.userId });

    res.status(200).json({
      success: true,
      points: user.points,
      tokenBalance: user.tokenBalance,
      totalRecycled: totalScans,
      lotteryTickets: tickets,
      pointsPerToken: POINTS_PER_TOKEN,
      recyclerId: user.recyclerId
    });
  } catch (error) {
    console.error("getWalletSummary error:", error);
    res.status(500).json({ message: "Could not load wallet" });
  }
};

// POST /api/wallet/convert - turn points into T2T tokens (100 points = 1 T2T)
export const convertPoints = async (req, res) => {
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

    // Mint the real tokens on Sepolia (never blocks the user if it fails)
    const txHash = await mintTokensForConversion(tokensEarned, `User ${user.recyclerId} converted ${pointsSpent} points`);

    res.status(200).json({
      success: true,
      newPoints: user.points,
      newTokenBalance: user.tokenBalance,
      tokensEarned,
      txHash,
      message: `Done! You got ${tokensEarned} T2T token${tokensEarned === 1 ? "" : "s"}.`
    });
  } catch (error) {
    console.error("convertPoints error:", error);
    res.status(500).json({ message: "Conversion failed" });
  }
};
