// A line cell's breakdown, opened under its line in MetaGrid — the old invoice page's inline tax panel, generic:
// rows of a table for a stored line (an invoice line's OT_INVOICE_TAX components: code, rate × taxable, GL account,
// value) with their totals, or one row worked out from the line itself (an order line: rate = tax ÷ value).
import { Loader2 } from 'lucide-react';
import type { LineDetailConfig } from '../lib/masters/registry';

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 });

function Value({ kind, v }: { kind: string; v: unknown }) {
  if (v == null || v === '') return <span className="text-slate-300">—</span>;
  switch (kind) {
    case 'code':
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2a54c0]/10 text-[#2a54c0] font-bold text-[11px] tracking-wide">
          {String(v)}
        </span>
      );
    case 'money': return <span className="tabular-nums">{money(num(v))}</span>;
    case 'percent': return <span className="tabular-nums">{num(v).toLocaleString(undefined, { maximumFractionDigits: 3 })}%</span>;
    case 'number': return <span className="tabular-nums">{num(v).toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>;
    default: return <span>{String(v)}</span>;
  }
}

/**
 * `rows`: the loaded rows (null while loading) in `detail.cols` order; `derived`: the line's base and part, for a
 * breakdown worked out from the line.
 */
export default function LineDetail({ detail, rows, error, derived }: {
  detail: LineDetailConfig;
  rows: unknown[][] | null;
  error?: string;
  derived?: { base: number; part: number };
}) {
  const right = (kind: string) => ['money', 'number', 'percent'].includes(kind);
  return (
    <div className="px-4 py-3 bg-[#2a54c0]/[0.03]">
      <div className="max-w-4xl rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {derived ? (
          <>
            <div className="px-4 py-2.5 flex items-center gap-2.5 text-[12px]">
              <Value kind="code" v={detail.title || 'Tax'} />
              <span className="text-slate-600 tabular-nums whitespace-nowrap">
                {(derived.base > 0 ? (derived.part / derived.base) * 100 : 0).toFixed(2)}% <span className="text-slate-300">×</span> {money(derived.base)}
              </span>
              <span className="flex-1 border-b border-dotted border-slate-200 mx-2" />
              <span className="tabular-nums text-slate-800 font-medium">{money(derived.part)}</span>
            </div>
            <div className="flex items-center gap-2.5 px-4 py-2 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-400">
              <span className="flex-1">{detail.empty}</span>
              <span className="text-[10px] uppercase tracking-[0.15em] font-semibold">Total</span>
              <span className="text-[14px] font-bold tabular-nums text-slate-900">{money(derived.part)}</span>
            </div>
          </>
        ) : error ? (
          <div className="px-4 py-3 text-[12px] text-red-600">{error}</div>
        ) : rows == null ? (
          <div className="px-4 py-3 flex items-center gap-2 text-slate-400 text-[12px]"><Loader2 size={14} className="animate-spin" /> loading…</div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-3 text-slate-400 text-[12px] italic">{detail.empty || 'Nothing to show for this line yet.'}</div>
        ) : (
          <>
            {detail.title && <div className="px-4 pt-2.5 text-[11px] uppercase tracking-wide font-semibold text-slate-400">{detail.title}</div>}
            <table className="w-full text-[12px]">
              <thead className="text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  {detail.cols!.map((c, ci) => (
                    <th key={ci} className={`px-4 py-2 font-medium whitespace-nowrap ${right(c.kind) ? 'text-right' : 'text-left'}`}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {detail.cols!.map((c, ci) => (
                      <td key={ci} className={`px-4 py-1.5 whitespace-nowrap text-slate-700 ${right(c.kind) ? 'text-right' : 'text-left'}`}>
                        <Value kind={c.kind} v={r[ci]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {detail.cols!.some(c => c.total) && (
                <tfoot className="bg-slate-50 border-t border-slate-100">
                  <tr>
                    {detail.cols!.map((c, ci) => (
                      <td key={ci} className={`px-4 py-2 whitespace-nowrap ${right(c.kind) ? 'text-right' : 'text-left'}`}>
                        {c.total
                          ? <span className="text-[14px] font-bold tabular-nums text-slate-900">{money(rows.reduce((s, r) => s + num(r[ci]), 0))}</span>
                          : ci === 0 ? <span className="text-[10px] uppercase tracking-[0.15em] text-slate-400 font-semibold">Total</span> : null}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </>
        )}
      </div>
    </div>
  );
}
