import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import { isAdmin } from "../middleware/isAdmin.js";
import {
  generateBatch,
  unlockAdminPanel,
  getConversionRateAdmin,
  updateConversionRateAdmin,
  getBatchHistory,
  exportBatch,
  // Marketplace products
  getShopItemsAdmin,
  createShopItem,
  updateShopItem,
  deleteShopItem,
  // Marketplace orders (pickup / delivery)
  getShopOrdersAdmin,
  updateShopOrderStatusAdmin,
  // Lottery prizes
  getLotteryPrizesAdmin,
  createLotteryPrize,
  updateLotteryPrize,
  deleteLotteryPrize,
  // Inventory
  getInventoryStats,
} from "../controllers/admin.controller.js";

const router = express.Router();

/**
 * ✅ T2T ADMIN PROTOCOL ROUTES
 * All routes are protected by JWT verification and Admin role checks.
 */

// 1. Initial Handshake: Check Admin session
router.get("/check-status", verifyToken, isAdmin, (_req, res) => {
  res.status(200).json({ success: true, isAdmin: true });
});

// 2. Admin Panel access (role-based)
router.post("/unlock-panel", verifyToken, isAdmin, unlockAdminPanel);

// 2b. Points-to-T2T conversion rate management
router.get("/conversion-rate", verifyToken, isAdmin, getConversionRateAdmin);
router.put("/conversion-rate", verifyToken, isAdmin, updateConversionRateAdmin);

// 3. Production: Generate linked Cap and Body hashes
router.post("/generate-batch", verifyToken, isAdmin, generateBatch);

// 4. Analytics: Fetch all past batches from the ledger
router.get("/batch-history", verifyToken, isAdmin, getBatchHistory);

// 5. Logistics: Export raw hashes for industrial etching
router.get("/export/:batchId", verifyToken, isAdmin, exportBatch);

/* --- 6. MARKETPLACE PRODUCT MANAGEMENT --- */
router.get("/shop/items", verifyToken, isAdmin, getShopItemsAdmin);
router.post("/shop/items", verifyToken, isAdmin, createShopItem);
router.put("/shop/items/:id", verifyToken, isAdmin, updateShopItem);
router.delete("/shop/items/:id", verifyToken, isAdmin, deleteShopItem);

/* --- 6b. SHOP ORDER FULFILMENT (pickup / delivery) --- */
router.get("/shop/orders", verifyToken, isAdmin, getShopOrdersAdmin);
router.put("/shop/orders/:id/status", verifyToken, isAdmin, updateShopOrderStatusAdmin);

/* --- 7. LOTTERY PRIZE MANAGEMENT --- */
router.get("/lottery/prizes", verifyToken, isAdmin, getLotteryPrizesAdmin);
router.post("/lottery/prizes", verifyToken, isAdmin, createLotteryPrize);
router.put("/lottery/prizes/:id", verifyToken, isAdmin, updateLotteryPrize);
router.delete("/lottery/prizes/:id", verifyToken, isAdmin, deleteLotteryPrize);

/* --- 8. INVENTORY (live stats) --- */
router.get("/inventory", verifyToken, isAdmin, getInventoryStats);

export default router;
