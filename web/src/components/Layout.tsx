import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Brain, CircleHelp, Home, LogOut, Puzzle, Timer, User, Users, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import Tour from './Tour';

const NAV = [
  { to: '/', label: 'Trang chủ', icon: Home, end: true },
  { to: '/training', label: 'Mini training', icon: Brain },
  { to: '/study', label: 'Học tập', icon: Timer },
  { to: '/group', label: 'Nhóm', icon: Users },
  { to: '/profile', label: 'Hồ sơ', icon: User },
];

export default function Layout() {
  const { profile, saveProfile } = useApp();
  const [tour, setTour] = useState(!profile.tour_done);
  const closeTour = () => {
    setTour(false);
    if (!profile.tour_done) saveProfile({ tour_done: true }).catch(() => {});
  };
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
        <div className="sidebar-foot stack" style={{ gap: 6 }}>
          <NavLink to="/extension" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Puzzle size={22} aria-hidden="true" /><span>Extension</span>
          </NavLink>
          <button className="nav-link" onClick={() => setTour(true)}>
            <CircleHelp size={22} aria-hidden="true" /><span>Hướng dẫn</span>
          </button>
          <button className="nav-link" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
            <LogOut size={22} aria-hidden="true" /><span>Đăng xuất</span>
          </button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
      <nav className="bottom-nav" aria-label="Điều hướng chính">{links}</nav>
      {tour && <Tour onClose={closeTour} />}
    </div>
  );
}
