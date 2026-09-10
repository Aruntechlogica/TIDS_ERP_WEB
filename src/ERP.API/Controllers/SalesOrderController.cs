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
/// Sales orders — the OT_SO_* transaction, not a master. The header key
/// (SOH_SYS_ID) is generated, the lines carry multi-unit quantities, and the
/// header totals are computed from the lines, so this needs bespoke logic the
/// generic master engine cannot provide.
///
/// DEFERRED for now (agreed with the user), using safe placeholders:
///   • SOH_NO document numbering — saved as 0 until the numbering source is wired.
///   • SOI_QTY_BU base-unit conversion — set equal to SOI_QTY until the UOM
///     factor table is available.
///   • OT_SO_TAX — no tax rows are written yet; the tax total is 0.
/// Each is marked with a TODO so it is easy to find when we complete it.
/// </summary>
[Authorize]
[ApiController]
[Route("api/salesorders")]
public class SalesOrderController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly ISqlQuery _sql;

    public SalesOrderController(ERPDbContext db, ICurrentUserService currentUser, ISqlQuery sql)
    {
        _db = db;
        _currentUser = currentUser;
        _sql = sql;
    }

    // ── List ────────────────────────────────────────────────────────────
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var comp = _currentUser.CompCode;
        var rows = await _db.OtSoHeads
            .Where(h => comp == null || h.SohCompCode == comp)
            .OrderByDescending(h => h.SohSysId)
            .Take(500)
            .Select(h => new
            {
                sysId = h.SohSysId,
                no = h.SohNo,
                date = h.SohDt,
                custCode = h.SohCustCode,
                divnCode = h.SohDivnCode,
                locnCode = h.SohLocnCode,
                currCode = h.SohCurrCode,
                docTotal = h.SohDocTotal,
                aprStatus = h.SohAprStatus,
            })
            .ToListAsync(ct);
        return Ok(rows);
    }

    // ── Single (header + lines) ─────────────────────────────────────────
    [HttpGet("{sysId:long}")]
    public async Task<IActionResult> Get(long sysId, CancellationToken ct)
    {
        var h = await _db.OtSoHeads.FirstOrDefaultAsync(x => x.SohSysId == sysId, ct);
        if (h is null) return NotFound();

        // Pull raw columns first, then shape in memory. Projecting the boolean
        // (foc = SoiFocFlag == "Y") server-side makes EF emit a bare FALSE literal
        // that Oracle rejects with ORA-00904. Mirrors the invoice controller's Get.
        var itemRows = await _db.OtSoItems
            .Where(i => i.SoiSohSysId == sysId)
            .OrderBy(i => i.SoiSlNo)
            .Select(i => new
            {
                i.SoiSysId, i.SoiSlNo, i.SoiItemCode, i.SoiUomCode, i.SoiQty, i.SoiQtyLs,
                i.SoiRate, i.SoiDiscPerc, i.SoiFcDiscVal, i.SoiFcVal, i.SoiFocFlag, i.SoiItemDesc1,
            })
            .ToListAsync(ct);

        var items = itemRows.Select(i => new
        {
            sysId = i.SoiSysId, slNo = i.SoiSlNo, itemCode = i.SoiItemCode,
            uomCode = i.SoiUomCode, qty = i.SoiQty, qtyLs = i.SoiQtyLs,
            rate = i.SoiRate, discPerc = i.SoiDiscPerc, discVal = i.SoiFcDiscVal, fcVal = i.SoiFcVal,
            foc = i.SoiFocFlag == "Y", desc = i.SoiItemDesc1,
        }).ToList();

        return Ok(new { header = ToHeaderDto(h), items });
    }

    // ── Create (header + lines in one transaction) ──────────────────────
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SalesOrderDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var comp = _currentUser.CompCode ?? dto.CompCode ?? "";
        var now = DateTime.Now;

        // sys_id is a plain NUMBER with no identity/sequence here, so allocate
        // MAX+1. Good enough for now; a real sequence removes the race window.
        var nextHead = (await _db.OtSoHeads.MaxAsync(x => (long?)x.SohSysId, ct) ?? 0) + 1;
        var nextItem = (await _db.OtSoItems.MaxAsync(x => (long?)x.SoiSysId, ct) ?? 0) + 1;

        decimal net = 0;
        var lines = new List<OtSoItem>();
        short sl = 1;
        foreach (var it in dto.Items ?? new List<SalesOrderItemDto>())
        {
            var qty = it.Qty ?? 0;
            var rate = it.Rate ?? 0;
            var discPerc = it.DiscPerc ?? 0;
            var gross = qty * rate;
            // Direct Disc Val wins verbatim over the computed %-based value —
            // same rule as the invoice grid: users pick one field or the other.
            var discVal = it.DiscVal.HasValue && it.DiscVal.Value > 0
                ? Math.Round(it.DiscVal.Value, 3)
                : Math.Round(gross * discPerc / 100m, 3);
            var lineVal = gross - discVal;
            net += lineVal;

            var qtyLs = it.QtyLs ?? 0;
            var qtyBu = await GetQtyBuAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, ct);
            lines.Add(new OtSoItem
            {
                SoiSysId = nextItem++,
                SoiSohSysId = nextHead,
                SoiItemCode = it.ItemCode ?? "",
                SoiUomCode = it.UomCode ?? "",
                SoiQty = qty,
                SoiQtyLs = qtyLs,
                SoiQtyBu = qtyBu,
                SoiRate = rate,
                SoiDiscPerc = discPerc,
                SoiFcDiscVal = discVal,
                SoiFcVal = lineVal,
                SoiItemDesc1 = string.IsNullOrWhiteSpace(it.Desc) ? "0" : it.Desc!,
                SoiFocFlag = it.Foc == true ? "Y" : "N",
                SoiSlNo = sl++,
                SoiCrDt = now,
                SoiCrUid = uid,
            });
        }

        var head = new OtSoHead
        {
            SohSysId = nextHead,
            SohCompCode = comp,
            // The menu's MENU_TXN_CODE (OM_TXN.TXN_CODE) when supplied; "SO" otherwise.
            SohTxnCode = string.IsNullOrWhiteSpace(dto.TxnCode) ? "SO" : dto.TxnCode!.Trim().ToUpperInvariant(),
            SohNo = 0,                            // filled from O_GEN_DOC_NO just before SaveChanges
            SohDt = dto.Date ?? now,
            // DB check constraint OT_SO_HEAD_C14 only allows 'D' (direct) or 'SO'.
            SohRefFrom = "D",                     // direct entry
            SohCustCode = dto.CustCode ?? "",
            SohLocnCode = dto.LocnCode ?? "",
            SohCurrCode = dto.CurrCode ?? "",
            SohExgeRate = dto.ExgeRate ?? 1m,
            SohDelDt = dto.DelDt ?? dto.Date ?? now,
            SohSmCode = dto.SmCode ?? "",
            SohLpoNo = dto.LpoNo,
            SohLpoDt = dto.LpoDt,
            SohTermCode = dto.TermCode ?? "",
            SohDiscPerc = 0,
            SohFcDiscVal = 0,
            // DB check constraint OT_SO_HEAD_C1 only allows 'C' or 'L'.
            SohResAt = "C",
            SohAprStatus = "N",                   // starts unapproved
            SohDivnCode = dto.DivnCode ?? "",
            SohRemark = dto.Remark,
            SohLcNo = dto.LcNo,
            // Address block copied onto the header so the invoice's snapshot
            // survives later edits to the customer master.
            SohCustName = dto.CustName,
            SohCustPhonNo = long.TryParse(dto.CustPhone, out var p) ? p : (long?)null,
            SohCustAdd1 = dto.CustAdd1,
            SohCustAdd2 = dto.CustAdd2,
            SohCustAdd3 = dto.CustAdd3,
            SohCustCouCode = dto.CustCouCode,
            SohCustCitCode = dto.CustCitCode,
            SohCustAreCode = dto.CustAreCode,
            SohDelAdd1 = dto.DelAdd1,
            SohDelAdd2 = dto.DelAdd2,
            SohDelAdd3 = dto.DelAdd3,
            SohDocTotal = net,
            SohLcNetTotal = net,
            SohLcTaxTotal = 0,                    // TODO: tax → OT_SO_TAX
            SohLcGrossVal = net,
            SohLcDiscVal = 0,
            SohCrDt = now,
            SohCrUid = uid,
        };

        _db.OtSoHeads.Add(head);
        _db.OtSoItems.AddRange(lines);

        try
        {
            // Allocate the document number. Prefer the legacy Oracle procedure
            // O_GEN_DOC_NO (same helper the invoice save uses) so numbers come
            // from OM_TXN_DOC_RANGE. When that table has no row for this
            // (comp, txn) — legacy SO codes typically don't yet — the procedure
            // raises ORA-20486; fall back to MAX(SOH_NO)+1 scoped to (comp,
            // txn) so the save still succeeds without colliding on OT_SO_HEAD_UK.
            await using var trx = await _db.Database.BeginTransactionAsync(ct);
            try
            {
                head.SohNo = await _sql.GenDocNoAsync(head.SohCompCode, head.SohTxnCode, ct);
            }
            catch (Exception ex) when (ex.GetBaseException().Message.Contains("ORA-20486"))
            {
                // Matches by message text (ORA-20486 = "Document number is
                // not available") so we don't have to reach for the Oracle
                // driver's exception type in the API project.
                var maxNo = await _db.OtSoHeads
                    .Where(x => x.SohCompCode == head.SohCompCode && x.SohTxnCode == head.SohTxnCode)
                    .MaxAsync(x => (long?)x.SohNo, ct) ?? 0;
                head.SohNo = maxNo + 1;
            }
            await _db.SaveChangesAsync(ct);
            await _db.Entry(head).ReloadAsync(ct);
            await trx.CommitAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            return BadRequest(ex.GetBaseException().Message);
        }

        return Ok(new { sysId = head.SohSysId, no = head.SohNo });
    }

    // ── Save items (replace all lines) — mirrors the invoice's items-save flow
    // so the frontend can save the header first and then send the lines from
    // the Items modal. Existing rows for this SO are wiped and rewritten in
    // one transaction; the header totals are recomputed from the new lines.
    [HttpPost("{sysId:long}/items")]
    public async Task<IActionResult> SaveItems(long sysId, [FromBody] List<SalesOrderItemDto> items, CancellationToken ct)
    {
        var head = await _db.OtSoHeads.FirstOrDefaultAsync(h => h.SohSysId == sysId, ct);
        if (head is null) return NotFound();

        // Validate incoming rows before touching anything.
        foreach (var it in items ?? new List<SalesOrderItemDto>())
        {
            if (string.IsNullOrWhiteSpace(it.ItemCode)) return BadRequest("Every line needs an item.");
            if (string.IsNullOrWhiteSpace(it.UomCode)) return BadRequest("Every line needs a UOM.");
            if ((it.Qty ?? 0) <= 0) return BadRequest("Every line needs a quantity.");
        }

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;

        var existing = await _db.OtSoItems.Where(i => i.SoiSohSysId == sysId).ToListAsync(ct);
        _db.OtSoItems.RemoveRange(existing);

        var nextItem = (await _db.OtSoItems.MaxAsync(x => (long?)x.SoiSysId, ct) ?? 0) + 1;
        decimal net = 0;
        short sl = 1;
        foreach (var it in items ?? new List<SalesOrderItemDto>())
        {
            var qty = it.Qty ?? 0;
            var rate = it.Rate ?? 0;
            var discPerc = it.DiscPerc ?? 0;
            // Gross via PROC_CALC_VALUE — matches what the DB trigger checks.
            var gross = Math.Round(await CalcLineValueAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, it.QtyLs ?? 0, rate, ct), 3);
            var discVal = it.DiscVal.HasValue && it.DiscVal.Value > 0
                ? Math.Round(it.DiscVal.Value, 3)
                : Math.Round(gross * discPerc / 100m, 3);
            var lineVal = gross - discVal;
            net += lineVal;
            var qtyLs = it.QtyLs ?? 0;
            var qtyBu = await GetQtyBuAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, ct);
            _db.OtSoItems.Add(new OtSoItem
            {
                SoiSysId = nextItem++,
                SoiSohSysId = sysId,
                SoiItemCode = it.ItemCode ?? "",
                SoiUomCode = it.UomCode ?? "",
                SoiQty = qty,
                SoiQtyLs = qtyLs,
                SoiQtyBu = qtyBu,
                SoiRate = rate,
                SoiDiscPerc = discPerc,
                SoiFcDiscVal = discVal,
                SoiFcVal = lineVal,
                SoiItemDesc1 = string.IsNullOrWhiteSpace(it.Desc) ? "0" : it.Desc!,
                SoiFocFlag = it.Foc == true ? "Y" : "N",
                SoiSlNo = sl++,
                SoiCrDt = now,
                SoiCrUid = uid,
            });
        }

        head.SohDocTotal = net;
        head.SohLcNetTotal = net;
        head.SohLcGrossVal = net;
        head.SohLcDiscVal = 0;
        head.SohLcTaxTotal = 0;
        head.SohUpdDt = now;
        head.SohUpdUid = uid;

        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }

        // Echo the freshly-saved rows back so the client can rehydrate the
        // grid with real sysIds — matches the invoice items endpoint.
        var savedRows = await _db.OtSoItems
            .Where(i => i.SoiSohSysId == sysId)
            .OrderBy(i => i.SoiSlNo)
            .Select(i => new
            {
                i.SoiSysId, i.SoiSlNo, i.SoiItemCode, i.SoiUomCode, i.SoiQty, i.SoiQtyLs,
                i.SoiRate, i.SoiDiscPerc, i.SoiFcDiscVal, i.SoiFcVal, i.SoiFocFlag, i.SoiItemDesc1,
            })
            .ToListAsync(ct);
        var savedItems = savedRows.Select(i => new
        {
            sysId = i.SoiSysId, slNo = i.SoiSlNo, itemCode = i.SoiItemCode,
            uomCode = i.SoiUomCode, qty = i.SoiQty, qtyLs = i.SoiQtyLs,
            rate = i.SoiRate, discPerc = i.SoiDiscPerc, discVal = i.SoiFcDiscVal, fcVal = i.SoiFcVal,
            foc = i.SoiFocFlag == "Y", desc = i.SoiItemDesc1,
        }).ToList();
        return Ok(new { sysId = head.SohSysId, docTotal = net, items = savedItems });
    }

    // ── Live tax value for one grid line — mirrors the invoice's /tax-calc.
    // Returns the tax VALUE from the ERP's TIDS_TAX_CALCULATE function using
    // the saved header for its tax context (customer / currency / txn code).
    [HttpPost("{sysId:long}/tax-calc")]
    public async Task<IActionResult> TaxCalc(long sysId, [FromBody] SoTaxCalcDto dto, CancellationToken ct)
    {
        var head = await _db.OtSoHeads.FirstOrDefaultAsync(x => x.SohSysId == sysId, ct);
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

        var tax = Math.Round(await CalcSoLineTaxAsync(head, sysId, dto.ItemCode!, qtyBu, gross, discVal, lineVal, uid, ct), 3);
        return Ok(new { taxVal = tax, net = lineVal });
    }

    // Pre-discount line value via PROC_CALC_VALUE — the same routine the SO
    // insert trigger uses to check SOI_FC_VAL. Falls back to qty*rate only when
    // the routine is unavailable.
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

    // Base-unit quantity via the Oracle helper FN_GET_QTY_BU. Falls back to the
    // raw qty when the helper returns null or the item/UOM is blank so a missing
    // mapping never zeroes the row.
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

    // Call the legacy Oracle function TIDS_TAX_CALCULATE for one SO line. Uses
    // the SAME context signature as the invoice screen ('I' / 'INV') because
    // the tax rules on this database are keyed on the invoice document type;
    // calling with ('S' / 'SO') resolved to a zero-tax fallback and the grid
    // showed no tax value. Ref/SO links stay 0 for a direct-entry SO.
    private async Task<decimal> CalcSoLineTaxAsync(OtSoHead h, long sohSysId, string itemCode,
        decimal qtyBu, decimal fcValWithoutDisc, decimal fcDiscVal, decimal fcVal, string uid, CancellationToken ct)
    {
        const string sql = @"SELECT NVL(TIDS_TAX_CALCULATE(
            :CustCode, NULL, :SohSysId, 'I', 'INSERT', 'INV', :TxnCode, :ItemCode,
            :QtyBu, :ValWithoutDisc, :DiscVal, :FcVal, 0, 0, :CrUid, :RefFrom,
            :RefSysId, :SoiSysId, :CompCode, :Dt, :CurrCode, :ExgeRate), 0) FROM DUAL";
        var val = await _sql.ExecuteScalarAsync<decimal?>(sql, new
        {
            CustCode = h.SohCustCode ?? "",
            SohSysId = sohSysId,
            TxnCode = h.SohTxnCode ?? "SO",
            ItemCode = itemCode,
            QtyBu = qtyBu,
            ValWithoutDisc = fcValWithoutDisc,
            DiscVal = fcDiscVal,
            FcVal = fcVal,
            CrUid = uid,
            RefFrom = string.IsNullOrWhiteSpace(h.SohRefFrom) ? "D" : h.SohRefFrom!,
            RefSysId = 0,
            SoiSysId = 0,
            CompCode = h.SohCompCode ?? "",
            Dt = h.SohDt,
            CurrCode = h.SohCurrCode ?? "",
            ExgeRate = h.SohExgeRate,
        }, ct);
        return val ?? 0m;
    }

    private static string? Validate(SalesOrderDto d)
    {
        if (string.IsNullOrWhiteSpace(d.CustCode)) return "Customer is required.";
        if (string.IsNullOrWhiteSpace(d.LocnCode)) return "Location is required.";
        if (string.IsNullOrWhiteSpace(d.CurrCode)) return "Currency is required.";
        if (string.IsNullOrWhiteSpace(d.DivnCode)) return "Division is required.";
        if (string.IsNullOrWhiteSpace(d.SmCode)) return "Salesman is required.";
        if (string.IsNullOrWhiteSpace(d.TermCode)) return "Terms are required.";
        // Items are optional here — the invoice-style flow lets the header be
        // saved first and items added in a second step. Rows that ARE supplied
        // still have to be complete.
        if (d.Items is not null)
        {
            foreach (var it in d.Items)
            {
                if (string.IsNullOrWhiteSpace(it.ItemCode)) return "Every line needs an item.";
                if (string.IsNullOrWhiteSpace(it.UomCode)) return "Every line needs a UOM.";
                if ((it.Qty ?? 0) <= 0) return "Every line needs a quantity.";
            }
        }
        return null;
    }

    private static object ToHeaderDto(OtSoHead h) => new
    {
        sysId = h.SohSysId, no = h.SohNo, date = h.SohDt, custCode = h.SohCustCode,
        locnCode = h.SohLocnCode, currCode = h.SohCurrCode, divnCode = h.SohDivnCode,
        smCode = h.SohSmCode, termCode = h.SohTermCode, lpoNo = h.SohLpoNo, lpoDt = h.SohLpoDt,
        delDt = h.SohDelDt, exgeRate = h.SohExgeRate,
        lcNo = h.SohLcNo, remark = h.SohRemark, docTotal = h.SohDocTotal, aprStatus = h.SohAprStatus,
        custName = h.SohCustName, custPhone = h.SohCustPhonNo == null ? null : h.SohCustPhonNo.ToString(),
        custAdd1 = h.SohCustAdd1, custAdd2 = h.SohCustAdd2, custAdd3 = h.SohCustAdd3,
        custCouCode = h.SohCustCouCode, custCitCode = h.SohCustCitCode, custAreCode = h.SohCustAreCode,
        delAdd1 = h.SohDelAdd1, delAdd2 = h.SohDelAdd2, delAdd3 = h.SohDelAdd3,
    };

    // ── Update header (edit uses the same form) ─────────────────────────
    [HttpPut("{sysId:long}")]
    public async Task<IActionResult> Update(long sysId, [FromBody] SalesOrderDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);

        var head = await _db.OtSoHeads.FirstOrDefaultAsync(x => x.SohSysId == sysId, ct);
        if (head is null) return NotFound();

        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;

        // Header identity fields are immutable after the SO is saved — same
        // rule as the invoice header. Dependent data (items, stock context,
        // customer/term/currency-linked configuration) is keyed on these
        // values. Return a clean 400 rather than silently ignoring a change.
        static string? Locked(string label, string? incoming, string current)
            => (!string.IsNullOrWhiteSpace(incoming)
                && !string.Equals(incoming, current, StringComparison.OrdinalIgnoreCase))
                ? $"{label} cannot be changed after the sales order header is saved."
                : null;
        var lockErr = Locked("Division", dto.DivnCode, head.SohDivnCode ?? "")
                   ?? Locked("Customer", dto.CustCode, head.SohCustCode ?? "")
                   ?? Locked("Location", dto.LocnCode, head.SohLocnCode ?? "")
                   ?? Locked("Term", dto.TermCode, head.SohTermCode ?? "")
                   ?? Locked("Currency", dto.CurrCode, head.SohCurrCode ?? "")
                   ?? Locked("Salesman", dto.SmCode, head.SohSmCode ?? "");
        if (lockErr != null) return BadRequest(lockErr);

        head.SohDt = dto.Date ?? head.SohDt;
        head.SohExgeRate = dto.ExgeRate ?? head.SohExgeRate;
        head.SohDelDt = dto.DelDt ?? head.SohDelDt;
        head.SohLpoNo = dto.LpoNo;
        head.SohLpoDt = dto.LpoDt;
        head.SohLcNo = dto.LcNo;
        head.SohRemark = dto.Remark;
        head.SohCustName = dto.CustName;
        head.SohCustPhonNo = long.TryParse(dto.CustPhone, out var p) ? p : (long?)null;
        head.SohCustAdd1 = dto.CustAdd1;
        head.SohCustAdd2 = dto.CustAdd2;
        head.SohCustAdd3 = dto.CustAdd3;
        head.SohCustCouCode = dto.CustCouCode;
        head.SohCustCitCode = dto.CustCitCode;
        head.SohCustAreCode = dto.CustAreCode;
        head.SohDelAdd1 = dto.DelAdd1;
        head.SohDelAdd2 = dto.DelAdd2;
        head.SohDelAdd3 = dto.DelAdd3;
        head.SohUpdDt = now;
        head.SohUpdUid = uid;

        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) { return BadRequest(ex.GetBaseException().Message); }

        return Ok(new { sysId = head.SohSysId, no = head.SohNo });
    }
}

public class SalesOrderDto
{
    /// <summary>The menu's MENU_TXN_CODE → SOH_TXN_CODE. Falls back to "SO".</summary>
    public string? TxnCode { get; set; }
    public string? CompCode { get; set; }
    public DateTime? Date { get; set; }
    public string? CustCode { get; set; }
    public string? LocnCode { get; set; }
    public string? CurrCode { get; set; }
    public string? DivnCode { get; set; }
    public string? SmCode { get; set; }
    public string? TermCode { get; set; }
    public decimal? ExgeRate { get; set; }
    public DateTime? DelDt { get; set; }
    public string? LpoNo { get; set; }
    public DateTime? LpoDt { get; set; }
    public string? LcNo { get; set; }
    public string? Remark { get; set; }
    // Customer + delivery address (SOH_CUST_* / SOH_DEL_*). Optional; when
    // omitted the row is written as-is (null / blank) — the UI defaults them
    // from the customer master before posting.
    public string? CustName { get; set; }
    public string? CustPhone { get; set; }
    public string? CustAdd1 { get; set; }
    public string? CustAdd2 { get; set; }
    public string? CustAdd3 { get; set; }
    public string? CustCouCode { get; set; }
    public string? CustCitCode { get; set; }
    public string? CustAreCode { get; set; }
    public string? DelAdd1 { get; set; }
    public string? DelAdd2 { get; set; }
    public string? DelAdd3 { get; set; }
    public List<SalesOrderItemDto> Items { get; set; } = new();
}

public class SalesOrderItemDto
{
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
    public bool? Foc { get; set; }
    public string? Desc { get; set; }
}

/// <summary>Body of POST /api/salesorders/{id}/tax-calc — one grid line.</summary>
public class SoTaxCalcDto
{
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
}
