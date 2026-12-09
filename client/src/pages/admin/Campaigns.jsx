import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Send, Plus, Search, Rocket, Users, Check } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { api, fmtDate } from '../../api';
import { Card, PageHeader, Spinner, ErrorBox, StatusBadge, Difficulty, Modal, Badge, Empty, useToast, cx } from '../../components/ui';
import EmailView from '../../components/EmailView';

function Rate({ v, color }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${v}%`, background: color }} /></div>
      <span className="w-12 text-xs font-semibold text-slate-700">{v}%</span>
    </div>
  );
}

const audienceLabel = (c) => {
  try { const ids = JSON.parse(c.target_user_ids || 'null'); if (ids?.length) return `${ids.length} selected employee${ids.length > 1 ? 's' : ''}`; } catch { /* ignore */ }
  return c.target_department || 'All departments';
};

export default function Campaigns() {
  const { data, error, loading, reload } = useFetch('/admin/campaigns');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const open = params.get('new') === '1';
  const list = useMemo(() => (data || []).filter((c) => (status === 'all' || c.status === status) && c.name.toLowerCase().includes(q.toLowerCase())), [data, q, status]);

  return (
    <>
      <PageHeader icon={Send} title="Campaigns" subtitle="Create, launch and monitor phishing simulations"
        actions={<button className="btn-primary" onClick={() => setParams({ new: '1' })}><Plus size={16} /> New campaign</button>} />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative flex-1 min-w-[200px]"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search campaigns…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="flex rounded-xl bg-slate-100 p-1 text-sm">
            {['all', 'draft', 'active', 'completed'].map((s) => (
              <button key={s} onClick={() => setStatus(s)} className={cx('rounded-lg px-3 py-1.5 font-medium capitalize', status === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>{s}</button>
            ))}
          </div>
        </div>
        {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox error={error} /></div> : !list.length ? <Empty icon={Send} title="No campaigns found">Create your first simulation to start measuring risk.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50/60"><tr><th className="th">Campaign</th><th className="th">Status</th><th className="th">Template</th><th className="th">Recipients</th><th className="th">Click rate</th><th className="th">Report rate</th><th className="th">Launched</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="td"><Link to={`/admin/campaigns/${c.id}`} className="font-semibold text-slate-900 hover:text-brand-600">{c.name}</Link><div className="text-xs text-slate-500">{audienceLabel(c)}</div></td>
                    <td className="td"><StatusBadge status={c.status} /></td>
                    <td className="td"><div className="text-slate-700">{c.template_name}</div><div className="mt-1 flex items-center gap-2"><Difficulty level={c.difficulty} /><span className="text-xs text-slate-500">{c.category}</span></div></td>
                    <td className="td font-semibold">{c.stats.sent || '—'}</td>
                    <td className="td">{c.stats.sent ? <Rate v={c.stats.click_rate} color="#2a78d6" /> : '—'}</td>
                    <td className="td">{c.stats.sent ? <Rate v={c.stats.report_rate} color="#eb6834" /> : '—'}</td>
                    <td className="td text-slate-500">{fmtDate(c.launched_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <NewCampaign open={open} onClose={() => setParams({})} onCreated={reload} />
    </>
  );
}

function NewCampaign({ open, onClose, onCreated }) {
  const toast = useToast();
  const nav = useNavigate();
  const { data: templates } = useFetch(open ? '/admin/templates' : null);
  const { data: depts } = useFetch(open ? '/admin/departments' : null);
  const { data: emps } = useFetch(open ? '/admin/employees' : null);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ name: '', description: '', template_id: null, target_department: '', target_user_ids: [], auto_assign_training: true, adaptive: false });
  const [audience, setAudience] = useState('all');
  const [level, setLevel] = useState(0);
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setStep(0); setForm({ name: '', description: '', template_id: null, target_department: '', target_user_ids: [], auto_assign_training: true, adaptive: false }); setAudience('all'); setLevel(0); setWho(''); } }, [open]);
  const phish = (templates || []).filter((t) => t.is_phish && (!level || t.difficulty === level));
  const toggleUser = (id) => setForm((f) => ({ ...f, target_user_ids: f.target_user_ids.includes(id) ? f.target_user_ids.filter((x) => x !== id) : [...f.target_user_ids, id] }));
  const audienceOk = audience === 'all' || (audience === 'department' && form.target_department) || (audience === 'individual' && form.target_user_ids.length);
  const audienceText = audience === 'individual' ? `${form.target_user_ids.length} selected employee${form.target_user_ids.length === 1 ? '' : 's'}` : audience === 'department' ? form.target_department : 'All employees';
  const tpl = phish.find((t) => t.id === form.template_id);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const create = async (launch_now) => {
    setBusy(true);
    try {
      const body = { ...form, launch_now,
        target_department: audience === 'department' ? form.target_department : '',
        target_user_ids: audience === 'individual' ? form.target_user_ids : [] };
      const c = await api('/admin/campaigns', { method: 'POST', body });
      toast(launch_now ? 'Campaign launched — simulations delivered to inboxes' : 'Campaign saved as draft');
      onCreated(); onClose(); nav(`/admin/campaigns/${c.id}`);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const steps = ['Choose template', 'Audience & settings', 'Review & launch'];
  return (
    <Modal open={open} onClose={onClose} title="New phishing simulation" width="max-w-4xl">
      <div className="mb-6 flex items-center gap-2">
        {steps.map((s, i) => (
          <div key={s} className="flex flex-1 items-center gap-2">
            <div className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold', i < step ? 'bg-emerald-500 text-white' : i === step ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500')}>{i < step ? <Check size={14} /> : i + 1}</div>
            <span className={cx('text-sm font-medium', i === step ? 'text-slate-900' : 'text-slate-500')}>{s}</span>
            {i < steps.length - 1 && <div className="h-px flex-1 bg-slate-200" />}
          </div>
        ))}
      </div>

      {step === 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
          <div className="mb-3 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 text-xs" role="group" aria-label="Filter by difficulty">
            {[[0, 'All levels'], [1, 'Beginner'], [2, 'Intermediate'], [3, 'Advanced']].map(([v, l]) => (
              <button key={v} onClick={() => setLevel(v)} className={cx('flex-1 rounded-lg px-2 py-1.5 font-medium', level === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>{l}</button>
            ))}
          </div>
          <div className="max-h-[25rem] space-y-2 overflow-y-auto pr-1">
            {!phish.length && <p className="p-6 text-center text-sm text-slate-500">No templates at this difficulty.</p>}
            {phish.map((t) => (
              <button key={t.id} onClick={() => { set('template_id', t.id); if (!form.name) set('name', `${t.name} — ${new Date().toLocaleString(undefined, { month: 'short', year: 'numeric' })}`); }}
                className={cx('w-full rounded-xl border p-3 text-left transition', form.template_id === t.id ? 'border-brand-500 bg-brand-50 ring-4 ring-brand-100' : 'border-slate-200 hover:border-slate-300')}>
                <div className="flex items-center justify-between"><span className="text-sm font-semibold text-slate-900">{t.name}</span><Difficulty level={t.difficulty} /></div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500"><Badge tone="violet">{t.category}</Badge>{t.click_rate != null && <span>hist. click rate {t.click_rate}%</span>}</div>
              </button>
            ))}
          </div>
          </div>
          <div>{tpl ? <EmailView email={tpl} compact showFlags /> : <div className="grid h-full place-items-center rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">Select a template to preview it with its red flags</div>}</div>
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div><label className="label">Campaign name</label><input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} /></div>
            <div><label className="label">Description (internal)</label><textarea className="input" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Purpose, scope, approvals…" /></div>
          </div>
          <div className="space-y-4">
            <div><label className="label">Target audience</label>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm">
                {[['all', 'All employees'], ['department', 'Department'], ['individual', 'Selected employees']].map(([v, l]) => (
                  <button key={v} onClick={() => setAudience(v)} className={cx('flex-1 rounded-lg px-2 py-1.5 font-medium', audience === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>{l}</button>
                ))}
              </div>
              {audience === 'department' && (
                <select className="input mt-2" aria-label="Department" value={form.target_department} onChange={(e) => set('target_department', e.target.value)}>
                  <option value="">Choose a department…</option>{(depts || []).map((d) => <option key={d}>{d}</option>)}
                </select>
              )}
              {audience === 'individual' && (
                <div className="mt-2 rounded-xl border border-slate-200">
                  <div className="border-b border-slate-100 p-2"><input className="input" placeholder="Search employees…" value={who} onChange={(e) => setWho(e.target.value)} /></div>
                  <ul className="max-h-48 overflow-y-auto p-1">
                    {(emps || []).filter((e) => (e.name + e.department).toLowerCase().includes(who.toLowerCase())).map((e) => (
                      <li key={e.id}><label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                        <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={form.target_user_ids.includes(e.id)} onChange={() => toggleUser(e.id)} />
                        <span className="flex-1 text-slate-800">{e.name}</span><span className="text-xs text-slate-500">{e.department}</span>
                      </label></li>
                    ))}
                  </ul>
                  <div className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">{form.target_user_ids.length} selected</div>
                </div>
              )}
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={form.auto_assign_training} onChange={(e) => set('auto_assign_training', e.target.checked)} />
              <div><div className="text-sm font-semibold text-slate-900">Auto-assign remedial training</div><div className="text-xs text-slate-500">Employees who click or submit data are enrolled in a matching micro-module instantly.</div></div>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={form.adaptive} onChange={(e) => set('adaptive', e.target.checked)} />
              <div><div className="text-sm font-semibold text-slate-900">Adaptive difficulty (per employee)</div><div className="text-xs text-slate-500">Each person gets a lure matched to their recent performance: Beginner (simple lures), Intermediate (fake logins, attachments) or Advanced (spear-phishing). The selected template is used as the label only.</div></div>
            </label>
          </div>
        </div>
      )}

      {step === 2 && tpl && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3 text-sm">
            {[['Campaign', form.name], ['Template', tpl.name], ['Category', tpl.category], ['Audience', audienceText], ['Remedial training', form.auto_assign_training ? 'Automatic' : 'Off'], ['Difficulty', form.adaptive ? 'Adaptive per employee' : 'Same template for everyone'], ['Landing experience', tpl.landing_type === 'credential' ? 'Simulated login → teachable moment' : tpl.landing_type === 'attachment' ? 'Simulated attachment → teachable moment' : 'Click → teachable moment']].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-slate-100 pb-2"><span className="text-slate-500">{k}</span><span className="font-semibold text-slate-900">{v}</span></div>
            ))}
            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800"><b>Ethics note:</b> simulations are delivered to the in-app inbox only. Simulated login pages never transmit what employees type.</div>
          </div>
          <EmailView email={tpl} compact />
        </div>
      )}

      <div className="mt-6 flex justify-between border-t border-slate-100 pt-5">
        <button className="btn-ghost" onClick={() => (step ? setStep(step - 1) : onClose())}>{step ? 'Back' : 'Cancel'}</button>
        {step < 2 ? (
          <button className="btn-primary" disabled={step === 0 ? !form.template_id : !form.name.trim() || !audienceOk} onClick={() => setStep(step + 1)}>Continue</button>
        ) : (
          <div className="flex gap-2">
            <button className="btn-ghost" disabled={busy} onClick={() => create(false)}>Save draft</button>
            <button className="btn-primary" disabled={busy} onClick={() => create(true)}><Rocket size={16} /> Launch now</button>
          </div>
        )}
      </div>
    </Modal>
  );
}
