# T2T Solana — 3-Minute Hackathon Demo Plan

Target duration: **2 minutes 45 seconds** (under 3 minutes).

### Preparation Before Recording
- Open T2T web app (`http://localhost:5173`), Phantom wallet set to **Solana Devnet** (funded dev wallet, separate from any real funds), and a spare unused QR PNG from `codes-to-print/demo/`.
- Have two browser tabs or quick login ready: Customer (`demo@t2t.eco`) and Admin (`admin@t2t.eco`).

---

### Shot-by-Shot Script

1. **0:00 – 0:25 | Intro & Problem**
   - Show T2T Landing Page (`/`).
   - Explain: *"Billions of plastic bottles go unrecycled because consumers get no instant, verifiable reward, and companies lack trustworthy return tracking. T2T turns every plastic bottle into verifiable CODA/T2T SPL tokens on Solana."*

2. **0:25 – 0:50 | Connect Phantom & Show Balance**
   - Log in as Customer (`demo@t2t.eco`), open **Dashboard** or **My Wallet**.
   - Click **Connect Phantom**, approve connection, click **Verify & Link Wallet**, and sign the Ed25519 ownership challenge in Phantom.
   - Point out the connected Devnet wallet badge, `LINKED TO T2T` pill, and current **CODA/T2T Balance**.

3. **0:50 – 1:15 | View Active Company Campaign**
   - Scroll to **Company Recycling Campaigns** on Dashboard (`T2T-DEVNET-CAMPAIGN-2026`).
   - Show the campaign reward rate (`1 T2T / bottle`), unused QR count, total distributed tokens, and clickable **Campaign PDA** link.

4. **1:15 – 1:55 | Scan Unused QR Code & Mint SPL Tokens**
   - Click **Scan QR with Camera** (or **Upload QR Image** / paste the spare code from `codes-to-print/demo/`).
   - Click **Redeem QR Reward** → show backend validation & Anchor `claim_reward` execution.
   - Highlight the green confirmation box: `+1 T2T (CODA)` minted with **On-chain Receipt PDA** and transaction signature.
   - Click **Verify Transaction on Solana Explorer** → show confirmed Devnet transaction and token mint to the customer's Associated Token Account.
   - Return to T2T and click refresh on the Phantom Wallet bar → show updated **CODA/T2T balance (+1 T2T)** (and show in Phantom extension!).

5. **1:55 – 2:15 | Duplicate Prevention Proof**
   - Scan or submit the **exact same QR code** a second time.
   - Show the immediate rejection (`"This QR code has already been redeemed."`), explaining both MongoDB atomic locking and the on-chain `ClaimReceipt` PDA guard.

6. **2:15 – 2:45 | Company Campaign Dashboard & Wrap-Up**
   - Log in as Admin (`admin@t2t.eco`) → show **Admin Home** (`Solana Recycling Campaigns`, updated claims count, distributed tokens, Enable/Disable campaign toggle, and **Recent Rewards Distributed** with Explorer links).
   - Mention preserved Smart Bin AI, Shop, Lottery, and Food Safety checks — closing with *"T2T makes circular recycling verifiable on Solana."*

