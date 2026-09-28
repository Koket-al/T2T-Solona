import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect } from "react";
import { useAuthStore, api } from "../store/authStore";
import toast from "react-hot-toast";
import { Wallet, Lock, MapPin, Truck, Package, Store, CheckCircle2, X } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import "../pages/DashboardPage.css";

const statusLabels = {
  ready: { text: "WAITING AT STORE", color: "#b45309", bg: "var(--gold-50, #fef3c7)" },
  preparing: { text: "PREPARING DELIVERY", color: "#1d4ed8", bg: "#dbeafe" },
  delivering: { text: "OUT FOR DELIVERY", color: "#1d4ed8", bg: "#dbeafe" },
  completed: { text: "COMPLETED", color: "#15803d", bg: "var(--green-50)" },
  cancelled: { text: "CANCELLED", color: "#b91c1c", bg: "var(--red-50)" },
};

const MarketplacePage = () => {
  const { user, logout } = useAuthStore();
  const [items, setItems] = useState([]);
  const [hasAccess, setHasAccess] = useState(false);
  const [feeInTokens, setFeeInTokens] = useState(1);
  const [loading, setLoading] = useState(true);

  // Checkout modal state
  const [checkoutItem, setCheckoutItem] = useState(null);
  const [fulfilment, setFulfilment] = useState("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [buying, setBuying] = useState(false);

  // My Orders
  const [showOrders, setShowOrders] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await api.get("/marketplace/items");
      setItems(res.data.items);
      setHasAccess(res.data.hasAccess);
    } catch (err) {
      if (err.response?.status === 402) {
          setHasAccess(false);
          setFeeInTokens(err.response.data?.feeInTokens || 1);
      }
    } finally { setLoading(false); }
  };

  const fetchOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await api.get("/marketplace/orders");
      setOrders(res.data.orders);
    } catch (err) {
      toast.error("Could not load your orders");
    } finally { setOrdersLoading(false); }
  };

  useEffect(() => { fetchItems(); }, []);
  useEffect(() => { if (showOrders) fetchOrders(); }, [showOrders]);

  const handleUnlock = async () => {
    try {
      const res = await api.post("/marketplace/unlock");
      if (res.data.success) {
          toast.success(res.data.message);
          setHasAccess(true);
          if (user) user.tokenBalance = res.data.newTokenBalance;
          fetchItems();
      }
    } catch (e) {
      toast.error(e.response?.data?.message || "Could not unlock the shop");
    }
  };

  const openCheckout = (item) => {
    setCheckoutItem(item);
    setFulfilment("pickup");
    setDeliveryAddress("");
  };

  const closeCheckout = () => {
    if (!buying) setCheckoutItem(null);
  };

  const handleBuy = async () => {
    if (!checkoutItem) return;
    if (fulfilment === "delivery" && deliveryAddress.trim().length < 10) {
      return toast.error("Please enter your full delivery address");
    }
    setBuying(true);
    try {
      const res = await api.post("/marketplace/purchase", {
        itemId: checkoutItem._id,
        fulfilment,
        deliveryAddress: fulfilment === "delivery" ? deliveryAddress.trim() : undefined,
      });
      toast.success(res.data.message, { duration: 6000 });
      if (user) user.tokenBalance = res.data.newTokenBalance;
      setCheckoutItem(null);
      fetchItems();
      setShowOrders(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not buy this item");
    } finally { setBuying(false); }
  };

  const handleCompleteOrder = async (orderId) => {
    try {
      const res = await api.put(`/marketplace/orders/${orderId}/complete`);
      toast.success(res.data.message);
      fetchOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update the order");
    }
  };

  const deliveryFee = checkoutItem ? (checkoutItem.deliveryFee || 0) : 0;
  const checkoutTotal = checkoutItem ? checkoutItem.price + (fulfilment === "delivery" ? deliveryFee : 0) : 0;

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area">
        <header className="content-header">
          <div>
            <h1>Shop</h1>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Collect at the store or get it delivered
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              onClick={() => setShowOrders(!showOrders)}
              className="table-action-btn"
              style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Package size={13} /> MY ORDERS
            </button>
            <div className="header-status"><Wallet size={14} /> MY TOKENS: {user?.tokenBalance || 0} T2T</div>
          </div>
        </header>

        {/* ── MY ORDERS PANEL ── */}
        {showOrders && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: '28px' }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 12px' }}>
              My Orders <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>(waiting at the store or on the way)</span>
            </h2>
            {ordersLoading ? (
              <p style={{ color: 'var(--text-muted)', padding: '20px', textAlign: 'center' }}>Loading orders...</p>
            ) : orders.length === 0 ? (
              <div className="grid-card" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <Package size={34} style={{ margin: '0 auto 10px', color: 'var(--text-muted)' }} />
                <p style={{ margin: 0 }}>No orders yet — buy something from the shop below!</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {orders.map(order => {
                  const st = statusLabels[order.status] || statusLabels.ready;
                  const active = ["ready", "preparing", "delivering"].includes(order.status);
                  return (
                    <div key={order._id} className="grid-card" style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', padding: '14px 16px' }}>
                      <img src={order.itemImage} alt={order.itemName}
                        style={{ width: '64px', height: '64px', objectFit: 'cover', borderRadius: '12px', background: 'var(--bg)', flexShrink: 0 }}
                        onError={e => { e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23e4e9f0" width="100" height="100"/%3E%3C/svg%3E'; }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{order.itemName}</h4>
                          <span style={{ fontSize: '0.58rem', fontWeight: 800, letterSpacing: '0.5px', padding: '3px 9px', borderRadius: '999px', color: st.color, background: st.bg }}>{st.text}</span>
                        </div>
                        <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {order.pricePaid} T2T{order.deliveryFeePaid > 0 ? ` + ${order.deliveryFeePaid} T2T delivery` : ' (free delivery)'} · {new Date(order.createdAt).toLocaleDateString()}
                          {order.fulfilment === "pickup" ? " · Pickup" : " · Delivery"}
                        </p>
                        {order.fulfilment === "pickup" ? (
                          <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={11} style={{ flexShrink: 0 }} /> {order.pickupLocation || "Ask at the store counter"}
                            {order.pickupCode && <span style={{ marginLeft: '6px', fontWeight: 800, color: 'var(--green-700)' }}>Code: {order.pickupCode}</span>}
                          </p>
                        ) : (
                          <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Truck size={11} style={{ flexShrink: 0 }} /> {order.deliveryAddress}
                          </p>
                        )}
                      </div>
                      {active && (
                        <button onClick={() => handleCompleteOrder(order._id)} className="table-action-btn"
                          style={{ borderColor: 'var(--green-100)', background: 'var(--green-50)', color: 'var(--green-700)', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <CheckCircle2 size={12} /> {order.fulfilment === "pickup" ? "I PICKED IT UP" : "RECEIVED"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {!hasAccess ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid-card" style={{ textAlign: 'center', padding: '90px 30px', maxWidth: '560px', margin: '0 auto' }}>
            <div style={{
              width: '92px', height: '92px', borderRadius: '26px', margin: '0 auto 26px',
              background: 'linear-gradient(135deg, var(--green-50), var(--glass-strong))', border: '1px solid var(--green-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-sm)'
            }}>
              <Lock size={38} style={{ color: 'var(--green-600)' }} className="pulse-icon" />
            </div>
            <h2 style={{ fontWeight: 900, letterSpacing: '-1px', fontSize: '1.6rem' }}>Shop locked</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '30px', lineHeight: 1.6 }}>
              Pay {feeInTokens} T2T token{feeInTokens === 1 ? "" : "s"} to unlock the shop for 2 hours.
            </p>
            <button onClick={handleUnlock} className="btn-primary-green" style={{ maxWidth: '350px', margin: '0 auto' }}>
              Unlock for {feeInTokens} T2T
            </button>
          </motion.div>
        ) : (
          <div className="dashboard-grid shop-grid">
            {items.map((item, i) => (
              <motion.div key={item._id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -6 }} className="grid-card shop-item-card">
                <div style={{ position: 'relative', overflow: 'hidden', borderRadius: '16px' }}>
                  <img src={item.image} alt={item.name} style={{ width: '100%', height: '190px', objectFit: 'cover', display: 'block', transition: 'transform 0.4s ease' }}
                    onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)'; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }} />
                  {item.stock === 0 && (
                    <span className="status-chip dark" style={{ position: 'absolute', top: '10px', left: '10px' }}>SOLD OUT</span>
                  )}
                </div>
                <h3 style={{ margin: '16px 0 4px', fontSize: '1.02rem', fontWeight: 700, letterSpacing: 0, color: 'var(--text-primary)' }}>{item.name}</h3>
                <p style={{ color: 'var(--green-700)', fontWeight: 800, fontSize: '1.05rem', marginBottom: '6px' }}>{item.price} T2T</p>
                <p style={{ margin: '0 0 14px', fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Truck size={11} /> {item.deliveryFee > 0 ? `Delivery: ${item.deliveryFee} T2T` : 'Free delivery'} · or pick up at the store
                </p>
                <button
                  onClick={() => openCheckout(item)}
                  disabled={user?.tokenBalance < item.price || item.stock === 0}
                  className="redeem-form-btn"
                >
                  {item.stock === 0 ? "Sold out" : "Buy now"}
                </button>
              </motion.div>
            ))}
          </div>
        )}

        {/* ── CHECKOUT MODAL: PICKUP OR DELIVERY ── */}
        <AnimatePresence>
          {checkoutItem && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={closeCheckout}
              style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(4px)' }}
            >
              <motion.div
                initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 16 }}
                onClick={e => e.stopPropagation()}
                className="grid-card"
                style={{ width: '100%', maxWidth: '460px', padding: '24px', maxHeight: '90vh', overflowY: 'auto' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>How do you want it?</h3>
                  <button onClick={closeCheckout} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '18px', padding: '10px', background: 'var(--bg)', borderRadius: '12px' }}>
                  <img src={checkoutItem.image} alt={checkoutItem.name} style={{ width: '52px', height: '52px', objectFit: 'cover', borderRadius: '10px' }} />
                  <div>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem' }}>{checkoutItem.name}</p>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{checkoutItem.price} T2T</p>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
                  <button
                    onClick={() => setFulfilment("pickup")}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', padding: '16px 10px', cursor: 'pointer',
                      borderRadius: '14px', border: fulfilment === "pickup" ? '2px solid var(--green-600)' : '1.5px solid var(--border-strong)',
                      background: fulfilment === "pickup" ? 'var(--green-50)' : 'var(--bg)', color: 'var(--text-primary)'
                    }}
                  >
                    <Store size={22} style={{ color: fulfilment === "pickup" ? 'var(--green-600)' : 'var(--text-muted)' }} />
                    <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>Pick up</span>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Free — wait at store</span>
                  </button>
                  <button
                    onClick={() => setFulfilment("delivery")}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', padding: '16px 10px', cursor: 'pointer',
                      borderRadius: '14px', border: fulfilment === "delivery" ? '2px solid var(--green-600)' : '1.5px solid var(--border-strong)',
                      background: fulfilment === "delivery" ? 'var(--green-50)' : 'var(--bg)', color: 'var(--text-primary)'
                    }}
                  >
                    <Truck size={22} style={{ color: fulfilment === "delivery" ? 'var(--green-600)' : 'var(--text-muted)' }} />
                    <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>Delivery</span>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{deliveryFee > 0 ? `+${deliveryFee} T2T` : 'Free'}</span>
                  </button>
                </div>

                {fulfilment === "pickup" ? (
                  <div style={{ padding: '12px 14px', background: 'var(--green-50)', borderRadius: '12px', border: '1px solid var(--green-100)', marginBottom: '16px' }}>
                    <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 800, color: 'var(--green-700)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={13} /> Collect here after purchase
                    </p>
                    <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {checkoutItem.pickupLocation || "Ask at the store counter"}
                    </p>
                  </div>
                ) : (
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '6px', letterSpacing: '1px' }}>
                      DELIVERY ADDRESS
                    </label>
                    <textarea
                      value={deliveryAddress}
                      onChange={e => setDeliveryAddress(e.target.value)}
                      placeholder="House number, street, suburb, city…"
                      rows={3}
                      style={{ width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1.5px solid var(--border-strong)', fontSize: '0.9rem', background: 'var(--bg)', color: 'var(--text-primary)', resize: 'vertical', fontFamily: 'inherit' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'var(--bg)', borderRadius: '12px', marginBottom: '16px' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Product {checkoutItem.price} T2T{fulfilment === "delivery" && deliveryFee > 0 ? ` + delivery ${deliveryFee} T2T` : ""}
                  </span>
                  <strong style={{ color: 'var(--green-700)', fontSize: '1rem' }}>Total: {checkoutTotal} T2T</strong>
                </div>

                <button
                  onClick={handleBuy}
                  disabled={buying || user?.tokenBalance < checkoutTotal}
                  className="btn-primary-green"
                  style={{ width: '100%' }}
                >
                  {buying ? "Processing..." : user?.tokenBalance < checkoutTotal ? "Not enough tokens" : `Pay ${checkoutTotal} T2T`}
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default MarketplacePage;
