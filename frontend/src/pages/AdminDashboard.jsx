import { motion } from "framer-motion";
import { useState, useEffect, useCallback } from "react";
import { useAuthStore, api } from "../store/authStore";
import {
  Globe,
  Cpu,
  Terminal,
  History,
  FileDown,
  Sparkles,
  ExternalLink,
  Power,
} from "lucide-react";
import toast from "react-hot-toast";
import AdminSidebar from "../components/AdminSidebar";
import { SOLANA_CLUSTER, shortenAddress } from "../utils/solanaClient";
import "../pages/DashboardPage.css";

const AdminDashboard = () => {
  const { user, logout } = useAuthStore();

  const [isGenerating, setIsGenerating] = useState(false);
  const [batches, setBatches] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [recentClaims, setRecentClaims] = useState([]);
  const [solanaInfo, setSolanaInfo] = useState(null);

  // Form State
  const [form, setForm] = useState({
    count: 10,
    batchId: "T2T-DEVNET-CAMPAIGN-2026",
    expDate: "2028-12-31",
    ingredients: "Carbonated Water, Sugar, Caramel Color, Phosphoric Acid, Caffeine",
    rewardPoints: 100,
  });

  const handleLogout = () => logout();

  const fetchHistory = useCallback(async () => {
    try {
      const [batchRes, campRes] = await Promise.all([
        api.get("/admin/batch-history"),
        api.get("/admin/campaigns"),
      ]);
      setBatches(batchRes.data.batches || []);
      setCampaigns(campRes.data.campaigns || []);
      setRecentClaims(campRes.data.recentClaims || []);
      setSolanaInfo(campRes.data.solana || null);
    } catch {
      console.error("Ledger Node Offline");
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleDownload = async (batchId) => {
    try {
      const res = await api.get(`/admin/export/${batchId}`);
      const element = document.createElement("a");
      const file = new Blob([res.data.codeList], { type: "text/plain" });
      element.href = URL.createObjectURL(file);
      element.download = `T2T_FACTORY_BATCH_${batchId}.txt`;
      document.body.appendChild(element);
      element.click();
      toast.success("Codes downloaded. Ready to print on bottles");
    } catch {
      toast.error("Could not download the codes");
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!form.batchId || !form.count || !form.expDate) {
      return toast.error("Please fill in all the fields");
    }

    setIsGenerating(true);
    try {
      const res = await api.post("/admin/generate-batch", form);
      toast.success(res.data.message, { icon: "🏭" });
      fetchHistory();
      setForm({ ...form, batchId: "" });
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not create the codes");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleCampaign = async (camp) => {
    try {
      const res = await api.put(`/admin/campaigns/${camp.campaignCode}/status`, {
        isActive: !camp.isActive,
      });
      toast.success(res.data.message);
      fetchHistory();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update campaign status");
    }
  };

  const labelStyle = {
    display: "block",
    fontSize: "0.65rem",
    fontWeight: 800,
    color: "var(--text-secondary)",
    marginBottom: "7px",
    letterSpacing: "1px",
    textTransform: "uppercase",
  };

  const inputStyle = {
    width: "100%",
    background: "var(--surface)",
    border: "1.5px solid var(--border-strong)",
    padding: "13px 15px",
    borderRadius: "10px",
    color: "var(--text-primary)",
    fontSize: "0.9rem",
    outline: "none",
    boxSizing: "border-box",
    transition: "border-color 0.2s, box-shadow 0.2s",
  };

  const inputContainerStyle = {
    background: "var(--bg)",
    padding: "14px",
    borderRadius: "12px",
    border: "1px solid var(--border)",
  };

  const focusHandler = (e) => {
    e.target.style.borderColor = "var(--green-500)";
    e.target.style.boxShadow = "0 0 0 3px rgba(18, 185, 129, 0.15)";
  };
  const blurHandler = (e) => {
    e.target.style.borderColor = "var(--border-strong)";
    e.target.style.boxShadow = "none";
  };

  return (
    <div className="t2t-main-layout">
      <AdminSidebar onLogout={handleLogout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Admin Home</h1>
            <p>
              Signed in as <strong style={{ color: "var(--green-700)" }}>{user?.name}</strong>
            </p>
          </div>
          <div className="header-status">
            <Globe size={14} className="pulse-icon" /> SOLANA {SOLANA_CLUSTER.toUpperCase()} LIVE
          </div>
        </header>

        <div className="dashboard-grid">
          {/* BATCH & CAMPAIGN PRODUCTION ENGINE */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card vault-card" style={{ gridColumn: "span 2" }}>
            <div className="card-header-flex">
              <h3>Make Bottle Codes & Register Solana Campaign</h3>
              <Cpu size={22} style={{ opacity: 0.8 }} />
            </div>
            <p style={{ color: "rgba(255,255,255,0.78)", marginBottom: "26px", fontSize: "0.9rem" }}>
              Each bottle gets two unique codes (cap + body) and initializes its Campaign PDA on Solana.
            </p>

            <form onSubmit={handleGenerate} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
              <div style={{ ...inputContainerStyle, background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)" }}>
                <label style={{ ...labelStyle, color: "rgba(255,255,255,0.8)" }}>Campaign / Batch Name</label>
                <input
                  type="text"
                  style={{ ...inputStyle, borderColor: "transparent" }}
                  onFocus={focusHandler}
                  onBlur={blurHandler}
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value.toUpperCase() })}
                  placeholder="e.g. COKE-SOL-2026"
                />
              </div>

              <div style={{ ...inputContainerStyle, background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)" }}>
                <label style={{ ...labelStyle, color: "rgba(255,255,255,0.8)" }}>How Many Bottles</label>
                <input
                  type="number"
                  style={{ ...inputStyle, borderColor: "transparent" }}
                  onFocus={focusHandler}
                  onBlur={blurHandler}
                  value={form.count}
                  onChange={(e) => setForm({ ...form, count: e.target.value })}
                />
              </div>

              <div style={{ ...inputContainerStyle, background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)" }}>
                <label style={{ ...labelStyle, color: "rgba(255,255,255,0.8)" }}>Expiry Date</label>
                <input
                  type="date"
                  style={{ ...inputStyle, borderColor: "transparent" }}
                  onFocus={focusHandler}
                  onBlur={blurHandler}
                  value={form.expDate}
                  onChange={(e) => setForm({ ...form, expDate: e.target.value })}
                />
              </div>

              <div style={{ ...inputContainerStyle, background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)" }}>
                <label style={{ ...labelStyle, color: "rgba(255,255,255,0.8)" }}>Reward per Cap QR (100 pts = 1 T2T)</label>
                <select
                  style={{ ...inputStyle, borderColor: "transparent" }}
                  value={form.rewardPoints}
                  onChange={(e) => setForm({ ...form, rewardPoints: Number(e.target.value) })}
                >
                  <option value={100}>100 points (1.0 T2T / CODA instant)</option>
                  <option value={50}>50 points (0.5 T2T / CODA)</option>
                  <option value={10}>10 points (0.1 T2T / CODA standard)</option>
                </select>
              </div>

              <div style={{ ...inputContainerStyle, gridColumn: "span 2", background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)" }}>
                <label style={{ ...labelStyle, color: "rgba(255,255,255,0.8)" }}>Ingredients</label>
                <input
                  type="text"
                  style={{ ...inputStyle, borderColor: "transparent" }}
                  onFocus={focusHandler}
                  onBlur={blurHandler}
                  value={form.ingredients}
                  onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
                  placeholder="List components"
                />
              </div>

              <button type="submit" disabled={isGenerating} className="convert-btn-ultra" style={{ gridColumn: "span 2", fontSize: "0.95rem", letterSpacing: "0.5px" }}>
                {isGenerating ? "MAKING YOUR CODES..." : "CREATE BOTTLE CODES & CAMPAIGN"}
              </button>
            </form>
          </motion.div>

          {/* COMPANY CAMPAIGNS ON SOLANA */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="grid-card" style={{ gridColumn: "span 2" }}>
            <div className="card-header-flex">
              <h3>Solana Recycling Campaigns</h3>
              <Sparkles size={18} style={{ color: "var(--green-600)" }} />
            </div>
            <table className="t2t-table">
              <thead>
                <tr>
                  <th>CAMPAIGN</th>
                  <th>CLAIMS</th>
                  <th>DISTRIBUTED</th>
                  <th>QR CODES</th>
                  <th>STATUS</th>
                  <th style={{ textAlign: "right" }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{c.name}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                        {c.campaignCode} ·{" "}
                        <a href={c.explorerUrl} target="_blank" rel="noreferrer" style={{ color: "var(--green-700)" }}>
                          PDA {shortenAddress(c.campaignPda, 4)} <ExternalLink size={10} />
                        </a>
                      </div>
                    </td>
                    <td style={{ fontWeight: 700 }}>{c.onChain?.totalClaims ?? c.totalClaims ?? 0}</td>
                    <td style={{ fontWeight: 800, color: "var(--green-700)" }}>
                      {c.onChain?.totalTokensDistributed ?? c.totalTokensDistributed ?? 0} T2T
                    </td>
                    <td style={{ color: "var(--text-secondary)", fontSize: "0.8rem" }}>
                      {c.availableCodes ?? 0} / {c.totalCodes ?? 0} unused
                    </td>
                    <td>
                      <span className={`status-chip ${c.isActive ? "ok" : "bad"}`}>
                        {c.isActive ? "ACTIVE" : "DISABLED"}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button onClick={() => handleToggleCampaign(c)} className="table-action-btn" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                        <Power size={12} /> {c.isActive ? "DISABLE" : "ENABLE"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {campaigns.length === 0 && (
              <p style={{ textAlign: "center", color: "var(--text-muted)", marginTop: "16px", fontSize: "0.86rem" }}>
                No campaigns initialized yet.
              </p>
            )}
          </motion.div>

          {/* PRODUCTION HISTORY */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="grid-card" style={{ gridColumn: "span 2" }}>
            <div className="card-header-flex">
              <h3>Codes Made So Far</h3>
              <History size={18} style={{ color: "var(--text-muted)" }} />
            </div>
            <table className="t2t-table">
              <thead>
                <tr>
                  <th>BATCH ID</th>
                  <th>UNITS (PAIRS)</th>
                  <th>UNUSED</th>
                  <th>EXPIRY</th>
                  <th style={{ textAlign: "right" }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b._id}>
                    <td style={{ fontWeight: 700, color: "var(--green-700)" }}>{b._id}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{Math.ceil(b.totalUnits / 2)} Sets ({b.totalUnits})</td>
                    <td style={{ color: "var(--text-secondary)" }}>{b.activeUnits ?? b.totalUnits}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{b.expDate}</td>
                    <td style={{ textAlign: "right" }}>
                      <button onClick={() => handleDownload(b._id)} className="table-action-btn">
                        <FileDown size={14} style={{ verticalAlign: "middle", marginRight: "5px" }} /> DOWNLOAD CODES
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {batches.length === 0 && (
              <p style={{ textAlign: "center", color: "var(--text-muted)", marginTop: "20px", fontSize: "0.88rem" }}>
                No bottle codes have been made yet.
              </p>
            )}
          </motion.div>

          {/* RECENT REWARDS DISTRIBUTED */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="grid-card" style={{ gridColumn: "span 2" }}>
            <div className="card-header-flex">
              <h3>Recent Rewards Distributed</h3>
              <Globe size={18} style={{ color: "var(--green-600)" }} />
            </div>
            {recentClaims.length === 0 ? (
              <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "0.86rem" }}>
                No reward transactions yet.
              </p>
            ) : (
              <table className="t2t-table">
                <thead>
                  <tr>
                    <th>USER</th>
                    <th>CAMPAIGN</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th style={{ textAlign: "right" }}>SOLANA TX</th>
                  </tr>
                </thead>
                <tbody>
                  {recentClaims.map((cl) => (
                    <tr key={cl._id}>
                      <td>{cl.user?.name || cl.user?.email || "User"}</td>
                      <td style={{ fontWeight: 700 }}>{cl.campaignCode}</td>
                      <td style={{ fontWeight: 800, color: "var(--green-700)" }}>{cl.amountTokens} T2T</td>
                      <td>
                        <span className={`status-chip ${cl.status === "confirmed" ? "ok" : cl.status === "failed" ? "bad" : "warn"}`}>
                          {cl.status.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {cl.explorerUrl ? (
                          <a href={cl.explorerUrl} target="_blank" rel="noreferrer" className="table-action-btn" style={{ textDecoration: "none" }}>
                            Explorer <ExternalLink size={11} />
                          </a>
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

          {/* LOGS */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="grid-card" style={{ gridColumn: "span 2" }}>
            <div className="card-header-flex">
              <h3>System Messages</h3>
              <Terminal size={18} style={{ color: "var(--blue)" }} />
            </div>
            <div style={{ fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", fontSize: "0.75rem", color: "#94a3b8", background: "linear-gradient(160deg, #0f172a, #1e293b)", padding: "24px", borderRadius: "16px", lineHeight: 2, border: "1px solid rgba(255,255,255,0.08)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06)" }}>
              <p>
                <span style={{ color: "#475569" }}>[{new Date().toLocaleTimeString()}]</span>{" "}
                <span style={{ color: "#60a5fa" }}>SYNC:</span> Anchor program{" "}
                {solanaInfo?.programId ? shortenAddress(solanaInfo.programId, 6) : "5toVKiku...syf9Wx"} connected to Solana{" "}
                {solanaInfo?.cluster || SOLANA_CLUSTER}.
              </p>
              <p>
                <span style={{ color: "#475569" }}>[{new Date().toLocaleTimeString()}]</span>{" "}
                <span style={{ color: "#34d399" }}>MINT:</span> CODA/T2T SPL Mint{" "}
                {solanaInfo?.mintAddress ? shortenAddress(solanaInfo.mintAddress, 6) : "PDA"} · Total Minted:{" "}
                {solanaInfo?.totalMinted ?? 0} T2T.
              </p>
              <p>
                <span style={{ color: "#475569" }}>[{new Date().toLocaleTimeString()}]</span>{" "}
                <span style={{ color: "#fbbf24" }}>CAMPAIGNS:</span> {campaigns.filter((c) => c.isActive).length} active recycling campaign(s) monitored on-chain.
              </p>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
