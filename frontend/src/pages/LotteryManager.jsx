import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { api, useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";
import {
  Trophy, Plus, Trash2, Pencil, X
} from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";
import ImagePicker from "../components/ImagePicker";
import '../pages/DashboardPage.css';

const LotteryManager = () => {
  const { logout } = useAuthStore();

  const [prizes, setPrizes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({ name: "", ticketPrice: "", image: "" });

  const handleImageChange = (dataUri) => setForm((f) => ({ ...f, image: dataUri }));

  const fetchPrizes = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/lottery/prizes");
      setPrizes(res.data.prizes);
    } catch (err) {
      toast.error("Failed to load prizes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPrizes(); }, []);

  const resetForm = () => {
    setForm({ name: "", ticketPrice: "", image: "" });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.ticketPrice || !form.image) {
      return toast.error("Name, ticket price and an image are required");
    }
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/admin/lottery/prizes/${editingId}`, form);
        toast.success("Prize updated");
      } else {
        await api.post("/admin/lottery/prizes", form);
        toast.success("Prize added to the lottery");
      }
      resetForm();
      fetchPrizes();
    } catch (err) {
      toast.error(err.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (prize) => {
    setForm({ name: prize.name, ticketPrice: prize.ticketPrice, image: prize.image });
    setEditingId(prize._id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}" from the lottery?`)) return;
    try {
      await api.delete(`/admin/lottery/prizes/${id}`);
      toast.success("Prize removed");
      fetchPrizes();
    } catch (err) {
      toast.error("Delete failed");
    }
  };

  const handleToggleActive = async (prize) => {
    try {
      await api.put(`/admin/lottery/prizes/${prize._id}`, { isActive: !prize.isActive });
      fetchPrizes();
    } catch (err) {
      toast.error("Update failed");
    }
  };

  return (
    <div className="t2t-main-layout">
      <AdminSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Lottery Manager</h1>
            <p>Create prize draws users buy tickets for with <strong style={{ color: 'var(--gold)' }}>T2T Tokens</strong></p>
          </div>
          {!showForm && (
            <button onClick={() => setShowForm(true)} className="btn-primary-green" style={{ padding: '11px 20px', fontSize: '0.85rem', background: 'var(--gold)', boxShadow: '0 4px 14px rgba(245, 158, 11, 0.3)' }}>
              <Plus size={16} /> Add Prize
            </button>
          )}
        </header>

        {/* ── ADD / EDIT FORM ── */}
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="grid-card" style={{ marginBottom: '24px' }}>
            <div className="card-header-flex">
              <h3>{editingId ? "Edit Prize" : "New Prize"}</h3>
              <button onClick={resetForm} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '6px', letterSpacing: '1px' }}>PRIZE NAME</label>
                <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Electric Motorbike"
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1.5px solid var(--border-strong)', fontSize: '0.9rem', background: 'var(--bg)', color: 'var(--text-primary)' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '6px', letterSpacing: '1px' }}>TICKET PRICE (T2T TOKENS)</label>
                <input type="number" min="1" value={form.ticketPrice} onChange={e => setForm({ ...form, ticketPrice: e.target.value })} placeholder="50"
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1.5px solid var(--border-strong)', fontSize: '0.9rem', background: 'var(--bg)', color: 'var(--text-primary)' }} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <ImagePicker value={form.image} onChange={handleImageChange} label="PRIZE IMAGE" />
              </div>
              <div style={{ display: 'flex', gap: '10px', gridColumn: '1 / -1' }}>
                <button type="submit" disabled={saving} className="btn-primary-green" style={{ flex: 1, background: 'var(--gold)', boxShadow: '0 4px 14px rgba(245, 158, 11, 0.3)' }}>
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add Prize"}
                </button>
                <button type="button" onClick={resetForm} className="btn-outline-slate">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}

        {/* ── PRIZE LIST ── */}
        {loading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px' }}>Loading prizes...</p>
        ) : prizes.length === 0 ? (
          <div className="grid-card" style={{ textAlign: 'center', padding: '60px 30px' }}>
            <Trophy size={44} style={{ margin: '0 auto 16px', color: 'var(--text-muted)' }} />
            <h3 style={{ marginBottom: '8px' }}>No prizes yet</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Click "Add Prize" to create your first lottery draw.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: '20px' }}>
            {prizes.map(prize => (
              <motion.div key={prize._id} whileHover={{ y: -4 }} className="grid-card" style={{ opacity: prize.isActive ? 1 : 0.55 }}>
                <div style={{ position: 'relative' }}>
                  <img src={prize.image} alt={prize.name} style={{ width: '100%', height: '150px', objectFit: 'cover', borderRadius: '12px', background: 'var(--bg)' }}
                    onError={e => { e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23e4e9f0" width="100" height="100"/%3E%3C/svg%3E'; }} />
                  {!prize.isActive && (
                    <span style={{ position: 'absolute', top: '10px', right: '10px', background: 'var(--red-50)', color: 'var(--red)', fontSize: '0.6rem', fontWeight: 800, padding: '4px 10px', borderRadius: '999px', letterSpacing: '0.5px' }}>HIDDEN</span>
                  )}
                </div>
                <h3 style={{ margin: '14px 0 4px', fontSize: '1rem', fontWeight: 700, textTransform: 'none', letterSpacing: 0, color: 'var(--text-primary)' }}>{prize.name}</h3>
                <p style={{ color: 'var(--gold)', fontWeight: 800, margin: 0 }}>Ticket: {prize.ticketPrice} T2T</p>
                <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
                  <button onClick={() => handleEdit(prize)} className="table-action-btn" style={{ flex: 1 }}><Pencil size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> EDIT</button>
                  <button onClick={() => handleToggleActive(prize)} className="table-action-btn" style={{ flex: 1 }}>
                    {prize.isActive ? 'HIDE' : 'SHOW'}
                  </button>
                  <button onClick={() => handleDelete(prize._id, prize.name)} className="table-action-btn" style={{ borderColor: '#fecaca', background: 'var(--red-50)', color: '#b91c1c' }}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default LotteryManager;
