import { describe, expect, it } from 'vitest';
import { chainOf, chainProblems, paramColumns, suggestDeps } from './lookupDeps';

const country = { LKP_ID: 'country', LKP_SOURCE: 'OM_COUNTRY', LKP_FILTER: null };
const city = { LKP_ID: 'city', LKP_SOURCE: 'OM_CITY', LKP_FILTER: '[{"col":"CIT_COU_CODE","op":"=","param":"citCouCode"}]' };
const area = {
  LKP_ID: 'area', LKP_SOURCE: 'OM_AREA',
  LKP_FILTER: '[{"col":"ARE_COU_CODE","op":"=","param":"areCouCode"},{"col":"ARE_CIT_CODE","op":"=","param":"areCitCode"}]',
};
const lookups = [country, city, area];
const field = (id: string, column: string, lookup?: string, deps?: object[]) =>
  ({ FLD_ID: id, FLD_COLUMN: column, FLD_LOOKUP: lookup ?? null, FLD_LOOKUP_DEPS: deps ? JSON.stringify(deps) : null });

describe('suggestDeps', () => {
  const siblings = [
    { id: 'custCouCode', column: 'CUST_COU_CODE' }, { id: 'custCitCode', column: 'CUST_CIT_CODE' },
    { id: 'custDelCouCode', column: 'CUST_DEL_COU_CODE' }, { id: 'custDelCitCode', column: 'CUST_DEL_CIT_CODE' },
  ];
  it('matches by column name, preferring the same address block', () => {
    expect(suggestDeps('CUST_DEL_ARE_CODE', paramColumns(area), siblings)).toEqual([
      { param: 'areCouCode', field: 'custDelCouCode' }, { param: 'areCitCode', field: 'custDelCitCode' },
    ]);
    expect(suggestDeps('CUST_CIT_CODE', paramColumns(city), siblings)).toEqual([{ param: 'citCouCode', field: 'custCouCode' }]);
  });
  it('prefers the schema: a composite foreign key says which sibling feeds which column', () => {
    const fks = [{ columns: ['X_AREA', 'X_TOWN', 'X_LAND'], refTable: 'OM_AREA', refColumns: ['ARE_CODE', 'ARE_CIT_CODE', 'ARE_COU_CODE'] }];
    const odd = [{ id: 'town', column: 'X_TOWN' }, { id: 'land', column: 'X_LAND' }];
    expect(suggestDeps('X_AREA', paramColumns(area), odd, { fks, lookupTable: 'OM_AREA' })).toEqual([
      { param: 'areCouCode', field: 'land' }, { param: 'areCitCode', field: 'town' },
    ]);
  });
});

describe('chainProblems', () => {
  it('a fully wired chain has none', () => {
    const fields = [
      field('custCouCode', 'CUST_COU_CODE', 'country'),
      field('custCitCode', 'CUST_CIT_CODE', 'city', [{ param: 'citCouCode', field: 'custCouCode' }]),
      field('custAreCode', 'CUST_ARE_CODE', 'area', [{ param: 'areCouCode', field: 'custCouCode' }, { param: 'areCitCode', field: 'custCitCode' }]),
    ];
    expect(chainProblems(fields, lookups)).toEqual([]);
  });
  it('flags an unfed param, an unknown param, a missing field and a loop', () => {
    const fields = [
      field('custCitCode', 'CUST_CIT_CODE', 'city', [{ param: 'nope', field: 'ghost' }]),
      field('p', 'P', 'city', [{ param: 'citCouCode', field: 'q' }]),
      field('q', 'Q', 'city', [{ param: 'citCouCode', field: 'p' }]),
    ];
    const msgs = chainProblems(fields, lookups).map(p => `${p.field}: ${p.message}`);
    expect(msgs.some(m => m.startsWith('custCitCode') && m.includes("nothing feeds 'citCouCode'"))).toBe(true);
    expect(msgs.some(m => m.includes("no param 'nope'"))).toBe(true);
    expect(msgs.some(m => m.includes("'ghost'"))).toBe(true);
    expect(msgs.some(m => m.startsWith('p') && m.includes('depends on itself'))).toBe(true);
  });
});

describe('chainOf', () => {
  it('lists what is above and below a field', () => {
    const fields = [
      field('custCouCode', 'CUST_COU_CODE', 'country'),
      field('custCitCode', 'CUST_CIT_CODE', 'city', [{ param: 'citCouCode', field: 'custCouCode' }]),
      field('custAreCode', 'CUST_ARE_CODE', 'area', [{ param: 'areCitCode', field: 'custCitCode' }]),
    ];
    expect(chainOf('custCitCode', fields)).toEqual({ above: ['custCouCode'], below: ['custAreCode'] });
    expect(chainOf('custCouCode', fields)).toEqual({ above: [], below: ['custCitCode', 'custAreCode'] });
  });
});
