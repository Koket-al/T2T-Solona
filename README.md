# T2T (Trash to Token) 

Turn plastic bottles into T2T tokens, spend them in the shop and the lottery.

T2T turns plastic waste into digital tokens. Users collect points by checking bottle caps and recycling bottles, then turn those points into real T2T SPL tokens on **Solana**.

**Every bottle earns points. Points become T2T tokens. Tokens buy real things.**

## How It Works

### 1. Earn Points (Off-chain)
- **Sip & Earn:** Type in the 8-digit Cap Code after drinking → points are added instantly.
- **Smart Bin:** Recycle the bottle at an AI Smart Bin. The camera checks the bottle, then you enter the Body Code → double points.

### 2. Turn Points Into T2T Tokens (Solana SPL)
- 100 points = 1 T2T token.
- Convert any time on the "My Wallet" or Dashboard page.
- Connect a **Phantom** wallet on "My Wallet" to receive T2T SPL tokens directly in your wallet, or keep them held in the platform treasury without needing a crypto wallet.
- The Anchor program (`programs/t2t_token`) uses a program-controlled `MintAuthority` PDA to mint real **SPL tokens** on **Solana Devnet**.

### 3. Spend Your Tokens
- **Shop:** Buy real products (Coca-Cola items, T-shirts, movie tickets) with T2T tokens.
- **Lottery:** Buy tickets with T2T tokens for a chance to win a car, a house, or a motorbike.

### 4. Check Before You Drink (Free)
- Type in any bottle code to see the official product info: batch, made date, expiry, ingredients.
- This check is always **free** — it protects people from fake products.

## Token Details

| Item | Value |
|---|---|
| Name | T2T |
| Symbol | T2T |
| Standard | SPL Token (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) + Metaplex Token Metadata |
| Network | Solana Devnet (Localnet for local tests) |
| Decimals | 9 (Solana standard `u64`-safe precision) |
| Conversion | 100 points = 1 T2T |
| Anchor Program | `programs/t2t_token` (`5toVKikujs4gLWcsBKmci3qjUu7khKkhPsKsPHsyf9Wx`) |
| Mint PDA | `7pxAgT1CVPr6kxU7Dvq4CYij7G9bBJPXyh9d1Q8sCjRg` |
| Mint Authority | `FMGedBtJKTzkWzaMbSvPrdTMqXYxNjqENYCQqbkA25Qz` (PDA, no private key) |
| Token Metadata PDA | `AFzJ8oJiUCwyk8gN9bfAoFheXftfficRgDphoEg1ibDV` |
| Treasury ATA | `2ScEaYZcghtpyCX8hofizLUvBrpaWAExkcnf6Gz19j6o` |
| Devnet Program Init Tx | `2wKHaMuMHUmiSjJxpQcCuzVxZNdwoN7FZLLHVSsuDUwVaUbewrBFq6vxkPBVQ2mDxk9ZXiNRBx6JaxyjM9hYV9jR` |
| Devnet Pool Init Tx | `FdmHytR1wbLVzGis7RK73rYbg27mQ9chuJvkowknB1gUzkybwRQRbznqPJ8ZW2y5bkvCUJRk12sCxmygpERyqtP` |
| Devnet Metadata Init Tx | `dpUFHg7CSx3aH6U5JRpuH1mFzQkjdkLEMSfs8gffUU886pnWUpmxogBGgQCpZzfLHUPxcUMvaYSHmXnmcDMFW26` |

## Setup

### 1. Environment variables (`.env` & `frontend/.env`)
```bash
cp .env.example .env
cp frontend/.env.example frontend/.env
```
Configure `MONGO_URI`, `JWT_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and Solana settings (`SOLANA_CLUSTER=devnet`, `SOLANA_RPC_URL=https://api.devnet.solana.com`).

### 2. Build, test, and initialize Solana program

```bash
npm install --legacy-peer-deps
cd frontend && npm install && cd ..

# Build Anchor program & run local validator tests
anchor build
npm run test:anchor
npm run test:backend

# Deploy & initialize on Solana Devnet (requires ~2.5 Devnet SOL in ~/.config/solana/id.json)
solana config set --url devnet
anchor deploy --provider.cluster devnet
npm run solana:init
```

### 3. Run the application

```bash
npm run dev        # backend on :5000

cd frontend
npm run dev        # frontend on :5173
```

## Technology Used

**Frontend**
- React 19 (Vite) + JavaScript
- `@solana/wallet-adapter-react` & `@solana/wallet-adapter-phantom` (Phantom + Wallet Standard)
- `@solana/web3.js` v1 + `@solana/spl-token`
- Zustand, Framer Motion, React Router DOM, Axios, Lucide React

**Backend**
- Node.js + Express + MongoDB + Mongoose
- JWT Authentication + bcryptjs
- `@anchor-lang/core`, `@solana/web3.js` v1, `@solana/spl-token`, `tweetnacl`

**Blockchain**
- Rust + Anchor Framework (`1.2.2`)
- Solana SPL Token Program (Devnet / Localnet)

## Repository Structure

- `frontend/` — React + Vite client (Phantom wallet adapter, TensorFlow.js Smart Bin AI, Shop, Lottery, Wallet, Admin Panel).
- `backend/` — Express + MongoDB API server (off-chain bottle code ledger, auth, marketplace, and Anchor/Solana minting service).
- `programs/t2t_token/` — Anchor Rust program managing `ProgramConfig`, `MintAuthority` PDA, and SPL token minting on Solana Devnet.

## Accessibility & Responsiveness

- Supports mobile (`320px+`), tablet, and desktop viewports with responsive grids, scrollable data tables, and accessible mobile navigation.
- Includes `aria-label` landmarks, dialog roles, and `:focus-visible` keyboard focus indicators across auth and dashboard views.
