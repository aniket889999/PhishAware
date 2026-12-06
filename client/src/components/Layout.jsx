import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Send, Users, FileText, GraduationCap, BarChart3, ScanSearch, Inbox, Trophy, LogOut, ShieldCheck, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth';
import { Avatar, cx } from './ui';

const NAV = {
  admin: [
    { section: 'Monitor' },
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/campaigns', label: 'Campaigns', icon: Send },
    { to: '/admin/employees', label: 'Employees & Risk', icon: Users },
    { section: 'Content' },
    { to: '/admin/templates', label: 'Templates', icon: FileText },
    { to: '/admin/training', label: 'Training', icon: GraduationCap },
    { section: 'Insights' },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    { to: '/admin/analyzer', label: 'Email Analyzer', icon: ScanSearch },
  ],
  employee: [
    { to: '/app', label: 'My Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/inbox', label: 'Inbox', icon: Inbox },
    { to: '/app/training', label: 'Training', icon: GraduationCap },
    { to: '/app/leaderboard', label: 'Leaderboard', icon: Trophy },
    { to: '/app/analyzer', label: 'Check an Email', icon: ScanSearch },
  ],
};

export function Logo({ dark }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-lg shadow-brand-600/30"><ShieldCheck size={20} /></div>
      <div className={cx('text-lg font-extrabold tracking-tight', dark ? 'text-white' : 'text-slate-900')}>Phish<span className="text-brand-500">Aware</span></div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const items = NAV[user.role];

  const sidebar = (
    <aside className="flex h-full w-64 flex-col bg-slate-950 px-3 py-5 text-slate-300">
      <div className="px-3"><Logo dark /></div>
      <div className="mx-3 mt-4 rounded-lg bg-white/5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {user.role === 'admin' ? 'Admin Console' : 'Employee Portal'}
      </div>
      <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto">
        {items.map((it, i) => it.section ? (
          <div key={i} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{it.section}</div>
        ) : (
          <NavLink key={it.to} to={it.to} end={it.end} onClick={() => setOpen(false)}
            className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
              isActive ? 'bg-brand-600 text-white shadow-lg shadow-brand-900/40' : 'hover:bg-white/5 hover:text-white')}>
            <it.icon size={18} /> {it.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">
        <Avatar name={user.name} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">{user.name}</div>
          <div className="truncate text-xs text-slate-400">{user.department}</div>
        </div>
        <button title="Sign out" onClick={() => { logout(); nav('/login'); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><LogOut size={16} /></button>
      </div>
    </aside>
  );

  return (
    <div className="flex h-full">
      <div className="hidden lg:block">{sidebar}</div>
      {open && <div className="fixed inset-0 z-40 flex lg:hidden"><div>{sidebar}</div><div className="flex-1 bg-black/40" onClick={() => setOpen(false)} /></div>}
      <main className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur lg:hidden">
          <Logo />
          <button onClick={() => setOpen(!open)} className="rounded-lg p-2 hover:bg-slate-100">{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
        <div className="mx-auto max-w-7xl px-5 py-8 lg:px-10"><Outlet /></div>
      </main>
    </div>
  );
}
