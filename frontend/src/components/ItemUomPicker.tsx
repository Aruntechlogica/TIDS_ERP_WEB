import { useEffect, useState } from 'react';
import { fetchItemUoms } from '../lib/invoices';

interface Props {
  itemCode: string;                       // the picked item on this line
  value: string;                          // current UOM
  onChange: (uom: string) => void;
  className?: string;
  disabled?: boolean;
}

/**
 * UOM cell for the sales-doc item grids. Loads the item's UOMs from
 * V_ITEM_BU (via GET /api/sales-masters/item-uoms?itemCode=...) the first
 * time an item code is present, and renders them as a dropdown. Falls back
 * to a free-text input while no item is picked yet so the row is still usable.
 */
export default function ItemUomPicker({ itemCode, value, onChange, className = '', disabled }: Props) {
  const [opts, setOpts] = useState<{ uomCode: string; uomName: string | null }[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const code = itemCode?.trim();
    if (!code) { setOpts(null); return; }
    let live = true;
    setLoading(true);
    fetchItemUoms(code)
      .then(rows => { if (live) setOpts(rows); })
      .catch(() => { if (live) setOpts([]); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [itemCode]);

  // No item yet — keep the plain input so the row is still editable.
  if (!itemCode?.trim()) {
    return (
      <input className={className} value={value} maxLength={3}
        onChange={e => onChange(e.target.value.toUpperCase())}
        placeholder="UOM" disabled={disabled} />
    );
  }

  // Ensure the current value is always selectable — even if it's not in the
  // freshly-loaded list (e.g. legacy row with an out-of-master UOM), it stays
  // visible instead of being silently replaced by the first option.
  const list = opts ?? [];
  const hasCurrent = !value || list.some(o => o.uomCode === value);

  return (
    <select className={className} value={value} disabled={disabled || loading}
      onChange={e => onChange(e.target.value)}>
      {!hasCurrent && <option value={value}>{value}</option>}
      {!value && <option value="">{loading ? 'Loading…' : 'UOM'}</option>}
      {list.map(o => (
        <option key={o.uomCode} value={o.uomCode} title={o.uomName ?? undefined}>
          {o.uomCode}
        </option>
      ))}
    </select>
  );
}
