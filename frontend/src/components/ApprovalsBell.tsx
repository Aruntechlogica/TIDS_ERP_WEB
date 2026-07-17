import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { fetchInbox } from '../lib/approvals';

const ACCENT = '#2a54c0';

// The Approval Center's live store isn't provisioned on every environment yet
// (see ApprovalsController). Until that's sorted, don't poll — a failed fetch
// still logs a CORS/network error to the console even when caught in JS.
const APPROVALS_ENABLED = false;

/**
 * Live count of items awaiting the user's approval.
 * Refreshes on navigation and on a slow poll, so the badge stays honest
 * without hammering the API.
 */
export default function ApprovalsBell() {
  const [count, setCount] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();

  const load = useCallback(() => {
    if (!APPROVALS_ENABLED) return;
    fetchInbox()
      .then(list => setCount(list.length))
      .catch(() => setCount(0));   // stay silent — the bell is ambient, not critical
  }, []);

  // Refresh when the route changes (e.g. after approving something).
  useEffect(() => { load(); }, [load, location.pathname]);

  // Slow background poll.
  useEffect(() => {
    if (!APPROVALS_ENABLED) return;
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const has = count > 0;

  return (
    <button
      onClick={() => navigate('/approvals')}
      title={has ? `${count} item${count === 1 ? '' : 's'} awaiting your approval` : 'No pending approvals'}
      className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
    >
      <Bell size={18} className={has ? 'text-[#2a54c0]' : ''} />
      {has && (
        <>
          <span className="absolute top-1 right-1 h-2 w-2 rounded-full animate-ping" style={{ background: ACCENT }} />
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center shadow-sm"
            style={{ background: ACCENT }}>
            {count > 99 ? '99+' : count}
          </span>
        </>
      )}
    </button>
  );
}
