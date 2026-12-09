import { Link } from 'react-router-dom';
import { FlaskConical, Database, Cpu, CheckCircle2, XCircle, ShieldCheck, AlertTriangle, Info, Rocket, TestTube2, ArrowRight } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, Cell, ReferenceLine } from 'recharts';
import { useFetch } from '../../useFetch';
import { Card, PageHeader, Spinner, ErrorBox, Badge, SERIES, axisProps, chartTooltip, cx } from '../../components/ui';
import { SampleNotice, BEFORE, AFTER } from './Comparison';
import { fmtDateTime } from '../../api';

const LIMITATIONS = [
  'Training data for both models is synthetic; a public corpus can be dropped in as ml/data/emails.csv (text,label) and the models retrained, but none is bundled.',
  'The risk model has only been validated on synthetic data and the seeded demo database; it needs real campaign history before its scores should drive decisions.',
  'The hand-written external test set is small (50 emails), so its metrics have wide confidence intervals.',
  'The behavioural risk model only sees simulation outcomes; it cannot observe real-world incidents or context such as role or access level.',
  'Pre/post comparison is observational: seasonality, template difficulty and self-selection into training can influence results.',
  'Simulations are delivered to an in-app inbox by design (no real email), so mail-client cues such as banners and link previews are not reproduced.',
  'SQLite suits a single-server deployment; large organisations would need a client–server database.',
];
const FUTURE = [
  'Retrain the email model on a public phishing corpus (drop-in ml/data/emails.csv) and the risk model on consented, anonymised real campaign outcomes.',
  'Randomised control groups for causal measurement of training impact.',
  'SSO (SAML/OIDC) and directory sync for real organisations.',
  'Scheduled recurring campaigns and automatic follow-up simulations after training.',
  'Model monitoring: drift detection and periodic retraining.',
];

function Metric({ label, v }) {
  return <div className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-xs text-slate-500">{label}</p><p className="text-lg font-semibold tabular-nums text-slate-900">{v == null ? '—' : (v * 100).toFixed(1) + '%'}</p></div>;
}

export function ConfusionMatrix({ cm, labels = ['Legitimate', 'Phishing'], title }) {
  const max = Math.max(cm.tn, cm.fp, cm.fn, cm.tp, 1);
  const cellStyle = (v, good) => ({ background: good ? `rgba(42,120,214,${0.12 + 0.75 * (v / max)})` : `rgba(235,104,52,${0.1 + 0.6 * (v / max)})`, color: v / max > 0.55 ? '#fff' : '#101828' });
  const C = ({ v, good, name }) => (
    <div className="grid h-20 place-items-center rounded-lg text-center" style={cellStyle(v, good)}>
      <div><div className="text-xl font-semibold tabular-nums">{v}</div><div className="text-[10px] font-medium uppercase tracking-wide opacity-80">{name}</div></div>
    </div>
  );
  return (
    <div>
      {title && <p className="mb-2 text-sm font-semibold text-slate-800">{title}</p>}
      <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-1.5 text-xs">
        <span />
        <span className="text-center text-slate-500">Pred. {labels[0]}</span>
        <span className="text-center text-slate-500">Pred. {labels[1]}</span>
        <span className="pr-2 text-right text-slate-500">Actual<br />{labels[0]}</span>
        <C v={cm.tn} good name="True neg." /><C v={cm.fp} name="False pos." />
        <span className="pr-2 text-right text-slate-500">Actual<br />{labels[1]}</span>
        <C v={cm.fn} name="False neg." /><C v={cm.tp} good name="True pos." />
      </div>
    </div>
  );
}

function rocData(curves) {
  // Merge ROC curves into one series array keyed by FPR for a multi-line chart.
  const rows = [];
  for (const [name, pts] of Object.entries(curves)) for (const p of pts || []) rows.push({ fpr: p.fpr, [name]: p.tpr });
  return rows.sort((a, b) => a.fpr - b.fpr);
}

export default function Evaluation() {
  const { data: d, error, loading } = useFetch('/admin/evaluation');
  if (loading && !d) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const em = d.ml?.email_classifier;
  const rm = d.ml?.risk_model;
  const coefs = rm ? Object.entries(rm.coefficients).map(([k, v]) => ({ feature: k.replace(/_/g, ' '), v })).sort((a, b) => b.v - a.v) : [];
  const roc = em && rocData({ 'Email · held-out test': em.test.roc_curve, 'Email · external set': em.external_test?.roc_curve, 'Risk model': rm?.test.roc_curve });
  const ROC_COLORS = { 'Email · held-out test': SERIES.clicked, 'Email · external set': SERIES.reported, 'Risk model': SERIES.submitted };

  return (
    <>
      <PageHeader icon={FlaskConical} title="Project Evaluation" subtitle="Datasets, algorithms, model performance, training impact, testing and limitations"
        actions={<Badge tone={d.ml_engine === 'online' ? 'emerald' : 'amber'} className="self-center"><Cpu size={12} /> ML service {d.ml_engine}</Badge>} />
      <SampleNotice>Model metrics come from synthetic training data plus a small hand-written external test set; behaviour figures come from the seeded demo organisation.</SampleNotice>

      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-7">
        {[['Employees', d.platform.employees], ['Departments', d.platform.departments], ['Campaigns', d.platform.campaigns], ['Simulations', d.platform.simulations], ['Tracked events', d.platform.events], ['Phish templates', d.platform.templates], ['Training modules', d.platform.modules]].map(([l, v]) => (
          <div key={l} className="card p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{v}</p></div>
        ))}
      </div>

      {!em ? (
        <div className="card mt-4 p-6 text-sm text-slate-600">Model metrics not found. Run <code className="rounded bg-slate-100 px-1">python ml/train.py</code> to train the models and generate <code>ml/models/metrics.json</code>.</div>
      ) : (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card title="Email classifier" subtitle="Predicts whether an email is phishing">
              <dl className="space-y-2 text-sm">
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Algorithm</dt><dd className="text-slate-900">{em.algorithm}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Dataset</dt><dd className="text-slate-900">{em.dataset.source}: {em.dataset.total} emails ({em.dataset.phishing} phishing / {em.dataset.legitimate} legitimate), vocabulary {em.dataset.vocabulary_size}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Split</dt><dd className="text-slate-900">{em.dataset.split} · train {em.dataset.train_size} / test {em.dataset.test_size}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Cross-val.</dt><dd className="text-slate-900">{em.cross_validation.folds}-fold F1 {em.cross_validation.mean.toFixed(3)} ± {em.cross_validation.std.toFixed(3)}</dd></div>
              </dl>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr><th className="th">Metric</th><th className="th text-right">Held-out test<div className="font-normal normal-case text-slate-400">synthetic, n={em.test.n}</div></th>{em.external_test && <th className="th text-right">External set<div className="font-normal normal-case text-slate-400">hand-written, n={em.external_test.n}</div></th>}</tr></thead>
                  <tbody>
                    {[['Accuracy', 'accuracy'], ['Precision', 'precision'], ['Recall', 'recall'], ['F1 score', 'f1'], ['ROC-AUC', 'roc_auc']].map(([l, k]) => (
                      <tr key={k} className="border-t border-slate-100">
                        <td className="td py-2 font-medium text-slate-900">{l}</td>
                        <td className="td py-2 text-right tabular-nums">{(em.test[k] * 100).toFixed(1)}%</td>
                        {em.external_test && <td className="td py-2 text-right tabular-nums">{(em.external_test[k] * 100).toFixed(1)}%</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-5 grid gap-6 sm:grid-cols-2">
                <ConfusionMatrix title="Held-out test" cm={em.test.confusion_matrix} />
                {em.external_test && <ConfusionMatrix title="External set" cm={em.external_test.confusion_matrix} />}
              </div>
              {em.external_test && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">{em.external_test.source}. Accuracy drops from {(em.test.accuracy * 100).toFixed(1)}% to {(em.external_test.accuracy * 100).toFixed(1)}% on unseen writing styles: the model over-flags some legitimate emails (false positives) but missed no phishing (recall {(em.external_test.recall * 100).toFixed(0)}%).</p>}
            </Card>

            <Card title="Behavioural risk model" subtitle={rm.target}>
              <dl className="space-y-2 text-sm">
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Algorithm</dt><dd className="text-slate-900">{rm.algorithm}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Dataset</dt><dd className="text-slate-900">{rm.dataset.source}: {rm.dataset.total} employees, {(rm.dataset.positive_rate * 100).toFixed(0)}% positive</dd></div>
                {rm.features && <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Features</dt><dd className="text-slate-900">{rm.features.map((f) => f.replace(/_/g, ' ')).join(', ')}</dd></div>}
                {rm.leakage_control && <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Leakage</dt><dd className="text-slate-900">{rm.leakage_control}</dd></div>}
                {rm.score && <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Score</dt><dd className="text-slate-900">{rm.score}</dd></div>}
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">Fallback</dt><dd className="text-slate-900">If the ML service is offline, the API uses hand-set weights over the same features (same signs). Employees with no simulations are shown as Unassessed; fewer than 3 is marked provisional.</dd></div>
              </dl>
              <div className="mt-4 grid grid-cols-5 gap-2">
                <Metric label="Accuracy" v={rm.test.accuracy} /><Metric label="Precision" v={rm.test.precision} /><Metric label="Recall" v={rm.test.recall} /><Metric label="F1" v={rm.test.f1} /><Metric label="ROC-AUC" v={rm.test.roc_auc} />
              </div>
              <div className="mt-5 grid gap-6 2xl:grid-cols-2">
                <ConfusionMatrix title="Test set" cm={rm.test.confusion_matrix} labels={['Safe', 'Will fail']} />
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-800">Coefficients (log-odds per unit; every feature is a 0–1 rate)</p>
                  <div className="h-56">
                    <ResponsiveContainer>
                      <BarChart data={coefs} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%">
                        <XAxis type="number" {...axisProps} />
                        <YAxis type="category" dataKey="feature" {...axisProps} width={118} interval={0} />
                        <ReferenceLine x={0} stroke="#cbd5e1" />
                        <Tooltip {...chartTooltip} formatter={(v) => v.toFixed(3)} />
                        <Bar dataKey="v" name="Coefficient" radius={3}>{coefs.map((c) => <Cell key={c.feature} fill={c.v > 0 ? SERIES.reported : SERIES.clicked} />)}</Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs text-slate-500">Orange raises risk, blue lowers it.</p>
                </div>
              </div>
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">Modest AUC is expected: predicting future human behaviour from a few past simulations is inherently noisy. The score is used to prioritise training, never to discipline staff.</p>
            </Card>
          </div>

          {em.comparison && (
            <Card className="mt-4" title="Email classifier: model comparison" subtitle="Same TF-IDF features and the same train/test split. Logistic Regression is deployed because each word's weight can be shown to the learner." pad={false}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead><tr><th className="th">Model</th>{['Accuracy', 'Precision', 'Recall', 'F1', 'ROC-AUC'].map((h) => <th key={h} className="th text-right">{h}<div className="font-normal normal-case text-slate-400">test / external</div></th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {em.comparison.map((m) => (
                      <tr key={m.name}>
                        <td className="td"><div className="flex items-center gap-2 font-semibold text-slate-900">{m.name}{m.deployed && <Badge tone="emerald">deployed</Badge>}</div><div className="text-xs text-slate-500">{m.algorithm}</div></td>
                        {['accuracy', 'precision', 'recall', 'f1', 'roc_auc'].map((k) => (
                          <td key={k} className="td text-right tabular-nums">{(m.test[k] * 100).toFixed(1)}<span className="text-slate-400"> / {m.external_test ? (m.external_test[k] * 100).toFixed(1) : '—'}</span></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-5 py-3 text-xs text-slate-500">Test = synthetic held-out split (n={em.test.n}). External = 50 hand-written emails never used in training (n={em.external_test?.n ?? 0}); with so few emails, differences of a few points are not meaningful.</p>
            </Card>
          )}

          <Card className="mt-4" title="ROC curves" subtitle="True-positive rate vs false-positive rate; dashed line = random guess">
            <div className="h-72">
              <ResponsiveContainer>
                <LineChart data={roc} margin={{ top: 8, right: 16, left: -8, bottom: 8 }}>
                  <CartesianGrid stroke="#f1f5f9" />
                  <XAxis type="number" dataKey="fpr" domain={[0, 1]} {...axisProps} label={{ value: 'False-positive rate', position: 'insideBottom', offset: -4, fontSize: 11, fill: '#64748b' }} />
                  <YAxis type="number" domain={[0, 1]} {...axisProps} />
                  <Tooltip {...chartTooltip} formatter={(v) => v.toFixed(3)} labelFormatter={(v) => `FPR ${v}`} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} verticalAlign="top" />
                  <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#cbd5e1" strokeDasharray="4 4" />
                  {Object.entries(ROC_COLORS).map(([k, c]) => <Line key={k} dataKey={k} stroke={c} strokeWidth={2} dot={false} connectNulls type="linear" />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}

      <Card className="mt-4" title="Risk model back-test: predicted vs observed" subtitle="Scores computed before the last two completed campaigns, compared with what each employee then did">
        {!d.backtest?.available ? <p className="text-sm text-slate-500">{d.backtest?.reason || 'Not available.'} No metrics are shown until there is enough labelled data.</p> : (
          <>
            <p className="mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{d.backtest.data} Cut-off {d.backtest.cutoff}; outcome campaigns: {d.backtest.outcome_campaigns.join(' and ')}.</p>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <div className="grid grid-cols-4 gap-2"><Metric label="Accuracy" v={d.backtest.accuracy} /><Metric label="Precision" v={d.backtest.precision} /><Metric label="Recall" v={d.backtest.recall} /><Metric label="ROC-AUC" v={d.backtest.roc_auc} /></div>
                <p className="mt-3 text-xs text-slate-500">{d.backtest.n} employees, {d.backtest.positives} clicked at least one of the two campaigns. Predicted positive = risk score ≥ 50.</p>
                <div className="mt-4"><ConfusionMatrix title="Back-test" cm={d.backtest.confusion} labels={['Did not click', 'Clicked']} /></div>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">Calibration by risk level</p>
                <table className="w-full text-sm">
                  <thead><tr><th className="th">Level</th><th className="th text-right">Employees</th><th className="th text-right">Avg predicted</th><th className="th text-right">Observed click</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{d.backtest.levels.map((l) => (
                    <tr key={l.level}><td className="td py-2">{l.level}</td><td className="td py-2 text-right">{l.employees}</td><td className="td py-2 text-right">{l.predicted == null ? '—' : `${l.predicted}%`}</td><td className="td py-2 text-right">{l.observed == null ? '—' : `${l.observed}%`}</td></tr>
                  ))}</tbody>
                </table>
                <p className="mt-3 text-xs text-slate-500">On the demo database the seed script generates clicks from its own random model, not from the trained one, so weak agreement here is expected and is reported as measured. Run the same back-test on real campaign data to validate the model.</p>
              </div>
            </div>
          </>
        )}
      </Card>

      {d.comparison && (
        <Card className="mt-4" title="Training impact (pre / post)" subtitle={`${d.comparison.before.name} → ${d.comparison.after.name}, matched cohort of ${d.comparison.cohort_size}`}
          action={<Link to="/admin/comparison" className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">Full comparison <ArrowRight size={14} /></Link>}>
          <div className="grid gap-3 sm:grid-cols-5">
            {d.comparison.metrics.map((m) => (
              <div key={m.key} className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">{m.label}</p>
                <p className="mt-1 text-sm"><span className="text-slate-400" style={{ color: BEFORE }}>{m.before}{m.unit}</span> → <span className="text-lg font-semibold" style={{ color: AFTER }}>{m.after}{m.unit}</span></p>
                <p className={cx('text-xs font-medium', m.improved ? 'text-emerald-700' : 'text-rose-700')}>{m.delta > 0 ? '+' : ''}{m.delta}{m.unit ? ' pts' : ''}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Software testing" subtitle={d.tests ? `Automated API integration tests · last run ${fmtDateTime(d.tests.ran_at)}` : 'Automated API integration tests'}
          action={d.tests && <Badge tone={d.tests.passed === d.tests.total ? 'emerald' : 'rose'}><TestTube2 size={12} /> {d.tests.passed}/{d.tests.total} passed</Badge>} pad={!d.tests}>
          {!d.tests ? <p className="text-sm text-slate-600">No results yet. Run <code className="rounded bg-slate-100 px-1">npm test</code> to generate them.</p> : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {d.tests.cases.map((c) => (
                <li key={c.name} className="flex items-center gap-3 px-6 py-2.5 text-sm">
                  {c.passed ? <CheckCircle2 size={16} className="shrink-0 text-emerald-600" /> : <XCircle size={16} className="shrink-0 text-rose-600" />}
                  <span className="flex-1 text-slate-700">{c.name}</span><span className="text-xs tabular-nums text-slate-400">{c.ms} ms</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Security controls" subtitle="Current configuration of this server" pad={false}>
          <ul className="divide-y divide-slate-100">
            {d.security.map((s) => (
              <li key={s.control} className="flex items-start gap-3 px-6 py-2.5 text-sm">
                {s.status === 'ok' ? <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : s.status === 'warn' ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" /> : <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />}
                <div><p className="font-medium text-slate-900">{s.control}</p><p className="text-xs text-slate-500">{s.detail}</p></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Limitations">
          <ul className="space-y-2.5 text-sm text-slate-700">{LIMITATIONS.map((l) => <li key={l} className="flex gap-2"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-500" />{l}</li>)}</ul>
        </Card>
        <Card title="Future scope">
          <ul className="space-y-2.5 text-sm text-slate-700">{FUTURE.map((l) => <li key={l} className="flex gap-2"><Rocket size={15} className="mt-0.5 shrink-0 text-brand-500" />{l}</li>)}</ul>
        </Card>
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-400"><Database size={12} /> Metrics are produced by <code>ml/train.py</code>; test results by <code>npm test</code>.</p>
    </>
  );
}
