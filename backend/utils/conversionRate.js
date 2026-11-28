import AppConfig from "../models/AppConfig.js";
import {
  POINTS_PER_TOKEN,
  getAdminKeypair,
  updateConfigOnChain,
} from "./solanaService.js";

export const MIN_POINTS_PER_TOKEN = 1;
export const MAX_POINTS_PER_TOKEN = 1_000_000;

/** Reads the active admin-configured points-per-T2T conversion rate from MongoDB. */
export async function getPointsPerToken() {
  try {
    const doc = await AppConfig.findOne({ key: "global" }).lean();
    if (
      doc &&
      Number.isInteger(doc.pointsPerToken) &&
      doc.pointsPerToken >= MIN_POINTS_PER_TOKEN
    ) {
      return doc.pointsPerToken;
    }
  } catch {
    // Fall back to default if queried before DB initialization
  }
  return POINTS_PER_TOKEN;
}

/** Updates the active points-per-T2T rate in MongoDB and syncs on-chain when admin keypair exists. */
export async function updatePointsPerToken(rawRate, adminUserId = null) {
  const rate = Number(rawRate);
  if (!Number.isInteger(rate) || rate < MIN_POINTS_PER_TOKEN || rate > MAX_POINTS_PER_TOKEN) {
    throw new Error(
      `Conversion rate must be a whole number between ${MIN_POINTS_PER_TOKEN} and ${MAX_POINTS_PER_TOKEN.toLocaleString()}.`
    );
  }

  let onChainSync = { syncedOnChain: false, txSignature: null, explorerUrl: null };
  if (getAdminKeypair()) {
    try {
      const res = await updateConfigOnChain({ newPointsPerToken: rate });
      onChainSync = {
        syncedOnChain: true,
        txSignature: res.txSignature,
        explorerUrl: res.explorerUrl,
      };
    } catch (chainErr) {
      onChainSync = {
        syncedOnChain: false,
        txSignature: null,
        explorerUrl: null,
        chainWarning: chainErr.message,
      };
    }
  }

  const updated = await AppConfig.findOneAndUpdate(
    { key: "global" },
    {
      $set: {
        pointsPerToken: rate,
        updatedBy: adminUserId || null,
        ...(onChainSync.txSignature ? { lastOnChainSyncTx: onChainSync.txSignature } : {}),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return {
    pointsPerToken: updated.pointsPerToken,
    ...onChainSync,
  };
}

