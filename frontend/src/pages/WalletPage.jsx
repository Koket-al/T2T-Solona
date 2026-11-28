import { motion } from "framer-motion";
import { useState, useEffect, useCallback } from "react";
import { api, useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";
import { Coins, Recycle, Ticket, ArrowRightLeft, ExternalLink, RefreshCw } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import PhantomWalletBar from "../components/PhantomWalletBar";
import {
  PROGRAM_ID,
  SOLANA_CLUSTER,
  getExplorerAddressUrl,
  getT2TMintPubkey,
  shortenAddress,
} from "../utils/solanaClient";
import "../pages/DashboardPage.css";

const WalletPage = () => {
  const { user, logout } = useAuthStore();
  const [wallet, setWallet] = useState(null);
  const [isConverting, setIsConverting] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const fetchWallet = useCallback(async () => {
    try {
      const res = await api.get("/wallet/summary");
      setWallet(res.data);
    } catch {
      toast.error("Could not load your wallet");
    }
  }, []);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const handleConvert = async () => {
    setIsConverting(true);
    try {
      const res = await api.post("/wallet/convert");
      toast.success(res.data.message);
      useAuthStore.setState((state) => {
        const updated = {
          ...state.user,
          points: res.data.newPoints,
          tokenBalance: res.data.newTokenBalance,
        };
        localStorage.setItem("user", JSON.stringify(updated));
        return { user: updated };
      });
      setRefreshTrigger((n) => n + 1);
      fetchWallet();
    } catch (err) {
      toast.error(err.response?.data?.message || "Conversion failed");
    } finally {
      setIsConverting(false);
    }
  };

  const handleRetryClaim = async (claimId) => {
    try {
      const res = await api.post(`/rewards/claims/${claimId}/retry`);
      toast.success(res.data.message);
      setRefreshTrigger((n) => n + 1);
      fetchWallet();
    } catch (err) {
      toast.error(err.response?.data?.message || "Retry failed");
    }
  };

  const points = wallet?.points ?? user?.points ?? 0;
  const tokens = wallet?.tokenBalance ?? user?.tokenBalance ?? 0;
  const pointsPerToken = wallet?.pointsPerToken || 100;
  const canConvert = points >= pointsPerToken;
  const tokensPreview = Math.floor(points / pointsPerToken);
  const mintAddress = wallet?.solana?.mintAddress || getT2TMintPubkey().toBase58();
  const programId = wallet?.solana?.programId || PROGRAM_ID.toBase58();
  const recentClaims = wallet?.recentClaims || [];

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>My Wallet</h1>
            <p>
              Your points and <strong style={{ color: "var(--green-700)" }}>T2T (CODA) SPL tokens</strong> on Solana
            </p>
          </div>
          <div className="header-status">
            <Coins size={14} />
            <span>SOLANA {SOLANA_CLUSTER.toUpperCase()} · CODA LIVE</span>
          </div>
        </header>

        <div className="dashboard-grid">
          <PhantomWalletBar
            refreshTrigger={refreshTrigger}
            mintAddress={mintAddress}
            onWalletLinked={fetchWallet}
          />

          {/* POINTS CARD */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card vault-card">
            <div className="card-header-flex">
              <h3>My Points</h3>
              <Recycle size={20} />
            </div>

            <div className="balance-display" style={{ textAlign: "center", display: "block" }}>
              <span
                style={{
                  fontSize: "clamp(3.4rem, 10vw, 5.5rem)",
                  fontWeight: 900,
                  color: "white",
                  letterSpacing: "-3px",
                  textShadow: "0 4px 24px rgba(0,0,0,0.18)",
                  lineHeight: 1.1,
                  display: "block",
                }}
              >
                {points.toLocaleString()}
              </span>
              <p style={{ color: "rgba(255,255,255,0.85)", fontWeight: 800, letterSpacing: "2px", fontSize: "0.72rem", marginTop: "4px" }}>
                EARNED FROM SIPPING & RECYCLING
              </p>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.66rem", color: "rgba(255,255,255,0.7)", marginTop: "12px", fontWeight: 800, letterSpacing: "1px" }}>
              <span>{pointsPerToken} POINTS = 1 T2T</span>
              <span>{tokensPreview} T2T READY</span>
            </div>
          </motion.div>

          {/* TOKENS CARD */}
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className="grid-card">
            <div className="card-header-flex">
              <h3>My T2T Account Balance</h3>
              <Coins size={18} style={{ color: "var(--green-600)" }} />
            </div>
            <div style={{ margin: "30px 0", textAlign: "center" }}>
              <div style={{ fontSize: "3.6rem", fontWeight: 900, color: "var(--green-700)", letterSpacing: "-2px", lineHeight: 1.1 }}>
                {tokens.toLocaleString()}{" "}
                <small style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 800, letterSpacing: 0 }}>T2T</small>
              </div>
              <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 600, marginTop: "8px" }}>
                {wallet?.walletAddress
                  ? "New conversions mint CODA/T2T directly to your linked Phantom wallet; in-app balance stays ready for Shop & Lottery."
                  : "Spend them in the Shop and the Lottery, or link Phantom above to mint directly to your wallet."}
              </p>
            </div>
            <button onClick={handleConvert} disabled={isConverting || !canConvert} className="redeem-form-btn">
              {isConverting
                ? "MINTING ON SOLANA..."
                : canConvert
                ? `TURN ${tokensPreview * pointsPerToken} POINTS INTO ${tokensPreview} T2T`
                : `NEED ${pointsPerToken - points} MORE POINTS`}
            </button>
          </motion.div>

          {/* STATS CARD */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="grid-card">
            <div className="card-header-flex">
              <h3>My Impact</h3>
              <Ticket size={18} style={{ color: "var(--gold)" }} />
            </div>
            <div className="balance-display" style={{ margin: "20px 0 10px" }}>
              <div className="balance-item">
                <span className="label">BOTTLES RECYCLED</span>
                <span className="value" style={{ fontSize: "2rem" }}>{wallet?.totalRecycled ?? 0}</span>
              </div>
              <div className="balance-item">
                <span className="label">LOTTERY TICKETS</span>
                <span className="value" style={{ fontSize: "2rem", color: "var(--gold)" }}>{wallet?.lotteryTickets ?? 0}</span>
              </div>
            </div>
          </motion.div>

          {/* HOW IT WORKS CARD */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="grid-card" style={{ gridColumn: "span 2" }}>
            <div className="card-header-flex">
              <h3>How your Solana rewards work</h3>
              <ArrowRightLeft size={18} style={{ color: "var(--blue)" }} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginTop: "16px" }}>
              {[
                { step: "STEP 1", text: "Connect & link Phantom on Solana Devnet (zero gas fees for users)" },
                { step: "STEP 2", text: `Scan bottle QR codes or convert points (${pointsPerToken} points = 1 T2T/CODA)` },
                { step: "STEP 3", text: "Anchor PDA mint authority mints SPL tokens and writes an on-chain ClaimReceipt" },
              ].map(({ step, text }) => (
                <div key={step} style={{ background: "var(--glass-strong)", border: "1px solid var(--glass-border)", padding: "18px", borderRadius: "14px" }}>
                  <p style={{ fontSize: "0.65rem", fontWeight: 800, color: "var(--green-700)", letterSpacing: "1px", margin: 0 }}>{step}</p>
                  <p style={{ fontSize: "0.88rem", fontWeight: 600, marginTop: "6px", lineHeight: 1.55 }}>{text}</p>
                </div>
              ))}
            </div>
            <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "16px", display: "flex", flexWrap: "wrap", gap: "12px" }}>
              <span>
                Anchor Program:{" "}
                <a href={getExplorerAddressUrl(programId)} target="_blank" rel="noreferrer" style={{ color: "var(--green-700)", fontWeight: 600 }}>
                  {shortenAddress(programId, 8)} <ExternalLink size={10} />
                </a>
              </span>
              <span>
                CODA/T2T SPL Mint:{" "}
                <a href={getExplorerAddressUrl(mintAddress)} target="_blank" rel="noreferrer" style={{ color: "var(--green-700)", fontWeight: 600 }}>
                  {shortenAddress(mintAddress, 8)} <ExternalLink size={10} />
                </a>
              </span>
            </p>
          </motion.div>

          {/* ON-CHAIN REWARD CLAIMS HISTORY */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="grid-card" style={{ gridColumn: "1 / -1" }}>
            <div className="card-header-flex">
              <h3>On-Chain Reward Receipts</h3>
              <button type="button" onClick={fetchWallet} className="table-action-btn" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
            {recentClaims.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.86rem", marginTop: "12px" }}>
                No Solana reward claims recorded yet. Scan a bottle QR code or convert points above.
              </p>
            ) : (
              <table className="t2t-table" style={{ marginTop: "12px" }}>
                <thead>
                  <tr>
                    <th>CAMPAIGN</th>
                    <th>AMOUNT</th>
                    <th>DESTINATION</th>
                    <th>STATUS</th>
                    <th style={{ textAlign: "right" }}>EXPLORER / ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {recentClaims.map((claim) => (
                    <tr key={claim._id}>
                      <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{claim.campaignCode}</td>
                      <td style={{ fontWeight: 800, color: "var(--green-700)" }}>{claim.amountTokens} T2T</td>
                      <td style={{ color: "var(--text-secondary)", fontSize: "0.8rem" }}>
                        {claim.destinationType === "phantom" ? shortenAddress(claim.recipientWallet, 5) : "T2T Treasury"}
                      </td>
                      <td>
                        <span className={`status-chip ${claim.status === "confirmed" ? "ok" : claim.status === "failed" ? "bad" : "warn"}`}>
                          {claim.status.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {claim.explorerUrl ? (
                          <a
                            href={claim.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="table-action-btn"
                            style={{ display: "inline-flex", alignItems: "center", gap: "4px", textDecoration: "none" }}
                          >
                            Explorer <ExternalLink size={11} />
                          </a>
                        ) : claim.status !== "confirmed" ? (
                          <button type="button" onClick={() => handleRetryClaim(claim._id)} className="table-action-btn">
                            Retry
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default WalletPage;
