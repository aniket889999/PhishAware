import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Search, UserPlus, GraduationCap, ArrowUpDown } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { api } from '../../api';
import { Card, PageHeader, Spinner, ErrorBox, RiskBadge, LevelBadge, Avatar, Modal, useToast, cx } from '../../components/ui';

export default function Employees() {
  const { data, error, loading, reload } = useFetch('/admin/employees');
  const { data: modules } = useFetch('/admin/training');
  const toast = useToast();
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [level, setLevel] = useState('');
  const [sort, setSort] = useState({ k: 'score', dir: -1 });
  const [sel, setSel] = useState(new Set());
  const [assignOpen, setAssignOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const depts = [...new Set((data || []).map((e) => e.department))].sort();
  const rows = useMemo(() => (data || [])
    .filter((e) => (!dept || e.department === dept) && (!level || e.level === level) && (e.name + e.email + e.title).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      const va = sort.k === 'name' ? a.name : sort.k === 'click' ? a.features.click_rate : sort.k === 'report' ? a.features.report_rate : a.score;
      const vb = sort.k === 'name' ? b.name : sort.k === 'click' ? b.features.click_rate : sort.k === 'report' ? b.features.report_rate : b.score;
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
    }), [data, q, dept, level, sort]);

  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const H = ({ k, children }) => <th className="th"><button className="inline-flex items-center gap-1 uppercase" onClick={() => setSort((s) => ({ k, dir: s.k === k ? -s.dir : -1 }))}>{children}<ArrowUpDown size={11} className={sort.k === k ? 'text-brand-600' : 'opacity-40'} /></button></th>;

  const assign = async (slug) => {
    const r = await api('/admin/training/assign', { method: 'POST', body: { user_ids: [...sel], slug, reason: 'Assigned by security team' } });
    toast(`Assigned to ${r.assigned} employee(s)`); setAssignOpen(false); setSel(new Set()); reload();
  };

  return (
    <>
      <PageHeader icon={Users} title="Employees & Risk" subtitle="ML-scored human risk for every employee"
        actions={<>
          {sel.size > 0 && <button className="btn-ghost" onClick={() => setAssignOpen(true)}><GraduationCap size={16} /> Assign training ({sel.size})</button>}
          <button className="btn-primary" onClick={() => setAddOpen(true)}><UserPlus size={16} /> Add employee</button>
        </>} />
      <Card pad={false}>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[220px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search by name, email or role…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input w-auto" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>
          <select className="input w-auto" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">All risk levels</option>{['Critical', 'High', 'Medium', 'Low', 'Unassessed'].map((d) => <option key={d}>{d}</option>)}</select>
        </div>
        {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox error={error} /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50/60"><tr>
                <th className="th w-10"><input type="checkbox" className="accent-brand-600" checked={rows.length > 0 && rows.every((r) => sel.has(r.id))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
                <H k="name">Employee</H><th className="th">Department</th><H k="score">Risk</H><th className="th">Sim. level</th><th className="th">Sims</th><H k="click">Clicked</H><H k="report">Reported</H><th className="th">Training</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((e) => (
                  <tr key={e.id} className={cx('hover:bg-slate-50/60', sel.has(e.id) && 'bg-brand-50/40')}>
                    <td className="td"><input type="checkbox" className="accent-brand-600" checked={sel.has(e.id)} onChange={() => toggle(e.id)} /></td>
                    <td className="td"><Link to={`/admin/employees/${e.id}`} className="flex items-center gap-3"><Avatar name={e.name} /><div><div className="font-semibold text-slate-900 hover:text-brand-600">{e.name}</div><div className="text-xs text-slate-500">{e.title}</div></div></Link></td>
                    <td className="td text-slate-600">{e.department}</td>
                    <td className="td"><RiskBadge level={e.level} score={e.score} /></td>
                    <td className="td"><LevelBadge level={e.sim_level} /></td>
                    <td className="td">{e.counts.n_phish}</td>
                    <td className="td"><span className={e.counts.clicked ? 'font-semibold text-rose-600' : 'text-slate-400'}>{e.counts.clicked}</span></td>
                    <td className="td"><span className={e.counts.reported ? 'font-semibold text-emerald-600' : 'text-slate-400'}>{e.counts.reported}</span></td>
                    <td className="td text-xs text-slate-600">{e.counts.completed}/{e.counts.assigned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">{rows.length} of {data.length} employees</div>
          </div>
        )}
      </Card>

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title={`Assign training to ${sel.size} employee(s)`}>
        <div className="space-y-2">
          {(modules || []).map((m) => (
            <button key={m.slug} onClick={() => assign(m.slug)} className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-4 text-left hover:border-brand-300 hover:bg-brand-50/40">
              <div><div className="font-semibold text-slate-900">{m.title}</div><div className="text-xs text-slate-500">{m.level} · {m.duration_min} min</div></div><GraduationCap className="text-brand-600" size={18} />
            </button>
          ))}
        </div>
      </Modal>
      <AddEmployee open={addOpen} onClose={() => setAddOpen(false)} depts={depts} onDone={() => { reload(); toast('Employee added and enrolled in onboarding training'); }} />
    </>
  );
}

function AddEmployee({ open, onClose, depts, onDone }) {
  const [f, setF] = useState({ name: '', email: '', department: '', title: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/admin/employees', { method: 'POST', body: f }); setF({ name: '', email: '', department: '', title: '' }); onClose(); onDone(); }
    catch (ex) { setErr(ex.message); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add employee" width="max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label">Full name</label><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Work email</label><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Department</label><input className="input" list="depts" required value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} /><datalist id="depts">{depts.map((d) => <option key={d} value={d} />)}</datalist></div>
          <div><label className="label">Job title</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        </div>
        <p className="text-xs text-slate-500">Initial password: <code>Password@123</code> (demo).</p>
        {err && <div className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{err}</div>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary">Add employee</button></div>
      </form>
    </Modal>
  );
}
