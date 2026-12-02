// The app's screens, by URL. Each open-module tab renders this against its own location
// (components/MenuTabs.tsx → TabPanes), so every tab is a full, independent copy of the
// router's screen table; App.tsx only decides who gets into the shell.
import { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate, Outlet, Link, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Dashboard from './Dashboard';
import MasterPage, { MasterForm } from './MasterPage';
import { MetaListRoute, MetaFormRoute } from './MetaScreen';
import { getMasterConfig } from '../lib/masters/registry';
import { isSuperAdmin } from '../lib/auth';

// Downloaded only when first opened, so a normal user's login payload carries neither the
// hand-built document screens nor the SuperAdmin Screen Designer (its biggest single part).
const UserManagement = lazy(() => import('./UserManagement'));
const MenuManagement = lazy(() => import('./MenuManagement'));
const ScreenDesigner = lazy(() => import('./ScreenDesigner'));
const SalesOrder = lazy(() => import('./SalesOrder'));
const SalesInvoice = lazy(() => import('./SalesInvoice'));
const SalesReturn = lazy(() => import('./SalesReturn'));
const MaterialReceipt = lazy(() => import('./MaterialReceipt'));

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="h-full flex items-center justify-center text-slate-300"><Loader2 size={22} className="animate-spin" /></div>}>{children}</Suspense>;
}

// Friendly fallback when a master isn't registered yet.
function MasterNotFound({ keyName }: { keyName: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
      <p className="text-lg font-semibold text-slate-700">Screen not available yet</p>
      <p className="text-sm text-slate-500">The “{keyName}” master hasn’t been built. It will light up once its config is added.</p>
      <Link to="/" className="text-sm font-medium text-[#2a54c0] hover:underline">← Back to Dashboard</Link>
    </div>
  );
}

// List page (/m/:key).
function MasterRoute() {
  const { key = '' } = useParams();
  const config = getMasterConfig(key);
  return config ? <MasterPage key={key} config={config} /> : <MasterNotFound keyName={key} />;
}

// Create / edit page (/m/:key/new · /m/:key/:id/edit) — rendered in the main layout, not a modal.
function MasterFormRoute({ mode }: { mode: 'new' | 'edit' }) {
  const { key = '', id } = useParams();
  const config = getMasterConfig(key);
  return config ? <MasterForm key={`${key}-${mode}-${id ?? ''}`} config={config} mode={mode} /> : <MasterNotFound keyName={key} />;
}

// Administration is SUPERADMIN-only, even via a direct URL.
function RequireSuperAdmin() {
  return isSuperAdmin() ? <Outlet /> : <Navigate to="/" replace />;
}

export default function ScreenRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      {/* Config-driven master screens (Company, Currency, …) — see lib/masters/registry.ts */}
      {/* Txn screens read MENU_TXN_CODE from the path; a bare path lets the
          user pick the code from OM_TXN — see lib/menuRoutes.ts */}
      <Route path="/sales-order" element={<Lazy><SalesOrder /></Lazy>} />
      <Route path="/sales-order/:txnCode" element={<Lazy><SalesOrder /></Lazy>} />
      <Route path="/txn/INV" element={<Lazy><SalesInvoice /></Lazy>} />
      <Route path="/txn/INV/:txnCode" element={<Lazy><SalesInvoice /></Lazy>} />
      <Route path="/txn/SARTN" element={<Lazy><SalesReturn /></Lazy>} />
      <Route path="/txn/SARTN/:txnCode" element={<Lazy><SalesReturn /></Lazy>} />
      <Route path="/txn/MRV" element={<Lazy><MaterialReceipt /></Lazy>} />
      <Route path="/txn/MRV/:txnCode" element={<Lazy><MaterialReceipt /></Lazy>} />
      <Route path="/m/:key" element={<MasterRoute />} />
      <Route path="/m/:key/new" element={<MasterFormRoute mode="new" />} />
      <Route path="/m/:key/:id/edit" element={<MasterFormRoute mode="edit" />} />
      {/* Metadata-driven screens (docs/METADATA_UI_PLAN.md) */}
      <Route path="/ui/:scr" element={<MetaListRoute />} />
      <Route path="/ui/:scr/new" element={<MetaFormRoute mode="new" />} />
      <Route path="/ui/:scr/:id/edit" element={<MetaFormRoute mode="edit" />} />
      <Route element={<RequireSuperAdmin />}>
        <Route path="/users" element={<Lazy><UserManagement /></Lazy>} />
        <Route path="/menus" element={<Lazy><MenuManagement /></Lazy>} />
        <Route path="/admin/screens" element={<Lazy><ScreenDesigner /></Lazy>} />
        <Route path="/admin/screens/:scr" element={<Lazy><ScreenDesigner /></Lazy>} />
      </Route>
      {/* The shell sends URLs that aren't screens back to the Dashboard (TabPanes). */}
      <Route path="*" element={null} />
    </Routes>
  );
}
