import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2, Check, ChevronDown, Loader2, Search, X, ShieldCheck, MapPin, Hash,
} from 'lucide-react';
import {
  fetchMyCompanies, selectCompany, getActiveCompCode, companyColor, type Company,
} from '../lib/companies';
import { describeDirty } from '../lib/dirtyTracker';

interface Props {
  /** Called after the company (and its token) changed, so the shell can reload. */
  onSwitched: (c: Company) => void;
  collapsed?: boolean;
}

/** Initials for the company badge, e.g. "New Retail" → "NR". */
const initials = (c: Company) =>
  (c.shortName || c.name).split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

export default function CompanySwitcher({ onSwitched, collapsed = false }: Props) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [active, setActive] = useState<string | null>(getActiveCompCode());
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState<string | null>(null);
  /** True until a company has been chosen — the picker can't be dismissed. */
  const [mustChoose, setMustChoose] = useState(false);
  const [query, setQuery] = useState('');
  const [err, setErr] = useState('');

  const activeCompany = useMemo(
    () => companies.find(c => c.compCode === active) ?? null,
    [companies, active],
  );

  const apply = useCallback((c: Company) => {
    // Theme the whole app to the active company — the strongest signal of
    // "which company am I in?", and something most ERPs don't do.
    document.documentElement.style.setProperty('--company-accent', companyColor(c));
  }, []);

  // Load the user's companies. Nothing is auto-selected: if the token carries no
  // company yet (i.e. straight after login), the picker opens and must be answered.
  useEffect(() => {
    let cancelled = false;
    fetchMyCompanies()
      .then(({ active: serverActive, companies: list }) => {
        if (cancelled) return;
        setCompanies(list);

        const current = serverActive ?? getActiveCompCode();
        const valid = current && list.some(c => c.compCode === current) ? current : null;

        if (valid) {
          setActive(valid);
          apply(list.find(x => x.compCode === valid)!);
        } else if (list.length > 0) {
          setMustChoose(true);   // no company on the token — force an explicit pick
          setOpen(true);
        }
      })
      .catch(e => !cancelled && setErr((e as Error).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = async (c: Company) => {
    if (c.compCode === active) { setOpen(false); return; }
    // Any open tab has unsaved edits → confirm before we drop them.
    const dirty = describeDirty();
    if (dirty) {
      const ok = window.confirm(
        `You have unsaved changes in:\n• ${dirty}\n\n` +
        `Switching to ${c.name} will close every open tab and discard these changes.\nContinue?`,
      );
      if (!ok) return;
    }
    setSwitching(c.compCode); setErr('');
    try {
      await selectCompany(c.compCode);   // re-issues the company-scoped token
      setActive(c.compCode);
      apply(c);
      setMustChoose(false);
      setOpen(false);
      onSwitched(c);                     // shell reloads company-scoped menus + closes tabs
    } catch (e) { setErr((e as Error).message); }
    finally { setSwitching(null); }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.compCode.toLowerCase().includes(q) ||
      (c.shortName ?? '').toLowerCase().includes(q));
  }, [companies, query]);

  if (loading) {
    return <div className="flex items-center gap-2 px-3 py-1.5 text-slate-400"><Loader2 size={14} className="animate-spin" /></div>;
  }
  if (companies.length === 0) return null;

  const accent = activeCompany ? companyColor(activeCompany) : '#64748b';
  const single = companies.length === 1;

  return (
    <>
      {/* ── Active company pill ── */}
      <button
        onClick={() => !single && setOpen(true)}
        disabled={single}
        title={activeCompany ? `${activeCompany.name} (${activeCompany.compCode})` : 'Select company'}
        className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl border transition-all ${
          single ? 'cursor-default' : 'hover:shadow-sm'
        }`}
        style={{ background: `${accent}12`, borderColor: `${accent}40` }}
      >
        <span className="h-7 w-7 rounded-lg flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-sm"
          style={{ background: accent }}>
          {activeCompany ? initials(activeCompany) : <Building2 size={13} />}
        </span>
        {!collapsed && (
          <span className="min-w-0 flex-1 text-left leading-tight">
            <span className="block text-[13px] font-medium text-slate-800 truncate">
              {activeCompany?.name || 'Select company'}
            </span>
            <span className="block text-xs font-mono font-medium" style={{ color: accent }}>
              {activeCompany?.compCode}
            </span>
          </span>
        )}
        {!single && !collapsed && <ChevronDown size={14} className="shrink-0" style={{ color: accent }} />}
      </button>

      {/* ── Switcher ──
          Rendered through a portal: the app header uses backdrop-blur, which
          creates a stacking context that would otherwise trap this overlay
          behind the page content. */}
      {open && createPortal(
        <div className="fixed inset-0 z-[90] bg-slate-900/40 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
          onClick={() => !mustChoose && setOpen(false)}>
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
            onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3 shrink-0">
              <span className="h-9 w-9 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: accent }}>
                <Building2 size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-slate-800">
                  {mustChoose ? 'Choose your company' : 'Switch Company'}
                </h2>
                <p className="text-xs text-slate-400">
                  {mustChoose
                    ? 'Select the company you want to work in to continue.'
                    : 'Menus and data change to match the company you pick.'}
                </p>
              </div>
              {/* No escape hatch until a company is chosen. */}
              {!mustChoose && (
                <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={18} /></button>
              )}
            </div>

            {companies.length > 6 && (
              <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 shrink-0">
                <Search size={14} className="text-slate-400 shrink-0" />
                <input autoFocus value={query} onChange={e => setQuery(e.target.value)}
                  placeholder="Search companies…"
                  className="w-full text-sm outline-none placeholder:text-slate-400" />
              </div>
            )}

            {err && <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{err}</div>}

            {/* Company cards */}
            <div className="flex-1 overflow-auto p-4">
              {filtered.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-10">No company matches “{query}”</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filtered.map(c => {
                    const col = companyColor(c);
                    const isActive = c.compCode === active;
                    const busy = switching === c.compCode;
                    return (
                      <button key={c.compCode} onClick={() => choose(c)} disabled={!!switching}
                        className={`relative text-left p-3.5 rounded-xl border-2 transition-all disabled:opacity-60 ${
                          isActive ? 'shadow-md' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                        }`}
                        style={isActive ? { borderColor: col, background: `${col}0A` } : undefined}>
                        {/* colour spine */}
                        <span className="absolute left-0 top-3 bottom-3 w-1 rounded-full" style={{ background: col }} />

                        <div className="flex items-start gap-3 pl-2">
                          <span className="h-10 w-10 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm"
                            style={{ background: col }}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : initials(c)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-800 truncate">{c.name}</span>
                              {isActive && <Check size={14} style={{ color: col }} className="shrink-0" />}
                            </div>
                            {/* Short name is the secondary line; hidden when it
                                would just repeat the full name above. */}
                            {c.shortName && c.shortName !== c.name && (
                              <p className="text-xs text-slate-500 truncate">{c.shortName}</p>
                            )}
                            {c.nameAr && <p className="text-xs text-slate-400 truncate" dir="rtl">{c.nameAr}</p>}

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400">
                                <Hash size={9} />{c.compCode}
                              </span>
                              {c.vatNo && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 truncate">
                                  <ShieldCheck size={9} />VAT {c.vatNo}
                                </span>
                              )}
                            </div>
                            {c.address && (
                              <p className="inline-flex items-start gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                <MapPin size={9} className="mt-0.5 shrink-0" />{c.address}
                              </p>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/60 text-[11px] text-slate-400 shrink-0">
              {companies.length} compan{companies.length === 1 ? 'y' : 'ies'} available to you
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
