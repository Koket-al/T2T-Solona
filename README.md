# T2T (Trash to Token)

Turn plastic bottles into T2T tokens, spend them in the shop and the lottery.

T2T turns plastic waste into digital tokens. Users collect points by checking bottle caps and recycling bottles, then turn those points into real T2T tokens.

**Every bottle earns points. Points become T2T tokens. Tokens buy real things.**

## How It Works

### 1. Earn Points
- **Sip & Earn:** Type in the 8-digit Cap Code after drinking → points are added instantly.
- **Smart Bin:** Recycle the bottle at an AI Smart Bin. The camera checks the bottle, then you enter the Body Code → double points.

### 2. Turn Points Into T2T Tokens
- 100 points = 1 T2T token.
- Convert any time on the "My Wallet" page.
- The backend mints real T2T tokens (ERC-20) on the **Sepolia test network** for every conversion.
- You never need a crypto wallet — your tokens live safely in your T2T account.

### 3. Spend Your Tokens
- **Shop:** Buy real products (Coca-Cola items, T-shirts, movie tickets) with T2T tokens. Pay a small 1 T2T entry fee for 2 hours of access.
- **Lottery:** Buy tickets with T2T tokens for a chance to win a car, a house, or a motorbike. Pay a small 2 T2T entry fee for 2 hours of access.

### 4. Check Before You Drink (Free)
- Type in any bottle code to see the official product info: batch, made date, expiry, ingredients.
- This check is always **free** — it protects people from fake products.

## Token Details

| Item | Value |
|---|---|
| Name | Trash to Token |
| Symbol | T2T |
| Standard | ERC-20 |
| Network | Sepolia (Ethereum testnet) |
| Decimals | 18 |
| Conversion | 100 points = 1 T2T |
| Contract | `backend/contracts/T2TToken.sol` |

The contract has an owner (the backend treasury wallet). Only the owner can mint tokens — the backend mints automatically every time a user converts points. Token balances are also mirrored in MongoDB so the app stays fast; the blockchain record is the source of truth.

## Setup

### 1. Environment variables (.env)

```
MONGO_URI=...
JWT_TOKEN_SECRET=...
MAIL_USER=...
MAIL_PASS=...

# Sepolia token config (get test ETH from a faucet like sepoliafaucet.com)
SEPOLIA_RPC_URL=https://rpc.sepolia.org
SEPOLIA_PRIVATE_KEY=your_test_wallet_private_key
# After deploying the contract once, add its address here:
T2T_TOKEN_ADDRESS=
```

### 2. Deploy the token (one time)

```bash
# Wallet needs a little Sepolia ETH for gas
node backend/scripts/deployToken.js
```

Copy the printed address into `.env` as `T2T_TOKEN_ADDRESS=0x...`.

### 3. Run

```bash
npm install
npm run dev        # backend on :5000

cd frontend
npm install
npm run dev        # frontend on :5173
```

## Technology Used

**Frontend**
- React 18 (Vite)
- Zustand
- Framer Motion
- React Router DOM
- Axios
- Lucide React

**Backend**
- Node.js
- Express
- MongoDB + Mongoose
- JWT Authentication
- bcryptjs
- ethers.js (Sepolia)
- solc (compile the token contract)

**Token**
- Solidity ERC-20 (`backend/contracts/T2TToken.sol`)
- Ethereum Sepolia testnet

## System Architecture

```
┌─────────────────┐        ┌─────────────────┐        ┌─────────────────┐
│   React App     │  ───►  │   Express API   │  ───►  │    MongoDB      │
│   (Frontend)    │        │   (Backend)     │        │ (Balances/Users)│
└─────────────────┘        └─────────────────┘        └─────────────────┘
                                     │
                                     ▼
                           ┌─────────────────┐
                           │  T2T Token      │
                           │  (Sepolia ERC-20)│
                           └─────────────────┘
```

## Points Flow

1. Bottle codes are created by the admin (cap code = 10 points, body code = 20 points).
2. User scans codes → points added to their account.
3. User converts points → T2T tokens (100:1) → backend mints on Sepolia.
4. User spends tokens: shop items and lottery tickets.
