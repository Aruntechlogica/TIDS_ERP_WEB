-- Sales Order and Sales Return: the document layout, so their Items open in the popup.
--
-- Why this is needed: MasterForm draws a screen as a DOCUMENT (tabs across the top, the totals card
-- pinned top right, and an "Items" button that opens the grid in a popup with its own Done button)
-- only when the screen has TAB sections. The 'so' and 'sr' screens were seeded with plain sections
-- only, so their item grid was drawn inline, down the page — unlike 'po', 'mrv' and 'prt', which
-- have tabs and therefore the popup. This gives them the same tabs + popup, matching the
-- hand-built Sales Order screen's separate items window.
--
-- Nothing about the fields, the grid's columns or the save changes: only where they sit.
-- Safe to re-run.

-- ── The tabs each screen's existing sections sit on ──
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'so' AND t.SEC_ID = 'tabInfo')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('so', 'tabInfo', 'TAB', 'Sales Order Info', 'معلومات أمر البيع', 10, 3, 'CLAUDE')
/
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'so' AND t.SEC_ID = 'tabAddress')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('so', 'tabAddress', 'TAB', 'Customer & Delivery Address', 'عنوان العميل والتسليم', 20, 3, 'CLAUDE')
/
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'so' AND t.SEC_ID = 'tabMore')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('so', 'tabMore', 'TAB', 'More Info', 'معلومات إضافية', 30, 3, 'CLAUDE')
/
-- The totals card: a section on no tab, with no grid — MasterForm pins it top right.
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'so' AND t.SEC_ID = 'summary')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_COLLAPSED, SEC_CR_UID)
   VALUES ('so', 'summary', 'SECTION', 'Document Total', 'إجمالي المستند', 5, 1, 'N', 'CLAUDE')
/

UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabInfo',    SEC_SEQ = 11 WHERE SEC_SCR_ID = 'so' AND SEC_ID = 'doc'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabInfo',    SEC_SEQ = 12 WHERE SEC_SCR_ID = 'so' AND SEC_ID = 'customer'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabAddress', SEC_SEQ = 21 WHERE SEC_SCR_ID = 'so' AND SEC_ID = 'address'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabMore',    SEC_SEQ = 31 WHERE SEC_SCR_ID = 'so' AND SEC_ID = 'refs'
/
UPDATE UI_SECTION SET SEC_SEQ = 40 WHERE SEC_SCR_ID = 'so' AND SEC_ID = 'lines'
/
-- The document total belongs on the totals card, not in with the dates.
UPDATE UI_FIELD SET FLD_SEC = 'summary' WHERE FLD_SCR_ID = 'so' AND FLD_SRC = 'main' AND FLD_ID = 'sohDocTotal'
/

-- ── Sales Return: the same treatment ──
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'sr' AND t.SEC_ID = 'tabInfo')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('sr', 'tabInfo', 'TAB', 'Sales Return Info', 'معلومات مرتجع المبيعات', 10, 3, 'CLAUDE')
/
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'sr' AND t.SEC_ID = 'tabMore')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('sr', 'tabMore', 'TAB', 'More Info', 'معلومات إضافية', 30, 3, 'CLAUDE')
/
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'sr' AND t.SEC_ID = 'summary')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_COLLAPSED, SEC_CR_UID)
   VALUES ('sr', 'summary', 'SECTION', 'Document Total', 'إجمالي المستند', 5, 1, 'N', 'CLAUDE')
/

UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabInfo', SEC_SEQ = 11 WHERE SEC_SCR_ID = 'sr' AND SEC_ID = 'doc'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabInfo', SEC_SEQ = 12 WHERE SEC_SCR_ID = 'sr' AND SEC_ID = 'customer'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabMore', SEC_SEQ = 31 WHERE SEC_SCR_ID = 'sr' AND SEC_ID = 'ref'
/
UPDATE UI_SECTION SET SEC_SEQ = 40 WHERE SEC_SCR_ID = 'sr' AND SEC_ID = 'lines'
/
UPDATE UI_FIELD SET FLD_SEC = 'summary' WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID = 'csrhDocTotal'
/

COMMIT
/
