-- Sales documents' line tax, as on the old pages (docs/SALES_PARITY.md I3): every line shows its Tax and its Total
-- (value + tax), worked out by TIDS_TAX_CALCULATE while the user types on a stored document (the screen hook's line
-- preview, POST api/ui/data/{scr}/preview/items), and the totals card adds Tax Amount and Net Amount (with tax).
--   inv — the line keeps its tax (INVI_FC_TAX_VAL); its Total is INVI_FC_VAL_INC_TAX, shown now.
--   so  — an order line keeps no tax (OT_WP_TAX_SO writes OT_SO_TAX on save): "soiTaxVal" is worked out, not stored.
--   sr  — a return keeps its tax in OT_CUST_SALE_RET_TAX: "csriTaxVal" is read from it when the return opens.
-- Column order as on the old grids: … Rate · FOC · Disc % · Disc Val · Value · Tax · Total (a return: … Reason · Value …).
-- Needs the API with line previews (UiHooks: PreviewLinesAsync for inv / so / sr). Re-runnable. Then publish inv, so, sr.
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

COMMIT;
