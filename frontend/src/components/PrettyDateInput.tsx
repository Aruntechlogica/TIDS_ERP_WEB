// A date shown as dd-Mon-yyyy (01-Sep-2026), as the old document pages showed dates, while still using the
// browser's own date picker: the visible box is text; a transparent native date input sits under it and is
// opened on click / focus. The value stays yyyy-mm-dd.
import { useRef } from 'react';
import { prettyDate } from '../lib/ui/listView';

export default function PrettyDateInput({ value, onChange, className, disabled, placeholder = 'dd-mmm-yyyy' }: {
  value: string;
  onChange: (v: string) => void;
  className: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = ref.current;
    if (!el || disabled) return;
    // showPicker is the modern way; older browsers get focus + click.
    if (typeof el.showPicker === 'function') { try { el.showPicker(); return; } catch { /* fall through */ } }
    el.focus(); el.click();
  };
  return (
    <div className="relative">
      <input type="text" readOnly disabled={disabled} value={prettyDate(value)} placeholder={placeholder}
        onClick={openPicker} onKeyDown={e => { if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); openPicker(); } }}
        className={`${className} ${disabled ? '' : 'cursor-pointer'}`} />
      <input ref={ref} type="date" value={value} disabled={disabled} tabIndex={-1} aria-hidden
        onChange={e => onChange(e.target.value)}
        className="absolute inset-0 w-full h-full opacity-0 pointer-events-none" />
    </div>
  );
}
