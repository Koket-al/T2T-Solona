import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import { isAdmin } from "../middleware/isAdmin.js";
import {
  generateBatch,
  unlockAdminPanel,
  getBatchHistory,
  exportBatch,
  // Solana campaigns
  getCampaignsAdmin,
  createCampaignAdmin,
  toggleCampaignStatusAdmin,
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
 * T2T ADMIN PROTOCOL ROUTES
 * All routes are protected by JWT verification and Admin role checks.
 */

router.get("/check-status", verifyToken, isAdmin, unlockAdminPanel);
router.post("/unlock-panel", verifyToken, isAdmin, unlockAdminPanel);

// Production: Generate linked Cap and Body QR codes & sync campaign
router.post("/generate-batch", verifyToken, isAdmin, generateBatch);
router.get("/batch-history", verifyToken, isAdmin, getBatchHistory);
router.get("/export/:batchId", verifyToken, isAdmin, exportBatch);

// Solana Campaign management & activity
router.get("/campaigns", verifyToken, isAdmin, getCampaignsAdmin);
router.post("/campaigns", verifyToken, isAdmin, createCampaignAdmin);
router.put("/campaigns/:campaignCode/status", verifyToken, isAdmin, toggleCampaignStatusAdmin);

// Marketplace product management
router.get("/shop/items", verifyToken, isAdmin, getShopItemsAdmin);
router.post("/shop/items", verifyToken, isAdmin, createShopItem);
router.put("/shop/items/:id", verifyToken, isAdmin, updateShopItem);
router.delete("/shop/items/:id", verifyToken, isAdmin, deleteShopItem);

// Shop order fulfilment (pickup / delivery)
router.get("/shop/orders", verifyToken, isAdmin, getShopOrdersAdmin);
router.put("/shop/orders/:id/status", verifyToken, isAdmin, updateShopOrderStatusAdmin);

// Lottery prize management
router.get("/lottery/prizes", verifyToken, isAdmin, getLotteryPrizesAdmin);
router.post("/lottery/prizes", verifyToken, isAdmin, createLotteryPrize);
router.put("/lottery/prizes/:id", verifyToken, isAdmin, updateLotteryPrize);
router.delete("/lottery/prizes/:id", verifyToken, isAdmin, deleteLotteryPrize);

// Inventory & ecosystem stats
router.get("/inventory", verifyToken, isAdmin, getInventoryStats);

export default router;
