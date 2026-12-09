import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api';
import { ArrowLeft, MousePointerClick, Flag, KeyRound, Mail, GraduationCap, Cpu, TrendingUp, TrendingDown, Pencil } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { fmtDate } from '../../api';
import { Card, Spinner, ErrorBox, RiskGauge, Avatar, Badge, Stat, Empty, RiskBadge, LevelBadge, Modal, useToast } from '../../components/ui';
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
  const { data: u, error, loading, reload } = useFetch(`/admin/employees/${id}`);
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  const save = async () => {
    try { await api(`/admin/employees/${id}`, { method: 'PATCH', body: edit }); toast('Employee updated'); setEdit(null); reload(); }
    catch (e) { toast(e.message, 'error'); }
  };
  if (loading && !u) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const r = u.risk;
  return (
    <>
      <Link to="/admin/employees" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"><ArrowLeft size={16} /> Employees</Link>
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={u.name} size="h-14 w-14 text-lg" />
        <div><h1 className="text-2xl font-semibold text-slate-900">{u.name}</h1><p className="text-sm text-slate-500">{u.title} · {u.department} · {u.email}</p></div>
        <div className="ml-auto flex items-center gap-3"><RiskBadge level={r.level} score={r.score} />
          <button className="btn-ghost" onClick={() => setEdit({ name: u.name, department: u.department, title: u.title || '' })}><Pencil size={15} /> Edit</button></div>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit employee">
        {edit && (
          <div className="space-y-4">
            {[['name', 'Name'], ['department', 'Department'], ['title', 'Job title']].map(([k, l]) => (
              <div key={k}><label className="label" htmlFor={`e-${k}`}>{l}</label><input id={`e-${k}`} className="input" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></div>
            ))}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" disabled={!edit.name.trim() || !edit.department.trim()} onClick={save}>Save changes</button></div>
          </div>
        )}
      </Modal>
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
          <Card title="Weaknesses and training needs" subtitle="Derived from this employee's own simulation outcomes (see docs: weakness rules)">
            <div className="grid gap-5 md:grid-cols-2 text-sm">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-700">Weaknesses</p>
                {!u.profile.weaknesses.length ? <p className="text-slate-500">None identified.</p> : u.profile.weaknesses.map((w) => (
                  <div key={w.key} className="mb-2"><div className="flex items-center gap-2 font-medium text-slate-800">{w.label}{w.addressed && <Badge tone="emerald">training done</Badge>}</div><div className="text-xs text-slate-500">{w.detail}</div></div>
                ))}
                <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-emerald-700">Strengths</p>
                {!u.profile.strengths.length ? <p className="text-slate-500">None yet.</p> : u.profile.strengths.map((x) => <div key={x.key} className="mb-2"><div className="font-medium text-slate-800">{x.label}</div><div className="text-xs text-slate-500">{x.detail}</div></div>)}
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Recommended training</p>
                {!u.profile.recommendations.length ? <p className="text-slate-500">No open recommendations.</p> : u.profile.recommendations.map((rec) => (
                  <div key={rec.slug} className="mb-3 rounded-lg bg-slate-50 p-3"><div className="flex items-center justify-between gap-2"><span className="font-medium text-slate-800">{rec.title}</span><Badge tone={rec.status === 'not_started' ? 'slate' : rec.status === 'completed' ? 'emerald' : 'amber'}>{rec.status.replace('_', ' ')}</Badge></div><p className="mt-1 text-xs text-slate-600">{rec.reason}</p></div>
                ))}
              </div>
            </div>
            {r.confidence === 'provisional' && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Provisional: fewer than 3 simulations so far, so this risk score and profile may change quickly.</p>}
          </Card>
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
