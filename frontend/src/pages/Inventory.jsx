import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { api, useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";
import {
  Trophy, Package, Boxes, AlertTriangle, Users, Ticket, Hash, RefreshCw
} from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";
import '../pages/DashboardPage.css';

const Inventory = () => {
  const { logout } = useAuthStore();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/inventory");
      setData(res.data);
    } catch (err) {
      toast.error("Failed to load inventory");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchInventory(); }, []);

  return (
    <div className="t2t-main-layout">
      <AdminSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Inventory</h1>
            <p>Live stock & economy overview across the whole <strong style={{ color: 'var(--green-700)' }}>T2T ecosystem</strong></p>
          </div>
          <button onClick={fetchInventory} className="btn-outline-slate" style={{ padding: '10px 18px', fontSize: '0.82rem' }} disabled={loading}>
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} /> Refresh
          </button>
        </header>

        {loading && !data ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '60px' }}>Loading inventory...</p>
        ) : !data ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '60px' }}>No data available.</p>
        ) : (
          <>
            {/* ── SUMMARY CARDS ── */}
            <div className="dashboard-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: '24px' }}>
              <div className="grid-card" style={{ padding: '22px' }}>
                <Boxes size={20} style={{ color: 'var(--green-600)', marginBottom: '10px' }} />
                <p style={{ fontSize: '1.8rem', fontWeight: 900, letterSpacing: '-1px', margin: 0 }}>{data.summary.totalProducts}</p>
                <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 800, letterSpacing: '1px', margin: 0 }}>PRODUCTS</p>
              </div>
              <div className="grid-card" style={{ padding: '22px' }}>
                <AlertTriangle size={20} style={{ color: 'var(--gold)', marginBottom: '10px' }} />
                <p style={{ fontSize: '1.8rem', fontWeight: 900, letterSpacing: '-1px', margin: 0 }}>{data.summary.lowStockCount}</p>
                <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 800, letterSpacing: '1px', margin: 0 }}>LOW STOCK</p>
              </div>
              <div className="grid-card" style={{ padding: '22px' }}>
                <Ticket size={20} style={{ color: 'var(--blue)', marginBottom: '10px' }} />
                <p style={{ fontSize: '1.8rem', fontWeight: 900, letterSpacing: '-1px', margin: 0 }}>{data.summary.totalTickets}</p>
                <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 800, letterSpacing: '1px', margin: 0 }}>LOTTERY TICKETS</p>
              </div>
              <div className="grid-card" style={{ padding: '22px' }}>
                <Users size={20} style={{ color: 'var(--green-600)', marginBottom: '10px' }} />
                <p style={{ fontSize: '1.8rem', fontWeight: 900, letterSpacing: '-1px', margin: 0 }}>{data.summary.totalUsers}</p>
                <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 800, letterSpacing: '1px', margin: 0 }}>REGISTERED USERS</p>
              </div>
            </div>

            <div className="dashboard-grid">
              {/* ── PRODUCT STOCK TABLE ── */}
              <div className="grid-card" style={{ gridColumn: 'span 2' }}>
                <div className="card-header-flex">
                  <h3>Marketplace Stock</h3>
                  <Boxes size={18} style={{ color: 'var(--text-muted)' }} />
                </div>
                {data.products.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', textAlign: 'center', padding: '20px' }}>No products in the marketplace yet. Add them in the Shop Manager.</p>
                ) : (
                  <table className="t2t-table">
                    <thead>
                      <tr>
                        <th>PRODUCT</th>
                        <th>PRICE</th>
                        <th>STOCK</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.products.map(p => (
                        <tr key={p._id}>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</td>
                          <td style={{ color: 'var(--text-secondary)' }}>{p.price} T2T</td>
                          <td>
                            <span style={{
                              fontWeight: 800,
                              color: p.stock === 0 ? '#b91c1c' : p.stock <= 10 ? '#b45309' : 'var(--green-700)'
                            }}>
                              {p.stock}
                            </span>
                          </td>
                          <td>
                            <span className={`status-chip ${p.stock === 0 ? 'bad' : p.stock <= 10 ? 'warn' : 'ok'}`}>
                              {p.stock === 0 ? 'OUT' : p.stock <= 10 ? 'LOW' : p.isActive ? 'OK' : 'HIDDEN'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* ── LOTTERY PRIZES ── */}
              <div className="grid-card" style={{ gridColumn: 'span 2' }}>
                <div className="card-header-flex">
                  <h3>Lottery Prizes</h3>
                  <Trophy size={18} style={{ color: 'var(--text-muted)' }} />
                </div>
                {data.prizes.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', textAlign: 'center', padding: '20px' }}>No prizes configured yet. Add them in the Lottery Manager.</p>
                ) : (
                  <table className="t2t-table">
                    <thead>
                      <tr>
                        <th>PRIZE</th>
                        <th>TICKET PRICE</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.prizes.map(pr => (
                        <tr key={pr._id}>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{pr.name}</td>
                          <td style={{ color: 'var(--text-secondary)' }}>{pr.ticketPrice} T2T</td>
                          <td>
                            <span className={`status-chip ${pr.isActive ? 'ok' : 'bad'}`}>
                              {pr.isActive ? 'ACTIVE' : 'HIDDEN'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* ── ECOSYSTEM STATS ── */}
              <div className="grid-card vault-card" style={{ gridColumn: 'span 2' }}>
                <div className="card-header-flex">
                  <h3>Ecosystem Totals</h3>
                  <Hash size={18} />
                </div>
                <div className="balance-display" style={{ margin: '20px 0 10px' }}>
                  <div className="balance-item">
                    <span className="label">BOTTLE HASHES ISSUED</span>
                    <span className="value" style={{ fontSize: '2rem' }}>{data.summary.totalHashes.toLocaleString()}</span>
                  </div>
                  <div className="balance-item">
                    <span className="label">ACTIVE PRODUCTS</span>
                    <span className="value" style={{ fontSize: '2rem' }}>{data.summary.activeProducts}</span>
                  </div>
                  <div className="balance-item">
                    <span className="label">OUT OF STOCK</span>
                    <span className="value" style={{ fontSize: '2rem', color: '#fbbf24' }}>{data.summary.outOfStock}</span>
                  </div>
                  <div className="balance-item">
                    <span className="label">ACTIVE CAMPAIGNS</span>
                    <span className="value" style={{ fontSize: '2rem' }}>{data.summary.activeCampaigns ?? 0}</span>
                  </div>
                  <div className="balance-item">
                    <span className="label">SOLANA MINTED</span>
                    <span className="value" style={{ fontSize: '2rem', color: '#a7f3d0' }}>{data.solana?.totalMinted ?? 0} T2T</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default Inventory;
