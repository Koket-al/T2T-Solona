/**
 * SOLANA PROGRAM & CAMPAIGN INITIALIZER
 * -------------------------------------
 * One-time / idempotent Solana deployment initialization script.
 *
 * Initializes on the active SOLANA_CLUSTER (localnet or devnet):
 *  1. ProgramConfig PDA, MintAuthority PDA, CODA/T2T SPL Mint PDA, and Treasury ATA
 *  2. Default Hackathon Recycling Campaign PDA (DEFAULT_CAMPAIGN_CODE)
 *
 * Idempotent: safe to run multiple times without overwriting existing state.
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { Keypair } from "@solana/web3.js";
import {
  POINTS_PER_TOKEN,
  ensureCampaignOnChain,
  getAdminKeypair,
  getDefaultCampaignCode,
  getProgramOverview,
  getSolanaCluster,
  getSolanaRpcUrl,
  initializeProgramOnChain,
} from "../utils/solanaService.js";

function ensureRewardSignerKeypairFile() {
  const target = process.env.SOLANA_REWARD_SIGNER_KEYPAIR || "./backend/keypairs/reward-signer.json";
  const resolved = path.isAbsolute(target)
    ? target
    : path.resolve(process.cwd(), target);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  if (!fs.existsSync(resolved)) {
    const kp = Keypair.generate();
    fs.writeFileSync(resolved, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
    console.log(`🔑 Generated backend reward-signer keypair: ${kp.publicKey.toBase58()} (saved to ${target})`);
    return kp.publicKey.toBase58();
  }
  const secret = JSON.parse(fs.readFileSync(resolved, "utf8"));
  const kp = Keypair.fromSecretKey(Uint8Array.from(secret));
  return kp.publicKey.toBase58();
}

async function main() {
  console.log(`🌐 Solana Cluster: ${getSolanaCluster()} (${getSolanaRpcUrl()})`);
  const rewardSignerPubkey = ensureRewardSignerKeypairFile();
  const adminKp = getAdminKeypair();
  if (!adminKp) {
    throw new Error("Admin keypair not found. Set SOLANA_ADMIN_KEYPAIR or run solana-keygen new.");
  }
  console.log(`🛡️  Admin Authority: ${adminKp.publicKey.toBase58()}`);
  console.log(`✍️  Reward Signer:   ${rewardSignerPubkey}`);

  const initRes = await initializeProgramOnChain();
  if (initRes.alreadyInitialized) {
    console.log(`✅ ProgramConfig already initialized (${initRes.configPda})`);
  } else {
    console.log(`✅ ProgramConfig initialized! Tx: ${initRes.txSignature}`);
    if (initRes.explorerUrl) console.log(`   Explorer: ${initRes.explorerUrl}`);
  }

  const defaultCampaign = getDefaultCampaignCode();
  const campRes = await ensureCampaignOnChain({
    campaignCode: defaultCampaign,
    name: "T2T Bottle Recycling 2026",
    defaultRewardPoints: POINTS_PER_TOKEN,
    maxTotalTokens: 0,
  });
  if (campRes.alreadyInitialized) {
    console.log(`✅ Default Campaign already exists (${campRes.campaignPda.toBase58()})`);
  } else {
    console.log(`✅ Default Campaign initialized! Tx: ${campRes.txSignature}`);
    if (campRes.explorerUrl) console.log(`   Explorer: ${campRes.explorerUrl}`);
  }

  const overview = await getProgramOverview();
  console.log("\n📋 On-Chain Program Summary:");
  console.log(`   Program ID:      ${overview.programId}`);
  console.log(`   T2T/CODA Mint:   ${overview.mintAddress}`);
  console.log(`   Mint Authority:  ${overview.mintAuthorityPda} (PDA)`);
  console.log(`   Treasury ATA:    ${overview.treasuryTokenAccount}`);
  console.log(`   Points/Token:    ${overview.pointsPerToken}`);
  console.log(`\nSet in .env / frontend/.env:\nT2T_MINT_ADDRESS=${overview.mintAddress}\nVITE_T2T_MINT_ADDRESS=${overview.mintAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Solana initialization failed:", err.message);
    process.exit(1);
  });

