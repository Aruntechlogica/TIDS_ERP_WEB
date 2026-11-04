-- Sales documents' line tax, as on the old pages (docs/SALES_PARITY.md I3): every line shows its Tax and its Total
-- (value + tax), worked out by TIDS_TAX_CALCULATE while the user types on a stored document (the screen hook's line
-- preview, POST api/ui/data/{scr}/preview/items), and the totals card adds Tax Amount and Net Amount (with tax).
--   inv — the line keeps its tax (INVI_FC_TAX_VAL); its Total is INVI_FC_VAL_INC_TAX, shown now.
--   so  — an order line keeps no tax (OT_WP_TAX_SO writes OT_SO_TAX on save): "soiTaxVal" is worked out, not stored.
--   sr  — a return keeps its tax in OT_CUST_SALE_RET_TAX: "csriTaxVal" is read from it when the return opens.
-- Column order as on the old grids: … Rate · FOC · Disc % · Disc Val · Value · Tax · Total (a return: … Reason · Value …).
-- Needs the API with line previews (UiHooks: PreviewLinesAsync for inv / so / sr). Re-runnable (run it in SQL*Plus or SQL
-- Developer as a script: it creates a function, ended by "/"). Then publish inv, so, sr.
SET DEFINE OFF;

-- ── inv ──
UPDATE UI_FIELD SET FLD_SEQ = 65, FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviFocFlag';
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Tax Val', FLD_LABEL_AR = 'الضريبة',
       FLD_HELP_EN = 'Worked out by the ERP tax engine as you type, once the invoice is saved; stored with the line.',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviFcTaxVal';
-- The line's Total: value + tax. Shown and totalled; the 'inv' hook stores the same sum on save.
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Total', FLD_LABEL_AR = 'الإجمالي', FLD_WIDGET = 'money', FLD_SEQ = 105, FLD_HIDDEN = 'N',
       FLD_READONLY = 'Y', FLD_TOTAL = 'SUM', FLD_LIST_WIDTH = 100,
       FLD_CALC = '{"round":[{"+":[{"-":[{"*":[{"var":"inviQty"},{"var":"inviRate"}]},{"if":[{">":[{"var":"inviFcDiscVal"},0]},{"var":"inviFcDiscVal"},{"/":[{"*":[{"var":"inviQty"},{"var":"inviRate"},{"var":"inviDiscPerc"}]},100]}]}]},{"var":"inviFcTaxVal"}]},3]}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviFcValIncTax';
-- The totals card's Tax and Total incl. Tax follow the lines while typing, as the old page's did. On save the 'inv'
-- hook writes the tax engine's own sums over these (it updates the header after the lines).
UPDATE UI_FIELD SET FLD_CALC = '{"round":[{"sumOf":["items","inviFcTaxVal"]},3]}', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhTotTax';
UPDATE UI_FIELD SET FLD_CALC = '{"round":[{"+":[{"sumOf":["items","inviFcVal"]},{"sumOf":["items","inviFcTaxVal"]}]},3]}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhTotIncTax';

-- Column headings in the old grids' words.
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Disc Val', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SRC = 'items' AND ((FLD_SCR_ID = 'inv' AND FLD_ID = 'inviFcDiscVal') OR (FLD_SCR_ID = 'so' AND FLD_ID = 'soiFcDiscVal')
                              OR (FLD_SCR_ID = 'sr' AND FLD_ID = 'csriFcDiscVal'));
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Item Name', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'items' AND FLD_ID = 'csriItemDesc1';

-- ── so ──
UPDATE UI_FIELD SET FLD_SEQ = 65, FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'so' AND FLD_SRC = 'items' AND FLD_ID = 'soiFocFlag';
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'so' AND ((FLD_SRC = 'items' AND FLD_ID IN ('soiTaxVal', 'soiValIncTax')) OR (FLD_SRC = 'main' AND FLD_ID IN ('sohTax', 'sohNet', 'sohTaxLc')));
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_TOTAL, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiTaxVal', 'Tax Val', 'الضريبة', 'money', 92, 'Y', 'SUM',
        'Worked out by the ERP tax engine as you type, once the order is saved. The database writes the tax rows when the order is saved.', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('so', 'items', 'soiValIncTax', 'Total', 'الإجمالي', 'money', 94, 'Y',
        '{"round":[{"+":[{"-":[{"*":[{"var":"soiQty"},{"var":"soiRate"}]},{"if":[{">":[{"var":"soiFcDiscVal"},0]},{"var":"soiFcDiscVal"},{"/":[{"*":[{"var":"soiQty"},{"var":"soiRate"},{"var":"soiDiscPerc"}]},100]}]}]},{"var":"soiTaxVal"}]},3]}',
        'SUM', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_CR_UID)
VALUES ('so', 'main', 'sohTax', 'Tax Amount', 'money', 'summary', 903, 'Y', 'N', '{"round":[{"sumOf":["items","soiTaxVal"]},3]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_CR_UID)
VALUES ('so', 'main', 'sohNet', 'Net Amount', 'money', 'summary', 904, 'Y', 'N', '{"round":[{"+":[{"sumOf":["items","soiFcVal"]},{"sumOf":["items","soiTaxVal"]}]},3]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_CR_UID)
VALUES ('so', 'main', 'sohTaxLc', 'Tax Amount (AED)', 'money', 'summary', 912, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","soiTaxVal"]},{"var":"sohLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"sohCurrCode"},"AED"]},{"!!":[{"var":"sohLcFactor"}]}]}', 'CLAUDE');
UPDATE UI_FIELD SET FLD_CALC = '{"round":[{"*":[{"+":[{"sumOf":["items","soiFcVal"]},{"sumOf":["items","soiTaxVal"]}]},{"var":"sohLcFactor"}]},3]}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'so' AND FLD_SRC = 'main' AND FLD_ID = 'sohNetLc';

-- ── sr ──
UPDATE UI_FIELD SET FLD_SEQ = 85, FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'items' AND FLD_ID = 'csriResCode';
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'sr' AND ((FLD_SRC = 'items' AND FLD_ID IN ('csriTaxVal', 'csriValIncTax')) OR (FLD_SRC = 'main' AND FLD_ID IN ('csrhTax', 'csrhNet', 'csrhTaxLc')));
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_TOTAL, FLD_HELP_EN, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriTaxVal', 'Tax', 'الضريبة', 'money', 92, 'Y', 'SUM',
        'Worked out by the ERP tax engine as you type, once the return is saved; the database writes the tax rows on save.', 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_TOTAL, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('sr', 'items', 'csriValIncTax', 'Total', 'الإجمالي', 'money', 94, 'Y',
        '{"round":[{"+":[{"-":[{"*":[{"var":"csriQty"},{"var":"csriRate"}]},{"if":[{">":[{"var":"csriFcDiscVal"},0]},{"var":"csriFcDiscVal"},{"/":[{"*":[{"var":"csriQty"},{"var":"csriRate"},{"var":"csriDiscPerc"}]},100]}]}]},{"var":"csriTaxVal"}]},3]}',
        'SUM', 100, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhTax', 'Tax Amount', 'money', 'summary', 903, 'Y', 'N', '{"round":[{"sumOf":["items","csriTaxVal"]},3]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhNet', 'Net Amount', 'money', 'summary', 904, 'Y', 'N', '{"round":[{"+":[{"sumOf":["items","csriFcVal"]},{"sumOf":["items","csriTaxVal"]}]},3]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhTaxLc', 'Tax Amount (AED)', 'money', 'summary', 912, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","csriTaxVal"]},{"var":"csrhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"csrhCurrCode"},"AED"]},{"!!":[{"var":"csrhLcFactor"}]}]}', 'CLAUDE');
UPDATE UI_FIELD SET FLD_CALC = '{"round":[{"*":[{"+":[{"sumOf":["items","csriFcVal"]},{"sumOf":["items","csriTaxVal"]}]},{"var":"csrhLcFactor"}]},3]}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID = 'csrhNetLc';

-- The return's Item Pull window shows each invoice line's tax, prorated to the quantity picked, with the Tax and
-- Total footer — as the old return window did. The view gains the line's tax for what can still be returned (also in
-- db/ui/19_UI_V_RETURN_LOOKUPS.sql), its lookup offers it, and the pull fills the Tax column with it.
CREATE OR REPLACE VIEW UI_V_INV_RETURN_LINES AS
SELECT i.INVI_INVH_SYS_ID AS INVH_SYS_ID, i.INVI_SYS_ID, NVL(i.INVI_SL_NO, 0) AS SL_NO,
       i.INVI_ITEM_CODE AS ITEM_CODE, i.INVI_UOM_CODE AS UOM_CODE,
       i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0) AS REMAINING_QTY,
       i.INVI_RATE AS RATE, i.INVI_DISC_PERC AS DISC_PERC, i.INVI_FC_DISC_VAL AS DISC_VAL,
       i.INVI_ITEM_DESC_1 AS ITEM_DESC,
       ROUND(NVL(i.INVI_FC_TAX_VAL, 0) * (i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0)) / NULLIF(i.INVI_QTY_BU, 0), 3) AS TAX_VAL
  FROM OT_INVOICE_ITEM i
 WHERE i.INVI_QTY_BU - NVL(i.INVI_CSRI_QTY_BU, 0) > 0;
UPDATE UI_LOOKUP SET LKP_EXTRA_COLS = 'INVI_SYS_ID,ITEM_CODE,UOM_CODE,REMAINING_QTY,RATE,DISC_PERC,DISC_VAL,ITEM_DESC,TAX_VAL',
       LKP_UPD_UID = 'CLAUDE', LKP_UPD_DT = SYSDATE
 WHERE LKP_ID = 'doc_inv_return_lines';
UPDATE UI_FIELD SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL, '{"map":{"csriTaxVal":"TAX_VAL"}}' RETURNING VARCHAR2(4000)),
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID = 'csrhRefSysId' AND FLD_PULL IS NOT NULL;

-- The invoice's Item Pull window shows each order line's tax (prorated to the quantity picked) and the Tax / Total
-- footer, as the old invoice page did (InvoiceController.RefNoDetail). Also in db/ui/20_UI_V_INVOICE_LOOKUPS.sql.
-- An order line's tax for what is still to invoice, worked out as the old invoice page's Item Pull showed it
-- (InvoiceController.RefNoDetail): TIDS_TAX_CALCULATE in the order header's context, invoice type 'INV'; a line the
-- tax engine can't price shows 0, as before. Display only — the invoice's own tax is worked out again on save.
CREATE OR REPLACE FUNCTION UI_FN_SO_LINE_TAX(p_soh_sys_id IN NUMBER, p_item IN VARCHAR2, p_qty_bu IN NUMBER,
                                             p_rate IN NUMBER, p_disc_perc IN NUMBER) RETURN NUMBER IS
  g NUMBER := ROUND(NVL(p_qty_bu, 0) * NVL(p_rate, 0), 3);
  d NUMBER := ROUND(ROUND(NVL(p_qty_bu, 0) * NVL(p_rate, 0), 3) * NVL(p_disc_perc, 0) / 100, 3);
  v NUMBER;
BEGIN
  SELECT NVL(TIDS_TAX_CALCULATE(h.SOH_CUST_CODE, NULL, h.SOH_SYS_ID, 'I', 'INSERT', 'INV', NVL(h.SOH_TXN_CODE, 'SO'), p_item,
                                p_qty_bu, g, d, g - d, 0, 0, 'SYSTEM', NVL(TRIM(h.SOH_REF_FROM), 'D'), 0, 0,
                                h.SOH_COMP_CODE, h.SOH_DT, h.SOH_CURR_CODE, h.SOH_EXGE_RATE), 0)
    INTO v FROM OT_SO_HEAD h WHERE h.SOH_SYS_ID = p_soh_sys_id;
  RETURN ROUND(v, 3);
EXCEPTION WHEN OTHERS THEN RETURN 0;
END;
/
CREATE OR REPLACE VIEW UI_V_SO_INVOICE_LINES AS
SELECT i.SOI_SOH_SYS_ID AS SOH_SYS_ID, i.SOI_SYS_ID, NVL(i.SOI_SL_NO, 0) AS SL_NO,
       i.SOI_ITEM_CODE AS ITEM_CODE, i.SOI_UOM_CODE AS UOM_CODE,
       i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU AS REMAINING_QTY,
       i.SOI_RATE AS RATE, i.SOI_DISC_PERC AS DISC_PERC, i.SOI_FOC_FLAG AS FOC_FLAG, i.SOI_ITEM_DESC_1 AS ITEM_DESC,
       UI_FN_SO_LINE_TAX(i.SOI_SOH_SYS_ID, i.SOI_ITEM_CODE, i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU,
                         i.SOI_RATE, i.SOI_DISC_PERC) AS TAX_VAL
  FROM OT_SO_ITEM i
 WHERE i.SOI_QTY_BU - i.SOI_DNI_QTY_BU - i.SOI_INVI_QTY_BU > 0;
UPDATE UI_LOOKUP SET LKP_EXTRA_COLS = 'SOI_SYS_ID,ITEM_CODE,UOM_CODE,REMAINING_QTY,RATE,DISC_PERC,FOC_FLAG,ITEM_DESC,TAX_VAL',
       LKP_UPD_UID = 'CLAUDE', LKP_UPD_DT = SYSDATE
 WHERE LKP_ID = 'doc_so_invoice_lines';
UPDATE UI_FIELD SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL, '{"map":{"inviFcTaxVal":"TAX_VAL"}}' RETURNING VARCHAR2(4000)),
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_PULL IS NOT NULL AND JSON_VALUE(FLD_PULL, '$.lookup') = 'doc_so_invoice_lines';

COMMIT;
