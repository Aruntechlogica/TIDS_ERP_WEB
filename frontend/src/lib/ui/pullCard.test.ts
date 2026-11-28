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

// The invoice pulling from several Sales Orders (db/ui/seed/inv_multi_so.sql merges "save" and "refs" into INV).
const REFS = '"refs":{"into":"refs","lookup":"doc_so_for_invoice","params":{"refTxn":"invhRefTxnCode","cust":"invhCustCode","curr":"invhCurrCode","locn":"invhLocnCode","divn":"invhDivnCode"},"map":{"invrRefSysId":"SOH_SYS_ID","invrRefNo":"SOH_NO","invrRefTxnCode":"TXN_CODE"},"key":"invrRefSysId","link":"inviInvrSysId","add":{"en":"Add sales order","ar":"إضافة أمر بيع"},"title":{"en":"Sales orders","ar":"أوامر البيع"}}';
const INV_MULTI = `${INV.slice(0, -1)},"save":true,${REFS}}`;

describe('several documents (refs)', () => {
  const lineFields = ['inviSoiSysId', 'inviItemCode', 'inviUomCode', 'inviQty', 'inviQtyLs', 'inviRate', 'inviDiscPerc', 'inviFocFlag', 'inviItemDesc1', 'inviInvrSysId'];
  const ctx: PullContext = {
    grids: ['items'], lookup: { LKP_ID: 'doc_so_invoice_lines', LKP_CACHE: 'NONE' }, params: ['soh'], lineFields,
    extras: ['SOI_SYS_ID', 'ITEM_CODE', 'UOM_CODE', 'QTY', 'QTY_LS', 'RATE', 'DISC_PERC', 'FOC_FLAG', 'ITEM_DESC'],
    children: ['refs'],
    headerFields: ['invhRefSysId', 'invhRefTxnCode', 'invhCustCode', 'invhCurrCode', 'invhLocnCode', 'invhDivnCode'],
    refFields: ['invrSysId', 'invrInvhSysId', 'invrRefSysId', 'invrRefNo', 'invrRefTxnCode'],
    refLookup: { LKP_ID: 'doc_so_for_invoice', LKP_CACHE: 'NONE' },
    refParams: ['refTxn', 'cust', 'curr', 'locn', 'divn'],
    refExtras: ['SOH_SYS_ID', 'SOH_NO', 'TXN_CODE'],
  };

  it('reads the invoice setting and writes it back unchanged', () => {
    const { def, raw } = parsed(INV_MULTI);
    expect(def.save).toBe(true);
    expect(def.refs).toMatchObject({ into: 'refs', lookup: 'doc_so_for_invoice', key: 'invrRefSysId', link: 'inviInvrSysId' });
    expect(def.refs!.params.cust).toBe('invhCustCode');
    expect(def.refs!.add).toEqual({ en: 'Add sales order', ar: 'إضافة أمر بيع' });
    expect(writePull(def, raw)).toBe(INV_MULTI);
  });

  it('a single-document pull stays without save or refs', () => {
    const { def, raw } = parsed(INV);
    expect(def).not.toHaveProperty('save');
    expect(def).not.toHaveProperty('refs');
    expect(writePull(def, raw)).toBe(INV);
  });

  it('drops save and refs with the window, and refs on their own', () => {
    const { def, raw } = parsed(INV_MULTI);
    const off = JSON.parse(writePull({ ...def, window: false }, raw));
    expect(off).not.toHaveProperty('save');
    expect(off).not.toHaveProperty('refs');
    const single = JSON.parse(writePull({ ...def, refs: undefined }, raw));
    expect(single).not.toHaveProperty('refs');
    expect(single.save).toBe(true);
  });

  it('finds nothing wrong with the invoice setting', () => {
    expect(pullProblems(parsed(INV_MULTI).def, ctx)).toEqual([]);
  });

  it('says what is missing when several documents are first switched on', () => {
    const def = { ...parsed(INV).def, refs: { into: '', lookup: '', params: {}, map: {}, key: '' } };
    expect(pullProblems(def, ctx)).toEqual([
      'Choose the list that keeps the documents.',
      'Choose the list of documents that can be added.',
      'Fill at least one field of the documents list.',
      'Choose the field that identifies the document (it is passed to the list of lines).',
    ]);
  });

  it("mirrors Publish: the window, a child list, a live list, every value fed, columns sent, the id filled, the link in the grid", () => {
    const { def } = parsed(INV_MULTI);
    const bad = {
      ...def, window: false,
      refs: { ...def.refs!, into: 'items', params: { ...def.refs!.params, divn: '', zone: 'invhLocnCode', curr: 'invhGone' }, map: { invrRefNo: 'SOH_DT' }, link: 'inviGone' },
    };
    const p = pullProblems(bad, { ...ctx, refLookup: { LKP_ID: 'doc_so_for_invoice', LKP_CACHE: 'COMPANY' } }, id => id);
    expect(p).toContain('Several documents are picked in the window: choose "Pick lines in a window".');
    expect(p).toContain(`"items" is not one of this screen's own lists, so it can't keep the documents.`);
    expect(p.some(s => s.includes('Make it live'))).toBe(true);
    expect(p).toContain('Choose the field that narrows the documents list by "divn".');
    expect(p).toContain('The documents list has no value "zone" any more.');
    expect(p).toContain('"invhGone" (for "curr") is not a field of this screen.');
    expect(p).toContain("The documents list doesn't send SOH_DT yet, so invrRefNo would stay empty.");
    expect(p).toContain("The document's id (invrRefSysId) must be one of the filled fields.");
    expect(p).toContain('inviGone is no longer in the grid.');
  });
});
