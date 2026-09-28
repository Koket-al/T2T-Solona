import mongoose from "mongoose";

const lotteryPrizeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Prize name is required"],
      trim: true,
      maxlength: 100,
    },
    ticketPrice: {
      type: Number,
      required: [true, "Ticket price in T2T tokens is required"],
      min: [1, "Ticket price must be at least 1 T2T token"],
    },
    image: {
      type: String,
      required: [true, "Prize image URL is required"],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model("LotteryPrize", lotteryPrizeSchema);
