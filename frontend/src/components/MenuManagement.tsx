import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FolderTree, Layers, Users, Save, Loader2, RefreshCw, Check, ChevronRight,
  MousePointerClick, ListTree,
} from 'lucide-react';
import {
  fetchMenuTree, fetchMenuGroups, fetchGroupMenus, saveGroupMenus,
  type MenuNode, type MenuGroup,
} from '../lib/menus';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

export default function MenuManagement() {
  const [tree, setTree] = useState<MenuNode[]>([]);
  const [groups, setGroups] = useState<MenuGroup[]>([]);
  const [groupId, setGroupId] = useState('');
  const [mainId, setMainId] = useState('');            // focused main menu ('' = all)
  const [assigned, setAssigned] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);

  const [loadingTree, setLoadingTree] = useState(true);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3000); };

  // Menu tree + groups load once.
  useEffect(() => {
    Promise.all([fetchMenuTree(), fetchMenuGroups()])
      .then(([t, g]) => { setTree(t); setGroups(g); })
      .catch(e => setError((e as Error).message))
      .finally(() => setLoadingTree(false));
  }, []);

  // childrenMap + main menus
  const childrenOf = useMemo(() => {
    const map = new Map<string, MenuNode[]>();
    for (const n of tree) {
      const key = n.parentId ?? '*';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(n);
    }
    return map;
  }, [tree]);
  const mains = childrenOf.get('*') ?? [];

  // Descendants of a node (inclusive of its direct/indirect children).
  const descendants = useCallback((id: string): string[] => {
    const out: string[] = [];
    const walk = (pid: string) => (childrenOf.get(pid) ?? []).forEach(c => { out.push(c.id); walk(c.id); });
    walk(id);
    return out;
  }, [childrenOf]);

  // Load the selected group's assigned menus.
  const loadAssigned = useCallback(async () => {
    if (!groupId) { setAssigned(new Set()); return; }
    setLoadingAssigned(true); setError('');
    try {
      const ids = await fetchGroupMenus(groupId);
      setAssigned(new Set(ids));
      setDirty(false);
    } catch (e) { setError((e as Error).message); }
    finally { setLoadingAssigned(false); }
  }, [groupId]);

  useEffect(() => { loadAssigned(); }, [loadAssigned]);

  const isOn = (id: string) => assigned.has(id);

  // Toggle a node and its whole subtree together.
  const toggleNode = (id: string) => {
    const affected = [id, ...descendants(id)];
    const turnOn = !isOn(id);
    setAssigned(prev => {
      const next = new Set(prev);
      affected.forEach(x => turnOn ? next.add(x) : next.delete(x));
      return next;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    if (!groupId) return;
    setSaving(true);
    try {
      const r = await saveGroupMenus(groupId, [...assigned]);
      flash('ok', `${r.message} (${r.count} menus)`);
      setDirty(false);
      // refresh group counts
      fetchMenuGroups().then(setGroups).catch(() => {});
    } catch (e) { flash('err', (e as Error).message); }
    finally { setSaving(false); }
  };

  const selectedGroup = groups.find(g => g.id === groupId);
  // Which main menus to show in the center: the focused one, or all.
  const centerMains = mainId ? mains.filter(m => m.id === mainId) : mains;
  const assignedCount = assigned.size;

  // Render a menu node + its subtree with checkboxes.
  const renderNode = (node: MenuNode, depth: number): React.ReactNode => {
    const kids = childrenOf.get(node.id) ?? [];
    const on = isOn(node.id);
    return (
      <div key={node.id}>
        <button
          type="button"
          onClick={() => toggleNode(node.id)}
          className={`w-full flex items-center gap-2.5 py-2 pr-2 rounded-lg text-left transition-all ${on ? 'bg-[#6a96f7]/[0.07]' : 'hover:bg-slate-50'}`}
          style={{ paddingLeft: `${8 + depth * 20}px` }}
        >
          <span className={`h-4.5 w-4.5 rounded flex items-center justify-center border shrink-0 ${on ? 'border-transparent text-white' : 'border-slate-300'}`}
            style={{ width: 18, height: 18, ...(on ? { background: ACCENT } : {}) }}>
            {on && <Check size={12} strokeWidth={3} />}
          </span>
          {kids.length > 0
            ? <ListTree size={15} className={on ? 'text-[#2a54c0]' : 'text-slate-400'} />
            : <ChevronRight size={14} className="text-slate-300" />}
          <span className={`text-sm truncate ${on ? 'font-medium text-slate-800' : 'text-slate-600'}`}>{node.name}</span>
          <span className="ml-auto text-[10px] text-slate-300 font-mono shrink-0">{node.id}</span>
        </button>
        {kids.map(k => renderNode(k, depth + 1))}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 leading-tight tracking-tight">Menu Management</h1>
          <p className="text-sm text-slate-500">Assign main menus &amp; sub-menus to a menu group.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={!groupId || saving || !dirty}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all enabled:text-white enabled:shadow-md enabled:hover:shadow-lg enabled:hover:-translate-y-px disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
          style={groupId && dirty && !saving ? { background: GRADIENT } : undefined}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Saving…' : dirty ? 'Save Changes' : 'Saved'}
        </button>
      </div>

      {error && <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="flex flex-1 gap-5 min-h-0 flex-col xl:flex-row">
        {/* Left · Main Menus */}
        <div className="xl:w-[260px] shrink-0 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <FolderTree size={16} className="text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-700">Main Menus</h3>
            <span className="ml-auto text-xs text-slate-400">{mains.length}</span>
          </div>
          <div className="flex-1 overflow-auto p-2 space-y-1">
            {loadingTree ? (
              <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
            ) : (
              <>
                <button
                  onClick={() => setMainId('')}
                  className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl text-left transition-all ${mainId === '' ? 'shadow-sm' : 'hover:bg-slate-50'}`}
                  style={mainId === '' ? { background: 'linear-gradient(135deg, rgba(106,150,247,0.14), rgba(42,84,192,0.07))' } : undefined}
                >
                  <ListTree size={16} className="text-[#2a54c0]" />
                  <span className={`text-sm ${mainId === '' ? 'font-medium text-slate-900' : 'text-slate-700'}`}>All Menus</span>
                </button>
                {mains.map(m => {
                  const active = mainId === m.id;
                  const subCount = (childrenOf.get(m.id) ?? []).length;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMainId(m.id)}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl text-left transition-all ${active ? 'shadow-sm' : 'hover:bg-slate-50'}`}
                      style={active ? { background: 'linear-gradient(135deg, rgba(106,150,247,0.14), rgba(42,84,192,0.07))' } : undefined}
                    >
                      <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${active ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-500'}`} style={active ? { background: GRADIENT } : undefined}>
                        <Layers size={14} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`text-sm block truncate ${active ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{m.name}</span>
                        <span className="text-xs text-slate-400">{subCount} sub-menu{subCount === 1 ? '' : 's'}</span>
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>

        {/* Center · Menus & Submenus of the selected group */}
        <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <ListTree size={16} className="text-slate-400" />
              {mainId ? mains.find(m => m.id === mainId)?.name : 'All Menus'}
            </h3>
            {selectedGroup ? (
              <span className="px-3 py-1 rounded-full text-xs font-medium text-white shadow-sm" style={{ background: GRADIENT }}>
                {selectedGroup.name} · {assignedCount} assigned
              </span>
            ) : (
              <span className="text-amber-600 text-xs font-medium">Select a menu group →</span>
            )}
          </div>

          {!selectedGroup ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
              <div className="h-14 w-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400"><MousePointerClick size={24} /></div>
              <p className="text-sm font-medium text-slate-600">No menu group selected</p>
              <p className="text-sm text-slate-400 max-w-xs">Pick a menu group on the right, then tick the main menus and sub-menus it should have.</p>
            </div>
          ) : loadingAssigned ? (
            <div className="flex-1 flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : (
            <div className="flex-1 overflow-auto p-3">
              {centerMains.length === 0
                ? <p className="text-sm text-slate-400 text-center py-8">No menus.</p>
                : centerMains.map(m => renderNode(m, 0))}
            </div>
          )}
        </div>

        {/* Right · Menu Groups */}
        <div className="xl:w-[260px] shrink-0 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <Users size={16} className="text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-700">Menu Groups</h3>
            <button onClick={loadAssigned} title="Reload" className="ml-auto text-slate-400 hover:text-slate-600">
              <RefreshCw size={13} className={loadingAssigned ? 'animate-spin' : ''} />
            </button>
          </div>
          <div className="flex-1 overflow-auto p-2 space-y-1">
            {groups.length === 0 && <p className="text-sm text-slate-400 text-center py-8">No groups.</p>}
            {groups.map(g => {
              const active = groupId === g.id;
              return (
                <button
                  key={g.id}
                  onClick={() => { if (dirty && !confirm('Discard unsaved changes?')) return; setGroupId(g.id); }}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-all ${active ? 'shadow-sm' : 'hover:bg-slate-50'}`}
                  style={active ? { background: 'linear-gradient(135deg, rgba(106,150,247,0.14), rgba(42,84,192,0.07))' } : undefined}
                >
                  <span className={`h-8 w-8 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 ${active ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-500'}`} style={active ? { background: GRADIENT } : undefined}>
                    {g.id.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`text-sm block truncate ${active ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{g.name}</span>
                    <span className="text-xs text-slate-400">{g.count} menu{g.count === 1 ? '' : 's'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
