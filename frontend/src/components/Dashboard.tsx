import { lazy, Suspense, useEffect, useState } from 'react';
import { DollarSign, ShoppingCart, Users, Receipt, ArrowUpRight, ArrowDownRight, Loader2, AlertTriangle } from 'lucide-react';
import { fetchDashboard, type DashboardSummary } from '../lib/dashboard';

const DashboardCharts = lazy(() => import('./DashboardCharts'));

// ── Validated data-viz palette (see dataviz skill: color-formula.md) ──
// Categorical, fixed order — never cycled/reassigned by filters.
const BLUE = '#2a78d6';     // slot 1 — Revenue
const AQUA = '#1baf7a';     // slot 2 — Orders
const YELLOW = '#eda100';   // slot 3 — distribution
const GREEN = '#008300';    // slot 4 — distribution
const VIOLET = '#4a3aa7';   // slot 5 — distribution
const INK = '#0b0b0b';
const GOOD = '#0ca30c';
const CRITICAL = '#d03b3b';

// Fixed categorical palette for the distribution donut, applied by slice order.
const DIST_COLORS = [BLUE, AQUA, YELLOW, GREEN, VIOLET, '#c2410c', '#0e7490', '#7c3aed'];

const pct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;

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

  const distribution = data.distribution.map((d, i) => ({ ...d, color: DIST_COLORS[i % DIST_COLORS.length] }));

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

      {/* The charting library arrives on its own, after the tiles above are on screen. */}
      <Suspense fallback={<div className="h-[380px] rounded-2xl border border-slate-200/70 bg-white flex items-center justify-center text-slate-300"><Loader2 size={20} className="animate-spin" /></div>}>
        <DashboardCharts data={data} cur={cur} distribution={distribution} />
      </Suspense>
    </div>
  );
}
