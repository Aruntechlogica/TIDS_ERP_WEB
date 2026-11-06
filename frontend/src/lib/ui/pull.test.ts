import { describe, expect, it } from 'vitest';
import { clampQty, mergePulled, pickedLines, pullProblem, pullRows } from './pull';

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
