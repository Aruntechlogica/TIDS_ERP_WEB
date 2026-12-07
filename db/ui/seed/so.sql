-- Phase 3 seed: Sales Order (OT_SO_HEAD / OT_SO_ITEM) as a metadata document screen, replacing
-- SalesOrderController + SalesOrder.tsx for the SO menus. Line values come from the 'so' hook
-- (src/ERP.API/Metadata/UiHooks.cs); the database does the rest — TRG_OT_SO_ITEM_BU_01 (base-unit
-- qty), OT_WP_TAX_SO (OT_SO_TAX) and TRG_UPD_OT_SO_HEAD_TOT (header totals, tax included).
-- Needs 16_UI_FIELD_LOOKUP_FILL.sql and 17_UI_V_SALES_LOOKUPS.sql; uses doc_user_location from mrv.sql, and the
-- items list item_stock (db/ui/32_UI_V_ITEM_STOCK.sql, then seed/item_stock_list.sql) for the item picker.
-- An order may be saved with no lines (no SRC_MIN_ROWS on items) — live since so v7, 2026-12-07.
-- Re-runnable. Publish afterwards: POST /api/ui/admin/screens/so/publish
-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.
SET DEFINE OFF;

DELETE FROM UI_SCREEN WHERE SCR_ID = 'so';

-- ── Lookups (shared with the other sales documents; upserted, so seeds re-run in any order) ──
-- Divisions of the menu's txn code (OM_TXN_DIVISION, else every division of the company).
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_txn_division' AS LKP_ID, 'UI_V_TXN_DIVISION' AS LKP_SOURCE, 'DIVN_CODE' AS LKP_VALUE_COL, 'DIVN_NAME' AS LKP_LABEL_COL, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"TXN_CODE","op":"=","menu":"txnCode"}]' AS LKP_FILTER, 'DIVN_CODE' AS LKP_ORDER_COL, 'COMPANY' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
-- Credit customers attached to the picked division, with the snapshot the header copies.
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_divn_customer' AS LKP_ID, 'UI_V_DIVN_CUSTOMER' AS LKP_SOURCE, 'CUST_CODE' AS LKP_VALUE_COL, 'CUST_NAME' AS LKP_LABEL_COL, 'CUST_NAME,CUST_PHONE,CUST_PHONE_NO,CUST_INV_ADD_1,CUST_INV_ADD_2,CUST_INV_ADD_3,CUST_COU_CODE,CUST_CIT_CODE,CUST_ARE_CODE,CUST_DEL_ADD_1,CUST_DEL_ADD_2,CUST_DEL_ADD_3,CUST_DEL_COU_CODE,CUST_DEL_CIT_CODE,CUST_DEL_ARE_CODE' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"DIVN_CODE","op":"=","param":"divn"},{"col":"PAY_TYPE","op":"=","value":"CR"}]' AS LKP_FILTER, 'CUST_CODE' AS LKP_ORDER_COL, 'COMPANY' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_cust_term' AS LKP_ID, 'UI_V_CUST_TERM' AS LKP_SOURCE, 'TERM_CODE' AS LKP_VALUE_COL, 'TERM_NAME' AS LKP_LABEL_COL, '[{"col":"CUST_CODE","op":"=","param":"cust"}]' AS LKP_FILTER, 'TERM_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_cust_currency' AS LKP_ID, 'UI_V_CUST_CURRENCY' AS LKP_SOURCE, 'CURR_CODE' AS LKP_VALUE_COL, 'CURR_NAME' AS LKP_LABEL_COL, 'EXGE_RATE' AS LKP_EXTRA_COLS, '[{"col":"CUST_CODE","op":"=","param":"cust"}]' AS LKP_FILTER, 'CURR_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_cust_salesman' AS LKP_ID, 'UI_V_CUST_SALESMAN' AS LKP_SOURCE, 'SM_CODE' AS LKP_VALUE_COL, 'SM_NAME' AS LKP_LABEL_COL, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"CUST_CODE","op":"=","param":"cust"},{"col":"DIVN_CODE","op":"=","param":"divn"}]' AS LKP_FILTER, 'SM_CODE' AS LKP_ORDER_COL, 'COMPANY' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- ── Screen ──
INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_TITLE_AR, SCR_SUBTITLE_EN, SCR_ICON, SCR_HOOK, SCR_DISPLAY_FLD, SCR_PAGE_SIZE, SCR_CR_UID)
VALUES ('so', 'DOCUMENT', 'Sales Order', 'أمر بيع',
        'Orders taken from a customer, to be delivered and invoiced (OT_SO_HEAD / OT_SO_ITEM).', 'ShoppingCart', 'so', 'sohNo', 30, 'CLAUDE');

-- Header: company + the menu's txn code scope every read and write. No sequence is in use
-- (SEQ_OT_SO_HEAD / SEQ_OT_SO_ITEM were never advanced past existing ids), so keys are MAX+1
-- as in SalesOrderController.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_COMP_COL, SRC_FILTER, SRC_ORDER_BY, SRC_CR_UID)
VALUES ('so', 'main', 'MAIN', 10, 'OT_SO_HEAD', 'SOH_SYS_ID', 'MAX+1', 'SOH_COMP_CODE',
        '[{"col":"SOH_TXN_CODE","op":"=","menu":"txnCode"}]', 'sohSysId desc', 'CLAUDE');
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY, SRC_MIN_ROWS, SRC_CR_UID)
VALUES ('so', 'items', 'LINE', 20, 'OT_SO_ITEM', 'SOI_SYS_ID', 'MAX+1', 'main', 'SOI_SOH_SYS_ID=SOH_SYS_ID', 'soiSlNo', NULL, 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('so', 'doc', 'Order', 'الطلب', 10, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('so', 'customer', 'Customer & Terms', 'العميل والشروط', 20, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('so', 'refs', 'References', 'المراجع', 30, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('so', 'address', 'Customer & Delivery Address', 'عنوان العميل والتسليم', 40, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_CR_UID) VALUES ('so', 'lines', 'Items', 'الأصناف', 50, 1, 'items', 'CLAUDE');

-- ── Header fields ──
-- OT_SO_HEAD_TRG01 rejects a date after today and any change of date / location once saved; the
-- other identity fields are locked after create as SalesOrderController.Update did.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_CR_UID)
VALUES ('so', 'sohNo', 'SOH_NO', 'SO No.', 'رقم الطلب', 'number', 'doc', 10, 'Y', '{"docNoOrMax":"sohTxnCode"}', 'Y', 1, 'No.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('so', 'sohDt', 'SOH_DT', 'Order Date', 'تاريخ الطلب', 'date', 'doc', 20, 'Y', 'NEW_ONLY', '{"today":true}', 'Y', 2, 'Date', 'date', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohDelDt', 'SOH_DEL_DT', 'Delivery Date', 'تاريخ التسليم', 'date', 'doc', 30, 'Y', '{"today":true}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HELP_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('so', 'sohDocTotal', 'SOH_DOC_TOTAL', 'Document Total', 'إجمالي المستند', 'money', 'doc', 40, 'Y',
        'Line values plus tax, recomputed by the database each time the order is saved.', 'Y', 7, 'Total', 'money', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_CR_UID)
VALUES ('so', 'sohDivnCode', 'SOH_DIVN_CODE', 'Division', 'القسم', 'select', 'customer', 10, 'Y', 'NEW_ONLY', 'doc_txn_division', 'CLAUDE');
-- Picking the customer copies its name / address snapshot onto the order (still editable).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('so', 'sohCustCode', 'SOH_CUST_CODE', 'Customer', 'العميل', 'select', 'customer', 20, 'Y', 'NEW_ONLY', 'doc_divn_customer',
        '[{"param":"divn","field":"sohDivnCode"}]',
        '{"sohCustName":"CUST_NAME","sohCustPhonNo":"CUST_PHONE_NO","sohCustAdd1":"CUST_INV_ADD_1","sohCustAdd2":"CUST_INV_ADD_2","sohCustAdd3":"CUST_INV_ADD_3","sohCustCouCode":"CUST_COU_CODE","sohCustCitCode":"CUST_CIT_CODE","sohCustAreCode":"CUST_ARE_CODE","sohDelAdd1":"CUST_DEL_ADD_1","sohDelAdd2":"CUST_DEL_ADD_2","sohDelAdd3":"CUST_DEL_ADD_3"}',
        'Y', 3, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('so', 'sohLocnCode', 'SOH_LOCN_CODE', 'Location', 'الموقع', 'select', 'customer', 30, 'Y', 'NEW_ONLY', 'doc_user_location', 'Y', 4, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('so', 'sohTermCode', 'SOH_TERM_CODE', 'Payment Term', 'شروط الدفع', 'select', 'customer', 40, 'Y', 'NEW_ONLY', 'doc_cust_term',
        '[{"param":"cust","field":"sohCustCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('so', 'sohSmCode', 'SOH_SM_CODE', 'Salesman', 'المندوب', 'select', 'customer', 50, 'Y', 'NEW_ONLY', 'doc_cust_salesman',
        '[{"param":"cust","field":"sohCustCode"},{"param":"divn","field":"sohDivnCode"}]', 'CLAUDE');
-- Picking the currency sets today's selling rate (FM_EXCHANGE_RATE; 1 when none).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_CR_UID)
VALUES ('so', 'sohCurrCode', 'SOH_CURR_CODE', 'Currency', 'العملة', 'select', 'customer', 60, 'Y', 'NEW_ONLY', 'doc_cust_currency',
        '[{"param":"cust","field":"sohCustCode"}]', '{"sohExgeRate":"EXGE_RATE"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_MIN, FLD_CR_UID)
VALUES ('so', 'sohExgeRate', 'SOH_EXGE_RATE', 'Exchange Rate', 'سعر الصرف', 'number', 'customer', 70, 'Y', '{"const":1}', 0.00000001, 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_SECONDARY, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('so', 'sohLpoNo', 'SOH_LPO_NO', 'LPO No.', 'text', 'refs', 10, 'Y', 5, 'LPO', 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohLpoDt', 'SOH_LPO_DT', 'LPO Date', 'date', 'refs', 20, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohLcNo', 'SOH_LC_NO', 'LC No.', 'text', 'refs', 30, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohRemark', 'SOH_REMARK', 'Remark', 'textarea', 'refs', 40, 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohCustName', 'SOH_CUST_NAME', 'Customer Name', 'text', 'address', 10, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohCustPhonNo', 'SOH_CUST_PHON_NO', 'Phone', 'number', 'address', 20, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_CR_UID)
VALUES ('so', 'sohCustCouCode', 'SOH_CUST_COU_CODE', 'Country', 'select', 'address', 30, 'country_coucode', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohCustAdd1', 'SOH_CUST_ADD_1', 'Address 1', 'text', 'address', 40, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('so', 'sohCustCitCode', 'SOH_CUST_CIT_CODE', 'City', 'select', 'address', 50, 'city_citcode_citcoucode',
        '[{"param":"citCouCode","field":"sohCustCouCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohCustAdd2', 'SOH_CUST_ADD_2', 'Address 2', 'text', 'address', 60, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('so', 'sohCustAreCode', 'SOH_CUST_ARE_CODE', 'Area', 'select', 'address', 70, 'area_arecode_arecoucode_arecitcode',
        '[{"param":"areCouCode","field":"sohCustCouCode"},{"param":"areCitCode","field":"sohCustCitCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohCustAdd3', 'SOH_CUST_ADD_3', 'Address 3', 'text', 'address', 80, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohDelAdd1', 'SOH_DEL_ADD_1', 'Delivery Address 1', 'text', 'address', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohDelAdd2', 'SOH_DEL_ADD_2', 'Delivery Address 2', 'text', 'address', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('so', 'sohDelAdd3', 'SOH_DEL_ADD_3', 'Delivery Address 3', 'text', 'address', 110, 'CLAUDE');

-- Hidden header fields: keys, scope, and the NOT NULL columns SalesOrderController set itself.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('so', 'sohSysId', 'SOH_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('so', 'sohCompCode', 'SOH_COMP_CODE', 'Company', 'text', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohTxnCode', 'SOH_TXN_CODE', 'Txn Code', 'text', 902, 'Y', 'Y', '{"menu":"txnCode"}', 'CLAUDE');
-- OT_SO_HEAD_C14 allows only 'D' (direct) or 'SO'; C1 only 'C' or 'L'.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohRefFrom', 'SOH_REF_FROM', 'Ref From', 'text', 903, 'Y', 'Y', '{"const":"D"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohResAt', 'SOH_RES_AT', 'Reserve At', 'text', 904, 'Y', 'Y', '{"const":"C"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohAprStatus', 'SOH_APR_STATUS', 'Approval', 'text', 905, 'Y', 'Y', '{"const":"N"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohDiscPerc', 'SOH_DISC_PERC', 'Disc %', 'number', 906, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'sohFcDiscVal', 'SOH_FC_DISC_VAL', 'Disc Value', 'number', 907, 'Y', 'Y', '{"const":0}', 'CLAUDE');

-- ── Line fields (OT_SO_ITEM) ──
-- The item picker lists item_stock (stock at the order's location; its conditions are edited in the Screen Designer).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiItemCode', 'SOI_ITEM_CODE', 'Item', 'item', 10, 'Y', 'item_stock', '[{"param":"locn","field":"$parent.sohLocnCode"}]', 170, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiItemDesc1', 'SOI_ITEM_DESC_1', 'Description', 'text', 20, '[{"param":"itemName","field":"soiItemCode"}]', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiUomCode', 'SOI_UOM_CODE', 'UOM', 'uom', 30, 'Y', '[{"param":"itemCode","field":"soiItemCode"}]', 90, 'CLAUDE');
-- SOI_QTY is NUMBER(8,0) and SOI_QTY_LS NUMBER(3,0): whole units only.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiQty', 'SOI_QTY', 'Qty', 'qty', 40, 'Y', 1, 80, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiQtyLs', 'SOI_QTY_LS', 'Loose', 'qty', 50, '{"const":0}', 0, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiRate', 'SOI_RATE', 'Rate', 'money', 60, '{"const":0}', 0, 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_MAX, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiDiscPerc', 'SOI_DISC_PERC', 'Disc %', 'number', 70, '{"const":0}', 0, 100, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiFcDiscVal', 'SOI_FC_DISC_VAL', 'Disc Value', 'money', 80, '{"const":0}', 0, 'A value above 0 wins over Disc %.', 90, 'CLAUDE');
-- Shown as the user types (qty × rate − discount); the 'so' hook recomputes it on save
-- through PROC_CALC_VALUE, which also knows each item's UOM conversion.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiFcVal', 'SOI_FC_VAL', 'Value', 'money', 90, 'Y',
        '{"round":[{"-":[{"*":[{"var":"soiQty"},{"var":"soiRate"}]},{"if":[{">":[{"var":"soiFcDiscVal"},0]},{"var":"soiFcDiscVal"},{"/":[{"*":[{"var":"soiQty"},{"var":"soiRate"},{"var":"soiDiscPerc"}]},100]}]}]},3]}',
        'SUM', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_FLAG_VALUES, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiFocFlag', 'SOI_FOC_FLAG', 'FOC', 'toggle', 100, 'Y,N', 60, 'CLAUDE');

-- Hidden line fields: key, header copies, and what the hook / constants fill.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('so', 'items', 'soiSysId', 'SOI_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('so', 'items', 'soiSohSysId', 'SOI_SOH_SYS_ID', 'Header', 'number', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'items', 'soiCompCode', 'SOI_COMP_CODE', 'Company', 'text', 902, 'Y', 'Y', '{"parent":"sohCompCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'items', 'soiLocnCode', 'SOI_LOCN_CODE', 'Location', 'text', 903, 'Y', 'Y', '{"parent":"sohLocnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('so', 'items', 'soiQtyBu', 'SOI_QTY_BU', 'Qty (base unit)', 'number', 904, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('so', 'items', 'soiSlNo', 'SOI_SL_NO', 'Line No.', 'number', 905, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'items', 'soiResvQty', 'SOI_RESV_QTY', 'Reserved', 'number', 906, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('so', 'items', 'soiResvQtyLs', 'SOI_RESV_QTY_LS', 'Reserved Loose', 'number', 907, 'Y', 'Y', '{"const":0}', 'CLAUDE');

-- ── Menus: one screen, a txn code per menu ──
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPOPT0121', 'so', '{"txnCode":"SO"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('DEVSO001',   'so', '{"txnCode":"SO"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('OBRNSO',     'so', '{"txnCode":"TSO"}', 'CLAUDE');

INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('so', 'SCREEN', 'TXN', 'TSO', '{"title":{"en":"Sales Order [TSO]"}}', 'CLAUDE');

COMMIT;
