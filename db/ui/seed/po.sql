-- Phase 3 seed: Purchase Order (OT_PO_HEAD / OT_PO_ITEM, tax rows in OT_PO_TAX) as a metadata document
-- screen for the PO menus (one screen, a txn code per menu: LPO, YPO, CPO). Layout as the old web page:
-- tabs "Purchase Order Info" / "More Info" / "Record Info" (UI_SECTION kind TAB), the Net Amount card
-- top right (a section outside every tab), the Items grid below. The 'po' hook prices the lines
-- (PROC_CALC_VALUE / FN_GET_QTY_BU), sets the last purchase rate, and stores what the PO tables have no
-- column for: the payment term and ship term (OT_PO_TERM, top / bottom) and the delivery schedule
-- (OT_PO_ITEM_DEL, one row per line). OT_WP_TAX_PO writes the tax rows; the hook reads them back on load.
-- Needs 21_UI_FIELD_VIRTUAL_INPUT.sql and 22_UI_V_PURCHASE_LOOKUPS.sql; uses doc_user_location (mrv.sql).
-- Re-runnable. Publish afterwards: POST /api/ui/admin/screens/po/publish
-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.
SET DEFINE OFF;

DELETE FROM UI_MENU_SCREEN WHERE MS_SCR_ID = 'po';
DELETE FROM UI_SCREEN WHERE SCR_ID = 'po';

-- ── Lookups (upserted: other document screens may share them, so seeds re-run in any order) ──
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_po_supplier' AS LKP_ID, 'OM_SUPPLIER' AS LKP_SOURCE, 'SUPP_CODE' AS LKP_VALUE_COL, 'SUPP_NAME' AS LKP_LABEL_COL, 'SUPP_VAT_NO' AS LKP_EXTRA_COLS, 'SUPP_NAME' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_currency_buy' AS LKP_ID, 'UI_V_CURRENCY_BUY_RATE' AS LKP_SOURCE, 'CURR_CODE' AS LKP_VALUE_COL, 'CURR_NAME' AS LKP_LABEL_COL, 'EXGE_RATE' AS LKP_EXTRA_COLS, 'CURR_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_active_term' AS LKP_ID, 'UI_V_ACTIVE_TERM' AS LKP_SOURCE, 'TERM_CODE' AS LKP_VALUE_COL, 'TERM_NAME' AS LKP_LABEL_COL, 'TERM_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- ── Screen ──
INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_TITLE_AR, SCR_SUBTITLE_EN, SCR_ICON, SCR_HOOK, SCR_DISPLAY_FLD, SCR_PAGE_SIZE, SCR_CR_UID)
VALUES ('po', 'DOCUMENT', 'Purchase Order', 'أمر شراء',
        'Goods ordered from a supplier (OT_PO_HEAD / OT_PO_ITEM).', 'ShoppingCart', 'po', 'phNo', 30, 'CLAUDE');

-- Header: company + the menu's txn code scope every read and write. A closed PO (PH_CLO_STATUS set) is locked.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_COMP_COL, SRC_FILTER, SRC_ORDER_BY,
                       SRC_LOCK_RULE, SRC_LOCK_MSG_EN, SRC_CR_UID)
VALUES ('po', 'main', 'MAIN', 10, 'OT_PO_HEAD', 'PH_SYS_ID', 'SEQ:SEQ_OT_PO_HEAD', 'PH_COMP_CODE',
        '[{"col":"PH_TXN_CODE","op":"=","menu":"txnCode"}]', 'phSysId desc',
        '{"!=":[{"var":"phCloStatus"},null]}', 'This purchase order is closed and can no longer be changed.', 'CLAUDE');
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY, SRC_MIN_ROWS, SRC_CR_UID)
VALUES ('po', 'items', 'LINE', 20, 'OT_PO_ITEM', 'PI_SYS_ID', 'SEQ:SEQ_OT_PO_ITEM', 'main', 'PI_PH_SYS_ID=PH_SYS_ID', 'piSysId', 1, 'CLAUDE');

-- Tabs and the untitled sections on them; the Net Amount card (a section outside every tab, pinned
-- top right; collapsed = only its first field until the chevron opens it); the Items grid.
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('po', 'tabInfo', 'TAB', 'Purchase Order Info', 'معلومات أمر الشراء', 10, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('po', 'tabMore', 'TAB', 'More Info', 'معلومات إضافية', 20, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('po', 'tabRecord', 'TAB', 'Record Info', 'معلومات السجل', 30, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_PARENT_ID, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('po', 'info', 'tabInfo', 11, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_PARENT_ID, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('po', 'more', 'tabMore', 21, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_PARENT_ID, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('po', 'record', 'tabRecord', 31, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_COLLAPSED, SEC_CR_UID) VALUES ('po', 'summary', 'Net Amount', 'صافي المبلغ', 5, 1, 'Y', 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_CR_UID) VALUES ('po', 'lines', 'Items', 'الأصناف', 40, 1, 'items', 'CLAUDE');

-- ── Purchase Order Info ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_DEFAULT, FLD_CR_UID)
VALUES ('po', 'phTxnCode', 'PH_TXN_CODE', 'Code', 'الرمز', 'text', 'info', 10, 'Y', '{"menu":"txnCode"}', 'CLAUDE');
-- Numbered from the company's OM_TXN_DOC_RANGE (O_GEN_DOC_NO); a txn without a range for the company numbers MAX+1.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_CR_UID)
VALUES ('po', 'phNo', 'PH_NO', 'Document No.', 'رقم المستند', 'number', 'info', 20, 'Y', '{"docNoOrMax":"phTxnCode"}', 'Y', 1, 'No.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('po', 'phDt', 'PH_DT', 'Document Date', 'تاريخ المستند', 'date', 'info', 30, 'Y', '{"today":true}', 'Y', 2, 'Date', 'date', 'CLAUDE');
-- Picking the supplier shows its tax registration number (OM_SUPPLIER.SUPP_VAT_NO; the PO stores none).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_FILL, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('po', 'phSuppCode', 'PH_SUPP_CODE', 'Supplier', 'المورد', 'select', 'info', 40, 'Y', 'NEW_ONLY', 'doc_po_supplier', '{"poSuppVatNo":"SUPP_VAT_NO"}', 'Y', 3, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('po', 'poSuppVatNo', 'Tax Registration No.', 'الرقم الضريبي', 'display', 'info', 50, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LOOKUP_FILL, FLD_DEFAULT, FLD_CR_UID)
VALUES ('po', 'phCurrCode', 'PH_CURR_CODE', 'Currency', 'العملة', 'select', 'info', 60, 'Y', 'doc_currency_buy', '{"phExgeRate":"EXGE_RATE"}', '{"const":"AED"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('po', 'phDelDt', 'PH_DEL_DT', 'Delivery Date', 'تاريخ التسليم', 'date', 'info', 70, 'Y', '{"today":true}', 'Y', 4, 'Delivery', 'date', 'CLAUDE');
-- No PH_ column holds the ship or payment term: the hook keeps both as OT_PO_TERM rows (bottom / top).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_PLACEHOLDER_EN, FLD_CR_UID)
VALUES ('po', 'poShipTerm', 'Ship Term', 'شروط الشحن', 'select', 'info', 80, 'doc_active_term', 'Enter Ship Term', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_CR_UID)
VALUES ('po', 'phDelLocnDesc', 'PH_DEL_LOCN_DESC', 'Ship Location', 'موقع الشحن', 'select', 'info', 90, 'doc_user_location', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_CR_UID)
VALUES ('po', 'poTermCode', 'Term', 'شروط الدفع', 'select', 'info', 100, 'Y', 'doc_active_term', 'CLAUDE');

-- ── More Info ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('po', 'phRemark', 'PH_REMARK', 'Remarks', 'ملاحظات', 'textarea', 'more', 10, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_MIN, FLD_CR_UID)
VALUES ('po', 'phExgeRate', 'PH_EXGE_RATE', 'Exchange Rate', 'سعر الصرف', 'number', 'more', 20, 'Y', '{"const":1}', 1e-08, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_SECONDARY, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('po', 'phReferenceNo', 'PH_REFERENCE_NO', 'Reference No.', 'رقم المرجع', 'text', 'more', 30, 'Y', 5, 'Reference', 'Y', 'Y', 'CLAUDE');

-- ── Record Info (stamped by the engine) ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('po', 'phCrUid', 'PH_CR_UID', 'Created By', 'أنشئ بواسطة', 'text', 'record', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('po', 'phCrDt', 'PH_CR_DT', 'Created On', 'تاريخ الإنشاء', 'datetime', 'record', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('po', 'phUpdUid', 'PH_UPD_UID', 'Updated By', 'عدّل بواسطة', 'text', 'record', 30, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('po', 'phUpdDt', 'PH_UPD_DT', 'Updated On', 'تاريخ التعديل', 'datetime', 'record', 40, 'Y', 'CLAUDE');

-- ── Net Amount card: the first field is the headline, the rest open under the chevron ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('po', 'poNetAmount', 'Net Amount', 'صافي المبلغ', 'money', 'summary', 10, 'Y', '{"sumOf":["items","poiNetAmt"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('po', 'poGross', 'Amount', 'المبلغ', 'money', 'summary', 20, 'Y', '{"sumOf":["items","poiAmount"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('po', 'poDiscount', 'Discount', 'الخصم', 'money', 'summary', 30, 'Y', '{"sumOf":["items","poiTotDisc"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('po', 'phDocTotal', 'PH_DOC_TOTAL', 'Net Value', 'صافي القيمة', 'money', 'summary', 40, 'Y', '{"sumOf":["items","piFcVal"]}', 'Y', 6, 'Total', 'money', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_HELP_EN, FLD_CR_UID)
VALUES ('po', 'poTax', 'Tax', 'الضريبة', 'money', 'summary', 50, 'Y', '{"sumOf":["items","poiTaxVal"]}', 'Computed by the ERP tax engine when the order is saved.', 'CLAUDE');

-- Hidden header fields: key, scope, and the NOT NULL columns with a fixed value.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'phSysId', 'PH_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'phCompCode', 'PH_COMP_CODE', 'Company', 'text', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('po', 'phRefFrom', 'PH_REF_FROM', 'Raised From', 'text', 902, 'Y', 'Y', '{"const":"D"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'phCloStatus', 'PH_CLO_STATUS', 'Closed', 'number', 903, 'Y', 'Y', 'CLAUDE');

-- ── Line fields (OT_PO_ITEM), in the old grid's column order ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piItemCode', 'PI_ITEM_CODE', 'Item', 'item', 10, 'Y', '[{"param":"locn","field":"$parent.phDelLocnDesc"}]', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piUomCode', 'PI_UOM_CODE', 'UOM', 'uom', 20, 'Y', '[{"param":"itemCode","field":"piItemCode"}]', 120, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piQty', 'PI_QTY', 'Quantity', 'qty', 30, 'Y', 0, 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piQtyLs', 'PI_QTY_LS', 'Loose Quantity', 'qty', 40, '{"const":0}', 0, 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_FLAG_VALUES, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piFocFlagYn', 'PI_FOC_FLAG_YN', 'FOC', 'toggle', 50, 'Y,N', 60, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piRate', 'PI_RATE', 'Rate', 'money', 60, '{"const":0}', 0, 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'poiAmount', 'Amount', 'money', 70, 'Y', '{"round":[{"*":[{"var":"piQty"},{"var":"piRate"}]},3]}', 'SUM', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piPrevRate', 'PI_PREV_RATE', 'Last Purchase Rate', 'money', 80, 'Y', 'The item''s rate on its latest receipt (MRV), set when the order is saved.', 120, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_MAX, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piDiscPerc', 'PI_DISC_PERC', 'Discount Percentage', 'number', 90, '{"const":0}', 0, 100, 120, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piFcDiscVal', 'PI_FC_DISC_VAL', 'Discount Amount', 'money', 100, '{"const":0}', 0, 'A value above 0 wins over the percentage.', 120, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'poiTotDisc', 'Total Discount Amount', 'money', 110, 'Y', '{"round":[{"if":[{">":[{"var":"piFcDiscVal"},0]},{"var":"piFcDiscVal"},{"/":[{"*":[{"var":"piQty"},{"var":"piRate"},{"var":"piDiscPerc"}]},100]}]},3]}', 'SUM', 130, 'CLAUDE');
-- Shown as the user types; the hook recomputes it on save through PROC_CALC_VALUE (UOM conversion, loose qty).
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piFcVal', 'PI_FC_VAL', 'Net Value', 'money', 120, 'Y', '{"round":[{"-":[{"*":[{"var":"piQty"},{"var":"piRate"}]},{"if":[{">":[{"var":"piFcDiscVal"},0]},{"var":"piFcDiscVal"},{"/":[{"*":[{"var":"piQty"},{"var":"piRate"},{"var":"piDiscPerc"}]},100]}]}]},3]}', 'SUM', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_TOTAL, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'poiTaxVal', 'Tax Value', 'money', 130, 'Y', 'SUM', 'OT_PO_TAX, written by the ERP tax engine when the order is saved.', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'poiNetAmt', 'Net Amount', 'money', 140, 'Y', '{"+":[{"round":[{"-":[{"*":[{"var":"piQty"},{"var":"piRate"}]},{"if":[{">":[{"var":"piFcDiscVal"},0]},{"var":"piFcDiscVal"},{"/":[{"*":[{"var":"piQty"},{"var":"piRate"},{"var":"piDiscPerc"}]},100]}]}]},3]},{"if":[{"var":"poiTaxVal"},{"var":"poiTaxVal"},0]}]}', 'SUM', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'piRemark1', 'PI_REMARK_1', 'Remarks', 'text', 150, 180, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'poiDelSched', 'Delivery Schedule', 'date', 160, 'Y', 'OT_PO_ITEM_DEL: the header''s delivery date and ship location, set when the order is saved.', 130, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('po', 'items', 'poiTaxCode', 'Tax', 'text', 170, 'Y', 100, 'CLAUDE');

-- Hidden line fields: key, link, base-unit qty and the receipt / shipment counters the hook starts at 0.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'items', 'piSysId', 'PI_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'items', 'piPhSysId', 'PI_PH_SYS_ID', 'Header', 'number', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'items', 'piQtyBu', 'PI_QTY_BU', 'Qty (base unit)', 'number', 902, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'items', 'piSiQtyBu', 'PI_SI_QTY_BU', 'Shipped Qty', 'number', 903, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'items', 'piSiPendQtyBu', 'PI_SI_PEND_QTY_BU', 'Shipment Pending Qty', 'number', 904, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('po', 'items', 'piGiQtyBu', 'PI_GI_QTY_BU', 'Received Qty', 'number', 905, 'Y', 'Y', 'CLAUDE');

-- ── Menus: one screen, a txn code per menu (Purchase > Purchase Order) ──
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPOPT0011', 'po', '{"txnCode":"LPO"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYPO',     'po', '{"txnCode":"YPO"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPCPO',     'po', '{"txnCode":"CPO"}', 'CLAUDE');

COMMIT;
