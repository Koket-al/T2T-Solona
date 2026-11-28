import QrCode from "../models/QrCode.js";
import { User } from "../models/user.model.js";
import MarketplaceItem from "../models/MarketplaceItem.js";
import Order from "../models/Order.js";
import LotteryPrize from "../models/LotteryPrize.js";
import LotteryTicket from "../models/LotteryTicket.js";
import crypto from "crypto";

/* ══════════════════════════════════════════════════════
   IMAGE VALIDATION (uploaded images stored in the DB)
   Admins upload a file in the dashboard; it is compressed in
   the browser and stored inside the product/prize document as
   a base64 data URI. Legacy http(s) links are still accepted.
   ══════════════════════════════════════════════════════ */
const MAX_IMAGE_CHARS = 700000; // ~500KB binary after base64
const DATA_URI_PATTERN = /^data:image\/(png|jpe?g|webp|gif);base64,/;

const validateImageInput = (value) => {
  if (typeof value !== "string" || value.trim() === "") return "A product image is required.";
  if (value.startsWith("data:")) {
    if (!DATA_URI_PATTERN.test(value)) return "Unsupported image format. Use PNG, JPEG, WebP or GIF.";
    if (value.length > MAX_IMAGE_CHARS) return "Image is too large (max ~500KB after compression).";
    return null;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) return null; // legacy links still work
  return "Image must be an uploaded file or a valid URL.";
};

/* ══════════════════════════════════════════════════════
   1. BATCH FACTORY (existing)
   ══════════════════════════════════════════════════════ */

export const generateBatch = async (req, res) => {
    try {
      const { count, batchId, expDate, ingredients } = req.body;

      const codes = [];
      const charset = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

      for (let i = 0; i < parseInt(count); i++) {
        // --- CAP Hash (Consumer loyalty) ---
        let capHash = "";
        const randomCap = crypto.randomBytes(8);
        for (let j = 0; j < 8; j++) { capHash += charset[randomCap[j] % charset.length]; }

        // --- BODY Hash (AI Recycling) ---
        let bodyHash = "";
        const randomBody = crypto.randomBytes(8);
        for (let j = 0; j < 8; j++) { bodyHash += charset[randomBody[j] % charset.length]; }

        codes.push({
          hash: capHash, rewardPoints: 10, isActive: true, expiresAt: new Date(expDate),
          batchNumber: batchId, mfgDate: new Date().toISOString().split('T')[0],
          expDate, ingredients, isConformityApproved: true,
          codeType: "CAP"
        });

        codes.push({
            hash: bodyHash, rewardPoints: 20, isActive: true, expiresAt: new Date(expDate),
            batchNumber: batchId, mfgDate: new Date().toISOString().split('T')[0],
            expDate, ingredients, isConformityApproved: true,
            codeType: "BODY"
        });
      }

      await QrCode.insertMany(codes);

      res.status(201).json({
        success: true,
        message: `Done! ${count} bottle code pairs (${count * 2} codes total) have been created.`,
      });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Could not create the bottle codes" });
    }
};

export const getBatchHistory = async (req, res) => {
  try {
    const batches = await QrCode.aggregate([
      {
        $group: {
          _id: "$batchNumber",
          totalUnits: { $sum: 1 },
          mfgDate: { $first: "$mfgDate" },
          expDate: { $first: "$expDate" },
          createdAt: { $first: "$createdAt" }
        }
      },
      { $sort: { createdAt: -1 } }
    ]);
    res.status(200).json({ success: true, batches });
  } catch (error) {
    res.status(500).json({ message: "Could not load the batch history" });
  }
};

export const exportBatch = async (req, res) => {
  try {
    const { batchId } = req.params;
    const codes = await QrCode.find({ batchNumber: batchId }).select("hash codeType -_id");

    const codeList = codes.map(c => `[${c.codeType}] ${c.hash}`).join("\n");

    res.status(200).json({ success: true, codeList });
  } catch (error) {
    res.status(500).json({ message: "Export Failed" });
  }
};

export const unlockAdminPanel = async (req, res) => {
    // The license paywall was removed. Admins are checked by role only.
    res.status(200).json({ success: true, message: "Admin tools are ready." });
};

/* ══════════════════════════════════════════════════════
   2. MARKETPLACE PRODUCT MANAGEMENT
   ══════════════════════════════════════════════════════ */

export const getShopItemsAdmin = async (req, res) => {
  try {
    const items = await MarketplaceItem.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, items });
  } catch (error) {
    res.status(500).json({ message: "Failed to load products" });
  }
};

export const createShopItem = async (req, res) => {
  try {
    const { name, price, image, stock, pickupLocation, deliveryFee } = req.body;

    if (!name || !price) {
      return res.status(400).json({ message: "Name and price are required." });
    }
    const imageError = validateImageInput(image);
    if (imageError) return res.status(400).json({ message: imageError });

    const item = await MarketplaceItem.create({
      name,
      price: Number(price),
      image,
      stock: Number(stock) || 0,
      pickupLocation: (pickupLocation || "").trim(),
      deliveryFee: Math.max(0, Number(deliveryFee) || 0),
    });
    res.status(201).json({ success: true, message: `Product "${name}" added to the marketplace.`, item });
  } catch (error) {
    console.error("createShopItem error:", error);
    res.status(500).json({ message: "Failed to add product" });
  }
};

export const updateShopItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, price, image, stock, isActive, pickupLocation, deliveryFee } = req.body;

    const item = await MarketplaceItem.findById(id);
    if (!item) return res.status(404).json({ message: "Product not found" });

    /*
     * LOCK RULE: once a product is sold out (stock === 0) or has at least
     * one purchase (soldCount > 0), its trade details are frozen.
     * Admins may only HIDE or SHOW it — no editing of name, price,
     * image or stock. This protects sales history integrity.
     */
    const isLocked = item.stock === 0 || item.soldCount > 0;
    const touchesDetails =
      name !== undefined || price !== undefined ||
      image !== undefined || stock !== undefined;

    if (isLocked && touchesDetails) {
      return res.status(403).json({
        success: false,
        message:
          item.stock === 0
            ? "This product is sold out. Sold-out products are locked and cannot be edited — only hidden or shown."
            : "This product has already been purchased by users. Its details are locked and cannot be edited — only hidden or shown.",
      });
    }

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (price !== undefined) updates.price = Number(price);
    if (image !== undefined) {
      const imageError = validateImageInput(image);
      if (imageError) return res.status(400).json({ message: imageError });
      updates.image = image;
    }
    if (stock !== undefined) updates.stock = Number(stock);
    if (isActive !== undefined) updates.isActive = isActive;
    if (pickupLocation !== undefined) updates.pickupLocation = String(pickupLocation).trim();
    if (deliveryFee !== undefined) updates.deliveryFee = Math.max(0, Number(deliveryFee) || 0);

    const updated = await MarketplaceItem.findByIdAndUpdate(id, updates, { new: true, runValidators: true });

    res.status(200).json({ success: true, message: "Product updated.", item: updated });
  } catch (error) {
    console.error("updateShopItem error:", error);
    res.status(500).json({ message: "Failed to update product" });
  }
};

export const deleteShopItem = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await MarketplaceItem.findByIdAndDelete(id);
    if (!item) return res.status(404).json({ message: "Product not found" });

    /*
     * Deleting a product never touches past purchases: each Order keeps a
     * full snapshot (name, image, price, pickup info), so buyers still see
     * what they bought on their dashboard.
     */
    const keptOrders = await Order.countDocuments({ item: id });

    res.status(200).json({
      success: true,
      message: keptOrders > 0
        ? `Product "${item.name}" removed. ${keptOrders} past purchase${keptOrders === 1 ? "" : "s"} kept on buyers' dashboards.`
        : `Product "${item.name}" removed.`,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete product" });
  }
};

/* ══════════════════════════════════════════════════════
   2b. SHOP ORDERS (pickup / delivery fulfilment)
   ══════════════════════════════════════════════════════ */

export const getShopOrdersAdmin = async (req, res) => {
  try {
    const orders = await Order.find()
      .sort({ createdAt: -1 })
      .populate("buyer", "username email");
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error("getShopOrdersAdmin error:", error);
    res.status(500).json({ message: "Failed to load orders" });
  }
};

/*
 * Admin moves an order through the fulfilment flow:
 *  - delivery orders: preparing -> delivering ("the delivery service happens")
 *  - pickup orders stay "ready" at the store until the buyer collects.
 *  Both types can be marked completed (handed over) or cancelled.
 */
export const updateShopOrderStatusAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowed = ["ready", "preparing", "delivering", "completed", "cancelled"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `Invalid status. Use one of: ${allowed.join(", ")}.` });
    }

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    if (order.fulfilment === "pickup" && ["preparing", "delivering"].includes(status)) {
      return res.status(400).json({ message: "Pickup orders wait at the store — they cannot be marked as delivering." });
    }

    order.status = status;
    await order.save();

    res.status(200).json({ success: true, message: `Order marked as ${status}.`, order });
  } catch (error) {
    console.error("updateShopOrderStatusAdmin error:", error);
    res.status(500).json({ message: "Failed to update order" });
  }
};

/* ══════════════════════════════════════════════════════
   3. LOTTERY PRIZE MANAGEMENT
   ══════════════════════════════════════════════════════ */

export const getLotteryPrizesAdmin = async (req, res) => {
  try {
    const prizes = await LotteryPrize.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, prizes });
  } catch (error) {
    res.status(500).json({ message: "Failed to load prizes" });
  }
};

export const createLotteryPrize = async (req, res) => {
  try {
    const { name, ticketPrice, image } = req.body;

    if (!name || !ticketPrice) {
      return res.status(400).json({ message: "Name and ticket price are required." });
    }
    const imageError = validateImageInput(image);
    if (imageError) return res.status(400).json({ message: imageError });

    const prize = await LotteryPrize.create({ name, ticketPrice: Number(ticketPrice), image });
    res.status(201).json({ success: true, message: `Prize "${name}" added to the lottery.`, prize });
  } catch (error) {
    console.error("createLotteryPrize error:", error);
    res.status(500).json({ message: "Failed to add prize" });
  }
};

export const updateLotteryPrize = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, ticketPrice, image, isActive } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (ticketPrice !== undefined) updates.ticketPrice = Number(ticketPrice);
    if (image !== undefined) {
      const imageError = validateImageInput(image);
      if (imageError) return res.status(400).json({ message: imageError });
      updates.image = image;
    }
    if (isActive !== undefined) updates.isActive = isActive;

    const prize = await LotteryPrize.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
    if (!prize) return res.status(404).json({ message: "Prize not found" });

    res.status(200).json({ success: true, message: "Prize updated.", prize });
  } catch (error) {
    console.error("updateLotteryPrize error:", error);
    res.status(500).json({ message: "Failed to update prize" });
  }
};

export const deleteLotteryPrize = async (req, res) => {
  try {
    const { id } = req.params;
    const prize = await LotteryPrize.findByIdAndDelete(id);
    if (!prize) return res.status(404).json({ message: "Prize not found" });

    res.status(200).json({ success: true, message: `Prize "${prize.name}" removed.` });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete prize" });
  }
};

/* ══════════════════════════════════════════════════════
   4. INVENTORY STATS (live)
   ══════════════════════════════════════════════════════ */

export const getInventoryStats = async (req, res) => {
  try {
    const [items, prizes, totalCodes, totalTickets, totalUsers] = await Promise.all([
      MarketplaceItem.find().sort({ stock: 1 }),
      LotteryPrize.find().sort({ createdAt: -1 }),
      QrCode.countDocuments({}),
      LotteryTicket.countDocuments({}),
      User.countDocuments({})
    ]);

    const lowStock = items.filter(i => i.stock <= 10);

    res.status(200).json({
      success: true,
      summary: {
        totalProducts: items.length,
        activeProducts: items.filter(i => i.isActive).length,
        outOfStock: items.filter(i => i.stock === 0).length,
        lowStockCount: lowStock.length,
        totalPrizes: prizes.length,
        totalHashes: totalCodes,
        totalTickets: totalTickets,
        totalUsers: totalUsers
      },
      products: items,
      lowStockProducts: lowStock,
      prizes
    });
  } catch (error) {
    console.error("getInventoryStats error:", error);
    res.status(500).json({ message: "Failed to load inventory" });
  }
};
