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
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// Sales-side master lookups shared by Sales Invoice, Sales Return, Sales Order
/// and any future 'SA*' screen. Owns endpoints that read from OM_TXN_DIVISION,
/// OM_CUSTOMER / OM_CUST_COMP_DIVN, OM_LOCATION, FM_SUB_CURR, FM_EXCHANGE_RATE,
/// GET_LC_AMT and the OM_TXN_HARDLINK "ref from / ref codes" pair — none of
/// which are invoice-table-specific.
///
/// Extracted from InvoiceController so screens like SalesReturn no longer
/// call /api/invoices/... just to fetch a division list.
/// </summary>
[Authorize]
[ApiController]
[Route("api/sales-masters")]
public class SalesMastersController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly ISqlQuery _sql;

    public SalesMastersController(ERPDbContext db, ICurrentUserService currentUser, ISqlQuery sql)
    { _db = db; _currentUser = currentUser; _sql = sql; }

    // ── UOMs available for one item (V_ITEM_BU). Used by the sales-doc item
    //    grids (Invoice / SO / SR) to turn UOM into a dropdown driven by the
    //    item that was just picked, instead of a free-text 3-char input. ──
    [HttpGet("item-uoms")]
    public async Task<IActionResult> ItemUoms([FromQuery] string itemCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(itemCode)) return Ok(Array.Empty<object>());
        const string sql = @"SELECT UOM_CODE ""uomCode"", UOM_NAME ""uomName""
                             FROM V_ITEM_BU
                             WHERE ITEM_CODE = :ItemCode
                             ORDER BY UOM_CODE";
        var rows = await _sql.QueryAsync<ItemUomRow>(sql, new { ItemCode = itemCode.Trim() }, ct);
        return Ok(rows);
    }

    private sealed class ItemUomRow
    {
        public string UomCode { get; set; } = string.Empty;
        public string? UomName { get; set; }
    }

    // ── Currency assigned to a sub-account (FM_SUB_CURR); default AED. ──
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

    // ── Divisions available for a sales txn. OM_TXN_DIVISION first, else FM_DIVISION. ──
    [HttpGet("divisions")]
    public async Task<IActionResult> DivisionsForTxn(
        [FromQuery] string txnCode, [FromQuery] string? compCode, CancellationToken ct)
    {
        var comp = string.IsNullOrWhiteSpace(compCode) ? _currentUser.CompCode : compCode;
        if (string.IsNullOrWhiteSpace(comp)) return BadRequest("compCode is required.");
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");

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

        var all = await _db.FmDivisions
            .Where(d => d.CompCode == comp && d.FrzFlag == "N")
            .OrderBy(d => d.DivnCode)
            .Select(d => new DivisionOpt { DivnCode = d.DivnCode, DivnName = d.DivnName })
            .ToListAsync(ct);
        return Ok(new { mapped = false, rows = all });
    }

    // ── Effective credit limit for a customer via PROC_GLMINUSCUR_VAL. ──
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
        finally { if (weOpened) await _db.Database.CloseConnectionAsync(); }
        var limit = p.Get<decimal?>("P_CREDIT_LIMIT") ?? 0m;
        var source = !string.IsNullOrWhiteSpace(divnCode) ? "division" : "company";
        return Ok(new { creditLimit = limit, source });
    }

    // ── Customer/company/division management (OM_CUST_COMP_DIVN). ──
    [HttpGet("customer-companies/{cust}/{comp}/divisions")]
    public async Task<IActionResult> CustomerCompanyDivisions(string cust, string comp, CancellationToken ct)
    {
        const string sql = @"SELECT CCDO_DIVN_CODE AS DivnCode, CCDO_SM_CODE AS SmCode,
                                    CCDO_PL_CODE AS PlCode, CCDO_PAY_TYPE AS PayType,
                                    CCDO_CREDIT_LIMIT AS CreditLimit,
                                    CCDO_CREDIT_LIMIT_INV AS CreditLimitInv,
                                    CCDO_CREDIT_LIMIT_MTH AS CreditLimitMth,
                                    CCDO_DISC_PERCENT_INV AS DiscPercentInv,
                                    CCDO_DISC_VAL_INV AS DiscValInv,
                                    CCDO_GREY_LISTED_YN AS GreyListedYn,
                                    CCDO_BLACK_LISTED_YN AS BlackListedYn,
                                    CCDO_FRZ_FLAG AS FrzFlag
                             FROM OM_CUST_COMP_DIVN
                             WHERE CCDO_CUST_CODE = :Cust AND CCDO_COMP_CODE = :Comp
                             ORDER BY CCDO_DIVN_CODE";
        var rows = await _sql.QueryAsync<CustCompDivnRow>(sql, new { Cust = cust, Comp = comp }, ct);
        return Ok(rows);
    }

    [HttpPost("customer-companies/{cust}/{comp}/divisions")]
    public async Task<IActionResult> AddCustomerCompanyDivision(
        string cust, string comp, [FromBody] AddCustCompDivnDto dto, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(dto.DivnCode)) return BadRequest("Division is required.");
        if (string.IsNullOrWhiteSpace(dto.SmCode)) return BadRequest("Salesman is required.");
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;

        var alreadyAttached = await _sql.ExecuteScalarAsync<decimal?>(
            @"SELECT 1 FROM OM_CUST_COMP_DIVN
               WHERE CCDO_COMP_CODE = :CompCode
                 AND CCDO_CUST_CODE = :CustCode
                 AND CCDO_DIVN_CODE = :DivnCode
                 AND ROWNUM = 1",
            new { CompCode = comp, CustCode = cust, DivnCode = dto.DivnCode }, ct);
        if (alreadyAttached == 1m)
            return Ok(new { divnCode = dto.DivnCode, alreadyAttached = true });

        try
        {
            const string ensureCompSql = @"INSERT INTO OM_CUST_COMP
                (CCO_CUST_CODE, CCO_COMP_CODE, CCO_CREDIT_LIMIT, CCO_FRZ_FLAG, CCO_CR_UID, CCO_CR_DT)
                SELECT :CustCode, :CompCode, :CreditLimit, 'N', :CrUid, SYSDATE FROM DUAL
                 WHERE NOT EXISTS (SELECT 1 FROM OM_CUST_COMP
                                    WHERE CCO_CUST_CODE = :CustCode AND CCO_COMP_CODE = :CompCode)";
            await _sql.ExecuteAsync(ensureCompSql, new
            { CustCode = cust, CompCode = comp, CreditLimit = dto.CreditLimit ?? 0m, CrUid = uid }, ct);

            await _sql.ExecuteAsync(
                @"DELETE FROM OM_CUST_CREDIT_DIV
                   WHERE CD_COMP_CODE = :CompCode AND CD_CUST_CODE = :CustCode AND CD_DIVN_CODE = :DivnCode",
                new { CompCode = comp, CustCode = cust, DivnCode = dto.DivnCode }, ct);

            const string divnSql = @"INSERT INTO OM_CUST_COMP_DIVN
                (CCDO_COMP_CODE, CCDO_CUST_CODE, CCDO_DIVN_CODE, CCDO_SM_CODE, CCDO_PL_CODE,
                 CCDO_PL_SEARCH_LVL, CCDO_PAY_TYPE, CCDO_CREDIT_LIMIT, CCDO_CREDIT_LIMIT_INV,
                 CCDO_CREDIT_LIMIT_MTH, CCDO_DISC_PERCENT_INV, CCDO_DISC_VAL_INV,
                 CCDO_BLACK_LISTED_YN, CCDO_GREY_LISTED_YN,
                 CCDO_FRZ_FLAG, CCDO_CR_UID, CCDO_CR_DT)
                VALUES (:CompCode, :CustCode, :DivnCode, :SmCode, :PlCode, 0, :PayType,
                        :CreditLimit, :CreditLimitInv, :CreditLimitMth,
                        :DiscPercentInv, :DiscValInv,
                        :BlackListedYn, :GreyListedYn, 'N', :CrUid, SYSDATE)";
            await _sql.ExecuteAsync(divnSql, new
            {
                CompCode = comp, CustCode = cust, DivnCode = dto.DivnCode, SmCode = dto.SmCode,
                PlCode = string.IsNullOrWhiteSpace(dto.PlCode) ? null : dto.PlCode,
                PayType = string.IsNullOrWhiteSpace(dto.PayType) ? "CR" : dto.PayType,
                CreditLimit = dto.CreditLimit ?? 0m,
                CreditLimitInv = dto.CreditLimitInv,
                CreditLimitMth = dto.CreditLimitMth,
                DiscPercentInv = dto.DiscPercentInv,
                DiscValInv = dto.DiscValInv,
                BlackListedYn = (dto.BlackListed ?? false) ? "Y" : "N",
                GreyListedYn = (dto.GreyListed ?? false) ? "Y" : "N",
                CrUid = uid,
            }, ct);
        }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }
        return Ok(new { divnCode = dto.DivnCode });
    }

    [HttpPut("customer-companies/{cust}/{comp}/divisions/{divn}/salesman")]
    public async Task<IActionResult> UpdateCustCompDivnSalesman(
        string cust, string comp, string divn, [FromBody] UpdateCcdSalesmanDto dto, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(dto.SmCode)) return BadRequest("Salesman is required.");
        var sm = dto.SmCode.Trim().ToUpperInvariant();
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        try
        {
            await _sql.ExecuteAsync(
                @"INSERT INTO OM_SALESMAN_COMP (SMC_CODE, SMC_COMP_CODE, SMC_FRZ_FLAG, SMC_CR_UID, SMC_CR_DT)
                    SELECT :Sm, :Comp, 'N', :CrUid, SYSDATE FROM DUAL
                     WHERE NOT EXISTS (SELECT 1 FROM OM_SALESMAN_COMP WHERE SMC_CODE = :Sm AND SMC_COMP_CODE = :Comp)",
                new { Sm = sm, Comp = comp, CrUid = uid }, ct);
            await _sql.ExecuteAsync(
                @"INSERT INTO OM_SALESMAN_COMP_DIVN (SMCD_CODE, SMCD_COMP_CODE, SMCD_DIVN_CODE, SMCD_FRZ_FLAG, SMCD_CR_UID, SMCD_CR_DT)
                    SELECT :Sm, :Comp, :Divn, 'N', :CrUid, SYSDATE FROM DUAL
                     WHERE NOT EXISTS (SELECT 1 FROM OM_SALESMAN_COMP_DIVN
                                        WHERE SMCD_CODE = :Sm AND SMCD_COMP_CODE = :Comp AND SMCD_DIVN_CODE = :Divn)",
                new { Sm = sm, Comp = comp, Divn = divn, CrUid = uid }, ct);

            var updated = await _sql.ExecuteAsync(
                @"UPDATE OM_CUST_COMP_DIVN
                     SET CCDO_SM_CODE = :Sm, CCDO_UPD_UID = :CrUid, CCDO_UPD_DT = SYSDATE
                   WHERE CCDO_COMP_CODE = :Comp AND CCDO_CUST_CODE = :Cust AND CCDO_DIVN_CODE = :Divn",
                new { Sm = sm, Comp = comp, Cust = cust, Divn = divn, CrUid = uid }, ct);
            if (updated == 0) return BadRequest("Customer is not attached to this (company, division).");
        }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }
        return Ok(new { smCode = sm });
    }

    [HttpDelete("customer-companies/{cust}/{comp}/divisions/{divn}")]
    public async Task<IActionResult> DeleteCustomerCompanyDivision(
        string cust, string comp, string divn, CancellationToken ct)
    {
        const string sql = @"DELETE FROM OM_CUST_COMP_DIVN
                             WHERE CCDO_CUST_CODE = :Cust AND CCDO_COMP_CODE = :Comp
                               AND CCDO_DIVN_CODE = :Divn";
        try { await _sql.ExecuteAsync(sql, new { Cust = cust, Comp = comp, Divn = divn }, ct); }
        catch (Exception ex) { return BadRequest(ex.GetBaseException().Message); }
        return NoContent();
    }

    // ── Customer's attached divisions (drives per-customer Division dropdown). ──
    [HttpGet("customer-divisions/{custCode}")]
    public async Task<IActionResult> CustomerDivisions(string custCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(custCode)) return Ok(Array.Empty<object>());
        var comp = _currentUser.CompCode;
        const string sql = @"SELECT DISTINCT CCDO_DIVN_CODE
                             FROM OM_CUST_COMP_DIVN
                             WHERE CCDO_CUST_CODE = :Cust
                               AND (:Comp IS NULL OR CCDO_COMP_CODE = :Comp)
                               AND (CCDO_FRZ_FLAG IS NULL OR CCDO_FRZ_FLAG <> 'Y')
                             ORDER BY CCDO_DIVN_CODE";
        var codes = await _sql.QueryAsync<string>(sql, new { Cust = custCode, Comp = comp }, ct);
        return Ok(codes.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => new { divnCode = c }));
    }

    // ── Eligible customers for (comp, div, pay-type) via OM_CUSTOMER ⋈ OM_CUST_COMP_DIVN. ──
    [HttpGet("eligible-customers")]
    public async Task<IActionResult> EligibleCustomers(
        [FromQuery] string divnCode, [FromQuery] string? compCode,
        [FromQuery] string? payType, CancellationToken ct)
    {
        var comp = string.IsNullOrWhiteSpace(compCode) ? _currentUser.CompCode : compCode;
        if (string.IsNullOrWhiteSpace(comp)) return BadRequest("compCode is required.");
        if (string.IsNullOrWhiteSpace(divnCode)) return Ok(Array.Empty<object>());
        var pay = string.IsNullOrWhiteSpace(payType) ? "CR" : payType;

        var rows = await (
            from c in _db.OmCustomers
            join d in _db.OmCustCompDivns on c.CustCode equals d.CcdoCustCode
            where d.CcdoCompCode == comp
               && d.CcdoDivnCode == divnCode
               && d.CcdoFrzFlag == "N"
               && c.CustFrzFlag == "N"
               && d.CcdoPayType == pay
            orderby c.CustCode
            select new EligibleCustomer
            {
                CustCode = c.CustCode,
                CustName = c.CustName,
                BlackListed = d.CcdoBlackListedYn,
                GreyListed = d.CcdoGreyListedYn,
                RouteCode = c.CustRouteCode,
            }
        ).ToListAsync(ct);
        return Ok(rows);
    }

    // ── Locations the current user is granted for the active company. ──
    [HttpGet("locations")]
    public async Task<IActionResult> Locations(CancellationToken ct)
    {
        var comp = _currentUser.CompCode;
        var uid = _currentUser.UserId;

        var q = _db.OmLocations.AsQueryable();
        if (!string.IsNullOrWhiteSpace(comp))
            q = q.Where(l => l.CompCode == comp || l.CompCode == null);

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

    // ── Ref-From / Ref-Codes options (OM_TXN_HARDLINK ⋈ OM_TXN_TYPE). ──
    [HttpGet("ref-from")]
    public async Task<IActionResult> RefFrom([FromQuery] string txnCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");
        var txn = txnCode.Trim().ToUpperInvariant();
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

    [HttpGet("ref-codes")]
    public async Task<IActionResult> RefCodes([FromQuery] string txnCode, [FromQuery] string refType, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode) || string.IsNullOrWhiteSpace(refType))
            return Ok(Array.Empty<object>());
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

    // ── LC (base-currency) amount for a foreign amount via GET_LC_AMT. ──
    [HttpGet("lc-amount")]
    public async Task<IActionResult> LcAmount(
        [FromQuery] string txnCode, [FromQuery] string currCode, [FromQuery] decimal fcAmount,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(txnCode)) return BadRequest("txnCode is required.");
        if (string.IsNullOrWhiteSpace(currCode)) return BadRequest("currCode is required.");
        var lc = await _sql.ExecuteScalarAsync<decimal?>(
            "SELECT NVL(GET_LC_AMT(:TxnCode, :CurrCode, :FcAmt), :FcAmt) FROM DUAL",
            new { TxnCode = txnCode.Trim().ToUpperInvariant(),
                  CurrCode = currCode.Trim().ToUpperInvariant(),
                  FcAmt = fcAmount }, ct);
        return Ok(new { lcAmount = lc ?? fcAmount });
    }

    // ── Current SELL rate for a currency (FM_EXCHANGE_RATE); 1 when missing. ──
    [HttpGet("exchange-rate")]
    public async Task<IActionResult> ExchangeRate([FromQuery] string currCode, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(currCode)) return BadRequest("currCode is required.");
        var rate = await _sql.ExecuteScalarAsync<decimal?>(
            @"SELECT CER_SELL_EXGE_RATE FROM ERPTIDS.FM_EXCHANGE_RATE
              WHERE CER_CURR_CODE = :CurrCode
                AND TRUNC(SYSDATE) BETWEEN TRUNC(CER_EFF_FRM_DT) AND TRUNC(CER_EFF_TO_DT)
              ORDER BY CER_EFF_FRM_DT DESC FETCH FIRST 1 ROWS ONLY",
            new { CurrCode = currCode.Trim().ToUpperInvariant() }, ct);
        return Ok(new { rate = rate ?? 1m });
    }

    // ── DTOs (co-located; used only by this controller and its clients) ──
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
        public string? PayType { get; set; }
    }

    public class UpdateCcdSalesmanDto { public string SmCode { get; set; } = string.Empty; }
}
