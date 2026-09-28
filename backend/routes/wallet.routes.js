import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import { getWalletSummary, convertPoints } from "../controllers/wallet.controller.js";

const router = express.Router();

// Wallet summary: points + T2T token balance + stats
router.get("/summary", verifyToken, getWalletSummary);

// Convert points into T2T tokens (100 points = 1 T2T, minted on Sepolia)
router.post("/convert", verifyToken, convertPoints);

export default router;
