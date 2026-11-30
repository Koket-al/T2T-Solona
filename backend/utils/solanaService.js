/**
 * Solana & Anchor service for T2T SPL token minting, PDA derivation,
 * and on-chain campaign/config management.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import anchor from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  PublicKey,
  SYSVAR_RENT_PUBKEY,
  SystemProgram,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import nacl from "tweetnacl";
import bs58 from "bs58";

const { AnchorProvider, BN, Program, Wallet } = anchor;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IDL_PATH = path.resolve(__dirname, "..", "idl", "t2t_token.json");
const idl = JSON.parse(fs.readFileSync(IDL_PATH, "utf8"));

export const TOKEN_DECIMALS = 9;
export const POINTS_PER_TOKEN = 100;
export const BASE_UNITS_PER_POINT = 10_000_000n; // 10^9 / 100
export const BASE_UNITS_PER_TOKEN = 1_000_000_000n; // 10^9
export const TOKEN_SYMBOL = "T2T";
export const TOKEN_NAME = "T2T";
export const TOKEN_METADATA_URI =
  process.env.T2T_METADATA_URI ||
  "https://raw.githubusercontent.com/Koket-al/T2T-Solona/main/token-metadata.json";
export const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
);

export function getSolanaCluster() {
  const cluster = (process.env.SOLANA_CLUSTER || "devnet").toLowerCase();
  if (cluster === "mainnet" || cluster === "mainnet-beta") {
    throw new Error("Mainnet is disabled. Only localnet or devnet is permitted.");
  }
  return cluster === "localnet" ? "localnet" : "devnet";
}

export function getSolanaRpcUrl() {
  if (process.env.SOLANA_RPC_URL) return process.env.SOLANA_RPC_URL;
  return getSolanaCluster() === "localnet"
    ? "http://127.0.0.1:8899"
    : "https://api.devnet.solana.com";
}

export function getProgramId() {
  return new PublicKey(process.env.SOLANA_PROGRAM_ID || idl.address);
}

export function getDefaultCampaignCode() {
  return (process.env.DEFAULT_CAMPAIGN_CODE || "T2T-POINTS-CONVERSION").toUpperCase();
}

export function getExplorerTxUrl(signature) {
  if (!signature) return null;
  const cluster = getSolanaCluster();
  if (cluster === "localnet") {
    return `https://explorer.solana.com/tx/${signature}?cluster=custom&customUrl=${encodeURIComponent(getSolanaRpcUrl())}`;
  }
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function getExplorerAddressUrl(address) {
  if (!address) return null;
  const cluster = getSolanaCluster();
  if (cluster === "localnet") {
    return `https://explorer.solana.com/address/${address}?cluster=custom&customUrl=${encodeURIComponent(getSolanaRpcUrl())}`;
  }
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}

export function sha256Bytes(input) {
  return crypto.createHash("sha256").update(input).digest();
}

export function pointsToBaseUnits(points) {
  const numericPoints = Math.floor(Number(points));
  if (!Number.isFinite(numericPoints) || numericPoints <= 0) {
    throw new Error("Points must be a positive integer.");
  }
  return BigInt(numericPoints) * BASE_UNITS_PER_POINT;
}

export function baseUnitsToTokens(baseUnits) {
  const big = BigInt(baseUnits);
  return Number(big) / Number(BASE_UNITS_PER_TOKEN);
}

export function deriveProgramAddresses() {
  const programId = getProgramId();
  const [configPda] = PublicKey.findProgramAddressSync([Buffer.from("config")], programId);
  const [mintAuthorityPda] = PublicKey.findProgramAddressSync([Buffer.from("mint_authority")], programId);
  const [mintPda] = PublicKey.findProgramAddressSync([Buffer.from("t2t_mint")], programId);
  const treasuryTokenAccount = getAssociatedTokenAddressSync(mintPda, configPda, true);
  const [metadataPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("metadata"), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mintPda.toBuffer()],
    TOKEN_METADATA_PROGRAM_ID
  );

  return {
    programId,
    configPda,
    mintAuthorityPda,
    mintPda,
    treasuryTokenAccount,
    metadataPda,
  };
}

export function deriveCampaignPda(campaignCode) {
  const normalized = String(campaignCode).trim().toUpperCase();
  const campaignIdBuf = sha256Bytes(normalized);
  const [campaignPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("campaign"), campaignIdBuf],
    getProgramId()
  );
  return {
    campaignCode: normalized,
    campaignIdBuf,
    campaignIdBytes: Array.from(campaignIdBuf),
    campaignIdHex: campaignIdBuf.toString("hex"),
    campaignPda,
  };
}

export function deriveClaimReceiptPda(campaignPda, claimKey) {
  const claimIdBuf = sha256Bytes(claimKey);
  const [claimReceiptPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("claim_receipt"), campaignPda.toBuffer(), claimIdBuf],
    getProgramId()
  );
  return {
    claimIdBuf,
    claimIdBytes: Array.from(claimIdBuf),
    claimIdHex: claimIdBuf.toString("hex"),
    claimReceiptPda,
  };
}

function tryParseInlineKeypair(candidate) {
  if (!candidate || typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("[")) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(trimmed)));
  }

  // Raw base58 private key pasted into an env var (avoid confusing with file paths containing / or .json)
  if (!trimmed.includes("/") && !trimmed.includes("\\") && !trimmed.endsWith(".json")) {
    try {
      const decoded = bs58.decode(trimmed);
      if (decoded.length === 64) {
        return Keypair.fromSecretKey(decoded);
      }
    } catch {
      return null;
    }
  }

  return null;
}

function parseKeypairInput(rawSecret, filePath) {
  const fromRaw = tryParseInlineKeypair(rawSecret);
  if (fromRaw) return fromRaw;

  const fromEnvAsSecret = tryParseInlineKeypair(filePath);
  if (fromEnvAsSecret) return fromEnvAsSecret;

  if (filePath && filePath.trim()) {
    const expanded = filePath.trim().replace(/^~/, process.env.HOME || "");
    const resolved = path.isAbsolute(expanded)
      ? expanded
      : path.resolve(process.cwd(), expanded);
    if (!fs.existsSync(resolved)) {
      return null;
    }
    const secret = JSON.parse(fs.readFileSync(resolved, "utf8"));
    return Keypair.fromSecretKey(Uint8Array.from(secret));
  }
  return null;
}

export function getRewardSignerKeypair() {
  const kp = parseKeypairInput(
    process.env.SOLANA_REWARD_SIGNER_SECRET,
    process.env.SOLANA_REWARD_SIGNER_KEYPAIR || "./backend/keypairs/reward-signer.json"
  );
  if (!kp) {
    throw new Error(
      "Solana reward signer keypair is not configured. Set SOLANA_REWARD_SIGNER_KEYPAIR or SOLANA_REWARD_SIGNER_SECRET."
    );
  }
  return kp;
}

export function getAdminKeypair() {
  const kp = parseKeypairInput(
    process.env.SOLANA_ADMIN_SECRET,
    process.env.SOLANA_ADMIN_KEYPAIR || "~/.config/solana/id.json"
  );
  return kp;
}

let cachedConnection = null;
let cachedRpcUrl = null;

export function getConnection() {
  const rpcUrl = getSolanaRpcUrl();
  if (!cachedConnection || cachedRpcUrl !== rpcUrl) {
    cachedConnection = new Connection(rpcUrl, "confirmed");
    cachedRpcUrl = rpcUrl;
  }
  return cachedConnection;
}

export async function closeSolanaConnection() {
  if (cachedConnection?._rpcWebSocket) {
    try {
      cachedConnection._rpcWebSocket.autoReconnect = false;
      await cachedConnection._rpcWebSocket.close();
    } catch {
      // Ignore close errors during teardown
    }
  }
  cachedConnection = null;
  cachedRpcUrl = null;
}

export function getReadOnlyProgram() {
  const connection = getConnection();
  const dummyWallet = new Wallet(Keypair.generate());
  const provider = new AnchorProvider(connection, dummyWallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  const effectiveIdl = { ...idl, address: getProgramId().toBase58() };
  return new Program(effectiveIdl, provider);
}

export function getSignedProgram(keypair) {
  const connection = getConnection();
  const provider = new AnchorProvider(connection, new Wallet(keypair), {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  const effectiveIdl = { ...idl, address: getProgramId().toBase58() };
  return new Program(effectiveIdl, provider);
}

export function isValidSolanaAddress(address) {
  if (!address || typeof address !== "string") return false;
  try {
    const pk = new PublicKey(address.trim());
    return PublicKey.isOnCurve(pk.toBytes());
  } catch {
    return false;
  }
}

export function buildWalletLinkMessage({ userId, walletAddress, nonce }) {
  return [
    "T2T Technologies — Solana Wallet Verification",
    `Account: ${userId}`,
    `Wallet: ${walletAddress}`,
    `Cluster: ${getSolanaCluster()}`,
    `Nonce: ${nonce}`,
  ].join("\n");
}

export function verifyWalletSignature({ userId, walletAddress, nonce, signatureBase58 }) {
  const pubkey = new PublicKey(walletAddress);
  const message = buildWalletLinkMessage({ userId, walletAddress: pubkey.toBase58(), nonce });
  const messageBytes = new TextEncoder().encode(message);
  const sigBytes = bs58.decode(signatureBase58);
  return nacl.sign.detached.verify(messageBytes, sigBytes, pubkey.toBytes());
}

export async function getWalletOnChainBalances(walletAddress) {
  const connection = getConnection();
  const owner = new PublicKey(walletAddress);
  const { mintPda } = deriveProgramAddresses();
  const mintAddress = process.env.T2T_MINT_ADDRESS
    ? new PublicKey(process.env.T2T_MINT_ADDRESS)
    : mintPda;

  const ata = getAssociatedTokenAddressSync(mintAddress, owner, true);
  const [lamports, tokenAccountResult] = await Promise.all([
    connection.getBalance(owner, "confirmed"),
    getAccount(connection, ata, "confirmed").catch(() => null),
  ]);

  const rawAmount = tokenAccountResult ? tokenAccountResult.amount : 0n;

  return {
    walletAddress: owner.toBase58(),
    ataAddress: ata.toBase58(),
    mintAddress: mintAddress.toBase58(),
    solBalance: lamports / 1_000_000_000,
    tokenBalance: baseUnitsToTokens(rawAmount),
    tokenBalanceRaw: rawAmount.toString(),
    ataExists: Boolean(tokenAccountResult),
  };
}

export async function getProgramOverview() {
  const { programId, configPda, mintAuthorityPda, mintPda, treasuryTokenAccount } =
    deriveProgramAddresses();
  const connection = getConnection();
  const program = getReadOnlyProgram();

  try {
    const [config, mintInfo, treasuryAcct] = await Promise.all([
      program.account.programConfig.fetchNullable(configPda),
      getMint(connection, mintPda, "confirmed").catch(() => null),
      getAccount(connection, treasuryTokenAccount, "confirmed").catch(() => null),
    ]);

    return {
      cluster: getSolanaCluster(),
      rpcUrl: getSolanaRpcUrl(),
      programId: programId.toBase58(),
      configPda: configPda.toBase58(),
      mintAuthorityPda: mintAuthorityPda.toBase58(),
      mintAddress: mintPda.toBase58(),
      treasuryTokenAccount: treasuryTokenAccount.toBase58(),
      explorerProgramUrl: getExplorerAddressUrl(programId.toBase58()),
      explorerMintUrl: getExplorerAddressUrl(mintPda.toBase58()),
      initialized: Boolean(config),
      decimals: config?.decimals ?? TOKEN_DECIMALS,
      pointsPerToken: config?.pointsPerToken?.toNumber() ?? POINTS_PER_TOKEN,
      paused: config?.paused ?? false,
      admin: config?.admin?.toBase58() ?? null,
      rewardSigner: config?.rewardSigner?.toBase58() ?? null,
      totalMinted: config ? baseUnitsToTokens(config.totalMinted.toString()) : 0,
      totalBurned: config ? baseUnitsToTokens(config.totalBurned.toString()) : 0,
      onChainSupply: mintInfo ? baseUnitsToTokens(mintInfo.supply) : 0,
      treasuryBalance: treasuryAcct ? baseUnitsToTokens(treasuryAcct.amount) : 0,
    };
  } catch (error) {
    return {
      cluster: getSolanaCluster(),
      rpcUrl: getSolanaRpcUrl(),
      programId: programId.toBase58(),
      configPda: configPda.toBase58(),
      mintAuthorityPda: mintAuthorityPda.toBase58(),
      mintAddress: mintPda.toBase58(),
      treasuryTokenAccount: treasuryTokenAccount.toBase58(),
      explorerProgramUrl: getExplorerAddressUrl(programId.toBase58()),
      explorerMintUrl: getExplorerAddressUrl(mintPda.toBase58()),
      initialized: false,
      error: error.message,
    };
  }
}

export async function initializeProgramOnChain() {
  const adminKp = getAdminKeypair();
  if (!adminKp) {
    throw new Error("Admin keypair is required to initialize the Anchor program.");
  }
  const rewardSigner = getRewardSignerKeypair();
  const program = getSignedProgram(adminKp);
  const { configPda, mintAuthorityPda, mintPda, treasuryTokenAccount } = deriveProgramAddresses();

  const existing = await program.account.programConfig.fetchNullable(configPda);
  if (existing) {
    return {
      alreadyInitialized: true,
      txSignature: null,
      configPda: configPda.toBase58(),
      mintAddress: mintPda.toBase58(),
      mintAuthorityPda: mintAuthorityPda.toBase58(),
      treasuryTokenAccount: treasuryTokenAccount.toBase58(),
    };
  }

  const txSignature = await program.methods
    .initializeConfig(rewardSigner.publicKey, new BN(POINTS_PER_TOKEN))
    .accounts({
      admin: adminKp.publicKey,
      config: configPda,
      mintAuthority: mintAuthorityPda,
      mint: mintPda,
      treasuryTokenAccount,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([adminKp])
    .rpc();

  await confirmSignature(txSignature);

  return {
    alreadyInitialized: false,
    txSignature,
    explorerUrl: getExplorerTxUrl(txSignature),
    configPda: configPda.toBase58(),
    mintAddress: mintPda.toBase58(),
    mintAuthorityPda: mintAuthorityPda.toBase58(),
    treasuryTokenAccount: treasuryTokenAccount.toBase58(),
  };
}

export async function updateConfigOnChain({
  newAdmin = null,
  newRewardSigner = null,
  newPointsPerToken = null,
  paused = null,
}) {
  const adminKp = getAdminKeypair();
  if (!adminKp) {
    throw new Error("Admin keypair is not configured on this server.");
  }

  const program = getSignedProgram(adminKp);
  const { configPda } = deriveProgramAddresses();

  const txSignature = await program.methods
    .updateConfig(
      newAdmin ? new PublicKey(newAdmin) : null,
      newRewardSigner ? new PublicKey(newRewardSigner) : null,
      newPointsPerToken !== null && newPointsPerToken !== undefined
        ? new BN(Math.floor(Number(newPointsPerToken)))
        : null,
      paused
    )
    .accounts({
      admin: adminKp.publicKey,
      config: configPda,
    })
    .signers([adminKp])
    .rpc();

  await confirmSignature(txSignature);

  return {
    txSignature,
    explorerUrl: getExplorerTxUrl(txSignature),
    configPda: configPda.toBase58(),
  };
}

export async function ensureTokenMetadataOnChain({
  name = TOKEN_NAME,
  symbol = TOKEN_SYMBOL,
  uri = TOKEN_METADATA_URI,
} = {}) {
  const adminKp = getAdminKeypair();
  if (!adminKp) {
    throw new Error("Admin keypair is required to create token metadata.");
  }
  const connection = getConnection();
  const { configPda, mintAuthorityPda, mintPda, metadataPda } = deriveProgramAddresses();

  const existingMetadata = await connection.getAccountInfo(metadataPda, "confirmed");
  if (existingMetadata) {
    return {
      alreadyExists: true,
      txSignature: null,
      metadataPda: metadataPda.toBase58(),
      mintAddress: mintPda.toBase58(),
    };
  }

  const metaplexProgramInfo = await connection.getAccountInfo(TOKEN_METADATA_PROGRAM_ID, "confirmed");
  if (!metaplexProgramInfo) {
    return {
      alreadyExists: false,
      skipped: true,
      reason: "Metaplex Token Metadata program is not deployed on this cluster.",
      metadataPda: metadataPda.toBase58(),
      mintAddress: mintPda.toBase58(),
    };
  }

  const program = getSignedProgram(adminKp);
  const txSignature = await program.methods
    .createTokenMetadata(name, symbol, uri)
    .accounts({
      admin: adminKp.publicKey,
      config: configPda,
      mint: mintPda,
      mintAuthority: mintAuthorityPda,
      metadata: metadataPda,
      tokenMetadataProgram: TOKEN_METADATA_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([adminKp])
    .rpc();

  await confirmSignature(txSignature);

  return {
    alreadyExists: false,
    skipped: false,
    txSignature,
    explorerUrl: getExplorerTxUrl(txSignature),
    metadataPda: metadataPda.toBase58(),
    mintAddress: mintPda.toBase58(),
  };
}

export async function ensureCampaignOnChain({
  campaignCode,
  name,
  defaultRewardPoints = POINTS_PER_TOKEN,
  maxTotalTokens = 0,
}) {
  const derived = deriveCampaignPda(campaignCode);
  const program = getReadOnlyProgram();
  const existing = await program.account.campaign.fetchNullable(derived.campaignPda);
  if (existing) {
    return {
      ...derived,
      alreadyInitialized: true,
      txSignature: null,
      onChain: formatCampaignAccount(existing, derived.campaignPda),
    };
  }

  const authorityKp = getAdminKeypair() || getRewardSignerKeypair();
  const signedProgram = getSignedProgram(authorityKp);
  const { configPda } = deriveProgramAddresses();

  const defaultBaseUnits = pointsToBaseUnits(defaultRewardPoints);
  const maxBaseUnits =
    maxTotalTokens > 0 ? BigInt(Math.round(maxTotalTokens)) * BASE_UNITS_PER_TOKEN : 0n;
  const cleanName = String(name || derived.campaignCode).trim().slice(0, 64);

  const txSignature = await signedProgram.methods
    .initializeCampaign(
      derived.campaignIdBytes,
      cleanName,
      new BN(defaultBaseUnits.toString()),
      new BN(maxBaseUnits.toString())
    )
    .accounts({
      authority: authorityKp.publicKey,
      config: configPda,
      campaign: derived.campaignPda,
      systemProgram: SystemProgram.programId,
    })
    .signers([authorityKp])
    .rpc();

  await confirmSignature(txSignature);
  const fetched = await signedProgram.account.campaign.fetch(derived.campaignPda);

  return {
    ...derived,
    alreadyInitialized: false,
    txSignature,
    explorerUrl: getExplorerTxUrl(txSignature),
    onChain: formatCampaignAccount(fetched, derived.campaignPda),
  };
}

export async function setCampaignStatusOnChain({ campaignCode, isActive }) {
  const authorityKp = getAdminKeypair() || getRewardSignerKeypair();
  const signedProgram = getSignedProgram(authorityKp);
  const { configPda } = deriveProgramAddresses();
  const { campaignPda } = deriveCampaignPda(campaignCode);

  const txSignature = await signedProgram.methods
    .setCampaignStatus(Boolean(isActive), null, null)
    .accounts({
      authority: authorityKp.publicKey,
      config: configPda,
      campaign: campaignPda,
    })
    .signers([authorityKp])
    .rpc();

  await confirmSignature(txSignature);
  const fetched = await signedProgram.account.campaign.fetch(campaignPda);

  return {
    txSignature,
    explorerUrl: getExplorerTxUrl(txSignature),
    onChain: formatCampaignAccount(fetched, campaignPda),
  };
}

export async function fetchCampaignOnChain(campaignCode) {
  try {
    const { campaignPda } = deriveCampaignPda(campaignCode);
    const program = getReadOnlyProgram();
    const account = await program.account.campaign.fetchNullable(campaignPda);
    return account ? formatCampaignAccount(account, campaignPda) : null;
  } catch {
    return null;
  }
}

function formatCampaignAccount(account, pda) {
  return {
    pda: pda.toBase58(),
    authority: account.authority.toBase58(),
    name: account.name,
    isActive: account.isActive,
    defaultRewardTokens: baseUnitsToTokens(account.defaultRewardAmount.toString()),
    maxTotalTokens: baseUnitsToTokens(account.maxTotalRewards.toString()),
    totalClaims: account.totalClaims.toNumber(),
    totalTokensDistributed: baseUnitsToTokens(account.totalTokensDistributed.toString()),
    createdAt: new Date(account.createdAt.toNumber() * 1000).toISOString(),
  };
}

export async function confirmSignature(signature) {
  const connection = getConnection();
  const latest = await connection.getLatestBlockhash("confirmed");
  const result = await connection.confirmTransaction(
    { signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
    "confirmed"
  );
  if (result.value?.err) {
    throw new Error(`Transaction failed on-chain: ${JSON.stringify(result.value.err)}`);
  }
  return true;
}

export async function verifyTransactionStatus(signature) {
  const connection = getConnection();
  const { value: statuses } = await connection.getSignatureStatuses([signature], {
    searchTransactionHistory: true,
  });
  const status = statuses?.[0];
  if (!status) {
    return { found: false, confirmed: false, err: null, confirmationStatus: null };
  }
  const confirmed =
    !status.err &&
    (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized");
  return {
    found: true,
    confirmed,
    err: status.err || null,
    confirmationStatus: status.confirmationStatus || null,
    slot: status.slot,
    explorerUrl: getExplorerTxUrl(signature),
  };
}

/**
 * Retry-safe reward minting engine.
 * Checks both MongoDB claim state AND on-chain ClaimReceipt PDA before submitting
 * so network retries or timeouts can NEVER mint duplicate rewards.
 */
export async function submitOrVerifyRewardClaim(claimDoc) {
  if (claimDoc.status === "confirmed" && claimDoc.txSignature) {
    return {
      status: "confirmed",
      txSignature: claimDoc.txSignature,
      explorerUrl: claimDoc.explorerUrl || getExplorerTxUrl(claimDoc.txSignature),
      claimReceiptPda: claimDoc.claimReceiptPda,
      alreadyProcessed: true,
    };
  }

  const rewardSignerKp = getRewardSignerKeypair();
  const program = getSignedProgram(rewardSignerKp);
  const { configPda, mintAuthorityPda, mintPda } = deriveProgramAddresses();
  const campaignPda = new PublicKey(claimDoc.campaignPda);
  const recipientPubkey = new PublicKey(claimDoc.recipientWallet);
  const recipientAta = getAssociatedTokenAddressSync(mintPda, recipientPubkey, true);
  const claimReceiptPda = new PublicKey(claimDoc.claimReceiptPda);

  // 1. Check if ClaimReceipt PDA already landed on-chain from an earlier attempt
  const existingReceipt = await program.account.claimReceipt.fetchNullable(claimReceiptPda);
  if (existingReceipt) {
    claimDoc.status = "confirmed";
    claimDoc.confirmedAt = claimDoc.confirmedAt || new Date();
    claimDoc.errorMessage = null;
    if (claimDoc.txSignature && !claimDoc.explorerUrl) {
      claimDoc.explorerUrl = getExplorerTxUrl(claimDoc.txSignature);
    }
    await claimDoc.save();
    return {
      status: "confirmed",
      txSignature: claimDoc.txSignature,
      explorerUrl: claimDoc.explorerUrl,
      claimReceiptPda: claimReceiptPda.toBase58(),
      alreadyProcessed: true,
    };
  }

  // 2. If a previous txSignature was recorded, verify whether it actually confirmed
  if (claimDoc.status === "submitted" && claimDoc.txSignature) {
    const check = await verifyTransactionStatus(claimDoc.txSignature);
    if (check.confirmed) {
      claimDoc.status = "confirmed";
      claimDoc.confirmedAt = new Date();
      claimDoc.explorerUrl = check.explorerUrl;
      claimDoc.errorMessage = null;
      await claimDoc.save();
      return {
        status: "confirmed",
        txSignature: claimDoc.txSignature,
        explorerUrl: claimDoc.explorerUrl,
        claimReceiptPda: claimReceiptPda.toBase58(),
        alreadyProcessed: true,
      };
    }
  }

  // 3. Submit new transaction
  const claimIdBytes = Array.from(Buffer.from(claimDoc.claimIdHex, "hex"));
  claimDoc.status = "submitted";
  claimDoc.attempts = (claimDoc.attempts || 0) + 1;
  claimDoc.errorMessage = null;
  await claimDoc.save();

  try {
    const txSignature = await program.methods
      .claimReward(claimIdBytes, new BN(claimDoc.amountBaseUnits))
      .accounts({
        rewardSigner: rewardSignerKp.publicKey,
        config: configPda,
        campaign: campaignPda,
        mint: mintPda,
        mintAuthority: mintAuthorityPda,
        recipient: recipientPubkey,
        recipientTokenAccount: recipientAta,
        claimReceipt: claimReceiptPda,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([rewardSignerKp])
      .rpc();

    claimDoc.txSignature = txSignature;
    claimDoc.explorerUrl = getExplorerTxUrl(txSignature);
    await claimDoc.save();

    await confirmSignature(txSignature);

    const verifiedReceipt = await program.account.claimReceipt.fetch(claimReceiptPda);
    if (!verifiedReceipt) {
      throw new Error("Claim receipt account missing after transaction confirmation.");
    }

    claimDoc.status = "confirmed";
    claimDoc.confirmedAt = new Date();
    claimDoc.errorMessage = null;
    await claimDoc.save();

    return {
      status: "confirmed",
      txSignature,
      explorerUrl: claimDoc.explorerUrl,
      claimReceiptPda: claimReceiptPda.toBase58(),
      alreadyProcessed: false,
    };
  } catch (error) {
    // Safety net: check if the receipt actually landed on-chain despite RPC timeout
    const landedReceipt = await program.account.claimReceipt
      .fetchNullable(claimReceiptPda)
      .catch(() => null);
    if (landedReceipt) {
      claimDoc.status = "confirmed";
      claimDoc.confirmedAt = new Date();
      claimDoc.errorMessage = null;
      await claimDoc.save();
      return {
        status: "confirmed",
        txSignature: claimDoc.txSignature,
        explorerUrl: claimDoc.explorerUrl,
        claimReceiptPda: claimReceiptPda.toBase58(),
        alreadyProcessed: true,
      };
    }

    claimDoc.status = "failed";
    claimDoc.errorMessage = error?.message || "Solana reward transaction failed.";
    await claimDoc.save();
    throw error;
  }
}

/**
 * Convenience helper matching the legacy tokenService.mintTokensForConversion signature:
 * Mints `amountTokens` T2T SPL tokens via the Anchor program to `recipientWallet`
 * (or the platform treasury ATA if no wallet is linked). Never throws if RPC is down.
 */
export async function mintTokensForConversion(amountTokens, reason, recipientWallet = null) {
  try {
    const campaignCode = getDefaultCampaignCode();
    const ensured = await ensureCampaignOnChain({
      campaignCode,
      name: "T2T Points Conversion",
      defaultRewardPoints: POINTS_PER_TOKEN,
      maxTotalTokens: 0,
    });
    const rewardSignerKp = getRewardSignerKeypair();
    const program = getSignedProgram(rewardSignerKp);
    const { configPda, mintAuthorityPda, mintPda } = deriveProgramAddresses();
    const targetWallet = recipientWallet ? new PublicKey(recipientWallet) : configPda;
    const recipientAta = getAssociatedTokenAddressSync(mintPda, targetWallet, true);
    const claimKey = `legacy-convert:${Date.now()}:${crypto.randomUUID()}`;
    const receiptInfo = deriveClaimReceiptPda(ensured.campaignPda, claimKey);
    const amountBaseUnits = BigInt(Math.floor(Number(amountTokens))) * BASE_UNITS_PER_TOKEN;

    const txSignature = await program.methods
      .claimReward(receiptInfo.claimIdBytes, new BN(amountBaseUnits.toString()))
      .accounts({
        rewardSigner: rewardSignerKp.publicKey,
        config: configPda,
        campaign: ensured.campaignPda,
        mint: mintPda,
        mintAuthority: mintAuthorityPda,
        recipient: targetWallet,
        recipientTokenAccount: recipientAta,
        claimReceipt: receiptInfo.claimReceiptPda,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([rewardSignerKp])
      .rpc();

    await confirmSignature(txSignature);
    console.log(`✅ Minted ${amountTokens} T2T on Solana (${reason || "Points conversion"}): ${txSignature}`);
    return txSignature;
  } catch (error) {
    console.error("⚠️ T2T Solana mint failed (balance still credited in DB):", error.message);
    return null;
  }
}

