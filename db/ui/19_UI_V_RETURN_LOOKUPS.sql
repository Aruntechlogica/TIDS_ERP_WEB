-- Migration (after 18): read-only views behind the sales-return reference lookups — what
-- SalesReturnController's ref-codes / ref-nos / ref-nos/{id} endpoints queried by hand.

-- The documents a transaction may be raised against (OM_TXN_LINK), e.g. a CRN return against ESI / ISV.
CREATE OR REPLACE VIEW UI_V_TXN_PREV AS
SELECT l.TXNL_TXN_CODE AS TXN_CODE, l.TXNL_PREV_TXN_CODE AS PREV_TXN_CODE, t.TXN_NAME
  FROM OM_TXN_LINK l
  JOIN OM_TXN t ON t.TXN_CODE = l.TXNL_PREV_TXN_CODE;

-- Confirmed invoices that still have quantity left to return (INVI_CSRI_QTY_BU is the running
-- returned total the return triggers keep on each invoice line), with the header values a
-- return copies from them. NEWEST_FIRST orders the pick list by recency.
CREATE OR REPLACE VIEW UI_V_INV_RETURNABLE AS
SELECT h.INVH_SYS_ID, -h.INVH_SYS_ID AS NEWEST_FIRST, h.INVH_COMP_CODE AS COMP_CODE, h.INVH_TXN_CODE AS TXN_CODE, h.INVH_NO,
       h.INVH_NO || ' · ' || h.INVH_CUST_CODE || ' · ' || TO_CHAR(h.INVH_DT, 'DD-MM-YYYY') AS INVH_LABEL,
       h.INVH_CUST_CODE AS CUST_CODE, h.INVH_LOCN_CODE AS LOCN_CODE, h.INVH_CURR_CODE AS CURR_CODE,
       h.INVH_EXGE_RATE AS EXGE_RATE, h.INVH_DIVN_CODE AS DIVN_CODE, h.INVH_SM_CODE AS SM_CODE
  FROM OT_INVOICE_HEAD h
 WHERE h.INVH_STATUS > 0
   AND EXISTS (SELECT 1 FROM OT_INVOICE_ITEM i
                WHERE i.INVI_INVH_SYS_ID = h.INVH_SYS_ID
                  AND i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0) > 0);

-- An invoice's lines with the quantity still returnable (in base units, as the return triggers
-- check it), priced as invoiced.
CREATE OR REPLACE VIEW UI_V_INV_RETURN_LINES AS
SELECT i.INVI_INVH_SYS_ID AS INVH_SYS_ID, i.INVI_SYS_ID, NVL(i.INVI_SL_NO, 0) AS SL_NO,
       i.INVI_ITEM_CODE AS ITEM_CODE, i.INVI_UOM_CODE AS UOM_CODE,
       i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0) AS REMAINING_QTY,
       i.INVI_RATE AS RATE, i.INVI_DISC_PERC AS DISC_PERC, i.INVI_FC_DISC_VAL AS DISC_VAL,
       i.INVI_ITEM_DESC_1 AS ITEM_DESC,
       -- The line's tax for what can still be returned (the pull window prorates it to the quantity picked).
       ROUND(NVL(i.INVI_FC_TAX_VAL, 0) * (i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0)) / NULLIF(i.INVI_QTY_BU, 0), 3) AS TAX_VAL
  FROM OT_INVOICE_ITEM i
 WHERE i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0) > 0;
