-- Lookup fixes found by the stricter lookup checks (db/ui/29 era). Re-runnable (MERGE / UPDATE).
--
-- The MRV and Purchase Return "Reference Code" lists shared lookup id doc_txn_of_type with the
-- invoice, whose seed (inv.sql) gives it the filter TXN_TYPE = :type. MRV / PRT never feed that
-- param, so their lists were always empty. They now use doc_txn: every active transaction code,
-- as their seeds always meant. Publish mrv and prt afterwards.
SET DEFINE OFF;

MERGE INTO UI_LOOKUP t USING (SELECT 'doc_txn' AS LKP_ID, 'UI_V_TXN_OF_TYPE' AS LKP_SOURCE, 'TXN_CODE' AS LKP_VALUE_COL, 'TXN_NAME' AS LKP_LABEL_COL, 'TXN_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = NULL, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID) VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, s.LKP_CR_UID);

UPDATE UI_FIELD SET FLD_LOOKUP = 'doc_txn', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID IN ('mrv', 'prt') AND FLD_LOOKUP = 'doc_txn_of_type' AND FLD_LOOKUP_DEPS IS NULL;

COMMIT;
