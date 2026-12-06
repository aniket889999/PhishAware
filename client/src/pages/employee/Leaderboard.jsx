import { Trophy, Medal, Building2 } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Spinner, ErrorBox, Avatar, cx } from '../../components/ui';

export default function Leaderboard() {
  const { data, error, loading } = useFetch('/me/leaderboard');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const max = Math.max(...data.departments.map((d) => d.avg_points), 1);
  const medal = ['text-amber-400', 'text-slate-400', 'text-orange-400'];
  return (
    <>
      <PageHeader icon={Trophy} title="Leaderboard" subtitle="Earn points by reporting phish (+50) and completing training (+30). Clicking costs points." />
      <div className="mb-4 card flex items-center gap-6 bg-gradient-to-r from-slate-900 to-brand-900 p-6 text-white">
        <Trophy size={40} className="text-amber-300" />
        <div><div className="text-sm text-brand-200">Your position</div><div className="text-3xl font-extrabold">#{data.me.rank} <span className="text-base font-medium text-brand-200">of {data.me.total}</span></div></div>
        <div className="ml-auto text-right"><div className="text-sm text-brand-200">Your points</div><div className="text-3xl font-extrabold">{data.me.points}</div></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Top defenders" className="lg:col-span-3" pad={false}>
          <ol className="divide-y divide-slate-100">
            {data.individuals.map((u) => (
              <li key={u.rank} className={cx('flex items-center gap-4 px-5 py-3', u.me && 'bg-brand-50')}>
                <span className="w-6 text-center font-bold text-slate-400">{u.rank <= 3 ? <Medal size={20} className={medal[u.rank - 1]} /> : u.rank}</span>
                <Avatar name={u.name} />
                <div className="flex-1"><div className="text-sm font-semibold text-slate-900">{u.name}{u.me && ' (you)'}</div><div className="text-xs text-slate-500">{u.department}</div></div>
                <span className="font-bold text-slate-900">{u.points}<span className="ml-1 text-xs font-normal text-slate-400">pts</span></span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Department standings" subtitle="Average points per person" className="lg:col-span-2">
          <div className="space-y-4">
            {data.departments.map((d, i) => (
              <div key={d.department}>
                <div className="mb-1 flex justify-between text-sm"><span className="flex items-center gap-2 font-medium text-slate-700"><Building2 size={14} className="text-slate-400" />{i + 1}. {d.department}</span><span className="font-semibold">{d.avg_points}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#2a78d6]" style={{ width: `${(d.avg_points / max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
