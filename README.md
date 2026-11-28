# T2T Technologies (Trash to Token) — Solana Edition

**Dev3pack Global Hackathon 2026** · Built with **Rust**, **Anchor (`1.2.2`)**, **Solana SPL Token**, **Phantom Wallet**, **Node.js/Express**, **MongoDB**, and **React/Vite**.

T2T turns everyday plastic bottle recycling into verifiable **T2T (CODA)** SPL token rewards on Solana — connecting **companies** running recycling campaigns, **consumers** scanning bottle QR codes, and **AI Smart Bin** recycling stations.

> **Disclaimer:** This project is a hackathon MVP built for Solana Devnet/Localnet demonstration. It has **not** undergone a formal security audit and is **not** production-ready. Devnet tokens have **no real financial value**.

---

## Why T2T & Why Solana?

### The Problem
Millions of plastic bottles end up in landfills and rivers because consumers have no immediate, trusted incentive to recycle them, and beverage brands lack verifiable proof of individual bottle returns or anti-counterfeit product checks.

### Why Solana?
- **Sub-second finality & tiny transaction fees:** Enables T2T's backend reward signer to sponsor Devnet fees so everyday consumers receive SPL tokens in their Phantom wallet **without needing SOL for gas on every scan**.
- **Deterministic Program Derived Addresses (PDAs):** Allows on-chain duplicate-claim prevention (`ClaimReceipt` PDA derived from `[campaign, sha256(claimKey)]`) without storing raw QR codes or personal user data on-chain.
- **Program-controlled Mint Authority:** Only the Anchor program's `MintAuthority` PDA can mint `T2T` (CODA) SPL tokens — never an unrestricted backend wallet.

---

## Complete Workflow (Bottle → Phantom Wallet)

1. **Company creates a campaign & bottle codes** in the Admin Dashboard (`POST /api/admin/generate-batch`), initializing a Solana `Campaign` PDA and generating unique 8-character Cap/Body QR codes.
2. **Customer connects Phantom** (Wallet Standard compatible) on the T2T Dashboard or My Wallet page and signs a cryptographic Ed25519 challenge (`POST /api/wallet/challenge` → `POST /api/wallet/link`) to prove wallet ownership.
3. **Customer scans an unused QR code** via live camera (`html5-qrcode`), uploaded QR image, or manual code fallback (`POST /api/rewards/scan`).
4. **Backend validates & locks the QR atomically** in MongoDB (`QrCode` active check + `Scan` unique `{ user, qrHash }` index + `Campaign.isActive` check).
5. **Anchor program (`t2t_token`) mints rewards on-chain:**
   - Verifies the authorized `reward_signer` and active `Campaign`.
   - Creates a unique `ClaimReceipt` PDA (`init` fails on any repeat attempt).
   - Uses `MintAuthority` PDA via SPL Token CPI to mint **T2T (CODA)** SPL tokens straight to the customer's Phantom Associated Token Account (creating the ATA if needed).
6. **Frontend displays confirmation, Solana Explorer link, and updated Phantom SPL balance.**
7. **Repeated scan of the same QR code is rejected** both by MongoDB and by the on-chain `ClaimReceipt` PDA.

*All original T2T features remain intact:* Free Product Safety Verification (`/safety-verification`), Smart Bin AI camera bottle detection (`/smart-bin`), Points accumulation & conversion (`100 points = 1 T2T`), Marketplace Shop & Order tracking (`/marketplace`), Lottery Draws (`/lottery`), and Admin Shop/Lottery/Inventory managers.

---

## Architecture & Program Details

| Component | Value / Implementation |
|---|---|
| **Anchor Program** | `programs/t2t_token` (`t2t_token`, Anchor `1.2.2`, Rust) |
| **Program ID** | `5toVKikujs4gLWcsBKmci3qjUu7khKkhPsKsPHsyf9Wx` |
| **ProgramConfig PDA** | `2rHirZmdvfWkPDx254Wh6HLKMp7fHHjy3hYsDjsxw5UD` |
| **Mint Authority PDA** | `FMGedBtJKTzkWzaMbSvPrdTMqXYxNjqENYCQqbkA25Qz` (no private key) |
| **CODA / T2T SPL Mint PDA** | `7pxAgT1CVPr6kxU7Dvq4CYij7G9bBJPXyh9d1Q8sCjRg` (`SPL Token`, `9` decimals*) |
| **Treasury Token Account (ATA)** | `2ScEaYZcghtpyCX8hofizLUvBrpaWAExkcnf6Gz19j6o` |
| **Sample Campaign Code** | `T2T-DEVNET-CAMPAIGN-2026` |
| **Sample Campaign PDA** | `5kz1W4ahenUGs2yRTmaf513qSE2QEPKsRVQsjv53qGWK` |
| **Conversion Economics** | `100 points = 1 T2T (CODA)` (`1 point = 0.01 T2T`) |

*\*Note on Decimals:* The legacy Ethereum contract used EVM `uint256` with 18 decimals. Because Solana SPL Token stores balances in 64-bit unsigned integers (`u64`), 18 decimals would overflow at just `18.44` tokens. The Solana program uses Solana's standard `9` decimals (supporting >18.4 billion tokens) while preserving the exact `100 points = 1 T2T` conversion economy.

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/DEMO_PLAN.md](./docs/DEMO_PLAN.md), and [docs/HACKATHON_SUBMISSION.md](./docs/HACKATHON_SUBMISSION.md) for deep technical details.

---

## Setup & Installation

### Prerequisites
- Node.js `v20+` & npm
- Rust (`>= 1.89.0`) & Solana CLI (`4.1.2` / Agave)
- Anchor CLI `1.2.2` (`avm use 1.2.2`)
- MongoDB (`mongod` local or MongoDB Atlas URI)
- Phantom browser extension set to **Devnet** (or custom Localnet RPC for local testing)

### 1. Install Dependencies
```bash
npm install --legacy-peer-deps
cd frontend && npm install
cd ..
```

### 2. Configure Environment Variables
Copy the example env files and configure your secrets:
```bash
cp .env.example .env
cp frontend/.env.example frontend/.env
```
Important:
- Never commit `.env`, `frontend/.env`, or `backend/keypairs/*.json` to Git.
- Never place `SOLANA_ADMIN_KEYPAIR` or `SOLANA_REWARD_SIGNER_KEYPAIR` in `frontend/.env`.

### 3. Build & Run Anchor Tests (Local Validator)
```bash
anchor build
npm run test:anchor
```

### 4. Run Backend + MongoDB + Solana End-to-End Tests
```bash
npm run test:backend
```

### 5. Build Frontend
```bash
cd frontend && npm run build
```

### 6. Deploy to Solana Devnet & Initialize
Ensure your deployer keypair (`~/.config/solana/id.json`) has ~2.5 Devnet SOL (`https://faucet.solana.com`):
```bash
solana config set --url devnet
anchor deploy --provider.cluster devnet
npm run solana:init
npm run solana:seed
```
Copy the printed `T2T_MINT_ADDRESS` / `VITE_T2T_MINT_ADDRESS` into `.env` and `frontend/.env` (the deterministic Mint PDA is `7pxAgT1CVPr6kxU7Dvq4CYij7G9bBJPXyh9d1Q8sCjRg`).

### 7. Start the Application
```bash
# Terminal 1 — Backend API (:5000)
npm run dev

# Terminal 2 — Frontend UI (:5173)
cd frontend && npm run dev
```

Demo accounts created by `npm run solana:seed`:
- **Admin:** `admin@t2t.eco` / `DemoAdmin123!`
- **Customer:** `demo@t2t.eco` / `DemoUser123!`
- Unused scannable QR PNGs are saved under `codes-to-print/demo/`.
