import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ScanFace, Fingerprint, ShieldCheck, Trash2, Plus, Loader2, AlertTriangle,
  Laptop, KeyRound, Lock, CheckCircle2, X, LogOut,
} from 'lucide-react';
import {
  enrolDevice, fetchCredentials, removeCredential,
  isPlatformAuthenticatorAvailable, isSecureContextOk, isWebAuthnSupported,
  friendlyWebAuthnError,
  type Credential,
} from '../lib/webauthn';
import { getUserId, isSuperAdmin } from '../lib/auth';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

interface Props {
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export default function ProfileDialog({ open, onClose, onLogout }: Props) {
  const [creds, setCreds] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [canUseHello, setCanUseHello] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 4000); };

  const userId = getUserId() ?? 'User';
  const superAdmin = isSuperAdmin();
  const secure = isSecureContextOk();
  const supported = isWebAuthnSupported();
  const blocked = !secure || !supported;

  const load = useCallback(() => {
    setLoading(true);
    fetchCredentials()
      .then(setCreds)
      .catch(e => flash('err', (e as Error).message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!open) return;
    load();
    isPlatformAuthenticatorAvailable().then(setCanUseHello);
  }, [open, load]);

  // Esc closes.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const enrol = async () => {
    const suggested = `${userId}'s device`;
    const name = window.prompt('Name this device (so you can recognise it later):', suggested);
    if (name === null) return;
    setEnrolling(true);
    try {
      await enrolDevice(name.trim() || suggested);
      flash('ok', 'Device enrolled — you can now sign in with your face or fingerprint.');
      load();
    } catch (e) {
      const msg = friendlyWebAuthnError(e);
      if (msg) flash('err', msg);        // null = user cancelled the prompt
    }
    finally { setEnrolling(false); }
  };

  const remove = async (c: Credential) => {
    if (!window.confirm(`Remove “${c.deviceName}”? You can enrol it again later.`)) return;
    try {
      await removeCredential(c.id);
      flash('ok', 'Device removed.');
      load();
    } catch (e) { flash('err', (e as Error).message); }
  };

  if (!open) return null;

  // Passwordless enrolled = a stronger account. Show it as a status.
  const secured = creds.length > 0;

  return createPortal(
    <div className="fixed inset-0 z-[95] bg-slate-900/40 backdrop-blur-sm flex items-start justify-center pt-[7vh] px-4"
      onClick={onClose}>
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[84vh]"
        onClick={e => e.stopPropagation()}>

        {/* ── Hero ── */}
        <div className="relative shrink-0">
          <div className="h-20" style={{ background: GRADIENT }} />
          <button onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/20 transition-colors">
            <X size={18} />
          </button>

          {/* Avatar straddles the band; name and badges stack beside it. */}
          <div className="px-5 pb-4 -mt-10 flex items-end gap-4">
            <span className="h-[68px] w-[68px] rounded-2xl flex items-center justify-center text-white text-lg font-bold shrink-0 ring-4 ring-white shadow-lg"
              style={{ background: GRADIENT }}>
              {userId.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-slate-800 truncate leading-tight">{userId}</p>
              <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                  style={{ background: `${ACCENT}14`, color: ACCENT }}>
                  <ShieldCheck size={10} /> {superAdmin ? 'Administrator' : 'User'}
                </span>
                {/* Account strength */}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  secured ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                }`}>
                  {secured ? <><ShieldCheck size={10} /> Passwordless on</> : <><Lock size={10} /> Password only</>}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Body ── */}
        <div className="flex-1 overflow-auto px-5 pb-5 space-y-4">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Sign-in methods</h3>

            {/* Password */}
            <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 mb-2">
              <span className="h-9 w-9 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                <Lock size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-700">Password</p>
                <p className="text-xs text-slate-400">Always available as a fallback.</p>
              </div>
              <span className="flex items-center gap-1 text-xs text-emerald-600 font-medium shrink-0">
                <CheckCircle2 size={13} /> Active
              </span>
            </div>

            {/* Methods offered */}
            <div className="flex items-center gap-1.5 flex-wrap mb-3">
              {[{ i: ScanFace, l: 'Face' }, { i: Fingerprint, l: 'Fingerprint' }].map(({ i: Icon, l }) => (
                <span key={l} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium"
                  style={{ background: `${ACCENT}12`, color: ACCENT }}>
                  <Icon size={13} /> {l}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-xs font-medium">
                <KeyRound size={13} /> Device PIN
              </span>
              <span className="text-[11px] text-slate-400">via Windows Hello</span>
            </div>

            {blocked && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 mb-3">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
                <div className="text-xs text-amber-800 leading-relaxed">
                  {!secure
                    ? <><b>HTTPS required.</b> Browsers only allow face/fingerprint sign-in over a secure
                        (https://) connection. This site is served over plain HTTP, so it’s disabled.</>
                    : <><b>Not supported.</b> This browser doesn’t support WebAuthn.</>}
                </div>
              </div>
            )}

            {!blocked && !canUseHello && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 mb-3">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-slate-400" />
                <p className="text-xs text-slate-600">
                  No fingerprint reader or face camera detected on this device.
                </p>
              </div>
            )}

            {/* Enrolled devices */}
            {loading ? (
              <div className="flex items-center justify-center py-6 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
            ) : creds.length === 0 ? (
              <p className="text-sm text-slate-400 py-1 mb-2">No devices enrolled yet.</p>
            ) : (
              <div className="space-y-2 mb-3">
                {creds.map(c => (
                  <div key={c.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200">
                    <span className="h-9 w-9 rounded-lg flex items-center justify-center text-white shrink-0" style={{ background: GRADIENT }}>
                      <Laptop size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-700 truncate">{c.deviceName}</p>
                      <p className="text-[11px] text-slate-400">
                        Added {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}
                        {c.lastUsedAt && ` · last used ${new Date(c.lastUsedAt).toLocaleDateString()}`}
                      </p>
                    </div>
                    <button onClick={() => remove(c)} title="Remove this device"
                      className="shrink-0 p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button onClick={enrol} disabled={blocked || !canUseHello || enrolling}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white shadow-sm hover:shadow-md transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: GRADIENT }}>
              {enrolling ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              {enrolling ? 'Follow the prompt…' : 'Add face / fingerprint'}
            </button>
          </div>

          {/* Privacy — users will ask, so answer it up front */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/60">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-600" />
            <p className="text-[11px] text-emerald-900 leading-relaxed">
              <b>Your biometric never leaves this device.</b> Windows Hello checks your face or
              fingerprint locally and only sends a cryptographic signature. No face image or
              fingerprint is ever uploaded or stored by TIDS ERP.
            </p>
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between shrink-0">
          <button onClick={onLogout}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
            <LogOut size={15} /> Sign out
          </button>
          <span className="text-[11px] text-slate-400 font-mono">Esc to close</span>
        </div>
      </div>

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white max-w-sm ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>,
    document.body,
  );
}
