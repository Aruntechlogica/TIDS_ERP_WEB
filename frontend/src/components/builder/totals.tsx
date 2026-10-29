// "Add a totals card" — the PANEL template (db/ui/28, seeded in db/ui/seed/templates.sql) applied to
// a screen that already exists.
//
// A document's totals card is the section that sits on no tab: MasterPage pins it top right, shows
// its first field as the amount payable and the rest as the working above it. Nothing about it is
// special in the metadata, so the card is just a section plus one read-only calculated field per
// amount — each {"sumOf": ["<grid>", "<column>"]} over a column of the items grid.
//
// The template says what the rows are and gives a pattern for the grid column each one totals; this
// dialog matches those patterns against the screen's own grid and lets the admin correct every one.
// What it writes are ordinary draft changes, so they land in the Builder unsaved, to look at first.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Check, Info, Loader2 } from 'lucide-react';
import { listTemplates, type Draft, type PanelBody, type PanelRow, type Row } from '../../lib/ui/designer';
import { Modal, btnGhost, btnMain } from './controls';
import { GRADIENT, NUMERIC, camel, input, labelOf, str, yes } from './util';

/** A card row as the admin sees it: the template's label, the grid column it totals, where it is stored. */
type Line = { key: string; label: string; labelAr: string; field: string; column: string; on: boolean };

export function TotalsCardDialog({ draft, id, add, onClose, onAdded }: {
  draft: Draft; id: string;
  add: (table: string, row: Row) => void;
  onClose: () => void;
  onAdded: (rows: number) => void;
}) {
  const [body, setBody] = useState<PanelBody | null>(null);
  const [tplName, setTplName] = useState('Totals card');
  const [err, setErr] = useState('');

  const grids = useMemo(
    () => draft.sources.filter(s => str(s.SRC_ROLE) !== 'MAIN').map(s => ({ id: str(s.SRC_ID), table: str(s.SRC_TABLE) })),
    [draft.sources],
  );
  const [grid, setGrid] = useState(grids[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [lines, setLines] = useState<Line[]>([]);

  // The numeric columns of the chosen grid: only these can be totalled.
  const gridFields = useMemo(
    () => draft.fields.filter(f => str(f.FLD_SRC) === grid && NUMERIC.has(str(f.FLD_WIDGET))),
    [draft.fields, grid],
  );
  // Header columns the screen isn't using yet: a row put in one of them is stored, not only shown.
  const freeColumns = useMemo(() => {
    const mainTable = str(draft.sources.find(s => str(s.SRC_ROLE) === 'MAIN')?.SRC_TABLE);
    const used = new Set(draft.fields.filter(f => str(f.FLD_SRC) === 'main').map(f => str(f.FLD_COLUMN)));
    return draft.columns
      .filter(c => c.TABLE_NAME === mainTable && c.DATA_TYPE === 'NUMBER' && !used.has(c.COLUMN_NAME))
      .map(c => c.COLUMN_NAME);
  }, [draft.columns, draft.fields, draft.sources]);

  const tabs = draft.sections.filter(s => str(s.SEC_KIND) === 'TAB');
  // The adapter calls the first section that sits on no tab the card, so a screen can only have one.
  const existing = draft.sections.find(s => str(s.SEC_KIND) === 'SECTION' && !s.SEC_PARENT_ID && !s.SEC_SRC && !s.SEC_COMPONENT);

  useEffect(() => {
    listTemplates()
      .then(all => {
        const t = all.find(x => x.layout === 'PANEL' && x.panel?.rows?.length);
        if (!t?.panel) { setErr('The Totals card template is not in this database yet — run db/ui/28_UI_TEMPLATE_PANEL.sql and db/ui/seed/templates.sql.'); return; }
        setBody(t.panel);
        setTplName(t.name);
        setTitle(t.panel.section.title ?? 'Net Amount');
        setTitleAr(t.panel.section.titleAr ?? '');
      })
      .catch(e => setErr((e as Error).message));
  }, []);

  // Match each template row to a grid column (and to a header column), once the grid is known.
  useEffect(() => {
    if (!body) return;
    const taken = new Set<string>();
    const usedCols = new Set<string>();
    const rxOf = (pattern: string | null | undefined) => {
      if (!pattern) return null;
      try { return new RegExp(pattern, 'i'); } catch { return null; }
    };
    const match = (pattern: string | null | undefined, not: string | null | undefined,
                   values: { key: string; texts: string[] }[], skip: Set<string>) => {
      const rx = rxOf(pattern);
      if (!rx) return '';
      const no = rxOf(not);
      return values.find(v => !skip.has(v.key) && v.texts.some(t => rx.test(t)) && !(no && v.texts.some(t => no.test(t))))?.key ?? '';
    };
    // A grid column with a SUM footer is the one a card row means; the others are only candidates.
    const candidates = [...gridFields]
      .sort((a, b) => Number(str(b.FLD_TOTAL) === 'SUM') - Number(str(a.FLD_TOTAL) === 'SUM'))
      .map(f => ({ key: str(f.FLD_ID), texts: [str(f.FLD_ID).toLowerCase(), str(f.FLD_COLUMN).toLowerCase()] }));
    const columns = freeColumns.map(c => ({ key: c, texts: [c] }));
    // "pick" lets the specific patterns (discount, tax) claim a column before the vague one (gross).
    const found = new Map<string, { field: string; column: string }>();
    for (const r of [...body.rows].sort((a, b) => (a.pick ?? 99) - (b.pick ?? 99))) {
      const field = match(r.grid, r.gridNot, candidates, taken);
      if (field) taken.add(field);
      const column = match(r.column, r.columnNot, columns, usedCols);
      if (column) usedCols.add(column);
      found.set(r.key, { field, column });
    }
    setLines(body.rows.map((r: PanelRow) => ({
      key: r.key, label: r.label, labelAr: r.labelAr ?? '',
      field: found.get(r.key)!.field, column: found.get(r.key)!.column, on: !!found.get(r.key)!.field,
    })));
  }, [body, gridFields, freeColumns]);

  const setLine = (i: number, patch: Partial<Line>) => setLines(ls => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const picked = lines.filter(l => l.on && l.field);

  /** Write the section and its rows as draft changes. The first row is the amount payable. */
  const apply = () => {
    if (!body) return;
    const sectionIds = new Set(draft.sections.map(s => str(s.SEC_ID)));
    let secId = body.section.id || 'summary';
    for (let n = 2; sectionIds.has(secId); n++) secId = `${body.section.id || 'summary'}${n}`;
    const seqTaken = new Set(draft.sections.map(s => Number(s.SEC_SEQ)));
    const seq = seqTaken.has(body.section.seq ?? 5) ? Math.max(0, ...draft.sections.map(s => Number(s.SEC_SEQ) || 0)) + 10 : body.section.seq ?? 5;
    add('UI_SECTION', {
      SEC_SCR_ID: id, SEC_ID: secId, SEC_KIND: 'SECTION', SEC_TITLE_EN: title.trim() || 'Totals',
      SEC_TITLE_AR: titleAr.trim() || null, SEC_SEQ: seq, SEC_COLS: 1, SEC_COLLAPSED: 'N',
    });
    const fieldIds = new Set(draft.fields.filter(f => str(f.FLD_SRC) === 'main').map(f => str(f.FLD_ID)));
    picked.forEach((l, i) => {
      let fid = l.column ? camel(l.column) : l.key;
      for (let n = 2; fieldIds.has(fid); n++) fid = `${l.column ? camel(l.column) : l.key}${n}`;
      fieldIds.add(fid);
      add('UI_FIELD', {
        FLD_SCR_ID: id, FLD_SRC: 'main', FLD_ID: fid, FLD_COLUMN: l.column || null,
        FLD_LABEL_EN: l.label.trim() || l.key, FLD_LABEL_AR: l.labelAr.trim() || null,
        FLD_WIDGET: 'money', FLD_READONLY: 'Y', FLD_SEC: secId, FLD_SEQ: (i + 1) * 10,
        FLD_CALC: JSON.stringify({ sumOf: [grid, l.field] }),
      });
    });
    onAdded(picked.length);
  };

  const blocked = !!existing || grids.length === 0;

  return (
    <Modal wide title={`Add a ${tplName.toLowerCase()}`} icon={<Calculator size={17} />} onClose={onClose}
      subtitle="The card at the top right: one row per amount, each totalled from a column of the items grid."
      footer={<>
        <button onClick={onClose} className={btnGhost}>Cancel</button>
        <button onClick={apply} disabled={blocked || picked.length === 0} className={btnMain} style={{ background: GRADIENT }}>
          <Check size={15} /> Add {picked.length} row{picked.length === 1 ? '' : 's'}
        </button>
      </>}>
      {!body && !err && <div className="py-16 flex justify-center text-slate-300"><Loader2 size={22} className="animate-spin" /></div>}
      {err && <p className="text-sm text-red-600 flex items-start gap-1.5"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{err}</p>}

      {body && (
        <div className="space-y-5">
          {existing && (
            <p className="text-[13px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2.5 flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              This screen already has a card: the section <b>{str(existing.SEC_TITLE_EN) || str(existing.SEC_ID)}</b> sits on no tab, so it is the one users see
              top right. Add your amounts to it in the Builder instead.
            </p>
          )}
          {grids.length === 0 && (
            <p className="text-[13px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2.5 flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              A totals card totals a grid, and this screen has none. Add an items grid first — the New screen wizard's
              “Item grid popup” template does it in one step.
            </p>
          )}
          {!blocked && tabs.length === 0 && (
            <p className="text-[13px] text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2.5 flex items-start gap-2">
              <Info size={14} className="shrink-0 mt-0.5" />
              This screen has no tabs, so the card will show as an ordinary section down the page. Add a tab in the
              Builder and it moves to the top right.
            </p>
          )}

          {!blocked && (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="block"><span className="block text-[11px] font-medium text-slate-500 mb-1">Card title</span>
                  <input value={title} onChange={e => setTitle(e.target.value)} className={input} placeholder="e.g. Net Amount" /></label>
                <label className="block"><span className="block text-[11px] font-medium text-slate-500 mb-1">Arabic title</span>
                  <input value={titleAr} onChange={e => setTitleAr(e.target.value)} dir="rtl" className={input} /></label>
                <label className="block"><span className="block text-[11px] font-medium text-slate-500 mb-1">Totals come from</span>
                  <select value={grid} onChange={e => setGrid(e.target.value)} className={input}>
                    {grids.map(g => <option key={g.id} value={g.id}>{g.id} · {g.table}</option>)}
                  </select></label>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-[13px]">
                  <thead className="bg-slate-50/70 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2 w-8" />
                      <th className="px-3 py-2 text-left font-semibold">Row</th>
                      <th className="px-3 py-2 text-left font-semibold">Totals this grid column</th>
                      <th className="px-3 py-2 text-left font-semibold">Stored in</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lines.map((l, i) => (
                      <tr key={l.key} className={l.on ? '' : 'opacity-50'}>
                        <td className="px-3 py-2.5">
                          <input type="checkbox" checked={l.on} disabled={!l.field} onChange={e => setLine(i, { on: e.target.checked })} />
                        </td>
                        <td className="px-3 py-2.5">
                          <input value={l.label} onChange={e => setLine(i, { label: e.target.value })} className={`${input} py-1.5`} />
                          {i === 0 && <span className="text-[11px] text-slate-400">the amount payable — shown large at the bottom of the card</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <select value={l.field} onChange={e => setLine(i, { field: e.target.value, on: !!e.target.value })} className={`${input} py-1.5`}>
                            <option value="">— leave this row out —</option>
                            {gridFields.map(f => (
                              <option key={str(f.FLD_ID)} value={str(f.FLD_ID)}>
                                {labelOf(f)}{yes(f.FLD_HIDDEN) ? ' (hidden)' : ''} · {str(f.FLD_COLUMN) || 'calculated'}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <select value={l.column} onChange={e => setLine(i, { column: e.target.value })} className={`${input} py-1.5`}>
                            <option value="">Shown only, not saved</option>
                            {freeColumns.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="text-xs text-slate-500 space-y-1.5 rounded-lg bg-slate-50 border border-slate-100 p-3">
                <li>• Each row is a read-only field whose formula is the total of that grid column — change it later under <b>Calculate from other fields</b> in the Builder.</li>
                <li>• “Stored in” writes the total to a header column on save, so reports and other screens can read it. Leave it as it is and the amount is worked out for display only.</li>
                <li>• A row whose grid column this screen hasn't got (tax, when no tax behaviour is on) is left out; switch on <b>Tax</b> under Behaviours and add it afterwards.</li>
                <li>• The rows arrive as unsaved changes: look at the card in the Builder, then Save and Publish.</li>
              </ul>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
