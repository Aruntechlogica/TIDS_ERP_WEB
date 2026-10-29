// Small controls shared by the Screen Builder's panels (ScreenBuilder.tsx and the builders in this folder).
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { GRADIENT, input, str } from './util';

export const btnGhost = 'px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50';
export const btnMain = 'flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50';

/** The designer's dialog shell: a titled card over a dimmed page, with its own scrolling body. */
export function Modal({ title, subtitle, icon, onClose, children, footer, wide }: {
  title: string; subtitle?: string; icon: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className={`w-full ${wide ? 'max-w-4xl' : 'max-w-xl'} max-h-[88vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden`}>
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100">
          <div className="h-9 w-9 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: GRADIENT }}>{icon}</div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-800">{title}</h2>
            {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-auto px-6 py-5">{children}</div>
        {footer && <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">{footer}</div>}
      </div>
    </div>
  );
}


export function Group({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      {hint && <p className="text-[11px] text-slate-400 -mt-1">{hint}</p>}
      {children}
    </div>
  );
}

export function TextIn({ value, onChange, placeholder, rtl, className = '' }: {
  value: unknown; onChange: (v: string | null) => void; placeholder?: string; rtl?: boolean; className?: string;
}) {
  // Commits on blur: one change per edit, not one per keystroke.
  return <input key={str(value)} defaultValue={str(value)} dir={rtl ? 'rtl' : undefined} placeholder={placeholder}
    onBlur={e => e.target.value !== str(value) && onChange(e.target.value === '' ? null : e.target.value)} className={`${input} ${className}`} />;
}

export function Toggle({ label, on, onChange, icon }: { label: string; on: boolean; onChange: (v: boolean) => void; icon?: ReactNode }) {
  return (
    <button onClick={() => onChange(!on)} className="flex items-center gap-2.5 text-[13px] text-slate-700 text-left">
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-[#2a54c0]' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
      </span>
      {icon}{label}
    </button>
  );
}

export function Segment({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} className={`flex-1 px-2 py-1.5 ${value === v ? 'text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          style={value === v ? { background: GRADIENT } : undefined}>{l}</button>
      ))}
    </div>
  );
}

/** A panel section that opens on a click; shows a one-line summary while closed. */
export function Fold({ title, summary, open, onToggle, children, active }: {
  title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode; active?: boolean;
}) {
  return (
    <div className={`rounded-lg border ${active ? 'border-[#6a96f7]/50 bg-[#6a96f7]/[0.04]' : 'border-slate-200'}`}>
      <button onClick={onToggle} className="w-full flex items-start gap-2 px-3 py-2 text-left">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-medium text-slate-700">{title}</div>
          <div className={`text-[11px] truncate ${active ? 'text-[#2a54c0]' : 'text-slate-400'}`}>{summary}</div>
        </div>
        <span className="text-[11px] text-[#2a54c0] shrink-0 pt-0.5">{open ? 'Close' : active ? 'Change' : 'Set'}</span>
      </button>
      {open && <div className="px-3 pb-3 space-y-2 border-t border-slate-100 pt-2.5">{children}</div>}
    </div>
  );
}
