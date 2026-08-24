// API client for the home dashboard summary (real data from OT_INVOICE_HEAD +
// OM_CUSTOMER, aggregated server-side and scoped to the caller's company).
import { API_BASE, getToken } from './auth';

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

export interface Kpi { value: number; deltaPct: number; up: boolean }
export interface RevenuePoint { name: string; revenue: number }
export interface OrdersPoint { name: string; orders: number }
export interface DistributionSlice { name: string; value: number; revenue: number }

export interface DashboardSummary {
  currency: string;
  kpis: { revenue: Kpi; orders: Kpi; newCustomers: Kpi; avgOrderValue: Kpi };
  revenueSeries: RevenuePoint[];
  ordersSeries: OrdersPoint[];
  distribution: DistributionSlice[];
}

export const fetchDashboard = () => api<DashboardSummary>('/api/dashboard/summary');
