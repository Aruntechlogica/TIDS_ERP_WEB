-- Sales Return (screen 'sr'): Item Pull from SEVERAL invoices, kept in OT_CUST_SALE_RET_REF, with save-first —
-- the same pull window as the Sales Invoice's (inv_multi_so.sql, docs/METADATA_UI_PLAN.md §18).
--
--   Picking the invoice still fills the header (customer, location, currency, division, salesman), but no longer
--   replaces the lines at once. Item Pull (and Save) first saves the return header — a return may now be saved
--   with no lines — and the invoice picked on the header becomes its first OT_CUST_SALE_RET_REF row. In the
--   window the user adds more invoices (only confirmed ones with quantity left to return and the return's
--   invoice type, customer, currency, location and division), clicks one to see its returnable lines, ticks them
--   and sets quantities (never above what is left). Every add / remove / pull is saved at once. Each pulled line
--   keeps its reference row in CSRI_CSRR_SYS_ID (OT_CUST_SALE_RET_ITEM_FK_CSRR); a reference is removed only once
--   no line comes from it. The returned quantity on the invoice line stays the triggers'
--   (OT_CUST_SALE_RET_ITEM_TRG01 → PROC_OT_CUST_SALE_RET_ITEM_01).
--
--   OT_CUST_SALE_RET_REF: PK CSRR_SYS_ID (SEQ_OT_CUST_SALE_RET_REF), unique (CSRR_CSRH_SYS_ID, CSRR_REF_SYS_ID),
--   FK to the header, no triggers. Lines carry base units (REMAINING_QTY), as today: the 'sr' hook keeps their
--   loose quantity at 0.
--
-- ORDER MATTERS on the shared database: the API that deletes a document's lines before its references (and knows
-- FLD_PULL "window" / "save" / "refs") must be live FIRST. This script writes draft rows only; publish 'sr'
-- afterwards (Screen Designer → Sales Return → Publish). Re-runnable: the list is upserted, the screen rows
-- replaced, and the pull merged — changes made in the Screen Designer to the rest survive.
SET DEFINE OFF;

-- The invoices a return's pull window may add: confirmed with quantity left (UI_V_INV_RETURNABLE), this company, and
-- the return's invoice type, customer, currency, location and division. Live: what is left changes with every save.
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_inv_for_return' AS LKP_ID, 'UI_V_INV_RETURNABLE' AS LKP_SOURCE, 'INVH_SYS_ID' AS LKP_VALUE_COL, 'INVH_LABEL' AS LKP_LABEL_COL,
                                     'INVH_SYS_ID,INVH_NO,TXN_CODE' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL,
                                     '[{"col":"TXN_CODE","op":"=","param":"refTxn"},{"col":"CUST_CODE","op":"=","param":"cust"},{"col":"CURR_CODE","op":"=","param":"curr"},{"col":"LOCN_CODE","op":"=","param":"locn"},{"col":"DIVN_CODE","op":"=","param":"divn"}]' AS LKP_FILTER,
                                     'NEWEST_FIRST' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- The return's references: a CHILD source, saved row by row and written before the lines (SRC_SEQ 15 < 20).
-- No section: only the pull window shows it.
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'refs';
DELETE FROM UI_SOURCE WHERE SRC_SCR_ID = 'sr' AND SRC_ID = 'refs';

INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY,
                       SRC_CR_UID_COL, SRC_CR_DT_COL, SRC_CR_UID)
VALUES ('sr', 'refs', 'CHILD', 15, 'OT_CUST_SALE_RET_REF', 'CSRR_SYS_ID', 'SEQ:SEQ_OT_CUST_SALE_RET_REF', 'main', 'CSRR_CSRH_SYS_ID=CSRH_SYS_ID', 'csrrSysId',
        'CSRR_CR_UID', 'CSRR_CR_DT', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_CR_UID)
VALUES ('sr', 'refs', 'csrrRefTxnCode', 'CSRR_REF_TXN_CODE', 'Invoice Type', 'text', 10, 'Y', 'NEW_ONLY', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_CR_UID)
VALUES ('sr', 'refs', 'csrrRefNo', 'CSRR_REF_NO', 'Invoice No.', 'number', 20, 'Y', 'NEW_ONLY', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'refs', 'csrrRefSysId', 'CSRR_REF_SYS_ID', 'Invoice', 'number', 30, 'Y', 'NEW_ONLY', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'refs', 'csrrSysId', 'CSRR_SYS_ID', 'Id', 'number', 900, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'refs', 'csrrCsrhSysId', 'CSRR_CSRH_SYS_ID', 'Return', 'number', 901, 'Y', 'Y', 'CLAUDE');

-- A line keeps the reference row it was pulled from (CSRI_CSRR_SYS_ID → OT_CUST_SALE_RET_REF).
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'items' AND FLD_ID = 'csriCsrrSysId';
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('sr', 'items', 'csriCsrrSysId', 'CSRI_CSRR_SYS_ID', 'Invoice Reference', 'number', 905, 'Y', 'CLAUDE');

-- The header saves without lines (Item Pull saves it first).
UPDATE UI_SOURCE SET SRC_MIN_ROWS = NULL, SRC_UPD_UID = 'CLAUDE', SRC_UPD_DT = SYSDATE WHERE SRC_SCR_ID = 'sr' AND SRC_ID = 'items';

-- The pull: a window (tick lines, quantity capped at what is left, a repeat adds to its row), save first, references.
UPDATE UI_FIELD
   SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL,
         '{"window":true,"qty":"csriQty","match":"csriInviSysId","button":{"en":"Item Pull","ar":"سحب الأصناف"},"title":{"en":"Item Pull","ar":"سحب الأصناف"},"save":true,"refs":{"into":"refs","lookup":"doc_inv_for_return","params":{"refTxn":"csrhRefTxnCode","cust":"csrhCustCode","curr":"csrhCurrCode","locn":"csrhLocnCode","divn":"csrhDivnCode"},"map":{"csrrRefSysId":"INVH_SYS_ID","csrrRefNo":"INVH_NO","csrrRefTxnCode":"TXN_CODE"},"key":"csrrRefSysId","link":"csriCsrrSysId","add":{"en":"Add invoice","ar":"إضافة فاتورة"},"title":{"en":"Invoices","ar":"الفواتير"}}}'
         RETURNING VARCHAR2(4000)),
       FLD_HELP_EN = 'Confirmed invoices with quantity left to return. Picking one fills the header; Item Pull saves the return and picks lines from it and from more invoices of the same customer.',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID = 'csrhRefSysId' AND FLD_PULL IS NOT NULL;

COMMIT;
