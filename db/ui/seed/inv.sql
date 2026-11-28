-- Phase 3 seed: Sales Invoice (OT_INVOICE_HEAD / OT_INVOICE_ITEM) as a metadata document screen
-- for the INV menus (one screen, a txn code per menu), replacing InvoiceController's document
-- endpoints + SalesInvoice.tsx. An invoice is direct or from a sales order: picking the order
-- copies its header, and the Item Pull window (FLD_PULL "window") picks which of its lines still to
-- invoice come over, and how much of each — from that order and from more orders of the same customer,
-- kept in OT_INVOICE_REF (FLD_PULL "refs"; Item Pull saves the invoice first). The 'inv' hook prices the
-- lines once the header row exists — value through PROC_CALC_VALUE, tax through
-- TIDS_TAX_CALCULATE, one round trip — and sets the header totals. The database does the rest:
-- OT_WP_TAX_INV (tax rows), OT_INVOICE_ITEM_TRG01 (sales-order invoiced qty), OT_INVOICE_ITEM_TRG03 /
-- OT_INV_COM_ITEM_TRG01 / TRG_INV_CONFIRM_CHECK (FOC, price list, item group, stock, print and
-- confirm locks) and the header triggers (customer per txn).
-- Needs 20_UI_V_INVOICE_LOOKUPS.sql; uses the lookups of mrv.sql, so.sql and sr.sql.
-- Re-runnable. Publish afterwards: POST /api/ui/admin/screens/inv/publish
-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.
SET DEFINE OFF;

DELETE FROM UI_SCREEN WHERE SCR_ID = 'inv';

-- ── Lookups (upserted: other document screens share them, so seeds re-run in any order) ──
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_txn_ref_type' AS LKP_ID, 'UI_V_TXN_REF_TYPE' AS LKP_SOURCE, 'TT_CODE' AS LKP_VALUE_COL, 'TT_DESC' AS LKP_LABEL_COL, '[{"col":"TXN_CODE","op":"=","menu":"txnCode"}]' AS LKP_FILTER, 'TT_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 50 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_txn_of_type' AS LKP_ID, 'UI_V_TXN_OF_TYPE' AS LKP_SOURCE, 'TXN_CODE' AS LKP_VALUE_COL, 'TXN_NAME' AS LKP_LABEL_COL, '[{"col":"TXN_TYPE","op":"=","param":"type"}]' AS LKP_FILTER, 'TXN_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
-- Live: what is left to invoice changes with every invoice saved.
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_so_invoiceable' AS LKP_ID, 'UI_V_SO_INVOICEABLE' AS LKP_SOURCE, 'SOH_SYS_ID' AS LKP_VALUE_COL, 'SOH_LABEL' AS LKP_LABEL_COL, 'SOH_NO,CUST_CODE,CUST_NAME,CUST_PHONE,CUST_ADD_1,CUST_ADD_2,CUST_ADD_3,COU_CODE,CIT_CODE,ARE_CODE,DEL_ADD_1,DEL_ADD_2,DEL_ADD_3,LOCN_CODE,CURR_CODE,EXGE_RATE,DIVN_CODE,SM_CODE,TERM_CODE,LPO_NO,LPO_DT,DEL_DT,DEL_COU_CODE,DEL_CIT_CODE,DEL_ARE_CODE' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"TXN_CODE","op":"=","param":"refTxn"}]' AS LKP_FILTER, 'NEWEST_FIRST' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
-- The orders the Item Pull window may add to an invoice: open, and with its order type, customer, currency, location, division.
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_so_for_invoice' AS LKP_ID, 'UI_V_SO_INVOICEABLE' AS LKP_SOURCE, 'SOH_SYS_ID' AS LKP_VALUE_COL, 'SOH_LABEL' AS LKP_LABEL_COL, 'SOH_SYS_ID,SOH_NO,TXN_CODE' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"TXN_CODE","op":"=","param":"refTxn"},{"col":"CUST_CODE","op":"=","param":"cust"},{"col":"CURR_CODE","op":"=","param":"curr"},{"col":"LOCN_CODE","op":"=","param":"locn"},{"col":"DIVN_CODE","op":"=","param":"divn"}]' AS LKP_FILTER, 'NEWEST_FIRST' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_so_invoice_lines' AS LKP_ID, 'UI_V_SO_INVOICE_LINES' AS LKP_SOURCE, 'SOI_SYS_ID' AS LKP_VALUE_COL, 'ITEM_CODE' AS LKP_LABEL_COL, 'SOI_SYS_ID,ITEM_CODE,UOM_CODE,REMAINING_QTY,RATE,DISC_PERC,FOC_FLAG,ITEM_DESC,QTY,QTY_LS' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL, '[{"col":"SOH_SYS_ID","op":"=","param":"soh"}]' AS LKP_FILTER, 'SL_NO' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- ── Screen ──
INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_TITLE_AR, SCR_SUBTITLE_EN, SCR_ICON, SCR_HOOK, SCR_DISPLAY_FLD, SCR_PAGE_SIZE, SCR_CR_UID)
VALUES ('inv', 'DOCUMENT', 'Sales Invoice', 'فاتورة مبيعات',
        'Goods sold to a customer, directly or from a sales order (OT_INVOICE_HEAD / OT_INVOICE_ITEM).', 'FileText', 'inv', 'invhNo', 30, 'CLAUDE');

-- Header: company + the menu's txn code scope every read and write; keys from the sequences
-- InvoiceController used. A confirmed invoice (INVH_STATUS set) is locked.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_COMP_COL, SRC_FILTER, SRC_ORDER_BY,
                       SRC_LOCK_RULE, SRC_LOCK_MSG_EN, SRC_CR_UID)
VALUES ('inv', 'main', 'MAIN', 10, 'OT_INVOICE_HEAD', 'INVH_SYS_ID', 'SEQ:SEQ_OT_INVOICE_HEAD', 'INVH_COMP_CODE',
        '[{"col":"INVH_TXN_CODE","op":"=","menu":"txnCode"}]', 'invhSysId desc',
        '{"!=":[{"var":"invhStatus"},null]}', 'Document cannot be modified after confirmation.', 'CLAUDE');
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY, SRC_MIN_ROWS, SRC_CR_UID)
VALUES ('inv', 'items', 'LINE', 20, 'OT_INVOICE_ITEM', 'INVI_SYS_ID', 'SEQ:SEQ_OT_INVOICE_ITEM', 'main', 'INVI_INVH_SYS_ID=INVH_SYS_ID', 'inviSlNo', NULL, 'CLAUDE');
-- The Sales Orders an invoice pulls from (OT_INVOICE_REF): a CHILD source, saved row by row before the lines;
-- no section — only the Item Pull window shows it (FLD_PULL.refs on invhRefSysId).
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY,
                       SRC_CR_UID_COL, SRC_CR_DT_COL, SRC_CR_UID)
VALUES ('inv', 'refs', 'CHILD', 15, 'OT_INVOICE_REF', 'INVR_SYS_ID', 'SEQ:SEQ_OT_INVOICE_REF', 'main', 'INVR_INVH_SYS_ID=INVH_SYS_ID', 'invrSysId',
        'INVR_CR_UID', 'INVR_CR_DT', 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('inv', 'doc', 'Invoice', 'الفاتورة', 10, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('inv', 'customer', 'Customer & Terms', 'العميل والشروط', 20, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('inv', 'ref', 'Reference', 'المرجع', 30, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('inv', 'address', 'Customer & Delivery Address', 'عنوان العميل والتسليم', 40, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_CR_UID) VALUES ('inv', 'lines', 'Items', 'الأصناف', 50, 1, 'items', 'CLAUDE');

-- ── Header fields ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_CR_UID)
VALUES ('inv', 'invhNo', 'INVH_NO', 'Invoice No.', 'رقم الفاتورة', 'number', 'doc', 10, 'Y', '{"docNo":"invhTxnCode"}', 'Y', 1, 'No.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('inv', 'invhDt', 'INVH_DT', 'Invoice Date', 'تاريخ الفاتورة', 'date', 'doc', 20, 'Y', '{"today":true}', 'Y', 2, 'Date', 'date', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_OPTIONS, FLD_CR_UID)
VALUES ('inv', 'invhType', 'INVH_TYPE', 'Type', 'النوع', 'select', 'doc', 30, 'Y', '{"const":"CR"}',
        '[{"value":"CR","en":"Credit"},{"value":"CS","en":"Cash"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_HELP_EN, FLD_CR_UID)
VALUES ('inv', 'invhDocTotal', 'INVH_DOC_TOTAL', 'Net Total', 'الصافي', 'money', 'doc', 40, 'Y', '{"sumOf":["items","inviFcVal"]}',
        'The lines after discount, before tax.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HELP_EN, FLD_CR_UID)
VALUES ('inv', 'invhTotTax', 'INVH_TOT_TAX', 'Tax', 'الضريبة', 'money', 'doc', 50, 'Y', 'Computed by the ERP tax engine when the invoice is saved.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('inv', 'invhTotIncTax', 'INVH_TOT_INC_TAX', 'Total incl. Tax', 'الإجمالي شامل الضريبة', 'money', 'doc', 60, 'Y', 'Y', 6, 'Total', 'money', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'invhDivnCode', 'INVH_DIVN_CODE', 'Division', 'القسم', 'select', 'customer', 10, 'Y', 'NEW_ONLY', 'doc_txn_division', 'CLAUDE');
-- Picking the customer copies its name / address snapshot — the delivery country too, which the
-- tax engine reads for VAT.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('inv', 'invhCustCode', 'INVH_CUST_CODE', 'Customer', 'العميل', 'select', 'customer', 20, 'Y', 'NEW_ONLY', 'doc_divn_customer',
        '[{"param":"divn","field":"invhDivnCode"}]',
        '{"invhCustName":"CUST_NAME","invhCustPhone":"CUST_PHONE","invhCustAdd1":"CUST_INV_ADD_1","invhCustAdd2":"CUST_INV_ADD_2","invhCustAdd3":"CUST_INV_ADD_3","invhCustCouCode":"CUST_COU_CODE","invhCustCitCode":"CUST_CIT_CODE","invhCustAreCode":"CUST_ARE_CODE","invhDelCustName":"CUST_NAME","invhDelAdd1":"CUST_DEL_ADD_1","invhDelAdd2":"CUST_DEL_ADD_2","invhDelAdd3":"CUST_DEL_ADD_3","invhDelCouCode":"CUST_DEL_COU_CODE","invhDelCitCode":"CUST_DEL_CIT_CODE","invhDelAreCode":"CUST_DEL_ARE_CODE"}',
        'Y', 3, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhLocnCode', 'INVH_LOCN_CODE', 'Location', 'الموقع', 'select', 'customer', 30, 'Y', 'NEW_ONLY', 'doc_user_location', 'Y', 4, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('inv', 'invhTermCode', 'INVH_TERM_CODE', 'Payment Term', 'شروط الدفع', 'select', 'customer', 40, 'Y', 'NEW_ONLY', 'doc_cust_term',
        '[{"param":"cust","field":"invhCustCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('inv', 'invhSmCode', 'INVH_SM_CODE', 'Salesman', 'المندوب', 'select', 'customer', 50, 'Y', 'NEW_ONLY', 'doc_cust_salesman',
        '[{"param":"cust","field":"invhCustCode"},{"param":"divn","field":"invhDivnCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_CR_UID)
VALUES ('inv', 'invhCurrCode', 'INVH_CURR_CODE', 'Currency', 'العملة', 'select', 'customer', 60, 'Y', 'NEW_ONLY', 'doc_cust_currency',
        '[{"param":"cust","field":"invhCustCode"}]', '{"invhExgeRate":"EXGE_RATE"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_MIN, FLD_CR_UID)
VALUES ('inv', 'invhExgeRate', 'INVH_EXGE_RATE', 'Exchange Rate', 'سعر الصرف', 'number', 'customer', 70, 'Y', '{"const":1}', 0.00000001, 'CLAUDE');

-- What the invoice is raised from (OM_TXN_HARDLINK): Direct, or a sales order whose open lines it takes.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'invhRefFrom', 'INVH_REF_FROM', 'Raised From', 'select', 'ref', 10, 'Y', 'NEW_ONLY', '{"const":"D"}', 'doc_txn_ref_type', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_VISIBLE_RULE, FLD_REQUIRED_RULE, FLD_CR_UID)
VALUES ('inv', 'invhRefTxnCode', 'INVH_REF_TXN_CODE', 'Order Type', 'select', 'ref', 20, 'NEW_ONLY', 'doc_txn_of_type',
        '[{"param":"type","field":"invhRefFrom"}]', '{"==":[{"var":"invhRefFrom"},"SO"]}', '{"==":[{"var":"invhRefFrom"},"SO"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LOOKUP_FILL, FLD_PULL,
                      FLD_VISIBLE_RULE, FLD_REQUIRED_RULE, FLD_HELP_EN, FLD_CR_UID)
VALUES ('inv', 'invhRefSysId', 'INVH_REF_SYS_ID', 'Sales Order', 'select', 'ref', 30, 'NEW_ONLY', 'doc_so_invoiceable',
        '[{"param":"refTxn","field":"invhRefTxnCode"}]',
        '{"invhRefNo":"SOH_NO","invhCustCode":"CUST_CODE","invhCustName":"CUST_NAME","invhCustPhone":"CUST_PHONE","invhCustAdd1":"CUST_ADD_1","invhCustAdd2":"CUST_ADD_2","invhCustAdd3":"CUST_ADD_3","invhCustCouCode":"COU_CODE","invhCustCitCode":"CIT_CODE","invhCustAreCode":"ARE_CODE","invhDelAdd1":"DEL_ADD_1","invhDelAdd2":"DEL_ADD_2","invhDelCustName":"CUST_NAME","invhDelAdd3":"DEL_ADD_3","invhDelCouCode":"DEL_COU_CODE","invhDelCitCode":"DEL_CIT_CODE","invhDelAreCode":"DEL_ARE_CODE","invhLocnCode":"LOCN_CODE","invhCurrCode":"CURR_CODE","invhExgeRate":"EXGE_RATE","invhDivnCode":"DIVN_CODE","invhSmCode":"SM_CODE","invhTermCode":"TERM_CODE","invhLpoNo":"LPO_NO","invhLpoDt":"LPO_DT","invhDelDt":"DEL_DT"}',
        '{"into":"items","lookup":"doc_so_invoice_lines","param":"soh","map":{"inviSoiSysId":"SOI_SYS_ID","inviItemCode":"ITEM_CODE","inviUomCode":"UOM_CODE","inviQty":"QTY","inviQtyLs":"QTY_LS","inviRate":"RATE","inviDiscPerc":"DISC_PERC","inviFocFlag":"FOC_FLAG","inviItemDesc1":"ITEM_DESC"},"window":true,"qty":"inviQty","qtyLs":"inviQtyLs","match":"inviSoiSysId","button":{"en":"Item Pull","ar":"سحب الأصناف"},"title":{"en":"Item Pull","ar":"سحب الأصناف"},"save":true,"refs":{"into":"refs","lookup":"doc_so_for_invoice","params":{"refTxn":"invhRefTxnCode","cust":"invhCustCode","curr":"invhCurrCode","locn":"invhLocnCode","divn":"invhDivnCode"},"map":{"invrRefSysId":"SOH_SYS_ID","invrRefNo":"SOH_NO","invrRefTxnCode":"TXN_CODE"},"key":"invrRefSysId","link":"inviInvrSysId","add":{"en":"Add sales order","ar":"إضافة أمر بيع"},"title":{"en":"Sales orders","ar":"أوامر البيع"}}}',
        '{"==":[{"var":"invhRefFrom"},"SO"]}', '{"==":[{"var":"invhRefFrom"},"SO"]}',
        'Sales orders with quantity left to invoice. Picking one fills the header; Item Pull saves the invoice and picks lines from it and from more orders of the same customer.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_VISIBLE_RULE, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_SECONDARY, FLD_CR_UID)
VALUES ('inv', 'invhRefNo', 'INVH_REF_NO', 'Order No.', 'display', 'ref', 40, '{"==":[{"var":"invhRefFrom"},"SO"]}', 'Y', 7, 'Order', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_SECONDARY, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('inv', 'invhLpoNo', 'INVH_LPO_NO', 'LPO No.', 'text', 'ref', 50, 'Y', 5, 'LPO', 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhLpoDt', 'INVH_LPO_DT', 'LPO Date', 'date', 'ref', 60, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhDelDt', 'INVH_DEL_DT', 'Delivery Date', 'date', 'ref', 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhRemark', 'INVH_REMARK', 'Remark', 'textarea', 'ref', 80, 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhCustName', 'INVH_CUST_NAME', 'Customer Name', 'text', 'address', 10, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhCustPhone', 'INVH_CUST_PHONE', 'Phone', 'text', 'address', 20, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'invhCustCouCode', 'INVH_CUST_COU_CODE', 'Country', 'select', 'address', 30, 'country_coucode', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhCustAdd1', 'INVH_CUST_ADD_1', 'Address 1', 'text', 'address', 40, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('inv', 'invhCustCitCode', 'INVH_CUST_CIT_CODE', 'City', 'select', 'address', 50, 'city_citcode_citcoucode',
        '[{"param":"citCouCode","field":"invhCustCouCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhCustAdd2', 'INVH_CUST_ADD_2', 'Address 2', 'text', 'address', 60, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('inv', 'invhCustAreCode', 'INVH_CUST_ARE_CODE', 'Area', 'select', 'address', 70, 'area_arecode_arecoucode_arecitcode',
        '[{"param":"areCouCode","field":"invhCustCouCode"},{"param":"areCitCode","field":"invhCustCitCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhCustAdd3', 'INVH_CUST_ADD_3', 'Address 3', 'text', 'address', 80, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhDelCustName', 'INVH_DEL_CUST_NAME', 'Deliver To', 'text', 'address', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_HELP_EN, FLD_CR_UID)
VALUES ('inv', 'invhDelCouCode', 'INVH_DEL_COU_CODE', 'Delivery Country', 'select', 'address', 100, 'country_coucode',
        'The tax engine charges VAT by the delivery country.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhDelAdd1', 'INVH_DEL_ADD_1', 'Delivery Address 1', 'text', 'address', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('inv', 'invhDelCitCode', 'INVH_DEL_CIT_CODE', 'Delivery City', 'select', 'address', 120, 'city_citcode_citcoucode',
        '[{"param":"citCouCode","field":"invhDelCouCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhDelAdd2', 'INVH_DEL_ADD_2', 'Delivery Address 2', 'text', 'address', 130, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_CR_UID)
VALUES ('inv', 'invhDelAreCode', 'INVH_DEL_ARE_CODE', 'Delivery Area', 'select', 'address', 140, 'area_arecode_arecoucode_arecitcode',
        '[{"param":"areCouCode","field":"invhDelCouCode"},{"param":"areCitCode","field":"invhDelCitCode"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('inv', 'invhDelAdd3', 'INVH_DEL_ADD_3', 'Delivery Address 3', 'text', 'address', 150, 'CLAUDE');

-- Hidden header fields: keys, scope, and the NOT NULL columns InvoiceController set itself.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'invhSysId', 'INVH_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'invhCompCode', 'INVH_COMP_CODE', 'Company', 'text', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhTxnCode', 'INVH_TXN_CODE', 'Txn Code', 'text', 902, 'Y', 'Y', '{"menu":"txnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_CR_UID)
VALUES ('inv', 'invhAcntYearMth', 'INVH_ACNT_YEAR_MTH', 'Accounting Month', 'date', 903, 'Y', 'Y', '{"monthStart":[{"var":"invhDt"}]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_MIRROR_FROM, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhDelLocnCode', 'INVH_DEL_LOCN_CODE', 'Delivery Location', 'text', 904, 'Y', 'invhLocnCode', '{"field":"invhLocnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'invhStatus', 'INVH_STATUS', 'Status', 'number', 905, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhAprStatus', 'INVH_APR_STATUS', 'Approval', 'text', 906, 'Y', 'Y', '{"const":"N"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhDiscPerc', 'INVH_DISC_PERC', 'Disc %', 'number', 907, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhFcDiscVal', 'INVH_FC_DISC_VAL', 'Disc Value', 'number', 908, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhDntofollowFlag', 'INVH_DNTOFOLLOW_FLAG', 'DN to follow', 'text', 909, 'Y', 'Y', '{"const":"N"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'invhCinFlag', 'INVH_CIN_FLAG', 'CIN', 'text', 910, 'Y', 'Y', '{"const":"N"}', 'CLAUDE');

-- ── Line fields (OT_INVOICE_ITEM) ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviItemCode', 'INVI_ITEM_CODE', 'Item', 'item', 10, 'Y', '[{"param":"locn","field":"$parent.invhLocnCode"}]', 170, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviItemDesc1', 'INVI_ITEM_DESC_1', 'Description', 'text', 20, '[{"param":"itemName","field":"inviItemCode"}]', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviUomCode', 'INVI_UOM_CODE', 'UOM', 'uom', 30, 'Y', '[{"param":"itemCode","field":"inviItemCode"}]', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviQty', 'INVI_QTY', 'Qty', 'qty', 40, 'Y', 0, 80, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviQtyLs', 'INVI_QTY_LS', 'Loose', 'qty', 50, '{"const":0}', 0, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviRate', 'INVI_RATE', 'Rate', 'money', 60, '{"const":0}', 0, 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_MAX, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviDiscPerc', 'INVI_DISC_PERC', 'Disc %', 'number', 70, '{"const":0}', 0, 100, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviFcDiscVal', 'INVI_FC_DISC_VAL', 'Disc Value', 'money', 80, '{"const":0}', 0, 'A value above 0 wins over Disc %.', 90, 'CLAUDE');
-- Shown as the user types; the 'inv' hook recomputes it on save through PROC_CALC_VALUE, which
-- OT_INVOICE_ITEM_TRG03 checks it against (ORA-20003 "Item Row Net Value not Matching").
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviFcVal', 'INVI_FC_VAL', 'Value', 'money', 90, 'Y',
        '{"round":[{"-":[{"*":[{"var":"inviQty"},{"var":"inviRate"}]},{"if":[{">":[{"var":"inviFcDiscVal"},0]},{"var":"inviFcDiscVal"},{"/":[{"*":[{"var":"inviQty"},{"var":"inviRate"},{"var":"inviDiscPerc"}]},100]}]}]},3]}',
        'SUM', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_TOTAL, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviFcTaxVal', 'INVI_FC_TAX_VAL', 'Tax', 'money', 100, 'Y', 'SUM', 'Computed by the ERP tax engine when the invoice is saved.', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_FLAG_VALUES, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('inv', 'items', 'inviFocFlag', 'INVI_FOC_FLAG', 'FOC', 'toggle', 110, 'Y,N', 60, 'CLAUDE');

-- Hidden line fields: key, the sales-order line a pulled row invoices, header copies, what the hook fills.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviSysId', 'INVI_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviInvhSysId', 'INVI_INVH_SYS_ID', 'Header', 'number', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviSoiSysId', 'INVI_SOI_SYS_ID', 'Order Line', 'number', 902, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviInvrSysId', 'INVI_INVR_SYS_ID', 'Order Reference', 'number', 905, 'Y', 'CLAUDE');

-- Reference fields (OT_INVOICE_REF): what a picked order fills, and the keys.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_CR_UID)
VALUES ('inv', 'refs', 'invrRefTxnCode', 'INVR_REF_TXN_CODE', 'Order Type', 'text', 10, 'Y', 'NEW_ONLY', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_CR_UID)
VALUES ('inv', 'refs', 'invrRefNo', 'INVR_REF_NO', 'Order No.', 'number', 20, 'Y', 'NEW_ONLY', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'refs', 'invrRefSysId', 'INVR_REF_SYS_ID', 'Sales Order', 'number', 30, 'Y', 'NEW_ONLY', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'refs', 'invrSysId', 'INVR_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'refs', 'invrInvhSysId', 'INVR_INVH_SYS_ID', 'Invoice', 'number', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviCompCode', 'INVI_COMP_CODE', 'Company', 'text', 903, 'Y', 'Y', '{"parent":"invhCompCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviLocnCode', 'INVI_LOCN_CODE', 'Location', 'text', 904, 'Y', 'Y', '{"parent":"invhLocnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviDt', 'INVI_DT', 'Date', 'date', 905, 'Y', 'Y', '{"parent":"invhDt"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviQtyBu', 'INVI_QTY_BU', 'Qty (base unit)', 'number', 906, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviLcTaxVal', 'INVI_LC_TAX_VAL', 'Tax (LC)', 'number', 907, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviFcValIncTax', 'INVI_FC_VAL_INC_TAX', 'Value incl. Tax', 'number', 908, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviSlNo', 'INVI_SL_NO', 'Line No.', 'number', 909, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviResvUtilQtyBu', 'INVI_RESV_UTIL_QTY_BU', 'Reserved used', 'number', 910, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviDniQtyBu', 'INVI_DNI_QTY_BU', 'Delivered', 'number', 911, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviCsriQtyBu', 'INVI_CSRI_QTY_BU', 'Returned', 'number', 912, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('inv', 'items', 'inviUpdStkFlag', 'INVI_UPD_STK_FLAG', 'Updates Stock', 'text', 913, 'Y', 'Y', '{"const":"Y"}', 'CLAUDE');

-- ── Actions (shown on a saved invoice) ──
-- Confirm posts the invoice (stock, accounts; INVH_STATUS = 2) through the legacy routine
-- InvoiceController.Confirm ran; Print is the existing FastReport PDF.
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_ICON, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_CONFIRM_EN, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'confirm', 'Confirm', 'تأكيد', 'CheckCircle2', 'FORM', 'PROC', 'PROC_TIDS_OPR_CONFIRM',
        '{"TRAN_CODE":{"field":"invhTxnCode"},"SYS_ID":{"field":"invhSysId"}}',
        'Confirm this invoice? It posts the stock and can no longer be changed.', '{"==":[{"var":"invhStatus"},null]}', 'UPDATE', 10, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_ICON, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'print', 'Print', 'طباعة', 'Printer', 'FORM', 'REPORT', '/api/invoices/{invhSysId}/print', 'PRINT', 20, 'CLAUDE');

-- ── Menus: one screen, a txn code per menu ──
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPOPT011C', 'inv', '{"txnCode":"ISV"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('EDPBIV',     'inv', '{"txnCode":"ESI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('CDI',        'inv', '{"txnCode":"CDI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('EDPISM',     'inv', '{"txnCode":"ISM"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPCRI',     'inv', '{"txnCode":"CRI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPINVWGC',  'inv', '{"txnCode":"WGC"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPINVWGR',  'inv', '{"txnCode":"WGR"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPIST',     'inv', '{"txnCode":"IST"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPNTI',     'inv', '{"txnCode":"NTI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPWIN',     'inv', '{"txnCode":"WIN"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYCI',     'inv', '{"txnCode":"YCI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYRI',     'inv', '{"txnCode":"YRI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYST',     'inv', '{"txnCode":"YST"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('IWH',        'inv', '{"txnCode":"IWH"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('OBRNDRNEE',  'inv', '{"txnCode":"DNE"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('OBRNDRNOTE', 'inv', '{"txnCode":"DNT"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('OBRNEXPINV', 'inv', '{"txnCode":"EXP"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('SIN',        'inv', '{"txnCode":"SIN"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('SIV',        'inv', '{"txnCode":"SIV"}', 'CLAUDE');

-- ── Variants: each txn code keeps the title its menu had ──
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'ISV', '{"title":{"en":"Cash Invoice [ISV]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'ESI', '{"title":{"en":"Credit Invoice [ESI]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'CDI', '{"title":{"en":"Company Direct Sale [CDI]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'ISM', '{"title":{"en":"Sampling Invoice [ISM]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'CRI', '{"title":{"en":"Wholesale Credit Invoice [CRI]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'WGC', '{"title":{"en":"WG Cash Invoice [WGC]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'WGR', '{"title":{"en":"WG Credit Invoice [WGR]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'IST', '{"title":{"en":"Internal Stock Transfer [IST]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'NTI', '{"title":{"en":"No Tax Credit Invoice [NTI]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'WIN', '{"title":{"en":"Warranty Invoice [WIN]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'YCI', '{"title":{"en":"YIWU Cash Invoice [YCI]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'YRI', '{"title":{"en":"YIWU Credit Invoice [YRI]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'YST', '{"title":{"en":"YIWU Stock Transfer [YST]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'IWH', '{"title":{"en":"Invoice Wholesale [IWH]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'DNE', '{"title":{"en":"Debit Note [DNE]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'DNT', '{"title":{"en":"Debit Note [DNT]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'EXP', '{"title":{"en":"Export Sales Invoice [EXP]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'SIN', '{"title":{"en":"Service Invoice [SIN]"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('inv', 'SCREEN', 'TXN', 'SIV', '{"title":{"en":"Service Invoice [SIV]"}}', 'CLAUDE');

COMMIT;
