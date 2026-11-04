// Per-company credit-limit CHILD GRID for the Customer form. Mounted generically via
// MasterConfig.renderExtra. OM_CUST_COMP is registered as the "customercomp"
// master, so this reuses the generic endpoints.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, AlertTriangle, ChevronRight, Layers, Building2, Wallet, Coins, Tag } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  listMaster, createMaster, updateMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import {
  fetchCustomerCompanyDivisions, addCustomerCompanyDivision, deleteCustomerCompanyDivision,
  type CustCompDivnRow,
} from '../../lib/invoices';
import { getActiveCompCode } from '../../lib/companies';
import type { MasterExtraProps } from '../../lib/masters/registry';
import SearchableSelect from '../SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const KEY_FIELDS = ['ccoCustCode', 'ccoCompCode'];

// Right-side navigation. Company shows inline (the credit-limit grid below);
// the rest open in a full-height overlay so each sub-screen gets real space
// instead of squeezing into the narrow side panel.
type Nav = 'Company' | 'Divisions' | 'Payment Details' | 'Currency' | 'Pricelist';
// Each nav gets its own accent so the rail reads at a glance — the icon tile
// keeps the colour even when the pill isn't the active one.
const NAV_META: Record<Nav, { icon: LucideIcon; accent: string; tint: string }> = {
  'Company':         { icon: Building2, accent: '#2a54c0', tint: '#eef3ff' },
  'Divisions':       { icon: Layers,    accent: '#4f46e5', tint: '#eef2ff' },
  'Payment Details': { icon: Wallet,    accent: '#0ea5a4', tint: '#e6fbfa' },
  'Currency':        { icon: Coins,     accent: '#d97706', tint: '#fff5e5' },
  'Pricelist':       { icon: Tag,       accent: '#7c3aed', tint: '#f1ebff' },
};
// Divisions is a nested view (per-company) — hidden from the outer rail; it
// only appears as a sub-tab inside the drawer once a company is picked.
const NAVS = (Object.keys(NAV_META) as Nav[]).filter(n => n !== 'Divisions');

/**
 * Rail items the metadata engine now serves as a CHILD grid of the Customer screen (by its source id).
 * When the published screen has that grid, MasterForm shows it on the same rail and this panel hides
 * its own copy — so each list moves over by publishing metadata, with no change here.
 */
const MOVED: Partial<Record<Nav, string>> = { 'Payment Details': 'paymentTerms', 'Currency': 'currencies', 'Pricelist': 'priceLists' };

const asStr = (v: unknown) => (v == null ? '' : String(v));
const asNum = (v: unknown) => (v == null || v === '' ? 0 : Number(v));

export default function CustomerCompanies({ row, config, isNew }: MasterExtraProps) {
  const custCode = asStr(row[config.keyFields[0]]);
  const navs = NAVS.filter(n => !(MOVED[n] && config.grids?.some(g => g.source === MOVED[n])));

  const [rows, setRows] = useState<MasterRow[]>([]);
  const [companies, setCompanies] = useState<MasterRow[]>([]);
  // Division + salesman lookups for the nested per-company divisions grid.
  const [divisions, setDivisions] = useState<MasterRow[]>([]);
  const [salesmen, setSalesmen] = useState<MasterRow[]>([]);
  const [payTypes, setPayTypes] = useState<MasterRow[]>([]);
  const [salesmanCompDivns, setSalesmanCompDivns] = useState<MasterRow[]>([]);
  const [attachSm, setAttachSm] = useState<string>('');
  const [attachingSm, setAttachingSm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState<MasterRow | null>(null);
  const [saving, setSaving] = useState(false);
  // Which company row's divisions drawer is currently open. Only one at a time
  // so the drawer can dedicate the full width of a comfortable side-panel.
  const [drawerComp, setDrawerComp] = useState<string | null>(null);
  const [divRows, setDivRows] = useState<Record<string, CustCompDivnRow[]>>({});
  const [divLoading, setDivLoading] = useState<Record<string, boolean>>({});
  type DivDraft = {
    divnCode: string; smCode: string; payType: string; plCode: string;
    creditLimit: string; creditLimitInv: string; creditLimitMth: string;
    discPercentInv: string; discValInv: string;
    greyListed: boolean; blackListed: boolean;
  };
  const emptyDivDraft = (): DivDraft => ({
    divnCode: '', smCode: '', payType: 'CR', plCode: '',
    creditLimit: '', creditLimitInv: '', creditLimitMth: '',
    discPercentInv: '', discValInv: '',
    greyListed: false, blackListed: false,
  });
  const [divDraft, setDivDraft] = useState<Record<string, DivDraft>>({});
  const [divSaving, setDivSaving] = useState<Record<string, boolean>>({});

  // Which existing row's limit is being edited, and its working value.
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  // Overlay sub-screen. null = none open (Company grid is the default view).
  const [overlay, setOverlay] = useState<Nav | null>(null);

  // ── Currency panel (FM_SUB_CURR). Attached to the customer's sub-account
  //    (mirrors CustCode). Loaded lazily when the Currency overlay opens. ──
  const [currRows, setCurrRows] = useState<MasterRow[]>([]);
  const [currList, setCurrList] = useState<MasterRow[]>([]);
  const [currLoading, setCurrLoading] = useState(false);
  const [currDraft, setCurrDraft] = useState<string>('');
  const [currSaving, setCurrSaving] = useState(false);
  const subAcntCode = asStr(row['custSubAcntCode']) || custCode;   // sub-account mirrors the code

  const loadCurrencies = useCallback(async () => {
    if (isNew || !custCode || !subAcntCode) { setCurrRows([]); return; }
    setCurrLoading(true); setErr('');
    try {
      const [all, currs] = await Promise.all([listMaster('custsubcurr', true), listMaster('currency')]);
      setCurrRows(all.filter(r => asStr(r.scurrSubAcntCode) === subAcntCode));
      setCurrList(currs);
    } catch (e) { setErr((e as Error).message); }
    finally { setCurrLoading(false); }
  }, [isNew, custCode, subAcntCode]);

  useEffect(() => { if (overlay === 'Currency') loadCurrencies(); }, [overlay, loadCurrencies]);

  const currName = (code: string) =>
    asStr(currList.find(c => asStr(c.currCode) === code)?.currName) || code;

  const currencyOptions = currList
    .filter(c => !currRows.some(r => asStr(r.scurrCurrCode) === asStr(c.currCode)))
    .map(c => ({ value: asStr(c.currCode), label: `${asStr(c.currCode)} - ${asStr(c.currName)}`, hint: asStr(c.currCode) }));

  const addCurrency = async () => {
    if (!currDraft) return setErr('Choose a currency.');
    setCurrSaving(true); setErr('');
    try {
      await createMaster('custsubcurr', {
        scurrSubAcntCode: subAcntCode,
        scurrCurrCode: currDraft,
        scurrFrzFlag: false,
      });
      setCurrDraft('');
      await loadCurrencies();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setCurrSaving(false); }
  };

  const removeCurrency = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('custsubcurr', asStr(r.scurrSysId)); await loadCurrencies(); }
    catch (e) { setErr((e as Error).message); }
  };

  // ── Payment Details (OM_CUST_PAYMENT_TERM). One row per (customer, company,
  //    division) pointing at a term / pay-type. ──
  const [payRows, setPayRows] = useState<MasterRow[]>([]);
  const [payTerms, setPayTerms] = useState<MasterRow[]>([]);
  const [payLoading, setPayLoading] = useState(false);
  const [payDraft, setPayDraft] = useState<{ compCode: string; divnCode: string; termCode: string } | null>(null);
  const [paySaving, setPaySaving] = useState(false);

  const loadPayTerms = useCallback(async () => {
    if (isNew || !custCode) { setPayRows([]); return; }
    setPayLoading(true); setErr('');
    try {
      const [all, comps, divs, terms] = await Promise.all([
        listMaster('custpaymentterm', true), listMaster('company'),
        listMaster('division'), listMaster('term'),
      ]);
      setPayRows(all.filter(r => asStr(r.cptCustCode) === custCode));
      setCompanies(comps);
      setDivisions(divs);
      setPayTerms(terms);
    } catch (e) { setErr((e as Error).message); }
    finally { setPayLoading(false); }
  }, [isNew, custCode]);

  useEffect(() => { if (overlay === 'Payment Details') loadPayTerms(); }, [overlay, loadPayTerms]);

  const termName = (code: string) =>
    asStr(payTerms.find(t => asStr(t.termCode) === code)?.termShortName) || code;
  const divnNameOf = (code: string) =>
    asStr(divisions.find(d => asStr(d.divnCode) === code)?.divnName) || code;

  const savePayTerm = async () => {
    if (!payDraft) return;
    if (!payDraft.compCode) return setErr('Choose a company.');
    if (!payDraft.termCode) return setErr('Choose a term.');
    setPaySaving(true); setErr('');
    try {
      await createMaster('custpaymentterm', {
        cptCustCode: custCode,
        cptCompCode: payDraft.compCode,
        cptDivnCode: payDraft.divnCode || null,
        cptTermCode: payDraft.termCode,
        cptFrzFlag: false,
      });
      setPayDraft(null);
      await loadPayTerms();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setPaySaving(false); }
  };

  const removePayTerm = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('custpaymentterm', asStr(r.cptSysId)); await loadPayTerms(); }
    catch (e) { setErr((e as Error).message); }
  };

  const companyOptionsForPay = companies.map(c => ({ value: asStr(c.compCode), label: `${asStr(c.compCode)} - ${asStr(c.compName)}`, hint: asStr(c.compCode) }));
  const divisionOptionsForPay = (compCode: string) => {
    // Divisions come from FM_DIVISION (composite key: compCode + divnCode).
    // Show only the ones for the chosen company; blank company = show none.
    void compCode;
    return divisions
      .filter(d => !compCode || asStr(d.compCode) === compCode)
      .map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnCode)} - ${asStr(d.divnName)}`, hint: asStr(d.divnCode) }));
  };
  const termOptionsForPay = payTerms.map(t => ({ value: asStr(t.termCode), label: `${asStr(t.termCode)} - ${asStr(t.termShortName)}`, hint: asStr(t.termCode) }));

  // ── Pricelist (OM_CUST_COMP_PRICE_LIST). One row per (customer, company, pl_code). ──
  const [plRows, setPlRows] = useState<MasterRow[]>([]);
  const [plCatalog, setPlCatalog] = useState<MasterRow[]>([]);   // OM_PRICE_LIST rows (for the dropdown)
  const [plLoading, setPlLoading] = useState(false);
  const [plDraft, setPlDraft] = useState<{ compCode: string; plCode: string } | null>(null);
  const [plSaving, setPlSaving] = useState(false);

  const loadPriceLists = useCallback(async () => {
    if (isNew || !custCode) { setPlRows([]); return; }
    setPlLoading(true); setErr('');
    try {
      const [all, comps, cat] = await Promise.all([
        listMaster('custcomppricelist', true),
        listMaster('company'),
        listMaster('pricelist', true),
      ]);
      setPlRows(all.filter(r => asStr(r.ccprCustCode) === custCode));
      setCompanies(comps);
      setPlCatalog(cat);
    } catch (e) { setErr((e as Error).message); }
    finally { setPlLoading(false); }
  }, [isNew, custCode]);

  useEffect(() => { if (overlay === 'Pricelist') loadPriceLists(); }, [overlay, loadPriceLists]);

  // Price-list options for the chosen company. OM_PRICE_LIST.PL_COMP_CODE must
  // match the customer × company row being created; blank company → empty list.
  const priceListOptionsFor = (compCode: string) => plCatalog
    .filter(p => !!compCode && asStr(p.plCompCode) === compCode)
    .map(p => ({
      value: asStr(p.plCode),
      label: `${asStr(p.plCode)} - ${asStr(p.plName) || asStr(p.plShortName) || ''}`.trim(),
      hint: asStr(p.plCode),
    }));

  const savePriceList = async () => {
    if (!plDraft) return;
    if (!plDraft.compCode) return setErr('Choose a company.');
    if (!plDraft.plCode.trim()) return setErr('Choose a price list.');
    setPlSaving(true); setErr('');
    try {
      await createMaster('custcomppricelist', {
        ccprCustCode: custCode,
        ccprCompCode: plDraft.compCode,
        ccprPlCode: plDraft.plCode,
        ccprFrzFlag: false,
      });
      setPlDraft(null);
      await loadPriceLists();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setPlSaving(false); }
  };

  const removePriceList = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('custcomppricelist', asStr(r.ccprSysId)); await loadPriceLists(); }
    catch (e) { setErr((e as Error).message); }
  };

  const load = useCallback(async () => {
    if (isNew || !custCode) { setRows([]); return; }
    setLoading(true); setErr('');
    try {
      const [all, comps, divs, sms, pts, pls, smcd] = await Promise.all([
        listMaster('customercomp', true), listMaster('company'),
        listMaster('division'), listMaster('salesman'),
        listMaster('custpaytype'), listMaster('pricelist', true),
        listMaster('salesmancompdivn'),
      ]);
      setRows(all.filter(r => asStr(r.ccoCustCode) === custCode));
      setCompanies(comps);
      setDivisions(divs);
      setSalesmen(sms);
      setPayTypes(pts);
      setPlCatalog(pls);
      setSalesmanCompDivns(smcd);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [isNew, custCode]);

  useEffect(() => { load(); }, [load]);

  const compName = (code: string | null | undefined) => {
    const c = code ?? '';
    return asStr(companies.find(x => asStr(x.compCode) === c)?.compName) || c;
  };

  // Companies not yet given a limit for this customer.
  const options = companies
    .filter(c => !rows.some(r => asStr(r.ccoCompCode) === asStr(c.compCode)))
    .map(c => ({ value: asStr(c.compCode), label: asStr(c.compName), hint: asStr(c.compCode) }));

  const save = async () => {
    if (!draft) return;
    if (!asStr(draft.ccoCompCode)) return setErr('Choose a company.');
    setSaving(true); setErr('');
    try {
      await createMaster('customercomp', {
        ccoCustCode: custCode,
        ccoCompCode: draft.ccoCompCode,
        ccoCreditLimit: asNum(draft.ccoCreditLimit),
        ccoFrzFlag: false,
      });
      setDraft(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setSaving(false); }
  };

  /** Commit an inline edit of one row's credit limit. */
  const saveLimit = async (r: MasterRow) => {
    const id = rowId(r, KEY_FIELDS);
    if (asNum(editValue) === asNum(r.ccoCreditLimit)) { setEditing(null); return; }
    setErr('');
    try {
      await updateMaster('customercomp', id, { ...r, ccoCreditLimit: asNum(editValue) });
      setEditing(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    }
  };

  const remove = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('customercomp', rowId(r, KEY_FIELDS)); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const fmt = (n: unknown) => Number(asNum(n)).toLocaleString(undefined, { minimumFractionDigits: 2 });

  // ── Nested per-company divisions grid (OM_CUST_COMP_DIVN) ────────────────
  const divisionOptsFor = (compCode: string) => {
    const used = new Set((divRows[`${custCode}|${compCode}`] ?? []).map(d => d.divnCode));
    return divisions
      .filter(d => asStr(d.compCode) === compCode && !used.has(asStr(d.divnCode)))
      .map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnCode)} - ${asStr(d.divnName)}`, hint: asStr(d.divnCode) }));
  };
  const salesmanOpts = salesmen.map(s => ({
    value: asStr(s.smCode), label: `${asStr(s.smCode)} - ${asStr(s.smName)}`, hint: asStr(s.smCode),
  }));
  const divnName = (code: string) => asStr(divisions.find(d => asStr(d.divnCode) === code)?.divnName) || code;
  const smName = (code: string) => asStr(salesmen.find(s => asStr(s.smCode) === code)?.smName) || code;

  const loadDivisionsFor = async (compCode: string) => {
    const key = `${custCode}|${compCode}`;
    setDivLoading(m => ({ ...m, [key]: true }));
    try {
      const list = await fetchCustomerCompanyDivisions(custCode, compCode);
      setDivRows(m => ({ ...m, [key]: list }));
    } catch (e) { setErr((e as Error).message); }
    finally { setDivLoading(m => ({ ...m, [key]: false })); }
  };

  const openDrawer = (compCode: string) => {
    const key = `${custCode}|${compCode}`;
    setDrawerComp(compCode);
    if (!divRows[key]) loadDivisionsFor(compCode);
  };
  const closeDrawer = () => { setDrawerComp(null); setErr(''); };

  const addDivision = async (compCode: string) => {
    const key = `${custCode}|${compCode}`;
    const d = divDraft[key];
    if (!d?.divnCode) return setErr('Choose a division.');
    if (!d?.smCode) return setErr('Choose a salesman.');
    const net = d.creditLimit === '' ? 0 : asNum(d.creditLimit);
    const inv = d.creditLimitInv === '' ? 0 : asNum(d.creditLimitInv);
    if (inv > net) return setErr('Invoice Credit Limit cannot exceed the Net Credit Limit.');
    setDivSaving(m => ({ ...m, [key]: true })); setErr('');
    try {
      const numOrNull = (v: string) => (v === '' ? null : asNum(v));
      await addCustomerCompanyDivision(custCode, compCode, {
        divnCode: d.divnCode, smCode: d.smCode,
        payType: d.payType || 'CR',
        plCode: d.plCode || null,
        creditLimit: numOrNull(d.creditLimit),
        creditLimitInv: numOrNull(d.creditLimitInv),
        creditLimitMth: d.creditLimitMth === '' ? null : Math.trunc(asNum(d.creditLimitMth)),
        discPercentInv: numOrNull(d.discPercentInv),
        discValInv: numOrNull(d.discValInv),
        greyListed: !!d.greyListed,
        blackListed: !!d.blackListed,
      });
      setDivDraft(m => { const { [key]: _drop, ...rest } = m; void _drop; return rest; });
      await loadDivisionsFor(compCode);
    } catch (e) { setErr((e as Error).message); }
    finally { setDivSaving(m => ({ ...m, [key]: false })); }
  };

  // Quick attach: assign a salesman to (drawerComp, currently-drafting division)
  // via OM_SALESMAN_COMP_DIVN, then refresh so the Salesman dropdown picks
  // them up without leaving the Add Division form.
  const attachSalesmanToDivision = async (compCode: string, divnCode: string) => {
    if (!attachSm) return setErr('Choose a salesman to attach.');
    setAttachingSm(true); setErr('');
    try {
      // Parent OM_SALESMAN_COMP row (comp assignment) must exist first — insert
      // if missing so a fresh salesman can be attached in one gesture. Ignore
      // duplicate error since the row may already be there.
      try {
        await createMaster('salesmancomp', { smcCode: attachSm, smcCompCode: compCode, smcFrzFlag: false });
      } catch { /* already attached is fine */ }
      await createMaster('salesmancompdivn', {
        smcdCode: attachSm, smcdCompCode: compCode, smcdDivnCode: divnCode, smcdFrzFlag: false,
      });
      const refreshed = await listMaster('salesmancompdivn');
      setSalesmanCompDivns(refreshed);
      // Auto-select the just-attached salesman in the division draft.
      const key = `${custCode}|${compCode}`;
      setDivDraft(m => {
        const d = m[key]; if (!d) return m;
        return { ...m, [key]: { ...d, smCode: attachSm } };
      });
      setAttachSm('');
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setAttachingSm(false); }
  };

  const removeDivision = async (compCode: string, divn: string) => {
    setErr('');
    try {
      await deleteCustomerCompanyDivision(custCode, compCode, divn);
      await loadDivisionsFor(compCode);
    } catch (e) { setErr((e as Error).message); }
  };

  // The child is keyed by the customer, so the customer row must exist first.
  const blocked = isNew || !custCode;

  const cell = 'w-full px-2 py-1 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';
  // The grid is table-fixed and the numeric/action columns are pinned narrow, so the
  // company name — and its dropdown on the new row — gets all the remaining width.

  // The Company sub-screen content — extracted so it can live inside the overlay
  // alongside the other tabs, without duplicating the grid JSX.
  const companyPanel = (
    <>
      <div className="flex items-center justify-between mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">Company Credit Limits</h3>
          <p className="text-xs text-slate-400 truncate">{rows.length} compan{rows.length === 1 ? 'y' : 'ies'}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (blocked) { setErr('Save the customer first — credit limits are stored against it.'); return; }
            setErr(''); setDraft({ ccoCompCode: getActiveCompCode() ?? '', ccoCreditLimit: 0 });
          }}
          disabled={!!draft || blocked || rows.some(r => asStr(r.ccoCompCode) === (getActiveCompCode() ?? ''))}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
          style={{ background: GRADIENT }}
        >
          <Plus size={13} /> Add
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
        {blocked ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 py-10">
            <AlertTriangle size={22} className="text-amber-400" />
            <p className="text-xs text-slate-400 max-w-[230px]">
              Save the customer first — credit limits are stored against it.
            </p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10">
              <tr className="border-b border-slate-200">
                <th className={`${th} text-left`}>Company</th>
                <th className={`${th} text-right w-[104px]`}>Credit Limit</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !draft && (
                <tr>
                  <td colSpan={3} className="px-3 py-10 text-center text-xs text-slate-400">
                    No credit limits yet.
                  </td>
                </tr>
              )}

              {rows.flatMap(r => {
                const id = rowId(r, KEY_FIELDS);
                const frozen = r.ccoFrzFlag === true;
                const compCode = asStr(r.ccoCompCode);
                const key = `${custCode}|${compCode}`;
                const isActive = drawerComp === compCode;
                const divCount = (divRows[key] ?? []).length;
                const nested = divRows[key] ?? [];
                const nestedDraft = divDraft[key];
                return [
                  <tr key={id}
                    // Toggle: click again to collapse the expanded divisions row.
                    onClick={() => !frozen && (isActive ? closeDrawer() : openDrawer(compCode))}
                    className={`group border-b border-slate-100 last:border-0 cursor-pointer transition-colors ${
                      isActive ? 'bg-[#6a96f7]/10' : frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`truncate ${isActive ? 'font-semibold text-[#2a54c0]' : ''}`}>{compName(compCode)}</span>
                        {divCount > 0 && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">
                            {divCount}
                          </span>
                        )}
                        <ChevronRight size={12} className={`ml-auto shrink-0 text-slate-300 group-hover:text-slate-500 ${isActive ? 'text-[#2a54c0]' : ''}`} />
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {editing === id ? (
                        <input
                          autoFocus
                          type="number"
                          className={`${cell} text-right`}
                          value={editValue}
                          onClick={e => e.stopPropagation()}
                          onChange={e => setEditValue(e.target.value)}
                          onBlur={() => saveLimit(r)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') saveLimit(r);
                            if (e.key === 'Escape') setEditing(null);
                          }}
                        />
                      ) : (
                        // Click the figure to edit it in place — the usual child-grid gesture.
                        <button
                          type="button"
                          disabled={frozen}
                          onClick={e => { e.stopPropagation(); setEditing(id); setEditValue(asStr(r.ccoCreditLimit)); }}
                          className="w-full text-right text-xs font-medium text-slate-600 tabular-nums px-1 py-1 rounded hover:bg-white hover:ring-1 hover:ring-slate-200 disabled:hover:bg-transparent disabled:hover:ring-0"
                        >
                          {fmt(r.ccoCreditLimit)}
                        </button>
                      )}
                    </td>
                    <td className="pr-2">
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); remove(r); }}
                        title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>,
                  // Expanded divisions region — appears in-place under the
                  // clicked company row. Cards for existing divisions plus a
                  // "+ Add division" toggle at the bottom of the section.
                  isActive && (
                    <tr key={`${id}-divs`} className="bg-slate-50/50">
                      <td colSpan={3} className="p-0">
                        <div className="px-4 py-3 border-t border-slate-200/60 space-y-3" onClick={e => e.stopPropagation()}>
                          {divLoading[key] ? (
                            <div className="flex justify-center py-4 text-slate-400"><Loader2 size={16} className="animate-spin" /></div>
                          ) : nested.length === 0 && !nestedDraft ? (
                            <p className="text-[11px] text-slate-400 italic px-1">No divisions attached yet.</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {nested.map(d => (
                                <li key={d.divnCode}
                                  className="group flex items-start justify-between gap-2 px-2.5 py-2 rounded-md bg-white border border-slate-200">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-medium text-slate-700 truncate">{divnName(d.divnCode)}</p>
                                    <p className="text-[10.5px] text-slate-500 truncate">
                                      {smName(asStr(d.smCode))}
                                      {d.payType ? <> · {asStr(d.payType)}</> : null}
                                      {(d.creditLimit ?? 0) !== 0 ? <> · Net {fmt(d.creditLimit)}</> : null}
                                    </p>
                                  </div>
                                  <button type="button" onClick={() => removeDivision(compCode, d.divnCode)}
                                    className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-all">
                                    <Trash2 size={12} />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}

                          {nestedDraft && (
                            <div className="rounded-lg border border-[#6a96f7]/40 bg-[#6a96f7]/[0.04] p-3 space-y-2.5">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2a54c0]">Add division</p>
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Division</label>
                                  <SearchableSelect size="sm" placeholder="Division…" value={nestedDraft.divnCode}
                                    onChange={v => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, divnCode: v } }))}
                                    options={divisionOptsFor(compCode)} emptyText="All added" />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Salesman</label>
                                  <SearchableSelect size="sm" placeholder="Salesman…" value={nestedDraft.smCode}
                                    onChange={v => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, smCode: v } }))}
                                    options={(() => {
                                      const allowed = new Set(
                                        salesmanCompDivns
                                          .filter(sr => asStr(sr.smcdCompCode) === compCode && asStr(sr.smcdDivnCode) === nestedDraft.divnCode)
                                          .map(sr => asStr(sr.smcdCode)));
                                      return salesmen.filter(s => nestedDraft.divnCode ? allowed.has(asStr(s.smCode)) : false)
                                        .map(s => ({ value: asStr(s.smCode), label: `${asStr(s.smCode)} - ${asStr(s.smName)}` }));
                                    })()}
                                    emptyText={nestedDraft.divnCode ? 'None for this division' : 'Pick division first'} />
                                </div>
                              </div>
                              <div className="grid grid-cols-3 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Net</label>
                                  <input className={`${cell} text-right`} type="number" placeholder="0.00"
                                    value={nestedDraft.creditLimit}
                                    onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, creditLimit: e.target.value } }))} />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Invoice</label>
                                  <input className={`${cell} text-right`} type="number" placeholder="0.00"
                                    value={nestedDraft.creditLimitInv}
                                    onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, creditLimitInv: e.target.value } }))} />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Monthly</label>
                                  <input className={`${cell} text-right`} type="number" placeholder="0"
                                    value={nestedDraft.creditLimitMth}
                                    onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, creditLimitMth: e.target.value } }))} />
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2 pt-1">
                                <button type="button"
                                  onClick={() => setDivDraft(m => { const { [key]: _drop, ...rest } = m; void _drop; return rest; })}
                                  className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                                  Cancel
                                </button>
                                <button type="button" onClick={() => addDivision(compCode)} disabled={!!divSaving[key]}
                                  className="flex items-center gap-1 px-3 py-1 rounded-md text-[11px] font-medium text-white shadow-sm disabled:opacity-60"
                                  style={{ background: ACCENT }}>
                                  {divSaving[key] ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Save
                                </button>
                              </div>
                            </div>
                          )}

                          {!nestedDraft && (
                            <button type="button"
                              onClick={() => setDivDraft(m => ({ ...m, [key]: emptyDivDraft() }))}
                              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white shadow-sm hover:brightness-110"
                              style={{ background: GRADIENT }}>
                              <Plus size={13} /> Add division
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ),
                ];
              })}

              {/* New-row editor, inline at the foot of the grid. */}
              {draft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2">
                    <SearchableSelect
                      value={asStr(draft.ccoCompCode)}
                      onChange={v => setDraft({ ...draft, ccoCompCode: v })}
                      options={options}
                      size="sm"
                      placeholder="Company…"
                      emptyText="All companies added"
                      disabled
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      className={`${cell} text-right`}
                      type="number"
                      placeholder="0.00"
                      value={asStr(draft.ccoCreditLimit)}
                      onChange={e => setDraft({ ...draft, ccoCreditLimit: e.target.value })}
                      onKeyDown={e => e.key === 'Enter' && save()}
                    />
                  </td>
                  <td className="pr-2">
                    <div className="flex flex-col gap-1">
                      <button type="button" onClick={save} disabled={saving} title="Save"
                        className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      </button>
                      <button type="button" onClick={() => { setDraft(null); setErr(''); }} title="Cancel"
                        className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white">
                        <X size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </>
  );

  return (
    // -m-5 cancels the MasterPage panel wrapper's p-5, and bg-white repaints
    // over its slate-50 tint so this side reads as one surface with the form.
    // Content gets a small px-2 pt-3 inside so the pills aren't flush to the edge.
    <div className="-m-5 bg-white px-3 pt-3 flex flex-col min-h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* Vertical rail — the only inline UI. Every tab (Company included)
          opens its own full-height overlay so each sub-screen gets real space
          instead of squeezing into this narrow side panel. Kept as tall as its
          content so the panel doesn't grow a giant empty area beneath it. */}
      <nav className="flex flex-col gap-2 w-full">
        {navs.map(n => {
          const active = overlay === n;
          const meta = NAV_META[n];
          const Icon = meta.icon;
          return (
            <button
              key={n}
              type="button"
              onClick={() => setOverlay(n)}
              className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all border ${
                active
                  ? 'text-white shadow-md border-transparent'
                  : 'text-slate-700 bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
              }`}
              style={active
                ? { background: `linear-gradient(135deg, ${meta.accent}, ${meta.accent}cc)` }
                : undefined}
            >
              <span
                className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center transition-colors"
                style={active
                  ? { background: 'rgba(255,255,255,0.22)', color: 'white' }
                  : { background: meta.tint, color: meta.accent }}
              >
                <Icon size={14} />
              </span>
              <span className="truncate">{n}</span>
            </button>
          );
        })}
      </nav>

      {/* Right slide-in drawer for the active sub-screen — mirrors the
          Supplier master drawer. Header + segmented tab switcher so the user
          can flip between navs without closing the drawer. */}
      {overlay && (
        <div className="fixed inset-0 z-50 flex" onClick={() => setOverlay(null)}>
          <div className="flex-1 bg-slate-900/30 backdrop-blur-[1px]" />
          <aside onClick={e => e.stopPropagation()}
            className="w-[560px] max-w-[92vw] h-full bg-white shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white shadow-sm shrink-0" style={{ background: GRADIENT }}>
                <Layers size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">CUSTOMER</p>
                <h4 className="text-sm font-semibold text-slate-800 truncate">{asStr(row[config.displayField ?? config.keyFields[0]]) || custCode}</h4>
              </div>
              <button type="button" onClick={() => setOverlay(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                <X size={16} />
              </button>
            </div>

            {/* Segmented tab switcher — flip between sub-screens without
                leaving the drawer. Same pattern as SupplierChildren. */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-100">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 w-full">
                {navs.map(n => {
                  const active = overlay === n;
                  const meta = NAV_META[n];
                  const Icon = meta.icon;
                  return (
                    <button key={n} type="button" onClick={() => setOverlay(n)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-all ${
                        active ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                      }`}
                      style={active ? { color: meta.accent } : undefined}>
                      <Icon size={13} />
                      <span className="truncate">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 flex flex-col px-5 py-4 overflow-hidden">
              {overlay === 'Company' ? companyPanel
                : overlay === 'Payment Details' ? (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {(isNew || !custCode) ? (
                      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center">
                        <AlertTriangle size={22} className="text-amber-400" />
                        <p className="text-xs text-slate-400 max-w-[280px]">Save the customer first — payment terms are stored against it.</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-800">Payment Terms</h3>
                            <p className="text-xs text-slate-400">{payRows.length} row{payRows.length === 1 ? '' : 's'}</p>
                          </div>
                          <button type="button"
                            onClick={() => { setErr(''); setPayDraft({ compCode: getActiveCompCode() ?? '', divnCode: '', termCode: '' }); }}
                            disabled={!!payDraft}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
                            style={{ background: GRADIENT }}>
                            <Plus size={13} /> Add
                          </button>
                        </div>

                        <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
                          {payLoading ? (
                            <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
                          ) : (
                            <table className="w-full table-fixed border-collapse">
                              <thead className="bg-slate-50 sticky top-0 z-10">
                                <tr className="border-b border-slate-200">
                                  <th className={`${th} text-left`}>Company</th>
                                  <th className={`${th} text-left`}>Division</th>
                                  <th className={`${th} text-left`}>Term</th>
                                  <th className="w-8" />
                                </tr>
                              </thead>
                              <tbody>
                                {payRows.length === 0 && !payDraft && (
                                  <tr>
                                    <td colSpan={4} className="px-3 py-10 text-center text-xs text-slate-400">
                                      No payment terms yet.
                                    </td>
                                  </tr>
                                )}
                                {payRows.map(r => {
                                  const frozen = r.cptFrzFlag === true;
                                  return (
                                    <tr key={asStr(r.cptSysId)}
                                      className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                                      <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                        {compName(asStr(r.cptCompCode))}
                                      </td>
                                      <td className="px-3 py-2 text-sm truncate text-slate-600">
                                        {r.cptDivnCode ? divnNameOf(asStr(r.cptDivnCode)) : <span className="text-slate-300">—</span>}
                                      </td>
                                      <td className="px-3 py-2 text-sm truncate text-slate-600">
                                        {termName(asStr(r.cptTermCode))}
                                      </td>
                                      <td className="pr-2">
                                        <button type="button" onClick={() => removePayTerm(r)} title="Delete"
                                          className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all">
                                          <Trash2 size={13} />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}

                                {payDraft && (
                                  <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                                    <td className="px-2 py-2">
                                      <SearchableSelect size="sm" placeholder="Company…"
                                        value={payDraft.compCode}
                                        onChange={v => setPayDraft({ ...payDraft, compCode: v, divnCode: '' })}
                                        options={companyOptionsForPay}
                                        disabled />
                                    </td>
                                    <td className="px-2 py-2">
                                      <SearchableSelect size="sm" placeholder="Division…"
                                        value={payDraft.divnCode}
                                        onChange={v => setPayDraft({ ...payDraft, divnCode: v })}
                                        options={divisionOptionsForPay(payDraft.compCode)}
                                        emptyText={payDraft.compCode ? 'No divisions' : 'Pick a company first'} />
                                    </td>
                                    <td className="px-2 py-2">
                                      <SearchableSelect size="sm" placeholder="Term…"
                                        value={payDraft.termCode}
                                        onChange={v => setPayDraft({ ...payDraft, termCode: v })}
                                        options={termOptionsForPay} />
                                    </td>
                                    <td className="pr-2">
                                      <div className="flex flex-col gap-1">
                                        <button type="button" onClick={savePayTerm} disabled={paySaving} title="Save"
                                          className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>
                                          {paySaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                                        </button>
                                        <button type="button" onClick={() => { setPayDraft(null); setErr(''); }} title="Cancel"
                                          className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white">
                                          <X size={12} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )
                : overlay === 'Currency' ? (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {(isNew || !custCode) ? (
                      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center">
                        <AlertTriangle size={22} className="text-amber-400" />
                        <p className="text-xs text-slate-400 max-w-[280px]">Save the customer first — currencies are stored against it.</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-end gap-2 mb-3">
                          <div className="flex-1">
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">Add currency</label>
                            <SearchableSelect
                              value={currDraft}
                              onChange={setCurrDraft}
                              options={currencyOptions}
                              size="sm"
                              placeholder="Choose currency…"
                              emptyText="All currencies added"
                            />
                          </div>
                          <button type="button" onClick={addCurrency} disabled={currSaving || !currDraft}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-60"
                            style={{ background: ACCENT }}>
                            {currSaving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add
                          </button>
                        </div>

                        <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
                          {currLoading ? (
                            <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
                          ) : currRows.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center gap-2 py-10 text-center">
                              <AlertTriangle size={20} className="text-amber-400" />
                              <p className="text-xs text-slate-400">No currencies attached yet.</p>
                            </div>
                          ) : (
                            <ul className="divide-y divide-slate-100">
                              {currRows.map(r => (
                                <li key={asStr(r.scurrSysId)}
                                  className="group flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50/60">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-slate-700 truncate">{currName(asStr(r.scurrCurrCode))}</p>
                                    <p className="text-[11px] text-slate-500 truncate">{asStr(r.scurrCurrCode)}</p>
                                  </div>
                                  <button type="button" onClick={() => removeCurrency(r)}
                                    title="Remove"
                                    className="shrink-0 p-1.5 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-all">
                                    <Trash2 size={14} />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : overlay === 'Pricelist' ? (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {(isNew || !custCode) ? (
                      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center">
                        <AlertTriangle size={22} className="text-amber-400" />
                        <p className="text-xs text-slate-400 max-w-[280px]">Save the customer first — price lists are stored against it.</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-800">Price Lists</h3>
                            <p className="text-xs text-slate-400">{plRows.length} row{plRows.length === 1 ? '' : 's'}</p>
                          </div>
                          <button type="button"
                            onClick={() => { setErr(''); setPlDraft({ compCode: getActiveCompCode() ?? '', plCode: '' }); }}
                            disabled={!!plDraft || plRows.some(r => asStr(r.ccprCompCode) === (getActiveCompCode() ?? ''))}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
                            style={{ background: GRADIENT }}>
                            <Plus size={13} /> Add
                          </button>
                        </div>

                        <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
                          {plLoading ? (
                            <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
                          ) : (
                            <table className="w-full table-fixed border-collapse">
                              <thead className="bg-slate-50 sticky top-0 z-10">
                                <tr className="border-b border-slate-200">
                                  <th className={`${th} text-left`}>Company</th>
                                  <th className={`${th} text-left`}>Price List</th>
                                  <th className="w-8" />
                                </tr>
                              </thead>
                              <tbody>
                                {plRows.length === 0 && !plDraft && (
                                  <tr>
                                    <td colSpan={3} className="px-3 py-10 text-center text-xs text-slate-400">
                                      No price lists yet.
                                    </td>
                                  </tr>
                                )}
                                {plRows.map(r => {
                                  const frozen = r.ccprFrzFlag === true;
                                  return (
                                    <tr key={asStr(r.ccprSysId)}
                                      className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                                      <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                        {compName(asStr(r.ccprCompCode))}
                                      </td>
                                      <td className="px-3 py-2 text-sm truncate text-slate-600 font-mono tabular-nums">
                                        {asStr(r.ccprPlCode)}
                                      </td>
                                      <td className="pr-2">
                                        <button type="button" onClick={() => removePriceList(r)} title="Delete"
                                          className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all">
                                          <Trash2 size={13} />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}

                                {plDraft && (
                                  <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                                    <td className="px-2 py-2">
                                      <SearchableSelect size="sm" placeholder="Company…"
                                        value={plDraft.compCode}
                                        onChange={v => setPlDraft({ ...plDraft, compCode: v, plCode: '' })}
                                        options={companyOptionsForPay}
                                        disabled />
                                    </td>
                                    <td className="px-2 py-2">
                                      <SearchableSelect size="sm" placeholder="Price list…"
                                        value={plDraft.plCode}
                                        onChange={v => setPlDraft({ ...plDraft, plCode: v })}
                                        options={priceListOptionsFor(plDraft.compCode)}
                                        emptyText={plDraft.compCode ? 'No price lists for this company' : 'Pick a company first'} />
                                    </td>
                                    <td className="pr-2">
                                      <div className="flex flex-col gap-1">
                                        <button type="button" onClick={savePriceList} disabled={plSaving} title="Save"
                                          className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>
                                          {plSaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                                        </button>
                                        <button type="button" onClick={() => { setPlDraft(null); setErr(''); }} title="Cancel"
                                          className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white">
                                          <X size={12} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center">
                    <AlertTriangle size={22} className="text-amber-400" />
                    <p className="text-xs text-slate-400 max-w-[280px]">{overlay} is not built yet.</p>
                  </div>
                )}
            </div>
          </aside>
        </div>
      )}

      {/* Slide-in drawer for managing one company's divisions. Opens when the
          user clicks a company row. Rendered as a fixed overlay so it lives
          above the parent form regardless of the narrow side panel it's in. */}
      {false && drawerComp && (() => {
        // Dead-code path (guarded by `false`), but TS still typechecks it.
        // Narrow drawerComp once so downstream callers see a plain string.
        const dc: string = drawerComp!;
        const key = `${custCode}|${dc}`;
        const nested = divRows[key] ?? [];
        const nestedDraft = divDraft[key];
        return (
          <div className="fixed inset-0 z-50 flex" onClick={closeDrawer}>
            <div className="flex-1 bg-slate-900/30 backdrop-blur-[1px]" />
            <aside onClick={e => e.stopPropagation()}
              className="w-[520px] max-w-[92vw] h-full bg-white shadow-2xl flex flex-col animate-[slideIn_.18s_ease-out]"
              style={{ animation: 'none' }}>
              {/* Header — mirrors the parent drawer so it reads as the same
                  screen with a Divisions sub-tab active. */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white shadow-sm shrink-0" style={{ background: GRADIENT }}>
                  <Layers size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">CUSTOMER</p>
                  <h4 className="text-sm font-semibold text-slate-800 truncate">{asStr(row[config.displayField ?? config.keyFields[0]]) || custCode}</h4>
                </div>
                <button type="button" onClick={closeDrawer}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                  <X size={16} />
                </button>
              </div>

              {/* Same segmented switcher as the parent overlay, with the
                  nested Divisions tab active. Clicking any other tab returns
                  to the parent drawer (closing this nested one first). */}
              <div className="px-5 pt-3 pb-2 border-b border-slate-100">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 w-full">
                  {(['Company', 'Divisions', 'Payment Details', 'Currency', 'Pricelist'] as Nav[]).filter(n => n === 'Divisions' || navs.includes(n)).map(n => {
                    const active = n === 'Divisions';
                    const meta = NAV_META[n];
                    const Icon = meta.icon;
                    return (
                      <button key={n} type="button" onClick={() => {
                        if (n === 'Divisions') return;
                        closeDrawer();
                        setOverlay(n);
                      }}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-all ${
                          active ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                        }`}
                        style={active ? { color: meta.accent } : undefined}>
                        <Icon size={13} />
                        <span className="truncate">{n === 'Divisions' ? `Divisions (${compName(drawerComp)})` : n}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-auto px-5 py-4 space-y-4">
                {divLoading[key] ? (
                  <div className="flex justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
                ) : nested.length === 0 && !nestedDraft ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <AlertTriangle size={20} className="text-amber-400" />
                    <p className="text-xs text-slate-400">No divisions attached to this company yet.</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {nested.map(d => (
                      <li key={d.divnCode}
                        className="group px-3 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-[#6a96f7]/50 hover:shadow-sm transition-all">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-700 truncate">{divnName(d.divnCode)}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {smName(asStr(d.smCode))}
                              {d.payType ? <> · {asStr(d.payType)}</> : null}
                              {d.plCode ? <> · PL {asStr(d.plCode)}</> : null}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {d.greyListedYn === 'Y' && <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-700">GREY</span>}
                            {d.blackListedYn === 'Y' && <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-900 text-white">BLACK</span>}
                            <button type="button" onClick={() => removeDivision(dc, d.divnCode)}
                              title="Remove"
                              className="p-1.5 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-all">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="mt-1.5 grid grid-cols-3 gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          {(d.creditLimit ?? 0) !== 0 && <div>Net: <span className="tabular-nums text-slate-700">{fmt(d.creditLimit)}</span></div>}
                          {(d.creditLimitInv ?? 0) !== 0 && <div>Inv: <span className="tabular-nums text-slate-700">{fmt(d.creditLimitInv)}</span></div>}
                          {(d.creditLimitMth ?? 0) !== 0 && <div>Mth: <span className="tabular-nums text-slate-700">{d.creditLimitMth}</span></div>}
                          {(d.discPercentInv ?? 0) !== 0 && <div>Disc %: <span className="tabular-nums text-slate-700">{d.discPercentInv}</span></div>}
                          {(d.discValInv ?? 0) !== 0 && <div>Disc Val: <span className="tabular-nums text-slate-700">{fmt(d.discValInv)}</span></div>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {nestedDraft && (
                  <div className="rounded-xl border border-[#6a96f7]/40 bg-[#6a96f7]/[0.03] p-4 space-y-3 [&_label]:whitespace-nowrap">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2a54c0]">Add division</p>

                    {/* Section 1: identity — Division + Salesman side by side */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Division</label>
                        <SearchableSelect placeholder="Choose division…"
                          value={nestedDraft.divnCode}
                          onChange={v => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, divnCode: v } }))}
                          options={divisionOptsFor(dc)}
                          emptyText="All divisions added" />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Salesman</label>
                        <SearchableSelect placeholder="Choose salesman…"
                          value={nestedDraft.smCode}
                          onChange={v => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, smCode: v } }))}
                          options={(() => {
                            const allowed = new Set(
                              salesmanCompDivns
                                .filter(r => asStr(r.smcdCompCode) === drawerComp
                                          && asStr(r.smcdDivnCode) === nestedDraft.divnCode)
                                .map(r => asStr(r.smcdCode)),
                            );
                            return salesmen
                              .filter(s => nestedDraft.divnCode ? allowed.has(asStr(s.smCode)) : false)
                              .map(s => ({ value: asStr(s.smCode), label: `${asStr(s.smCode)} - ${asStr(s.smName)}`, hint: asStr(s.smCode) }));
                          })()}
                          emptyText={nestedDraft.divnCode ? 'No salesmen for this division' : 'Pick a division first'} />
                        {nestedDraft.divnCode && (() => {
                          const allowed = salesmanCompDivns.some(r =>
                            asStr(r.smcdCompCode) === drawerComp && asStr(r.smcdDivnCode) === nestedDraft.divnCode);
                          if (allowed) return null;
                          const attachedSm = new Set(
                            salesmanCompDivns
                              .filter(r => asStr(r.smcdCompCode) === drawerComp && asStr(r.smcdDivnCode) === nestedDraft.divnCode)
                              .map(r => asStr(r.smcdCode)),
                          );
                          const attachOpts = salesmen
                            .filter(s => !attachedSm.has(asStr(s.smCode)))
                            .map(s => ({ value: asStr(s.smCode), label: `${asStr(s.smCode)} - ${asStr(s.smName)}`, hint: asStr(s.smCode) }));
                          return (
                            <div className="mt-1.5 flex items-end gap-1.5 p-2 rounded-md bg-amber-50 border border-amber-200">
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] text-amber-700 mb-1">No salesman for this division — attach one:</p>
                                <SearchableSelect size="sm" placeholder="Pick salesman…"
                                  value={attachSm} onChange={setAttachSm} options={attachOpts} />
                              </div>
                              <button type="button" onClick={() => attachSalesmanToDivision(dc, nestedDraft.divnCode)}
                                disabled={attachingSm || !attachSm}
                                className="shrink-0 px-2 py-1.5 rounded-md text-xs font-medium text-white shadow-sm disabled:opacity-60"
                                style={{ background: ACCENT }}>
                                {attachingSm ? <Loader2 size={12} className="animate-spin" /> : 'Attach'}
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Section 2: commercial defaults — Payment Type + Price List */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Payment Type</label>
                        <SearchableSelect placeholder="Payment type…"
                          value={nestedDraft.payType}
                          onChange={v => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, payType: v } }))}
                          options={payTypes.map(p => ({ value: asStr(p.payTypeCode), label: `${asStr(p.payTypeCode)} - ${asStr(p.payTypeName)}`, hint: asStr(p.payTypeCode) }))} />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Price List</label>
                        <SearchableSelect placeholder="Price list…"
                          value={nestedDraft.plCode}
                          onChange={v => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, plCode: v } }))}
                          options={plCatalog
                            .filter(p => asStr(p.plCompCode) === drawerComp)
                            .map(p => ({ value: asStr(p.plCode), label: `${asStr(p.plCode)} - ${asStr(p.plName) || asStr(p.plShortName) || ''}`.trim(), hint: asStr(p.plCode) }))}
                          emptyText="No price lists for this company" />
                      </div>
                    </div>

                    {/* Section 3: credit limits — three uniform columns */}
                    <div className="pt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Credit Limits</p>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">Net</label>
                          <input className={`${cell} text-right`} type="number" placeholder="0.00"
                            value={nestedDraft.creditLimit}
                            onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, creditLimit: e.target.value } }))} />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">Invoice</label>
                          <input className={`${cell} text-right`} type="number" placeholder="0.00"
                            value={nestedDraft.creditLimitInv}
                            onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, creditLimitInv: e.target.value } }))} />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">Monthly</label>
                          <input className={`${cell} text-right`} type="number" placeholder="0"
                            value={nestedDraft.creditLimitMth}
                            onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, creditLimitMth: e.target.value } }))} />
                        </div>
                      </div>
                    </div>

                    {/* Section 4: discount */}
                    <div className="pt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Discount</p>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">Percent</label>
                          <input className={`${cell} text-right`} type="number" placeholder="0"
                            value={nestedDraft.discPercentInv}
                            onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, discPercentInv: e.target.value } }))} />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">Value</label>
                          <input className={`${cell} text-right`} type="number" placeholder="0"
                            value={nestedDraft.discValInv}
                            onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, discValInv: e.target.value } }))} />
                        </div>
                      </div>
                    </div>

                    {/* Section 5: flags */}
                    <div className="flex items-center gap-5 pt-2 border-t border-slate-200/70">
                      <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input type="checkbox" checked={nestedDraft.greyListed}
                          onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, greyListed: e.target.checked } }))} />
                        Grey Listed
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input type="checkbox" checked={nestedDraft.blackListed}
                          onChange={e => setDivDraft(m => ({ ...m, [key]: { ...nestedDraft, blackListed: e.target.checked } }))} />
                        Black Listed
                      </label>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button type="button"
                        onClick={() => setDivDraft(m => { const { [key]: _drop, ...rest } = m; void _drop; return rest; })}
                        className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                        Cancel
                      </button>
                      <button type="button" onClick={() => addDivision(dc)} disabled={!!divSaving[key]}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium text-white shadow-sm disabled:opacity-60"
                        style={{ background: ACCENT }}>
                        {divSaving[key] ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer with the primary Add trigger (hidden while the inline
                  add form is on screen — the form has its own Save/Cancel). */}
              {!nestedDraft && (
                <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60">
                  <button type="button"
                    onClick={() => setDivDraft(m => ({ ...m, [key]: emptyDivDraft() }))}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white shadow-sm hover:brightness-110"
                    style={{ background: GRADIENT }}>
                    <Plus size={14} /> Add division
                  </button>
                </div>
              )}
            </aside>
          </div>
        );
      })()}
    </div>
  );
}
