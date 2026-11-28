import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcryptjs from "bcryptjs";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { Keypair, Connection, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";

import authRoutes from "../backend/routes/auth.route.js";
import scanRoutes from "../backend/routes/scan.routes.js";
import walletRoutes from "../backend/routes/wallet.routes.js";
import adminRoutes from "../backend/routes/admin.routes.js";
import marketplaceRoutes from "../backend/routes/marketplace.routes.js";
import lotteryRoutes from "../backend/routes/lottery.routes.js";

import { User } from "../backend/models/user.model.js";
import QrCode from "../backend/models/QrCode.js";
import RewardClaim from "../backend/models/RewardClaim.js";
import MarketplaceItem from "../backend/models/MarketplaceItem.js";
import { sanitizeInput } from "../backend/middleware/sanitizeInput.js";

import {
  closeSolanaConnection,
  deriveProgramAddresses,
  getReadOnlyProgram,
  initializeProgramOnChain,
  submitOrVerifyRewardClaim,
} from "../backend/utils/solanaService.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForValidator(rpcUrl, timeoutMs = 30000) {
  const conn = new Connection(rpcUrl, "confirmed");
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await conn.getSlot();
      return conn;
    } catch {
      await sleep(500);
    }
  }
  throw new Error("Local Solana validator did not become ready in time.");
}

async function airdrop(conn, pubkey, sol = 5) {
  const sig = await conn.requestAirdrop(pubkey, sol * LAMPORTS_PER_SOL);
  const latest = await conn.getLatestBlockhash();
  await conn.confirmTransaction({ signature: sig, ...latest }, "confirmed");
}

test("Backend API + MongoDB + Solana Anchor integration (original off-chain flows preserved)", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "t2t-backend-e2e-"));
  const ledgerDir = path.join(tmpDir, "ledger");
  const adminKpPath = path.join(tmpDir, "admin.json");
  const signerKpPath = path.join(tmpDir, "reward-signer.json");

  const adminKp = Keypair.generate();
  const signerKp = Keypair.generate();
  const phantomUserKp = Keypair.generate();

  fs.writeFileSync(adminKpPath, JSON.stringify(Array.from(adminKp.secretKey)));
  fs.writeFileSync(signerKpPath, JSON.stringify(Array.from(signerKp.secretKey)));

  const rpcPort = 18899;
  const faucetPort = 19900;
  const rpcUrl = `http://127.0.0.1:${rpcPort}`;
  const programId = "5toVKikujs4gLWcsBKmci3qjUu7khKkhPsKsPHsyf9Wx";
  const programSoPath = path.resolve(process.cwd(), "target/deploy/t2t_token.so");

  process.env.NODE_ENV = "test";
  process.env.SOLANA_CLUSTER = "localnet";
  process.env.SOLANA_RPC_URL = rpcUrl;
  process.env.SOLANA_PROGRAM_ID = programId;
  process.env.SOLANA_ADMIN_KEYPAIR = adminKpPath;
  process.env.SOLANA_REWARD_SIGNER_KEYPAIR = signerKpPath;
  process.env.JWT_SECRET = "test-jwt-secret-local";
  process.env.DEFAULT_CAMPAIGN_CODE = "T2T-POINTS-CONVERSION";

  const validator = spawn(
    "solana-test-validator",
    [
      "--reset",
      "--quiet",
      "--ledger",
      ledgerDir,
      "--rpc-port",
      String(rpcPort),
      "--faucet-port",
      String(faucetPort),
      "--bpf-program",
      programId,
      programSoPath,
    ],
    { stdio: "ignore" }
  );

  const dbName = `t2t_test_${Date.now()}`;
  let server;
  let baseUrl;
  let conn;

  try {
    conn = await waitForValidator(rpcUrl);
    await Promise.all([
      airdrop(conn, adminKp.publicKey, 10),
      airdrop(conn, signerKp.publicKey, 10),
    ]);

    await initializeProgramOnChain();
    await mongoose.connect(`mongodb://127.0.0.1:27017/${dbName}`);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(sanitizeInput);
    app.use("/api/auth", authRoutes);
    app.use("/api/rewards", scanRoutes);
    app.use("/api/wallet", walletRoutes);
    app.use("/api/admin", adminRoutes);
    app.use("/api/marketplace", marketplaceRoutes);
    app.use("/api/lottery", lotteryRoutes);

    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const adminUser = await User.create({
      email: "e2eadmin@t2t.eco",
      password: "hashed-placeholder",
      name: "E2E Admin",
      role: "admin",
      isVerified: true,
    });
    const customerUser = await User.create({
      email: "e2euser@t2t.eco",
      password: "hashed-placeholder",
      name: "E2E Customer",
      role: "user",
      isVerified: true,
      points: 90,
    });

    const adminToken = jwt.sign({ userId: adminUser._id }, process.env.JWT_SECRET);
    const userToken = jwt.sign({ userId: customerUser._id }, process.env.JWT_SECRET);

    const apiCall = async (route, method = "GET", body = null, token = userToken) => {
      const res = await fetch(`${baseUrl}${route}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      return { status: res.status, data };
    };

    await t.test("Admin generates bottle codes purely off-chain in MongoDB", async () => {
      const res = await apiCall(
        "/api/admin/generate-batch",
        "POST",
        {
          count: 2,
          batchId: "COKE-OFFCHAIN-01",
          expDate: "2028-01-01",
          ingredients: "Pure Water",
        },
        adminToken
      );
      assert.equal(res.status, 201);
      assert.equal(res.data.success, true);

      const capCount = await QrCode.countDocuments({ batchNumber: "COKE-OFFCHAIN-01", codeType: "CAP" });
      const bodyCount = await QrCode.countDocuments({ batchNumber: "COKE-OFFCHAIN-01", codeType: "BODY" });
      assert.equal(capCount, 2);
      assert.equal(bodyCount, 2);
    });

    await t.test("Customer redeems 8-digit cap code for points (off-chain) & duplicate fails", async () => {
      const cap = await QrCode.findOne({ batchNumber: "COKE-OFFCHAIN-01", codeType: "CAP", isActive: true });
      assert.ok(cap);

      const scanRes = await apiCall("/api/rewards/scan", "POST", { hash: cap.hash });
      assert.equal(scanRes.status, 200);
      assert.equal(scanRes.data.pointsAdded, 10);

      const dupRes = await apiCall("/api/rewards/scan", "POST", { hash: cap.hash });
      assert.equal(dupRes.status, 400);
    });

    await t.test("Customer links Phantom wallet via signed Ed25519 challenge", async () => {
      const walletAddress = phantomUserKp.publicKey.toBase58();
      const ch = await apiCall("/api/wallet/challenge", "POST", { walletAddress });
      assert.equal(ch.status, 200);

      const sigBytes = nacl.sign.detached(
        new TextEncoder().encode(ch.data.message),
        phantomUserKp.secretKey
      );
      const link = await apiCall("/api/wallet/link", "POST", {
        walletAddress,
        signature: bs58.encode(sigBytes),
      });
      assert.equal(link.status, 200);
      assert.equal(link.data.walletAddress, walletAddress);
    });

    await t.test("Customer converts 100 points -> Anchor mints 1 T2T SPL token to Phantom", async () => {
      const conv = await apiCall("/api/wallet/convert", "POST");
      assert.equal(conv.status, 200);
      assert.equal(conv.data.tokensEarned, 1);
      assert.equal(conv.data.newPoints, 0);
      assert.equal(conv.data.destination, "phantom");
      assert.ok(conv.data.txHash);

      const { mintPda } = deriveProgramAddresses();
      const ata = getAssociatedTokenAddressSync(mintPda, phantomUserKp.publicKey);
      const ataInfo = await getAccount(conn, ata);
      assert.equal(ataInfo.amount, 1_000_000_000n);

      // Retry safety check
      const claimDoc = await RewardClaim.findOne({ user: customerUser._id });
      const retry = await submitOrVerifyRewardClaim(claimDoc);
      assert.equal(retry.alreadyProcessed, true);
      const ataAfter = await getAccount(conn, ata);
      assert.equal(ataAfter.amount, 1_000_000_000n);
    });

    await t.test("Custodial user (no Phantom) converts 100 points to Treasury ATA + unlocks shop", async () => {
      const custodialUser = await User.create({
        email: "custodial@t2t.eco",
        password: "hashed-placeholder",
        name: "Custodial User",
        role: "user",
        isVerified: true,
        points: 100,
      });
      const custodialToken = jwt.sign({ userId: custodialUser._id }, process.env.JWT_SECRET);

      const convRes = await apiCall("/api/wallet/convert", "POST", null, custodialToken);
      assert.equal(convRes.status, 200);
      assert.equal(convRes.data.destination, "treasury");
      assert.equal(convRes.data.newTokenBalance, 1);

      const { treasuryTokenAccount } = deriveProgramAddresses();
      const treasuryInfo = await getAccount(conn, treasuryTokenAccount);
      assert.equal(treasuryInfo.amount, 1_000_000_000n);

      const shopRes = await apiCall("/api/marketplace/items", "GET", null, custodialToken);
      assert.equal(shopRes.status, 200);
      assert.equal(shopRes.data.hasAccess, true);

      const lotteryRes = await apiCall("/api/lottery/items", "GET", null, custodialToken);
      assert.equal(lotteryRes.status, 200);
      assert.equal(lotteryRes.data.hasAccess, true);
    });

    await t.test("Admin controls points-to-T2T conversion rate and non-admin is blocked", async () => {
      const deniedRes = await apiCall("/api/admin/conversion-rate", "PUT", { pointsPerToken: 10 }, userToken);
      assert.equal(deniedRes.status, 403);

      const updateRes = await apiCall("/api/admin/conversion-rate", "PUT", { pointsPerToken: 10 }, adminToken);
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.data.pointsPerToken, 10);
      assert.equal(updateRes.data.syncedOnChain, true);

      const rateRes = await apiCall("/api/rewards/conversion-rate", "GET", null, userToken);
      assert.equal(rateRes.status, 200);
      assert.equal(rateRes.data.pointsPerToken, 10);

      const onChainProg = getReadOnlyProgram();
      const { configPda } = deriveProgramAddresses();
      const onChainCfg = await onChainProg.account.programConfig.fetch(configPda);
      assert.equal(onChainCfg.pointsPerToken.toNumber(), 10);

      const fastUser = await User.create({
        email: "fastrate@t2t.eco",
        password: "hashed-placeholder",
        name: "Fast Rate User",
        role: "user",
        isVerified: true,
        points: 10,
      });
      const fastToken = jwt.sign({ userId: fastUser._id }, process.env.JWT_SECRET);
      const convRes = await apiCall("/api/wallet/convert", "POST", null, fastToken);
      assert.equal(convRes.status, 200);
      assert.equal(convRes.data.tokensEarned, 1);
      assert.equal(convRes.data.pointsPerToken, 10);

      await apiCall("/api/admin/conversion-rate", "PUT", { pointsPerToken: 100 }, adminToken);
    });

    await t.test("Security guards: NoSQL injection, atomic double-spend, Smart Bin preservation, and auth rate limits", async () => {
      // 1. Smart Bin BODY behavior intentionally preserved
      const bodyQr = await QrCode.findOne({ batchNumber: "COKE-OFFCHAIN-01", codeType: "BODY", isActive: true });
      assert.ok(bodyQr);
      const noBin = await apiCall("/api/rewards/scan", "POST", { hash: bodyQr.hash });
      assert.equal(noBin.status, 403);
      const withBin = await apiCall("/api/rewards/scan", "POST", { hash: bodyQr.hash, isAiVerified: true });
      assert.equal(withBin.status, 200);

      // 2. NoSQL operator injection rejected cleanly without 500
      const injVerify = await apiCall("/api/auth/verify-email", "POST", { code: { $ne: null } });
      assert.equal(injVerify.status, 400);
      const injScan = await apiCall("/api/rewards/scan", "POST", { hash: { $gt: "" } });
      assert.equal(injScan.status, 400);

      // 3. Concurrent marketplace purchase cannot double-spend balance
      const item = await MarketplaceItem.create({
        name: "Concurrent Test Bottle",
        price: 2,
        image: "https://example.com/item.png",
        stock: 5,
        isActive: true,
      });
      const buyer = await User.create({
        email: "racebuyer@t2t.eco",
        password: "hashed-placeholder",
        name: "Race Buyer",
        role: "user",
        isVerified: true,
        tokenBalance: 2,
      });
      const buyerToken = jwt.sign({ userId: buyer._id }, process.env.JWT_SECRET);

      const [buy1, buy2] = await Promise.all([
        apiCall("/api/marketplace/purchase", "POST", { itemId: item._id.toString(), fulfilment: "pickup" }, buyerToken),
        apiCall("/api/marketplace/purchase", "POST", { itemId: item._id.toString(), fulfilment: "pickup" }, buyerToken),
      ]);
      const statuses = [buy1.status, buy2.status].sort();
      assert.deepEqual(statuses, [200, 400]);

      const reloadedBuyer = await User.findById(buyer._id);
      const reloadedItem = await MarketplaceItem.findById(item._id);
      assert.equal(reloadedBuyer.tokenBalance, 0);
      assert.equal(reloadedItem.stock, 4);

      // 4. Unverified login check + verify-email issues JWT + successful login flow
      const unverifiedHash = await bcryptjs.hash("Secret123!", 10);
      await User.create({
        email: "verifyflow@t2t.eco",
        password: unverifiedHash,
        name: "Verify Flow User",
        isVerified: false,
        verificationToken: "654321",
        verificationTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });

      const badPwUnverified = await apiCall("/api/auth/login", "POST", { email: "verifyflow@t2t.eco", password: "WrongPassword!" });
      assert.equal(badPwUnverified.status, 400);
      assert.equal(badPwUnverified.data.needsVerification, undefined);

      const goodPwUnverified = await apiCall("/api/auth/login", "POST", { email: "verifyflow@t2t.eco", password: "Secret123!" });
      assert.equal(goodPwUnverified.status, 400);
      assert.equal(goodPwUnverified.data.needsVerification, true);

      const verifiedRes = await apiCall("/api/auth/verify-email", "POST", { code: "654321" });
      assert.equal(verifiedRes.status, 200);
      assert.ok(verifiedRes.data.token);

      const loginOk = await apiCall("/api/auth/login", "POST", { email: "verifyflow@t2t.eco", password: "Secret123!" });
      assert.equal(loginOk.status, 200);
      assert.ok(loginOk.data.token);

      // 5. Login & Signup rate limits enforce 429 after 10 failed attempts (badPwUnverified used 1 + goodPwUnverified used 1 = 2; 8 more = 10, 11th = 429)
      for (let i = 0; i < 8; i += 1) {
        await apiCall("/api/auth/login", "POST", { email: "nobody@t2t.eco", password: "wrongpassword" });
      }
      const blockedLogin = await apiCall("/api/auth/login", "POST", { email: "nobody@t2t.eco", password: "wrongpassword" });
      assert.equal(blockedLogin.status, 429);

      for (let i = 0; i < 10; i += 1) {
        await apiCall("/api/auth/signup", "POST", { email: "bad-email", password: "123", name: "x" });
      }
      const blockedSignup = await apiCall("/api/auth/signup", "POST", { email: "bad-email", password: "123", name: "x" });
      assert.equal(blockedSignup.status, 429);
    });
  } finally {
    await closeSolanaConnection();
    if (conn?._rpcWebSocket) {
      try {
        conn._rpcWebSocket.autoReconnect = false;
        await conn._rpcWebSocket.close();
      } catch {}
    }
    if (server) await new Promise((r) => server.close(r));
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase().catch(() => {});
      await mongoose.disconnect().catch(() => {});
    }
    validator.kill("SIGKILL");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
