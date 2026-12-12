// Screen Builder, Phase 2 — the visual tab of the Screen Designer. The middle is the form as users
// will see it (tabs, sections, the summary card, the items windows); columns are dragged in from the
// palette on the left, fields are dragged between sections, and the panel on the right asks plain
// questions instead of showing database columns. Every change goes through the designer's own
// edit/add/remove, so it lands in the same "Save N" batch as the table views. "Preview" saves,
// compiles the draft and renders it with the real form (saving switched off).
import { Component, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Calculator, Calendar, CalendarClock, CaseUpper, Columns3, Eye, EyeOff, GripVertical, Hash,
  Layers, ListPlus, Loader2, Lock, Package, Palette, PanelRight, Pencil, Plus, Ruler, Search, Settings2, RefreshCw, Table2,
  ToggleLeft, Trash2, Type, Wallet, X, AlignLeft, ChevronDown, Info,
} from 'lucide-react';
import { KEYS, validate, type Draft, type Row } from '../lib/ui/designer';
import { toMasterConfig } from '../lib/ui/adapter';
import type { UiScreen } from '../lib/ui/types';
import type { MasterConfig } from '../lib/masters/registry';
import type { MasterApi } from '../lib/master';
import { MasterForm } from './MasterPage';
import { Fold, Group, Segment, TextIn, Toggle } from './builder/controls';
import { GRADIENT, NUMERIC, camel, guessLabel, input, str, yes } from './builder/util';
import { RuleEditor } from './builder/rules';
import { describeRule, parseJson, ruleFromLogic } from './builder/ruleLogic';
import { FormulaEditor } from './builder/formula';
import { describeFormula, formulaInputs, type Grid } from './builder/formulaLogic';
import { LookupLinks, LookupWizard } from './builder/lookup';
import { PullCard } from './builder/pull';
import { itemListIssues } from '../lib/ui/itemList';
import { depsOf, paramColumns, suggestDeps } from './builder/lookupDeps';

const keyOf = (table: string, row: Row) => `${table}|${KEYS[table].map(k => str(row[k])).join('|')}`;
const bySeq = (a: Row, b: Row, col: string) => (Number(a[col]) || 0) - (Number(b[col]) || 0);
const isAudit = (col: string) => /_(CR|UPD)_(UID|DT)$/.test(col);

/** Field types the way a user thinks of them; the widget code is what the engine stores. */
const TYPES: { widget: string; label: string; icon: ReactNode; hint: string; lines?: boolean }[] = [
  { widget: 'text', label: 'Text', icon: <Type size={16} />, hint: 'Short text, codes, names' },
  { widget: 'textarea', label: 'Long text', icon: <AlignLeft size={16} />, hint: 'Remarks, addresses' },
  { widget: 'number', label: 'Number', icon: <Hash size={16} />, hint: 'Counts, rates, percentages' },
  { widget: 'money', label: 'Amount', icon: <Wallet size={16} />, hint: 'Money, 3 decimals' },
  { widget: 'qty', label: 'Quantity', icon: <Ruler size={16} />, hint: 'Stock quantities' },
  { widget: 'date', label: 'Date', icon: <Calendar size={16} />, hint: 'A calendar date' },
  { widget: 'datetime', label: 'Date & time', icon: <CalendarClock size={16} />, hint: 'Shown read-only' },
  { widget: 'select', label: 'Dropdown', icon: <ChevronDown size={16} />, hint: 'Pick from a list or a master' },
  { widget: 'toggle', label: 'Yes / No', icon: <ToggleLeft size={16} />, hint: 'A switch' },
  { widget: 'display', label: 'Display only', icon: <Eye size={16} />, hint: 'Shows a value, never edited' },
  { widget: 'color', label: 'Colour', icon: <Palette size={16} />, hint: 'A colour picker' },
  { widget: 'item', label: 'Item picker', icon: <Package size={16} />, hint: 'Items, with stock', lines: true },
  { widget: 'uom', label: 'Unit picker', icon: <Layers size={16} />, hint: "The item's units", lines: true },
];
const TYPE_LABEL = Object.fromEntries(TYPES.map(t => [t.widget, t.label]));
const TYPE_ICON = Object.fromEntries(TYPES.map(t => [t.widget, t.icon])) as Record<string, ReactNode>;

type Edit = (table: string, row: Row, col: string, value: unknown) => void;
type Add = (table: string, row: Row) => void;
type Remove = (table: string, row: Row, label: string) => void;
type RemoveAll = (rows: { table: string; row: Row }[], label: string) => void;
type Selection = { kind: 'field'; key: string } | { kind: 'section'; id: string } | null;
type Drag = { kind: 'column'; src: string; column: string } | { kind: 'field'; key: string };

export default function ScreenBuilder({ draft, id, edit, add, remove, removeAll, save, dirty, focus, onAdvanced }: {
  draft: Draft; id: string; edit: Edit; add: Add; remove: Remove; removeAll: RemoveAll; save: () => Promise<boolean>; dirty: number;
  /** Clicking a problem sends the user here: select this field or section and scroll to it. */
  focus?: ({ what: 'field'; src: string; id: string } | { what: 'section'; id: string } | { what: 'behaviour' }) & { n: number } | null;
  onAdvanced: () => void;
}) {
  const [mode, setMode] = useState<'design' | 'preview'>('design');
  const [sel, setSel] = useState<Selection>(null);
  const [paletteSrc, setPaletteSrc] = useState('main');
  const drag = useRef<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);   // drop target being hovered

  const sections = useMemo(() => [...draft.sections].sort((a, b) => bySeq(a, b, 'SEC_SEQ')), [draft.sections]);
  const tabs = sections.filter(s => s.SEC_KIND === 'TAB');
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const tabId = tabs.some(t => t.SEC_ID === activeTab) ? activeTab : str(tabs[0]?.SEC_ID) || null;
  const plain = sections.filter(s => s.SEC_KIND === 'SECTION');
  const lineSources = draft.sources.filter(s => s.SRC_ROLE !== 'MAIN');
  const fieldsOf = (src: string) => draft.fields.filter(f => f.FLD_SRC === src).sort((a, b) => bySeq(a, b, 'FLD_SEQ'));
  const mainFields = fieldsOf('main');
  const inSection = (secId: string | null) => mainFields.filter(f => str(f.FLD_SEC) === str(secId) && !yes(f.FLD_HIDDEN));
  const hidden = mainFields.filter(f => yes(f.FLD_HIDDEN));
  const fieldByKey = (k: string) => draft.fields.find(f => keyOf('UI_FIELD', f) === k);
  const selectedField = sel?.kind === 'field' ? fieldByKey(sel.key) : undefined;
  const selectedSection = sel?.kind === 'section' ? sections.find(s => s.SEC_ID === sel.id) : undefined;

  // A problem was clicked in the header: show that field or section (the Design view, right tab, selected).
  const focusN = useRef(-1);
  useEffect(() => {
    if (!focus || focus.what === 'behaviour' || focusN.current === focus.n) return;
    focusN.current = focus.n;
    setMode('design');
    if (focus.what === 'section') { setSel({ kind: 'section', id: focus.id }); return; }
    const f = draft.fields.find(x => str(x.FLD_SRC) === focus.src && str(x.FLD_ID) === focus.id);
    if (!f) return;
    if (focus.src !== 'main') setPaletteSrc(focus.src);
    // On a tabbed form, open the tab its section sits on.
    const sec = draft.sections.find(x => x.SEC_ID === f.FLD_SEC);
    if (sec?.SEC_PARENT_ID) setActiveTab(str(sec.SEC_PARENT_ID));
    setSel({ kind: 'field', key: keyOf('UI_FIELD', f) });
  }, [focus, draft]);

  // Bring the selected chip into view once it is on screen.
  useEffect(() => {
    if (!sel) return;
    const id = sel.kind === 'field' ? sel.key : sel.id;
    requestAnimationFrame(() => document.querySelector(`[data-builder-sel="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }, [sel]);

  // ── Placing fields ──
  /** Put `moving` (an existing field, or a new row) into `list` before `beforeKey`, and renumber the list 10, 20, 30… */
  const place = (list: Row[], moving: Row, beforeKey: string | undefined, isNew: boolean, patch: Record<string, unknown>) => {
    const mk = keyOf('UI_FIELD', moving);
    const rest = list.filter(f => keyOf('UI_FIELD', f) !== mk);
    const at = beforeKey ? Math.max(0, rest.findIndex(f => keyOf('UI_FIELD', f) === beforeKey)) : rest.length;
    const ordered = [...rest.slice(0, at), moving, ...rest.slice(at)];
    ordered.forEach((f, i) => {
      const seq = (i + 1) * 10;
      if (f === moving) {
        if (isNew) add('UI_FIELD', { ...moving, ...patch, FLD_SEQ: seq });
        else {
          if (Number(f.FLD_SEQ) !== seq) edit('UI_FIELD', f, 'FLD_SEQ', seq);
          for (const [c, v] of Object.entries(patch)) if (str(f[c]) !== str(v)) edit('UI_FIELD', f, c, v);
        }
      } else if (Number(f.FLD_SEQ) !== seq) edit('UI_FIELD', f, 'FLD_SEQ', seq);
    });
    if (isNew) setSel({ kind: 'field', key: mk });
  };

  /** A new field row for a column, with the widget and lookup a user would most likely pick. */
  const newField = (src: string, column: string): Row => {
    const table = str(draft.sources.find(s => s.SRC_ID === src)?.SRC_TABLE);
    const c = draft.columns.find(x => x.TABLE_NAME === table && x.COLUMN_NAME === column)!;
    let fid = camel(column);
    if (draft.fields.some(f => f.FLD_ID === fid)) fid = src + fid[0].toUpperCase() + fid.slice(1);
    const lookup = draft.lookups.find(l => column === str(l.LKP_VALUE_COL) || column.endsWith('_' + str(l.LKP_VALUE_COL)));
    const flag = c.CHAR_LENGTH === 1 && /_(FLAG|YN)$/.test(column);
    const widget = src !== 'main' && column.endsWith('_ITEM_CODE') ? 'item'
      : src !== 'main' && column.endsWith('_UOM_CODE') ? 'uom'
      : flag ? 'toggle' : c.DATA_TYPE === 'DATE' ? 'date' : lookup ? 'select'
      : c.DATA_TYPE === 'NUMBER' ? 'number' : (c.CHAR_LENGTH ?? 0) > 200 ? 'textarea' : 'text';
    // A dependent list (City, Area) is wired to the fields that feed it (Country, City) — and fields
    // already on the screen whose lists were waiting for this one are wired to it.
    const siblings = draft.fields.filter(x => x.FLD_SRC === src && x.FLD_COLUMN).map(x => ({ id: str(x.FLD_ID), column: str(x.FLD_COLUMN) }));
    const deps = widget === 'select' && lookup ? suggestDeps(column, paramColumns(lookup), siblings) : [];
    for (const sib of draft.fields.filter(x => x.FLD_SRC === src && x.FLD_LOOKUP && x.FLD_COLUMN)) {
      const have = depsOf(sib);
      const unfed = Object.fromEntries(Object.entries(paramColumns(draft.lookups.find(l => l.LKP_ID === sib.FLD_LOOKUP))).filter(([p]) => !have.some(d => d.param === p)));
      const more = suggestDeps(str(sib.FLD_COLUMN), unfed, [{ id: fid, column }]);
      if (more.length) edit('UI_FIELD', sib, 'FLD_LOOKUP_DEPS', JSON.stringify([...have, ...more]));
    }
    return {
      FLD_SCR_ID: id, FLD_SRC: src, FLD_ID: fid, FLD_COLUMN: column, FLD_LABEL_EN: guessLabel(column), FLD_WIDGET: widget,
      FLD_REQUIRED: c.NULLABLE === 'N' && !flag ? 'Y' : 'N', FLD_LOOKUP: widget === 'select' ? str(lookup?.LKP_ID) : null,
      FLD_LOOKUP_DEPS: deps.length ? JSON.stringify(deps) : null,
      FLD_FLAG_VALUES: flag ? 'Y,N' : null, FLD_DEFAULT: flag && c.NULLABLE === 'N' ? '{"const":"N"}' : null,
    };
  };

  const dropOnSection = (secId: string | null, beforeKey?: string) => {
    const d = drag.current;
    drag.current = null; setOver(null);
    if (!d) return;
    if (d.kind === 'column') {
      if (d.src !== 'main') return;
      place(inSection(secId), newField('main', d.column), beforeKey, true, { FLD_SEC: secId });
    } else {
      const f = fieldByKey(d.key);
      if (!f || f.FLD_SRC !== 'main') return;
      place(inSection(secId), f, beforeKey, false, { FLD_SEC: secId, FLD_HIDDEN: 'N' });
    }
  };
  const dropOnGrid = (src: string, beforeKey?: string) => {
    const d = drag.current;
    drag.current = null; setOver(null);
    if (!d) return;
    const cols = fieldsOf(src).filter(f => !yes(f.FLD_HIDDEN));
    if (d.kind === 'column') { if (d.src === src) place(cols, newField(src, d.column), beforeKey, true, {}); return; }
    const f = fieldByKey(d.key);
    if (f && f.FLD_SRC === src) place(cols, f, beforeKey, false, { FLD_HIDDEN: 'N' });
  };
  const dropOnHidden = () => {
    const d = drag.current;
    drag.current = null; setOver(null);
    if (d?.kind !== 'field') return;
    const f = fieldByKey(d.key);
    if (f && !yes(f.FLD_HIDDEN)) edit('UI_FIELD', f, 'FLD_HIDDEN', 'Y');
  };

  // Drop-zone props: highlight while hovered, accept only what fits there.
  const zone = (name: string, accepts: (d: Drag) => boolean, onDrop: () => void) => ({
    onDragOver: (e: DragEvent) => { if (drag.current && accepts(drag.current)) { e.preventDefault(); e.stopPropagation(); if (over !== name) setOver(name); } },
    onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(o => (o === name ? null : o)); },
    onDrop: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); onDrop(); },
  });
  const forMain = (d: Drag) => (d.kind === 'column' ? d.src === 'main' : fieldByKey(d.key)?.FLD_SRC === 'main');
  const forSrc = (src: string) => (d: Drag) => (d.kind === 'column' ? d.src === src : fieldByKey(d.key)?.FLD_SRC === src);
  const startDrag = (d: Drag) => (e: DragEvent) => { drag.current = d; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', JSON.stringify(d)); };
  const endDrag = () => { drag.current = null; setOver(null); };

  // ── Tabs and sections ──
  const nextSeq = () => Math.max(0, ...sections.map(s => Number(s.SEC_SEQ) || 0)) + 10;
  const freeId = (base: string) => { let n = 1; while (sections.some(s => s.SEC_ID === `${base}${n}`)) n++; return `${base}${n}`; };
  const addTab = () => {
    const tid = freeId('tab'), sid = freeId('sec'), seq = nextSeq();
    add('UI_SECTION', { SEC_SCR_ID: id, SEC_ID: tid, SEC_KIND: 'TAB', SEC_TITLE_EN: 'New tab', SEC_SEQ: seq, SEC_COLS: 3 });
    add('UI_SECTION', { SEC_SCR_ID: id, SEC_ID: sid, SEC_KIND: 'SECTION', SEC_PARENT_ID: tid, SEC_SEQ: seq + 1, SEC_COLS: 3 });
    setActiveTab(tid);
    setSel({ kind: 'section', id: tid });
  };
  const addSection = (parent: string | null) => {
    const sid = freeId('sec');
    add('UI_SECTION', { SEC_SCR_ID: id, SEC_ID: sid, SEC_KIND: 'SECTION', SEC_PARENT_ID: parent, SEC_TITLE_EN: 'New section', SEC_SEQ: nextSeq(), SEC_COLS: 3 });
    setSel({ kind: 'section', id: sid });
  };

  // ── Palette: the source's columns that aren't on the screen yet ──
  const paletteTable = str(draft.sources.find(s => s.SRC_ID === paletteSrc)?.SRC_TABLE);
  const usedCols = new Set(fieldsOf(paletteSrc).map(f => str(f.FLD_COLUMN)));
  // The company column is the engine's to fill (the logged-in company), so it is never offered.
  const compCol = str(draft.sources.find(s => s.SRC_ID === paletteSrc)?.SRC_COMP_COL);
  const free = draft.columns.filter(c => c.TABLE_NAME === paletteTable && !usedCols.has(c.COLUMN_NAME) && !isAudit(c.COLUMN_NAME) && c.COLUMN_NAME !== compCol);
  const [q, setQ] = useState('');
  const freeShown = free.filter(c => !q || c.COLUMN_NAME.includes(q.toUpperCase()) || guessLabel(c.COLUMN_NAME).toLowerCase().includes(q.toLowerCase()));
  /** Click instead of drag: into the selected section (or the grid of the palette's source). */
  const addByClick = (column: string) => addAtEnd(newField(paletteSrc, column));
  /** A new row at the end of the selected section (or of the grid of the palette's source). */
  const addAtEnd = (row: Row) => {
    if (paletteSrc !== 'main') { place(fieldsOf(paletteSrc).filter(f => !yes(f.FLD_HIDDEN)), row, undefined, true, {}); return; }
    const target = selectedSection && selectedSection.SEC_KIND === 'SECTION' && !selectedSection.SEC_SRC ? str(selectedSection.SEC_ID)
      : selectedField?.FLD_SRC === 'main' ? str(selectedField.FLD_SEC) || null
      : str((tabId ? plain.find(s => s.SEC_PARENT_ID === tabId) : plain.find(s => !s.SEC_SRC && !s.SEC_COMPONENT))?.SEC_ID) || null;
    place(inSection(target), row, undefined, true, { FLD_SEC: target });
  };
  /** A field with no column: worked out by a formula (set it in the panel), never stored. */
  const addCalculated = () => {
    let n = 1;
    while (draft.fields.some(f => f.FLD_ID === `calc${n}`)) n++;
    addAtEnd({ FLD_SCR_ID: id, FLD_SRC: paletteSrc, FLD_ID: `calc${n}`, FLD_LABEL_EN: 'New calculation', FLD_WIDGET: 'money', FLD_READONLY: 'Y', FLD_CALC: '0' });
  };

  // ── Canvas pieces ──
  const chip = (f: Row, onDropBefore: () => void, accepts: (d: Drag) => boolean, compact = false) => {
    const k = keyOf('UI_FIELD', f);
    const on = sel?.kind === 'field' && sel.key === k;
    return (
      <div key={k} data-builder-sel={k} draggable onDragStart={startDrag({ kind: 'field', key: k })} onDragEnd={endDrag}
        {...zone(`before:${k}`, accepts, onDropBefore)}
        onClick={e => { e.stopPropagation(); setSel({ kind: 'field', key: k }); }}
        title={str(f.FLD_COLUMN) ? `${str(f.FLD_ID)} · ${str(f.FLD_COLUMN)}` : str(f.FLD_ID)}
        className={`group relative rounded-lg border bg-white px-2.5 py-2 cursor-pointer transition-all ${on ? 'border-[#6a96f7] ring-2 ring-[#6a96f7]/25 shadow-sm' : 'border-slate-200 hover:border-[#6a96f7]/60 hover:shadow-sm'}
          ${over === `before:${k}` ? 'shadow-[inset_3px_0_0_#6a96f7]' : ''} ${yes(f.FLD_FRZ_FLAG) ? 'opacity-50' : ''} ${compact ? 'min-w-[8.5rem]' : ''}`}>
        <div className="flex items-center gap-1.5">
          <GripVertical size={12} className="text-slate-300 shrink-0 cursor-grab group-hover:text-slate-400" />
          <span className="text-[12px] font-medium text-slate-700 truncate">{str(f.FLD_LABEL_EN) || str(f.FLD_ID)}</span>
          {yes(f.FLD_REQUIRED) && <span className="text-red-500 text-xs" title="Must be filled in">*</span>}
          <span className="ml-auto flex items-center gap-1 text-slate-400">
            {!!f.FLD_CALC && <Calculator size={11} />}
            {f.FLD_READONLY === 'Y' && <Lock size={11} />}
            {yes(f.FLD_FRZ_FLAG) && <span className="text-[9px] uppercase">off</span>}
          </span>
        </div>
        <div className="mt-1.5 h-7 rounded-md bg-slate-50 border border-slate-100 px-2 flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
          <span className="shrink-0 text-slate-400 [&>svg]:w-3 [&>svg]:h-3">{TYPE_ICON[str(f.FLD_WIDGET)]}</span>
          {TYPE_LABEL[str(f.FLD_WIDGET)] ?? str(f.FLD_WIDGET)}{f.FLD_LOOKUP ? ` · ${str(f.FLD_LOOKUP)}` : ''}
        </div>
      </div>
    );
  };

  const sectionCard = (s: Row, opts: { summary?: boolean } = {}) => {
    const sid = str(s.SEC_ID);
    const list = inSection(sid);
    const on = sel?.kind === 'section' && sel.id === sid;
    const cols = Math.min(4, Math.max(1, Number(s.SEC_COLS) || 2));
    return (
      <div key={sid} data-builder-sel={sid} onClick={e => { e.stopPropagation(); setSel({ kind: 'section', id: sid }); }}
        className={`rounded-xl border bg-white/70 ${on ? 'border-[#6a96f7] ring-2 ring-[#6a96f7]/20' : 'border-dashed border-slate-300'} ${yes(s.SEC_FRZ_FLAG) ? 'opacity-50' : ''}`}>
        <div className="flex items-center gap-2 px-3 pt-2.5">
          <span className={`text-[11px] font-semibold uppercase tracking-wide ${opts.summary ? 'text-[#4f46e5]' : 'text-slate-500'}`}>
            {str(s.SEC_TITLE_EN) || (opts.summary ? 'Summary card' : 'Untitled section')}
          </span>
          {opts.summary && <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600">top right</span>}
          <span className="ml-auto text-[10px] text-slate-400">{list.length} field{list.length === 1 ? '' : 's'}</span>
        </div>
        <div {...zone(`sec:${sid}`, forMain, () => dropOnSection(sid))}
          className={`grid gap-2 p-3 min-h-[4.5rem] rounded-b-xl transition-colors ${over === `sec:${sid}` ? 'bg-[#6a96f7]/10' : ''}`}
          // At most the section's fields-per-row, never narrower than 150px a field (the canvas is narrower than the form).
          style={{ gridTemplateColumns: `repeat(auto-fill, minmax(max(150px, calc((100% - ${(cols - 1) * 0.5}rem) / ${opts.summary ? 1 : cols})), 1fr))` }}>
          {list.map(f => chip(f, () => dropOnSection(sid, keyOf('UI_FIELD', f)), forMain))}
          {list.length === 0 && <div className="col-span-full text-center text-[11px] text-slate-400 py-3">Drag columns or fields here</div>}
        </div>
      </div>
    );
  };

  const gridCard = (secOrSrc: { sec?: Row; src: Row }) => {
    const src = str(secOrSrc.src.SRC_ID);
    const cols = fieldsOf(src).filter(f => !yes(f.FLD_HIDDEN));
    const sid = str(secOrSrc.sec?.SEC_ID);
    const on = sel?.kind === 'section' && sel.id === sid;
    return (
      <div key={`grid:${src}`} onClick={e => { e.stopPropagation(); if (sid) setSel({ kind: 'section', id: sid }); }}
        className={`rounded-xl border bg-white ${on ? 'border-[#6a96f7] ring-2 ring-[#6a96f7]/20' : 'border-slate-200'} ${paletteSrc === src ? 'shadow-[0_0_0_3px_rgba(106,150,247,0.15)]' : ''}`}>
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-100">
          <span className="h-6 px-2 rounded-md text-[11px] font-medium text-white flex items-center gap-1" style={{ background: GRADIENT }}><Table2 size={12} />{str(secOrSrc.sec?.SEC_TITLE_EN) || src}</span>
          <span className="text-[11px] text-slate-400">window · <span className="font-mono">{str(secOrSrc.src.SRC_TABLE)}</span></span>
          <button onClick={e => { e.stopPropagation(); setPaletteSrc(src); }} className="ml-auto text-[11px] text-[#2a54c0] hover:underline">Add columns</button>
        </div>
        <div {...zone(`grid:${src}`, forSrc(src), () => dropOnGrid(src))}
          className={`flex gap-2 p-3 overflow-x-auto min-h-[5rem] transition-colors ${over === `grid:${src}` ? 'bg-[#6a96f7]/10' : ''}`}>
          {cols.map(f => chip(f, () => dropOnGrid(src, keyOf('UI_FIELD', f)), forSrc(src), true))}
          {cols.length === 0 && <div className="text-[11px] text-slate-400 m-auto">Drag this table's columns here</div>}
        </div>
      </div>
    );
  };

  const gridSections = plain.filter(s => s.SEC_SRC);
  const gridsShown = lineSources.map(src => ({ src, sec: gridSections.find(s => s.SEC_SRC === src.SRC_ID) }));
  const panels = plain.filter(s => s.SEC_COMPONENT);
  const loose = plain.filter(s => !s.SEC_PARENT_ID && !s.SEC_SRC && !s.SEC_COMPONENT);
  const summary = tabs.length ? loose.find(s => inSection(str(s.SEC_ID)).length > 0) ?? loose[0] : undefined;
  const top = inSection(null);

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-100">
        <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-sm">
          {(['design', 'preview'] as const).map(m => (
            <button key={m} onClick={() => setMode(m)} className={`flex items-center gap-1.5 px-3.5 py-1.5 ${mode === m ? 'text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              style={mode === m ? { background: GRADIENT } : undefined}>
              {m === 'design' ? <Pencil size={14} /> : <Eye size={14} />}{m === 'design' ? 'Design' : 'Preview'}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-400 hidden md:inline">
          {mode === 'design' ? 'Drag columns from the left onto the form; click anything to change it.' : 'The real form, built from the saved draft. Saving is switched off here.'}
        </span>
      </div>

      {mode === 'preview' ? <Preview id={id} save={save} dirty={dirty} /> : (
        <div className="flex-1 min-h-0 flex">
          {/* Palette */}
          <aside className="w-56 shrink-0 border-r border-slate-100 flex flex-col min-h-0 bg-slate-50/40">
            <div className="p-3 space-y-2 border-b border-slate-100">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Columns</div>
              {draft.sources.length > 1 && (
                <select value={paletteSrc} onChange={e => setPaletteSrc(e.target.value)} className={`${input} py-1.5`}>
                  {draft.sources.map(s => <option key={str(s.SRC_ID)} value={str(s.SRC_ID)}>{s.SRC_ROLE === 'MAIN' ? 'Form' : `${str(s.SRC_ID)} grid`} — {str(s.SRC_TABLE)}</option>)}
                </select>
              )}
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a column…" className={`${input} pl-7 py-1.5`} />
              </div>
            </div>
            <div className="flex-1 overflow-auto p-2 space-y-1">
              {freeShown.map(c => (
                <div key={c.COLUMN_NAME} draggable onDragStart={startDrag({ kind: 'column', src: paletteSrc, column: c.COLUMN_NAME })} onDragEnd={endDrag}
                  className="group flex items-center gap-2 px-2 py-1.5 rounded-md bg-white border border-slate-200 hover:border-[#6a96f7]/60 cursor-grab">
                  <GripVertical size={12} className="text-slate-300 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] text-slate-700 truncate">{guessLabel(c.COLUMN_NAME)}{c.NULLABLE === 'N' && <span className="text-red-500"> *</span>}</div>
                    <div className="text-[10px] text-slate-400 font-mono truncate">{c.COLUMN_NAME}</div>
                  </div>
                  <button onClick={() => addByClick(c.COLUMN_NAME)} title="Add to the form" className="p-1 rounded text-slate-400 hover:text-[#2a54c0] hover:bg-slate-50"><Plus size={13} /></button>
                </div>
              ))}
              {freeShown.length === 0 && <p className="text-[11px] text-slate-400 text-center py-6">{free.length ? 'No column matches.' : 'Every column is on the screen.'}</p>}
            </div>
            <div className="p-3 border-t border-slate-100 space-y-2">
              <button onClick={addCalculated} className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border border-dashed border-violet-300 text-[12px] text-violet-700 hover:bg-violet-50">
                <Calculator size={13} /> Calculated field
              </button>
              <p className="text-[10px] text-slate-400 leading-relaxed"><span className="text-red-500">*</span> the database needs a value. Drag onto a section, or click <Plus size={10} className="inline" />.</p>
            </div>
          </aside>

          {/* Canvas */}
          <div className="flex-1 min-w-0 overflow-auto p-4 bg-slate-50/60" onClick={() => setSel(null)}>
            <div className="max-w-5xl mx-auto space-y-4">
              {top.length > 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white/70">
                  <div className="px-3 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Top of the form</div>
                  <div {...zone('sec:', forMain, () => dropOnSection(null))} className={`grid grid-cols-3 gap-2 p-3 ${over === 'sec:' ? 'bg-[#6a96f7]/10' : ''}`}>
                    {top.map(f => chip(f, () => dropOnSection(null, keyOf('UI_FIELD', f)), forMain))}
                  </div>
                </div>
              )}

              {tabs.length > 0 ? (
                <div className="space-y-3">
                  <div className="space-y-3">
                    <div className="flex items-center gap-1 flex-wrap">
                      {tabs.map(t => {
                        const tid = str(t.SEC_ID);
                        const firstSec = plain.find(s => s.SEC_PARENT_ID === tid);
                        return (
                          <button key={tid} onClick={e => { e.stopPropagation(); setActiveTab(tid); setSel({ kind: 'section', id: tid }); }}
                            {...zone(`tab:${tid}`, forMain, () => { setActiveTab(tid); if (firstSec) dropOnSection(str(firstSec.SEC_ID)); })}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${tid === tabId ? 'text-white shadow-sm' : 'text-slate-600 bg-white border border-slate-200 hover:border-[#6a96f7]/60'}
                              ${over === `tab:${tid}` ? 'ring-2 ring-[#6a96f7]' : ''}`}
                            style={tid === tabId ? { background: 'linear-gradient(135deg, #6a96f7, #7c3aed)' } : undefined}>
                            {str(t.SEC_TITLE_EN) || tid}
                          </button>
                        );
                      })}
                      <button onClick={e => { e.stopPropagation(); addTab(); }} className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm text-[#2a54c0] border border-dashed border-[#6a96f7]/60 hover:bg-[#6a96f7]/5">
                        <Plus size={14} /> Tab
                      </button>
                    </div>
                    {plain.filter(s => s.SEC_PARENT_ID === tabId).map(s => sectionCard(s))}
                    {tabId && (
                      <button onClick={e => { e.stopPropagation(); addSection(tabId); }} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><ListPlus size={13} /> Add a section to this tab</button>
                    )}
                  </div>
                  {summary && sectionCard(summary, { summary: true })}
                </div>
              ) : (
                <>
                  {/* MasterForm's rule: titled sections become tabs once the form has more than 16 visible fields. */}
                  {loose.filter(s => s.SEC_TITLE_EN).length > 1 && mainFields.filter(f => !yes(f.FLD_HIDDEN)).length > 16 && (
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-500"><Info size={12} />This form is long, so users see each titled section as a tab.</p>
                  )}
                  {loose.map(s => sectionCard(s))}
                  <div className="flex gap-4">
                    <button onClick={e => { e.stopPropagation(); addSection(null); }} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><ListPlus size={13} /> Add a section</button>
                    <button onClick={e => { e.stopPropagation(); addTab(); }} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={13} /> Add a tab</button>
                  </div>
                </>
              )}

              {tabs.length > 0 && loose.filter(s => s !== summary).map(s => sectionCard(s))}
              {gridsShown.map(g => gridCard(g))}
              {panels.map(p => (
                <div key={str(p.SEC_ID)} onClick={e => { e.stopPropagation(); setSel({ kind: 'section', id: str(p.SEC_ID) }); }}
                  className={`rounded-xl border bg-white px-4 py-3 flex items-center gap-2 text-sm ${sel?.kind === 'section' && sel.id === p.SEC_ID ? 'border-[#6a96f7] ring-2 ring-[#6a96f7]/20' : 'border-slate-200'}`}>
                  <PanelRight size={15} className="text-[#2a54c0]" /> Custom panel <span className="font-mono text-xs text-slate-500">{str(p.SEC_COMPONENT)}</span>
                  <span className="ml-auto text-[11px] text-slate-400">built in code — shown beside the form</span>
                </div>
              ))}

              <div {...zone('hidden', d => d.kind === 'field' && forMain(d), dropOnHidden)}
                className={`rounded-xl border border-dashed px-3 py-2.5 ${over === 'hidden' ? 'border-[#6a96f7] bg-[#6a96f7]/10' : 'border-slate-300'}`}>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><EyeOff size={12} /> Hidden fields <span className="font-normal normal-case text-slate-400">— saved, not shown. Drag a field here to hide it.</span></div>
                {hidden.length > 0 && <div className="flex flex-wrap gap-2 mt-2">{hidden.map(f => chip(f, () => {}, () => false, true))}</div>}
              </div>
            </div>
          </div>

          {/* Settings panel */}
          <aside className="w-72 shrink-0 border-l border-slate-100 overflow-auto">
            {selectedField ? (
              <FieldPanel key={keyOf('UI_FIELD', selectedField)} f={selectedField} draft={draft} edit={edit} add={add} sections={plain} tabs={tabs}
                onRemove={() => { remove('UI_FIELD', selectedField, `field ${str(selectedField.FLD_ID)}`); setSel(null); }} onAdvanced={onAdvanced} />
            ) : selectedSection ? (
              <SectionPanel key={str(selectedSection.SEC_ID)} s={selectedSection} draft={draft} edit={edit} tabs={tabs} sections={sections}
                onRemove={() => {
                  const t = selectedSection;
                  // A tab goes with its (empty) sections; children first, for the parent key.
                  if (t.SEC_KIND === 'TAB')
                    removeAll([...plain.filter(x => x.SEC_PARENT_ID === t.SEC_ID).map(row => ({ table: 'UI_SECTION', row })), { table: 'UI_SECTION', row: t }], `tab ${str(t.SEC_TITLE_EN) || str(t.SEC_ID)}`);
                  else remove('UI_SECTION', t, `section ${str(t.SEC_TITLE_EN) || str(t.SEC_ID)}`);
                  setSel(null);
                }} />
            ) : (
              <div className="p-5 space-y-4 text-sm text-slate-500">
                <div className="flex items-center gap-2 text-slate-700 font-semibold"><Settings2 size={16} /> Settings</div>
                <p>Click a field, a section or a tab to change it here.</p>
                <ul className="space-y-2 text-xs">
                  <li className="flex gap-2"><GripVertical size={13} className="shrink-0 text-slate-400" />Drag a column from the left onto a section to add it.</li>
                  <li className="flex gap-2"><Columns3 size={13} className="shrink-0 text-slate-400" />Drag a field to another place, section or tab to move it.</li>
                  <li className="flex gap-2"><EyeOff size={13} className="shrink-0 text-slate-400" />Drag a field to <b>Hidden fields</b> to hide it.</li>
                  <li className="flex gap-2"><Eye size={13} className="shrink-0 text-slate-400" /><span><b>Preview</b> shows the real form. Changes reach users when you <b>Publish</b>.</span></li>
                </ul>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

// ── Field settings ──────────────────────────────────────────────────────────
function FieldPanel({ f, draft, edit, add, sections, tabs, onRemove, onAdvanced }: {
  f: Row; draft: Draft; edit: Edit; add: Add; sections: Row[]; tabs: Row[]; onRemove: () => void; onAdvanced: () => void;
}) {
  const [open, setOpen] = useState<'' | 'calc' | 'visible' | 'readonly' | 'required'>('');
  const set = (col: string) => (v: unknown) => edit('UI_FIELD', f, col, v === '' ? null : v);
  const src = str(f.FLD_SRC);
  const isLine = src !== 'main';
  const table = str(draft.sources.find(s => s.SRC_ID === src)?.SRC_TABLE);
  const col = draft.columns.find(c => c.TABLE_NAME === table && c.COLUMN_NAME === f.FLD_COLUMN);
  const widget = str(f.FLD_WIDGET);
  const numeric = ['number', 'money', 'qty'].includes(widget);
  const siblings = draft.fields.filter(x => x.FLD_SRC === src && x !== f && x.FLD_COLUMN);
  const header = draft.fields.filter(x => x.FLD_SRC === 'main');
  const tabTitle = (s: Row) => str(tabs.find(t => t.SEC_ID === s.SEC_PARENT_ID)?.SEC_TITLE_EN);
  // Conditions may test any other field of the same form or grid; a formula reads the plain ones,
  // and a header field can total a grid column.
  const ruleFields = draft.fields.filter(x => x.FLD_SRC === src && x !== f);
  const grids: Grid[] = isLine ? [] : draft.sources.filter(s => s.SRC_ROLE !== 'MAIN').map(s => ({
    src: str(s.SRC_ID), label: str(draft.sections.find(x => x.SEC_SRC === s.SRC_ID)?.SEC_TITLE_EN) || str(s.SRC_ID),
    fields: draft.fields.filter(x => x.FLD_SRC === s.SRC_ID && (NUMERIC.has(str(x.FLD_WIDGET)) || x.FLD_CALC)),
  }));
  const rule = (col: string) => describeRule(ruleFromLogic(parseJson(f[col]) ?? null, ruleFields), ruleFields);

  const chooseType = (w: string) => {
    set('FLD_WIDGET')(w);
    if (w === 'toggle' && !f.FLD_FLAG_VALUES) set('FLD_FLAG_VALUES')('Y,N');
    if (w === 'datetime' || w === 'display') set('FLD_READONLY')('Y');
  };

  return (
    <div className="p-4 space-y-5">
      <div className="flex items-start gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-800 truncate">{str(f.FLD_LABEL_EN) || str(f.FLD_ID)}</div>
          <div className="text-[11px] font-mono text-slate-400 truncate">{f.FLD_COLUMN ? `${table}.${str(f.FLD_COLUMN)}` : f.FLD_CALC ? 'calculated' : 'no column'}{col ? ` · ${col.DATA_TYPE.toLowerCase()}${col.CHAR_LENGTH ? `(${col.CHAR_LENGTH})` : ''}` : ''}</div>
        </div>
        <button onClick={onRemove} title="Remove from the screen" className="ml-auto p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
      </div>

      <Group title="Label">
        <TextIn value={f.FLD_LABEL_EN} onChange={set('FLD_LABEL_EN')} placeholder="English" />
        <TextIn value={f.FLD_LABEL_AR} onChange={set('FLD_LABEL_AR')} placeholder="العربية" rtl />
      </Group>

      <Group title="What kind of field?">
        <div className="grid grid-cols-3 gap-1.5">
          {TYPES.filter(t => !t.lines || isLine || widget === t.widget).map(t => (
            <button key={t.widget} onClick={() => chooseType(t.widget)} title={t.hint}
              className={`flex flex-col items-center gap-1 px-1 py-2 rounded-lg border text-[11px] transition-all ${widget === t.widget ? 'border-[#6a96f7] bg-[#6a96f7]/10 text-[#2a54c0] font-medium' : 'border-slate-200 text-slate-600 hover:border-[#6a96f7]/60'}`}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>
        {(widget === 'select' || widget === 'lookup') && (
          <ListSource f={f} draft={draft} set={set} add={add} formFields={ruleFields} headerFields={isLine ? header : []} table={table}
            editLookup={(row, col, v) => edit('UI_LOOKUP', row, col, v)} />
        )}
        {widget === 'item' && isLine && (
          <ItemListSource f={f} draft={draft} set={set} add={add} formFields={ruleFields} headerFields={header} table={table}
            editLookup={(row, col, v) => edit('UI_LOOKUP', row, col, v)} />
        )}
      </Group>

      {/* A header dropdown can bring the picked document's lines into a grid (the invoice's Item Pull). */}
      {!isLine && (((widget === 'select' || widget === 'lookup') && draft.sources.some(s => s.SRC_ROLE !== 'MAIN')) || !!f.FLD_PULL) && (
        <Group title="Pull lines">
          <PullCard f={f} draft={draft} set={set} add={add} editLookup={(row, col, v) => edit('UI_LOOKUP', row, col, v)} />
        </Group>
      )}

      <Group title="Rules">
        <Toggle label="Must be filled in" on={yes(f.FLD_REQUIRED)} onChange={v => set('FLD_REQUIRED')(v ? 'Y' : 'N')} />
        <div>
          <div className="text-[11px] text-slate-500 mb-1">Can be changed</div>
          <Segment value={str(f.FLD_READONLY) || 'N'} onChange={set('FLD_READONLY')}
            options={[['N', 'Always'], ['NEW_ONLY', 'Only when new'], ['Y', 'Never']]} />
        </div>
        <Toggle label="Hidden (saved, not shown)" on={yes(f.FLD_HIDDEN)} onChange={v => set('FLD_HIDDEN')(v ? 'Y' : 'N')} />
        {widget === 'text' && <Toggle label="CAPITAL LETTERS" icon={<CaseUpper size={13} />} on={yes(f.FLD_UPPER)} onChange={v => set('FLD_UPPER')(v ? 'Y' : 'N')} />}
        {numeric && (
          <div className="grid grid-cols-2 gap-2">
            <TextIn value={f.FLD_MIN} onChange={set('FLD_MIN')} placeholder="Lowest" />
            <TextIn value={f.FLD_MAX} onChange={set('FLD_MAX')} placeholder="Highest" />
          </div>
        )}
        {isLine && <Toggle label="Total under the column" on={f.FLD_TOTAL === 'SUM'} onChange={v => set('FLD_TOTAL')(v ? 'SUM' : null)} />}
      </Group>

      <Group title="Starting value">
        <DefaultEditor f={f} set={set('FLD_DEFAULT')} siblings={siblings} header={isLine ? header : []} numeric={numeric || col?.DATA_TYPE === 'NUMBER'} date={widget === 'date'} />
      </Group>

      {!isLine && (
        <Group title="Place">
          <select value={str(f.FLD_SEC)} onChange={e => set('FLD_SEC')(e.target.value || null)} className={input}>
            <option value="">Top of the form</option>
            {sections.filter(s => !s.SEC_SRC && !s.SEC_COMPONENT).map(s => (
              <option key={str(s.SEC_ID)} value={str(s.SEC_ID)}>{[tabTitle(s), str(s.SEC_TITLE_EN)].filter(Boolean).join(' › ') || str(s.SEC_ID)}</option>
            ))}
          </select>
        </Group>
      )}

      <Group title="Help for the user">
        <TextIn value={f.FLD_PLACEHOLDER_EN} onChange={set('FLD_PLACEHOLDER_EN')} placeholder="Placeholder, e.g. Enter customer name" />
        <TextIn value={f.FLD_HELP_EN} onChange={set('FLD_HELP_EN')} placeholder="Help text under the field" />
      </Group>

      {!isLine && (
        <Group title="In the record list">
          <Toggle label="Show as a column" on={yes(f.FLD_IN_LIST)} onChange={v => { set('FLD_IN_LIST')(v ? 'Y' : 'N'); if (v && !f.FLD_LIST_SEQ) set('FLD_LIST_SEQ')(Number(f.FLD_SEQ) || 10); }} />
          {yes(f.FLD_IN_LIST) && <TextIn value={f.FLD_LIST_LABEL_EN} onChange={set('FLD_LIST_LABEL_EN')} placeholder="Column header (default: the label)" />}
          {col && ['VARCHAR2', 'CHAR', 'NVARCHAR2'].includes(col.DATA_TYPE) && <Toggle label="The search box finds it" on={yes(f.FLD_SEARCHABLE)} onChange={v => set('FLD_SEARCHABLE')(v ? 'Y' : 'N')} />}
        </Group>
      )}

      <Group title="Calculated value">
        <Fold title={f.FLD_CALC ? 'Calculated from other fields' : 'Typed by the user'} open={open === 'calc'} active={!!f.FLD_CALC}
          summary={f.FLD_CALC ? describeFormula(f.FLD_CALC, ruleFields, grids) : 'Calculate it from other fields instead'}
          onToggle={() => setOpen(open === 'calc' ? '' : 'calc')}>
          <FormulaEditor value={f.FLD_CALC ?? null} fields={formulaInputs(draft.fields, f)} grids={grids} money={widget === 'money'}
            onChange={j => {
              set('FLD_CALC')(j);
              // A calculated value is never typed; a cleared one goes back to being typed.
              if (f.FLD_COLUMN || j) set('FLD_READONLY')(j ? 'Y' : 'N');
              setOpen('');
            }} />
        </Fold>
      </Group>

      <Group title="Conditions" hint="Leave a condition unset to apply the rule above always.">
        <Fold title="Show only when…" open={open === 'visible'} active={!!f.FLD_VISIBLE_RULE} summary={f.FLD_VISIBLE_RULE ? rule('FLD_VISIBLE_RULE') : 'Always shown'}
          onToggle={() => setOpen(open === 'visible' ? '' : 'visible')}>
          <RuleEditor value={f.FLD_VISIBLE_RULE ?? null} fields={ruleFields} onChange={set('FLD_VISIBLE_RULE')} />
        </Fold>
        <Fold title="Locked when…" open={open === 'readonly'} active={!!f.FLD_READONLY_RULE} summary={f.FLD_READONLY_RULE ? rule('FLD_READONLY_RULE') : 'Never locked by a condition'}
          onToggle={() => setOpen(open === 'readonly' ? '' : 'readonly')}>
          <RuleEditor value={f.FLD_READONLY_RULE ?? null} fields={ruleFields} onChange={set('FLD_READONLY_RULE')} />
        </Fold>
        <Fold title="Must be filled in when…" open={open === 'required'} active={!!f.FLD_REQUIRED_RULE} summary={f.FLD_REQUIRED_RULE ? rule('FLD_REQUIRED_RULE') : 'Only as set under Rules'}
          onToggle={() => setOpen(open === 'required' ? '' : 'required')}>
          <RuleEditor value={f.FLD_REQUIRED_RULE ?? null} fields={ruleFields} onChange={set('FLD_REQUIRED_RULE')} />
        </Fold>
      </Group>

      <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
        <Toggle label="Switched off" on={yes(f.FLD_FRZ_FLAG)} onChange={v => set('FLD_FRZ_FLAG')(v ? 'Y' : 'N')} />
        <button onClick={onAdvanced} className="ml-auto text-xs text-[#2a54c0] hover:underline">Advanced…</button>
      </div>
    </div>
  );
}

/** Where a dropdown's choices come from: a master (lookup) or a fixed list typed here. */
function ListSource({ f, draft, set, add, formFields, headerFields, table, editLookup }: {
  f: Row; draft: Draft; set: (col: string) => (v: unknown) => void; add: Add; formFields: Row[];
  /** A grid column's header fields, which its list may depend on too. */
  headerFields: Row[];
  table: string;
  editLookup: (row: Row, col: string, value: unknown) => void;
}) {
  const options: { value: string; en: string; ar?: string }[] = (() => { try { return JSON.parse(str(f.FLD_OPTIONS) || '[]'); } catch { return []; } })();
  const [fromList, setFromList] = useState(!f.FLD_LOOKUP && options.length > 0);
  const [wizard, setWizard] = useState<'new' | 'edit' | null>(null);
  const saveOptions = (o: typeof options) => set('FLD_OPTIONS')(o.length ? JSON.stringify(o) : null);
  const lookup = draft.lookups.find(l => l.LKP_ID === f.FLD_LOOKUP);
  // Picking another list clears what belonged to the old one (its params and fill columns).
  const chooseLookup = (id: string | null) => { set('FLD_LOOKUP')(id); set('FLD_LOOKUP_DEPS')(null); set('FLD_LOOKUP_FILL')(null); };
  return (
    <div className="mt-3 space-y-2 rounded-lg bg-slate-50 border border-slate-100 p-2.5">
      <Segment value={fromList ? 'list' : 'master'} onChange={v => { setFromList(v === 'list'); if (v === 'list') chooseLookup(null); else saveOptions([]); }}
        options={[['master', 'From a master'], ['list', 'A fixed list']]} />
      {!fromList ? (
        <>
          <select value={str(f.FLD_LOOKUP)} onChange={e => chooseLookup(e.target.value || null)} className={input}>
            <option value="">Choose the list…</option>
            {draft.lookups.map(l => <option key={str(l.LKP_ID)} value={str(l.LKP_ID)}>{str(l.LKP_ID)} — {str(l.LKP_SOURCE)}</option>)}
          </select>
          <button onClick={() => setWizard('new')} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> New list from a table…</button>
          {!f.FLD_LOOKUP && <p className="text-[11px] text-amber-700 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />A dropdown needs a list.</p>}
          {lookup && <LookupLinks f={f} lookup={lookup} formFields={formFields} headerFields={headerFields} table={table} set={set} onEdit={() => setWizard('edit')} />}
          {wizard && (
            <LookupWizard draft={draft} formFields={formFields} headerFields={headerFields}
              initial={wizard === 'edit' ? lookup : undefined} deps={depsOf(f)} onClose={() => setWizard(null)}
              onCreate={l => {
                if (wizard === 'edit' && lookup) {
                  // Only what changed is written; the list keeps its id (and the param names other screens feed).
                  for (const [col, v] of Object.entries(l.row)) if (str(v) !== str(lookup[col])) editLookup(lookup, col, v);
                } else {
                  add('UI_LOOKUP', l.row);
                  set('FLD_LOOKUP')(l.row.LKP_ID);
                }
                set('FLD_LOOKUP_DEPS')(l.deps.length ? JSON.stringify(l.deps) : null);
                if (wizard === 'new' || Object.keys(l.fill).length) set('FLD_LOOKUP_FILL')(Object.keys(l.fill).length ? JSON.stringify(l.fill) : null);
                setWizard(null);
              }} />
          )}
        </>
      ) : (
        <div className="space-y-1.5">
          {options.map((o, i) => (
            <div key={i} className="flex gap-1.5">
              <input defaultValue={o.value} placeholder="Code" onBlur={e => saveOptions(options.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} className={`${input} w-20 font-mono py-1.5`} />
              <input defaultValue={o.en} placeholder="Shown as" onBlur={e => saveOptions(options.map((x, j) => (j === i ? { ...x, en: e.target.value } : x)))} className={`${input} py-1.5`} />
              <button onClick={() => saveOptions(options.filter((_, j) => j !== i))} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>
            </div>
          ))}
          <button onClick={() => saveOptions([...options, { value: '', en: '' }])} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> Add a choice</button>
        </div>
      )}
    </div>
  );
}

/**
 * Where a grid's item picker gets its items: the built-in search (GET /api/invoices/items — not frozen,
 * not category 1, in stock at the document's location) or a list made here (UI_LOOKUP, e.g. over
 * UI_V_ITEM_STOCK), whose conditions the list wizard edits. Switching keeps the dependencies both
 * sides understand (the location), so a list with a "locn" param picks the header's location up as is.
 */
function ItemListSource({ f, draft, set, add, formFields, headerFields, table, editLookup }: {
  f: Row; draft: Draft; set: (col: string) => (v: unknown) => void; add: Add; formFields: Row[]; headerFields: Row[]; table: string;
  editLookup: (row: Row, col: string, value: unknown) => void;
}) {
  const [listed, setListed] = useState(!!f.FLD_LOOKUP);
  const [wizard, setWizard] = useState<'new' | 'edit' | null>(null);
  const lookup = draft.lookups.find(l => l.LKP_ID === f.FLD_LOOKUP);
  const deps = depsOf(f);
  const keepDeps = (allowed: (param: string) => boolean) => {
    const kept = deps.filter(d => allowed(d.param));
    set('FLD_LOOKUP_DEPS')(kept.length ? JSON.stringify(kept) : null);
  };
  const chooseLookup = (id: string | null) => {
    set('FLD_LOOKUP')(id);
    set('FLD_LOOKUP_FILL')(null);
    const params = paramColumns(draft.lookups.find(l => l.LKP_ID === id));
    keepDeps(p => p in params);
  };
  const builtIn = () => { setListed(false); set('FLD_LOOKUP')(null); set('FLD_LOOKUP_FILL')(null); keepDeps(p => p === 'locn' || p === 'itemCode'); };
  // Lists that look like item lists first (over a table or view with ITEM in its name).
  const lists = [...draft.lookups].sort((a, b) => Number(/ITEM/.test(str(b.LKP_SOURCE))) - Number(/ITEM/.test(str(a.LKP_SOURCE))));
  const issues = lookup ? itemListIssues(lookup) : [];
  return (
    <div className="mt-3 space-y-2 rounded-lg bg-slate-50 border border-slate-100 p-2.5">
      <div className="text-[11px] text-slate-500">Items offered by the picker</div>
      <Segment value={listed ? 'list' : 'builtin'} onChange={v => (v === 'list' ? setListed(true) : builtIn())}
        options={[['builtin', 'Standard'], ['list', 'Items list']]} />
      {!listed ? (
        <p className="text-[11px] text-slate-500">Active items in stock at the document's location (service items always), 50 at a time. Choose <b>Items list</b> to set your own conditions.</p>
      ) : (
        <>
          <select value={str(f.FLD_LOOKUP)} onChange={e => chooseLookup(e.target.value || null)} className={input}>
            <option value="">Choose the items list…</option>
            {lists.map(l => <option key={str(l.LKP_ID)} value={str(l.LKP_ID)}>{str(l.LKP_ID)} — {str(l.LKP_SOURCE)}</option>)}
          </select>
          <button onClick={() => setWizard('new')} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> New items list (e.g. from UI_V_ITEM_STOCK)…</button>
          {!f.FLD_LOOKUP && <p className="text-[11px] text-amber-700 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />Choose a list, or switch back to Standard.</p>}
          {lookup && <LookupLinks f={f} lookup={lookup} formFields={formFields} headerFields={headerFields} table={table} set={set} onEdit={() => setWizard('edit')} noFill />}
          {issues.map(i => (
            <p key={i.text} className={`text-[11px] flex gap-1 ${i.level === 'error' ? 'text-red-600' : 'text-amber-700'}`}><AlertTriangle size={12} className="shrink-0 mt-0.5" />{i.text}</p>
          ))}
          {wizard && (
            <LookupWizard draft={draft} formFields={formFields} headerFields={headerFields} itemList
              initial={wizard === 'edit' ? lookup : undefined} deps={deps} onClose={() => setWizard(null)}
              onCreate={l => {
                if (wizard === 'edit' && lookup) {
                  for (const [col, v] of Object.entries(l.row)) if (str(v) !== str(lookup[col])) editLookup(lookup, col, v);
                } else {
                  add('UI_LOOKUP', l.row);
                  set('FLD_LOOKUP')(l.row.LKP_ID);
                }
                set('FLD_LOOKUP_DEPS')(l.deps.length ? JSON.stringify(l.deps) : null);
                setWizard(null);
              }} />
          )}
        </>
      )}
    </div>
  );
}

/** FLD_DEFAULT as a question: where does the value come from when a new record opens? */
function DefaultEditor({ f, set, siblings, header, numeric, date }: {
  f: Row; set: (v: unknown) => void; siblings: Row[]; header: Row[]; numeric: boolean; date: boolean;
}) {
  const d: Record<string, unknown> = (() => { try { return JSON.parse(str(f.FLD_DEFAULT) || 'null') ?? {}; } catch { return {}; } })();
  const kind = 'const' in d ? 'const' : d.today ? 'today' : d.now ? 'now' : d.ctx === 'compCode' ? 'company' : d.ctx === 'userId' ? 'user'
    : 'menu' in d ? 'menu' : 'docNoOrMax' in d || 'docNo' in d ? 'docNo' : 'field' in d ? 'field' : 'parent' in d ? 'parent' : 'none';
  const choose = (k: string) => set(({
    none: null, const: JSON.stringify({ const: numeric ? 0 : '' }), today: '{"today":true}', now: '{"now":true}',
    company: '{"ctx":"compCode"}', user: '{"ctx":"userId"}', menu: '{"menu":"txnCode"}',
    docNo: JSON.stringify({ docNoOrMax: str(siblings.find(x => /_TXN_CODE$/.test(str(x.FLD_COLUMN)))?.FLD_ID ?? siblings[0]?.FLD_ID) }),
    field: JSON.stringify({ field: str(siblings[0]?.FLD_ID) }), parent: JSON.stringify({ parent: str(header[0]?.FLD_ID) }),
  } as Record<string, string | null>)[k]);
  const opts: [string, string][] = [
    ['none', 'Empty'], ['const', 'A fixed value'], ...(date ? [['today', 'Today']] as [string, string][] : []), ['now', 'Date & time now'],
    ['company', 'The logged-in company'], ['user', 'The logged-in user'], ['menu', "The menu's transaction code"],
    ...(numeric ? [['docNo', 'The next document number']] as [string, string][] : []), ['field', 'Copy of another field'],
    ...(header.length ? [['parent', 'A field of the header']] as [string, string][] : []),
  ];
  return (
    <div className="space-y-2">
      <select value={kind} onChange={e => choose(e.target.value)} className={input}>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {kind === 'const' && (
        <TextIn value={d.const} placeholder="The value" onChange={v => set(JSON.stringify({ const: numeric && v !== null && !isNaN(Number(v)) ? Number(v) : v ?? '' }))} />
      )}
      {(kind === 'docNo' || kind === 'field' || kind === 'parent') && (
        <select value={str(d.docNoOrMax ?? d.docNo ?? d.field ?? d.parent)} className={input}
          onChange={e => set(JSON.stringify({ [kind === 'docNo' ? ('docNo' in d ? 'docNo' : 'docNoOrMax') : kind]: e.target.value }))}>
          {(kind === 'parent' ? header : siblings).map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{str(x.FLD_LABEL_EN) || str(x.FLD_ID)}</option>)}
        </select>
      )}
      {kind === 'docNo' && <p className="text-[11px] text-slate-400">Numbered from the transaction code in the field chosen above.</p>}
    </div>
  );
}

// ── Section / tab settings ──────────────────────────────────────────────────
function SectionPanel({ s, draft, edit, tabs, sections, onRemove }: { s: Row; draft: Draft; edit: Edit; tabs: Row[]; sections: Row[]; onRemove: () => void }) {
  const set = (col: string) => (v: unknown) => edit('UI_SECTION', s, col, v === '' ? null : v);
  const [ruleOpen, setRuleOpen] = useState(false);
  const mainFields = draft.fields.filter(f => f.FLD_SRC === 'main');
  const isTab = s.SEC_KIND === 'TAB';
  const sid = str(s.SEC_ID);
  // An items window's lines (a LINE source): whether a record needs at least one to save (SRC_MIN_ROWS).
  const lineSrc = s.SEC_SRC ? draft.sources.find(x => x.SRC_ID === s.SEC_SRC && x.SRC_ROLE === 'LINE') : undefined;
  const used = isTab
    ? sections.some(x => x.SEC_PARENT_ID === sid && draft.fields.some(f => f.FLD_SEC === x.SEC_ID))
    : draft.fields.some(f => f.FLD_SEC === sid);
  // Swap places with the neighbouring tab (their order numbers trade).
  const moveTab = (dir: -1 | 1) => {
    const i = tabs.findIndex(t => t.SEC_ID === sid), n = tabs[i + dir];
    if (!n) return;
    const a = Number(s.SEC_SEQ), b = Number(n.SEC_SEQ);
    edit('UI_SECTION', s, 'SEC_SEQ', a === b ? b + dir : b);
    edit('UI_SECTION', n, 'SEC_SEQ', a);
  };
  return (
    <div className="p-4 space-y-5">
      <div className="flex items-start gap-2">
        <div>
          <div className="text-sm font-semibold text-slate-800">{isTab ? 'Tab' : s.SEC_SRC ? 'Items window' : s.SEC_COMPONENT ? 'Custom panel' : 'Section'}</div>
          <div className="text-[11px] font-mono text-slate-400">{sid}</div>
        </div>
        <button onClick={onRemove} disabled={used} title={used ? 'Move its fields out first' : 'Remove'} className="ml-auto p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"><Trash2 size={15} /></button>
      </div>
      <Group title="Title">
        <TextIn value={s.SEC_TITLE_EN} onChange={set('SEC_TITLE_EN')} placeholder={isTab ? 'Tab name' : 'Heading (optional)'} />
        <TextIn value={s.SEC_TITLE_AR} onChange={set('SEC_TITLE_AR')} placeholder="العربية" rtl />
      </Group>
      {isTab && (
        <Group title="Order">
          <div className="flex gap-2">
            <button onClick={() => moveTab(-1)} className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"><ArrowLeft size={13} /> Move left</button>
            <button onClick={() => moveTab(1)} className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-50">Move right <ArrowRight size={13} /></button>
          </div>
        </Group>
      )}
      {!isTab && !s.SEC_SRC && !s.SEC_COMPONENT && (
        <>
          <Group title="Fields per row">
            <Segment value={str(s.SEC_COLS) || '2'} onChange={v => set('SEC_COLS')(Number(v))} options={[['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]} />
          </Group>
          {tabs.length > 0 && (
            <Group title="On which tab?">
              <select value={str(s.SEC_PARENT_ID)} onChange={e => set('SEC_PARENT_ID')(e.target.value || null)} className={input}>
                <option value="">None — the summary card (top right)</option>
                {tabs.map(t => <option key={str(t.SEC_ID)} value={str(t.SEC_ID)}>{str(t.SEC_TITLE_EN) || str(t.SEC_ID)}</option>)}
              </select>
            </Group>
          )}
          {!s.SEC_PARENT_ID && tabs.length > 0 && <Toggle label="Summary card starts folded" on={yes(s.SEC_COLLAPSED)} onChange={v => set('SEC_COLLAPSED')(v ? 'Y' : 'N')} />}
        </>
      )}
      {lineSrc && (
        <Group title="Saving">
          <Toggle label="At least one line is needed to save" on={Number(lineSrc.SRC_MIN_ROWS) > 0}
            onChange={v => edit('UI_SOURCE', lineSrc, 'SRC_MIN_ROWS', v ? 1 : null)} />
          <p className="text-[11px] text-slate-400">
            {Number(lineSrc.SRC_MIN_ROWS) > 0
              ? 'A new record starts with one empty line, and Save refuses a record without lines.'
              : 'The header can be saved on its own; lines are added later (or pulled in).'}
          </p>
        </Group>
      )}
      <Group title="When">
        <Toggle label="Shown while creating a record" on={str(s.SEC_ON_CREATE) !== 'N'} onChange={v => set('SEC_ON_CREATE')(v ? 'Y' : 'N')} />
        <Toggle label="Switched off" on={yes(s.SEC_FRZ_FLAG)} onChange={v => set('SEC_FRZ_FLAG')(v ? 'Y' : 'N')} />
        <Fold title="Show only when…" open={ruleOpen} active={!!s.SEC_VISIBLE_RULE} onToggle={() => setRuleOpen(!ruleOpen)}
          summary={s.SEC_VISIBLE_RULE ? describeRule(ruleFromLogic(parseJson(s.SEC_VISIBLE_RULE) ?? null, mainFields), mainFields) : 'Always shown'}>
          <RuleEditor value={s.SEC_VISIBLE_RULE ?? null} fields={mainFields} onChange={set('SEC_VISIBLE_RULE')} />
        </Fold>
      </Group>
      {used && <p className="flex gap-1.5 text-[11px] text-slate-400"><Info size={12} className="shrink-0 mt-0.5" />To remove it, first move or hide its fields.</p>}
    </div>
  );
}

// ── Live preview ────────────────────────────────────────────────────────────
/** Every write is refused: the preview is for looking, and the server only knows the published version. */
const previewApi: MasterApi = {
  page: async () => ({ rows: [], total: 0 }) as unknown as Awaited<ReturnType<MasterApi['page']>>,
  get: async () => ({}),
  create: async () => { throw new Error('Preview — saving is switched off. Publish the screen, then open it to save records.'); },
  update: async () => { throw new Error('Preview — saving is switched off.'); },
  remove: async () => { throw new Error('Preview — saving is switched off.'); },
  // A save-first pull window (the invoice's Item Pull) then works on the form in memory.
  preview: true,
};

function Preview({ id, save, dirty }: { id: string; save: () => Promise<boolean>; dirty: number }) {
  const [state, setState] = useState<{ config?: MasterConfig; errors?: string[]; loading: boolean }>({ loading: true });
  const [n, setN] = useState(0);
  // One save per Refresh, shared by both runs: in dev React mounts the effect twice, and two
  // identical saves racing each other make Oracle's MERGE insert twice — the loser comes back a
  // duplicate key, and the preview wrongly said the save had failed.
  const saving = useRef<{ n: number; done: Promise<boolean> } | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      setState({ loading: true });
      if (saving.current?.n !== n) saving.current = { n, done: dirty ? save() : Promise.resolve(true) };
      if (!(await saving.current.done)) { setState({ loading: false, errors: ['Save failed — fix it, then refresh the preview.'] }); return; }
      const r = await validate(id).catch(e => ({ status: 'error', errors: [(e as Error).message] }) as { status: string; errors?: string[]; screen?: unknown });
      if (r.errors?.length || !r.screen) { setState({ loading: false, errors: r.errors?.length ? r.errors : ['The draft could not be compiled.'] }); return; }
      // Dropdown lists come from this draft (the compile just now keeps it for the preview).
      const base = toMasterConfig(r.screen as UiScreen, null, { draftLookups: true });
      const here = `/admin/screens/${id}`;
      if (live) setState({ loading: false, config: { ...base, api: previewApi, routes: { list: here, create: here, edit: () => here } } });
    })();
    return () => { live = false; };
    // Runs once per Refresh; save / dirty are read at that moment on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-100/70">
      <div className="flex items-center gap-2 px-5 py-2 text-xs text-amber-800 bg-amber-50 border-b border-amber-100">
        <Eye size={13} /> Preview of the saved draft, with its dropdown lists. Saving is switched off.
        <button onClick={() => setN(x => x + 1)} className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-amber-200 hover:bg-amber-50">
          {state.loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Refresh
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-4">
        {state.loading && <div className="h-full flex items-center justify-center text-slate-300"><Loader2 size={22} className="animate-spin" /></div>}
        {state.errors && (
          <div className="max-w-xl mx-auto mt-10 space-y-2">
            <p className="text-sm font-semibold text-slate-700">Fix these first:</p>
            {state.errors.map(e => <div key={e} className="flex gap-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{e}</div>)}
          </div>
        )}
        {state.config && (
          <div className="h-full rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            <PreviewBoundary><MasterForm key={n} config={state.config} mode="new" /></PreviewBoundary>
          </div>
        )}
      </div>
    </div>
  );
}

class PreviewBoundary extends Component<{ children: ReactNode }, { error?: string }> {
  state: { error?: string } = {};
  static getDerivedStateFromError(e: Error) { return { error: e.message }; }
  render() {
    return this.state.error
      ? <div className="p-8 text-sm text-red-600 flex gap-2"><AlertTriangle size={16} />The preview could not draw this form: {this.state.error}</div>
      : this.props.children;
  }
}
