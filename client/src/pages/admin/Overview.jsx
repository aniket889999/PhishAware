import { Link } from 'react-router-dom';
import { LayoutDashboard, Users, MousePointerClick, ShieldCheck, Gauge, Send, ArrowRight, TrendingDown, Cpu, Flag, KeyRound } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, ReferenceLine } from 'recharts';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Stat, Spinner, ErrorBox, RiskBadge, Avatar, Badge, RISK_COLORS, SERIES, axisProps, chartTooltip, Progress } from '../../components/ui';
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
        <Stat label="Phish-prone %" value={`${f.phish_prone}%`} icon={MousePointerClick} tone="rose"
          sub={`industry baseline ${d.baseline_ppp}%`} delta={f.phish_prone < d.baseline_ppp ? `${(d.baseline_ppp - f.phish_prone).toFixed(1)} pts better` : 'above baseline'} deltaGood={f.phish_prone < d.baseline_ppp} />
        <Stat label="Report rate" value={`${f.report_rate}%`} icon={ShieldCheck} tone="emerald" sub={d.median_report_min != null ? `median ${d.median_report_min} min to report` : 'no reports yet'} />
        <Stat label="Avg. risk score" value={d.avg_risk} icon={Gauge} tone="amber" sub={`${d.risk_levels.High + d.risk_levels.Critical} high/critical employees`} />
        <Stat label="Click-rate improvement" value={`${d.improvement}%`} icon={TrendingDown} tone="indigo" sub="first vs. latest campaign" delta={d.improvement > 0 ? 'improving' : 'needs work'} deltaGood={d.improvement > 0} />
      </div>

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
          <div className="mt-6 rounded-xl bg-slate-50 p-4">
            <div className="flex items-center justify-between text-sm"><span className="font-medium text-slate-700">Training completion</span><span className="font-semibold">{d.training.completion_rate}%</span></div>
            <Progress value={d.training.completion_rate} tone="emerald" className="mt-2" />
            <p className="mt-2 text-xs text-slate-500">{d.training.completed} of {d.training.assigned} assignments · avg quiz {d.training.avg_score ?? '—'}%</p>
          </div>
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

        <Card title="Department risk" subtitle="Average ML risk score" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.departments} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="department" {...axisProps} />
                <YAxis {...axisProps} domain={[0, 100]} />
                <Tooltip {...chartTooltip} cursor={{ fill: '#f8fafc' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="avg_risk" name="Avg risk score" fill={SERIES.clicked} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="click_rate" name="Click rate %" fill={SERIES.reported} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Highest-risk employees" action={<Link to="/admin/employees" className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">View all <ArrowRight size={14} /></Link>} pad={false}>
          <ul className="divide-y divide-slate-100">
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
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-400"><Users size={12} /> {d.totals.employees} employees · {d.totals.campaigns} campaigns · {d.totals.simulations_sent} simulations delivered. Industry baseline is vendor-reported (KnowBe4 PIB) and indicative only.</p>
    </>
  );
}
