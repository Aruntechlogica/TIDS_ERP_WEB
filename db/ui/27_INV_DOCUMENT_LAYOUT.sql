-- Sales Invoice: the document layout, so its Items open in the popup (db/ui/26 did the same for
-- Sales Order and Sales Return).
--
-- 'inv' was seeded with plain sections and no TAB, so MasterForm drew it as an ordinary form with
-- the item grid inline down the page. TAB sections are what make it use the document layout: tabs
-- across the top, the totals card pinned top right, and an "Items" button that opens the grid in a
-- popup with its own Done button.
--
-- Nothing about the fields, the grid's columns or the save changes: only where they sit.
-- Safe to re-run.

MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'inv' AND t.SEC_ID = 'tabInfo')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('inv', 'tabInfo', 'TAB', 'Invoice Info', 'معلومات الفاتورة', 10, 3, 'CLAUDE')
/
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'inv' AND t.SEC_ID = 'tabAddress')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('inv', 'tabAddress', 'TAB', 'Customer & Delivery Address', 'عنوان العميل والتسليم', 20, 3, 'CLAUDE')
/
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'inv' AND t.SEC_ID = 'tabMore')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('inv', 'tabMore', 'TAB', 'More Info', 'معلومات إضافية', 30, 3, 'CLAUDE')
/
-- The totals card: a section on no tab, with no grid. Its first field is the headline shown while
-- the card is folded, so the amount the customer pays comes first.
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'inv' AND t.SEC_ID = 'summary')
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_COLLAPSED, SEC_CR_UID)
   VALUES ('inv', 'summary', 'SECTION', 'Total incl. Tax', 'الإجمالي شامل الضريبة', 5, 1, 'N', 'CLAUDE')
/

UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabInfo',    SEC_SEQ = 11 WHERE SEC_SCR_ID = 'inv' AND SEC_ID = 'doc'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabInfo',    SEC_SEQ = 12 WHERE SEC_SCR_ID = 'inv' AND SEC_ID = 'customer'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabAddress', SEC_SEQ = 21 WHERE SEC_SCR_ID = 'inv' AND SEC_ID = 'address'
/
UPDATE UI_SECTION SET SEC_PARENT_ID = 'tabMore',    SEC_SEQ = 31 WHERE SEC_SCR_ID = 'inv' AND SEC_ID = 'ref'
/
UPDATE UI_SECTION SET SEC_SEQ = 40 WHERE SEC_SCR_ID = 'inv' AND SEC_ID = 'lines'
/

-- The three totals move from the Invoice block onto the card, payable amount first.
UPDATE UI_FIELD SET FLD_SEC = 'summary', FLD_SEQ = 10 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhTotIncTax'
/
UPDATE UI_FIELD SET FLD_SEC = 'summary', FLD_SEQ = 20 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhDocTotal'
/
UPDATE UI_FIELD SET FLD_SEC = 'summary', FLD_SEQ = 30 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhTotTax'
/

COMMIT
/
