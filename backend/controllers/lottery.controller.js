import crypto from "crypto";
import mongoose from "mongoose";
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
      userTickets: tickets,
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
  let deducted = false;
  let chargeAmount = 0;

  try {
    const { prizeId } = req.body;
    if (typeof prizeId !== "string" || !mongoose.Types.ObjectId.isValid(prizeId)) {
      return res.status(400).json({ message: "Invalid prize ID." });
    }

    const prize = await LotteryPrize.findById(prizeId);
    if (!prize || !prize.isActive) {
      return res.status(404).json({ message: "Prize not found or unavailable." });
    }

    chargeAmount = prize.ticketPrice;
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.userId, tokenBalance: { $gte: chargeAmount } },
      { $inc: { tokenBalance: -chargeAmount } },
      { new: true }
    );
    if (!updatedUser) {
      return res.status(400).json({ message: "Not enough T2T tokens. Convert your points first." });
    }
    deducted = true;

    const luckyNumber = crypto.randomInt(100000, 1000000).toString();

    await LotteryTicket.create({
      user: req.userId,
      prizeName: prize.name,
      ticketNumber: luckyNumber,
      status: "Active",
    });

    res.status(200).json({
      success: true,
      message: "Ticket bought. Good luck!",
      luckyNumber,
      newTokenBalance: updatedUser.tokenBalance,
    });
  } catch (error) {
    if (deducted && chargeAmount > 0) {
      await User.updateOne({ _id: req.userId }, { $inc: { tokenBalance: chargeAmount } }).catch(() => {});
    }
    console.error("playLottery error:", error);
    res.status(500).json({ message: "Error generating ticket" });
  }
};
