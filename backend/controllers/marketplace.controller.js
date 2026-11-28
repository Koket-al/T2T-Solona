import crypto from "crypto";
import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import MarketplaceItem from "../models/MarketplaceItem.js";
import Order from "../models/Order.js";

// Small entry fee in T2T tokens to unlock the shop for 2 hours
export const MARKETPLACE_FEE_TOKENS = 1;

// PUBLIC (any logged-in user): list active items directly (no unlock gate)
export const getItems = async (req, res) => {
  try {
    const items = await MarketplaceItem.find({ isActive: true }).sort({ createdAt: -1 });

    res.status(200).json({ success: true, items, hasAccess: true });
  } catch (e) {
    console.error("getItems error:", e);
    res.status(500).json({ message: "Server error" });
  }
};

export const unlockMarketplace = async (req, res) => {
  // The shop unlock paywall was removed. Access is open to all logged-in users.
  res.status(200).json({ success: true, hasAccess: true, message: "Shop is open." });
};

/*
 * Buy a product atomically:
 *  1. Atomically decrement stock (prevents double-selling).
 *  2. Atomically charge the buyer: item price + delivery fee (prevents double-spend races).
 *  3. Create an Order, rolling back both updates if persistence fails.
 */
export const purchaseItem = async (req, res) => {
  let stockDecremented = false;
  let balanceDeducted = false;
  let itemIdClean = null;
  let totalCost = 0;

  try {
    const { itemId, fulfilment, deliveryAddress } = req.body;

    if (typeof itemId !== "string" || !mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }
    itemIdClean = itemId;

    const item = await MarketplaceItem.findById(itemIdClean);
    if (!item || !item.isActive) {
      return res.status(404).json({ message: "Product not found or unavailable." });
    }

    if (item.stock <= 0) {
      return res.status(400).json({ message: "This product is out of stock." });
    }

    const wantsDelivery = fulfilment === "delivery";
    if (wantsDelivery) {
      if (typeof deliveryAddress !== "string" || deliveryAddress.trim().length < 10 || deliveryAddress.trim().length > 300) {
        return res.status(400).json({ message: "Please enter a full delivery address (10-300 characters)." });
      }
    }
    if (!wantsDelivery && fulfilment !== "pickup") {
      return res.status(400).json({ message: "Choose pickup or delivery to continue." });
    }

    const deliveryFee = wantsDelivery ? item.deliveryFee || 0 : 0;
    totalCost = item.price + deliveryFee;

    // 1. Atomic stock decrement
    const updatedItem = await MarketplaceItem.findOneAndUpdate(
      { _id: itemIdClean, isActive: true, stock: { $gt: 0 } },
      { $inc: { stock: -1, soldCount: 1 } },
      { new: true }
    );
    if (!updatedItem) {
      return res.status(409).json({ message: "Someone just bought the last one. Try another item." });
    }
    stockDecremented = true;

    // 2. Atomic token balance deduction (prevents concurrent double-spending)
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.userId, tokenBalance: { $gte: totalCost } },
      { $inc: { tokenBalance: -totalCost } },
      { new: true }
    );
    if (!updatedUser) {
      await MarketplaceItem.updateOne(
        { _id: itemIdClean },
        { $inc: { stock: 1, soldCount: -1 } }
      );
      stockDecremented = false;
      return res.status(400).json({
        message: wantsDelivery && deliveryFee > 0
          ? `You need ${totalCost} T2T tokens (${item.price} for the product + ${deliveryFee} delivery). Convert your points first.`
          : "Not enough T2T tokens. Convert your points first.",
      });
    }
    balanceDeducted = true;

    // 3. Create Order snapshot
    const order = await Order.create({
      item: item._id,
      buyer: req.userId,
      itemName: item.name,
      itemImage: item.image,
      pricePaid: item.price,
      deliveryFeePaid: deliveryFee,
      fulfilment: wantsDelivery ? "delivery" : "pickup",
      deliveryAddress: wantsDelivery ? deliveryAddress.trim() : "",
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
      newTokenBalance: updatedUser.tokenBalance,
      order: {
        id: order._id,
        status: order.status,
        fulfilment: order.fulfilment,
        pickupLocation: order.pickupLocation,
        pickupCode: order.pickupCode,
      },
    });
  } catch (error) {
    if (balanceDeducted && totalCost > 0) {
      await User.updateOne({ _id: req.userId }, { $inc: { tokenBalance: totalCost } }).catch(() => {});
    }
    if (stockDecremented && itemIdClean) {
      await MarketplaceItem.updateOne(
        { _id: itemIdClean },
        { $inc: { stock: 1, soldCount: -1 } }
      ).catch(() => {});
    }
    console.error("purchaseItem error:", error);
    res.status(500).json({ message: "Could not complete the purchase" });
  }
};

/* ── MY ORDERS (buyer) ─────────────────────────────────────── */

export const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.userId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error("getMyOrders error:", error);
    res.status(500).json({ message: "Could not load your orders" });
  }
};

export const completeOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    if (typeof orderId !== "string" || !mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ message: "Invalid order ID." });
    }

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
