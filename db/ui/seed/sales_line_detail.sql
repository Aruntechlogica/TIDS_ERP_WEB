-- Clicking a line's tax opens its breakdown under the line, as on the old pages (docs/SALES_PARITY.md I4):
--   inv — the line's OT_INVOICE_TAX components (written by OT_WP_TAX_INV): code, rate, taxable amount, GL account,
--         value in the invoice's currency and in AED, with totals — the old page showed the AED value only.
--   sr  — the same from OT_CUST_SALE_RET_TAX (OT_WP_TAX_SARTN); the old return page had no breakdown.
--   so  — one row worked out from the line (rate = tax ÷ value), as the old order page did: the order's tax rows are
--         the database's (OT_SO_TAX) and its old page didn't read them.
-- Needs db/ui/32_UI_FIELD_DETAIL.sql and sales_line_tax.sql (the order's and return's Tax column). Re-runnable.
-- Then publish inv, so and sr.
SET DEFINE OFF;

UPDATE UI_FIELD SET FLD_DETAIL = '{"from":"OT_INVOICE_TAX","where":{"INVX_INVH_SYS_ID":{"parent":"invhSysId"},"INVX_INVI_SYS_ID":{"field":"inviSysId"}},"cols":[{"col":"INVX_TAX_CODE","label":{"en":"Tax","ar":"الضريبة"},"kind":"code"},{"col":"INVX_TAX_PERC","label":{"en":"Rate","ar":"النسبة"},"kind":"percent"},{"col":"INVX_TAXABLE_AMT","label":{"en":"Taxable","ar":"المبلغ الخاضع"},"kind":"money"},{"col":"INVX_MAIN_ACNT_CODE","label":{"en":"GL Account","ar":"الحساب"},"kind":"code"},{"col":"INVX_SUB_ACNT_CODE","label":{"en":"Sub Account","ar":"الحساب الفرعي"},"kind":"text"},{"col":"INVX_TAX_VAL","label":{"en":"Value","ar":"القيمة"},"kind":"money","total":true},{"col":"INVX_LC_VAL","label":{"en":"Value (AED)","ar":"القيمة (درهم)"},"kind":"money","total":true}],"order":"INVX_SYS_ID","title":{"en":"Tax breakdown","ar":"تفاصيل الضريبة"},"empty":{"en":"No tax components on this line yet — the database writes them when the invoice is saved.","ar":"لا توجد مكونات ضريبية لهذا البند بعد."}}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviFcTaxVal';

UPDATE UI_FIELD SET FLD_DETAIL = '{"from":"OT_CUST_SALE_RET_TAX","where":{"CSRX_CSRH_SYS_ID":{"parent":"csrhSysId"},"CSRX_CSRI_SYS_ID":{"field":"csriSysId"}},"cols":[{"col":"CSRX_TAX_CODE","label":{"en":"Tax","ar":"الضريبة"},"kind":"code"},{"col":"CSRX_TAX_PERC","label":{"en":"Rate","ar":"النسبة"},"kind":"percent"},{"col":"CSRX_TAXABLE_AMT","label":{"en":"Taxable","ar":"المبلغ الخاضع"},"kind":"money"},{"col":"CSRX_MAIN_ACNT_CODE","label":{"en":"GL Account","ar":"الحساب"},"kind":"code"},{"col":"CSRX_SUB_ACNT_CODE","label":{"en":"Sub Account","ar":"الحساب الفرعي"},"kind":"text"},{"col":"CSRX_TAX_VAL","label":{"en":"Value","ar":"القيمة"},"kind":"money","total":true},{"col":"CSRX_LC_VAL","label":{"en":"Value (AED)","ar":"القيمة (درهم)"},"kind":"money","total":true}],"order":"CSRX_SYS_ID","title":{"en":"Tax breakdown","ar":"تفاصيل الضريبة"},"empty":{"en":"No tax components on this line yet — the database writes them when the return is saved.","ar":"لا توجد مكونات ضريبية لهذا البند بعد."}}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'items' AND FLD_ID = 'csriTaxVal';

UPDATE UI_FIELD SET FLD_DETAIL = '{"derive":{"base":"soiFcVal","part":"soiTaxVal"},"title":{"en":"VAT","ar":"ضريبة القيمة المضافة"},"empty":{"en":"Per-component breakdown becomes available after the order is confirmed.","ar":"تتوفر تفاصيل المكونات بعد تأكيد الطلب."}}',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'so' AND FLD_SRC = 'items' AND FLD_ID = 'soiTaxVal';

COMMIT;
