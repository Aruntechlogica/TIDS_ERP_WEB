-- Phase 3 seed: Sales Return (OT_CUST_SALE_RET_HEAD / OT_CUST_SALE_RET_ITEM) as a metadata
-- document screen, replacing SalesReturnController + SalesReturn.tsx for the SARTN menus. A
-- return is direct or against an invoice: picking the invoice copies its header values and pulls
-- its still-returnable lines (FLD_PULL). Line values come from the 'sr' hook; the database does
-- the rest — OT_CUST_SALE_RET_ITEM_TRG01 (returned qty on the invoice line, over-return check),
-- OT_WP_TAX_SARTN (tax rows), TRG_SARTN_CONFIRM_CHECK (no changes once confirmed).
-- Needs 18_UI_FIELD_PULL.sql and 19_UI_V_RETURN_LOOKUPS.sql; uses doc_user_location (mrv.sql) and
-- doc_txn_division / doc_cust_currency (so.sql).
-- Then run sr_multi_inv.sql: it turns the pull into the save-first Item Pull window over several invoices
-- (OT_CUST_SALE_RET_REF), as live has it since 2026-12.
-- Re-runnable. Publish afterwards: POST /api/ui/admin/screens/sr/publish
-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.
SET DEFINE OFF;

DELETE FROM UI_SCREEN WHERE SCR_ID = 'sr';

-- ── Lookups (upserted: other document screens share them, so seeds re-run in any order) ──
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_txn_prev' AS LKP_ID, 'UI_V_TXN_PREV' AS LKP_SOURCE, 'PREV_TXN_CODE' AS LKP_VALUE_COL, 'TXN_NAME' AS LKP_LABEL_COL, '[{"col":"TXN_CODE","op":"=","menu":"txnCode"}]' AS LKP_FILTER, 'PREV_TXN_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 100 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
-- Live: returnable quantities change with every return saved.
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_inv_returnable' AS LKP_ID, 'UI_V_INV_RETURNABLE' AS LKP_SOURCE, 'INVH_SYS_ID' AS LKP_VALUE_COL, 'INVH_LABEL' AS LKP_LABEL_COL, 'INVH_NO,CUST_CODE,LOCN_CODE,CURR_CODE,EXGE_RATE,DIVN_CODE,SM_CODE' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"TXN_CODE","op":"=","param":"refTxn"}]' AS LKP_FILTER, 'NEWEST_FIRST' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_inv_return_lines' AS LKP_ID, 'UI_V_INV_RETURN_LINES' AS LKP_SOURCE, 'INVI_SYS_ID' AS LKP_VALUE_COL, 'ITEM_CODE' AS LKP_LABEL_COL, 'INVI_SYS_ID,ITEM_CODE,UOM_CODE,REMAINING_QTY,RATE,DISC_PERC,DISC_VAL,ITEM_DESC' AS LKP_EXTRA_COLS, '[{"col":"INVH_SYS_ID","op":"=","param":"invh"}]' AS LKP_FILTER, 'SL_NO' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_customer' AS LKP_ID, 'OM_CUSTOMER' AS LKP_SOURCE, 'CUST_CODE' AS LKP_VALUE_COL, 'CUST_NAME' AS LKP_LABEL_COL, '[{"col":"CUST_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'CUST_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_salesman' AS LKP_ID, 'OM_SALESMAN' AS LKP_SOURCE, 'SM_CODE' AS LKP_VALUE_COL, 'SM_NAME' AS LKP_LABEL_COL, '[{"col":"SM_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'SM_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_reason' AS LKP_ID, 'OM_REASON' AS LKP_SOURCE, 'RES_CODE' AS LKP_VALUE_COL, 'RES_NAME' AS LKP_LABEL_COL, '[{"col":"RES_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'RES_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- ── Screen ──
INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_TITLE_AR, SCR_SUBTITLE_EN, SCR_ICON, SCR_HOOK, SCR_DISPLAY_FLD, SCR_PAGE_SIZE, SCR_CR_UID)
VALUES ('sr', 'DOCUMENT', 'Sales Return', 'مرتجع مبيعات',
        'Goods a customer returns, directly or against an invoice (OT_CUST_SALE_RET_HEAD / OT_CUST_SALE_RET_ITEM).', 'Receipt', 'sr', 'csrhNo', 30, 'CLAUDE');

-- Header: company + the menu's txn code scope every read and write; keys from the sequences
-- SalesReturnController used. A confirmed return (CSRH_STATUS set) is locked.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_COMP_COL, SRC_FILTER, SRC_ORDER_BY,
                       SRC_LOCK_RULE, SRC_LOCK_MSG_EN, SRC_CR_UID)
VALUES ('sr', 'main', 'MAIN', 10, 'OT_CUST_SALE_RET_HEAD', 'CSRH_SYS_ID', 'SEQ:SEQ_OT_CUST_SALE_RET_HEAD', 'CSRH_COMP_CODE',
        '[{"col":"CSRH_TXN_CODE","op":"=","menu":"txnCode"}]', 'csrhSysId desc',
        '{"!=":[{"var":"csrhStatus"},null]}', 'A confirmed return can no longer be changed.', 'CLAUDE');
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY, SRC_MIN_ROWS, SRC_CR_UID)
VALUES ('sr', 'items', 'LINE', 20, 'OT_CUST_SALE_RET_ITEM', 'CSRI_SYS_ID', 'SEQ:SEQ_OT_CUST_SALE_RET_ITEM', 'main', 'CSRI_CSRH_SYS_ID=CSRH_SYS_ID', 'csriSysId', 1, 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('sr', 'doc', 'Return', 'المرتجع', 10, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('sr', 'ref', 'Reference', 'المرجع', 20, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('sr', 'customer', 'Customer', 'العميل', 30, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_CR_UID) VALUES ('sr', 'lines', 'Items', 'الأصناف', 40, 1, 'items', 'CLAUDE');

-- ── Header fields ──
-- OT_CUST_SALE_RET_HEAD_TRG01 rejects a date after today and any change of date / location once
-- saved; the other identity fields are locked after create as SalesReturnController.Update did.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_CR_UID)
VALUES ('sr', 'csrhNo', 'CSRH_NO', 'Return No.', 'رقم المرتجع', 'number', 'doc', 10, 'Y', '{"docNo":"csrhTxnCode"}', 'Y', 1, 'No.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('sr', 'csrhDt', 'CSRH_DT', 'Return Date', 'تاريخ المرتجع', 'date', 'doc', 20, 'Y', 'NEW_ONLY', '{"today":true}', 'Y', 2, 'Date', 'date', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('sr', 'csrhDocTotal', 'CSRH_DOC_TOTAL', 'Document Total', 'إجمالي المستند', 'money', 'doc', 30, 'Y', '{"sumOf":["items","csriFcVal"]}', 'Y', 7, 'Total', 'money', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_HELP_EN, FLD_CR_UID)
VALUES ('sr', 'csrhResCode', 'CSRH_RES_CODE', 'Reason', 'select', 'doc', 40, 'doc_reason', 'The reason for the whole return; each line has its own.', 'CLAUDE');

-- OT_CUST_SALE_RET_HEAD_C14: D (direct) or INV (invoice); DN / R are not raised from this screen.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_OPTIONS, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_CR_UID)
VALUES ('sr', 'csrhRefFrom', 'CSRH_REF_FROM', 'Return Against', 'مرتجع مقابل', 'select', 'ref', 10, 'Y', 'NEW_ONLY', '{"const":"D"}',
        '[{"value":"D","en":"Direct"},{"value":"INV","en":"Invoice"}]', 'Y', 3, 'Ref', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_LOOKUP, FLD_VISIBLE_RULE, FLD_REQUIRED_RULE, FLD_CR_UID)
VALUES ('sr', 'csrhRefTxnCode', 'CSRH_REF_TXN_CODE', 'Invoice Type', 'select', 'ref', 20, 'NEW_ONLY', 'doc_txn_prev',
        '{"==":[{"var":"csrhRefFrom"},"INV"]}', '{"==":[{"var":"csrhRefFrom"},"INV"]}', 'CLAUDE');
-- Picking the invoice copies its header values and loads its still-returnable lines.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_PULL,
                      FLD_VISIBLE_RULE, FLD_REQUIRED_RULE, FLD_HELP_EN, FLD_CR_UID)
VALUES ('sr', 'csrhRefSysId', 'CSRH_REF_SYS_ID', 'Invoice', 'select', 'ref', 30, 'NEW_ONLY', 'doc_inv_returnable',
        '[{"param":"refTxn","field":"csrhRefTxnCode"}]',
        '{"csrhRefNo":"INVH_NO","csrhCustCode":"CUST_CODE","csrhLocnCode":"LOCN_CODE","csrhCurrCode":"CURR_CODE","csrhExgeRate":"EXGE_RATE","csrhDivnCode":"DIVN_CODE","csrhSmCode":"SM_CODE"}',
        '{"into":"items","lookup":"doc_inv_return_lines","param":"invh","map":{"csriInviSysId":"INVI_SYS_ID","csriItemCode":"ITEM_CODE","csriUomCode":"UOM_CODE","csriQty":"REMAINING_QTY","csriRate":"RATE","csriDiscPerc":"DISC_PERC","csriFcDiscVal":"DISC_VAL","csriItemDesc1":"ITEM_DESC"}}',
        '{"==":[{"var":"csrhRefFrom"},"INV"]}', '{"==":[{"var":"csrhRefFrom"},"INV"]}',
        'Confirmed invoices with quantity left to return. Picking one fills the lines with what can still be returned.', 'CLAUDE');
-- Filled from the invoice; shown, not typed.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_VISIBLE_RULE, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_SECONDARY, FLD_CR_UID)
VALUES ('sr', 'csrhRefNo', 'CSRH_REF_NO', 'Invoice No.', 'display', 'ref', 40, '{"==":[{"var":"csrhRefFrom"},"INV"]}', 'Y', 4, 'Invoice', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('sr', 'csrhCustRef', 'CSRH_CUST_REF', 'Customer Reference', 'text', 'ref', 50, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('sr', 'csrhRemark', 'CSRH_REMARK', 'Remark', 'textarea', 'ref', 60, 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('sr', 'csrhCustCode', 'CSRH_CUST_CODE', 'Customer', 'العميل', 'select', 'customer', 10, 'Y', 'NEW_ONLY', 'doc_customer', 'Y', 5, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('sr', 'csrhLocnCode', 'CSRH_LOCN_CODE', 'Location', 'الموقع', 'select', 'customer', 20, 'Y', 'NEW_ONLY', 'doc_user_location', 'Y', 6, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_LOOKUP, FLD_CR_UID)
VALUES ('sr', 'csrhDivnCode', 'CSRH_DIVN_CODE', 'Division', 'القسم', 'select', 'customer', 30, 'NEW_ONLY', 'doc_txn_division', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_CR_UID)
VALUES ('sr', 'csrhSmCode', 'CSRH_SM_CODE', 'Salesman', 'المندوب', 'select', 'customer', 40, 'Y', 'NEW_ONLY', 'doc_salesman', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_CR_UID)
VALUES ('sr', 'csrhCurrCode', 'CSRH_CURR_CODE', 'Currency', 'العملة', 'select', 'customer', 50, 'Y', 'NEW_ONLY', 'doc_cust_currency',
        '[{"param":"cust","field":"csrhCustCode"}]', '{"csrhExgeRate":"EXGE_RATE"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_MIN, FLD_CR_UID)
VALUES ('sr', 'csrhExgeRate', 'CSRH_EXGE_RATE', 'Exchange Rate', 'سعر الصرف', 'number', 'customer', 60, 'Y', '{"const":1}', 0.00000001, 'CLAUDE');

-- Hidden header fields: keys, scope, and the NOT NULL columns SalesReturnController set itself.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'csrhSysId', 'CSRH_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'csrhCompCode', 'CSRH_COMP_CODE', 'Company', 'text', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'csrhTxnCode', 'CSRH_TXN_CODE', 'Txn Code', 'text', 902, 'Y', 'Y', '{"menu":"txnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_CR_UID)
VALUES ('sr', 'csrhAcntYearMth', 'CSRH_ACNT_YEAR_MTH', 'Accounting Month', 'date', 903, 'Y', 'Y', '{"monthStart":[{"var":"csrhDt"}]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_MIRROR_FROM, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'csrhDelLocnCode', 'CSRH_DEL_LOCN_CODE', 'Delivery Location', 'text', 904, 'Y', 'csrhLocnCode', '{"field":"csrhLocnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'csrhStatus', 'CSRH_STATUS', 'Status', 'number', 905, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'csrhAprStatus', 'CSRH_APR_STATUS', 'Approval', 'text', 906, 'Y', 'Y', '{"const":"N"}', 'CLAUDE');
-- TRG_BLOCK_CSV_HEAD_DISC rejects any header discount.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'csrhDiscPerc', 'CSRH_DISC_PERC', 'Disc %', 'number', 907, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'csrhFcDiscVal', 'CSRH_FC_DISC_VAL', 'Disc Value', 'number', 908, 'Y', 'Y', '{"const":0}', 'CLAUDE');

-- ── Line fields (OT_CUST_SALE_RET_ITEM) ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriItemCode', 'CSRI_ITEM_CODE', 'Item', 'item', 10, 'Y', '[{"param":"locn","field":"$parent.csrhLocnCode"}]', 170, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriItemDesc1', 'CSRI_ITEM_DESC_1', 'Description', 'text', 20, '[{"param":"itemName","field":"csriItemCode"}]', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriUomCode', 'CSRI_UOM_CODE', 'UOM', 'uom', 30, 'Y', '[{"param":"itemCode","field":"csriItemCode"}]', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriQty', 'CSRI_QTY', 'Qty', 'qty', 40, 'Y', 1, 80, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriQtyLs', 'CSRI_QTY_LS', 'Loose', 'qty', 50, '{"const":0}', 0, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriRate', 'CSRI_RATE', 'Rate', 'money', 60, '{"const":0}', 0, 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_MAX, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriDiscPerc', 'CSRI_DISC_PERC', 'Disc %', 'number', 70, '{"const":0}', 0, 100, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriFcDiscVal', 'CSRI_FC_DISC_VAL', 'Disc Value', 'money', 80, '{"const":0}', 0, 'A value above 0 wins over Disc %.', 90, 'CLAUDE');
-- Shown as the user types; the 'sr' hook recomputes it on save through PROC_CALC_VALUE.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriFcVal', 'CSRI_FC_VAL', 'Value', 'money', 90, 'Y',
        '{"round":[{"-":[{"*":[{"var":"csriQty"},{"var":"csriRate"}]},{"if":[{">":[{"var":"csriFcDiscVal"},0]},{"var":"csriFcDiscVal"},{"/":[{"*":[{"var":"csriQty"},{"var":"csriRate"},{"var":"csriDiscPerc"}]},100]}]}]},3]}',
        'SUM', 100, 'CLAUDE');
-- A line's Reason starts from the header's: an invoice line has none, and CSRI_RES_CODE is NOT NULL (Item Pull asks for it first).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_DEFAULT, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriResCode', 'CSRI_RES_CODE', 'Reason', 'select', 100, 'Y', 'doc_reason', '{"parent":"csrhResCode"}', 150, 'CLAUDE');

-- Hidden line fields: key, the invoice line a pulled row returns, header copies, what the hook fills.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'items', 'csriSysId', 'CSRI_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'items', 'csriCsrhSysId', 'CSRI_CSRH_SYS_ID', 'Header', 'number', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'items', 'csriInviSysId', 'CSRI_INVI_SYS_ID', 'Invoice Line', 'number', 902, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'items', 'csriCompCode', 'CSRI_COMP_CODE', 'Company', 'text', 903, 'Y', 'Y', '{"parent":"csrhCompCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'items', 'csriLocnCode', 'CSRI_LOCN_CODE', 'Location', 'text', 904, 'Y', 'Y', '{"parent":"csrhLocnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('sr', 'items', 'csriDt', 'CSRI_DT', 'Date', 'date', 905, 'Y', 'Y', '{"parent":"csrhDt"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'items', 'csriQtyBu', 'CSRI_QTY_BU', 'Qty (base unit)', 'number', 906, 'Y', 'Y', 'CLAUDE');

-- ── Actions (shown on a saved return) ──
-- Confirm posts the return (stock, accounts) through the legacy routine SalesReturnController.Confirm ran.
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_ICON, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_CONFIRM_EN, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('sr', 'confirm', 'Confirm', 'تأكيد', 'CheckCircle2', 'FORM', 'PROC', 'PROC_OPR_CONFIRM',
        '{"TRAN_CODE":{"field":"csrhTxnCode"},"SYS_ID":{"field":"csrhSysId"}}',
        'Confirm this return? It posts the stock and can no longer be changed.', '{"==":[{"var":"csrhStatus"},null]}', 'UPDATE', 10, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_ICON, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('sr', 'print', 'Print', 'طباعة', 'Printer', 'FORM', 'REPORT', '/api/sales-returns/{csrhSysId}/print', 'PRINT', 20, 'CLAUDE');

-- ── Menus: one screen, a txn code per menu ──
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('CRN',       'sr', '{"txnCode":"CRN"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('EDPCSN',    'sr', '{"txnCode":"CSV"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('EDPCTB',    'sr', '{"txnCode":"ESR"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('EDPINVDSC', 'sr', '{"txnCode":"DSC"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPWRN',    'sr', '{"txnCode":"WRN"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYRV',    'sr', '{"txnCode":"YRV"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYTR',    'sr', '{"txnCode":"YTR"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('INV',       'sr', '{"txnCode":"CNT"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('INVE',      'sr', '{"txnCode":"CNE"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('OBRNCSC',   'sr', '{"txnCode":"CSC"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('STR',       'sr', '{"txnCode":"STR"}', 'CLAUDE');

-- ── Variants: each txn code keeps the title its menu had ──
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'CRN', '{"title":{"en":"Credit Return [CRN]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'CSV', '{"title":{"en":"Sales Return [CSV]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'ESR', '{"title":{"en":"Sales Return Exports [ESR]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'DSC', '{"title":{"en":"Discount Entry [DSC]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'WRN', '{"title":{"en":"No Tax Sales Return [WRN]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'YRV', '{"title":{"en":"YIWU Sales Return [YRV]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'YTR', '{"title":{"en":"YST Return [YTR]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'CNT', '{"title":{"en":"Credit Note [CNT]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'CNE', '{"title":{"en":"Credit Note [CNE]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'CSC', '{"title":{"en":"Sales Return POS [CSC]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('sr', 'SCREEN', 'TXN', 'STR', '{"title":{"en":"IST Return [STR]"}}', 'CLAUDE');

COMMIT;
