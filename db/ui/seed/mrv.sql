-- Phase 3 seed: the Material Receipt Voucher family (OT_GR_HEAD / OT_GR_ITEM) as ONE metadata
-- document screen. Seven menus open it, each with its own transaction code (MRV, MRI, MRN,
-- MRP, YSR, ISR); per-code titles are TXN variants. The calculations of
-- MaterialReceiptController live in the 'mrv' server hook (src/ERP.API/Metadata/UiHooks.cs).
-- Re-runnable. Publish afterwards: POST /api/ui/admin/screens/mrv/publish
-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.
SET DEFINE OFF;

DELETE FROM UI_SCREEN WHERE SCR_ID = 'mrv';
DELETE FROM UI_LOOKUP WHERE LKP_ID IN ('doc_supplier', 'doc_currency', 'doc_division', 'doc_user_location');

-- ── Lookups (shared with the other document screens) ──
INSERT INTO UI_LOOKUP (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES ('doc_supplier', 'OM_SUPPLIER', 'SUPP_CODE', 'SUPP_NAME', 'SUPP_NAME', 'STATIC', 500, 'CLAUDE');
INSERT INTO UI_LOOKUP (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES ('doc_currency', 'FM_CURRENCY', 'CURR_CODE', 'CURR_NAME', 'CURR_CODE', 'STATIC', 500, 'CLAUDE');
INSERT INTO UI_LOOKUP (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_COMP_COL, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES ('doc_division', 'FM_DIVISION', 'DIVN_CODE', 'DIVN_NAME', 'DIVN_COMP_CODE', 'DIVN_CODE', 'COMPANY', 500, 'CLAUDE');
-- Per user (ADM_USER_LOCATION grants), so never cached across users.
INSERT INTO UI_LOOKUP (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES ('doc_user_location', 'UI_V_USER_LOCATION', 'LOCN_CODE', 'LOCN_NAME', 'LOCN_COMP_CODE',
        '[{"col":"USER_ID","op":"=","ctx":"userId"}]', 'LOCN_CODE', 'NONE', 500, 'CLAUDE');

-- ── Screen ──
INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_TITLE_AR, SCR_SUBTITLE_EN, SCR_ICON, SCR_HOOK, SCR_DISPLAY_FLD, SCR_PAGE_SIZE, SCR_CR_UID)
VALUES ('mrv', 'DOCUMENT', 'Material Receipt Voucher', 'سند استلام المواد',
        'Goods received from a supplier into a location (OT_GR_HEAD / OT_GR_ITEM).', 'Package', 'mrv', 'ghNo', 30, 'CLAUDE');

-- Header: company + the menu's txn code scope every read and write. A confirmed document
-- (GH_STATUS set) is locked, as in MaterialReceiptController.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_COMP_COL, SRC_FILTER, SRC_ORDER_BY,
                       SRC_LOCK_RULE, SRC_LOCK_MSG_EN, SRC_CR_UID)
VALUES ('mrv', 'main', 'MAIN', 10, 'OT_GR_HEAD', 'GH_SYS_ID', 'SEQ:SEQ_OT_GR_HEAD', 'GH_COMP_CODE',
        '[{"col":"GH_TXN_CODE","op":"=","menu":"txnCode"}]', 'ghSysId desc',
        '{"!=":[{"var":"ghStatus"},null]}', 'Document cannot be modified after confirmation.', 'CLAUDE');
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY, SRC_MIN_ROWS, SRC_CR_UID)
-- No SEQ_OT_GR_ITEM exists in the schema (MaterialReceiptController asks for one and would
-- fail on its first line), and no trigger numbers lines, so lines are numbered MAX+1.
VALUES ('mrv', 'items', 'LINE', 20, 'OT_GR_ITEM', 'GI_SYS_ID', 'MAX+1', 'main', 'GI_GH_SYS_ID=GH_SYS_ID', 'giSysId', 1, 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('mrv', 'doc', 'Document', 'المستند', 10, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('mrv', 'supplier', 'Supplier & Location', 'المورد والموقع', 20, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID) VALUES ('mrv', 'refs', 'References', 'المراجع', 30, 3, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_CR_UID) VALUES ('mrv', 'lines', 'Items', 'الأصناف', 40, 1, 'items', 'CLAUDE');

-- ── Header fields ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_CR_UID)
VALUES ('mrv', 'ghNo', 'GH_NO', 'MRV No.', 'number', 'doc', 10, 'Y', '{"docNo":"ghTxnCode"}', 'Y', 1, 'No.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('mrv', 'ghDt', 'GH_DT', 'Document Date', 'تاريخ المستند', 'date', 'doc', 20, 'Y', '{"today":true}', 'Y', 2, 'Date', 'date', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_OPTIONS, FLD_CR_UID)
VALUES ('mrv', 'ghRefFrom', 'GH_REF_FROM', 'Reference From', 'select', 'doc', 30, 'Y', '{"const":"D"}',
        '[{"value":"D","en":"Direct"},{"value":"PO","en":"Purchase Order"},{"value":"SI","en":"Shipment"}]', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('mrv', 'ghDocTotal', 'GH_DOC_TOTAL', 'Document Total', 'money', 'doc', 40, 'Y', '{"sumOf":["items","giFcVal"]}', 'Y', 6, 'Total', 'money', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('mrv', 'ghSuppCode', 'GH_SUPP_CODE', 'Supplier', 'المورد', 'select', 'supplier', 10, 'Y', 'doc_supplier', 'Y', 3, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('mrv', 'ghLocnCode', 'GH_LOCN_CODE', 'Location', 'الموقع', 'select', 'supplier', 20, 'Y', 'doc_user_location', 'Y', 4, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'ghCurrCode', 'GH_CURR_CODE', 'Currency', 'select', 'supplier', 30, 'Y', 'doc_currency', '{"const":"AED"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'ghExgeRate', 'GH_EXGE_RATE', 'Exchange Rate', 'number', 'supplier', 40, '{"const":1}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_LOOKUP, FLD_CR_UID)
VALUES ('mrv', 'ghDivnCode', 'GH_DIVN_CODE', 'Division', 'select', 'supplier', 50, 'doc_division', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('mrv', 'ghSuppDelRef', 'GH_SUPP_DEL_REF', 'Supplier Del Ref', 'text', 'refs', 10, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_LABEL_EN, FLD_SECONDARY, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('mrv', 'ghSuppInvRef', 'GH_SUPP_INV_REF', 'Invoice Reference', 'text', 'refs', 20, 'Y', 5, 'Supplier Inv.', 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'ghSuppInvDt', 'GH_SUPP_INV_DT', 'Invoice Date', 'date', 'refs', 30, '{"today":true}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_CR_UID)
VALUES ('mrv', 'ghRemark', 'GH_REMARK', 'Remark', 'textarea', 'refs', 40, 'CLAUDE');

-- Hidden header fields: keys, scope, and the NOT NULL columns the controller set itself.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'ghSysId', 'GH_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'ghCompCode', 'GH_COMP_CODE', 'Company', 'text', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'ghTxnCode', 'GH_TXN_CODE', 'Txn Code', 'text', 902, 'Y', 'Y', '{"menu":"txnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_CR_UID)
VALUES ('mrv', 'ghAcntYearMth', 'GH_ACNT_YEAR_MTH', 'Accounting Month', 'date', 903, 'Y', 'Y', '{"monthStart":[{"var":"ghDt"}]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'ghStatus', 'GH_STATUS', 'Status', 'number', 904, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'ghBoeFlag', 'GH_BOE_FLAG', 'BOE', 'text', 905, 'Y', 'Y', '{"const":"N"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'ghCustomsDeposit', 'GH_CUSTOMS_DEPOSIT', 'Customs Deposit', 'number', 906, 'Y', 'Y', '{"const":0}', 'CLAUDE');

-- ── Line fields (OT_GR_ITEM) ──
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giItemCode', 'GI_ITEM_CODE', 'Item', 'item', 10, 'Y', '[{"param":"locn","field":"$parent.ghLocnCode"}]', 170, 'CLAUDE');
-- Picking an item fills the description with its name (while blank), as the old screen did.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giItemDesc1', 'GI_ITEM_DESC_1', 'Description', 'text', 20, '[{"param":"itemName","field":"giItemCode"}]', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giUomCode', 'GI_UOM_CODE', 'UOM', 'uom', 30, 'Y', '[{"param":"itemCode","field":"giItemCode"}]', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giQty', 'GI_QTY', 'Qty', 'qty', 40, 'Y', 0.001, 80, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giQtyLs', 'GI_QTY_LS', 'Loose', 'qty', 50, '{"const":0}', 0, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giRate', 'GI_RATE', 'Rate', 'money', 60, '{"const":0}', 0, 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_MIN, FLD_MAX, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giDiscPerc', 'GI_DISC_PERC', 'Disc %', 'number', 70, '{"const":0}', 0, 100, 70, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_MIN, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giFcDiscVal', 'GI_FC_DISC_VAL', 'Disc Value', 'money', 80, 0, 'A value here wins over Disc %.', 90, 'CLAUDE');
-- Shown as the user types (qty × rate − discount); the 'mrv' hook recomputes it on save
-- through PROC_CALC_VALUE, which also knows each item's UOM conversion.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giFcVal', 'GI_FC_VAL', 'Value', 'money', 90, 'Y',
        '{"round":[{"-":[{"*":[{"var":"giQty"},{"var":"giRate"}]},{"if":[{">":[{"var":"giFcDiscVal"},0]},{"var":"giFcDiscVal"},{"/":[{"*":[{"var":"giQty"},{"var":"giRate"},{"var":"giDiscPerc"}]},100]}]}]},3]}',
        'SUM', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_FLAG_VALUES, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('mrv', 'items', 'giFocFlagYn', 'GI_FOC_FLAG_YN', 'FOC', 'toggle', 100, 'Y,N', 60, 'CLAUDE');

-- Hidden line fields: key, header copies, and what the hook / constants fill.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'items', 'giSysId', 'GI_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'items', 'giGhSysId', 'GI_GH_SYS_ID', 'Header', 'number', 901, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'items', 'giCompCode', 'GI_COMP_CODE', 'Company', 'text', 902, 'Y', 'Y', '{"parent":"ghCompCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'items', 'giLocnCode', 'GI_LOCN_CODE', 'Location', 'text', 903, 'Y', 'Y', '{"parent":"ghLocnCode"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'items', 'giDt', 'GI_DT', 'Date', 'date', 904, 'Y', 'Y', '{"parent":"ghDt"}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'items', 'giQtyBu', 'GI_QTY_BU', 'Qty (base unit)', 'number', 905, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'items', 'giShipQty', 'GI_SHIP_QTY', 'Ship Qty', 'number', 906, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'items', 'giShipQtyLs', 'GI_SHIP_QTY_LS', 'Ship Loose', 'number', 907, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('mrv', 'items', 'giShipQtyBu', 'GI_SHIP_QTY_BU', 'Ship Qty (base)', 'number', 908, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'items', 'giSriQtyBu', 'GI_SRI_QTY_BU', 'SRI Qty', 'number', 909, 'Y', 'Y', '{"const":0}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_DEFAULT, FLD_CR_UID)
VALUES ('mrv', 'items', 'giExpAllocYn', 'GI_EXP_ALLOC_YN', 'Expense Alloc', 'text', 910, 'Y', 'Y', '{"const":"Y"}', 'CLAUDE');

-- ── Menus: one screen, a txn code per menu ──
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPOPT031A', 'mrv', '{"txnCode":"MRV"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPOPT003',  'mrv', '{"txnCode":"MRV"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('EDPMRV',     'mrv', '{"txnCode":"MRI"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPMRN',     'mrv', '{"txnCode":"MRN"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPOPT032P', 'mrv', '{"txnCode":"MRP"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('ERPYSR',     'mrv', '{"txnCode":"YSR"}', 'CLAUDE');
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES ('INTERIRC',   'mrv', '{"txnCode":"ISR"}', 'CLAUDE');

-- ── Variants: each txn code gets its own title ──
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('mrv', 'SCREEN', 'TXN', 'MRV', '{"title":{"en":"Material Receipt Voucher — Local"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('mrv', 'SCREEN', 'TXN', 'MRI', '{"title":{"en":"Material Receipt Voucher — Imports"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('mrv', 'SCREEN', 'TXN', 'MRN', '{"title":{"en":"Material Receipt — No Tax"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('mrv', 'SCREEN', 'TXN', 'MRP', '{"title":{"en":"Material Receipt — POS"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('mrv', 'SCREEN', 'TXN', 'YSR', '{"title":{"en":"YIWU Stock Receipt"}}', 'CLAUDE');
INSERT INTO UI_OVERRIDE (OVR_SCR_ID, OVR_TARGET_TYPE, OVR_SCOPE, OVR_SCOPE_VAL, OVR_PROPS, OVR_CR_UID) VALUES ('mrv', 'SCREEN', 'TXN', 'ISR', '{"title":{"en":"Internal Stock Receipt"}}', 'CLAUDE');

COMMIT;
