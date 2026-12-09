import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, Flag, MousePointerClick, GraduationCap, Star, ArrowRight, Lightbulb, Lock, MailWarning, Target, ThumbsUp, AlertTriangle, ChevronDown, Award } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { fmtDate } from '../../api';
import { Card, Spinner, ErrorBox, RiskGauge, Stat, Badge, DynIcon, Progress, Empty, LevelBadge, cx } from '../../components/ui';
import RiskHistory from '../../components/RiskHistory';
import { RiskFactors } from '../admin/EmployeeDetail';

const TIPS = [
  'Hover over every link before clicking — the real destination appears in the status bar.',
  'Urgency is a tactic. Real IT teams never give you “2 hours” to verify a password.',
  'Got an odd request from an executive? Call them on a number you already know.',
  'Reporting a safe email costs nothing. Missing a phish can cost millions.',
];

export default function Dashboard() {
  const { data: d, error, loading } = useFetch('/me/dashboard');
  if (loading && !d) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const r = d.risk;
  const tip = TIPS[new Date().getDate() % TIPS.length];
  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Hi {d.user.name.split(' ')[0]} 👋</h1>
          <p className="mt-0.5 text-sm text-slate-500">Here's how you're doing as part of Acme's human firewall.</p>
        </div>
        {d.unread > 0 && <Link to="/app/inbox" className="btn-primary"><Inbox size={16} /> {d.unread} unread email{d.unread > 1 ? 's' : ''}</Link>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Your risk score" subtitle="Lower is better · updated after every simulation">
          <RiskGauge score={r.score} level={r.level} />
          <div className="mt-5 grid grid-cols-2 gap-3 text-center text-xs">
            <div className="rounded-xl bg-slate-50 p-3"><div className="text-lg font-semibold text-slate-900">{d.stats.click_rate}%</div><div className="text-slate-500">your click rate</div><div className="mt-0.5 text-[11px] text-slate-400">org avg {d.org.click_rate}%</div></div>
            <div className="rounded-xl bg-slate-50 p-3"><div className="text-lg font-semibold text-slate-900">{d.stats.report_rate}%</div><div className="text-slate-500">your report rate</div><div className="mt-0.5 text-[11px] text-slate-400">org avg {d.org.report_rate}%</div></div>
          </div>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Security points" value={d.points} icon={Star} tone="amber" sub={<Link to="/app/leaderboard" className="font-semibold text-brand-600">See leaderboard →</Link>} />
            <Stat label="Phish reported" value={d.stats.reported} icon={Flag} tone="emerald" sub={`of ${d.stats.sent} simulations`} />
            <Stat label="Links clicked" value={d.stats.clicked} icon={MousePointerClick} tone="rose" sub={d.stats.submitted ? `${d.stats.submitted} with data entered` : 'no data entered'} />
          </div>
          <Card title="What drives your score" subtitle="Explainable factors from the ML model">
            <RiskFactors factors={r.factors} />
          </Card>
        </div>
      </div>

      <Recommended profile={d.profile} />

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Your awareness progress" subtitle="Awareness score = 100 − risk score, measured after each simulation"
          action={d.awareness != null && <div className="text-right"><div className="text-2xl font-semibold text-slate-900">{d.awareness}</div><div className="text-xs text-slate-500">current awareness</div></div>}>
          <RiskHistory points={d.awareness_history} metric="awareness" />
        </Card>
        <Card title="Your simulation level" subtitle="Difficulty adapts to how you perform">
          <LevelBadge level={d.simulation.level} />
          <p className="mt-3 text-sm font-medium text-slate-800">{d.simulation.description}</p>
          <p className="mt-2 text-sm text-slate-600">{d.simulation.reason}</p>
          <div className="mt-4 flex gap-1.5">{['Beginner', 'Intermediate', 'Advanced'].map((l) => <div key={l} className={cx('h-1.5 flex-1 rounded-full', ['Beginner', 'Intermediate', 'Advanced'].indexOf(l) <= ['Beginner', 'Intermediate', 'Advanced'].indexOf(d.simulation.level) ? 'bg-brand-500' : 'bg-slate-100')} />)}</div>
          <p className="mt-2 text-xs text-slate-400">Report phishing consistently to unlock harder, more realistic scenarios.</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Your training" subtitle={`${d.training.completed}/${d.training.assigned} complete`} action={<Link to="/app/training" className="text-sm font-semibold text-brand-600">All modules</Link>} className="lg:col-span-2" pad={false}>
          <div className="px-5 pt-4"><Progress value={d.training.completion_rate} tone="emerald" /></div>
          {!d.assigned.length ? <Empty icon={GraduationCap} title="You're all caught up!">No pending training. Explore optional modules to earn more points.</Empty> : (
            <ul className="divide-y divide-slate-100 p-2">
              {d.assigned.map((m) => (
                <li key={m.slug}><Link to={`/app/training/${m.slug}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-slate-50">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><DynIcon name={m.icon} size={18} /></div>
                  <div className="min-w-0 flex-1"><div className="text-sm font-semibold text-slate-900">{m.title}</div><div className="truncate text-xs text-slate-500">{m.assigned_reason} · {m.duration_min} min</div></div>
                  <Badge tone={m.status === 'in_progress' ? 'amber' : 'indigo'}>{m.status === 'in_progress' ? 'Continue' : 'Start'}</Badge><ArrowRight size={16} className="text-slate-400" />
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Badges">
            <div className="grid grid-cols-5 gap-2">
              {d.badges.map((b) => (
                <div key={b.id} title={`${b.name}: ${b.desc}`} className={cx('flex flex-col items-center gap-1 text-center', !b.earned && 'opacity-40 grayscale')}>
                  <div className={cx('grid h-11 w-11 place-items-center rounded-full', b.earned ? 'bg-amber-500 text-white shadow-sm' : 'bg-slate-100 text-slate-400')}>{b.earned ? <DynIcon name={b.icon} size={18} /> : <Lock size={16} />}</div>
                  <span className="text-[10px] font-semibold leading-tight text-slate-600">{b.name}</span>
                </div>
              ))}
            </div>
          </Card>
          <div className="card fade-up bg-brand-600 p-5 text-white">
            <div className="flex items-center gap-2 text-sm font-semibold text-brand-100"><Lightbulb size={16} /> Tip of the day</div>
            <p className="mt-2 text-sm leading-relaxed">{tip}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Recent simulation results" subtitle="Simulations you've acted on, or that have closed. Open a mistake to see why it was risky." pad={false}>
          {!d.history.length ? <Empty icon={MailWarning} title="No results yet">Your results appear here once you act on a simulation or a campaign closes.</Empty> : (
            <ul className="divide-y divide-slate-100">{d.history.map((h, i) => <HistoryRow key={i} h={h} />)}</ul>
          )}
        </Card>
        <Card title="Completed modules" subtitle="Best quiz score per module" pad={false}>
          {!d.profile.completed.length ? <Empty icon={Award} title="Nothing completed yet">Pass a module quiz (70%+) to complete it.</Empty> : (
            <ul className="divide-y divide-slate-100">
              {d.profile.completed.map((c) => (
                <li key={c.slug}><Link to={`/app/training/${c.slug}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50">
                  <span className="flex-1 font-medium text-slate-800">{c.title}</span>
                  <Badge tone="emerald">{c.score}%</Badge><span className="w-20 text-right text-xs text-slate-400">{fmtDate(c.completed_at)}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function HistoryRow({ h }) {
  const [open, setOpen] = useState(false);
  const mistake = h.red_flags.length > 0;
  return (
    <li className="px-5 py-3 text-sm">
      <div className="flex items-center gap-3">
        <span className="w-24 text-xs text-slate-400">{fmtDate(h.sent_at)}</span>
        <span className="flex-1 font-medium text-slate-800">{h.name} <span className="text-xs font-normal text-slate-500">· {h.category}</span></span>
        {h.submitted_at ? <Badge tone="rose">Entered data</Badge> : h.clicked_at ? <Badge tone="rose">Clicked</Badge> : h.reported_at ? <Badge tone="emerald">Reported ✓</Badge> : <Badge>Didn't engage</Badge>}
        {mistake && <button className="btn-ghost px-2 py-1 text-xs" aria-expanded={open} onClick={() => setOpen(!open)}>Why it was risky <ChevronDown size={14} className={cx('transition', open && 'rotate-180')} /></button>}
      </div>
      {open && (
        <div className="mt-3 rounded-xl bg-rose-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">Red flags you missed</p>
          <ul className="mt-2 space-y-1.5">{h.red_flags.map((f) => <li key={f.label} className="text-slate-700"><b>{f.label}.</b> {f.detail}</li>)}</ul>
          <p className="mt-3 text-xs text-slate-600"><b>Next time:</b> pause, check the sender's domain and hover over the link. If anything feels off, press <b>Report Phish</b>.</p>
        </div>
      )}
    </li>
  );
}

function Recommended({ profile }) {
  const recs = profile.recommendations;
  const open = profile.weaknesses.filter((w) => !w.addressed);
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2" title="Recommended training for you" subtitle="Chosen from the mistakes in your own simulation results" pad={false}>
        {!recs.length ? <Empty icon={Target} title="No recommendations right now">You have no open weaknesses. Keep reporting suspicious emails.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {recs.map((r) => (
              <li key={r.slug} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-slate-900">{r.title}</span><Badge tone="indigo">{r.level}</Badge><span className="text-xs text-slate-500">{r.duration_min} min</span></div>
                  <p className="mt-1 text-sm text-slate-600"><span className="font-medium text-slate-700">Why: </span>{r.reason}</p>
                </div>
                <Link to={`/app/training/${r.slug}`} className="btn-primary">{r.status === 'in_progress' ? 'Continue' : r.status === 'completed' ? 'Review again' : 'Start'} <ArrowRight size={16} /></Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Strengths and areas to improve" subtitle={`Based on ${profile.observed.resolved} resolved simulation${profile.observed.resolved === 1 ? '' : 's'}`}>
        {!profile.observed.resolved ? <p className="text-sm text-slate-500">Not enough history yet. Your profile builds up as you receive simulations.</p> : (
          <div className="space-y-4 text-sm">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-700"><AlertTriangle size={13} /> To improve</p>
              {!open.length ? <p className="text-slate-500">Nothing open right now.</p> : open.map((w) => (
                <div key={w.key} className="mb-2"><div className="font-medium text-slate-800">{w.description}</div><div className="text-xs text-slate-500">{w.detail}</div></div>
              ))}
            </div>
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700"><ThumbsUp size={13} /> Strengths</p>
              {!profile.strengths.length ? <p className="text-slate-500">Strengths appear after 2+ simulations of the same kind without a click.</p> : profile.strengths.map((st) => (
                <div key={st.key} className="mb-2"><div className="font-medium text-slate-800">{st.description}</div><div className="text-xs text-slate-500">{st.detail}</div></div>
              ))}
            </div>
            {profile.notes.map((n) => <p key={n} className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{n}</p>)}
          </div>
        )}
      </Card>
    </div>
  );
}
