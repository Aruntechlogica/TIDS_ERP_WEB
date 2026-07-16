import { useState, useEffect, useCallback } from 'react';
import {
  Inbox, Send, Plus, Check, X, Loader2, Clock, CheckCircle2, XCircle,
  CircleDashed, ChevronRight, ShieldCheck, Banknote,
} from 'lucide-react';
import {
  fetchInbox, fetchMyRequests, submitApproval, decideApproval,
  type ApprovalRequest, type StepState,
} from '../lib/approvals';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

const money = (n: number, c: string) =>
  `${c} ${n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

// ── Step marker in the approval chain ──────────────────────────────
function stepVisual(state: StepState) {
  switch (state) {
    case 'Approved': return { icon: CheckCircle2, color: '#16a34a', ring: '#16a34a' };
    case 'Rejected': return { icon: XCircle, color: '#dc2626', ring: '#dc2626' };
    case 'Pending':  return { icon: Clock, color: ACCENT, ring: ACCENT };
    default:         return { icon: CircleDashed, color: '#94a3b8', ring: '#cbd5e1' };
  }
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Rejected: 'bg-red-50 text-red-700 border-red-200',
    Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${map[status] ?? ''}`}>{status}</span>;
}

// ── The visual approval chain ──────────────────────────────────────
function ApprovalChain({ req }: { req: ApprovalRequest }) {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {req.steps.map((s, i) => {
        const v = stepVisual(s.state);
        const Icon = v.icon;
        return (
          <div key={s.level} className="flex items-center gap-1">
            <div className="flex flex-col items-center gap-1" title={s.decidedBy ? `${s.state} by ${s.decidedBy}` : s.state}>
              <span className="h-8 w-8 rounded-full flex items-center justify-center border-2 bg-white"
                style={{ borderColor: v.ring, color: v.color }}>
                <Icon size={16} />
              </span>
              <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">{s.role}</span>
            </div>
            {i < req.steps.length - 1 && <ChevronRight size={14} className="text-slate-300 mb-4" />}
          </div>
        );
      })}
    </div>
  );
}

export default function Approvals() {
  const [tab, setTab] = useState<'inbox' | 'mine'>('inbox');
  const [inbox, setInbox] = useState<ApprovalRequest[]>([]);
  const [mine, setMine] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [i, m] = await Promise.all([fetchInbox(), fetchMyRequests()]);
      setInbox(i); setMine(m);
    } catch (e) { flash('err', (e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const list = tab === 'inbox' ? inbox : mine;

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 tracking-tight flex items-center gap-2">
            <ShieldCheck size={20} className="text-[#2a54c0]" /> Approval Center
          </h1>
          <p className="text-sm text-slate-500">Multi-level sign-off routed automatically by amount.</p>
        </div>
        <button onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white shadow-md hover:shadow-lg hover:-translate-y-px transition-all"
          style={{ background: GRADIENT }}>
          <Plus size={16} /> New Request
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        {[
          { k: 'inbox' as const, label: 'My Approvals', icon: Inbox, count: inbox.length },
          { k: 'mine' as const, label: 'My Requests', icon: Send, count: mine.length },
        ].map(t => {
          const active = tab === t.k;
          return (
            <button key={t.k} onClick={() => setTab(t.k)}
              className={`relative flex items-center gap-2 px-4 py-2.5 text-sm transition-all ${active ? 'text-[#2a54c0] font-medium' : 'text-slate-500 hover:text-slate-700'}`}>
              <t.icon size={15} /> {t.label}
              {t.count > 0 && <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${active ? 'bg-[#6a96f7]/15 text-[#2a54c0]' : 'bg-slate-200 text-slate-500'}`}>{t.count}</span>}
              {active && <span className="absolute left-0 right-0 -bottom-px h-0.5" style={{ background: GRADIENT }} />}
            </button>
          );
        })}
      </div>

      {/* List */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 size={22} className="animate-spin" /></div>
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
            <div className="h-14 w-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
              {tab === 'inbox' ? <Inbox size={24} /> : <Send size={24} />}
            </div>
            <p className="text-sm font-medium text-slate-600">{tab === 'inbox' ? 'Nothing awaiting your approval' : 'You haven’t raised any requests'}</p>
            <p className="text-sm text-slate-400">{tab === 'inbox' ? 'Approved and rejected items leave this queue.' : 'Click “New Request” to submit one.'}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {list.map(req => (
              <ApprovalCard key={req.id} req={req} canAct={tab === 'inbox'} onDecided={load} flash={flash} />
            ))}
          </div>
        )}
      </div>

      {showForm && <SubmitForm onClose={() => setShowForm(false)} onDone={() => { setShowForm(false); load(); flash('ok', 'Request submitted for approval'); }} />}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[60] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ── One request card ───────────────────────────────────────────────
function ApprovalCard({ req, canAct, onDecided, flash }: {
  req: ApprovalRequest; canAct: boolean; onDecided: () => void; flash: (k: 'ok' | 'err', m: string) => void;
}) {
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [comment, setComment] = useState('');
  const [open, setOpen] = useState(false);

  const decide = async (approve: boolean) => {
    setBusy(approve ? 'approve' : 'reject');
    try {
      await decideApproval(req.id, approve, comment || undefined);
      flash('ok', approve ? 'Approved' : 'Rejected');
      onDecided();
    } catch (e) { flash('err', (e as Error).message); }
    finally { setBusy(null); }
  };

  const actionable = canAct && req.status === 'Pending';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
      <div className="p-4 flex items-start gap-4">
        <span className="h-10 w-10 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: GRADIENT }}>
          <Banknote size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-slate-800 truncate">{req.title}</h3>
            <StatusBadge status={req.status} />
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {req.category} · by <b className="text-slate-500">{req.requestedBy}</b> · {new Date(req.requestedAt).toLocaleDateString()}
          </p>
          <p className="text-lg font-semibold text-slate-800 mt-1">{money(req.amount, req.currency)}</p>
        </div>
        <button onClick={() => setOpen(o => !o)} className="text-slate-400 hover:text-slate-600 shrink-0">
          <ChevronRight size={18} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
      </div>

      {/* Approval chain */}
      <div className="px-4 pb-4">
        <ApprovalChain req={req} />
      </div>

      {open && req.description && (
        <div className="px-4 pb-3 -mt-1"><p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3">{req.description}</p></div>
      )}

      {/* Decision bar */}
      {actionable && (
        <div className="border-t border-slate-100 p-3 flex flex-col sm:flex-row gap-2 bg-slate-50/50">
          <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment (optional)…"
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10" />
          <div className="flex gap-2">
            <button onClick={() => decide(false)} disabled={!!busy}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-red-600 border border-red-200 hover:bg-red-50 disabled:opacity-50">
              {busy === 'reject' ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />} Reject
            </button>
            <button onClick={() => decide(true)} disabled={!!busy}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-50" style={{ background: GRADIENT }}>
              {busy === 'approve' ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Approve
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Submit form ────────────────────────────────────────────────────
function SubmitForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('SAR');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('PurchaseOrder');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const amt = Number(amount) || 0;
  // Mirror of the backend routing, so the user sees the chain before submitting.
  const preview = amt < 10000 ? ['Manager'] : amt < 100000 ? ['Manager', 'Director'] : ['Manager', 'Director', 'CFO'];

  const submit = async () => {
    if (!title.trim()) { setErr('Title is required.'); return; }
    setSaving(true); setErr('');
    try {
      await submitApproval({ category, title, description, amount: amt, currency });
      onDone();
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10 transition-all';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 text-white flex items-center justify-between" style={{ background: GRADIENT }}>
          <h2 className="text-base font-semibold">New Approval Request</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/20"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-4">
          {err && <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{err}</div>}

          <div>
            <label className={label}>Title *</label>
            <input className={field} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. PO — 50 laptops from Dell" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className={label}>Amount</label>
              <input className={field} type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" />
            </div>
            <div>
              <label className={label}>Currency</label>
              <select className={field} value={currency} onChange={e => setCurrency(e.target.value)}>
                <option>SAR</option><option>USD</option><option>AED</option><option>INR</option>
              </select>
            </div>
          </div>

          <div>
            <label className={label}>Category</label>
            <select className={field} value={category} onChange={e => setCategory(e.target.value)}>
              <option value="PurchaseOrder">Purchase Order</option>
              <option value="Expense">Expense</option>
              <option value="Payment">Payment</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className={label}>Description</label>
            <textarea className={`${field} resize-none`} rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="Details for the approvers…" />
          </div>

          {/* Live routing preview */}
          <div className="rounded-xl bg-[#6a96f7]/[0.06] border border-[#6a96f7]/20 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#2a54c0] mb-2">Approval chain for this amount</p>
            <div className="flex items-center gap-1">
              {preview.map((role, i) => (
                <div key={role} className="flex items-center gap-1">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700">{role}</span>
                  {i < preview.length - 1 && <ChevronRight size={13} className="text-slate-300" />}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
          <button onClick={submit} disabled={saving}
            className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Submit
          </button>
        </div>
      </div>
    </div>
  );
}
