import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FolderTree, Layers, Users, Save, Loader2, RefreshCw, Check, ChevronRight,
  MousePointerClick, ListTree, X, ShieldCheck, Building2,
  Plus, Pencil, Trash2, Eye, Printer, Mail, Download,
} from 'lucide-react';
import MenuEntryForm from './MenuEntryForm';
import SearchableSelect from './SearchableSelect';
import {
  fetchMenuTree, fetchMenuGroups,
  fetchMenuCompanies, fetchGroupCompanyMenus, saveGroupCompanyMenus, ALL_COMPANIES,
  fetchMenuCompanyGrants, saveMenuCompanyGrants,
  type CompanyOption,
  fetchGroupPermissions, saveMenuPermissions,
  type MenuNode, type MenuGroup, type MenuPermission,
} from '../lib/menus';

// The 7 GM_ALLOW_* flags, in the order the legacy Windows screen shows them.
type PermKey = 'insert' | 'update' | 'delete' | 'view' | 'print' | 'mail' | 'export';
const PERM_FIELDS: { key: PermKey; label: string; icon: typeof Plus }[] = [
  { key: 'insert', label: 'Allow Insert', icon: Plus },
  { key: 'update', label: 'Allow Update', icon: Pencil },
  { key: 'delete', label: 'Allow Delete', icon: Trash2 },
  { key: 'view',   label: 'Allow View',   icon: Eye },
  { key: 'print',  label: 'Allow Print',  icon: Printer },
  { key: 'mail',   label: 'Allow Mail',   icon: Mail },
  { key: 'export', label: 'Allow Export', icon: Download },
];

const emptyPerm = (menuId: string): MenuPermission => ({
  menuId, insert: false, update: false, delete: false,
  view: false, print: false, mail: false, export: false,
});

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

export default function MenuManagement() {
  const [tree, setTree] = useState<MenuNode[]>([]);
  const [groups, setGroups] = useState<MenuGroup[]>([]);
  const [groupId, setGroupId] = useState('');
  // Grants are per group AND company: the runtime loader reads
  // ADM_GROUP_MENU_COMP scoped to the user's active company, so a company must be
  // chosen for an assignment to have any effect.
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  // Defaults to every company: the usual case is granting across the board, and it
  // means the tree is usable straight away instead of waiting for a selection.
  const [compCode, setCompCode] = useState(ALL_COMPANIES);
  const [mainId, setMainId] = useState('');            // focused main menu ('' = all)
  // Collapsed by default: the full tree is hundreds of rows. Only the ids in
  // here are open, so a fresh load shows just the top level.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [assigned, setAssigned] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);

  // Per-menu permission flags for the selected group, keyed by menuId.
  const [perms, setPerms] = useState<Map<string, MenuPermission>>(new Map());
  const [selectedMenu, setSelectedMenu] = useState<MenuNode | null>(null);
  const [draftPerm, setDraftPerm] = useState<MenuPermission | null>(null);
  const [savingPerm, setSavingPerm] = useState(false);
  // Which companies the selected menu is granted in, for this group. Edited in the
  // drawer — the per-menu mirror of the per-company bulk save.
  const [menuComps, setMenuComps] = useState<Set<string> | null>(null);
  const [savingComps, setSavingComps] = useState(false);

  // Menu Entry form (create / edit an ADM_MENU row).
  const [entryForm, setEntryForm] = useState<
    { mode: 'create'; parentId: string | null } | { mode: 'edit'; menuId: string } | null
  >(null);

  const [loadingTree, setLoadingTree] = useState(true);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3000); };

  // Menu tree + groups load once.
  useEffect(() => {
    Promise.all([fetchMenuTree(), fetchMenuGroups(), fetchMenuCompanies()])
      .then(([t, g, c]) => { setTree(t); setGroups(g); setCompanies(c); })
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

  const toggleExpand = (id: string) =>
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // Expand/collapse everything that actually has children.
  const expandAll = () => setExpanded(new Set(tree.filter(n => (childrenOf.get(n.id) ?? []).length > 0).map(n => n.id)));
  const collapseAll = () => setExpanded(new Set());

  // Descendants of a node (inclusive of its direct/indirect children).
  const descendants = useCallback((id: string): string[] => {
    const out: string[] = [];
    const walk = (pid: string) => (childrenOf.get(pid) ?? []).forEach(c => { out.push(c.id); walk(c.id); });
    walk(id);
    return out;
  }, [childrenOf]);

  // Load the selected group's assigned menus + their permission flags.
  const loadAssigned = useCallback(async () => {
    if (!groupId || !compCode) { setAssigned(new Set()); setPerms(new Map()); return; }
    setLoadingAssigned(true); setError('');
    try {
      const [ids, permList] = await Promise.all([
        fetchGroupCompanyMenus(groupId, compCode),
        fetchGroupPermissions(groupId),
      ]);
      setAssigned(new Set(ids));
      setPerms(new Map(permList.map(p => [p.menuId, p])));
      setDirty(false);
    } catch (e) { setError((e as Error).message); }
    finally { setLoadingAssigned(false); }
  }, [groupId, compCode]);

  useEffect(() => { loadAssigned(); }, [loadAssigned]);

  // Close the permission drawer whenever the group changes.
  useEffect(() => { setSelectedMenu(null); setDraftPerm(null); }, [groupId]);

  // Open the permission drawer for a menu. `justAssigned` seeds View = true,
  // matching the backend's least-privilege default for a newly-ticked menu.
  const openPerms = (node: MenuNode, justAssigned = false) => {
    setSelectedMenu(node);
    setMenuComps(null);
    if (groupId) {
      fetchMenuCompanyGrants(groupId, node.id)
        // A menu with no grants yet starts with every company ticked — granting
        // everywhere is the common case, and un-ticking the exceptions is less work
        // than ticking them all. Nothing is written until Save.
        .then(codes => setMenuComps(new Set(codes.length > 0 ? codes : companies.map(c => c.code))))
        .catch(e => flash('err', (e as Error).message));
    }
    const existing = perms.get(node.id);
    setDraftPerm(existing
      ? { ...existing }
      : { ...emptyPerm(node.id), view: justAssigned });
  };

  const togglePerm = (key: PermKey) =>
    setDraftPerm(p => (p ? { ...p, [key]: !p[key] } : p));

  const handleSavePerm = async () => {
    if (!groupId || !selectedMenu || !draftPerm) return;
    setSavingPerm(true);
    try {
      await saveMenuPermissions(groupId, selectedMenu.id, draftPerm);
      setPerms(prev => new Map(prev).set(selectedMenu.id, draftPerm));
      // Granting/revoking View is what makes the menu assigned.
      setAssigned(prev => {
        const next = new Set(prev);
        draftPerm.view ? next.add(selectedMenu.id) : next.delete(selectedMenu.id);
        return next;
      });
      flash('ok', `Permissions saved for ${selectedMenu.name}`);
    } catch (e) { flash('err', (e as Error).message); }
    finally { setSavingPerm(false); }
  };

  const toggleMenuComp = (code: string) =>
    setMenuComps(prev => {
      const next = new Set(prev ?? []);
      next.has(code) ? next.delete(code) : next.add(code);
      return next;
    });

  const handleSaveMenuComps = async () => {
    if (!groupId || !selectedMenu || !menuComps) return;
    setSavingComps(true);
    try {
      await saveMenuCompanyGrants(groupId, selectedMenu.id, [...menuComps]);
      // The tree shows one company's grants, so keep it in step with this menu.
      setAssigned(prev => {
        const next = new Set(prev);
        const onHere = compCode === ALL_COMPANIES
          ? companies.every(c => menuComps.has(c.code))
          : menuComps.has(compCode);
        onHere ? next.add(selectedMenu.id) : next.delete(selectedMenu.id);
        return next;
      });
      flash('ok', `${selectedMenu.name} granted in ${menuComps.size} compan${menuComps.size === 1 ? 'y' : 'ies'}.`);
    } catch (e) { flash('err', (e as Error).message); }
    finally { setSavingComps(false); }
  };

  const isOn = (id: string) => assigned.has(id);

  // Toggle a node and its whole subtree together. Returns true when it was
  // switched ON, so the caller can offer its permissions straight away.
  const toggleNode = (id: string): boolean => {
    const affected = [id, ...descendants(id)];
    const turnOn = !isOn(id);
    setAssigned(prev => {
      const next = new Set(prev);
      affected.forEach(x => turnOn ? next.add(x) : next.delete(x));
      return next;
    });
    setDirty(true);
    return turnOn;
  };

  const handleSave = async () => {
    if (!groupId || !compCode) return;
    setSaving(true);
    try {
      const r = await saveGroupCompanyMenus(groupId, compCode, [...assigned]);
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

  // Render a menu node + its subtree.
  // The checkbox toggles assignment; clicking the name opens its permissions.
  const renderNode = (node: MenuNode, depth: number): React.ReactNode => {
    const kids = childrenOf.get(node.id) ?? [];
    const isExpanded = expanded.has(node.id);
    const on = isOn(node.id);
    const active = selectedMenu?.id === node.id;
    const p = perms.get(node.id);
    const grantCount = p
      ? PERM_FIELDS.filter(f => p[f.key]).length
      : 0;

    return (
      <div key={node.id}>
        <div
          className={`w-full flex items-center gap-2.5 py-2 pr-2 rounded-lg transition-all ${
            active ? 'ring-2 ring-[#6a96f7]/60 bg-[#6a96f7]/[0.10]' : on ? 'bg-[#6a96f7]/[0.07]' : 'hover:bg-slate-50'
          }`}
          style={{ paddingLeft: `${8 + depth * 20}px` }}
        >
          <button
            type="button"
            onClick={() => {
              // Assigning a menu immediately raises its permissions, so the
              // admin can say what the group may do with it.
              if (toggleNode(node.id)) openPerms(node, true);
            }}
            title={on ? 'Remove from group' : 'Assign to group & set permissions'}
            className={`h-4.5 w-4.5 rounded flex items-center justify-center border shrink-0 ${on ? 'border-transparent text-white' : 'border-slate-300 hover:border-slate-400'}`}
            style={{ width: 18, height: 18, ...(on ? { background: ACCENT } : {}) }}
          >
            {on && <Check size={12} strokeWidth={3} />}
          </button>

          {/* Expander sits outside the permissions button so opening a branch
              never changes which menu's permissions are shown. */}
          {kids.length > 0 ? (
            <button
              type="button"
              onClick={() => toggleExpand(node.id)}
              title={isExpanded ? 'Collapse' : `Show ${kids.length} sub-menu${kids.length > 1 ? 's' : ''}`}
              className="shrink-0 p-0.5 rounded text-slate-400 hover:text-[#2a54c0] hover:bg-white transition-colors"
            >
              <ChevronRight size={14} className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
            </button>
          ) : (
            <span className="shrink-0 w-[19px]" />
          )}

          <button
            type="button"
            onClick={() => openPerms(node)}
            title="Manage permissions"
            className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
          >
            {kids.length > 0 && <ListTree size={15} className={on ? 'text-[#2a54c0]' : 'text-slate-400'} />}
            <span className={`text-sm truncate ${on ? 'font-medium text-slate-800' : 'text-slate-600'}`}>{node.name}</span>
            {grantCount > 0 && (
              <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#6a96f7]/15 text-[#2a54c0]">
                {grantCount}/7
              </span>
            )}
            <span className="ml-auto text-[10px] text-slate-300 font-mono shrink-0">{node.id}</span>
          </button>

          {/* Menu Entry actions — mirrors the legacy desktop screen. */}
          <button
            type="button"
            onClick={() => setEntryForm({ mode: 'edit', menuId: node.id })}
            title="Edit this menu"
            className="shrink-0 p-1 rounded text-slate-300 hover:text-[#2a54c0] hover:bg-white transition-colors"
          >
            <Pencil size={13} />
          </button>
          {/* Only a container menu (MENU_ACTION_TYPE = 'M') can hold sub-menus;
              forms and reports are leaves, so they get no "add" action. */}
          {node.actionType === 'M' && (
            <button
              type="button"
              onClick={() => setEntryForm({ mode: 'create', parentId: node.id })}
              title={`Add a sub-menu under “${node.name}”`}
              className="shrink-0 p-1 rounded text-slate-300 hover:text-[#2a54c0] hover:bg-white transition-colors"
            >
              <Plus size={14} />
            </button>
          )}
        </div>
        {isExpanded && kids.map(k => renderNode(k, depth + 1))}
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
        <div className="flex items-center gap-2">
        {/* Grants are per group AND company (ADM_GROUP_MENU_COMP). */}
        <div className="flex items-center gap-2 mr-1">
          <Building2 size={15} className="text-slate-400 shrink-0" />
          <div className="w-56">
            <SearchableSelect
              value={compCode}
              onChange={setCompCode}
              options={[
                { value: ALL_COMPANIES, label: 'All Companies', hint: `${companies.length}` },
                ...companies.map(c => ({ value: c.code, label: c.name, hint: c.code })),
              ]}
              placeholder="Select company…"
              emptyText="No companies"
            />
          </div>
        </div>
        <button
          onClick={handleSave}
          disabled={!groupId || !compCode || saving || !dirty}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all enabled:text-white enabled:shadow-md enabled:hover:shadow-lg enabled:hover:-translate-y-px disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
          style={groupId && compCode && dirty && !saving ? { background: GRADIENT } : undefined}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Saving…' : dirty ? 'Save Changes' : 'Saved'}
        </button>
        </div>
      </div>

      {error && <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="flex flex-1 gap-5 min-h-0 flex-col xl:flex-row">
        {/* Left · Main Menus */}
        <div className="xl:w-[260px] shrink-0 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <FolderTree size={16} className="text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-700">Main Menus</h3>
            <span className="ml-auto text-xs text-slate-400">{mains.length}</span>
            {/* Creates a top-level menu (parent = '*'). Sub-menus are added from
                the "+" on a container row in the tree. */}
            <button
              onClick={() => setEntryForm({ mode: 'create', parentId: null })}
              title="New main menu"
              className="shrink-0 flex items-center justify-center h-6 w-6 rounded-md text-white shadow-sm hover:shadow transition-all"
              style={{ background: GRADIENT }}
            >
              <Plus size={14} />
            </button>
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
                    // A row, not a button: the edit action is a sibling of the
                    // focus action, so neither swallows the other's click.
                    <div
                      key={m.id}
                      className={`group w-full flex items-center gap-2.5 p-2.5 rounded-xl transition-all ${active ? 'shadow-sm' : 'hover:bg-slate-50'}`}
                      style={active ? { background: 'linear-gradient(135deg, rgba(106,150,247,0.14), rgba(42,84,192,0.07))' } : undefined}
                    >
                      <button
                        onClick={() => setMainId(m.id)}
                        className="min-w-0 flex-1 flex items-center gap-2.5 text-left"
                      >
                        <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${active ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-500'}`} style={active ? { background: GRADIENT } : undefined}>
                          <Layers size={14} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`text-sm block truncate ${active ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{m.name}</span>
                          <span className="text-xs text-slate-400">{subCount} sub-menu{subCount === 1 ? '' : 's'}</span>
                        </span>
                      </button>

                      {/* Edit the main menu itself (same form as the tree rows). */}
                      <button
                        onClick={() => setEntryForm({ mode: 'edit', menuId: m.id })}
                        title={`Edit “${m.name}”`}
                        className="shrink-0 p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#2a54c0] hover:bg-white transition-all"
                      >
                        <Pencil size={13} />
                      </button>
                    </div>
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
              <span className="ml-1 flex items-center gap-1 text-[11px] font-normal">
                <button onClick={expandAll} className="px-1.5 py-0.5 rounded text-slate-400 hover:text-[#2a54c0] hover:bg-slate-50">
                  Expand all
                </button>
                <span className="text-slate-200">|</span>
                <button onClick={collapseAll} className="px-1.5 py-0.5 rounded text-slate-400 hover:text-[#2a54c0] hover:bg-slate-50">
                  Collapse
                </button>
              </span>
            </h3>
            {selectedGroup && compCode ? (
              <span className="px-3 py-1 rounded-full text-xs font-medium text-white shadow-sm" style={{ background: GRADIENT }}>
                {selectedGroup.name} · {compCode === ALL_COMPANIES ? 'All Companies' : (companies.find(c => c.code === compCode)?.name ?? compCode)} · {assignedCount} assigned
              </span>
            ) : (
              <span className="text-amber-600 text-xs font-medium">
                {selectedGroup ? '← Select a company' : 'Select a menu group →'}
              </span>
            )}
          </div>

          {!selectedGroup || !compCode ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
              <div className="h-14 w-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400"><MousePointerClick size={24} /></div>
              <p className="text-sm font-medium text-slate-600">
                {selectedGroup ? 'No company selected' : 'No menu group selected'}
              </p>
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

      {/* ── Slide-in permissions drawer (ADM_GROUP_MENU GM_ALLOW_* flags) ── */}
      {selectedMenu && draftPerm && (
        <>
          <div
            className="fixed inset-0 bg-slate-900/20 z-40"
            onClick={() => { setSelectedMenu(null); setDraftPerm(null); }}
          />
          <aside className="fixed top-0 right-0 h-full w-[340px] bg-white z-50 shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
              <span className="h-9 w-9 rounded-lg flex items-center justify-center text-white shrink-0" style={{ background: GRADIENT }}>
                <ShieldCheck size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-slate-800 truncate">{selectedMenu.name}</h3>
                <p className="text-xs text-slate-400 font-mono">{selectedMenu.id} · {selectedGroup?.name}</p>
              </div>
              <button
                onClick={() => { setSelectedMenu(null); setDraftPerm(null); }}
                className="text-slate-400 hover:text-slate-600 shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Which companies this menu is granted in, for this group. */}
            <div className="px-5 py-4 border-b border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Companies</h4>
                <button
                  onClick={handleSaveMenuComps}
                  disabled={savingComps || !menuComps}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-white disabled:opacity-50"
                  style={{ background: GRADIENT }}
                >
                  {savingComps ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />} Save
                </button>
              </div>
              {menuComps === null ? (
                <div className="py-3 flex justify-center text-slate-300"><Loader2 size={14} className="animate-spin" /></div>
              ) : (
                <>
                  <div className="flex items-center gap-2 mb-1.5">
                    <button
                      onClick={() => setMenuComps(new Set(companies.map(c => c.code)))}
                      className="text-[11px] text-slate-400 hover:text-[#2a54c0]">All</button>
                    <span className="text-slate-200">|</span>
                    <button
                      onClick={() => setMenuComps(new Set())}
                      className="text-[11px] text-slate-400 hover:text-[#2a54c0]">None</button>
                    <span className="ml-auto text-[11px] text-slate-400">{menuComps.size}/{companies.length}</span>
                  </div>
                  <div className="max-h-40 overflow-auto space-y-0.5 -mx-1 px-1">
                    {companies.map(c => (
                      <label key={c.code}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" className="h-3.5 w-3.5 rounded border-slate-300 accent-[#2a54c0]"
                          checked={menuComps.has(c.code)} onChange={() => toggleMenuComp(c.code)} />
                        <span className="min-w-0 flex-1 text-xs text-slate-700 truncate">{c.name}</span>
                        <span className="shrink-0 text-[10px] font-mono text-slate-400">{c.code}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="flex-1 overflow-auto p-4 space-y-1">
              {PERM_FIELDS.map(({ key, label, icon: Icon }) => {
                const checked = draftPerm[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => togglePerm(key)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${checked ? 'bg-[#6a96f7]/[0.10]' : 'hover:bg-slate-50'}`}
                  >
                    <span className={`h-[18px] w-[18px] rounded flex items-center justify-center border shrink-0 ${checked ? 'border-transparent text-white' : 'border-slate-300'}`}
                      style={checked ? { background: ACCENT } : undefined}>
                      {checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    <Icon size={15} className={checked ? 'text-[#2a54c0]' : 'text-slate-400'} />
                    <span className={`text-sm ${checked ? 'font-medium text-slate-800' : 'text-slate-600'}`}>{label}</span>
                  </button>
                );
              })}

              <p className="text-xs text-slate-400 pt-3 px-1 leading-relaxed">
                Turning off <strong>Allow View</strong> hides this menu from the group.
                The record is kept — permissions are never deleted.
              </p>
            </div>

            <div className="p-4 border-t border-slate-100">
              <button
                onClick={handleSavePerm}
                disabled={savingPerm}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white shadow-md transition-all hover:shadow-lg disabled:opacity-60"
                style={{ background: GRADIENT }}
              >
                {savingPerm ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {savingPerm ? 'Saving…' : 'Save Permissions'}
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Menu Entry form — create / edit an ADM_MENU row */}
      {entryForm && (
        <MenuEntryForm
          mode={entryForm.mode}
          menuId={entryForm.mode === 'edit' ? entryForm.menuId : undefined}
          parentId={entryForm.mode === 'create' ? entryForm.parentId : undefined}
          nameOf={id => tree.find(n => n.id === id)?.name}
          onClose={() => setEntryForm(null)}
          onSaved={msg => {
            setEntryForm(null);
            flash('ok', msg);
            // Reload the tree so the new/renamed menu appears in place.
            fetchMenuTree().then(setTree).catch(() => {});
          }}
        />
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[60] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
