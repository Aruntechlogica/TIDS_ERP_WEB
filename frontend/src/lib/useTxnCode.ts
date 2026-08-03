import { useEffect, useState } from 'react';
import { fetchTxnCodes } from './menus';

// Resolve the transaction code for a txn screen (Sales Order, Sales Invoice, …).
//
// The menu passes ADM_MENU.MENU_TXN_CODE in the route. When it is present the
// screen is locked to that document type. When it is null the user picks from
// OM_TXN for the menu's txn type — i.e. the legacy
//   SELECT TXN_CODE FROM OM_TXN WHERE TXN_TYPE = :type
// served by GET /api/menus/txn-codes/O/:type.
export function useTxnCode(txnType: string, routeCode?: string) {
  const fixed = (routeCode ?? '').toUpperCase();
  const [code, setCode] = useState(fixed);
  const [options, setOptions] = useState<{ value: string; label: string }[]>([]);

  // Follow the route: navigating between sub-menus swaps the fixed code.
  useEffect(() => { setCode(fixed); }, [fixed]);

  // Always load the type's codes/names from OM_TXN — the picker needs the list,
  // and even a menu-fixed code needs its real name for the screen title. (The map
  // that used to name codes on the client drifted from the database.)
  useEffect(() => {
    fetchTxnCodes('O', txnType)
      .then(rows => setOptions(rows.map(r => ({ value: r.code, label: r.name || r.code }))))
      .catch(() => setOptions([]));
  }, [txnType]);

  // The transaction's real name (OM_TXN.TXN_NAME) for the current code.
  const name = options.find(o => o.value === code)?.label ?? '';

  return { code, setCode, options, name, needsPick: !fixed };
}
