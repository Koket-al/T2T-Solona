import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect } from "react";
import { useAuthStore, api } from "../store/authStore";
import toast from "react-hot-toast";
import {
  Trophy, Ticket, Lock, Sparkles, Wallet
} from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import "../pages/DashboardPage.css";

const LotteryPage = () => {
  const { user, logout } = useAuthStore();
  const [prizes, setPrizes] = useState([]);
  const [userTickets, setUserTickets] = useState([]);
  const [hasAccess, setHasAccess] = useState(false);
  const [feeInTokens, setFeeInTokens] = useState(2);
  const [isSpinning, setIsSpinning] = useState(false);
  const [loading, setLoading] = useState(true);

  const [newTicketNumber, setNewTicketNumber] = useState(null);

  // Local live token balance (updated immediately after unlock / buying tickets)
  const [tokenBalance, setTokenBalance] = useState(user?.tokenBalance ?? 0);


  const fetchPrizes = async () => {
    setLoading(true);
    try {
      const res = await api.get("/lottery/items");
      setPrizes(res.data.items);
      setHasAccess(res.data.hasAccess);
      setUserTickets(res.data.userTickets || []);
    } catch (err) {
      if (err.response?.status === 402) {
        setHasAccess(false);
        setFeeInTokens(err.response.data?.feeInTokens || 2);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchPrizes(); }, []);

  const handleUnlock = async () => {
    try {
      const res = await api.post("/lottery/unlock");
      toast.success(res.data.message || "Lottery room unlocked!");
      setHasAccess(true);
      setTokenBalance(res.data.newTokenBalance);
      fetchPrizes();
    } catch (e) {
      toast.error(e.response?.data?.message || "Could not unlock the lottery");
    }
  };

  const handlePlay = async (prizeId) => {
    setIsSpinning(true);
    try {
      const res = await api.post("/lottery/play", { prizeId });
      setTokenBalance(res.data.newTokenBalance);

      setNewTicketNumber(res.data.luckyNumber);
      fetchPrizes();
    } catch (err) {
      toast.error(err.response?.data?.message || "Something went wrong");
    } finally {
      setIsSpinning(false);
    }
  };

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Lottery</h1>
            <p>Spend <strong style={{ color: 'var(--gold)' }}>T2T tokens</strong> and get a Lucky Number</p>
          </div>
          <div className="header-status"><Wallet size={14} /> MY TOKENS: {tokenBalance.toLocaleString()} T2T</div>
        </header>

        {!hasAccess ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card" style={{ textAlign: 'center', padding: '90px 30px', maxWidth: '560px', margin: '0 auto' }}>
            <div style={{
              width: '92px', height: '92px', borderRadius: '26px', margin: '0 auto 26px',
              background: 'linear-gradient(135deg, var(--gold-50), var(--glass-strong))', border: '1px solid #fde68a',
              display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-sm)'
            }}>
              <Lock size={38} style={{ color: 'var(--gold)' }} className="pulse-icon" />
            </div>
            <h2 style={{ fontWeight: 900, letterSpacing: '-1px', fontSize: '1.6rem' }}>Lottery room locked</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '30px', lineHeight: 1.6 }}>
              Pay {feeInTokens} T2T tokens to join the draw.
            </p>
            <button onClick={handleUnlock} className="btn-gold" style={{ maxWidth: '350px', margin: '0 auto' }}>
              Unlock for {feeInTokens} T2T
            </button>
          </motion.div>
        ) : (
          <>
            <div className="dashboard-grid shop-grid">
                {prizes.map((prize, i) => (
                <motion.div key={prize._id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -6 }} className="grid-card shop-item-card">
                    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: '16px' }}>
                      <img src={prize.image} alt={prize.name} style={{ width: '100%', height: '180px', objectFit: 'cover', display: 'block', transition: 'transform 0.4s ease' }}
                        onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)'; }}
                        onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }} />
                      <span style={{ position: 'absolute', top: '10px', left: '10px', background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(8px)', color: '#92400e', fontSize: '0.62rem', fontWeight: 800, padding: '5px 12px', borderRadius: '999px', letterSpacing: '0.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <Sparkles size={11} /> PRIZE DRAW
                      </span>
                    </div>
                    <h3 style={{ margin: '16px 0 6px', fontSize: '1.02rem', fontWeight: 700, letterSpacing: 0, color: 'var(--text-primary)' }}>{prize.name}</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b45309', margin: '10px 0 16px' }}>
                        <Ticket size={16} />
                        <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>{prize.ticketPrice} T2T / TICKET</span>
                    </div>
                    <button
                      onClick={() => handlePlay(prize._id)}
                      disabled={isSpinning || (tokenBalance < prize.ticketPrice)}
                      className="redeem-form-btn btn-gold-solid"
                    >
                    {isSpinning ? "PLEASE WAIT..." : tokenBalance < prize.ticketPrice ? "NOT ENOUGH T2T" : "BUY TICKET"}
                    </button>
                </motion.div>
                ))}
            </div>

            <h2 style={{ marginTop: '50px', fontSize: '1.2rem', fontWeight: 800, letterSpacing: '-0.4px', marginBottom: '18px' }}>Your tickets</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '18px' }}>
                {userTickets.map((t, i) => (
                    <motion.div key={t._id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04 }}
                      style={{ background: 'var(--glass)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-blur)', border: '1px solid var(--glass-border)', padding: '22px', borderRadius: '18px', textAlign: 'center', boxShadow: 'var(--glass-shadow)' }}>
                        <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', margin: 0, fontWeight: 800, letterSpacing: '1.2px' }}>{t.prizeName.toUpperCase()}</p>
                        <p style={{ fontSize: '1.7rem', fontWeight: 900, color: 'var(--gold)', margin: '6px 0', letterSpacing: '-1px' }}>#{t.ticketNumber}</p>
                        <span className={`status-chip ${t.status?.toLowerCase() === 'active' || t.status?.toLowerCase() === 'valid' ? 'ok' : 'warn'}`}>STATUS: {(t.status || 'ACTIVE').toUpperCase()}</span>
                    </motion.div>
                ))}
            </div>
          </>
        )}

        {/* Ticket Popup */}
        <AnimatePresence>
            {newTicketNumber && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                    <motion.div initial={{ scale: 0.6, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ type: 'spring', damping: 20, stiffness: 260 }} style={{ background: 'var(--glass-strong)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-blur)', border: '1px solid var(--glass-border)', borderRadius: '26px', boxShadow: 'var(--shadow-lg)', maxWidth: '360px', width: '100%', textAlign: 'center', padding: '38px 30px' }}>
                        <Trophy size={46} style={{ margin: '0 auto 12px', color: 'var(--gold)' }} />
                        <h2 style={{ fontWeight: 900, margin: 0, letterSpacing: '-0.8px' }}>Your Lucky Number!</h2>
                        <div style={{ background: 'linear-gradient(135deg, #fef3c7, #fde68a)', padding: '28px', borderRadius: '18px', margin: '20px 0', border: '2px dashed var(--gold)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.8)' }}>
                            <span style={{ fontSize: '2.4rem', fontWeight: 900, letterSpacing: '4px', color: '#78350f' }}>#{newTicketNumber}</span>
                        </div>
                        <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Your number is saved. Good luck!</p>
                        <button onClick={() => setNewTicketNumber(null)} className="btn-gold" style={{ width: '100%', marginTop: '20px' }}>Done</button>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default LotteryPage;
