import { describe, expect, it } from 'vitest';
import type { GridConfig } from '../masters/registry';
import { rowChanged, withChildChanges } from './children';

const grid = (source: string, child: boolean): GridConfig => ({
  source,
  title: source,
  minRows: 0,
  child: child || undefined,
  newRow: () => ({}),
  columns: [
    { name: 'comp', label: 'Company', widget: 'lookup' },
    { name: 'term', label: 'Term', widget: 'lookup' },
    { name: 'frz', label: 'Freeze', widget: 'toggle' },
  ],
});

const terms = grid('paymentTerms', true);
const loaded = [
  { _key: 'C1~001~D1~30', comp: '001', term: '30', frz: false, hiddenSysId: 7 },
  { _key: 'C1~002~D1~60', comp: '002', term: '60', frz: false, hiddenSysId: 8 },
];

describe('rowChanged', () => {
  it('counts only the grid columns, and reads 30 and "30" as the same', () => {
    expect(rowChanged(terms, { ...loaded[0], term: 30, hiddenSysId: 99 }, loaded[0])).toBe(false);
    expect(rowChanged(terms, { ...loaded[0], frz: true }, loaded[0])).toBe(true);
  });

  it('treats null, undefined and "" alike', () => {
    expect(rowChanged(terms, { comp: '001', term: '', frz: null }, { comp: '001', term: null })).toBe(false);
  });

  it('a row with no loaded original is changed', () => {
    expect(rowChanged(terms, loaded[0], undefined)).toBe(true);
  });
});

describe('withChildChanges', () => {
  const original = { custCode: 'C1', _lines: { paymentTerms: loaded } };

  it('marks edited and untouched rows, keeps new rows bare, and lists removed rows', () => {
    const form = {
      custCode: 'C1',
      _lines: { paymentTerms: [{ ...loaded[0], term: '45' }, { comp: '003', term: '30', frz: false }] },
    };
    const body = withChildChanges(form, original, [terms]);
    const rows = (body._lines as Record<string, Record<string, unknown>[]>).paymentTerms;
    expect(rows[0]).toMatchObject({ _key: 'C1~001~D1~30', _changed: true, term: '45' });
    expect(rows[1]).not.toHaveProperty('_key');
    expect(rows[1]).not.toHaveProperty('_changed');
    expect(body._removed).toEqual({ paymentTerms: ['C1~002~D1~60'] });
  });

  it('an untouched grid sends its rows as unchanged and removes nothing', () => {
    const body = withChildChanges({ custCode: 'C1', _lines: { paymentTerms: loaded } }, original, [terms]);
    const rows = (body._lines as Record<string, Record<string, unknown>[]>).paymentTerms;
    expect(rows.map(r => r._changed)).toEqual([false, false]);
    expect(body._removed).toEqual({ paymentTerms: [] });
  });

  it('leaves out a child grid the form does not carry, instead of removing its stored rows', () => {
    // A pull window saves only the pulled lines: the stored references must stay as they are.
    const form = { custCode: 'C1', _lines: { items: [{ comp: '001' }] } };
    const body = withChildChanges(form, original, [terms, grid('items', false)]);
    expect(body).toBe(form);
    expect(body).not.toHaveProperty('_removed');
  });

  it('leaves document line grids and a form without child grids alone', () => {
    const items = grid('items', false);
    const form = { _lines: { items: [{ comp: '001' }] } };
    expect(withChildChanges(form, undefined, [items])).toBe(form);
    expect(withChildChanges(form, undefined, undefined)).toBe(form);
  });

  it('on create every row is new', () => {
    const body = withChildChanges({ custCode: 'NEW', _lines: { paymentTerms: [{ comp: '001', term: '30' }] } }, undefined, [terms]);
    expect((body._lines as Record<string, Record<string, unknown>[]>).paymentTerms[0]).not.toHaveProperty('_changed');
    expect(body._removed).toEqual({ paymentTerms: [] });
  });
});
