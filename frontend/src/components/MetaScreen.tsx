// Routes for metadata-driven screens: /ui/:scr, /ui/:scr/new, /ui/:scr/:id/edit (?menu=…).
// Loads the published definition (cached — usually no request at all), adapts it to a
// MasterConfig and renders the same MasterPage / MasterForm as the hand-registered masters.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Loader2 } from 'lucide-react';
import MasterPage, { MasterForm } from './MasterPage';
import { getScreen } from '../lib/ui/api';
import { toMasterConfig } from '../lib/ui/adapter';
import type { UiScreen } from '../lib/ui/types';

// ?txn= is the document type picked on a menu that offers a choice (Sales Invoice [ALL]); the server checks it.
function useScreen(scr: string, menu: string | null, txn: string | null) {
  const [state, setState] = useState<{ screen?: UiScreen; error?: string }>({});
  useEffect(() => {
    let live = true;
    setState({});
    getScreen(scr, txn ? { menu, txn } : menu)
      .then(screen => { if (live) setState({ screen }); })
      .catch(e => { if (live) setState({ error: (e as Error).message }); });
    return () => { live = false; };
  }, [scr, menu, txn]);
  // Rebuilt only when a different definition arrives, so the list/form keep their state.
  const config = useMemo(() => (state.screen ? toMasterConfig(state.screen, menu, { txn }) : undefined), [state.screen, menu, txn]);
  return { config, error: state.error };
}

function Status({ error }: { error?: string }) {
  if (!error) return <div className="h-full flex items-center justify-center text-slate-400"><Loader2 size={22} className="animate-spin" /></div>;
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
      <AlertTriangle size={26} className="text-amber-500" />
      <p className="text-lg font-semibold text-slate-700">Screen not available</p>
      <p className="text-sm text-slate-500 max-w-md">{error}</p>
      <Link to="/" className="text-sm font-medium text-[#2a54c0] hover:underline">← Back to Dashboard</Link>
    </div>
  );
}

export function MetaListRoute() {
  const { scr = '' } = useParams();
  const [params] = useSearchParams();
  const { config, error } = useScreen(scr, params.get('menu'), params.get('txn'));
  return config ? <MasterPage key={`${scr}-${config.routes?.list}`} config={config} /> : <Status error={error} />;
}

export function MetaFormRoute({ mode }: { mode: 'new' | 'edit' }) {
  const { scr = '', id } = useParams();
  const [params] = useSearchParams();
  const { config, error } = useScreen(scr, params.get('menu'), params.get('txn'));
  return config ? <MasterForm key={`${scr}-${mode}-${id ?? ''}`} config={config} mode={mode} /> : <Status error={error} />;
}
