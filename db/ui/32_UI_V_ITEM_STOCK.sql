-- Migration (after 31): the items a document grid's item picker can list, with live stock — so the picker's
-- conditions can be set in the Screen Designer (an "Items list": a UI_LOOKUP over this view, see
-- db/ui/seed/item_stock_list.sql) instead of being fixed in InvoiceController.Items. Additive: a new view only.
--
-- One row per company, location and item:
--   stocked items  — every OS_LOCN_CURR_STK row (the ERP's current-stock view), STOCK = what is available:
--                    stock + received - issued - reserved, the same formula as GET /api/invoices/items.
--   service items  — ITEM_CATEGORY '2' have no stock rows: one row per location, STOCK = 100, as before.
-- No filter is applied here — "not frozen", "not category 1", "stock > 0", "this location" are the list's
-- conditions (LKP_FILTER), so a designer can change them.
--
--   COMP_CODE      the stock row's (or the location's) company      → LKP_COMP_COL
--   LOCN_CODE      the location                                     → param "locn" ← the document's location
--   ITEM_CODE      value column · ITEM_NAME label · ITEM_ARABIC Arabic label
--   UOM_CODE       the item's base UOM (fills the row's UOM)  ┐
--   BAR_CODE       the item's lowest barcode                  ├ the picker's columns (UiItemList)
--   STOCK          available quantity in base units           ┘
--   ITEM_CATEGORY, ITEM_FRZ_FLAG, ITEM_IG_CODE (group), ITEM_IT_CODE (type), ITEM_MAKE_CODE, ITEM_BRAND
--                  for conditions

CREATE OR REPLACE VIEW UI_V_ITEM_STOCK AS
SELECT s.LCS_COMP_CODE AS COMP_CODE, s.LCS_LOCN_CODE AS LOCN_CODE,
       i.ITEM_CODE, i.ITEM_NAME, i.ITEM_ARABIC, i.ITEM_UOM_CODE AS UOM_CODE,
       (SELECT MIN(b.IUB_BAR_CODE) FROM OM_ITEM_UOM_BARCODE b WHERE b.IUB_ITEM_CODE = i.ITEM_CODE) AS BAR_CODE,
       s.LCS_STK_QTY_BU + s.LCS_RCVD_QTY_BU - s.LCS_ISSD_QTY_BU - s.LCS_RESV_QTY_BU AS STOCK,
       i.ITEM_CATEGORY, i.ITEM_FRZ_FLAG, i.ITEM_IG_CODE, i.ITEM_IT_CODE, i.ITEM_MAKE_CODE, i.ITEM_BRAND
  FROM OM_ITEM i
  JOIN OS_LOCN_CURR_STK s ON s.LCS_ITEM_CODE = i.ITEM_CODE
 WHERE i.ITEM_CATEGORY <> '2'
UNION ALL
SELECT l.LOCN_COMP_CODE, l.LOCN_CODE,
       i.ITEM_CODE, i.ITEM_NAME, i.ITEM_ARABIC, i.ITEM_UOM_CODE,
       (SELECT MIN(b.IUB_BAR_CODE) FROM OM_ITEM_UOM_BARCODE b WHERE b.IUB_ITEM_CODE = i.ITEM_CODE),
       100,
       i.ITEM_CATEGORY, i.ITEM_FRZ_FLAG, i.ITEM_IG_CODE, i.ITEM_IT_CODE, i.ITEM_MAKE_CODE, i.ITEM_BRAND
  FROM OM_ITEM i
 CROSS JOIN OM_LOCATION l
 WHERE i.ITEM_CATEGORY = '2';
