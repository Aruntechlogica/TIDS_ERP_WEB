import { useState, useEffect, useMemo } from 'react';
import { X, Save, Loader2, FileCog, FolderTree, CornerDownRight, AlertTriangle } from 'lucide-react';
import {
  fetchMenuEntry, createMenu, updateMenu, ACTION_TYPES, type MenuEntry,
} from '../lib/menus';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

const blank = (parentId: string | null): MenuEntry => ({
  isRoot: false,
  menuId: '',
  menuScrName: '',
  menuActionType: 'C',          // most new entries are screens
  menuAction: '',
  menuParentId: parentId ?? '',
  menuRemarks: '',
  menuDispSeqNo: 1,
  menuHelpText1: '',
  menuHelpText2: '',
  menuWebAction: '',
  menuWebAcess: 'N',
});

interface Props {
  mode: 'create' | 'edit';
  /** create: pre-fills Menu Parent Id. edit: the menu to load. */
  menuId?: string;
  parentId?: string | null;
  /** Resolves a menu id to its screen name, so the parent is shown by name. */
  nameOf?: (id: string) => string | undefined;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

export default function MenuEntryForm({ mode, menuId, parentId, nameOf, onClose, onSaved }: Props) {
  const isEdit = mode === 'edit';
  const [form, setForm] = useState<MenuEntry>(blank(parentId ?? null));
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const set = <K extends keyof MenuEntry>(k: K, v: MenuEntry[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  // Resolve the parent's screen name from the tree as the user types.
  const parentName = useMemo(() => {
    const pid = (form.menuParentId ?? '').trim();
    return pid && !form.isRoot ? nameOf?.(pid) : undefined;
  }, [form.menuParentId, form.isRoot, nameOf]);

  useEffect(() => {
    if (!isEdit || !menuId) return;
    fetchMenuEntry(menuId)
      .then(setForm)
      .catch(e => setErr((e as Error).message))
      .finally(() => setLoading(false));
  }, [isEdit, menuId]);

  const submit = async () => {
    setErr('');
    if (!isEdit && !form.menuId.trim()) return setErr('Menu ID is required.');
    if (!form.menuScrName.trim()) return setErr('Screen Name is required.');
    if (!form.isRoot && !(form.menuParentId ?? '').trim())
      return setErr('Menu Parent Id is required (or tick “Is Root”).');

    setSaving(true);
    try {
      if (isEdit) {
        await updateMenu(menuId!, form);
        onSaved(`Menu “${form.menuScrName}” updated.`);
      } else {
        await createMenu(form);
        onSaved(`Menu “${form.menuScrName}” created.`);
      }
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all disabled:bg-slate-100 disabled:text-slate-400';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="px-6 py-4 text-white flex items-center justify-between shrink-0" style={{ background: GRADIENT }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <FileCog size={18} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{isEdit ? 'Edit Menu' : 'New Menu'}</h2>
              <p className="text-xs text-white/80 truncate">{isEdit ? menuId : 'Add an entry to ADM_MENU'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/20 shrink-0"><X size={18} /></button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 size={22} className="animate-spin" /></div>
        ) : (
          <div className="flex-1 overflow-auto p-6 space-y-4">
            {err && <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{err}</div>}

            {/* ── Where this menu sits ── */}
            <div className="rounded-xl border border-[#6a96f7]/30 bg-[#6a96f7]/[0.06] p-3 space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.isRoot}
                  onChange={e => set('isRoot', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" />
                <span className="text-sm font-medium text-slate-700">Is Root ?</span>
                <span className="text-xs text-slate-400">(top-level menu — parent becomes <code className="font-mono">*</code>)</span>
              </label>

              {form.isRoot ? (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <FolderTree size={15} className="text-[#2a54c0] shrink-0" />
                  <span>This will be a <b>main menu</b> at the top level.</span>
                </div>
              ) : (
                <div>
                  {/* Name first — confirm you're adding under the right menu
                      before dealing with the ID. */}
                  <p className="flex items-center gap-1.5 mb-1.5 text-xs">
                    {parentName ? (
                      <>
                        <CornerDownRight size={12} className="text-[#2a54c0] shrink-0" />
                        <span className="text-slate-500">Adding under</span>
                        <b className="text-slate-700">{parentName}</b>
                      </>
                    ) : (form.menuParentId ?? '').trim() ? (
                      <>
                        <AlertTriangle size={12} className="text-amber-500 shrink-0" />
                        <span className="text-amber-600">No menu found with this ID.</span>
                      </>
                    ) : (
                      <span className="text-slate-400">Enter the parent menu’s ID, or tick “Is Root”.</span>
                    )}
                  </p>
                  <label className={label}>Menu Parent Id *</label>
                  <input className={field} value={form.menuParentId ?? ''} maxLength={10}
                    onChange={e => set('menuParentId', e.target.value.toUpperCase())} placeholder="e.g. MSTRS" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={label}>Menu ID *</label>
                <input className={field} value={form.menuId} maxLength={10} disabled={isEdit}
                  onChange={e => set('menuId', e.target.value.toUpperCase())} placeholder="e.g. SMDET" />
                {isEdit && <p className="text-[11px] text-slate-400 mt-1">The Menu ID is the key and cannot be changed.</p>}
              </div>
              <div>
                <label className={label}>Display Sequence</label>
                <input className={field} type="number" min={0} value={form.menuDispSeqNo ?? 1}
                  onChange={e => set('menuDispSeqNo', Number(e.target.value))} />
              </div>
            </div>

            <div>
              <label className={label}>Screen Name *</label>
              <input className={field} value={form.menuScrName} maxLength={50}
                onChange={e => set('menuScrName', e.target.value)} placeholder="e.g. Salesman" />
            </div>

            {/* Action Type */}
            <div>
              <label className={label}>Action Type *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ACTION_TYPES.map(t => {
                  const on = form.menuActionType === t.value;
                  return (
                    <button key={t.value} type="button" onClick={() => set('menuActionType', t.value)}
                      title={t.hint}
                      className={`px-2 py-2 rounded-lg border text-sm transition-all ${
                        on ? 'text-white border-transparent shadow-sm' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                      style={on ? { background: GRADIENT } : undefined}>
                      {t.label}
                      <span className={`block text-[10px] ${on ? 'text-white/70' : 'text-slate-400'}`}>{t.value}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                <b>Report</b> and <b>None</b> are hidden from the navigation tree.
              </p>
            </div>

            <div>
              <label className={label}>Menu Description</label>
              <input className={field} value={form.menuRemarks ?? ''} maxLength={250}
                onChange={e => set('menuRemarks', e.target.value)} />
            </div>

            {/* Action and Help Text 1/2 are intentionally not shown. Their values
                stay in `form` (loaded from the server) and are sent back
                unchanged, so editing a menu never wipes existing data. */}
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
          <button onClick={submit} disabled={saving || loading}
            className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save
          </button>
        </div>
      </div>
    </div>
  );
}
