import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { SERIES, axisProps, chartTooltip } from './ui';

// Point-in-time risk (admin) or awareness (employee) score after each simulation.
export default function RiskHistory({ points, metric = 'risk', height = 'h-56' }) {
  if (!points?.length) return <p className="text-sm text-slate-500">No simulations yet.</p>;
  const color = metric === 'risk' ? SERIES.reported : SERIES.clicked;
  const label = metric === 'risk' ? 'Risk score' : 'Awareness score';
  return (
    <div className={height}>
      <ResponsiveContainer>
        <AreaChart data={points} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
          <defs><linearGradient id={`g-${metric}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.25} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="date" {...axisProps} tickFormatter={(v) => new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} />
          <YAxis {...axisProps} domain={[0, 100]} />
          <Tooltip {...chartTooltip} labelFormatter={(v, p) => `${p?.[0]?.payload?.campaign || ''} · ${v}`} />
          <Area type="monotone" dataKey={metric} name={label} stroke={color} strokeWidth={2} fill={`url(#g-${metric})`} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
