import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard, ShoppingBag, Trophy, ShieldCheck, Wallet, LogOut, Recycle,
} from "lucide-react";
import "../pages/DashboardPage.css";

const links = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/marketplace", icon: ShoppingBag, label: "Shop" },
  { to: "/lottery", icon: Trophy, label: "Lottery" },
  { to: "/safety-verification", icon: ShieldCheck, label: "Food Safety" },
  { to: "/smart-bin", icon: Recycle, label: "Smart Bin" },
  { to: "/wallet", icon: Wallet, label: "My Wallet" },
];

const AppSidebar = ({ onLogout }) => {
  const { pathname } = useLocation();
  const isActive = (to) => (pathname === to ? "active" : "");

  return (
    <aside className="t2t-sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-row">
          <div className="sidebar-brand-title">
            <div className="brand-logo">T2T</div>
            <span>TECHNOLOGIES</span>
          </div>
          <button type="button" className="mobile-logout-btn" onClick={onLogout} aria-label="Logout">
            <LogOut size={14} /> LOGOUT
          </button>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        {links.map(({ to, icon: Icon, label }) => (
          <Link key={to} to={to} className={`nav-item ${isActive(to)}`}>
            <Icon size={20} /> {label}
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button type="button" className="logout-btn-premium" onClick={onLogout}>
          <LogOut size={18} /> LOGOUT
        </button>
      </div>
    </aside>
  );
};

export default AppSidebar;
