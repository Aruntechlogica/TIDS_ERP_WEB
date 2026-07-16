// Approval Center API — submit multi-level approval requests and act on them.
import { API_BASE, getToken } from './auth';

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type StepState = 'Waiting' | 'Pending' | 'Approved' | 'Rejected' | 'Skipped';

export interface ApprovalStep {
  level: number;
  role: string;
  state: StepState;
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string | null;
}

export interface ApprovalRequest {
  id: string;
  category: string;
  title: string;
  description: string | null;
  amount: number;
  currency: string;
  requestedBy: string;
  requestedAt: string;
  status: ApprovalStatus;
  currentLevel: number;
  completedAt: string | null;
  steps: ApprovalStep[];
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getToken()}`,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(msg || `${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchInbox = () => api<ApprovalRequest[]>('/api/approvals/inbox');
export const fetchMyRequests = () => api<ApprovalRequest[]>('/api/approvals/mine');

export const submitApproval = (body: {
  category: string; title: string; description?: string; amount: number; currency: string;
}) => api<ApprovalRequest>('/api/approvals', { method: 'POST', body: JSON.stringify(body) });

export const decideApproval = (id: string, approve: boolean, comment?: string) =>
  api<ApprovalRequest>(`/api/approvals/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ approve, comment }),
  });
