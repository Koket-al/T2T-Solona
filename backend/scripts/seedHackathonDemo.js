/**
 * HACKATHON DEMO SEED SCRIPT
 * --------------------------
 * Creates reliable demo data in MongoDB (synced with Solana Campaign PDA):
 *  - Demo Admin account (admin@t2t.eco / DemoAdmin123!)
 *  - Demo Customer account (demo@t2t.eco / DemoUser123!)
 *  - Sample Recycling Campaign (DEFAULT_CAMPAIGN_CODE, 100 points = 1 T2T per QR)
 *  - 6 unused demo QR codes + PNG files in codes-to-print/demo/
 *  - Sample Shop item & Lottery prize (if none exist)
 */

import "dotenv/config";
import bcryptjs from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import QRCode from "qrcode";

import { User } from "../models/user.model.js";
import Campaign from "../models/Campaign.js";
import QrCode from "../models/QrCode.js";
import MarketplaceItem from "../models/MarketplaceItem.js";
import LotteryPrize from "../models/LotteryPrize.js";
import {
  POINTS_PER_TOKEN,
  deriveCampaignPda,
  ensureCampaignOnChain,
  getDefaultCampaignCode,
} from "../utils/solanaService.js";

const DEMO_DIR = path.resolve(process.cwd(), "codes-to-print", "demo");

function generateShortCode(prefix = "T2T") {
  const charset = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(5);
  let suffix = "";
  for (let i = 0; i < 5; i++) suffix += charset[bytes[i] % charset.length];
  return `${prefix}${suffix}`;
}

async function seed() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required in .env");
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log("✅ Connected to MongoDB");

  const hashedAdminPw = await bcryptjs.hash("DemoAdmin123!", 10);
  const hashedUserPw = await bcryptjs.hash("DemoUser123!", 10);

  const adminUser = await User.findOneAndUpdate(
    { email: "admin@t2t.eco" },
    {
      $setOnInsert: {
        email: "admin@t2t.eco",
        password: hashedAdminPw,
        name: "T2T Campaign Admin",
        role: "admin",
        isVerified: true,
        recyclerId: "T2T-ADMIN",
      },
    },
    { upsert: true, new: true }
  );

  const demoUser = await User.findOneAndUpdate(
    { email: "demo@t2t.eco" },
    {
      $setOnInsert: {
        email: "demo@t2t.eco",
        password: hashedUserPw,
        name: "Demo Recycler",
        role: "user",
        isVerified: true,
        recyclerId: "T2T-2026",
        points: 200,
        tokenBalance: 5,
      },
    },
    { upsert: true, new: true }
  );

  const campaignCode = getDefaultCampaignCode();
  const derived = deriveCampaignPda(campaignCode);

  let campaign = await Campaign.findOne({ campaignCode });
  if (!campaign) {
    campaign = await Campaign.create({
      campaignCode,
      campaignIdHex: derived.campaignIdHex,
      campaignPda: derived.campaignPda.toBase58(),
      name: "T2T Bottle Recycling 2026",
      description:
        "Scan an official T2T bottle QR code with Phantom connected to earn 1 T2T (CODA) SPL token on Solana Devnet.",
      companyName: "T2T Technologies Ethiopia",
      createdBy: adminUser._id,
      rewardPoints: POINTS_PER_TOKEN,
      maxTotalTokens: 0,
      isActive: true,
    });
  }

  try {
    const res = await ensureCampaignOnChain({
      campaignCode,
      name: campaign.name,
      defaultRewardPoints: POINTS_PER_TOKEN,
      maxTotalTokens: 0,
    });
    campaign.onChainInitialized = true;
    if (res.txSignature) campaign.initTxSignature = res.txSignature;
    await campaign.save();
    console.log(`✅ Campaign synced on Solana: ${campaign.campaignPda}`);
  } catch (err) {
    console.warn(`⚠️ Could not sync campaign on-chain yet (${err.message})`);
  }

  // Ensure at least 6 unused CAP codes exist for the demo campaign
  const existingUnused = await QrCode.find({ batchNumber: campaignCode, isActive: true, codeType: "CAP" });
  const createdCodes = [];
  if (existingUnused.length < 6) {
    fs.mkdirSync(DEMO_DIR, { recursive: true });
    const needed = 6 - existingUnused.length;
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 2);

    for (let i = 0; i < needed; i++) {
      const capCode = generateShortCode("CAP");
      await QrCode.create({
        hash: capCode,
        codeType: "CAP",
        companyId: adminUser._id,
        rewardPoints: POINTS_PER_TOKEN, // 100 points = 1 T2T/CODA instant reward
        expiresAt: expiry,
        isActive: true,
        batchNumber: campaignCode,
        mfgDate: "2026-11-01",
        expDate: "2028-11-01",
        ingredients: "Carbonated Water, Natural Botanicals, Cane Sugar",
        isConformityApproved: true,
      });
      await QRCode.toFile(path.join(DEMO_DIR, `${capCode}.png`), capCode);
      createdCodes.push(capCode);
    }
  }

  const allUnused = await QrCode.find({ batchNumber: campaignCode, isActive: true }).select("hash codeType rewardPoints");

  // Ensure sample shop item & lottery prize exist for demo completeness
  if ((await MarketplaceItem.countDocuments()) === 0) {
    await MarketplaceItem.create({
      name: "T2T Eco Tote Bag",
      price: 2,
      stock: 25,
      pickupLocation: "T2T Recycling Hub — Bole, Addis Ababa",
      deliveryFee: 1,
      image: "https://images.unsplash.com/photo-1597484661643-2f5fef640dd1?w=600&auto=format&fit=crop",
    });
  }
  if ((await LotteryPrize.countDocuments()) === 0) {
    await LotteryPrize.create({
      name: "Electric Eco Scooter",
      ticketPrice: 2,
      image: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=600&auto=format&fit=crop",
    });
  }

  console.log("\n🎉 Demo Environment Seeded!");
  console.log(`   Admin login:    admin@t2t.eco / DemoAdmin123!`);
  console.log(`   Customer login: demo@t2t.eco  / DemoUser123! (${demoUser.recyclerId})`);
  console.log(`   Campaign:       ${campaignCode} (PDA: ${campaign.campaignPda})`);
  console.log(`   Unused QR codes ready for demo (${allUnused.length}):`);
  for (const c of allUnused.slice(0, 8)) {
    console.log(`     - [${c.codeType}] ${c.hash} (${c.rewardPoints} pts = ${c.rewardPoints / 100} T2T)`);
  }
  if (createdCodes.length > 0) {
    console.log(`   QR PNGs written to: ${DEMO_DIR}`);
  }

  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("❌ Demo seed error:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

