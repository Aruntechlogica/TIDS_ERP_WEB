-- Item → Suppliers on metadata (OM_SUPP_ITEM): the last list of the Item form's hand-written panel.
-- With UOM and Barcodes (master_children.sql) already CHILD lists, the ItemChildren panel is switched off.
--
-- OM_SUPP_ITEM's key is supplier + item + company + UOM + effective-from DATE. A CHILD row's key with a date
-- needs the API that writes and reads row ids with ISO dates (src/ERP.API/Metadata/UiRowKeys.cs): an older
-- API can show these rows but not change or remove one.
--
-- ORDER: that API live → master_children.sql applied → run this → publish 'item'. Re-runnable.
-- To go back: switch the 'panel' section on again and 'suppliersList' off (Layout tab), then publish.
SET DEFINE OFF;

-- Suppliers that are in use (a stored supplier that has been frozen since still shows, marked).
MERGE INTO UI_LOOKUP t USING (SELECT 'mst_supplier' AS LKP_ID, 'OM_SUPPLIER' AS LKP_SOURCE, 'SUPP_CODE' AS LKP_VALUE_COL, 'SUPP_NAME' AS LKP_LABEL_COL,
                                     '[{"col":"SUPP_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'SUPP_NAME' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 2000 AS LKP_MAX_ROWS FROM DUAL) s
ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER,
     t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = 'CLAUDE', t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, 'CLAUDE');

DELETE FROM UI_SECTION WHERE SEC_SCR_ID = 'item' AND SEC_ID = 'suppliersList';
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'item' AND FLD_SRC = 'suppliers';
DELETE FROM UI_SOURCE WHERE SRC_SCR_ID = 'item' AND SRC_ID = 'suppliers';

INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('item', 'suppliers', 'CHILD', 30, 'OM_SUPP_ITEM', 'SI_SUPP_CODE,SI_ITEM_CODE,SI_COMP_CODE,SI_UOM_CODE,SI_EFF_FRM_DT', 'main', 'SI_ITEM_CODE=ITEM_CODE', 'NONE', 'CLAUDE');

INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siItemCode', 'SI_ITEM_CODE', 'Item', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siSuppCode', 'SI_SUPP_CODE', 'Supplier', 'select', 20, 'Y', 'NEW_ONLY', 'mst_supplier', 240, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siCompCode', 'SI_COMP_CODE', 'Company', 'select', 30, 'Y', 'NEW_ONLY', '{"ctx":"compCode"}', 'company_compcode', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siUomCode', 'SI_UOM_CODE', 'UOM', 'select', 40, 'Y', 'NEW_ONLY', 'uom_uomcode', 150, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siEffFrmDt', 'SI_EFF_FRM_DT', 'Effective From', 'date', 50, 'Y', 'NEW_ONLY', '{"today":true}', 150, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siEffToDt', 'SI_EFF_TO_DT', 'Effective To', 'date', 60, 150, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siRate', 'SI_RATE', 'Rate', 'money', 70, '{"const":0}', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siPerc', 'SI_PERC', 'Perc %', 'number', 80, 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siSuppItemCode', 'SI_SUPP_ITEM_CODE', 'Supplier''s Item Code', 'text', 90, 170, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siBarCode', 'SI_BAR_CODE', 'Barcode', 'text', 100, 180, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'suppliers', 'siFrzFlag', 'SI_FRZ_FLAG', 'Freeze?', 'toggle', 110, 90, 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('item', 'suppliersList', 'Suppliers', 930, 1, 'suppliers', 'Truck', 'CLAUDE');

-- All three of ItemChildren's lists are metadata now: switch the panel off (the Layout tab turns it back on).
UPDATE UI_SECTION SET SEC_FRZ_FLAG = 'Y', SEC_UPD_UID = 'CLAUDE', SEC_UPD_DT = SYSDATE WHERE SEC_SCR_ID = 'item' AND SEC_COMPONENT = 'ItemChildren';

COMMIT;
