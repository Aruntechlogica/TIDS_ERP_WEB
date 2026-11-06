-- Sales Invoice (screen 'inv'): Item Pull in the order's own units, this company's lines only, and the
-- delivery country / city / area from the order's customer. Needs db/ui/31 and inv_item_pull.sql first.
--
--   inviQty + inviQtyLs come from QTY + QTY_LS instead of REMAINING_QTY, which is in base units.
--   inviQty may be 0, so a line with only loose units left can be pulled.
--
-- ORDER: the API and frontend that know "qtyLs" must be live first. Then run this, and publish 'inv'.
-- It merges into the fields, so changes made in the Screen Designer survive. Re-runnable.
SET DEFINE OFF;

UPDATE UI_LOOKUP
   SET LKP_EXTRA_COLS = 'SOI_SYS_ID,ITEM_CODE,UOM_CODE,REMAINING_QTY,RATE,DISC_PERC,FOC_FLAG,ITEM_DESC,QTY,QTY_LS',
       LKP_COMP_COL = 'COMP_CODE', LKP_UPD_UID = 'CLAUDE', LKP_UPD_DT = SYSDATE
 WHERE LKP_ID = 'doc_so_invoice_lines';

UPDATE UI_LOOKUP
   SET LKP_EXTRA_COLS = 'SOH_NO,CUST_CODE,CUST_NAME,CUST_PHONE,CUST_ADD_1,CUST_ADD_2,CUST_ADD_3,COU_CODE,CIT_CODE,ARE_CODE,DEL_ADD_1,DEL_ADD_2,DEL_ADD_3,LOCN_CODE,CURR_CODE,EXGE_RATE,DIVN_CODE,SM_CODE,TERM_CODE,LPO_NO,LPO_DT,DEL_DT,DEL_COU_CODE,DEL_CIT_CODE,DEL_ARE_CODE',
       LKP_UPD_UID = 'CLAUDE', LKP_UPD_DT = SYSDATE
 WHERE LKP_ID = 'doc_so_invoiceable';

UPDATE UI_FIELD
   SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL, '{"map":{"inviQty":"QTY","inviQtyLs":"QTY_LS"},"qtyLs":"inviQtyLs"}' RETURNING VARCHAR2(4000)),
       FLD_LOOKUP_FILL = JSON_MERGEPATCH(FLD_LOOKUP_FILL, '{"invhDelCustName":"CUST_NAME","invhDelCouCode":"DEL_COU_CODE","invhDelCitCode":"DEL_CIT_CODE","invhDelAreCode":"DEL_ARE_CODE"}' RETURNING VARCHAR2(2000)),
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhRefSysId';

UPDATE UI_FIELD SET FLD_MIN = 0, FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviQty';

COMMIT;
