import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { api, useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";
import {
  ShoppingBag, Plus, Trash2, Pencil, X, PackagePlus, Lock, MapPin, Truck, ClipboardList, CheckCircle2
} from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";
import ImagePicker from "../components/ImagePicker";
import '../pages/DashboardPage.css';

const ShopManager = () => {
  const { logout } = useAuthStore();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({ name: "", price: "", image: "", stock: 0, pickupLocation: "", deliveryFee: 0 });

  // Orders panel (pickup / delivery fulfilment)
  const [showOrders, setShowOrders] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const handleImageChange = (dataUri) => setForm((f) => ({ ...f, image: dataUri }));

  /*
   * LOCK RULE (mirrors the backend): once a product is sold out or has
   * been purchased at least once, its details are frozen. Admins can
   * only HIDE or SHOW it. The backend enforces this too.
   */
  const isLocked = (item) => item.stock === 0 || (item.soldCount ?? 0) > 0;

  // Quick restock: add N units to a product with one click
  const handleRestock = async (item) => {
    if (isLocked(item)) {
      return toast.error("This product is locked (sold out or already purchased) and cannot be restocked or edited.");
    }
    const input = window.prompt(`Restock "${item.name}" — how many units to add?`, "50");
    if (input === null) return;
    const qty = parseInt(input, 10);
    if (Number.isNaN(qty) || qty <= 0) {
      return toast.error("Enter a positive number of units");
    }
    try {
      const res = await api.put(`/admin/shop/items/${item._id}`, { stock: item.stock + qty });
      toast.success(`Added ${qty} units to "${item.name}". Stock: ${res.data.item.stock}`);
      fetchItems();
    } catch (err) {
      toast.error(err.response?.data?.message || "Restock failed");
    }
  };

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/shop/items");
      setItems(res.data.items);
    } catch (err) {
      toast.error("Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  const fetchOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await api.get("/admin/shop/orders");
      setOrders(res.data.orders);
    } catch (err) {
      toast.error("Failed to load orders");
    } finally { setOrdersLoading(false); }
  };

  useEffect(() => { fetchItems(); }, []);
  useEffect(() => { if (showOrders) fetchOrders(); }, [showOrders]);

  const setOrderStatus = async (orderId, status) => {
    try {
      const res = await api.put(`/admin/shop/orders/${orderId}/status`, { status });
      toast.success(res.data.message);
      fetchOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || "Update failed");
    }
  };

  const resetForm = () => {
    setForm({ name: "", price: "", image: "", stock: 0, pickupLocation: "", deliveryFee: 0 });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.price || !form.image) {
      return toast.error("Name, price and an image are required");
    }
    setSaving(true);
    try {
      // Ensure price and stock are real numbers for the backend validators
      const payload = {
        ...form,
        price: Number(form.price),
        stock: Number(form.stock),
        deliveryFee: Number(form.deliveryFee) || 0,
        pickupLocation: (form.pickupLocation || "").trim(),
      };
      if (editingId) {
        await api.put(`/admin/shop/items/${editingId}`, payload);
        toast.success("Product updated");
      } else {
        await api.post("/admin/shop/items", payload);
        toast.success("Product added to marketplace");
      }
      resetForm();
      fetchItems();
    } catch (err) {
      toast.error(err.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item) => {
    if (isLocked(item)) {
      return toast.error("This product is locked (sold out or already purchased). You can only hide or show it.");
    }
    setForm({
      name: item.name,
      price: item.price,
      image: item.image,
      stock: item.stock,
      pickupLocation: item.pickupLocation || "",
      deliveryFee: item.deliveryFee ?? 0,
    });
    setEditingId(item._id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}" from the marketplace?`)) return;
    try {
      await api.delete(`/admin/shop/items/${id}`);
      toast.success("Product removed");
      fetchItems();
    } catch (err) {
      toast.error("Delete failed");
    }
  };

  const handleToggleActive = async (item) => {
    try {
      await api.put(`/admin/shop/items/${item._id}`, { isActive: !item.isActive });
      fetchItems();
    } catch (err) {
      toast.error("Update failed");
    }
  };

  const inputStyle = { width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1.5px solid var(--border-strong)', fontSize: '0.9rem', background: 'var(--bg)', color: 'var(--text-primary)' };
  const labelStyle = { display: 'block', fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '6px', letterSpacing: '1px' };

  return (
    <div className="t2t-main-layout">
      <AdminSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Shop Manager</h1>
            <p>Add and manage products sold in the <strong style={{ color: 'var(--green-700)' }}>Marketplace</strong></p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => setShowOrders(!showOrders)}
              className="table-action-btn"
              style={{ padding: '9px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <ClipboardList size={14} /> ORDERS
            </button>
            {!showForm && (
              <button onClick={() => setShowForm(true)} className="btn-primary-green" style={{ padding: '11px 20px', fontSize: '0.85rem' }}>
                <Plus size={16} /> Add Product
              </button>
            )}
          </div>
        </header>

        {/* ── ORDERS PANEL (pickup / delivery fulfilment) ── */}
        {showOrders && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: '28px' }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 12px' }}>Shop Orders</h2>
            {ordersLoading ? (
              <p style={{ color: 'var(--text-muted)', padding: '20px', textAlign: 'center' }}>Loading orders...</p>
            ) : orders.length === 0 ? (
              <div className="grid-card" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <ClipboardList size={34} style={{ margin: '0 auto 10px', color: 'var(--text-muted)' }} />
                <p style={{ margin: 0 }}>No orders yet.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {orders.map(order => {
                  const active = ["ready", "preparing", "delivering"].includes(order.status);
                  const buyerName = order.buyer?.username || order.buyer?.email || "Unknown buyer";
                  return (
                    <div key={order._id} className="grid-card" style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', padding: '14px 16px', flexWrap: 'wrap' }}>
                      <img src={order.itemImage} alt={order.itemName}
                        style={{ width: '56px', height: '56px', objectFit: 'cover', borderRadius: '12px', background: 'var(--bg)', flexShrink: 0 }}
                        onError={e => { e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23e4e9f0" width="100" height="100"/%3E%3C/svg%3E'; }} />
                      <div style={{ flex: 1, minWidth: 'min(220px, 100%)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{order.itemName}</h4>
                          <span style={{ fontSize: '0.58rem', fontWeight: 800, letterSpacing: '0.5px', padding: '3px 9px', borderRadius: '999px', background: '#0f172a', color: '#fff', textTransform: 'uppercase' }}>{order.status}</span>
                          <span style={{ fontSize: '0.58rem', fontWeight: 800, letterSpacing: '0.5px', padding: '3px 9px', borderRadius: '999px', background: order.fulfilment === 'pickup' ? 'var(--gold-50, #fef3c7)' : '#dbeafe', color: order.fulfilment === 'pickup' ? '#b45309' : '#1d4ed8' }}>
                            {order.fulfilment === 'pickup' ? 'PICKUP' : 'DELIVERY'}
                          </span>
                        </div>
                        <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          Buyer: <strong>{buyerName}</strong> · {order.pricePaid} T2T{order.deliveryFeePaid > 0 ? ` + ${order.deliveryFeePaid} T2T delivery` : ''} · {new Date(order.createdAt).toLocaleDateString()}
                        </p>
                        {order.fulfilment === 'pickup' ? (
                          <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={11} /> {order.pickupLocation || 'Store counter'} · Code: <strong style={{ color: 'var(--green-700)' }}>{order.pickupCode}</strong>
                          </p>
                        ) : (
                          <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Truck size={11} /> Deliver to: {order.deliveryAddress}
                          </p>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {order.fulfilment === 'delivery' && order.status === 'preparing' && (
                          <button onClick={() => setOrderStatus(order._id, 'delivering')} className="table-action-btn"
                            style={{ borderColor: 'var(--green-100)', background: 'var(--green-50)', color: 'var(--green-700)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Truck size={12} /> SEND FOR DELIVERY
                          </button>
                        )}
                        {active && (
                          <button onClick={() => setOrderStatus(order._id, 'completed')} className="table-action-btn"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <CheckCircle2 size={12} /> MARK HANDED OVER
                          </button>
                        )}
                        {active && (
                          <button onClick={() => setOrderStatus(order._id, 'cancelled')} className="table-action-btn"
                            style={{ borderColor: '#fecaca', background: 'var(--red-50)', color: '#b91c1c' }}>
                            CANCEL
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* ── ADD / EDIT FORM ── */}
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="grid-card" style={{ marginBottom: '24px' }}>
            <div className="card-header-flex">
              <h3>{editingId ? "Edit Product" : "New Product"}</h3>
              <button onClick={resetForm} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              <div>
                <label style={labelStyle}>PRODUCT NAME</label>
                <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Classic Coke 350ml" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>PRICE (T2T TOKENS)</label>
                <input type="number" min="1" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="15" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>STOCK</label>
                <input type="number" min="0" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} placeholder="100" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}><Truck size={11} style={{ verticalAlign: 'middle', marginRight: '4px' }} />DELIVERY FEE (T2T, 0 = FREE)</label>
                <input type="number" min="0" value={form.deliveryFee} onChange={e => setForm({ ...form, deliveryFee: e.target.value })} placeholder="2" style={inputStyle} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}><MapPin size={11} style={{ verticalAlign: 'middle', marginRight: '4px' }} />STORE PICKUP LOCATION (WHERE BUYERS COLLECT)</label>
                <input type="text" value={form.pickupLocation} onChange={e => setForm({ ...form, pickupLocation: e.target.value })} placeholder="e.g. T2T Store — 21 Main Rd, Harare CBD (counter 3)" style={inputStyle} />
                <p style={{ margin: '6px 0 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Buyers see this address after purchase — they collect the product here, or pay the delivery fee to get it brought to them.
                </p>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <ImagePicker value={form.image} onChange={handleImageChange} label="PRODUCT IMAGE" />
              </div>
              <div style={{ display: 'flex', gap: '10px', gridColumn: '1 / -1' }}>
                <button type="submit" disabled={saving} className="btn-primary-green" style={{ flex: 1 }}>
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add Product"}
                </button>
                <button type="button" onClick={resetForm} className="btn-outline-slate">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}

        {/* ── PRODUCT LIST ── */}
        {loading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px' }}>Loading products...</p>
        ) : items.length === 0 ? (
          <div className="grid-card" style={{ textAlign: 'center', padding: '60px 30px' }}>
            <ShoppingBag size={44} style={{ margin: '0 auto 16px', color: 'var(--text-muted)' }} />
            <h3 style={{ marginBottom: '8px' }}>No products yet</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Click "Add Product" to create your first marketplace item.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: '20px' }}>
            {items.map(item => (
              <motion.div key={item._id} whileHover={{ y: -4 }} className="grid-card" style={{ opacity: item.isActive ? 1 : 0.55 }}>
                <div style={{ position: 'relative' }}>
                  <img src={item.image} alt={item.name} style={{ width: '100%', height: '150px', objectFit: 'cover', borderRadius: '12px', background: 'var(--bg)' }}
                    onError={e => { e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23e4e9f0" width="100" height="100"/%3E%3C/svg%3E'; }} />
                  {item.stock === 0 && (
                    <span style={{ position: 'absolute', top: '10px', left: '10px', background: '#0f172a', color: '#fff', fontSize: '0.6rem', fontWeight: 800, padding: '4px 10px', borderRadius: '999px', letterSpacing: '0.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Lock size={10} /> {item.soldCount > 0 ? `SOLD OUT · ${item.soldCount} SOLD` : 'OUT OF STOCK'}
                    </span>
                  )}
                  {isLocked(item) ? (
                    <span style={{ position: 'absolute', top: '10px', right: '10px', background: 'var(--gold-50)', color: '#b45309', fontSize: '0.6rem', fontWeight: 800, padding: '4px 10px', borderRadius: '999px', letterSpacing: '0.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Lock size={10} /> {item.isActive ? 'LOCKED' : 'HIDDEN · LOCKED'}
                    </span>
                  ) : !item.isActive && (
                    <span style={{ position: 'absolute', top: '10px', right: '10px', background: 'var(--red-50)', color: 'var(--red)', fontSize: '0.6rem', fontWeight: 800, padding: '4px 10px', borderRadius: '999px', letterSpacing: '0.5px' }}>HIDDEN</span>
                  )}
                </div>
                <h3 style={{ margin: '14px 0 4px', fontSize: '1rem', fontWeight: 700, textTransform: 'none', letterSpacing: 0, color: 'var(--text-primary)' }}>{item.name}</h3>
                <p style={{ color: 'var(--green-700)', fontWeight: 800, margin: 0 }}>
                  {item.price} T2T · Stock: {item.stock}{(item.soldCount ?? 0) > 0 ? ` · Sold: ${item.soldCount}` : ''}
                </p>
                <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                  <MapPin size={11} /> {item.pickupLocation || 'No pickup location set'}
                  <span style={{ color: 'var(--border-strong)' }}>·</span>
                  <Truck size={11} /> {item.deliveryFee > 0 ? `${item.deliveryFee} T2T delivery` : 'Free delivery'}
                </p>
                <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
                  <button onClick={() => handleRestock(item)} disabled={isLocked(item)} className="table-action-btn"
                    style={{ flex: 1, borderColor: 'var(--green-100)', background: 'var(--green-50)', color: 'var(--green-700)', opacity: isLocked(item) ? 0.45 : 1, cursor: isLocked(item) ? 'not-allowed' : 'pointer' }}>
                    <PackagePlus size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> RESTOCK
                  </button>
                  <button onClick={() => handleEdit(item)} disabled={isLocked(item)} className="table-action-btn"
                    style={{ flex: 1, opacity: isLocked(item) ? 0.45 : 1, cursor: isLocked(item) ? 'not-allowed' : 'pointer' }}>
                    <Pencil size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> EDIT
                  </button>
                  <button onClick={() => handleToggleActive(item)} className="table-action-btn" style={{ flex: 1 }}>
                    {item.isActive ? 'HIDE' : 'SHOW'}
                  </button>
                  <button onClick={() => handleDelete(item._id, item.name)} className="table-action-btn" style={{ borderColor: '#fecaca', background: 'var(--red-50)', color: '#b91c1c' }}>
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

export default ShopManager;
