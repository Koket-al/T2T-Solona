import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { useAuthStore, api } from "../store/authStore";
import {
  Globe, Cpu, Terminal, History, FileDown, ArrowRightLeft
} from "lucide-react";
import toast from "react-hot-toast";
import AdminSidebar from "../components/AdminSidebar";
import '../pages/DashboardPage.css';

const AdminDashboard = () => {
  const { user, logout } = useAuthStore();

  const [isGenerating, setIsGenerating] = useState(false);
  const [batches, setBatches] = useState([]);
  const [conversionRate, setConversionRate] = useState(100);
  const [rateInput, setRateInput] = useState("100");
  const [isSavingRate, setIsSavingRate] = useState(false);

  // Form State
  const [form, setForm] = useState({
    count: 50,
    batchId: "T2T-BATCH-2026",
    expDate: "",
    ingredients: "Carbonated Water, Sugar, Caramel Color, Phosphoric Acid, Caffeine"
  });

  const handleLogout = () => logout();
  const fetchHistory = async () => {
    try {
        const res = await api.get("/admin/batch-history");
        setBatches(res.data.batches);
    } catch (err) {
        console.error("Ledger Node Offline");
    }
  };

  const fetchConversionRate = async () => {
    try {
      const res = await api.get("/admin/conversion-rate");
      if (res.data?.pointsPerToken) {
        setConversionRate(res.data.pointsPerToken);
        setRateInput(String(res.data.pointsPerToken));
      }
    } catch (err) {
      console.error("Could not load conversion rate");
    }
  };

  useEffect(() => {
    fetchHistory();
    fetchConversionRate();
  }, []);

  const handleSaveRate = async (e) => {
    e.preventDefault();
    const numericRate = Number.parseInt(rateInput, 10);
    if (!Number.isInteger(numericRate) || numericRate < 1 || numericRate > 1000000) {
      return toast.error("Enter a whole number between 1 and 1,000,000");
    }
    setIsSavingRate(true);
    try {
      const res = await api.put("/admin/conversion-rate", { pointsPerToken: numericRate });
      setConversionRate(res.data.pointsPerToken);
      setRateInput(String(res.data.pointsPerToken));
      toast.success(res.data.message || "Conversion rate updated");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update conversion rate");
    } finally {
      setIsSavingRate(false);
    }
  };

  // 3. EXPORT HASHES
  const handleDownload = async (batchId) => {
    try {
        const res = await api.get(`/admin/export/${batchId}`);
        const element = document.createElement("a");
        const file = new Blob([res.data.codeList], {type: 'text/plain'});
        element.href = URL.createObjectURL(file);
        element.download = `T2T_FACTORY_BATCH_${batchId}.txt`;
        document.body.appendChild(element);
        element.click();
        toast.success("Codes downloaded. Ready to print on bottles");
    } catch (e) {
        toast.error("Could not download the codes");
    }
  };

  // 4. EXECUTE GENERATION
  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!form.batchId || !form.count || !form.expDate) {
        return toast.error("Please fill in all the fields");
    }

    setIsGenerating(true);
    try {
      const res = await api.post("/admin/generate-batch", form);
      toast.success(res.data.message, { icon: '🏭' });
      fetchHistory();
      setForm({ ...form, batchId: "" });
    } catch (err) {
        toast.error(err.response?.data?.message || "Could not create the codes");
    } finally {
        setIsGenerating(false);
    }
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.65rem',
    fontWeight: 800,
    color: 'var(--text-secondary)',
    marginBottom: '7px',
    letterSpacing: '1px',
    textTransform: 'uppercase'
  };

  const inputStyle = {
    width: '100%',
    background: 'var(--surface)',
    border: '1.5px solid var(--border-strong)',
    padding: '13px 15px',
    borderRadius: '10px',
    color: 'var(--text-primary)',
    fontSize: '0.9rem',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 0.2s, box-shadow 0.2s'
  };

  const inputContainerStyle = {
    background: 'var(--bg)',
    padding: '14px',
    borderRadius: '12px',
    border: '1px solid var(--border)'
  };

  const focusHandler = (e) => {
    e.target.style.borderColor = 'var(--green-500)';
    e.target.style.boxShadow = '0 0 0 3px rgba(18, 185, 129, 0.15)';
  };
  const blurHandler = (e) => {
    e.target.style.borderColor = 'var(--border-strong)';
    e.target.style.boxShadow = 'none';
  };

  // --- FULL ADMIN DASHBOARD ---
  return (
    <div className="t2t-main-layout">
      <AdminSidebar onLogout={handleLogout} />

      {/* MAIN CONTENT */}
      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Admin Home</h1>
            <p>Signed in as <strong style={{ color: 'var(--green-700)' }}>{user?.name}</strong></p>
          </div>
          <div className="header-status">
            <Globe size={14} className="pulse-icon" /> T2T TOKEN LIVE
          </div>
        </header>

        <div className="dashboard-grid">

          {/* BATCH PRODUCTION ENGINE */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card vault-card grid-span-full">
            <div className="card-header-flex">
                <h3>Make Bottle Codes</h3>
                <Cpu size={22} style={{ opacity: 0.8 }} />
            </div>
            <p style={{ color: 'rgba(255,255,255,0.78)', marginBottom: '26px', fontSize: '0.9rem' }}>
              Each bottle gets two unique codes: one for the cap and one for the body.
            </p>

            <form onSubmit={handleGenerate} className="responsive-grid-2">

               <div style={{ ...inputContainerStyle, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <label style={{ ...labelStyle, color: 'rgba(255,255,255,0.8)' }}>Batch Name</label>
                  <input
                    type="text"
                    style={{ ...inputStyle, borderColor: 'transparent' }}
                    onFocus={focusHandler}
                    onBlur={blurHandler}
                    value={form.batchId}
                    onChange={e => setForm({...form, batchId: e.target.value})}
                    placeholder="e.g. COKE-ETH-001"
                  />
               </div>

               <div style={{ ...inputContainerStyle, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <label style={{ ...labelStyle, color: 'rgba(255,255,255,0.8)' }}>How Many Bottles</label>
                  <input
                    type="number"
                    style={{ ...inputStyle, borderColor: 'transparent' }}
                    onFocus={focusHandler}
                    onBlur={blurHandler}
                    value={form.count}
                    onChange={e => setForm({...form, count: e.target.value})}
                  />
               </div>

               <div style={{ ...inputContainerStyle, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <label style={{ ...labelStyle, color: 'rgba(255,255,255,0.8)' }}>Expiry Date</label>
                  <input
                    type="date"
                    style={{ ...inputStyle, borderColor: 'transparent' }}
                    onFocus={focusHandler}
                    onBlur={blurHandler}
                    value={form.expDate}
                    onChange={e => setForm({...form, expDate: e.target.value})}
                  />
               </div>

               <div style={{ ...inputContainerStyle, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <label style={{ ...labelStyle, color: 'rgba(255,255,255,0.8)' }}>Ingredients</label>
                  <input
                    type="text"
                    style={{ ...inputStyle, borderColor: 'transparent' }}
                    onFocus={focusHandler}
                    onBlur={blurHandler}
                    value={form.ingredients}
                    onChange={e => setForm({...form, ingredients: e.target.value})}
                    placeholder="List components"
                  />
               </div>

               <button type="submit" disabled={isGenerating} className="convert-btn-ultra grid-span-full" style={{ fontSize: '0.95rem', letterSpacing: '0.5px' }}>
                 {isGenerating ? "MAKING YOUR CODES..." : "CREATE BOTTLE CODES"}
               </button>
            </form>
          </motion.div>

          {/* CONVERSION RATE CONTROL */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }} className="grid-card grid-span-full">
            <div className="card-header-flex">
              <h3>Token Conversion Rate</h3>
              <ArrowRightLeft size={18} style={{ color: 'var(--green-600)' }} />
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '18px' }}>
              Control how many recycling points equal <strong>1 T2T token</strong>. Currently:{" "}
              <strong style={{ color: 'var(--green-700)' }}>{conversionRate} points = 1 T2T</strong>.
            </p>
            <form onSubmit={handleSaveRate} style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: '1 1 240px' }}>
                <label style={labelStyle}>Points per 1 T2T Token</label>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  style={inputStyle}
                  onFocus={focusHandler}
                  onBlur={blurHandler}
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  placeholder="e.g. 100"
                />
              </div>
              <button
                type="submit"
                disabled={isSavingRate}
                className="table-action-btn"
                style={{ padding: '14px 24px', fontSize: '0.82rem', fontWeight: 800 }}
              >
                {isSavingRate ? "SAVING..." : "SAVE CONVERSION RATE"}
              </button>
            </form>
          </motion.div>

          {/* PRODUCTION HISTORY */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="grid-card grid-span-full">
            <div className="card-header-flex">
                <h3>Codes Made So Far</h3>
                <History size={18} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div className="table-scroll">
              <table className="t2t-table">
                  <thead>
                      <tr>
                          <th>BATCH ID</th>
                          <th>UNITS (PAIRS)</th>
                          <th>EXPIRY</th>
                          <th style={{ textAlign: 'right' }}>ACTION</th>
                      </tr>
                  </thead>
                  <tbody>
                      {batches.map(b => (
                          <tr key={b._id}>
                              <td style={{ fontWeight: 700, color: 'var(--green-700)' }}>{b._id}</td>
                              <td style={{ color: 'var(--text-secondary)' }}>{b.totalUnits / 2} Sets</td>
                              <td style={{ color: 'var(--text-secondary)' }}>{b.expDate}</td>
                              <td style={{ textAlign: 'right' }}>
                                  <button onClick={() => handleDownload(b._id)} className="table-action-btn">
                                      <FileDown size={14} style={{ verticalAlign: 'middle', marginRight: '5px' }} /> DOWNLOAD CODES
                                  </button>
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
            </div>
            {batches.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '20px', fontSize: '0.88rem' }}>No bottle codes have been made yet.</p>}
          </motion.div>

          {/* LOGS */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="grid-card grid-span-full">
             <div className="card-header-flex"><h3>System Messages</h3><Terminal size={18} style={{ color: 'var(--blue)' }} /></div>
             <div style={{ fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", fontSize: '0.75rem', color: '#94a3b8', background: 'linear-gradient(160deg, #0f172a, #1e293b)', padding: '18px', borderRadius: '16px', lineHeight: 2, border: '1px solid rgba(255,255,255,0.08)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)', wordBreak: 'break-word', overflowX: 'auto' }}>
                <p><span style={{ color: '#475569' }}>[{new Date().toLocaleTimeString()}]</span> <span style={{ color: '#60a5fa' }}>SYNC:</span> T2T token node connected to Solana Devnet.</p>
                <p><span style={{ color: '#475569' }}>[{new Date().toLocaleTimeString()}]</span> <span style={{ color: '#34d399' }}>LEDGER:</span> Identity T2T-9902 verified by AI Vision node.</p>
                <p><span style={{ color: '#475569' }}>[{new Date().toLocaleTimeString()}]</span> <span style={{ color: '#fbbf24' }}>WARN:</span> Batch {form.batchId || '—'} pending industrial etching confirmation.</p>
             </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
