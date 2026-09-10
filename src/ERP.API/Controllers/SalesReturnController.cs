using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Data;
using Dapper;
using Microsoft.EntityFrameworkCore.Storage;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// Customer / Sales Returns — the OT_CUST_SALE_RET_* transaction. Sibling of
/// InvoiceController: ONE controller serves every ADM_MENU leaf whose
/// MENU_TXN_TYPE = 'SARTN' (Credit Return [CRN], …); the menu's MENU_TXN_CODE
/// is written to CSRH_TXN_CODE.
///
/// SCAFFOLD SCOPE — this is the minimal path that lets the sidebar link render
/// a working list / create / edit / save-items screen. The following are
/// intentionally deferred (mirror the InvoiceController patterns when needed):
///   • CSRH_NO document numbering via O_GEN_DOC_NO (saved as 0 today).
///   • Base-unit conversion (CSRI_QTY_BU = CSRI_QTY).
///   • Header / line discount rules.
///   • Tax computation into OT_CUST_SALE_RET_TAX (empty today; entity + mapping
///     are in place so the tax pipeline can be ported wholesale from Invoice).
///   • Reference-doc pulls (OT_INVOICE for return-from-invoice).
///   • Confirm (PROC_TIDS_OPR_CONFIRM), stock/FOC/price-list validation, PDF.
///
/// Numbering / sequences: assumes SEQ_OT_CUST_SALE_RET_HEAD / _ITEM / _TAX exist,
/// matching the SEQ_OT_INVOICE_* convention. Create them if missing.
/// </summary>
[Authorize]
[ApiController]
[Route("api/sales-returns")]
public class SalesReturnController : ControllerBase
{
    // TODO: source the tax GL account from the tax-setup master once it exists.
    private const string TaxMainAcntPlaceholder = "000000";

    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly ISqlQuery _sql;

    public SalesReturnController(ERPDbContext db, ICurrentUserService currentUser, ISqlQuery sql)
    {
        _db = db;
        _currentUser = currentUser;
        _sql = sql;
    }

    private static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) ? null : s;

    // ── List (optionally by txn code, so each sub-menu shows only its own docs) ──
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? txnCode, CancellationToken ct)
    {
        try
        {
            var comp = _currentUser.CompCode;
            var q = _db.OtCustSaleRetHeads.AsQueryable();
            if (comp != null) q = q.Where(h => h.CsrhCompCode == comp);
            if (!string.IsNullOrWhiteSpace(txnCode)) q = q.Where(h => h.CsrhTxnCode == txnCode);

            var rows = await q
                .OrderByDescending(h => h.CsrhSysId)
                .Take(500)
                .Select(h => new
                {
                    sysId = h.CsrhSysId,
                    no = h.CsrhNo,
                    txnCode = h.CsrhTxnCode,
                    date = h.CsrhDt,
                    custCode = h.CsrhCustCode,
                    divnCode = h.CsrhDivnCode,
                    locnCode = h.CsrhLocnCode,
                    currCode = h.CsrhCurrCode,
                    docTotal = h.CsrhDocTotal,
                    aprStatus = h.CsrhAprStatus,
                    status = h.CsrhStatus,
                    resCode = h.CsrhResCode,
                })
                .ToListAsync(ct);
            return Ok(rows);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { return new EmptyResult(); }
        catch (Oracle.ManagedDataAccess.Client.OracleException ex) when (ex.Number == 1013) { return new EmptyResult(); }
    }

    // ── Single (header + lines) ─────────────────────────────────────────
    [HttpGet("{sysId:long}")]
    public async Task<IActionResult> Get(long sysId, CancellationToken ct)
    {
        var h = await _db.OtCustSaleRetHeads.FirstOrDefaultAsync(x => x.CsrhSysId == sysId, ct);
        if (h is null) return NotFound();

        var rawItems = await _db.OtCustSaleRetItems
            .Where(i => i.CsriCsrhSysId == sysId)
            .OrderBy(i => i.CsriSysId)
            .Select(i => new
            {
                sysId = i.CsriSysId,
                itemCode = i.CsriItemCode,
                uomCode = i.CsriUomCode,
                qty = i.CsriQty,
                qtyLs = i.CsriQtyLs,
                rate = i.CsriRate,
                discPerc = i.CsriDiscPerc,
                discVal = i.CsriFcDiscVal,
                fcVal = i.CsriFcVal,
                resCode = i.CsriResCode,
                desc = i.CsriItemDesc1,
                inviSysId = i.CsriInviSysId,
            })
            .ToListAsync(ct);

        // Line taxes are written by a DB trigger after item insert (CSRX_TYPE='I').
        // Sum per line for the grid, and sum overall for the header Tax Amount box.
        // Line tax value lives in CSRX_LC_VAL (local-currency equivalent —
        // populated by the DB trigger after each item insert).
        var taxRows = await _db.OtCustSaleRetTaxes
            .Where(t => t.CsrxCsrhSysId == sysId && t.CsrxType == "I")
            .Select(t => new { LineId = t.CsrxCsriSysId, t.CsrxLcVal })
            .ToListAsync(ct);
        var taxMap = taxRows
            .Where(t => t.LineId != null)
            .GroupBy(t => t.LineId!.Value)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.CsrxLcVal));
        var totTax = taxRows.Sum(x => x.CsrxLcVal);

        var items = rawItems.Select(i => new
        {
            i.sysId, i.itemCode, i.uomCode, i.qty, i.rate, i.discPerc,
            i.fcVal, i.resCode, i.desc, i.inviSysId,
            tax = taxMap.TryGetValue(i.sysId, out var tv) ? tv : 0m,
        });

        return Ok(new { header = ToHeaderDto(h), items, totTax });
    }

    // ── Create (header + lines in one transaction) ──────────────────────
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SalesReturnDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var comp = _currentUser.CompCode ?? dto.CompCode ?? "";
        var now = DateTime.Now;
        var docDt = dto.Date ?? now;

        var head = new OtCustSaleRetHead
        {
            CsrhCompCode = comp,
            CsrhDivnCode = Blank(dto.DivnCode),
            CsrhTxnCode = (dto.TxnCode ?? "CRN").Trim().ToUpperInvariant(),
            CsrhNo = 0,
            CsrhDt = docDt,
            CsrhAcntYearMth = new DateTime(docDt.Year, docDt.Month, 1),
            CsrhRefFrom = string.IsNullOrWhiteSpace(dto.RefFrom) ? "D" : dto.RefFrom!.Trim().ToUpperInvariant(),
            CsrhRefTxnCode = Blank(dto.RefTxnCode),
            CsrhRefNo = dto.RefNo,
            CsrhRefSysId = dto.RefSysId,
            CsrhLocnCode = dto.LocnCode ?? "",
            CsrhDelLocnCode = string.IsNullOrWhiteSpace(dto.DelLocnCode) ? (dto.LocnCode ?? "") : dto.DelLocnCode!,
            CsrhCustCode = dto.CustCode ?? "",
            CsrhCurrCode = dto.CurrCode ?? "",
            CsrhExgeRate = dto.ExgeRate ?? 1m,
            CsrhDiscPerc = 0,
            CsrhFcDiscVal = 0,
            CsrhSmCode = dto.SmCode ?? "",
            CsrhRemark = dto.Remark,
            CsrhStatus = null,
            CsrhAprStatus = "N",
            CsrhBoeFlag = "N",
            CsrhCrDt = now,
            CsrhCrUid = uid,
            CsrhResCode = Blank(dto.ResCode),
            CsrhDocTotal = 0,
            CsrhCustRef = Blank(dto.CustRef),
        };

        _db.OtCustSaleRetHeads.Add(head);

        try
        {
            await using var trx = await _db.Database.BeginTransactionAsync(ct);
            head.CsrhNo = await _sql.GenDocNoAsync(head.CsrhCompCode, head.CsrhTxnCode, ct);
            head.CsrhSysId = await _sql.ExecuteScalarAsync<long>(
                "SELECT SEQ_OT_CUST_SALE_RET_HEAD.NEXTVAL FROM dual", ct: ct);
            await _db.SaveChangesAsync(ct);
            await _db.Entry(head).ReloadAsync(ct);

            if (dto.Items is { Count: > 0 })
            {
                var itemIds = await NextValsAsync("SEQ_OT_CUST_SALE_RET_ITEM", dto.Items.Count, ct);
                var (lines, net) = await BuildLinesAsync(dto.Items ?? new(), head, itemIds, uid, now, ct);
                _db.OtCustSaleRetItems.AddRange(lines);
                head.CsrhDocTotal = net;
                await _db.SaveChangesAsync(ct);
            }
            await trx.CommitAsync(ct);
        }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }
        catch (Exception ex) { return BadRequest($"Could not save the return: {ex.GetBaseException().Message}"); }

        return Ok(new { sysId = head.CsrhSysId, no = head.CsrhNo });
    }

    // ── Update header (edit reuses the tabbed form) ─────────────────────
    [HttpPut("{sysId:long}")]
    public async Task<IActionResult> Update(long sysId, [FromBody] SalesReturnDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);

        var head = await _db.OtCustSaleRetHeads.FirstOrDefaultAsync(x => x.CsrhSysId == sysId, ct);
        if (head is null) return NotFound();

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var docDt = dto.Date ?? head.CsrhDt;

        // Header identity fields are immutable after save — mirrors Invoice.
        static string? Locked(string label, string? incoming, string current)
            => (!string.IsNullOrWhiteSpace(incoming)
                && !string.Equals(incoming, current, StringComparison.OrdinalIgnoreCase))
                ? $"{label} cannot be changed after the return header is saved." : null;
        var lockErr = Locked("Division", dto.DivnCode, head.CsrhDivnCode ?? "")
                   ?? Locked("Customer", dto.CustCode, head.CsrhCustCode ?? "")
                   ?? Locked("Location", dto.LocnCode, head.CsrhLocnCode ?? "")
                   ?? Locked("Currency", dto.CurrCode, head.CsrhCurrCode ?? "")
                   ?? Locked("Salesman", dto.SmCode, head.CsrhSmCode ?? "")
                   ?? Locked("Ref From", dto.RefFrom, head.CsrhRefFrom ?? "");
        if (lockErr != null) return BadRequest(lockErr);

        head.CsrhDt = docDt;
        head.CsrhAcntYearMth = new DateTime(docDt.Year, docDt.Month, 1);
        head.CsrhDelLocnCode = string.IsNullOrWhiteSpace(dto.DelLocnCode) ? head.CsrhLocnCode : dto.DelLocnCode!;
        head.CsrhExgeRate = dto.ExgeRate ?? head.CsrhExgeRate;
        head.CsrhRemark = dto.Remark;
        head.CsrhResCode = Blank(dto.ResCode);
        head.CsrhCustRef = Blank(dto.CustRef);
        head.CsrhUpdDt = DateTime.Now;
        head.CsrhUpdUid = uid;

        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }

        return Ok(new { sysId = head.CsrhSysId, no = head.CsrhNo });
    }

    // ── Replace the item grid for a return; recompute the header net total. ──
    [HttpPost("{sysId:long}/items")]
    public async Task<IActionResult> SaveItems(long sysId, [FromBody] SalesReturnItemsDto dto, CancellationToken ct)
    {
        var head = await _db.OtCustSaleRetHeads.FirstOrDefaultAsync(x => x.CsrhSysId == sysId, ct);
        if (head is null) return NotFound();

        var err = ValidateItems(dto.Items);
        if (err != null) return BadRequest(err);

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;

        await using var trx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var existing = await _db.OtCustSaleRetItems.Where(i => i.CsriCsrhSysId == sysId).ToListAsync(ct);
            _db.OtCustSaleRetItems.RemoveRange(existing);
            // Tax rows exist as an entity but are not yet written; when the tax
            // pipeline is ported, also delete OT_CUST_SALE_RET_TAX rows here.
            await _db.SaveChangesAsync(ct);

            var itemIds = await NextValsAsync("SEQ_OT_CUST_SALE_RET_ITEM", dto.Items?.Count ?? 0, ct);
            var (lines, net) = await BuildLinesAsync(dto.Items ?? new(), head, itemIds, uid, now, ct);
            _db.OtCustSaleRetItems.AddRange(lines);
            head.CsrhDocTotal = net;
            head.CsrhUpdDt = now;
            head.CsrhUpdUid = uid;
            await _db.SaveChangesAsync(ct);
            await trx.CommitAsync(ct);
        }
        catch (DbUpdateException ex) { await trx.RollbackAsync(ct); return BadRequest(ex.GetBaseException().Message); }
        catch (Exception ex) { await trx.RollbackAsync(ct); return BadRequest($"Could not save items: {ex.GetBaseException().Message}"); }

        // Echo the freshly-saved rows so the client can rehydrate the grid
        // with real sysIds — matches the invoice / SO items endpoints.
        var savedRows = await _db.OtCustSaleRetItems
            .Where(i => i.CsriCsrhSysId == sysId)
            .OrderBy(i => i.CsriSysId)
            .Select(i => new
            {
                i.CsriSysId, i.CsriItemCode, i.CsriUomCode, i.CsriQty, i.CsriQtyLs,
                i.CsriRate, i.CsriDiscPerc, i.CsriFcDiscVal, i.CsriFcVal,
                i.CsriResCode, i.CsriItemDesc1, i.CsriInviSysId,
            })
            .ToListAsync(ct);
        var savedItems = savedRows.Select(i => new
        {
            sysId = i.CsriSysId, itemCode = i.CsriItemCode, uomCode = i.CsriUomCode,
            qty = i.CsriQty, qtyLs = i.CsriQtyLs, rate = i.CsriRate,
            discPerc = i.CsriDiscPerc, discVal = i.CsriFcDiscVal, fcVal = i.CsriFcVal,
            resCode = i.CsriResCode, desc = i.CsriItemDesc1, inviSysId = i.CsriInviSysId,
        }).ToList();
        return Ok(new { sysId = head.CsrhSysId, docTotal = head.CsrhDocTotal, items = savedItems });
    }

    // ── Delete a saved return (only while unconfirmed) ──────────────────
    [HttpDelete("{sysId:long}")]
    public async Task<IActionResult> Delete(long sysId, CancellationToken ct)
    {
        var head = await _db.OtCustSaleRetHeads.FirstOrDefaultAsync(x => x.CsrhSysId == sysId, ct);
        if (head is null) return NotFound();
        if (head.CsrhStatus != null) return BadRequest("Confirmed returns cannot be deleted.");

        await using var trx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var items = await _db.OtCustSaleRetItems.Where(i => i.CsriCsrhSysId == sysId).ToListAsync(ct);
            _db.OtCustSaleRetItems.RemoveRange(items);
            _db.OtCustSaleRetHeads.Remove(head);
            await _db.SaveChangesAsync(ct);
            await trx.CommitAsync(ct);
        }
        catch (DbUpdateException ex) { await trx.RollbackAsync(ct); return BadRequest(ex.GetBaseException().Message); }
        return NoContent();
    }

    // ── Confirm a return: runs PROC_TIDS_OPR_CONFIRM (posts stock, sets CSRH_STATUS = 2). ──
    [HttpPost("{sysId:long}/confirm")]
    public async Task<IActionResult> Confirm(long sysId, CancellationToken ct)
    {
        var head = await _db.OtCustSaleRetHeads
            .Where(x => x.CsrhSysId == sysId)
            .Select(x => new { x.CsrhTxnCode, x.CsrhStatus })
            .FirstOrDefaultAsync(ct);
        if (head is null) return NotFound();
        if (head.CsrhStatus == 2) return Ok(new { status = 2, message = "Already confirmed." });

        try
        {
            await _sql.ExecuteAsync(
                "BEGIN PROC_OPR_CONFIRM(:TranCode, :SysId); END;",
                new { TranCode = head.CsrhTxnCode, SysId = sysId }, ct);
        }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }

        var status = await _db.OtCustSaleRetHeads
            .Where(x => x.CsrhSysId == sysId).Select(x => x.CsrhStatus).FirstOrDefaultAsync(ct);
        return Ok(new { status });
    }

    // ── Live tax preview for one grid line — mirrors InvoiceController.TaxCalc
    //    but with the CSR / return context. Calls TIDS_TAX_CALCULATE so the
    //    on-screen preview matches whatever the DB trigger will write on save. ──
    [HttpPost("{sysId:long}/tax-calc")]
    public async Task<IActionResult> TaxCalc(long sysId, [FromBody] SalesReturnTaxCalcDto dto, CancellationToken ct)
    {
        var head = await _db.OtCustSaleRetHeads.FirstOrDefaultAsync(x => x.CsrhSysId == sysId, ct);
        if (head is null) return NotFound();
        if (string.IsNullOrWhiteSpace(dto.ItemCode)) return Ok(new { taxVal = 0m, net = 0m });

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        // P_TXN_TYPE for TIDS_TAX_CALCULATE comes from OM_TXN.TXN_TYPE for the
        // header's CSRH_TXN_CODE — the tax function keys its rules off this.
        var txnType = await _db.OmTxns
            .Where(t => t.TxnCode == head.CsrhTxnCode)
            .Select(t => t.TxnType)
            .FirstOrDefaultAsync(ct) ?? "";
        var qty = dto.Qty ?? 0m;
        var rate = dto.Rate ?? 0m;
        var gross = qty * rate;
        var discVal = dto.DiscVal.HasValue && dto.DiscVal.Value > 0
            ? Math.Round(dto.DiscVal.Value, 3)
            : Math.Round(gross * (dto.DiscPerc ?? 0m) / 100m, 3);
        var lineVal = gross - discVal;
        var qtyBu = await GetQtyBuAsync(dto.ItemCode!, dto.UomCode ?? "", qty, dto.QtyLs ?? 0m, ct);

        const string sql = @"SELECT NVL(TIDS_TAX_CALCULATE(
            :CustCode, NULL, :CsrhSysId, 'I', 'INSERT', :TxnType, :TxnCode, :ItemCode,
            :QtyBu, :ValWithoutDisc, :DiscVal, :FcVal, 0, 0, :CrUid, :RefFrom,
            :RefSysId, :SoiSysId, :CompCode, :Dt, :CurrCode, :ExgeRate), 0) FROM DUAL";
        decimal tax = 0m;
        try
        {
            var v = await _sql.ExecuteScalarAsync<decimal?>(sql, new
            {
                CustCode = head.CsrhCustCode,
                CsrhSysId = sysId,
                TxnType = txnType,
                TxnCode = head.CsrhTxnCode,
                ItemCode = dto.ItemCode,
                QtyBu = qtyBu,
                ValWithoutDisc = gross,
                DiscVal = discVal,
                FcVal = lineVal,
                CrUid = uid,
                RefFrom = string.IsNullOrWhiteSpace(head.CsrhRefFrom) ? "DIR" : head.CsrhRefFrom,
                RefSysId = 0,
                SoiSysId = 0,
                CompCode = head.CsrhCompCode,
                Dt = head.CsrhDt,
                CurrCode = head.CsrhCurrCode,
                ExgeRate = head.CsrhExgeRate,
            }, ct);
            tax = Math.Round(v ?? 0m, 3);
        }
        catch { tax = 0m; }
        return Ok(new { taxVal = tax, net = lineVal });
    }

    // ── Ref Code list for a return: previous txn codes (OM_TXN_LINK ⋈ OM_TXN)
    //    for the current CSRH_TXN_CODE. Return-specific — the invoice screen
    //    uses OM_TXN_HARDLINK; returns use OM_TXN_LINK. ──
    [HttpGet("ref-codes")]
    public async Task<IActionResult> ReturnRefCodes([FromQuery] string txnCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return Ok(Array.Empty<object>());
        var txn = txnCode.Trim().ToUpperInvariant();
        var rows = await (
            from l in _db.OmTxnLinks
            join t in _db.OmTxns on l.TxnlPrevTxnCode equals t.TxnCode
            where l.TxnlTxnCode == txn
            orderby l.TxnlPrevTxnCode
            select new { code = l.TxnlPrevTxnCode, name = t.TxnName })
            .ToListAsync(ct);
        return Ok(rows.Select(r => new {
            code = r.code,
            label = string.IsNullOrWhiteSpace(r.name) ? r.code : $"{r.code} - {r.name}",
        }));
    }

    // ── Ref No list: posted invoices for (comp, ref-txn-code) with un-returned qty.
    //    Uses INVI_CSRI_QTY_BU (running total of returned qty stamped on the invoice
    //    line by the return workflow) — same rule the legacy screen uses. ──
    [HttpGet("ref-nos")]
    public async Task<IActionResult> RefNos([FromQuery] string refCode, [FromQuery] long? includeReturnSysId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(refCode)) return Ok(Array.Empty<object>());
        var comp = _currentUser.CompCode ?? "";
        var refTxn = refCode.Trim().ToUpperInvariant();

        // When editing an existing return, its own source invoice may now be
        // fully returned (remaining = 0). CSRH_REF_SYS_ID points to that
        // source invoice on the header itself, so include it in the dropdown
        // so the current pick stays visible on re-open.
        long? headRefSysId = includeReturnSysId != null
            ? await _db.OtCustSaleRetHeads
                .Where(x => x.CsrhSysId == includeReturnSysId)
                .Select(x => x.CsrhRefSysId)
                .FirstOrDefaultAsync(ct)
            : null;

        var rows = await (
            from h in _db.OtInvoiceHeads
            where h.InvhCompCode == comp
               && h.InvhTxnCode == refTxn
               && h.InvhStatus > 0
               && (h.InvhSysId == headRefSysId
                   || _db.OtInvoiceItems.Any(i =>
                        i.InviInvhSysId == h.InvhSysId
                        && (i.InviQtyBu - i.InviCsriQtyBu) > 0))
            join c in _db.OmCustomers on h.InvhCustCode equals c.CustCode
            join sm in _db.OmSalesmen on h.InvhSmCode equals sm.SmCode into smJ
            from sm in smJ.DefaultIfEmpty()
            orderby h.InvhNo
            select new InvoiceRefRow
            {
                SysId = h.InvhSysId,
                No = h.InvhNo,
                Dt = h.InvhDt,
                CustCode = h.InvhCustCode,
                CustName = c.CustName,
                LocnCode = h.InvhLocnCode,
                TermCode = h.InvhTermCode,
                CurrCode = h.InvhCurrCode,
                LpoNo = h.InvhLpoNo,
                SmCode = h.InvhSmCode,
                SmName = sm != null ? sm.SmName : null,
                DelDt = h.InvhDelDt,
                TxnCode = h.InvhTxnCode,
                DivnCode = h.InvhDivnCode,
            }
        ).ToListAsync(ct);
        return Ok(rows);
    }

    // ── Ref No detail: invoice header + pull-eligible lines (not yet returned). ──
    [HttpGet("ref-nos/{sysId:long}")]
    public async Task<IActionResult> RefNoDetail(long sysId, CancellationToken ct)
    {
        var h = await _db.OtInvoiceHeads.FirstOrDefaultAsync(x => x.InvhSysId == sysId, ct);
        if (h is null) return NotFound();

        var lines = await _db.OtInvoiceItems
            .Where(i => i.InviInvhSysId == sysId)
            .OrderBy(i => i.InviSlNo).ThenBy(i => i.InviSysId)
            .Select(i => new
            {
                sysId = i.InviSysId,
                itemCode = i.InviItemCode,
                uomCode = i.InviUomCode,
                qtyLs = (decimal?)i.InviQtyLs,
                rate = i.InviRate,
                discPerc = i.InviDiscPerc,
                discVal = (decimal?)i.InviFcDiscVal,
                fcVal = i.InviFcVal,
                focFlag = i.InviFocFlag,
                taxVal = (decimal?)i.InviFcTaxVal,
                desc = i.InviItemDesc1,
                qtyBu = i.InviQtyBu,
                returnedQty = i.InviCsriQtyBu,
            })
            .ToListAsync(ct);

        var items = lines
            .Select(i =>
            {
                var remaining = i.qtyBu - i.returnedQty;
                return new
                {
                    sysId = i.sysId,
                    itemCode = i.itemCode,
                    uomCode = i.uomCode,
                    qty = remaining,
                    qtyLs = i.qtyLs,
                    rate = i.rate,
                    discPerc = i.discPerc,
                    discVal = i.discVal,
                    fcVal = (decimal?)i.fcVal,
                    foc = i.focFlag == "Y",
                    taxVal = i.taxVal,
                    desc = i.desc,
                    remainingQty = remaining,
                    invoicedQty = (decimal?)i.qtyBu,
                };
            })
            .Where(x => x.remainingQty > 0m)
            .ToList();

        return Ok(new
        {
            header = new
            {
                sysId = h.InvhSysId, no = h.InvhNo, date = h.InvhDt,
                custCode = h.InvhCustCode, custName = h.InvhCustName,
                locnCode = h.InvhLocnCode, currCode = h.InvhCurrCode, divnCode = h.InvhDivnCode,
                smCode = h.InvhSmCode, exgeRate = h.InvhExgeRate,
                txnCode = h.InvhTxnCode,
            },
            items,
        });
    }

    public class InvoiceRefRow
    {
        public long SysId { get; set; }
        public long No { get; set; }
        public DateTime? Dt { get; set; }
        public string? CustCode { get; set; }
        public string? CustName { get; set; }
        public string? LocnCode { get; set; }
        public string? TermCode { get; set; }
        public string? CurrCode { get; set; }
        public string? LpoNo { get; set; }
        public string? SmCode { get; set; }
        public string? SmName { get; set; }
        public DateTime? DelDt { get; set; }
        public string? TxnCode { get; set; }
        public string? DivnCode { get; set; }
    }

    // ── Helpers ─────────────────────────────────────────────────────────

    // Pre-discount line value via PROC_CALC_VALUE — matches what the SR insert
    // trigger checks. Falls back to qty*rate only when the routine is unavailable.
    private async Task<decimal> CalcLineValueAsync(string itemCode, string uomCode, decimal qty, decimal qtyLs, decimal rate, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(itemCode) || string.IsNullOrWhiteSpace(uomCode)) return qty * rate;
        try
        {
            var conn = _db.Database.GetDbConnection();
            var weOpened = conn.State != ConnectionState.Open;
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

    // Base-unit quantity via FN_GET_QTY_BU. Falls back to the raw qty when the
    // helper returns null or item/UOM is blank so a missing mapping never
    // zeroes the row.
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

    private async Task<(List<OtCustSaleRetItem> lines, decimal net)> BuildLinesAsync(
        List<SalesReturnItemDto> items, OtCustSaleRetHead head, Queue<long> itemIds, string uid, DateTime now, CancellationToken ct)
    {
        var lines = new List<OtCustSaleRetItem>();
        decimal net = 0;
        foreach (var it in items ?? new())
        {
            var qty = it.Qty ?? 0m;
            var rate = it.Rate ?? 0m;
            var disc = it.DiscPerc ?? 0m;
            // Lines pulled from an invoice already carry base-unit qty — the
            // pull modal's "remaining" figure is INVI_QTY_BU and the DB
            // trigger validates CSRI_QTY_BU against it. Force qtyLs=0 for
            // pulled rows so FN_GET_QTY_BU doesn't fold in a stale loose qty
            // and inflate qtyBu (ORA-20351 "Returning quantity exceeds…").
            var qtyLs = it.InviSysId != null ? 0m : (it.QtyLs ?? 0m);
            // Gross via PROC_CALC_VALUE — matches the DB trigger's own check.
            var gross = Math.Round(await CalcLineValueAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, rate, ct), 3);
            // Direct Disc Val wins verbatim over the %-based value — same rule
            // as the invoice / SO grids: user picks one field or the other.
            var discVal = it.DiscVal.HasValue && it.DiscVal.Value > 0
                ? Math.Round(it.DiscVal.Value, 3)
                : Math.Round(gross * disc / 100m, 3);
            var lineVal = gross - discVal;
            var qtyBu = await GetQtyBuAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, ct);
            lines.Add(new OtCustSaleRetItem
            {
                CsriSysId = itemIds.Dequeue(),
                CsriCsrhSysId = head.CsrhSysId,
                CsriItemCode = it.ItemCode ?? "",
                CsriUomCode = it.UomCode ?? "",
                CsriQty = qty,
                CsriQtyLs = qtyLs,
                CsriQtyBu = qtyBu,
                CsriResCode = it.ResCode ?? head.CsrhResCode ?? "",
                CsriRate = rate,
                CsriDiscPerc = disc,
                CsriFcDiscVal = discVal,
                CsriFcVal = lineVal,
                CsriItemDesc1 = string.IsNullOrWhiteSpace(it.Desc) ? it.ItemCode ?? "" : it.Desc!,
                CsriInviSysId = it.InviSysId,
                // Denormalized-from-header (matches Invoice — safe for trigger-less DBs)
                CsriCompCode = head.CsrhCompCode,
                CsriLocnCode = head.CsrhLocnCode,
                CsriDt = head.CsrhDt,
                CsriCrDt = now,
                CsriCrUid = uid,
            });
            net += lineVal;
        }
        return (lines, net);
    }

    private async Task<Queue<long>> NextValsAsync(string seqName, int n, CancellationToken ct)
    {
        var ids = new Queue<long>();
        for (int i = 0; i < n; i++)
        {
            var id = await _sql.ExecuteScalarAsync<long>($"SELECT {seqName}.NEXTVAL FROM dual", ct: ct);
            ids.Enqueue(id);
        }
        return ids;
    }

    private static object ToHeaderDto(OtCustSaleRetHead h) => new
    {
        sysId = h.CsrhSysId, no = h.CsrhNo,
        txnCode = h.CsrhTxnCode, date = h.CsrhDt,
        refFrom = h.CsrhRefFrom, refTxnCode = h.CsrhRefTxnCode, refNo = h.CsrhRefNo, refSysId = h.CsrhRefSysId,
        custCode = h.CsrhCustCode, locnCode = h.CsrhLocnCode, delLocnCode = h.CsrhDelLocnCode,
        currCode = h.CsrhCurrCode, divnCode = h.CsrhDivnCode,
        smCode = h.CsrhSmCode, exgeRate = h.CsrhExgeRate,
        remark = h.CsrhRemark, resCode = h.CsrhResCode, custRef = h.CsrhCustRef,
        docTotal = h.CsrhDocTotal,
        aprStatus = h.CsrhAprStatus, status = h.CsrhStatus, printStatus = h.CsrhPrintStatus,
        crUid = h.CsrhCrUid, crDt = h.CsrhCrDt, updUid = h.CsrhUpdUid, updDt = h.CsrhUpdDt,
    };

    private static string? Validate(SalesReturnDto d)
    {
        if (string.IsNullOrWhiteSpace(d.TxnCode)) return "Txn code is required.";
        if (string.IsNullOrWhiteSpace(d.CustCode)) return "Customer is required.";
        if (string.IsNullOrWhiteSpace(d.LocnCode)) return "Location is required.";
        if (string.IsNullOrWhiteSpace(d.CurrCode)) return "Currency is required.";
        if (string.IsNullOrWhiteSpace(d.SmCode)) return "Salesman is required.";
        return null;
    }

    private static string? ValidateItems(List<SalesReturnItemDto>? items)
    {
        if (items is null || items.Count == 0) return "At least one line is required.";
        foreach (var i in items)
        {
            if (string.IsNullOrWhiteSpace(i.ItemCode)) return "Item code is required on every line.";
            if (string.IsNullOrWhiteSpace(i.UomCode)) return "UOM is required on every line.";
            if ((i.Qty ?? 0) <= 0) return "Qty must be greater than zero on every line.";
            if (string.IsNullOrWhiteSpace(i.ResCode)) return "Reason is required on every line.";
        }
        return null;
    }
}

public class SalesReturnItemsDto
{
    public List<SalesReturnItemDto> Items { get; set; } = new();
}

/// <summary>Header inputs — mirrors InvoiceDto but scoped to the return columns.</summary>
public class SalesReturnDto
{
    /// <summary>The menu's MENU_TXN_CODE → CSRH_TXN_CODE.</summary>
    public string? TxnCode { get; set; }
    public string? CompCode { get; set; }
    public DateTime? Date { get; set; }
    // Ref (source doc)
    public string? RefFrom { get; set; }
    public string? RefTxnCode { get; set; }
    public int? RefNo { get; set; }
    public long? RefSysId { get; set; }
    // Parties / location
    public string? CustCode { get; set; }
    public string? LocnCode { get; set; }
    public string? DelLocnCode { get; set; }
    public string? CurrCode { get; set; }
    public string? DivnCode { get; set; }
    // More info
    public string? SmCode { get; set; }
    public decimal? ExgeRate { get; set; }
    public string? Remark { get; set; }
    public string? ResCode { get; set; }      // header-level reason (OM_REASON)
    public string? CustRef { get; set; }
    public List<SalesReturnItemDto> Items { get; set; } = new();
}

public class SalesReturnItemDto
{
    /// <summary>CSRI_SYS_ID — echoed by the client on edit; null on new lines.</summary>
    public long? SysId { get; set; }
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
    public string? Desc { get; set; }
    public string? ResCode { get; set; }
    /// <summary>Source OT_INVOICE_ITEM.INVI_SYS_ID when the line was pulled from a
    /// prior invoice via the item-pull flow. Persisted to CSRI_INVI_SYS_ID.</summary>
    public long? InviSysId { get; set; }
}

public class SalesReturnTaxCalcDto
{
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
}
