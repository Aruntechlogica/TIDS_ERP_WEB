// Company-only side panel for the master form. Mounted generically by
// MasterPage via `MasterConfig.renderExtra` — the engine knows nothing about
// companies, so nothing here can affect any other master screen.
import { useMemo, useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, ArrowUpRight, CalendarDays } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, XAxis, Tooltip as RTooltip } from 'recharts';
import type { MasterExtraProps } from '../../lib/masters/registry';
import { fetchAccountingYear, fetchCompanyRevenue, type CompanyRevenueData } from '../../lib/companies';

const ACCENT = '#2a54c0';
const asStr = (v: unknown) => (v == null ? '' : String(v));

/**
 * Real revenue panel — pulls trailing 12-month invoice totals for the company
 * from GET /api/companies/{code}/revenue. Falls back to a deterministic sample
 * only while the request is in flight or when the endpoint fails (offline /
 * pre-migration DB) so the panel is never blank.
 */
export default function CompanyRevenue({ row, config }: MasterExtraProps) {
  const compCode = asStr(row[config.keyFields[0]]);
  const name = asStr(row[config.displayField]);
  const rawAccent = asStr(row['compBackgndColor']);
  const accent = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : ACCENT;

  // Current accounting year (FM_COMP_ACNT_YEAR). A company created moments ago has
  // no year row yet, so this stays hidden rather than showing a blank figure.
  const [acntYear, setAcntYear] = useState<string | null>(null);
  useEffect(() => {
    if (!compCode) { setAcntYear(null); return; }
    let live = true;
    fetchAccountingYear(compCode)
      .then(r => { if (live) setAcntYear(r.year); })
      // Surfaced rather than swallowed: a silent catch made a broken endpoint look
      // identical to a company that simply has no year configured.
      .catch(e => { if (live) { setAcntYear(null); console.warn('accounting year:', e); } });
    return () => { live = false; };
  }, [compCode]);

  // Real revenue rollup from OT_INVOICE_HEAD. `live` gates the sample fallback
  // (which stays as the loading skeleton) once the real numbers arrive.
  const [live, setLive] = useState<CompanyRevenueData | null>(null);
  const [liveErr, setLiveErr] = useState(false);
  useEffect(() => {
    if (!compCode) { setLive(null); setLiveErr(false); return; }
    let alive = true;
    setLive(null); setLiveErr(false);
    fetchCompanyRevenue(compCode)
      .then(r => { if (alive) setLive(r); })
      .catch(e => { if (alive) { setLiveErr(true); console.warn('company revenue:', e); } });
    return () => { alive = false; };
  }, [compCode]);

  const sample = useMemo(() => buildRevenue(compCode), [compCode]);
  const data = live ?? sample;
  const isSample = !live;
  const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : `${n}`;
  const up = data.yoyPct >= 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">Revenue</h3>
          <p className="text-xs text-slate-400 truncate">{name || compCode}</p>
        </div>
        {isSample ? (
          <span
            title={liveErr ? 'Live figures unavailable — showing sample data.' : 'Loading real figures…'}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              liveErr
                ? 'bg-amber-50 text-amber-600 border-amber-100'
                : 'bg-slate-50 text-slate-400 border-slate-200'
            }`}>
            {liveErr ? 'Sample' : 'Loading…'}
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">Live · 12 mo</span>
        )}
      </div>

      {acntYear && (
        <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl border border-slate-200/70 bg-white">
          <CalendarDays size={14} className="shrink-0 text-slate-400" />
          <span className="text-xs text-slate-500">Accounting year</span>
          <span className="ml-auto text-sm font-semibold text-slate-800">{acntYear}</span>
        </div>
      )}

      {/* Headline: this year + YoY */}
      <div className="flex items-end gap-2">
        <span className="text-2xl font-semibold text-slate-800 tracking-tight">AED {fmt(data.thisYear)}</span>
        <span className={`mb-1 inline-flex items-center gap-0.5 text-xs font-medium ${up ? 'text-emerald-600' : 'text-red-500'}`}>
          {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}{Math.abs(data.yoyPct)}%
        </span>
      </div>
      <p className="text-xs text-slate-400">This year · vs AED {fmt(data.lastYear)} last year</p>

      {/* Mini trend chart */}
      <div className="h-32 mt-3 -mx-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.months} margin={{ top: 6, right: 8, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accent} stopOpacity={0.35} />
                <stop offset="100%" stopColor={accent} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="m" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} interval={0} />
            <RTooltip
              cursor={{ stroke: accent, strokeOpacity: 0.3 }}
              contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: '0 4px 16px rgba(15,23,42,0.08)' }}
              formatter={(v: number) => [`AED ${fmt(v)}`, 'Revenue']}
              labelStyle={{ color: '#64748b' }}
            />
            <Area type="monotone" dataKey="v" stroke={accent} strokeWidth={2} fill="url(#revFill)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Footer stats */}
      <div className="grid grid-cols-2 gap-3 mt-4">
        <Stat label="Total revenue" value={`AED ${fmt(data.total)}`} />
        <Stat label="Orders (YTD)" value={data.orders.toLocaleString()} />
      </div>

      <button className="mt-4 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2a54c0] transition-colors py-1">
        View full report <ArrowUpRight size={13} />
      </button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200/70 bg-white px-4 py-3">
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className="text-sm font-semibold text-slate-800 mt-0.5">{value}</p>
    </div>
  );
}

// Deterministic sample revenue derived from the company code, so each company
// shows stable, distinct numbers until a real finance feed is connected.
function buildRevenue(code: string) {
  let h = 2166136261;
  for (const ch of code || 'X') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };

  const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'];
  const base = 40000 + Math.floor(rnd() * 90000);
  let cur = base;
  const months = labels.map(m => {
    cur = Math.max(8000, Math.floor(cur * (0.82 + rnd() * 0.5)));
    return { m, v: cur };
  });
  const thisYear = months.reduce((s, x) => s + x.v, 0);
  const yoyPct = Math.round((rnd() * 40 - 12) * 10) / 10;
  const lastYear = Math.max(10000, Math.round(thisYear / (1 + yoyPct / 100)));
  const total = thisYear + lastYear + Math.floor(rnd() * thisYear);
  const orders = 120 + Math.floor(rnd() * 900);
  return { months, thisYear, lastYear, yoyPct, total, orders };
}
