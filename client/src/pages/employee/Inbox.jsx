import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Inbox as InboxIcon, Flag, Trash2, Paperclip, ShieldCheck, ShieldAlert, RefreshCw, MailOpen, Info } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { api, timeAgo } from '../../api';
import { Spinner, ErrorBox, Avatar, Modal, Empty, useToast, cx } from '../../components/ui';
import EmailView from '../../components/EmailView';

const REASONS = ['Suspicious sender address', 'Urgent or threatening tone', 'Unexpected link or attachment', 'Asks for credentials or money', 'Just doesn\'t feel right'];

export default function InboxPage() {
  const toast = useToast();
  const nav = useNavigate();
  const [folder, setFolder] = useState('inbox');
  const { data, error, loading, reload } = useFetch(`/me/inbox?folder=${folder}`);
  const [openId, setOpenId] = useState(null);
  const [email, setEmail] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!openId) { setEmail(null); return; }
    api(`/me/inbox/${openId}`).then((e) => { setEmail(e); reload(); }).catch((e) => toast(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const report = async (reason) => {
    const r = await api(`/me/inbox/${email.id}/report`, { method: 'POST', body: { reason } });
    setReportOpen(false); setResult(r); setEmail(r.email); reload();
  };
  const del = async () => { await api(`/me/inbox/${email.id}/delete`, { method: 'POST' }); toast('Email deleted'); setOpenId(null); reload(); };
  const clickLink = () => window.open(`/l/${email.token}`, '_blank');

  return (
    <div className="card flex h-[calc(100vh-8rem)] min-h-[560px] overflow-hidden">
      <div className="flex w-full max-w-sm shrink-0 flex-col border-r border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm">
            {[['inbox', 'Inbox'], ['reported', 'Reported']].map(([k, l]) => (
              <button key={k} onClick={() => { setFolder(k); setOpenId(null); }} className={cx('rounded-lg px-3 py-1 font-medium', folder === k ? 'bg-white shadow-sm' : 'text-slate-500')}>{l}</button>
            ))}
          </div>
          <button onClick={reload} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" title="Refresh"><RefreshCw size={16} /></button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox error={error} /></div> : !data.length ? <Empty icon={InboxIcon} title={folder === 'inbox' ? 'Inbox zero!' : 'Nothing reported yet'} /> :
            data.map((m) => (
              <button key={m.id} onClick={() => setOpenId(m.id)} className={cx('flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left transition', openId === m.id ? 'bg-brand-50' : 'hover:bg-slate-50')}>
                <div className="relative"><Avatar name={m.sender_name} size="h-9 w-9 text-xs" />{!m.read && <span className="absolute -left-1 top-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-600" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><span className={cx('truncate text-sm', m.read ? 'text-slate-700' : 'font-semibold text-slate-900')}>{m.sender_name}</span><span className="shrink-0 text-[11px] text-slate-400">{timeAgo(m.sent_at)}</span></div>
                  <div className={cx('truncate text-sm', m.read ? 'text-slate-600' : 'font-semibold text-slate-900')}>{m.subject}</div>
                  <div className="flex items-center gap-1 truncate text-xs text-slate-400">{m.attachment && <Paperclip size={11} />}{m.preview}</div>
                </div>
              </button>
            ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden bg-slate-50/50">
        {!email ? (
          <div className="grid flex-1 place-items-center p-8 text-center">
            <div><MailOpen className="mx-auto text-slate-300" size={44} /><p className="mt-3 font-semibold text-slate-700">Select an email to read</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">Some of these messages are simulated phishing. Inspect senders and links carefully — and use <b>Report Phish</b> when something feels off.</p></div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-5 py-3">
              {!email.verdict ? <button className="btn bg-rose-600 text-white hover:bg-rose-700" onClick={() => setReportOpen(true)}><Flag size={16} /> Report Phish</button> :
                <span className={cx('inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold', email.verdict === 'phish' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700')}>
                  {email.verdict === 'phish' ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}{email.verdict === 'phish' ? 'Simulated phishing' : 'Legitimate email'}</span>}
              <button className="btn-ghost" onClick={del}><Trash2 size={16} /> Delete</button>
              <span className="ml-auto hidden items-center gap-1 text-xs text-slate-400 md:flex"><Info size={12} /> Training environment</span>
            </div>
            <div className="flex-1 overflow-y-auto p-5"><EmailView email={email} onLink={clickLink} showFlags={!!email.verdict} /></div>
          </>
        )}
      </div>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report suspicious email" width="max-w-md">
        <p className="mb-4 text-sm text-slate-600">What made you suspicious? (optional — helps us tune training)</p>
        <div className="space-y-2">
          {REASONS.map((r) => <button key={r} onClick={() => report(r)} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium hover:border-brand-300 hover:bg-brand-50/50">{r}</button>)}
        </div>
        <button className="btn-primary mt-4 w-full" onClick={() => report(null)}><Flag size={16} /> Just report it</button>
      </Modal>

      <Modal open={!!result} onClose={() => setResult(null)} title={result?.verdict === 'phish' ? '🎣 Great catch!' : '👍 Thanks for reporting'} width="max-w-md">
        <div className={cx('mb-4 grid h-16 w-16 place-items-center rounded-full', result?.verdict === 'phish' ? 'bg-emerald-50 text-emerald-600' : 'bg-sky-50 text-sky-600')}>{result?.verdict === 'phish' ? <ShieldCheck size={30} /> : <ShieldAlert size={30} />}</div>
        <p className="text-slate-700">{result?.message}</p>
        {result?.verdict === 'phish' && result.email.red_flags?.length > 0 && <p className="mt-3 text-sm text-slate-500">The red flags are now highlighted under the email — see how many you spotted.</p>}
        <div className="mt-5 flex gap-2"><button className="btn-primary flex-1" onClick={() => setResult(null)}>Review email</button><button className="btn-ghost" onClick={() => { setResult(null); nav('/app'); }}>Dashboard</button></div>
      </Modal>
    </div>
  );
}
