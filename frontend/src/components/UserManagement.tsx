import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users, UserPlus, Search, Loader2, RefreshCw, Pencil, X, Building2, MapPin,
  ShieldCheck, Lock, Check, Plus, Layers, AlertTriangle,
} from 'lucide-react';
import {
  fetchGroups, fetchUsersByGroup, fetchCompanyOptions, fetchDivisions, fetchLocations, fetchUser, createUser, updateUser,
  createGroup, updateGroup,
  type Group, type UserRow, type CompanyOpt, type SaveUser,
} from '../lib/users';
import SearchableSelect from './SearchableSelect';

type DivOpt = { code: string; name: string };
type LocOpt = { code: string; name: string };

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

type EditTarget = { mode: 'new' } | { mode: 'edit'; userId: string } | null;

const emptyForm = (groupId: string): SaveUser => ({
  userId: '', userDesc: '', groupId, password: '', emailId: '', telNo: '', telExtn: '', faxNo: '', empCode: '',
  sessions: 1, rptSessions: 1,
  frozen: false, forceChangePwd: false, allowChangePwd: false, isSuperAdmin: false,
  companies: [], divisions: [], locations: [],
});

export default function UserManagement() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState('');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [companyOpts, setCompanyOpts] = useState<CompanyOpt[]>([]);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);

  const [edit, setEdit] = useState<EditTarget>(null);
  // Group create/rename dialog. null = closed.
  const [groupEdit, setGroupEdit] = useState<{ mode: 'new' | 'edit'; id: string; name: string } | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupErr, setGroupErr] = useState('');

  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3000); };

  const isNewGroup = groupEdit?.mode === 'new';

  const saveGroup = async () => {
    if (!groupEdit) return;
    setGroupErr('');
    if (isNewGroup && !groupEdit.id.trim()) return setGroupErr('Group ID is required.');
    if (!groupEdit.name.trim()) return setGroupErr('Group name is required.');

    setSavingGroup(true);
    try {
      if (isNewGroup) {
        const g = await createGroup({ id: groupEdit.id, name: groupEdit.name });
        setGroups(prev => [...prev, g].sort((a, b) => a.name.localeCompare(b.name)));
        setGroupId(g.id);                       // focus what was just created
        flash('ok', `Group “${g.name}” created.`);
      } else {
        const g = await updateGroup(groupEdit.id, groupEdit.name);
        setGroups(prev => prev.map(x => (x.id === g.id ? g : x)).sort((a, b) => a.name.localeCompare(b.name)));
        flash('ok', `Group “${g.name}” renamed.`);
      }
      setGroupEdit(null);
    } catch (e) { setGroupErr((e as Error).message); }
    finally { setSavingGroup(false); }
  };

  useEffect(() => {
    // No group is pre-selected — the user picks one deliberately.
    fetchGroups().then(setGroups).catch(e => setError(e.message));
    fetchCompanyOptions().then(setCompanyOpts).catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    if (!groupId) { setUsers([]); return; }
    setLoadingUsers(true); setError('');
    try { setUsers(await fetchUsersByGroup(groupId)); }
    catch (e) { setError((e as Error).message); setUsers([]); }
    finally { setLoadingUsers(false); }
  }, [groupId]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const filtered = useMemo(
    () => users.filter(u => `${u.userId} ${u.userDesc} ${u.emailId ?? ''}`.toLowerCase().includes(search.toLowerCase())),
    [users, search],
  );

  const selectedGroup = groups.find(g => g.id === groupId);

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 leading-tight tracking-tight">User Management</h1>
          <p className="text-sm text-slate-500">Manage user groups, users, and their company &amp; location access.</p>
        </div>
        <button
          onClick={() => setEdit({ mode: 'new' })}
          disabled={!groupId}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all enabled:text-white enabled:shadow-md enabled:hover:shadow-lg enabled:hover:-translate-y-px disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
          style={groupId ? { background: GRADIENT } : undefined}
        >
          <UserPlus size={16} /> Create User
        </button>
      </div>

      {error && <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="flex flex-1 gap-5 min-h-0 flex-col lg:flex-row">
        {/* Left · Groups */}
        <div className="lg:w-[280px] shrink-0 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <Layers size={16} className="text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-700">User Groups</h3>
            <span className="ml-auto text-xs text-slate-400">{groups.length}</span>
            <button
              onClick={() => { setGroupErr(''); setGroupEdit({ mode: 'new', id: '', name: '' }); }}
              title="New user group"
              className="shrink-0 flex items-center justify-center h-6 w-6 rounded-md text-white shadow-sm hover:shadow transition-all"
              style={{ background: GRADIENT }}
            >
              <Plus size={14} />
            </button>
          </div>
          <div className="flex-1 overflow-auto p-2 space-y-1">
            {groups.length === 0 && <p className="text-sm text-slate-400 text-center py-8">No groups.</p>}
            {groups.map(g => {
              const active = groupId === g.id;
              return (
                // A row, not a button, so the rename action can sit beside the
                // select action without nesting one button inside another.
                <div
                  key={g.id}
                  className={`group w-full flex items-center gap-3 p-2.5 rounded-xl transition-all ${active ? 'shadow-sm' : 'hover:bg-slate-50'}`}
                  style={active ? { background: 'linear-gradient(135deg, rgba(106,150,247,0.14), rgba(42,84,192,0.07))' } : undefined}
                >
                  <button onClick={() => setGroupId(g.id)} className="min-w-0 flex-1 flex items-center gap-3 text-left">
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${active ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-500'}`}
                      style={active ? { background: GRADIENT } : undefined}
                    >
                      <Users size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-sm truncate ${active ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{g.name}</div>
                      <div className="text-xs text-slate-400">ID: {g.id}</div>
                    </div>
                  </button>
                  <button
                    onClick={() => { setGroupErr(''); setGroupEdit({ mode: 'edit', id: g.id, name: g.name }); }}
                    title={`Rename “${g.name}”`}
                    className="shrink-0 p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#2a54c0] hover:bg-white transition-all"
                  >
                    <Pencil size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right · Users table */}
        <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-700">
              {selectedGroup ? `Users · ${selectedGroup.name}` : 'Users'}
            </h3>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users…"
                  className="w-44 pl-8 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all"
                />
              </div>
              <button onClick={loadUsers} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600 transition-colors">
                <RefreshCw size={15} className={loadingUsers ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            {loadingUsers ? (
              <div className="flex items-center justify-center py-16 text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
            ) : !groupId ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-center px-6">
                <Layers size={28} className="text-slate-300" />
                <p className="text-sm font-medium text-slate-600">No user group selected</p>
                <p className="text-sm text-slate-400">Choose a group to see and manage its users.</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
                <Users size={28} className="text-slate-300" />
                <p className="text-sm text-slate-400">No users in this group.</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50/90 backdrop-blur-sm text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="text-left font-medium px-5 py-2.5">User</th>
                    <th className="text-left font-medium px-3 py-2.5 hidden md:table-cell">Email</th>
                    <th className="text-left font-medium px-3 py-2.5">Status</th>
                    <th className="px-5 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map(u => (
                    <tr key={u.userId} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-semibold text-white shrink-0" style={{ background: GRADIENT }}>
                            {u.userDesc.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-800 truncate flex items-center gap-1.5">
                              {u.userDesc}
                              {u.isSuperAdmin && <ShieldCheck size={13} className="text-[#2a54c0]" />}
                            </div>
                            <div className="text-xs text-slate-400">{u.userId}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-500 hidden md:table-cell">{u.emailId || '—'}</td>
                      <td className="px-3 py-3">
                        {u.frozen
                          ? <span className="px-2 py-0.5 rounded-full text-xs bg-red-50 text-red-600 border border-red-100">Frozen</span>
                          : <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-600 border border-emerald-100">Active</span>}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => setEdit({ mode: 'edit', userId: u.userId })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:border-[#6a96f7] hover:text-[#2a54c0] transition-all"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {edit && (
        <UserFormModal
          target={edit}
          groups={groups}
          defaultGroupId={groupId}
          companyOpts={companyOpts}
          onClose={() => setEdit(null)}
          onSaved={(msg) => { setEdit(null); flash('ok', msg); loadUsers(); }}
          onError={(msg) => flash('err', msg)}
          onRefresh={loadUsers}
        />
      )}

      {/* New / rename user group */}
      {groupEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={() => setGroupEdit(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 text-white flex items-center justify-between" style={{ background: GRADIENT }}>
              <div className="flex items-center gap-2.5">
                <Layers size={17} />
                <h2 className="text-base font-semibold">{isNewGroup ? 'New User Group' : 'Rename Group'}</h2>
              </div>
              <button onClick={() => setGroupEdit(null)} className="p-1.5 rounded-lg hover:bg-white/20"><X size={17} /></button>
            </div>

            <div className="p-5 space-y-4">
              {groupErr && <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{groupErr}</div>}

              <div>
                <label className="text-xs font-medium text-slate-500 mb-1 block">Group ID *</label>
                <input
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all disabled:bg-slate-100 disabled:text-slate-400"
                  value={groupEdit.id} maxLength={5} disabled={!isNewGroup} autoFocus={isNewGroup}
                  onChange={e => setGroupEdit(g => g && { ...g, id: e.target.value.toUpperCase() })}
                  placeholder="e.g. FIN"
                />
                {!isNewGroup && <p className="text-[11px] text-slate-400 mt-1">The Group ID is the key and cannot be changed.</p>}
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 mb-1 block">Group Name *</label>
                <input
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all"
                  value={groupEdit.name} maxLength={30} autoFocus={!isNewGroup}
                  onChange={e => setGroupEdit(g => g && { ...g, name: e.target.value })}
                  onKeyDown={e => { if (e.key === 'Enter') saveGroup(); }}
                  placeholder="e.g. FINANCE"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-100 bg-slate-50/60">
              <button onClick={() => setGroupEdit(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
              <button onClick={saveGroup} disabled={savingGroup}
                className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
                {savingGroup ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ───────────────────────── Create / Edit modal ─────────────────────────
function UserFormModal({
  target, groups, defaultGroupId, companyOpts, onClose, onSaved, onError, onRefresh,
}: {
  target: Exclude<EditTarget, null>;
  groups: Group[];
  defaultGroupId: string;
  companyOpts: CompanyOpt[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
  /** Refresh the list without closing (used right after a create). */
  onRefresh?: () => void;
}) {
  // Company/Division and Locations attach to an existing USER_ID, so they can
  // only be assigned once the user has actually been created. After a
  // successful create the modal switches into edit mode and unlocks them.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState(false);
  // Errors belong in the dialog — a toast behind the overlay can't be read.
  const [err, setErr] = useState('');
  // Per-field messages so the offending input is marked, not just the summary.
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const isEdit = target.mode === 'edit' || createdId !== null;
  const [form, setForm] = useState<SaveUser>(emptyForm(defaultGroupId));
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'details' | 'companies' | 'locations'>('details');
  const [locInput, setLocInput] = useState('');

  useEffect(() => {
    if (target.mode === 'edit') {
      fetchUser(target.userId)
        .then(d => setForm({
          userId: d.userId, userDesc: d.userDesc, groupId: d.groupId, password: '',
          emailId: d.emailId ?? '', telNo: d.telNo ?? '', telExtn: d.telExtn ?? '', faxNo: d.faxNo ?? '',
          empCode: d.empCode ?? '', sessions: d.sessions ?? 1, rptSessions: d.rptSessions ?? 1,
          frozen: d.frozen, forceChangePwd: d.forceChangePwd, allowChangePwd: d.allowChangePwd,
          isSuperAdmin: d.isSuperAdmin, companies: d.companies, divisions: d.divisions ?? [], locations: d.locations,
        }))
        .catch(e => onError((e as Error).message))
        .finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [divInputs, setDivInputs] = useState<Record<string, string>>({});
  const [divOpts, setDivOpts] = useState<Record<string, DivOpt[]>>({});
  const [locOpts, setLocOpts] = useState<LocOpt[]>([]);

  useEffect(() => { fetchLocations().then(setLocOpts).catch(() => setLocOpts([])); }, []);

  // Load the division master for each selected company (once).
  useEffect(() => {
    form.companies.forEach(code => {
      if (divOpts[code] === undefined) {
        fetchDivisions(code)
          .then(list => setDivOpts(p => ({ ...p, [code]: list })))
          .catch(() => setDivOpts(p => ({ ...p, [code]: [] })));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.companies]);

  const set = <K extends keyof SaveUser>(k: K, v: SaveUser[K]) => {
    setForm(f => ({ ...f, [k]: v }));
    // Clear the red mark as soon as the user starts fixing that field.
    setFieldErr(prev => (prev[k as string] ? { ...prev, [k as string]: '' } : prev));
  };
  const toggleCompany = (code: string) =>
    setForm(f => f.companies.includes(code)
      ? { ...f, companies: f.companies.filter(c => c !== code), divisions: f.divisions.filter(d => d.compCode !== code) }
      : { ...f, companies: [...f.companies, code] });
  const addDivision = (compCode: string) => {
    const divnCode = (divInputs[compCode] ?? '').trim();
    if (!divnCode) return;
    setForm(f => f.divisions.some(d => d.compCode === compCode && d.divnCode === divnCode)
      ? f
      : { ...f, divisions: [...f.divisions, { compCode, divnCode }] });
    setDivInputs(p => ({ ...p, [compCode]: '' }));
  };
  const divName = (compCode: string, divnCode: string) =>
    divOpts[compCode]?.find(d => d.code === divnCode)?.name ?? divnCode;
  const removeDivision = (compCode: string, divnCode: string) =>
    setForm(f => ({ ...f, divisions: f.divisions.filter(d => !(d.compCode === compCode && d.divnCode === divnCode)) }));
  const addLocation = () => {
    const code = locInput.trim();
    if (code && !form.locations.includes(code)) set('locations', [...form.locations, code]);
    setLocInput('');
  };
  const removeLocation = (code: string) => set('locations', form.locations.filter(l => l !== code));
  const locName = (code: string) => locOpts.find(o => o.code === code)?.name ?? code;

  const submit = async () => {
    // Required fields all live on the Details tab — jump back there so the user
    // can see the field the error refers to.
    // Mirrors the ADM_USER column limits, so the user is told before the server
    // rejects it. The backend re-validates — this is convenience, not the gate.
    const fe: Record<string, string> = {};
    if (!form.userId.trim()) fe.userId = 'User ID is required.';
    else if (form.userId.trim().length > 10) fe.userId = 'Maximum 10 characters.';

    if (!form.userDesc.trim()) fe.userDesc = 'User name is required.';
    else if (form.userDesc.trim().length > 30) fe.userDesc = 'Maximum 30 characters.';

    if (!form.groupId) fe.groupId = 'User group is required.';

    if (!isEdit && !form.password) fe.password = 'Password is required.';
    else if (form.password && form.password.length > 50) fe.password = 'Maximum 50 characters.';

    setFieldErr(fe);
    if (Object.keys(fe).length > 0) {
      setTab('details');                          // every required field lives here
      setErr('');                                 // the red fields say it themselves
      onError(Object.values(fe)[0]);              // surfaced outside the dialog
      return;
    }

    setSaving(true);
    setErr('');
    try {
      if (isEdit) {
        const r = await updateUser(form.userId, form);
        onSaved(r.message);                 // done — close
      } else {
        await createUser(form);
        // Stay open: unlock the assignment tabs and move the user straight on.
        setCreatedId(form.userId);
        setJustCreated(true);
        setTab('companies');
        onRefresh?.();                      // refresh the list behind the modal
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';

  /** Red border for a field that failed validation. */
  const fieldCls = (key: string) =>
    fieldErr[key]
      ? `${field} border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/10`
      : field;

  /** Inline message under a field. */
  const FieldError = ({ name }: { name: string }) =>
    fieldErr[name]
      ? <span className="flex items-center gap-1 mt-1 text-[11px] text-red-600">
          <AlertTriangle size={11} />{fieldErr[name]}
        </span>
      : null;

  const TABS = [
    { key: 'details'   as const, label: 'User Details',        icon: <Users size={14} />,     count: null,                   locked: false },
    { key: 'companies' as const, label: 'Company & Division',  icon: <Building2 size={14} />, count: form.companies.length,  locked: !isEdit },
    { key: 'locations' as const, label: 'Locations',           icon: <MapPin size={14} />,    count: form.locations.length,  locked: !isEdit },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 text-white" style={{ background: GRADIENT }}>
          <div>
            <h2 className="text-base font-semibold">{isEdit ? 'Edit User' : 'Create User'}</h2>
            <p className="text-xs text-white/80">{isEdit ? form.userId : 'Add a new user and assign access'}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"><X size={18} /></button>
        </div>

        {/* Tab bar */}
        {!loading && (
          <div className="flex px-2 pt-2 gap-1 border-b border-slate-100 bg-slate-50/60 shrink-0">
            {TABS.map(t => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  disabled={t.locked}
                  onClick={() => !t.locked && setTab(t.key)}
                  title={t.locked ? 'Create the user first — these are assigned to an existing user.' : undefined}
                  className={`relative flex items-center gap-2 px-4 py-2.5 text-sm rounded-t-lg transition-all ${
                    t.locked ? 'text-slate-300 cursor-not-allowed'
                      : active ? 'bg-white text-[#2a54c0] font-medium shadow-[0_-1px_0_0_#e2e8f0_inset]'
                      : 'text-slate-500 hover:text-slate-700 hover:bg-white/60'
                  }`}
                >
                  <span className={t.locked ? 'text-slate-300' : active ? 'text-[#2a54c0]' : 'text-slate-400'}>
                    {t.locked ? <Lock size={13} /> : t.icon}
                  </span>
                  {t.label}
                  {!t.locked && t.count !== null && t.count > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${active ? 'bg-[#6a96f7]/15 text-[#2a54c0]' : 'bg-slate-200 text-slate-500'}`}>
                      {t.count}
                    </span>
                  )}
                  {active && !t.locked && <span className="absolute left-0 right-0 -bottom-px h-0.5" style={{ background: GRADIENT }} />}
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="h-[440px] flex items-center justify-center text-slate-400"><Loader2 size={22} className="animate-spin" /></div>
        ) : (
          // Fixed height so the modal doesn't resize when switching tabs.
          <div className="h-[440px] max-h-[calc(90vh-215px)] overflow-auto p-6">
            {err && (
              <div className="flex items-start gap-2.5 mb-4 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-600" />
                <p className="text-sm text-red-700 flex-1">{err}</p>
                <button onClick={() => setErr('')} className="shrink-0 text-red-400 hover:text-red-600">
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Confirms the create landed, and says what to do next. */}
            {justCreated && (
              <div className="flex items-start gap-2.5 mb-4 px-3 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                <p className="text-sm text-emerald-800">
                  User <b>{createdId}</b> created. Now assign their companies, divisions and locations.
                </p>
              </div>
            )}

            {/* Tab 1 · User Details */}
            <section className={tab === 'details' ? '' : 'hidden'}>
              <SectionTitle icon={<Users size={14} />} title="User Details" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={label}>User ID *</label>
                  <input className={fieldCls('userId')} value={form.userId} disabled={isEdit} maxLength={10}
                    onChange={e => set('userId', e.target.value.toUpperCase())} placeholder="e.g. JSMITH" />
                  <FieldError name="userId" />
                </div>
                <div>
                  <label className={label}>User Name *</label>
                  <input className={fieldCls('userDesc')} value={form.userDesc} maxLength={30}
                    onChange={e => set('userDesc', e.target.value)} placeholder="Full name" />
                  <FieldError name="userDesc" />
                </div>
                <div>
                  <label className={label}>User Group *</label>
                  <div className={fieldErr.groupId ? 'rounded-lg ring-2 ring-red-400' : ''}>
                    <SearchableSelect
                      value={form.groupId}
                      onChange={v => set('groupId', v)}
                      options={groups.map(g => ({ value: g.id, label: g.name, hint: g.id }))}
                      placeholder="Select group…"
                      emptyText="No groups"
                    />
                  </div>
                  <FieldError name="groupId" />
                </div>
                <div>
                  <label className={label}>Email</label>
                  <input className={field} value={form.emailId} maxLength={50}
                    onChange={e => set('emailId', e.target.value)} placeholder="name@company.com" />
                </div>
                <div>
                  <label className={label}>No. of Sessions</label>
                  <input className={field} type="number" min={0} value={form.sessions ?? 0}
                    onChange={e => set('sessions', Number(e.target.value))} />
                </div>
                <div>
                  <label className={label}>Report Sessions</label>
                  <input className={field} type="number" min={0} value={form.rptSessions ?? 0}
                    onChange={e => set('rptSessions', Number(e.target.value))} />
                </div>
                <div>
                  <label className={label}>Phone</label>
                  <input className={field} value={form.telNo} maxLength={15}
                    onChange={e => set('telNo', e.target.value)} placeholder="Telephone" />
                </div>
                <div>
                  <label className={label}>Ext No.</label>
                  <input className={field} value={form.telExtn} maxLength={5}
                    onChange={e => set('telExtn', e.target.value)} placeholder="Extension" />
                </div>
                <div>
                  <label className={label}>Fax No.</label>
                  <input className={field} value={form.faxNo} maxLength={15}
                    onChange={e => set('faxNo', e.target.value)} placeholder="Fax" />
                </div>
                <div>
                  <label className={label}>Employee Code</label>
                  <input className={field} value={form.empCode} maxLength={6}
                    onChange={e => set('empCode', e.target.value)} placeholder="EMP code" />
                </div>
                <div>
                  <label className={label}><Lock size={11} className="inline mr-1" />{isEdit ? 'New Password' : 'Password *'}</label>
                  <input className={fieldCls('password')} type="password" value={form.password} maxLength={50}
                    onChange={e => set('password', e.target.value)} placeholder={isEdit ? 'Leave blank to keep' : 'Set password'} />
                  <FieldError name="password" />
                </div>
              </div>

              {/* Flags */}
              <div className="flex flex-wrap gap-x-6 gap-y-2 mt-3 pt-3 border-t border-slate-100">
                <Toggle label="Force User to Change Password" checked={form.forceChangePwd} onChange={v => set('forceChangePwd', v)} />
                <Toggle label="Allowed to Change Password" checked={form.allowChangePwd} onChange={v => set('allowChangePwd', v)} />
                <Toggle label="Freeze User" checked={form.frozen} onChange={v => set('frozen', v)} />
                <Toggle label="Super Admin" checked={form.isSuperAdmin} onChange={v => set('isSuperAdmin', v)} />
              </div>
            </section>

            {/* Tab 2 · Company & Division Details */}
            <section className={tab === 'companies' ? '' : 'hidden'}>
              <SectionTitle icon={<Building2 size={14} />} title="User Company & Division Details"
                hint={`${form.companies.length} companies`} />
              {companyOpts.length === 0 ? (
                <p className="text-sm text-slate-400">No companies available.</p>
              ) : (
                <div className="space-y-2">
                  {companyOpts.map(c => {
                    const on = form.companies.includes(c.code);
                    const divs = form.divisions.filter(d => d.compCode === c.code);
                    return (
                      <div key={c.code} className={`rounded-lg border transition-all ${on ? 'border-[#6a96f7]/50 bg-[#6a96f7]/[0.04]' : 'border-slate-200'}`}>
                        <button type="button" onClick={() => toggleCompany(c.code)} className="w-full flex items-center gap-2.5 p-2.5 text-left">
                          <span className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${on ? 'border-transparent text-white' : 'border-slate-300'}`} style={on ? { background: ACCENT } : undefined}>
                            {on && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="text-sm text-slate-700 block truncate">{c.name}</span>
                            <span className="text-xs text-slate-400">{c.code}</span>
                          </span>
                          {on && divs.length > 0 && (
                            <span className="text-xs text-[#2a54c0] font-medium">{divs.length} div.</span>
                          )}
                        </button>

                        {/* Divisions for this company (only when selected) */}
                        {on && (
                          <div className="px-2.5 pb-2.5 pt-0.5 ml-6 border-t border-slate-100/80">
                            <div className="flex items-center gap-1.5 mt-2 mb-1.5 text-[11px] font-medium text-slate-400">
                              <Layers size={11} /> Divisions
                            </div>
                            <div className="flex flex-wrap gap-1.5 mb-1.5">
                              {divs.length === 0 && <span className="text-xs text-slate-400">No divisions.</span>}
                              {divs.map(d => (
                                <span key={d.divnCode} className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md text-xs bg-white border border-slate-200 text-slate-700">
                                  <b className="font-medium">{d.divnCode}</b>
                                  <span className="text-slate-400">· {divName(c.code, d.divnCode)}</span>
                                  <button type="button" onClick={() => removeDivision(c.code, d.divnCode)} className="text-slate-400 hover:text-red-500"><X size={11} /></button>
                                </span>
                              ))}
                            </div>
                            {(() => {
                              const opts = divOpts[c.code];
                              const available = (opts ?? []).filter(o => !divs.some(d => d.divnCode === o.code));
                              return (
                                <div className="flex gap-1.5">
                                  <SearchableSelect
                                    className="flex-1"
                                    size="sm"
                                    value={divInputs[c.code] ?? ''}
                                    onChange={v => setDivInputs(p => ({ ...p, [c.code]: v }))}
                                    options={available.map(o => ({ value: o.code, label: o.name, hint: o.code }))}
                                    placeholder={opts === undefined ? 'Loading divisions…' : 'Select division…'}
                                    emptyText={opts === undefined ? 'Loading…' : 'No more divisions'}
                                  />
                                  <button type="button" onClick={() => addDivision(c.code)} disabled={!divInputs[c.code]}
                                    className="shrink-0 px-2.5 rounded-md text-xs font-medium text-white flex items-center gap-1 disabled:opacity-50" style={{ background: GRADIENT }}>
                                    <Plus size={12} /> Add
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Tab 3 · Location Details */}
            <section className={tab === 'locations' ? '' : 'hidden'}>
              <SectionTitle icon={<MapPin size={14} />} title="User Location Details"
                hint={`${form.locations.length} assigned`} />
              {(() => {
                const available = locOpts.filter(o => !form.locations.includes(o.code));
                return (
                  <div className="flex gap-2 mb-2">
                    <SearchableSelect
                      className="flex-1"
                      value={locInput}
                      onChange={setLocInput}
                      options={available.map(o => ({ value: o.code, label: o.name, hint: o.code }))}
                      placeholder={locOpts.length === 0 ? 'Loading locations…' : 'Select location…'}
                      emptyText={locOpts.length === 0 ? 'Loading…' : 'No more locations'}
                    />
                    <button type="button" onClick={addLocation} disabled={!locInput}
                      className="shrink-0 px-3 rounded-lg text-sm font-medium text-white flex items-center gap-1 disabled:opacity-50" style={{ background: GRADIENT }}>
                      <Plus size={15} /> Add
                    </button>
                  </div>
                );
              })()}
              <div className="flex flex-wrap gap-2">
                {form.locations.length === 0 && <span className="text-sm text-slate-400">No locations assigned.</span>}
                {form.locations.map(l => (
                  <span key={l} className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-sm bg-slate-100 text-slate-700">
                    <b className="font-medium">{l}</b>
                    <span className="text-slate-400">· {locName(l)}</span>
                    <button onClick={() => removeLocation(l)} className="text-slate-400 hover:text-red-500"><X size={13} /></button>
                  </span>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white transition-all">
            {justCreated ? 'Done' : 'Cancel'}
          </button>
          <button onClick={submit} disabled={saving}
            className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60 transition-all" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {isEdit ? 'Save Changes' : 'Create User'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title, hint }: { icon: React.ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="h-6 w-6 rounded-md bg-[#6a96f7]/10 text-[#2a54c0] flex items-center justify-center">{icon}</span>
      <h4 className="text-sm font-semibold text-slate-700">{title}</h4>
      {hint && <span className="ml-auto text-xs text-slate-400">{hint}</span>}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex items-center gap-2 text-sm text-slate-600">
      <span className={`w-9 h-5 rounded-full transition-colors relative ${checked ? '' : 'bg-slate-300'}`} style={checked ? { background: ACCENT } : undefined}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? 'left-4' : 'left-0.5'}`} />
      </span>
      {label}
    </button>
  );
}
