/**
 * ONE-TIME DEPLOY SCRIPT
 * -----------------------
 * Deploys the T2T ERC-20 token to Sepolia and prints the address
 * to put in your .env file.
 *
 * Usage:
 *   1. Add SEPOLIA_PRIVATE_KEY and SEPOLIA_RPC_URL to your .env
 *      (the wallet must have Sepolia ETH for gas - get free ETH from a faucet)
 *   2. Run:  node backend/scripts/deployToken.js
 *   3. Copy the printed address into .env as T2T_TOKEN_ADDRESS
 */

import "dotenv/config";
import { deployT2TToken } from "../utils/tokenService.js";

deployT2TToken()
  .then((address) => {
    console.log("\nDone! Set in .env:");
    console.log(`T2T_TOKEN_ADDRESS=${address}`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Deploy failed:", err.message);
    process.exit(1);
  });
