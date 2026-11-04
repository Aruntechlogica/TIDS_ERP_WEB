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
/// Renders the FastReport A4 invoice template (Reports/RptInvoice.frx) to PDF.
///
/// The template is stored connectionless (its Oracle connection + SQL were removed
/// from source control). It binds two data sources — "Invoice" (header + lines) and
/// "Currency" (for amount-in-words). We run the equivalent queries here through the
/// app's Oracle connection, adapted to THIS single-tenant schema (no CLIENT_IDENTIFIER),
/// register both DataTables, and let FastReport compute totals and words. No FastReport
/// Oracle connector is required.
/// </summary>
[Authorize]
[ApiController]
[Route("api/invoices")]
public class InvoiceReportController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ISqlQuery _sql;
    private readonly IWebHostEnvironment _env;

    public InvoiceReportController(ERPDbContext db, ISqlQuery sql, IWebHostEnvironment env)
    {
        _db = db;
        _sql = sql;
        _env = env;
    }

    [HttpGet("{sysId:long}/print")]
    public async Task<IActionResult> Print(long sysId, CancellationToken ct)
    {
        var head = await _db.OtInvoiceHeads
            .Where(x => x.InvhSysId == sysId)
            .Select(x => new { x.InvhNo, x.InvhTxnCode, x.InvhCustCode, x.InvhCompCode })
            .FirstOrDefaultAsync(ct);
        if (head is null) return NotFound();

        var frx = Path.Combine(_env.ContentRootPath, "Reports", "RptInvoice.frx");
        if (!System.IO.File.Exists(frx))
            return Problem($"Report template not found at {frx}.");

        var binds = new
        {
            From_Doc = head.InvhNo,
            Txn_Code = head.InvhTxnCode,
            cust_code = head.InvhCustCode,
            Comp_Code = head.InvhCompCode,
        };

        var invoice = await _sql.QueryDataTableAsync(InvoiceSql, binds, ct);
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

        // Bump INVH_PRINT_STATUS on each successful print: null/0 → 1, 1 → 2,
        // 2 → stays 2. Capped so downstream triggers (stock-confirm on 1)
        // don't re-fire on reprints.
        await _sql.ExecuteAsync(
            @"UPDATE OT_INVOICE_HEAD
                 SET INVH_PRINT_STATUS = LEAST(NVL(INVH_PRINT_STATUS, 0) + 1, 2),
                     INVH_UPD_DT = SYSDATE
               WHERE INVH_SYS_ID = :SysId",
            new { SysId = sysId }, ct);

        return File(ms.ToArray(), "application/pdf", $"{head.InvhTxnCode}-{head.InvhNo}.pdf");
    }

    // Header + lines, shaped to the columns the template binds to. Adapted from the
    // template's own query but WITHOUT the multi-tenant CLIENT_IDENTIFIER filters.
    private const string InvoiceSql = @"
SELECT H.INVH_SYS_ID, H.INVH_COMP_CODE, H.INVH_CUST_CODE,
       H.INVH_DEL_CUST_NAME DEL_CUST_NAME, C.CUST_VAT_NO,
       CASE WHEN H.INVH_STATUS = 2 THEN 'CONFIRMED' ELSE 'UNCONFIRMED' END STATUS,
       F.COMP_NAME, F.COMP_ADD_1, F.COMP_ADD_2, F.COMP_ADD_3,
       H.INVH_TXN_CODE, H.INVH_NO, H.INVH_DT, H.INVH_DEL_DT, H.INVH_LPO_NO,
       (S.SM_CODE || ' - ' || S.SM_NAME) SM_DET,
       H.INVH_CUST_ADD_1, H.INVH_CUST_ADD_2, H.INVH_CUST_ADD_3,
       CT.CIT_NAME CUST_CITY, AR.ARE_NAME CUST_AREA,
       (I.INVI_ITEM_CODE || ' ' || I.INVI_ITEM_DESC_1) ITEM_DET,
       NVL(U.UOM_NAME, I.INVI_UOM_CODE) UOM_NAME,
       I.INVI_RATE, I.INVI_FC_DISC_VAL, I.INVI_QTY, I.INVI_QTY_LS, I.INVI_CR_UID,
       I.INVI_FC_VAL ITEMTOTAL,
       NVL((SELECT DECODE(X.INVX_TAX_PERC,0,X.INVX_TAX_VAL,X.INVX_TAX_PERC)
              FROM OT_INVOICE_TAX X
             WHERE X.INVX_INVH_SYS_ID=H.INVH_SYS_ID AND X.INVX_INVI_SYS_ID=I.INVI_SYS_ID AND ROWNUM=1),0) TAXPER,
       NVL((SELECT SUM(X.INVX_FC_TAX_VAL) FROM OT_INVOICE_TAX X
             WHERE X.INVX_INVH_SYS_ID=H.INVH_SYS_ID AND X.INVX_INVI_SYS_ID=I.INVI_SYS_ID),0) TAXAMT,
       I.INVI_FC_VAL + NVL((SELECT SUM(X.INVX_FC_TAX_VAL) FROM OT_INVOICE_TAX X
             WHERE X.INVX_INVH_SYS_ID=H.INVH_SYS_ID AND X.INVX_INVI_SYS_ID=I.INVI_SYS_ID),0) TOTAL,
       H.INVH_CURR_CODE,
       (H.INVH_FC_DISC_VAL * H.INVH_EXGE_RATE) INVH_FC_DISC_VAL,
       (H.INVH_LOCN_CODE || '-' || L.LOCN_NAME) LCN_NAME,
       H.INVH_REMARK, F.COMP_VAT_NO
  FROM OT_INVOICE_HEAD H
  JOIN OT_INVOICE_ITEM I ON H.INVH_SYS_ID = I.INVI_INVH_SYS_ID
  JOIN FM_COMPANY F ON F.COMP_CODE = H.INVH_COMP_CODE
  JOIN OM_CUSTOMER C ON C.CUST_CODE = H.INVH_CUST_CODE
  LEFT JOIN OM_SALESMAN S ON S.SM_CODE = H.INVH_SM_CODE
  LEFT JOIN OM_LOCATION L ON L.LOCN_CODE = H.INVH_LOCN_CODE
  LEFT JOIN OM_CITY CT ON CT.CIT_CODE = C.CUST_CIT_CODE AND CT.CIT_COU_CODE = C.CUST_COU_CODE
  LEFT JOIN OM_AREA AR ON AR.ARE_CIT_CODE = C.CUST_CIT_CODE AND AR.ARE_CODE = C.CUST_ARE_CODE
  LEFT JOIN OM_UOM U ON U.UOM_CODE = I.INVI_UOM_CODE
 WHERE H.INVH_NO = :From_Doc AND H.INVH_TXN_CODE = :Txn_Code
   AND H.INVH_CUST_CODE = :cust_code AND H.INVH_COMP_CODE = :Comp_Code
 ORDER BY I.INVI_SL_NO, I.INVI_SYS_ID";

    // Single currency row for the amount-in-words (name / minor unit / decimals).
    private const string CurrencySql = @"
SELECT C.CURR_CODE, C.CURR_NAME, C.CURR_UNIT_NAME, C.CURR_DECIMAL, C.CURR_FMT_MASK
  FROM OT_INVOICE_HEAD H
  JOIN FM_CURRENCY C ON C.CURR_CODE = H.INVH_CURR_CODE
 WHERE H.INVH_NO = :From_Doc AND H.INVH_TXN_CODE = :Txn_Code AND H.INVH_COMP_CODE = :Comp_Code
 FETCH FIRST 1 ROW ONLY";
}
