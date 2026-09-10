using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// Material Receipt Voucher (menu code MRV). Writes into OT_GR_HEAD /
/// OT_GR_ITEM / OT_GR_TAX / OT_GR_EXP — same shape as the invoice tables
/// but goods-receipt side (supplier → location). Direct entry is the only
/// ref-from supported here; PO/SI pull will layer on top of the same
/// endpoints later.
/// </summary>
[Authorize]
[ApiController]
[Route("api/material-receipts")]
public class MaterialReceiptController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly ISqlQuery _sql;

    public MaterialReceiptController(ERPDbContext db, ICurrentUserService currentUser, ISqlQuery sql)
    { _db = db; _currentUser = currentUser; _sql = sql; }

    // ── List ──────────────────────────────────────────────────────────────
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string txnCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return Ok(Array.Empty<object>());
        var comp = _currentUser.CompCode ?? "";
        var t = txnCode.Trim().ToUpperInvariant();
        var rows = await _db.OtGrHeads
            .Where(h => h.GhCompCode == comp && h.GhTxnCode == t)
            .OrderByDescending(h => h.GhSysId)
            .Select(h => new
            {
                sysId = h.GhSysId, no = h.GhNo, date = h.GhDt,
                suppCode = h.GhSuppCode, locnCode = h.GhLocnCode,
                currCode = h.GhCurrCode, divnCode = h.GhDivnCode,
                docTotal = h.GhDocTotal, aprStatus = h.GhAprStatus, status = h.GhStatus,
                suppInvRef = h.GhSuppInvRef, suppInvDt = h.GhSuppInvDt,
            })
            .ToListAsync(ct);
        return Ok(rows);
    }

    // ── Get one ───────────────────────────────────────────────────────────
    [HttpGet("{sysId:long}")]
    public async Task<IActionResult> Get(long sysId, CancellationToken ct)
    {
        var h = await _db.OtGrHeads.FirstOrDefaultAsync(x => x.GhSysId == sysId, ct);
        if (h is null) return NotFound();
        var itemRows = await _db.OtGrItems
            .Where(i => i.GiGhSysId == sysId)
            .OrderBy(i => i.GiSysId)
            .Select(i => new
            {
                i.GiSysId, i.GiItemCode, i.GiUomCode,
                i.GiShipQty, i.GiShipQtyLs, i.GiQty, i.GiQtyLs,
                i.GiRate, i.GiDiscPerc, i.GiFcDiscVal, i.GiFcVal,
                i.GiFocFlagYn, i.GiItemDesc1,
            })
            .ToListAsync(ct);
        var items = itemRows.Select(i => new
        {
            sysId = i.GiSysId, itemCode = i.GiItemCode, uomCode = i.GiUomCode,
            shipQty = i.GiShipQty, shipQtyLs = i.GiShipQtyLs,
            qty = i.GiQty, qtyLs = i.GiQtyLs,
            rate = i.GiRate, discPerc = i.GiDiscPerc, discVal = i.GiFcDiscVal, fcVal = i.GiFcVal,
            foc = i.GiFocFlagYn == "Y", desc = i.GiItemDesc1,
        }).ToList();
        return Ok(new
        {
            header = new
            {
                sysId = h.GhSysId, no = h.GhNo, txnCode = h.GhTxnCode, date = h.GhDt,
                refFrom = h.GhRefFrom, refTxnCode = h.GhRefTxnCode, refNo = h.GhRefNo, refSysId = h.GhRefSysId,
                suppCode = h.GhSuppCode, locnCode = h.GhLocnCode,
                currCode = h.GhCurrCode, divnCode = h.GhDivnCode, exgeRate = h.GhExgeRate,
                suppDelRef = h.GhSuppDelRef, suppInvRef = h.GhSuppInvRef, suppInvDt = h.GhSuppInvDt,
                discPerc = h.GhDiscPerc, discVal = h.GhFcDiscVal,
                remark = h.GhRemark, aprStatus = h.GhAprStatus, status = h.GhStatus,
                docTotal = h.GhDocTotal,
                crUid = h.GhCrUid, crDt = h.GhCrDt, updUid = h.GhUpdUid, updDt = h.GhUpdDt,
            },
            items,
        });
    }

    // ── Next-no preview (uses O_GEN_DOC_NO — same as invoice). ────────────
    [HttpGet("next-no")]
    public async Task<IActionResult> NextNo([FromQuery] string txnCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");
        var comp = _currentUser.CompCode;
        if (string.IsNullOrWhiteSpace(comp)) return Ok(new { no = 0 });
        var t = txnCode.Trim().ToUpperInvariant();
        var curr = await _db.OmTxnDocRanges
            .Where(x => x.TxndCompCode == comp && x.TxndTxnCode == t)
            .Select(x => (long?)x.TxndCurrNo)
            .FirstOrDefaultAsync(ct);
        return Ok(new { no = curr ?? 0 });
    }

    // ── Create ────────────────────────────────────────────────────────────
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] MrvDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var comp = _currentUser.CompCode ?? dto.CompCode ?? "";
        var now = DateTime.Now;

        await using var trx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var headSysId = await _sql.ExecuteScalarAsync<long>(
                "SELECT SEQ_OT_GR_HEAD.NEXTVAL FROM dual", ct: ct);

            var head = new OtGrHead
            {
                GhSysId = headSysId,
                GhCompCode = comp,
                GhTxnCode = string.IsNullOrWhiteSpace(dto.TxnCode) ? "MRV" : dto.TxnCode!.Trim().ToUpperInvariant(),
                GhNo = 0,
                GhDt = dto.Date ?? now,
                GhAcntYearMth = new DateTime((dto.Date ?? now).Year, (dto.Date ?? now).Month, 1),
                GhRefFrom = string.IsNullOrWhiteSpace(dto.RefFrom) ? "D" : dto.RefFrom!,
                GhRefTxnCode = Blank(dto.RefTxnCode),
                GhRefNo = dto.RefNo,
                GhRefSysId = dto.RefSysId,
                GhLocnCode = dto.LocnCode ?? "",
                GhSuppCode = dto.SuppCode ?? "",
                GhSuppDelRef = Blank(dto.SuppDelRef),
                GhSuppInvRef = Blank(dto.SuppInvRef),
                GhSuppInvDt = dto.SuppInvDt,
                GhCurrCode = Blank(dto.CurrCode),
                GhExgeRate = dto.ExgeRate,
                GhDiscPerc = dto.DiscPerc,
                GhFcDiscVal = dto.DiscVal,
                GhDivnCode = Blank(dto.DivnCode),
                GhRemark = Blank(dto.Remark),
                GhBoeFlag = "N",
                GhCrDt = now, GhCrUid = uid,
                GhCustomsDeposit = 0,
            };
            head.GhNo = await _sql.GenDocNoAsync(head.GhCompCode, head.GhTxnCode, ct);
            _db.OtGrHeads.Add(head);
            await _db.SaveChangesAsync(ct);

            if (dto.Items?.Count > 0)
            {
                var itemIds = await NextValsAsync("SEQ_OT_GR_ITEM", dto.Items.Count, ct);
                var (lines, net) = await BuildLinesAsync(dto.Items, head, itemIds, uid, now, ct);
                _db.OtGrItems.AddRange(lines);
                head.GhDocTotal = net;
                await _db.SaveChangesAsync(ct);
            }
            await trx.CommitAsync(ct);
            return Ok(new { sysId = head.GhSysId, no = head.GhNo });
        }
        catch (Exception ex) { await trx.RollbackAsync(ct); return BadRequest(ex.GetBaseException().Message); }
    }

    // ── Update header + re-save all items ─────────────────────────────────
    [HttpPut("{sysId:long}")]
    public async Task<IActionResult> Update(long sysId, [FromBody] MrvDto dto, CancellationToken ct)
    {
        var err = Validate(dto);
        if (err != null) return BadRequest(err);
        var head = await _db.OtGrHeads.FirstOrDefaultAsync(x => x.GhSysId == sysId, ct);
        if (head is null) return NotFound();
        if (head.GhStatus != null) return BadRequest("Document cannot be modified after confirmation.");
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;
        head.GhDt = dto.Date ?? head.GhDt;
        head.GhSuppCode = dto.SuppCode ?? head.GhSuppCode;
        head.GhLocnCode = dto.LocnCode ?? head.GhLocnCode;
        head.GhCurrCode = Blank(dto.CurrCode) ?? head.GhCurrCode;
        head.GhDivnCode = Blank(dto.DivnCode) ?? head.GhDivnCode;
        head.GhExgeRate = dto.ExgeRate ?? head.GhExgeRate;
        head.GhSuppDelRef = Blank(dto.SuppDelRef);
        head.GhSuppInvRef = Blank(dto.SuppInvRef);
        head.GhSuppInvDt = dto.SuppInvDt;
        head.GhDiscPerc = dto.DiscPerc;
        head.GhFcDiscVal = dto.DiscVal;
        head.GhRemark = Blank(dto.Remark);
        head.GhUpdDt = now; head.GhUpdUid = uid;
        await _db.SaveChangesAsync(ct);
        return Ok(new { sysId = head.GhSysId, no = head.GhNo });
    }

    // ── Save items (replace all rows on an existing MRV) ──────────────────
    [HttpPost("{sysId:long}/items")]
    public async Task<IActionResult> SaveItems(long sysId, [FromBody] MrvItemsDto dto, CancellationToken ct)
    {
        var head = await _db.OtGrHeads.FirstOrDefaultAsync(x => x.GhSysId == sysId, ct);
        if (head is null) return NotFound();
        if (head.GhStatus != null) return BadRequest("Document cannot be modified after confirmation.");
        var errItems = ValidateItems(dto.Items);
        if (errItems != null) return BadRequest(errItems);
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;
        await using var trx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var existing = await _db.OtGrItems.Where(i => i.GiGhSysId == sysId).ToListAsync(ct);
            _db.OtGrItems.RemoveRange(existing);
            await _db.SaveChangesAsync(ct);
            var itemIds = await NextValsAsync("SEQ_OT_GR_ITEM", dto.Items?.Count ?? 0, ct);
            var (lines, net) = await BuildLinesAsync(dto.Items ?? new(), head, itemIds, uid, now, ct);
            _db.OtGrItems.AddRange(lines);
            head.GhDocTotal = net;
            head.GhUpdDt = now; head.GhUpdUid = uid;
            await _db.SaveChangesAsync(ct);
            await trx.CommitAsync(ct);
        }
        catch (Exception ex) { await trx.RollbackAsync(ct); return BadRequest(ex.GetBaseException().Message); }

        var savedRows = await _db.OtGrItems
            .Where(i => i.GiGhSysId == sysId)
            .OrderBy(i => i.GiSysId)
            .Select(i => new
            {
                sysId = i.GiSysId, itemCode = i.GiItemCode, uomCode = i.GiUomCode,
                qty = i.GiQty, qtyLs = i.GiQtyLs, rate = i.GiRate,
                discPerc = i.GiDiscPerc, discVal = i.GiFcDiscVal, fcVal = i.GiFcVal,
                foc = i.GiFocFlagYn == "Y", desc = i.GiItemDesc1,
            })
            .ToListAsync(ct);
        return Ok(new { sysId, docTotal = head.GhDocTotal, items = savedRows });
    }

    // ── Delete (only while unconfirmed) ───────────────────────────────────
    [HttpDelete("{sysId:long}")]
    public async Task<IActionResult> Delete(long sysId, CancellationToken ct)
    {
        var head = await _db.OtGrHeads.FirstOrDefaultAsync(x => x.GhSysId == sysId, ct);
        if (head is null) return NotFound();
        if (head.GhStatus != null) return BadRequest("Confirmed MRV cannot be deleted.");
        await using var trx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var items = await _db.OtGrItems.Where(i => i.GiGhSysId == sysId).ToListAsync(ct);
            _db.OtGrItems.RemoveRange(items);
            _db.OtGrHeads.Remove(head);
            await _db.SaveChangesAsync(ct);
            await trx.CommitAsync(ct);
            return NoContent();
        }
        catch (Exception ex) { await trx.RollbackAsync(ct); return BadRequest(ex.GetBaseException().Message); }
    }

    // ── Helpers ───────────────────────────────────────────────────────────
    private async Task<(List<OtGrItem> lines, decimal net)> BuildLinesAsync(
        List<MrvItemDto> items, OtGrHead head, Queue<long> itemIds, string uid, DateTime now, CancellationToken ct)
    {
        var lines = new List<OtGrItem>();
        decimal net = 0;
        foreach (var it in items ?? new())
        {
            var qty = it.Qty ?? 0m;
            var qtyLs = it.QtyLs ?? 0m;
            var rate = it.Rate ?? 0m;
            var discPerc = it.DiscPerc ?? 0m;
            var qtyBu = await GetQtyBuAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, ct);
            var gross = Math.Round(await CalcLineValueAsync(it.ItemCode ?? "", it.UomCode ?? "", qty, qtyLs, rate, ct), 3);
            var discVal = it.DiscVal.HasValue && it.DiscVal.Value > 0
                ? Math.Round(it.DiscVal.Value, 3)
                : Math.Round(gross * discPerc / 100m, 3);
            var lineVal = gross - discVal;
            net += lineVal;
            lines.Add(new OtGrItem
            {
                GiSysId = itemIds.Dequeue(),
                GiGhSysId = head.GhSysId,
                GiItemCode = it.ItemCode ?? "",
                GiUomCode = it.UomCode ?? "",
                GiShipQty = it.ShipQty ?? qty,
                GiShipQtyLs = it.ShipQtyLs ?? qtyLs,
                GiShipQtyBu = qtyBu,
                GiQty = qty,
                GiQtyLs = qtyLs,
                GiQtyBu = qtyBu,
                GiSriQtyBu = 0,
                GiRate = rate,
                GiDiscPerc = discPerc,
                GiFcDiscVal = discVal,
                GiFcVal = lineVal,
                GiFocFlagYn = it.Foc == true ? "Y" : "N",
                GiExpAllocYn = "Y",
                GiItemDesc1 = string.IsNullOrWhiteSpace(it.Desc) ? it.ItemCode : it.Desc,
                GiCompCode = head.GhCompCode,
                GiLocnCode = head.GhLocnCode,
                GiDt = head.GhDt,
                GiCrDt = now, GiCrUid = uid,
            });
        }
        return (lines, net);
    }

    private async Task<Queue<long>> NextValsAsync(string seqName, int n, CancellationToken ct)
    {
        var ids = new Queue<long>();
        for (int i = 0; i < n; i++)
            ids.Enqueue(await _sql.ExecuteScalarAsync<long>($"SELECT {seqName}.NEXTVAL FROM dual", ct: ct));
        return ids;
    }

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
            finally { if (weOpened) await _db.Database.CloseConnectionAsync(); }
        }
        catch { return qty * rate; }
    }

    private static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static string? Validate(MrvDto d)
    {
        if (string.IsNullOrWhiteSpace(d.TxnCode)) return "Txn code is required.";
        if (string.IsNullOrWhiteSpace(d.SuppCode)) return "Supplier is required.";
        if (string.IsNullOrWhiteSpace(d.LocnCode)) return "Location is required.";
        if (string.IsNullOrWhiteSpace(d.CurrCode)) return "Currency is required.";
        return null;
    }

    private static string? ValidateItems(List<MrvItemDto>? items)
    {
        if (items is null || items.Count == 0) return "At least one line is required.";
        foreach (var i in items)
        {
            if (string.IsNullOrWhiteSpace(i.ItemCode)) return "Item code is required on every line.";
            if (string.IsNullOrWhiteSpace(i.UomCode)) return "UOM is required on every line.";
            if ((i.Qty ?? 0) <= 0) return "Qty must be greater than zero on every line.";
        }
        return null;
    }
}

public class MrvDto
{
    public string? TxnCode { get; set; }
    public string? CompCode { get; set; }
    public DateTime? Date { get; set; }
    public string? RefFrom { get; set; }
    public string? RefTxnCode { get; set; }
    public int? RefNo { get; set; }
    public long? RefSysId { get; set; }
    public string? SuppCode { get; set; }
    public string? LocnCode { get; set; }
    public string? CurrCode { get; set; }
    public string? DivnCode { get; set; }
    public decimal? ExgeRate { get; set; }
    public string? SuppDelRef { get; set; }
    public string? SuppInvRef { get; set; }
    public DateTime? SuppInvDt { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
    public string? Remark { get; set; }
    public List<MrvItemDto> Items { get; set; } = new();
}

public class MrvItemsDto { public List<MrvItemDto> Items { get; set; } = new(); }

public class MrvItemDto
{
    public long? SysId { get; set; }
    public string? ItemCode { get; set; }
    public string? UomCode { get; set; }
    public decimal? ShipQty { get; set; }
    public decimal? ShipQtyLs { get; set; }
    public decimal? Qty { get; set; }
    public decimal? QtyLs { get; set; }
    public decimal? Rate { get; set; }
    public decimal? DiscPerc { get; set; }
    public decimal? DiscVal { get; set; }
    public bool? Foc { get; set; }
    public string? Desc { get; set; }
}
