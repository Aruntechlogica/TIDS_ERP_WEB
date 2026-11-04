-- Sales documents' totals card and credit limit, as on the old pages (docs/SALES_PARITY.md H11–H13):
--   Gross Amount · Disc. Amount · (Net · Tax) · Total, the same rows in the base currency (AED) when the document's
--   currency is another one (GET_LC_AMT), the customer's Credit Limit (PROC_GLMINUSCUR_VAL, by division when one is
--   picked), and a new invoice dated in the open accounting month (UI_V_OPEN_PERIOD).
-- Needs db/ui/31_UI_FIELD_SERVER.sql and the API with server values. Re-runnable. Then publish inv, so and sr.
SET DEFINE OFF;

-- ── inv ──
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'inv' AND ((FLD_SRC = 'items' AND FLD_ID IN ('inviGross', 'inviDiscAmt')) OR (FLD_SRC = 'main' AND FLD_ID IN ('invhGross', 'invhDisc', 'invhLcFactor', 'invhGrossLc', 'invhDiscLc', 'invhTaxLc', 'invhNetLc', 'invhCreditLimit')));
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'items', 'inviGross', 'Gross', 'money', NULL, 950, 'Y', 'Y', '{"round":[{"*":[{"var":"inviQty"},{"var":"inviRate"}]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'items', 'inviDiscAmt', 'Discount', 'money', NULL, 951, 'Y', 'Y', '{"round":[{"if":[{">":[{"var":"inviFcDiscVal"},0]},{"var":"inviFcDiscVal"},{"/":[{"*":[{"var":"inviQty"},{"var":"inviRate"},{"var":"inviDiscPerc"}]},100]}]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhGross', 'Gross Amount', 'money', 'summary', 12, 'Y', 'N', '{"round":[{"sumOf":["items","inviGross"]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhDisc', 'Disc. Amount', 'money', 'summary', 14, 'Y', 'N', '{"round":[{"sumOf":["items","inviDiscAmt"]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhLcFactor', 'AED rate', 'number', NULL, 990, 'Y', 'Y', NULL, NULL, '{"call":"GET_LC_AMT","args":[{"field":"invhTxnCode"},{"field":"invhCurrCode"},{"const":1}]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhGrossLc', 'Gross Amount (AED)', 'money', 'summary', 910, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","inviGross"]},{"var":"invhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"invhCurrCode"},"AED"]},{"!!":[{"var":"invhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhDiscLc', 'Disc. Amount (AED)', 'money', 'summary', 911, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","inviDiscAmt"]},{"var":"invhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"invhCurrCode"},"AED"]},{"!!":[{"var":"invhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhTaxLc', 'Tax Amount (AED)', 'money', 'summary', 912, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","inviFcTaxVal"]},{"var":"invhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"invhCurrCode"},"AED"]},{"!!":[{"var":"invhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhNetLc', 'Net Amount (AED)', 'money', 'summary', 913, 'Y', 'N', '{"round":[{"*":[{"+":[{"sumOf":["items","inviFcVal"]},{"sumOf":["items","inviFcTaxVal"]}]},{"var":"invhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"invhCurrCode"},"AED"]},{"!!":[{"var":"invhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('inv', 'main', 'invhCreditLimit', 'Credit Limit', 'money', 'summary', 950, 'Y', 'N', NULL, '{"!!":[{"var":"invhCustCode"}]}', '{"call":"PROC_GLMINUSCUR_VAL","args":{"P_COMP_CODE":{"ctx":"compCode"},"P_ASOF_DT":{"today":true},"P_SUB_ACNT_CODE":{"field":"invhCustCode"},"P_TXN_CODE":{"field":"invhTxnCode"},"P_DIV_CODE":{"field":"invhDivnCode"}},"out":"P_CREDIT_LIMIT"}', 'CLAUDE');

-- ── so ──
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'so' AND ((FLD_SRC = 'items' AND FLD_ID IN ('soiGross', 'soiDiscAmt')) OR (FLD_SRC = 'main' AND FLD_ID IN ('sohGross', 'sohDisc', 'sohLcFactor', 'sohGrossLc', 'sohDiscLc', 'sohTaxLc', 'sohNetLc', 'sohCreditLimit')));
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'items', 'soiGross', 'Gross', 'money', NULL, 950, 'Y', 'Y', '{"round":[{"*":[{"var":"soiQty"},{"var":"soiRate"}]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'items', 'soiDiscAmt', 'Discount', 'money', NULL, 951, 'Y', 'Y', '{"round":[{"if":[{">":[{"var":"soiFcDiscVal"},0]},{"var":"soiFcDiscVal"},{"/":[{"*":[{"var":"soiQty"},{"var":"soiRate"},{"var":"soiDiscPerc"}]},100]}]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohGross', 'Gross Amount', 'money', 'summary', 901, 'Y', 'N', '{"round":[{"sumOf":["items","soiGross"]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohDisc', 'Disc. Amount', 'money', 'summary', 902, 'Y', 'N', '{"round":[{"sumOf":["items","soiDiscAmt"]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohLcFactor', 'AED rate', 'number', NULL, 990, 'Y', 'Y', NULL, NULL, '{"call":"GET_LC_AMT","args":[{"field":"sohTxnCode"},{"field":"sohCurrCode"},{"const":1}]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohGrossLc', 'Gross Amount (AED)', 'money', 'summary', 910, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","soiGross"]},{"var":"sohLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"sohCurrCode"},"AED"]},{"!!":[{"var":"sohLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohDiscLc', 'Disc. Amount (AED)', 'money', 'summary', 911, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","soiDiscAmt"]},{"var":"sohLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"sohCurrCode"},"AED"]},{"!!":[{"var":"sohLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohNetLc', 'Net Amount (AED)', 'money', 'summary', 913, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","soiFcVal"]},{"var":"sohLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"sohCurrCode"},"AED"]},{"!!":[{"var":"sohLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('so', 'main', 'sohCreditLimit', 'Credit Limit', 'money', 'summary', 950, 'Y', 'N', NULL, '{"!!":[{"var":"sohCustCode"}]}', '{"call":"PROC_GLMINUSCUR_VAL","args":{"P_COMP_CODE":{"ctx":"compCode"},"P_ASOF_DT":{"today":true},"P_SUB_ACNT_CODE":{"field":"sohCustCode"},"P_TXN_CODE":{"field":"sohTxnCode"},"P_DIV_CODE":{"field":"sohDivnCode"}},"out":"P_CREDIT_LIMIT"}', 'CLAUDE');

-- ── sr ──
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'sr' AND ((FLD_SRC = 'items' AND FLD_ID IN ('csriGross', 'csriDiscAmt')) OR (FLD_SRC = 'main' AND FLD_ID IN ('csrhGross', 'csrhDisc', 'csrhLcFactor', 'csrhGrossLc', 'csrhDiscLc', 'csrhTaxLc', 'csrhNetLc', 'csrhCreditLimit')));
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'items', 'csriGross', 'Gross', 'money', NULL, 950, 'Y', 'Y', '{"round":[{"*":[{"var":"csriQty"},{"var":"csriRate"}]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'items', 'csriDiscAmt', 'Discount', 'money', NULL, 951, 'Y', 'Y', '{"round":[{"if":[{">":[{"var":"csriFcDiscVal"},0]},{"var":"csriFcDiscVal"},{"/":[{"*":[{"var":"csriQty"},{"var":"csriRate"},{"var":"csriDiscPerc"}]},100]}]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhGross', 'Gross Amount', 'money', 'summary', 901, 'Y', 'N', '{"round":[{"sumOf":["items","csriGross"]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhDisc', 'Disc. Amount', 'money', 'summary', 902, 'Y', 'N', '{"round":[{"sumOf":["items","csriDiscAmt"]},3]}', NULL, NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhLcFactor', 'AED rate', 'number', NULL, 990, 'Y', 'Y', NULL, NULL, '{"call":"GET_LC_AMT","args":[{"field":"csrhTxnCode"},{"field":"csrhCurrCode"},{"const":1}]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhGrossLc', 'Gross Amount (AED)', 'money', 'summary', 910, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","csriGross"]},{"var":"csrhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"csrhCurrCode"},"AED"]},{"!!":[{"var":"csrhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhDiscLc', 'Disc. Amount (AED)', 'money', 'summary', 911, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","csriDiscAmt"]},{"var":"csrhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"csrhCurrCode"},"AED"]},{"!!":[{"var":"csrhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhNetLc', 'Net Amount (AED)', 'money', 'summary', 913, 'Y', 'N', '{"round":[{"*":[{"sumOf":["items","csriFcVal"]},{"var":"csrhLcFactor"}]},3]}', '{"and":[{"!=":[{"var":"csrhCurrCode"},"AED"]},{"!!":[{"var":"csrhLcFactor"}]}]}', NULL, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CALC, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'main', 'csrhCreditLimit', 'Credit Limit', 'money', 'summary', 950, 'Y', 'N', NULL, '{"!!":[{"var":"csrhCustCode"}]}', '{"call":"PROC_GLMINUSCUR_VAL","args":{"P_COMP_CODE":{"ctx":"compCode"},"P_ASOF_DT":{"today":true},"P_SUB_ACNT_CODE":{"field":"csrhCustCode"},"P_TXN_CODE":{"field":"csrhTxnCode"},"P_DIV_CODE":{"field":"csrhDivnCode"}},"out":"P_CREDIT_LIMIT"}', 'CLAUDE');

-- ── A new invoice's date: the open accounting month's last day when today is past it (as the old page did). ──
UPDATE UI_FIELD SET FLD_SERVER = '{"from":"UI_V_OPEN_PERIOD","value":"DOC_DT","where":{"COMP_CODE":{"ctx":"compCode"}},"when":"new"}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhDt';

-- ── A return's customer, as its old "Customer Info" tab showed it (H22): name, phone and address from the customer
--    master — the return keeps no copy, so they are server values read whenever the customer changes or the return opens.
CREATE OR REPLACE VIEW UI_V_CUST_INFO AS
SELECT CUST_CODE, CUST_NAME, CUST_PHONE,
       SUBSTR(   CASE WHEN TRIM(CUST_INV_ADD_1) IS NOT NULL THEN ', ' || TRIM(CUST_INV_ADD_1) END
              || CASE WHEN TRIM(CUST_INV_ADD_2) IS NOT NULL THEN ', ' || TRIM(CUST_INV_ADD_2) END
              || CASE WHEN TRIM(CUST_INV_ADD_3) IS NOT NULL THEN ', ' || TRIM(CUST_INV_ADD_3) END, 3) AS ADDRESS
  FROM OM_CUSTOMER;
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID IN ('custInfoName', 'custInfoPhone', 'custInfoAddress');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'custInfoName', 'Customer Name', 'اسم العميل', 'text', 'customer', 70, 'Y', '{"!!":[{"var":"csrhCustCode"}]}',
        '{"from":"UI_V_CUST_INFO","value":"CUST_NAME","where":{"CUST_CODE":{"field":"csrhCustCode"}}}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'custInfoPhone', 'Phone', 'الهاتف', 'text', 'customer', 71, 'Y', '{"!!":[{"var":"csrhCustCode"}]}',
        '{"from":"UI_V_CUST_INFO","value":"CUST_PHONE","where":{"CUST_CODE":{"field":"csrhCustCode"}}}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_VISIBLE_RULE, FLD_SERVER, FLD_CR_UID)
VALUES ('sr', 'custInfoAddress', 'Address', 'العنوان', 'text', 'customer', 72, 'Y', '{"!!":[{"var":"csrhCustCode"}]}',
        '{"from":"UI_V_CUST_INFO","value":"ADDRESS","where":{"CUST_CODE":{"field":"csrhCustCode"}}}', 'CLAUDE');

COMMIT;
