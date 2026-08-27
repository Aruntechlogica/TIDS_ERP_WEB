using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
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

    // ── Locations for the lookup dropdown (OM_LOCATION), scoped to the caller's
    //    company and excluding frozen rows. ──
    [HttpGet("locations")]
    public async Task<IActionResult> Locations(CancellationToken ct)
    {
        var comp = _currentUser.CompCode;
        var q = _db.OmLocations.AsQueryable();
        if (!string.IsNullOrWhiteSpace(comp))
            q = q.Where(l => l.CompCode == comp || l.CompCode == null);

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

    // ── "Ref Code" options: the previous txn codes (OM_TXN_LINK) whose transaction
    //    type matches the chosen "Ref From", for this txn code. ──
    [HttpGet("ref-codes")]
    public async Task<IActionResult> RefCodes([FromQuery] string txnCode, [FromQuery] string refType, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode) || string.IsNullOrWhiteSpace(refType))
            return Ok(System.Array.Empty<object>());
        var txn = txnCode.Trim().ToUpperInvariant();
        var refT = refType.Trim().ToUpperInvariant();

        var rows = await (
            from l in _db.OmTxnLinks
            join t in _db.OmTxns on l.TxnlPrevTxnCode equals t.TxnCode
            where l.TxnlTxnCode == txn && t.TxnType == refT
            orderby l.TxnlPrevTxnCode
            select new { code = l.TxnlPrevTxnCode, name = t.TxnName })
            .ToListAsync(ct);

        return Ok(rows.Select(r => new { code = r.code, label = string.IsNullOrWhiteSpace(r.name) ? r.code : r.name }));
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

    // ── List (optionally by txn code, so each sub-menu shows only its own docs) ──
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? txnCode, CancellationToken ct)
    {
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
            })
            .ToListAsync(ct);
        return Ok(rows);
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
                i.InviSysId, i.InviSlNo, i.InviItemCode, i.InviUomCode, i.InviQty, i.InviRate,
                i.InviDiscPerc, i.InviFcVal, i.InviTaxCode, i.InviFcTaxVal, i.InviFocFlag, i.InviItemDesc1,
            })
            .ToListAsync(ct);

        var items = itemRows.Select(i => new
        {
            sysId = i.InviSysId, slNo = i.InviSlNo, itemCode = i.InviItemCode,
            uomCode = i.InviUomCode, qty = i.InviQty, rate = i.InviRate,
            discPerc = i.InviDiscPerc, fcVal = i.InviFcVal,
            taxCode = i.InviTaxCode, taxVal = i.InviFcTaxVal,
            // Reconstruct the entered tax % from the stored line value / tax.
            taxPerc = i.InviFcVal != 0 ? Math.Round((i.InviFcTaxVal ?? 0) / i.InviFcVal * 100m, 2) : 0m,
            foc = i.InviFocFlag == "Y", desc = i.InviItemDesc1,
        }).ToList();

        var tax = await _db.OtInvoiceTaxes
            .Where(t => t.InvxInvhSysId == sysId)
            .Select(t => new
            {
                sysId = t.InvxSysId, inviSysId = t.InvxInviSysId, taxCode = t.InvxTaxCode,
                taxPerc = t.InvxTaxPerc, taxVal = t.InvxTaxVal, taxableAmt = t.InvxTaxableAmt,
            })
            .ToListAsync(ct);

        return Ok(new { header = ToHeaderDto(h), items, tax });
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
            // OT_INVOICE_ITEM_TRG01 — FOC + price-list checks (per-line).
            var focErr = await ValidateFocEligibilityAsync(dto.CustCode, dto.Items, ct);
            if (focErr != null) return BadRequest(focErr);
            var rateErr = await ValidatePriceListRatesAsync(dto.CustCode, dto.DivnCode, dto.Items, ct);
            if (rateErr != null) return BadRequest(rateErr);
            var stkErr = await ValidateStockAvailabilityAsync(comp, dto.LocnCode ?? "", dto.Items, ct);
            if (stkErr != null) return BadRequest(stkErr);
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
            await using var trx = await _db.Database.BeginTransactionAsync(ct);
            if (WorkflowMode)
            {
                // Trigger-less DB: allocate the number ourselves, in this transaction.
                head.InvhNo = await _sql.GenDocNoAsync(head.InvhCompCode, head.InvhTxnCode, ct);
            }
            // Database mode: leave InvhNo = 0; the native BEFORE-INSERT trigger
            // (TRG_<txn>_INV_NO) will stamp it. Calling GenDocNoAsync here too would
            // double-consume a number from OM_TXN_DOC_RANGE.
            head.InvhSysId = await _sql.ExecuteScalarAsync<long>(
                "SELECT SEQ_OT_INVOICE_HEAD.NEXTVAL FROM dual", ct: ct);
            await _db.SaveChangesAsync(ct);   // inserts the header with the allocated id
            if (!WorkflowMode)
            {
                // Refresh so head.InvhNo reflects what the trigger wrote, not the 0
                // we handed EF — the API response and any downstream code below use it.
                await _db.Entry(head).ReloadAsync(ct);
            }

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

        head.InvhDivnCode = dto.DivnCode ?? head.InvhDivnCode;
        head.InvhDt = docDt;
        head.InvhAcntYearMth = new DateTime(docDt.Year, docDt.Month, 1);
        head.InvhRefFrom = string.IsNullOrWhiteSpace(dto.RefFrom) ? head.InvhRefFrom : dto.RefFrom!.Trim().ToUpperInvariant();
        head.InvhRefTxnCode = Blank(dto.RefTxnCode);
        head.InvhRefNo = dto.RefNo;
        head.InvhLocnCode = dto.LocnCode ?? head.InvhLocnCode;
        head.InvhDelLocnCode = string.IsNullOrWhiteSpace(dto.DelLocnCode) ? head.InvhLocnCode : dto.DelLocnCode!;
        head.InvhSmCode = dto.SmCode ?? head.InvhSmCode;
        head.InvhCustCode = dto.CustCode ?? head.InvhCustCode;
        head.InvhType = string.IsNullOrWhiteSpace(dto.Type) ? head.InvhType : dto.Type!;
        head.InvhTermCode = dto.TermCode ?? head.InvhTermCode;
        head.InvhCurrCode = dto.CurrCode ?? head.InvhCurrCode;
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

        // TRG_INV_CONFIRM_CHECK (BEFORE DELETE/INSERT/UPDATE on OT_INVOICE_ITEM):
        // once the invoice has posted to the stock ledger (OS_STK_LEDGER row present
        // for this header + txn code), no more item changes are allowed. The DB
        // trigger raises -20001; we return the same message as a 400.
        var confirmedInLedger = await _sql.ExecuteScalarAsync<decimal?>(
            "SELECT 1 FROM OS_STK_LEDGER WHERE SL_H_SYS_ID = :SysId AND SL_TXN_CODE = :TxnCode AND ROWNUM = 1",
            new { SysId = sysId, TxnCode = head.InvhTxnCode }, ct);
        if (confirmedInLedger == 1m)
            return BadRequest("DOCUMENT ALREADY CONFIRMED CANT ALLOW CHANGES!!");

        // OT_INVOICE_ITEM_TRG01 — FOC + price-list checks (per-line).
        var focErr = await ValidateFocEligibilityAsync(head.InvhCustCode, dto.Items, ct);
        if (focErr != null) return BadRequest(focErr);
        var rateErr = await ValidatePriceListRatesAsync(head.InvhCustCode, head.InvhDivnCode, dto.Items, ct);
        if (rateErr != null) return BadRequest(rateErr);

        // OT_INV_COM_ITEM_TRG01 — stock availability at the header's location.
        var stkErr = await ValidateStockAvailabilityAsync(head.InvhCompCode, head.InvhLocnCode ?? "", dto.Items, ct);
        if (stkErr != null) return BadRequest(stkErr);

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

            return Ok(new { sysId, docTotal = net, totTax = taxTotal, totIncTax = net + taxTotal });
        }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }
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
            var rate = it.Rate ?? 0;
            var discPerc = it.DiscPerc ?? 0;
            var taxPerc = it.TaxPerc ?? 0;
            var gross = qty * rate;
            var discVal = Math.Round(gross * discPerc / 100m, 3);
            var lineVal = gross - discVal;               // net of the line discount
            var lineTax = Math.Round(
                await CalcLineTaxAsync(ctx, headSysId, it.ItemCode ?? "", qty, gross, discVal, lineVal, uid, ct), 3);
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
                InviQtyLs = it.QtyLs ?? 0,
                InviQtyBu = qty,                         // TODO: UOM base-unit conversion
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
        var discVal = Math.Round(gross * (dto.DiscPerc ?? 0) / 100m, 3);
        var lineVal = gross - discVal;

        var ctx = HeadTaxCtx(head);
        var tax = Math.Round(await CalcLineTaxAsync(ctx, sysId, dto.ItemCode!, qty, gross, discVal, lineVal, uid, ct), 3);
        return Ok(new { taxVal = tax, net = lineVal });
    }

    // Build the tax context from a saved header.
    private static TaxCtx HeadTaxCtx(OtInvoiceHead h) => new(
        h.InvhCustCode ?? "", h.InvhTxnCode ?? "", h.InvhCompCode ?? "", h.InvhCurrCode ?? "",
        h.InvhExgeRate, h.InvhDt, string.IsNullOrWhiteSpace(h.InvhRefFrom) ? "DIR" : h.InvhRefFrom!, h.InvhDivnCode,
        h.InvhLocnCode ?? "");

    private static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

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

    private static object ToHeaderDto(OtInvoiceHead h) => new
    {
        sysId = h.InvhSysId, no = h.InvhNo, txnCode = h.InvhTxnCode, date = h.InvhDt,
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
    public decimal? Qty { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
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

public class InvoiceItemDto
{
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public bool? Foc { get; set; }
    public string? Desc { get; set; }
    public string? TaxCode { get; set; }
    public decimal? TaxPerc { get; set; }
}
