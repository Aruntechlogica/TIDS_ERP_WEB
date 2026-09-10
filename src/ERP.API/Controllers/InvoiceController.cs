using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using System.Data;
using Dapper;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// Sales invoices — the OT_INVOICE_* transaction, not a master. ONE controller
/// serves every ADM_MENU leaf whose MENU_TXN_TYPE = 'INV' (Credit, Cash,
/// Wholesale, Export, Sampling, Delivery Note, Debit Note, Service, …); the
/// caller passes the menu's MENU_TXN_CODE as <c>txnCode</c> and it is stored in
/// INVH_TXN_CODE so every document type shares the same table and screen.
///
/// Header (INVH_SYS_ID) is generated, the lines carry the item quantities, and
/// the header totals — net, tax and inclusive — are computed from the lines.
///
/// DEFERRED (matching SalesOrderController), with safe placeholders:
///   • INVH_NO document numbering — saved as 0 until the numbering source is wired.
///   • INVI_QTY_BU base-unit conversion — set equal to INVI_QTY until the UOM
///     factor table is available.
///   • Line/header discount — 0 until the discount rules are wired.
///   • INVX_MAIN_ACNT_CODE tax-GL account — no tax-setup master exists yet, so it
///     is filled with <see cref="TaxMainAcntPlaceholder"/>. Replace when the
///     tax-account source is available.
/// Tax IS computed and written: OT_INVOICE_TAX gets one 'I' row per taxed line
/// from the per-line tax % supplied by the caller.
/// </summary>
[Authorize]
[ApiController]
[Route("api/invoices")]
public class InvoiceController : ControllerBase
{
    // TODO: source the tax GL account from the tax-setup master once it exists.
    private const string TaxMainAcntPlaceholder = "000000";

    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly ISqlQuery _sql;
    private readonly FluentValidation.IValidator<InvoiceDto> _dateValidator;
    private readonly IConfiguration _configuration;

    public InvoiceController(
        ERPDbContext db,
        ICurrentUserService currentUser,
        ISqlQuery sql,
        FluentValidation.IValidator<InvoiceDto> dateValidator,
        IConfiguration configuration)
    {
        _db = db;
        _currentUser = currentUser;
        _sql = sql;
        _dateValidator = dateValidator;
        _configuration = configuration;
    }

    // Triggers:Mode = Workflow → the connected DB has no native triggers, so the
    // app runs the trigger-equivalent logic (including O_GEN_DOC_NO for INVH_NO).
    // Triggers:Mode = Database (default) → the native trigger owns it; the app
    // must leave INVH_NO for the trigger to stamp, otherwise the number is burned
    // twice per insert.
    private bool WorkflowMode => string.Equals(
        _configuration["Triggers:Mode"], "Workflow", StringComparison.OrdinalIgnoreCase);

    // ── Currency assigned to a customer's sub-account (FM_SUB_CURR). Returns the
    //    mapped currency, or the AED default when the sub-account has no row. ──
    [HttpGet("sub-currency/{subAcnt}")]
    public async Task<IActionResult> SubCurrency(string subAcnt, CancellationToken ct)
    {
        var curr = await _db.FmSubCurrs
            .Where(x => x.ScurrSubAcntCode == subAcnt && (x.ScurrFrzFlag == null || x.ScurrFrzFlag != "Y"))
            .OrderByDescending(x => x.ScurrSysId)
            .Select(x => x.ScurrCurrCode)
            .FirstOrDefaultAsync(ct);
        return Ok(new { currCode = string.IsNullOrWhiteSpace(curr) ? "AED" : curr });
    }

    // ── Divisions available on the Sales Invoice form. First tries the transaction-
    //    specific mapping OM_TXN_DIVISION (joined to FM_DIVISION); if the caller's
    //    company + txn code has no rows there, falls back to every active division
    //    for the caller's company from FM_DIVISION. ──
    [HttpGet("divisions")]
    public async Task<IActionResult> DivisionsForTxn(
        [FromQuery] string txnCode, [FromQuery] string? compCode, CancellationToken ct)
    {
        var comp = string.IsNullOrWhiteSpace(compCode) ? _currentUser.CompCode : compCode;
        if (string.IsNullOrWhiteSpace(comp)) return BadRequest("compCode is required.");
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");

        // Txn-specific mapping first: OM_TXN_DIVISION joined to FM_DIVISION on
        // (division code, company code), filtered by txn + company, active only.
        var mapped = await (
            from t in _db.OmTxnDivisions
            join d in _db.FmDivisions
                on new { C = t.DivnCompCode, D = t.DivnCode }
                equals new { C = d.CompCode, D = d.DivnCode }
            where t.TxnCode == txnCode
               && t.FrzFlag == "N"
               && d.CompCode == comp
               && d.FrzFlag == "N"
            orderby t.DivnCode
            select new DivisionOpt { DivnCode = t.DivnCode, DivnName = d.DivnName }
        ).ToListAsync(ct);
        if (mapped.Count > 0) return Ok(new { mapped = true, rows = mapped });

        // Fallback: no transaction-specific mapping → every active division for
        // the caller's company. `mapped=false` signals the UI to offer the
        // "attach a division" action so an OM_TXN_DIVISION row can be seeded.
        var all = await _db.FmDivisions
            .Where(d => d.CompCode == comp && d.FrzFlag == "N")
            .OrderBy(d => d.DivnCode)
            .Select(d => new DivisionOpt { DivnCode = d.DivnCode, DivnName = d.DivnName })
            .ToListAsync(ct);
        return Ok(new { mapped = false, rows = all });
    }

    // ── Effective credit limit for a customer. Division-level from OM_CUST_COMP_DIVN
    //    when a division is supplied; else company-level from OM_CUST_COMP. Scoped
    //    to the caller's company; returns 0 with source="none" when nothing matches. ──
    [HttpGet("credit-limit")]
    public async Task<IActionResult> CreditLimit(
        [FromQuery] string custCode, [FromQuery] string? divnCode,
        [FromQuery] string? txnCode, [FromQuery] DateTime? asofDt,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(custCode)) return BadRequest("custCode is required.");
        var comp = _currentUser.CompCode ?? "";

        var p = new DynamicParameters();
        p.Add("P_COMP_CODE", comp);
        p.Add("P_ASOF_DT", asofDt ?? DateTime.Today, DbType.Date);
        p.Add("P_SUB_ACNT_CODE", custCode);
        p.Add("P_TXN_CODE", txnCode ?? "");
        p.Add("P_DIV_CODE", divnCode ?? "");
        p.Add("P_CREDIT_LIMIT", 0m, DbType.Decimal, ParameterDirection.Output);

        var conn = _db.Database.GetDbConnection();
        var weOpened = conn.State != ConnectionState.Open;
        if (weOpened) await _db.Database.OpenConnectionAsync(ct);
        try
        {
            var tx = _db.Database.CurrentTransaction?.GetDbTransaction();
            await conn.ExecuteAsync(new CommandDefinition(
                @"BEGIN PROC_GLMINUSCUR_VAL(:P_COMP_CODE, :P_ASOF_DT, :P_SUB_ACNT_CODE,
                                            :P_TXN_CODE, :P_DIV_CODE, :P_CREDIT_LIMIT); END;",
                p, transaction: tx, cancellationToken: ct));
        }
        finally
        {
            if (weOpened) await _db.Database.CloseConnectionAsync();
        }
        var limit = p.Get<decimal?>("P_CREDIT_LIMIT") ?? 0m;
        var source = !string.IsNullOrWhiteSpace(divnCode) ? "division" : "company";
        return Ok(new { creditLimit = limit, source });
    }

    // ── Divisions attached to (customer, company) in OM_CUST_COMP_DIVN. Used by
    //    the customer master's Company Credit Limits panel to manage the nested
    //    per-company division list. ──
    [HttpGet("customer-companies/{cust}/{comp}/divisions")]
    public async Task<IActionResult> CustomerCompanyDivisions(string cust, string comp, CancellationToken ct)
    {
        var rows = await _db.OmCustCompDivns
            .AsNoTracking()
            .Where(x => x.CcdoCustCode == cust && x.CcdoCompCode == comp)
            .OrderBy(x => x.CcdoDivnCode)
            .Select(x => new CustCompDivnRow
            {
                DivnCode = x.CcdoDivnCode,
                SmCode = x.CcdoSmCode,
                PlCode = x.CcdoPlCode,
                PayType = x.CcdoPayType,
                CreditLimit = x.CcdoCreditLimit,
                CreditLimitInv = x.CcdoCreditLimitInv,
                CreditLimitMth = x.CcdoCreditLimitMth,
                DiscPercentInv = x.CcdoDiscPercentInv,
                DiscValInv = x.CcdoDiscValInv,
                GreyListedYn = x.CcdoGreyListedYn,
                BlackListedYn = x.CcdoBlackListedYn,
                FrzFlag = x.CcdoFrzFlag,
            })
            .ToListAsync(ct);
        return Ok(rows);
    }
    // Pending Sales Order row for the invoice's "Ref No" picker (RefNos endpoint).
    public class RefNoRow
    {
        public long SysId { get; set; }
        public long No { get; set; }
        public DateTime Dt { get; set; }
        public string? CustCode { get; set; }
        public string? CustName { get; set; }
        public string? LocnCode { get; set; }
        public string? TermCode { get; set; }
        public string? CurrCode { get; set; }
        public string? LpoNo { get; set; }
        public string? SmCode { get; set; }
        public string? SmName { get; set; }
        public DateTime? DelDt { get; set; }
    }

    public class CustCompDivnRow
    {
        public string? DivnCode { get; set; }
        public string? SmCode { get; set; }
        public string? PlCode { get; set; }
        public string? PayType { get; set; }
        public decimal? CreditLimit { get; set; }
        public decimal? CreditLimitInv { get; set; }
        public int? CreditLimitMth { get; set; }
        public decimal? DiscPercentInv { get; set; }
        public decimal? DiscValInv { get; set; }
        public string? GreyListedYn { get; set; }
        public string? BlackListedYn { get; set; }
        public string? FrzFlag { get; set; }
    }

    public class AddCustCompDivnDto
    {
        public string? DivnCode { get; set; }
        public string? SmCode { get; set; }
        public string? PlCode { get; set; }
        public decimal? CreditLimit { get; set; }
        public decimal? CreditLimitInv { get; set; }
        public int? CreditLimitMth { get; set; }
        public decimal? DiscPercentInv { get; set; }
        public decimal? DiscValInv { get; set; }
        public bool? GreyListed { get; set; }
        public bool? BlackListed { get; set; }
        /// <summary>CCDO_PAY_TYPE — 'CR' credit is the default the invoice screen
        /// filters on, so unset attachments still show up in the eligible list.</summary>
        public string? PayType { get; set; }
    }

    [HttpPost("customer-companies/{cust}/{comp}/divisions")]
    public async Task<IActionResult> AddCustomerCompanyDivision(
        string cust, string comp, [FromBody] AddCustCompDivnDto dto, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(dto.DivnCode)) return BadRequest("Division is required.");
        if (string.IsNullOrWhiteSpace(dto.SmCode)) return BadRequest("Salesman is required.");
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;

        // Idempotent short-circuit: if (COMP, CUST, DIVN) already exists in
        // OM_CUST_COMP_DIVN (the unique key OM_CUST_COMP_DIVN_PK), treat the
        // attach as a successful no-op instead of surfacing ORA-00001. The
        // client's next reload picks the row up and selects the customer.
        // Oracle EF provider ORA-00904 workaround: avoid .AnyAsync (see below).
        var alreadyAttached = await _db.OmCustCompDivns
            .AsNoTracking()
            .Where(x => x.CcdoCompCode == comp
                     && x.CcdoCustCode == cust
                     && x.CcdoDivnCode == dto.DivnCode)
            .Select(x => (string?)x.CcdoDivnCode)
            .FirstOrDefaultAsync(ct) != null;
        if (alreadyAttached)
            return Ok(new { divnCode = dto.DivnCode, alreadyAttached = true });

        try
        {
            // Ensure the parent OM_CUST_COMP row exists first — a division-level
            // attachment for a (cust, comp) with no company-level row leaves the
            // customer half-attached (and typically fails whatever consumes the
            // pair, e.g. FUNC_WP_GINVCOU / credit-limit lookups). Insert-if-missing
            // in one statement via WHERE NOT EXISTS; NO-OP when the row is there
            // (so re-attaching a customer that already has the company link is
            // safe and doesn't overwrite the existing OM_CUST_COMP row).
            // Ensure the parent OM_CUST_COMP row exists (idempotent — skip if already there).
            var hasCustComp = await _db.OmCustComps
                .Where(x => x.CcoCustCode == cust && x.CcoCompCode == comp)
                .Select(x => (string?)x.CcoCustCode)
                .FirstOrDefaultAsync(ct) != null;
            if (!hasCustComp)
            {
                _db.OmCustComps.Add(new ERP.Domain.Entities.OmCustComp
                {
                    CcoCustCode = cust,
                    CcoCompCode = comp,
                    CcoCreditLimit = dto.CreditLimit ?? 0m,
                    CcoFrzFlag = "N",
                    CcoCrUid = uid,
                    CcoCrDt = DateTime.Now,
                });
                await _db.SaveChangesAsync(ct);
            }

            // Then insert the division-level attachment. The (COMP, CUST, DIVN)
            // unique key surfaces duplicates as a DB error which we translate to a
            // clean 400. Non-null columns not collected here use the legacy safe
            // defaults. Bind names avoid Oracle reserved words / pseudocolumns
            // (UID → ORA-01745).
            // Trigger OM_CUST_COMP_TRG_CREDIT will INSERT a row into
            // OM_CUST_CREDIT_DIV for this (comp, cust, divn). If an orphaned
            // row for the same key already exists there (e.g. from a prior
            // partially-rolled-back attempt), that INSERT fails with ORA-00001.
            // Pre-clean the credit row so the trigger's insert can succeed.
            await _db.OmCustCreditDivs
                .Where(x => x.CdCompCode == comp
                         && x.CdCustCode == cust
                         && x.CdDivnCode == dto.DivnCode)
                .ExecuteDeleteAsync(ct);

            _db.OmCustCompDivns.Add(new ERP.Domain.Entities.OmCustCompDivn
            {
                CcdoCompCode = comp,
                CcdoCustCode = cust,
                CcdoDivnCode = dto.DivnCode!,
                CcdoSmCode = dto.SmCode!,
                CcdoPlCode = string.IsNullOrWhiteSpace(dto.PlCode) ? null : dto.PlCode,
                CcdoPlSearchLvl = 0,
                CcdoPayType = string.IsNullOrWhiteSpace(dto.PayType) ? "CR" : dto.PayType,
                CcdoCreditLimit = dto.CreditLimit ?? 0m,
                CcdoCreditLimitInv = dto.CreditLimitInv,
                CcdoCreditLimitMth = dto.CreditLimitMth,
                CcdoDiscPercentInv = dto.DiscPercentInv,
                CcdoDiscValInv = dto.DiscValInv,
                CcdoBlackListedYn = (dto.BlackListed ?? false) ? "Y" : "N",
                CcdoGreyListedYn = (dto.GreyListed ?? false) ? "Y" : "N",
                CcdoFrzFlag = "N",
                CcdoCrUid = uid,
                CcdoCrDt = DateTime.Now,
            });
            await _db.SaveChangesAsync(ct);
        }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }
        return Ok(new { divnCode = dto.DivnCode });
    }

    public class UpdateCcdSalesmanDto { public string SmCode { get; set; } = string.Empty; }

    // ── Reassign the salesman on an OM_CUST_COMP_DIVN row. The invoice's Salesman
    //    dropdown is driven from CCDO_SM_CODE (there is only one salesman per
    //    (comp, cust, divn)), so "attach a salesman" here means UPDATE that
    //    field. Also seeds OM_SALESMAN_COMP + OM_SALESMAN_COMP_DIVN — the same
    //    org-wide pool the Customer master's Payment Details drawer keeps in
    //    sync via attachSalesmanToDivision. ──
    [HttpPut("customer-companies/{cust}/{comp}/divisions/{divn}/salesman")]
    public async Task<IActionResult> UpdateCustCompDivnSalesman(
        string cust, string comp, string divn, [FromBody] UpdateCcdSalesmanDto dto, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(dto.SmCode)) return BadRequest("Salesman is required.");
        var sm = dto.SmCode.Trim().ToUpperInvariant();
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        try
        {
            // Org-wide pool: parent SALESMAN_COMP first, then per-division mapping.
            // Both are insert-if-missing so re-attach is a no-op.
            var now = DateTime.Now;
            var hasSmc = await _db.OmSalesmanComps
                .Where(x => x.SmcCode == sm && x.SmcCompCode == comp)
                .Select(x => (string?)x.SmcCode)
                .FirstOrDefaultAsync(ct) != null;
            if (!hasSmc)
            {
                _db.OmSalesmanComps.Add(new ERP.Domain.Entities.OmSalesmanComp
                {
                    SmcCode = sm, SmcCompCode = comp, SmcFrzFlag = "N",
                    SmcCrUid = uid, SmcCrDt = now,
                });
            }
            var hasSmcd = await _db.OmSalesmanCompDivns
                .Where(x => x.SmcdCode == sm && x.SmcdCompCode == comp && x.SmcdDivnCode == divn)
                .Select(x => (string?)x.SmcdCode)
                .FirstOrDefaultAsync(ct) != null;
            if (!hasSmcd)
            {
                _db.OmSalesmanCompDivns.Add(new ERP.Domain.Entities.OmSalesmanCompDivn
                {
                    SmcdCode = sm, SmcdCompCode = comp, SmcdDivnCode = divn,
                    SmcdFrzFlag = "N", SmcdCrUid = uid, SmcdCrDt = now,
                });
            }
            if (!hasSmc || !hasSmcd) await _db.SaveChangesAsync(ct);

            var updated = await _db.OmCustCompDivns
                .Where(x => x.CcdoCompCode == comp && x.CcdoCustCode == cust && x.CcdoDivnCode == divn)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(x => x.CcdoSmCode, sm)
                    .SetProperty(x => x.CcdoUpdUid, uid)
                    .SetProperty(x => x.CcdoUpdDt, DateTime.Now), ct);
            if (updated == 0) return BadRequest("Customer is not attached to this (company, division).");
        }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }
        return Ok(new { smCode = sm });
    }

    [HttpDelete("customer-companies/{cust}/{comp}/divisions/{divn}")]
    public async Task<IActionResult> DeleteCustomerCompanyDivision(
        string cust, string comp, string divn, CancellationToken ct)
    {
        try
        {
            await _db.OmCustCompDivns
                .Where(x => x.CcdoCustCode == cust && x.CcdoCompCode == comp && x.CcdoDivnCode == divn)
                .ExecuteDeleteAsync(ct);
        }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }
        return NoContent();
    }

    // ── Divisions attached to a customer (OM_CUST_COMP_DIVN). Sales / SO screens
    //    filter the Division dropdown to only these when the customer is picked.
    //    Excludes frozen rows; scoped to the caller's company when set. ──
    [HttpGet("customer-divisions/{custCode}")]
    public async Task<IActionResult> CustomerDivisions(string custCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(custCode)) return Ok(Array.Empty<object>());
        var comp = _currentUser.CompCode;
        var codes = await _db.OmCustCompDivns
            .AsNoTracking()
            .Where(x => x.CcdoCustCode == custCode
                     && (comp == null || x.CcdoCompCode == comp)
                     && (x.CcdoFrzFlag == null || x.CcdoFrzFlag != "Y"))
            .Select(x => x.CcdoDivnCode)
            .Distinct()
            .OrderBy(c => c)
            .ToListAsync(ct);
        return Ok(codes.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => new { divnCode = c }));
    }

    // ── Customers eligible for a Sales Invoice line, filtered by the company
    //    the caller is in, the division picked on the header, and the payment
    //    type ('CR' credit by default). Sources from OM_CUSTOMER ⋈ OM_CUST_COMP_DIVN
    //    so only customers with an active company/division attachment show. ──
    [HttpGet("eligible-customers")]
    public async Task<IActionResult> EligibleCustomers(
        [FromQuery] string divnCode, [FromQuery] string? compCode,
        [FromQuery] string? payType, CancellationToken ct)
    {
        var comp = string.IsNullOrWhiteSpace(compCode) ? _currentUser.CompCode : compCode;
        if (string.IsNullOrWhiteSpace(comp)) return BadRequest("compCode is required.");
        if (string.IsNullOrWhiteSpace(divnCode)) return Ok(Array.Empty<object>());
        var pay = string.IsNullOrWhiteSpace(payType) ? "CR" : payType;

        // OM_CUSTOMER ⋈ OM_CUST_COMP_DIVN on CUST_CODE, narrowed to the caller's
        // (company, division), active-only, and payment type — the same rule the
        // legacy SELECT enforced.
        var rows = await (
            from c in _db.OmCustomers
            join d in _db.OmCustCompDivns on c.CustCode equals d.CcdoCustCode
            where d.CcdoCompCode == comp
               && d.CcdoDivnCode == divnCode
               && d.CcdoFrzFlag == "N"
               && c.CustFrzFlag == "N"
               && d.CcdoPayType == pay
            orderby c.CustCode
            select new EligibleCustomer {
                CustCode = c.CustCode,
                CustName = c.CustName,
                BlackListed = d.CcdoBlackListedYn,
                GreyListed = d.CcdoGreyListedYn,
                RouteCode = c.CustRouteCode,
            }
        ).ToListAsync(ct);
        return Ok(rows);
    }

    // ── Locations for the lookup dropdown (OM_LOCATION), scoped to the caller's
    //    company, excluding frozen rows, AND restricted to the ones the current
    //    user is granted in ADM_USER_LOCATION (legacy behaviour):
    //       SELECT LOCN_CODE, LOCN_NAME
    //         FROM OM_LOCATION
    //        WHERE LOCN_COMP_CODE = :comp
    //          AND LOCN_FRZ_FLAG = 'N'
    //          AND LOCN_CODE IN (SELECT UL_LOCN_CODE FROM ADM_USER_LOCATION
    //                             WHERE UL_USER_ID = :uid)
    //        ORDER BY LOCN_CODE
    [HttpGet("locations")]
    public async Task<IActionResult> Locations(CancellationToken ct)
    {
        var comp = _currentUser.CompCode;
        var uid = _currentUser.UserId;

        var q = _db.OmLocations.AsQueryable();
        if (!string.IsNullOrWhiteSpace(comp))
            q = q.Where(l => l.CompCode == comp || l.CompCode == null);

        // Only apply the user filter when we have an authenticated user — falling
        // back to no filter would be a wider grant than the legacy screen showed.
        if (!string.IsNullOrWhiteSpace(uid))
        {
            var granted = _db.AdmUserLocations.Where(u => u.UserId == uid).Select(u => u.LocnCode);
            q = q.Where(l => granted.Contains(l.LocnCode));
        }

        var rows = await q
            .Where(l => l.FrzFlag == null || l.FrzFlag != "Y")
            .OrderBy(l => l.LocnCode)
            .Select(l => new { locnCode = l.LocnCode, locnName = l.LocnName })
            .ToListAsync(ct);
        return Ok(rows);
    }

    // ── "Ref From" options for a txn code (OM_TXN_HARDLINK joined to OM_TXN_TYPE).
    //    Returns the transaction types this document may reference from. ──
    [HttpGet("ref-from")]
    public async Task<IActionResult> RefFrom([FromQuery] string txnCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");
        var txn = txnCode.Trim().ToUpperInvariant();

        // Left join to OM_TXN_TYPE for the description (the SQL used a correlated subquery).
        var rows = await (
            from h in _db.OmTxnHardlinks
            where h.TxnhTxnCode == txn
            join t in _db.OmTxnTypes on h.TxnhTtCode equals t.TtCode into tt
            from t in tt.DefaultIfEmpty()
            orderby h.TxnhTtCode
            select new { code = h.TxnhTtCode, desc = t != null ? t.TtDesc : null })
            .ToListAsync(ct);

        return Ok(rows.Select(r => new { code = r.code, label = string.IsNullOrWhiteSpace(r.desc) ? r.code : r.desc }));
    }

    // ── "Ref Code" options: OM_TXN_HARDLINK rows for (this txn code, chosen Ref From
    //    type), joined to OM_TXN_TYPE for the description. ──
    [HttpGet("ref-codes")]
    public async Task<IActionResult> RefCodes([FromQuery] string txnCode, [FromQuery] string refType, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode) || string.IsNullOrWhiteSpace(refType))
            return Ok(System.Array.Empty<object>());
        var txn = txnCode.Trim().ToUpperInvariant();
        var refT = refType.Trim().ToUpperInvariant();

        var rows = await (
            from h in _db.OmTxnHardlinks
            join t in _db.OmTxnTypes on h.TxnhTtCode equals t.TtCode
            where h.TxnhTxnCode == txn && h.TxnhTtCode == refT
            orderby h.TxnhTtCode
            select new { code = h.TxnhTtCode, name = t.TtDesc })
            .ToListAsync(ct);

        return Ok(rows.Select(r => new { code = r.code, label = string.IsNullOrWhiteSpace(r.name) ? r.code : r.name }));
    }

    // ── "Ref No." options: pending Sales Order documents (any remaining un-invoiced
    //    line qty) for the chosen Ref Code, scoped to the caller's company. The
    //    payload carries the SO header fields the client needs to auto-populate
    //    the invoice form on selection. ──
    [HttpGet("ref-nos")]
    public async Task<IActionResult> RefNos([FromQuery] string refCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(refCode)) return Ok(System.Array.Empty<object>());
        var comp = _currentUser.CompCode ?? "";
        var txn = refCode.Trim().ToUpperInvariant();

        // Grouped-MAX lookups: one term code / one currency per customer.
        var termByCust = _db.OmCustPaymentTerms
            .GroupBy(t => t.CptCustCode)
            .Select(g => new { Cust = g.Key, TermCode = g.Max(x => x.CptTermCode) });
        var currBySub = _db.FmSubCurrs
            .Where(s => s.ScurrSubAcntCode != null)
            .GroupBy(s => s.ScurrSubAcntCode!)
            .Select(g => new { Sub = g.Key, CurrCode = g.Max(x => x.ScurrCurrCode) });

        var rows = await (
            from soh in _db.OtSoHeads.AsNoTracking()
            where soh.SohTxnCode == txn
               && soh.SohCompCode == comp
               && _db.OtSoItems.Any(soi =>
                    soi.SoiSohSysId == soh.SohSysId
                    && (soi.SoiQtyBu - (soi.SoiDniQtyBu + soi.SoiInviQtyBu)) > 0)
            join cpt in termByCust on soh.SohCustCode equals cpt.Cust
            join sc in currBySub on soh.SohCustCode equals sc.Sub
            join sm in _db.OmSalesmen on soh.SohSmCode equals sm.SmCode
            orderby soh.SohDt descending
            select new RefNoRow
            {
                SysId = soh.SohSysId,
                No = soh.SohNo,
                Dt = soh.SohDt,
                CustCode = soh.SohCustCode,
                CustName = soh.SohCustName,
                LocnCode = soh.SohLocnCode,
                TermCode = cpt.TermCode,
                CurrCode = sc.CurrCode,
                LpoNo = soh.SohLpoNo,
                SmCode = soh.SohSmCode,
                SmName = sm.SmName,
                DelDt = soh.SohDelDt,
            }
        ).ToListAsync(ct);
        return Ok(rows);
    }

    // ── Full Sales Order (header + items) for populating the invoice form when a
    //    Ref No is picked. Delegates to the SO controller's shape by reading the
    //    same tables — kept local so this feature has no cross-controller wiring. ──
    [HttpGet("ref-nos/{sysId:long}")]
    public async Task<IActionResult> RefNoDetail(long sysId, CancellationToken ct)
    {
        var h = await _db.OtSoHeads.FirstOrDefaultAsync(x => x.SohSysId == sysId, ct);
        if (h is null) return NotFound();

        // Only expose lines with pull-remaining qty > 0 — the DB trigger keeps
        // SOI_INVI_QTY_BU in sync with invoice lines that carry INVI_SOI_SYS_ID,
        // so once a line is fully pulled it drops out of this list. Matches the
        // same EXISTS predicate the /ref-nos list uses.
        var itemRows = await _db.OtSoItems
            .Where(i => i.SoiSohSysId == sysId
                && (i.SoiQtyBu - i.SoiDniQtyBu - i.SoiInviQtyBu) > 0)
            .OrderBy(i => i.SoiSlNo)
            .Select(i => new
            {
                i.SoiSysId, i.SoiItemCode, i.SoiUomCode, i.SoiQty, i.SoiQtyLs,
                i.SoiRate, i.SoiDiscPerc, i.SoiFocFlag, i.SoiItemDesc1,
                i.SoiQtyBu, i.SoiDniQtyBu, i.SoiInviQtyBu,
            })
            .ToListAsync(ct);

        // Per-line tax: reuse the ERP tax function via the same signature the SO
        // screen uses ('I' / 'INV'). Runs one round trip per item; SO grids are
        // small so this stays cheap. The result is only for display in the pull
        // modal — the invoice's own tax pipeline runs again on Save Items.
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        const string taxSql = @"SELECT NVL(TIDS_TAX_CALCULATE(
            :CustCode, NULL, :SohSysId, 'I', 'INSERT', 'INV', :TxnCode, :ItemCode,
            :QtyBu, :ValWithoutDisc, :DiscVal, :FcVal, 0, 0, :CrUid, :RefFrom,
            :RefSysId, :SoiSysId, :CompCode, :Dt, :CurrCode, :ExgeRate), 0) FROM DUAL";

        var items = new List<object>();
        foreach (var i in itemRows)
        {
            // Remaining = ordered - already-delivered - already-invoiced. This is
            // the qty the user is allowed to pull now. The tax preview scales
            // with this so the modal shows the right value up front.
            var remaining = i.SoiQtyBu - i.SoiDniQtyBu - i.SoiInviQtyBu;
            var qty = remaining;
            var rate = i.SoiRate;
            var gross = qty * rate;
            var discVal = Math.Round(gross * (i.SoiDiscPerc) / 100m, 3);
            var lineVal = gross - discVal;
            decimal taxVal = 0m;
            try
            {
                var v = await _sql.ExecuteScalarAsync<decimal?>(taxSql, new
                {
                    CustCode = h.SohCustCode ?? "",
                    SohSysId = sysId,
                    TxnCode = h.SohTxnCode ?? "SO",
                    ItemCode = i.SoiItemCode ?? "",
                    QtyBu = qty,
                    ValWithoutDisc = gross,
                    DiscVal = discVal,
                    FcVal = lineVal,
                    CrUid = uid,
                    RefFrom = string.IsNullOrWhiteSpace(h.SohRefFrom) ? "D" : h.SohRefFrom!,
                    RefSysId = 0,
                    SoiSysId = 0,
                    CompCode = h.SohCompCode ?? "",
                    Dt = h.SohDt,
                    CurrCode = h.SohCurrCode ?? "",
                    ExgeRate = h.SohExgeRate,
                }, ct);
                taxVal = Math.Round(v ?? 0m, 3);
            }
            catch { /* tax fn failure on one line → 0; other lines still show */ }
            items.Add(new
            {
                sysId = i.SoiSysId, itemCode = i.SoiItemCode, uomCode = i.SoiUomCode,
                // `qty` returned to the client is the remaining pull-eligible qty;
                // the modal seeds the editable Qty from this and caps input to it.
                qty, qtyLs = i.SoiQtyLs, rate,
                discPerc = i.SoiDiscPerc, foc = i.SoiFocFlag == "Y", desc = i.SoiItemDesc1,
                taxVal,
                remainingQty = remaining,
                orderedQty = i.SoiQtyBu,
            });
        }

        return Ok(new
        {
            header = new
            {
                sysId = h.SohSysId, no = h.SohNo, date = h.SohDt,
                custCode = h.SohCustCode, custName = h.SohCustName,
                custPhone = h.SohCustPhonNo == null ? null : h.SohCustPhonNo.ToString(),
                custAdd1 = h.SohCustAdd1, custAdd2 = h.SohCustAdd2, custAdd3 = h.SohCustAdd3,
                custCouCode = h.SohCustCouCode, custCitCode = h.SohCustCitCode, custAreCode = h.SohCustAreCode,
                delAdd1 = h.SohDelAdd1, delAdd2 = h.SohDelAdd2, delAdd3 = h.SohDelAdd3,
                locnCode = h.SohLocnCode, currCode = h.SohCurrCode, divnCode = h.SohDivnCode,
                smCode = h.SohSmCode, termCode = h.SohTermCode, exgeRate = h.SohExgeRate,
                lpoNo = h.SohLpoNo, lpoDt = h.SohLpoDt, delDt = h.SohDelDt,
                lcNo = h.SohLcNo, remark = h.SohRemark,
            },
            items,
        });
    }

    // ── Item search for the invoice item grid. Returns code, name and available
    //    stock (OM_ITEM + OS_LOCN_CURR_STK), scoped to the caller's company and the
    //    given location. `term` matches against code or name. ──
    [HttpGet("items")]
    public async Task<IActionResult> Items([FromQuery] string? term, [FromQuery] string? locn, CancellationToken ct)
    {
        var comp = _currentUser.CompCode ?? "";
        var loc = locn ?? "";
        var t = (term ?? "").Trim().ToUpperInvariant();

        // Stock rows for THIS company + location only. The view is one row per
        // company/location/item, so a left join on item yields at most one.
        var stockAtLoc = _db.OsLocnCurrStks
            .Where(s => s.LcsCompCode == comp && s.LcsLocnCode == loc);

        var rows = await (
            from i in _db.OmItems
            where i.ItemCategory != "1" && i.ItemFrzFlag == "N"
                  && (i.ItemCode + " " + (i.ItemName ?? "")).ToUpper().Contains(t)
            join s in stockAtLoc on i.ItemCode equals s.LcsItemCode into ss
            from s in ss.DefaultIfEmpty()
            // Service items ('2') always show (stock 100); stocked items only when the
            // computed available quantity at this location is positive. Keyless entities
            // can't be compared with != null, so test a column (LcsItemCode) instead —
            // it is NULL exactly when the left join found no stock row.
            where i.ItemCategory == "2"
                  || (s.LcsItemCode != null && s.LcsStkQtyBu + s.LcsRcvdQtyBu - s.LcsIssdQtyBu - s.LcsResvQtyBu > 0)
            orderby i.ItemCode
            select new
            {
                itemCode = i.ItemCode,
                itemName = i.ItemName,
                uomCode = i.ItemUomCode,
                // MIN barcode per item (was a GROUP BY subquery) as a correlated scalar.
                barCode = _db.OmItemUomBarcodes
                    .Where(x => x.IubItemCode == i.ItemCode)
                    .Min(x => x.IubBarCode),
                stock = i.ItemCategory == "2"
                    ? 100m
                    : (s.LcsItemCode == null ? 0m : s.LcsStkQtyBu + s.LcsRcvdQtyBu - s.LcsIssdQtyBu - s.LcsResvQtyBu),
            })
            .Take(50)
            .ToListAsync(ct);

        return Ok(rows);
    }

    // ── Preview the next document number WITHOUT consuming it. Reads the same
    //    OM_TXN_DOC_RANGE row O_GEN_DOC_NO hands out from, so the new form can show
    //    the number the invoice will get. The real allocation still happens on save
    //    (inside the transaction), so two open forms both previewing the same number
    //    is fine — whoever saves first takes it and the range advances. ──
    [HttpGet("next-no")]
    public async Task<IActionResult> NextNo([FromQuery] string txnCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");
        var comp = _currentUser.CompCode;
        if (string.IsNullOrWhiteSpace(comp)) return Ok(new { no = 0 });

        var txn = txnCode.Trim().ToUpperInvariant();
        var curr = await _db.OmTxnDocRanges
            .Where(x => x.TxndCompCode == comp && x.TxndTxnCode == txn)
            .Select(x => (long?)x.TxndCurrNo)
            .FirstOrDefaultAsync(ct);
        return Ok(new { no = curr ?? 0 });
    }

    // ── LC (base-currency) amount for one foreign amount, via the legacy Oracle
    //    function GET_LC_AMT(txnCode, currCode, fcAmt). Same currency (fc = base) →
    //    returns fcAmount as-is without a DB round trip. The frontend calls this
    //    with fcAmount = 1 to get an effective conversion factor for the summary
    //    panel, then multiplies locally for the four total rows. ──
    [HttpGet("lc-amount")]
    public async Task<IActionResult> LcAmount(
        [FromQuery] string txnCode, [FromQuery] string currCode, [FromQuery] decimal fcAmount,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");
        if (string.IsNullOrWhiteSpace(currCode)) return BadRequest("currCode is required.");

        // GET_LC_AMT is defined in the schema for legacy currency conversion. Signature
        // is (txnCode VARCHAR2, currCode VARCHAR2, fcAmt NUMBER) RETURNS NUMBER.
        var lc = await _sql.ExecuteScalarAsync<decimal?>(
            "SELECT NVL(GET_LC_AMT(:TxnCode, :CurrCode, :FcAmt), :FcAmt) FROM DUAL",
            new { TxnCode = txnCode.Trim().ToUpperInvariant(),
                  CurrCode = currCode.Trim().ToUpperInvariant(),
                  FcAmt = fcAmount }, ct);
        return Ok(new { lcAmount = lc ?? fcAmount });
    }

    // ── Current exchange rate for a currency, from FM_EXCHANGE_RATE where today falls
    //    between CER_EFF_FRM_DT and CER_EFF_TO_DT. Sales invoices use the SELL rate.
    //    Returns 1 when nothing is configured (base currency or missing row) so the
    //    field stays populated instead of blanking out. ──
    [HttpGet("exchange-rate")]
    public async Task<IActionResult> ExchangeRate([FromQuery] string currCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(currCode)) return BadRequest("currCode is required.");
        var cc = currCode.Trim().ToUpperInvariant();
        var today = DateTime.Today;
        var rate = await _db.FmExchangeRates
            .AsNoTracking()
            .Where(x => x.CerCurrCode == cc
                     && x.CerEffFrmDt != null
                     && x.CerEffFrmDt.Value.Date <= today
                     && x.CerEffToDt.Date >= today)
            .OrderByDescending(x => x.CerEffFrmDt)
            .Select(x => (decimal?)x.CerSellExgeRate)
            .FirstOrDefaultAsync(ct);
        return Ok(new { rate = rate ?? 1m });
    }

    // ── List (optionally by txn code, so each sub-menu shows only its own docs) ──
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? txnCode, CancellationToken ct)
    {
        // Client aborts (React StrictMode double-mount, a fast re-navigation, tab
        // close) cascade into an ORA-01013 as EF asks Oracle to cancel — that
        // isn't a server error, it's the request going away. Swallow it here so
        // it doesn't surface as a 500 and doesn't break into the debugger.
        try {
        var comp = _currentUser.CompCode;
        var q = _db.OtInvoiceHeads.AsQueryable();
        if (comp != null) q = q.Where(h => h.InvhCompCode == comp);
        if (!string.IsNullOrWhiteSpace(txnCode)) q = q.Where(h => h.InvhTxnCode == txnCode);

        var rows = await q
            .OrderByDescending(h => h.InvhSysId)
            .Take(500)
            .Select(h => new
            {
                sysId = h.InvhSysId,
                no = h.InvhNo,
                txnCode = h.InvhTxnCode,
                date = h.InvhDt,
                custCode = h.InvhCustCode,
                custName = h.InvhCustName,
                divnCode = h.InvhDivnCode,
                locnCode = h.InvhLocnCode,
                currCode = h.InvhCurrCode,
                docTotal = h.InvhDocTotal,
                totTax = h.InvhTotTax,
                totIncTax = h.InvhTotIncTax,
                aprStatus = h.InvhAprStatus,
                status = h.InvhStatus,
            })
            .ToListAsync(ct);

        // Header InvhTotTax can be stale (older invoices saved before the tax
        // pipeline was wired up). Recompute totTax the same way the item popup
        // does: per line, take max(sum(OT_INVOICE_TAX for that line),
        // INVI_FC_TAX_VAL), then sum those across the invoice.
        var ids = rows.Select(r => r.sysId).ToList();
        var lineRows = await _db.OtInvoiceItems
            .Where(i => ids.Contains(i.InviInvhSysId))
            .Select(i => new { i.InviInvhSysId, i.InviSysId, i.InviFcTaxVal })
            .ToListAsync(ct);
        var taxLineRows = await _db.OtInvoiceTaxes
            .Where(t => ids.Contains(t.InvxInvhSysId) && t.InvxInviSysId != null)
            .Select(t => new { InviSysId = t.InvxInviSysId!.Value, t.InvxTaxVal, t.InvxLcVal })
            .ToListAsync(ct);
        // Some invoices store the tax value in INVX_LC_VAL (local currency)
        // and leave INVX_TAX_VAL = 0; take whichever column is populated.
        var taxByLine = taxLineRows
            .GroupBy(x => x.InviSysId)
            .ToDictionary(g => g.Key, g => g.Sum(x =>
                x.InvxTaxVal > x.InvxLcVal ? x.InvxTaxVal : x.InvxLcVal));
        var taxByHead = lineRows
            .GroupBy(l => l.InviInvhSysId)
            .ToDictionary(g => g.Key, g => g.Sum(l =>
            {
                var breakdown = taxByLine.TryGetValue(l.InviSysId, out var b) ? b : 0m;
                var line = l.InviFcTaxVal ?? 0m;
                return breakdown > line ? breakdown : line;
            }));

        var result = rows.Select(r =>
        {
            var t = taxByHead.TryGetValue(r.sysId, out var v) ? v : r.totTax;
            var net = r.docTotal;
            return new
            {
                r.sysId, r.no, r.txnCode, r.date, r.custCode, r.custName,
                r.divnCode, r.locnCode, r.currCode,
                docTotal = net,
                totTax = t,
                totIncTax = net + t,
                r.aprStatus,
                r.status,
            };
        }).ToList();
        return Ok(result);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { return new EmptyResult(); }
        catch (Oracle.ManagedDataAccess.Client.OracleException ex) when (ex.Number == 1013) { return new EmptyResult(); }
    }

    // ── Single (header + lines + tax) ───────────────────────────────────
    [HttpGet("{sysId:long}")]
    public async Task<IActionResult> Get(long sysId, CancellationToken ct)
    {
        var h = await _db.OtInvoiceHeads.FirstOrDefaultAsync(x => x.InvhSysId == sysId, ct);
        if (h is null) return NotFound();

        // Pull the raw columns first, then shape in memory. The boolean (foc) and the
        // divide-by-zero-guarded tax % don't translate to Oracle SQL — projecting them
        // server-side makes EF emit a bare FALSE literal (ORA-00904).
        var itemRows = await _db.OtInvoiceItems
            .Where(i => i.InviInvhSysId == sysId)
            .OrderBy(i => i.InviSlNo)
            .Select(i => new
            {
                i.InviSysId, i.InviSlNo, i.InviItemCode, i.InviUomCode, i.InviQty, i.InviQtyLs, i.InviRate,
                i.InviDiscPerc, i.InviFcDiscVal, i.InviFcVal, i.InviTaxCode, i.InviFcTaxVal, i.InviFocFlag, i.InviItemDesc1,
                i.InviSoiSysId,
            })
            .ToListAsync(ct);

        var tax = await _db.OtInvoiceTaxes
            .Where(t => t.InvxInvhSysId == sysId)
            .Select(t => new
            {
                sysId = t.InvxSysId, inviSysId = t.InvxInviSysId, taxCode = t.InvxTaxCode,
                taxPerc = t.InvxTaxPerc, taxVal = t.InvxTaxVal, lcVal = t.InvxLcVal,
                taxableAmt = t.InvxTaxableAmt,
            })
            .ToListAsync(ct);

        // Per-line tax = sum of OT_INVOICE_TAX rows for that line. Some invoices
        // store the value in INVX_LC_VAL (local currency) and leave INVX_TAX_VAL
        // at 0, so take whichever column is populated. The header line column
        // INVI_FC_TAX_VAL is only used when the breakdown is missing entirely.
        var taxByLine = tax
            .Where(t => t.inviSysId != null)
            .GroupBy(t => t.inviSysId!.Value)
            .ToDictionary(g => g.Key, g => g.Sum(x =>
                x.taxVal > x.lcVal ? x.taxVal : x.lcVal));

        var items = itemRows.Select(i =>
        {
            decimal lineTax = taxByLine.TryGetValue(i.InviSysId, out var s) ? s : (i.InviFcTaxVal ?? 0);
            return new
            {
                sysId = i.InviSysId, slNo = i.InviSlNo, itemCode = i.InviItemCode,
                uomCode = i.InviUomCode, qty = i.InviQty, qtyLs = i.InviQtyLs, rate = i.InviRate,
                discPerc = i.InviDiscPerc, discVal = i.InviFcDiscVal, fcVal = i.InviFcVal,
                taxCode = i.InviTaxCode, taxVal = lineTax,
                // Reconstruct the entered tax % from the stored line value / tax.
                taxPerc = i.InviFcVal != 0 ? Math.Round(lineTax / i.InviFcVal * 100m, 2) : 0m,
                foc = i.InviFocFlag == "Y", desc = i.InviItemDesc1,
                soiSysId = i.InviSoiSysId,
            };
        }).ToList();

        var printStatus = await _db.OtInvoiceHeads
            .AsNoTracking()
            .Where(x => x.InvhSysId == sysId)
            .Select(x => x.InvhPrintStatus)
            .FirstOrDefaultAsync(ct);

        return Ok(new { header = ToHeaderDto(h, printStatus), items, tax });
    }

    // ── Create (header + lines + tax in one transaction) ────────────────
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] InvoiceDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);

        // TRG_CHECK_INV_DATE (BEFORE INSERT) as FluentValidation — runs on create only.
        var dateResult = await _dateValidator.ValidateAsync(dto, ct);
        if (!dateResult.IsValid)
            return BadRequest(dateResult.Errors[0].ErrorMessage);

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var comp = _currentUser.CompCode ?? dto.CompCode ?? "";
        var now = DateTime.Now;
        var docDt = dto.Date ?? now;

        // TRG_IST_CUST_CHECK (BEFORE INSERT OR UPDATE OF INVH_CUST_CODE) — runs on
        // both paths (see Update).
        var istErr = ValidateIstCustomer(comp, dto.TxnCode, dto.CustCode);
        if (istErr != null) return BadRequest(istErr);

        // OT_INV_COM_ITEM_TRG01 — stock availability. Only runs when items ship
        // with the create; SaveItems runs the same checks on its own path.
        if (dto.Items is { Count: > 0 })
        {
            // Four per-line trigger ports (OT_INVOICE_ITEM_TRG01 FOC + price-list,
            // OT_INV_COM_ITEM_TRG01 stock, OT_INVOICE_ITEM_TRG03 item-group). Run
            // sequentially and short-circuit on the first failure — the shared
            // DbContext is not thread-safe, so parallelism here would surface as
            // Oracle-reader races.
            var focErr = await ValidateFocEligibilityAsync(dto.CustCode, dto.Items, ct);
            if (focErr != null) return BadRequest(focErr);
            var rateErr = await ValidatePriceListRatesAsync(dto.CustCode, dto.DivnCode, dto.Items, ct);
            if (rateErr != null) return BadRequest(rateErr);
            var stkErr = await ValidateStockAvailabilityAsync(comp, dto.LocnCode ?? "", dto.Items, ct);
            if (stkErr != null) return BadRequest(stkErr);
            var itemGrpErr = await ValidateItemGroupForTxnAsync(dto.TxnCode, dto.Items, ct);
            if (itemGrpErr != null) return BadRequest(itemGrpErr);
        }

        // INVH_SYS_ID is allocated from SEQ_OT_INVOICE_HEAD.NEXTVAL in the transaction
        // below (no DB trigger), then the header is inserted with it and any lines that
        // came with the request are built against that id.
        var createCtx = new TaxCtx(
            dto.CustCode ?? "", (dto.TxnCode ?? "INV").Trim().ToUpperInvariant(), comp, dto.CurrCode ?? "",
            dto.ExgeRate ?? 1m, docDt, string.IsNullOrWhiteSpace(dto.RefFrom) ? "DIR" : dto.RefFrom!.Trim().ToUpperInvariant(),
            dto.DivnCode, dto.LocnCode ?? "");

        var head = new OtInvoiceHead
        {
            InvhCompCode = comp,
            InvhDivnCode = dto.DivnCode ?? "",
            InvhTxnCode = (dto.TxnCode ?? "INV").Trim().ToUpperInvariant(),
            InvhNo = 0,                                  // set from O_GEN_DOC_NO on save
            InvhDt = docDt,
            InvhAcntYearMth = new DateTime(docDt.Year, docDt.Month, 1),
            InvhRefFrom = string.IsNullOrWhiteSpace(dto.RefFrom) ? "DIR" : dto.RefFrom!.Trim().ToUpperInvariant(),
            InvhRefTxnCode = Blank(dto.RefTxnCode),
            InvhRefNo = dto.RefNo,
            InvhLocnCode = dto.LocnCode ?? "",
            InvhDelLocnCode = string.IsNullOrWhiteSpace(dto.DelLocnCode) ? (dto.LocnCode ?? "") : dto.DelLocnCode!,
            InvhSmCode = dto.SmCode ?? "",
            InvhCustCode = dto.CustCode ?? "",
            InvhType = string.IsNullOrWhiteSpace(dto.Type) ? "CR" : dto.Type!,
            InvhTermCode = dto.TermCode ?? "",
            InvhCurrCode = dto.CurrCode ?? "",
            InvhExgeRate = dto.ExgeRate ?? 1m,
            InvhDiscPerc = 0,
            InvhFcDiscVal = 0,
            InvhDntofollowFlag = "N",
            InvhAprStatus = "N",                         // starts unapproved
            InvhStatus = null,                           // NULL = unconfirmed/editable (the item trigger
                                                         // OT_INVOICE_ITEM_TRG03 locks on ANY non-null status);
                                                         // PROC_TIDS_OPR_CONFIRM sets it to 2 on confirm
            InvhCinFlag = "N",
            InvhLpoNo = dto.LpoNo,
            InvhLpoDt = dto.LpoDt,
            InvhDelDt = dto.DelDt,
            InvhDeptCode = Blank(dto.DeptCode),
            InvhRemark = dto.Remark,
            // Customer Info tab
            InvhCustName = dto.CustName,
            InvhCustPhone = Blank(dto.CustPhone),
            InvhCustAdd1 = Blank(dto.CustAdd1),
            InvhCustAdd2 = Blank(dto.CustAdd2),
            InvhCustAdd3 = Blank(dto.CustAdd3),
            InvhCustCouCode = Blank(dto.CustCouCode),
            InvhCustCitCode = Blank(dto.CustCitCode),
            InvhCustAreCode = Blank(dto.CustAreCode),
            // Delivery Address Info tab
            InvhDelCustName = Blank(dto.DelCustName),
            InvhDelAdd1 = Blank(dto.DelAdd1),
            InvhDelAdd2 = Blank(dto.DelAdd2),
            InvhDelAdd3 = Blank(dto.DelAdd3),
            InvhDelCouCode = Blank(dto.DelCouCode),
            InvhDelCitCode = Blank(dto.DelCitCode),
            InvhDelAreCode = Blank(dto.DelAreCode),
            InvhDocTotal = 0,           // recomputed below once any lines are added
            InvhTotTax = 0,
            InvhTotIncTax = 0,
            InvhCrDt = now,
            InvhCrUid = uid,
        };

        _db.OtInvoiceHeads.Add(head);

        try
        {
            // One transaction: allocate the document number, insert the header (EF's
            // sequence default assigns INVH_SYS_ID, which EF reads back), then insert
            // any lines and tax that came with the request against the generated id.
            //
            // GenDocNoAsync is called unconditionally — earlier we tried to gate it on
            // WorkflowMode and rely on the native TRG_<txn>_INV_NO to stamp INVH_NO on
            // legacy DBs, but only some txn codes (VSI etc.) actually have that trigger.
            // For every other txn code INVH_NO stayed at 0, and two saves would collide
            // on OT_INVOICE_HEAD_U01 (comp+txn+no unique). Calling it here always gives
            // us a real number; if a native trigger also fires without a
            // WHEN INVH_NO IS NULL guard, it will overwrite with a fresh allocation —
            // one wasted number per save on those txns, but no data-integrity issue.
            // Post-save Reload picks up whichever value the DB actually stored.
            await using var trx = await _db.Database.BeginTransactionAsync(ct);
            head.InvhNo = await _sql.GenDocNoAsync(head.InvhCompCode, head.InvhTxnCode, ct);
            head.InvhSysId = await _sql.ExecuteScalarAsync<long>(
                "SELECT SEQ_OT_INVOICE_HEAD.NEXTVAL FROM dual", ct: ct);
            await _db.SaveChangesAsync(ct);   // inserts the header with the allocated id
            // Reload so head.InvhNo reflects what the DB actually stored — if a native
            // trigger overwrote our allocation, the response returns the true number.
            await _db.Entry(head).ReloadAsync(ct);

            if (dto.Items is { Count: > 0 })
            {
                // Pre-allocate PKs from the sequences (over-allocated tax ids on
                // non-taxed lines just leave gaps, same as the DB trigger would).
                var itemIds = await NextValsAsync("SEQ_OT_INVOICE_ITEM", dto.Items.Count, ct);
                var taxIds = await NextValsAsync("SEQ_OT_INVOICE_TAX", dto.Items.Count, ct);
                var (lines, taxes, net, taxTotal) =
                    await BuildLinesAsync(dto.Items, head.InvhSysId, itemIds, taxIds, createCtx, uid, now, ct);
                _db.OtInvoiceItems.AddRange(lines);
                _db.OtInvoiceTaxes.AddRange(taxes);
                head.InvhDocTotal = net;
                head.InvhTotTax = taxTotal;
                head.InvhTotIncTax = net + taxTotal;
                await _db.SaveChangesAsync(ct);
            }
            await trx.CommitAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            return BadRequest(ex.GetBaseException().Message);
        }
        catch (Exception ex)
        {
            return BadRequest($"Could not save the invoice: {ex.GetBaseException().Message}");
        }

        return Ok(new { sysId = head.InvhSysId, no = head.InvhNo });
    }

    // ── Update header (edit uses the same tabbed form) ──────────────────
    [HttpPut("{sysId:long}")]
    public async Task<IActionResult> Update(long sysId, [FromBody] InvoiceDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);

        var head = await _db.OtInvoiceHeads.FirstOrDefaultAsync(x => x.InvhSysId == sysId, ct);
        if (head is null) return NotFound();

        // TRG_IST_CUST_CHECK — the trigger fires on UPDATE OF INVH_CUST_CODE, so the
        // guard only matters when the incoming customer differs from the stored one.
        // Company + txn come from the persisted row (they are not editable on update).
        var incomingCust = dto.CustCode ?? head.InvhCustCode;
        if (!string.Equals(incomingCust, head.InvhCustCode, StringComparison.OrdinalIgnoreCase))
        {
            var istErr = ValidateIstCustomer(head.InvhCompCode, head.InvhTxnCode, incomingCust);
            if (istErr != null) return BadRequest(istErr);
        }

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var docDt = dto.Date ?? head.InvhDt;

        // Header identity fields are immutable after the invoice is saved —
        // dependent data (items, stock, tax context, referenced SO qty, terms,
        // currency, division scope, salesman assignment, reference document
        // chain) is all keyed on these values. Reject changes with a clear
        // 400 rather than silently ignoring, so a stale UI is not left with a
        // mismatched selection.
        static string? Locked(string label, string? incoming, string current)
            => (!string.IsNullOrWhiteSpace(incoming)
                && !string.Equals(incoming, current, StringComparison.OrdinalIgnoreCase))
                ? $"{label} cannot be changed after the invoice header is saved."
                : null;
        var lockErr = Locked("Division", dto.DivnCode, head.InvhDivnCode ?? "")
                   ?? Locked("Customer", dto.CustCode, head.InvhCustCode ?? "")
                   ?? Locked("Location", dto.LocnCode, head.InvhLocnCode ?? "")
                   ?? Locked("Term", dto.TermCode, head.InvhTermCode ?? "")
                   ?? Locked("Currency", dto.CurrCode, head.InvhCurrCode ?? "")
                   ?? Locked("Salesman", dto.SmCode, head.InvhSmCode ?? "")
                   ?? Locked("Ref From", dto.RefFrom, head.InvhRefFrom ?? "")
                   ?? Locked("Ref Code", dto.RefTxnCode, head.InvhRefTxnCode ?? "");
        if (lockErr != null) return BadRequest(lockErr);
        if (dto.RefNo.HasValue && head.InvhRefNo.HasValue && dto.RefNo.Value != head.InvhRefNo.Value)
            return BadRequest("Ref No cannot be changed after the invoice header is saved.");

        head.InvhDt = docDt;
        head.InvhAcntYearMth = new DateTime(docDt.Year, docDt.Month, 1);
        head.InvhDelLocnCode = string.IsNullOrWhiteSpace(dto.DelLocnCode) ? head.InvhLocnCode : dto.DelLocnCode!;
        head.InvhType = string.IsNullOrWhiteSpace(dto.Type) ? head.InvhType : dto.Type!;
        head.InvhExgeRate = dto.ExgeRate ?? head.InvhExgeRate;
        head.InvhLpoNo = dto.LpoNo;
        head.InvhLpoDt = dto.LpoDt;
        head.InvhDelDt = dto.DelDt;
        head.InvhDeptCode = Blank(dto.DeptCode);
        head.InvhRemark = dto.Remark;
        head.InvhCustName = dto.CustName;
        head.InvhCustPhone = Blank(dto.CustPhone);
        head.InvhCustAdd1 = Blank(dto.CustAdd1);
        head.InvhCustAdd2 = Blank(dto.CustAdd2);
        head.InvhCustAdd3 = Blank(dto.CustAdd3);
        head.InvhCustCouCode = Blank(dto.CustCouCode);
        head.InvhCustCitCode = Blank(dto.CustCitCode);
        head.InvhCustAreCode = Blank(dto.CustAreCode);
        head.InvhDelCustName = Blank(dto.DelCustName);
        head.InvhDelAdd1 = Blank(dto.DelAdd1);
        head.InvhDelAdd2 = Blank(dto.DelAdd2);
        head.InvhDelAdd3 = Blank(dto.DelAdd3);
        head.InvhDelCouCode = Blank(dto.DelCouCode);
        head.InvhDelCitCode = Blank(dto.DelCitCode);
        head.InvhDelAreCode = Blank(dto.DelAreCode);
        head.InvhUpdDt = DateTime.Now;
        head.InvhUpdUid = uid;

        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }

        return Ok(new { sysId = head.InvhSysId, no = head.InvhNo });
    }

    // ── Replace the item grid for an invoice (the two-step add's second step,
    //    and edit's item save). Rewrites OT_INVOICE_ITEM / OT_INVOICE_TAX and
    //    recomputes the header net / tax / inclusive totals. ─────────────────
    [HttpPost("{sysId:long}/items")]
    public async Task<IActionResult> SaveItems(long sysId, [FromBody] InvoiceItemsDto dto, CancellationToken ct)
    {
        var head = await _db.OtInvoiceHeads.FirstOrDefaultAsync(x => x.InvhSysId == sysId, ct);
        if (head is null) return NotFound();

        var err = ValidateItems(dto.Items);
        if (err != null) return BadRequest(err);

        // Diagnostic log of the incoming grid for pulled lines — lets us
        // compare what the browser sent against what the DB actually persists,
        // in case a DB trigger rewrites INVI_QTY based on the linked SO line.
        foreach (var i in dto.Items ?? new List<InvoiceItemDto>())
        {
            if (i.SoiSysId is not null and > 0)
                Console.WriteLine($"[Invoice SaveItems {sysId}] pulled line: item={i.ItemCode} qty={i.Qty} soiSysId={i.SoiSysId}");
        }

        // OT_INVOICE_ITEM_TRG03 (status lock): any non-null INVH_STATUS blocks
        // item changes. Checked first — cheapest and covers the widest case.
        if (head.InvhStatus is not null)
            return BadRequest("Document cannot be Modified after Confirmation");

        // OT_INVOICE_ITEM_TRG03 (print lock): TXNS_VALUES='N' for MODPRNYN + a
        // non-null INVH_PRINT_STATUS blocks item changes.
        var printErr = await ValidatePrintLockAsync(head.InvhTxnCode, sysId, ct);
        if (printErr != null) return BadRequest(printErr);

        // TRG_INV_CONFIRM_CHECK (BEFORE DELETE/INSERT/UPDATE on OT_INVOICE_ITEM):
        // once the invoice has posted to the stock ledger (OS_STK_LEDGER row present
        // for this header + txn code), no more item changes are allowed. The DB
        // trigger raises -20001; we return the same message as a 400.
        // Oracle's EF provider can translate .AnyAsync into a CASE WHEN EXISTS
        // that references FALSE — an unknown identifier on Oracle (ORA-00904).
        // A Select+FirstOrDefault avoids that pattern while doing the same work.
        var confirmedInLedger = await _db.OsStkLedgers
            .AsNoTracking()
            .Where(x => x.SlHSysId == sysId && x.SlTxnCode == head.InvhTxnCode)
            .Select(x => (long?)x.SlSysId)
            .FirstOrDefaultAsync(ct);
        if (confirmedInLedger.HasValue)
            return BadRequest("DOCUMENT ALREADY CONFIRMED CANT ALLOW CHANGES!!");

        // Four per-line trigger ports — sequential (DbContext is not thread-safe).
        // Short-circuit on the first failure.
        var itemGrpErr = await ValidateItemGroupForTxnAsync(head.InvhTxnCode, dto.Items, ct);
        if (itemGrpErr != null) return BadRequest(itemGrpErr);
        var focErr = await ValidateFocEligibilityAsync(head.InvhCustCode, dto.Items, ct);
        if (focErr != null) return BadRequest(focErr);
        var rateErr = await ValidatePriceListRatesAsync(head.InvhCustCode, head.InvhDivnCode, dto.Items, ct);
        if (rateErr != null) return BadRequest(rateErr);
        var stkErr = await ValidateStockAvailabilityAsync(head.InvhCompCode, head.InvhLocnCode ?? "", dto.Items, ct);
        if (stkErr != null) return BadRequest(stkErr);

        // ── SO-pull cap ────────────────────────────────────────────────────
        // For every line carrying INVI_SOI_SYS_ID (i.e. sourced from a Sales
        // Order via Item Pull), enforce that the requested qty does not exceed
        // what remains on that SO line. Trigger keeps SOI_INVI_QTY_BU in sync
        // with pulled invoice qty, so:
        //     available = SOI_QTY_BU − SOI_DNI_QTY_BU − SOI_INVI_QTY_BU
        // The "already claimed by this invoice" portion is added back — the
        // SaveItems flow deletes existing lines first (the trigger unwinds
        // their qty from SOI_INVI_QTY_BU), so an edit that leaves qty
        // unchanged must still be valid. Client-side the modal caps input
        // to `remainingQty`; this is the belt-and-braces guard.
        var incomingBySoi = dto.Items
            .Where(x => x.SoiSysId is not null and > 0 && (x.Qty ?? 0) > 0)
            .GroupBy(x => x.SoiSysId!.Value)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.Qty ?? 0));
        if (incomingBySoi.Count > 0)
        {
            var soiIds = incomingBySoi.Keys.ToList();
            var soRows = await _db.OtSoItems
                .Where(i => soiIds.Contains(i.SoiSysId))
                .Select(i => new { i.SoiSysId, i.SoiQtyBu, i.SoiDniQtyBu, i.SoiInviQtyBu, i.SoiItemCode })
                .ToListAsync(ct);
            // Aggregate in memory — Oracle-friendly, avoids EF's GroupBy
            // translation which had been hanging the SaveItems round trip.
            var priorRows = await _db.OtInvoiceItems
                .Where(i => i.InviInvhSysId == sysId && i.InviSoiSysId != null && soiIds.Contains(i.InviSoiSysId!.Value))
                .Select(i => new { SoiSysId = i.InviSoiSysId!.Value, Qty = i.InviQtyBu })
                .ToListAsync(ct);
            var priorMap = priorRows
                .GroupBy(x => x.SoiSysId)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.Qty));
            foreach (var kv in incomingBySoi)
            {
                var so = soRows.FirstOrDefault(r => r.SoiSysId == kv.Key);
                if (so is null) return BadRequest($"Sales Order line {kv.Key} no longer exists.");
                var alreadyPulledElsewhere = so.SoiInviQtyBu - (priorMap.TryGetValue(kv.Key, out var p) ? p : 0m);
                var available = so.SoiQtyBu - so.SoiDniQtyBu - alreadyPulledElsewhere;
                if (kv.Value > available)
                    return BadRequest(
                        $"Item {so.SoiItemCode}: requested qty {kv.Value} exceeds remaining {available} on Sales Order line.");
            }
        }

        // Diff-check: when the incoming grid exactly matches what is already on
        // disk (line-by-line, by sysId and every write-through field), skip the
        // whole delete/re-insert dance and just echo current totals. This is the
        // common case when the user only edited the header and Save Items is a
        // no-op relative to the last save.
        var existing = await _db.OtInvoiceItems
            .Where(i => i.InviInvhSysId == sysId)
            .OrderBy(i => i.InviSlNo)
            .Select(i => new ItemSnap(
                i.InviSysId, i.InviItemCode, i.InviUomCode, i.InviQty,
                i.InviRate, i.InviDiscPerc, i.InviFcDiscVal, i.InviTaxCode, i.InviFocFlag, i.InviItemDesc1))
            .ToListAsync(ct);
        if (ItemsUnchanged(existing, dto.Items))
        {
            var freshItems = await LoadItemsForClientAsync(sysId, ct);
            return Ok(new {
                sysId,
                docTotal = head.InvhDocTotal,
                totTax = head.InvhTotTax,
                totIncTax = head.InvhTotIncTax,
                items = freshItems,
            });
        }

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;

        try
        {
            // Clear the existing grid, then re-insert from scratch — simplest correct
            // path while sys_ids are MAX+1 rather than sequence-backed. Delete with a
            // set-based statement (not load + RemoveRange): the DB cascade-deletes the
            // OT_INVOICE_TAX children when the OT_INVOICE_ITEM rows go, so EF's own
            // tracked DELETE of those tax rows would hit 0 rows and throw an optimistic-
            // concurrency error ("expected 1, affected 0"). ExecuteDelete has no such
            // row-count assertion and tolerates rows a cascade already removed. Order
            // children-first so it is correct whether or not the cascade FK exists.
            // (The tax value itself does not depend on the item/tax rows: the Oracle tax
            // engine gates VAT on the header's delivery country via FUNC_WP_GINVCOU, so
            // deleting the lines first has no effect on the recomputed per-line tax.)
            await using var trx = await _db.Database.BeginTransactionAsync(ct);

            // Short DB command timeout so a hanging DB trigger surfaces as an
            // error quickly instead of the client spinning for two minutes. If
            // a legitimate long-running proc needs more, we can bump this.
            _db.Database.SetCommandTimeout(TimeSpan.FromSeconds(30));

            // Trigger-less DBs: run PAK_TAX + PROC_OT_INVOICE_ITEM_01 with mode=DELETE
            // for each old item BEFORE we drop the rows, so tax rows and reservation
            // counters unwind cleanly. No-op when the DB has its own triggers.
            if (WorkflowMode)
            {
                var oldItems = await _db.OtInvoiceItems
                    .Where(i => i.InviInvhSysId == sysId)
                    .Select(i => new { i.InviSysId, i.InviItemCode, i.InviQty, i.InviQtyBu,
                        i.InviRate, i.InviFcVal, i.InviFcDiscVal })
                    .ToListAsync(ct);
                var ctx = HeadTaxCtx(head);
                var uidForDel = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
                foreach (var o in oldItems)
                {
                    var gross = o.InviQty * o.InviRate;
                    await CallPakTaxAsync(ctx, sysId, o.InviSysId, o.InviItemCode,
                        o.InviQtyBu, gross, o.InviFcDiscVal, o.InviFcVal, uidForDel, "DELETE", ct);
                    await CallProcInvoiceItem01Async(
                        oldInvhSysId: sysId, oldItemCode: o.InviItemCode, oldQtyBu: o.InviQtyBu,
                        newInvhSysId: null, newItemCode: null, newQtyBu: 0,
                        mode: "DELETE", ct);
                }
            }

            await _db.OtInvoiceTaxes.Where(t => t.InvxInvhSysId == sysId).ExecuteDeleteAsync(ct);
            await _db.OtInvoiceItems.Where(i => i.InviInvhSysId == sysId).ExecuteDeleteAsync(ct);

            var itemIds = await NextValsAsync("SEQ_OT_INVOICE_ITEM", dto.Items.Count, ct);
            var taxIds = await NextValsAsync("SEQ_OT_INVOICE_TAX", dto.Items.Count, ct);
            var (lines, taxes, net, taxTotal) =
                await BuildLinesAsync(dto.Items, sysId, itemIds, taxIds, HeadTaxCtx(head), uid, now, ct);

            _db.OtInvoiceItems.AddRange(lines);
            _db.OtInvoiceTaxes.AddRange(taxes);
            head.InvhDocTotal = net;
            head.InvhTotTax = taxTotal;
            head.InvhTotIncTax = net + taxTotal;
            head.InvhUpdDt = now;
            head.InvhUpdUid = uid;

            await _db.SaveChangesAsync(ct);
            await trx.CommitAsync(ct);

            // Return the refreshed grid alongside the totals so the client can
            // refresh its tax-toggle keys without a separate fetchInvoice call.
            var freshItems = await LoadItemsForClientAsync(sysId, ct);
            return Ok(new {
                sysId,
                docTotal = net,
                totTax = taxTotal,
                totIncTax = net + taxTotal,
                items = freshItems,
            });
        }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }
    }

    // Load the saved item grid shaped the way the client's InvItem interface
    // expects. Two-step projection — the boolean (foc) and the divide-by-zero-
    // guarded taxPerc don't translate to Oracle SQL (EF emits a bare FALSE
    // literal → ORA-00904), so raw columns come from the DB and the shape is
    // built in memory. Matches the fetchInvoice endpoint's approach.
    private async Task<List<object>> LoadItemsForClientAsync(long sysId, CancellationToken ct)
    {
        var rows = await _db.OtInvoiceItems
            .Where(i => i.InviInvhSysId == sysId)
            .OrderBy(i => i.InviSlNo)
            .Select(i => new {
                i.InviSysId, i.InviItemCode, i.InviUomCode, i.InviQty, i.InviQtyLs, i.InviRate,
                i.InviDiscPerc, i.InviFcDiscVal, i.InviFcVal, i.InviTaxCode, i.InviFcTaxVal,
                i.InviFocFlag, i.InviItemDesc1, i.InviSoiSysId,
            })
            .ToListAsync(ct);

        // Prefer the sum of OT_INVOICE_TAX rows over INVI_FC_TAX_VAL for display
        // — same reasoning as fetchInvoice: the tax rows are authoritative and
        // survive stale line-level values written by pre-fix saves. Aggregate
        // in memory to avoid EF's server-side GroupBy translation on Oracle,
        // which was hanging SaveItems.
        var taxRows = await _db.OtInvoiceTaxes
            .Where(t => t.InvxInvhSysId == sysId && t.InvxInviSysId != null)
            .Select(t => new { InviSysId = t.InvxInviSysId!.Value, t.InvxTaxVal, t.InvxLcVal })
            .ToListAsync(ct);
        var taxLookup = taxRows
            .GroupBy(x => x.InviSysId)
            .ToDictionary(g => g.Key, g => g.Sum(x =>
                x.InvxTaxVal > x.InvxLcVal ? x.InvxTaxVal : x.InvxLcVal));

        return rows.Select(i =>
        {
            decimal lineTax = taxLookup.TryGetValue(i.InviSysId, out var s) ? s : (i.InviFcTaxVal ?? 0);
            return (object)new {
                sysId = i.InviSysId,
                itemCode = i.InviItemCode,
                uomCode = i.InviUomCode,
                qty = i.InviQty,
                qtyLs = i.InviQtyLs,
                rate = i.InviRate,
                foc = i.InviFocFlag == "Y",
                desc = i.InviItemDesc1,
                discPerc = i.InviDiscPerc,
                discVal = i.InviFcDiscVal,
                taxCode = i.InviTaxCode,
                taxPerc = i.InviFcVal != 0 ? Math.Round(lineTax / i.InviFcVal * 100m, 2) : 0m,
                taxVal = lineTax,
                soiSysId = i.InviSoiSysId,
            };
        }).ToList();
    }

    // Projection used by SaveItems' diff-check. Only the columns SaveItems writes
    // are included, so a cosmetic-only edit still counts as unchanged.
    private sealed record ItemSnap(
        long InviSysId, string InviItemCode, string InviUomCode, decimal InviQty,
        decimal InviRate, decimal InviDiscPerc, decimal InviFcDiscVal, string? InviTaxCode,
        string? InviFocFlag, string? InviItemDesc1);

    // Line-by-line equality between what's already saved and the payload. Order
    // matters (matches how the grid is stored + re-inserted).
    private static bool ItemsUnchanged(List<ItemSnap> existing, List<InvoiceItemDto> incoming)
    {
        if (existing.Count != incoming.Count) return false;
        for (int i = 0; i < existing.Count; i++)
        {
            var e = existing[i];
            var n = incoming[i];
            if (n.SysId != e.InviSysId) return false;
            if (!string.Equals(e.InviItemCode ?? "", n.ItemCode ?? "", StringComparison.Ordinal)) return false;
            if (!string.Equals(e.InviUomCode ?? "", n.UomCode ?? "", StringComparison.Ordinal)) return false;
            if (e.InviQty != (n.Qty ?? 0)) return false;
            if (e.InviRate != (n.Rate ?? 0)) return false;
            if (e.InviDiscPerc != (n.DiscPerc ?? 0)) return false;
            var nDiscVal = n.DiscVal.HasValue && n.DiscVal.Value > 0
                ? Math.Round(n.DiscVal.Value, 3)
                : Math.Round((n.Qty ?? 0) * (n.Rate ?? 0) * (n.DiscPerc ?? 0) / 100m, 3);
            if (e.InviFcDiscVal != nDiscVal) return false;
            if (!string.Equals(e.InviTaxCode ?? "", n.TaxCode ?? "", StringComparison.Ordinal)) return false;
            if ((e.InviFocFlag == "Y") != (n.Foc == true)) return false;
            var eDesc = e.InviItemDesc1 ?? "";
            var nDesc = string.IsNullOrWhiteSpace(n.Desc) ? "0" : n.Desc!;
            if (!string.Equals(eDesc, nDesc, StringComparison.Ordinal)) return false;
        }
        return true;
    }

    // ── Tax breakdown (OT_INVOICE_TAX rows) for one invoice line. ──
    [HttpGet("{sysId:long}/lines/{inviSysId:long}/tax")]
    public async Task<IActionResult> LineTax(long sysId, long inviSysId, CancellationToken ct)
    {
        var rows = await _db.OtInvoiceTaxes
            .Where(t => t.InvxInvhSysId == sysId && t.InvxInviSysId == inviSysId)
            .OrderBy(t => t.InvxSysId)
            .Select(t => new
            {
                sysId = t.InvxSysId,
                type = t.InvxType,
                taxCode = t.InvxTaxCode,
                taxPerc = t.InvxTaxPerc,
                taxVal = t.InvxTaxVal,
                lcVal = t.InvxLcVal,
                taxableAmt = t.InvxTaxableAmt,
                mainAcnt = t.InvxMainAcntCode,
                subAcnt = t.InvxSubAcntCode,
                afterDisc = t.InvxTaxAfterDisc,
            })
            .ToListAsync(ct);
        return Ok(rows);
    }

    // ── Confirm an invoice: runs the legacy PL/SQL PROC_TIDS_OPR_CONFIRM, which posts
    //    stock and sets INVH_STATUS = 2. Idempotent-ish: if already confirmed, no-op. ──
    [HttpPost("{sysId:long}/confirm")]
    public async Task<IActionResult> Confirm(long sysId, CancellationToken ct)
    {
        var head = await _db.OtInvoiceHeads
            .Where(x => x.InvhSysId == sysId)
            .Select(x => new { x.InvhTxnCode, x.InvhStatus })
            .FirstOrDefaultAsync(ct);
        if (head is null) return NotFound();
        if (head.InvhStatus == 2) return Ok(new { status = 2, message = "Already confirmed." });

        try
        {
            // The procedure manages its own commit (legacy confirm/posting routine).
            await _sql.ExecuteAsync(
                "BEGIN PROC_TIDS_OPR_CONFIRM(:TranCode, :SysId); END;",
                new { TranCode = head.InvhTxnCode, SysId = sysId }, ct);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.GetBaseException().Message);
        }

        var status = await _db.OtInvoiceHeads
            .Where(x => x.InvhSysId == sysId).Select(x => x.InvhStatus).FirstOrDefaultAsync(ct);
        return Ok(new { status });
    }

    // Build item + tax rows and the running net / tax totals. Shared by Create
    // and SaveItems. An empty list yields no rows and zero totals. The per-line tax
    // is computed by the Oracle function TIDS_TAX_CALCULATE (see CalcLineTaxAsync),
    // not from a user-entered tax % — the ERP owns the tax rules per item/customer.
    //
    // itemIds / taxIds are pre-allocated from SEQ_OT_INVOICE_ITEM / SEQ_OT_INVOICE_TAX
    // by the caller (one round trip each via NextValsAsync). Race-safe replacement
    // for the previous MAX+1 pattern, and independent of the DB's own increment
    // triggers — see TRG_INV_ITEM_INCRE.
    private async Task<(List<OtInvoiceItem> lines, List<OtInvoiceTax> taxes, decimal net, decimal taxTotal)>
        BuildLinesAsync(List<InvoiceItemDto> items, long headSysId, Queue<long> itemIds, Queue<long> taxIds,
                        TaxCtx ctx, string uid, DateTime now, CancellationToken ct)
    {
        decimal net = 0, taxTotal = 0;
        var lines = new List<OtInvoiceItem>();
        var taxes = new List<OtInvoiceTax>();
        int sl = 1;

        foreach (var it in items ?? new List<InvoiceItemDto>())
        {
            var qty = it.Qty ?? 0;
            var qtyLs = it.QtyLs ?? 0;
            var rate = it.Rate ?? 0;
            var discPerc = it.DiscPerc ?? 0;
            var taxPerc = it.TaxPerc ?? 0;
            // Gross MUST come from PROC_CALC_VALUE — trigger OT_INVOICE_ITEM_TRG03
            // recomputes it there and rejects INVI_FC_VAL if it disagrees.
            var gross = Math.Round(await CalcLineValueAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, rate, ct), 3);
            // If the user typed Disc Val directly, honour it verbatim and leave
            // Disc % at whatever they entered (usually 0) — no back-calculation.
            var discVal = it.DiscVal.HasValue && it.DiscVal.Value > 0
                ? Math.Round(it.DiscVal.Value, 3)
                : Math.Round(gross * discPerc / 100m, 3);
            var lineVal = gross - discVal;               // net of the line discount
            // Base-unit qty via the legacy Oracle helper FN_GET_QTY_BU. Stored on
            // the row (INVI_QTY_BU) and used for the tax function's P_QTY_BU so
            // both agree. Falls back to the raw qty if the helper returns null.
            var qtyBu = await GetQtyBuAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, ct);
            // Trust the client's tax when it fetched one during editing — same
            // TIDS_TAX_CALCULATE function, computed under the same header context —
            // and only fall back to the DB round-trip when it did not.
            var lineTax = it.TaxVal.HasValue
                ? Math.Round(it.TaxVal.Value, 3)
                : Math.Round(
                    await CalcLineTaxAsync(ctx, headSysId, it.ItemCode ?? "", qtyBu, gross, discVal, lineVal, uid, ct), 3);
            net += lineVal;
            taxTotal += lineTax;

            var lineSysId = itemIds.Dequeue();
            lines.Add(new OtInvoiceItem
            {
                InviSysId = lineSysId,
                InviInvhSysId = headSysId,
                // Header denormalisation — matches OT_INV_ITEM_UPD_LOCDT_TRG01.
                InviCompCode = ctx.CompCode,
                InviLocnCode = ctx.LocnCode,
                InviDt = ctx.Dt,
                InviItemCode = it.ItemCode ?? "",
                InviUomCode = it.UomCode ?? "",
                InviQty = qty,
                InviQtyLs = qtyLs,
                InviQtyBu = qtyBu,
                InviResvUtilQtyBu = 0,
                InviRate = rate,
                InviDiscPerc = discPerc,
                InviFcDiscVal = discVal,
                InviFcVal = lineVal,
                InviFocFlag = it.Foc == true ? "Y" : "N",
                InviDniQtyBu = 0,
                InviCsriQtyBu = 0,
                InviUpdStkFlag = "Y",
                InviItemDesc1 = string.IsNullOrWhiteSpace(it.Desc) ? "0" : it.Desc!,
                InviFocVal = 0,
                InviFocRate = 0,
                InviTaxCode = string.IsNullOrWhiteSpace(it.TaxCode) ? null : it.TaxCode,
                InviFcTaxVal = lineTax,
                InviLcTaxVal = lineTax,
                InviFcValIncTax = lineVal + lineTax,
                InviSlNo = sl++,
                // Traceability back to the source SO line when Item Pull sourced
                // this row. NULL for direct-entry / non-pulled lines.
                InviSoiSysId = it.SoiSysId,
                InviCrDt = now,
                InviCrUid = uid,
            });

            if (taxPerc > 0 && !string.IsNullOrWhiteSpace(it.TaxCode))
            {
                taxes.Add(new OtInvoiceTax
                {
                    InvxSysId = taxIds.Dequeue(),
                    InvxType = "I",
                    InvxInvhSysId = headSysId,
                    InvxInviSysId = lineSysId,
                    InvxTaxCode = it.TaxCode!,
                    InvxTaxPerc = taxPerc,
                    InvxTaxVal = lineTax,
                    InvxTaxAfterDisc = "Y",
                    InvxLcVal = lineTax,
                    InvxMainAcntCode = TaxMainAcntPlaceholder,   // TODO: real tax GL account
                    InvxDivnCode = ctx.DivnCode,
                    InvxTaxableAmt = lineVal,
                    InvxRevYn = "N",
                    InvxCrDt = now,
                    InvxCrUid = uid,
                });
            }

            // Trigger-less DBs: invoke the same procedures the DB triggers would.
            // No-op on legacy DBs (WorkflowMode = false) so we don't double-fire.
            await CallPakTaxAsync(ctx, headSysId, lineSysId, it.ItemCode ?? "",
                qty, gross, discVal, lineVal, uid, "INSERT", ct);
            await CallProcInvoiceItem01Async(
                oldInvhSysId: null, oldItemCode: null, oldQtyBu: 0,
                newInvhSysId: headSysId, newItemCode: it.ItemCode, newQtyBu: qty,
                mode: "INSERT", ct);
        }

        return (lines, taxes, net, taxTotal);
    }

    // Header context the tax function needs, plus the three header columns the
    // legacy trigger OT_INV_ITEM_UPD_LOCDT_TRG01 denormalizes onto item rows
    // (INVI_COMP_CODE / INVI_LOCN_CODE / INVI_DT). Carrying LocnCode here lets
    // BuildLinesAsync stamp the item row without a second header lookup.
    private readonly record struct TaxCtx(
        string CustCode, string TxnCode, string CompCode, string CurrCode,
        decimal ExgeRate, DateTime Dt, string RefFrom, string? DivnCode, string LocnCode);

    // OT_WP_TAX_INV port. The legacy trigger fires BEFORE each item change and calls
    // PAK_TAX.proc_calc_tax to write / update / delete OT_INVOICE_TAX rows. On a
    // trigger-less DB the same procedure exists in the schema, so the app calls it
    // directly here — gated on WorkflowMode so legacy DBs (native trigger present)
    // don't double-fire. Ref/SO links are 0 for direct entry.
    private async Task CallPakTaxAsync(TaxCtx ctx, long invhSysId, long inviSysId,
        string itemCode, decimal qtyBu, decimal fcValWithoutDisc, decimal fcDiscVal,
        decimal fcVal, string uid, string mode, CancellationToken ct)
    {
        if (!WorkflowMode) return;
        const string sql = @"BEGIN PAK_TAX.proc_calc_tax(
            :CustCode, NULL, :InvhSysId, :InviSysId, 'I', :Mode, 'INV', :TxnCode,
            :ItemCode, :QtyBu, :ValWithoutDisc, :DiscVal, :FcVal, 0, 0, :CrUid,
            :RefFrom, :RefSysId, :SoiSysId, :CompCode, :Dt, :CurrCode, :ExgeRate);
        END;";
        await _sql.ExecuteAsync(sql, new
        {
            ctx.CustCode, InvhSysId = invhSysId, InviSysId = inviSysId,
            Mode = mode, ctx.TxnCode, ItemCode = itemCode, QtyBu = qtyBu,
            ValWithoutDisc = fcValWithoutDisc, DiscVal = fcDiscVal, FcVal = fcVal,
            CrUid = uid, ctx.RefFrom, RefSysId = 0, SoiSysId = 0,
            ctx.CompCode, ctx.Dt, ctx.CurrCode, ctx.ExgeRate,
        }, ct);
    }

    // OT_INVOICE_ITEM_TRG01 side-effect port. When INVI_QTY_BU changes the trigger
    // calls PROC_OT_INVOICE_ITEM_01 with OLD + NEW values and a mode, to keep the
    // referenced SO / DN reservation counters in step. Gated on WorkflowMode so
    // legacy DBs don't double-fire. Passing 0 for the SOI / DNI ids matches the
    // app's current direct-entry flow (SO / DN linkage is not exposed on the DTO).
    private async Task CallProcInvoiceItem01Async(
        long? oldInvhSysId, string? oldItemCode, decimal oldQtyBu,
        long? newInvhSysId, string? newItemCode, decimal newQtyBu,
        string mode, CancellationToken ct)
    {
        if (!WorkflowMode) return;
        // Skip when qty_bu did not actually change (matches the trigger's guard).
        if (oldQtyBu == newQtyBu) return;
        const string sql = @"BEGIN PROC_OT_INVOICE_ITEM_01(
            :OldInvhSysId, 0, 0, :OldItemCode, :OldQtyBu, 0, 0,
            :NewInvhSysId, 0, 0, :NewItemCode, :NewQtyBu, 0, 0,
            :Mode);
        END;";
        await _sql.ExecuteAsync(sql, new
        {
            OldInvhSysId = oldInvhSysId ?? 0L,
            OldItemCode = oldItemCode ?? "",
            OldQtyBu = oldQtyBu,
            NewInvhSysId = newInvhSysId ?? 0L,
            NewItemCode = newItemCode ?? "",
            NewQtyBu = newQtyBu,
            Mode = mode,
        }, ct);
    }

    // Pre-discount line value in local currency via PROC_CALC_VALUE — the same
    // routine trigger OT_INVOICE_ITEM_TRG03 uses to validate INVI_FC_VAL on save.
    // We MUST call it too, otherwise the trigger's arithmetic (which folds in
    // loose-qty and UOM conversion) disagrees with our naive qty*rate and the
    // save fails with ORA-20003 "Item Row Net Value not Matching". Falls back
    // to qty*rate only when the routine is unavailable.
    private async Task<decimal> CalcLineValueAsync(string itemCode, string uomCode, decimal qty, decimal qtyLs, decimal rate, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(itemCode) || string.IsNullOrWhiteSpace(uomCode)) return qty * rate;
        try
        {
            var conn = _db.Database.GetDbConnection();
            var weOpened = conn.State != System.Data.ConnectionState.Open;
            if (weOpened) await _db.Database.OpenConnectionAsync(ct);
            try
            {
                var tx = _db.Database.CurrentTransaction?.GetDbTransaction();
                var p = new DynamicParameters();
                p.Add("ItemCode", itemCode);
                p.Add("UomCode", uomCode);
                p.Add("Qty", qty);
                p.Add("QtyLs", qtyLs);
                p.Add("Rate", rate);
                p.Add("Result", dbType: DbType.Decimal, direction: ParameterDirection.Output);
                await conn.ExecuteAsync(new CommandDefinition(
                    "BEGIN PROC_CALC_VALUE(:ItemCode, :UomCode, :Qty, :QtyLs, :Rate, :Result); END;",
                    p, transaction: tx, cancellationToken: ct));
                return p.Get<decimal?>("Result") ?? (qty * rate);
            }
            finally
            {
                if (weOpened) await _db.Database.CloseConnectionAsync();
            }
        }
        catch { return qty * rate; }
    }

    // Base-unit quantity for one line via the Oracle helper FN_GET_QTY_BU
    // (P_ITEM_CODE, P_UOM_CODE, P_QTY, P_QTY_LS). Falls back to the raw qty when
    // the helper returns null so a missing UOM mapping never zeroes the row.
    private async Task<decimal> GetQtyBuAsync(string itemCode, string uomCode, decimal qty, decimal qtyLs, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(itemCode) || string.IsNullOrWhiteSpace(uomCode)) return qty;
        try
        {
            var v = await _sql.ExecuteScalarAsync<decimal?>(
                "SELECT FN_GET_QTY_BU(:ItemCode, :UomCode, :Qty, :QtyLs) FROM DUAL",
                new { ItemCode = itemCode, UomCode = uomCode, Qty = qty, QtyLs = qtyLs }, ct);
            return v ?? qty;
        }
        catch { return qty; }
    }

    // Call the legacy Oracle function TIDS_TAX_CALCULATE for one line. It returns the
    // tax VALUE (0 when the item/customer has no applicable tax), so the caller never
    // needs a tax %. Ref/SO links are 0 for direct entry.
    private async Task<decimal> CalcLineTaxAsync(TaxCtx ctx, long invhSysId, string itemCode,
        decimal qtyBu, decimal fcValWithoutDisc, decimal fcDiscVal, decimal fcVal, string uid, CancellationToken ct)
    {
        const string sql = @"SELECT NVL(TIDS_TAX_CALCULATE(
            :CustCode, NULL, :InvhSysId, 'I', 'INSERT', 'INV', :TxnCode, :ItemCode,
            :QtyBu, :ValWithoutDisc, :DiscVal, :FcVal, 0, 0, :CrUid, :RefFrom,
            :RefSysId, :SoiSysId, :CompCode, :Dt, :CurrCode, :ExgeRate), 0) FROM DUAL";
        var val = await _sql.ExecuteScalarAsync<decimal?>(sql, new
        {
            ctx.CustCode,
            InvhSysId = invhSysId,
            ctx.TxnCode,
            ItemCode = itemCode,
            QtyBu = qtyBu,
            ValWithoutDisc = fcValWithoutDisc,
            DiscVal = fcDiscVal,
            FcVal = fcVal,
            CrUid = uid,
            ctx.RefFrom,
            RefSysId = 0,
            SoiSysId = 0,
            ctx.CompCode,
            ctx.Dt,
            ctx.CurrCode,
            ctx.ExgeRate,
        }, ct);
        return val ?? 0m;
    }

    // ── Live tax value for one grid line (called while the user fills the item
    //    grid). Reads the header for its tax context; returns the same value the
    //    save path will store, so the on-screen total matches what is saved. ──
    [HttpPost("{sysId:long}/tax-calc")]
    public async Task<IActionResult> TaxCalc(long sysId, [FromBody] TaxCalcDto dto, CancellationToken ct)
    {
        var head = await _db.OtInvoiceHeads.FirstOrDefaultAsync(x => x.InvhSysId == sysId, ct);
        if (head is null) return NotFound();
        if (string.IsNullOrWhiteSpace(dto.ItemCode)) return Ok(new { taxVal = 0m, net = 0m });

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var qty = dto.Qty ?? 0;
        var rate = dto.Rate ?? 0;
        var gross = qty * rate;
        var discVal = dto.DiscVal.HasValue && dto.DiscVal.Value > 0
            ? Math.Round(dto.DiscVal.Value, 3)
            : Math.Round(gross * (dto.DiscPerc ?? 0) / 100m, 3);
        var lineVal = gross - discVal;
        var qtyBu = await GetQtyBuAsync(dto.ItemCode!, dto.UomCode ?? "", qty, dto.QtyLs ?? 0, ct);

        var ctx = HeadTaxCtx(head);
        var tax = Math.Round(await CalcLineTaxAsync(ctx, sysId, dto.ItemCode!, qtyBu, gross, discVal, lineVal, uid, ct), 3);
        return Ok(new { taxVal = tax, net = lineVal });
    }

    // Build the tax context from a saved header.
    private static TaxCtx HeadTaxCtx(OtInvoiceHead h) => new(
        h.InvhCustCode ?? "", h.InvhTxnCode ?? "", h.InvhCompCode ?? "", h.InvhCurrCode ?? "",
        h.InvhExgeRate, h.InvhDt, string.IsNullOrWhiteSpace(h.InvhRefFrom) ? "DIR" : h.InvhRefFrom!, h.InvhDivnCode,
        h.InvhLocnCode ?? "");

    private static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    // OT_INVOICE_ITEM_TRG03 (INSERT path): item-group vs txn-code compatibility.
    // The trigger's BETWEEN '1' AND '10' is a VARCHAR comparison, not numeric — so
    // the range is {'1', '10'} only in Oracle string order. Preserved exactly here
    // so the app rejects the same set of item groups the DB trigger would.
    private async Task<string?> ValidateItemGroupForTxnAsync(
        string? txnCode, IEnumerable<InvoiceItemDto> items, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return null;
        var codes = items.Select(i => (i.ItemCode ?? "").Trim().ToUpperInvariant())
            .Where(s => s.Length > 0).Distinct().ToArray();
        if (codes.Length == 0) return null;

        var groups = await _db.OmItems
            .Where(i => codes.Contains(i.ItemCode))
            .Select(i => new { i.ItemCode, i.ItemIgCode })
            .ToDictionaryAsync(x => x.ItemCode, x => x.ItemIgCode, ct);

        var isDsc = string.Equals(txnCode.Trim(), "DSC", StringComparison.OrdinalIgnoreCase);
        foreach (var code in codes)
        {
            var g = groups.TryGetValue(code, out var v) ? v : null;
            // Oracle VARCHAR2 BETWEEN '1' AND '10' — string comparison, faithful.
            var inRange = !string.IsNullOrEmpty(g)
                && string.CompareOrdinal(g, "1") >= 0
                && string.CompareOrdinal(g, "10") <= 0;
            // DSC needs in-range; every other txn needs out-of-range.
            if (isDsc ? !inRange : inRange)
                return "Enter Valid Item ..";
        }
        return null;
    }

    // OT_INVOICE_ITEM_TRG03 (print lock): when OM_TXN_SETUP.TXNS_VALUES = 'N' for
    // this txn's MODPRNYN row, a non-null INVH_PRINT_STATUS locks item changes.
    // Returns the trigger's exact message when the rule is violated, or null.
    private async Task<string?> ValidatePrintLockAsync(string txnCode, long invhSysId, CancellationToken ct)
    {
        var printStatus = await _db.OtInvoiceHeads
            .AsNoTracking()
            .Where(x => x.InvhSysId == invhSysId)
            .Select(x => x.InvhPrintStatus)
            .FirstOrDefaultAsync(ct);
        if (printStatus is null) return null;

        var modPrn = await _sql.QueryFirstOrDefaultAsync<string>(
            "SELECT TXNS_VALUES FROM OM_TXN_SETUP " +
            "WHERE TXNS_TXN_CODE = :Txn AND TXNS_TXNP_CODE = 'MODPRNYN'",
            new { Txn = txnCode }, ct);
        // NVL(M_PRINTYN, 'Y') — missing setup row means 'Y' (edits allowed).
        return string.Equals(modPrn ?? "Y", "N", StringComparison.OrdinalIgnoreCase)
            ? "Document cannot be Modified after Printing"
            : null;
    }

    // OT_INVOICE_ITEM_TRG01 (BEFORE INSERT OR UPDATE) — FOC block: if the customer's
    // group has CG_GROUP_FOC_YN = 'N', no line on this invoice may be FOC. Preserves
    // the trigger's exact message (including the literal 'aFOC' typo).
    private async Task<string?> ValidateFocEligibilityAsync(
        string? custCode, IEnumerable<InvoiceItemDto> items, CancellationToken ct)
    {
        // Cheap early-out: no FOC lines, nothing to check.
        if (!items.Any(i => i.Foc == true)) return null;
        if (string.IsNullOrWhiteSpace(custCode)) return null;

        // C1: customer → customer group → CG_GROUP_FOC_YN. Missing / NULL → 'Y' (allowed),
        // same as NVL(CG_GROUP_FOC_YN, 'Y') in the trigger.
        var focYn = await (
            from c in _db.OmCustomers
            where c.CustCode == custCode
            join g in _db.OmCustGroups on c.CustCgCode equals g.CgCode into gj
            from g in gj.DefaultIfEmpty()
            select g != null ? (g.CgGroupFocYn ?? "Y") : "Y"
        ).FirstOrDefaultAsync(ct);

        return string.Equals(focYn, "N", StringComparison.OrdinalIgnoreCase)
            ? "Customer is not Eligible for aFOC"
            : null;
    }

    // OT_INVOICE_ITEM_TRG01 (BEFORE INSERT OR UPDATE) — price-list rate check.
    // Look up the customer's price list for this division (OM_CUST_COMP_DIVN.CCDO_PL_CODE),
    // then for each line find PLI_RATE in that price list. If the price list has a rate
    // for the item and it differs from the entered rate → reject. The trigger's guard
    // `INVI_RES_CODE IS NULL` is implicit in the app (no RES code is exposed on the DTO).
    private async Task<string?> ValidatePriceListRatesAsync(
        string? custCode, string? divnCode, IEnumerable<InvoiceItemDto> items, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(custCode) || string.IsNullOrWhiteSpace(divnCode)) return null;

        var plCode = await _sql.QueryFirstOrDefaultAsync<string>(
            "SELECT CCDO_PL_CODE FROM OM_CUST_COMP_DIVN " +
            "WHERE CCDO_CUST_CODE = :Cust AND CCDO_DIVN_CODE = :Divn",
            new { Cust = custCode, Divn = divnCode }, ct);
        if (string.IsNullOrWhiteSpace(plCode)) return null;

        foreach (var it in items)
        {
            if (string.IsNullOrWhiteSpace(it.ItemCode)) continue;
            var plRate = await _sql.QueryFirstOrDefaultAsync<decimal?>(
                "SELECT PLI_RATE FROM OM_PRICE_LIST_ITEM " +
                "WHERE PLI_PL_CODE = :Pl AND PLI_ITEM_CODE = :Item",
                new { Pl = plCode, Item = it.ItemCode }, ct);
            // C3%FOUND — no PL row for this item → skip (matches trigger).
            if (plRate is null) continue;
            if (plRate.Value != (it.Rate ?? 0m))
                return "DIFFERENCE IN RATE PLEASE CONTACT ADMINISTRATOR";
        }
        return null;
    }

    // OT_INV_COM_ITEM_TRG01 (AFTER STATEMENT on OT_INVOICE_ITEM): stock-availability
    // guard. For every non-service item touched by the save, verify a stock row
    // exists in OS_LOCN_CURR_STK for the header's company+location, and that the
    // computed available quantity ((stk + rcvd) - (issd + resv)) is non-negative.
    // Returns the trigger's exact error message when the rule is violated, or null.
    private async Task<string?> ValidateStockAvailabilityAsync(
        string compCode, string locnCode, IEnumerable<InvoiceItemDto> items, CancellationToken ct)
    {
        // Distinct item codes across the incoming grid — the trigger fires per-row,
        // but the check is item-level, so one lookup per distinct item is enough.
        var codes = items.Select(i => (i.ItemCode ?? "").Trim().ToUpperInvariant())
            .Where(s => s.Length > 0).Distinct().ToArray();
        if (codes.Length == 0) return null;

        // Item category — services (category '2') are exempt from the stock check.
        var categories = await _db.OmItems
            .Where(i => codes.Contains(i.ItemCode))
            .Select(i => new { i.ItemCode, i.ItemCategory })
            .ToDictionaryAsync(x => x.ItemCode, x => x.ItemCategory, ct);

        foreach (var code in codes)
        {
            if (categories.TryGetValue(code, out var cat) && cat == "2") continue;

            var stk = await _db.OsLocnCurrStks
                .Where(s => s.LcsCompCode == compCode && s.LcsLocnCode == locnCode && s.LcsItemCode == code)
                .Select(s => new { s.LcsItemCode, s.LcsStkQtyBu, s.LcsRcvdQtyBu, s.LcsIssdQtyBu, s.LcsResvQtyBu })
                .FirstOrDefaultAsync(ct);

            if (stk is null) return "Stock info not found.";

            var available =
                (stk.LcsStkQtyBu + stk.LcsRcvdQtyBu) - (stk.LcsIssdQtyBu + stk.LcsResvQtyBu);
            if (available < 0)
                return $"Quantity already received (or) issued in another Transaction. " +
                       $"{stk.LcsItemCode}~{stk.LcsStkQtyBu}~{stk.LcsRcvdQtyBu}~{stk.LcsIssdQtyBu}~{stk.LcsResvQtyBu}";
        }
        return null;
    }

    // TRG_INV_ITEM_INCRE (BEFORE INSERT ON OT_INVOICE_ITEM) and its OT_INVOICE_TAX
    // sibling both do "IF sys_id IS NULL THEN sys_id := SEQ.NEXTVAL". The app-side
    // equivalent: pull N sequence values in ONE round trip, then hand them to the
    // insert loop. Race-safe (sequences are atomic), and independent of whether the
    // DB actually carries the trigger — pass the value explicitly and the trigger's
    // IF-NULL guard is a no-op. Skipped-value gaps on unused ids are expected —
    // sequences already skip on rollback and cache eviction, so a couple of extra
    // gaps is the same behaviour.
    private async Task<Queue<long>> NextValsAsync(string seqName, int n, CancellationToken ct)
    {
        if (n <= 0) return new Queue<long>();
        var rows = await _sql.QueryAsync<decimal>(
            $"SELECT {seqName}.NEXTVAL FROM dual CONNECT BY LEVEL <= :N",
            new { N = n }, ct);
        return new Queue<long>(rows.Select(v => (long)v));
    }

    // TRG_IST_CUST_CHECK (BEFORE INSERT OR UPDATE OF INVH_CUST_CODE): on company '002',
    // IST invoices may only be raised for customer 'WC0003'. Returns the trigger's
    // exact message when the rule is violated, or null when it passes / does not
    // apply. Hard-coded to mirror the trigger; lift into a lookup when a second
    // txn/customer rule of this shape appears.
    private static string? ValidateIstCustomer(string? compCode, string? txnCode, string? custCode)
    {
        if (!string.Equals(compCode?.Trim(), "002", StringComparison.OrdinalIgnoreCase)) return null;
        if (!string.Equals(txnCode?.Trim(), "IST", StringComparison.OrdinalIgnoreCase)) return null;
        return string.Equals(custCode?.Trim(), "WC0003", StringComparison.OrdinalIgnoreCase)
            ? null
            : "Invalid Customer for IST";
    }

    // Header validation. Items are NOT required here — the two-step add saves the
    // header first, then posts the grid to SaveItems.
    private static string? Validate(InvoiceDto d)
    {
        if (string.IsNullOrWhiteSpace(d.CustCode)) return "Customer is required.";
        if (string.IsNullOrWhiteSpace(d.LocnCode)) return "Location is required.";
        if (string.IsNullOrWhiteSpace(d.CurrCode)) return "Currency is required.";
        if (string.IsNullOrWhiteSpace(d.DivnCode)) return "Division is required.";
        if (string.IsNullOrWhiteSpace(d.SmCode)) return "Salesman is required.";
        if (string.IsNullOrWhiteSpace(d.TermCode)) return "Terms are required.";
        return d.Items is { Count: > 0 } ? ValidateItems(d.Items) : null;
    }

    private static string? ValidateItems(List<InvoiceItemDto>? items)
    {
        if (items is null || items.Count == 0) return "Add at least one item.";
        foreach (var it in items)
        {
            if (string.IsNullOrWhiteSpace(it.ItemCode)) return "Every line needs an item.";
            if (string.IsNullOrWhiteSpace(it.UomCode)) return "Every line needs a UOM.";
            if ((it.Qty ?? 0) <= 0) return "Every line needs a quantity.";
        }
        return null;
    }

    private static object ToHeaderDto(OtInvoiceHead h, int? printStatus = null) => new
    {
        sysId = h.InvhSysId, no = h.InvhNo, txnCode = h.InvhTxnCode, date = h.InvhDt,
        printStatus,
        refFrom = h.InvhRefFrom, refTxnCode = h.InvhRefTxnCode, refNo = h.InvhRefNo,
        custCode = h.InvhCustCode, custName = h.InvhCustName, custPhone = h.InvhCustPhone,
        locnCode = h.InvhLocnCode, delLocnCode = h.InvhDelLocnCode,
        currCode = h.InvhCurrCode, divnCode = h.InvhDivnCode, smCode = h.InvhSmCode,
        termCode = h.InvhTermCode, type = h.InvhType, deptCode = h.InvhDeptCode,
        exgeRate = h.InvhExgeRate, lpoNo = h.InvhLpoNo, lpoDt = h.InvhLpoDt, delDt = h.InvhDelDt,
        remark = h.InvhRemark,
        custAdd1 = h.InvhCustAdd1, custAdd2 = h.InvhCustAdd2, custAdd3 = h.InvhCustAdd3,
        custCouCode = h.InvhCustCouCode, custCitCode = h.InvhCustCitCode, custAreCode = h.InvhCustAreCode,
        delCustName = h.InvhDelCustName, delAdd1 = h.InvhDelAdd1, delAdd2 = h.InvhDelAdd2, delAdd3 = h.InvhDelAdd3,
        delCouCode = h.InvhDelCouCode, delCitCode = h.InvhDelCitCode, delAreCode = h.InvhDelAreCode,
        docTotal = h.InvhDocTotal, totTax = h.InvhTotTax, totIncTax = h.InvhTotIncTax,
        aprStatus = h.InvhAprStatus, status = h.InvhStatus,
        crUid = h.InvhCrUid, crDt = h.InvhCrDt, updUid = h.InvhUpdUid, updDt = h.InvhUpdDt,
    };
}

public class InvoiceItemsDto
{
    public List<InvoiceItemDto> Items { get; set; } = new();
}

/// <summary>One grid line's inputs for the live tax-value lookup.</summary>
public class TaxCalcDto
{
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
}

public class InvoiceDto
{
    /// <summary>The menu's MENU_TXN_CODE → INVH_TXN_CODE. Identifies the document type.</summary>
    public string? TxnCode { get; set; }
    public string? Type { get; set; }
    public string? CompCode { get; set; }
    public DateTime? Date { get; set; }
    // Invoice Info tab
    public string? RefFrom { get; set; }
    public string? RefTxnCode { get; set; }
    public int? RefNo { get; set; }
    public string? CustCode { get; set; }
    public string? LocnCode { get; set; }
    public string? DelLocnCode { get; set; }
    public string? CurrCode { get; set; }
    public string? DivnCode { get; set; }
    public string? TermCode { get; set; }
    public DateTime? LpoDt { get; set; }
    public DateTime? DelDt { get; set; }
    // More Info tab
    public string? SmCode { get; set; }
    public decimal? ExgeRate { get; set; }
    public string? LpoNo { get; set; }
    public string? DeptCode { get; set; }
    public string? Remark { get; set; }
    // Customer Info tab
    public string? CustName { get; set; }
    public string? CustPhone { get; set; }
    public string? CustAdd1 { get; set; }
    public string? CustAdd2 { get; set; }
    public string? CustAdd3 { get; set; }
    public string? CustCouCode { get; set; }
    public string? CustCitCode { get; set; }
    public string? CustAreCode { get; set; }
    // Delivery Address Info tab
    public string? DelCustName { get; set; }
    public string? DelAdd1 { get; set; }
    public string? DelAdd2 { get; set; }
    public string? DelAdd3 { get; set; }
    public string? DelCouCode { get; set; }
    public string? DelCitCode { get; set; }
    public string? DelAreCode { get; set; }
    public List<InvoiceItemDto> Items { get; set; } = new();
}

public class DivisionOpt
{
    public string? DivnCode { get; set; }
    public string? DivnName { get; set; }
}

public class EligibleCustomer
{
    public string? CustCode { get; set; }
    public string? CustName { get; set; }
    public string? BlackListed { get; set; }
    public string? GreyListed { get; set; }
    public string? RouteCode { get; set; }
}

public class InvoiceItemDto
{
    /// <summary>INVI_SYS_ID — echoed by the client for saved lines so SaveItems can
    /// diff instead of drop-and-reinsert. Null on new lines.</summary>
    public long? SysId { get; set; }
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
    public bool? Foc { get; set; }
    public string? Desc { get; set; }
    public string? TaxCode { get; set; }
    public decimal? TaxPerc { get; set; }
    /// <summary>Server-supplied tax value the client already fetched via
    /// /tax-calc while editing. When present, BuildLinesAsync trusts it and
    /// skips the per-line TIDS_TAX_CALCULATE round-trip.</summary>
    public decimal? TaxVal { get; set; }
    /// <summary>Source OT_SO_ITEM.SOI_SYS_ID when the line was pulled from a
    /// Sales Order via the Item Pull modal. Written to INVI_SOI_SYS_ID for
    /// traceability. Null on direct-entry lines.</summary>
    public long? SoiSysId { get; set; }
}
