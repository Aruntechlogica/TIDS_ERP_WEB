import { describe, expect, it } from 'vitest';
import { itemCols, itemHits, itemListIssues, itemParams } from './itemList';

describe('itemHits', () => {
  it('maps a list option to the picker row by the server-sent extras indexes', () => {
    const rows = [{ value: 'A1', label: 'Apple', extras: ['PCS', '6291', '12.5'] }];
    expect(itemHits(rows, { uom: 0, barCode: 1, stock: 2 })).toEqual([
      { itemCode: 'A1', itemName: 'Apple', uomCode: 'PCS', barCode: '6291', stock: 12.5 },
    ]);
  });

  it('leaves the columns the list does not have empty', () => {
    expect(itemHits([{ value: 'S', label: 'Service', extras: null }], {})).toEqual([
      { itemCode: 'S', itemName: 'Service', uomCode: null, barCode: null, stock: 0 },
    ]);
    expect(itemHits([{ value: 'B', label: 'B', extras: ['', 'x'] }], { uom: 0, stock: 1 })[0]).toMatchObject({ uomCode: null, stock: 0 });
  });
});

describe('itemParams', () => {
  it('reads row cells and header fields, and is ready only when every param is filled', () => {
    const deps = [{ param: 'locn', field: '$parent.invhLocnCode' }, { param: 'grp', field: 'grp' }];
    expect(itemParams(deps, { grp: 'G1' }, { invhLocnCode: '01' })).toEqual({ params: { locn: '01', grp: 'G1' }, ready: true });
    expect(itemParams(deps, { grp: 'G1' }, {}).ready).toBe(false);
    expect(itemParams([], {}, {})).toEqual({ params: {}, ready: true });
  });
});

describe('itemCols', () => {
  it('matches exact names first, then suffixes, like UiItemList', () => {
    expect(itemCols(['UOM_CODE', 'BAR_CODE', 'STOCK'])).toEqual({ uom: 0, barCode: 1, stock: 2 });
    expect(itemCols(['ITEM_UOM_CODE', 'LCS_STOCK'])).toEqual({ uom: 0, stock: 1 });
    expect(itemCols(['ITEM_UOM_CODE', 'UOM_CODE'])).toEqual({ uom: 1 });
  });
});

describe('itemListIssues', () => {
  it('refuses a cached list and explains missing picker columns', () => {
    const issues = itemListIssues({ LKP_CACHE: 'STATIC', LKP_EXTRA_COLS: 'UOM_CODE', LKP_MIN_CHARS: 2 });
    expect(issues.filter(i => i.level === 'error')).toHaveLength(1);
    expect(issues.filter(i => i.level === 'warn').map(i => i.text).join(' ')).toMatch(/STOCK.*BAR_CODE.*2 characters/);
  });

  it('is quiet for the seeded UI_V_ITEM_STOCK list', () => {
    expect(itemListIssues({ LKP_CACHE: 'NONE', LKP_EXTRA_COLS: 'UOM_CODE,BAR_CODE,STOCK', LKP_MIN_CHARS: 0 })).toEqual([]);
  });
});
