-- The masters' own lists on metadata: CHILD sources (side-rail grids, saved row by row), replacing the
-- hand-written panels under frontend/src/components/masters/. Same pattern as customer_payment_terms.sql.
--
--   Screen     List (source id)                    Table                     Replaces
--   itemtype   Sub Types (subTypes)                OM_ITEM_SUB_TYPE          ItemTypeChildren (panel switched off)
--   supplier   Payment Terms (terms), Banks        OM_SUPP_TERM, OM_SUPP_BANK SupplierChildren (panel switched off)
--   itemgroup  Sub Groups, Divisions               OM_ITEM_SUB_GROUP, OM_ITEM_GROUP_DIVISION
--                                                                            ItemGroupChildren (panel switched off)
--   division   Departments                         FM_DEPARTMENT             DivisionDepartments (panel switched off)
--   item       UOM (uoms), Barcodes                OM_ITEM_UOM, OM_ITEM_UOM_BARCODE
--                                                                            ItemChildren's UOM + Barcode (it keeps Suppliers)
--   customer   Currency (currencies), Price List   FM_SUB_CURR, OM_CUST_COMP_PRICE_LIST
--                                                                            CustomerCompanies' Currency + Pricelist
--
-- Still hand-written, because the engine can't express them yet:
--   • a list under a list (customer → company → divisions, salesman → company → divisions): CustomerCompanies
--     keeps Company + Divisions, SalesmanScope stays as it is;
--   • a key with a date in it (OM_SUPP_ITEM's SI_EFF_FRM_DT): ItemChildren keeps Suppliers.
--
-- ORDER MATTERS on a shared database:
--   1. db/ui/30_UI_SECTION_ICON.sql must be applied (SEC_ICON), and the API that saves CHILD rows one by one
--      (commit c00a15f) must be live.
--   2. Run this file, then Validate and Publish each screen in the Screen Designer: itemtype, supplier,
--      itemgroup, division, item, customer. Nothing changes for users until a screen is published.
--   3. To go back for one screen: switch its panel section on again (Layout tab, "Off" unticked) and switch
--      the new list sections off, then publish.
--
-- Re-runnable: the shared lists are only added when missing, this file's own lists are upserted, and
-- its sources, fields and sections are replaced. Generated keys (MAX+1) match what /api/master did.
SET DEFINE OFF;

-- ── Lists the grids pick from ─────────────────────────────────────────────────────────────────────
-- Shared with other screens: added only when missing, never changed here.
MERGE INTO UI_LOOKUP t USING (SELECT 'company_compcode' AS LKP_ID, 'FM_COMPANY' AS LKP_SOURCE, 'COMP_CODE' AS LKP_VALUE_COL, 'COMP_NAME' AS LKP_LABEL_COL, CAST(NULL AS VARCHAR2(10)) AS LKP_FILTER, 'COMP_NAME' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS FROM DUAL
              UNION ALL SELECT 'uom_uomcode', 'OM_UOM', 'UOM_CODE', 'UOM_NAME', NULL, 'UOM_NAME', 'STATIC', 500 FROM DUAL
              UNION ALL SELECT 'term_termcode', 'OM_TERM', 'TERM_CODE', 'TERM_SHORT_NAME', '[{"col":"TERM_FRZ_FLAG","op":"=","value":"N"}]', 'TERM_CODE', 'STATIC', 500 FROM DUAL
              UNION ALL SELECT 'division_by_company', 'FM_DIVISION', 'DIVN_CODE', 'DIVN_NAME', '[{"col":"DIVN_COMP_CODE","op":"=","param":"divnCompCode"},{"col":"DIVN_FRZ_FLAG","op":"=","value":"N"}]', 'DIVN_CODE', 'STATIC', 500 FROM DUAL) s
ON (t.LKP_ID = s.LKP_ID)
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, 'CLAUDE');

-- This file's own: upserted.
MERGE INTO UI_LOOKUP t USING (SELECT 'mst_currency' AS LKP_ID, 'FM_CURRENCY' AS LKP_SOURCE, 'CURR_CODE' AS LKP_VALUE_COL, 'CURR_NAME' AS LKP_LABEL_COL, '[{"col":"CURR_FRZ_FLAG","op":"=","value":"N"}]' AS LKP_FILTER, 'CURR_CODE' AS LKP_ORDER_COL, 'STATIC' AS LKP_CACHE, 500 AS LKP_MAX_ROWS FROM DUAL
              UNION ALL SELECT 'mst_pricelist_by_company', 'OM_PRICE_LIST', 'PL_CODE', 'PL_NAME', '[{"col":"PL_COMP_CODE","op":"=","param":"plCompCode"},{"col":"PL_FRZ_FLAG","op":"=","value":"N"}]', 'PL_CODE', 'STATIC', 500 FROM DUAL) s
ON (t.LKP_ID = s.LKP_ID)
WHEN MATCHED THEN UPDATE SET t.LKP_SOURCE = s.LKP_SOURCE, t.LKP_VALUE_COL = s.LKP_VALUE_COL, t.LKP_LABEL_COL = s.LKP_LABEL_COL, t.LKP_FILTER = s.LKP_FILTER,
     t.LKP_ORDER_COL = s.LKP_ORDER_COL, t.LKP_CACHE = s.LKP_CACHE, t.LKP_MAX_ROWS = s.LKP_MAX_ROWS, t.LKP_UPD_UID = 'CLAUDE', t.LKP_UPD_DT = SYSDATE
WHEN NOT MATCHED THEN INSERT (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
VALUES (s.LKP_ID, s.LKP_SOURCE, s.LKP_VALUE_COL, s.LKP_LABEL_COL, s.LKP_FILTER, s.LKP_ORDER_COL, s.LKP_CACHE, s.LKP_MAX_ROWS, 'CLAUDE');

-- ── Clear what an earlier run of this file made ───────────────────────────────────────────────────
DELETE FROM UI_SECTION WHERE (SEC_SCR_ID, SEC_ID) IN (
  ('itemtype', 'subTypesList'), ('supplier', 'termsList'), ('supplier', 'banksList'), ('itemgroup', 'subGroupsList'),
  ('itemgroup', 'divisionsList'), ('division', 'departmentsList'), ('item', 'uomsList'), ('item', 'barcodesList'),
  ('customer', 'currenciesList'), ('customer', 'priceListsList'));
DELETE FROM UI_FIELD WHERE (FLD_SCR_ID, FLD_SRC) IN (
  ('itemtype', 'subTypes'), ('supplier', 'terms'), ('supplier', 'banks'), ('itemgroup', 'subGroups'), ('itemgroup', 'divisions'),
  ('division', 'departments'), ('item', 'uoms'), ('item', 'barcodes'), ('customer', 'currencies'), ('customer', 'priceLists'));
DELETE FROM UI_SOURCE WHERE (SRC_SCR_ID, SRC_ID) IN (
  ('itemtype', 'subTypes'), ('supplier', 'terms'), ('supplier', 'banks'), ('itemgroup', 'subGroups'), ('itemgroup', 'divisions'),
  ('division', 'departments'), ('item', 'uoms'), ('item', 'barcodes'), ('customer', 'currencies'), ('customer', 'priceLists'));

-- ── Item Type → Sub Types (OM_ITEM_SUB_TYPE; update audit is IST_MOD_*) ───────────────────────────
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_UPD_UID_COL, SRC_UPD_DT_COL, SRC_CR_UID)
VALUES ('itemtype', 'subTypes', 'CHILD', 10, 'OM_ITEM_SUB_TYPE', 'IST_IT_CODE,IST_CODE', 'main', 'IST_IT_CODE=IT_CODE', 'NONE', 'IST_MOD_UID', 'IST_MOD_DT', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('itemtype', 'subTypes', 'istItCode', 'IST_IT_CODE', 'Item Type', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_UPPER, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemtype', 'subTypes', 'istCode', 'IST_CODE', 'Code', 'text', 20, 'Y', 'NEW_ONLY', 'Y', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemtype', 'subTypes', 'istName', 'IST_NAME', 'Name', 'text', 30, 'Y', 240, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemtype', 'subTypes', 'istShortName', 'IST_SHORT_NAME', 'Short Name', 'text', 40, 'Y', 160, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemtype', 'subTypes', 'istFrzFlag', 'IST_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('itemtype', 'subTypesList', 'Sub Types', 910, 1, 'subTypes', 'Layers', 'CLAUDE');
UPDATE UI_SECTION SET SEC_FRZ_FLAG = 'Y', SEC_UPD_UID = 'CLAUDE', SEC_UPD_DT = SYSDATE WHERE SEC_SCR_ID = 'itemtype' AND SEC_COMPONENT = 'ItemTypeChildren';

-- ── Supplier → Payment Terms (OM_SUPP_TERM) and Banks (OM_SUPP_BANK) ──────────────────────────────
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('supplier', 'terms', 'CHILD', 10, 'OM_SUPP_TERM', 'ST_SUPP_CODE,ST_TERM_CODE', 'main', 'ST_SUPP_CODE=SUPP_CODE', 'NONE', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('supplier', 'terms', 'stSuppCode', 'ST_SUPP_CODE', 'Supplier', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('supplier', 'terms', 'stTermCode', 'ST_TERM_CODE', 'Payment Term', 'select', 20, 'Y', 'NEW_ONLY', 'term_termcode', 260, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('supplier', 'terms', 'stFrzFlag', 'ST_FRZ_FLAG', 'Freeze?', 'toggle', 30, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('supplier', 'termsList', 'Payment Terms', 910, 1, 'terms', 'Wallet', 'CLAUDE');

INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('supplier', 'banks', 'CHILD', 20, 'OM_SUPP_BANK', 'SB_SUPP_CODE,SB_BNK_ID', 'main', 'SB_SUPP_CODE=SUPP_CODE', 'NONE', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('supplier', 'banks', 'sbSuppCode', 'SB_SUPP_CODE', 'Supplier', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('supplier', 'banks', 'sbBnkId', 'SB_BNK_ID', 'Bank ID', 'text', 20, 'Y', 'NEW_ONLY', 150, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('supplier', 'banks', 'sbBranch', 'SB_BRANCH', 'Branch', 'text', 30, 'Y', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('supplier', 'banks', 'sbAcntNo', 'SB_ACNT_NO', 'Account No.', 'text', 40, 160, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('supplier', 'banks', 'sbFrzFlag', 'SB_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('supplier', 'banksList', 'Banks', 920, 1, 'banks', 'Landmark', 'CLAUDE');
UPDATE UI_SECTION SET SEC_FRZ_FLAG = 'Y', SEC_UPD_UID = 'CLAUDE', SEC_UPD_DT = SYSDATE WHERE SEC_SCR_ID = 'supplier' AND SEC_COMPONENT = 'SupplierChildren';

-- ── Item Group → Sub Groups (OM_ITEM_SUB_GROUP) and Divisions (OM_ITEM_GROUP_DIVISION) ────────────
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('itemgroup', 'subGroups', 'CHILD', 10, 'OM_ITEM_SUB_GROUP', 'ISG_IG_CODE,ISG_CODE', 'main', 'ISG_IG_CODE=IG_CODE', 'NONE', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('itemgroup', 'subGroups', 'isgIgCode', 'ISG_IG_CODE', 'Item Group', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_UPPER, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'subGroups', 'isgCode', 'ISG_CODE', 'Code', 'text', 20, 'Y', 'NEW_ONLY', 'Y', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'subGroups', 'isgName', 'ISG_NAME', 'Name', 'text', 30, 'Y', 240, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'subGroups', 'isgShortName', 'ISG_SHORT_NAME', 'Short Name', 'text', 40, 'Y', 160, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'subGroups', 'isgFrzFlag', 'ISG_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('itemgroup', 'subGroupsList', 'Sub Groups', 910, 1, 'subGroups', 'Layers', 'CLAUDE');

-- The division list follows the row's company (the old panel's division dropdown filtered on a field
-- division rows don't have, so it came up empty once a company was picked).
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('itemgroup', 'divisions', 'CHILD', 20, 'OM_ITEM_GROUP_DIVISION', 'IGD_CODE,IGD_COMP_CODE,IGD_DIVN_CODE', 'main', 'IGD_CODE=IG_CODE', 'NONE', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('itemgroup', 'divisions', 'igdCode', 'IGD_CODE', 'Item Group', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_DEFAULT, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'divisions', 'igdCompCode', 'IGD_COMP_CODE', 'Company', 'select', 20, 'Y', 'NEW_ONLY', '{"ctx":"compCode"}', 'company_compcode', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'divisions', 'igdDivnCode', 'IGD_DIVN_CODE', 'Division', 'select', 30, 'Y', 'NEW_ONLY', 'division_by_company', '[{"param":"divnCompCode","field":"igdCompCode"}]', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'divisions', 'igdDftFlag', 'IGD_DFT_FLAG', 'Default?', 'toggle', 40, 90, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('itemgroup', 'divisions', 'igdFrzFlag', 'IGD_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('itemgroup', 'divisionsList', 'Divisions', 920, 1, 'divisions', 'Network', 'CLAUDE');
UPDATE UI_SECTION SET SEC_FRZ_FLAG = 'Y', SEC_UPD_UID = 'CLAUDE', SEC_UPD_DT = SYSDATE WHERE SEC_SCR_ID = 'itemgroup' AND SEC_COMPONENT = 'ItemGroupChildren';

-- ── Division → Departments (FM_DEPARTMENT, linked by company + division) ──────────────────────────
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('division', 'departments', 'CHILD', 10, 'FM_DEPARTMENT', 'DEPT_COMP_CODE,DEPT_DIVN_CODE,DEPT_CODE', 'main', 'DEPT_COMP_CODE=DIVN_COMP_CODE,DEPT_DIVN_CODE=DIVN_CODE', 'NONE', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('division', 'departments', 'deptCompCode', 'DEPT_COMP_CODE', 'Company', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('division', 'departments', 'deptDivnCode', 'DEPT_DIVN_CODE', 'Division', 'text', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_UPPER, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('division', 'departments', 'deptCode', 'DEPT_CODE', 'Code', 'text', 30, 'Y', 'NEW_ONLY', 'Y', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('division', 'departments', 'deptName', 'DEPT_NAME', 'Name', 'text', 40, 'Y', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('division', 'departments', 'deptShortName', 'DEPT_SHORT_NAME', 'Short Name', 'text', 50, 'Y', 150, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('division', 'departments', 'deptHeader', 'DEPT_HEADER', 'Header', 'text', 60, 'Y', 120, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('division', 'departments', 'deptIncharge', 'DEPT_INCHARGE', 'In-charge', 'text', 70, 150, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('division', 'departments', 'deptFrzFlag', 'DEPT_FRZ_FLAG', 'Freeze?', 'toggle', 80, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('division', 'departmentsList', 'Departments', 910, 1, 'departments', 'Building2', 'CLAUDE');
UPDATE UI_SECTION SET SEC_FRZ_FLAG = 'Y', SEC_UPD_UID = 'CLAUDE', SEC_UPD_DT = SYSDATE WHERE SEC_SCR_ID = 'division' AND SEC_COMPONENT = 'DivisionDepartments';

-- ── Item → UOM (OM_ITEM_UOM) and Barcodes (OM_ITEM_UOM_BARCODE, IUB_SYS_ID = MAX+1) ───────────────
-- An item UOM is used by barcodes and documents, so its UOM is locked once stored (delete it instead).
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('item', 'uoms', 'CHILD', 10, 'OM_ITEM_UOM', 'IU_ITEM_CODE,IU_UOM_CODE', 'main', 'IU_ITEM_CODE=ITEM_CODE', 'NONE', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('item', 'uoms', 'iuItemCode', 'IU_ITEM_CODE', 'Item', 'text', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'uoms', 'iuUomCode', 'IU_UOM_CODE', 'UOM', 'select', 20, 'Y', 'NEW_ONLY', 'uom_uomcode', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'uoms', 'iuUnits', 'IU_UNITS', 'Units', 'qty', 30, '{"const":1}', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_DEFAULT, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'uoms', 'iuMaxLoose', 'IU_MAX_LOOSE', 'Max Loose', 'qty', 40, '{"const":0}', 110, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'uoms', 'iuFrzFlag', 'IU_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('item', 'uomsList', 'UOM', 910, 1, 'uoms', 'Ruler', 'CLAUDE');

INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('item', 'barcodes', 'CHILD', 20, 'OM_ITEM_UOM_BARCODE', 'IUB_SYS_ID', 'main', 'IUB_ITEM_CODE=ITEM_CODE', 'MAX+1', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('item', 'barcodes', 'iubSysId', 'IUB_SYS_ID', 'Id', 'number', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('item', 'barcodes', 'iubItemCode', 'IUB_ITEM_CODE', 'Item', 'text', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'barcodes', 'iubUomCode', 'IUB_UOM_CODE', 'UOM', 'select', 30, 'Y', 'uom_uomcode', 200, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('item', 'barcodes', 'iubBarCode', 'IUB_BAR_CODE', 'Barcode', 'text', 40, 'Y', 280, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('item', 'barcodesList', 'Barcodes', 920, 1, 'barcodes', 'Barcode', 'CLAUDE');
-- ItemChildren stays on (it keeps Suppliers) and hides its own UOM and Barcode once these are published.

-- ── Customer → Currency (FM_SUB_CURR, by the customer's sub-account) and Price List ───────────────
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('customer', 'currencies', 'CHILD', 20, 'FM_SUB_CURR', 'SCURR_SYS_ID', 'main', 'SCURR_SUB_ACNT_CODE=CUST_SUB_ACNT_CODE', 'MAX+1', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('customer', 'currencies', 'scurrSysId', 'SCURR_SYS_ID', 'Id', 'number', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('customer', 'currencies', 'scurrSubAcntCode', 'SCURR_SUB_ACNT_CODE', 'Sub Account', 'text', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'currencies', 'scurrCurrCode', 'SCURR_CURR_CODE', 'Currency', 'select', 30, 'Y', 'mst_currency', 260, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'currencies', 'scurrFrzFlag', 'SCURR_FRZ_FLAG', 'Freeze?', 'toggle', 40, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('customer', 'currenciesList', 'Currency', 920, 1, 'currencies', 'Coins', 'CLAUDE');

INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_PARENT_SRC, SRC_LINK_COLS, SRC_KEY_GEN, SRC_CR_UID)
VALUES ('customer', 'priceLists', 'CHILD', 30, 'OM_CUST_COMP_PRICE_LIST', 'CCPR_SYS_ID', 'main', 'CCPR_CUST_CODE=CUST_CODE', 'MAX+1', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('customer', 'priceLists', 'ccprSysId', 'CCPR_SYS_ID', 'Id', 'number', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CR_UID)
VALUES ('customer', 'priceLists', 'ccprCustCode', 'CCPR_CUST_CODE', 'Customer', 'text', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_DEFAULT, FLD_LOOKUP, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'priceLists', 'ccprCompCode', 'CCPR_COMP_CODE', 'Company', 'select', 30, 'Y', '{"ctx":"compCode"}', 'company_compcode', 220, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_REQUIRED, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'priceLists', 'ccprPlCode', 'CCPR_PL_CODE', 'Price List', 'select', 40, 'Y', 'mst_pricelist_by_company', '[{"param":"plCompCode","field":"ccprCompCode"}]', 240, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_LIST_WIDTH, FLD_CR_UID)
VALUES ('customer', 'priceLists', 'ccprFrzFlag', 'CCPR_FRZ_FLAG', 'Freeze?', 'toggle', 50, 90, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_ICON, SEC_CR_UID)
VALUES ('customer', 'priceListsList', 'Price List', 930, 1, 'priceLists', 'Tag', 'CLAUDE');
-- CustomerCompanies stays on (Company + Divisions) and hides its own Currency and Pricelist once these are published.

COMMIT;
