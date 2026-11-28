import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { useAuthStore, api } from "../store/authStore";
import toast from "react-hot-toast";
import { Recycle } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import '../pages/DashboardPage.css';

const DashboardPage = () => {
  const { user, logout, convertPointsToTokens } = useAuthStore();
  const [manualCode, setManualCode] = useState("");
  const [status, setStatus] = useState("");
  const [isConverting, setIsConverting] = useState(false);
  const [pointsPerToken, setPointsPerToken] = useState(100);

  useEffect(() => {
    api.get("/rewards/conversion-rate")
      .then((res) => {
        if (res.data?.pointsPerToken) setPointsPerToken(res.data.pointsPerToken);
      })
      .catch(() => {});
  }, []);

  const handleClaim = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post("/rewards/scan", { hash: manualCode.toUpperCase() });
      setStatus(`SUCCESS: +${res.data.pointsAdded} points added`);
      useAuthStore.setState((state) => {
        if (!state.user) return {};
        const updatedUser = { ...state.user, points: (state.user.points || 0) + res.data.pointsAdded };
        localStorage.setItem("user", JSON.stringify(updatedUser));
        return { user: updatedUser };
      });
    } catch (err) {
      setStatus(err.response?.data?.message || "ERROR: Code not valid");
    }
  };

  const handleConvert = async () => {
    setIsConverting(true);
    try {
      const res = await convertPointsToTokens();
      if (res.pointsPerToken) setPointsPerToken(res.pointsPerToken);
      toast.success(res.message);
    } catch (e) {
      toast.error(e.response?.data?.message || `You need at least ${pointsPerToken} points`);
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
            <div><h1>My Dashboard</h1><p>ID: <span className="text-red-500">{user?.recyclerId}</span></p></div>
            <div className="header-status"><Recycle size={14} className="pulse-icon" /><span>T2T TOKEN LIVE</span></div>
        </header>

        <div className="dashboard-grid">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card vault-card">
            <div className="card-header-flex">
              <h3>My Money</h3>
              <Recycle size={22} style={{ opacity: 0.8 }} />
            </div>
            <div className="balance-display">
                <div className="balance-item"><span className="label">POINTS</span><span className="value">{user?.points || 0}</span></div>
                <div className="balance-item gold-text"><span className="label">T2T TOKENS</span><span className="value">{user?.tokenBalance || 0}</span></div>
            </div>
            <button onClick={handleConvert} disabled={isConverting} className="convert-btn-ultra">
              {isConverting ? "CONVERTING..." : "TURN POINTS INTO T2T TOKENS"}
            </button>
            <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: '0.72rem', marginTop: '10px', textAlign: 'center', fontWeight: 700, letterSpacing: '0.6px' }}>
              {pointsPerToken} {pointsPerToken === 1 ? "point" : "points"} = 1 T2T token
            </p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="grid-card">
            <h3>Enter The Code Under The Cap</h3>
            <form onSubmit={handleClaim} className="redeem-form">
              <input type="text" value={manualCode} onChange={(e) => setManualCode(e.target.value.toUpperCase())} maxLength={8} placeholder="8-DIGIT CODE" />
              <button type="submit">GET MY REWARD</button>
            </form>
            {status && <div className="status-pill">{status}</div>}
          </motion.div>
        </div>
      </main>
    </div>
  );
};
export default DashboardPage;
