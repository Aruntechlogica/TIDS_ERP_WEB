// Screen Builder, Phase 7 — the Buttons tab: the buttons a saved record carries, and what each one
// does, set here instead of by hand in SQL (UI_ACTION; the engine runs them in UiDataEngine.RunActionAsync).
//
//   Run a database procedure   PROC: pick the procedure, then say what fills each of its parameters
//   Open a document            REPORT: an API path; {field} in it is replaced by the record's value
//
// Everything a button names — the procedure, its parameter names, the fields — is checked when you
// publish, so a wrong name is caught there and never reaches a user.
import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle, CheckCircle2, FileOutput, Loader2, Play, Plus, Search, Trash2, Wand2,
} from 'lucide-react';
import { findProcedures, procedureArguments, type Draft, type ProcedureArg, type Row } from '../../lib/ui/designer';
import { Group, TextIn, Toggle } from './controls';
import { GRADIENT, input, labelOf, str, yes } from './util';
import { RuleEditor } from './rules';
import { describeRule, parseJson, ruleFromLogic } from './ruleLogic';
import { ICON_NAMES } from '../../lib/menuIcons';

type Edit = (table: string, row: Row, col: string, value: unknown) => void;
type Add = (table: string, row: Row) => void;
type Remove = (table: string, row: Row, label: string) => void;

/** Only these reach the user today: the form's own buttons, running a procedure or opening a document. */
const KINDS: { type: string; label: string; icon: ReactNode; hint: string }[] = [
  { type: 'PROC', label: 'Run a database procedure', icon: <Play size={16} />, hint: 'Confirm, post, cancel — an existing PL/SQL procedure.' },
  { type: 'REPORT', label: 'Open a document', icon: <FileOutput size={16} />, hint: 'A print-out or PDF the server returns.' },
];

/** What a procedure parameter can be filled with. */
const SOURCES: [string, string][] = [
  ['field', 'A field of this record'],
  ['const', 'A fixed value'],
  ['ctx', 'The logged-in company / user'],
  ['menu', "The menu's transaction code"],
  ['today', "Today's date"],
  ['now', 'Date and time now'],
];

const PERMS: [string, string][] = [
  ['VIEW', 'Anyone who can open the screen'], ['INSERT', 'Who may add'], ['UPDATE', 'Who may change'],
  ['DELETE', 'Who may delete'], ['PRINT', 'Who may print'], ['EXPORT', 'Who may export'],
];

export function ActionsTab({ draft, id, edit, add, remove }: {
  draft: Draft; id: string; edit: Edit; add: Add; remove: Remove;
}) {
  const actions = [...draft.actions].sort((a, b) => (Number(a.ACT_SEQ) || 0) - (Number(b.ACT_SEQ) || 0));
  const [open, setOpen] = useState<string | null>(null);

  const addAction = (type: string) => {
    let n = 1;
    while (draft.actions.some(a => a.ACT_ID === `action${n}`)) n++;
    const seq = Math.max(0, ...draft.actions.map(a => Number(a.ACT_SEQ) || 0)) + 10;
    add('UI_ACTION', {
      ACT_SCR_ID: id, ACT_ID: `action${n}`, ACT_LABEL_EN: type === 'PROC' ? 'Confirm' : 'Print',
      ACT_ICON: type === 'PROC' ? 'CheckCircle2' : 'Printer', ACT_PLACE: 'FORM', ACT_TYPE: type,
      ACT_TARGET: '', ACT_PERM: type === 'REPORT' ? 'PRINT' : 'UPDATE', ACT_SEQ: seq, ACT_FRZ_FLAG: 'N',
    });
    setOpen(`action${n}`);
  };

  return (
    <div className="p-6 space-y-5 max-w-4xl">
      <div>
        <h3 className="text-sm font-semibold text-slate-700">Buttons on a saved record</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Beside Save and Close on a record that has been saved. Use them to run something in the database — confirm a
          document, post it, print it — without a developer.
        </p>
      </div>

      {actions.length === 0 && (
        <p className="text-sm text-slate-400 border border-dashed border-slate-300 rounded-xl py-8 text-center">
          This screen has no buttons of its own yet.
        </p>
      )}

      <div className="space-y-3">
        {actions.map(a => (
          <ActionCard key={str(a.ACT_ID)} a={a} draft={draft} edit={edit}
            open={open === str(a.ACT_ID)} onToggle={() => setOpen(open === str(a.ACT_ID) ? null : str(a.ACT_ID))}
            onRemove={() => remove('UI_ACTION', a, `button ${str(a.ACT_LABEL_EN) || str(a.ACT_ID)}`)} />
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {KINDS.map(k => (
          <button key={k.type} onClick={() => addAction(k.type)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-[#6a96f7]/60 text-sm text-[#2a54c0] hover:bg-[#6a96f7]/5">
            <Plus size={14} />{k.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ActionCard({ a, draft, edit, open, onToggle, onRemove }: {
  a: Row; draft: Draft; edit: Edit; open: boolean; onToggle: () => void; onRemove: () => void;
}) {
  const set = (col: string) => (v: unknown) => edit('UI_ACTION', a, col, v === '' ? null : v);
  const type = str(a.ACT_TYPE);
  const kind = KINDS.find(k => k.type === type);
  const main = draft.fields.filter(f => f.FLD_SRC === 'main' && f.FLD_FRZ_FLAG !== 'Y');
  const params: Record<string, Record<string, unknown>> = (() => {
    try { return JSON.parse(str(a.ACT_PARAMS) || '{}'); } catch { return {}; }
  })();
  const setParams = (p: Record<string, unknown>) => set('ACT_PARAMS')(Object.keys(p).length ? JSON.stringify(p) : null);
  const target = str(a.ACT_TARGET);
  const summary = type === 'PROC'
    ? (target ? `Runs ${target}(${Object.keys(params).join(', ')})` : 'Pick the procedure it runs')
    : (target ? `Opens ${target}` : 'Give it the document address');

  return (
    <section className={`rounded-2xl border ${yes(a.ACT_FRZ_FLAG) ? 'border-dashed border-slate-300 opacity-60' : 'border-slate-200'}`}>
      <header className="flex items-start gap-3 px-5 py-4">
        <span className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-white" style={{ background: GRADIENT }}>
          {kind?.icon ?? <Play size={16} />}
        </span>
        <button onClick={onToggle} className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">{str(a.ACT_LABEL_EN) || str(a.ACT_ID)}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">{kind?.label ?? type}</span>
            {yes(a.ACT_FRZ_FLAG) && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">switched off</span>}
          </div>
          <p className={`text-xs mt-0.5 truncate ${target ? 'text-slate-500' : 'text-amber-700'}`}>{summary}</p>
        </button>
        <button onClick={onToggle} className="text-xs text-[#2a54c0] hover:underline shrink-0 pt-1">{open ? 'Close' : 'Change'}</button>
        <button onClick={onRemove} title="Remove this button" className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"><Trash2 size={15} /></button>
      </header>

      {open && (
        <div className="px-5 pb-5 pt-1 border-t border-slate-100 space-y-4">
          <Group title="The button">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextIn value={a.ACT_LABEL_EN} onChange={set('ACT_LABEL_EN')} placeholder="What it says, e.g. Confirm" />
              <TextIn value={a.ACT_LABEL_AR} onChange={set('ACT_LABEL_AR')} placeholder="العربية" rtl />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-[11px] text-slate-500 mb-1">Icon</span>
                <select value={str(a.ACT_ICON)} onChange={e => set('ACT_ICON')(e.target.value)} className={`${input} py-1.5`}>
                  <option value="">None</option>
                  {ICON_NAMES.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="block text-[11px] text-slate-500 mb-1">Order on the form</span>
                <TextIn value={a.ACT_SEQ} onChange={set('ACT_SEQ')} placeholder="10" />
              </label>
            </div>
          </Group>

          {type === 'PROC'
            ? <ProcEditor a={a} set={set} params={params} setParams={setParams} main={main} />
            : (
              <Group title="What it opens" hint="An address on the server that returns the document. Put a field in { } to pass the record's value.">
                <TextIn value={a.ACT_TARGET} onChange={set('ACT_TARGET')} placeholder="/api/invoices/{invhSysId}/print" />
                <p className="text-[11px] text-slate-400">
                  Fields you can use: {main.slice(0, 6).map(f => str(f.FLD_ID)).join(', ')}{main.length > 6 ? '…' : ''}
                </p>
              </Group>
            )}

          <Group title="Before it runs">
            <TextIn value={a.ACT_CONFIRM_EN} onChange={set('ACT_CONFIRM_EN')} placeholder="Ask first, e.g. Confirm this invoice? It posts the stock." />
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500 mb-2">
                Only available when… <span className="text-slate-400">{a.ACT_ENABLE_RULE ? describeRule(ruleFromLogic(parseJson(a.ACT_ENABLE_RULE) ?? null, main), main) : 'always available'}</span>
              </div>
              <RuleEditor value={a.ACT_ENABLE_RULE ?? null} fields={main} onChange={set('ACT_ENABLE_RULE')} />
            </div>
          </Group>

          <Group title="Who can press it" hint="Checked again on the server against this user's permission for the menu.">
            <select value={str(a.ACT_PERM) || 'VIEW'} onChange={e => set('ACT_PERM')(e.target.value)} className={input}>
              {PERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Group>

          <div className="pt-2 border-t border-slate-100">
            <Toggle label="Switched off" on={yes(a.ACT_FRZ_FLAG)} onChange={v => set('ACT_FRZ_FLAG')(v ? 'Y' : 'N')} />
          </div>
        </div>
      )}
    </section>
  );
}

/** Pick the procedure, then say what fills each of its parameters. */
function ProcEditor({ a, set, params, setParams, main }: {
  a: Row; set: (col: string) => (v: unknown) => void; params: Record<string, Record<string, unknown>>;
  setParams: (p: Record<string, unknown>) => void; main: Row[];
}) {
  const target = str(a.ACT_TARGET);
  const [picking, setPicking] = useState(!target);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ NAME: string; KIND: string }[]>([]);
  const [args, setArgs] = useState<ProcedureArg[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (picking || !target) { setArgs(null); return; }
    let live = true;
    setLoading(true); setErr('');
    procedureArguments(target)
      .then(r => { if (live) setArgs(r.arguments); })
      .catch(e => { if (live) setErr((e as Error).message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [target, picking]);

  useEffect(() => {
    if (!picking || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => findProcedures(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, picking]);

  /** Give every parameter a sensible starting point: a field whose column matches its name. */
  const suggest = (list: ProcedureArg[]) => {
    const next: Record<string, unknown> = {};
    for (const arg of list.filter(x => x.INOUT === 'IN')) {
      const kept = params[arg.NAME];
      if (kept) { next[arg.NAME] = kept; continue; }
      const f = main.find(x => str(x.FLD_COLUMN).replace(/^[A-Z0-9]+_/, '') === arg.NAME)
        ?? main.find(x => str(x.FLD_COLUMN).endsWith('_' + arg.NAME));
      if (f) next[arg.NAME] = { field: str(f.FLD_ID) };
    }
    setParams(next);
  };

  const setOne = (name: string, kind: string, value: string) => {
    const spec: Record<string, unknown> =
      kind === 'today' || kind === 'now' ? { [kind]: true }
      : kind === 'const' ? { const: value !== '' && !isNaN(Number(value)) ? Number(value) : value }
      : { [kind]: value };
    setParams({ ...params, [name]: spec });
  };
  const kindOf = (name: string) => Object.keys(params[name] ?? {})[0] ?? '';
  const valueOf = (name: string) => { const v = Object.values(params[name] ?? {})[0]; return typeof v === 'boolean' ? '' : str(v); };

  if (picking)
    return (
      <Group title="Which procedure does it run?">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search, e.g. CONFIRM" className={`${input} pl-7 font-mono`} />
          {hits.length > 0 && (
            <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
              {hits.map(h => (
                <button key={h.NAME} onClick={() => { set('ACT_TARGET')(h.NAME); setPicking(false); setQ(''); }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm font-mono text-slate-700">
                  {h.NAME} <span className="text-[11px] text-slate-400 font-sans">{h.KIND.toLowerCase()}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {target && <button onClick={() => setPicking(false)} className="text-xs text-slate-500 hover:underline">Keep {target}</button>}
      </Group>
    );

  const ins = (args ?? []).filter(x => x.INOUT === 'IN');
  const unmapped = ins.filter(x => !params[x.NAME]);
  const extra = Object.keys(params).filter(n => args && !ins.some(x => x.NAME === n));

  return (
    <Group title="Which procedure does it run?">
      <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-[#6a96f7]/50 bg-[#6a96f7]/[0.05] text-sm">
        <Play size={13} className="text-[#2a54c0]" /><span className="font-mono">{target}</span>
        {loading && <Loader2 size={13} className="animate-spin text-slate-400" />}
        {!loading && args && !err && <span className="text-[11px] text-slate-400">{ins.length} parameter{ins.length === 1 ? '' : 's'}</span>}
        <button onClick={() => setPicking(true)} className="ml-auto text-xs text-[#2a54c0] hover:underline">Change</button>
      </div>
      {err && <p className="text-[11px] text-amber-700 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{err}</p>}

      {args && ins.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500">What fills each parameter</span>
            <button onClick={() => suggest(args)} className="ml-auto flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Wand2 size={12} /> Suggest</button>
          </div>
          {ins.map(arg => {
            const kind = kindOf(arg.NAME);
            return (
              <div key={arg.NAME} className="grid grid-cols-1 sm:grid-cols-[9rem_9rem_1fr] gap-2 items-center">
                <div className="min-w-0">
                  <div className="font-mono text-[12px] text-slate-700 truncate">{arg.NAME}</div>
                  <div className="text-[10px] text-slate-400">{arg.DATATYPE.toLowerCase()}</div>
                </div>
                <select value={kind} onChange={e => setOne(arg.NAME, e.target.value, '')} className={`${input} py-1.5`}>
                  <option value="">Leave empty</option>
                  {SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                {kind === 'field' && (
                  <select value={valueOf(arg.NAME)} onChange={e => setOne(arg.NAME, 'field', e.target.value)} className={`${input} py-1.5`}>
                    <option value="">Choose the field…</option>
                    {main.map(f => <option key={str(f.FLD_ID)} value={str(f.FLD_ID)}>{labelOf(f)}</option>)}
                  </select>
                )}
                {kind === 'ctx' && (
                  <select value={valueOf(arg.NAME)} onChange={e => setOne(arg.NAME, 'ctx', e.target.value)} className={`${input} py-1.5`}>
                    <option value="">Choose…</option>
                    <option value="compCode">The logged-in company</option>
                    <option value="userId">The logged-in user</option>
                  </select>
                )}
                {kind === 'const' && (
                  <input key={valueOf(arg.NAME)} defaultValue={valueOf(arg.NAME)} placeholder="The value"
                    onBlur={e => setOne(arg.NAME, 'const', e.target.value)} className={`${input} py-1.5`} />
                )}
                {kind === 'menu' && (
                  <input key={valueOf(arg.NAME)} defaultValue={valueOf(arg.NAME) || 'txnCode'} placeholder="txnCode"
                    onBlur={e => setOne(arg.NAME, 'menu', e.target.value)} className={`${input} py-1.5 font-mono`} />
                )}
                {(kind === 'today' || kind === 'now' || kind === '') && <span className="text-[11px] text-slate-400">{kind ? 'Set when it runs' : 'Not passed'}</span>}
              </div>
            );
          })}
          {unmapped.length > 0 && (
            <p className="text-[11px] text-amber-700 flex gap-1">
              <AlertTriangle size={12} className="shrink-0 mt-0.5" />
              {unmapped.map(x => x.NAME).join(', ')} {unmapped.length === 1 ? 'is' : 'are'} not passed — the procedure gets nothing for {unmapped.length === 1 ? 'it' : 'them'}.
            </p>
          )}
          {extra.length > 0 && (
            <p className="text-[11px] text-red-700 flex gap-1">
              <AlertTriangle size={12} className="shrink-0 mt-0.5" />
              {extra.join(', ')} {extra.length === 1 ? 'is' : 'are'} not {extra.length === 1 ? 'a parameter' : 'parameters'} of this procedure — publishing will refuse it.
              <button onClick={() => setParams(Object.fromEntries(Object.entries(params).filter(([n]) => !extra.includes(n))))} className="underline">Remove</button>
            </p>
          )}
        </div>
      )}
      {args && ins.length === 0 && !loading && (
        <p className="text-[11px] text-slate-500 flex gap-1"><CheckCircle2 size={12} className="shrink-0 mt-0.5 text-emerald-600" />This procedure takes no parameters.</p>
      )}
    </Group>
  );
}

