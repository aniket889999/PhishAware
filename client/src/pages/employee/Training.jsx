import { Link } from 'react-router-dom';
import { GraduationCap, Clock, CheckCircle2, ArrowRight } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { PageHeader, Spinner, ErrorBox, Badge, DynIcon, cx } from '../../components/ui';

export default function Training() {
  const { data, error, loading } = useFetch('/me/training');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const groups = [
    ['Assigned to you', data.filter((m) => m.status === 'assigned' || m.status === 'in_progress')],
    ['Completed', data.filter((m) => m.status === 'completed')],
    ['Explore more', data.filter((m) => !m.status)],
  ];
  return (
    <>
      <PageHeader icon={GraduationCap} title="Security Training" subtitle="Bite-sized lessons with quizzes. Pass with 70% to complete a module." />
      {groups.map(([title, list]) => list.length > 0 && (
        <section key={title} className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">{title}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((m) => (
              <Link key={m.slug} to={`/app/training/${m.slug}`} className="card fade-up group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-start justify-between">
                  <div className={cx('grid h-12 w-12 place-items-center rounded-2xl', m.status === 'completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand-600')}><DynIcon name={m.icon} size={22} /></div>
                  {m.status === 'completed' ? <Badge tone="emerald"><CheckCircle2 size={11} /> {m.score}%</Badge> : m.status === 'in_progress' ? <Badge tone="amber">In progress</Badge> : m.status === 'assigned' ? <Badge tone="indigo">Assigned</Badge> : <Badge>Optional</Badge>}
                </div>
                <h3 className="mt-4 font-semibold text-slate-900">{m.title}</h3>
                <p className="mt-1 flex-1 text-sm text-slate-500">{m.summary}</p>
                {m.assigned_reason && m.status !== 'completed' && <p className="mt-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">{m.assigned_reason}</p>}
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-3"><span>{m.level}</span><span className="flex items-center gap-1"><Clock size={12} /> {m.duration_min} min</span></span>
                  <span className="flex items-center gap-1 font-semibold text-brand-600 opacity-0 transition group-hover:opacity-100">{m.status === 'completed' ? 'Review' : 'Start'} <ArrowRight size={14} /></span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
