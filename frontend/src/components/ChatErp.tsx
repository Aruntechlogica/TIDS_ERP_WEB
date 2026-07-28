import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, Loader2, CornerDownLeft, AlertTriangle, Check, Database, Mic, MicOff } from 'lucide-react';
import { sendChat, confirmCreate, type ChatTurn, type CreatePlan } from '../lib/chat';
import { useSpeech } from '../lib/useSpeech';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

/**
 * Chat with the ERP — plain conversation, plus master lookup and create.
 * The model can only PROPOSE a create; the row is written when the user
 * presses Create on the confirmation card.
 */
export default function ChatErp() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<CreatePlan | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Dictation fills the box rather than sending straight away, so a misheard
  // customer name can be corrected before it reaches the model.
  const speech = useSpeech(
    text => { setQ(text); requestAnimationFrame(() => inputRef.current?.focus()); },
    interim => setQ(interim),
  );

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, plan, saved, busy]);

  // Ctrl/Cmd + J opens the chat (Ctrl+K is the menu search).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); setOpen(o => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const send = async (text: string) => {
    const msg = text.trim();
    if (!msg || busy) return;

    const next: ChatTurn[] = [...turns, { role: 'user', content: msg }];
    setTurns(next);
    setQ('');
    setBusy(true);
    setPlan(null); setSaved(null); setError(null);

    try {
      const res = await sendChat(next);
      setTurns([...next, { role: 'assistant', content: res.reply }]);
      if (res.plan) setPlan(res.plan);
      if (!res.available) setError('The local AI model is not reachable.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doCreate = async () => {
    if (!plan || saving) return;
    setSaving(true); setError(null);
    try {
      const res = await confirmCreate(plan);
      if (res.ok) {
        setSaved(`Created in ${plan.master}.`);
        setPlan(null);
      } else {
        const r = res.result as { error?: string } | null;
        setError(r?.error ?? 'The record could not be created.');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setTurns([]); setPlan(null); setSaved(null); setError(null);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Chat with your ERP (Ctrl+J)"
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white shadow-sm hover:shadow-md hover:-translate-y-px transition-all shrink-0"
        style={{ background: GRADIENT }}
      >
        <Sparkles size={15} />
        <span className="hidden md:inline">Ask AI</span>
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-[95] bg-slate-900/40 backdrop-blur-sm flex items-start justify-center pt-[8vh] px-4"
          onClick={() => setOpen(false)}>
          <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div className="px-5 py-4 text-white flex items-center gap-3 shrink-0" style={{ background: GRADIENT }}>
              <Sparkles size={18} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold">Chat with your ERP</h2>
                <p className="text-xs text-white/80">Answered on-premises — your data never leaves the server.</p>
              </div>
              {turns.length > 0 && (
                <button onClick={reset} className="text-xs px-2 py-1 rounded-lg hover:bg-white/20 shrink-0">Clear</button>
              )}
              <button onClick={() => setOpen(false)} className="p-1 rounded-lg hover:bg-white/20 shrink-0"><X size={18} /></button>
            </div>

            {/* Transcript */}
            <div className="flex-1 overflow-auto p-4 space-y-3">
              {turns.length === 0 && !busy && (
                <div className="space-y-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Try</p>
                  <p className="text-xs text-slate-500">
                    A customer needs at least a <span className="font-medium text-slate-700">code</span> and a{' '}
                    <span className="font-medium text-slate-700">name</span>. Anything else — phone, email,
                    address, group — is optional. I'll ask if something required is missing.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'add customer code C1001, name ACME Trading LLC',
                      'add customer code C1002, name Gulf Metals LLC, phone 0501234567, email info@gulfmetals.ae, address Dubai',
                      'what masters can you create?',
                      'search customer groups for retail',
                    ].map(s => (
                      <button key={s} onClick={() => send(s)}
                        className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 text-slate-600 hover:border-[#6a96f7] hover:text-[#2a54c0] transition-colors">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {turns.map((t, i) => (
                <div key={i} className={t.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                  <div className={`max-w-[85%] px-3 py-2 rounded-xl text-sm whitespace-pre-wrap ${
                    t.role === 'user'
                      ? 'text-white rounded-br-sm'
                      : 'bg-slate-100 text-slate-700 rounded-bl-sm'
                  }`} style={t.role === 'user' ? { background: ACCENT } : undefined}>
                    {t.content}
                  </div>
                </div>
              ))}

              {busy && (
                <div className="flex items-center gap-2 text-slate-400 text-sm">
                  <Loader2 size={15} className="animate-spin" /> Thinking…
                </div>
              )}

              {/* Confirmation card — the only path that writes */}
              {plan && (
                <div className="border-2 rounded-xl overflow-hidden" style={{ borderColor: ACCENT_LIGHT }}>
                  <div className="flex items-center gap-2 px-3 py-2 bg-[#6a96f7]/[0.10]">
                    <Database size={14} style={{ color: ACCENT }} />
                    <span className="text-xs font-semibold text-slate-700">
                      Create in <span className="font-mono">{plan.master}</span> — review before saving
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <tbody>
                        {Object.entries(plan.values).map(([k, v]) => (
                          <tr key={k} className="border-t border-slate-100">
                            <td className="px-3 py-1.5 text-slate-500 font-mono text-xs whitespace-nowrap">{k}</td>
                            <td className="px-3 py-1.5 text-slate-800">{String(v ?? '')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2 border-t border-slate-100 bg-slate-50/60">
                    <button onClick={doCreate} disabled={saving}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-40"
                      style={{ background: ACCENT }}>
                      {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Create
                    </button>
                    <button onClick={() => setPlan(null)} disabled={saving}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-200/60">
                      Cancel
                    </button>
                    <span className="ml-auto text-[10px] text-slate-400">Nothing is saved until you press Create.</span>
                  </div>
                </div>
              )}

              {saved && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                  <p className="text-sm text-emerald-800">{saved}</p>
                </div>
              )}

              {(error || speech.error) && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
                  <p className="text-sm text-amber-800">{error ?? speech.error}</p>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Composer */}
            <div className="flex items-center gap-3 px-4 py-3 border-t border-slate-100 shrink-0">
              <input
                ref={inputRef}
                value={q}
                onChange={e => setQ(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && send(q)}
                placeholder={speech.listening ? 'Listening…' : 'e.g. add customer code C1001, name ACME Trading LLC'}
                className="flex-1 text-sm outline-none placeholder:text-slate-400"
              />
              {speech.supported && (
                <button
                  onClick={() => (speech.listening ? speech.stop() : speech.start())}
                  disabled={busy}
                  title={speech.listening ? 'Stop dictation' : 'Dictate'}
                  aria-label={speech.listening ? 'Stop dictation' : 'Dictate'}
                  className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                    speech.listening
                      ? 'text-white animate-pulse'
                      : 'text-slate-400 hover:text-[#2a54c0] hover:bg-slate-100'
                  }`}
                  style={speech.listening ? { background: '#dc2626' } : undefined}
                >
                  {speech.listening ? <MicOff size={15} /> : <Mic size={15} />}
                </button>
              )}
              <button onClick={() => send(q)} disabled={!q.trim() || busy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-40"
                style={{ background: ACCENT }}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <CornerDownLeft size={13} />} Send
              </button>
            </div>

            <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/60 text-[11px] text-slate-400 shrink-0 flex items-center gap-3">
              <span>↵ to send</span><span>Esc to close</span>
              {speech.supported && (
                // The answers are local, but the browser's recogniser is not — say so
                // rather than let the header's promise cover dictation too.
                <span className="hidden sm:inline">Dictation uses your browser's speech service</span>
              )}
              <span className="ml-auto font-mono">Ctrl J</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
