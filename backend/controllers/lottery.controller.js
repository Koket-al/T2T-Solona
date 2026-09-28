import { User } from "../models/user.model.js";
import LotteryPrize from "../models/LotteryPrize.js";
import LotteryTicket from "../models/LotteryTicket.js";

// Small entry fee in T2T tokens to unlock the lottery for 2 hours
export const LOTTERY_FEE_TOKENS = 2;

export const getLotteryItems = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    const now = new Date();
    const isExpired = user.lotteryAccessExpiresAt && now > user.lotteryAccessExpiresAt;

    if (!user.hasLotteryAccess || isExpired) {
        return res.status(402).json({
            success: false,
            hasAccess: false,
            feeInTokens: LOTTERY_FEE_TOKENS,
            message: `Pay ${LOTTERY_FEE_TOKENS} T2T tokens to unlock the lottery for 2 hours.`
        });
    }

    const items = await LotteryPrize.find({ isActive: true }).sort({ createdAt: -1 });
    const tickets = await LotteryTicket.find({ user: req.userId }).sort({ purchaseDate: -1 });

    res.status(200).json({
        success: true,
        items,
        hasAccess: true,
        userTickets: tickets
    });
  } catch (e) {
    console.error("getLotteryItems error:", e);
    res.status(500).json({ message: "Server error" });
  }
};

export const unlockLottery = async (req, res) => {
  try {
    const user = await User.findById(req.userId);

    // Re-check expiry in case the unlock page is open too long
    const now = new Date();
    const isExpired = user.lotteryAccessExpiresAt && now > user.lotteryAccessExpiresAt;
    if (user.hasLotteryAccess && !isExpired) {
        return res.status(200).json({ success: true, message: "Lottery is already unlocked." });
    }

    if (user.tokenBalance < LOTTERY_FEE_TOKENS) {
        return res.status(400).json({
            success: false,
            message: `You need ${LOTTERY_FEE_TOKENS} T2T tokens to unlock the lottery. Convert your points first.`
        });
    }

    // Deduct the fee in T2T tokens
    user.tokenBalance -= LOTTERY_FEE_TOKENS;

    const expiry = new Date();
    expiry.setHours(expiry.getHours() + 2);

    user.hasLotteryAccess = true;
    user.lotteryAccessExpiresAt = expiry;
    await user.save();

    res.status(200).json({
        success: true,
        message: "Lottery unlocked for 2 hours!",
        newTokenBalance: user.tokenBalance,
        expiresAt: expiry
    });
  } catch (error) { 
    console.error("unlockLottery error:", error);
    res.status(500).json({ message: "Unlock failed" }); 
  }
};

export const playLottery = async (req, res) => {
  try {
    const { prizeId } = req.body;

    const prize = await LotteryPrize.findById(prizeId);
    if (!prize || !prize.isActive) {
      return res.status(404).json({ message: "Prize not found or unavailable." });
    }

    const user = await User.findById(req.userId);

    if (user.tokenBalance < prize.ticketPrice) {
      return res.status(400).json({ message: "Not enough T2T tokens. Convert your points first." });
    }

    // GENERATE UNIQUE 6-DIGIT LUCKY NUMBER
    const luckyNumber = Math.floor(100000 + Math.random() * 900000).toString();

    user.tokenBalance -= prize.ticketPrice;
    await user.save();

    await LotteryTicket.create({
        user: req.userId,
        prizeName: prize.name,
        ticketNumber: luckyNumber,
        status: "Active"
    });

    res.status(200).json({
      success: true,
      message: "Ticket bought. Good luck!",
      luckyNumber: luckyNumber,
      newTokenBalance: user.tokenBalance
    });
  } catch (error) {
    console.error("playLottery error:", error);
    res.status(500).json({ message: "Error generating ticket" });
  }
};
