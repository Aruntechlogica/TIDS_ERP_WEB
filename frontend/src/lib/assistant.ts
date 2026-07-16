// "Ask your ERP" — natural-language questions answered from live data by a
// LOCAL LM Studio model. Nothing leaves the server.
import { API_BASE, getToken } from './auth';

export interface AskResult {
  answer: string;
  reportId: string | null;
  columns: string[] | null;
  rows: string[][] | null;
  available: boolean;      // false = the local model couldn't be reached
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

export const fetchSuggestions = () => api<string[]>('/api/assistant/suggestions');

export const askErp = (question: string) =>
  api<AskResult>('/api/assistant/ask', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
