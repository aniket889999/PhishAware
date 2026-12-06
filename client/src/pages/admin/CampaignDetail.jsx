import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Rocket, CheckCircle2, Wand2, Trash2, Mail, MailOpen, MousePointerClick, KeyRound, Flag, Clock, Search } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useFetch } from '../../useFetch';
import { api, fmtDateTime, fmtDate } from '../../api';
import { Card, Spinner, ErrorBox, StatusBadge, Stat, Badge, Difficulty, Avatar, LevelBadge, useToast, SERIES, axisProps, chartTooltip, Empty, cx } from '../../components/ui';
import EmailView from '../../components/EmailView';

function Status({ r }) {
  if (r.submitted_at) return <Badge tone="rose"><KeyRound size={11} /> Submitted data</Badge>;
  if (r.clicked_at) return <Badge tone="rose"><MousePointerClick size={11} /> Clicked</Badge>;
  if (r.reported_at) return <Badge tone="emerald"><Flag size={11} /> Reported</Badge>;
  if (r.opened_at) return <Badge tone="amber"><MailOpen size={11} /> Opened</Badge>;
  return <Badge><Mail size={11} /> Delivered</Badge>;
}

export default function CampaignDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data: c, error, loading, reload } = useFetch(`/admin/campaigns/${id}`);
  const [tab, setTab] = useState('results');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !c) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const s = c.stats;

  const act = async (path, msg, method = 'POST') => {
    setBusy(true);
    try { const r = await api(`/admin/campaigns/${id}${path}`, { method }); toast(typeof msg === 'function' ? msg(r) : msg); method === 'DELETE' ? nav('/admin/campaigns') : reload(); }
    catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const recips = c.recipients.filter((r) => (r.name + r.department).toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <Link to="/admin/campaigns" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"><ArrowLeft size={16} /> Campaigns</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3"><h1 className="text-2xl font-semibold tracking-tight text-slate-900">{c.name}</h1><StatusBadge status={c.status} /></div>
          <p className="mt-1 text-sm text-slate-500">{c.adaptive ? <><Badge tone="violet">Adaptive difficulty</Badge></> : <>{c.template.name} · {c.template.category}</>} · {c.target_department || 'All employees'} · created by {c.created_by_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.status === 'draft' && <button className="btn-primary" disabled={busy} onClick={() => act('/launch', (r) => `Launched to ${r.sent} employees`)}><Rocket size={16} /> Launch to {c.target_count}</button>}
          {c.status === 'active' && <>
            <button className="btn-ghost" disabled={busy} onClick={() => act('/simulate', (r) => `Simulated behaviour for ${r.simulated} recipients`)} title="Demo helper: generates realistic responses"><Wand2 size={16} /> Simulate responses</button>
            <button className="btn-success" disabled={busy} onClick={() => act('/complete', 'Campaign completed')}><CheckCircle2 size={16} /> Complete</button>
          </>}
          <button className="btn-ghost text-rose-600" disabled={busy} onClick={() => confirm('Delete this campaign and all its results?') && act('', 'Campaign deleted', 'DELETE')}><Trash2 size={16} /></button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Delivered" value={s.sent} icon={Mail} tone="slate" />
        <Stat label="Opened" value={`${s.open_rate}%`} sub={`${s.opened} people`} icon={MailOpen} tone="amber" />
        <Stat label="Clicked" value={`${s.click_rate}%`} sub={`${s.clicked} people`} icon={MousePointerClick} tone="rose" />
        <Stat label="Submitted data" value={`${s.submit_rate}%`} sub={`${s.submitted} people`} icon={KeyRound} tone="violet" />
        <Stat label="Reported" value={`${s.report_rate}%`} sub={s.median_report_min != null ? `median ${s.median_report_min} min` : `${s.reported} people`} icon={Flag} tone="emerald" />
      </div>

      <div className="mt-6 flex gap-1 border-b border-slate-200">
        {[['results', 'Recipients'], ['analytics', 'Analytics'], ['email', 'Email & red flags']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold', tab === k ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500 hover:text-slate-800')}>{l}</button>
        ))}
      </div>

      <div className="mt-5">
        {tab === 'results' && (
          <Card pad={false}>
            {c.status === 'draft' ? <Empty icon={Rocket} title="Not launched yet">Launch this campaign to deliver simulations to {c.target_count} inboxes.
              {c.preview_levels && <div className="mt-4 flex flex-wrap justify-center gap-3">{Object.entries(c.preview_levels).map(([l, n]) => <span key={l} className="flex items-center gap-2"><LevelBadge level={l} /><b className="text-slate-900">{n}</b></span>)}</div>}</Empty> : <>
              <div className="border-b border-slate-100 p-4"><div className="relative max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Filter recipients…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50/60"><tr><th className="th">Employee</th>{c.adaptive ? <th className="th">Level · template</th> : null}<th className="th">Outcome</th><th className="th">Opened</th><th className="th">Clicked</th><th className="th">Reported</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {recips.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/60">
                        <td className="td"><Link to={`/admin/employees/${r.user_id}`} className="flex items-center gap-3"><Avatar name={r.name} /><div><div className="font-semibold text-slate-900">{r.name}</div><div className="text-xs text-slate-500">{r.department}</div></div></Link></td>
                        {c.adaptive ? <td className="td"><LevelBadge level={r.sim_level} /><div className="mt-1 text-xs text-slate-500">{r.template}</div></td> : null}
                        <td className="td"><Status r={r} /></td>
                        <td className="td text-xs text-slate-500">{fmtDateTime(r.opened_at)}</td>
                        <td className="td text-xs text-slate-500">{fmtDateTime(r.clicked_at)}</td>
                        <td className="td text-xs text-slate-500">{fmtDateTime(r.reported_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>}
          </Card>
        )}

        {tab === 'analytics' && (
          <div className="grid gap-4 lg:grid-cols-2">
            {c.levels && (
              <Card className="lg:col-span-2" title="Results by simulation level" subtitle="Each employee received a lure matched to their recent performance" pad={false}>
                <table className="w-full text-sm">
                  <thead><tr><th className="th">Level</th><th className="th text-right">Sent</th><th className="th text-right">Click rate</th><th className="th text-right">Report rate</th></tr></thead>
                  <tbody>{c.levels.map((l) => <tr key={l.level} className="border-t border-slate-100"><td className="td"><LevelBadge level={l.level} /></td><td className="td text-right">{l.sent}</td><td className="td text-right font-semibold">{l.click_rate}%</td><td className="td text-right">{l.report_rate}%</td></tr>)}</tbody>
                </table>
              </Card>
            )}
            <Card title="By department" subtitle="Click vs report rate">
              <div className="h-72">
                {c.departments.length ? <ResponsiveContainer>
                  <BarChart data={c.departments} margin={{ top: 8, right: 8, left: -20 }}>
                    <CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="department" {...axisProps} /><YAxis {...axisProps} unit="%" />
                    <Tooltip {...chartTooltip} cursor={{ fill: '#f8fafc' }} formatter={(v) => `${v}%`} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="click_rate" name="Click rate" fill={SERIES.clicked} radius={[4, 4, 0, 0]} maxBarSize={26} />
                    <Bar dataKey="report_rate" name="Report rate" fill={SERIES.reported} radius={[4, 4, 0, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer> : <Empty title="No data yet" />}
              </div>
            </Card>
            <Card title="Timing" subtitle="How fast did people act?">
              <div className="space-y-4 text-sm">
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Clock className="text-brand-600" size={20} /><div><div className="font-semibold text-slate-900">{s.median_report_min != null ? `${s.median_report_min} minutes` : '—'}</div><div className="text-xs text-slate-500">Median time from delivery to first report</div></div></div>
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Rocket className="text-brand-600" size={20} /><div><div className="font-semibold text-slate-900">{fmtDateTime(c.launched_at)}</div><div className="text-xs text-slate-500">Launched{c.completed_at ? ` · completed ${fmtDate(c.completed_at)}` : ''}</div></div></div>
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Difficulty level={c.template.difficulty} /><div><div className="font-semibold text-slate-900">{['', 'Easy', 'Medium', 'Hard'][c.template.difficulty]} template</div><div className="text-xs text-slate-500">{c.template.red_flags.length} red flags embedded</div></div></div>
                <p className="text-xs text-slate-500">Tip: a strong programme aims for a report rate above its click rate — this means employees act as sensors, not targets.</p>
              </div>
            </Card>
          </div>
        )}

        {tab === 'email' && <div className="max-w-3xl"><EmailView email={c.template} showFlags /></div>}
      </div>
    </>
  );
}
