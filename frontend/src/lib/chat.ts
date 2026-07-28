// Free-form chat with the LOCAL model, with master lookup and create.
// A create is only ever PROPOSED by the model — nothing is written until
// confirmCreate() is called from an explicit user action.
import { API_BASE, getToken } from './auth';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** A create the model proposed. Values are field name → value. */
export interface CreatePlan {
  master: string;
  values: Record<string, unknown>;
}

export interface ChatReply {
  reply: string;
  plan: CreatePlan | null;
  available: boolean;
}

export interface ConfirmResult {
  ok: boolean;
  result: unknown;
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
    const body = await res.text().catch(() => '');
    throw new Error(body || `${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  }
  return res.json();
}

export const sendChat = (messages: ChatTurn[]) =>
  api<ChatReply>('/api/assistant/chat', {
    method: 'POST',
    body: JSON.stringify({ messages }),
  });

export const confirmCreate = (plan: CreatePlan) =>
  api<ConfirmResult>('/api/assistant/chat/confirm', {
    method: 'POST',
    body: JSON.stringify({ master: plan.master, values: plan.values }),
  });
