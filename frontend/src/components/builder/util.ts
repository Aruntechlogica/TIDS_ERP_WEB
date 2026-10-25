// Helpers shared by the Screen Builder's panels.
import type { Row } from '../../lib/ui/designer';

export const GRADIENT = 'linear-gradient(135deg, #6a96f7, #2a54c0)';
export const input = 'w-full px-2.5 py-2 text-[13px] rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/15 transition-all disabled:bg-slate-50 disabled:text-slate-400';

export const str = (v: unknown) => (v == null ? '' : String(v));
export const yes = (v: unknown) => v === 'Y';
export const camel = (col: string) => col.toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
export const guessLabel = (col: string) => col.split('_').slice(1).join(' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) || col;
export const labelOf = (f: Row | undefined) => (f ? str(f.FLD_LABEL_EN) || str(f.FLD_ID) : '?');
export const NUMERIC = new Set(['number', 'money', 'qty']);
