-- Migration (after 19): read-only views behind the sales-invoice reference lookups — what
-- InvoiceController's ref-from / ref-codes / ref-nos / ref-nos/{id} endpoints queried by hand.

-- What a transaction may be raised from (OM_TXN_HARDLINK): Direct, or a sales order. A txn with no
-- hardlink rows is direct only. Delivery notes (DN) are left out until the screen can pull them.
CREATE OR REPLACE VIEW UI_V_TXN_REF_TYPE AS
SELECT h.TXNH_TXN_CODE AS TXN_CODE, h.TXNH_TT_CODE AS TT_CODE, NVL(t.TT_DESC, h.TXNH_TT_CODE) AS TT_DESC
  FROM OM_TXN_HARDLINK h
  LEFT JOIN OM_TXN_TYPE t ON t.TT_CODE = h.TXNH_TT_CODE
 WHERE h.TXNH_TT_CODE IN ('D', 'SO')
UNION ALL
SELECT x.TXN_CODE, 'D', 'DIRECT'
  FROM OM_TXN x
 WHERE NOT EXISTS (SELECT 1 FROM OM_TXN_HARDLINK h WHERE h.TXNH_TXN_CODE = x.TXN_CODE AND h.TXNH_TT_CODE = 'D');

-- Transaction codes by type (OM_TXN.TXN_TYPE), e.g. the sales-order codes SO and TSO.
CREATE OR REPLACE VIEW UI_V_TXN_OF_TYPE AS
SELECT TXN_CODE, TXN_NAME, TXN_TYPE FROM OM_TXN WHERE NVL(TXN_FRZ_FLAG, 'N') = 'N';

-- Sales orders with quantity left to invoice (ordered − delivered − invoiced, kept by the triggers),
-- with the header values an invoice copies from them. Dates as yyyy-mm-dd text for the form.
CREATE OR REPLACE VIEW UI_V_SO_INVOICEABLE AS
SELECT s.SOH_SYS_ID, -s.SOH_SYS_ID AS NEWEST_FIRST, s.SOH_COMP_CODE AS COMP_CODE, s.SOH_TXN_CODE AS TXN_CODE, s.SOH_NO,
       s.SOH_NO || ' · ' || s.SOH_CUST_CODE || ' · ' || TO_CHAR(s.SOH_DT, 'DD-MM-YYYY') AS SOH_LABEL,
       s.SOH_CUST_CODE AS CUST_CODE, s.SOH_CUST_NAME AS CUST_NAME, TO_CHAR(s.SOH_CUST_PHON_NO) AS CUST_PHONE,
       s.SOH_CUST_ADD_1 AS CUST_ADD_1, s.SOH_CUST_ADD_2 AS CUST_ADD_2, s.SOH_CUST_ADD_3 AS CUST_ADD_3,
       s.SOH_CUST_COU_CODE AS COU_CODE, s.SOH_CUST_CIT_CODE AS CIT_CODE, s.SOH_CUST_ARE_CODE AS ARE_CODE,
       s.SOH_DEL_ADD_1 AS DEL_ADD_1, s.SOH_DEL_ADD_2 AS DEL_ADD_2, s.SOH_DEL_ADD_3 AS DEL_ADD_3,
       s.SOH_LOCN_CODE AS LOCN_CODE, s.SOH_CURR_CODE AS CURR_CODE, s.SOH_EXGE_RATE AS EXGE_RATE,
       s.SOH_DIVN_CODE AS DIVN_CODE, s.SOH_SM_CODE AS SM_CODE, s.SOH_TERM_CODE AS TERM_CODE,
       s.SOH_LPO_NO AS LPO_NO, TO_CHAR(s.SOH_LPO_DT, 'YYYY-MM-DD') AS LPO_DT, TO_CHAR(s.SOH_DEL_DT, 'YYYY-MM-DD') AS DEL_DT
  FROM OT_SO_HEAD s
 WHERE EXISTS (SELECT 1 FROM OT_SO_ITEM i
                WHERE i.SOI_SOH_SYS_ID = s.SOH_SYS_ID
                  AND i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU > 0);

-- A sales order's lines with the quantity still to invoice (base units, as the triggers check it).
CREATE OR REPLACE VIEW UI_V_SO_INVOICE_LINES AS
SELECT i.SOI_SOH_SYS_ID AS SOH_SYS_ID, i.SOI_SYS_ID, NVL(i.SOI_SL_NO, 0) AS SL_NO,
       i.SOI_ITEM_CODE AS ITEM_CODE, i.SOI_UOM_CODE AS UOM_CODE,
       i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU AS REMAINING_QTY,
       i.SOI_RATE AS RATE, i.SOI_DISC_PERC AS DISC_PERC, i.SOI_FOC_FLAG AS FOC_FLAG, i.SOI_ITEM_DESC_1 AS ITEM_DESC
  FROM OT_SO_ITEM i
 WHERE i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU > 0;
