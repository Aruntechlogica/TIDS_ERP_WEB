// The record list's rules, shared by the list page and its exports so what is shown and what is exported
// agree: the date filter's presets (as on the old Sales pages), how a cell reads (an option's label, an
// amount, a dd-Mon-yyyy date, Active / Frozen), and the CSV. Free of React; tested in listView.test.ts.
import type { MasterColumnConfig } from '../masters/registry';

type Row = Record<string, unknown>;

export type DatePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear' | 'custom';

export const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: 'today', label: 'Today' }, { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 Days' }, { key: 'last30', label: 'Last 30 Days' },
  { key: 'thisMonth', label: 'This Month' }, { key: 'lastMonth', label: 'Last Month' },
  { key: 'thisYear', label: 'This Year' }, { key: 'lastYear', label: 'Last Year' },
  { key: 'custom', label: 'Custom Range' },
];

const pad = (n: number) => String(n).padStart(2, '0');
/** A local date as yyyy-mm-dd (not toISOString, which would shift it to UTC). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** An inclusive [from, to] range, yyyy-mm-dd, for a preset — `now` makes it testable. */
export function presetRange(p: DatePreset, now = new Date(), custom?: { from?: string; to?: string }): { from: string; to: string } {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const day = (yy: number, mm: number, dd: number) => isoDay(new Date(yy, mm, dd));
  switch (p) {
    case 'today': return { from: day(y, m, d), to: day(y, m, d) };
    case 'yesterday': return { from: day(y, m, d - 1), to: day(y, m, d - 1) };
    case 'last7': return { from: day(y, m, d - 6), to: day(y, m, d) };
    case 'last30': return { from: day(y, m, d - 29), to: day(y, m, d) };
    case 'thisMonth': return { from: day(y, m, 1), to: day(y, m + 1, 0) };
    case 'lastMonth': return { from: day(y, m - 1, 1), to: day(y, m, 0) };
    case 'thisYear': return { from: day(y, 0, 1), to: day(y, 11, 31) };
    case 'lastYear': return { from: day(y - 1, 0, 1), to: day(y - 1, 11, 31) };
    case 'custom': {
      const from = custom?.from || day(y, m, d), to = custom?.to || from;
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-09-01 → 01-Sep-2026, as the old pages showed dates; anything else is left as it is. */
export function prettyDate(v: unknown): string {
  const s = v == null ? '' : String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return s;
  return `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1]}`;
}

export const money = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 }) : '';
};

/** The option a stored value shows as (a document's status: 1 → Confirmed), when the column has options. */
export const optionOf = (col: MasterColumnConfig, v: unknown) =>
  v == null || v === '' ? undefined : col.options?.find(o => String(o.value) === String(v));

/** A cell as text — what the list shows and what Excel / PDF get. */
export function cellText(col: MasterColumnConfig, row: Row): string {
  const v = row[col.field];
  const opt = optionOf(col, v);
  if (opt) return opt.label;
  if (col.kind === 'flag') return v ? 'Frozen' : 'Active';
  if (v == null || v === '') return '';
  if (col.kind === 'money') return money(v);
  if (col.kind === 'date') return prettyDate(v);
  return String(v);
}

const csvCell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** The list as CSV, with a byte-order mark so Excel reads it as UTF-8 (Arabic names). */
export function toCsv(columns: MasterColumnConfig[], rows: Row[]): string {
  const lines = [columns.map(c => csvCell(c.label)).join(',')];
  for (const r of rows) lines.push(columns.map(c => csvCell(cellText(c, r))).join(','));
  return '﻿' + lines.join('\r\n');
}

/** Every row the list's filters match, page by page, up to `cap` (an export of a huge master stops there). */
export async function fetchAll(page: (offset: number, limit: number) => Promise<{ rows: Row[]; hasMore: boolean }>, cap = 5000): Promise<{ rows: Row[]; capped: boolean }> {
  const all: Row[] = [];
  for (let offset = 0; ;) {
    const p = await page(offset, 500);
    all.push(...p.rows);
    offset += p.rows.length;
    if (!p.hasMore || p.rows.length === 0) return { rows: all, capped: false };
    if (all.length >= cap) return { rows: all.slice(0, cap), capped: true };
  }
}
