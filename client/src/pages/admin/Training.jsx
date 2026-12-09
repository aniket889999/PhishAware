import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Clock, Users, Target, Send } from 'lucide-react';
import { api } from '../../api';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Spinner, ErrorBox, Progress, DynIcon, Badge, Empty, useToast } from '../../components/ui';

export default function AdminTraining() {
  const { data, error, loading, reload } = useFetch('/admin/training');
  const needs = useFetch('/admin/training-needs');
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const assign = async (slug) => {
    setBusy(slug || 'all');
    try {
      const r = await api('/admin/training/assign-recommended', { method: 'POST', body: slug ? { slug } : {} });
      toast(r.assigned ? `Assigned ${r.assigned} recommended module${r.assigned > 1 ? 's' : ''}` : 'Everyone already has their recommended training assigned');
      reload(); needs.reload();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(null); }
  };
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  return (
    <>
      <PageHeader icon={GraduationCap} title="Training Programme" subtitle="Eight modules. Recommendations come from each employee's own weaknesses."
        actions={<button className="btn-primary" disabled={!!busy} onClick={() => assign(null)}><Send size={16} /> Assign all recommended</button>} />
      <Card className="mb-4" title="Training needs" subtitle="Employees whose simulation results point to each module. Unassigned recommendations can be assigned in one click." pad={false}>
        {needs.loading && !needs.data ? <Spinner /> : needs.error ? <div className="p-4"><ErrorBox error={needs.error} /></div> : !needs.data.modules.some((m) => m.employees.length) ? <Empty icon={Target} title="No training needs">No employee has an open weakness.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead><tr><th className="th">Module</th><th className="th">Employees who need it</th><th className="th text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {needs.data.modules.filter((m) => m.employees.length).map((m) => {
                  const pending = m.employees.filter((e) => e.status === 'not_started' || e.status === 'completed').length;
                  return (
                    <tr key={m.slug}>
                      <td className="td align-top"><div className="font-semibold text-slate-900">{m.title}</div><div className="text-xs text-slate-500">{m.employees.length} employee{m.employees.length > 1 ? 's' : ''} · {pending} not yet assigned</div></td>
                      <td className="td">
                        <div className="flex flex-wrap gap-1.5">{m.employees.slice(0, 12).map((e) => (
                          <Link key={e.id} to={`/admin/employees/${e.id}`} title={e.reason}><Badge tone={e.status === 'not_started' ? 'slate' : e.status === 'completed' ? 'emerald' : 'amber'}>{e.name}</Badge></Link>
                        ))}{m.employees.length > 12 && <span className="text-xs text-slate-500">+{m.employees.length - 12} more</span>}</div>
                      </td>
                      <td className="td text-right align-top"><button className="btn-ghost" disabled={!pending || !!busy} onClick={() => assign(m.slug)}>Assign to {pending}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="px-5 py-3 text-xs text-slate-500">Grey = not assigned · amber = assigned or in progress · green = completed earlier but the weakness came back. Hover a name to see the reason.</p>
          </div>
        )}
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.map((m) => {
          const rate = m.assigned ? Math.round((m.completed / m.assigned) * 100) : 0;
          return (
            <Card key={m.slug}>
              <div className="flex items-start gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><DynIcon name={m.icon} size={20} /></div>
                <div><h3 className="font-semibold text-slate-900">{m.title}</h3><p className="mt-0.5 text-xs text-slate-500">{m.summary}</p></div>
              </div>
              <div className="mt-4 flex gap-2 text-xs"><Badge tone="indigo">{m.level}</Badge><Badge><Clock size={11} /> {m.duration_min} min</Badge><Badge><Users size={11} /> {m.assigned} enrolled</Badge></div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">Completion</span><span className="font-semibold text-slate-800">{m.completed}/{m.assigned} · {rate}%</span></div>
                <Progress value={rate} tone="emerald" />
                <p className="mt-2 text-xs text-slate-500">Average quiz score: <b className="text-slate-800">{m.avg_score ?? '—'}{m.avg_score != null && '%'}</b></p>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
