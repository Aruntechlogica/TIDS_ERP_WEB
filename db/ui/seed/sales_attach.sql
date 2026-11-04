-- "+ Attach …" at the foot of the Sales Invoice's and Sales Order's dropdowns, as on their old pages (docs/SALES_PARITY.md
-- H10): attach a customer to the picked division (with its salesman and credit limit, pay type CR), a payment term or a
-- currency to the picked customer, or the customer's salesman for the division — without leaving the document. Each is a
-- FIELD action (db/ui/33) running a handler in code (UiFieldActions); its small form asks for hidden fields of the screen
-- (attCustCode, attSmCode, attCreditLimit, attTermCode, attCurrCode), whose lists load only while it is open. The old
-- Sales Return page had none of these; the return screen can switch them on with the same rows.
-- Needs db/ui/33_UI_ACTION_FIELD.sql. Re-runnable. Then publish inv and so.
SET DEFINE OFF;

-- The full lists the small forms pick from (shared with other screens; upserted).
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_customer' AS LKP_ID, 'OM_CUSTOMER' AS LKP_SOURCE, 'CUST_CODE' AS LKP_VALUE_COL, 'CUST_NAME' AS LKP_LABEL_COL, '[{"col":"CUST_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'CUST_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'doc_salesman' AS LKP_ID, 'OM_SALESMAN' AS LKP_SOURCE, 'SM_CODE' AS LKP_VALUE_COL, 'SM_NAME' AS LKP_LABEL_COL, '[{"col":"SM_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'SM_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'term_termcode' AS LKP_ID, 'OM_TERM' AS LKP_SOURCE, 'TERM_CODE' AS LKP_VALUE_COL, 'TERM_SHORT_NAME' AS LKP_LABEL_COL, '[{"col":"TERM_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'TERM_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);
MERGE INTO UI_LOOKUP t USING (SELECT 'mst_currency' AS LKP_ID, 'FM_CURRENCY' AS LKP_SOURCE, 'CURR_CODE' AS LKP_VALUE_COL, 'CURR_NAME' AS LKP_LABEL_COL, '[{"col":"CURR_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'CURR_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

-- ── inv ──
DELETE FROM UI_ACTION WHERE ACT_SCR_ID = 'inv' AND ACT_ID IN ('attachCust', 'attachTerm', 'attachCurr', 'attachSm');
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID IN ('attCustCode', 'attSmCode', 'attCreditLimit', 'attTermCode', 'attCurrCode');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'attCustCode', 'Customer', 'العميل', 'select', 980, 'Y', 'Y', 'doc_customer', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'attSmCode', 'Salesman', 'المندوب', 'select', 981, 'Y', 'Y', 'doc_salesman', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_MIN, FLD_HELP_EN, FLD_CR_UID)
VALUES ('inv', 'attCreditLimit', 'Credit Limit', 'حد الائتمان', 'money', 982, 'N', 'Y', 0, 'Leave blank for 0.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'attTermCode', 'Payment Term', 'شروط الدفع', 'select', 983, 'Y', 'Y', 'term_termcode', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('inv', 'attCurrCode', 'Currency', 'العملة', 'select', 984, 'Y', 'Y', 'mst_currency', 'CLAUDE');

INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'attachCust', 'Attach a customer to this division', 'ربط عميل بهذا القسم', 'FIELD', 'HOOK', 'sales.attachCustomer',
        '{"field":"invhCustCode","inputs":["attCustCode","attSmCode","attCreditLimit"],"pick":"attCustCode","args":{"cust":{"field":"attCustCode"},"divn":{"field":"invhDivnCode"},"sm":{"field":"attSmCode"},"credit":{"field":"attCreditLimit"}}}',
        '{"!!":[{"var":"invhDivnCode"}]}', 'INSERT', 910, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'attachTerm', 'Attach a term to this customer', 'ربط شرط دفع بهذا العميل', 'FIELD', 'HOOK', 'sales.attachTerm',
        '{"field":"invhTermCode","inputs":["attTermCode"],"pick":"attTermCode","args":{"cust":{"field":"invhCustCode"},"divn":{"field":"invhDivnCode"},"term":{"field":"attTermCode"}}}',
        '{"!!":[{"var":"invhCustCode"}]}', 'INSERT', 911, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'attachCurr', 'Attach a currency to this customer', 'ربط عملة بهذا العميل', 'FIELD', 'HOOK', 'sales.attachCurrency',
        '{"field":"invhCurrCode","inputs":["attCurrCode"],"pick":"attCurrCode","args":{"cust":{"field":"invhCustCode"},"curr":{"field":"attCurrCode"}}}',
        '{"!!":[{"var":"invhCustCode"}]}', 'INSERT', 912, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'attachSm', 'Attach a salesman to this customer', 'ربط مندوب بهذا العميل', 'FIELD', 'HOOK', 'sales.attachSalesman',
        '{"field":"invhSmCode","inputs":["attSmCode"],"pick":"attSmCode","args":{"cust":{"field":"invhCustCode"},"divn":{"field":"invhDivnCode"},"sm":{"field":"attSmCode"}}}',
        '{"and":[{"!!":[{"var":"invhCustCode"}]},{"!!":[{"var":"invhDivnCode"}]}]}', 'INSERT', 913, 'CLAUDE');

-- ── so ──
DELETE FROM UI_ACTION WHERE ACT_SCR_ID = 'so' AND ACT_ID IN ('attachCust', 'attachTerm', 'attachCurr', 'attachSm');
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'so' AND FLD_SRC = 'main' AND FLD_ID IN ('attCustCode', 'attSmCode', 'attCreditLimit', 'attTermCode', 'attCurrCode');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('so', 'attCustCode', 'Customer', 'العميل', 'select', 980, 'Y', 'Y', 'doc_customer', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('so', 'attSmCode', 'Salesman', 'المندوب', 'select', 981, 'Y', 'Y', 'doc_salesman', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_MIN, FLD_HELP_EN, FLD_CR_UID)
VALUES ('so', 'attCreditLimit', 'Credit Limit', 'حد الائتمان', 'money', 982, 'N', 'Y', 0, 'Leave blank for 0.', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('so', 'attTermCode', 'Payment Term', 'شروط الدفع', 'select', 983, 'Y', 'Y', 'term_termcode', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_HIDDEN, FLD_LOOKUP, FLD_CR_UID)
VALUES ('so', 'attCurrCode', 'Currency', 'العملة', 'select', 984, 'Y', 'Y', 'mst_currency', 'CLAUDE');

INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('so', 'attachCust', 'Attach a customer to this division', 'ربط عميل بهذا القسم', 'FIELD', 'HOOK', 'sales.attachCustomer',
        '{"field":"sohCustCode","inputs":["attCustCode","attSmCode","attCreditLimit"],"pick":"attCustCode","args":{"cust":{"field":"attCustCode"},"divn":{"field":"sohDivnCode"},"sm":{"field":"attSmCode"},"credit":{"field":"attCreditLimit"}}}',
        '{"!!":[{"var":"sohDivnCode"}]}', 'INSERT', 910, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('so', 'attachTerm', 'Attach a term to this customer', 'ربط شرط دفع بهذا العميل', 'FIELD', 'HOOK', 'sales.attachTerm',
        '{"field":"sohTermCode","inputs":["attTermCode"],"pick":"attTermCode","args":{"cust":{"field":"sohCustCode"},"divn":{"field":"sohDivnCode"},"term":{"field":"attTermCode"}}}',
        '{"!!":[{"var":"sohCustCode"}]}', 'INSERT', 911, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('so', 'attachCurr', 'Attach a currency to this customer', 'ربط عملة بهذا العميل', 'FIELD', 'HOOK', 'sales.attachCurrency',
        '{"field":"sohCurrCode","inputs":["attCurrCode"],"pick":"attCurrCode","args":{"cust":{"field":"sohCustCode"},"curr":{"field":"attCurrCode"}}}',
        '{"!!":[{"var":"sohCustCode"}]}', 'INSERT', 912, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_PARAMS, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('so', 'attachSm', 'Attach a salesman to this customer', 'ربط مندوب بهذا العميل', 'FIELD', 'HOOK', 'sales.attachSalesman',
        '{"field":"sohSmCode","inputs":["attSmCode"],"pick":"attSmCode","args":{"cust":{"field":"sohCustCode"},"divn":{"field":"sohDivnCode"},"sm":{"field":"attSmCode"}}}',
        '{"and":[{"!!":[{"var":"sohCustCode"}]},{"!!":[{"var":"sohDivnCode"}]}]}', 'INSERT', 913, 'CLAUDE');

COMMIT;
