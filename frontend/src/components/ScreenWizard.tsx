// New Screen wizard (Screen Builder, Phase 1): pick a template, pick its tables, review how the
// template's standard fields matched the columns, then name the screen and link a menu. The server
// does the matching (/templates/plan, asked again after every change) and writes the draft rows
// (/templates/create); the templates themselves are in db/ui/seed/templates.sql.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle, Calculator, Check, ChevronLeft, ChevronRight, Database, EyeOff, FileText, KeyRound, Link2, Loader2, Search,
  Table2, Wand2, X,
} from 'lucide-react';
import {
  createFromTemplate, findMenus, findTables, listScreens, listTemplates, planTemplate,
  type ExtraMode, type Plan, type PlanSlot, type ScreenSummary, type Template, type TemplateRequest,
} from '../lib/ui/designer';

const GRADIENT = 'linear-gradient(135deg, #6a96f7, #2a54c0)';
const input = 'w-full px-2.5 py-2 text-[13px] rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/15 transition-all disabled:bg-slate-50 disabled:text-slate-400';
const STEPS = ['Template', 'Tables', 'Fields', 'Name & menu'];
const ICONS: Record<string, ReactNode> = { Database: <Database size={20} />, FileText: <FileText size={20} />, Table2: <Table2 size={20} /> };
const WIDGET: Record<string, string> = {
  text: 'Text', number: 'Number', money: 'Amount', qty: 'Quantity', date: 'Date', datetime: 'Date & time', toggle: 'Yes / No',
  select: 'Dropdown', lookup: 'Lookup', textarea: 'Long text', color: 'Colour', item: 'Item picker', uom: 'Unit picker', display: 'Display',
};

type Choice = { mode: ExtraMode; value?: string | null };

export default function ScreenWizard({ onClose, onCreated }: { onClose: () => void; onCreated: (screenId: string, grid: boolean) => void }) {
  const [step, setStep] = useState(0);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [tpl, setTpl] = useState<Template | null>(null);
  const [tables, setTables] = useState<Record<string, string>>({});      // template slot id → table
  const [target, setTarget] = useState('');
  const [gridId, setGridId] = useState('items');
  const [map, setMap] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<Record<string, Choice>>({});
  const [links, setLinks] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [title, setTitle] = useState('');
  const [screenId, setScreenId] = useState('');
  const [menu, setMenu] = useState<{ id: string; name: string } | null>(null);
  const [txn, setTxn] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // PANEL templates make no screen: they are blocks added to a screen that already exists (the totals card).
  useEffect(() => { listTemplates().then(all => setTemplates(all.filter(t => t.layout !== 'PANEL'))).catch(e => setErr((e as Error).message)); }, []);

  const grid = tpl?.layout === 'GRID';
  const request = useMemo((): TemplateRequest | null => {
    if (!tpl) return null;
    // A grid template's one slot takes the grid id the admin chose.
    const t = grid ? { [gridId]: tables[tpl.slots[0].id] ?? '' } : tables;
    return {
      templateId: tpl.id, tables: t, targetScreen: grid ? target : null, slotId: grid ? gridId : null, map, extras, links,
      screenId, title, menuId: menu?.id ?? null, txnCode: txn || null,
    };
  }, [tpl, grid, tables, target, gridId, map, extras, links, screenId, title, menu, txn]);

  // Ask the server again whenever a choice on the Fields step changes.
  useEffect(() => {
    if (step < 2 || !request) return;
    let live = true;
    const t = setTimeout(() => {
      setPlanning(true);
      planTemplate(request).then(p => { if (live) setPlan(p); }).catch(e => live && setErr((e as Error).message)).finally(() => live && setPlanning(false));
    }, 200);
    return () => { live = false; clearTimeout(t); };
    // Name/menu choices don't change the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, tpl, tables, target, gridId, map, extras, links]);

  useEffect(() => {
    if (!plan) return;
    if (!title && plan.suggestedTitle) setTitle(plan.suggestedTitle);
    if (!screenId && plan.suggestedId) setScreenId(plan.suggestedId);
  }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (t: Template) => {
    if (tpl?.id !== t.id) { setTpl(t); setTables({}); setMap({}); setExtras({}); setLinks({}); setPlan(null); setTitle(''); setScreenId(''); }
    setStep(1);
  };
  const tablesReady = !!tpl && tpl.slots.every(s => tables[s.id]) && (!grid || (!!target && /^[a-z][A-Za-z0-9]*$/.test(gridId)));
  const fieldsReady = !!plan && plan.errors.length === 0 && !planning;
  const nameReady = grid || (/^[a-z][a-z0-9_]*$/.test(screenId) && title.trim().length > 0 && (!menu || !plan?.needsTxnCode || txn.trim().length > 0));

  const create = async () => {
    if (!request) return;
    setBusy(true); setErr('');
    try { onCreated((await createFromTemplate(request)).screenId, grid); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    // No close on a backdrop click: one stray click must not throw away the choices of four steps.
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className="w-full max-w-5xl h-[88vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header + stepper */}
        <div className="flex items-center gap-4 px-6 py-4 border-b border-slate-100">
          <div className="h-10 w-10 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: GRADIENT }}><Wand2 size={18} /></div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-800">New screen</h2>
            <p className="text-xs text-slate-400 truncate">{tpl ? `${tpl.name} template` : 'Start from a template — the fields are matched to your tables for you.'}</p>
          </div>
          <ol className="ml-auto hidden md:flex items-center gap-1">
            {(grid ? [...STEPS.slice(0, 3), 'Confirm'] : STEPS).map((s, i) => (
              <li key={s} className="flex items-center gap-1">
                <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${i === step ? 'text-white' : i < step ? 'text-[#2a54c0] bg-[#6a96f7]/10' : 'text-slate-400 bg-slate-100'}`}
                  style={i === step ? { background: GRADIENT } : undefined}>
                  {i < step ? <Check size={12} /> : <span>{i + 1}</span>}{s}
                </span>
                {i < 3 && <ChevronRight size={14} className="text-slate-300" />}
              </li>
            ))}
          </ol>
          <button onClick={onClose} disabled={busy} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50"><X size={18} /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto px-6 py-5">
          {step === 0 && <TemplateStep templates={templates} selected={tpl?.id} onPick={choose} />}
          {step === 1 && tpl && (
            <TablesStep tpl={tpl} tables={tables} setTables={t => { setTables(t); setMap({}); setExtras({}); setLinks({}); setPlan(null); }} target={target} setTarget={setTarget} gridId={gridId} setGridId={setGridId} />
          )}
          {step === 2 && (
            <FieldsStep plan={plan} planning={planning} map={map} setMap={setMap} extras={extras} setExtras={setExtras} links={links} setLinks={setLinks} />
          )}
          {step === 3 && plan && (
            <NameStep plan={plan} grid={grid} target={target} gridId={gridId} title={title} setTitle={setTitle} screenId={screenId} setScreenId={setScreenId}
              menu={menu} setMenu={setMenu} txn={txn} setTxn={setTxn} />
          )}
          {err && <p className="mt-4 text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
        </div>

        <div className="flex items-center gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          {step > 0 && (
            <button onClick={() => { setErr(''); setStep(step - 1); }} disabled={busy}
              className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
              <ChevronLeft size={15} /> Back
            </button>
          )}
          <span className="text-xs text-slate-400">Nothing goes live until you publish the screen.</span>
          <div className="ml-auto flex gap-3">
            <button onClick={onClose} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
            {step > 0 && step < 3 && (
              <button onClick={() => { setErr(''); setStep(step + 1); }} disabled={step === 1 ? !tablesReady : !fieldsReady}
                className="flex items-center gap-1 px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50" style={{ background: GRADIENT }}>
                Next <ChevronRight size={15} />
              </button>
            )}
            {step === 3 && (
              <button onClick={create} disabled={busy || !nameReady || !fieldsReady}
                className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50" style={{ background: GRADIENT }}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {grid ? 'Add grid' : 'Create screen'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Step 1: template ────────────────────────────────────────────────────────
function TemplateStep({ templates, selected, onPick }: { templates: Template[] | null; selected?: string; onPick: (t: Template) => void }) {
  if (!templates) return <div className="h-full flex items-center justify-center text-slate-300"><Loader2 size={20} className="animate-spin" /></div>;
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-700">What kind of screen?</h3>
      <p className="text-xs text-slate-400 mt-0.5 mb-4">Each template brings its layout, buttons and standard fields. You can change everything afterwards.</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {templates.map(t => (
          <button key={t.id} onClick={() => onPick(t)}
            className={`text-left rounded-2xl border p-4 transition-all hover:shadow-md ${selected === t.id ? 'border-[#6a96f7] ring-2 ring-[#6a96f7]/20' : 'border-slate-200 hover:border-[#6a96f7]/60'}`}>
            <Preview layout={t.layout} />
            <div className="flex items-center gap-2 mt-4">
              <span className="h-8 w-8 rounded-lg flex items-center justify-center text-[#2a54c0] bg-[#6a96f7]/10">{ICONS[t.icon ?? ''] ?? <FileText size={18} />}</span>
              <span className="text-sm font-semibold text-slate-800">{t.name}</span>
              {t.layout === 'GRID' && <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-100">adds to a screen</span>}
            </div>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">{t.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A small drawing of the layout, so the cards say what they make before anyone reads them. */
function Preview({ layout }: { layout: string }) {
  const bar = (w: string, c = 'bg-slate-200') => <div className={`h-1.5 rounded ${c}`} style={{ width: w }} />;
  const box = 'rounded-lg bg-slate-50 border border-slate-100 p-2';
  if (layout === 'MASTER')
    return (
      <div className={`${box} h-28 flex gap-2`}>
        <div className="w-2/5 space-y-1.5 bg-white rounded p-1.5">{['80%', '60%', '70%', '50%', '65%'].map((w, i) => <div key={i}>{bar(w, i === 1 ? 'bg-[#6a96f7]/50' : 'bg-slate-200')}</div>)}</div>
        <div className="flex-1 grid grid-cols-2 gap-1.5 content-start bg-white rounded p-1.5">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-3 rounded border border-slate-200" />)}</div>
      </div>
    );
  if (layout === 'TRANSACTION')
    return (
      <div className={`${box} h-28 flex flex-col gap-1.5`}>
        <div className="flex gap-1">{['Info', 'More', 'Record'].map((t, i) => <span key={t} className={`text-[8px] px-1.5 rounded ${i === 0 ? 'text-white bg-[#6a96f7]' : 'text-slate-400 bg-white'}`}>{t}</span>)}</div>
        <div className="flex-1 flex gap-1.5">
          <div className="flex-1 grid grid-cols-3 gap-1 content-start bg-white rounded p-1.5">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-3 rounded border border-slate-200" />)}</div>
          <div className="w-1/4 rounded bg-[#4f46e5]/80" />
        </div>
        <div className="flex gap-1"><span className="text-[8px] px-1.5 rounded text-white" style={{ background: GRADIENT }}>Items</span><span className="ml-auto text-[8px] px-1.5 rounded text-white bg-emerald-500">Save</span></div>
      </div>
    );
  return (
    <div className={`${box} h-28 flex flex-col gap-1`}>
      <div className="flex gap-1 bg-white rounded p-1">{['#', 'Item', 'UOM', 'Qty', 'Rate', 'Value'].map(h => <span key={h} className="flex-1 text-[8px] text-slate-400">{h}</span>)}</div>
      {[0, 1, 2].map(r => <div key={r} className="flex gap-1 px-1">{Array.from({ length: 6 }, (_, i) => <div key={i} className="flex-1 h-2 rounded bg-slate-200" />)}</div>)}
      <div className="mt-auto flex justify-end px-1"><span className="text-[8px] font-semibold text-slate-500">Total 1,250.000</span></div>
    </div>
  );
}

// ── Step 2: tables ──────────────────────────────────────────────────────────
function TablesStep({ tpl, tables, setTables, target, setTarget, gridId, setGridId }: {
  tpl: Template; tables: Record<string, string>; setTables: (t: Record<string, string>) => void;
  target: string; setTarget: (s: string) => void; gridId: string; setGridId: (s: string) => void;
}) {
  const [screens, setScreens] = useState<ScreenSummary[]>([]);
  useEffect(() => { if (tpl.layout === 'GRID') listScreens().then(s => setScreens(s.filter(x => x.kind === 'DOCUMENT'))).catch(() => setScreens([])); }, [tpl.layout]);
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-700">Which tables does it use?</h3>
        <p className="text-xs text-slate-400 mt-0.5">The fields, keys and links are read from these tables.</p>
      </div>
      {tpl.layout === 'GRID' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Labeled label="Add the grid to screen" className="sm:col-span-2">
            <select value={target} onChange={e => setTarget(e.target.value)} className={input}>
              <option value="">Pick a transaction screen…</option>
              {screens.map(s => <option key={s.id} value={s.id}>{s.title} ({s.id})</option>)}
            </select>
          </Labeled>
          <Labeled label="Grid id">
            <input value={gridId} onChange={e => setGridId(e.target.value.replace(/[^A-Za-z0-9]/g, ''))} placeholder="items" className={`${input} font-mono`} />
          </Labeled>
        </div>
      )}
      {tpl.slots.map(s => (
        <Labeled key={s.id} label={s.label}>
          <TablePicker value={tables[s.id] ?? ''} hint={s.hint} onChange={v => setTables({ ...tables, [s.id]: v })} />
        </Labeled>
      ))}
    </div>
  );
}

function TablePicker({ value, hint, onChange }: { value: string; hint: string | null; onChange: (v: string) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ NAME: string; KIND: string }[]>([]);
  useEffect(() => {
    if (value || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => findTables(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, value]);
  if (value)
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-[#6a96f7]/50 bg-[#6a96f7]/[0.05]">
        <Database size={14} className="text-[#2a54c0]" /><span className="font-mono text-sm text-slate-700">{value}</span>
        <button onClick={() => { onChange(''); setQ(''); }} className="ml-auto text-xs text-[#2a54c0] hover:underline">Change</button>
      </div>
    );
  return (
    <div className="relative">
      <Search size={13} className="absolute left-2.5 top-[1.1rem] -translate-y-1/2 text-slate-400" />
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={hint ? `Search — ${hint}` : 'Search tables…'} className={`${input} pl-7 font-mono`} />
      {hits.length > 0 && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
          {hits.map(t => (
            <button key={t.NAME} onClick={() => onChange(t.NAME)} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm font-mono text-slate-700">
              {t.NAME} <span className="text-[11px] text-slate-400 font-sans">{t.KIND.toLowerCase()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Step 3: fields ──────────────────────────────────────────────────────────
function FieldsStep({ plan, planning, map, setMap, extras, setExtras, links, setLinks }: {
  plan: Plan | null; planning: boolean;
  map: Record<string, string>; setMap: (m: Record<string, string>) => void;
  extras: Record<string, Choice>; setExtras: (e: Record<string, Choice>) => void;
  links: Record<string, string>; setLinks: (l: Record<string, string>) => void;
}) {
  if (!plan) return <div className="h-full flex items-center justify-center text-slate-300"><Loader2 size={20} className="animate-spin" /></div>;
  const where = (sec: string | null, slot: PlanSlot, hidden: boolean) => {
    if (hidden) return 'Hidden';
    if (slot.role === 'LINE') return `${plan.sections.find(s => s.grid === slot.id)?.title ?? 'Grid'} grid`;
    const s = plan.sections.find(x => x.id === sec);
    if (!s) return '—';
    const tab = plan.sections.find(x => x.id === s.parent);
    return tab?.title ?? s.title ?? s.id;
  };
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">Check the fields</h3>
          <p className="text-xs text-slate-400 mt-0.5">The template found these columns. Change any match, or leave a field out.</p>
        </div>
        {planning && <Loader2 size={15} className="ml-auto animate-spin text-slate-300" />}
      </div>
      {(plan.errors.length > 0 || plan.warnings.length > 0) && (
        <div className="space-y-1.5">
          {plan.errors.map(e => <div key={e} className="flex gap-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{e}</div>)}
          {plan.warnings.map(w => <div key={w} className="flex gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{w}</div>)}
        </div>
      )}
      {plan.slots.filter(s => s.table).map(slot => {
        const roles = plan.fields.filter(f => f.slot === slot.id && f.origin === 'role');
        const keys = plan.fields.filter(f => f.slot === slot.id && f.origin === 'key');
        return (
          <section key={slot.id} className="rounded-2xl border border-slate-200 overflow-hidden">
            <header className="flex items-center gap-2 px-4 py-3 bg-slate-50/80 border-b border-slate-100">
              <Database size={14} className="text-[#2a54c0]" />
              <span className="text-sm font-semibold text-slate-700">{slot.label}</span>
              <span className="font-mono text-xs text-slate-500">{slot.table}</span>
            </header>
            <table className="w-full text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Field</th>
                  <th className="text-left font-medium px-4 py-2.5 w-64">Column</th>
                  <th className="text-left font-medium px-4 py-2.5">Shows as</th>
                  <th className="text-left font-medium px-4 py-2.5">Where</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roles.map(f => (
                  <tr key={`${f.slot}.${f.role}`} className={f.active ? '' : 'opacity-50'}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-700">{f.label}{f.active && f.required && <span className="text-red-500"> *</span>}</div>
                      {f.note && !f.active && <div className="text-[11px] text-slate-400">{f.note}</div>}
                    </td>
                    <td className="px-4 py-2.5">
                      {f.matchable ? (
                        <select value={f.active ? f.column ?? '' : ''} onChange={e => setMap({ ...map, [`${f.slot}.${f.role}`]: e.target.value })} className={`${input} font-mono`}>
                          <option value="">— not used —</option>
                          {slot.columns.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      ) : (
                        <span className={`inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-md ${f.active ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-400'}`}>
                          <Calculator size={12} /> Calculated
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{f.active ? <>{WIDGET[f.widget] ?? f.widget}{f.lookup && <span className="text-[11px] text-slate-400 font-mono"> · {f.lookup}</span>}</> : '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500">{f.active ? where(f.section, slot, f.hidden) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 space-y-2 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <KeyRound size={13} className="text-slate-400" />
                Key <span className="font-mono text-slate-700">{slot.pk.join(', ')}</span>
                {slot.keyGen === 'NONE' ? '— typed by the user when creating a record'
                  : slot.keyGen.startsWith('SEQ:') ? `— numbered automatically (${slot.keyGen.slice(4)})` : '— numbered automatically (next number)'}
                {keys.some(k => k.hidden) && <span className="inline-flex items-center gap-1 text-slate-400"><EyeOff size={12} /> hidden</span>}
              </div>
              {slot.role === 'LINE' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Link2 size={13} className="text-slate-400" />
                  Linked to the header by
                  <select value={slot.link?.split(',')[0]?.split('=')[0] ?? ''} className={`${input} w-56 font-mono py-1`}
                    onChange={e => setLinks({ ...links, [slot.id]: (slot.parentPk ?? []).map(p => `${e.target.value}=${p}`).join(',') })}>
                    <option value="">Choose a column…</option>
                    {(slot.linkCandidates ?? []).map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  = <span className="font-mono text-slate-700">{(slot.parentPk ?? []).join(', ')}</span>
                </div>
              )}
            </div>
            <OtherColumns slot={slot} plan={plan} extras={extras} setExtras={setExtras} />
          </section>
        );
      })}
    </div>
  );
}

function OtherColumns({ slot, plan, extras, setExtras }: { slot: PlanSlot; plan: Plan; extras: Record<string, Choice>; setExtras: (e: Record<string, Choice>) => void }) {
  const [all, setAll] = useState(false);
  const rows = plan.extras.filter(e => e.slot === slot.id);
  const shown = rows.filter(e => all || e.mustHave || e.mode !== 'skip').sort((a, b) => Number(b.mustHave) - Number(a.mustHave));
  if (rows.length === 0) return null;
  const set = (col: string, c: Choice) => setExtras({ ...extras, [`${slot.id}.${col}`]: c });
  return (
    <div className="border-t border-slate-100">
      <div className="flex items-center gap-2 px-4 py-3">
        <span className="text-xs font-semibold text-slate-600">Other columns</span>
        <span className="text-xs text-slate-400">{rows.filter(e => e.mode !== 'skip').length} of {rows.length} on the screen</span>
        <button onClick={() => setAll(!all)} className="ml-auto text-xs text-[#2a54c0] hover:underline">{all ? 'Show only what needs a choice' : `Show all ${rows.length}`}</button>
      </div>
      {shown.length > 0 && (
        <table className="w-full text-[13px]">
          <tbody className="divide-y divide-slate-100">
            {shown.map(e => (
              <tr key={e.column}>
                <td className="px-4 py-2.5 w-64">
                  <div className="font-mono text-xs text-slate-700">{e.column}</div>
                  <div className="text-[11px] text-slate-400">{e.label} · {e.dataType}{e.mustHave && <span className="text-red-500"> · needs a value</span>}</div>
                </td>
                <td className="px-4 py-2.5">
                  <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                    {(['skip', 'show', 'fixed'] as ExtraMode[]).map(m => (
                      <button key={m} disabled={m === 'skip' && e.mustHave} onClick={() => set(e.column, { mode: m, value: e.value })}
                        className={`px-3 py-1.5 ${e.mode === m ? 'text-white' : 'text-slate-600 hover:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-white'}`}
                        style={e.mode === m ? { background: GRADIENT } : undefined}>
                        {m === 'skip' ? 'Leave out' : m === 'show' ? (slot.role === 'LINE' ? 'Grid column' : 'Show on form') : 'Fixed value'}
                      </button>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-2.5 w-56">
                  {e.mode === 'fixed' && (
                    <input defaultValue={e.value ?? ''} placeholder={e.dataType === 'date' ? 'today' : e.dataType === 'number' ? '0' : 'value'}
                      onBlur={ev => ev.target.value !== (e.value ?? '') && set(e.column, { mode: 'fixed', value: ev.target.value })} className={`${input} font-mono`} />
                  )}
                  {e.mode === 'show' && <span className="text-xs text-slate-400">{WIDGET[e.widget] ?? e.widget}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ── Step 4: name & menu ─────────────────────────────────────────────────────
function NameStep({ plan, grid, target, gridId, title, setTitle, screenId, setScreenId, menu, setMenu, txn, setTxn }: {
  plan: Plan; grid: boolean; target: string; gridId: string;
  title: string; setTitle: (s: string) => void; screenId: string; setScreenId: (s: string) => void;
  menu: { id: string; name: string } | null; setMenu: (m: { id: string; name: string } | null) => void; txn: string; setTxn: (s: string) => void;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ MENU_ID: string; MENU_SCR_NAME: string; MS_SCR_ID: string | null }[]>([]);
  useEffect(() => {
    if (menu || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => findMenus(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, menu]);
  const active = plan.fields.filter(f => f.active && !f.hidden);
  const tabs = plan.sections.filter(s => s.kind === 'TAB').length;
  const grids = plan.slots.filter(s => s.role === 'LINE');
  const summary = (
    <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50">
      <div className="text-xs font-semibold text-slate-600 mb-2">What will be created</div>
      <ul className="text-sm text-slate-600 space-y-1">
        {!grid && <li>• {plan.template.templateName} screen{tabs > 0 ? ` with ${tabs} tabs` : ''}, {active.filter(f => plan.slots.find(s => s.id === f.slot)?.role === 'MAIN').length} fields</li>}
        {grids.map(g => <li key={g.id}>• {grid ? `Grid "${gridId}" on ${target}` : 'Items window'}: {active.filter(f => f.slot === g.id).length} columns from {g.table}</li>)}
        <li className="text-xs text-slate-400 pt-1">It is saved as a draft: review it in the designer, then Publish.</li>
      </ul>
    </div>
  );
  if (grid) return <div className="max-w-2xl space-y-4"><h3 className="text-sm font-semibold text-slate-700">Ready to add the grid</h3>{summary}</div>;
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-700">Name it and put it on a menu</h3>
        <p className="text-xs text-slate-400 mt-0.5">You can add more menus later in the Menus tab.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Labeled label="Title"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Order" className={input} /></Labeled>
        <Labeled label="Screen id (permanent, used in the address)">
          <input value={screenId} onChange={e => setScreenId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="sales_order" className={`${input} font-mono`} />
        </Labeled>
      </div>
      <Labeled label="Open it from a menu (optional)">
        {menu ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-[#6a96f7]/50 bg-[#6a96f7]/[0.05] text-sm">
            <span className="text-slate-700">{menu.name}</span><span className="font-mono text-xs text-slate-400">{menu.id}</span>
            <button onClick={() => { setMenu(null); setQ(''); }} className="ml-auto text-xs text-[#2a54c0] hover:underline">Change</button>
          </div>
        ) : (
          <div className="relative">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search menus by name or id…" className={input} />
            {hits.length > 0 && (
              <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                {hits.map(m => (
                  <button key={m.MENU_ID} onClick={() => setMenu({ id: m.MENU_ID, name: m.MENU_SCR_NAME })} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm">
                    {m.MENU_SCR_NAME} <span className="text-xs text-slate-400 font-mono">{m.MENU_ID}</span>
                    {m.MS_SCR_ID && <span className="ml-1 text-[11px] text-amber-600">(now opens {m.MS_SCR_ID})</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Labeled>
      {plan.needsTxnCode && (
        <Labeled label="Transaction code for this menu">
          <div className="w-40">
            <input value={txn} onChange={e => setTxn(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} placeholder="e.g. SO" className={`${input} font-mono`} />
          </div>
          <span className="block text-[11px] text-slate-400 mt-1">The screen shows and numbers documents of this code. Each menu can use its own code.</span>
        </Labeled>
      )}
      {summary}
    </div>
  );
}

function Labeled({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="block text-[11px] font-medium text-slate-500 mb-1">{label}</span>{children}</label>;
}
