import { Link, useLocation } from "react-router-dom";
import {
  Database, LogOut, LayoutGrid, ShoppingBag, Trophy, Package,
} from "lucide-react";
import "../pages/DashboardPage.css";

const links = [
  { to: "/", icon: LayoutGrid, label: "User Hub" },
  { to: "/admin-dashboard", icon: Database, label: "Make Bottle Codes" },
  { to: "/admin/shop", icon: ShoppingBag, label: "Shop Manager" },
  { to: "/admin/lottery", icon: Trophy, label: "Lottery Manager" },
  { to: "/admin/inventory", icon: Package, label: "Inventory" },
];

const AdminSidebar = ({ onLogout }) => {
  const { pathname } = useLocation();
  const isActive = (to) => (pathname === to ? "active" : "");

  return (
    <aside className="t2t-sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-row">
          <div className="sidebar-brand-title">
            <div className="brand-logo">T2T</div>
            <span style={{ color: "var(--green-700)", fontWeight: 800 }}>ADMIN PANEL</span>
          </div>
          <button type="button" onClick={onLogout} className="mobile-logout-btn" aria-label="Logout">
            <LogOut size={14} /> LOGOUT
          </button>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Admin navigation">
        {links.map(({ to, icon: Icon, label }) => (
          <Link key={to} to={to} className={`nav-item ${isActive(to)}`}>
            <Icon size={18} /> {label}
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button type="button" onClick={onLogout} className="logout-btn-premium">
          <LogOut size={16} /> LOGOUT
        </button>
      </div>
    </aside>
  );
};

export default AdminSidebar;
