-- A field whose value the database works out from the form (docs/SALES_PARITY.md H11–H13): the customer's credit
-- limit (a procedure's OUT), the base-currency factor (a function), a new document's open-period date (a view's
-- first row). JSON, checked at Publish (UiCompiler.Server.cs):
--   {"call":"GET_LC_AMT","args":[{"field":"invhTxnCode"},{"field":"invhCurrCode"},{"const":1}]}
--   {"call":"PROC_GLMINUSCUR_VAL","args":{"P_SUB_ACNT_CODE":{"field":"invhCustCode"},…},"out":"P_CREDIT_LIMIT"}
--   {"from":"UI_V_OPEN_PERIOD","value":"DOC_DT","where":{"COMP_CODE":{"ctx":"compCode"}},"when":"new"}
-- Additive: until this runs, screens compile and serve exactly as before.
ALTER TABLE UI_FIELD ADD (FLD_SERVER VARCHAR2(4000 BYTE));
ALTER TABLE UI_FIELD ADD CONSTRAINT CK_UI_FIELD_SERVER CHECK (FLD_SERVER IS JSON);

-- A new sales document's date: the last day of the company's open accounting month (OM_COMP_PARAMETER CPMTH,
-- 'YYYYMM') when today is already past it, else today — as the old Sales Invoice page set it.
CREATE OR REPLACE VIEW UI_V_OPEN_PERIOD AS
SELECT PARA_COMP_CODE AS COMP_CODE,
       CASE WHEN TRUNC(SYSDATE, 'MM') > TO_DATE(TRIM(PARA_VALUE), 'YYYYMM') THEN LAST_DAY(TO_DATE(TRIM(PARA_VALUE), 'YYYYMM'))
            ELSE TRUNC(SYSDATE) END AS DOC_DT
  FROM OM_COMP_PARAMETER
 WHERE PARA_CODE = 'CPMTH' AND REGEXP_LIKE(TRIM(PARA_VALUE), '^[0-9]{4}(0[1-9]|1[0-2])$');
