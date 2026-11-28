# T2T Solana Architecture & Ethereum Migration Map

## 1. End-to-End Architecture

```
┌───────────────────────────┐       HTTP + JWT        ┌─────────────────────────────────┐
│     React / Vite UI       │ ──────────────────────► │      Express API (Node.js)      │
│  Phantom + Wallet Std     │                         │  - Auth, Shop, Lottery, Safety  │
│  html5-qrcode + SmartBin  │ ◄────────────────────── │  - QR Validation & Retry Safety │
└───────────────────────────┘   Tx Sig + Explorer     └───────────────┬─────────────────┘
                                                                      │
                                      ┌───────────────────────────────┴───────────────────────┐
                                      ▼                                                       ▼
                       ┌─────────────────────────────┐                        ┌──────────────────────────────┐
                       │           MongoDB           │                        │  Solana Devnet / Anchor      │
                       │  User, QrCode, Scan         │                        │  Program: t2t_token          │
                       │  Campaign, RewardClaim      │                        │  - ProgramConfig PDA         │
                       │  MarketplaceItem, Order     │                        │  - Campaign PDA              │
                       │  LotteryPrize, Ticket       │                        │  - ClaimReceipt PDA          │
                       └─────────────────────────────┘                        │  - MintAuthority PDA         │
                                                                              │  - CODA/T2T SPL Mint (9 dec) │
                                                                              └──────────────────────────────┘
```

## 2. Ethereum-to-Solana Migration Map

| Concern | Legacy Ethereum Implementation | Solana / Anchor Implementation |
|---|---|---|
| Token Contract | `backend/contracts/T2TToken.sol` (ERC-20, 18 dec) | Anchor `programs/t2t_token` + Standard SPL Token (`9` dec) |
| Compiler / Deploy | `solc` + `ethers.ContractFactory` (`deployToken.js`) | `anchor build` + `anchor deploy` + `initSolanaProgram.js` |
| Mint Authority | EOA `owner` (`SEPOLIA_PRIVATE_KEY`) | Program-controlled `MintAuthority` PDA (`[b"mint_authority"]`) |
| Campaign Control | Off-chain `batchNumber` only | On-chain `Campaign` PDA (`[b"campaign", sha256(code)]`) + enable/disable |
| Duplicate Prevention | MongoDB `Scan` unique index only | MongoDB atomic lock + `RewardClaim` + On-chain `ClaimReceipt` PDA |
| Backend Client | `ethers.js` (`backend/utils/tokenService.js`) | `@anchor-lang/core`, `@solana/web3.js` v1, `@solana/spl-token` (`solanaService.js`) |
| User Wallet | None (custodial only) | Phantom & Wallet Standard (`@solana/wallet-adapter-react`) + Ed25519 signature linking |
| Network | Ethereum Sepolia | Solana Devnet / Localnet |

## 3. Program Accounts & PDAs (`programs/t2t_token`)

1. **`ProgramConfig`** (`seeds = [b"config"]`)
   - Stores `admin`, `reward_signer`, `mint`, `treasury_token_account`, `decimals`, `points_per_token`, `total_minted`, `total_burned`, `paused`.
2. **`MintAuthority`** (`seeds = [b"mint_authority"]`)
   - Non-keypair PDA that acts as `mint::authority` and `mint::freeze_authority` for the `T2T` SPL Mint. No private key exists.
3. **`t2t_mint`** (`seeds = [b"t2t_mint"]`)
   - Standard SPL Token Mint with `9` decimals.
4. **`Campaign`** (`seeds = [b"campaign", sha256(campaign_code)]`)
   - Tracks `campaign_id`, `authority`, `name`, `default_reward_amount`, `max_total_rewards`, `total_claims`, `total_tokens_distributed`, `is_active`, `created_at`.
5. **`ClaimReceipt`** (`seeds = [b"claim_receipt", campaign.key(), sha256(claim_key)]`)
   - Stores only the 32-byte SHA-256 `claim_id`, `campaign`, `recipient`, `amount`, and `claimed_at`. Raw QR strings and personal user data are **never** stored on-chain.
   - Because Anchor uses `init`, attempting to mint the same `(campaign, claim_id)` twice fails at the Solana runtime level.

## 4. Separation of Authorities & Retry Safety

- **Customer Phantom Wallet:** Signs an off-chain Ed25519 challenge (`POST /api/wallet/challenge` → `POST /api/wallet/link`) to prove ownership. Customers pay **0 SOL** in transaction fees for QR recycling rewards.
- **Backend Reward Signer (`SOLANA_REWARD_SIGNER_KEYPAIR`):** Server-side keypair authorized solely to invoke `claim_reward` after off-chain QR, duplicate-scan, and campaign checks succeed. It has **no** direct SPL mint authority outside `t2t_token`.
- **Admin Keypair (`SOLANA_ADMIN_KEYPAIR`):** Governs `update_config`, `initialize_campaign`, and `set_campaign_status`.
- **Retry Safety:** Every claim creates a `RewardClaim` document with `status` transitioning `pending` → `submitted` → `confirmed` / `failed`. Before submitting any transaction, `submitOrVerifyRewardClaim` checks both the DB status and whether `ClaimReceipt` PDA already exists on-chain — guaranteeing network timeouts or API retries never issue duplicate tokens.

