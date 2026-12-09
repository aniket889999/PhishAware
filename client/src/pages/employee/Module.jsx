import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Trophy, RotateCcw, Clock, ChevronRight, AlertTriangle } from 'lucide-react';
import { useFetch } from '../../useFetch';
import { api } from '../../api';
import { Card, Spinner, ErrorBox, DynIcon, Badge, Progress, cx } from '../../components/ui';

export default function Module() {
  const { slug } = useParams();
  const { data: m, error, loading } = useFetch(`/me/training/${slug}`);
  const [phase, setPhase] = useState('learn');
  const [section, setSection] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  if (loading && !m) return <Spinner />;
  if (error) return <ErrorBox error={error} />;

  const submit = async () => { setResult(await api(`/me/training/${slug}/quiz`, { method: 'POST', body: { answers } })); };
  const retry = () => { setAnswers([]); setResult(null); };
  // Learning path: objectives → content → worked example → warning signs → quiz.
  const sections = [
    ...(m.objectives?.length ? [{ heading: 'What you will learn', bullets: m.objectives }] : []),
    ...m.sections,
    ...(m.example ? [{ heading: 'Example', body: m.example, example: true }] : []),
    ...(m.warning_signs?.length ? [{ heading: 'Warning signs to remember', bullets: m.warning_signs, warn: true }] : []),
  ];
  const s = sections[section];

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/app/training" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"><ArrowLeft size={16} /> Training</Link>
      <div className="mb-6 flex items-center gap-4">
        <div className="grid h-14 w-14 place-items-center rounded-xl bg-brand-600 text-white shadow-sm"><DynIcon name={m.icon} size={26} /></div>
        <div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">{m.title}</h1>
          <div className="mt-1 flex gap-2"><Badge tone="indigo">{m.level}</Badge><Badge><Clock size={11} /> {m.duration_min} min</Badge>{m.progress?.status === 'completed' && <Badge tone="emerald">Completed · best {m.progress.score}%</Badge>}</div></div>
      </div>

      <div className="mb-5 flex rounded-xl bg-slate-100 p-1 text-sm">
        {[['learn', '1. Learn'], ['quiz', '2. Quiz']].map(([k, l]) => <button key={k} onClick={() => setPhase(k)} className={cx('flex-1 rounded-lg py-2 font-semibold', phase === k ? 'bg-white shadow-sm' : 'text-slate-500')}>{l}</button>)}
      </div>

      {phase === 'learn' && (
        <Card>
          <div className="mb-4 flex items-center justify-between text-xs text-slate-500"><span>Section {section + 1} of {sections.length}</span><Progress value={((section + 1) / sections.length) * 100} className="ml-4 max-w-[200px]" /></div>
          <h2 className="text-xl font-semibold text-slate-900">{s.heading}</h2>
          {s.body && <p className={cx('mt-3 leading-relaxed text-slate-700', s.example && 'rounded-xl border-l-4 border-brand-500 bg-slate-50 p-4')}>{s.body}</p>}
          {s.bullets && <ul className="mt-4 space-y-2">{s.bullets.map((b) => <li key={b} className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{s.warn ? <AlertTriangle size={18} className="shrink-0 text-amber-500" /> : <CheckCircle2 size={18} className="shrink-0 text-brand-500" />}{b}</li>)}</ul>}
          <div className="mt-8 flex justify-between">
            <button className="btn-ghost" disabled={section === 0} onClick={() => setSection(section - 1)}>Previous</button>
            {section < sections.length - 1 ? <button className="btn-primary" onClick={() => setSection(section + 1)}>Next <ChevronRight size={16} /></button>
              : <button className="btn-primary" onClick={() => setPhase('quiz')}>Take the quiz <ChevronRight size={16} /></button>}
          </div>
        </Card>
      )}

      {phase === 'quiz' && (
        <div className="space-y-4">
          {result && (
            <div className={cx('card fade-up flex items-center gap-4 p-5', result.passed ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50')}>
              {result.passed ? <Trophy className="text-emerald-600" size={32} /> : <RotateCcw className="text-amber-600" size={32} />}
              <div className="flex-1"><div className="text-lg font-semibold text-slate-900">{result.score}% — {result.passed ? 'Module complete!' : 'Almost there'}</div><div className="text-sm text-slate-600">{result.passed ? 'Nice work. Your risk score will reflect this.' : 'You need 70% to pass. Review the explanations and try again.'}</div></div>
              {!result.passed && <button className="btn-ghost" onClick={retry}>Retry</button>}
              {result.passed && <Link to="/app/training" className="btn-success">Done</Link>}
            </div>
          )}
          {m.quiz.map((q, i) => {
            const res = result?.results[i];
            return (
              <Card key={i}>
                <p className="font-semibold text-slate-900"><span className="mr-2 text-brand-600">Q{i + 1}.</span>{q.q}</p>
                <div className="mt-3 space-y-2">
                  {q.options.map((o, j) => {
                    const chosen = answers[i] === j;
                    const correct = res && res.answer === j;
                    return (
                      <button key={j} disabled={!!result} onClick={() => setAnswers((a) => { const n = [...a]; n[i] = j; return n; })}
                        className={cx('flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition',
                          correct ? 'border-emerald-400 bg-emerald-50' : res && chosen ? 'border-rose-300 bg-rose-50' : chosen ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300')}>
                        <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-semibold', chosen ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-slate-500')}>{String.fromCharCode(65 + j)}</span>
                        <span className="flex-1">{o}</span>
                        {correct && <CheckCircle2 size={18} className="text-emerald-600" />}{res && chosen && !correct && <XCircle size={18} className="text-rose-500" />}
                      </button>
                    );
                  })}
                </div>
                {res && <p className={cx('mt-3 rounded-lg p-3 text-sm', res.correct ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-700')}>{res.explain}</p>}
              </Card>
            );
          })}
          {!result && <button className="btn-primary w-full py-3" disabled={answers.filter((a) => a != null).length < m.quiz.length} onClick={submit}>Submit answers ({answers.filter((a) => a != null).length}/{m.quiz.length})</button>}
        </div>
      )}
    </div>
  );
}
