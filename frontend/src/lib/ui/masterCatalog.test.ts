import { describe, expect, it } from 'vitest';
import { MASTER_CANDIDATES, MENU_ID, SCREEN_ID, TABLE_NAME, parseMenus, rowProblem, suggestScreenId } from './masterCatalog';

describe('master catalogue', () => {
  it('uses valid, unique screen ids', () => {
    const ids = MASTER_CANDIDATES.map(c => c.screenId);
    expect(ids.filter(id => !SCREEN_ID.test(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never lists the same menu twice (a menu opens one screen)', () => {
    const menus = MASTER_CANDIDATES.flatMap(c => c.menus);
    expect(menus.filter(m => !MENU_ID.test(m))).toEqual([]);
    expect(menus.filter((m, i) => menus.indexOf(m) !== i)).toEqual([]);
  });

  it('names a valid table whenever it names one, and only known rows start without one', () => {
    for (const c of MASTER_CANDIDATES) {
      if (c.table) expect(TABLE_NAME.test(c.table), c.screenId).toBe(true);
      else expect(c.confidence, c.screenId).toBe('unknown');
    }
  });

  it("doesn't repeat menus the seeds already link (masters.sql, company.sql, master_menu_links.sql)", () => {
    const linked = ['ERPFNM001', 'ERPFNM003', 'ERPADM002', 'ERPOPM024', 'PHHT1', 'ERPOPM012', 'ERPOPM019', 'ERPOPM007', 'ERPOPM002',
      'ERPOPM004', 'ERPOPM008', 'ERPOPM011', 'ERPFNM002', 'ERPOPM006', 'ERPFNM006', 'ERPFNM007', 'ERPOPM010', 'ERPOPM022', 'ERPOPM018',
      'ERPOPM013', 'PHHT2', 'PHHT3', 'PHHT4', 'PHHT5', 'PHHT7'];
    expect(MASTER_CANDIDATES.flatMap(c => c.menus).filter(m => linked.includes(m))).toEqual([]);
  });
});

describe('suggestScreenId', () => {
  it('drops the module prefix and a header suffix, like the server', () => {
    expect(suggestScreenId('OM_MAKE')).toBe('make');
    expect(suggestScreenId('erp_fm_bank')).toBe('bank');
    expect(suggestScreenId('OT_SO_HEAD')).toBe('so');
    expect(suggestScreenId('FOC_SCHEME_HEAD')).toBe('foc_scheme');
    expect(SCREEN_ID.test(suggestScreenId('OM_ITEM_UOM_BARCODE'))).toBe(true);
  });
});

describe('parseMenus', () => {
  it('splits on commas, spaces and semicolons, and drops repeats', () => {
    expect(parseMenus(' ERPOPM020, PHHT13;ERPOPM020  ERPOPM02A ')).toEqual(['ERPOPM020', 'PHHT13', 'ERPOPM02A']);
    expect(parseMenus('')).toEqual([]);
  });
});

describe('rowProblem', () => {
  const ok = { table: 'OM_PRICE_LIST', screenId: 'pricelist', menus: ['ERPOPM020'] };
  it('accepts a complete row, and a lower-case table name', () => {
    expect(rowProblem(ok)).toBeNull();
    expect(rowProblem({ ...ok, table: 'om_price_list' })).toBeNull();
  });
  it('says what is missing', () => {
    expect(rowProblem({ ...ok, table: '' })).toMatch(/table/);
    expect(rowProblem({ ...ok, table: 'OM PRICE' })).toMatch(/not a table/);
    expect(rowProblem({ ...ok, screenId: 'Price List' })).toMatch(/Screen id/);
    expect(rowProblem({ ...ok, menus: ['BAD MENU!'] })).toMatch(/menu id/);
  });
});
