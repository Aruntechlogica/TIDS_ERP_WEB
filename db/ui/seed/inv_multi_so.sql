-- Sales Invoice (screen 'inv'): Item Pull from SEVERAL Sales Orders, kept in OT_INVOICE_REF, with save-first.
--
--   Item Pull (and Save) first saves the invoice header — an invoice may now be saved with no lines. The
--   order picked on the header becomes the invoice's first OT_INVOICE_REF row. In the Item Pull window the
--   user adds more orders (only open ones with the invoice's customer, currency, location and division),
--   clicks one to see its open lines and pulls them; every add / remove / pull is saved at once, and each
--   pulled line keeps its reference row in INVI_INVR_SYS_ID. A reference is removed only once no line
--   comes from it.
--
--   OT_INVOICE_REF has no triggers; INVR_SYS_ID comes from SEQ_OT_INVOICE_REF; its unique key
--   (INVR_INVH_SYS_ID, INVR_REF_SYS_ID) stops an order being added twice. The order quantities stay the
--   triggers' (OT_INVOICE_ITEM_TRG01 → PROC_OT_INVOICE_ITEM_01), whichever order a line comes from.
--
-- ORDER MATTERS on the shared database: the API and frontend that know FLD_PULL "save" / "refs" (and save a
-- CHILD source row by row) must be live FIRST. This script writes draft rows only; publish 'inv' afterwards
-- (Screen Designer → inv → Publish, or POST /api/ui/admin/screens/inv/publish). Publishing before the code
-- is live would make the old browser code resend stored references as new rows (OT_INVOICE_REF_UK errors).
--
-- Needs inv.sql, inv_item_pull.sql and inv_pull_units.sql (db/ui/31) first. Re-runnable: the list is upserted,
-- the screen rows replaced, and the pull merged — changes made in the Screen Designer to the rest survive.
SET DEFINE OFF;

-- The orders a pull window may add: open (UI_V_SO_INVOICEABLE), this company, and the invoice's order type,
-- customer, currency, location and division. Live: what is left to invoice changes with every save.
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_so_for_invoice' AS LKP_ID, 'UI_V_SO_INVOICEABLE' AS LKP_SOURCE, 'SOH_SYS_ID' AS LKP_VALUE_COL, 'SOH_LABEL' AS LKP_LABEL_COL,
                                     'SOH_SYS_ID,SOH_NO,TXN_CODE' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL,
                                     '[{"col":"TXN_CODE","op":"=","param":"refTxn"},{"col":"CUST_CODE","op":"=","param":"cust"},{"col":"CURR_CODE","op":"=","param":"curr"},{"col":"LOCN_CODE","op":"=","param":"locn"},{"col":"DIVN_CODE","op":"=","param":"divn"}]' AS LKP_FILTER,
                                     'NEWEST_FIRST' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 200 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS, t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- The invoice's references: a CHILD source, saved row by row and written before the lines (SRC_SEQ 15 < 20).
-- No section: only the pull window shows it.
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'refs';
DELETE FROM UI_SOURCE WHERE SRC_SCR_ID = 'inv' AND SRC_ID = 'refs';

INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_ORDER_BY,
                       SRC_CR_UID_COL, SRC_CR_DT_COL, SRC_CR_UID)
VALUES ('inv', 'refs', 'CHILD', 15, 'OT_INVOICE_REF', 'INVR_SYS_ID', 'SEQ:SEQ_OT_INVOICE_REF', 'main', 'INVR_INVH_SYS_ID=INVH_SYS_ID', 'invrSysId',
        'INVR_CR_UID', 'INVR_CR_DT', 'CLAUDE');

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

-- A line keeps the reference row it was pulled from (INVI_INVR_SYS_ID; TRG01 never lets it change on a stored line).
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviInvrSysId';
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('inv', 'items', 'inviInvrSysId', 'INVI_INVR_SYS_ID', 'Order Reference', 'number', 905, 'Y', 'CLAUDE');

-- The header saves without lines (Item Pull saves it first).
UPDATE UI_SOURCE SET SRC_MIN_ROWS = NULL, SRC_UPD_UID = 'CLAUDE', SRC_UPD_DT = SYSDATE WHERE SRC_SCR_ID = 'inv' AND SRC_ID = 'items';

-- The pull: save first, and the references.
UPDATE UI_FIELD
   SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL,
         '{"save":true,"refs":{"into":"refs","lookup":"doc_so_for_invoice","params":{"refTxn":"invhRefTxnCode","cust":"invhCustCode","curr":"invhCurrCode","locn":"invhLocnCode","divn":"invhDivnCode"},"map":{"invrRefSysId":"SOH_SYS_ID","invrRefNo":"SOH_NO","invrRefTxnCode":"TXN_CODE"},"key":"invrRefSysId","link":"inviInvrSysId","add":{"en":"Add sales order","ar":"إضافة أمر بيع"},"title":{"en":"Sales orders","ar":"أوامر البيع"}}}'
         RETURNING VARCHAR2(4000)),
       FLD_HELP_EN = 'Sales orders with quantity left to invoice. Picking one fills the header; Item Pull saves the invoice and picks lines from it and from more orders of the same customer.',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhRefSysId' AND FLD_PULL IS NOT NULL;

COMMIT;
