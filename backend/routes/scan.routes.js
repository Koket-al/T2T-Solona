import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import { scanLimiter } from "../middleware/rateLimiters.js";
import {
  scanQr,
  checkProductSafety,
  convertPointsToTokens,
  getConversionRate,
} from "../controllers/scan.controller.js";

const router = express.Router();

// Free routes (no payment of any kind)
router.get("/conversion-rate", verifyToken, getConversionRate);
router.post("/scan", verifyToken, scanLimiter, scanQr);
router.post("/safety-check", verifyToken, scanLimiter, checkProductSafety);

// Convert points into T2T tokens (rate controlled by Admin, minted on Solana)
router.post("/convert", verifyToken, convertPointsToTokens);

export default router;
