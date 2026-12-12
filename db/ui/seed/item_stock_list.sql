-- The "Items list" a document grid's item picker can use instead of the fixed GET /api/invoices/items query
-- (UiItemList). Over UI_V_ITEM_STOCK (db/ui/32), with today's rules as its conditions — so choosing it
-- changes nothing until someone edits them in the Screen Designer:
--   this company (LKP_COMP_COL), the row's location (param "locn"), not frozen, not category 1, stock > 0
--   (service items carry STOCK 100). Searched as you type (cache NONE), by code, 50 at a time.
--
-- Additive and re-runnable: one UI_LOOKUP row, upserted. No screen uses it until a designer picks it for an
-- item column (Builder → the grid's Item column → "Items offered by the picker" → Items list → item_stock),
-- or the optional statement at the end is run; the screen then needs publishing. Needs db/ui/32 first.
SET DEFINE OFF;

MERGE INTO UI_LOOKUP t USING (SELECT 'item_stock' AS LKP_ID, 'UI_V_ITEM_STOCK' AS LKP_SOURCE, 'ITEM_CODE' AS LKP_VALUE_COL, 'ITEM_NAME' AS LKP_LABEL_COL,
                                     'UOM_CODE,BAR_CODE,STOCK' AS LKP_EXTRA_COLS, 'COMP_CODE' AS LKP_COMP_COL,
                                     '[{"col":"ITEM_FRZ_FLAG","op":"=","value":"N"},{"col":"LOCN_CODE","op":"=","param":"locn"},{"col":"ITEM_CATEGORY","op":"<>","value":"1"},{"col":"STOCK","op":">","value":"0"}]' AS LKP_FILTER,
                                     'ITEM_CODE' AS LKP_ORDER_COL, 'NONE' AS LKP_CACHE, 0 AS LKP_MIN_CHARS, 50 AS LKP_MAX_ROWS,
                                     'ITEM_ARABIC' AS LKP_LABEL_AR_COL, 'CLAUDE' AS LKP_CR_UID FROM DUAL) s ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_EXTRA_COLS = s.LKP_EXTRA_COLS,
     t.LKP_COMP_COL = s.LKP_COMP_COL, t.LKP_FILTER = s.LKP_FILTER, t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MIN_CHARS = s.LKP_MIN_CHARS,
     t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_LABEL_AR_COL = s.LKP_LABEL_AR_COL, t.LKP_UPD_UID = s.LKP_CR_UID, t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_EXTRA_COLS, LKP_COMP_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MIN_CHARS,
     LKP_MAX_ROWS, LKP_LABEL_AR_COL, LKP_CR_UID)
  VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_EXTRA_COLS, s.LKP_COMP_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MIN_CHARS,
     s.LKP_MAX_ROWS, s.LKP_LABEL_AR_COL, s.LKP_CR_UID);

COMMIT;

-- Optional, per screen (a draft change — publish the screen afterwards). The Sales Invoice's item column already
-- feeds "locn" from the header's location, so only FLD_LOOKUP changes:
--   UPDATE UI_FIELD SET FLD_LOOKUP = 'item_stock', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
--    WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'items' AND FLD_ID = 'inviItemCode';
--   COMMIT;
