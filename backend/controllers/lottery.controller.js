import { User } from "../models/user.model.js";
import LotteryPrize from "../models/LotteryPrize.js";
import LotteryTicket from "../models/LotteryTicket.js";

// Small entry fee in T2T tokens to unlock the lottery for 2 hours
export const LOTTERY_FEE_TOKENS = 2;

export const getLotteryItems = async (req, res) => {
  try {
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
  // The lottery unlock paywall was removed. Access is open to all logged-in users.
  res.status(200).json({ success: true, hasAccess: true, message: "Lottery is open." });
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
