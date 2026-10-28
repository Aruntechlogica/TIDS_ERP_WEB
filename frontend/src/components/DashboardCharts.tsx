// The dashboard's three charts. Split out of Dashboard.tsx because the charting library is the
// single biggest dependency in the app: this way the KPI tiles paint at once and the charts arrive
// a moment later, instead of every user waiting for the library before seeing anything.
import type { DashboardSummary } from '../lib/dashboard';
import {
  AreaChart, Area, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

// ── Validated data-viz palette (see dataviz skill: color-formula.md) ──
// Categorical, fixed order — never cycled/reassigned by filters.
const BLUE = '#2a78d6';     // slot 1 — Revenue
const AQUA = '#1baf7a';     // slot 2 — Orders
const INK = '#0b0b0b';
const INK_SECONDARY = '#52514e';
const INK_MUTED = '#898781';
const GRID = '#e1e0d9';

function ChartTooltip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg"
      style={{ minWidth: 120 }}
    >
      <p className="text-xs font-medium mb-1" style={{ color: INK_MUTED }}>{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-xs" style={{ color: INK_SECONDARY }}>
            <span className="h-2 w-2 rounded-full" style={{ background: p.color ?? p.stroke }} />
            {p.name}
          </span>
          <span className="text-xs font-semibold" style={{ color: INK }}>
            {unit ? `${unit} ${p.value.toLocaleString()}` : p.value.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function DashboardCharts({ data, cur, distribution }: {
  data: DashboardSummary; cur: string; distribution: (DashboardSummary['distribution'][number] & { color: string })[];
}) {
  const revenueData = data.revenueSeries;
  const ordersData = data.ordersSeries;
  const lastOrders = ordersData[ordersData.length - 1] ?? { name: '', orders: 0 };

  return (
    <>
      {/* ── Charts row ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Revenue Overview — sequential single hue, one axis */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 h-[380px] flex flex-col">
          <div className="flex items-baseline justify-between mb-1">
            <h3 className="text-sm font-semibold" style={{ color: INK }}>Revenue Overview</h3>
            <span className="text-xs" style={{ color: INK_MUTED }}>Last 7 months</span>
          </div>
          <div className="flex-1 -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BLUE} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={BLUE} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="0" vertical={false} stroke={GRID} />
                <XAxis
                  dataKey="name"
                  stroke={GRID}
                  tick={{ fill: INK_MUTED, fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: GRID }}
                />
                <YAxis
                  stroke={GRID}
                  tick={{ fill: INK_MUTED, fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${cur} ${v / 1000}k`}
                  width={64}
                />
                <Tooltip content={<ChartTooltip unit={cur} />} cursor={{ stroke: GRID, strokeWidth: 1 }} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke={BLUE}
                  strokeWidth={2}
                  fill="url(#revFill)"
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Sales Distribution — categorical identity, legend + direct labels */}
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 h-[380px] flex flex-col">
          <h3 className="text-sm font-semibold mb-1" style={{ color: INK }}>Sales Distribution</h3>
          <span className="text-xs" style={{ color: INK_MUTED }}>By document type, this quarter</span>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="88%"
                  paddingAngle={3}
                  cornerRadius={4}
                  stroke="none"
                >
                  {distribution.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0];
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg">
                        <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: INK }}>
                          <span className="h-2 w-2 rounded-full" style={{ background: d.payload.color }} />
                          {d.name}: {d.value}%
                        </span>
                      </div>
                    );
                  }}
                />
                <Legend
                  layout="vertical"
                  verticalAlign="middle"
                  align="right"
                  iconType="circle"
                  iconSize={8}
                  formatter={(value, entry: any) => (
                    <span style={{ color: INK_SECONDARY, fontSize: 12 }}>
                      {value} <span style={{ color: INK, fontWeight: 600 }}>{entry.payload.value}%</span>
                    </span>
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Order Volume — single series, direct end-label satisfies contrast-relief */}
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 h-[300px] flex flex-col">
        <div className="flex items-baseline justify-between mb-1">
          <h3 className="text-sm font-semibold" style={{ color: INK }}>Order Volume</h3>
          <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: AQUA }}>
            <span className="h-2 w-2 rounded-full" style={{ background: AQUA }} />
            {lastOrders.orders} orders in {lastOrders.name}
          </span>
        </div>
        <div className="flex-1 -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={ordersData} margin={{ top: 16, right: 24, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="0" vertical={false} stroke={GRID} />
              <XAxis
                dataKey="name"
                stroke={GRID}
                tick={{ fill: INK_MUTED, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: GRID }}
              />
              <YAxis
                stroke={GRID}
                tick={{ fill: INK_MUTED, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                width={40}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: GRID, strokeWidth: 1 }} />
              <Line
                type="monotone"
                dataKey="orders"
                name="Orders"
                stroke={AQUA}
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 2, stroke: '#fff', fill: AQUA }}
                activeDot={{ r: 6, strokeWidth: 2, stroke: '#fff' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}
