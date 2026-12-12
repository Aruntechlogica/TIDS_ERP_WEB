import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { searchItems, type ItemHit } from '../lib/invoices';

interface Props {
  value: string;                       // current item code
  locn: string;                        // invoice location (for stock scoping)
  onChange: (code: string) => void;    // free typing
  onPick: (hit: ItemHit) => void;      // a row was chosen
  className?: string;
  placeholder?: string;
  /** The items to offer for a search text, instead of GET /api/invoices/items (a Screen Designer list). */
  search?: (term: string) => Promise<ItemHit[]>;
  /** Changes when `search` would answer differently (its params) — searched again while open. */
  searchKey?: string;
}

/**
 * Item code cell with a type-to-search popup (item code / name / stock), backed by
 * GET /api/invoices/items — or by `search` (the field's list). Picking a row fills the code; typing keeps free entry.
 */
export default function ItemPicker({ value, locn, onChange, onPick, className = '', placeholder, search, searchKey }: Props) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState(value);
  const [hits, setHits] = useState<ItemHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => { setTerm(value); }, [value]);

  // Debounced search while the popup is open. `search` is read through a ref: a new closure on every
  // parent render must not search again — only the text, the location or `searchKey` changing does.
  const searchRef = useRef(search);
  searchRef.current = search;
  useEffect(() => {
    if (!open) return;
    let stale = false;
    const h = setTimeout(() => {
      setLoading(true);
      const run = searchRef.current ?? ((t: string) => searchItems(t, locn));
      run(term.trim())
        .then(r => { if (!stale) { setHits(r); setCursor(0); } })
        .catch(() => { if (!stale) setHits([]); })
        .finally(() => { if (!stale) setLoading(false); });
    }, 250);
    return () => { stale = true; clearTimeout(h); };
  }, [term, open, locn, searchKey]);

  const place = () => {
    const r = rootRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 2, left: r.left, width: Math.max(r.width, 460) });
  };
  useLayoutEffect(() => { if (open) place(); /* eslint-disable-next-line */ }, [open]);
  useEffect(() => {
    if (!open) return;
    const onMove = () => place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const pick = (h: ItemHit) => { onPick(h); onChange(h.itemCode); setTerm(h.itemCode); setOpen(false); };

  return (
    <div ref={rootRef} className="relative">
      <input
        className={className}
        value={term}
        placeholder={placeholder}
        maxLength={20}
        onFocus={() => setOpen(true)}
        onChange={e => { const v = e.target.value.toUpperCase(); setTerm(v); onChange(v); setOpen(true); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setCursor(c => Math.min(c + 1, hits.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
          else if (e.key === 'Enter' && open && hits[cursor]) { e.preventDefault(); pick(hits[cursor]); }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && pos && createPortal(
        <div ref={panelRef} style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
          className="z-[200] rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left font-medium px-3 py-2">Item Code</th>
                  <th className="text-left font-medium px-3 py-2">Item Name</th>
                  <th className="text-left font-medium px-3 py-2">Barcode</th>
                  <th className="text-right font-medium px-3 py-2">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={4} className="px-3 py-4 text-center text-xs text-slate-400">Searching…</td></tr>
                ) : hits.length === 0 ? (
                  <tr><td colSpan={4} className="px-3 py-4 text-center text-xs text-slate-400">No matching items</td></tr>
                ) : hits.map((h, i) => (
                  <tr key={h.itemCode} onMouseEnter={() => setCursor(i)} onClick={() => pick(h)}
                    className={`cursor-pointer ${i === cursor ? 'bg-[#6a96f7]/10' : ''}`}>
                    <td className="px-3 py-1.5 font-mono font-semibold text-slate-700 whitespace-nowrap">{h.itemCode}</td>
                    <td className="px-3 py-1.5 text-slate-600">{h.itemName}</td>
                    <td className="px-3 py-1.5 text-slate-400 whitespace-nowrap">{h.barCode ?? ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{h.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
