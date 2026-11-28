# Dev3pack Global Hackathon 2026 — Project Submission

## Project Name
**T2T Technologies (Trash to Token) — Solana**

## Short Summary
T2T turns everyday plastic bottle recycling into verifiable **T2T (CODA)** SPL token rewards on Solana. Brands launch recycling campaigns, consumers scan bottle QR codes with Phantom connected, and an Anchor smart contract mints SPL tokens directly to their wallet while guaranteeing one-time redemption on-chain.

## Problem & Solution
- **Problem:** Plastic waste collection suffers from low consumer participation, zero real-time verification, and fragmented brand loyalty programs. Meanwhile, beverage safety and anti-counterfeiting checks are rarely accessible to consumers.
- **Solution:** T2T embeds unique Cap and Body QR codes on every bottle batch. Consumers verify product safety for free, connect Phantom on Solana, scan unused bottle codes (or recycle at the AI Smart Bin), and earn real SPL tokens sponsored by the campaign's backend reward signer — paying zero SOL transaction fees.

## How Solana & Anchor Are Used
- **Program:** Custom Rust/Anchor (`1.2.2`) program `t2t_token` (`5toVKikujs4gLWcsBKmci3qjUu7khKkhPsKsPHsyf9Wx`).
- **Mint Authority PDA:** The `T2T` (CODA) SPL Mint (`9` decimals, standard SPL Token Program) is owned by a program-derived `MintAuthority` PDA (`FMGedBtJKTzkWzaMbSvPrdTMqXYxNjqENYCQqbkA25Qz`), so no private key holds unrestricted mint rights.
- **Campaign Accounts:** Each recycling campaign maps to a `Campaign` PDA (`[b"campaign", sha256(campaignCode)]`) that admins can initialize, monitor, cap, enable, or disable on-chain.
- **Cryptographic Duplicate Prevention:** Every claim writes a `ClaimReceipt` PDA (`[b"claim_receipt", campaign, sha256(claimKey)]`) containing only cryptographic hashes, recipient pubkey, amount, and timestamp (never raw QR strings or user PII). Any repeat claim fails at the Solana runtime level.
- **Wallet & Backend Integration:** Phantom wallet discovery via Solana Wallet Standard + Ed25519 challenge verification (`tweetnacl`), Express/MongoDB idempotent claim state machine (`pending` → `submitted` → `confirmed` / `failed`), and preserved Shop, Lottery, Smart Bin AI (`coco-ssd`), and Safety Verification modules.

## Verification & Test Results
- **Anchor Localnet Suite (`npm run test:anchor`):** 9/9 test blocks passing against `solana-test-validator` (config init, campaign init, valid reward mint, exact SPL amount & recipient check, PDA mint authority enforcement, unauthorized signer rejection, duplicate claim rejection, inactive campaign rejection, wrong mint/account rejection, burn tokens).
- **Backend + MongoDB + Solana E2E Suite (`npm run test:backend`):** 8/8 integration tests passing (campaign batch creation, Phantom Ed25519 signature link, QR scan → Anchor SPL mint, duplicate scan rejection, retry idempotency, points-to-token conversion, campaign disable check, custodial fallback & marketplace unlock).
- **Frontend Production Build (`cd frontend && npm run build`):** Built cleanly with Vite (`4001` modules).

## Limitations & Hackathon Scope Notes
- This is a hackathon MVP built for Solana Devnet/Localnet demonstration and has **not** undergone an external security audit.
- Devnet tokens have **no monetary value**.
- Public Devnet faucet rate-limiting prevented autonomous Devnet deployment from this sandbox (`0 SOL` on deployer keypair `HUY1ChCQJAKJy7ubmSbogcYZt7CnfLSULpFPceAYvNke` at handoff); once funded with ~2.5 Devnet SOL via `faucet.solana.com`, `anchor deploy --provider.cluster devnet && npm run solana:init && npm run solana:seed` deploys and initializes the live Devnet instance directly.

