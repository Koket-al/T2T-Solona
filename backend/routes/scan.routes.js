import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import { 
    scanQr, 
    checkProductSafety, 
    convertPointsToTokens
} from "../controllers/scan.controller.js";

const router = express.Router();

// Free routes (no payment of any kind)
router.post("/scan", verifyToken, scanQr);
router.post("/safety-check", verifyToken, checkProductSafety);

// Convert points into T2T tokens (100 points = 1 T2T, minted on Sepolia)
router.post("/convert", verifyToken, convertPointsToTokens);

export default router;
