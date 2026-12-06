import { useState } from 'react';
import { FileText, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { api } from '../../api';
import { Card, PageHeader, Spinner, ErrorBox, Difficulty, Badge, Modal, useToast, cx } from '../../components/ui';
import EmailView from '../../components/EmailView';

const CATS = ['Credential Harvesting', 'Business Email Compromise', 'Malicious Link', 'Malicious Attachment'];

export default function Templates() {
  const { data, error, loading, reload } = useFetch('/admin/templates');
  const [sel, setSel] = useState(null);
  const [filter, setFilter] = useState('all');
  const [creating, setCreating] = useState(false);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const list = data.filter((t) => filter === 'all' || (filter === 'legit' ? !t.is_phish : t.category === filter));
  const current = sel ? data.find((t) => t.id === sel) : list[0];

  return (
    <>
      <PageHeader icon={FileText} title="Template Library" subtitle="Simulation emails with annotated red flags, plus legitimate decoys"
        actions={<button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New template</button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {['all', ...CATS, 'legit'].map((c) => (
          <button key={c} onClick={() => { setFilter(c); setSel(null); }} className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold', filter === c ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
            {c === 'all' ? 'All' : c === 'legit' ? 'Legitimate decoys' : c}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-2 lg:col-span-2">
          {list.map((t) => (
            <button key={t.id} onClick={() => setSel(t.id)} className={cx('card w-full p-4 text-left transition', current?.id === t.id ? 'border-brand-500 ring-4 ring-brand-100' : 'hover:border-slate-300')}>
              <div className="flex items-center justify-between gap-2"><span className="font-semibold text-slate-900">{t.name}</span>{t.is_phish ? <Difficulty level={t.difficulty} /> : <Badge tone="emerald"><ShieldCheck size={11} /> Safe</Badge>}</div>
              <div className="mt-1 truncate text-xs text-slate-500">{t.subject}</div>
              <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                <Badge tone={t.is_phish ? 'violet' : 'emerald'}>{t.category}</Badge>
                <span>{t.uses} sent</span>{t.is_phish && t.click_rate != null && <span>{t.click_rate}% clicked</span>}
              </div>
            </button>
          ))}
        </div>
        <div className="lg:col-span-3">{current && <div className="sticky top-6"><EmailView email={current} showFlags /></div>}</div>
      </div>
      <NewTemplate open={creating} onClose={() => setCreating(false)} onDone={reload} />
    </>
  );
}

function NewTemplate({ open, onClose, onDone }) {
  const toast = useToast();
  const empty = { name: '', category: CATS[0], difficulty: 2, sender_name: '', sender_email: '', subject: '', body: '', link_text: '', display_url: '', landing_type: 'credential', red_flags: [{ label: '', detail: '' }] };
  const [f, setF] = useState(empty);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    try { await api('/admin/templates', { method: 'POST', body: { ...f, red_flags: f.red_flags.filter((r) => r.label.trim()) } }); toast('Template created'); setF(empty); onClose(); onDone(); }
    catch (ex) { toast(ex.message, 'error'); }
  };
  return (
    <Modal open={open} onClose={onClose} title="New simulation template" width="max-w-5xl">
      <form onSubmit={save} className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Name</label><input className="input" required value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
            <div><label className="label">Category</label><select className="input" value={f.category} onChange={(e) => set('category', e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="label">Sender name</label><input className="input" required value={f.sender_name} onChange={(e) => set('sender_name', e.target.value)} /></div>
            <div><label className="label">Sender email</label><input className="input" required value={f.sender_email} onChange={(e) => set('sender_email', e.target.value)} /></div>
          </div>
          <div><label className="label">Subject</label><input className="input" required value={f.subject} onChange={(e) => set('subject', e.target.value)} /></div>
          <div><label className="label">Body</label><textarea className="input" rows={5} required value={f.body} onChange={(e) => set('body', e.target.value)} /></div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label">Button text</label><input className="input" value={f.link_text} onChange={(e) => set('link_text', e.target.value)} /></div>
            <div><label className="label">Shown URL</label><input className="input" value={f.display_url} onChange={(e) => set('display_url', e.target.value)} /></div>
            <div><label className="label">Landing</label><select className="input" value={f.landing_type} onChange={(e) => set('landing_type', e.target.value)}><option value="credential">Fake login</option><option value="click">Click only</option><option value="attachment">Attachment</option></select></div>
          </div>
          <div><label className="label">Difficulty</label><input type="range" min={1} max={3} value={f.difficulty} onChange={(e) => set('difficulty', +e.target.value)} className="w-full accent-brand-600" /></div>
          <div>
            <label className="label">Red flags (shown in the teachable moment)</label>
            {f.red_flags.map((r, i) => (
              <div key={i} className="mb-2 flex gap-2">
                <input className="input" placeholder="Label" value={r.label} onChange={(e) => set('red_flags', f.red_flags.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <input className="input" placeholder="Explanation" value={r.detail} onChange={(e) => set('red_flags', f.red_flags.map((x, j) => (j === i ? { ...x, detail: e.target.value } : x)))} />
                <button type="button" className="btn-ghost px-2" onClick={() => set('red_flags', f.red_flags.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="text-sm font-semibold text-brand-600" onClick={() => set('red_flags', [...f.red_flags, { label: '', detail: '' }])}>+ Add red flag</button>
          </div>
          <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary">Create template</button></div>
        </div>
        <div><div className="label">Live preview</div><EmailView email={{ ...f, subject: f.subject || 'Subject line', sender_name: f.sender_name || 'Sender', sender_email: f.sender_email || 'sender@example.com', body: f.body || 'Email body…', red_flags: f.red_flags.filter((r) => r.label) }} compact showFlags /></div>
      </form>
    </Modal>
  );
}
