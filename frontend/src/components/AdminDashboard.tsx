import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Building2, Save, Search, ShieldCheck, Check, MousePointerClick, Loader2, RefreshCw, Users,
} from 'lucide-react';
import {
  fetchCompanies, fetchUsersByCompany, fetchAllMenus, fetchPermissions, savePermissions,
  type Company, type AdminUser, type Menu,
} from '../lib/admin';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

export default function AdminDashboard() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [compCode, setCompCode] = useState('');

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userId, setUserId] = useState('');
  const [userSearch, setUserSearch] = useState('');

  const [allMenus, setAllMenus] = useState<Menu[]>([]);
  const [assigned, setAssigned] = useState<string[]>([]);
  const [groupId, setGroupId] = useState('');

  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);

  const flash = (kind: 'ok' | 'err', msg: string) => {
    setToast({ kind, msg });
    setTimeout(() => setToast(null), 3000);
  };

  // Companies + menu catalogue load once.
  useEffect(() => {
    fetchCompanies().then(setCompanies).catch(e => setError(e.message));
    fetchAllMenus().then(setAllMenus).catch(e => setError(e.message));
  }, []);

  // Load users when a company is chosen.
  const loadUsers = useCallback(async () => {
    if (!compCode) { setUsers([]); return; }
    setLoadingUsers(true);
    setError('');
    try {
      setUsers(await fetchUsersByCompany(compCode));
    } catch (e) {
      setError((e as Error).message);
      setUsers([]);
    } finally {
      setLoadingUsers(false);
    }
  }, [compCode]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  // Load permissions when a user is chosen.
  useEffect(() => {
    if (!compCode || !userId) { setAssigned([]); setGroupId(''); return; }
    setLoadingPerms(true);
    fetchPermissions(compCode, userId)
      .then(r => { setAssigned(r.menuIds); setGroupId(r.groupId); })
      .catch(e => setError((e as Error).message))
      .finally(() => setLoadingPerms(false));
  }, [compCode, userId]);

  const onCompanyChange = (code: string) => {
    setCompCode(code);
    setUserId('');
    setUserSearch('');
    setAssigned([]);
    setGroupId('');
  };

  const toggleMenu = (menuId: string) =>
    setAssigned(prev => prev.includes(menuId) ? prev.filter(id => id !== menuId) : [...prev, menuId]);

  const handleSave = async () => {
    if (!compCode || !userId) return;
    setSaving(true);
    try {
      const r = await savePermissions(compCode, userId, assigned);
      flash('ok', `${r.message} (${r.count} menus)`);
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const selectedUser = users.find(u => u.id === userId);
  const filteredUsers = useMemo(
    () => users.filter(u => u.name.toLowerCase().includes(userSearch.toLowerCase()) || u.id.toLowerCase().includes(userSearch.toLowerCase())),
    [users, userSearch],
  );
  const initials = (name: string) => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 leading-tight tracking-tight">Menu Permissions</h1>
          <p className="text-sm text-slate-500">Select a company, choose a user, then grant menu access for their group.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={!userId || saving}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all enabled:text-white enabled:shadow-md enabled:hover:shadow-lg enabled:hover:-translate-y-px disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
          style={userId && !saving ? { background: GRADIENT } : undefined}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Saving…' : 'Save Permissions'}
        </button>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {/* Body */}
      <div className="flex flex-1 gap-5 min-h-0 flex-col lg:flex-row">
        {/* Left · Company + Users */}
        <div className="lg:w-[340px] shrink-0 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Building2 size={16} className="text-slate-400" /> Company &amp; User
            </h3>
            <button onClick={loadUsers} title="Refresh users" className="text-slate-400 hover:text-slate-600 transition-colors">
              <RefreshCw size={14} className={loadingUsers ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="p-3 space-y-2.5 border-b border-slate-100">
            {/* Step 1: Company */}
            <label className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Company</label>
            <select
              value={compCode}
              onChange={e => onCompanyChange(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all"
            >
              <option value="">Select a company…</option>
              {companies.map(c => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
            </select>

            {/* Step 2: user search */}
            <label className="text-[11px] font-medium uppercase tracking-wider text-slate-400">User</label>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                disabled={!compCode}
                placeholder="Search user…"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all disabled:opacity-50"
              />
            </div>
          </div>

          {/* User list */}
          <div className="flex-1 overflow-auto p-2 space-y-1">
            {!compCode ? (
              <p className="text-sm text-slate-400 text-center py-8">Select a company first.</p>
            ) : loadingUsers ? (
              <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
            ) : filteredUsers.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">No users found.</p>
            ) : (
              filteredUsers.map(u => {
                const active = userId === u.id;
                return (
                  <button
                    key={u.id}
                    onClick={() => setUserId(u.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-all ${active ? 'shadow-sm' : 'hover:bg-slate-50'}`}
                    style={active ? { background: 'linear-gradient(135deg, rgba(106,150,247,0.14), rgba(42,84,192,0.07))' } : undefined}
                  >
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 ${active ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-500'}`}
                      style={active ? { background: GRADIENT } : undefined}
                    >
                      {initials(u.name)}
                    </div>
                    <div className="min-w-0">
                      <div className={`text-sm truncate ${active ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{u.name}</div>
                      <div className="text-xs text-slate-400">{u.id} · Group {u.groupId}</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right · Menu permissions */}
        <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <ShieldCheck size={16} className="text-slate-400" /> Menu Access
            </h3>
            {selectedUser ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 hidden sm:inline">{assigned.length} of {allMenus.length} enabled</span>
                <span className="px-3 py-1 rounded-full text-xs font-medium text-white shadow-sm" style={{ background: GRADIENT }}>
                  {selectedUser.name} · Group {groupId}
                </span>
              </div>
            ) : (
              <span className="text-amber-600 text-xs font-medium">Select a user on the left</span>
            )}
          </div>

          {selectedUser && (
            <div className="flex items-center gap-4 px-5 py-2.5 border-b border-slate-100 bg-slate-50/60">
              <button onClick={() => setAssigned(allMenus.map(m => m.id))} className="text-xs font-medium hover:underline" style={{ color: ACCENT }}>Select all</button>
              <span className="text-slate-300">·</span>
              <button onClick={() => setAssigned([])} className="text-xs font-medium text-slate-500 hover:underline">Clear all</button>
              <span className="ml-auto text-xs text-slate-400 flex items-center gap-1.5">
                <Users size={13} /> Permissions apply to group <b className="text-slate-600">{groupId}</b> in this company
              </span>
            </div>
          )}

          {!selectedUser ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
              <div className="h-14 w-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400"><MousePointerClick size={24} /></div>
              <p className="text-sm font-medium text-slate-600">No user selected</p>
              <p className="text-sm text-slate-400 max-w-xs">Choose a company and a user to view and edit their menu permissions.</p>
            </div>
          ) : loadingPerms ? (
            <div className="flex-1 flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : (
            <div className="flex-1 overflow-auto p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allMenus.map(menu => {
                  const isAssigned = assigned.includes(menu.id);
                  return (
                    <button
                      key={menu.id}
                      onClick={() => toggleMenu(menu.id)}
                      className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${isAssigned ? 'border-[#6a96f7]/40 bg-[#6a96f7]/[0.06] shadow-sm' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}
                    >
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm truncate ${isAssigned ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{menu.name}</p>
                        <p className="text-xs text-slate-400">Menu ID: {menu.id}</p>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-md flex items-center justify-center border shrink-0 transition-all ${isAssigned ? 'border-transparent text-white' : 'border-slate-300'}`}
                        style={isAssigned ? { background: ACCENT } : undefined}
                      >
                        {isAssigned && <Check size={13} strokeWidth={3} />}
                      </div>
                    </button>
                  );
                })}
                {allMenus.length === 0 && (
                  <p className="text-sm text-slate-400 col-span-full text-center py-8">No menus found.</p>
                )}
              </div>
            </div>
          )}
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
