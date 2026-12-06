import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MousePointerClick, Flag, KeyRound, Mail, GraduationCap, Cpu, TrendingUp, TrendingDown } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { fmtDate } from '../../api';
import { Card, Spinner, ErrorBox, RiskGauge, Avatar, Badge, Stat, Empty, RiskBadge, LevelBadge } from '../../components/ui';
import RiskHistory from '../../components/RiskHistory';

export function RiskFactors({ factors }) {
  const max = Math.max(...factors.map((f) => Math.abs(f.impact)), 0.01);
  return (
    <ul className="space-y-3">
      {factors.filter((f) => Math.abs(f.impact) > 0.005).map((f) => (
        <li key={f.key}>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 text-slate-700">{f.impact > 0 ? <TrendingUp size={14} className="text-rose-500" /> : <TrendingDown size={14} className="text-emerald-500" />}{f.label}</span>
            <span className={`text-xs font-semibold ${f.impact > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{f.impact > 0 ? 'raises' : 'lowers'} risk</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${f.impact > 0 ? 'bg-rose-400' : 'bg-emerald-400'}`} style={{ width: `${(Math.abs(f.impact) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

function Outcome({ h }) {
  if (h.submitted_at) return <Badge tone="rose"><KeyRound size={11} /> Submitted data</Badge>;
  if (h.clicked_at) return <Badge tone="rose"><MousePointerClick size={11} /> Clicked</Badge>;
  if (h.reported_at) return <Badge tone="emerald"><Flag size={11} /> Reported</Badge>;
  if (h.opened_at) return <Badge tone="amber">Opened, ignored</Badge>;
  return <Badge>Not opened</Badge>;
}

export default function EmployeeDetail() {
  const { id } = useParams();
  const { data: u, error, loading } = useFetch(`/admin/employees/${id}`);
  if (loading && !u) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const r = u.risk;
  return (
    <>
      <Link to="/admin/employees" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"><ArrowLeft size={16} /> Employees</Link>
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={u.name} size="h-14 w-14 text-lg" />
        <div><h1 className="text-2xl font-semibold text-slate-900">{u.name}</h1><p className="text-sm text-slate-500">{u.title} · {u.department} · {u.email}</p></div>
        <div className="ml-auto"><RiskBadge level={r.level} score={r.score} /></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Risk score" subtitle={<span className="inline-flex items-center gap-1"><Cpu size={12} /> {r.engine === 'ml' ? 'Logistic-regression model' : 'Rule-based fallback'}</span>}>
          <RiskGauge score={r.score} level={r.level} />
          <div className="mt-6"><RiskFactors factors={r.factors} /></div>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-4">
            <Stat label="Simulations" value={r.counts.n_phish} icon={Mail} tone="slate" />
            <Stat label="Clicked" value={r.counts.clicked} icon={MousePointerClick} tone="rose" />
            <Stat label="Reported" value={r.counts.reported} icon={Flag} tone="emerald" />
            <Stat label="Training" value={`${r.counts.completed}/${r.counts.assigned}`} icon={GraduationCap} tone="indigo" />
          </div>
          <div className="grid gap-4 md:grid-cols-5">
            <Card className="md:col-span-3" title="Risk over time" subtitle="Score one week after each simulation">
              <RiskHistory points={u.risk_history} metric="risk" height="h-48" />
            </Card>
            <Card className="md:col-span-2" title="Next simulation level" subtitle="Adaptive difficulty">
              <LevelBadge level={u.simulation.level} />
              <p className="mt-3 text-sm text-slate-600">{u.simulation.reason}</p>
              <p className="mt-3 text-xs text-slate-400">Based on the last {u.simulation.recent.n} simulations: {u.simulation.recent.fails} clicked, {u.simulation.recent.reports} reported.</p>
            </Card>
          </div>
          <Card title="Simulation history" pad={false}>
            {!u.history.length ? <Empty title="No simulations yet" /> : (
              <table className="w-full"><thead className="bg-slate-50/60"><tr><th className="th">Date</th><th className="th">Campaign</th><th className="th">Type</th><th className="th">Level</th><th className="th">Outcome</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{u.history.map((h) => (
                  <tr key={h.id}><td className="td text-slate-500">{fmtDate(h.sent_at)}</td><td className="td font-medium text-slate-800">{h.campaign}</td><td className="td text-xs text-slate-500">{h.category}</td><td className="td">{h.sim_level ? <LevelBadge level={h.sim_level} /> : <span className="text-xs text-slate-400">Fixed</span>}</td><td className="td"><Outcome h={h} /></td></tr>
                ))}</tbody></table>
            )}
          </Card>
          <Card title="Training record" pad={false}>
            {!u.training.length ? <Empty title="No training assigned" /> : (
              <ul className="divide-y divide-slate-100">{u.training.map((t) => (
                <li key={t.slug} className="flex items-center gap-3 px-5 py-3">
                  <GraduationCap size={18} className="text-brand-600" />
                  <div className="min-w-0 flex-1"><div className="text-sm font-semibold text-slate-900">{t.title}</div><div className="truncate text-xs text-slate-500">{t.assigned_reason}</div></div>
                  {t.status === 'completed' ? <Badge tone="emerald">Completed · {t.score}%</Badge> : t.status === 'in_progress' ? <Badge tone="amber">In progress</Badge> : <Badge tone="indigo">Assigned</Badge>}
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
