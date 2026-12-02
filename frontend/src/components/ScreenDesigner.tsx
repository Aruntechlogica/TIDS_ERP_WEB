// Screen Designer (SuperAdmin) — change any metadata screen from the database without code:
// labels (EN/AR), field order, widgets, sections, required/read-only/hidden, list columns,
// per-company / group / menu variants, menu links; then Validate → Publish, or roll back.
// Edits are DRAFT rows in the UI_* tables; users keep seeing the published version until
// Publish. See docs/METADATA_UI_PLAN.md.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTab } from '../lib/tabContext';
import {
  AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, History, Layers,
  Calculator, Database, FileText, LayoutTemplate, Link2, ListTree, Loader2, MousePointerClick, Pencil, Plus, RefreshCw, Rocket, Save, Search, Settings2, ShieldCheck, Shuffle, Table2, Trash2, Undo2, Wand2, X, Zap,
} from 'lucide-react';
import {
  KEYS, deleteRow, findMenus, getDraft, history, listScreens, publish, rollback, saveRow, validate,
  manageTemplates, screensBehind, type BehindScreen, type Draft, type Row, type ScreenSummary, type Version,
} from '../lib/ui/designer';
import { ICON_NAMES } from '../lib/menuIcons';
import { PANELS } from '../lib/ui/panels';
import ScreenWizard from './ScreenWizard';
import ScreenBuilder from './ScreenBuilder';
import { ReviewDialog, SaveTemplateDialog, TemplatesManager } from './builder/templates';
import { TotalsCardDialog } from './builder/totals';
import { BehavioursTab } from './builder/behaviours';
import { ActionsTab } from './builder/actions';
import { MastersFromTables } from './builder/masters';
import { ListsTab } from './builder/lookups';
import { chainProblems } from './builder/lookupDeps';

const ACCENT = '#2a54c0';

/** The screens list is grouped: documents are designed differently from masters. */
const GROUPS: { id: 'DOCUMENT' | 'OTHER'; label: string; icon: ReactNode }[] = [
  { id: 'DOCUMENT', label: 'Documents', icon: <FileText size={11} /> },
  { id: 'OTHER', label: 'Masters & lists', icon: <Database size={11} /> },
];
const GRADIENT = 'linear-gradient(135deg, #6a96f7, #2a54c0)';
const WIDGETS = ['text', 'number', 'money', 'qty', 'date', 'datetime', 'toggle', 'select', 'lookup', 'textarea', 'color', 'display'];
const JSON_COLS = new Set(['FLD_DEFAULT', 'FLD_OPTIONS', 'FLD_LOOKUP_DEPS', 'FLD_LOOKUP_FILL', 'FLD_VISIBLE_RULE', 'FLD_READONLY_RULE', 'FLD_REQUIRED_RULE', 'FLD_CALC', 'SEC_VISIBLE_RULE', 'OVR_PROPS', 'MS_PARAMS', 'LKP_FILTER', 'SCR_BEHAVIOURS', 'SRC_FILTER', 'ACT_PARAMS', 'ACT_ENABLE_RULE']);

const str = (v: unknown) => (v == null ? '' : String(v));
const yes = (v: unknown) => v === 'Y';
const keyOf = (table: string, row: Row) => `${table}|${KEYS[table].map(k => str(row[k])).join('|')}`;
const camel = (col: string) => col.toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const guessLabel = (col: string) => col.split('_').slice(1).join(' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) || col;

const input = 'w-full px-2.5 py-2 text-[13px] rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/15 transition-all disabled:bg-slate-50 disabled:text-slate-400';
const th = 'text-left font-medium px-4 py-3 whitespace-nowrap';

// ═════════════════════════════ Page ═════════════════════════════
export default function ScreenDesigner() {
  const { scr } = useParams();
  const navigate = useNavigate();
  const [screens, setScreens] = useState<ScreenSummary[] | null>(null);
  const [filter, setFilter] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showMasters, setShowMasters] = useState(false);
  const [behind, setBehind] = useState<BehindScreen[]>([]);
  // Picking a screen folds the list away; the rail button brings it back.
  const [listOpen, setListOpen] = useState(!scr);
  useEffect(() => setListOpen(!scr), [scr]);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = useCallback((kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3500); }, []);

  const reload = useCallback(() => {
    listScreens().then(setScreens).catch(e => flash('err', (e as Error).message));
    screensBehind().then(setBehind).catch(() => setBehind([]));
  }, [flash]);
  useEffect(reload, [reload]);

  const shown = (screens ?? []).filter(s => !filter || `${s.id} ${s.title}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="flex h-full gap-5 min-h-0">
      {/* Below lg the list and the editor take turns: an open screen gets the full width. */}
      {scr && !listOpen && (
        <button onClick={() => setListOpen(true)} title="Show screens" className="hidden lg:flex shrink-0 w-10 flex-col items-center gap-2 py-3 bg-white rounded-2xl border border-slate-200/70 text-slate-500 hover:text-[#2a54c0]">
          <ChevronRight size={16} /><span className="text-xs font-medium [writing-mode:vertical-rl]">Screens</span>
        </button>
      )}
      <aside className={`${scr ? (listOpen ? 'hidden lg:flex' : 'hidden') : 'flex w-full'} lg:w-72 shrink-0 flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden`}>
        <div className="px-4 pt-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0" style={{ background: GRADIENT }}><Layers size={16} /></span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-800 leading-tight">Screens</h3>
              <p className="text-[11px] text-slate-400 leading-tight">{screens ? `${screens.length} in this database` : 'Loading…'}</p>
            </div>
            {scr && <button onClick={() => setListOpen(false)} title="Hide the list" className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-[#2a54c0] hover:bg-slate-50"><ChevronLeft size={16} /></button>}
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button onClick={() => setShowNew(true)} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white shadow-sm hover:opacity-95" style={{ background: GRADIENT }}>
              <Wand2 size={13} /> New screen
            </button>
            <button onClick={() => setShowTemplates(true)} title="Templates" className="p-2 rounded-lg text-slate-500 border border-slate-200 hover:text-[#2a54c0] hover:border-[#6a96f7]/60"><LayoutTemplate size={15} /></button>
            <button onClick={() => setShowMasters(true)} title="Masters from tables — every master menu without a screen" className="p-2 rounded-lg text-slate-500 border border-slate-200 hover:text-[#2a54c0] hover:border-[#6a96f7]/60"><Table2 size={15} /></button>
          </div>
          <div className="relative mt-2">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Find a screen…" className={`${input} pl-7 py-1.5`} />
          </div>
        </div>
        <div className="flex-1 overflow-auto p-2 space-y-3">
          {!screens && <div className="py-8 flex justify-center text-slate-300"><Loader2 size={18} className="animate-spin" /></div>}
          {screens && shown.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-8">No screen matches “{filter}”.</p>
          )}
          {/* Documents first, then masters: the two kinds are designed and thought about differently. */}
          {GROUPS.map(g => {
            const rows = shown.filter(s => (g.id === 'DOCUMENT' ? s.kind === 'DOCUMENT' : s.kind !== 'DOCUMENT'));
            if (rows.length === 0) return null;
            return (
              <div key={g.id}>
                <div className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {g.icon}{g.label}<span className="text-slate-300">{rows.length}</span>
                </div>
                <div className="space-y-0.5">
                  {rows.map(s => {
                    const on = s.id === scr;
                    return (
                      <button key={s.id} onClick={() => navigate(`/admin/screens/${s.id}`)}
                        className={`group w-full text-left px-2.5 py-2 rounded-lg border transition-all ${on
                          ? 'border-[#6a96f7]/60 bg-[#6a96f7]/[0.08] shadow-[0_1px_4px_rgba(42,84,192,0.10)]'
                          : 'border-transparent hover:border-slate-200 hover:bg-slate-50'}`}>
                        <div className="flex items-center gap-2">
                          <span className={`h-6 w-6 shrink-0 rounded-md flex items-center justify-center ${on ? 'text-white' : 'text-slate-400 bg-slate-100 group-hover:text-[#2a54c0]'}`}
                            style={on ? { background: GRADIENT } : undefined}>
                            {s.kind === 'DOCUMENT' ? <FileText size={13} /> : <Database size={13} />}
                          </span>
                          <span className={`text-[13px] truncate flex-1 ${on ? 'font-semibold text-[#2a54c0]' : 'text-slate-700'}`}>{s.title}</span>
                          {behind.some(b => b.SCR_ID === s.id) && <span title="Its template has changed — review" className="h-2 w-2 shrink-0 rounded-full bg-violet-500" />}
                          {s.activeVersion
                            ? <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-100">v{s.activeVersion}</span>
                            : <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-100">draft</span>}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono truncate pl-8">{s.id}{s.frozen ? ' · switched off' : ''}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      <main className={`${scr ? 'block' : 'hidden lg:block'} flex-1 min-w-0 min-h-0`}>
        {scr
          ? <ScreenEditor key={scr} id={scr} flash={flash} onChanged={reload} behind={behind.find(b => b.SCR_ID === scr)} />
          : (
            <div className="h-full overflow-auto bg-white rounded-2xl border border-slate-200/70">
              <div className="max-w-2xl mx-auto px-6 py-12 text-center">
                <div className="h-14 w-14 mx-auto rounded-2xl flex items-center justify-center text-white shadow-lg shadow-[#2a54c0]/20" style={{ background: GRADIENT }}><Layers size={26} /></div>
                <h2 className="text-xl font-bold text-slate-800 mt-4">Screen Designer</h2>
                <p className="text-sm text-slate-500 mt-1.5">Build and change the ERP's screens from the database — no code, no deployment. Nothing reaches users until you publish.</p>
                <button onClick={() => setShowNew(true)} className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-md hover:opacity-95" style={{ background: GRADIENT }}>
                  <Wand2 size={15} /> New screen
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-10 text-left">
                  {[
                    { icon: <LayoutTemplate size={16} />, title: 'Start from a template', body: 'Master, Transaction or an Items grid — the fields are matched to your tables for you.' },
                    { icon: <Pencil size={16} />, title: 'Design it visually', body: 'Drag columns onto the form, set the type and rules in plain questions, preview the real screen.' },
                    { icon: <Zap size={16} />, title: 'Switch on the logic', body: 'Document numbering, line calculation, tax and reference documents — mapped, not coded.' },
                  ].map(c => (
                    <div key={c.title} className="rounded-xl border border-slate-200 p-4">
                      <span className="h-8 w-8 rounded-lg flex items-center justify-center text-[#2a54c0] bg-[#6a96f7]/10">{c.icon}</span>
                      <p className="text-[13px] font-semibold text-slate-800 mt-2.5">{c.title}</p>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{c.body}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mt-8">Pick a screen on the left to change it.</p>
              </div>
            </div>
          )}
      </main>

      {showNew && <ScreenWizard onClose={() => setShowNew(false)} onCreated={(id, grid) => {
        setShowNew(false); reload(); navigate(`/admin/screens/${id}`);
        flash('ok', grid ? `Grid added to '${id}' — review it, then publish.` : `Screen '${id}' created — review it, then publish.`);
      }} />}
      {showTemplates && <TemplatesManager flash={flash} onClose={() => { setShowTemplates(false); reload(); }} />}
      {showMasters && <MastersFromTables onClose={() => setShowMasters(false)} onDone={reload} />}
      {toast && <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white max-w-md ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>{toast.msg}</div>}
    </div>
  );
}

// ═════════════════════════════ Editor ═════════════════════════════
type Tab = 'builder' | 'lists' | 'behaviours' | 'actions' | 'fields' | 'layout' | 'variants' | 'menus' | 'settings' | 'history';
type Change = { table: string; row: Row; isNew?: boolean; changed: Set<string> };

function ScreenEditor({ id, flash, onChanged, behind }: { id: string; flash: (k: 'ok' | 'err', m: string) => void; onChanged: () => void; behind?: BehindScreen }) {
  const navigate = useNavigate();
  const { active: tabActive } = useTab();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('builder');
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const [issues, setIssues] = useState<{ errors: string[]; warnings: string[] } | null>(null);
  const [busy, setBusy] = useState<'' | 'save' | 'validate' | 'publish'>('');
  const [note, setNote] = useState<string | null>(null);   // non-null = publish box open
  const [saveTpl, setSaveTpl] = useState<{ linked: { id: string; name: string; version: number } | null } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [totals, setTotals] = useState(false);
  const [focus, setFocus] = useState<(ProblemTarget & { n: number }) | null>(null);
  const focusN = useRef(0);
  /** Open "Save as template", offering to update the saved template this screen is linked to. */
  const openSaveTemplate = async () => {
    const tid = str(draft?.screen.SCR_TEMPLATE_ID);
    const t = tid ? (await manageTemplates().catch(() => [])).find(x => x.TPL_ID === tid && x.TPL_SYSTEM === 'N') : undefined;
    setSaveTpl({ linked: t ? { id: t.TPL_ID, name: t.TPL_NAME_EN, version: t.TPL_VERSION } : null });
  };

  const load = useCallback(async () => {
    try { setDraft(await getDraft(id)); setChanges({}); setError(''); }
    catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const dirty = Object.keys(changes).length;

  // Unsaved work is only in this browser tab: warn before the tab closes or reloads.
  useEffect(() => {
    if (dirty === 0) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** Throw away every unsaved change and show the draft as it is stored. */
  const discard = () => {
    if (!window.confirm(`Throw away ${dirty} unsaved change${dirty === 1 ? '' : 's'}? The screen goes back to the last saved draft.`)) return;
    void load();
  };

  /** Edit one cell of a draft row: update what's on screen and remember it for Save. */
  // Functional updates, so two cells of one row changed in the same click both stick.
  const edit = (table: string, row: Row, col: string, value: unknown) => {
    const k = keyOf(table, row);
    setDraft(d => d && updateRow(d, table, k, r => ({ ...r, [col]: value })));
    setChanges(c => {
      const prev = c[k];
      const changed = new Set(prev?.changed ?? []); changed.add(col);
      return { ...c, [k]: { table, row: { ...(prev?.row ?? row), [col]: value }, isNew: prev?.isNew, changed } };
    });
  };

  /** Add a brand-new draft row (saved with the others). */
  const add = (table: string, row: Row) => {
    setDraft(d => d && addRow(d, table, row));
    setChanges(c => ({ ...c, [keyOf(table, row)]: { table, row, isNew: true, changed: new Set(Object.keys(row)) } }));
  };

  const remove = async (table: string, row: Row, label: string) => {
    const k = keyOf(table, row);
    if (changes[k]?.isNew) {   // never saved: just forget it
      setDraft(d => d && dropRow(d, table, row));
      setChanges(c => { const n = { ...c }; delete n[k]; return n; });
      return;
    }
    if (!window.confirm(`Remove ${label}? It disappears from the screen when you next publish.`)) return;
    try {
      await deleteRow(table, Object.fromEntries(KEYS[table].map(c => [c, row[c]])));
      flash('ok', `${label} removed from the draft.`);
      await load();
    } catch (e) { flash('err', (e as Error).message); }
  };

  /** Several rows after one question (a tab with its sections): unsaved ones are just forgotten. */
  const removeAll = async (rows: { table: string; row: Row }[], label: string) => {
    const saved = rows.filter(x => !changes[keyOf(x.table, x.row)]?.isNew);
    if (saved.length && !window.confirm(`Remove ${label}? It disappears from the screen when you next publish.`)) return;
    for (const x of rows.filter(x => changes[keyOf(x.table, x.row)]?.isNew)) {
      setDraft(d => d && dropRow(d, x.table, x.row));
      setChanges(c => { const n = { ...c }; delete n[keyOf(x.table, x.row)]; return n; });
    }
    if (!saved.length) return;
    try {
      for (const x of saved) await deleteRow(x.table, Object.fromEntries(KEYS[x.table].map(c => [c, x.row[c]])));
      flash('ok', `${label} removed from the draft.`);
      await load();
    } catch (e) { flash('err', (e as Error).message); await load(); }
  };

  const save = async (): Promise<boolean> => {
    // Catch broken JSON here, with the field named, rather than as a database error.
    for (const ch of Object.values(changes))
      for (const col of ch.changed)
        if (JSON_COLS.has(col) && str(ch.row[col]).trim()) {
          try { JSON.parse(str(ch.row[col])); } catch { flash('err', `${col.replace(/_/g, ' ').toLowerCase()} is not valid JSON.`); return false; }
        }
    setBusy('save');
    try {
      const ordered = Object.values(changes).map((ch, i) => ({ ch, i }))
        .sort((a, b) => (SAVE_ORDER[a.ch.table] ?? 9) - (SAVE_ORDER[b.ch.table] ?? 9) || a.i - b.i).map(x => x.ch);
      for (const ch of ordered) {
        const keys = KEYS[ch.table].filter(k => ch.row[k] !== undefined && ch.row[k] !== null && !(ch.table === 'UI_OVERRIDE' && ch.isNew));
        const cols = ch.isNew ? Object.keys(ch.row).filter(c => !c.startsWith('_')) : [...keys, ...ch.changed];
        await saveRow(ch.table, Object.fromEntries([...new Set(cols)].filter(c => !(ch.table === 'UI_OVERRIDE' && ch.isNew && c === 'OVR_SYS_ID')).map(c => [c, ch.row[c] ?? null])));
      }
      flash('ok', `Saved ${dirty} change${dirty === 1 ? '' : 's'} to the draft.`);
      await load();
      onChanged();
      void runValidate(true);
      return true;
    } catch (e) { flash('err', (e as Error).message); return false; }
    finally { setBusy(''); }
  };

  const runValidate = async (quiet = false) => {
    if (!quiet) setBusy('validate');
    try {
      const r = await validate(id);
      setIssues({ errors: r.errors ?? [], warnings: r.warnings ?? [] });
      if (!quiet) flash(r.errors?.length ? 'err' : 'ok', r.errors?.length ? `${r.errors.length} problem(s) must be fixed before publishing.` : 'Draft is valid — ready to publish.');
    } catch (e) { if (!quiet) flash('err', (e as Error).message); }
    finally { if (!quiet) setBusy(''); }
  };

  const doPublish = async () => {
    if (dirty && !(await save())) return;
    setBusy('publish');
    try {
      const r = await publish(id, note ?? '');
      setIssues({ errors: r.errors, warnings: r.warnings });
      if (r.status === 'invalid') flash('err', `Not published — ${r.errors.length} problem(s) to fix.`);
      else flash('ok', r.status === 'unchanged' ? `Nothing changed since v${r.version}.` : `Published v${r.version} — users see it within ~15 seconds.`);
      setNote(null);
      await load();
      onChanged();
    } catch (e) { flash('err', (e as Error).message); }
    finally { setBusy(''); }
  };

  /** A problem names what it is about ("field 'items.piQty'"); send the user straight there. */
  const jumpTo = (target: ProblemTarget) => {
    if (target.what === 'behaviour') { setTab('behaviours'); return; }
    setTab('builder');
    setFocus({ ...target, n: focusN.current++ });
  };

  // Ctrl+S / ⌘S saves the draft, as in every editor — while the designer's tab is in front.
  useEffect(() => {
    if (!tabActive) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty && !busy) void save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (error) return <Card><div className="p-8 text-center text-sm text-red-600">{error}</div></Card>;
  if (!draft) return <Card><div className="h-full flex items-center justify-center text-slate-300"><Loader2 size={20} className="animate-spin" /></div></Card>;

  const s = draft.screen;
  // The totals card totals a grid, and a screen has only one card: the section that sits on no tab.
  const canAddCard = draft.sources.some(x => str(x.SRC_ROLE) !== 'MAIN')
    && !draft.sections.some(x => str(x.SEC_KIND) === 'SECTION' && !x.SEC_PARENT_ID && !x.SEC_SRC && !x.SEC_COMPONENT);
  const tabs: { id: Tab; label: string; icon: ReactNode; count?: number }[] = [
    { id: 'builder', label: 'Builder', icon: <LayoutTemplate size={14} /> },
    // Count = problems when there are any (a list nothing feeds is always empty), else the lists in use.
    { id: 'lists', label: 'Lists', icon: <ListTree size={14} />, count: (() => {
      const problems = draft.sources.reduce((n, s) => n + chainProblems(draft.fields.filter(f => f.FLD_SRC === s.SRC_ID), draft.lookups).length, 0);
      return problems || new Set(draft.fields.map(f => str(f.FLD_LOOKUP)).filter(Boolean)).size;
    })() },
    { id: 'actions', label: 'Buttons', icon: <MousePointerClick size={14} />, count: draft.actions.length },
    { id: 'behaviours', label: 'Behaviours', icon: <Zap size={14} />, count: (() => { try { return (JSON.parse(str(draft.screen.SCR_BEHAVIOURS) || '[]') as unknown[]).length; } catch { return 0; } })() },
    { id: 'fields', label: 'Fields', icon: <Table2 size={14} />, count: draft.fields.length },
    { id: 'layout', label: 'Layout', icon: <Layers size={14} />, count: draft.sections.length },
    { id: 'variants', label: 'Variants', icon: <Shuffle size={14} />, count: draft.overrides.length },
    { id: 'menus', label: 'Menus', icon: <Link2 size={14} />, count: draft.menus.length },
    { id: 'settings', label: 'Settings', icon: <Settings2 size={14} /> },
    { id: 'history', label: 'History', icon: <History size={14} /> },
  ];

  return (
    <Card>
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2 px-6 py-4 border-b border-slate-100">
        <Link to="/admin/screens" title="All screens" className="lg:hidden h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500"><ChevronLeft size={16} /></Link>
        <span className="h-10 w-10 shrink-0 rounded-xl hidden sm:flex items-center justify-center text-white shadow-sm" style={{ background: GRADIENT }}>
          {str(s.SCR_KIND) === 'DOCUMENT' ? <FileText size={18} /> : <Database size={18} />}
        </span>
        <div className="min-w-[12rem] flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base font-semibold text-slate-800 truncate">{str(s.SCR_TITLE_EN)}</h1>
            {draft.published
              ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">Live v{draft.published.PUB_VERSION}</span>
              : <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100">Not published</span>}
            {dirty > 0 && <span className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-[#2a54c0] border border-blue-100"><span className="h-1.5 w-1.5 rounded-full bg-[#2a54c0]" />{dirty} unsaved</span>}
            {!!s.SCR_TEMPLATE_ID && <span title="The template this screen was built from" className="text-[11px] px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-100">{str(s.SCR_TEMPLATE_ID)} v{str(s.SCR_TEMPLATE_VER)}</span>}
          </div>
          <p className="text-xs text-slate-400 font-mono truncate">{id} · {draft.sources.map(x => str(x.SRC_TABLE)).join(', ')}</p>
        </div>
        {draft.published && (
          <Link to={`/ui/${id}`} target="_blank" className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-slate-600 border border-slate-200 hover:bg-slate-50"><ExternalLink size={14} /> Open</Link>
        )}
        {canAddCard && (
          <button onClick={() => setTotals(true)} disabled={!!busy} title="Add the totals card: a row per amount, totalled from the items grid"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-50">
            <Calculator size={14} /> Totals card
          </button>
        )}
        <button onClick={openSaveTemplate} disabled={!!busy} title="Save this screen as a reusable template" className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-50">
          <LayoutTemplate size={14} /> Save as template
        </button>
        <button onClick={() => runValidate()} disabled={!!busy} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-50">
          {busy === 'validate' ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Validate
        </button>
        {dirty > 0 && (
          <>
            <button onClick={discard} disabled={!!busy} title="Throw away the unsaved changes" className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-50">
              <Undo2 size={14} /> Discard
            </button>
            <button onClick={save} disabled={!!busy} title="Save the draft (Ctrl+S)" className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#2a54c0] border border-[#6a96f7]/60 bg-[#6a96f7]/[0.06] hover:bg-[#6a96f7]/10 disabled:opacity-50">
              {busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save {dirty}
            </button>
          </>
        )}
        <button onClick={() => setNote(n => (n === null ? '' : null))} disabled={!!busy} className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-50" style={{ background: GRADIENT }}>
          {busy === 'publish' ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} Publish
        </button>
      </div>

      {note !== null && (
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-slate-100 bg-slate-50/70">
          <span className="text-xs text-slate-500 shrink-0">What changed?</span>
          <input autoFocus value={note} onChange={e => setNote(e.target.value)} onKeyDown={e => e.key === 'Enter' && doPublish()} placeholder="e.g. Renamed Customer to Client for group ASIF" className={input} maxLength={250} />
          <button onClick={doPublish} className="shrink-0 px-3 py-1.5 rounded-md text-xs font-medium text-white" style={{ background: GRADIENT }}>{dirty ? 'Save & publish' : 'Publish'}</button>
          <button onClick={() => setNote(null)} className="shrink-0 p-1.5 text-slate-400 hover:text-slate-600"><X size={14} /></button>
        </div>
      )}

      {behind && (
        <div className="flex items-center gap-3 px-6 py-2.5 border-b border-violet-100 bg-violet-50/70 text-sm text-violet-800">
          <RefreshCw size={14} className="shrink-0" />
          <span>The <b>{behind.TPL_NAME_EN}</b> template has changed (this screen: v{behind.SCR_TEMPLATE_VER ?? 0}, template: v{behind.TPL_VERSION}).</span>
          <button onClick={() => setReviewing(true)} className="ml-auto shrink-0 px-3 py-1.5 rounded-md text-xs font-medium text-white" style={{ background: GRADIENT }}>Review changes</button>
        </div>
      )}

      {issues && (issues.errors.length > 0 || issues.warnings.length > 0) && (
        <div className="px-5 py-2.5 border-b border-slate-100 max-h-36 overflow-auto text-xs space-y-1">
          {issues.errors.map((e, i) => <Problem key={`e${i}`} text={e} kind="error" onGo={jumpTo} />)}
          {issues.warnings.map((w, i) => <Problem key={`w${i}`} text={w} kind="warning" onGo={jumpTo} />)}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 px-4 border-b border-slate-100 overflow-x-auto">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`group flex items-center gap-1.5 px-3 py-2.5 text-sm whitespace-nowrap border-b-2 -mb-px transition-colors ${tab === t.id ? 'border-[#2a54c0] text-[#2a54c0] font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-200'}`}>
            {t.icon}{t.label}
            {t.count !== undefined && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${tab === t.id ? 'bg-[#6a96f7]/15 text-[#2a54c0]' : 'bg-slate-100 text-slate-500'}`}>{t.count}</span>
            )}
          </button>
        ))}
      </div>

      <div className={`flex-1 min-h-0 ${tab === 'builder' ? 'flex flex-col' : 'overflow-auto'}`}>
        {tab === 'builder' && <ScreenBuilder draft={draft} id={id} edit={edit} add={add} remove={remove} removeAll={removeAll} save={save} dirty={dirty} focus={focus} onAdvanced={() => setTab('fields')} />}
        {tab === 'lists' && <ListsTab draft={draft} edit={edit} />}
        {tab === 'actions' && <ActionsTab draft={draft} id={id} edit={edit} add={add} remove={remove} />}
        {tab === 'behaviours' && <BehavioursTab draft={draft} id={id} edit={edit} add={add} />}
        {tab === 'fields' && <FieldsTab draft={draft} id={id} edit={edit} add={add} remove={remove} />}
        {tab === 'layout' && <LayoutTab draft={draft} id={id} edit={edit} add={add} remove={remove} />}
        {tab === 'variants' && <VariantsTab draft={draft} id={id} edit={edit} add={add} remove={remove} />}
        {tab === 'menus' && <MenusTab draft={draft} id={id} edit={edit} remove={remove} flash={flash} reload={load} />}
        {tab === 'settings' && <SettingsTab draft={draft} edit={edit} onDelete={async () => {
          if (!window.confirm(`Delete screen '${id}'? It is unpublished at once (its menus go back to the old screens); publish history is kept.`)) return;
          try { await deleteRow('UI_SCREEN', { SCR_ID: id }); onChanged(); flash('ok', `Screen '${id}' deleted.`); navigate('/admin/screens'); }
          catch (e) { flash('err', (e as Error).message); }
        }} />}
        {tab === 'history' && <HistoryTab id={id} flash={flash} onChanged={() => { load(); onChanged(); }} />}
      </div>

      {saveTpl && (
        <SaveTemplateDialog screenId={id} screenTitle={str(s.SCR_TITLE_EN)} linked={saveTpl.linked} dirty={dirty} save={save}
          onClose={() => setSaveTpl(null)}
          onSaved={(tid, ver, isNew) => {
            setSaveTpl(null);
            flash('ok', isNew ? `Saved as the template '${tid}' — it is in the New screen wizard now.` : `Template '${tid}' is now v${ver}. Screens built from it can review the changes.`);
            load(); onChanged();
          }} />
      )}
      {totals && (
        <TotalsCardDialog draft={draft} id={id} add={add} onClose={() => setTotals(false)}
          onAdded={rows => {
            setTotals(false);
            flash('ok', `Totals card added with ${rows} row${rows === 1 ? '' : 's'} — look at it in the Builder, then Save.`);
          }} />
      )}
      {reviewing && (
        <ReviewDialog screenId={id} onClose={() => setReviewing(false)}
          onApplied={(applied, skipped) => {
            setReviewing(false);
            flash(skipped.length ? 'err' : 'ok', applied
              ? `Brought in ${applied} change${applied === 1 ? '' : 's'}${skipped.length ? ` (${skipped.length} skipped)` : ''} — check them, then publish.`
              : 'Marked as up to date with the template.');
            load(); onChanged();
            if (applied) setNote('');   // open the publish box: the changes reach users when the screen is published again
          }} />
      )}
    </Card>
  );
}

type Edit = (table: string, row: Row, col: string, value: unknown) => void;
type Add = (table: string, row: Row) => void;
type Remove = (table: string, row: Row, label: string) => void;

// ── Fields ──────────────────────────────────────────────────────────────────
function FieldsTab({ draft, id, edit, add, remove }: { draft: Draft; id: string; edit: Edit; add: Add; remove: Remove }) {
  const [src, setSrc] = useState('main');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState('');
  const sections = draft.sections.filter(x => x.SEC_KIND === 'SECTION');
  const table = str(draft.sources.find(x => x.SRC_ID === src)?.SRC_TABLE);
  const rows = draft.fields.filter(f => f.FLD_SRC === src).sort((a, b) => Number(a.FLD_SEQ) - Number(b.FLD_SEQ));
  const used = new Set(rows.map(f => str(f.FLD_COLUMN)));
  const free = draft.columns.filter(c => c.TABLE_NAME === table && !used.has(c.COLUMN_NAME) && !/_(CR|UPD)_(UID|DT)$/.test(c.COLUMN_NAME));

  // Swap positions with the neighbour: both rows get each other's sequence number.
  const move = (i: number, dir: -1 | 1) => {
    const a = rows[i], b = rows[i + dir];
    if (!a || !b) return;
    const sa = Number(a.FLD_SEQ), sb = Number(b.FLD_SEQ);
    edit('UI_FIELD', a, 'FLD_SEQ', sa === sb ? sb + dir : sb);
    edit('UI_FIELD', b, 'FLD_SEQ', sa);
  };

  const addColumn = () => {
    const c = draft.columns.find(x => x.TABLE_NAME === table && x.COLUMN_NAME === adding);
    if (!c) return;
    const seq = Math.max(0, ...rows.map(r => Number(r.FLD_SEQ) || 0)) + 10;
    add('UI_FIELD', {
      FLD_SCR_ID: id, FLD_SRC: src, FLD_ID: camel(c.COLUMN_NAME), FLD_COLUMN: c.COLUMN_NAME, FLD_LABEL_EN: guessLabel(c.COLUMN_NAME),
      FLD_WIDGET: c.DATA_TYPE === 'DATE' ? 'date' : c.DATA_TYPE === 'NUMBER' ? 'number' : 'text',
      FLD_SEC: sections[0]?.SEC_ID ?? null, FLD_SEQ: seq, FLD_REQUIRED: c.NULLABLE === 'N' ? 'Y' : 'N',
    });
    setAdding('');
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-6 py-4 border-b border-slate-100">
        {draft.sources.length > 1 && (
          <select value={src} onChange={e => setSrc(e.target.value)} className={`${input} w-auto`}>
            {draft.sources.map(x => <option key={str(x.SRC_ID)} value={str(x.SRC_ID)}>{str(x.SRC_ID)} — {str(x.SRC_TABLE)}</option>)}
          </select>
        )}
        <span className="text-xs text-slate-400">Order, label, widget and behaviour of every field. Arabic labels show in the AR column.</span>
        <div className="ml-auto flex items-center gap-2">
          <select value={adding} onChange={e => setAdding(e.target.value)} className={`${input} w-56`}>
            <option value="">Add a column of {table}…</option>
            {free.map(c => <option key={c.COLUMN_NAME} value={c.COLUMN_NAME}>{c.COLUMN_NAME} ({c.DATA_TYPE.toLowerCase()})</option>)}
          </select>
          <button onClick={addColumn} disabled={!adding} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-white disabled:opacity-40" style={{ background: GRADIENT }}><Plus size={13} /> Add</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm text-[11px] uppercase tracking-wide text-slate-400">
            <tr>
              <th className={th}></th><th className={th}>Field</th><th className={th}>Label</th><th className={th}>Label (AR)</th>
              <th className={th}>Widget</th><th className={th}>Section</th>
              <th className={`${th} text-center`}>Req.</th><th className={th}>Edit</th><th className={`${th} text-center`}>Hide</th>
              <th className={`${th} text-center`}>List</th><th className={th}>List header</th><th className={`${th} text-center`}>Search</th><th className={th}></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((f, i) => {
              const k = keyOf('UI_FIELD', f);
              const set = (col: string) => (v: unknown) => edit('UI_FIELD', f, col, v);
              const frozen = yes(f.FLD_FRZ_FLAG);
              return [
                <tr key={k} className={`${frozen ? 'opacity-50' : ''} hover:bg-slate-50/60`}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <button onClick={() => move(i, -1)} disabled={i === 0} className="p-0.5 text-slate-400 hover:text-[#2a54c0] disabled:opacity-20"><ArrowUp size={13} /></button>
                    <button onClick={() => move(i, 1)} disabled={i === rows.length - 1} className="p-0.5 text-slate-400 hover:text-[#2a54c0] disabled:opacity-20"><ArrowDown size={13} /></button>
                  </td>
                  <td className="px-4 py-3 min-w-[150px]">
                    <div className="font-medium text-slate-700">{str(f.FLD_ID)}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{str(f.FLD_COLUMN) || 'virtual'}</div>
                  </td>
                  <td className="px-4 py-3 min-w-[150px]"><Text value={f.FLD_LABEL_EN} onChange={set('FLD_LABEL_EN')} /></td>
                  <td className="px-4 py-3 min-w-[140px]"><Text value={f.FLD_LABEL_AR} onChange={set('FLD_LABEL_AR')} rtl /></td>
                  <td className="px-4 py-3"><Pick value={f.FLD_WIDGET} options={WIDGETS} onChange={set('FLD_WIDGET')} /></td>
                  <td className="px-4 py-3">
                    <Pick value={f.FLD_SEC} options={['', ...sections.map(x => str(x.SEC_ID))]} labels={{ '': '—', ...Object.fromEntries(sections.map(x => [str(x.SEC_ID), str(x.SEC_TITLE_EN) || str(x.SEC_ID)])) }} onChange={v => set('FLD_SEC')(v || null)} />
                  </td>
                  <td className="px-4 py-3 text-center"><Flag value={f.FLD_REQUIRED} onChange={set('FLD_REQUIRED')} /></td>
                  <td className="px-4 py-3"><Pick value={f.FLD_READONLY} options={['N', 'NEW_ONLY', 'Y']} labels={{ N: 'always', NEW_ONLY: 'on create', Y: 'never' }} onChange={set('FLD_READONLY')} /></td>
                  <td className="px-4 py-3 text-center"><Flag value={f.FLD_HIDDEN} onChange={set('FLD_HIDDEN')} /></td>
                  <td className="px-4 py-3 text-center"><Flag value={f.FLD_IN_LIST} onChange={v => { set('FLD_IN_LIST')(v); if (v === 'Y' && !f.FLD_LIST_SEQ) set('FLD_LIST_SEQ')(Number(f.FLD_SEQ)); }} /></td>
                  <td className="px-4 py-3 min-w-[110px]"><Text value={f.FLD_LIST_LABEL_EN} onChange={set('FLD_LIST_LABEL_EN')} placeholder={yes(f.FLD_IN_LIST) ? 'same as label' : ''} disabled={!yes(f.FLD_IN_LIST)} /></td>
                  <td className="px-4 py-3 text-center"><Flag value={f.FLD_SEARCHABLE} onChange={set('FLD_SEARCHABLE')} /></td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <button onClick={() => setOpen(o => (o === k ? null : k))} title="More settings" className="p-1 text-slate-400 hover:text-[#2a54c0]">{open === k ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
                    <button onClick={() => remove('UI_FIELD', f, `field ${str(f.FLD_ID)}`)} title="Remove field" className="p-1 text-slate-400 hover:text-red-600"><Trash2 size={14} /></button>
                  </td>
                </tr>,
                open === k && (
                  <tr key={`${k}-more`} className="bg-slate-50/50">
                    <td />
                    <td colSpan={12} className="px-4 py-4">
                      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                        <Labeled label="Placeholder"><Text value={f.FLD_PLACEHOLDER_EN} onChange={set('FLD_PLACEHOLDER_EN')} /></Labeled>
                        <Labeled label="Placeholder (AR)"><Text value={f.FLD_PLACEHOLDER_AR} onChange={set('FLD_PLACEHOLDER_AR')} rtl /></Labeled>
                        <Labeled label="Help text"><Text value={f.FLD_HELP_EN} onChange={set('FLD_HELP_EN')} /></Labeled>
                        <Labeled label="Help text (AR)"><Text value={f.FLD_HELP_AR} onChange={set('FLD_HELP_AR')} rtl /></Labeled>
                        <Labeled label="Max length (blank = column)"><Text value={f.FLD_MAX_LEN} onChange={set('FLD_MAX_LEN')} /></Labeled>
                        <Labeled label="Upper-case"><Flag value={f.FLD_UPPER} onChange={set('FLD_UPPER')} /></Labeled>
                        <Labeled label="List column kind"><Pick value={f.FLD_LIST_KIND} options={['', 'text', 'flag', 'color', 'money', 'date']} onChange={v => set('FLD_LIST_KIND')(v || null)} /></Labeled>
                        <Labeled label="List: hide on small screens"><Flag value={f.FLD_SECONDARY} onChange={set('FLD_SECONDARY')} /></Labeled>
                        <Labeled label="Lookup (dropdown source)">
                          <Pick value={f.FLD_LOOKUP} options={['', ...draft.lookups.map(l => str(l.LKP_ID))]} labels={{ '': '—' }}
                            onChange={v => {
                              // Another list has other params and columns: what fed / filled from the old one goes.
                              set('FLD_LOOKUP')(v || null);
                              if (str(v) !== str(f.FLD_LOOKUP)) { set('FLD_LOOKUP_DEPS')(null); set('FLD_LOOKUP_FILL')(null); }
                            }} />
                        </Labeled>
                        <Labeled label="Copy value from field"><Text value={f.FLD_MIRROR_FROM} onChange={set('FLD_MIRROR_FROM')} placeholder="field id" /></Labeled>
                        <Labeled label="Toggle values (on,off)"><Text value={f.FLD_FLAG_VALUES} onChange={set('FLD_FLAG_VALUES')} placeholder="Y,N" /></Labeled>
                        <Labeled label="Switched off"><Flag value={f.FLD_FRZ_FLAG} onChange={set('FLD_FRZ_FLAG')} /></Labeled>
                        <Labeled label='Default — {"const":"N"} {"ctx":"compCode"} {"today":true}' wide><JsonText value={f.FLD_DEFAULT} onChange={set('FLD_DEFAULT')} /></Labeled>
                        <Labeled label='Options — [{"value":"C","en":"Cash","ar":"نقدي"}]' wide><JsonText value={f.FLD_OPTIONS} onChange={set('FLD_OPTIONS')} /></Labeled>
                        <Labeled label='Lookup deps — [{"param":"citCouCode","field":"suppCouCode"}]' wide><JsonText value={f.FLD_LOOKUP_DEPS} onChange={set('FLD_LOOKUP_DEPS')} /></Labeled>
                        <Labeled label='Lookup fill (on pick) — {"sohCustName":"CUST_NAME"}' wide><JsonText value={f.FLD_LOOKUP_FILL} onChange={set('FLD_LOOKUP_FILL')} /></Labeled>
                        <Labeled label='Show only when — {"==":[{"var":"custType"},"C"]}' wide><JsonText value={f.FLD_VISIBLE_RULE} onChange={set('FLD_VISIBLE_RULE')} /></Labeled>
                        <Labeled label="Read-only when (JSON-Logic)" wide><JsonText value={f.FLD_READONLY_RULE} onChange={set('FLD_READONLY_RULE')} /></Labeled>
                        <Labeled label="Required when (JSON-Logic)" wide><JsonText value={f.FLD_REQUIRED_RULE} onChange={set('FLD_REQUIRED_RULE')} /></Labeled>
                      </div>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Layout (sections) ───────────────────────────────────────────────────────
function LayoutTab({ draft, id, edit, add, remove }: { draft: Draft; id: string; edit: Edit; add: Add; remove: Remove }) {
  const [newId, setNewId] = useState('');
  const rows = [...draft.sections].sort((a, b) => Number(a.SEC_SEQ) - Number(b.SEC_SEQ));
  const tabs = rows.filter(x => x.SEC_KIND === 'TAB');
  return (
    <div>
      <div className="flex items-center gap-2 px-6 py-4 border-b border-slate-100">
        <span className="text-xs text-slate-400">Sections group fields on the form, in sequence order. A long form shows its sections as tabs automatically.</span>
        <div className="ml-auto flex items-center gap-2">
          <input value={newId} onChange={e => setNewId(e.target.value.replace(/[^A-Za-z0-9]/g, ''))} placeholder="newSectionId" className={`${input} w-40 font-mono`} />
          <button disabled={!/^[a-z][A-Za-z0-9]*$/.test(newId) || rows.some(r => r.SEC_ID === newId)}
            onClick={() => { add('UI_SECTION', { SEC_SCR_ID: id, SEC_ID: newId, SEC_KIND: 'SECTION', SEC_TITLE_EN: newId, SEC_SEQ: Math.max(0, ...rows.map(r => Number(r.SEC_SEQ) || 0)) + 10, SEC_COLS: 3 }); setNewId(''); }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-white disabled:opacity-40" style={{ background: GRADIENT }}><Plus size={13} /> Add section</button>
        </div>
      </div>
      <table className="w-full text-[13px]">
        <thead className="bg-slate-50/95 text-[11px] uppercase tracking-wide text-slate-400">
          <tr><th className={th}>Id</th><th className={th}>Kind</th><th className={th}>Title</th><th className={th}>Title (AR)</th><th className={th}>Order</th><th className={th}>On tab</th><th className={th}>Custom panel</th><th className={`${th} text-center`}>On create</th><th className={`${th} text-center`}>Off</th><th className={th}></th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(sec => {
            const set = (col: string) => (v: unknown) => edit('UI_SECTION', sec, col, v);
            return (
              <tr key={keyOf('UI_SECTION', sec)} className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-mono text-slate-600">{str(sec.SEC_ID)}</td>
                <td className="px-4 py-3"><Pick value={sec.SEC_KIND} options={['SECTION', 'TAB']} onChange={set('SEC_KIND')} /></td>
                <td className="px-4 py-3 min-w-[150px]"><Text value={sec.SEC_TITLE_EN} onChange={set('SEC_TITLE_EN')} /></td>
                <td className="px-4 py-3 min-w-[140px]"><Text value={sec.SEC_TITLE_AR} onChange={set('SEC_TITLE_AR')} rtl /></td>
                <td className="px-4 py-3 w-20"><Text value={sec.SEC_SEQ} onChange={set('SEC_SEQ')} /></td>
                <td className="px-4 py-3"><Pick value={sec.SEC_PARENT_ID} options={['', ...tabs.map(x => str(x.SEC_ID))]} labels={{ '': '—' }} onChange={v => set('SEC_PARENT_ID')(v || null)} /></td>
                <td className="px-4 py-3"><Pick value={sec.SEC_COMPONENT} options={['', ...Object.keys(PANELS)]} labels={{ '': '—' }} onChange={v => set('SEC_COMPONENT')(v || null)} /></td>
                <td className="px-4 py-3 text-center"><Flag value={sec.SEC_ON_CREATE} onChange={set('SEC_ON_CREATE')} /></td>
                <td className="px-4 py-3 text-center"><Flag value={sec.SEC_FRZ_FLAG} onChange={set('SEC_FRZ_FLAG')} /></td>
                <td className="px-4 py-3 text-right"><button onClick={() => remove('UI_SECTION', sec, `section ${str(sec.SEC_ID)}`)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 size={14} /></button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Variants (overrides) ────────────────────────────────────────────────────
let tempId = 0;
function VariantsTab({ draft, id, edit, add, remove }: { draft: Draft; id: string; edit: Edit; add: Add; remove: Remove }) {
  const targets: Record<string, string[]> = {
    FIELD: draft.fields.map(f => (f.FLD_SRC === 'main' ? str(f.FLD_ID) : `${str(f.FLD_SRC)}.${str(f.FLD_ID)}`)),
    SECTION: draft.sections.map(x => str(x.SEC_ID)),
    ACTION: draft.actions.map(a => str(a.ACT_ID)),
    SCREEN: [''],
  };
  return (
    <div>
      <div className="flex items-center gap-2 px-6 py-4 border-b border-slate-100">
        <span className="text-xs text-slate-400">Change the screen for one company, user group, menu or transaction type. Most specific wins: menu / txn &lt; company &lt; group.</span>
        <button onClick={() => add('UI_OVERRIDE', { OVR_SYS_ID: `new-${++tempId}`, OVR_SCR_ID: id, OVR_TARGET_TYPE: 'FIELD', OVR_TARGET_ID: targets.FIELD[0] ?? null, OVR_SCOPE: 'COMPANY', OVR_SCOPE_VAL: '', OVR_PROPS: '{"hidden":true}' })}
          className="ml-auto flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-white" style={{ background: GRADIENT }}><Plus size={13} /> Add variant</button>
      </div>
      {draft.overrides.length === 0 && <p className="px-5 py-8 text-sm text-slate-400 text-center">No variants — everyone sees the same screen.</p>}
      <table className="w-full text-[13px]">
        {draft.overrides.length > 0 && (
          <thead className="bg-slate-50/95 text-[11px] uppercase tracking-wide text-slate-400">
            <tr><th className={th}>Change</th><th className={th}>Of</th><th className={th}>For</th><th className={th}>Value</th><th className={th}>Changes (JSON)</th><th className={`${th} text-center`}>Off</th><th className={th}></th></tr>
          </thead>
        )}
        <tbody className="divide-y divide-slate-100">
          {draft.overrides.map(o => {
            const set = (col: string) => (v: unknown) => edit('UI_OVERRIDE', o, col, v);
            const type = str(o.OVR_TARGET_TYPE);
            return (
              <tr key={keyOf('UI_OVERRIDE', o)} className="hover:bg-slate-50/60 align-top">
                <td className="px-4 py-3"><Pick value={type} options={['FIELD', 'SECTION', 'ACTION', 'SCREEN']} onChange={v => { set('OVR_TARGET_TYPE')(v); set('OVR_TARGET_ID')(v === 'SCREEN' ? null : targets[str(v)][0] ?? null); }} /></td>
                <td className="px-4 py-3">{type === 'SCREEN' ? <span className="text-xs text-slate-400">whole screen</span> : <Pick value={o.OVR_TARGET_ID} options={targets[type] ?? []} onChange={set('OVR_TARGET_ID')} />}</td>
                <td className="px-4 py-3"><Pick value={o.OVR_SCOPE} options={['COMPANY', 'GROUP', 'MENU', 'TXN']} labels={{ COMPANY: 'company', GROUP: 'user group', MENU: 'menu', TXN: 'txn code' }} onChange={set('OVR_SCOPE')} /></td>
                <td className="px-4 py-3 min-w-[9rem]"><Text value={o.OVR_SCOPE_VAL} onChange={set('OVR_SCOPE_VAL')} placeholder="e.g. 002" /></td>
                <td className="px-4 py-3 min-w-[320px] w-full"><JsonText value={o.OVR_PROPS} onChange={set('OVR_PROPS')} placeholder='{"hidden":true}  {"label":{"en":"Client"}}  {"required":true}' /></td>
                <td className="px-4 py-3 text-center"><Flag value={o.OVR_FRZ_FLAG} onChange={set('OVR_FRZ_FLAG')} /></td>
                <td className="px-4 py-3 text-right"><button onClick={() => remove('UI_OVERRIDE', o, 'this variant')} className="p-1 text-slate-400 hover:text-red-600"><Trash2 size={14} /></button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Menus ───────────────────────────────────────────────────────────────────
function MenusTab({ draft, id, edit, remove, flash, reload }: { draft: Draft; id: string; edit: Edit; remove: Remove; flash: (k: 'ok' | 'err', m: string) => void; reload: () => Promise<void> }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ MENU_ID: string; MENU_SCR_NAME: string; MS_SCR_ID: string | null }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => findMenus(q).then(setFound).catch(() => setFound([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  const link = async (menuId: string) => {
    try { await saveRow('UI_MENU_SCREEN', { MS_MENU_ID: menuId, MS_SCR_ID: id }); flash('ok', `Menu ${menuId} linked — it opens this screen after you publish.`); setQ(''); await reload(); }
    catch (e) { flash('err', (e as Error).message); }
  };
  return (
    <div>
      <div className="px-6 py-4 border-b border-slate-100 space-y-2">
        <span className="text-xs text-slate-400">Menus that open this screen. Switch a link off to send that menu back to its old hand-built screen.</span>
        <div className="relative max-w-md">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a menu to link (name or id)…" className={`${input} pl-7`} />
          {found.length > 0 && (
            <div className="absolute z-20 mt-1 w-full bg-white rounded-lg border border-slate-200 shadow-lg max-h-64 overflow-auto">
              {found.map(m => (
                <button key={m.MENU_ID} onClick={() => link(m.MENU_ID)} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm">
                  <span className="text-slate-700">{m.MENU_SCR_NAME}</span> <span className="text-xs text-slate-400 font-mono">{m.MENU_ID}</span>
                  {m.MS_SCR_ID && <span className="ml-2 text-[11px] text-amber-600">now opens {m.MS_SCR_ID}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <table className="w-full text-[13px]">
        <thead className="bg-slate-50/95 text-[11px] uppercase tracking-wide text-slate-400">
          <tr><th className={th}>Menu</th><th className={th}>Name</th><th className={`${th} text-center`}>Active</th><th className={th}>Params (JSON)</th><th className={th}></th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {draft.menus.map(m => (
            <tr key={str(m.MS_MENU_ID)} className="hover:bg-slate-50/60">
              <td className="px-4 py-3 font-mono text-slate-600">{str(m.MS_MENU_ID)}</td>
              <td className="px-4 py-3 text-slate-700">{str(m.MENU_SCR_NAME)}</td>
              <td className="px-4 py-3 text-center"><Flag value={m.MS_ACTIVE} onChange={v => edit('UI_MENU_SCREEN', m, 'MS_ACTIVE', v)} /></td>
              <td className="px-4 py-3 min-w-[220px]"><JsonText value={m.MS_PARAMS} onChange={v => edit('UI_MENU_SCREEN', m, 'MS_PARAMS', v)} placeholder='{"txnCode":"CDI"}' /></td>
              <td className="px-4 py-3 text-right"><button onClick={() => remove('UI_MENU_SCREEN', m, `menu link ${str(m.MS_MENU_ID)}`)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 size={14} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Settings ────────────────────────────────────────────────────────────────
function SettingsTab({ draft, edit, onDelete }: { draft: Draft; edit: Edit; onDelete: () => void }) {
  const s = draft.screen;
  const set = (col: string) => (v: unknown) => edit('UI_SCREEN', s, col, v);
  const fieldIds = draft.fields.filter(f => f.FLD_SRC === 'main').map(f => str(f.FLD_ID));
  return (
    <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl">
      <Labeled label="Title"><Text value={s.SCR_TITLE_EN} onChange={set('SCR_TITLE_EN')} /></Labeled>
      <Labeled label="Title (AR)"><Text value={s.SCR_TITLE_AR} onChange={set('SCR_TITLE_AR')} rtl /></Labeled>
      <Labeled label="Subtitle"><Text value={s.SCR_SUBTITLE_EN} onChange={set('SCR_SUBTITLE_EN')} /></Labeled>
      <Labeled label="Subtitle (AR)"><Text value={s.SCR_SUBTITLE_AR} onChange={set('SCR_SUBTITLE_AR')} rtl /></Labeled>
      <Labeled label="Icon"><Pick value={s.SCR_ICON} options={['', ...ICON_NAMES]} labels={{ '': '—' }} onChange={v => set('SCR_ICON')(v || null)} /></Labeled>
      <Labeled label="Row headline field"><Pick value={s.SCR_DISPLAY_FLD} options={['', ...fieldIds]} labels={{ '': 'automatic' }} onChange={v => set('SCR_DISPLAY_FLD')(v || null)} /></Labeled>
      <Labeled label="Rows per page"><Text value={s.SCR_PAGE_SIZE} onChange={set('SCR_PAGE_SIZE')} /></Labeled>
      <Labeled label="Screen switched off (frozen)"><Flag value={s.SCR_FRZ_FLAG} onChange={set('SCR_FRZ_FLAG')} /></Labeled>
      <Labeled label="Server hook (set by developers)"><input value={str(s.SCR_HOOK)} disabled className={input} /></Labeled>
      <Labeled label="Remarks"><Text value={s.SCR_REMARKS} onChange={set('SCR_REMARKS')} /></Labeled>
      <div className="md:col-span-2 pt-2 border-t border-slate-100">
        <button onClick={onDelete} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-red-600 border border-red-200 hover:bg-red-50"><Trash2 size={14} /> Delete screen</button>
      </div>
    </div>
  );
}

// ── History ─────────────────────────────────────────────────────────────────
function HistoryTab({ id, flash, onChanged }: { id: string; flash: (k: 'ok' | 'err', m: string) => void; onChanged: () => void }) {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const load = useCallback(() => { history(id).then(setVersions).catch(e => flash('err', (e as Error).message)); }, [id, flash]);
  useEffect(load, [load]);
  const back = async (v: number) => {
    if (!window.confirm(`Make v${v} the live version again? Users get it within ~15 seconds.`)) return;
    try { await rollback(id, v); flash('ok', `v${v} is live again.`); load(); onChanged(); }
    catch (e) { flash('err', (e as Error).message); }
  };
  if (!versions) return <div className="py-10 flex justify-center text-slate-300"><Loader2 size={18} className="animate-spin" /></div>;
  if (versions.length === 0) return <p className="px-5 py-8 text-sm text-slate-400 text-center">Never published.</p>;
  return (
    <table className="w-full text-[13px]">
      <thead className="bg-slate-50/95 text-[11px] uppercase tracking-wide text-slate-400">
        <tr><th className={th}>Version</th><th className={th}>Note</th><th className={th}>By</th><th className={th}>When</th><th className={th}>Size</th><th className={th}></th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {versions.map(v => (
          <tr key={v.version} className="hover:bg-slate-50/60">
            <td className="px-2 py-2 font-medium text-slate-700">v{v.version} {v.active && <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-100">live</span>}</td>
            <td className="px-2 py-2 text-slate-600">{v.note || <span className="text-slate-300">—</span>}</td>
            <td className="px-2 py-2 text-slate-500">{v.createdBy}</td>
            <td className="px-2 py-2 text-slate-500 whitespace-nowrap">{new Date(v.createdAt).toLocaleString()}</td>
            <td className="px-2 py-2 text-slate-400">{(v.bytes / 1024).toFixed(1)} KB</td>
            <td className="px-2 py-2 text-right">{!v.active && <button onClick={() => back(v.version)} className="px-2.5 py-1 rounded-md text-xs text-slate-600 border border-slate-200 hover:bg-white">Make live</button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What a compile message is about, so the designer can jump there. */
export type ProblemTarget = { what: 'field'; src: string; id: string } | { what: 'section'; id: string } | { what: 'behaviour' };

/** "field 'items.piQty': …" / "section 'info': …" / "behaviour 2 (tax): …" — the part before the colon names it. */
function targetOf(text: string): ProblemTarget | null {
  const m = /^(field|section) '([^']+)'/.exec(text);
  if (m) {
    const [, what, name] = m;
    if (what === 'section') return { what: 'section', id: name };
    const dot = name.indexOf('.');
    return { what: 'field', src: dot < 0 ? 'main' : name.slice(0, dot), id: dot < 0 ? name : name.slice(dot + 1) };
  }
  return /^behaviour /.test(text) ? { what: 'behaviour' } : null;
}

function Problem({ text, kind, onGo }: { text: string; kind: 'error' | 'warning'; onGo: (t: ProblemTarget) => void }) {
  const target = targetOf(text);
  const colour = kind === 'error' ? 'text-red-700' : 'text-amber-700';
  if (!target) return <div className={`flex gap-1.5 ${colour}`}><AlertTriangle size={12} className="shrink-0 mt-0.5" />{text}</div>;
  return (
    <button onClick={() => onGo(target)} title="Show me" className={`flex gap-1.5 text-left w-full rounded px-1 -mx-1 hover:bg-slate-50 ${colour}`}>
      <AlertTriangle size={12} className="shrink-0 mt-0.5" />
      <span className="flex-1">{text}</span>
      <ArrowRight size={12} className="shrink-0 mt-0.5 opacity-60" />
    </button>
  );
}

// ── Small controls ──────────────────────────────────────────────────────────
function Card({ children }: { children: ReactNode }) {
  return <div className="h-full flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">{children}</div>;
}

function Labeled({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`block ${wide ? 'col-span-2' : ''}`}><span className="block text-[11px] font-medium text-slate-500 mb-1">{label}</span>{children}</label>;
}

/** Text cell that commits on blur (one change per edit, not per keystroke). */
function Text({ value, onChange, rtl, placeholder, disabled }: { value: unknown; onChange: (v: unknown) => void; rtl?: boolean; placeholder?: string; disabled?: boolean }) {
  const [v, setV] = useState(str(value));
  useEffect(() => setV(str(value)), [value]);
  return <input value={v} dir={rtl ? 'rtl' : undefined} placeholder={placeholder} disabled={disabled} onChange={e => setV(e.target.value)} onBlur={() => v !== str(value) && onChange(v === '' ? null : v)} className={input} />;
}

function JsonText({ value, onChange, placeholder }: { value: unknown; onChange: (v: unknown) => void; placeholder?: string }) {
  const [v, setV] = useState(str(value));
  useEffect(() => setV(str(value)), [value]);
  const bad = useMemo(() => { if (!v.trim()) return false; try { JSON.parse(v); return false; } catch { return true; } }, [v]);
  return (
    <textarea value={v} rows={2} spellCheck={false} placeholder={placeholder} onChange={e => setV(e.target.value)}
      onBlur={() => v !== str(value) && onChange(v.trim() === '' ? null : v)}
      className={`${input} font-mono text-[12px] resize-y ${bad ? 'border-red-400 bg-red-50/40' : ''}`} />
  );
}

function Flag({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const on = value === 'Y';
  return (
    <button type="button" onClick={() => onChange(on ? 'N' : 'Y')} className={`h-5 w-5 inline-flex items-center justify-center rounded border transition-colors ${on ? 'border-transparent text-white' : 'border-slate-300 bg-white hover:border-[#6a96f7]'}`} style={on ? { background: ACCENT } : undefined}>
      {on && <Check size={12} strokeWidth={3} />}
    </button>
  );
}

function Pick({ value, options, labels, onChange }: { value: unknown; options: string[]; labels?: Record<string, string>; onChange: (v: unknown) => void }) {
  const v = str(value);
  const opts = options.includes(v) ? options : [v, ...options];
  return (
    <select value={v} onChange={e => onChange(e.target.value)} className={`${input} pr-6 min-w-[7.5rem]`}>
      {opts.map(o => <option key={o} value={o}>{labels?.[o] ?? o}</option>)}
    </select>
  );
}

// ── Draft row helpers ───────────────────────────────────────────────────────
const TABLE_ARRAY: Record<string, keyof Draft> = {
  UI_SECTION: 'sections', UI_FIELD: 'fields', UI_OVERRIDE: 'overrides', UI_MENU_SCREEN: 'menus', UI_LOOKUP: 'lookups', UI_SOURCE: 'sources', UI_ACTION: 'actions',
};

/** Save order: a lookup before the fields that use it, then parents before children (stable within a table). */
const SAVE_ORDER: Record<string, number> = { UI_LOOKUP: 0, UI_SCREEN: 1, UI_SECTION: 2, UI_FIELD: 3, UI_ACTION: 4 };

function updateRow(d: Draft, table: string, key: string, update: (r: Row) => Row): Draft {
  if (table === 'UI_SCREEN') return { ...d, screen: update(d.screen) };
  const k = TABLE_ARRAY[table];
  return { ...d, [k]: (d[k] as Row[]).map(r => (keyOf(table, r) === key ? update(r) : r)) };
}

function addRow(d: Draft, table: string, row: Row): Draft {
  const k = TABLE_ARRAY[table];
  return { ...d, [k]: [...(d[k] as Row[]), row] };
}

function dropRow(d: Draft, table: string, row: Row): Draft {
  const k = TABLE_ARRAY[table];
  return { ...d, [k]: (d[k] as Row[]).filter(r => keyOf(table, r) !== keyOf(table, row)) };
}
