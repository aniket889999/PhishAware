import { Paperclip, AlertTriangle, ExternalLink } from 'lucide-react';
import { Avatar, cx } from './ui';
import { fmtDateTime } from '../api';

// Renders an email like a mail client. `flags` optionally overlays red-flag annotations.
export default function EmailView({ email, onLink, showFlags = false, compact = false }) {
  const flags = showFlags ? email.red_flags || [] : [];
  return (
    <div className={cx('rounded-xl border border-slate-200 bg-white', compact ? 'text-sm' : '')}>
      <div className="border-b border-slate-100 p-5">
        <h2 className={cx('font-semibold text-slate-900', compact ? 'text-base' : 'text-xl')}>{email.subject}</h2>
        <div className="mt-3 flex items-center gap-3">
          <Avatar name={email.sender_name} size="h-10 w-10 text-sm" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900">{email.sender_name}</div>
            <div className="truncate text-xs text-slate-500">&lt;{email.sender_email}&gt; to me</div>
          </div>
          {email.sent_at && <div className="text-xs text-slate-400">{fmtDateTime(email.sent_at)}</div>}
        </div>
      </div>
      <div className="whitespace-pre-line p-5 text-[15px] leading-relaxed text-slate-700">{email.body}</div>
      {email.link_text && (
        <div className="px-5 pb-6">
          {email.landing_type === 'attachment' || /\.(docm|zip|xlsm)$/.test(email.link_text) ? (
            <button onClick={onLink} className="group inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-brand-300">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand-600 text-white"><Paperclip size={18} /></div>
              <div><div className="text-sm font-semibold text-slate-800">{email.link_text}</div><div className="text-xs text-slate-500">Word Macro-Enabled Document · 84 KB</div></div>
            </button>
          ) : (
            <button onClick={onLink} title={email.display_url || ''} className="group inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
              {email.link_text} <ExternalLink size={14} className="opacity-70" />
            </button>
          )}
          {email.display_url && <p className="mt-2 text-xs text-slate-400">Hover target: <span className="font-mono">{email.display_url}</span></p>}
        </div>
      )}
      {flags.length > 0 && (
        <div className="border-t border-rose-100 bg-rose-50/60 p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-rose-700"><AlertTriangle size={16} /> {flags.length} red flags in this email</div>
          <ol className="space-y-2">
            {flags.map((f, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-rose-600 text-[11px] font-semibold text-white">{i + 1}</span>
                <span><span className="font-semibold text-slate-900">{f.label}.</span> <span className="text-slate-600">{f.detail}</span></span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
