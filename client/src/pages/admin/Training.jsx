import { GraduationCap, Clock, Users } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Spinner, ErrorBox, Progress, DynIcon, Badge } from '../../components/ui';

export default function AdminTraining() {
  const { data, error, loading } = useFetch('/admin/training');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  return (
    <>
      <PageHeader icon={GraduationCap} title="Training Programme" subtitle="Micro-learning modules, auto-assigned at the point of failure" />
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
