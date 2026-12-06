import { useState } from 'react';
import { Building2, AlertTriangle, GraduationCap } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Spinner, ErrorBox, Progress, SERIES, axisProps, chartTooltip, cx } from '../../components/ui';
import { SampleNotice, BEFORE } from './Comparison';

// Sequential single-hue ramp (light → dark blue) for the heatmap.
const LO = [0xcd, 0xe2, 0xfb];
const HI = [0x10, 0x42, 0x81];
const ramp = (t) => `rgb(${LO.map((l, i) => Math.round(l + (HI[i] - l) * t)).join(',')})`;
const monthLabel = (m) => new Date(m + '-01T00:00:00').toLocaleDateString(undefined, { month: 'short', year: '2-digit' });

export default function Departments() {
  const { data: d, error, loading } = useFetch('/admin/analytics/departments');
  const [focus, setFocus] = useState('');
  if (loading && !d) return <Spinner />;
  if (error) return <ErrorBox error={error} />;

  const max = Math.max(1, ...d.monthly.map((m) => m.click_rate));
  const cell = (dept, month) => d.monthly.find((m) => m.department === dept && m.month === month);
  const dept = focus || d.highest_risk?.department;
  const org = d.months.map((month) => {
    const rows = d.monthly.filter((m) => m.month === month);
    const sent = rows.reduce((a, b) => a + b.sent, 0);
    const c = cell(dept, month);
    return {
      month: monthLabel(month),
      Organisation: sent ? +((rows.reduce((a, b) => a + b.clicked, 0) / sent) * 100).toFixed(1) : null,
      [dept]: c ? c.click_rate : null,
    };
  });
  const hr = d.highest_risk;

  return (
    <>
      <PageHeader icon={Building2} title="Department Analytics" subtitle="Compare departments, find where risk concentrates and track it month by month" />
      <SampleNotice />

      {hr && (
        <div className="card mb-4 flex flex-wrap items-center gap-5 border-l-4 border-l-rose-500 p-5">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-600"><AlertTriangle size={22} /></div>
          <div className="min-w-56 flex-1">
            <p className="text-sm font-medium text-slate-600">Highest-risk department</p>
            <p className="text-2xl font-semibold text-slate-900">{hr.department}</p>
          </div>
          {[['Avg risk', hr.avg_risk], ['Click rate', `${hr.click_rate}%`], ['Report rate', `${hr.report_rate}%`], ['High/critical staff', `${hr.high_risk} of ${hr.employees}`], ['Training done', `${hr.training_completion}%`]].map(([l, v]) => (
            <div key={l} className="px-3"><p className="text-xs text-slate-500">{l}</p><p className="text-lg font-semibold text-slate-900">{v}</p></div>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Department comparison" subtitle="Click and report rates across all simulations">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={d.departments} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="department" {...axisProps} interval={0} />
                <YAxis {...axisProps} unit="%" />
                <Tooltip {...chartTooltip} cursor={{ fill: '#f8fafc' }} formatter={(v) => `${v}%`} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="click_rate" name="Click rate" fill={SERIES.clicked} radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="report_rate" name="Report rate" fill={SERIES.reported} radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Training completion" subtitle="Completed / assigned modules">
          <div className="space-y-4">
            {[...d.departments].sort((a, b) => b.training_completion - a.training_completion).map((x) => (
              <div key={x.department}>
                <div className="mb-1 flex justify-between text-sm"><span className="flex items-center gap-1.5 text-slate-700"><GraduationCap size={14} className="text-slate-400" />{x.department}</span><span className="font-semibold">{x.training_completion}%</span></div>
                <Progress value={x.training_completion} tone="emerald" />
                <p className="mt-0.5 text-xs text-slate-400">{x.training_completed} of {x.training_assigned}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-4" title="Click-rate heatmap" subtitle="Department × month, darker = more employees clicked">
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-sm">
            <thead>
              <tr><th className="px-2 py-1 text-left text-xs font-medium text-slate-500">Department</th>
                {d.months.map((m) => <th key={m} className="px-2 py-1 text-center text-xs font-medium text-slate-500">{monthLabel(m)}</th>)}</tr>
            </thead>
            <tbody>
              {d.departments.map((x) => (
                <tr key={x.department}>
                  <td className="whitespace-nowrap px-2 py-1 font-medium text-slate-700">{x.department}</td>
                  {d.months.map((m) => {
                    const c = cell(x.department, m);
                    if (!c) return <td key={m} className="rounded-md bg-slate-50 px-2 py-3 text-center text-xs text-slate-300" title="No simulations">—</td>;
                    const t = c.click_rate / max;
                    return (
                      <td key={m} className="rounded-md px-2 py-3 text-center text-xs font-semibold tabular-nums" style={{ background: ramp(t), color: t > 0.5 ? '#fff' : '#104281' }}
                        title={`${x.department}, ${monthLabel(m)}: ${c.clicked}/${c.sent} clicked (${c.click_rate}%), ${c.report_rate}% reported`}>
                        {c.click_rate}%
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          0% <div className="h-2 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${ramp(0)}, ${ramp(1)})` }} /> {max}%
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Monthly trend" subtitle="Click rate: selected department vs organisation"
          action={<select className="input w-44" value={dept} onChange={(e) => setFocus(e.target.value)}>{d.departments.map((x) => <option key={x.department}>{x.department}</option>)}</select>}>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={org} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="month" {...axisProps} />
                <YAxis {...axisProps} unit="%" />
                <Tooltip {...chartTooltip} formatter={(v) => (v == null ? '—' : `${v}%`)} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="Organisation" stroke={BEFORE} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
                <Line type="monotone" dataKey={dept} stroke={SERIES.clicked} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Ranking" subtitle="By average risk score" pad={false}>
          <table className="w-full text-sm">
            <thead><tr><th className="th">#</th><th className="th">Department</th><th className="th text-right">Risk</th><th className="th text-right">Staff</th></tr></thead>
            <tbody>
              {d.departments.map((x, i) => (
                <tr key={x.department} className={cx('border-t border-slate-100', i === 0 && 'bg-rose-50/50')}>
                  <td className="td text-slate-400">{i + 1}</td><td className="td font-medium text-slate-900">{x.department}</td>
                  <td className="td text-right font-semibold tabular-nums">{x.avg_risk}</td><td className="td text-right text-slate-500">{x.employees}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
