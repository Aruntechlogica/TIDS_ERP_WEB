import { describe, expect, it } from 'vitest';
import { parsePull, pullProblems, suggestMap, writePull, type PullContext, type PullDef } from './pullCard';

// The invoice's and the sales return's FLD_PULL exactly as the seeds store them (db/ui/seed/inv.sql, sr.sql).
const INV = '{"into":"items","lookup":"doc_so_invoice_lines","param":"soh","map":{"inviSoiSysId":"SOI_SYS_ID","inviItemCode":"ITEM_CODE","inviUomCode":"UOM_CODE","inviQty":"QTY","inviQtyLs":"QTY_LS","inviRate":"RATE","inviDiscPerc":"DISC_PERC","inviFocFlag":"FOC_FLAG","inviItemDesc1":"ITEM_DESC"},"window":true,"qty":"inviQty","qtyLs":"inviQtyLs","match":"inviSoiSysId","button":{"en":"Item Pull","ar":"سحب الأصناف"},"title":{"en":"Item Pull","ar":"سحب الأصناف"}}';
const SR = '{"into":"items","lookup":"doc_inv_return_lines","param":"invh","map":{"csriInviSysId":"INVI_SYS_ID","csriItemCode":"ITEM_CODE","csriUomCode":"UOM_CODE","csriQty":"REMAINING_QTY","csriRate":"RATE","csriDiscPerc":"DISC_PERC","csriFcDiscVal":"DISC_VAL","csriItemDesc1":"ITEM_DESC"}}';

const parsed = (v: string) => {
  const p = parsePull(v);
  if (!p || p === 'broken') throw new Error('not parsed');
  return p;
};

describe('parsePull / writePull', () => {
  it('reads the invoice pull and writes it back unchanged', () => {
    const { def, raw } = parsed(INV);
    expect(def).toMatchObject({ into: 'items', lookup: 'doc_so_invoice_lines', param: 'soh', window: true, qty: 'inviQty', qtyLs: 'inviQtyLs', match: 'inviSoiSysId' });
    expect(def.button).toEqual({ en: 'Item Pull', ar: 'سحب الأصناف' });
    expect(Object.keys(def.map)).toHaveLength(9);
    expect(writePull(def, raw)).toBe(INV);
  });

  it('writes the sales return pull (no window) back unchanged', () => {
    const { def, raw } = parsed(SR);
    expect(def.window).toBe(false);
    expect(writePull(def, raw)).toBe(SR);
  });

  it('is null for no pull and broken for something that is not an object', () => {
    expect(parsePull(null)).toBeNull();
    expect(parsePull('  ')).toBeNull();
    expect(parsePull('{oops')).toBe('broken');
    expect(parsePull('[1]')).toBe('broken');
  });

  it('drops the window settings when the window is switched off', () => {
    const { def, raw } = parsed(INV);
    const out = JSON.parse(writePull({ ...def, window: false }, raw));
    expect(out).not.toHaveProperty('window');
    for (const k of ['qty', 'qtyLs', 'match', 'button', 'title']) expect(out).not.toHaveProperty(k);
    expect(out.map.inviQty).toBe('QTY');
  });

  it('keeps keys it does not know, and a plain-string button that did not change', () => {
    const { def, raw } = parsed('{"into":"g","lookup":"l","param":"p","map":{"a":"A"},"window":true,"button":"Pull","later":1}');
    expect(JSON.parse(writePull(def, raw))).toEqual({ into: 'g', lookup: 'l', param: 'p', map: { a: 'A' }, window: true, button: 'Pull', later: 1 });
  });

  it('writes no loose quantity without a quantity, and leaves out empty texts', () => {
    const def: PullDef = { into: 'g', lookup: 'l', param: 'p', map: { a: 'A', b: 'B' }, window: true, qtyLs: 'b', button: { en: '' } };
    expect(JSON.parse(writePull(def))).toEqual({ into: 'g', lookup: 'l', param: 'p', map: { a: 'A', b: 'B' }, window: true });
  });
});

describe('suggestMap', () => {
  const cols = ['SOI_SYS_ID', 'ITEM_CODE', 'UOM_CODE', 'QTY', 'QTY_LS', 'RATE', 'DISC_PERC', 'FOC_FLAG', 'ITEM_DESC'];

  it('matches grid columns to the list by name, without the table prefix', () => {
    const fields = [
      { id: 'inviSoiSysId', column: 'INVI_SOI_SYS_ID' }, { id: 'inviItemCode', column: 'INVI_ITEM_CODE' },
      { id: 'inviQty', column: 'INVI_QTY' }, { id: 'inviQtyLs', column: 'INVI_QTY_LS' }, { id: 'inviRate', column: 'INVI_RATE' },
      { id: 'inviNotes', column: 'INVI_REMARKS' },
    ];
    expect(suggestMap(fields, cols)).toEqual({
      inviSoiSysId: 'SOI_SYS_ID', inviItemCode: 'ITEM_CODE', inviQty: 'QTY', inviQtyLs: 'QTY_LS', inviRate: 'RATE',
    });
  });

  it('keeps what is already chosen and uses a column once', () => {
    const fields = [{ id: 'a', column: 'X_QTY' }, { id: 'b', column: 'Y_QTY' }];
    expect(suggestMap(fields, ['QTY', 'ITEM_CODE'], { c: 'ITEM_CODE' })).toEqual({ c: 'ITEM_CODE', a: 'QTY' });
  });

  it('does not match on a short leftover such as ID', () => {
    expect(suggestMap([{ id: 'a', column: 'INVI_SYS_ID' }], ['ID', 'SYS_ID'])).toEqual({ a: 'SYS_ID' });
    expect(suggestMap([{ id: 'a', column: 'INVI_ID' }], ['ID'])).toEqual({});
  });
});

describe('pullProblems', () => {
  const lookup = { LKP_ID: 'doc_so_invoice_lines', LKP_CACHE: 'NONE' };
  const ctx: PullContext = {
    grids: ['items'], lookup, params: ['soh'],
    lineFields: ['inviSoiSysId', 'inviItemCode', 'inviUomCode', 'inviQty', 'inviQtyLs', 'inviRate', 'inviDiscPerc', 'inviFocFlag', 'inviItemDesc1'],
    extras: ['SOI_SYS_ID', 'ITEM_CODE', 'UOM_CODE', 'QTY', 'QTY_LS', 'RATE', 'DISC_PERC', 'FOC_FLAG', 'ITEM_DESC'],
  };

  it('finds nothing wrong with the invoice pull', () => {
    expect(pullProblems(parsed(INV).def, ctx)).toEqual([]);
  });

  it('says what is missing on a new pull', () => {
    const p = pullProblems({ into: '', lookup: '', param: '', map: {}, window: true }, { ...ctx, lookup: undefined, params: [] });
    expect(p).toEqual(['Choose the grid the lines go into.', 'Choose the list of lines.', 'Fill at least one grid column.']);
  });

  it('refuses a cached list, a list with no value, and columns the list does not send', () => {
    const def: PullDef = { into: 'items', lookup: 'x', param: '', map: { inviQty: 'REMAINING_QTY' }, window: false };
    const p = pullProblems(def, { ...ctx, lookup: { LKP_ID: 'x', LKP_CACHE: 'COMPANY' }, params: [] });
    expect(p.some(s => s.includes('Make it live'))).toBe(true);
    expect(p.some(s => s.includes('takes no value'))).toBe(true);
    expect(p.some(s => s.includes("doesn't send REMAINING_QTY"))).toBe(true);
  });

  it('checks the window fields are filled columns', () => {
    const def: PullDef = { into: 'items', lookup: 'doc_so_invoice_lines', param: 'soh', map: { inviItemCode: 'ITEM_CODE' }, window: true, qty: 'inviQty', qtyLs: 'inviQtyLs', match: 'inviSoiSysId' };
    expect(pullProblems(def, ctx, id => `<${id}>`)).toEqual([
      'Quantity (<inviQty>) must be one of the filled columns.',
      'Loose quantity (<inviQtyLs>) must be one of the filled columns.',
      'Same line (<inviSoiSysId>) must be one of the filled columns.',
    ]);
  });

  it('notices a grid or field that is gone', () => {
    const def: PullDef = { into: 'old', lookup: 'doc_so_invoice_lines', param: 'soh', map: { gone: 'QTY' }, window: false };
    expect(pullProblems(def, ctx, id => id)).toEqual(['The grid "old" is no longer on this screen.', 'gone is no longer in the grid.']);
  });
});
