import { describe, expect, it } from 'vitest';
import { headerNeeded, addableRefs, clampQty, headerRef, linesFromRef, linkLines, mergePulled, pickedLines, pullProblem, pullRows, refLabel } from './pull';

const so = [
  { inviSoiSysId: 11, inviItemCode: 'A', inviQty: 5, inviRate: 2 },
  { inviSoiSysId: 12, inviItemCode: 'B', inviQty: 0, inviRate: 3 },   // nothing left
  { inviSoiSysId: 13, inviItemCode: 'C', inviQty: '2.5', inviRate: 4 },
];
const newRow = () => ({ inviItemCode: '', inviQty: 1, inviRate: 0, inviFocFlag: false });

describe('pullRows', () => {
  it('offers lines with something left, starting at what is left', () => {
    const rows = pullRows(so, 'inviQty');
    expect(rows.map(r => [r.line.inviItemCode, r.max, r.qty, r.picked])).toEqual([['A', 5, 5, false], ['C', 2.5, 2.5, false]]);
  });
  it('without a qty field, offers every line uncapped', () => {
    expect(pullRows(so).map(r => r.max)).toEqual([null, null, null]);
  });
});

describe('loose units', () => {
  const lines = [{ inviItemCode: 'A', inviQty: 0, inviQtyLs: 3 }, { inviItemCode: 'B', inviQty: 0, inviQtyLs: 0 }];
  it('still offers a line with only loose units left', () => {
    expect(pullRows(lines, 'inviQty', 'inviQtyLs').map(r => r.line.inviItemCode)).toEqual(['A']);
    expect(pullRows(lines, 'inviQty')).toEqual([]);
  });
  it('accepts a picked line whose quantity is all loose', () => {
    const rows = pullRows(lines, 'inviQty', 'inviQtyLs').map(r => ({ ...r, picked: true }));
    expect(pullProblem(rows, 'inviQty', () => 'A', 'inviQtyLs')).toBeNull();
    expect(pullProblem(rows, 'inviQty', () => 'A')).toContain('above 0');
  });
  it('a repeat pull adds the loose units too', () => {
    const grid = [{ inviSoiSysId: 1, inviQty: 2, inviQtyLs: 1 }];
    const merged = mergePulled(grid, [{ inviSoiSysId: 1, inviQty: 1, inviQtyLs: 2 }],
      { qty: 'inviQty', qtyLs: 'inviQtyLs', match: 'inviSoiSysId', newRow: () => ({}) });
    expect(merged).toEqual([{ inviSoiSysId: 1, inviQty: 3, inviQtyLs: 3 }]);
  });
});

describe('clampQty', () => {
  it('keeps a quantity between 0 and what is left', () => {
    expect(clampQty(7, 5)).toBe(5);
    expect(clampQty(-1, 5)).toBe(0);
    expect(clampQty('abc', 5)).toBe(0);
    expect(clampQty('3', 5)).toBe(3);
    expect(clampQty(9, null)).toBe(9);
  });
});

describe('pullProblem', () => {
  const label = (r: { line: Record<string, unknown> }) => String(r.line.inviItemCode);
  it('needs a tick, and a quantity above 0 within what is left', () => {
    const rows = pullRows(so, 'inviQty');
    expect(pullProblem(rows, 'inviQty', label)).toMatch(/Tick/);
    expect(pullProblem([{ ...rows[0], picked: true, qty: 0 }], 'inviQty', label)).toMatch(/^A: enter/);
    expect(pullProblem([{ ...rows[0], picked: true, qty: 6 }], 'inviQty', label)).toMatch(/only 5 left/);
    expect(pullProblem([{ ...rows[0], picked: true, qty: 2 }], 'inviQty', label)).toBeNull();
  });
});

describe('pickedLines', () => {
  it("returns only ticked lines, with the user's quantity", () => {
    const rows = pullRows(so, 'inviQty').map((r, i) => ({ ...r, picked: i === 1, qty: 1.5 }));
    expect(pickedLines(rows, 'inviQty')).toEqual([{ inviSoiSysId: 13, inviItemCode: 'C', inviQty: 1.5, inviRate: 4 }]);
  });
});

describe('mergePulled', () => {
  it('replaces the blank starter row and keeps the grid defaults on new rows', () => {
    const out = mergePulled([newRow()], [{ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 2, inviRate: 2 }],
      { qty: 'inviQty', match: 'inviSoiSysId', newRow });
    expect(out).toEqual([{ inviItemCode: 'A', inviQty: 2, inviRate: 2, inviFocFlag: false, inviSoiSysId: 11 }]);
  });
  it('adds to the row of the same order line instead of repeating it', () => {
    const grid = [{ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 2, inviRate: 2, inviSysId: 900 }];
    const out = mergePulled(grid, [{ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 3, inviRate: 2 }, { inviSoiSysId: 13, inviItemCode: 'C', inviQty: 1, inviRate: 4 }],
      { qty: 'inviQty', match: 'inviSoiSysId', newRow });
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 5, inviRate: 2, inviSysId: 900 });
    expect(out[1].inviItemCode).toBe('C');
  });
  it('keeps rows the user typed, and appends when there is no match field', () => {
    const typed = { inviItemCode: 'X', inviQty: 1, inviRate: 9, inviFocFlag: false };
    const out = mergePulled([typed], [{ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 1 }], { qty: 'inviQty', newRow });
    expect(out.map(r => r.inviItemCode)).toEqual(['X', 'A']);
  });
  it('does not change the grid it was given', () => {
    const grid = [{ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 2 }];
    mergePulled(grid, [{ inviSoiSysId: 11, inviItemCode: 'A', inviQty: 3 }], { qty: 'inviQty', match: 'inviSoiSysId', newRow });
    expect(grid[0].inviQty).toBe(2);
  });
});

// Several references: a Sales Invoice pulling from Sales Orders kept in OT_INVOICE_REF.
describe('references', () => {
  // Reference rows as stored (invrSysId = INVR_SYS_ID) and the orders the list offers.
  const refs = [{ invrSysId: 101, invrRefSysId: 5, invrRefNo: 4, invrRefTxnCode: 'SO' }];
  const offered = [
    { value: '5', label: '4 · WC0325 · 22-11-2026', row: { invrRefSysId: 5, invrRefNo: 4, invrRefTxnCode: 'SO' } },
    { value: '3', label: '2 · WC0325 · 01-11-2026', row: { invrRefSysId: 3, invrRefNo: 2, invrRefTxnCode: 'SO' } },
  ];

  it('offers only the orders that are not references yet', () => {
    expect(addableRefs(offered, refs, 'invrRefSysId').map(o => o.value)).toEqual(['3']);
    expect(addableRefs(offered, [], 'invrRefSysId')).toHaveLength(2);
  });

  it("makes the header's own order the first reference, once", () => {
    expect(headerRef(3, refs, 'invrRefSysId', offered[1])).toEqual({ invrRefSysId: 3, invrRefNo: 2, invrRefTxnCode: 'SO' });
    expect(headerRef(5, refs, 'invrRefSysId', offered[0])).toBeNull();        // already a reference
    expect(headerRef('', [], 'invrRefSysId', offered[0])).toBeNull();         // no order picked
    expect(headerRef(9, [], 'invrRefSysId', undefined)).toBeNull();           // not open with these header values
  });

  it('links pulled lines to their reference row, and counts the lines a reference has', () => {
    const pulled = linkLines([{ inviSoiSysId: 15 }, { inviSoiSysId: 16 }], 'inviInvrSysId', 101);
    expect(pulled.map(l => l.inviInvrSysId)).toEqual([101, 101]);
    expect(linkLines([{ a: 1 }], undefined, 101)).toEqual([{ a: 1 }]);
    expect(linkLines([{ a: 1 }], 'inviInvrSysId', null)).toEqual([{ a: 1 }]);

    const grid = [...pulled, { inviItemCode: 'typed' }];
    expect(linesFromRef(refs[0], grid, 'inviInvrSysId', 'invrSysId')).toBe(2);
    expect(linesFromRef({ invrRefSysId: 3 }, grid, 'inviInvrSysId', 'invrSysId')).toBe(0);   // not saved yet: no key
    expect(linesFromRef(refs[0], grid, undefined, 'invrSysId')).toBe(0);
  });

  it('a repeat pull into a row pulled before references existed gives it the link', () => {
    const grid = [{ inviSoiSysId: 15, inviQty: 2 }];
    const out = mergePulled(grid, [{ inviSoiSysId: 15, inviQty: 1, inviInvrSysId: 101 }],
      { qty: 'inviQty', match: 'inviSoiSysId', link: 'inviInvrSysId', newRow: () => ({}) });
    expect(out).toEqual([{ inviSoiSysId: 15, inviQty: 3, inviInvrSysId: 101 }]);
  });

  it('names a reference by its list label, or by its own values once the list no longer offers it', () => {
    const labels = new Map(offered.map(o => [String(o.row.invrRefSysId), o.label]));
    expect(refLabel(refs[0], 'invrRefSysId', labels, ['invrRefTxnCode', 'invrRefNo'])).toBe('4 · WC0325 · 22-11-2026');
    expect(refLabel(refs[0], 'invrRefSysId', new Map(), ['invrRefTxnCode', 'invrRefNo'])).toBe('SO 4');
  });
});

describe('headerNeeded', () => {
  // A Sales Return line: Reason is required and starts from the header's Reason; the invoice fills item, qty, rate.
  const cols = [
    { name: 'csriItemCode', required: true },
    { name: 'csriResCode', required: true, fromHeader: 'csrhResCode' },
    { name: 'csriRemark', fromHeader: 'csrhRemark' },
  ];
  const fills = ['csriItemCode', 'csriQty'];

  it('asks for the header Reason while it is empty', () => {
    expect(headerNeeded(cols, fills, { csrhResCode: '' })).toEqual(['csrhResCode']);
    expect(headerNeeded(cols, fills, {})).toEqual(['csrhResCode']);
  });

  it('is satisfied once the header has it, or when the reference fills the column itself', () => {
    expect(headerNeeded(cols, fills, { csrhResCode: 'DMG' })).toEqual([]);
    expect(headerNeeded(cols, [...fills, 'csriResCode'], {})).toEqual([]);
  });

  it('ignores optional columns', () => {
    expect(headerNeeded([{ name: 'csriRemark', fromHeader: 'csrhRemark' }], [], {})).toEqual([]);
  });
});
