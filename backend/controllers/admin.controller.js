import QrCode from "../models/QrCode.js";
import { User } from "../models/user.model.js";
import MarketplaceItem from "../models/MarketplaceItem.js";
import Order from "../models/Order.js";
import LotteryPrize from "../models/LotteryPrize.js";
import LotteryTicket from "../models/LotteryTicket.js";
import Campaign from "../models/Campaign.js";
import RewardClaim from "../models/RewardClaim.js";
import crypto from "crypto";
import {
  POINTS_PER_TOKEN,
  deriveCampaignPda,
  ensureCampaignOnChain,
  fetchCampaignOnChain,
  getExplorerAddressUrl,
  getProgramOverview,
  setCampaignStatusOnChain,
} from "../utils/solanaService.js";

/* ══════════════════════════════════════════════════════
   IMAGE VALIDATION (uploaded images stored in the DB)
   ══════════════════════════════════════════════════════ */
const MAX_IMAGE_CHARS = 700000;
const DATA_URI_PATTERN = /^data:image\/(png|jpe?g|webp|gif);base64,/;

const validateImageInput = (value) => {
  if (typeof value !== "string" || value.trim() === "") return "A product image is required.";
  if (value.startsWith("data:")) {
    if (!DATA_URI_PATTERN.test(value)) return "Unsupported image format. Use PNG, JPEG, WebP or GIF.";
    if (value.length > MAX_IMAGE_CHARS) return "Image is too large (max ~500KB after compression).";
    return null;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) return null;
  return "Image must be an uploaded file or a valid URL.";
};

/* ══════════════════════════════════════════════════════
   1. BATCH FACTORY + SOLANA CAMPAIGN REGISTRATION
   ══════════════════════════════════════════════════════ */

export const generateBatch = async (req, res) => {
  try {
    const { count, batchId, expDate, ingredients, rewardPoints } = req.body;
    const campaignCode = String(batchId || "").trim().toUpperCase();
    const parsedCount = parseInt(count, 10);

    if (!campaignCode || !Number.isFinite(parsedCount) || parsedCount <= 0 || !expDate || !ingredients) {
      return res.status(400).json({ message: "Valid batch ID, bottle count, expiry date, and ingredients are required." });
    }

    const capPoints = Number(rewardPoints) > 0 ? Math.round(Number(rewardPoints)) : 10;
    const bodyPoints = Number(rewardPoints) > 0 ? Math.round(Number(rewardPoints)) * 2 : 20;

    // Register / sync corresponding Campaign in MongoDB & on Solana
    const derived = deriveCampaignPda(campaignCode);
    let campaignDoc = await Campaign.findOne({ campaignCode });
    if (!campaignDoc) {
      campaignDoc = await Campaign.create({
        campaignCode,
        campaignIdHex: derived.campaignIdHex,
        campaignPda: derived.campaignPda.toBase58(),
        name: campaignCode.slice(0, 64),
        description: `Bottle recycling batch ${campaignCode}`,
        createdBy: req.userId,
        rewardPoints: capPoints,
        isActive: true,
      });
    }

    let onChainResult = null;
    try {
      onChainResult = await ensureCampaignOnChain({
        campaignCode,
        name: campaignDoc.name,
        defaultRewardPoints: capPoints,
        maxTotalTokens: campaignDoc.maxTotalTokens || 0,
      });
      campaignDoc.onChainInitialized = true;
      if (onChainResult.txSignature) {
        campaignDoc.initTxSignature = onChainResult.txSignature;
      }
      await campaignDoc.save();
    } catch (chainErr) {
      console.warn("⚠️ On-chain campaign init deferred:", chainErr.message);
    }

    const codes = [];
    const charset = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    for (let i = 0; i < parsedCount; i++) {
      let capHash = "";
      const randomCap = crypto.randomBytes(8);
      for (let j = 0; j < 8; j++) {
        capHash += charset[randomCap[j] % charset.length];
      }

      let bodyHash = "";
      const randomBody = crypto.randomBytes(8);
      for (let j = 0; j < 8; j++) {
        bodyHash += charset[randomBody[j] % charset.length];
      }

      codes.push({
        hash: capHash,
        rewardPoints: capPoints,
        isActive: true,
        expiresAt: new Date(expDate),
        batchNumber: campaignCode,
        mfgDate: new Date().toISOString().split("T")[0],
        expDate,
        ingredients,
        isConformityApproved: true,
        codeType: "CAP",
        companyId: req.userId,
      });

      codes.push({
        hash: bodyHash,
        rewardPoints: bodyPoints,
        isActive: true,
        expiresAt: new Date(expDate),
        batchNumber: campaignCode,
        mfgDate: new Date().toISOString().split("T")[0],
        expDate,
        ingredients,
        isConformityApproved: true,
        codeType: "BODY",
        companyId: req.userId,
      });
    }

    await QrCode.insertMany(codes);

    res.status(201).json({
      success: true,
      campaign: campaignDoc,
      onChainInitialized: campaignDoc.onChainInitialized,
      initTxSignature: onChainResult?.txSignature || null,
      message: `Done! ${parsedCount} bottle code pairs (${parsedCount * 2} codes total) have been created for campaign ${campaignCode}.`,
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
          activeUnits: { $sum: { $cond: ["$isActive", 1, 0] } },
          mfgDate: { $first: "$mfgDate" },
          expDate: { $first: "$expDate" },
          createdAt: { $first: "$createdAt" },
        },
      },
      { $sort: { createdAt: -1 } },
    ]);
    res.status(200).json({ success: true, batches });
  } catch (error) {
    res.status(500).json({ message: "Could not load the batch history" });
  }
};

export const exportBatch = async (req, res) => {
  try {
    const { batchId } = req.params;
    const codes = await QrCode.find({ batchNumber: batchId }).select("hash codeType isActive rewardPoints -_id");

    const codeList = codes
      .map((c) => `[${c.codeType}] ${c.hash} (${c.rewardPoints} pts, ${c.isActive ? "UNUSED" : "REDEEMED"})`)
      .join("\n");

    res.status(200).json({ success: true, codeList, codes });
  } catch (error) {
    res.status(500).json({ message: "Export Failed" });
  }
};

export const unlockAdminPanel = async (req, res) => {
  res.status(200).json({ success: true, message: "Admin tools are ready." });
};

/* ══════════════════════════════════════════════════════
   1b. SOLANA CAMPAIGN MANAGEMENT & ACTIVITY
   ══════════════════════════════════════════════════════ */

export const getCampaignsAdmin = async (req, res) => {
  try {
    const [campaigns, recentClaims, programOverview] = await Promise.all([
      Campaign.find().sort({ createdAt: -1 }),
      RewardClaim.find().sort({ createdAt: -1 }).limit(20).populate("user", "name email recyclerId"),
      getProgramOverview(),
    ]);

    const detailed = await Promise.all(
      campaigns.map(async (c) => {
        const [totalCodes, redeemedCodes, onChain] = await Promise.all([
          QrCode.countDocuments({ batchNumber: c.campaignCode }),
          QrCode.countDocuments({ batchNumber: c.campaignCode, isActive: false }),
          fetchCampaignOnChain(c.campaignCode),
        ]);
        return {
          ...c.toObject(),
          totalCodes,
          redeemedCodes,
          availableCodes: totalCodes - redeemedCodes,
          explorerUrl: getExplorerAddressUrl(c.campaignPda),
          onChain,
        };
      })
    );

    res.status(200).json({
      success: true,
      campaigns: detailed,
      recentClaims,
      solana: programOverview,
    });
  } catch (error) {
    console.error("getCampaignsAdmin error:", error);
    res.status(500).json({ message: "Failed to load Solana campaigns" });
  }
};

export const createCampaignAdmin = async (req, res) => {
  try {
    const { campaignCode, name, description, companyName, rewardPoints, maxTotalTokens } = req.body;
    const normalizedCode = String(campaignCode || "").trim().toUpperCase();
    if (!normalizedCode || !name) {
      return res.status(400).json({ message: "Campaign code and name are required." });
    }

    const exists = await Campaign.findOne({ campaignCode: normalizedCode });
    if (exists) {
      return res.status(409).json({ message: `Campaign "${normalizedCode}" already exists.` });
    }

    const pts = Number(rewardPoints) > 0 ? Math.round(Number(rewardPoints)) : POINTS_PER_TOKEN;
    const cap = Math.max(0, Number(maxTotalTokens) || 0);
    const derived = deriveCampaignPda(normalizedCode);

    const onChainResult = await ensureCampaignOnChain({
      campaignCode: normalizedCode,
      name: name.trim(),
      defaultRewardPoints: pts,
      maxTotalTokens: cap,
    });

    const campaign = await Campaign.create({
      campaignCode: normalizedCode,
      campaignIdHex: derived.campaignIdHex,
      campaignPda: derived.campaignPda.toBase58(),
      name: name.trim().slice(0, 64),
      description: (description || "").trim(),
      companyName: (companyName || "T2T Technologies").trim(),
      createdBy: req.userId,
      rewardPoints: pts,
      maxTotalTokens: cap,
      isActive: true,
      onChainInitialized: true,
      initTxSignature: onChainResult.txSignature,
    });

    res.status(201).json({
      success: true,
      message: `Campaign "${campaign.name}" initialized on Solana.`,
      campaign,
      txSignature: onChainResult.txSignature,
      explorerUrl: onChainResult.explorerUrl || getExplorerAddressUrl(campaign.campaignPda),
    });
  } catch (error) {
    console.error("createCampaignAdmin error:", error);
    res.status(500).json({ message: error.message || "Failed to initialize campaign" });
  }
};

export const toggleCampaignStatusAdmin = async (req, res) => {
  try {
    const { campaignCode } = req.params;
    const { isActive } = req.body;
    const normalizedCode = String(campaignCode).trim().toUpperCase();

    const campaign = await Campaign.findOne({ campaignCode: normalizedCode });
    if (!campaign) {
      return res.status(404).json({ message: "Campaign not found." });
    }

    const nextState = typeof isActive === "boolean" ? isActive : !campaign.isActive;
    let onChainResult = null;
    if (campaign.onChainInitialized) {
      onChainResult = await setCampaignStatusOnChain({
        campaignCode: normalizedCode,
        isActive: nextState,
      });
    }

    campaign.isActive = nextState;
    await campaign.save();

    res.status(200).json({
      success: true,
      message: `Campaign "${campaign.name}" is now ${nextState ? "active" : "disabled"}.`,
      campaign,
      txSignature: onChainResult?.txSignature || null,
      explorerUrl: onChainResult?.explorerUrl || null,
    });
  } catch (error) {
    console.error("toggleCampaignStatusAdmin error:", error);
    res.status(500).json({ message: error.message || "Failed to update campaign status" });
  }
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

    const isLocked = item.stock === 0 || item.soldCount > 0;
    const touchesDetails =
      name !== undefined || price !== undefined || image !== undefined || stock !== undefined;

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

    const keptOrders = await Order.countDocuments({ item: id });

    res.status(200).json({
      success: true,
      message:
        keptOrders > 0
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
    const orders = await Order.find().sort({ createdAt: -1 }).populate("buyer", "username email");
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error("getShopOrdersAdmin error:", error);
    res.status(500).json({ message: "Failed to load orders" });
  }
};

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
   4. INVENTORY & SOLANA ECOSYSTEM STATS (live)
   ══════════════════════════════════════════════════════ */

export const getInventoryStats = async (req, res) => {
  try {
    const [
      items,
      prizes,
      totalCodes,
      totalTickets,
      totalUsers,
      campaigns,
      confirmedClaimsCount,
      recentClaims,
      programOverview,
    ] = await Promise.all([
      MarketplaceItem.find().sort({ stock: 1 }),
      LotteryPrize.find().sort({ createdAt: -1 }),
      QrCode.countDocuments({}),
      LotteryTicket.countDocuments({}),
      User.countDocuments({}),
      Campaign.find().sort({ createdAt: -1 }),
      RewardClaim.countDocuments({ status: "confirmed" }),
      RewardClaim.find({ status: "confirmed" }).sort({ createdAt: -1 }).limit(10).populate("user", "name email recyclerId"),
      getProgramOverview(),
    ]);

    const lowStock = items.filter((i) => i.stock <= 10);

    res.status(200).json({
      success: true,
      summary: {
        totalProducts: items.length,
        activeProducts: items.filter((i) => i.isActive).length,
        outOfStock: items.filter((i) => i.stock === 0).length,
        lowStockCount: lowStock.length,
        totalPrizes: prizes.length,
        totalHashes: totalCodes,
        totalTickets,
        totalUsers,
        totalCampaigns: campaigns.length,
        activeCampaigns: campaigns.filter((c) => c.isActive).length,
        confirmedOnChainClaims: confirmedClaimsCount,
      },
      products: items,
      lowStockProducts: lowStock,
      prizes,
      campaigns,
      recentClaims,
      solana: programOverview,
    });
  } catch (error) {
    console.error("getInventoryStats error:", error);
    res.status(500).json({ message: "Failed to load inventory" });
  }
};
