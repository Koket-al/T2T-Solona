import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import {
  scanQr,
  checkProductSafety,
  convertPointsToTokens,
  listCampaigns,
  retryRewardClaim,
} from "../controllers/scan.controller.js";

const router = express.Router();

// Free product safety check
router.post("/safety-check", verifyToken, checkProductSafety);

// List company recycling campaigns
router.get("/campaigns", verifyToken, listCampaigns);

// Redeem QR code (validates QR, prevents duplicate use, mints CODA/T2T SPL reward to linked Phantom)
router.post("/scan", verifyToken, scanQr);

// Retry an incomplete or failed reward claim safely without duplicate minting
router.post("/claims/:claimId/retry", verifyToken, retryRewardClaim);

// Convert points into T2T/CODA SPL tokens (100 points = 1 T2T on Solana)
router.post("/convert", verifyToken, convertPointsToTokens);

export default router;
