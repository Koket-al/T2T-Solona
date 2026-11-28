import { PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import idl from "../idl/t2t_token.json";

export const SOLANA_CLUSTER =
  (import.meta.env.VITE_SOLANA_CLUSTER || "devnet").toLowerCase() === "localnet"
    ? "localnet"
    : "devnet";

export const SOLANA_RPC_URL =
  import.meta.env.VITE_SOLANA_RPC_URL ||
  (SOLANA_CLUSTER === "localnet"
    ? "http://127.0.0.1:8899"
    : "https://api.devnet.solana.com");

export const PROGRAM_ID = new PublicKey(
  import.meta.env.VITE_SOLANA_PROGRAM_ID || idl.address
);

export const TOKEN_DECIMALS = 9;
export const TOKEN_SYMBOL = "T2T";

export function getT2TMintPubkey(mintAddressOverride) {
  if (mintAddressOverride) {
    return new PublicKey(mintAddressOverride);
  }
  if (import.meta.env.VITE_T2T_MINT_ADDRESS) {
    return new PublicKey(import.meta.env.VITE_T2T_MINT_ADDRESS);
  }
  const [mintPda] = PublicKey.findProgramAddressSync(
    [new TextEncoder().encode("t2t_mint")],
    PROGRAM_ID
  );
  return mintPda;
}

export function getExplorerTxUrl(signature) {
  if (!signature) return null;
  if (SOLANA_CLUSTER === "localnet") {
    return `https://explorer.solana.com/tx/${signature}?cluster=custom&customUrl=${encodeURIComponent(SOLANA_RPC_URL)}`;
  }
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function getExplorerAddressUrl(address) {
  if (!address) return null;
  if (SOLANA_CLUSTER === "localnet") {
    return `https://explorer.solana.com/address/${address}?cluster=custom&customUrl=${encodeURIComponent(SOLANA_RPC_URL)}`;
  }
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}

export function shortenAddress(address, chars = 4) {
  if (!address || address.length <= chars * 2 + 3) return address || "";
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export async function fetchWalletBalances(connection, publicKey, mintAddressOverride = null) {
  if (!connection || !publicKey) {
    return { solBalance: 0, tokenBalance: 0, ataAddress: null, mintAddress: null };
  }

  const mintPubkey = getT2TMintPubkey(mintAddressOverride);
  const ata = getAssociatedTokenAddressSync(mintPubkey, publicKey, true);

  const [lamports, tokenAccount] = await Promise.all([
    connection.getBalance(publicKey, "confirmed").catch(() => 0),
    getAccount(connection, ata, "confirmed").catch(() => null),
  ]);

  const rawAmount = tokenAccount ? Number(tokenAccount.amount) : 0;

  return {
    solBalance: lamports / LAMPORTS_PER_SOL,
    tokenBalance: rawAmount / 10 ** TOKEN_DECIMALS,
    ataAddress: ata.toBase58(),
    mintAddress: mintPubkey.toBase58(),
    ataExists: Boolean(tokenAccount),
  };
}

