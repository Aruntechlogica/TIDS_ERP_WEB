import { describe, expect, it } from 'vitest';
import type { MasterColumnConfig } from '../masters/registry';
import { cellText, fetchAll, presetRange, prettyDate, toCsv } from './listView';

const now = new Date(2026, 10, 4);   // 4 Nov 2026, local time

describe('presetRange', () => {
  it('matches the old Sales pages', () => {
    expect(presetRange('today', now)).toEqual({ from: '2026-11-04', to: '2026-11-04' });
    expect(presetRange('yesterday', now)).toEqual({ from: '2026-11-03', to: '2026-11-03' });
    expect(presetRange('last7', now)).toEqual({ from: '2026-10-29', to: '2026-11-04' });
    expect(presetRange('last30', now)).toEqual({ from: '2026-10-06', to: '2026-11-04' });
    expect(presetRange('thisMonth', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(presetRange('lastMonth', now)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(presetRange('thisYear', now)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(presetRange('lastYear', now)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });
  it('crosses month and year ends, and orders a custom range', () => {
    expect(presetRange('lastMonth', new Date(2026, 0, 15))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetRange('yesterday', new Date(2026, 2, 1))).toEqual({ from: '2026-02-28', to: '2026-02-28' });
    expect(presetRange('custom', now, { from: '2026-11-10', to: '2026-11-01' })).toEqual({ from: '2026-11-01', to: '2026-11-10' });
    expect(presetRange('custom', now, { from: '2026-11-10' })).toEqual({ from: '2026-11-10', to: '2026-11-10' });
  });
});

describe('prettyDate', () => {
  it('shows dd-Mon-yyyy', () => {
    expect(prettyDate('2026-09-01')).toBe('01-Sep-2026');
    expect(prettyDate('2026-09-01T10:00:00')).toBe('01-Sep-2026');
    expect(prettyDate('')).toBe('');
    expect(prettyDate('soon')).toBe('soon');
  });
});

describe('cellText and toCsv', () => {
  const cols: MasterColumnConfig[] = [
    { field: 'no', label: 'Doc No' },
    { field: 'dt', label: 'Date', kind: 'date' },
    { field: 'total', label: 'Total', kind: 'money' },
    { field: 'status', label: 'Status', options: [{ value: '0', label: 'Draft' }, { value: '1', label: 'Confirmed', tone: 'emerald' }] },
    { field: 'frz', label: 'Active', kind: 'flag' },
  ];
  const row = { no: 1045, dt: '2026-11-04', total: 1234.5, status: 1, frz: false };
  it('reads a cell as the list shows it', () => {
    expect(cols.map(c => cellText(c, row))).toEqual(['1045', '04-Nov-2026', (1234.5).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 }), 'Confirmed', 'Active']);
    expect(cellText(cols[3], { status: 9 })).toBe('9');   // a value the options don't name stays as it is
    expect(cellText(cols[2], { total: null })).toBe('');
  });
  it('writes CSV with a BOM, quoting where needed', () => {
    const csv = toCsv([cols[0], { field: 'name', label: 'Customer' }], [{ no: 1, name: 'Al "Noor", LLC' }]);
    expect(csv).toBe('﻿Doc No,Customer\r\n1,"Al ""Noor"", LLC"');
  });
});

describe('fetchAll', () => {
  it('pages until there is no more, and stops at the cap', async () => {
    const data = Array.from({ length: 1200 }, (_, i) => ({ i }));
    const page = async (offset: number, limit: number) => ({ rows: data.slice(offset, offset + limit), hasMore: offset + limit < data.length });
    expect((await fetchAll(page)).rows).toHaveLength(1200);
    const capped = await fetchAll(page, 600);
    expect(capped).toEqual({ rows: data.slice(0, 600), capped: true });
  });
});
