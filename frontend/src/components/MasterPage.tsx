import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useLocation, useParams, Link } from 'react-router-dom';
import {
  Plus, Search, Loader2, RefreshCw, Pencil, X, Check, Trash2, AlertTriangle, Database, ChevronLeft,
  TrendingUp, TrendingDown, ArrowUpRight,
} from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, XAxis, Tooltip as RTooltip } from 'recharts';
import {
  listMaster, getMaster, createMaster, updateMaster, deleteMaster, type MasterRow,
} from '../lib/master';
import type { MasterConfig, MasterFieldConfig } from '../lib/masters/registry';
import SearchableSelect from './SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

const asStr = (v: unknown) => (v == null ? '' : String(v));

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

/** Seed an empty form: '' for text, false for toggles, first option for selects. */
function emptyForm(cfg: MasterConfig): MasterRow {
  const f: MasterRow = {};
  for (const field of cfg.fields) {
    f[field.name] = field.type === 'toggle' ? false
      : field.type === 'number' ? 0
      : field.type === 'select' ? (field.options?.[0]?.value ?? '')
      : '';
  }
  return f;
}

// ═══════════════════════ List page (/m/:key) ═══════════════════════
export default function MasterPage({ config }: { config: MasterConfig }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [rows, setRows] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<{ id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3000); };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setRows(await listMaster(config.key)); }
    catch (e) { setError((e as Error).message); setRows([]); }
    finally { setLoading(false); }
  }, [config.key]);

  useEffect(() => { setSearch(''); setConfirmDel(null); load(); }, [load]);

  // A save on the form page hands back a message via router state — surface it here.
  useEffect(() => {
    const msg = (location.state as { flash?: string } | null)?.flash;
    if (msg) { flash('ok', msg); navigate(location.pathname, { replace: true, state: {} }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return rows;
    return rows.filter(r => config.searchKeys.some(k => asStr(r[k]).toLowerCase().includes(q)));
  }, [rows, search, config.searchKeys]);

  const doDelete = async () => {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      await deleteMaster(config.key, confirmDel.id);
      setConfirmDel(null);
      flash('ok', `${confirmDel.label} deleted.`);
      load();
    } catch (e) { flash('err', (e as Error).message); }
    finally { setDeleting(false); }
  };

  return (
    <div className="flex flex-col h-full gap-4">
      {error && <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      {/* Table card — the toolbar lives in its header, so no wasted band above. */}
      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-700 shrink-0">{config.title} <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-500">{filtered.length}</span></h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${config.title.toLowerCase()}…`}
                className="w-56 pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all"
              />
            </div>
            <button onClick={load} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600 transition-colors">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <span className="w-px h-6 bg-slate-200" />
            <button
              onClick={() => navigate(`/m/${config.key}/new`)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm hover:shadow-md hover:-translate-y-px transition-all"
              style={{ background: GRADIENT }}
            >
              <Plus size={16} /> New {config.title}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
              <Database size={28} className="text-slate-300" />
              <p className="text-sm text-slate-400">{search ? 'No matches.' : `No ${config.title.toLowerCase()} records yet.`}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50/90 backdrop-blur-sm text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  {config.columns.map(c => (
                    <th key={c.field} className={`text-left font-medium px-4 py-2.5 ${c.secondary ? 'hidden md:table-cell' : ''}`}>{c.label}</th>
                  ))}
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(r => {
                  const id = asStr(r[config.keyField]);
                  return (
                    <tr key={id} className="hover:bg-slate-50/60 transition-colors">
                      {config.columns.map(c => (
                        <td key={c.field} className={`px-4 py-3 ${c.secondary ? 'hidden md:table-cell' : ''}`}>
                          <Cell row={r} field={c.field} kind={c.kind} isKey={c.field === config.keyField} />
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => navigate(`/m/${config.key}/${encodeURIComponent(id)}/edit`)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:border-[#6a96f7] hover:text-[#2a54c0] transition-all"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          onClick={() => setConfirmDel({ id, label: `${config.title} “${asStr(r[config.displayField]) || id}”` })}
                          title="Delete"
                          className="ml-2 inline-flex items-center p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
  const backTo = `/m/${config.key}`;

  const [form, setForm] = useState<MasterRow>(emptyForm(config));
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isEdit && routeId) {
      getMaster(config.key, routeId)
        .then(d => setForm({ ...emptyForm(config), ...d }))
        .catch(e => setErr((e as Error).message))
        .finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.key, routeId, isEdit]);

  const set = (name: string, v: unknown) => {
    setForm(f => ({ ...f, [name]: v }));
    setFieldErr(prev => (prev[name] ? { ...prev, [name]: '' } : prev));
  };

  const submit = async () => {
    const fe: Record<string, string> = {};
    for (const field of config.fields) {
      const val = asStr(form[field.name]).trim();
      if (field.required && !val) fe[field.name] = `${field.label} is required.`;
      else if (field.maxLength && val.length > field.maxLength) fe[field.name] = `Maximum ${field.maxLength} characters.`;
    }
    setFieldErr(fe);
    if (Object.keys(fe).length > 0) { setErr(Object.values(fe)[0]); return; }

    setSaving(true); setErr('');
    try {
      if (isEdit) {
        await updateMaster(config.key, routeId, form);
        navigate(backTo, { state: { flash: `${config.title} updated.` } });
      } else {
        await createMaster(config.key, form);
        navigate(backTo, { state: { flash: `${config.title} created.` } });
      }
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all disabled:bg-slate-100 disabled:text-slate-400';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';
  const fieldCls = (name: string) => fieldErr[name] ? `${field} border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/10` : field;

  // On edit, companies get a revenue section on the right, inside the same card.
  const showRevenue = isEdit && config.key === 'company' && !loading;

  const formBody = (
    <div className="px-6 py-6">
      {err && (
        <div className="flex items-start gap-2.5 mb-5 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-600" />
          <p className="text-sm text-red-700 flex-1">{err}</p>
          <button onClick={() => setErr('')} className="shrink-0 text-red-400 hover:text-red-600"><X size={14} /></button>
        </div>
      )}

      {/* All sections on one layout — larger sections span the row, small ones sit side by side. */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 auto-rows-min">
        {groupFields(config.fields).map((group, gi) => {
          const wide = group.fields.length >= 3;   // gets its own full-width row
          return (
            <section
              key={group.name ?? gi}
              className={`rounded-xl border border-slate-200/70 bg-slate-50/40 p-4 ${wide ? 'md:col-span-2' : ''}`}
            >
              <div className="flex items-start gap-2.5 mb-4">
                <span className="h-6 w-6 shrink-0 rounded-lg bg-[#6a96f7]/12 text-[#2a54c0] flex items-center justify-center text-xs font-bold">{gi + 1}</span>
                <div className="min-w-0">
                  {group.name && <h4 className="text-sm font-semibold text-slate-800 leading-tight">{group.name}</h4>}
                  {group.name && config.sections?.[group.name] && (
                    <p className="text-xs text-slate-400 mt-0.5 leading-snug">{config.sections[group.name]}</p>
                  )}
                </div>
              </div>

              <div className={`grid gap-x-4 gap-y-3.5 ${wide ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                {group.fields.map(f => (
                  <div key={f.name} className={(f.full || f.type === 'textarea' || f.type === 'toggle') && wide ? 'sm:col-span-2' : ''}>
                    <FieldInput
                      f={f}
                      value={form[f.name]}
                      disabled={isEdit && f.name === config.keyField}
                      invalid={!!fieldErr[f.name]}
                      onChange={v => set(f.name, v)}
                      labelCls={label}
                      fieldCls={fieldCls(f.name)}
                    />
                    {fieldErr[f.name] && (
                      <span className="flex items-center gap-1 mt-1 text-[11px] text-red-600"><AlertTriangle size={11} />{fieldErr[f.name]}</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col">
      {/* One unified card: header + (form | revenue) + actions. */}
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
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
              {isEdit ? asStr(form[config.keyField]) || 'Edit' : 'New record'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-64 flex items-center justify-center text-slate-400"><Loader2 size={22} className="animate-spin" /></div>
        ) : showRevenue ? (
          // Form on the left, revenue section on the right — both inside this card.
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px]">
            {formBody}
            <div className="border-t xl:border-t-0 xl:border-l border-slate-100 bg-slate-50/30 p-5">
              <RevenuePanel
                compCode={asStr(form[config.keyField])}
                name={asStr(form[config.displayField])}
                accent={/^#[0-9a-fA-F]{6}$/.test(asStr(form['compBackgndColor'])) ? asStr(form['compBackgndColor']) : ACCENT}
              />
            </div>
          </div>
        ) : (
          formBody
        )}

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={() => navigate(backTo)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white transition-all">Cancel</button>
          <button onClick={submit} disabled={saving || loading} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60 transition-all" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {isEdit ? 'Save Changes' : `Create ${config.title}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Company revenue panel ─────────────────────────
// Sample figures for now (deterministic per company code) — swap for a real
// finance endpoint (e.g. GET /api/master/company/{code}/revenue) later.
function RevenuePanel({ compCode, name, accent }: { compCode: string; name: string; accent: string }) {
  const data = useMemo(() => buildRevenue(compCode), [compCode]);
  const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : `${n}`;
  const up = data.yoyPct >= 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">Revenue</h3>
          <p className="text-xs text-slate-400 truncate">{name || compCode}</p>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-600 border border-amber-100">Sample</span>
      </div>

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

// ───────────────────────── Table cell ─────────────────────────
function Cell({ row, field, kind, isKey }: { row: MasterRow; field: string; kind?: string; isKey?: boolean }) {
  const v = row[field];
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
  f, value, disabled, invalid, onChange, labelCls, fieldCls,
}: {
  f: MasterFieldConfig;
  value: unknown;
  disabled: boolean;
  invalid: boolean;
  onChange: (v: unknown) => void;
  labelCls: string;
  fieldCls: string;
}) {
  const label = (
    <label className={labelCls}>
      {f.label}{f.required && ' *'}
      {f.description && <span className="ml-1.5 font-normal text-slate-400 normal-case">— {f.description}</span>}
    </label>
  );

  if (f.type === 'toggle') {
    const on = value === true;
    return (
      <button
        type="button"
        onClick={() => onChange(!on)}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${on ? 'border-[#6a96f7]/50 bg-[#6a96f7]/[0.05]' : 'border-slate-200 bg-slate-50/40 hover:bg-slate-50'}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-slate-700">{f.label}</span>
          {f.description && <span className="block text-xs text-slate-400 mt-0.5">{f.description}</span>}
        </span>
        <span className={`shrink-0 w-9 h-5 rounded-full transition-colors relative ${on ? '' : 'bg-slate-300'}`} style={on ? { background: ACCENT } : undefined}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-4' : 'left-0.5'}`} />
        </span>
      </button>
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
            options={(f.options ?? []).map(o => ({ value: o.value, label: o.label }))}
            placeholder={f.placeholder ?? 'Select…'}
            emptyText="No options"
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
          className={`${fieldCls} min-h-[70px] resize-y`} value={asStr(value)} maxLength={f.maxLength} placeholder={f.placeholder}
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
