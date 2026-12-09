import { useState } from 'react';
import { ScanSearch, Loader2, AlertTriangle, ShieldCheck, ShieldAlert, Cpu, Sparkles, Info, AtSign, Timer, Link2, KeyRound } from 'lucide-react';
import { api } from '../../api';
import { Card, PageHeader, Badge, cx } from '../../components/ui';

const GROUPS = [
  ['sender', 'Suspicious sender domain', AtSign],
  ['urgency', 'Urgent or threatening language', Timer],
  ['links', 'Suspicious links or attachments', Link2],
  ['sensitive', 'Requests for sensitive info or money', KeyRound],
];

const SAMPLES = [
  { label: 'Fake password reset', sender: 'it-support@acme-corp-helpdesk.net', subject: 'URGENT: Password expires in 1 hour', body: 'Dear user,\n\nYour password will expire in 1 hour. Verify your account immediately to avoid suspension:\nhttp://185.22.14.9/reset\n\nIT Team', url: '' },
  { label: 'CEO gift-card scam', sender: 'ceo.daniel.brooks@gmail.com', subject: 'Are you available?', body: 'I need you to buy 5 gift cards for a client today. Keep this between us, I am in meetings. Send me the codes.', url: '' },
  { label: 'Normal team email', sender: 'maya.chen@acme-corp.com', subject: 'Notes from today\'s standup', body: 'Hi team, thanks for a great sprint. Notes are in the shared folder and action items are on the team board.', url: 'https://intranet.acme-corp.com/notes' },
];

export default function Analyzer() {
  const [f, setF] = useState({ sender: '', subject: '', body: '', url: '' });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (e) => {
    e?.preventDefault(); setBusy(true); setErr('');
    try { setRes(await api('/tools/analyze', { method: 'POST', body: f })); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  const pct = res ? Math.round(res.probability * 100) : 0;
  const tone = pct >= 65 ? 'rose' : pct >= 35 ? 'amber' : 'emerald';
  const color = { rose: '#e11d48', amber: '#f59e0b', emerald: '#10b981' }[tone];

  return (
    <>
      <PageHeader icon={ScanSearch} title="Red-Flag Practice Lab" subtitle="A learning exercise: write or load an example email and see which red flags the model and rules pick out" />
      <div className="mb-4 flex gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600"><Info size={14} className="mt-0.5 shrink-0" />This is a training aid, not an email security scanner. It does not check links, open URLs or protect your mailbox. For a real suspicious email, use the Report Phish button or contact IT Security.</div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Email details" action={<div className="flex flex-wrap gap-1">{SAMPLES.map((s) => <button key={s.label} onClick={() => { setF(s); setRes(null); }} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200">{s.label}</button>)}</div>}>
          <form onSubmit={run} className="space-y-3">
            <div><label className="label">Sender address</label><input className="input font-mono text-xs" value={f.sender} onChange={(e) => setF({ ...f, sender: e.target.value })} placeholder="name@domain.com" /></div>
            <div><label className="label">Subject</label><input className="input" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
            <div><label className="label">Body</label><textarea className="input" rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Paste the email text…" /></div>
            <div><label className="label">Link URL (hover target)</label><input className="input font-mono text-xs" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…" /></div>
            {err && <p className="text-sm text-rose-600">{err}</p>}
            <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Analyze email</button>
          </form>
        </Card>
        <Card title="Analysis">
          {!res ? (
            <div className="grid h-full min-h-[320px] place-items-center text-center text-sm text-slate-400"><div><ScanSearch size={40} className="mx-auto mb-3 text-slate-300" />Results appear here. Try one of the samples.</div></div>
          ) : (
            <div className="fade-up">
              <div className="flex items-center gap-5">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#f1f5f9" strokeWidth="3.5" /><circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${pct * 0.974} 100`} /></svg>
                  <div className="absolute inset-0 grid place-items-center"><div className="text-center"><div className="text-2xl font-semibold" style={{ color }}>{pct}%</div><div className="text-[10px] uppercase tracking-wide text-slate-400">phish risk</div></div></div>
                </div>
                <div>
                  <div className="inline-flex items-center gap-2 text-xl font-semibold" style={{ color }}>{tone === 'emerald' ? <ShieldCheck /> : <ShieldAlert />}{res.verdict}<span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">prediction</span></div>
                  <div className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Cpu size={12} /> Engine: {res.engine === 'ml+rules' ? `TF-IDF + logistic regression (${Math.round(res.model_probability * 100)}%) blended with rules` : 'Rule-based (ML service offline)'}</div>
                </div>
              </div>
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <Info size={14} className="mt-0.5 shrink-0 text-slate-400" />
                <span><b className="text-slate-800">Model prediction, not confirmed.</b> Only simulation results (where the platform knows the ground truth) or a security-team review confirm whether an email is phishing.</span>
              </div>
              <h4 className="mb-2 mt-6 text-sm font-semibold text-slate-900">Explainable indicators ({res.flags.length})</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {GROUPS.map(([key, label, Icon]) => {
                  const hits = res.flags.filter((f) => f.group === key);
                  return (
                    <div key={key} className={cx('rounded-xl border p-3', hits.length ? 'border-rose-200 bg-rose-50/70' : 'border-slate-200 bg-white')}>
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Icon size={15} className={hits.length ? 'text-rose-500' : 'text-slate-300'} />{label}
                        <span className={cx('ml-auto text-xs font-medium', hits.length ? 'text-rose-600' : 'text-emerald-600')}>{hits.length ? `${hits.length} found` : 'None'}</span>
                      </div>
                      {hits.map((x) => <div key={x.label} className="mt-1.5 text-xs"><span className="font-medium text-slate-800">{x.label}</span><div className="break-all text-slate-600">{x.detail}</div></div>)}
                    </div>
                  );
                })}
              </div>
              {res.top_terms?.length > 0 && <>
                <h4 className="mb-2 mt-5 text-sm font-semibold text-slate-900">Words that raised the model's score</h4>
                <div className="flex flex-wrap gap-1.5">{res.top_terms.map((t) => <Badge key={t.term} tone="violet">{t.term}</Badge>)}</div>
              </>}
              <p className="mt-6 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">This tool assists judgement — it doesn't replace it. When in doubt, report the email to the security team.</p>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
