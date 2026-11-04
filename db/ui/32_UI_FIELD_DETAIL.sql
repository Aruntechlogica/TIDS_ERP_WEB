-- A line cell's breakdown, opened under the line (docs/SALES_PARITY.md I4): an invoice line's tax components, as the
-- old invoice page showed them when its Tax Val was clicked. JSON, checked at Publish (UiCompiler.Detail.cs):
--   {"from":"OT_INVOICE_TAX","where":{"INVX_INVH_SYS_ID":{"parent":"invhSysId"},"INVX_INVI_SYS_ID":{"field":"inviSysId"}},
--    "cols":[{"col":"INVX_TAX_CODE","label":"Tax","kind":"code"},…,{"col":"INVX_TAX_VAL","label":"Value","kind":"money","total":true}],
--    "order":"INVX_SYS_ID","empty":{"en":"…"}}                 rows of a table for the stored line
--   {"derive":{"base":"soiFcVal","part":"soiTaxVal"},"title":{"en":"VAT"}}   worked out from the line (rate = part ÷ base)
-- The conditions are bound from the stored line and document on the server, never from the browser.
-- Additive: until this runs, screens compile and serve exactly as before.
ALTER TABLE UI_FIELD ADD (FLD_DETAIL VARCHAR2(4000 BYTE));
ALTER TABLE UI_FIELD ADD CONSTRAINT CK_UI_FIELD_DETAIL CHECK (FLD_DETAIL IS JSON);
