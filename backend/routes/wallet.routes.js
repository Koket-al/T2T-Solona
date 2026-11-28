import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import {
  getWalletSummary,
  convertPoints,
  requestWalletChallenge,
  linkWallet,
  unlinkWallet,
  getRewardClaims,
  getSolanaTxStatus,
} from "../controllers/wallet.controller.js";

const router = express.Router();

// Wallet summary: points + T2T token balance + linked Solana wallet & Devnet balances
router.get("/summary", verifyToken, getWalletSummary);

// Convert points into T2T/CODA SPL tokens (100 points = 1 T2T on Solana)
router.post("/convert", verifyToken, convertPoints);

// Phantom wallet ownership verification challenge & linking
router.post("/challenge", verifyToken, requestWalletChallenge);
router.post("/link", verifyToken, linkWallet);
router.delete("/link", verifyToken, unlinkWallet);

// On-chain reward claim history & transaction confirmation check
router.get("/claims", verifyToken, getRewardClaims);
router.get("/tx/:signature", verifyToken, getSolanaTxStatus);

export default router;
