import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { ShieldCheck, Target, Brain, GraduationCap, ArrowRight, Loader2, UserCog, User } from 'lucide-react';
import { useAuth } from '../auth';
import { Logo } from '../components/Layout';

const DEMO = {
  admin: { email: 'admin@acme-corp.com', password: 'Admin@123' },
  employee: { email: 'aarav.sharma@acme-corp.com', password: 'Password@123' },
};

export default function Login() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/app'} replace />;

  const submit = async (e, creds) => {
    e?.preventDefault();
    setBusy(true); setErr('');
    try {
      const u = await login(creds?.email ?? email, creds?.password ?? password);
      nav(u.role === 'admin' ? '/admin' : '/app');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-violet-600/20 blur-3xl" />
        <div className="relative"><Logo dark /></div>
        <div className="relative mt-auto max-w-lg">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">Turn your workforce into a <span className="bg-gradient-to-r from-brand-400 to-violet-400 bg-clip-text text-transparent">human firewall.</span></h1>
          <p className="mt-4 text-slate-400">Run safe phishing simulations, measure human risk with machine learning, and deliver training at the exact moment it matters.</p>
          <div className="mt-10 space-y-5">
            {[[Target, 'Realistic simulations', 'Credential lures, BEC, malicious links & attachments — with legitimate decoys.'],
              [Brain, 'ML-driven risk scoring', 'Explainable per-employee risk from behaviour and training signals.'],
              [GraduationCap, 'Point-of-failure training', 'Auto-assigned micro-lessons and quizzes the moment someone clicks.']].map(([I, t, d]) => (
              <div key={t} className="flex gap-4">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-brand-300"><I size={20} /></div>
                <div><div className="font-semibold">{t}</div><div className="text-sm text-slate-400">{d}</div></div>
              </div>
            ))}
          </div>
        </div>
        <p className="relative mt-12 text-xs text-slate-500">For authorised internal security-awareness training only. No real credentials are ever collected.</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h2>
          <p className="mt-1 text-sm text-slate-500">Sign in to your PhishAware workspace.</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div><label className="label">Work email</label><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@acme-corp.com" required /></div>
            <div><label className="label">Password</label><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required /></div>
            {err && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</div>}
            <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? <Loader2 className="animate-spin" size={16} /> : <>Sign in <ArrowRight size={16} /></>}</button>
          </form>
          <div className="my-6 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-slate-400"><div className="h-px flex-1 bg-slate-200" />Demo accounts<div className="h-px flex-1 bg-slate-200" /></div>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={(e) => submit(e, DEMO.admin)} className="card group flex flex-col items-start p-4 text-left transition hover:border-brand-300 hover:shadow-md">
              <UserCog className="text-brand-600" size={20} />
              <div className="mt-2 text-sm font-semibold text-slate-900">Security Admin</div>
              <div className="text-xs text-slate-500">Campaigns, risk & reports</div>
            </button>
            <button onClick={(e) => submit(e, DEMO.employee)} className="card group flex flex-col items-start p-4 text-left transition hover:border-brand-300 hover:shadow-md">
              <User className="text-emerald-600" size={20} />
              <div className="mt-2 text-sm font-semibold text-slate-900">Employee</div>
              <div className="text-xs text-slate-500">Inbox, training & score</div>
            </button>
          </div>
          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400"><ShieldCheck size={14} /> JWT sessions · bcrypt hashing · rate-limited login</p>
        </div>
      </div>
    </div>
  );
}
