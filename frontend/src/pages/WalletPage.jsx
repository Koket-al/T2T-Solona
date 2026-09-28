import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { api, useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";
import { Coins, Recycle, Ticket, ArrowRightLeft } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import '../pages/DashboardPage.css';

const WalletPage = () => {
  const { user, logout } = useAuthStore();
  const [wallet, setWallet] = useState(null);
  const [isConverting, setIsConverting] = useState(false);


  const fetchWallet = async () => {
    try {
      const res = await api.get("/wallet/summary");
      setWallet(res.data);
    } catch (err) {
      toast.error("Could not load your wallet");
    }
  };

  useEffect(() => { fetchWallet(); }, []);

  const handleConvert = async () => {
    setIsConverting(true);
    try {
      const res = await api.post("/wallet/convert");
      toast.success(res.data.message);
      fetchWallet();
    } catch (err) {
      toast.error(err.response?.data?.message || "Conversion failed");
    } finally {
      setIsConverting(false);
    }
  };

  const points = wallet?.points ?? user?.points ?? 0;
  const tokens = wallet?.tokenBalance ?? user?.tokenBalance ?? 0;
  const pointsPerToken = wallet?.pointsPerToken || 100;
  const canConvert = points >= pointsPerToken;
  const tokensPreview = Math.floor(points / pointsPerToken);

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>My Wallet</h1>
            <p>Your points and <strong style={{ color: 'var(--green-700)' }}>T2T tokens</strong> in one place</p>
          </div>
          <div className="header-status">
            <Coins size={14} />
            <span>T2T TOKEN LIVE ON SEPOLIA</span>
          </div>
        </header>

        <div className="dashboard-grid">

          {/* POINTS CARD */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card vault-card">
            <div className="card-header-flex">
              <h3>My Points</h3>
              <Recycle size={20} />
            </div>

            <div className="balance-display" style={{ textAlign: 'center', display: 'block' }}>
                <span style={{
                    fontSize: 'clamp(3.4rem, 10vw, 5.5rem)',
                    fontWeight: 900,
                    color: 'white',
                    letterSpacing: '-3px',
                    textShadow: '0 4px 24px rgba(0,0,0,0.18)',
                    lineHeight: 1.1,
                    display: 'block'
                }}>
                    {points.toLocaleString()}
                </span>
                <p style={{ color: 'rgba(255,255,255,0.85)', fontWeight: 800, letterSpacing: '2px', fontSize: '0.72rem', marginTop: '4px' }}>
                    EARNED FROM SIPPING & RECYCLING
                </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.66rem', color: 'rgba(255,255,255,0.7)', marginTop: '12px', fontWeight: 800, letterSpacing: '1px' }}>
                <span>{pointsPerToken} POINTS = 1 T2T</span>
                <span>{tokensPreview} T2T READY</span>
            </div>
          </motion.div>

          {/* TOKENS CARD */}
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className="grid-card">
            <div className="card-header-flex">
              <h3>My T2T Tokens</h3>
              <Coins size={18} style={{ color: 'var(--green-600)' }} />
            </div>
            <div style={{ margin: '30px 0', textAlign: 'center' }}>
                <div style={{ fontSize: '3.6rem', fontWeight: 900, color: 'var(--green-700)', letterSpacing: '-2px', lineHeight: 1.1 }}>
                    {tokens.toLocaleString()} <small style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 800, letterSpacing: 0 }}>T2T</small>
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: '8px' }}>
                    Spend them in the Shop and the Lottery
                </p>
            </div>
            <button
                onClick={handleConvert}
                disabled={isConverting || !canConvert}
                className="redeem-form-btn"
            >
                {isConverting ? "CONVERTING..." : canConvert ? `TURN ${tokensPreview * pointsPerToken} POINTS INTO ${tokensPreview} T2T` : `NEED ${pointsPerToken - points} MORE POINTS`}
            </button>
          </motion.div>

          {/* STATS CARD */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="grid-card">
            <div className="card-header-flex">
              <h3>My Impact</h3>
              <Ticket size={18} style={{ color: 'var(--gold)' }} />
            </div>
            <div className="balance-display" style={{ margin: '20px 0 10px' }}>
              <div className="balance-item">
                <span className="label">BOTTLES RECYCLED</span>
                <span className="value" style={{ fontSize: '2rem' }}>{wallet?.totalRecycled ?? 0}</span>
              </div>
              <div className="balance-item">
                <span className="label">LOTTERY TICKETS</span>
                <span className="value" style={{ fontSize: '2rem', color: 'var(--gold)' }}>{wallet?.lotteryTickets ?? 0}</span>
              </div>
            </div>
          </motion.div>

          {/* HOW IT WORKS CARD */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="grid-card" style={{ gridColumn: 'span 2' }}>
            <div className="card-header-flex">
              <h3>How your money works</h3>
              <ArrowRightLeft size={18} style={{ color: 'var(--blue)' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginTop: '16px' }}>
              {[
                { step: 'STEP 1', text: 'Drink and scan the cap code, recycle at the Smart Bin' },
                { step: 'STEP 2', text: `Turn your points into T2T tokens here (${pointsPerToken} points = 1 T2T)` },
                { step: 'STEP 3', text: 'Spend T2T tokens in the Shop and the Lottery' },
              ].map(({ step, text }) => (
                <div key={step} style={{ background: 'var(--glass-strong)', border: '1px solid var(--glass-border)', padding: '18px', borderRadius: '14px' }}>
                  <p style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--green-700)', letterSpacing: '1px', margin: 0 }}>{step}</p>
                  <p style={{ fontSize: '0.88rem', fontWeight: 600, marginTop: '6px', lineHeight: 1.55 }}>{text}</p>
                </div>
              ))}
            </div>
            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '16px' }}>
              Every conversion mints real T2T tokens on the Sepolia test network (contract: {import.meta.env.VITE_T2T_TOKEN_ADDRESS || 'not deployed yet'}).
            </p>
          </motion.div>

        </div>
      </main>
    </div>
  );
};

export default WalletPage;
