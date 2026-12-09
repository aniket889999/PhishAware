import { Link } from 'react-router-dom';
import { LayoutDashboard, Users, MousePointerClick, ShieldCheck, Gauge, Send, ArrowRight, Cpu, Flag, KeyRound, Activity, AlertTriangle, GraduationCap } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, ReferenceLine } from 'recharts';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Stat, Spinner, ErrorBox, RiskBadge, Avatar, Badge, RISK_COLORS, SERIES, axisProps, chartTooltip } from '../../components/ui';
import { timeAgo } from '../../api';

const EVENT = {
  clicked: { label: 'clicked a link', tone: 'text-rose-600', icon: MousePointerClick },
  submitted: { label: 'submitted data', tone: 'text-rose-700', icon: KeyRound },
  reported: { label: 'reported phish', tone: 'text-emerald-600', icon: Flag },
};

export default function Overview() {
  const { data: d, error, loading } = useFetch('/admin/overview');
  if (loading && !d) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const f = d.funnel;
  const totalAssessed = Object.values(d.risk_levels).reduce((a, b) => a + b, 0) || 1;

  return (
    <>
      <PageHeader icon={LayoutDashboard} title="Security Awareness Overview" subtitle="Organisation-wide human-risk posture across all simulations"
        actions={<>
          <Badge tone={d.ml_engine === 'online' ? 'emerald' : 'amber'} className="self-center"><Cpu size={12} /> ML engine {d.ml_engine}</Badge>
          <Link to="/admin/campaigns?new=1" className="btn-primary"><Send size={16} /> New campaign</Link>
        </>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Employees" value={d.totals.employees} icon={Users} sub={`${d.totals.assessed} assessed by at least one simulation`} />
        <Stat label="Campaigns" value={`${d.totals.active_campaigns} active`} icon={Activity} sub={`${d.totals.completed_campaigns} completed · ${d.totals.campaigns} total`} />
        <Stat label="Avg. awareness score" value={d.avg_awareness ?? '—'} icon={Gauge} sub={d.avg_awareness == null ? 'no simulations yet' : '0–100, higher is better (100 − risk)'} />
        <Stat label="High / critical risk" value={d.totals.high_risk} icon={AlertTriangle} sub={`of ${d.totals.assessed} assessed employees`} />
        <Stat label="Click rate" value={`${f.click_rate}%`} icon={MousePointerClick}
          sub={`industry reference ${d.baseline_ppp}%`} delta={d.improvement > 0 ? `${d.improvement}% lower than first campaign` : null} deltaGood />
        <Stat label="Report rate" value={`${f.report_rate}%`} icon={ShieldCheck} sub={d.median_report_min != null ? `median ${d.median_report_min} min to report` : 'no reports yet'} />
        <Stat label="Credential submissions" value={`${f.submit_rate}%`} icon={KeyRound} sub={`${f.submitted} of ${f.sent} simulations (event only, no data kept)`} />
        <Stat label="Training completion" value={`${d.training.completion_rate}%`} icon={GraduationCap} sub={`${d.training.completed} of ${d.training.assigned} assignments · avg quiz ${d.training.avg_score ?? '—'}%`} />
      </div>

      <Card className="mt-4" title="Awareness over time" subtitle="Average awareness score of assessed employees one week after each campaign (point-in-time snapshot)">
        {d.awareness_trend.length ? (
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={d.awareness_trend} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" {...axisProps} interval={0} tickFormatter={(v) => (v.length > 14 ? v.slice(0, 13) + '…' : v)} />
                <YAxis {...axisProps} domain={[0, 100]} />
                <Tooltip {...chartTooltip} formatter={(v, _n, p) => [`${v} (${p.payload.assessed} employees)`, 'Avg awareness']} />
                <Line type="monotone" dataKey="awareness" name="Avg awareness" stroke={SERIES.reported} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="py-8 text-center text-sm text-slate-500">Launch a campaign to start tracking awareness over time.</p>}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Behaviour trend by campaign" subtitle="Share of recipients who clicked vs. reported">
          <div className="h-72">
            <ResponsiveContainer>
              <LineChart data={d.trend} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" {...axisProps} interval={0} tickFormatter={(v) => (v.length > 14 ? v.slice(0, 13) + '…' : v)} />
                <YAxis {...axisProps} unit="%" />
                <Tooltip {...chartTooltip} formatter={(v) => `${v}%`} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={d.baseline_ppp} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'Industry baseline', fontSize: 10, fill: '#64748b', position: 'insideTopRight' }} />
                <Line type="monotone" dataKey="click_rate" name="Click rate" stroke={SERIES.clicked} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
                <Line type="monotone" dataKey="report_rate" name="Report rate" stroke={SERIES.reported} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Risk distribution" subtitle={`${totalAssessed} assessed employees`}>
          <div className="space-y-4">
            {['Critical', 'High', 'Medium', 'Low'].map((lvl) => (
              <div key={lvl}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium text-slate-700"><span className="h-2.5 w-2.5 rounded-full" style={{ background: RISK_COLORS[lvl] }} />{lvl}</span>
                  <span className="text-slate-500">{d.risk_levels[lvl]} <span className="text-xs">({Math.round((d.risk_levels[lvl] / totalAssessed) * 100)}%)</span></span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(d.risk_levels[lvl] / totalAssessed) * 100}%`, background: RISK_COLORS[lvl] }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-slate-500">Risk is the predicted chance an employee clicks one of their next 2 simulations. Employees with no simulations are not assessed.</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Simulation funnel" subtitle="All phishing simulations to date">
          <div className="space-y-3">
            {[['Delivered', f.sent, '#94a3b8'], ['Opened', f.opened, SERIES.opened], ['Clicked', f.clicked, SERIES.clicked], ['Submitted data', f.submitted, SERIES.submitted], ['Reported', f.reported, SERIES.reported]].map(([l, v, c]) => (
              <div key={l}>
                <div className="mb-1 flex justify-between text-sm"><span className="text-slate-600">{l}</span><span className="font-semibold text-slate-900">{v} <span className="text-xs font-normal text-slate-400">{f.sent ? Math.round((v / f.sent) * 100) : 0}%</span></span></div>
                <div className="h-6 overflow-hidden rounded-md bg-slate-50"><div className="h-full rounded-md" style={{ width: `${f.sent ? (v / f.sent) * 100 : 0}%`, background: c }} /></div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Department risk distribution" subtitle="Employees per risk level in each department" className="lg:col-span-2"
          action={<Link to="/admin/departments" className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">Details <ArrowRight size={14} /></Link>}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.departments} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="department" {...axisProps} />
                <YAxis {...axisProps} allowDecimals={false} />
                <Tooltip {...chartTooltip} cursor={{ fill: '#f8fafc' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                {['Low', 'Medium', 'High', 'Critical', 'Unassessed'].map((l, i, arr) => (
                  <Bar key={l} dataKey={l} stackId="r" fill={RISK_COLORS[l]} maxBarSize={36} radius={i === arr.length - 1 ? [4, 4, 0, 0] : 0} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Highest-risk employees" action={<Link to="/admin/employees" className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">View all <ArrowRight size={14} /></Link>} pad={false}>
          <ul className="divide-y divide-slate-100">
            {d.top_risk.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-500">No assessed employees yet.</li>}
            {d.top_risk.map((u) => (
              <li key={u.id}>
                <Link to={`/admin/employees/${u.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  <Avatar name={u.name} />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-900">{u.name}</div><div className="truncate text-xs text-slate-500">{u.title} · {u.department}</div></div>
                  <RiskBadge level={u.level} score={u.score} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Live activity" subtitle="Latest employee interactions" pad={false}>
          <ul className="max-h-[22rem] divide-y divide-slate-100 overflow-y-auto">
            {d.recent.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-500">No activity yet. Launch a campaign to see responses here.</li>}
            {d.recent.map((e, i) => {
              const m = EVENT[e.type];
              return (
                <li key={i} className="flex items-center gap-3 px-5 py-3">
                  <div className={`grid h-8 w-8 place-items-center rounded-full bg-slate-50 ${m.tone}`}><m.icon size={15} /></div>
                  <div className="min-w-0 flex-1 text-sm"><span className="font-semibold text-slate-900">{e.name}</span> <span className={m.tone}>{m.label}</span><div className="truncate text-xs text-slate-500">{e.campaign} · {e.department}</div></div>
                  <span className="shrink-0 text-xs text-slate-400">{timeAgo(e.created_at)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-400"><Users size={12} /> {d.totals.employees} employees · {d.totals.campaigns} campaigns · {d.totals.simulations_sent} simulations delivered. The industry reference click rate is a published vendor figure and indicative only; every other number on this page comes from this database.</p>
    </>
  );
}
