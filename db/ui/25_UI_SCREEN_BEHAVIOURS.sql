-- Screen Builder, Phase 5: behaviours — the logic a transaction screen used to need a C# hook for,
-- switched on and mapped from the Screen Designer instead (UiBehaviours.cs runs them):
--
--   [{"type":"lineValues","source":"items","item":"piItemCode","uom":"piUomCode","qty":"piQty","qtyLs":"piQtyLs",
--     "rate":"piRate","discPerc":"piDiscPerc","discVal":"piFcDiscVal","value":"piFcVal","qtyBu":"piQtyBu"},
--    {"type":"tax","source":"items","value":"poiTaxVal","code":"poiTaxCode",
--     "table":"OT_PO_TAX","headCol":"POX_PH_SYS_ID","lineCol":"POX_PI_SYS_ID","valueCol":"POX_TAX_VAL","codeCol":"POX_TAX_CODE"},
--    {"type":"reference","txn":"srhRefTxnCode","no":"srhRefNo","id":"srhRefSysId","when":{"field":"srhRefFrom","equals":"GRN"},
--     "table":"OT_GR_HEAD","idCol":"GH_SYS_ID","txnCol":"GH_TXN_CODE","noCol":"GH_NO","compCol":"GH_COMP_CODE","show":{"prtRefDt":"GH_DT"},
--     "lines":{"source":"items","item":"sriItemCode","ref":"sriGiSysId","table":"OT_GR_ITEM","headCol":"GI_GH_SYS_ID","idCol":"GI_SYS_ID","itemCol":"GI_ITEM_CODE"}}]
--
-- Values are field ids of this screen and column names of the tables named; Publish checks every one
-- against the screen and USER_TAB_COLUMNS, so a typo never reaches the runtime SQL.
-- (Document numbering needs no entry: it is the {"docNoOrMax": …} starting value of the number field.)
--
-- Statements end with a "/" line so the file runs as-is in SQL*Plus / SQL Developer.
ALTER TABLE UI_SCREEN ADD (
  SCR_BEHAVIOURS  VARCHAR2(4000 BYTE),
  CONSTRAINT CK_UI_SCREEN_BEHAVIOURS CHECK (SCR_BEHAVIOURS IS JSON)
)
/
