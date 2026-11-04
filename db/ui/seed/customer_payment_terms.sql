-- Customer → Payment Details on metadata (OM_CUST_PAYMENT_TERM: one row per company + division + term).
-- A CHILD source of the Customer screen: it shows on the form's side rail (db/ui/30 gives it its icon)
-- and saves row by row — only rows the user added, edited or removed are written.
--
-- ORDER MATTERS on a shared database: apply this only once the API that saves CHILD rows one by one
-- is deployed, then publish 'customer'. An older API would save these rows as a set (delete + re-insert).
-- When it is live, the hand-written CustomerCompanies panel hides its own Payment Details item.
--
-- Re-runnable: the shared lists are upserted, the screen rows replaced.
SET DEFINE OFF;

-- Payment terms that are in use (frozen ones are not offered; a stored one still saves).
MERGE INTO UI_LOOKUP t USING (SELECT 'term_termcode' AS LKP_ID, 'OM_TERM' AS LKP_SOURCE, 'TERM_CODE' AS LKP_VALUE_COL, 'TERM_SHORT_NAME' AS LKP_LABEL_COL, '[{"col":"TERM_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'TERM_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = 'CLAUDE', t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- The divisions of one company (FM_DIVISION's key is company + division), fed by the row's Company.
MERGE INTO UI_LOOKUP t USING (SELECT 'division_by_company' AS LKP_ID, 'FM_DIVISION' AS LKP_SOURCE, 'DIVN_CODE' AS LKP_VALUE_COL, 'DIVN_NAME' AS LKP_LABEL_COL, '[{"col":"DIVN_COMP_CODE","op":"=","param":"divnCompCode"},{"col":"DIVN_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'DIVN_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = 'CLAUDE', t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

DELETE FROM UI_SECTION WHERE SEC_SCR_ID = 'customer' AND SEC_ID = 'paymentDetails';
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'customer' AND FLD_SRC = 'paymentTerms';
DELETE FROM UI_SOURCE WHERE SRC_SCR_ID = 'customer' AND SRC_ID = 'paymentTerms';

-- The key is the whole row (customer, company, division, term); CPT_SYS_ID comes from the table's trigger.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('customer', 'paymentTerms', 'CHILD', 10, 'OM_CUST_PAYMENT_TERM', 'CPT_CUST_CODE,CPT_COMP_CODE,CPT_DIVN_CODE,CPT_TERM_CODE', 'main', 'CPT_CUST_CODE=CUST_CODE', 'NONE', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('customer', 'paymentTerms', 'cptCustCode', 'CPT_CUST_CODE', 'Customer', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'paymentTerms', 'cptCompCode', 'CPT_COMP_CODE', 'Company', 'select', 20, 'Y', 'company_compcode', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'paymentTerms', 'cptDivnCode', 'CPT_DIVN_CODE', 'Division', 'select', 30, 'Y', 'division_by_company', '[{"param":"divnCompCode","field":"cptCompCode"}]', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'paymentTerms', 'cptTermCode', 'CPT_TERM_CODE', 'Payment Term', 'select', 40, 'Y', 'term_termcode', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'paymentTerms', 'cptFrzFlag', 'CPT_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('customer', 'paymentDetails', 'Payment Details', 910, 1, 'paymentTerms', 'Wallet', 'CLAUDE');

COMMIT;
