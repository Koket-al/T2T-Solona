import { motion } from "framer-motion";
import { useState, useEffect, useCallback } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useAuthStore, api } from "../store/authStore";
import toast from "react-hot-toast";
import { Recycle, ExternalLink, CheckCircle2, AlertTriangle, RefreshCw, Sparkles } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import PhantomWalletBar from "../components/PhantomWalletBar";
import QrScannerPanel from "../components/QrScannerPanel";
import { SOLANA_CLUSTER, shortenAddress } from "../utils/solanaClient";
import "../pages/DashboardPage.css";

const DashboardPage = () => {
  const { user, logout, convertPointsToTokens } = useAuthStore();
  const { publicKey } = useWallet();

  const [scanResult, setScanResult] = useState(null);
  const [scanError, setScanError] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [convertTx, setConvertTx] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [balanceRefresh, setBalanceRefresh] = useState(0);

  const fetchCampaigns = useCallback(async () => {
    try {
      const res = await api.get("/rewards/campaigns");
      const list = res.data.campaigns || [];
      setCampaigns(list);
      if (list.length > 0 && !selectedCampaign) {
        setSelectedCampaign(list[0].campaignCode);
      }
    } catch {
      // Non-fatal if campaigns fail to load initially
    }
  }, [selectedCampaign]);

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  const handleScanCode = async (hash) => {
    setIsScanning(true);
    setScanError(null);
    setScanResult(null);

    try {
      const payload = { hash: hash.toUpperCase() };
      if (publicKey && user?.walletAddress === publicKey.toBase58()) {
        payload.walletAddress = publicKey.toBase58();
      }
      const res = await api.post("/rewards/scan", payload);
      setScanResult(res.data);
      if (res.data.mode === "points") {
        useAuthStore.setState((state) => {
          const updated = {
            ...state.user,
            points: res.data.newPoints ?? (state.user?.points || 0) + (res.data.pointsAdded || 0),
          };
          localStorage.setItem("user", JSON.stringify(updated));
          return { user: updated };
        });
      }
      toast.success(res.data.message);
      setBalanceRefresh((n) => n + 1);
      fetchCampaigns();
    } catch (err) {
      const errData = err.response?.data || {};
      const msg = errData.message || "Code not valid";
      setScanError({
        message: msg,
        claimId: errData.claimId || null,
        retryable: Boolean(errData.retryable),
      });
      toast.error(msg);
    } finally {
      setIsScanning(false);
    }
  };

  const handleRetryClaim = async (claimId) => {
    setIsScanning(true);
    try {
      const res = await api.post(`/rewards/claims/${claimId}/retry`);
      setScanError(null);
      setScanResult({
        mode: "solana",
        tokensMinted: res.data.tokensMinted,
        txSignature: res.data.txSignature,
        explorerUrl: res.data.explorerUrl,
        claimReceiptPda: res.data.claimReceiptPda,
        message: res.data.message,
      });
      toast.success(res.data.message);
      setBalanceRefresh((n) => n + 1);
      fetchCampaigns();
    } catch (err) {
      toast.error(err.response?.data?.message || "Retry failed");
    } finally {
      setIsScanning(false);
    }
  };

  const handleConvert = async () => {
    setIsConverting(true);
    try {
      const res = await convertPointsToTokens();
      setConvertTx(res);
      toast.success(res.message);
      setBalanceRefresh((n) => n + 1);
      fetchCampaigns();
    } catch (e) {
      toast.error(e.response?.data?.message || "You need at least 100 points");
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>My Dashboard</h1>
            <p>
              ID: <span className="text-red-500">{user?.recyclerId}</span>
            </p>
          </div>
          <div className="header-status">
            <Recycle size={14} className="pulse-icon" />
            <span>SOLANA {SOLANA_CLUSTER.toUpperCase()} LIVE</span>
          </div>
        </header>

        <div className="dashboard-grid">
          <PhantomWalletBar
            refreshTrigger={balanceRefresh}
            onWalletLinked={() => setBalanceRefresh((n) => n + 1)}
          />

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card vault-card">
            <div className="card-header-flex">
              <h3>My Money</h3>
              <Recycle size={22} style={{ opacity: 0.8 }} />
            </div>
            <div className="balance-display">
              <div className="balance-item">
                <span className="label">POINTS</span>
                <span className="value">{user?.points || 0}</span>
              </div>
              <div className="balance-item gold-text">
                <span className="label">T2T TOKENS</span>
                <span className="value">{user?.tokenBalance || 0}</span>
              </div>
            </div>
            <button onClick={handleConvert} disabled={isConverting} className="convert-btn-ultra">
              {isConverting ? "MINTING ON SOLANA..." : "TURN POINTS INTO T2T TOKENS"}
            </button>
            <p style={{ color: "rgba(255,255,255,0.72)", fontSize: "0.72rem", marginTop: "10px", textAlign: "center", fontWeight: 700, letterSpacing: "0.6px" }}>
              100 points = 1 T2T (CODA) SPL token
              {user?.walletAddress ? " · Mints to linked Phantom" : " · Link Phantom to receive on-chain"}
            </p>
            {convertTx?.explorerUrl && (
              <div style={{ textAlign: "center", marginTop: "8px" }}>
                <a
                  href={convertTx.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#fde68a", fontSize: "0.74rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}
                >
                  View Conversion Tx on Solana Explorer <ExternalLink size={12} />
                </a>
              </div>
            )}
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="grid-card">
            <h3>Scan or Enter Bottle QR Code</h3>
            <p style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: 0, marginBottom: "14px" }}>
              {user?.walletAddress
                ? "Phantom linked — valid QR codes mint CODA/T2T SPL tokens straight to your wallet."
                : "Earn points right away, or connect & link Phantom above for instant on-chain SPL rewards."}
            </p>

            <QrScannerPanel onSubmitCode={handleScanCode} isSubmitting={isScanning} />

            {scanResult && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "14px",
                  borderRadius: "12px",
                  background: "var(--green-50)",
                  border: "1px solid var(--green-100)",
                  fontSize: "0.82rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--green-700)", fontWeight: 800 }}>
                  <CheckCircle2 size={16} />
                  {scanResult.mode === "solana"
                    ? `SOLANA REWARD CONFIRMED: +${scanResult.tokensMinted} T2T (CODA)`
                    : `SUCCESS: +${scanResult.pointsAdded} points added`}
                </div>
                {scanResult.txSignature && (
                  <div style={{ marginTop: "8px", fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "4px" }}>
                    <span>Tx: {shortenAddress(scanResult.txSignature, 10)}</span>
                    {scanResult.claimReceiptPda && (
                      <span>On-chain Receipt PDA: {shortenAddress(scanResult.claimReceiptPda, 8)}</span>
                    )}
                    {scanResult.explorerUrl && (
                      <a
                        href={scanResult.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "var(--green-700)", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px", marginTop: "2px" }}
                      >
                        Verify Transaction on Solana Explorer <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {scanError && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "var(--red-50)",
                  border: "1px solid #fecaca",
                  color: "#b91c1c",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <AlertTriangle size={15} />
                  <span>{scanError.message}</span>
                </div>
                {scanError.retryable && scanError.claimId && (
                  <button
                    type="button"
                    onClick={() => handleRetryClaim(scanError.claimId)}
                    className="table-action-btn"
                    style={{ marginTop: "10px", display: "inline-flex", alignItems: "center", gap: "5px" }}
                  >
                    <RefreshCw size={12} /> Retry Solana Claim
                  </button>
                )}
              </div>
            )}
          </motion.div>

          {/* COMPANY RECYCLING CAMPAIGNS */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }} className="grid-card" style={{ gridColumn: "1 / -1" }}>
            <div className="card-header-flex">
              <h3>Company Recycling Campaigns</h3>
              <Sparkles size={18} style={{ color: "var(--green-600)" }} />
            </div>

            {campaigns.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.86rem", margin: 0 }}>
                No campaigns published yet. Ask an admin to generate a bottle campaign batch.
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "14px", marginTop: "12px" }}>
                {campaigns.map((camp) => {
                  const isSelected = selectedCampaign === camp.campaignCode;
                  return (
                    <div
                      key={camp._id}
                      onClick={() => setSelectedCampaign(camp.campaignCode)}
                      style={{
                        cursor: "pointer",
                        background: isSelected ? "var(--green-50)" : "var(--glass-strong)",
                        border: isSelected ? "1.5px solid var(--green-600)" : "1px solid var(--glass-border)",
                        borderRadius: "14px",
                        padding: "16px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                        <strong style={{ fontSize: "0.92rem", color: "var(--text-primary)" }}>{camp.name}</strong>
                        <span className={`status-chip ${camp.isActive ? "ok" : "bad"}`}>
                          {camp.isActive ? "ACTIVE" : "DISABLED"}
                        </span>
                      </div>
                      <p style={{ margin: "6px 0", fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                        {camp.companyName || "T2T Technologies"} · Code: <strong>{camp.campaignCode}</strong>
                      </p>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "8px" }}>
                        <span>Reward: <strong>{camp.rewardPoints / 100} T2T</strong> / bottle</span>
                        <span>Claims: <strong>{camp.onChain?.totalClaims ?? camp.totalClaims ?? 0}</strong></span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.73rem", color: "var(--text-muted)", marginTop: "6px" }}>
                        <span>Distributed: {camp.onChain?.totalTokensDistributed ?? camp.totalTokensDistributed ?? 0} T2T</span>
                        <span>{camp.availableCodes ?? 0} unused QR</span>
                      </div>
                      {camp.explorerUrl && (
                        <a
                          href={camp.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          style={{ marginTop: "8px", display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.72rem", fontWeight: 700, color: "var(--green-700)" }}
                        >
                          Campaign PDA <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default DashboardPage;
