import { NavLink, Outlet } from 'react-router-dom';
import { Brain, Home, LogOut, Timer, User, Users, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';

const NAV = [
  { to: '/', label: 'Trang chủ', icon: Home, end: true },
  { to: '/training', label: 'Mini training', icon: Brain },
  { to: '/study', label: 'Học tập', icon: Timer },
  { to: '/group', label: 'Nhóm', icon: Users },
  { to: '/profile', label: 'Hồ sơ', icon: User },
];

export default function Layout() {
  const links = NAV.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
      <Icon size={22} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  ));
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Điều hướng chính">
        <div className="brand"><span className="brand-mark"><Zap size={20} aria-hidden="true" /></span>Pauz</div>
        <nav className="stack" style={{ gap: 6 }}>{links}</nav>
        <div className="sidebar-foot">
          <button className="btn ghost block" onClick={() => supabase.auth.signOut()}>
            <LogOut size={18} aria-hidden="true" /> Đăng xuất
          </button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
      <nav className="bottom-nav" aria-label="Điều hướng chính">{links}</nav>
    </div>
  );
}
