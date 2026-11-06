-- Everything the 2026-11-04 deploys need in the database, in order, as ONE run.
-- Open this file in SQL Developer (Run Script, F5) or SQL*Plus (@apply_2026_11_04.sql) from this folder:
-- the @@ lines run the other seeds that sit next to it. Safe to run again.
--
--   1. UI_SECTION.SEC_ICON (db/ui/30) — added only if it isn't there yet
--   2. customer_payment_terms.sql — Customer → Payment Details as a side-rail list
--   3. master_menu_links.sql     — PHHT2/3/4/5/7 open the masters they belong to
--   4. master_children.sql       — the masters' own lists (sub types, banks, UOMs, departments …)
--   5. inv_item_pull.sql         — Sales Invoice: the Item Pull window
--
-- The API and frontend of commit 93a43aa must already be live (main deploys them).
-- Nothing reaches users until the screens are published. Afterwards, in the Screen Designer, Validate and
-- Publish: customer, customergroup, itemtype, itemgroup, uom, supplier, division, item, inv.
-- Then Screens → Masters from tables creates the remaining master screens.
SET DEFINE OFF;
SET SERVEROUTPUT ON;

-- 1. The side-rail icon column (db/ui/30_UI_SECTION_ICON.sql), skipped when it already exists.
DECLARE
  n NUMBER;
BEGIN
  SELECT COUNT(*) INTO n FROM USER_TAB_COLUMNS WHERE TABLE_NAME = 'UI_SECTION' AND COLUMN_NAME = 'SEC_ICON';
  IF n = 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE UI_SECTION ADD (SEC_ICON VARCHAR2(40 BYTE))';
    EXECUTE IMMEDIATE q'[ALTER TABLE UI_SECTION ADD CONSTRAINT CK_UI_SECTION_ICON CHECK (SEC_ICON IS NULL OR REGEXP_LIKE(SEC_ICON, '^[A-Z][A-Za-z0-9]*$'))]';
    DBMS_OUTPUT.PUT_LINE('UI_SECTION.SEC_ICON added');
  ELSE
    DBMS_OUTPUT.PUT_LINE('UI_SECTION.SEC_ICON already there');
  END IF;
END;
/

-- 2–5. The seeds (each commits on its own).
@@customer_payment_terms.sql
@@master_menu_links.sql
@@master_children.sql
@@inv_item_pull.sql
@@inv_pull_units.sql

-- What changed, to check before publishing.
SELECT MS_MENU_ID, MS_SCR_ID, MS_ACTIVE FROM UI_MENU_SCREEN WHERE MS_MENU_ID IN ('PHHT2', 'PHHT3', 'PHHT4', 'PHHT5', 'PHHT7') ORDER BY MS_MENU_ID;
SELECT SRC_SCR_ID, SRC_ID, SRC_TABLE FROM UI_SOURCE WHERE SRC_ROLE = 'CHILD' ORDER BY SRC_SCR_ID, SRC_SEQ;
SELECT SEC_SCR_ID, SEC_ID, SEC_COMPONENT, SEC_FRZ_FLAG FROM UI_SECTION WHERE SEC_COMPONENT IS NOT NULL ORDER BY SEC_SCR_ID;
SELECT FLD_PULL FROM UI_FIELD WHERE FLD_SCR_ID = 'inv' AND FLD_ID = 'invhRefSysId';
