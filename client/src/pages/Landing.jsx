// Point-of-click experience. For credential lures, a generic simulated sign-in page is shown first.
// SAFETY: the form inputs are uncontrolled and never read or transmitted — only the fact that
// the form was submitted is reported to the server.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldAlert, ShieldCheck, Lock, Loader2, AlertTriangle, GraduationCap, Eye, PhoneCall, Flag, FileWarning } from 'lucide-react';
import { api } from '../api';
import { Logo } from '../components/Layout';

export default function Landing() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [stage, setStage] = useState('loading');
  const [lesson, setLesson] = useState(null);
  const [err, setErr] = useState('');

  const loadLesson = () => api(`/track/${token}/lesson`).then((l) => { setLesson(l); setStage('lesson'); });

  useEffect(() => {
    api(`/track/${token}/click`, { method: 'POST' }).then((d) => {
      setInfo(d);
      if (!d.phish) setStage('safe');
      else if (d.landing_type === 'credential') setStage('bait');
      else if (d.landing_type === 'attachment') setStage('attachment');
      else loadLesson();
    }).catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const onFakeSubmit = async (e) => {
    e.preventDefault();
    e.currentTarget.reset(); // discard whatever was typed
    setStage('loading');
    await api(`/track/${token}/submit`, { method: 'POST' });
    loadLesson();
  };

  if (err) return <Center><AlertTriangle className="text-amber-500" /> {err}</Center>;
  if (stage === 'loading') return <Center><Loader2 className="animate-spin" /> Loading…</Center>;

  if (stage === 'safe') return (
    <Center>
      <div className="card max-w-md p-8 text-center">
        <ShieldCheck size={44} className="mx-auto text-emerald-500" />
        <h1 className="mt-3 text-xl font-bold">Legitimate internal link</h1>
        <p className="mt-2 text-sm text-slate-500">This email was genuine. In the real world this would open <span className="font-mono">{info.display_url}</span>.</p>
        <button className="btn-ghost mt-5" onClick={() => window.close()}>Close tab</button>
      </div>
    </Center>
  );

  if (stage === 'bait') return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-6">
      <div className="w-full max-w-sm rounded-lg bg-white p-8 shadow-xl">
        <div className="mb-6 flex items-center gap-2 text-lg font-semibold text-slate-800"><Lock size={18} className="text-sky-600" />{info.brand}</div>
        <h1 className="text-2xl font-semibold text-slate-900">Sign in</h1>
        <p className="mt-1 text-sm text-slate-500">to continue to your account</p>
        <form onSubmit={onFakeSubmit} autoComplete="off" className="mt-6 space-y-4">
          <input className="w-full border-b-2 border-slate-300 px-1 py-2 outline-none focus:border-sky-600" placeholder="Email address" name="x1" autoComplete="off" />
          <input className="w-full border-b-2 border-slate-300 px-1 py-2 outline-none focus:border-sky-600" placeholder="Password" type="password" name="x2" autoComplete="new-password" />
          <button className="w-full rounded bg-sky-600 py-2.5 font-semibold text-white hover:bg-sky-700">Sign in</button>
        </form>
        <p className="mt-6 break-all text-[11px] text-slate-400">{info.display_url}</p>
      </div>
      <p className="mt-4 text-[11px] text-slate-500">PhishAware training simulation · nothing you type here is stored or sent</p>
    </div>
  );

  if (stage === 'attachment') return (
    <Center>
      <div className="card max-w-md p-8 text-center">
        <FileWarning size={44} className="mx-auto text-amber-500" />
        <h1 className="mt-3 text-lg font-bold">Protected View</h1>
        <p className="mt-2 text-sm text-slate-500">This document contains macros. To view the content, click <b>Enable Content</b>.</p>
        <button className="mt-5 rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-white" onClick={() => { setStage('loading'); api(`/track/${token}/submit`, { method: 'POST' }).then(loadLesson); }}>Enable Content</button>
      </div>
    </Center>
  );

  const l = lesson;
  return (
    <div className="min-h-full bg-slate-50">
      <div className="bg-gradient-to-br from-rose-600 via-rose-600 to-orange-500 px-6 pb-24 pt-8 text-white">
        <div className="mx-auto max-w-3xl">
          <Logo dark />
          <div className="mt-10 flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20"><ShieldAlert size={30} /></div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">Oops — that was a simulated phishing email.</h1>
              <p className="mt-2 text-rose-100">Don't worry: this was a training exercise by your security team. {l.submitted ? 'Nothing you typed was stored. ' : ''}Here's how to spot it next time — it takes 60 seconds.</p>
            </div>
          </div>
        </div>
      </div>
      <div className="mx-auto -mt-16 max-w-3xl space-y-4 px-6 pb-16">
        <div className="card p-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">The email you received</div>
          <div className="mt-3 rounded-xl border border-slate-200 p-4 text-sm">
            <div><span className="text-slate-400">From:</span> <b>{l.sender_name}</b> <span className="rounded bg-rose-100 px-1 font-mono text-rose-700">&lt;{l.sender_email}&gt;</span></div>
            <div className="mt-1"><span className="text-slate-400">Subject:</span> {l.subject}</div>
            {l.display_url && <div className="mt-1"><span className="text-slate-400">Link went to:</span> <span className="rounded bg-rose-100 px-1 font-mono text-rose-700 break-all">{l.display_url}</span></div>}
          </div>
          <h2 className="mt-6 flex items-center gap-2 font-bold text-slate-900"><Eye size={18} className="text-rose-600" /> {l.red_flags.length} red flags you could have spotted</h2>
          <ol className="mt-3 space-y-3">
            {l.red_flags.map((f, i) => (
              <li key={i} className="flex gap-3 rounded-xl bg-rose-50/60 p-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-rose-600 text-xs font-bold text-white">{i + 1}</span>
                <div><div className="font-semibold text-slate-900">{f.label}</div><div className="text-sm text-slate-600">{f.detail}</div></div>
              </li>
            ))}
          </ol>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[[Eye, 'Pause & inspect', 'Check the sender domain and hover over links before clicking.'], [PhoneCall, 'Verify separately', 'Contact the sender via a known channel — never reply to the email.'], [Flag, 'Report it', 'Use the Report Phish button. Fast reports protect everyone.']].map(([I, t, d]) => (
            <div key={t} className="card p-5"><I className="text-brand-600" size={22} /><div className="mt-2 font-semibold text-slate-900">{t}</div><p className="mt-1 text-sm text-slate-500">{d}</p></div>
          ))}
        </div>
        <div className="card flex flex-wrap items-center gap-4 p-6">
          <GraduationCap className="text-brand-600" size={28} />
          <div className="flex-1"><div className="font-semibold text-slate-900">A short refresher has been added to your training</div><div className="text-sm text-slate-500">Complete it to lower your risk score.</div></div>
          <Link to="/app/training" className="btn-primary">Go to training</Link>
        </div>
      </div>
    </div>
  );
}

function Center({ children }) {
  return <div className="flex min-h-full items-center justify-center gap-2 p-6 text-slate-500">{children}</div>;
}
