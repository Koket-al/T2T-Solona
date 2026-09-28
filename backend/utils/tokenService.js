/**
 * T2T TOKEN SERVICE
 * -----------------
 * Handles the real T2T ERC-20 token on Sepolia:
 *  - Owns the treasury wallet (from SEPOLIA_PRIVATE_KEY in .env)
 *  - Deploys the contract once (address is stored in .env as T2T_TOKEN_ADDRESS)
 *  - Mints tokens when users convert points (100 points = 1 T2T)
 *
 * The app keeps token balances in MongoDB for instant reads; every
 * conversion ALSO mints real T2T tokens on Sepolia to the treasury.
 */

import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import solc from "solc";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Sepolia testnet via a public RPC
const SEPOLIA_RPC = process.env.SEPOLIA_RPC_URL || "https://rpc.sepolia.org";

let provider = null;
let treasuryWallet = null;
let tokenContract = null;
let compileCache = null;

/** Compile the T2T contract with solc (cached after first run) */
export function compileT2TContract() {
  if (compileCache) return compileCache;

  const contractPath = path.join(__dirname, "..", "contracts", "T2TToken.sol");
  const source = fs.readFileSync(contractPath, "utf8");

  const input = {
    language: "Solidity",
    sources: { "T2TToken.sol": { content: source } },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: {
        "*": { "*": ["abi", "evm.bytecode.object"] },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors || []).filter((e) => e.severity === "error");
  if (errors.length > 0) {
    throw new Error("Contract compile error: " + errors.map((e) => e.formattedMessage).join("\n"));
  }

  const contract = output.contracts["T2TToken.sol"]["T2TToken"];
  compileCache = {
    abi: contract.abi,
    bytecode: contract.evm.bytecode.object,
  };
  return compileCache;
}

/** Lazily connect to Sepolia with the treasury wallet */
function ensureConnection() {
  if (!process.env.SEPOLIA_PRIVATE_KEY) {
    throw new Error("SEPOLIA_PRIVATE_KEY is not set in .env. Cannot use the T2T token.");
  }
  if (!provider) {
    provider = new ethers.JsonRpcProvider(SEPOLIA_RPC);
    treasuryWallet = new ethers.Wallet(process.env.SEPOLIA_PRIVATE_KEY, provider);
  }
  return { provider, treasuryWallet };
}

/** Get a connected instance of the deployed T2T token contract */
export function getTokenContract() {
  if (tokenContract) return tokenContract;

  const address = process.env.T2T_TOKEN_ADDRESS;
  if (!address) {
    throw new Error("T2T_TOKEN_ADDRESS is not set in .env. Deploy the token first (see backend/scripts/deployToken.js).");
  }

  const { treasuryWallet } = ensureConnection();
  const { abi } = compileT2TContract();
  tokenContract = new ethers.Contract(address, abi, treasuryWallet);
  return tokenContract;
}

/**
 * Mint `amountTokens` T2T tokens to the treasury wallet.
 * Called when a user converts points -> tokens. The tokens stay in the
 * treasury (app custody); the user's balance is tracked in MongoDB.
 * Returns the transaction hash, or null if the chain write fails
 * (the DB balance still updates so the user is never blocked).
 */
export async function mintTokensForConversion(amountTokens, reason) {
  try {
    const contract = getTokenContract();
    const value = ethers.parseUnits(String(amountTokens), 18);

    // Treasury mints to itself
    const tx = await contract.mint(treasuryWallet.address, value, reason || "Points conversion");
    await tx.wait();

    console.log(`✅ Minted ${amountTokens} T2T on Sepolia: ${tx.hash}`);
    return tx.hash;
  } catch (error) {
    // Do not crash the reward flow if Sepolia is slow/down
    console.error("⚠️ T2T mint failed (balance still credited in DB):", error.message);
    return null;
  }
}

/** Deploy the contract once and return the address */
export async function deployT2TToken() {
  const { treasuryWallet } = ensureConnection();
  const { abi, bytecode } = compileT2TContract();

  const factory = new ethers.ContractFactory(abi, bytecode, treasuryWallet);
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`✅ T2T Token deployed to Sepolia at: ${address}`);
  console.log("   Add this to your .env as: T2T_TOKEN_ADDRESS=" + address);
  return address;
}

/** Read the on-chain treasury balance (for the wallet page) */
export async function getTreasuryOnChainBalance() {
  try {
    const contract = getTokenContract();
    const balance = await contract.balanceOf(treasuryWallet.address);
    return Number(ethers.formatUnits(balance, 18));
  } catch (error) {
    console.error("⚠️ Could not read on-chain balance:", error.message);
    return null;
  }
}
