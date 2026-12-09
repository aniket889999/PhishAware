import clsx from 'clsx';
import { createContext, useCallback, useContext, useState } from 'react';
import { Loader2, X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { Fish, Link as LinkIcon, Briefcase, KeyRound, Paperclip, ShieldAlert, Crosshair, Eye, GraduationCap, Trophy, BookOpen, MailSearch, Brain } from 'lucide-react';

const Icons = { Fish, Link: LinkIcon, Briefcase, KeyRound, Paperclip, ShieldAlert, Crosshair, Eye, GraduationCap, Trophy, BookOpen, MailSearch, Brain };

export const cx = clsx;

export function PageHeader({ title, subtitle, actions, icon: Icon }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
      <div className="flex items-center gap-4">
        {Icon && <div className="grid h-12 w-12 place-items-center rounded-[10px] border border-slate-200 bg-white text-slate-700 shadow-xs"><Icon size={24} /></div>}
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-base text-slate-600">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, action, className, children, pad = true }) {
  return (
    <div className={cx('card fade-up', className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={pad ? 'p-6' : ''}>{children}</div>
    </div>
  );
}

const TONES = {
  indigo: 'bg-brand-50 text-brand-600', rose: 'bg-rose-50 text-rose-600', emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600', sky: 'bg-sky-50 text-sky-600', violet: 'bg-violet-50 text-violet-600', slate: 'bg-slate-100 text-slate-600',
};

export function Stat({ label, value, sub, icon: Icon, tone = 'indigo', delta, deltaGood }) {
  return (
    <div className="card fade-up p-6">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        {Icon && <div className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-xs"><Icon size={20} /></div>}
      </div>
      <p className="mt-3 text-3xl font-semibold text-slate-900">{value}</p>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {delta != null && (
          <span className={cx('rounded-full px-2 py-0.5 font-medium', deltaGood ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>{delta}</span>
        )}
        {sub && <span className="text-slate-500">{sub}</span>}
      </div>
    </div>
  );
}

export function Badge({ children, tone = 'slate', className }) {
  const t = {
    slate: 'bg-slate-100 text-slate-700', indigo: 'bg-brand-50 text-brand-700', emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700', amber: 'bg-amber-50 text-amber-700', sky: 'bg-sky-50 text-sky-700', violet: 'bg-violet-50 text-violet-700',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-current/15', t, className)}>{children}</span>;
}

export const LEVEL_TONE = { Beginner: 'sky', Intermediate: 'amber', Advanced: 'violet' };
export function LevelBadge({ level }) {
  if (!level) return <span className="text-xs text-slate-400">—</span>;
  return <Badge tone={LEVEL_TONE[level]}><span className="flex gap-px">{[1, 2, 3].map((i) => <span key={i} className={cx('h-2 w-1 rounded-sm', i <= { Beginner: 1, Intermediate: 2, Advanced: 3 }[level] ? 'bg-current' : 'bg-current/20')} />)}</span>{level}</Badge>;
}

export const RISK_COLORS = { Low: '#12b76a', Medium: '#f79009', High: '#ef6820', Critical: '#f04438', Unassessed: '#98a2b3' };
const RISK_TONE = { Low: 'emerald', Medium: 'amber', High: 'rose', Critical: 'rose', Unassessed: 'slate' };

export function RiskBadge({ level, score }) {
  return (
    <Badge tone={RISK_TONE[level]}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: RISK_COLORS[level] }} />
      {level}{score != null && level !== 'Unassessed' ? ` · ${score}` : ''}
    </Badge>
  );
}

export const STATUS_TONE = { draft: 'slate', scheduled: 'sky', active: 'indigo', completed: 'emerald' };

export function StatusBadge({ status }) {
  return (
    <Badge tone={STATUS_TONE[status]}>
      {status === 'active' && <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-500" /></span>}
      {status[0].toUpperCase() + status.slice(1)}
    </Badge>
  );
}

export function Difficulty({ level }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={['', 'Easy', 'Medium', 'Hard'][level]}>
      {[1, 2, 3].map((i) => <span key={i} className={cx('h-2 w-4 rounded-sm', i <= level ? ['', 'bg-emerald-400', 'bg-amber-400', 'bg-rose-500'][level] : 'bg-slate-200')} />)}
    </span>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} /> {label}</div>;
}

export function ErrorBox({ error }) {
  return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>;
}

export function Empty({ icon: Icon = Info, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400"><Icon size={22} /></div>
      <p className="font-semibold text-slate-700">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, width = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className={cx('card fade-up max-h-[90vh] w-full overflow-auto shadow-xl', width)} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Progress({ value, tone = 'brand', className }) {
  const c = { brand: 'bg-brand-600', emerald: 'bg-emerald-500', rose: 'bg-rose-500', amber: 'bg-amber-500' }[tone];
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div className={cx('h-full rounded-full transition-all duration-700', c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function RiskGauge({ score, level, size = 180 }) {
  const r = 70, c = Math.PI * r;
  const pct = level === 'Unassessed' ? 0 : score / 100;
  const color = RISK_COLORS[level] || '#94a3b8';
  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 0.62 }}>
      <svg viewBox="0 0 180 110" className="h-full w-full">
        <defs>
          <linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#12b76a" /><stop offset=".5" stopColor="#f79009" /><stop offset="1" stopColor="#f04438" /></linearGradient>
        </defs>
        <path d="M20 95 A70 70 0 0 1 160 95" fill="none" stroke="#f1f5f9" strokeWidth="14" strokeLinecap="round" />
        <path d="M20 95 A70 70 0 0 1 160 95" fill="none" stroke="url(#g)" strokeWidth="14" strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`} style={{ transition: 'stroke-dasharray 1s ease' }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="text-4xl font-semibold" style={{ color }}>{level === 'Unassessed' ? '—' : score}</div>
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{level} risk</div>
      </div>
    </div>
  );
}

export function DynIcon({ name, ...props }) {
  const I = Icons[name] || Icons.BookOpen;
  return <I {...props} />;
}

export function Avatar({ name, size = 'h-8 w-8 text-xs' }) {
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  const hue = [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
  return <div className={cx('grid shrink-0 place-items-center rounded-full font-semibold text-white', size)} style={{ background: `hsl(${hue} 55% 52%)` }}>{initials}</div>;
}

// ---------- Toasts ----------
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((msg, tone = 'success') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={cx('fade-up flex max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg',
            t.tone === 'error' ? 'bg-rose-600' : t.tone === 'warn' ? 'bg-amber-600' : 'bg-slate-900')}>
            {t.tone === 'error' || t.tone === 'warn' ? <AlertTriangle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />}
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export const chartTooltip = {
  contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.08)', fontSize: 12 },
};

// Categorical series colours (fixed order; validated reference palette). Colour follows the metric everywhere.
export const SERIES = { clicked: '#2a78d6', reported: '#eb6834', submitted: '#1baf7a', opened: '#eda100' };
export const SERIES_LABEL = { clicked: 'Click rate', reported: 'Report rate', submitted: 'Data submitted', opened: 'Open rate' };
export const axisProps = { tick: { fontSize: 11, fill: '#64748b' }, axisLine: false, tickLine: false };
