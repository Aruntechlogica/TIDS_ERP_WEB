import { useState, useEffect, useCallback, useMemo, useRef, Suspense, Fragment } from 'react';
import { useNavigate, useLocation, useParams, Link } from 'react-router-dom';
import {
  Plus, Search, Loader2, RefreshCw, X, Check, Trash2, AlertTriangle, Database, ChevronLeft, FlaskConical, Package, Download,
  CalendarRange, FileSpreadsheet, FileText,
} from 'lucide-react';
import { listMaster, masterApi, rowId, ApiError, type MasterRow } from '../lib/master';
import type { FormAction, LookupOption, MasterConfig, MasterFieldConfig } from '../lib/masters/registry';
import { getActiveCompCode } from '../lib/companies';
import SearchableSelect from './SearchableSelect';
import { evaluate, truthy } from '../lib/ui/logic';
import { isSuperAdmin } from '../lib/auth';
import MetaGrid from './MetaGrid';
import PullWindow from './PullWindow';
import PrettyDateInput from './PrettyDateInput';
import { cellValue, columnTotal } from '../lib/ui/grid';
import { applyChange, applyFill, depKey, isAbort, isComplete, latestRequest, needsServerSearch, type DepMap } from '../lib/ui/lookups';
import { withChildChanges } from '../lib/ui/children';
import { mergePulled } from '../lib/ui/pull';
import { mergePreview, patchLoaded, previewInput, sameInput } from '../lib/ui/preview';
import { clearDirty, registerDirty } from '../lib/dirtyTracker';
import { DATE_PRESETS, cellText, fetchAll, money as fmtMoney, optionOf, presetRange, prettyDate, toCsv, type DatePreset } from '../lib/ui/listView';
import type { MasterColumnConfig } from '../lib/masters/registry';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

/** Side-rail button colours, in rail order — the same accent / tint pairs the Customer panel uses. */
const RAIL_TINTS = [
  { accent: '#0ea5a4', tint: '#e6fbfa' },
  { accent: '#d97706', tint: '#fff5e5' },
  { accent: '#7c3aed', tint: '#f1ebff' },
  { accent: '#2a54c0', tint: '#eaf0ff' },
];

const asStr = (v: unknown) => (v == null ? '' : String(v));

/** Screen URLs: metadata screens pass their own (/ui/...); registered masters use /m/<key>. */
const routesFor = (cfg: MasterConfig) => cfg.routes ?? {
  list: `/m/${cfg.key}`,
  create: `/m/${cfg.key}/new`,
  edit: (id: string) => `/m/${cfg.key}/${encodeURIComponent(id)}/edit`,
};

/** Group fields by their `section`, preserving first-seen order. Unsectioned fields share one group. */
function groupFields(fields: MasterFieldConfig[]): { name?: string; fields: MasterFieldConfig[] }[] {
  const groups: { name?: string; fields: MasterFieldConfig[] }[] = [];
  const byName = new Map<string | undefined, { name?: string; fields: MasterFieldConfig[] }>();
  for (const f of fields) {
    let g = byName.get(f.section);
    if (!g) { g = { name: f.section, fields: [] }; byName.set(f.section, g); groups.push(g); }
    g.fields.push(f);
  }
  return groups;
}

/** Seed an empty form: '' for text, false for toggles, first option for selects.
 *  A field named `compCode` also seeds from the app-wide active company so
 *  company-scoped masters open pre-filled with the user's current selection. */
function emptyForm(cfg: MasterConfig): MasterRow {
  const activeComp = getActiveCompCode();
  const f: MasterRow = {};
  for (const field of cfg.fields) {
    if (field.defaultValue !== undefined) { f[field.name] = field.defaultValue; continue; }
    if (field.name === 'compCode' && activeComp) { f[field.name] = activeComp; continue; }
    f[field.name] = field.type === 'toggle' ? false
      : field.type === 'date' ? ''
      : field.type === 'number' ? 0
      : field.type === 'select' ? (field.options?.[0]?.value ?? '')
      : '';
  }
  // A document starts with the lines it must have (e.g. one empty item row).
  if (cfg.grids) f._lines = Object.fromEntries(cfg.grids.map(g => [g.source, g.minRows > 0 ? [g.newRow()] : []]));
  return f;
}

type Lines = Record<string, MasterRow[]>;

// ═══════════════════════ List page (/m/:key) ═══════════════════════
export default function MasterPage({ config }: { config: MasterConfig }) {
  const navigate = useNavigate();
  const location = useLocation();
  const api = config.api ?? masterApi;
  const routes = routesFor(config);
  const PAGE = 30;
  const [rows, setRows] = useState<MasterRow[]>([]);
  const [total, setTotal] = useState<number | null>(0);   // null = unknown (large master)
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<{ id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const loadSeq = useRef(0);   // ignore out-of-order responses (fast typing)
  // The date filter (Today … Custom Range, as on the old Sales pages), on the list's date column.
  const [range, setRange] = useState<{ preset: DatePreset; from: string; to: string } | null>(null);
  const [showDates, setShowDates] = useState(false);
  const [custom, setCustom] = useState<{ from: string; to: string }>({ from: '', to: '' });
  const date = config.dateFilter && range ? { field: config.dateFilter.field, from: range.from, to: range.to } : undefined;
  // A menu that offers a choice of document type (Sales Invoice [ALL]) shows nothing until one is picked.
  const needsType = !!config.docType && !config.docType.value;
  const [typeOpts, setTypeOpts] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    if (!config.docType) return;
    config.docType.load().then(setTypeOpts).catch(e => flash('err', (e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.key, config.docType?.value]);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3000); };

  // First page for a search term — replaces the list. Loads 30; more come on scroll.
  const loadFirst = useCallback(async (term: string) => {
    const seq = ++loadSeq.current;
    if (needsType) { setRows([]); setTotal(0); setHasMore(false); setLoading(false); return; }
    setLoading(true);
    try {
      const p = await api.page(config.key, { search: term, offset: 0, limit: PAGE, date });
      if (seq !== loadSeq.current) return;   // a newer request superseded this one
      setRows(p.rows); setTotal(p.total); setHasMore(p.hasMore);
    } catch (e) { if (seq === loadSeq.current) { flash('err', (e as Error).message); setRows([]); setTotal(0); setHasMore(false); } }
    finally { if (seq === loadSeq.current) setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.key, api, needsType, date?.field, date?.from, date?.to]);

  // Next page — appended. Fired by the scroll handler when near the bottom.
  const loadMore = useCallback(async () => {
    if (loadingMore || loading || !hasMore) return;
    setLoadingMore(true);
    try {
      const p = await api.page(config.key, { search, offset: rows.length, limit: PAGE, date });
      setRows(prev => [...prev, ...p.rows]); setTotal(p.total); setHasMore(p.hasMore);
    } catch (e) { flash('err', (e as Error).message); }
    finally { setLoadingMore(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.key, api, search, rows.length, hasMore, loading, loadingMore, date?.field, date?.from, date?.to]);

  // Excel / PDF of exactly what the list's search and date filter match (every page, up to 5,000 rows).
  const exportRows = async () => {
    const out = await fetchAll((offset, limit) => api.page(config.key, { search, offset, limit, date }).then(p => ({ rows: p.rows, hasMore: p.hasMore })));
    if (out.capped) flash('err', 'Only the first 5,000 rows are exported — narrow the search or the dates.');
    return out.rows;
  };
  const fileName = () => `${config.title}${config.docType?.value ? `_${config.docType.value}` : ''}${range ? `_${range.from}_${range.to}` : ''}`.replace(/[^\w.-]+/g, '_');
  const exportCsv = async () => {
    setExporting('csv');
    try {
      const all = await exportRows();
      if (!all.length) { flash('err', 'Nothing to export.'); return; }
      const url = URL.createObjectURL(new Blob([toCsv(config.columns, all)], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url; a.download = `${fileName()}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { flash('err', (e as Error).message); }
    finally { setExporting(null); }
  };
  const exportPdf = async () => {
    const w = window.open('', '_blank', 'width=1000,height=700');
    if (!w) { flash('err', 'Pop-up blocked — allow pop-ups to export PDF.'); return; }
    setExporting('pdf');
    try {
      const all = await exportRows();
      const esc = (v: string) => v.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
      const right = (c: MasterColumnConfig) => (c.kind === 'money' ? ' style="text-align:right"' : '');
      const head = config.columns.map(c => `<th${right(c)}>${esc(c.label)}</th>`).join('');
      const body = all.map(r => `<tr>${config.columns.map(c => `<td${right(c)}>${esc(cellText(c, r))}</td>`).join('')}</tr>`).join('');
      const sub = [config.docType?.value, range ? `${prettyDate(range.from)} – ${prettyDate(range.to)}` : '', search ? `“${search}”` : ''].filter(Boolean).join(' · ');
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(fileName())}</title><style>
        body{font-family:system-ui,sans-serif;font-size:12px;margin:24px;color:#0f172a} h2{margin:0 0 4px} p{margin:0 0 12px;color:#64748b}
        table{border-collapse:collapse;width:100%} th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left} th{background:#f1f5f9}
        </style></head><body><h2>${esc(config.title)}</h2><p>${esc(sub)} — ${all.length} row(s)</p>
        <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
      w.document.close(); w.focus(); w.print();
    } catch (e) { w.close(); flash('err', (e as Error).message); }
    finally { setExporting(null); }
  };

  useEffect(() => { setSearch(''); setConfirmDel(null); }, [config.key]);

  // Company-scoped masters (any field named 'compCode') are filtered to the
  // app's active company — the same value the New form pre-fills. Keeps the
  // list consistent with what a fresh record would be scoped to.
  const scopedByCompany = useMemo(
    () => config.fields.some(f => f.name === 'compCode'),
    [config.fields],
  );
  const [activeComp, setActiveComp] = useState<string | null>(() => getActiveCompCode());
  useEffect(() => {
    // CompanySwitcher broadcasts on every switch; storage event covers other tabs.
    const sync = () => setActiveComp(getActiveCompCode());
    window.addEventListener('erp-company-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('erp-company-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const visibleRows = useMemo(() => {
    if (!scopedByCompany || !activeComp) return rows;
    return rows.filter(r => String(r.compCode ?? '') === activeComp);
  }, [rows, scopedByCompany, activeComp]);

  // Load on mount / master change (immediate), and on typing (debounced).
  useEffect(() => {
    const t = setTimeout(() => loadFirst(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, loadFirst]);

  // A save on the form page hands back a message via router state — surface it here.
  useEffect(() => {
    const msg = (location.state as { flash?: string } | null)?.flash;
    if (msg) { flash('ok', msg); navigate(location.pathname, { replace: true, state: {} }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) loadMore();
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      await api.remove(config.key, confirmDel.id);
      setConfirmDel(null);
      flash('ok', `${confirmDel.label} deleted.`);
      loadFirst(search);
    } catch (e) { flash('err', (e as Error).message); }
    finally { setDeleting(false); }
  };

  return (
    <div className="flex flex-col h-full gap-4">

      {/* Table card — the toolbar lives in its header, so no wasted band above.
          It always fills the page height, so short and long lists frame the same. */}
      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-700 shrink-0">{config.title} <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-500">{scopedByCompany && activeComp ? `${visibleRows.length}${hasMore ? '+' : ''}` : (total ?? `${rows.length}${hasMore ? '+' : ''}`)}</span></h3>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {config.docType && (
              <div className="w-60">
                <SearchableSelect value={config.docType.value ?? ''} options={typeOpts} placeholder="Select document type…"
                  onChange={v => { if (v) navigate(config.docType!.route(v)); }} />
              </div>
            )}
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${config.title.toLowerCase()}…`}
                className="w-56 pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all"
              />
            </div>
            {config.dateFilter && (
              <div className="relative">
                <button onClick={() => setShowDates(v => !v)} title={`Date filter (${config.dateFilter.label})`}
                  className={`h-9 w-9 flex items-center justify-center rounded-full border bg-white hover:shadow-sm ${range ? 'border-[#6a96f7] text-[#2a54c0]' : 'border-slate-200 text-slate-500'}`}>
                  <CalendarRange size={15} />
                </button>
                {showDates && (
                  <div className="absolute right-0 top-11 z-30 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">{config.dateFilter.label}</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {DATE_PRESETS.filter(x => x.key !== 'custom').map(x => (
                        <button key={x.key} onClick={() => { setRange({ preset: x.key, ...presetRange(x.key) }); setShowDates(false); }}
                          className={`px-2 py-1.5 rounded-lg text-xs border ${range?.preset === x.key ? 'border-[#6a96f7] bg-[#6a96f7]/10 text-[#2a54c0] font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                          {x.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mt-3 mb-1.5">Custom Range</p>
                    <div className="flex items-center gap-1.5">
                      <input type="date" value={custom.from} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded-lg border border-slate-200" />
                      <input type="date" value={custom.to} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded-lg border border-slate-200" />
                    </div>
                    <div className="flex justify-between mt-3">
                      <button onClick={() => { setRange(null); setShowDates(false); }} className="text-xs text-slate-500 hover:underline">Clear</button>
                      <button disabled={!custom.from} onClick={() => { setRange({ preset: 'custom', ...presetRange('custom', new Date(), custom) }); setShowDates(false); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50" style={{ background: GRADIENT }}>Apply</button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <button onClick={exportCsv} disabled={needsType || !!exporting} title="Export to Excel (CSV)"
              className="h-9 w-9 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40">
              {exporting === 'csv' ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />}
            </button>
            <button onClick={exportPdf} disabled={needsType || !!exporting} title="Export PDF"
              className="h-9 w-9 flex items-center justify-center rounded-full border border-slate-200 bg-white text-rose-600 hover:border-rose-400 hover:shadow-sm disabled:opacity-40">
              {exporting === 'pdf' ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
            </button>
            <button onClick={() => loadFirst(search)} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600 transition-colors">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <span className="w-px h-6 bg-slate-200" />
            <button
              onClick={() => navigate(routes.create)}
              disabled={needsType}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm hover:shadow-md hover:-translate-y-px transition-all"
              style={{ background: GRADIENT }}
            >
              <Plus size={16} /> New {config.title}
            </button>
          </div>
        </div>
        {range && (
          <div className="flex items-center gap-2 px-5 py-2 border-b border-slate-100 text-xs text-slate-500">
            <CalendarRange size={13} className="text-[#2a54c0]" />
            {config.dateFilter?.label}: <b className="text-slate-700">{prettyDate(range.from)}</b> – <b className="text-slate-700">{prettyDate(range.to)}</b>
            <button onClick={() => setRange(null)} className="ml-1 text-[#e11d74] hover:underline">clear</button>
          </div>
        )}

        <div className="flex-1 overflow-auto" onScroll={onScroll}>
          {needsType ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
              <Database size={28} className="text-slate-300" />
              <p className="text-sm text-slate-500">Select a document type to see its {config.title.toLowerCase()} records.</p>
            </div>
          ) : loading ? (
            <div className="h-full flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : visibleRows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
              <Database size={28} className="text-slate-300" />
              <p className="text-sm text-slate-400">{search ? 'No matches.' : `No ${config.title.toLowerCase()} records yet.`}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50/90 backdrop-blur-sm text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  {config.columns.map(c => (
                    <th key={c.field} className={`${c.kind === 'money' ? 'text-right' : 'text-left'} font-medium px-4 py-2.5 ${c.secondary ? 'hidden md:table-cell' : ''}`}>{c.label}</th>
                  ))}
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(r => {
                  const id = rowId(r, config.keyFields);
                  const openEdit = () => navigate(routes.edit(id));
                  return (
                    <tr
                      key={id}
                      onClick={openEdit}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      {config.columns.map(c => (
                        <td key={c.field} className={`px-4 py-3 ${c.kind === 'money' ? 'text-right tabular-nums' : ''} ${c.secondary ? 'hidden md:table-cell' : ''}`}>
                          <Cell row={r} col={c} isKey={c.field === config.keyFields[0]} />
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {/* Row click opens the edit page (like the invoice list);
                            the delete affordance still needs its own button — where the screen allows deleting. */}
                        {(config.canDelete?.(r) ?? true) && (
                          <button
                            onClick={e => { e.stopPropagation(); setConfirmDel({ id, label: `${config.title} “${asStr(r[config.displayField]) || id}”` }); }}
                            title="Delete this record"
                            className="inline-flex items-center p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {loadingMore && (
            <div className="flex items-center justify-center py-3 text-slate-400"><Loader2 size={16} className="animate-spin" /></div>
          )}
          {!loading && !loadingMore && visibleRows.length > 0 && !hasMore && (
            <div className="py-3 text-center text-xs text-slate-300">All {scopedByCompany && activeComp ? visibleRows.length : (total ?? rows.length)} shown</div>
          )}
        </div>
      </div>

      {/* Delete confirm — a small confirmation stays a dialog */}
      {confirmDel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={() => !deleting && setConfirmDel(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-5 flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0"><Trash2 size={18} /></div>
              <div>
                <h2 className="text-base font-semibold text-slate-800">Delete record?</h2>
                <p className="text-sm text-slate-500 mt-0.5">{confirmDel.label} will be permanently removed. This cannot be undone.</p>
              </div>
            </div>
            <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-100 bg-slate-50/60">
              <button onClick={() => setConfirmDel(null)} disabled={deleting} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
              <button onClick={doDelete} disabled={deleting} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-60">
                {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ═══════════════ Create / Edit page (/m/:key/new · /m/:key/:id/edit) ═══════════════
export function MasterForm({ config, mode }: { config: MasterConfig; mode: 'new' | 'edit' }) {
  const navigate = useNavigate();
  const { id: routeId = '' } = useParams();
  const isEdit = mode === 'edit';
  const api = config.api ?? masterApi;
  const routes = routesFor(config);
  const backTo = routes.list;

  const [form, setForm] = useState<MasterRow>(emptyForm(config));
  /** The form as loaded (or blank): what Cancel on a tabbed document form goes back to. */
  const original = useRef<MasterRow>(form);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  // Sectioned fields become tabs; unsectioned ones stay pinned above them, since
  // the key and name identify the record whichever tab you are on.
  // A tabbed document form (metadata TAB sections) places its fields by tab; the summary card's
  // fields sit top right. Neither belongs to the generic section groups below.
  const docTabs = config.tabs;
  const pinned = useMemo(() => new Set(config.summary?.fields ?? []), [config.summary]);
  const [docTab, setDocTab] = useState<string | undefined>(undefined);
  const activeDocTab = docTab && docTabs?.includes(docTab) ? docTab : docTabs?.[0];
  const [itemsOpen, setItemsOpen] = useState<string | null>(null);
  // Which side-rail list (a CHILD grid) is open in its popup.
  const [railOpen, setRailOpen] = useState<string | null>(null);
  const groups = useMemo(() => groupFields(config.fields.filter(f => !f.hidden && !f.tab && !pinned.has(f.name))), [config.fields, pinned]);
  const baseGroups = useMemo(() => groups.filter(g => !g.name), [groups]);
  const tabGroups = useMemo(() => groups.filter(g => !!g.name), [groups]);
  const [tab, setTab] = useState<string | undefined>(undefined);
  const activeTab = tab && tabGroups.some(g => g.name === tab) ? tab : tabGroups[0]?.name;

  // Tabs earn their keep only on a form long enough to scroll. Roughly five rows of
  // the three-column grid fit without scrolling, so anything under this stays stacked
  // — today that is every master except Customer (49 fields) and Term (35).
  const useTabs = tabGroups.length > 1 && config.fields.filter(f => !f.hidden).length > 16;

  useEffect(() => {
    if (isEdit && routeId) {
      api.get(config.key, routeId)
        .then(d => { const loaded = { ...emptyForm(config), ...d }; original.current = loaded; setForm(loaded); })
        .catch(e => setErr((e as Error).message))
        .finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.key, routeId, isEdit]);

  // What each field's list depends on — metadata lookups (deps) and registry lists (filterBy) alike.
  const depMap = useMemo<DepMap>(() => Object.fromEntries(config.fields.flatMap(f => {
    const fb = f.optionsFrom?.filterBy;
    const parents = [...(f.lookup?.deps ?? []), ...(fb ? (Array.isArray(fb) ? fb : [fb]).map(c => c.field) : [])];
    return parents.length ? [[f.name, parents]] : [];
  })), [config.fields]);

  /** `picked` is the lookup option chosen, when known; otherwise it is found among the loaded options. */
  const set = (name: string, v: unknown, picked?: LookupOption) => {
    const fill = (picked ?? lookupOptsRef.current[name]?.find(o => o.value === v))?.fill;
    // A reference pick (a return's invoice) reloads its grid with the reference's lines — unless the pull
    // has a window (a Sales Invoice's Item Pull): then the user ticks the lines there.
    const pull = config.fields.find(f => f.name === name)?.pull;
    if (pull && !pull.window && asStr(v)) {
      pull.load(asStr(v))
        .then(rows => {
          const g = config.grids?.find(x => x.source === pull.into);
          setLines(pull.into, rows.map(r => ({ ...(g?.newRow() ?? {}), ...r })));
        })
        .catch(e => setErr((e as Error).message));
    }
    setForm(prev => {
      // Everything below this field is cleared, transitively (Country → City → Area): a City valid
      // for the old Country is not necessarily valid for the new one.
      const next = applyChange(prev, name, v, depMap);
      // Mirror the source into fields that track it, but only while the user
      // hasn't typed their own value (still blank or still equal to the old source).
      for (const dep of config.fields) {
        if (dep.mirrorFrom !== name) continue;
        const cur = prev[dep.name];
        if (cur === undefined || cur === '' || cur === prev[name]) next[dep.name] = v;
      }
      // What picking the option copies (a customer's address, a currency's rate) — after the
      // clearing above, so a filled field that also depends on this one keeps its new value.
      return fill ? applyFill(next, depMap, fill) : next;
    });
    setFieldErr(prev => (prev[name] ? { ...prev, [name]: '' } : prev));
  };

  /**
   * Show the first invalid field: switch to its tab, scroll it into view, focus it.
   * Without the tab switch an error on a hidden tab would be invisible and the save
   * would look like it failed for no reason.
   */
  const revealField = (name: string) => {
    const target = config.fields.find(f => f.name === name);
    if (target?.tab) setDocTab(target.tab);
    else if (target?.section) setTab(target.section);
    // Two frames: the first lets React paint the newly selected tab, the second
    // runs once the field actually exists in the DOM.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${name}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.querySelector<HTMLElement>('input, textarea, select, button')?.focus();
    }));
  };

  /**
   * A save rejected by the database. When the server names a field, show the
   * message under that input (using this master's label) instead of a banner —
   * a banner saying "COMP_NAME is required" is not actionable.
   */
  const showSaveError = (e: unknown) => {
    const err = e as ApiError;
    const field = err?.field;
    const line = field?.match(/^(\w+)\.(\d+)\.(\w+)$/);
    if (line) {
      setGridErr(prev => ({ ...prev, [line[1]]: { [`${line[2]}.${line[3]}`]: err.message } }));
      setErr(err.message);
      return;
    }
    if (field && config.fields.some(f => f.name === field)) {
      const label = config.fields.find(f => f.name === field)!.label;
      const msg = err.message.replace(new RegExp(`^${field}\b`), label);
      setFieldErr(prev => ({ ...prev, [field]: msg }));
      setErr('');
      revealField(field);
    } else {
      setErr((e as Error).message);
    }
  };

  // Metadata rules and formulas, judged on the live form. "$ctx.x" reads the screen's context
  // (active company, user); "$sum:src.field" totals a line grid. The server applies the same ones.
  const lines = (form._lines ?? {}) as Lines;
  const vars = (n: string): unknown => {
    if (n.startsWith('$ctx.')) return config.ruleContext?.[n.slice(5)];
    if (n.startsWith('$sum:')) {
      const [src, fld] = n.slice(5).split('.');
      const g = config.grids?.find(x => x.source === src);
      return g ? columnTotal(g, fld, lines[src] ?? [], form) : 0;
    }
    return form[n];
  };
  const rule = (r: unknown) => { try { return truthy(evaluate(r, vars)); } catch { return false; } };
  const calcValue = (f: MasterFieldConfig) => { try { return evaluate(f.calc, vars); } catch { return null; } };
  // A stored record its lock rule matches (e.g. a confirmed document) is read-only.
  const locked = isEdit && !loading && !!config.lock && rule(config.lock.rule);

  // Server values (FLD_SERVER) — the credit limit, the base-currency factor, a new document's open-period date: asked
  // (debounced) when the fields they read change. They aren't the user's edits, so the loaded form takes them too.
  const serverFields = useMemo(() => config.fields.filter(f => f.server && !(f.server.when === 'new' && isEdit)), [config.fields, isEdit]);
  const serverKey = serverFields.map(f => f.server!.deps.map(d => asStr(form[d])).join('|')).join('§');
  const serverAsked = useRef<Record<string, string>>({});
  useEffect(() => {
    if (loading || serverFields.length === 0) return;
    const t = setTimeout(() => {
      for (const f of serverFields) {
        const sv = f.server!;
        const key = sv.deps.map(d => asStr(form[d])).join('|');
        if (serverAsked.current[f.name] === key) continue;
        serverAsked.current[f.name] = key;
        if (sv.deps.length > 0 && sv.deps.every(d => asStr(form[d]) === '')) continue;   // nothing to work from yet
        sv.load(form).then(v => {
          if (serverAsked.current[f.name] !== key) return;   // the form moved on meanwhile
          if (sv.when === 'new' && (v == null || v === '')) return;
          original.current = { ...original.current, [f.name]: v };
          setForm(prev => ({ ...prev, [f.name]: v }));
        }).catch(() => { /* the value stays as it is */ });
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey, loading, serverFields]);

  // Live line values (a line's value and tax): the screen's hook works them out on the server when the typed cells or
  // the header change — the old invoice / order / return pages asked TIDS_TAX_CALCULATE line by line. A stored document
  // as it opens fills only what its lines lack (an order's tax, which no line stores; an invoice line saved with none),
  // as the old pages did; a blank form waits for input. An answer is merged only into rows that still hold what was
  // sent, and an untouched loaded row takes it too, so it doesn't count as an unsaved change. A grid the server says
  // "off" for is not asked again.
  const previewGrids = useMemo(() => (config.grids ?? []).filter(g => g.preview && !g.child), [config.grids]);
  const headerTyped = useMemo(() => config.fields.filter(f => f.calc === undefined && !f.server && f.disabled !== true).map(f => f.name), [config.fields]);
  const previewKey = previewGrids.length === 0 || loading ? ''
    : JSON.stringify([headerTyped.map(n => form[n] ?? null), previewGrids.map(g => previewInput(g, lines[g.source] ?? []))]);
  const previewAsked = useRef<string | null>(null);
  const previewOff = useRef(new Set<string>());
  useEffect(() => {
    if (!previewKey || locked) return;
    const opening = previewAsked.current === null;
    if (opening && !isEdit) { previewAsked.current = previewKey; return; }
    if (previewAsked.current === previewKey) return;
    const t = setTimeout(() => {
      previewAsked.current = previewKey;
      for (const g of previewGrids) {
        const sent = lines[g.source] ?? [];
        if (previewOff.current.has(g.source) || sent.length === 0) continue;
        g.preview!({ ...form, _lines: { [g.source]: sent } }, isEdit ? routeId : null).then(r => {
          if (r.off) { previewOff.current.add(g.source); return; }
          setForm(prev => {
            const rows = ((prev._lines ?? {}) as Lines)[g.source] ?? [];
            if (!sameInput(g, rows, sent)) return prev;   // edited meanwhile: the next answer applies
            const merged = mergePreview(rows, r.lines, opening);
            if (merged === rows) return prev;
            const was = ((original.current._lines ?? {}) as Lines)[g.source];
            if (was) original.current = { ...original.current, _lines: { ...(original.current._lines as Lines), [g.source]: patchLoaded(g, was, rows, r.lines, opening) } };
            return { ...prev, _lines: { ...((prev._lines ?? {}) as Lines), [g.source]: merged } };
          });
        }).catch(() => { /* the line keeps what it shows; the save works it out again */ });
      }
    }, opening ? 0 : 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, locked]);

  // Unsaved changes, as on the old document pages: the company switcher and sign-out ask before dropping them
  // (lib/dirtyTracker), and so does closing or reloading the browser tab.
  const dirty = !loading && !saving && !locked && JSON.stringify(form) !== JSON.stringify(original.current);
  const dirtyLabel = `${config.title}${isEdit ? ` ${asStr(form[config.displayField]) || routeId}` : ' (new — not saved)'}`;
  useEffect(() => {
    const id = `ui-form-${config.key}-${routeId || 'new'}`;
    if (!dirty) { clearDirty(id); return; }
    registerDirty(id, dirtyLabel);
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => { clearDirty(id); window.removeEventListener('beforeunload', warn); };
  }, [dirty, dirtyLabel, config.key, routeId]);
  const isVisible = (f: MasterFieldConfig) => !f.hidden && (f.rules?.visible === undefined || rule(f.rules.visible));
  const isRequired = (f: MasterFieldConfig) => !!f.required || (f.rules?.required !== undefined && rule(f.rules.required));
  const isDisabled = (f: MasterFieldConfig) =>
    locked || f.disabled === true || (isEdit && (config.keyFields.includes(f.name) || !!f.readonlyOnEdit))
    || (f.rules?.readOnly !== undefined && rule(f.rules.readOnly));

  // Line problems, per grid: "rowIndex.field" → message.
  const [gridErr, setGridErr] = useState<Record<string, Record<string, string>>>({});
  const setLines = (src: string, rows: MasterRow[]) => {
    setForm(prev => ({ ...prev, _lines: { ...((prev._lines ?? {}) as Lines), [src]: rows } }));
    setGridErr(prev => (prev[src] ? { ...prev, [src]: {} } : prev));
  };

  // Window pulls (FLD_PULL "window": a Sales Invoice's Item Pull from its Sales Order): which one is open,
  // and the buttons that open them — usable once the reference is picked, hidden on a locked record.
  const [pulling, setPulling] = useState<string | null>(null);
  const windowPulls = config.fields.filter(f => f.pull?.window);
  const pullButtons = (into?: string) => (locked ? [] : windowPulls.filter(f => !into || f.pull!.into === into)).map(f => {
    const ready = !!asStr(form[f.name]);
    return (
      <button key={`pull-${f.name}`} type="button" onClick={() => setPulling(f.name)} disabled={!ready || loading}
        title={ready ? f.pull!.window!.title : `Pick ${f.label} first`}
        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-[#2a54c0] bg-white border border-[#6a96f7]/50 hover:bg-[#6a96f7]/[0.06] shadow-sm disabled:opacity-50 whitespace-nowrap">
        <Download size={15} /> {f.pull!.window!.button}
      </button>
    );
  });

  /** Checks lines before a save; returns the first problem (also marked on its cell). */
  const checkLines = (): string | null => {
    const errs: Record<string, Record<string, string>> = {};
    let first: string | null = null;
    for (const g of config.grids ?? []) {
      const rows = lines[g.source] ?? [];
      if (rows.length < g.minRows) { first ??= g.minRows === 1 ? 'At least one line is required.' : `At least ${g.minRows} lines are required.`; continue; }
      rows.forEach((row, i) => {
        for (const c of g.columns) {
          const v = c.calc !== undefined ? cellValue(c, row, form) : row[c.name];
          const msg = c.required && asStr(v).trim() === '' ? `${c.label} is required.`
            : c.min !== undefined && v !== null && v !== '' && Number(v) < c.min ? `${c.label} must be at least ${c.min}.`
            : c.max !== undefined && v !== null && v !== '' && Number(v) > c.max ? `${c.label} must be at most ${c.max}.`
            : null;
          // A side-rail list isn't on screen, so its message names it.
          if (msg) { (errs[g.source] ??= {})[`${i}.${c.name}`] = msg; first ??= `${g.child ? `${g.title}, line` : 'Line'} ${i + 1}: ${msg}`; }
        }
      });
    }
    setGridErr(errs);
    return first;
  };

  /** Client-side checks before any save (or dry run). False = something is shown to fix. */
  const validate = (): boolean => {
    const fe: Record<string, string> = {};
    for (const field of config.fields) {
      if (!isVisible(field)) continue;   // a field the user can't see is one they can't fix
      const val = asStr(form[field.name]).trim();
      if (isRequired(field) && !val) fe[field.name] = `${field.label} is required.`;
      else if (field.maxLength && val.length > field.maxLength) fe[field.name] = `Maximum ${field.maxLength} characters.`;
    }
    setFieldErr(fe);
    const bad = Object.keys(fe);
    if (bad.length > 0) {
      // No banner — each message is rendered under its own field.
      setErr('');
      // The form scrolls inside a fixed-height card, so an invalid field can sit
      // off-screen. Bring the first one into view and focus it.
      revealField(bad[0]);
      return false;
    }
    const lineProblem = checkLines();
    if (lineProblem) { setErr(lineProblem); return false; }
    return true;
  };

  /** SuperAdmin: run the whole save on the server — triggers included — and roll it back. */
  const [trying, setTrying] = useState(false);
  const dryRun = async () => {
    if (!api.dryRun || !validate()) return;
    setTrying(true); setErr('');
    try {
      const r = await api.dryRun(config.key, isEdit ? routeId : null, withChildChanges(form, original.current, config.grids));
      const shown = asStr(r[config.displayField]);
      setOk(`Dry run passed — the database accepted it${shown ? ` (${config.displayField} would be ${shown})` : ''}. Nothing was saved.`);
      setTimeout(() => setOk(''), 6000);
    } catch (e) { showSaveError(e); }
    finally { setTrying(false); }
  };

  /** A record action (Confirm, Print …): asks first when it should, then reloads with what the server returns. */
  const [acting, setActing] = useState('');
  // A button's text: its label rule over the record when it has one (Print → Printed), else its label.
  const actionLabel = (a: FormAction) => {
    if (a.labelRule === undefined) return a.label;
    try { const v = evaluate(a.labelRule, vars); return v == null || v === '' ? a.label : String(v); } catch { return a.label; }
  };

  const runAction = async (a: FormAction) => {
    if (a.confirm && !window.confirm(a.confirm)) return;
    setActing(a.id); setErr('');
    try {
      if (a.report) {
        // As the old pages did: save what was changed first, open the document, then reload (its print status moved).
        if (dirty && isEdit && !locked) {
          if (!validate()) return;
          await api.update(config.key, routeId, withChildChanges(form, original.current, config.grids));
        }
        await a.run(form);
        if (isEdit) {
          const fresh = { ...emptyForm(config), ...(await api.get(config.key, routeId)) };
          original.current = fresh;
          previewAsked.current = null;   // reloaded: its lines fill only what they lack
          setForm(fresh);
        }
        return;
      }
      const row = await a.run(form);
      if (row) {
        setForm({ ...emptyForm(config), ...row });
        setOk(`${a.label} done.`);
        setTimeout(() => setOk(''), 4000);
      }
    } catch (e) { showSaveError(e); }
    finally { setActing(''); }
  };

  const submit = async () => {
    if (!validate()) return;
    setSaving(true); setErr('');
    try {
      if (isEdit) {
        // Child grids (side rail) send only what changed: edited rows are marked, removed ones listed.
        await api.update(config.key, routeId, withChildChanges(form, original.current, config.grids));
        // Stay on the edit form after saving; refresh from the server so any
        // DB-side changes (computed columns, trims) are reflected, and show an
        // in-place success toast instead of bouncing back to the list.
        try {
          const fresh = { ...emptyForm(config), ...(await api.get(config.key, routeId)) };
          original.current = fresh;
          previewAsked.current = null;   // reloaded: its lines fill only what they lack
          setForm(fresh);
        } catch { /* keep current form */ }
        setSaving(false);
        const msg = `${config.title} updated.`;
        setOk(msg);
        setTimeout(() => setOk(''), 4000);
      } else {
        const saved = await api.create(config.key, withChildChanges(form, undefined, config.grids));
        // A master with a child panel continues straight to its edit page — children
        // can only be added once the parent exists, so bouncing to the list would
        // force the user to find and reopen the record they just created.
        if (config.renderExtra || config.grids?.length) {
          const id = rowId(saved ?? form, config.keyFields);
          navigate(routes.edit(id),
            { replace: true, state: { flash: `${config.title} created.` } });
        } else {
          navigate(backTo, { state: { flash: `${config.title} created.` } });
        }
      }
    } catch (e) { showSaveError(e); setSaving(false); }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all disabled:bg-slate-100 disabled:text-slate-400';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';
  const fieldCls = (name: string) => fieldErr[name] ? `${field} border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/10` : field;

  // Fields declaring `optionsFrom` pull their dropdown from another master (e.g.
  // Division's Company list). The raw rows are kept so a dependent field can be
  // filtered against the current form values on every render.
  const [lookupRows, setLookupRows] = useState<Record<string, MasterRow[]>>({});
  useEffect(() => {
    const wanted = config.fields.filter(f => f.optionsFrom);
    if (!wanted.length) return;
    let live = true;
    Promise.all(wanted.map(async f => [f.name, await listMaster(f.optionsFrom!.master)] as const))
      .then(pairs => { if (live) setLookupRows(Object.fromEntries(pairs)); })
      .catch(e => { if (live) setErr((e as Error).message); });
    return () => { live = false; };
  }, [config.fields]);

  // Metadata lookups load from the server, and again whenever a field they depend on changes
  // (City reloads when Country changes). Keyed by the dependency values, so an unrelated
  // keystroke never refetches. Per field: the list for the current parents ('waiting' while a
  // parent is empty), what a server search found (big lists), and the option of a stored value
  // the list doesn't show (edit mode). A newer request aborts the older one, and a late answer
  // for an old parent value is dropped — never shown.
  type ListState = { status: 'waiting' | 'loading' | 'ready' | 'error'; options: LookupOption[]; complete: boolean; key: string };
  const [lists, setLists] = useState<Record<string, ListState>>({});
  const [found, setFound] = useState<Record<string, { q: string; options: LookupOption[] }>>({});
  const [stored, setStored] = useState<Record<string, { key: string; option?: LookupOption; checked: boolean }>>({});
  const requests = useRef<Record<string, ReturnType<typeof latestRequest>>>({});
  const slot = (name: string) => (requests.current[name] ??= latestRequest());
  useEffect(() => () => Object.values(requests.current).forEach(r => r.cancel()), []);
  const formRef = useRef(form);
  formRef.current = form;
  const lockedRef = useRef(false);
  lockedRef.current = locked;
  const lookupKeys = useRef<Record<string, string>>({});
  // "+ Attach …" under a dropdown: the field whose small form is open. Its inputs' lists load only while it is.
  const [attachFor, setAttachFor] = useState<string | null>(null);
  const attachField = attachFor ? config.fields.find(f => f.name === attachFor) : undefined;
  const lookupFields = useMemo(() => config.fields.filter(f => f.lookup && (!f.attachInput || !!attachField?.attach?.inputs.includes(f.name))),
    [config.fields, attachField]);
  // A list reloaded on purpose (after an attach) though its parents are the same.
  const [listNonce, setListNonce] = useState<Record<string, number>>({});
  const lookupDepsKey = lookupFields.map(f => `${f.name}=${depKey(f.lookup!.deps.map(d => form[d]))}#${listNonce[f.name] ?? 0}`).join(';');
  useEffect(() => {
    for (const f of lookupFields) {
      const lk = f.lookup!;
      const k = depKey(lk.deps.map(d => form[d]));
      if (lookupKeys.current[f.name] === k) continue;
      lookupKeys.current[f.name] = k;
      slot(`?${f.name}`).cancel();
      setFound(prev => (prev[f.name] ? { ...prev, [f.name]: { q: '', options: [] } } : prev));
      if (lk.deps.some(d => !asStr(form[d]))) {
        slot(f.name).cancel();
        setLists(prev => ({ ...prev, [f.name]: { status: 'waiting', options: [], complete: true, key: k } }));
        continue;
      }
      // A big list waits for the user to type (a stored value's label is fetched on its own, below).
      if (lk.cache === 'NONE' && (lk.minChars ?? 0) > 0) {
        slot(f.name).cancel();
        setLists(prev => ({ ...prev, [f.name]: { status: 'ready', options: [], complete: false, key: k } }));
        continue;
      }
      const req = slot(f.name).start();
      // The old parent's options go at once: they're not valid choices under the new one.
      setLists(prev => ({ ...prev, [f.name]: { status: 'loading', options: [], complete: false, key: k } }));
      lk.load(form, { signal: req.signal })
        .then(opts => {
          if (!req.isCurrent()) return;
          const complete = isComplete(opts.length, { cache: lk.cache ?? 'STATIC', maxRows: lk.maxRows });
          setLists(prev => ({ ...prev, [f.name]: { status: 'ready', options: opts, complete, key: k } }));
          // A required dependent list with exactly one valid choice (the customer's only term or
          // currency) is picked for the user — through set(), so its fill applies too.
          if (f.required && lk.deps.length > 0 && opts.length === 1 && !asStr(formRef.current[f.name]) && !lockedRef.current)
            set(f.name, opts[0].value, opts[0]);
        })
        .catch(e => {
          if (!req.isCurrent() || isAbort(e)) return;
          setLists(prev => ({ ...prev, [f.name]: { status: 'error', options: [], complete: false, key: k } }));
          setErr((e as Error).message);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupDepsKey, lookupFields]);

  // A stored value its loaded list doesn't show: ask for that one option (its label), once per value
  // and parents. A complete list that lacks it settles it at once — the value isn't a choice there.
  const storedKey = lookupFields.map(f => `${f.name}=${asStr(form[f.name])}|${lists[f.name]?.status}|${lists[f.name]?.key}`).join(';');
  useEffect(() => {
    for (const f of lookupFields) {
      const v = asStr(form[f.name]);
      const list = lists[f.name];
      if (!v || !list || list.status !== 'ready' || list.options.some(o => o.value === v)) continue;
      const key = `${list.key}|${v}`;
      if (stored[f.name]?.key === key) continue;
      if (list.complete) { setStored(prev => ({ ...prev, [f.name]: { key, checked: true } })); continue; }
      setStored(prev => ({ ...prev, [f.name]: { key, checked: false } }));
      f.lookup!.load(form, { value: v })
        .then(opts => setStored(prev => (prev[f.name]?.key === key ? { ...prev, [f.name]: { key, option: opts.find(o => o.value === v), checked: true } } : prev)))
        .catch(() => setStored(prev => (prev[f.name]?.key === key ? { ...prev, [f.name]: { key, checked: true } } : prev)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedKey, lookupFields]);

  /** Server search in a big list; the latest answer wins. */
  const search = (f: MasterFieldConfig, q: string) => {
    const req = slot(`?${f.name}`).start();
    if (!q || q.length < (f.lookup!.minChars ?? 0)) { setFound(prev => ({ ...prev, [f.name]: { q, options: [] } })); return; }
    f.lookup!.load(formRef.current, { q, signal: req.signal })
      .then(opts => { if (req.isCurrent()) setFound(prev => ({ ...prev, [f.name]: { q, options: opts } })); })
      .catch(e => { if (req.isCurrent() && !isAbort(e)) setErr((e as Error).message); });
  };

  /** A lookup field's options right now: the list (or what the search found) plus a stored value's own option. */
  const lookupOptions = (f: MasterFieldConfig): LookupOption[] => {
    const s = found[f.name];
    const base = s?.q ? s.options : lists[f.name]?.options ?? [];
    const own = stored[f.name]?.option;
    return own && own.value === asStr(form[f.name]) && !base.some(o => o.value === own.value) ? [own, ...base] : base;
  };
  const lookupOptsRef = useRef<Record<string, LookupOption[]>>({});
  lookupOptsRef.current = Object.fromEntries(lookupFields.map(f => [f.name, lookupOptions(f)]));

  // ── "+ Attach …" (a FIELD action): adds what a dropdown's list is missing — a customer to the division, a term,
  // currency or salesman to the customer — as the old Sales pages did, then the list reloads and the field takes it.
  const [attachErr, setAttachErr] = useState('');
  const [attachBusy, setAttachBusy] = useState(false);
  const attachAction = (f: MasterFieldConfig) =>
    f.attach && !isDisabled(f) && (f.attach.enable === undefined || rule(f.attach.enable))
      ? { label: f.attach.label, onClick: () => openAttach(f) } : undefined;
  /** The small form's fields go back to what the record has, so the attempt leaves nothing unsaved behind. */
  const clearAttachInputs = (f: MasterFieldConfig, blank: boolean) => setForm(prev => {
    const next = { ...prev };
    for (const n of f.attach!.inputs) {
      if (blank) next[n] = null;
      else if (n in original.current) next[n] = original.current[n];
      else delete next[n];
    }
    return next;
  });
  const openAttach = (f: MasterFieldConfig) => { setAttachErr(''); clearAttachInputs(f, true); setAttachFor(f.name); };
  const closeAttach = () => { if (attachField) clearAttachInputs(attachField, false); setAttachFor(null); };
  const submitAttach = async () => {
    const f = attachField;
    if (!f?.attach || attachBusy) return;
    const missing = f.attach.inputs.map(n => config.fields.find(x => x.name === n)).find(x => x?.required && !asStr(form[x.name]));
    if (missing) { setAttachErr(`${missing.label} is required.`); return; }
    setAttachBusy(true); setAttachErr('');
    try {
      const head = Object.fromEntries(Object.entries(formRef.current).filter(([k]) => k !== '_lines'));
      const v = await f.attach.run(head);
      clearAttachInputs(f, false);
      setAttachFor(null);
      // The list reloads (the server dropped its cached copy); the new value is picked with its fill (a customer's address).
      delete lookupKeys.current[f.name];
      setListNonce(prev => ({ ...prev, [f.name]: (prev[f.name] ?? 0) + 1 }));
      if (v != null && v !== '') {
        const opts = await f.lookup!.load(formRef.current, { value: String(v) }).catch(() => [] as LookupOption[]);
        set(f.name, String(v), opts.find(o => o.value === String(v)));
      }
    } catch (e) { setAttachErr((e as Error).message); }
    finally { setAttachBusy(false); }
  };

  /** A stored value that isn't a choice of its list for these parents: shown and flagged — never cleared behind the user's back. */
  const strayValue = (f: MasterFieldConfig) => {
    const v = asStr(form[f.name]);
    const s = stored[f.name];
    return !!v && !!s?.checked && !s.option && s.key === `${lists[f.name]?.key}|${v}`;
  };

  /** How a lookup field's dropdown behaves now: waiting for its parent, loading, searched on the server. */
  const lookupUi = (f: MasterFieldConfig) => {
    const lk = f.lookup!;
    const list = lists[f.name];
    const waiting = list?.status === 'waiting';
    const searchable = needsServerSearch(list?.options.length ?? 0, { cache: lk.cache ?? 'STATIC', maxRows: lk.maxRows, minChars: lk.minChars });
    return {
      waiting,
      placeholder: waiting && lk.parents?.length ? `Select ${lk.parents.join(' and ')} first` : undefined,
      emptyText: list?.status === 'error' ? 'The list could not be loaded'
        : searchable && (lk.minChars ?? 0) > 0 && !found[f.name]?.q ? `Type ${lk.minChars} or more letters to search` : 'No options',
      loading: list?.status === 'loading' || (!!stored[f.name] && !stored[f.name].checked),
      onSearch: searchable ? (q: string) => search(f, q) : undefined,
    };
  };

  /** Options for a lookup field, narrowed by its `filterBy` parent when it has one. */
  const optionsFor = (f: MasterFieldConfig) => {
    if (f.lookup) return lookupOptions(f);
    const src = f.optionsFrom;
    if (!src) return undefined;
    let rows = lookupRows[f.name] ?? [];
    if (src.filterBy) {
      // One or several parent fields must all match (e.g. Area needs Country AND City).
      const conds = Array.isArray(src.filterBy) ? src.filterBy : [src.filterBy];
      // Any unfilled parent → no valid combinations to offer.
      rows = conds.every(c => asStr(form[c.field]))
        ? rows.filter(r => conds.every(c => asStr(r[c.on]) === asStr(form[c.field])))
        : [];
    }
    return rows.map(r => {
      const code = asStr(r[src.value]);
      const name = asStr(r[src.label]);
      return { value: code, label: name ? `${code} - ${name}` : code };
    });
  };

  // A master can supply its own side panel via `renderExtra` (see registry.ts).
  // The engine never names a specific master, so one master's panel can't leak
  // into another's screen.
  const Extra = config.renderExtra;
  const showExtra = !!Extra && !loading && (isEdit || !!config.extraOnCreate);
  // A master's own lists (CHILD grids — a customer's payment terms) sit on the side rail, each in a popup.
  // They're saved with the record, so they're there on create too.
  const railGrids = config.grids?.filter(g => g.child) ?? [];
  const openRail = railGrids.find(g => g.source === railOpen);
  const showSide = !loading && (showExtra || railGrids.length > 0);

  /**
   * One uniform grid, so every input is exactly one column wide. A section whose
   * field count is not a multiple of the column count ends with blank cells; that
   * is deliberate. Stretching the last field to fill them was tried and reverted —
   * a short code box spanning three columns reads as a different kind of control.
   */
  const renderFields = (fields: MasterFieldConfig[]) => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
      {fields.filter(isVisible).map(f => (
        // Every field — textareas included — occupies one grid column, so the form
        // reads as a uniform grid rather than a mix of full-width and standard boxes.
        <div key={f.name} data-field={f.name}>
          <FieldInput
            f={isRequired(f) === !!f.required ? f : { ...f, required: isRequired(f) }}
            value={f.calc !== undefined ? calcValue(f) : form[f.name]}
            disabled={isDisabled(f)}
            invalid={!!fieldErr[f.name]}
            onChange={v => set(f.name, v)}
            labelCls={label}
            fieldCls={fieldCls(f.name)}
            options={optionsFor(f)}
            select={f.lookup ? lookupUi(f) : undefined}
            action={attachAction(f)}
          />
          {fieldErr[f.name] && (
            <span className="flex items-center gap-1 mt-1 text-[11px] text-red-600"><AlertTriangle size={11} />{fieldErr[f.name]}</span>
          )}
          {!fieldErr[f.name] && f.lookup && strayValue(f) && (
            <span className="flex items-center gap-1 mt-1 text-[11px] text-amber-700">
              <AlertTriangle size={11} />
              {`'${asStr(form[f.name])}' is not in the list${f.lookup.parents?.length ? ` for the selected ${f.lookup.parents.join(' and ')}` : ''}.`}
            </span>
          )}
        </div>
      ))}
    </div>
  );

  const formBody = (
    <div className="flex-1 min-h-0 overflow-auto px-6 py-6">
      {locked && (
        <div className="flex items-center gap-2 mb-5 px-4 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-800">
          <AlertTriangle size={15} className="shrink-0" /> {config.lock!.message}
        </div>
      )}
      {/* ONE uniform grid for every field, so each input is exactly one column wide
          regardless of which section it belongs to. Section titles are full-width
          separator rows inside the same grid rather than nested cards — nesting was
          what made some inputs twice the width of others. */}
      {renderFields(baseGroups.flatMap(g => g.fields))}

      {/* Short masters keep the stacked headings. Tabs exist to save scrolling, and
          on a form that already fits they only add a click and hide fields. */}
      {!useTabs && tabGroups.map(g => (
        <Fragment key={g.name}>
          <div className="flex items-center gap-3 mt-5 mb-4">
            <span className="px-3 py-1 rounded-full text-xs font-medium text-white shadow-sm" style={{ background: GRADIENT }}>
              {g.name}
            </span>
            <span className="flex-1 h-px bg-slate-100" />
          </div>
          {renderFields(g.fields)}
        </Fragment>
      ))}

      {useTabs && (
        <>
          {/* Tab bar. A dot marks any tab holding an invalid field, so a hidden
              error is still discoverable without clicking through every tab. */}
          <div className="flex items-center gap-1 mt-5 border-b border-slate-200 overflow-x-auto">
            {tabGroups.map(g => {
              const on = g.name === activeTab;
              const hasErr = g.fields.some(f => fieldErr[f.name]);
              return (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => setTab(g.name)}
                  className={`relative flex items-center gap-1.5 px-4 py-2 text-sm whitespace-nowrap border-b-2 -mb-px transition-colors ${
                    on
                      ? 'border-[#2a54c0] text-[#2a54c0] font-medium'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {g.name}
                  {hasErr && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                </button>
              );
            })}
          </div>

          <div className="pt-5">
            {renderFields(tabGroups.find(g => g.name === activeTab)?.fields ?? [])}
          </div>
        </>
      )}

      {/* Document lines (metadata LINE sources), full width under the header fields. A master's own
          lists (CHILD sources) open from the side rail instead. */}
      {config.grids?.filter(g => !g.child).map(g => (
        <Fragment key={g.source}>
          <div className="flex items-center gap-3 mt-6 mb-3">
            <span className="px-3 py-1 rounded-full text-xs font-medium text-white shadow-sm" style={{ background: GRADIENT }}>{g.title}</span>
            <span className="text-xs text-slate-400">{(lines[g.source] ?? []).length} line{(lines[g.source] ?? []).length === 1 ? '' : 's'}</span>
            <span className="flex-1 h-px bg-slate-100" />
            {pullButtons(g.source)}
          </div>
          <MetaGrid grid={g} rows={lines[g.source] ?? []} parent={form} disabled={locked} docId={isEdit ? routeId : null} errors={gridErr[g.source]}
            onChange={rows => setLines(g.source, rows)} />
        </Fragment>
      ))}
    </div>
  );

  // ── Tabbed document form (metadata TAB sections) — the Sales Order page's design: header with
  //    the doc no. chip and Net Amount box, tab strip, fields; a totals panel on the right (the
  //    summary section's fields); Items opens the line grid in a popup; Save · Cancel · Close.
  const pullField = pulling ? config.fields.find(f => f.name === pulling) : undefined;
  const pullGrid = pullField?.pull ? config.grids?.find(g => g.source === pullField.pull!.into) : undefined;
  const pullWindow = pullField?.pull?.window && pullGrid && (() => {
    const pull = pullField.pull!;
    const w = pull.window!;
    const value = asStr(form[pullField.name]);
    const picked = lookupOptsRef.current[pullField.name]?.find(o => o.value === value);
    return (
      <PullWindow title={w.title} subtitle={`${pullField.label} ${picked?.label ?? value}`} grid={pullGrid} parent={form} qty={w.qty}
        load={() => pull.load(value)} onClose={() => setPulling(null)}
        onApply={rows => {
          setLines(pullGrid.source, mergePulled(lines[pullGrid.source] ?? [], rows, { qty: w.qty, match: w.match, newRow: pullGrid.newRow }));
          setPulling(null);
          setItemsOpen(pullGrid.source);   // show what arrived (the document layout's items popup)
        }} />
    );
  })();

  // The small form of a "+ Attach …" (a FIELD action), as the old Sales pages' attach dialogs: the company and the
  // dropdown's parents it attaches to, its inputs (the pick input lists only what the dropdown doesn't already offer).
  const attachDialog = attachField?.attach && (() => {
    const a = attachField.attach;
    const inputs = a.inputs.map(n => config.fields.find(f => f.name === n)).filter((f): f is MasterFieldConfig => !!f);
    const listed = new Set((lookupOptsRef.current[attachField.name] ?? []).map(o => o.value));
    const parents = (attachField.lookup?.deps ?? []).map(d => {
      const pf = config.fields.find(f => f.name === d);
      const v = asStr(form[d]);
      return { label: pf?.label ?? d, value: lookupOptsRef.current[d]?.find(o => o.value === v)?.label ?? v };
    });
    return (
      <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => !attachBusy && closeAttach()}>
        <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5" onClick={e => e.stopPropagation()}>
          <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
            <div className="flex items-start gap-4">
              <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 ring-1 ring-white/30 shrink-0"><Plus size={20} className="text-white" /></div>
              <div className="min-w-0 flex-1 text-white">
                <h3 className="text-base font-semibold">{a.label}</h3>
                <p className="text-[12px] text-white/80 mt-0.5">Adds it so it can be picked as {attachField.label} — on this document and the next ones.</p>
              </div>
              <button type="button" onClick={() => !attachBusy && closeAttach()} className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0">
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {[{ label: 'Company', value: getActiveCompCode() ?? '' }, ...parents].map(c => (
                <span key={c.label} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">{c.label}</span>
                  <span className="font-semibold">{c.value || '—'}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {inputs.map(f => {
              const opts = optionsFor(f);
              return (
                <div key={f.name} className={f.name === a.pick ? 'sm:col-span-2' : ''}>
                  <FieldInput f={{ ...f, hidden: false }} value={form[f.name]} disabled={attachBusy} invalid={false}
                    onChange={v => set(f.name, v)} labelCls={label} fieldCls={fieldCls(f.name)}
                    options={f.name === a.pick && opts ? opts.filter(o => !listed.has(o.value)) : opts}
                    select={f.lookup ? (f.name === a.pick ? { ...lookupUi(f), emptyText: 'All of them are already in the list' } : lookupUi(f)) : undefined} />
                </div>
              );
            })}
            {attachErr && (
              <div className="sm:col-span-2 flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" /><span className="flex-1">{attachErr}</span>
              </div>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
            <button type="button" onClick={closeAttach} disabled={attachBusy} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="button" onClick={() => void submitAttach()} disabled={attachBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-60" style={{ background: GRADIENT }}>
              {attachBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
            </button>
          </div>
        </div>
      </div>
    );
  })();

  if (docTabs) {
    // The card's rows; a row whose show-when rule is false (the AED rows of a document in AED, a credit limit with no
    // customer yet) is left out — but the first row, the amount payable, always shows.
    const cardFields = (config.summary?.fields ?? [])
      .map(n => config.fields.find(f => f.name === n)).filter((f): f is MasterFieldConfig => !!f);
    const summaryFields = cardFields.filter((f, i) => i === 0 || f.rules?.visible === undefined || rule(f.rules.visible));
    const head = summaryFields[0];
    const valueOf = (f: MasterFieldConfig) => {
      const v = f.calc !== undefined ? calcValue(f) : form[f.name];
      const n = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const currField = config.fields.find(f => /CurrCode$/.test(f.name));
    const curr = asStr(currField ? form[currField.name] : '') || 'AED';
    const docNo = asStr(form[config.displayField]);
    const txnField = config.fields.find(f => /TxnCode$/.test(f.name));
    const txnCode = asStr(txnField ? form[txnField.name] : '');
    const tabBtn = (tb: string) => {
      const on = tb === activeDocTab;
      const hasErr = config.fields.some(f => f.tab === tb && !!fieldErr[f.name]);
      return (
        <button key={tb} type="button" onClick={() => setDocTab(tb)}
          className={`relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
            on ? 'text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'}`}
          style={on ? { background: 'linear-gradient(135deg,#6a96f7,#7c3aed)' } : undefined}>
          {tb}
          {hasErr && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
        </button>
      );
    };
    const openGrid = config.grids?.find(g => g.source === itemsOpen);

    return (
      <div className="flex flex-col h-full">
        {err && (
          <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-md">
            <span className="flex-1">{err}</span>
            <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
          </div>
        )}
        {ok && (
          <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md">
            <span className="flex-1">{ok}</span>
            <button onClick={() => setOk('')} className="text-white/70 hover:text-white"><X size={14} /></button>
          </div>
        )}
        <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <button onClick={() => navigate(backTo)} title={`Back to ${config.title}`}
                className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><ChevronLeft size={16} /></button>
              {isEdit ? (
                <>
                  <h1 className="text-sm font-semibold text-slate-800">Edit</h1>
                  {docNo && (
                    <span className="ml-1 inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-[0.14em] text-[#2a54c0] shadow-sm ring-1 ring-[#c7d7fd]"
                      style={{ background: 'linear-gradient(135deg,#eef4ff,#e0e9ff 55%,#eee6ff)' }}>
                      {txnCode || config.title}-{docNo}
                    </span>
                  )}
                </>
              ) : (
                <h1 className="text-sm font-semibold text-slate-800">Add New {config.title} Details</h1>
              )}
            </div>
            {head && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
                <span className="text-[11px] text-slate-400 uppercase tracking-wide">{head.label}</span>
                <span className="text-base font-semibold text-slate-800 tabular-nums">{money(valueOf(head))}</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="flex-1 flex items-center justify-center text-slate-400"><Loader2 size={22} className="animate-spin" /></div>
          ) : (
            <div className="flex-1 min-h-0 flex">
              <div className="flex-1 min-w-0 flex flex-col">
                <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex items-center gap-2 overflow-x-auto">
                  {docTabs.map(tabBtn)}
                </div>
                <div className="flex-1 min-h-0 overflow-auto px-6 pt-6 pb-6">
                  {locked && (
                    <div className="flex items-center gap-2 mb-5 px-4 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-800">
                      <AlertTriangle size={15} className="shrink-0" /> {config.lock!.message}
                    </div>
                  )}
                  {renderFields(baseGroups.flatMap(g => g.fields))}
                  {groupFields(config.fields.filter(f => f.tab === activeDocTab && !f.hidden)).map((g, i) => (
                    <Fragment key={g.name ?? `untitled-${i}`}>
                      {g.name && <p className="mt-2 mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.name}</p>}
                      {renderFields(g.fields)}
                    </Fragment>
                  ))}
                </div>
              </div>

              {summaryFields.length > 0 && (
                <aside className="hidden lg:flex w-72 shrink-0 flex-col gap-4 border-l border-slate-100 bg-slate-50/40 p-5 overflow-auto">
                  {/* Totals: what the amount is made of, then the amount itself. The parts are quiet
                      and the payable figure is the one thing that stands out — the order and weight
                      an accounts person reads down to. */}
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-[#4f46e5] text-white">
                      <span className="text-[11px] font-semibold uppercase tracking-wide opacity-90">{config.summary?.title || 'Totals'}</span>
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white/20">{curr}</span>
                    </div>
                    {summaryFields.length > 1 && (
                      <div className="px-4 py-2.5 space-y-1.5">
                        {summaryFields.slice(1).map(f => (
                          <div key={f.name} title={f.description} className="flex items-baseline justify-between gap-3 text-[13px]">
                            <span className="text-slate-500 truncate">{f.label}</span>
                            <span className="tabular-nums text-slate-700 shrink-0">{money(valueOf(f))}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {head && (
                      <div className={`flex items-baseline justify-between gap-3 px-4 py-3 bg-slate-50/70 ${summaryFields.length > 1 ? 'border-t-2 border-slate-100' : ''}`}>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 truncate">{head.label}</span>
                        <span className="text-lg font-bold tabular-nums text-[#2a54c0] shrink-0">{money(valueOf(head))}</span>
                      </div>
                    )}
                  </div>
                </aside>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-end items-center gap-2.5 px-6 py-2 [&>button]:whitespace-nowrap">
            {/* One button per line grid (Items, Reference, Expense …), each opening its grid in a popup. */}
            {(config.grids?.length ?? 0) > 0 && (
              <div className="mr-auto flex flex-wrap items-center gap-2">
                {config.grids!.map((g, gi) => (
                  <button key={g.source} onClick={() => setItemsOpen(g.source)} disabled={loading}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium shadow-sm disabled:opacity-60 ${gi === 0 ? 'text-white' : 'text-[#2a54c0] bg-white border border-[#6a96f7]/50 hover:bg-[#6a96f7]/[0.06]'}`}
                    style={gi === 0 ? { background: GRADIENT } : undefined}>
                    <Package size={15} /> {g.title}
                    <span className={`ml-1 px-1.5 py-0.5 rounded-md text-xs ${gi === 0 ? 'bg-white/20' : 'bg-[#6a96f7]/10'}`}>{(lines[g.source] ?? []).length}</span>
                    {gridErr[g.source] && Object.values(gridErr[g.source]).some(Boolean) && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                  </button>
                ))}
                {pullButtons()}
              </div>
            )}
            {isEdit && !loading && config.formActions?.map(a => {
              const Icon = a.icon;
              return (
                <button key={a.id} onClick={() => runAction(a)} disabled={!!acting || saving || (a.enable !== undefined && !rule(a.enable))}
                  className="px-5 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 flex items-center gap-2 disabled:opacity-50">
                  {acting === a.id ? <Loader2 size={15} className="animate-spin" /> : Icon && <Icon size={15} />} {actionLabel(a)}
                </button>
              );
            })}
            {!locked && api.dryRun && isSuperAdmin() && (
              <button onClick={dryRun} disabled={trying || saving || loading} title="Run the whole save on the server — triggers included — then roll it back"
                className="px-5 py-2 rounded-lg text-sm font-semibold text-[#2a54c0] bg-white border border-[#6a96f7]/60 hover:bg-[#6a96f7]/[0.06] flex items-center gap-2 disabled:opacity-60">
                {trying ? <Loader2 size={15} className="animate-spin" /> : <FlaskConical size={15} />} Dry run
              </button>
            )}
            {!locked && (
              <button onClick={submit} disabled={saving || loading}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {isEdit ? 'Update' : 'Save'}
              </button>
            )}
            {!locked && (
              <button onClick={() => { setForm(original.current); setFieldErr({}); setGridErr({}); setErr(''); }} disabled={saving || loading}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-amber-700 bg-amber-100 hover:bg-amber-200 border border-amber-200 flex items-center gap-2">
                Cancel
              </button>
            )}
            <button onClick={() => navigate(backTo)}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-rose-700 bg-rose-100 hover:bg-rose-200 border border-rose-200 flex items-center gap-2">
              <X size={15} /> Close
            </button>
          </div>
        </div>

        {openGrid && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-[80rem] h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <h2 className="text-base font-semibold text-slate-800">{config.title} — {openGrid.title}</h2>
                <div className="flex items-center gap-2">
                  {pullButtons(openGrid.source)}
                  <button onClick={() => setItemsOpen(null)} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-auto p-4">
                <MetaGrid grid={openGrid} rows={lines[openGrid.source] ?? []} parent={form} disabled={locked} docId={isEdit ? routeId : null} errors={gridErr[openGrid.source]}
                  onChange={rows => setLines(openGrid.source, rows)} />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/60">
                {/* Same reading order as the totals card: the parts, then the payable figure. */}
                <div className="flex items-center gap-5 text-sm">
                  {summaryFields.slice(1).map(f => (
                    <span key={f.name} className="text-slate-500">{f.label} <b className="tabular-nums font-semibold text-slate-700">{money(valueOf(f))}</b></span>
                  ))}
                  {head && (
                    <span className="flex items-baseline gap-2 pl-5 border-l border-slate-200">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{head.label}</span>
                      <b className="text-base tabular-nums font-bold text-[#2a54c0]">{curr} {money(valueOf(head))}</b>
                    </span>
                  )}
                </div>
                <button onClick={() => setItemsOpen(null)} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2" style={{ background: GRADIENT }}>
                  <Check size={15} /> Done
                </button>
              </div>
            </div>
          </div>
        )}
        {pullWindow}{attachDialog}
      </div>
    );
  }

  return (
    // h-full + min-h-0 so the card fills the main area and the form scrolls
    // inside it, rather than leaving dead space below a short form.
    <div className="flex flex-col h-full">
      {/* Field problems appear under their input; only errors that belong to no
          field (network, duplicate key) surface here, clear of the form. */}
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-md">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      {ok && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md">
          <span className="flex-1">{ok}</span>
          <button onClick={() => setOk('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      {/* One unified card: header + (form | side panel) + actions. */}
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
        {/* Card header — back button lives here, inside the form */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100">
          <button
            onClick={() => navigate(backTo)}
            title={`Back to ${config.title}`}
            className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-[#2a54c0] hover:border-[#6a96f7] transition-all"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-slate-800 leading-tight tracking-tight">
              {isEdit ? `Edit ${config.title}` : `New ${config.title}`}
            </h1>
            <p className="text-xs text-slate-400 truncate">
              <Link to={backTo} className="hover:text-[#2a54c0]">{config.title}</Link>
              <span className="mx-1.5 text-slate-300">/</span>
              {isEdit ? config.keyFields.map(k => asStr(form[k])).filter(Boolean).join(' / ') || 'Edit' : 'New record'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-slate-400"><Loader2 size={22} className="animate-spin" /></div>
        ) : showSide ? (
          // Form on the left; on the right the master's own panel and/or its side-rail lists — both inside this card.
          <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[1fr_280px] xl:grid-rows-1">
            {formBody}
            <div className="min-h-0 overflow-auto border-t xl:border-t-0 xl:border-l border-slate-100 bg-slate-50/30 p-5">
              {/* Suspense covers the lazy import; a master's panel failing to load
                  must never take the form down with it. */}
              {showExtra && Extra && (
                <Suspense fallback={<div className="h-full flex items-center justify-center text-slate-300"><Loader2 size={18} className="animate-spin" /></div>}>
                  <Extra row={form} config={config} isNew={!isEdit} />
                </Suspense>
              )}
              {railGrids.length > 0 && (
                <nav className={`flex flex-col gap-2 w-full ${showExtra && Extra ? 'mt-2' : ''}`}>
                  {railGrids.map((g, i) => {
                    const { accent, tint } = RAIL_TINTS[i % RAIL_TINTS.length];
                    const Icon = g.icon ?? Database;
                    const count = (lines[g.source] ?? []).length;
                    const bad = Object.keys(gridErr[g.source] ?? {}).length > 0;
                    return (
                      <button key={g.source} type="button" onClick={() => setRailOpen(g.source)}
                        className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all border text-slate-700 bg-white hover:border-slate-300 hover:shadow-sm ${bad ? 'border-red-300' : 'border-slate-200'}`}>
                        <span className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center" style={{ background: tint, color: accent }}>
                          <Icon size={14} />
                        </span>
                        <span className="truncate flex-1 text-left">{g.title}</span>
                        {bad ? <AlertTriangle size={13} className="text-red-500 shrink-0" />
                          : count > 0 && <span className="text-[11px] tabular-nums text-slate-400 shrink-0">{count}</span>}
                      </button>
                    );
                  })}
                </nav>
              )}
            </div>
          </div>
        ) : (
          formBody
        )}

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          {/* Record actions sit on the left; they act on the saved record, so only once it exists. */}
          {isEdit && !loading && config.formActions && (
            <div className="mr-auto flex flex-wrap gap-2">
              {config.formActions.map(a => {
                const Icon = a.icon;
                return (
                  <button key={a.id} onClick={() => runAction(a)} disabled={!!acting || saving || (a.enable !== undefined && !rule(a.enable))}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 flex items-center gap-2 disabled:opacity-50">
                    {acting === a.id ? <Loader2 size={15} className="animate-spin" /> : Icon && <Icon size={15} />} {actionLabel(a)}
                  </button>
                );
              })}
            </div>
          )}
          <button onClick={() => navigate(backTo)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white transition-all">{locked ? 'Close' : 'Cancel'}</button>
          {!locked && api.dryRun && isSuperAdmin() && (
            <button onClick={dryRun} disabled={trying || saving || loading} title="Run the whole save on the server — triggers included — then roll it back"
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#2a54c0] border border-[#6a96f7]/60 bg-white hover:bg-[#6a96f7]/[0.06] flex items-center gap-2 disabled:opacity-60">
              {trying ? <Loader2 size={15} className="animate-spin" /> : <FlaskConical size={15} />} Dry run
            </button>
          )}
          {!locked && (
            <button onClick={submit} disabled={saving || loading} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60 transition-all" style={{ background: GRADIENT }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {isEdit ? 'Save Changes' : `Create ${config.title}`}
            </button>
          )}
        </div>
      </div>

      {/* A side-rail list in its popup. Edits stay on the form until Save, like a document's items. */}
      {openRail && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-4xl h-[75vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-800">{openRail.title}</h2>
                <p className="text-xs text-slate-400 truncate">{config.title}{asStr(form[config.displayField]) ? ` · ${asStr(form[config.displayField])}` : ''}</p>
              </div>
              <button onClick={() => setRailOpen(null)} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-4">
              <MetaGrid grid={openRail} rows={lines[openRail.source] ?? []} parent={form} disabled={locked} docId={isEdit ? routeId : null} errors={gridErr[openRail.source]}
                onChange={rows => setLines(openRail.source, rows)} />
            </div>
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
              <p className="text-xs text-slate-500">
                {locked ? 'This record is locked.' : `Changes are saved with the ${config.title.toLowerCase()} — press ${isEdit ? 'Save Changes' : `Create ${config.title}`}.`}
              </p>
              <button onClick={() => setRailOpen(null)} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2" style={{ background: GRADIENT }}>
                <Check size={15} /> Done
              </button>
            </div>
          </div>
        </div>
      )}
      {pullWindow}{attachDialog}
    </div>
  );
}

// ───────────────────────── Table cell ─────────────────────────
const TONES: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100', amber: 'bg-amber-50 text-amber-700 border-amber-100',
  sky: 'bg-sky-50 text-sky-700 border-sky-100', rose: 'bg-rose-50 text-rose-700 border-rose-100',
  violet: 'bg-violet-50 text-violet-700 border-violet-100', slate: 'bg-slate-100 text-slate-600 border-slate-200',
};

function Cell({ row, col, isKey }: { row: MasterRow; col: MasterColumnConfig; isKey?: boolean }) {
  const v = row[col.field];
  const kind = col.kind;
  // A status shows its words (1 → Confirmed), as a coloured pill when its option has a tone.
  const opt = optionOf(col, v);
  if (opt) return opt.tone
    ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${TONES[opt.tone] ?? TONES.slate}`}>{opt.label}</span>
    : <span className="text-slate-600">{opt.label}</span>;
  if (kind === 'money') return v == null || v === '' ? <span className="text-slate-300">—</span> : <span className="text-slate-700">{fmtMoney(v)}</span>;
  if (kind === 'date') return v == null || v === '' ? <span className="text-slate-300">—</span> : <span className="text-slate-600 whitespace-nowrap">{prettyDate(v)}</span>;
  if (kind === 'flag') {
    // Convention: the flag bool means "frozen" (true = inactive).
    return v
      ? <span className="px-2 py-0.5 rounded-full text-xs bg-red-50 text-red-600 border border-red-100">Frozen</span>
      : <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-600 border border-emerald-100">Active</span>;
  }
  if (kind === 'color') {
    const c = asStr(v);
    return c
      ? <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><span className="h-4 w-4 rounded border border-slate-200" style={{ background: c }} />{c}</span>
      : <span className="text-slate-300">—</span>;
  }
  const s = asStr(v);
  if (!s) return <span className="text-slate-300">—</span>;
  return <span className={isKey ? 'font-medium text-slate-800' : 'text-slate-600'}>{s}</span>;
}

// ───────────────────────── Field input ─────────────────────────
function FieldInput({
  f, value, disabled, invalid, onChange, labelCls, fieldCls, options, select, action,
}: {
  f: MasterFieldConfig;
  value: unknown;
  disabled: boolean;
  invalid: boolean;
  onChange: (v: unknown) => void;
  labelCls: string;
  fieldCls: string;
  /** Loaded from another master when the field declares `optionsFrom`. */
  options?: { value: string; label: string }[];
  /** A metadata lookup's state: waiting for its parent, loading, searched on the server. */
  select?: { waiting?: boolean; placeholder?: string; emptyText?: string; loading?: boolean; onSearch?: (q: string) => void };
  /** "+ Attach …" at the foot of the dropdown (a FIELD action). */
  action?: { label: string; onClick: () => void };
}) {
  const label = (
    // A field with no label keeps an empty one, so continuation inputs (address
    // lines 2 and 3) stay on the same baseline as the labelled first line.
    <label className={labelCls} aria-label={f.placeholder || undefined}>
      {f.label ? <>{f.label}{f.required && ' *'}</> : <>&nbsp;</>}
      {f.description && <span className="ml-1.5 font-normal text-slate-400 normal-case">— {f.description}</span>}
    </label>
  );

  if (f.type === 'toggle') {
    const on = value === true;
    return (
      <>
        {/* An empty label keeps the control on the same baseline as the inputs
            beside it — a toggle carries its own caption, so the slot would
            otherwise be blank and the row would sit higher than its neighbours. */}
        <label className={labelCls} aria-hidden="true">&nbsp;</label>
        <button
          type="button"
          onClick={() => onChange(!on)}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-all ${on ? 'border-[#6a96f7]/50 bg-[#6a96f7]/[0.05]' : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-slate-700">{f.label}</span>
            {f.description && <span className="block text-xs text-slate-400 mt-0.5">{f.description}</span>}
          </span>
          <span className={`shrink-0 w-9 h-5 rounded-full transition-colors relative ${on ? '' : 'bg-slate-300'}`} style={on ? { background: ACCENT } : undefined}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-4' : 'left-0.5'}`} />
          </span>
        </button>
      </>
    );
  }

  if (f.type === 'date') {
    return (
      <>
        {label}
        {/* dd-Mon-yyyy, as the old document pages showed dates; the browser's own picker underneath. */}
        <PrettyDateInput className={fieldCls} disabled={disabled} value={asStr(value).slice(0, 10)} onChange={v => onChange(v)} />
      </>
    );
  }

  if (f.type === 'select') {
    return (
      <>
        {label}
        <div className={invalid ? 'rounded-lg ring-2 ring-red-400' : ''}>
          <SearchableSelect
            value={asStr(value)}
            onChange={v => onChange(v)}
            options={options ?? (f.options ?? []).map(o => ({ value: o.value, label: o.label }))}
            // Nothing to choose until its parent is chosen ("Select Country first") — unless a value is already there to change.
            disabled={disabled || (!!select?.waiting && !asStr(value))}
            placeholder={select?.placeholder ?? f.placeholder ?? 'Select…'}
            emptyText={select?.emptyText ?? (f.optionsFrom ? 'Loading…' : 'No options')}
            loading={select?.loading}
            onSearch={select?.onSearch}
            emptyAction={action}
          />
        </div>
      </>
    );
  }

  if (f.type === 'textarea') {
    return (
      <>
        {label}
        <textarea
          rows={2}
          className={`${fieldCls} h-[84px] resize-y`} value={asStr(value)} maxLength={f.maxLength} placeholder={f.placeholder}
          onChange={e => onChange(e.target.value)}
        />
      </>
    );
  }

  if (f.type === 'color') {
    const c = asStr(value) || '#2a54c0';
    return (
      <>
        {label}
        <div className="flex items-center gap-2">
          <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(c) ? c : '#2a54c0'} onChange={e => onChange(e.target.value)}
            className="h-[38px] w-12 rounded-lg border border-slate-200 bg-white p-1 cursor-pointer" />
          <input className={fieldCls} value={asStr(value)} maxLength={f.maxLength ?? 9} placeholder={f.placeholder ?? '#2a54c0'}
            onChange={e => onChange(e.target.value)} />
        </div>
      </>
    );
  }

  // text | number
  return (
    <>
      {label}
      <input
        className={fieldCls}
        type={f.type === 'number' ? 'number' : 'text'}
        value={asStr(value)}
        maxLength={f.type === 'text' ? f.maxLength : undefined}
        disabled={disabled}
        placeholder={f.placeholder}
        onChange={e => onChange(f.type === 'number' ? Number(e.target.value) : f.upper ? e.target.value.toUpperCase() : e.target.value)}
      />
    </>
  );
}
