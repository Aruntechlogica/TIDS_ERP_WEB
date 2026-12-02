// Sales Order transaction screen (OT_SO_*). Item grid styled to match the
// Sales Invoice item design — ItemPicker, toolbar (Add / CSV / Template / Import
// / Print / shortcuts), rich column set, Enter-navigation, localStorage draft,
// and a per-currency totals footer. Tax is still deferred server-side, so the
// Tax column is intentionally absent here.
import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from 'react';
import { useParams } from 'react-router-dom';
import { useTab } from '../lib/tabContext';
import {
  Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText,
  Download, Upload, Printer, Keyboard, Package, AlertTriangle,
} from 'lucide-react';
import {
  fetchSalesOrders, fetchSalesOrder, createSalesOrder, updateSalesOrder, saveSalesOrderItems, calcSoTax,
  type SoListRow, type SoItem,
} from '../lib/salesOrders';
// Location list (OM_LOCN) is shared with invoices — reuse the existing helper
// rather than duplicating it in salesOrders.ts.
import {
  fetchLocations, fetchLcAmount, fetchCreditLimit, fetchDivisionsForTxn,
  fetchEligibleCustomers, addCustomerCompanyDivision,
  fetchExchangeRate, updateCustCompDivnSalesman, fetchCustomerCompanyDivisions,
} from '../lib/invoices';
import { getActiveCompCode } from '../lib/companies';
import { listMaster, createMaster, type MasterRow } from '../lib/master';
import { useTxnCode } from '../lib/useTxnCode';
import SearchableSelect from './SearchableSelect';
import ItemPicker from './ItemPicker';
import ItemUomPicker from './ItemUomPicker';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v));
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

const CSV_COLS = ['Item', 'Description', 'UOM', 'Qty', 'Rate', 'FOC', 'Disc %', 'Tax %'] as const;
const csvCell = (v: unknown) => { const s = asStr(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const htmlEsc = (v: unknown) => asStr(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const parseCsvLine = (line: string): string[] => {
  const out: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
};

type Opt = { value: string; label: string };
// Show the code alongside the name so every dropdown option reads "Name (CODE)".
// Falls back to just the code when there's no name.
const toOpts = (rows: MasterRow[], v: string, l: string): Opt[] =>
  rows.map(r => {
    const code = asStr(r[v]);
    const name = asStr(r[l]);
    return { value: code, label: name ? `${code} - ${name}` : code };
  });

export default function SalesOrder() {
  const { txnCode: routeCode } = useParams();
  const { code } = useTxnCode('SO', routeCode);

  const [mode, setMode] = useState<'list' | 'new'>('list');
  const [editId, setEditId] = useState<number | null>(null);
  const [rows, setRows] = useState<SoListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3500); };

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await fetchSalesOrders()); }
    catch (e) { flash('err', (e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (mode === 'new') {
    return <SalesOrderForm txnCode={code} editId={editId} onBack={() => setMode('list')} onSaved={(m, o) => { flash('ok', m); if (!o?.stay) { setMode('list'); load(); } }} />;
  }

  return (
    <div className="flex flex-col h-full gap-4">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>{toast.msg}</div>
      )}
      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-700">Sales Orders <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-slate-100 text-slate-500">{rows.length}</span></h3>
            {code ? (
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#2a54c0]/10 text-[#2a54c0] border border-[#2a54c0]/20">{code}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
            <button onClick={() => { setEditId(null); setMode('new'); }} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm" style={{ background: GRADIENT }}>
              <Plus size={16} /> New Sales Order
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : rows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
              <FileText size={28} className="text-slate-300" />
              <p className="text-sm text-slate-400">No sales orders yet.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50/90 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Doc No.</th>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                  <th className="text-left font-medium px-4 py-2.5">Customer</th>
                  <th className="text-left font-medium px-4 py-2.5 hidden md:table-cell">Division</th>
                  <th className="text-right font-medium px-4 py-2.5">Total</th>
                  <th className="text-center font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(r => (
                  <tr key={r.sysId} onClick={() => { setEditId(r.sysId); setMode('new'); }} className="hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3 font-mono text-slate-700">{r.no || `#${r.sysId}`}</td>
                    <td className="px-4 py-3 text-slate-600">{asStr(r.date).slice(0, 10)}</td>
                    <td className="px-4 py-3 text-slate-700">{r.custCode}</td>
                    <td className="px-4 py-3 text-slate-500 hidden md:table-cell">{r.divnCode}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{money(num(r.docTotal))}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${r.aprStatus === 'A' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-amber-50 text-amber-600 border border-amber-100'}`}>
                        {r.aprStatus === 'A' ? 'Approved' : 'Draft'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

const SO_TABS = ['Sales Order Info', 'Customer Address', 'Customer Delivery Address', 'Record Info'] as const;
type SoTab = typeof SO_TABS[number];

// Company base currency — the LC column in the summary aside falls back to this
// when the header's currency matches (LC == FC → collapse to a single column).
const BASE_CURR = 'AED';

// Best-effort credit-limit lookup on the customer master. Mirrors the invoice
// screen's helper: the field name isn't standardised, so try the common ones.
const creditLimitOf = (row?: MasterRow): number | null => {
  if (!row) return null;
  for (const k of ['custCreditLimit', 'custCrLimit', 'custCreditAmt', 'custCredit', 'custCreditBal']) {
    if (row[k] != null && row[k] !== '') return num(row[k]);
  }
  return null;
};

function SalesOrderForm({ txnCode, editId, onBack, onSaved }: { txnCode: string; editId: number | null; onBack: () => void; onSaved: (msg: string, opts?: { stay?: boolean }) => void }) {
  const [h, setH] = useState({
    date: today(), custCode: '', locnCode: '', currCode: '', divnCode: '',
    smCode: '', termCode: '', lpoNo: '', lpoDt: today(), delDt: today(), lcNo: '', remark: '',
    exgeRate: 1,
    custName: '', custPhone: '',
    custAdd1: '', custAdd2: '', custAdd3: '',
    custCouCode: '', custCitCode: '', custAreCode: '',
    delAdd1: '', delAdd2: '', delAdd3: '',
  });
  const [items, setItems] = useState<SoItem[]>([]);
  const [saving, setSaving] = useState(false);
  // Once the order is saved the form flips into "saved" mode: the footer swaps
  // Save for Update + Print, and the header chip shows the allocated doc no.
  const [savedInfo, setSavedInfo] = useState<{ sysId: number; no: number } | null>(null);
  const [err, setErr] = useState('');
  const [showItems, setShowItems] = useState(false);
  const [tab, setTab] = useState<SoTab>('Sales Order Info');

  const [opts, setOpts] = useState<Record<string, Opt[]>>({});
  const [custRows, setCustRows] = useState<MasterRow[]>([]);
  const [cityRows, setCityRows] = useState<MasterRow[]>([]);
  const [areaRows, setAreaRows] = useState<MasterRow[]>([]);
  const [ok, setOk] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  // GET_LC_AMT rate for (txnCode, currCode). Fetched once per currency change so
  // the summary aside can convert FC totals to base currency. Skipped when the
  // header currency IS the base — mirrors the invoice screen.
  const [lcRate, setLcRate] = useState<number | null>(null);
  // Divisions available on this SO txn — OM_TXN_DIVISION for (compCode, txnCode),
  // falls back to every active FM_DIVISION for the company. Same shape as the
  // invoice screen so behaviour matches for every SO sub-menu.
  const [txnDivnOpts, setTxnDivnOpts] = useState<Opt[] | null>(null);
  // Customers eligible for the picked (comp, division) via OM_CUST_COMP_DIVN.
  // Null until a division is picked; empty = division has no attached customers.
  const [eligibleCustCodes, setEligibleCustCodes] = useState<string[] | null>(null);
  // Term / currency / salesman pools attached to the picked customer — same
  // pattern as the invoice screen so behaviour matches across every txn.
  const [custTermCodes, setCustTermCodes] = useState<string[] | null>(null);
  const [custCurrCodes, setCustCurrCodes] = useState<string[] | null>(null);
  const [custSmCodes, setCustSmCodes] = useState<string[] | null>(null);
  // Effective credit limit from OM_CUST_COMP / OM_CUST_COMP_DIVN.
  const [creditInfo, setCreditInfo] = useState<{ limit: number; source: 'division' | 'company' | 'none' } | null>(null);

  useEffect(() => {
    Promise.all([
      listMaster('customer'), listMaster('division'), listMaster('currency'),
      listMaster('salesman'), listMaster('term'), listMaster('country'),
      listMaster('city'), listMaster('area'), fetchLocations(),
    ]).then(([cust, divn, curr, sm, term, cou, cit, are, locn]) => {
      setCustRows(cust);
      setCityRows(cit);
      setAreaRows(are);
      setOpts({
        customer: toOpts(cust, 'custCode', 'custName'),
        division: divn.map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnCode)} - ${asStr(d.divnName)}` })),
        currency: curr.map(c => ({ value: asStr(c.currCode), label: `${asStr(c.currCode)} - ${asStr(c.currName)}` })),
        salesman: toOpts(sm, 'smCode', 'smName'),
        term: toOpts(term, 'termCode', 'termName'),
        country: toOpts(cou, 'couCode', 'couName'),
        location: locn.map(l => ({ value: l.locnCode, label: l.locnName ? `${l.locnCode} - ${l.locnName}` : l.locnCode })),
      });
    }).catch(e => setErr((e as Error).message));
  }, []);

  // Edit: load existing header + items. Reused by Cancel (discard unsaved edits).
  const loadOrder = useCallback(async (id: number) => {
    const { header, items } = await fetchSalesOrder(id);
    const hdr = header as Record<string, unknown>;
    setSavedInfo({ sysId: num(hdr.sysId), no: num(hdr.no) });
    setH({
      date: asStr(hdr.date).slice(0, 10) || today(),
      custCode: asStr(hdr.custCode), locnCode: asStr(hdr.locnCode),
      currCode: asStr(hdr.currCode), divnCode: asStr(hdr.divnCode),
      smCode: asStr(hdr.smCode), termCode: asStr(hdr.termCode),
      lpoNo: asStr(hdr.lpoNo),
      lpoDt: asStr(hdr.lpoDt).slice(0, 10) || today(),
      delDt: asStr(hdr.delDt).slice(0, 10) || today(),
      lcNo: asStr(hdr.lcNo), remark: asStr(hdr.remark),
      exgeRate: num(hdr.exgeRate) || 1,
      custName: asStr(hdr.custName), custPhone: asStr(hdr.custPhone),
      custAdd1: asStr(hdr.custAdd1), custAdd2: asStr(hdr.custAdd2), custAdd3: asStr(hdr.custAdd3),
      custCouCode: asStr(hdr.custCouCode), custCitCode: asStr(hdr.custCitCode), custAreCode: asStr(hdr.custAreCode),
      delAdd1: asStr(hdr.delAdd1), delAdd2: asStr(hdr.delAdd2), delAdd3: asStr(hdr.delAdd3),
    });
    setItems((items as Array<Record<string, unknown>>).map(i => ({
      itemCode: asStr(i.itemCode), uomCode: asStr(i.uomCode),
      qty: num(i.qty), qtyLs: num(i.qtyLs), rate: num(i.rate),
      foc: !!i.foc, desc: asStr(i.desc), discPerc: num(i.discPerc), discVal: num(i.discVal),
      taxPerc: 0, taxVal: 0,
    })));
  }, []);

  useEffect(() => {
    if (editId == null) return;
    loadOrder(editId).catch(e => setErr((e as Error).message));
  }, [editId, loadOrder]);

  // Load divisions available for this SO txn code + active company. Server
  // first tries OM_TXN_DIVISION for (txnCode, compCode); if there's no mapping
  // it falls back to every active FM_DIVISION for the company. When the SO
  // menu doesn't carry a MENU_TXN_CODE (so `txnCode` is blank) we still fire
  // with a placeholder — the important guarantee is that the list is scoped
  // to the ACTIVE COMPANY instead of the client-side master list which spans
  // every company. That's the "based on the condition" filter the invoice
  // screen relies on.
  useEffect(() => {
    let live = true;
    fetchDivisionsForTxn(txnCode || 'SO')
      .then(res => { if (live) setTxnDivnOpts(res.rows.map(r => ({ value: r.divnCode, label: `${r.divnCode} - ${r.divnName}` }))); })
      .catch(() => { if (live) setTxnDivnOpts([]); });
    return () => { live = false; };
  }, [txnCode]);

  // Eligible customers for the picked division. Reloaded on division change and
  // after an in-form attach so the list stays in sync without a page refresh.
  const reloadEligible = useCallback(async (divnCode: string): Promise<string[]> => {
    if (!divnCode) { setEligibleCustCodes(null); return []; }
    try {
      const comp = getActiveCompCode() ?? undefined;
      const rows = await fetchEligibleCustomers(divnCode, comp);
      const codes = rows.map(r => r.custCode);
      setEligibleCustCodes(codes);
      return codes;
    } catch { setEligibleCustCodes([]); return []; }
  }, []);
  useEffect(() => {
    if (!h.divnCode) { setEligibleCustCodes(null); return; }
    let live = true;
    reloadEligible(h.divnCode).then(codes => {
      if (!live) return;
      if (h.custCode && !codes.includes(h.custCode)) set({ custCode: '' });
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.divnCode, reloadEligible]);

  const divisionOpts: Opt[] = txnDivnOpts ?? (opts.division ?? []);

  // Customer's sub-account (mirrors CustCode by default) — used to key
  // FM_SUB_CURR lookups. Matches the invoice screen.
  const custSubAcnt = useCallback((custCode: string): string => {
    const cr = custRows.find(x => asStr(x.custCode) === custCode);
    return asStr(cr?.custSubAcntCode) || custCode;
  }, [custRows]);

  const reloadCustTerms = useCallback(async (custCode: string): Promise<string[]> => {
    if (!custCode) { setCustTermCodes(null); return []; }
    const rows = await listMaster('custpaymentterm', true);
    const codes = Array.from(new Set(
      rows.filter(r => asStr(r.cptCustCode) === custCode)
          .map(r => asStr(r.cptTermCode))
          .filter(Boolean),
    ));
    setCustTermCodes(codes);
    return codes;
  }, []);

  const reloadCustCurrs = useCallback(async (custCode: string): Promise<string[]> => {
    if (!custCode) { setCustCurrCodes(null); return []; }
    const sub = custSubAcnt(custCode);
    const rows = await listMaster('custsubcurr', true);
    const codes = Array.from(new Set(
      rows.filter(r => asStr(r.scurrSubAcntCode) === sub)
          .map(r => asStr(r.scurrCurrCode))
          .filter(Boolean),
    ));
    setCustCurrCodes(codes);
    return codes;
  }, [custSubAcnt]);

  const reloadCustSms = useCallback(async (custCode: string, divnCode: string): Promise<string[]> => {
    const comp = getActiveCompCode();
    if (!custCode || !comp) { setCustSmCodes(null); return []; }
    const rows = await fetchCustomerCompanyDivisions(custCode, comp);
    const scoped = divnCode ? rows.filter(r => r.divnCode === divnCode) : rows;
    const codes = Array.from(new Set(scoped.map(r => asStr(r.smCode)).filter(Boolean)));
    setCustSmCodes(codes);
    return codes;
  }, []);

  useEffect(() => {
    if (!h.custCode) { setCustTermCodes(null); return; }
    let live = true;
    reloadCustTerms(h.custCode)
      .then(codes => {
        if (!live) return;
        // Single-code pool always wins (avoids the split-tick clear-then-pick issue).
        if (codes.length === 1) set({ termCode: codes[0] });
        else if (h.termCode && codes.length > 0 && !codes.includes(h.termCode)) set({ termCode: '' });
      })
      .catch(() => { if (live) setCustTermCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode]);

  useEffect(() => {
    if (!h.custCode) { setCustCurrCodes(null); return; }
    let live = true;
    reloadCustCurrs(h.custCode)
      .then(codes => {
        if (!live) return;
        if (codes.length === 1) set({ currCode: codes[0] });
        else if (h.currCode && codes.length > 0 && !codes.includes(h.currCode)) set({ currCode: '' });
      })
      .catch(() => { if (live) setCustCurrCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode]);

  useEffect(() => {
    if (!h.custCode) { setCustSmCodes(null); return; }
    let live = true;
    reloadCustSms(h.custCode, h.divnCode)
      .then(codes => {
        if (!live) return;
        if (codes.length === 1) set({ smCode: codes[0] });
        else if (h.smCode && codes.length > 0 && !codes.includes(h.smCode)) set({ smCode: '' });
      })
      .catch(() => { if (live) setCustSmCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode, h.divnCode]);

  // ── Attach-a-customer to (active company, picked division) — parallels the
  //    invoice screen. Uses the same endpoint the Customer master's Company
  //    Credit Limits panel calls, so parent OM_CUST_COMP is seeded too. ──
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachDraft, setAttachDraft] = useState<{ custCode: string; smCode: string; creditLimit: string }>({ custCode: '', smCode: '', creditLimit: '' });
  const [attachSaving, setAttachSaving] = useState(false);
  const [attachErr, setAttachErr] = useState('');
  const openAttach = () => { setAttachDraft({ custCode: '', smCode: '', creditLimit: '' }); setAttachErr(''); setAttachOpen(true); };
  const submitAttach = async () => {
    const comp = getActiveCompCode();
    if (!comp) { setAttachErr('No active company. Pick one from the header.'); return; }
    if (!attachDraft.custCode) { setAttachErr('Choose a customer.'); return; }
    if (!attachDraft.smCode) { setAttachErr('Choose a salesman.'); return; }
    setAttachSaving(true); setAttachErr('');
    try {
      const justAttached = attachDraft.custCode;
      await addCustomerCompanyDivision(justAttached, comp, {
        divnCode: h.divnCode, smCode: attachDraft.smCode,
        creditLimit: attachDraft.creditLimit === '' ? null : num(attachDraft.creditLimit),
        payType: 'CR',
      });
      const codes = await reloadEligible(h.divnCode);
      if (!codes.includes(justAttached)) setEligibleCustCodes(prev => (prev ? [...prev, justAttached] : [justAttached]));
      onCustomer(justAttached);
      setAttachOpen(false);
    } catch (e) { setAttachErr((e as Error).message); }
    finally { setAttachSaving(false); }
  };

  // ── Attach flows (term / currency / salesman) — parallel the invoice
  //    screen's flows so behaviour matches across every txn. Term + currency
  //    use createMaster on OM_CUST_PAYMENT_TERM / FM_SUB_CURR; salesman
  //    calls updateCustCompDivnSalesman which UPDATEs CCDO_SM_CODE and seeds
  //    the org-wide OM_SALESMAN_COMP / _DIVN pair. ──
  const [termAttachOpen, setTermAttachOpen] = useState(false);
  const [termAttachDraft, setTermAttachDraft] = useState('');
  const [termAttachSaving, setTermAttachSaving] = useState(false);
  const [termAttachErr, setTermAttachErr] = useState('');
  const openTermAttach = () => { setTermAttachDraft(''); setTermAttachErr(''); setTermAttachOpen(true); };
  const submitTermAttach = async () => {
    if (!h.custCode) { setTermAttachErr('Pick a customer first.'); return; }
    if (!termAttachDraft) { setTermAttachErr('Choose a term.'); return; }
    const comp = getActiveCompCode();
    if (!comp) { setTermAttachErr('No active company. Pick one from the header.'); return; }
    setTermAttachSaving(true); setTermAttachErr('');
    try {
      await createMaster('custpaymentterm', {
        cptCustCode: h.custCode, cptCompCode: comp,
        cptDivnCode: h.divnCode || null,
        cptTermCode: termAttachDraft, cptFrzFlag: false,
      });
      const codes = await reloadCustTerms(h.custCode);
      if (!codes.includes(termAttachDraft)) setCustTermCodes(prev => (prev ? [...prev, termAttachDraft] : [termAttachDraft]));
      set({ termCode: termAttachDraft });
      setTermAttachOpen(false);
    } catch (e) { setTermAttachErr((e as Error).message); }
    finally { setTermAttachSaving(false); }
  };

  const [currAttachOpen, setCurrAttachOpen] = useState(false);
  const [currAttachDraft, setCurrAttachDraft] = useState('');
  const [currAttachSaving, setCurrAttachSaving] = useState(false);
  const [currAttachErr, setCurrAttachErr] = useState('');
  const openCurrAttach = () => { setCurrAttachDraft(''); setCurrAttachErr(''); setCurrAttachOpen(true); };
  const submitCurrAttach = async () => {
    if (!h.custCode) { setCurrAttachErr('Pick a customer first.'); return; }
    if (!currAttachDraft) { setCurrAttachErr('Choose a currency.'); return; }
    setCurrAttachSaving(true); setCurrAttachErr('');
    try {
      await createMaster('custsubcurr', {
        scurrSubAcntCode: custSubAcnt(h.custCode),
        scurrCurrCode: currAttachDraft, scurrFrzFlag: false,
      });
      const codes = await reloadCustCurrs(h.custCode);
      if (!codes.includes(currAttachDraft)) setCustCurrCodes(prev => (prev ? [...prev, currAttachDraft] : [currAttachDraft]));
      set({ currCode: currAttachDraft });
      if (currAttachDraft === BASE_CURR) set({ exgeRate: 1 });
      else fetchExchangeRate(currAttachDraft).then(r => set({ exgeRate: r.rate })).catch(() => { /* keep manual */ });
      setCurrAttachOpen(false);
    } catch (e) { setCurrAttachErr((e as Error).message); }
    finally { setCurrAttachSaving(false); }
  };

  const [smAttachOpen, setSmAttachOpen] = useState(false);
  const [smAttachDraft, setSmAttachDraft] = useState('');
  const [smAttachSaving, setSmAttachSaving] = useState(false);
  const [smAttachErr, setSmAttachErr] = useState('');
  const openSmAttach = () => { setSmAttachDraft(''); setSmAttachErr(''); setSmAttachOpen(true); };
  const submitSmAttach = async () => {
    if (!h.divnCode) { setSmAttachErr('Pick a division first.'); return; }
    if (!smAttachDraft) { setSmAttachErr('Choose a salesman.'); return; }
    const comp = getActiveCompCode();
    if (!comp) { setSmAttachErr('No active company. Pick one from the header.'); return; }
    setSmAttachSaving(true); setSmAttachErr('');
    try {
      await updateCustCompDivnSalesman(h.custCode, comp, h.divnCode, smAttachDraft);
      await reloadCustSms(h.custCode, h.divnCode);
      set({ smCode: smAttachDraft });
      setSmAttachOpen(false);
    } catch (e) { setSmAttachErr((e as Error).message); }
    finally { setSmAttachSaving(false); }
  };

  // Effective credit limit (division-first, else company).
  useEffect(() => {
    if (!h.custCode) { setCreditInfo(null); return; }
    let live = true;
    fetchCreditLimit(h.custCode, h.divnCode || undefined)
      .then(r => { if (live) setCreditInfo({ limit: r.creditLimit, source: r.source }); })
      .catch(() => { if (live) setCreditInfo(null); });
    return () => { live = false; };
  }, [h.custCode, h.divnCode]);

  // LC rate lookup, matching the invoice's behaviour.
  useEffect(() => {
    if (!txnCode || !h.currCode || h.currCode === BASE_CURR) { setLcRate(null); return; }
    let live = true;
    fetchLcAmount(txnCode, h.currCode, 1)
      .then(r => { if (live) setLcRate(r.lcAmount || null); })
      .catch(() => { if (live) setLcRate(null); });
    return () => { live = false; };
  }, [txnCode, h.currCode]);

  const set = (patch: Partial<typeof h>) => {
    setH(p => ({ ...p, ...patch }));
    // Clear the inline error on any field the user just edited.
    setFieldErr(fe => {
      const keys = Object.keys(patch);
      if (!keys.some(k => fe[k])) return fe;
      const next = { ...fe }; keys.forEach(k => delete next[k]); return next;
    });
  };

  // Cascading city (per country) and area (per country + city), mirroring the
  // customer master's dropdowns and the invoice screen.
  const cityOptsFor = (cou: string): Opt[] =>
    cou ? cityRows.filter(r => asStr(r.citCouCode) === cou)
      .map(r => {
        const code = asStr(r.citCode);
        const name = asStr(r.citName);
        return { value: code, label: name ? `${code} - ${name}` : code };
      }) : [];
  const areaOptsFor = (cou: string, cit: string): Opt[] =>
    (cou && cit) ? areaRows.filter(r => asStr(r.areCouCode) === cou && asStr(r.areCitCode) === cit)
      .map(r => {
        const code = asStr(r.areCode);
        const name = asStr(r.areName);
        return { value: code, label: name ? `${code} - ${name}` : code };
      }) : [];

  // Selecting a customer pulls its master snapshot onto the header (same shape
  // as the invoice's onCustomer handler).
  const onCustomer = (custCode: string) => {
    const r = custRows.find(x => asStr(x.custCode) === custCode);
    set({
      custCode,
      custName: asStr(r?.custName) || h.custName,
      custPhone: asStr(r?.custPhone),
      custAdd1: asStr(r?.custInvAdd1), custAdd2: asStr(r?.custInvAdd2), custAdd3: asStr(r?.custInvAdd3),
      custCouCode: asStr(r?.custCouCode), custCitCode: asStr(r?.custCitCode), custAreCode: asStr(r?.custAreCode),
      delAdd1: asStr(r?.custDelAdd1), delAdd2: asStr(r?.custDelAdd2), delAdd3: asStr(r?.custDelAdd3),
      smCode: asStr(r?.custSmCode) || h.smCode,
    });
    // Currency is left for the reload effect to auto-pick only when the
    // customer has exactly one attached currency (FM_SUB_CURR). Multi-
    // currency customers get an explicit choice instead of a silent default.
  };

  // Required header fields and the tab each lives on — parallels the invoice's
  // REQUIRED array so validation flags every offender at once instead of stopping
  // at the first missing field.
  const REQUIRED: [keyof typeof h, string, SoTab][] = [
    ['divnCode', 'Division', 'Sales Order Info'], ['custCode', 'Customer', 'Sales Order Info'],
    ['locnCode', 'Location', 'Sales Order Info'], ['currCode', 'Currency', 'Sales Order Info'],
    ['smCode', 'Salesman', 'Sales Order Info'], ['termCode', 'Terms', 'Sales Order Info'],
  ];

  // Switch to the field's tab, scroll it into view, focus its control. Two rAF
  // ticks: one lets React paint the tab, the second lets the field exist in DOM.
  const revealField = (k: string) => {
    const t = REQUIRED.find(([key]) => key === k)?.[2];
    if (t) setTab(t);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${k}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.querySelector<HTMLElement>('input, textarea, select, button')?.focus();
    }));
  };

  const checkHeader = (): boolean => {
    const fe: Record<string, string> = {};
    for (const [k, lbl] of REQUIRED) if (!asStr(h[k]).trim()) fe[k as string] = `${lbl} is required.`;
    setFieldErr(fe);
    const bad = Object.keys(fe);
    if (bad.length === 0) return true;
    setErr('');
    revealField(bad[0]);
    return false;
  };

  const errMsg = (k: string) => fieldErr[k]
    ? <span className="flex items-center gap-1 mt-1 text-[11px] text-red-600"><AlertTriangle size={11} />{fieldErr[k]}</span>
    : null;

  // Save the header (and any items already collected) via the create endpoint.
  // On success it flips the form into "saved" mode — same as the invoice's
  // saveHeader step. Returns the saved sysId so the caller can proceed to open
  // the Items modal in the two-step flow.
  const saveHeader = async (): Promise<number | null> => {
    setErr('');
    if (!checkHeader()) return null;
    if (items.some(it => !it.itemCode.trim() || !it.uomCode.trim() || num(it.qty) <= 0)) { setErr('Every line needs an item, UOM and quantity.'); return null; }
    setSaving(true);
    try {
      const r = await createSalesOrder({ txnCode, ...h, items });
      setSavedInfo({ sysId: r.sysId, no: r.no });
      setSaving(false);
      const msg = `Sales order saved (${r.no || `#${r.sysId}`}).`;
      setOk(msg);
      setTimeout(() => setOk(''), 4000);
      return r.sysId;
    } catch (e) { setErr((e as Error).message); setSaving(false); return null; }
  };

  const submit = async () => {
    if (savedInfo != null) { await updateHeader(); return; }
    // Keep the user on the form after save (matches the invoice screen), so
    // the post-save buttons and Items re-open are usable. The list will
    // refresh on Close.
    await saveHeader();
  };

  // Update an existing sales order header. Items are persisted separately via
  // the Items modal / /items endpoint — mirrors the invoice edit flow.
  const updateHeader = async () => {
    if (savedInfo == null) return;
    setErr('');
    if (!checkHeader()) return;
    setSaving(true);
    try {
      await updateSalesOrder(savedInfo.sysId, { txnCode, ...h });
      setSaving(false);
      const msg = `Sales order ${savedInfo.no || `#${savedInfo.sysId}`} updated.`;
      setOk(msg);
      setTimeout(() => setOk(''), 4000);
      onSaved(msg, { stay: true });
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10';
  const ro = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-500 outline-none cursor-not-allowed';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';

  const gross = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
  const disc = items.reduce((s, it) => s + num(it.qty) * num(it.rate) * num(it.discPerc) / 100, 0);
  const net = gross - disc;

  const tabBtn = (t: SoTab) => {
    // A dot on the tab flags a hidden required-field error so it stays
    // discoverable without clicking through every tab.
    const hasErr = REQUIRED.some(([k, , tb]) => tb === t && fieldErr[k as string]);
    const isActive = tab === t;
    return (
      <button key={t} onClick={() => setTab(t)}
        className={`relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
          isActive ? 'text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
        }`} style={isActive ? { background: 'linear-gradient(135deg,#6a96f7,#7c3aed)' } : undefined}>
        {t}
        {hasErr && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
      </button>
    );
  };

  return (
    <div className="flex flex-col h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-md">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      {ok && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md">
          <span className="flex-1">{ok}</span>
          <button onClick={() => setOk('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><ChevronLeft size={16} /></button>
            {editId != null || savedInfo ? (
              <>
                <h1 className="text-sm font-semibold text-slate-800">Edit</h1>
                {savedInfo && (
                  <span className="ml-1 inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-[0.14em] text-[#2a54c0] shadow-sm ring-1 ring-[#c7d7fd]"
                    style={{ background: 'linear-gradient(135deg,#eef4ff,#e0e9ff 55%,#eee6ff)' }}>
                    SO-{savedInfo.no}
                  </span>
                )}
              </>
            ) : (
              <h1 className="text-sm font-semibold text-slate-800">Add New Sales Order Details</h1>
            )}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
            <span className="text-[11px] text-slate-400 uppercase tracking-wide">Net Amount</span>
            <span className="text-base font-semibold text-slate-800 tabular-nums">{money(net)}</span>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex items-center gap-2 overflow-x-auto">
              {SO_TABS.map(tabBtn)}
            </div>

            <div className="flex-1 min-h-0 overflow-auto px-6 pt-6 pb-6 flex flex-col">
          {tab === 'Sales Order Info' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Field order mirrors the Sales Invoice header for consistency:
                  Code · Date · Division · Customer · Location · Term · Currency
                  · Exchange Rate · LPO Date · Delivery Date · Salesman · LPO No. */}
              <div><label className={label}>Code</label><input className={ro} value={txnCode || 'SO'} readOnly /></div>
              <div><label className={label}>Date</label><input type="date" className={field} value={h.date} onChange={e => set({ date: e.target.value })} /></div>
              <div data-field="divnCode"><label className={label}>Division *</label><SearchableSelect value={h.divnCode} onChange={v => {
                // Switching division invalidates every downstream pick — the eligible
                // customer set changes, and with it the customer's own term / currency /
                // salesman lists. Clear them so a stale selection can't be saved.
                if (v !== h.divnCode) set({ divnCode: v, custCode: '', termCode: '', currCode: '', smCode: '' });
                else set({ divnCode: v });
              }} options={divisionOpts} placeholder="Select…" disabled={savedInfo != null} />{errMsg('divnCode')}</div>
              <div data-field="custCode"><label className={label}>Customer *</label><SearchableSelect value={h.custCode} onChange={onCustomer}
                options={eligibleCustCodes == null ? (opts.customer ?? []) : (opts.customer ?? []).filter(o => eligibleCustCodes.includes(o.value))}
                placeholder={h.divnCode ? 'Select…' : 'Pick division first'} disabled={!h.divnCode || savedInfo != null}
                emptyText={h.divnCode ? 'No customers attached to this division yet' : 'No options'}
                emptyAction={h.divnCode ? { label: 'Attach a customer to this division', onClick: openAttach } : undefined} />{errMsg('custCode')}</div>
              <div data-field="locnCode"><label className={label}>Location *</label><SearchableSelect value={h.locnCode} onChange={v => set({ locnCode: v })} options={opts.location ?? []} placeholder="Select…" disabled={savedInfo != null} />{errMsg('locnCode')}</div>
              <div data-field="termCode"><label className={label}>Term *</label><SearchableSelect value={h.termCode} onChange={v => set({ termCode: v })} options={(() => {
                const all = opts.term ?? [];
                if (!h.custCode || custTermCodes == null) return all;
                return all.filter(o => custTermCodes.includes(o.value));
              })()} placeholder={h.custCode ? 'Select…' : 'Pick customer first'} disabled={!h.custCode || savedInfo != null}
              emptyText={h.custCode ? 'No terms attached to this customer yet' : 'No options'}
              emptyAction={h.custCode ? { label: 'Attach a term to this customer', onClick: openTermAttach } : undefined} />{errMsg('termCode')}</div>
              <div data-field="currCode"><label className={label}>Currency *</label><SearchableSelect value={h.currCode} onChange={v => {
                set({ currCode: v });
                // Auto-populate Exchange Rate from FM_EXCHANGE_RATE (sell rate).
                // Base currency short-circuits to 1 without a round trip.
                if (!v) return;
                if (v === BASE_CURR) { set({ exgeRate: 1 }); return; }
                fetchExchangeRate(v).then(r => set({ exgeRate: r.rate })).catch(() => { /* keep manual value */ });
              }} options={(() => {
                const all = opts.currency ?? [];
                // `null` = still loading → show all. Empty = customer has none
                // seeded → keep empty so "+ Attach a currency" is the clear
                // next step (same rule as the invoice screen).
                if (!h.custCode || custCurrCodes == null) return all;
                return all.filter(o => custCurrCodes.includes(o.value));
              })()} placeholder={h.custCode ? 'Select…' : 'Pick customer first'} disabled={!h.custCode || savedInfo != null}
              emptyText={h.custCode ? 'No currencies attached to this customer yet' : 'No options'}
              emptyAction={h.custCode ? { label: 'Attach a currency to this customer', onClick: openCurrAttach } : undefined} />{errMsg('currCode')}</div>
              <div><label className={label}>Exchange Rate</label><input type="number" className={field} value={asStr(h.exgeRate)} disabled readOnly /></div>
              <div><label className={label}>LPO Date</label><input type="date" className={field} value={h.lpoDt} onChange={e => set({ lpoDt: e.target.value })} /></div>
              <div><label className={label}>Delivery Date</label><input type="date" className={field} value={h.delDt} onChange={e => set({ delDt: e.target.value })} /></div>
              <div data-field="smCode"><label className={label}>Salesman *</label><SearchableSelect value={h.smCode} onChange={v => set({ smCode: v })} options={(() => {
                const all = opts.salesman ?? [];
                if (!h.custCode || custSmCodes == null || custSmCodes.length === 0) return all;
                return all.filter(o => custSmCodes.includes(o.value));
              })()} placeholder={h.custCode ? 'Select…' : 'Pick customer first'} disabled={!h.custCode || savedInfo != null}
              emptyAction={h.custCode && h.divnCode && (custSmCodes == null || custSmCodes.length === 0)
                ? { label: 'Attach a salesman to this customer', onClick: openSmAttach } : undefined} />{errMsg('smCode')}</div>
              <div><label className={label}>LPO No.</label><input className={field} value={h.lpoNo} maxLength={20} onChange={e => set({ lpoNo: e.target.value })} /></div>
            </div>
          )}

          {tab === 'Customer Address' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Customer Name spans two columns so long trade names aren't
                  truncated at "AL MADINA HYPERMARKET LLC BR-2 (AL JA…"; phone
                  stays in its own single column beside it. */}
              <div className="md:col-span-2"><label className={label}>Customer Name</label><input className={field} value={h.custName} maxLength={60} onChange={e => set({ custName: e.target.value })} /></div>
              <div><label className={label}>Phone</label><input className={field} value={h.custPhone} maxLength={15} onChange={e => set({ custPhone: e.target.value })} /></div>
              <div><label className={label}>Address 1</label><input className={field} value={h.custAdd1} maxLength={30} onChange={e => set({ custAdd1: e.target.value })} /></div>
              <div><label className={label}>Address 2</label><input className={field} value={h.custAdd2} maxLength={30} onChange={e => set({ custAdd2: e.target.value })} /></div>
              <div><label className={label}>Address 3</label><input className={field} value={h.custAdd3} maxLength={30} onChange={e => set({ custAdd3: e.target.value })} /></div>
              <div><label className={label}>Country</label><SearchableSelect value={h.custCouCode} onChange={v => set({ custCouCode: v, custCitCode: '', custAreCode: '' })} options={opts.country ?? []} placeholder="Select…" /></div>
              <div><label className={label}>City</label><SearchableSelect value={h.custCitCode} onChange={v => set({ custCitCode: v, custAreCode: '' })} options={cityOptsFor(h.custCouCode)} placeholder={h.custCouCode ? 'Select…' : 'Pick country first'} /></div>
              <div><label className={label}>Area</label><SearchableSelect value={h.custAreCode} onChange={v => set({ custAreCode: v })} options={areaOptsFor(h.custCouCode, h.custCitCode)} placeholder={h.custCitCode ? 'Select…' : 'Pick city first'} /></div>
            </div>
          )}

          {tab === 'Customer Delivery Address' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className={label}>Del. PO Box</label><input className={field} value={h.delAdd1} maxLength={30} onChange={e => set({ delAdd1: e.target.value })} /></div>
              <div><label className={label}>Del. Landmark</label><input className={field} value={h.delAdd2} maxLength={30} onChange={e => set({ delAdd2: e.target.value })} /></div>
              <div><label className={label}>Del. Street Name</label><input className={field} value={h.delAdd3} maxLength={30} onChange={e => set({ delAdd3: e.target.value })} /></div>
            </div>
          )}

          {tab === 'Record Info' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><label className={label}>Approval Status</label><input className={ro} value="Draft" readOnly /></div>
              <div><label className={label}>Created By</label><input className={ro} value="—" readOnly /></div>
              <div><label className={label}>Created On</label><input className={ro} value="—" readOnly /></div>
              <div className="md:col-span-3"><label className={label}>Remarks</label><textarea className={field} rows={3} value={h.remark} maxLength={200} onChange={e => set({ remark: e.target.value })} /></div>
            </div>
          )}

            </div>

          </div>

          {/* Side summary: per-currency totals + credit limit, matching the
              invoice screen. Tax is 0 for now (deferred server-side). */}
          {(() => {
            const custRow = custRows.find(x => asStr(x.custCode) === h.custCode);
            const creditLimit = creditLimitOf(custRow);
            // Prefer the server-computed LC rate (GET_LC_AMT); fall back to the
            // header's own exchange rate when the lookup hasn't returned yet.
            const rate = lcRate ?? (num(h.exgeRate) || 1);
            // Tax total = sum of each item's server-computed taxVal (mirrors
            // the invoice screen's summary panel). Was hard-coded to 0 while
            // the tax pipeline was deferred.
            const tax = items.reduce((s, it) => s + num(it.taxVal), 0);
            const docCurr = h.currCode || BASE_CURR;
            const sameCurr = docCurr === BASE_CURR;
            return (
              <aside className="hidden lg:flex w-72 shrink-0 flex-col gap-4 border-l border-slate-100 bg-slate-50/40 p-5 overflow-auto">
                <div className="rounded-xl overflow-hidden border border-slate-200">
                  <div className={`grid ${sameCurr ? 'grid-cols-2' : 'grid-cols-3'} bg-[#4f46e5] text-white text-xs font-semibold uppercase tracking-wide`}>
                    <div className="px-3 py-2">Currency</div>
                    <div className="px-3 py-2 text-right">{docCurr}</div>
                    {!sameCurr && <div className="px-3 py-2 text-right">{BASE_CURR}</div>}
                  </div>
                  {[
                    ['Gross Amount', gross],
                    ['Disc. Amount', disc],
                    ['Tax Amount', tax],
                    ['Net Amount', net + tax],
                  ].map(([lbl, fc]) => (
                    <div key={lbl as string} className={`grid ${sameCurr ? 'grid-cols-2' : 'grid-cols-3'} text-sm border-t border-slate-100 bg-white`}>
                      <div className="px-3 py-2 text-slate-600">{lbl}</div>
                      <div className="px-3 py-2 text-right tabular-nums text-slate-700">{money(fc as number)}</div>
                      {!sameCurr && <div className="px-3 py-2 text-right tabular-nums text-slate-500">{money((fc as number) * rate)}</div>}
                    </div>
                  ))}
                </div>

                {(() => {
                  const effective =
                    creditInfo && creditInfo.source !== 'none' ? creditInfo.limit :
                    creditLimit != null ? creditLimit : null;
                  const src = creditInfo?.source ?? (creditLimit != null ? 'company' : 'none');
                  const srcLabel =
                    src === 'division' ? 'Per division limit' :
                    src === 'company' ? 'Per company limit' : null;
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Credit Limit</p>
                        {srcLabel && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[#6a96f7]/10 text-[#2a54c0]">{srcLabel}</span>
                        )}
                      </div>
                      <p className="mt-1 text-lg font-semibold text-slate-800 tabular-nums">
                        {effective == null ? '—' : money(effective)}
                      </p>
                      {custRow && <p className="mt-0.5 text-xs text-slate-400 truncate">{asStr(custRow.custName)}</p>}
                      {effective == null && h.custCode && (
                        <p className="mt-1 text-[11px] text-amber-500">No credit limit set for this customer / company.</p>
                      )}
                    </div>
                  );
                })()}
              </aside>
            );
          })()}
        </div>

        {/* Footer — button set flips once the order is saved: before save →
            Save + Cancel + Close; after save → Update + Confirm + Print +
            Cancel + Close. Styles: green solid = primary write, blue outline =
            state change, slate outline = neutral action, amber = reset, rose =
            leave. */}
        <div className="flex justify-end items-center gap-2.5 px-6 py-2">
          {/* Items opener — sits on the left of the action bar, same row as Save. */}
          <button onClick={async () => {
            if (savedInfo != null) { setShowItems(true); return; }
            const id = await saveHeader();
            if (id != null) setShowItems(true);
          }}
            disabled={saving}
            className="mr-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-60"
            style={{ background: GRADIENT }}>
            <Package size={15} /> Items <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-white/20">{items.length}</span>
          </button>

          {savedInfo == null ? (
            <button onClick={submit} disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-2 disabled:opacity-60">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save
            </button>
          ) : (
            <>
              <button onClick={updateHeader} disabled={saving}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Update
              </button>
              <button onClick={() => window.print()}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 flex items-center gap-2">
                <Printer size={15} /> Print
              </button>
            </>
          )}
          <button onClick={() => {
            // Cancel discards unsaved edits. When editing an existing order,
            // reload it from the server so the form reflects the last saved
            // state; otherwise blank the form for a new entry.
            setFieldErr({});
            setErr('');
            if (savedInfo != null) {
              loadOrder(savedInfo.sysId).catch(e => setErr((e as Error).message));
              return;
            }
            setH({
              date: today(), custCode: '', locnCode: '', currCode: '', divnCode: '',
              smCode: '', termCode: '', lpoNo: '', lpoDt: today(), delDt: today(), lcNo: '', remark: '',
              exgeRate: 1,
              custName: '', custPhone: '',
              custAdd1: '', custAdd2: '', custAdd3: '',
              custCouCode: '', custCitCode: '', custAreCode: '',
              delAdd1: '', delAdd2: '', delAdd3: '',
            });
            setItems([]);
          }}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-amber-700 bg-amber-100 hover:bg-amber-200 border border-amber-200 flex items-center gap-2">
            Cancel
          </button>
          <button onClick={onBack}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-rose-700 bg-rose-100 hover:bg-rose-200 border border-rose-200 flex items-center gap-2">
            <X size={15} /> Close
          </button>
        </div>
      </div>

      {showItems && (
        <SoItemsModal
          title="Sales Order"
          txnCode={txnCode}
          sysId={savedInfo?.sysId ?? null}
          initial={items}
          locn={h.locnCode}
          onClose={() => setShowItems(false)}
          onApply={async next => {
            // With a saved header, persist the lines via the items endpoint;
            // without one (shouldn't normally happen — the Items button now
            // saves first), just keep them in local state. Mirrors the cash
            // invoice: modal shows its inline "N items saved" toast, and the
            // parent screen also surfaces a corner toast for parity.
            let echoed: SoItem[] | undefined;
            if (savedInfo?.sysId != null) {
              const r = await saveSalesOrderItems(savedInfo.sysId, next);
              echoed = r.items;
              // No parent toast — the modal shows its own inline message and
              // the corner toast on the page behind reads as "in the back".
            }
            setItems(echoed && echoed.length ? echoed : next);
            return echoed ? { items: echoed } : undefined;
          }}
        />
      )}

      {/* Attach-a-customer to (company, division) — mirrors the invoice
          screen. Uses addCustomerCompanyDivision so parent OM_CUST_COMP is
          seeded automatically when the customer isn't yet on this company. */}
      {attachOpen && (() => {
        const activeComp = getActiveCompCode() ?? '';
        const divRow = (txnDivnOpts ?? []).find(d => d.value === h.divnCode);
        const divLabel = divRow?.label ?? h.divnCode;
        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
            onClick={() => !attachSaving && setAttachOpen(false)}>
            <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
              onClick={e => e.stopPropagation()}>
              <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
                <div className="flex items-start gap-4">
                  <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0"><Package size={20} className="text-white" /></div>
                  <div className="min-w-0 flex-1 text-white">
                    <h3 className="text-base font-semibold">Attach customer to division</h3>
                    <p className="text-[12px] text-white/80 mt-0.5">Creates the company + division link so the customer becomes eligible on this order.</p>
                  </div>
                  <button type="button" onClick={() => !attachSaving && setAttachOpen(false)} className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0"><X size={16} /></button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Company</span>
                    <span className="font-semibold">{activeComp || '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Division</span>
                    <span className="font-semibold">{divLabel || '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Pay type</span>
                    <span className="font-semibold">CR (Credit)</span>
                  </span>
                </div>
              </div>
              <div className="px-6 py-5 space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Customer <span className="text-red-500">*</span></label>
                  <SearchableSelect value={attachDraft.custCode}
                    onChange={v => setAttachDraft(p => ({ ...p, custCode: v }))}
                    options={(opts.customer ?? []).filter(o => !(eligibleCustCodes ?? []).includes(o.value))}
                    placeholder="Search & pick a customer…" emptyText="All customers already attached" />
                  <p className="mt-1 text-[11px] text-slate-400">Only customers not already attached to this division are shown.</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Salesman <span className="text-red-500">*</span></label>
                    <SearchableSelect value={attachDraft.smCode}
                      onChange={v => setAttachDraft(p => ({ ...p, smCode: v }))}
                      options={opts.salesman ?? []} placeholder="Pick salesman…" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Credit Limit</label>
                    <input type="number" className={field} placeholder="0.00"
                      value={attachDraft.creditLimit}
                      onChange={e => setAttachDraft(p => ({ ...p, creditLimit: e.target.value }))} />
                    <p className="mt-1 text-[11px] text-slate-400">Leave blank for 0.</p>
                  </div>
                </div>
                {attachErr && (
                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" /><span className="flex-1">{attachErr}</span>
                  </div>
                )}
              </div>
              <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
                <button type="button" onClick={() => !attachSaving && setAttachOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
                <button type="button" onClick={submitAttach} disabled={attachSaving} className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105" style={{ background: GRADIENT }}>
                  {attachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Attach-a-term modal — mirrors the invoice screen. */}
      {termAttachOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => !termAttachSaving && setTermAttachOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
            onClick={e => e.stopPropagation()}>
            <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
              <div className="flex items-start gap-4">
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0"><Package size={20} className="text-white" /></div>
                <div className="min-w-0 flex-1 text-white"><h3 className="text-base font-semibold">Attach term to this customer</h3></div>
                <button type="button" onClick={() => !termAttachSaving && setTermAttachOpen(false)} className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0"><X size={16} /></button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Customer</span>
                  <span className="font-semibold">{h.custCode || '—'}</span>
                </span>
                {h.divnCode && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Division</span>
                    <span className="font-semibold">{h.divnCode}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Term <span className="text-red-500">*</span></label>
                <SearchableSelect value={termAttachDraft} onChange={setTermAttachDraft}
                  options={(opts.term ?? []).filter(o => !(custTermCodes ?? []).includes(o.value))}
                  placeholder="Search & pick a term…" emptyText="All terms already attached" />
                <p className="mt-1 text-[11px] text-slate-400">Only terms not already attached to this customer are shown.</p>
              </div>
              {termAttachErr && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" /><span className="flex-1">{termAttachErr}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
              <button type="button" onClick={() => !termAttachSaving && setTermAttachOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={submitTermAttach} disabled={termAttachSaving} className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105" style={{ background: GRADIENT }}>
                {termAttachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attach-a-currency modal — mirrors the invoice screen. */}
      {currAttachOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => !currAttachSaving && setCurrAttachOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
            onClick={e => e.stopPropagation()}>
            <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
              <div className="flex items-start gap-4">
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0"><Package size={20} className="text-white" /></div>
                <div className="min-w-0 flex-1 text-white"><h3 className="text-base font-semibold">Attach currency to this customer</h3></div>
                <button type="button" onClick={() => !currAttachSaving && setCurrAttachOpen(false)} className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0"><X size={16} /></button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Customer</span>
                  <span className="font-semibold">{h.custCode || '—'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Sub-Acnt</span>
                  <span className="font-semibold">{h.custCode ? custSubAcnt(h.custCode) : '—'}</span>
                </span>
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Currency <span className="text-red-500">*</span></label>
                <SearchableSelect value={currAttachDraft} onChange={setCurrAttachDraft}
                  options={(opts.currency ?? []).filter(o => !(custCurrCodes ?? []).includes(o.value))}
                  placeholder="Search & pick a currency…" emptyText="All currencies already attached" />
                <p className="mt-1 text-[11px] text-slate-400">Only currencies not already attached to this customer are shown.</p>
              </div>
              {currAttachErr && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" /><span className="flex-1">{currAttachErr}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
              <button type="button" onClick={() => !currAttachSaving && setCurrAttachOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={submitCurrAttach} disabled={currAttachSaving} className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105" style={{ background: GRADIENT }}>
                {currAttachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attach-a-salesman modal — mirrors the invoice screen. */}
      {smAttachOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => !smAttachSaving && setSmAttachOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
            onClick={e => e.stopPropagation()}>
            <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
              <div className="flex items-start gap-4">
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0"><Package size={20} className="text-white" /></div>
                <div className="min-w-0 flex-1 text-white"><h3 className="text-base font-semibold">Attach salesman to this customer</h3></div>
                <button type="button" onClick={() => !smAttachSaving && setSmAttachOpen(false)} className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0"><X size={16} /></button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Customer</span>
                  <span className="font-semibold">{h.custCode || '—'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Division</span>
                  <span className="font-semibold">{h.divnCode || '—'}</span>
                </span>
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Salesman <span className="text-red-500">*</span></label>
                <SearchableSelect value={smAttachDraft} onChange={setSmAttachDraft}
                  options={(opts.salesman ?? []).filter(o => !(custSmCodes ?? []).includes(o.value))}
                  placeholder="Search & pick a salesman…" emptyText="All salesmen already attached" />
                <p className="mt-1 text-[11px] text-slate-400">Reassigns the salesman on this customer's (company, division) row.</p>
              </div>
              {smAttachErr && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" /><span className="flex-1">{smAttachErr}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
              <button type="button" onClick={() => !smAttachSaving && setSmAttachOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={submitSmAttach} disabled={smAttachSaving} className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105" style={{ background: GRADIENT }}>
                {smAttachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Items in a modal — same shell as the invoice items modal. There is no
// per-item server save for SO yet; "Save Items" applies the grid back to the
// parent form, which persists everything on Save Order.
function SoItemsModal({ title, txnCode, sysId, initial, locn, onClose, onApply }:
  { title: string; txnCode: string; sysId: number | null; initial: SoItem[]; locn: string; onClose: () => void;
    onApply: (lines: SoItem[]) => Promise<{ items?: SoItem[] } | void> | void }) {
  // While another tab is in front this modal is hidden with it — and its shortcuts are off.
  const { active: tabActive } = useTab();
  // sysId is required for the per-line tax fetch below.
  const emptyLine = (): SoItem => ({ itemCode: '', uomCode: '', qty: 1, qtyLs: 0, rate: 0, foc: false, desc: '', discPerc: 0, discVal: 0, taxPerc: 0, taxVal: 0 });
  // Draft persistence — while the modal is open, mirror the grid to
  // localStorage keyed by txn code so an accidental close doesn't lose typed
  // lines. Same approach as the invoice items modal.
  // No localStorage draft — the server is the sole source of truth. Stale
  // drafts reappeared after direct DB deletes. Any legacy draft key from an
  // earlier build is cleared on mount below.
  const draftKey = `so:draft-items:${txnCode || 'SO'}:${sysId ?? 'new'}`;
  const [items, setItems] = useState<SoItem[]>(() => initial.length ? initial : [emptyLine()]);
  useEffect(() => {
    try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
  }, [draftKey]);
  const [confirmClose, setConfirmClose] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const savedSnap = useRef<string>(JSON.stringify(initial));
  const meaningful = (list: SoItem[]) => list.filter(it =>
    (it.itemCode ?? '').trim() !== '' || (it.desc ?? '').trim() !== '' ||
    (it.uomCode ?? '').trim() !== '' || num(it.rate) !== 0 ||
    num(it.discPerc) !== 0 || !!it.foc);
  const canon = (list: SoItem[]) => meaningful(list).map(it => ({
    itemCode: (it.itemCode ?? '').trim(), desc: (it.desc ?? '').trim(),
    uomCode: (it.uomCode ?? '').trim(), qty: num(it.qty), qtyLs: num(it.qtyLs), rate: num(it.rate),
    discPerc: num(it.discPerc), discVal: num(it.discVal), foc: !!it.foc, taxPerc: num(it.taxPerc),
  }));

  // (Removed) The old localStorage draft mirror caused stale item lines to
  // reappear after direct DB deletes. The server is the sole source of truth.
  const isDirty = () => JSON.stringify(canon(items)) !== JSON.stringify(canon(JSON.parse(savedSnap.current) as SoItem[]));
  const requestClose = () => { if (isDirty()) setConfirmClose(true); else onClose(); };
  const [showKeys, setShowKeys] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLTableElement>(null);
  const focusNewRow = useRef(false);

  const addLine = () => setItems(p => [...p, emptyLine()]);
  const setLine = (i: number, patch: Partial<SoItem>) => setItems(p => p.map((it, ix) => ix === i ? { ...it, ...patch } : it));
  const delLine = (i: number) => setItems(p => p.filter((_, ix) => ix !== i));

  // Ask the server (TIDS_TAX_CALCULATE via /api/salesorders/{id}/tax-calc) for
  // this line's tax value whenever its item / qty / rate / discount changes,
  // and store the returned value on the line. Structured the same way as the
  // invoice screen: refreshTax does the work, scheduleTax debounces so we
  // don't fire on every keystroke while the user types the rate.
  const refreshTax = async (i: number, it: SoItem) => {
    if (sysId == null) { console.warn('[SO tax] skipped: no sysId — save the header first'); return; }
    if (!it.itemCode?.trim() || num(it.qty) <= 0) { setLine(i, { taxVal: 0 }); return; }
    // Convert a direct Disc Val entry into the equivalent percent so the
    // server's taxable net matches the grid's lineNet() when the user typed
    // Disc Val (Disc % stays 0 in that case).
    const g = num(it.qty) * num(it.rate);
    const effPerc = num(it.discVal) > 0 && g > 0
      ? (num(it.discVal) / g) * 100
      : num(it.discPerc);
    try {
      const r = await calcSoTax(sysId, {
        itemCode: it.itemCode, uomCode: it.uomCode,
        qty: num(it.qty), qtyLs: num(it.qtyLs),
        rate: num(it.rate), discPerc: effPerc,
      });
      // Log the round trip so a zero server response is distinguishable from a
      // network / auth failure. Remove once the tax pipeline is verified.
      console.info('[SO tax]', { sysId, itemCode: it.itemCode, qty: num(it.qty), rate: num(it.rate), discPerc: effPerc, server: r });
      // Stale-response guard: only apply if the line still matches what we sent.
      setItems(p => p.map((row, ix) => (ix === i
        && row.itemCode === it.itemCode && num(row.qty) === num(it.qty)
        && num(row.rate) === num(it.rate) && num(row.discPerc) === num(it.discPerc)
        && num(row.discVal) === num(it.discVal))
        ? { ...row, taxVal: r.taxVal } : row));
    } catch (e) {
      console.error('[SO tax] fetch failed', e);
    }
  };
  const taxTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const scheduleTax = (i: number, it: SoItem) => {
    clearTimeout(taxTimers.current[i]);
    taxTimers.current[i] = setTimeout(() => refreshTax(i, it), 350);
  };
  // Apply a line edit AND re-fetch its tax with the updated values. scheduleTax
  // fires OUTSIDE the setItems updater — updaters must stay pure so React can
  // safely re-invoke them (dev/StrictMode) without double-firing side effects.
  const setLineTaxed = (i: number, patch: Partial<SoItem>) => {
    setItems(p => {
      const next = p.map((it, ix) => ix === i ? { ...it, ...patch } : it);
      // Schedule against the freshly-computed row; setState still uses `next`.
      scheduleTax(i, next[i]);
      return next;
    });
  };

  const lineGross = (it: SoItem) => num(it.qty) * num(it.rate);
  // Disc Val entered directly by the user wins verbatim; Disc % stays 0.
  const lineDisc = (it: SoItem) => num(it.discVal) > 0
    ? num(it.discVal)
    : lineGross(it) * num(it.discPerc) / 100;
  // Tax value comes from the server (TIDS_TAX_CALCULATE via /tax-calc) — same
  // pattern the invoice item grid uses. No client-side Tax % input on the row:
  // tax is a computed field the ERP owns, not something the user types.
  const lineTax = (it: SoItem) => num(it.taxVal);
  const lineNet = (it: SoItem) => lineGross(it) - lineDisc(it);
  const lineValue = (it: SoItem) => lineNet(it) + lineTax(it);

  // Inline VAT breakdown — mirrors the invoice grid's accordion. SO doesn't
  // persist OT_SO_TAX component rows yet, so the breakdown is synthesized from
  // the line's own values (taxable = net; effective % derived from taxVal/net).
  // Clicking the Tax Val toggles the row.
  const [taxOpen, setTaxOpen] = useState<number | null>(null);
  const toggleTax = (i: number) => setTaxOpen(v => (v === i ? null : i));

  useEffect(() => {
    if (!focusNewRow.current) return;
    focusNewRow.current = false;
    gridRef.current?.querySelector<HTMLElement>('tbody tr:last-child input')?.focus();
  }, [items.length]);

  // On first open with an existing sysId, seed tax values for any line that
  // already has an item code. Runs once — subsequent edits use `setLineTaxed`.
  const taxSeededFor = useRef<number | null>(null);
  useEffect(() => {
    if (sysId == null || taxSeededFor.current === sysId) return;
    taxSeededFor.current = sysId;
    items.forEach((it, i) => { if (it.itemCode?.trim()) scheduleTax(i, it); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sysId]);

  const rowIndexOf = (el: HTMLElement) => {
    const tr = el.closest('tr');
    const rows = Array.from(gridRef.current?.querySelectorAll('tbody tr') ?? []);
    return tr ? rows.indexOf(tr) : -1;
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || e.defaultPrevented) return;
    const el = e.target as HTMLElement;
    if (!(el instanceof HTMLInputElement)) return;
    e.preventDefault();
    const inputs = Array.from(gridRef.current?.querySelectorAll<HTMLInputElement>('tbody input') ?? []);
    const idx = inputs.indexOf(el);
    if (idx === -1) return;
    if (idx < inputs.length - 1) {
      const next = inputs[idx + 1];
      next.focus();
      if (next.type === 'text' || next.type === 'number') next.select();
    } else {
      focusNewRow.current = true;
      addLine();
    }
  };

  const exportCsv = () => {
    if (!items.length) return;
    const rows = [CSV_COLS.join(',')];
    items.forEach(it => rows.push([
      it.itemCode, it.desc ?? '', it.uomCode, it.qty, it.rate,
      it.foc ? 'Y' : 'N', it.discPerc ?? 0, it.taxPerc ?? 0,
    ].map(csvCell).join(',')));
    const blob = new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'sales_order_items.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadTemplate = () => {
    const example = ['ITEM001', 'Example description', 'PCS', 1, 0, 'N', 0, 0];
    const blob = new Blob(['﻿' + [CSV_COLS.join(','), example.map(csvCell).join(',')].join('\r\n')],
      { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'sales_order_items_template.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return setErr('The file is empty.');
      const start = /item/i.test(lines[0]) ? 1 : 0;
      const parsed: SoItem[] = [];
      for (let i = start; i < lines.length; i++) {
        const c = parseCsvLine(lines[i]);
        if (!(c[0] ?? '').trim()) continue;
        parsed.push({
          itemCode: c[0].trim(), desc: c[1] ?? '', uomCode: (c[2] ?? '').trim(),
          qty: num(c[3]) || 1, rate: num(c[4]), foc: /^\s*y/i.test(c[5] ?? ''),
          discPerc: num(c[6]), taxPerc: num(c[7]),
        });
      }
      if (!parsed.length) return setErr('No item rows found in the file.');
      setItems(parsed);
      setErr('');
    };
    reader.readAsText(file);
  };

  const printGrid = () => {
    if (!items.length) return;
    const w = window.open('', '_blank', 'width=900,height=650');
    if (!w) return setErr('Pop-up blocked — allow pop-ups to print.');
    const body = items.map((it, i) => `<tr>
      <td>${i + 1}</td><td>${htmlEsc(it.itemCode)}</td><td>${htmlEsc(it.desc)}</td>
      <td>${htmlEsc(it.uomCode)}</td><td class="r">${htmlEsc(it.qty)}</td>
      <td class="r">${money(num(it.rate))}</td><td class="c">${it.foc ? 'Y' : ''}</td>
      <td class="r">${htmlEsc(it.discPerc)}</td><td class="r">${money(lineDisc(it))}</td>
      <td class="r">${htmlEsc(it.taxPerc)}</td><td class="r">${money(lineTax(it))}</td>
      <td class="r">${money(lineValue(it))}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><title>Sales Order — Items</title>
      <style>body{font:13px system-ui,Arial;margin:24px;color:#0f172a}
      h2{margin:0 0 12px}table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
      th{background:#f1f5f9;font-size:11px;text-transform:uppercase}
      .r{text-align:right}.c{text-align:center}tfoot td{font-weight:600}</style></head><body>
      <h2>Sales Order — Items</h2>
      <table><thead><tr><th>#</th><th>Item</th><th>Description</th><th>UOM</th>
      <th>Qty</th><th>Rate</th><th>FOC</th><th>Disc %</th><th>Disc Val</th>
      <th>Tax %</th><th>Tax Val</th><th>Value</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="11" class="r">Disc</td><td class="r">${money(totals.disc)}</td></tr>
      <tr><td colspan="11" class="r">Tax</td><td class="r">${money(totals.tax)}</td></tr>
      <tr><td colspan="11" class="r">Total</td><td class="r">${money(totals.net + totals.tax)}</td></tr></tfoot>
      </table></body></html>`);
    w.document.close(); w.focus(); w.print();
  };

  // Alt shortcuts + delete/duplicate; parallels the invoice grid's window listener.
  useEffect(() => {
    if (!tabActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      switch (e.code) {
        case 'KeyN': e.preventDefault(); focusNewRow.current = true; addLine(); break;
        case 'KeyP': e.preventDefault(); printGrid(); break;
        case 'KeyE': e.preventDefault(); exportCsv(); break;
        case 'KeyD': {
          e.preventDefault();
          const i = rowIndexOf(document.activeElement as HTMLElement);
          if (i >= 0) setItems(p => [...p.slice(0, i + 1), { ...p[i] }, ...p.slice(i + 1)]);
          break;
        }
        case 'Delete': {
          e.preventDefault();
          const i = rowIndexOf(document.activeElement as HTMLElement);
          if (i >= 0) delLine(i);
          break;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items, tabActive]);   // eslint-disable-line react-hooks/exhaustive-deps

  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7]';

  const totals = useMemo(() => {
    const gross = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
    const disc = items.reduce((s, it) => s + num(it.qty) * num(it.rate) * num(it.discPerc) / 100, 0);
    const tax = items.reduce((s, it) => s + lineTax(it), 0);
    return { gross, disc, tax, net: gross - disc };
  }, [items]);

  const applyItems = async () => {
    const rows = meaningful(items);
    if (rows.some(it => !it.itemCode.trim() || !it.uomCode.trim() || num(it.qty) <= 0)) {
      setErr('Every line needs an item, UOM and quantity.');
      return;
    }
    setErr('');
    setSaving(true);
    try {
      const r = await onApply(rows);
      // Rehydrate from the server echo when available — fresh sysIds land on
      // the grid so a follow-up edit doesn't drop-and-reinsert. Falls back to
      // what we sent when the parent handler returns nothing.
      const serverItems = (r && 'items' in r ? r.items : undefined) ?? undefined;
      const next = serverItems && serverItems.length
        ? serverItems.map(i => ({
            ...i,
            qty: num(i.qty), qtyLs: num(i.qtyLs), rate: num(i.rate),
            discPerc: num(i.discPerc), discVal: num(i.discVal),
            taxPerc: num(i.taxPerc), taxVal: num(i.taxVal),
          }))
        : rows;
      setItems(next.length ? next : [emptyLine()]);
      savedSnap.current = JSON.stringify(next);
      const n = next.length;
      setSavedMsg(`${n} item${n === 1 ? '' : 's'} saved — Total ${money(totals.net + totals.tax)}`);
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4">
      {savedMsg && (
        <div className="fixed bottom-6 right-6 z-[140] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md">
          <Check size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{savedMsg}</span>
          <button onClick={() => setSavedMsg('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="w-full max-w-[80rem] h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-800">{title} — Items</h2>
          <button onClick={requestClose} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>

        {/* Toolbar — round action buttons matching the invoice modal */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
          <button onClick={addLine} title="Add item line (Alt+N)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm"><Plus size={16} /></button>
          <button onClick={exportCsv} disabled={!items.length} title="Export to Excel (Alt+E)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40"><Download size={15} /></button>
          <button onClick={downloadTemplate} title="Download import template" className="h-8 px-2.5 flex items-center gap-1 rounded-full border border-slate-200 bg-white text-slate-500 text-xs hover:border-slate-300 hover:shadow-sm"><FileText size={13} /> Template</button>
          <button onClick={() => fileRef.current?.click()} title="Import from CSV" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#7c3aed] hover:border-[#a855f7] hover:shadow-sm"><Upload size={15} /></button>
          <button onClick={printGrid} disabled={!items.length} title="Print (Alt+P)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:shadow-sm disabled:opacity-40"><Printer size={15} /></button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ''; }} />
          <div className="relative">
            <button onClick={() => setShowKeys(v => !v)} title="Keyboard shortcuts"
              className={`h-8 w-8 flex items-center justify-center rounded-full border bg-white hover:shadow-sm ${showKeys ? 'border-[#6a96f7] text-[#2a54c0]' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
              <Keyboard size={15} />
            </button>
            {showKeys && (
              <>
                <div className="fixed inset-0 z-[120]" onClick={() => setShowKeys(false)} />
                <div className="absolute left-0 top-10 z-[130] w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-3 text-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5"><Keyboard size={14} /> Shortcuts</span>
                    <button onClick={() => setShowKeys(false)} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>
                  </div>
                  <ul className="space-y-1.5 text-slate-600">
                    {[
                      ['Enter', 'Move to the next field'],
                      ['Enter (last cell)', 'Add a new item line'],
                      ['Alt + N', 'Add a new item line'],
                      ['Alt + D', 'Duplicate the current line'],
                      ['Alt + Delete', 'Delete the current line'],
                      ['Alt + P', 'Print items'],
                      ['Alt + E', 'Export to Excel (CSV)'],
                    ].map(([k, d]) => (
                      <li key={k} className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">{d}</span>
                        <kbd className="shrink-0 px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 text-[11px] font-mono text-slate-700">{k}</kbd>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
          <span className="ml-1 text-xs text-slate-400">{items.length} line{items.length === 1 ? '' : 's'}</span>
          {savedMsg && <span className="text-xs text-emerald-600 flex items-center gap-1"><Check size={12} /> {savedMsg}</span>}
          {err && <span className="ml-2 text-xs text-red-600">{err}</span>}
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <table ref={gridRef} onKeyDown={onGridKey} className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-2 py-2 text-left w-10">#</th>
                <th className="px-2 py-2 text-left w-32">Item *</th>
                <th className="px-2 py-2 text-left min-w-[16rem]">Description</th>
                <th className="px-2 py-2 text-left w-24">UOM *</th>
                <th className="px-2 py-2 text-right w-24">Qty *</th>
                <th className="px-2 py-2 text-right w-20">Loose</th>
                <th className="px-2 py-2 text-right w-28">Rate</th>
                <th className="px-2 py-2 text-center w-12">FOC</th>
                <th className="px-2 py-2 text-right w-24">Disc %</th>
                <th className="px-2 py-2 text-right w-28">Disc Val</th>
                <th className="px-2 py-2 text-right w-28">Value</th>
                <th className="px-2 py-2 text-right w-24">Tax Val</th>
                <th className="px-2 py-2 text-right w-28">Total</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr><td colSpan={14} className="px-2 py-10 text-center text-sm text-slate-400">No lines — click the + to add one.</td></tr>
              ) : items.map((it, i) => (
                <Fragment key={i}>
                <tr className={taxOpen === i ? 'bg-[#2a54c0]/5' : ''}>
                  <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    <ItemPicker className={cell} value={it.itemCode} locn={locn}
                      onChange={code => setLineTaxed(i, { itemCode: code })}
                      onPick={h => {
                        // Switching to a DIFFERENT item overwrites the auto-
                        // fillable fields so the line reflects the new item.
                        // Re-picking the same item preserves manual edits.
                        const isSwitch = it.itemCode !== h.itemCode;
                        if (isSwitch) setLineTaxed(i, {
                          itemCode: h.itemCode, desc: h.itemName,
                          uomCode: h.uomCode ?? '',
                          rate: 0, discPerc: 0, taxPerc: 0, taxVal: 0,
                        });
                        else setLineTaxed(i, {
                          itemCode: h.itemCode,
                          desc: it.desc?.trim() ? it.desc : h.itemName,
                          uomCode: h.uomCode?.trim() ? h.uomCode : it.uomCode,
                        });
                      }}
                      placeholder="Item code" />
                  </td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={100} onChange={e => setLine(i, { desc: e.target.value })} /></td>
                  <td className="px-2 py-1.5"><ItemUomPicker itemCode={it.itemCode} value={it.uomCode} className={cell} onChange={u => setLine(i, { uomCode: u })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLineTaxed(i, { qty: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qtyLs)} onChange={e => setLine(i, { qtyLs: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLineTaxed(i, { rate: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.discPerc)} onChange={e => setLineTaxed(i, { discPerc: num(e.target.value), discVal: 0 })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(lineDisc(it))} onChange={e => setLineTaxed(i, { discVal: num(e.target.value), discPerc: 0 })} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{money(lineNet(it))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {lineTax(it) > 0
                      ? <button type="button" onClick={() => toggleTax(i)} title="Toggle VAT breakdown"
                          className={`inline-flex items-center gap-1 font-medium tabular-nums ${taxOpen === i ? 'text-[#e11d74]' : 'text-[#2a54c0] hover:text-[#e11d74]'}`}>
                          <ChevronLeft size={12} className={`transition-transform ${taxOpen === i ? '-rotate-90' : 'rotate-0'}`} />
                          {money(lineTax(it))}
                        </button>
                      : <span className="text-slate-500">{money(lineTax(it))}</span>}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-medium text-slate-800">{money(lineValue(it))}</td>
                  <td className="px-2 py-1.5 text-center"><button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button></td>
                </tr>
                {taxOpen === i && (
                  <tr>
                    <td colSpan={14} className="p-0 border-b border-slate-100">
                      <InlineSoTax taxable={lineNet(it)} taxVal={lineTax(it)} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-6 text-sm">
            <span className="text-slate-500">Disc <b className="tabular-nums text-slate-800">{money(totals.disc)}</b></span>
            <span className="text-slate-500">Tax <b className="tabular-nums text-slate-800">{money(totals.tax)}</b></span>
            <span className="text-slate-500">Net <b className="tabular-nums text-slate-800">{money(totals.net)}</b></span>
            <span className="text-slate-500">Total <b className="tabular-nums text-slate-900">{money(totals.net + totals.tax)}</b></span>
          </div>
          <div className="flex items-center gap-3">
            {err && <span className="text-sm text-red-600">{err}</span>}
            <button onClick={requestClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Close</button>
            <button onClick={applyItems} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Items
            </button>
          </div>
        </div>
      </div>

      {confirmClose && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setConfirmClose(false)}>
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 text-sm font-semibold text-slate-800">Unsaved changes</div>
            <p className="px-5 py-4 text-sm text-slate-600">You have edits that haven’t been applied. Discard them?</p>
            <div className="flex justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setConfirmClose(false)} className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Keep editing</button>
              <button onClick={() => { setConfirmClose(false); onClose(); }} className="px-3.5 py-2 rounded-lg text-sm font-medium text-red-700 bg-red-50 border border-red-100 hover:bg-red-100">Discard</button>
              <button onClick={() => { setConfirmClose(false); applyItems(); }} className="px-4 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2" style={{ background: GRADIENT }}>
                <Check size={14} /> Save Items
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline VAT breakdown strip — an accordion under a Sales Order item row.
// Mirrors the Sales Invoice InlineTax visually. SO does not persist per-
// component tax rows yet, so we render one derived row (effective % from
// taxVal / taxable) rather than fetching from the server.
function InlineSoTax({ taxable, taxVal }: { taxable: number; taxVal: number }) {
  const perc = taxable > 0 ? (taxVal / taxable) * 100 : 0;
  const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="px-4 py-3">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-2.5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2.5 text-[12px]">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2a54c0]/10 text-[#2a54c0] font-bold text-[11px] tracking-wide shrink-0">
                VAT
              </span>
              <span className="text-slate-600 tabular-nums whitespace-nowrap">
                {perc.toFixed(2)}% <span className="text-slate-300">×</span> {money(taxable)}
              </span>
              <span className="flex-1 border-b border-dotted border-slate-200 mx-2" />
              <span className="tabular-nums text-slate-800 font-medium">{money(taxVal)}</span>
            </div>
            <div className="flex items-center gap-2.5 text-[11px] text-slate-400 pt-1 border-t border-slate-100 mt-1">
              <span className="flex-1">Per-component breakdown becomes available after the order is confirmed.</span>
              <span className="tabular-nums font-semibold text-slate-700">Total {money(taxVal)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
