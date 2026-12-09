import { BarChart3, Download, FileSpreadsheet, ScrollText } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useFetch } from '../../useFetch';
import { download, fmtDateTime } from '../../api';
import { Card, PageHeader, Spinner, ErrorBox, SERIES, axisProps, chartTooltip, useToast } from '../../components/ui';

export default function Reports() {
  const toast = useToast();
  const { data: o, error, loading } = useFetch('/admin/overview');
  const { data: audit } = useFetch('/admin/audit');
  if (loading && !o) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const dl = (p, n) => download(p, n).then(() => toast(`Downloaded ${n}`)).catch((e) => toast(e.message, 'error'));

  return (
    <>
      <PageHeader icon={BarChart3} title="Reports & Compliance" subtitle="Export evidence for audits (ISO 27001 A.6.3, SOC 2 CC2.2, PCI-DSS 12.6)" />
      <div className="grid gap-4 md:grid-cols-2">
        {[['Employee risk register', 'Per-employee risk score, level, simulation outcomes and training status.', '/admin/reports/employees.csv', 'phishaware-employee-risk.csv'],
          ['Campaign performance', 'Open, click, submit and report rates plus median time-to-report per campaign.', '/admin/reports/campaigns.csv', 'phishaware-campaigns.csv'],
          ['Department awareness', 'Click, report and training completion rates, average risk and awareness per department.', '/admin/reports/departments.csv', 'phishaware-departments.csv'],
          ['Training completion', 'Every training assignment with reason, status, attempts and best quiz score.', '/admin/reports/training.csv', 'phishaware-training.csv'],
          ['Before / after comparison', 'Baseline vs latest campaign for the matched cohort, with per-employee outcomes.', '/admin/reports/comparison.csv', 'phishaware-pre-post-comparison.csv']].map(([t, d, p, n]) => (
          <Card key={t}>
            <div className="flex items-start gap-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><FileSpreadsheet size={20} /></div>
              <div className="flex-1"><h3 className="font-semibold text-slate-900">{t}</h3><p className="mt-1 text-sm text-slate-500">{d}</p></div>
              <button className="btn-ghost" onClick={() => dl(p, n)}><Download size={16} /> CSV</button>
            </div>
          </Card>
        ))}
      </div>
      <Card className="mt-4" title="Campaign comparison" subtitle="Click, data-submission and report rates per campaign">
        <div className="h-80">
          <ResponsiveContainer>
            <BarChart data={o.trend} margin={{ top: 8, right: 8, left: -16 }} barGap={2}>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" {...axisProps} interval={0} tickFormatter={(v) => (v.length > 14 ? v.slice(0, 13) + '…' : v)} />
              <YAxis {...axisProps} unit="%" />
              <Tooltip {...chartTooltip} cursor={{ fill: '#f8fafc' }} formatter={(v) => `${v}%`} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="click_rate" name="Click rate" fill={SERIES.clicked} radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="submit_rate" name="Data submitted" fill={SERIES.submitted} radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="report_rate" name="Report rate" fill={SERIES.reported} radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card className="mt-4" title="Audit log" subtitle="Logins, failed logins, campaigns, employee changes and training assignments (latest 100)" pad={false}>
        {!audit?.length ? <p className="p-5 text-sm text-slate-500">No admin actions recorded yet. Creating or launching campaigns will appear here.</p> : (
          <ul className="divide-y divide-slate-100">{audit.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm"><ScrollText size={16} className="text-slate-400" /><span className="font-mono text-xs text-brand-700">{a.action}</span><span className="flex-1 truncate text-slate-600">{a.detail}</span><span className="text-xs text-slate-400">{a.actor} · {fmtDateTime(a.created_at.replace(' ', 'T') + 'Z')}</span></li>
          ))}</ul>
        )}
      </Card>
    </>
  );
}
