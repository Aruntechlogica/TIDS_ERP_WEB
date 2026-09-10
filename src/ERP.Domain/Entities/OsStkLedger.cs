namespace ERP.Domain.Entities;

/// <summary>Stock-ledger row (OS_STK_LEDGER) — one per posted item movement.
/// Used from InvoiceController as a "has-posted?" existence check on
/// (SL_H_SYS_ID, SL_TXN_CODE); a matching row means the invoice's items are
/// locked (TRG_INV_CONFIRM_CHECK).</summary>
public class OsStkLedger
{
    public long SlSysId { get; set; }                 // SL_SYS_ID — key
    public string SlCompCode { get; set; } = "";      // SL_COMP_CODE — NOT NULL
    public string SlTxnCode { get; set; } = "";       // SL_TXN_CODE — NOT NULL
    public long SlNo { get; set; }                    // SL_NO — NOT NULL
    public DateTime SlDt { get; set; }                // SL_DT — NOT NULL
    public string SlLocnCode { get; set; } = "";      // SL_LOCN_CODE — NOT NULL
    public long SlHSysId { get; set; }                // SL_H_SYS_ID — NOT NULL (FK to source header)
    public string? SlRef { get; set; }                // SL_REF
    public string? SlHead1 { get; set; }              // SL_HEAD_1
    public string? SlHead2 { get; set; }              // SL_HEAD_2
    public string? SlHead3 { get; set; }              // SL_HEAD_3
    public string? SlHead4 { get; set; }              // SL_HEAD_4
    public string? SlHead5 { get; set; }              // SL_HEAD_5
    public string SlRcvdIssd { get; set; } = "";      // SL_RCVD_ISSD — NOT NULL
    public long SlISysId { get; set; }                // SL_I_SYS_ID — NOT NULL
    public string SlItemCode { get; set; } = "";      // SL_ITEM_CODE — NOT NULL
    public string? SlUomCode { get; set; }            // SL_UOM_CODE
    public decimal SlQty { get; set; }                // SL_QTY — NOT NULL
    public decimal SlQtyLs { get; set; }              // SL_QTY_LS — NOT NULL
    public decimal SlQtyLu { get; set; }              // SL_QTY_LU — NOT NULL
    public decimal? SlWacBu { get; set; }             // SL_WAC_BU
    public decimal? SlValBu { get; set; }             // SL_VAL_BU
    public decimal? SlConsQtyBu { get; set; }         // SL_CONS_QTY_BU
    public decimal? SlConsVal { get; set; }           // SL_CONS_VAL
    public string? SlThTranCode { get; set; }         // SL_TH_TRAN_CODE
    public long? SlThDocNo { get; set; }              // SL_TH_DOC_NO
    public DateTime? SlThDocDt { get; set; }          // SL_TH_DOC_DT
    public int? SlStatus { get; set; }                // SL_STATUS
    public DateTime SlConfDt { get; set; }            // SL_CONF_DT — NOT NULL
}
