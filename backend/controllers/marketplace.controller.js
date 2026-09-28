import crypto from "crypto";
import { User } from "../models/user.model.js";
import MarketplaceItem from "../models/MarketplaceItem.js";
import Order from "../models/Order.js";

// Small entry fee in T2T tokens to unlock the shop for 2 hours
export const MARKETPLACE_FEE_TOKENS = 1;

// PUBLIC (any logged-in user): list active items
export const getItems = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    const now = new Date();
    const isExpired = user.marketplaceAccessExpiresAt && now > user.marketplaceAccessExpiresAt;

    if (!user.hasMarketplaceAccess || isExpired) {
        return res.status(402).json({
            success: false,
            hasAccess: false,
            feeInTokens: MARKETPLACE_FEE_TOKENS,
            message: `Pay ${MARKETPLACE_FEE_TOKENS} T2T token${MARKETPLACE_FEE_TOKENS === 1 ? "" : "s"} to unlock the shop for 2 hours.`
        });
    }

    const items = await MarketplaceItem.find({ isActive: true }).sort({ createdAt: -1 });

    res.status(200).json({ success: true, items, hasAccess: true });
  } catch (e) {
    console.error("getItems error:", e);
    res.status(500).json({ message: "Server error" });
  }
};

export const unlockMarketplace = async (req, res) => {
  try {
    const user = await User.findById(req.userId);

    // Re-check expiry in case the unlock page is open too long
    const now = new Date();
    const isExpired = user.marketplaceAccessExpiresAt && now > user.marketplaceAccessExpiresAt;
    if (user.hasMarketplaceAccess && !isExpired) {
        return res.status(200).json({ success: true, message: "Shop is already unlocked." });
    }

    if (user.tokenBalance < MARKETPLACE_FEE_TOKENS) {
        return res.status(400).json({
            success: false,
            message: `You need ${MARKETPLACE_FEE_TOKENS} T2T token to unlock the shop. Convert your points first.`
        });
    }

    // Deduct the fee in T2T tokens
    user.tokenBalance -= MARKETPLACE_FEE_TOKENS;

    // Set expiry to 2 hours
    const expiryDate = new Date();
    expiryDate.setHours(expiryDate.getHours() + 2);

    user.hasMarketplaceAccess = true;
    user.marketplaceAccessExpiresAt = expiryDate;
    await user.save();

    res.status(200).json({
        success: true,
        message: "Shop unlocked for 2 hours!",
        newTokenBalance: user.tokenBalance,
        expiresAt: expiryDate
    });
  } catch (error) {
    console.error("unlockMarketplace error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

/*
 * Buy a product:
 *  1. Atomically decrement stock (prevents double-selling).
 *  2. Charge the buyer: item price + delivery fee (delivery only).
 *  3. Create an Order — the product now WAITS AT THE STORE for the buyer
 *     (status "ready") or starts being prepared for delivery.
 *  When stock hits 0 the product stays visible in the shop as SOLD OUT
 *  (in-store collection point for anyone who already bought).
 */
export const purchaseItem = async (req, res) => {
  try {
    const { itemId, fulfilment, deliveryAddress } = req.body;

    const item = await MarketplaceItem.findById(itemId);
    if (!item || !item.isActive) {
      return res.status(404).json({ message: "Product not found or unavailable." });
    }

    if (item.stock <= 0) {
      return res.status(400).json({ message: "This product is out of stock." });
    }

    const wantsDelivery = fulfilment === "delivery";
    if (wantsDelivery) {
      const addr = (deliveryAddress || "").trim();
      if (addr.length < 10) {
        return res.status(400).json({ message: "Please enter a full delivery address (at least 10 characters)." });
      }
    }
    if (!wantsDelivery && fulfilment !== "pickup") {
      return res.status(400).json({ message: "Choose pickup or delivery to continue." });
    }

    const deliveryFee = wantsDelivery ? item.deliveryFee || 0 : 0;
    const totalCost = item.price + deliveryFee;

    const user = await User.findById(req.userId);
    if (user.tokenBalance < totalCost) {
      return res.status(400).json({
        message: wantsDelivery && deliveryFee > 0
          ? `You need ${totalCost} T2T tokens (${item.price} for the product + ${deliveryFee} delivery). Convert your points first.`
          : "Not enough T2T tokens. Convert your points first.",
      });
    }

    // Atomic decrement with stock guard - prevents double-selling
    const updated = await MarketplaceItem.findOneAndUpdate(
      { _id: itemId, stock: { $gt: 0 } },
      { $inc: { stock: -1, soldCount: 1 } },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ message: "Someone just bought the last one. Try another item." });
    }

    user.tokenBalance -= totalCost;
    await user.save();

    // The product now waits at the store (or enters delivery prep)
    const order = await Order.create({
      item: item._id,
      buyer: req.userId,
      itemName: item.name,
      itemImage: item.image,
      pricePaid: item.price,
      deliveryFeePaid: deliveryFee,
      fulfilment: wantsDelivery ? "delivery" : "pickup",
      deliveryAddress: wantsDelivery ? (deliveryAddress || "").trim() : "",
      pickupLocation: item.pickupLocation || "",
      status: wantsDelivery ? "preparing" : "ready",
      pickupCode: crypto.randomBytes(3).toString("hex").toUpperCase(),
    });

    let message;
    if (wantsDelivery) {
      message = deliveryFee > 0
        ? `Bought ${item.name}! Delivery costs ${deliveryFee} extra T2T — we'll bring it to you soon.`
        : `Bought ${item.name}! Free delivery — we'll bring it to you soon.`;
    } else {
      message = `Bought ${item.name}! It's waiting for you at the store.`;
      if (item.pickupLocation) message += ` Pick it up at: ${item.pickupLocation}.`;
    }

    res.status(200).json({
      success: true,
      message,
      newTokenBalance: user.tokenBalance,
      order: {
        id: order._id,
        status: order.status,
        fulfilment: order.fulfilment,
        pickupLocation: order.pickupLocation,
        pickupCode: order.pickupCode,
      },
    });
  } catch (error) {
    console.error("purchaseItem error:", error);
    res.status(500).json({ message: "Could not complete the purchase" });
  }
};

/* ── MY ORDERS (buyer) ─────────────────────────────────────── */

// List the buyer's orders, newest first
export const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.userId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error("getMyOrders error:", error);
    res.status(500).json({ message: "Could not load your orders" });
  }
};

/*
 * Buyer confirms they got the product (picked it up at the store with
 * their pickup code, or received the delivery). This completes the order.
 */
export const completeOrder = async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await Order.findOne({ _id: orderId, buyer: req.userId });
    if (!order) return res.status(404).json({ message: "Order not found." });

    if (!["ready", "preparing", "delivering"].includes(order.status)) {
      return res.status(400).json({ message: "This order is already closed." });
    }

    order.status = "completed";
    await order.save();

    res.status(200).json({ success: true, message: "Order completed. Enjoy!", order });
  } catch (error) {
    console.error("completeOrder error:", error);
    res.status(500).json({ message: "Could not complete the order" });
  }
};
