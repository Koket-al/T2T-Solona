/**
 * SOLANA PROGRAM INITIALIZER
 * --------------------------
 * One-time / idempotent Solana deployment initialization script.
 *
 * Initializes on the active SOLANA_CLUSTER (localnet or devnet):
 *  1. ProgramConfig PDA, MintAuthority PDA, T2T SPL Mint PDA, and Treasury ATA
 *  2. Default T2T Points Conversion Pool PDA (DEFAULT_CAMPAIGN_CODE)
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { Keypair } from "@solana/web3.js";
import {
  POINTS_PER_TOKEN,
  ensureCampaignOnChain,
  ensureTokenMetadataOnChain,
  getAdminKeypair,
  getDefaultCampaignCode,
  getProgramOverview,
  getSolanaCluster,
  getSolanaRpcUrl,
  initializeProgramOnChain,
} from "../utils/solanaService.js";

/**
 * Ensures the reward signer keypair JSON exists on disk, generating one if missing.
 */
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

  const defaultPool = getDefaultCampaignCode();
  const poolRes = await ensureCampaignOnChain({
    campaignCode: defaultPool,
    name: "T2T Points Conversion",
    defaultRewardPoints: POINTS_PER_TOKEN,
    maxTotalTokens: 0,
  });
  if (poolRes.alreadyInitialized) {
    console.log(`✅ Conversion pool already exists (${poolRes.campaignPda.toBase58()})`);
  } else {
    console.log(`✅ Conversion pool initialized! Tx: ${poolRes.txSignature}`);
    if (poolRes.explorerUrl) console.log(`   Explorer: ${poolRes.explorerUrl}`);
  }

  const metaRes = await ensureTokenMetadataOnChain();
  if (metaRes.alreadyExists) {
    console.log(`✅ Token Metadata already exists (${metaRes.metadataPda})`);
  } else if (metaRes.skipped) {
    console.log(`ℹ️  Token Metadata skipped (${metaRes.reason})`);
  } else {
    console.log(`✅ Token Metadata created (T2T)! Tx: ${metaRes.txSignature}`);
    console.log(`   Metadata PDA: ${metaRes.metadataPda}`);
    if (metaRes.explorerUrl) console.log(`   Explorer: ${metaRes.explorerUrl}`);
  }

  const overview = await getProgramOverview();
  console.log("\n📋 On-Chain Program Summary:");
  console.log(`   Program ID:      ${overview.programId}`);
  console.log(`   T2T SPL Mint:    ${overview.mintAddress}`);
  console.log(`   Mint Authority:  ${overview.mintAuthorityPda} (PDA)`);
  console.log(`   Treasury ATA:    ${overview.treasuryTokenAccount}`);
  console.log(`   Points/Token:    ${overview.pointsPerToken}`);
  console.log(`\nSet in .env / frontend/.env:\nT2T_MINT_ADDRESS=${overview.mintAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Solana initialization failed:", err.message);
    process.exit(1);
  });
