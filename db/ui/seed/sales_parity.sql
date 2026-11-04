-- Sales module: the old pages' menus, lists and pull windows on the metadata screens inv / so / sr
-- (docs/SALES_PARITY.md, M2–M5, L5–L6, H9). Needs the API with UiMenuTxn and list formula columns.
-- Re-runnable. Then publish inv, so and sr.
SET DEFINE OFF;

-- ── Menus (M2–M5). Added only when the menu opens nothing yet — a menu already linked is left alone. ──
MERGE INTO UI_MENU_SCREEN t
USING (SELECT 'ERPVSI' AS MENU_ID, 'inv' AS SCR_ID, '{"txnCodes":["VSI","V01","V02","V03"]}' AS PARAMS FROM DUAL UNION ALL   -- Van Sale Invoice: pick one of four
       SELECT 'ERPOPT0114', 'inv', '{"txnType":"INV"}' FROM DUAL UNION ALL                                           -- Sales Invoice [ALL]
       SELECT 'DN',         'inv', '{"txnCode":"DN"}' FROM DUAL UNION ALL                                            -- Delivery Note [DN] (the old web opened the invoice page with DN)
       SELECT 'EDPCND',     'sr',  '{"txnCode":"CND"}' FROM DUAL UNION ALL                                           -- Other Returns
       SELECT 'VSR',        'sr',  '{"txnCode":"VSR"}' FROM DUAL UNION ALL                                           -- Van Sales Returns
       SELECT 'WRT',        'sr',  '{"txnCode":"WRT"}' FROM DUAL UNION ALL                                           -- Whole Sales Returns
       SELECT 'OBRNSLRET',  'sr',  '{"txnCode":"CSV"}' FROM DUAL UNION ALL                                           -- Sales Return [CSV]
       SELECT 'CLS',        'sr',  '{"txnType":"SARTN"}' FROM DUAL) s                                                -- Sales Return All
ON (t.MS_MENU_ID = s.MENU_ID)
WHEN NOT MATCHED THEN INSERT (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_ACTIVE, MS_CR_UID) VALUES (s.MENU_ID, s.SCR_ID, s.PARAMS, 'Y', 'CLAUDE');

-- ── Lists (L5–L6): the old pages' columns, in their order. Other columns leave the list. ──
-- The Status column is worked out per row: Posted (status 2), Confirmed (1), Approved (approval A), else Draft.
DELETE FROM UI_FIELD WHERE FLD_SCR_ID IN ('inv', 'so', 'sr') AND FLD_SRC = 'main' AND FLD_ID = 'listStatus';
UPDATE UI_FIELD SET FLD_IN_LIST = 'N', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID IN ('inv', 'so', 'sr') AND FLD_SRC = 'main' AND FLD_IN_LIST = 'Y';

-- Invoice: Doc No · Date · Customer · Division · Net · Tax · Total · Status
MERGE INTO UI_FIELD t
USING (SELECT 'invhNo' AS FID, 1 AS SEQ, 'Doc No' AS LBL, CAST(NULL AS VARCHAR2(10)) AS KIND, 'N' AS SEC FROM DUAL UNION ALL
       SELECT 'invhDt', 2, 'Date', 'date', 'N' FROM DUAL UNION ALL
       SELECT 'invhCustName', 3, 'Customer', NULL, 'N' FROM DUAL UNION ALL
       SELECT 'invhDivnCode', 4, 'Division', NULL, 'Y' FROM DUAL UNION ALL
       SELECT 'invhDocTotal', 5, 'Net', 'money', 'N' FROM DUAL UNION ALL
       SELECT 'invhTotTax', 6, 'Tax', 'money', 'Y' FROM DUAL UNION ALL
       SELECT 'invhTotIncTax', 7, 'Total', 'money', 'N' FROM DUAL) s
ON (t.FLD_SCR_ID = 'inv' AND t.FLD_SRC = 'main' AND t.FLD_ID = s.FID)
WHEN MATCHED THEN UPDATE SET t.FLD_IN_LIST = 'Y', t.FLD_LIST_SEQ = s.SEQ, t.FLD_LIST_LABEL_EN = s.LBL, t.FLD_LIST_KIND = s.KIND,
     t.FLD_SECONDARY = s.SEC, t.FLD_UPD_UID = 'CLAUDE', t.FLD_UPD_DT = SYSDATE;

-- Sales Order: Doc No · Date · Customer · Division · Total · Status (Approved / Draft)
MERGE INTO UI_FIELD t
USING (SELECT 'sohNo' AS FID, 1 AS SEQ, 'Doc No' AS LBL, CAST(NULL AS VARCHAR2(10)) AS KIND, 'N' AS SEC FROM DUAL UNION ALL
       SELECT 'sohDt', 2, 'Date', 'date', 'N' FROM DUAL UNION ALL
       SELECT 'sohCustCode', 3, 'Customer', NULL, 'N' FROM DUAL UNION ALL
       SELECT 'sohDivnCode', 4, 'Division', NULL, 'Y' FROM DUAL UNION ALL
       SELECT 'sohDocTotal', 5, 'Total', 'money', 'N' FROM DUAL) s
ON (t.FLD_SCR_ID = 'so' AND t.FLD_SRC = 'main' AND t.FLD_ID = s.FID)
WHEN MATCHED THEN UPDATE SET t.FLD_IN_LIST = 'Y', t.FLD_LIST_SEQ = s.SEQ, t.FLD_LIST_LABEL_EN = s.LBL, t.FLD_LIST_KIND = s.KIND,
     t.FLD_SECONDARY = s.SEC, t.FLD_UPD_UID = 'CLAUDE', t.FLD_UPD_DT = SYSDATE;

-- Sales Return: Doc No · Date · Customer · Division · Location · Total · Status
MERGE INTO UI_FIELD t
USING (SELECT 'csrhNo' AS FID, 1 AS SEQ, 'Doc No' AS LBL, CAST(NULL AS VARCHAR2(10)) AS KIND, 'N' AS SEC FROM DUAL UNION ALL
       SELECT 'csrhDt', 2, 'Date', 'date', 'N' FROM DUAL UNION ALL
       SELECT 'csrhCustCode', 3, 'Customer', NULL, 'N' FROM DUAL UNION ALL
       SELECT 'csrhDivnCode', 4, 'Division', NULL, 'Y' FROM DUAL UNION ALL
       SELECT 'csrhLocnCode', 5, 'Location', NULL, 'Y' FROM DUAL UNION ALL
       SELECT 'csrhDocTotal', 6, 'Total', 'money', 'N' FROM DUAL) s
ON (t.FLD_SCR_ID = 'sr' AND t.FLD_SRC = 'main' AND t.FLD_ID = s.FID)
WHEN MATCHED THEN UPDATE SET t.FLD_IN_LIST = 'Y', t.FLD_LIST_SEQ = s.SEQ, t.FLD_LIST_LABEL_EN = s.LBL, t.FLD_LIST_KIND = s.KIND,
     t.FLD_SECONDARY = s.SEC, t.FLD_UPD_UID = 'CLAUDE', t.FLD_UPD_DT = SYSDATE;

-- The Status columns: a formula over the row, hidden on the form, coloured in the list by the option's tone.
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CALC, FLD_OPTIONS, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('inv', 'main', 'listStatus', 'Status', 'text', 999, 'Y',
        '{"if":[{"==":[{"var":"invhStatus"},2]},"Posted",{"==":[{"var":"invhStatus"},1]},"Confirmed",{"==":[{"var":"invhAprStatus"},"A"]},"Approved","Draft"]}',
        '[{"value":"Posted","en":"Posted","tone":"emerald"},{"value":"Confirmed","en":"Confirmed","tone":"sky"},{"value":"Approved","en":"Approved","tone":"violet"},{"value":"Draft","en":"Draft","tone":"amber"}]',
        'Y', 8, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CALC, FLD_OPTIONS, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('so', 'main', 'listStatus', 'Status', 'text', 999, 'Y',
        '{"if":[{"==":[{"var":"sohAprStatus"},"A"]},"Approved","Draft"]}',
        '[{"value":"Approved","en":"Approved","tone":"emerald"},{"value":"Draft","en":"Draft","tone":"amber"}]',
        'Y', 6, 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_HIDDEN, FLD_CALC, FLD_OPTIONS, FLD_IN_LIST, FLD_LIST_SEQ, FLD_CR_UID)
VALUES ('sr', 'main', 'listStatus', 'Status', 'text', 999, 'Y',
        '{"if":[{"==":[{"var":"csrhStatus"},2]},"Posted",{"==":[{"var":"csrhStatus"},1]},"Confirmed",{"==":[{"var":"csrhAprStatus"},"A"]},"Approved","Draft"]}',
        '[{"value":"Posted","en":"Posted","tone":"emerald"},{"value":"Confirmed","en":"Confirmed","tone":"sky"},{"value":"Approved","en":"Approved","tone":"violet"},{"value":"Draft","en":"Draft","tone":"amber"}]',
        'Y', 7, 'CLAUDE');

-- ── Sales Return: invoice lines come over through the Item Pull window, as on the old return page (H9). ──
UPDATE UI_FIELD
   SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL,
         '{"window":true,"qty":"csriQty","match":"csriInviSysId","button":{"en":"Item Pull","ar":"سحب الأصناف"},"title":{"en":"Item Pull — invoice lines","ar":"سحب الأصناف"}}'
         RETURNING VARCHAR2(4000)),
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID = 'csrhRefSysId' AND FLD_PULL IS NOT NULL;

-- ── Print reads "Printed" once a document has been printed (H18), as on the old pages. The print endpoints bump
--    INVH_PRINT_STATUS / CSRH_PRINT_STATUS; a hidden, read-only field carries it to the form, and the button's
--    "$label" rule (ACT_PARAMS) reads it. The form saves unsaved changes before printing and reloads after.
MERGE INTO UI_FIELD t
USING (SELECT 'inv' AS SCR, 'invhPrintStatus' AS FID, 'INVH_PRINT_STATUS' AS COL FROM DUAL UNION ALL
       SELECT 'sr', 'csrhPrintStatus', 'CSRH_PRINT_STATUS' FROM DUAL) s
ON (t.FLD_SCR_ID = s.SCR AND t.FLD_SRC = 'main' AND t.FLD_ID = s.FID)
WHEN NOT MATCHED THEN INSERT (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEQ, FLD_READONLY, FLD_HIDDEN, FLD_CR_UID)
VALUES (s.SCR, 'main', s.FID, s.COL, 'Print Status', 'number', 998, 'Y', 'Y', 'CLAUDE');

UPDATE UI_ACTION SET ACT_PARAMS = '{"$label":{"if":[{">":[{"var":"invhPrintStatus"},0]},"Printed","Print"]}}', ACT_UPD_UID = 'CLAUDE', ACT_UPD_DT = SYSDATE
 WHERE ACT_SCR_ID = 'inv' AND ACT_ID = 'print' AND ACT_TYPE = 'REPORT';
UPDATE UI_ACTION SET ACT_PARAMS = '{"$label":{"if":[{">":[{"var":"csrhPrintStatus"},0]},"Printed","Print"]}}', ACT_UPD_UID = 'CLAUDE', ACT_UPD_DT = SYSDATE
 WHERE ACT_SCR_ID = 'sr' AND ACT_ID = 'print' AND ACT_TYPE = 'REPORT';

-- ── Delete from the list only where the old pages allowed it (L7): returns (unconfirmed — the lock rule refuses the
--    rest), never invoices or orders. A BUILTIN "delete" action's enable rule decides it, the server checks it again.
DELETE FROM UI_ACTION WHERE ACT_SCR_ID IN ('inv', 'so') AND ACT_ID = 'delete';
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('inv', 'delete', 'Delete', 'ROW', 'BUILTIN', 'delete', '{"!!":[0]}', 'DELETE', 990, 'CLAUDE');
INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_PLACE, ACT_TYPE, ACT_TARGET, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
VALUES ('so', 'delete', 'Delete', 'ROW', 'BUILTIN', 'delete', '{"!!":[0]}', 'DELETE', 990, 'CLAUDE');

-- ── Record Info, as on the old pages' "Record Info" tab (H21): approval status (and a return's document status),
--    created / updated by and on — read-only, on the More Info tab. The audit columns are filled by every save. ──
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'inv' AND t.SEC_ID = 'record')
 WHEN MATCHED THEN UPDATE SET t.SEC_PARENT_ID = 'tabMore', t.SEC_TITLE_EN = 'Record Info', t.SEC_TITLE_AR = 'معلومات السجل', t.SEC_SEQ = 32, t.SEC_COLS = 3
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_PARENT_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('inv', 'record', 'tabMore', 'Record Info', 'معلومات السجل', 32, 3, 'CLAUDE');
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID IN ('recApr', 'recDocStatus', 'invhCrUid', 'invhCrDt', 'invhUpdUid', 'invhUpdDt');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('inv', 'recApr', 'Approval Status', 'حالة الاعتماد', 'text', 'record', 5, 'Y', '{"if":[{"==":[{"var":"invhAprStatus"},"A"]},"Approved","Draft"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('inv', 'invhCrUid', 'INVH_CR_UID', 'Created By', 'أنشئ بواسطة', 'text', 'record', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('inv', 'invhCrDt', 'INVH_CR_DT', 'Created On', 'تاريخ الإنشاء', 'datetime', 'record', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('inv', 'invhUpdUid', 'INVH_UPD_UID', 'Updated By', 'عدّل بواسطة', 'text', 'record', 30, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('inv', 'invhUpdDt', 'INVH_UPD_DT', 'Updated On', 'تاريخ التعديل', 'datetime', 'record', 40, 'Y', 'CLAUDE');
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'so' AND t.SEC_ID = 'record')
 WHEN MATCHED THEN UPDATE SET t.SEC_PARENT_ID = 'tabMore', t.SEC_TITLE_EN = 'Record Info', t.SEC_TITLE_AR = 'معلومات السجل', t.SEC_SEQ = 32, t.SEC_COLS = 3
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_PARENT_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('so', 'record', 'tabMore', 'Record Info', 'معلومات السجل', 32, 3, 'CLAUDE');
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'so' AND FLD_SRC = 'main' AND FLD_ID IN ('recApr', 'recDocStatus', 'sohCrUid', 'sohCrDt', 'sohUpdUid', 'sohUpdDt');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('so', 'recApr', 'Approval Status', 'حالة الاعتماد', 'text', 'record', 5, 'Y', '{"if":[{"==":[{"var":"sohAprStatus"},"A"]},"Approved","Draft"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('so', 'sohCrUid', 'SOH_CR_UID', 'Created By', 'أنشئ بواسطة', 'text', 'record', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('so', 'sohCrDt', 'SOH_CR_DT', 'Created On', 'تاريخ الإنشاء', 'datetime', 'record', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('so', 'sohUpdUid', 'SOH_UPD_UID', 'Updated By', 'عدّل بواسطة', 'text', 'record', 30, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('so', 'sohUpdDt', 'SOH_UPD_DT', 'Updated On', 'تاريخ التعديل', 'datetime', 'record', 40, 'Y', 'CLAUDE');
MERGE INTO UI_SECTION t USING DUAL ON (t.SEC_SCR_ID = 'sr' AND t.SEC_ID = 'record')
 WHEN MATCHED THEN UPDATE SET t.SEC_PARENT_ID = 'tabMore', t.SEC_TITLE_EN = 'Record Info', t.SEC_TITLE_AR = 'معلومات السجل', t.SEC_SEQ = 32, t.SEC_COLS = 3
 WHEN NOT MATCHED THEN INSERT (SEC_SCR_ID, SEC_ID, SEC_PARENT_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
   VALUES ('sr', 'record', 'tabMore', 'Record Info', 'معلومات السجل', 32, 3, 'CLAUDE');
DELETE FROM UI_FIELD WHERE FLD_SCR_ID = 'sr' AND FLD_SRC = 'main' AND FLD_ID IN ('recApr', 'recDocStatus', 'csrhCrUid', 'csrhCrDt', 'csrhUpdUid', 'csrhUpdDt');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('sr', 'recApr', 'Approval Status', 'حالة الاعتماد', 'text', 'record', 5, 'Y', '{"if":[{"==":[{"var":"csrhAprStatus"},"A"]},"Approved","Draft"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CALC, FLD_CR_UID)
VALUES ('sr', 'recDocStatus', 'Doc Status', 'حالة المستند', 'text', 'record', 6, 'Y', '{"if":[{"==":[{"var":"csrhStatus"},2]},"Posted",{"==":[{"var":"csrhStatus"},1]},"Confirmed","Draft"]}', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('sr', 'csrhCrUid', 'CSRH_CR_UID', 'Created By', 'أنشئ بواسطة', 'text', 'record', 10, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('sr', 'csrhCrDt', 'CSRH_CR_DT', 'Created On', 'تاريخ الإنشاء', 'datetime', 'record', 20, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('sr', 'csrhUpdUid', 'CSRH_UPD_UID', 'Updated By', 'عدّل بواسطة', 'text', 'record', 30, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_READONLY, FLD_CR_UID)
VALUES ('sr', 'csrhUpdDt', 'CSRH_UPD_DT', 'Updated On', 'تاريخ التعديل', 'datetime', 'record', 40, 'Y', 'CLAUDE');

-- ── The document's transaction code ("Code": ISV, SO …) shown read-only first on the Info tab, as on the old invoice
--    and order pages (H1). ──
UPDATE UI_FIELD SET FLD_HIDDEN = 'N', FLD_READONLY = 'Y', FLD_SEC = 'doc', FLD_SEQ = 5, FLD_LABEL_EN = 'Code', FLD_LABEL_AR = 'الرمز',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SRC = 'main' AND ((FLD_SCR_ID = 'inv' AND FLD_ID = 'invhTxnCode') OR (FLD_SCR_ID = 'so' AND FLD_ID = 'sohTxnCode'));

-- ── The reference fields in the old pages' words (H8): Ref From · Ref Code · Ref No.; the invoice's delivery name. ──
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Ref From', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SRC = 'main' AND ((FLD_SCR_ID = 'inv' AND FLD_ID = 'invhRefFrom') OR (FLD_SCR_ID = 'sr' AND FLD_ID = 'csrhRefFrom'));
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Ref Code', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SRC = 'main' AND ((FLD_SCR_ID = 'inv' AND FLD_ID = 'invhRefTxnCode') OR (FLD_SCR_ID = 'sr' AND FLD_ID = 'csrhRefTxnCode'));
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Ref No.', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SRC = 'main' AND ((FLD_SCR_ID = 'inv' AND FLD_ID = 'invhRefSysId') OR (FLD_SCR_ID = 'sr' AND FLD_ID = 'csrhRefSysId'));
UPDATE UI_FIELD SET FLD_LABEL_EN = 'Delivery Customer Name', FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhDelCustName';

COMMIT;
