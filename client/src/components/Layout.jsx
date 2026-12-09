import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Send, Users, FileText, GraduationCap, BarChart3, ScanSearch, Inbox, Trophy, LogOut, ShieldCheck, Menu, X, GitCompareArrows, Building2, FlaskConical } from 'lucide-react';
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
    { to: '/admin/comparison', label: 'Pre/Post Comparison', icon: GitCompareArrows },
    { to: '/admin/departments', label: 'Department Analytics', icon: Building2 },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    { to: '/admin/evaluation', label: 'Project Evaluation', icon: FlaskConical },
    { to: '/admin/analyzer', label: 'Red-Flag Practice Lab', icon: ScanSearch },
  ],
  employee: [
    { to: '/app', label: 'My Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/inbox', label: 'Inbox', icon: Inbox },
    { to: '/app/training', label: 'Training', icon: GraduationCap },
    { to: '/app/leaderboard', label: 'Leaderboard', icon: Trophy },
    { to: '/app/analyzer', label: 'Practice Lab', icon: ScanSearch },
  ],
};

export function Logo({ dark }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white shadow-sm"><ShieldCheck size={18} /></div>
      <div className={cx('text-xl font-semibold tracking-tight', dark ? 'text-white' : 'text-slate-900')}>Phish<span className={dark ? 'text-brand-300' : 'text-brand-600'}>Aware</span></div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const items = NAV[user.role];

  const sidebar = (
    <aside className="flex h-full w-[280px] flex-col border-r border-slate-200 bg-white px-4 pb-6 pt-8">
      <div className="px-2"><Logo /></div>
      <div className="mt-6 px-2">
        <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">
          {user.role === 'admin' ? 'Admin console' : 'Employee portal'}
        </span>
      </div>
      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto">
        {items.map((it, i) => it.section ? (
          <div key={i} className="px-3 pb-1 pt-5 text-xs font-semibold text-slate-500">{it.section}</div>
        ) : (
          <NavLink key={it.to} to={it.to} end={it.end} onClick={() => setOpen(false)}
            className={({ isActive }) => cx('group flex items-center gap-3 rounded-md px-3 py-2 text-base font-semibold transition',
              isActive ? 'bg-slate-50 text-slate-800' : 'text-slate-700 hover:bg-slate-50 hover:text-slate-800')}>
            {({ isActive }) => <><it.icon size={20} className={isActive ? 'text-slate-500' : 'text-slate-400 group-hover:text-slate-500'} /> {it.label}</>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-6 flex items-center gap-3 border-t border-slate-200 px-2 pt-6">
        <Avatar name={user.name} size="h-10 w-10 text-sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-700">{user.name}</div>
          <div className="truncate text-sm text-slate-600">{user.department}</div>
        </div>
        <button title="Sign out" onClick={() => { logout(); nav('/login'); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-500"><LogOut size={20} /></button>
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
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 md:px-8"><Outlet /></div>
      </main>
    </div>
  );
}
