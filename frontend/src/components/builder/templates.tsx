// Screen Builder, Phase 4 — templates made from screens: "Save as template", the Templates manager
// (versions, roll back, rename, hide, delete) and the review of a template's changes on a screen
// built from it. The server side is UiDesignerController.TemplateVersions.cs.
import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle, Check, Eye, EyeOff, FileText, History, LayoutTemplate, Loader2, Minus, Pencil, Plus, RefreshCw, RotateCcw, Trash2, X,
} from 'lucide-react';
import {
  applyTemplateReview, deleteTemplate, manageTemplates, rollbackTemplate, saveAsTemplate, templateMeta, templateReview, templateVersions,
  type ManagedTemplate, type ReviewChange, type TemplateReview, type TemplateVersion,
} from '../../lib/ui/designer';
import { Segment } from './controls';
import { GRADIENT, input } from './util';

function Modal({ title, subtitle, icon, onClose, children, footer, wide }: {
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

const btnGhost = 'px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50';
const btnMain = 'flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50';

// ── Save as template ────────────────────────────────────────────────────────
export function SaveTemplateDialog({ screenId, screenTitle, linked, dirty, save, onClose, onSaved }: {
  screenId: string; screenTitle: string;
  /** The template this screen is linked to, when it is a saved (not built-in) one that came from this screen. */
  linked: { id: string; name: string; version: number } | null;
  dirty: number; save: () => Promise<boolean>; onClose: () => void; onSaved: (id: string, version: number, isNew: boolean) => void;
}) {
  const [mode, setMode] = useState<'update' | 'new'>(linked ? 'update' : 'new');
  const [name, setName] = useState(`${screenTitle} template`);
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try {
      if (dirty && !(await save())) { setBusy(false); return; }
      const r = await saveAsTemplate(mode === 'update' && linked
        ? { screenId, templateId: linked.id, note }
        : { screenId, name, description, note });
      onSaved(r.templateId, r.version, mode === 'new');
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal title="Save as template" subtitle="Reuse this screen's tabs, fields, rules and formulas for other tables." icon={<LayoutTemplate size={17} />} onClose={onClose}
      footer={<>
        <button onClick={onClose} disabled={busy} className={btnGhost}>Cancel</button>
        <button onClick={go} disabled={busy || (mode === 'new' && !name.trim())} className={btnMain} style={{ background: GRADIENT }}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {mode === 'update' ? `Save as v${(linked?.version ?? 0) + 1}` : 'Save template'}
        </button>
      </>}>
      <div className="space-y-4">
        {linked && (
          <Segment value={mode} onChange={v => setMode(v as 'update' | 'new')}
            options={[['update', `Update "${linked.name}"`], ['new', 'A new template']]} />
        )}
        {mode === 'new' && (
          <>
            <label className="block"><span className="block text-[11px] font-medium text-slate-500 mb-1">Name</span>
              <input value={name} onChange={e => setName(e.target.value)} className={input} placeholder="e.g. Purchase document" /></label>
            <label className="block"><span className="block text-[11px] font-medium text-slate-500 mb-1">Description (shown in the New screen wizard)</span>
              <input value={description} onChange={e => setDescription(e.target.value)} className={input} placeholder="e.g. Supplier documents with items, tax and Net Amount" /></label>
          </>
        )}
        <label className="block"><span className="block text-[11px] font-medium text-slate-500 mb-1">What is in this version? (optional)</span>
          <input value={note} onChange={e => setNote(e.target.value)} className={input} placeholder="e.g. Added Ship Location, renamed Document Date" maxLength={250} /></label>
        <ul className="text-xs text-slate-500 space-y-1.5 rounded-lg bg-slate-50 border border-slate-100 p-3">
          <li>• Fields are matched by column name without the table prefix — <span className="font-mono">PH_SUPP_CODE</span> fits <span className="font-mono">GH_SUPP_CODE</span>, <span className="font-mono">SOH_SUPP_CODE</span>…</li>
          <li>• Formulas, rules, starting values and list links come along.</li>
          {mode === 'update' && <li>• Screens built from it are offered the changes to review; nothing changes on them until they choose.</li>}
          {dirty > 0 && <li className="text-amber-700">• Your {dirty} unsaved change{dirty === 1 ? '' : 's'} are saved to the draft first.</li>}
        </ul>
        {err && <p className="text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
      </div>
    </Modal>
  );
}

// ── Review a template's changes on this screen ──────────────────────────────
const KIND: Record<ReviewChange['kind'], { text: string; icon: ReactNode; cls: string }> = {
  add: { text: 'New', icon: <Plus size={12} />, cls: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
  change: { text: 'Changed', icon: <Pencil size={12} />, cls: 'bg-blue-50 text-[#2a54c0] border-blue-100' },
  remove: { text: 'Removed', icon: <Minus size={12} />, cls: 'bg-rose-50 text-rose-700 border-rose-100' },
};

export function ReviewDialog({ screenId, onClose, onApplied }: {
  screenId: string; onClose: () => void; onApplied: (applied: number, skipped: string[], version: number) => void;
}) {
  const [review, setReview] = useState<TemplateReview | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    templateReview(screenId).then(r => {
      setReview(r);
      // Additions and changes are ticked; removals are a decision, so they start unticked.
      setPick(new Set(r.changes.filter(c => c.applicable && c.kind !== 'remove').map(c => c.id)));
    }).catch(e => setErr((e as Error).message));
  }, [screenId]);
  const apply = async (ids: string[]) => {
    setBusy(true); setErr('');
    try { const r = await applyTemplateReview(screenId, ids); onApplied(r.applied, r.skipped, r.version); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const toggle = (id: string) => setPick(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Modal wide title="Template changes" icon={<RefreshCw size={17} />} onClose={onClose}
      subtitle={review ? `${review.templateName}: this screen was built from v${review.screenVersion}, the template is now v${review.templateVersion}` : 'Loading…'}
      footer={review && <>
        <button onClick={() => apply([])} disabled={busy} className={btnGhost} title="Mark as reviewed without changing this screen">Keep this screen as it is</button>
        <button onClick={() => apply([...pick])} disabled={busy || pick.size === 0} className={btnMain} style={{ background: GRADIENT }}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Bring in {pick.size} change{pick.size === 1 ? '' : 's'}
        </button>
      </>}>
      {!review && !err && <div className="py-16 flex justify-center text-slate-300"><Loader2 size={22} className="animate-spin" /></div>}
      {review && (
        <div className="space-y-5">
          {review.versions.length > 0 && (
            <div className="space-y-1">
              {review.versions.map(v => (
                <div key={v.TV_VERSION} className="flex gap-2 text-xs text-slate-500">
                  <span className="font-mono text-slate-400 w-8">v{v.TV_VERSION}</span>
                  <span className="flex-1">{v.TV_NOTE || 'No note'}</span>
                  <span className="text-slate-400">{v.TV_CR_UID} · {new Date(v.TV_CR_DT).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          )}
          {review.baselineMissing && <p className="text-xs text-amber-700 flex gap-1.5"><AlertTriangle size={13} className="shrink-0 mt-0.5" />The version this screen was built from wasn't kept, so everything in the template is listed.</p>}
          {review.changes.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Nothing in the template affects this screen. Click “Keep this screen as it is” to mark it up to date.</p>}
          {review.changes.length > 0 && (
            <table className="w-full text-[13px]">
              <tbody className="divide-y divide-slate-100">
                {review.changes.map(c => (
                  <tr key={c.id} className={c.applicable ? '' : 'opacity-50'}>
                    <td className="py-2.5 pr-3 w-8">
                      <input type="checkbox" disabled={!c.applicable} checked={pick.has(c.id)} onChange={() => toggle(c.id)} />
                    </td>
                    <td className="py-2.5 pr-3 w-24">
                      <span className={`inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border ${KIND[c.kind].cls}`}>{KIND[c.kind].icon}{KIND[c.kind].text}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-700">{c.label} <span className="text-[11px] font-normal text-slate-400">{c.what === 'section' ? 'section / tab' : c.what === 'behaviours' ? 'line calculation, tax, references' : c.what === 'action' ? 'button' : c.slot === 'main' ? 'field' : `${c.slot} column`}</span></div>
                      {c.props.length > 0 && <div className="text-[11px] text-slate-500">{c.props.join(', ')}</div>}
                    </td>
                    <td className="py-2.5 text-[11px] text-slate-400 text-right">{c.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-xs text-slate-400">What you bring in becomes draft changes on this screen. Users see them after you publish.</p>
        </div>
      )}
      {err && <p className="mt-3 text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
    </Modal>
  );
}

// ── Templates manager ──────────────────────────────────────────────────────
export function TemplatesManager({ onClose, flash }: { onClose: () => void; flash: (k: 'ok' | 'err', m: string) => void }) {
  const [list, setList] = useState<ManagedTemplate[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [versions, setVersions] = useState<TemplateVersion[] | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string; description: string } | null>(null);
  const load = () => manageTemplates().then(setList).catch(e => flash('err', (e as Error).message));
  useEffect(() => { load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const showVersions = (id: string) => {
    if (open === id) { setOpen(null); return; }
    setOpen(id); setVersions(null);
    templateVersions(id).then(setVersions).catch(e => flash('err', (e as Error).message));
  };
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); flash('ok', ok); await load(); if (open) templateVersions(open).then(setVersions).catch(() => {}); }
    catch (e) { flash('err', (e as Error).message); }
  };
  return (
    <Modal wide title="Templates" subtitle="Built-in templates and the ones saved from screens. Hidden ones stay out of the New screen wizard." icon={<LayoutTemplate size={17} />} onClose={onClose}>
      {!list && <div className="py-16 flex justify-center text-slate-300"><Loader2 size={22} className="animate-spin" /></div>}
      <div className="space-y-2">
        {list?.map(t => (
          <div key={t.TPL_ID} className={`rounded-xl border ${t.TPL_FRZ_FLAG === 'Y' ? 'border-dashed border-slate-300 bg-slate-50/50' : 'border-slate-200'}`}>
            <div className="flex items-start gap-3 px-4 py-3">
              <span className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-[#2a54c0] bg-[#6a96f7]/10"><FileText size={16} /></span>
              <div className="min-w-0 flex-1">
                {editing?.id === t.TPL_ID ? (
                  <div className="space-y-1.5">
                    <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} className={`${input} py-1.5`} />
                    <input value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} className={`${input} py-1.5`} placeholder="Description" />
                    <div className="flex gap-2">
                      <button onClick={() => { const e = editing; setEditing(null); run(() => templateMeta(t.TPL_ID, { name: e.name, description: e.description }), 'Template renamed.'); }}
                        className="px-3 py-1 rounded-md text-xs font-medium text-white" style={{ background: GRADIENT }}>Save</button>
                      <button onClick={() => setEditing(null)} className="px-3 py-1 rounded-md text-xs text-slate-600 border border-slate-200">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-800">{t.TPL_NAME_EN}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">{t.TPL_LAYOUT.toLowerCase()}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-700">v{t.TPL_VERSION}</span>
                      {t.TPL_SYSTEM === 'Y' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">built in</span>}
                      {t.TPL_FRZ_FLAG === 'Y' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">hidden</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{t.TPL_DESC_EN}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {t.TPL_FROM_SCR_ID ? <>Saved from <span className="font-mono">{t.TPL_FROM_SCR_ID}</span> · </> : null}
                      used by {t.USED} screen{t.USED === 1 ? '' : 's'}{t.BEHIND > 0 && <span className="text-amber-700"> · {t.BEHIND} to review</span>}
                    </p>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <IconBtn title="Versions" onClick={() => showVersions(t.TPL_ID)} on={open === t.TPL_ID}><History size={14} /></IconBtn>
                <IconBtn title="Rename" onClick={() => setEditing({ id: t.TPL_ID, name: t.TPL_NAME_EN, description: t.TPL_DESC_EN ?? '' })}><Pencil size={14} /></IconBtn>
                <IconBtn title={t.TPL_FRZ_FLAG === 'Y' ? 'Show in the wizard' : 'Hide from the wizard'}
                  onClick={() => run(() => templateMeta(t.TPL_ID, { hidden: t.TPL_FRZ_FLAG !== 'Y' }), t.TPL_FRZ_FLAG === 'Y' ? 'Shown in the wizard again.' : 'Hidden from the wizard.')}>
                  {t.TPL_FRZ_FLAG === 'Y' ? <Eye size={14} /> : <EyeOff size={14} />}
                </IconBtn>
                {t.TPL_SYSTEM !== 'Y' && (
                  <IconBtn title="Delete" danger onClick={() => {
                    if (window.confirm(`Delete the template "${t.TPL_NAME_EN}" and its versions? Screens built from it keep working.`))
                      run(() => deleteTemplate(t.TPL_ID), 'Template deleted.');
                  }}><Trash2 size={14} /></IconBtn>
                )}
              </div>
            </div>
            {open === t.TPL_ID && (
              <div className="border-t border-slate-100 px-4 py-3 space-y-1.5">
                {!versions && <Loader2 size={14} className="animate-spin text-slate-300" />}
                {versions?.map(v => (
                  <div key={v.TV_VERSION} className="flex items-center gap-3 text-xs">
                    <span className="font-mono w-8 text-slate-500">v{v.TV_VERSION}</span>
                    <span className="flex-1 text-slate-600">{v.TV_NOTE || 'No note'}</span>
                    <span className="text-slate-400">{v.TV_CR_UID} · {new Date(v.TV_CR_DT).toLocaleString()}</span>
                    {t.TPL_SYSTEM !== 'Y' && v.TV_VERSION !== t.TPL_VERSION && (
                      <button onClick={() => { if (window.confirm(`Make v${v.TV_VERSION} the current version again? It becomes v${t.TPL_VERSION + 1}; nothing is lost.`)) run(() => rollbackTemplate(t.TPL_ID, v.TV_VERSION), `Rolled back to v${v.TV_VERSION}.`); }}
                        className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"><RotateCcw size={12} /> Roll back</button>
                    )}
                    {v.TV_VERSION === t.TPL_VERSION && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">current</span>}
                  </div>
                ))}
                {t.TPL_SYSTEM === 'Y' && <p className="text-[11px] text-slate-400">Built-in templates change with the app (db/ui/seed/templates.sql), not here.</p>}
              </div>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}

function IconBtn({ title, onClick, children, danger, on }: { title: string; onClick: () => void; children: ReactNode; danger?: boolean; on?: boolean }) {
  return (
    <button title={title} onClick={onClick}
      className={`p-1.5 rounded-md border ${on ? 'border-[#6a96f7] text-[#2a54c0] bg-[#6a96f7]/10' : 'border-transparent'} ${danger ? 'text-slate-400 hover:text-red-600 hover:bg-red-50' : 'text-slate-400 hover:text-[#2a54c0] hover:bg-slate-50'}`}>
      {children}
    </button>
  );
}
