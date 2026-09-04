import { useEffect, useState } from 'react';
import {
  AreaChart, Area, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { DollarSign, ShoppingCart, Users, Receipt, ArrowUpRight, ArrowDownRight, Loader2, AlertTriangle } from 'lucide-react';
import { fetchDashboard, type DashboardSummary } from '../lib/dashboard';

// ── Validated data-viz palette (see dataviz skill: color-formula.md) ──
// Categorical, fixed order — never cycled/reassigned by filters.
const BLUE = '#2a78d6';     // slot 1 — Revenue
const AQUA = '#1baf7a';     // slot 2 — Orders
const YELLOW = '#eda100';   // slot 3 — distribution
const GREEN = '#008300';    // slot 4 — distribution
const VIOLET = '#4a3aa7';   // slot 5 — distribution
const INK = '#0b0b0b';
const INK_SECONDARY = '#52514e';
const INK_MUTED = '#898781';
const GRID = '#e1e0d9';
const GOOD = '#0ca30c';
const CRITICAL = '#d03b3b';

// Fixed categorical palette for the distribution donut, applied by slice order.
const DIST_COLORS = [BLUE, AQUA, YELLOW, GREEN, VIOLET, '#c2410c', '#0e7490', '#7c3aed'];

const pct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;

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

export default function Dashboard() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    // CompanySwitcher fires 'erp-company-changed' after re-issuing the token.
    // Re-fetch so every card, chart and KPI reflects the newly-selected company
    // without the user having to reload the page.
    const load = () => {
      setLoading(true);
      fetchDashboard()
        .then(d => { if (alive) { setData(d); setErr(''); } })
        .catch(e => { if (alive) setErr((e as Error).message); })
        .finally(() => { if (alive) setLoading(false); });
    };
    load();
    const onCompChange = () => load();
    window.addEventListener('erp-company-changed', onCompChange);
    return () => {
      alive = false;
      window.removeEventListener('erp-company-changed', onCompChange);
    };
  }, []);

  if (loading) {
    return (
      <div className="h-[60vh] flex items-center justify-center gap-2 text-slate-400">
        <Loader2 size={18} className="animate-spin" /> Loading dashboard…
      </div>
    );
  }
  if (err || !data) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-2 text-slate-500">
        <AlertTriangle size={22} className="text-amber-500" />
        <p className="text-sm">Couldn’t load the dashboard.</p>
        {err && <p className="text-xs text-slate-400 max-w-md text-center">{err}</p>}
      </div>
    );
  }

  const cur = data.currency || 'AED';
  const money = (n: number) => `${cur} ${Math.round(n).toLocaleString()}`;

  const k = data.kpis;
  const stats = [
    { title: 'Total Revenue', value: money(k.revenue.value), delta: pct(k.revenue.deltaPct), up: k.revenue.up, icon: DollarSign, color: BLUE },
    { title: 'Orders (this month)', value: k.orders.value.toLocaleString(), delta: pct(k.orders.deltaPct), up: k.orders.up, icon: ShoppingCart, color: AQUA },
    { title: 'New Customers', value: k.newCustomers.value.toLocaleString(), delta: pct(k.newCustomers.deltaPct), up: k.newCustomers.up, icon: Users, color: VIOLET },
    { title: 'Avg Order Value', value: money(k.avgOrderValue.value), delta: pct(k.avgOrderValue.deltaPct), up: k.avgOrderValue.up, icon: Receipt, color: YELLOW },
  ];

  const revenueData = data.revenueSeries;
  const ordersData = data.ordersSeries;
  const distribution = data.distribution.map((d, i) => ({ ...d, color: DIST_COLORS[i % DIST_COLORS.length] }));
  const lastOrders = ordersData[ordersData.length - 1] ?? { name: '', orders: 0 };

  return (
    <div className="space-y-5">
      {/* ── KPI Tiles ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const TrendIcon = stat.up ? ArrowUpRight : ArrowDownRight;
          const trendColor = stat.up ? GOOD : CRITICAL;
          return (
            <div
              key={stat.title}
              className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5"
            >
              <div className="flex items-start justify-between">
                <div
                  className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `${stat.color}18`, color: stat.color }}
                >
                  <Icon size={20} />
                </div>
                <span
                  className="flex items-center gap-0.5 text-xs font-semibold px-2 py-1 rounded-full"
                  style={{ color: trendColor, background: `${trendColor}14` }}
                >
                  <TrendIcon size={12} strokeWidth={2.75} />
                  {stat.delta}
                </span>
              </div>
              <p className="text-sm text-slate-500 font-medium mt-3.5">{stat.title}</p>
              <p className="text-2xl font-bold tracking-tight" style={{ color: INK }}>{stat.value}</p>
            </div>
          );
        })}
      </div>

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
    </div>
  );
}
