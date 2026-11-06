-- Migration (after 20): what the Sales Invoice's Item Pull needs from its two views. Additive: every
-- existing column stays, so screens already published keep working.
--
-- UI_V_SO_INVOICE_LINES
--   COMP_CODE         the order's company, so a pull can only read this company's lines (LKP_COMP_COL)
--   UNITS             base units per the line's UOM (OM_ITEM_UOM; 1 when the row is missing)
--   REMAINING_BU      what is left, in base units, as the triggers check it
--   QTY, QTY_LS       the same in the line's UOM: whole units + loose. FN_GET_QTY_BU(item, uom, QTY, QTY_LS)
--                     gives REMAINING_BU back. REMAINING_QTY is in base units, so pulling it beside a
--                     12-per-carton UOM asked for twelve times too much; it stays for published screens.
--
-- UI_V_SO_INVOICEABLE
--   DEL_COU_CODE, DEL_CIT_CODE, DEL_ARE_CODE
--                     an order has delivery address lines but no delivery country / city / area, and the
--                     tax engine reads the invoice's delivery country; they come from the order's customer,
--                     as they do when the customer is picked by hand.

CREATE OR REPLACE VIEW UI_V_SO_INVOICEABLE AS
SELECT s.SOH_SYS_ID, -s.SOH_SYS_ID AS NEWEST_FIRST, s.SOH_COMP_CODE AS COMP_CODE, s.SOH_TXN_CODE AS TXN_CODE, s.SOH_NO,
       s.SOH_NO || ' · ' || s.SOH_CUST_CODE || ' · ' || TO_CHAR(s.SOH_DT, 'DD-MM-YYYY') AS SOH_LABEL,
       s.SOH_CUST_CODE AS CUST_CODE, s.SOH_CUST_NAME AS CUST_NAME, TO_CHAR(s.SOH_CUST_PHON_NO) AS CUST_PHONE,
       s.SOH_CUST_ADD_1 AS CUST_ADD_1, s.SOH_CUST_ADD_2 AS CUST_ADD_2, s.SOH_CUST_ADD_3 AS CUST_ADD_3,
       s.SOH_CUST_COU_CODE AS COU_CODE, s.SOH_CUST_CIT_CODE AS CIT_CODE, s.SOH_CUST_ARE_CODE AS ARE_CODE,
       s.SOH_DEL_ADD_1 AS DEL_ADD_1, s.SOH_DEL_ADD_2 AS DEL_ADD_2, s.SOH_DEL_ADD_3 AS DEL_ADD_3,
       s.SOH_LOCN_CODE AS LOCN_CODE, s.SOH_CURR_CODE AS CURR_CODE, s.SOH_EXGE_RATE AS EXGE_RATE,
       s.SOH_DIVN_CODE AS DIVN_CODE, s.SOH_SM_CODE AS SM_CODE, s.SOH_TERM_CODE AS TERM_CODE,
       s.SOH_LPO_NO AS LPO_NO, TO_CHAR(s.SOH_LPO_DT, 'YYYY-MM-DD') AS LPO_DT, TO_CHAR(s.SOH_DEL_DT, 'YYYY-MM-DD') AS DEL_DT,
       c.CUST_DEL_COU_CODE AS DEL_COU_CODE, c.CUST_DEL_CIT_CODE AS DEL_CIT_CODE, c.CUST_DEL_ARE_CODE AS DEL_ARE_CODE
  FROM OT_SO_HEAD s
  LEFT JOIN OM_CUSTOMER c ON c.CUST_CODE = s.SOH_CUST_CODE
 WHERE EXISTS (SELECT 1 FROM OT_SO_ITEM i
                WHERE i.SOI_SOH_SYS_ID = s.SOH_SYS_ID
                  AND i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU > 0);

CREATE OR REPLACE VIEW UI_V_SO_INVOICE_LINES AS
SELECT i.SOI_SOH_SYS_ID AS SOH_SYS_ID, h.SOH_COMP_CODE AS COMP_CODE, i.SOI_SYS_ID, NVL(i.SOI_SL_NO, 0) AS SL_NO,
       i.SOI_ITEM_CODE AS ITEM_CODE, i.SOI_UOM_CODE AS UOM_CODE,
       i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU AS REMAINING_QTY,
       i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU AS REMAINING_BU,
       NVL(NULLIF(u.IU_UNITS, 0), 1) AS UNITS,
       TRUNC((i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU) / NVL(NULLIF(u.IU_UNITS, 0), 1)) AS QTY,
       MOD(i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU, NVL(NULLIF(u.IU_UNITS, 0), 1)) AS QTY_LS,
       i.SOI_RATE AS RATE, i.SOI_DISC_PERC AS DISC_PERC, i.SOI_FOC_FLAG AS FOC_FLAG, i.SOI_ITEM_DESC_1 AS ITEM_DESC
  FROM OT_SO_ITEM i
  JOIN OT_SO_HEAD h ON h.SOH_SYS_ID = i.SOI_SOH_SYS_ID
  LEFT JOIN OM_ITEM_UOM u ON u.IU_ITEM_CODE = i.SOI_ITEM_CODE AND u.IU_UOM_CODE = i.SOI_UOM_CODE
 WHERE i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU > 0;
