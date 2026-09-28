import express from "express";
import { verifyToken } from "../middleware/verifyToken.js";
import {
  getItems,
  purchaseItem,
  unlockMarketplace,
  getMyOrders,
  completeOrder,
} from "../controllers/marketplace.controller.js";

const router = express.Router();

// Get items (Will return 402 if locked)
router.get("/items", verifyToken, getItems);

// Unlock Route (Handles the TXID check internally)
router.post("/unlock", verifyToken, unlockMarketplace);

// Purchase Logic (creates an Order: waits at store, or delivery)
router.post("/purchase", verifyToken, purchaseItem);

// Buyer's orders (waiting at store / out for delivery / completed)
router.get("/orders", verifyToken, getMyOrders);

// Buyer confirms they picked it up / received the delivery
router.put("/orders/:orderId/complete", verifyToken, completeOrder);

export default router;
