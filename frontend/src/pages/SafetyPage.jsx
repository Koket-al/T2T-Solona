import { motion } from "framer-motion";
import { useState } from "react";
import { useAuthStore, api } from "../store/authStore";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import AppSidebar from "../components/AppSidebar";
import "../pages/DashboardPage.css";

const SafetyPage = () => {
  const { logout } = useAuthStore();
  const [code, setCode] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);


  const handleCheck = async (e) => {
    if (e) e.preventDefault();
    if (!code) return;
    setLoading(true);
    setReport(null);

    const bottleHash = code.toUpperCase();

    try {
      const res = await api.post("/rewards/safety-check", { hash: bottleHash });
      setReport(res.data.safetyReport);
      toast.success("Code verified. Product info unlocked");
    } catch (err) {
      toast.error(err.response?.data?.message || "That bottle code is not valid");
    } finally { setLoading(false); }
  };

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div><h1>Check Your Drink</h1><p>See if your product is real before you drink it — always free</p></div>
          <div className="header-status"><CheckCircle2 size={14} /> FREE CHECK</div>
        </header>

        <div className="dashboard-grid" style={{ gridTemplateColumns: '1fr' }}>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card" style={{ maxWidth: '600px', margin: '0 auto', width: '100%' }}>
            <h3>Verify Before You Drink</h3>
            <form onSubmit={handleCheck} className="redeem-form">
              <input type="text" placeholder="8-DIGIT CODE" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} />
              <button type="submit" disabled={loading}>{loading ? "CHECKING..." : "CHECK PRODUCT"}</button>
            </form>
          </motion.div>

          {report && (
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="grid-card" style={{ maxWidth: '800px', margin: '26px auto 0', border: '1px solid var(--green-100)', background: 'linear-gradient(135deg, var(--green-50), var(--glass-strong))' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: 'var(--green-700)', marginBottom: '26px' }}>
                <ShieldCheck size={36} className="pulse-icon" /> <h2 style={{ margin: 0, fontWeight: 900, letterSpacing: '-0.8px', fontSize: '1.35rem' }}>Product is real</h2>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '26px' }}>
                <div className="balance-item"><span className="label" style={{ color: 'var(--green-700)' }}>BATCH NUMBER</span><span className="value" style={{ fontSize: '1.35rem', color: 'var(--text-primary)' }}>{report.batch}</span></div>
                <div className="balance-item"><span className="label" style={{ color: 'var(--green-700)' }}>STATUS</span><span className="value" style={{ fontSize: '1.35rem', color: 'var(--green-700)' }}>AUTHENTIC</span></div>
                <div className="balance-item"><span className="label" style={{ color: 'var(--green-700)' }}>MFG DATE</span><span className="value" style={{ fontSize: '1.35rem', color: 'var(--text-primary)' }}>{report.mfg}</span></div>
                <div className="balance-item"><span className="label" style={{ color: 'var(--green-700)' }}>EXPIRY</span><span className="value" style={{ fontSize: '1.35rem', color: '#b45309' }}>{report.exp}</span></div>
              </div>
              <div style={{ marginTop: '30px', background: 'var(--glass-strong)', padding: '22px', borderRadius: '16px', border: '1px solid var(--green-100)' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.65rem', fontWeight: 800, letterSpacing: '1.2px', margin: '0 0 8px' }}>WHAT IS INSIDE</p>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)', lineHeight: 1.7 }}>{report.ingredients}</p>
                <p style={{ marginTop: '10px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>Origin: {report.origin}</p>
              </div>
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );
};

export default SafetyPage;
