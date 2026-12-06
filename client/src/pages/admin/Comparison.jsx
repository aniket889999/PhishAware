import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, ArrowDownRight, ArrowUpRight, Info, Users } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Spinner, ErrorBox, Badge, Avatar, axisProps, chartTooltip, cx } from '../../components/ui';

export const BEFORE = '#98a2b3';
export const AFTER = '#2a78d6';

export function SampleNotice({ children }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      <Info size={18} className="mt-0.5 shrink-0" />
      <p><span className="font-semibold">Sample data.</span> {children || 'These figures come from the seeded demo organisation (simulated employees and behaviour). They illustrate the method and are not real-world results.'}</p>
    </div>
  );
}

const OUTCOME_TONE = { 'Submitted data': 'rose', Clicked: 'rose', Reported: 'emerald', 'Opened, no action': 'slate', Ignored: 'slate' };

function MetricCard({ m }) {
  const unit = m.unit;
  const Arrow = m.delta < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <div className="card fade-up p-5">
      <p className="text-sm font-medium text-slate-600">{m.label}</p>
      <div className="mt-3 flex items-baseline gap-3">
        <span className="text-lg font-medium text-slate-400 line-through decoration-slate-300">{m.before}{unit}</span>
        <span className="text-3xl font-semibold text-slate-900">{m.after}{unit}</span>
      </div>
      <span className={cx('mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        m.delta === 0 ? 'bg-slate-100 text-slate-600' : m.improved ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>
        <Arrow size={12} /> {m.delta > 0 ? '+' : ''}{m.delta}{unit ? ' pts' : ''}{m.relative != null && ` (${m.relative > 0 ? '+' : ''}${m.relative}%)`}
      </span>
      <p className="mt-2 text-xs text-slate-500">{m.better === 'lower' ? 'Lower is better' : 'Higher is better'}</p>
    </div>
  );
}

export default function Comparison() {
  const [sel, setSel] = useState({ before: '', after: '' });
  const q = new URLSearchParams(Object.entries(sel).filter(([, v]) => v)).toString();
  const { data: d, error, loading } = useFetch(`/admin/comparison${q ? '?' + q : ''}`);
  if (loading && !d) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (!d.metrics) return <ErrorBox error={d.error} />;
  const chart = d.metrics.filter((m) => m.unit === '%').map((m) => ({ label: m.label, Before: m.before, After: m.after }));
  const tvu = d.trained_vs_untrained;

  return (
    <>
      <PageHeader icon={GitCompareArrows} title="Pre / Post Training Comparison"
        subtitle="The same employees measured before and after awareness training (matched cohort)" />
      <SampleNotice />

      <div className="card mb-6 flex flex-wrap items-end gap-4 p-5">
        {['before', 'after'].map((k) => (
          <label key={k} className="min-w-64 flex-1">
            <span className="label">{k === 'before' ? 'Before (baseline campaign)' : 'After (follow-up campaign)'}</span>
            <select className="input" value={sel[k] || d[k].id} onChange={(e) => setSel({ ...sel, [k]: e.target.value })}>
              {d.available.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.date}</option>)}
            </select>
          </label>
        ))}
        <div className="flex items-center gap-2 pb-2 text-sm text-slate-600"><Users size={16} /> Cohort: <b>{d.cohort_size}</b> employees in both</div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {d.metrics.map((m) => <MetricCard key={m.key} m={m} />)}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Before vs after" subtitle={`${d.before.name} (${d.before.date}) → ${d.after.name} (${d.after.date})`}>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" {...axisProps} interval={0} />
                <YAxis {...axisProps} unit="%" />
                <Tooltip {...chartTooltip} cursor={{ fill: '#f8fafc' }} formatter={(v) => `${v}%`} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Before" fill={BEFORE} radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="After" fill={AFTER} radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Does training help?" subtitle={`Click rate in "${d.after.name}"`}>
          {[['Completed training', tvu.trained], ['Not yet trained', tvu.untrained]].map(([l, g]) => (
            <div key={l} className="mb-5">
              <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium text-slate-700">{l} <span className="text-xs font-normal text-slate-400">n={g.n}</span></span><span className="font-semibold">{g.click_rate}%</span></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${g.click_rate}%`, background: AFTER }} /></div>
              <p className="mt-1 text-xs text-slate-500">Reported: {g.report_rate}%</p>
            </div>
          ))}
          <p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            Observational comparison, not a randomised trial: employees who complete training may differ in other ways. Treat it as supporting evidence.
          </p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="By department" subtitle="Click rate before → after" pad={false}>
          <table className="w-full text-sm">
            <thead><tr><th className="th">Department</th><th className="th text-right">Before</th><th className="th text-right">After</th></tr></thead>
            <tbody>
              {d.departments.map((x) => (
                <tr key={x.department} className="border-t border-slate-100">
                  <td className="td font-medium text-slate-900">{x.department}</td>
                  <td className="td text-right text-slate-500">{x.click_before}%</td>
                  <td className={cx('td text-right font-semibold', x.click_after < x.click_before ? 'text-emerald-700' : x.click_after > x.click_before ? 'text-rose-700' : 'text-slate-700')}>{x.click_after}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card className="lg:col-span-2" title="Per-employee change" subtitle="Sorted by largest risk reduction" pad={false}>
          <div className="max-h-[26rem] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white"><tr><th className="th">Employee</th><th className="th">Before</th><th className="th">After</th><th className="th text-right">Risk</th></tr></thead>
              <tbody>
                {d.employees.map((e) => (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="td"><Link to={`/admin/employees/${e.id}`} className="flex items-center gap-2 hover:underline"><Avatar name={e.name} size="h-7 w-7 text-[10px]" /><span className="font-medium text-slate-900">{e.name}</span>{e.trained && <Badge tone="emerald">trained</Badge>}</Link></td>
                    <td className="td"><Badge tone={OUTCOME_TONE[e.before]}>{e.before}</Badge></td>
                    <td className="td"><Badge tone={OUTCOME_TONE[e.after]}>{e.after}</Badge></td>
                    <td className="td text-right tabular-nums"><span className="text-slate-400">{e.risk_before}</span> → <span className={cx('font-semibold', e.risk_after < e.risk_before ? 'text-emerald-700' : e.risk_after > e.risk_before ? 'text-rose-700' : 'text-slate-700')}>{e.risk_after}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <p className="mt-6 text-xs text-slate-400">Risk scores are point-in-time snapshots computed from each employee's history up to the end of each campaign. Training completion counts employees with at least one completed module before launch.</p>
    </>
  );
}
