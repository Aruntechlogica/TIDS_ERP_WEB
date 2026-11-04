using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FastReport;
using FastReport.Export.Pdf;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// Renders a Sales Return document (OT_CUST_SALE_RET_*) to PDF via FastReport.
/// Reuses the invoice template (Reports/RptInvoice.frx) by shaping the query
/// output to the same column names it binds to — the two documents carry the
/// same fields for the customer-facing print. Drop in a return-specific
/// RptSalesReturn.frx alongside RptInvoice.frx to override.
/// </summary>
[Authorize]
[ApiController]
[Route("api/sales-returns")]
public class SalesReturnReportController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ISqlQuery _sql;
    private readonly IWebHostEnvironment _env;

    public SalesReturnReportController(ERPDbContext db, ISqlQuery sql, IWebHostEnvironment env)
    { _db = db; _sql = sql; _env = env; }

    [HttpGet("{sysId:long}/print")]
    public async Task<IActionResult> Print(long sysId, CancellationToken ct)
    {
        var head = await _db.OtCustSaleRetHeads
            .Where(x => x.CsrhSysId == sysId)
            .Select(x => new { x.CsrhNo, x.CsrhTxnCode, x.CsrhCustCode, x.CsrhCompCode })
            .FirstOrDefaultAsync(ct);
        if (head is null) return NotFound();

        var reportsDir = Path.Combine(_env.ContentRootPath, "Reports");
        var frx = Path.Combine(reportsDir, "RptSalesReturn.frx");
        if (!System.IO.File.Exists(frx)) frx = Path.Combine(reportsDir, "RptInvoice.frx");
        if (!System.IO.File.Exists(frx))
            return Problem($"Report template not found at {frx}.");

        var binds = new
        {
            From_Doc = head.CsrhNo,
            Txn_Code = head.CsrhTxnCode,
            cust_code = head.CsrhCustCode,
            Comp_Code = head.CsrhCompCode,
        };

        var invoice = await _sql.QueryDataTableAsync(SalesReturnSql, binds, ct);
        invoice.TableName = "Invoice";
        var currency = await _sql.QueryDataTableAsync(CurrencySql, binds, ct);
        currency.TableName = "Currency";

        using var report = new Report();
        // The template's own Oracle connection can't be loaded here; the data is registered below (ReportTemplate).
        report.Load(ERP.API.Reporting.ReportTemplate.CleanCopy(frx));
        report.RegisterData(invoice, "Invoice");
        report.GetDataSource("Invoice").Enabled = true;
        report.RegisterData(currency, "Currency");
        report.GetDataSource("Currency").Enabled = true;

        report.Prepare();

        using var ms = new MemoryStream();
        report.Export(new PDFExport(), ms);

        await _sql.ExecuteAsync(
            @"UPDATE OT_CUST_SALE_RET_HEAD
                 SET CSRH_PRINT_STATUS = LEAST(NVL(CSRH_PRINT_STATUS, 0) + 1, 2),
                     CSRH_UPD_DT = SYSDATE
               WHERE CSRH_SYS_ID = :SysId",
            new { SysId = sysId }, ct);

        return File(ms.ToArray(), "application/pdf", $"{head.CsrhTxnCode}-{head.CsrhNo}.pdf");
    }

    // Column aliases match RptInvoice.frx so the same template renders both.
    private const string SalesReturnSql = @"
SELECT H.CSRH_SYS_ID AS INVH_SYS_ID, H.CSRH_COMP_CODE AS INVH_COMP_CODE,
       H.CSRH_CUST_CODE AS INVH_CUST_CODE,
       C.CUST_NAME AS DEL_CUST_NAME, C.CUST_VAT_NO,
       H.CSRH_TXN_CODE AS INVH_TXN_CODE, H.CSRH_NO AS INVH_NO, H.CSRH_DT AS INVH_DT,
       H.CSRH_DT AS INVH_DEL_DT, TO_CHAR(NULL) AS INVH_LPO_NO,
       (S.SM_CODE || ' - ' || S.SM_NAME) SM_DET,
       C.CUST_ADD_1 AS INVH_CUST_ADD_1, C.CUST_ADD_2 AS INVH_CUST_ADD_2, C.CUST_ADD_3 AS INVH_CUST_ADD_3,
       CT.CIT_NAME CUST_CITY, AR.ARE_NAME CUST_AREA,
       (I.CSRI_ITEM_CODE || ' ' || I.CSRI_ITEM_DESC_1) ITEM_DET,
       NVL(U.UOM_NAME, I.CSRI_UOM_CODE) UOM_NAME,
       I.CSRI_RATE AS INVI_RATE, I.CSRI_FC_DISC_VAL AS INVI_FC_DISC_VAL,
       I.CSRI_QTY AS INVI_QTY, I.CSRI_QTY_LS AS INVI_QTY_LS, I.CSRI_CR_UID AS INVI_CR_UID,
       I.CSRI_FC_VAL ITEMTOTAL,
       0 TAXPER, 0 TAXAMT, I.CSRI_FC_VAL TOTAL,
       H.CSRH_CURR_CODE AS INVH_CURR_CODE,
       (H.CSRH_FC_DISC_VAL * H.CSRH_EXGE_RATE) INVH_FC_DISC_VAL,
       (H.CSRH_LOCN_CODE || '-' || L.LOCN_NAME) LCN_NAME,
       H.CSRH_REMARK AS INVH_REMARK, F.COMP_VAT_NO
  FROM OT_CUST_SALE_RET_HEAD H
  JOIN OT_CUST_SALE_RET_ITEM I ON H.CSRH_SYS_ID = I.CSRI_CSRH_SYS_ID
  JOIN FM_COMPANY F ON F.COMP_CODE = H.CSRH_COMP_CODE
  JOIN OM_CUSTOMER C ON C.CUST_CODE = H.CSRH_CUST_CODE
  LEFT JOIN OM_SALESMAN S ON S.SM_CODE = H.CSRH_SM_CODE
  LEFT JOIN OM_LOCATION L ON L.LOCN_CODE = H.CSRH_LOCN_CODE
  LEFT JOIN OM_CITY CT ON CT.CIT_CODE = C.CUST_CIT_CODE AND CT.CIT_COU_CODE = C.CUST_COU_CODE
  LEFT JOIN OM_AREA AR ON AR.ARE_CIT_CODE = C.CUST_CIT_CODE AND AR.ARE_CODE = C.CUST_ARE_CODE
  LEFT JOIN OM_UOM U ON U.UOM_CODE = I.CSRI_UOM_CODE
 WHERE H.CSRH_NO = :From_Doc AND H.CSRH_TXN_CODE = :Txn_Code
   AND H.CSRH_CUST_CODE = :cust_code AND H.CSRH_COMP_CODE = :Comp_Code
 ORDER BY I.CSRI_SYS_ID";

    private const string CurrencySql = @"
SELECT C.CURR_CODE, C.CURR_NAME, C.CURR_UNIT_NAME, C.CURR_DECIMAL, C.CURR_FMT_MASK
  FROM OT_CUST_SALE_RET_HEAD H
  JOIN FM_CURRENCY C ON C.CURR_CODE = H.CSRH_CURR_CODE
 WHERE H.CSRH_NO = :From_Doc AND H.CSRH_TXN_CODE = :Txn_Code AND H.CSRH_COMP_CODE = :Comp_Code
 FETCH FIRST 1 ROW ONLY";
}
