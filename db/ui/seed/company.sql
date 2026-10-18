-- Phase 0 seed: the Company master (FM_COMPANY) as metadata — a hand-written mirror of
-- the existing `company` config in frontend/src/lib/masters/registry.ts and MasterRegistry.cs.
-- Re-runnable: deleting the screen cascades to its sources/sections/fields/menu link/overrides;
-- publish history in UI_PUBLISHED is kept. After running, publish it:
--   POST /api/ui/admin/screens/company/publish   {"note":"…"}
-- Phase 1's importer generates rows like these for every master automatically.
-- Arabic labels are a first pass — have a native speaker review them.
-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.
SET DEFINE OFF;

DELETE FROM UI_SCREEN WHERE SCR_ID = 'company';

INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_TITLE_AR, SCR_SUBTITLE_EN, SCR_SUBTITLE_AR, SCR_ICON, SCR_DISPLAY_FLD, SCR_PAGE_SIZE, SCR_CR_UID)
VALUES ('company', 'MASTER', 'Company', 'الشركة',
        'Maintain the companies (FM_COMPANY) available across the ERP.', 'إدارة الشركات المتاحة في النظام.',
        'Building2', 'compName', 30, 'CLAUDE');

-- Audit columns (COMP_CR_UID …) are left NULL: the compiler auto-detects them by suffix.
INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_TABLE, SRC_KEY_COLS, SRC_ORDER_BY, SRC_CR_UID)
VALUES ('company', 'main', 'MAIN', 'FM_COMPANY', 'COMP_CODE', 'compName', 'CLAUDE');

INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
VALUES ('company', 'identity', 'Identity', 'الهوية', 10, 2, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
VALUES ('company', 'contact', 'Contact & Tax', 'الاتصال والضرائب', 20, 2, 'CLAUDE');
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_CR_UID)
VALUES ('company', 'branding', 'Branding', 'العلامة التجارية', 30, 2, 'CLAUDE');
-- The existing revenue panel, only once the company exists (it needs a saved code).
INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_COMPONENT, SEC_ON_CREATE, SEC_CR_UID)
VALUES ('company', 'revenue', 'Revenue', 'الإيرادات', 40, 1, 'CompanyRevenue', 'N', 'CLAUDE');

-- Identity
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_READONLY, FLD_UPPER, FLD_PLACEHOLDER_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('company', 'compCode', 'COMP_CODE', 'Company Code', 'رمز الشركة', 'text', 'identity', 10, 'Y', 'NEW_ONLY', 'Y', 'e.g. 001', 'Y', 1, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_PLACEHOLDER_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('company', 'compName', 'COMP_NAME', 'Company Name', 'اسم الشركة', 'text', 'identity', 20, 'Y', 'Full registered name', 'Y', 2, 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED, FLD_PLACEHOLDER_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SECONDARY, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('company', 'compShortName', 'COMP_SHORT_NAME', 'Short Name', 'الاسم المختصر', 'text', 'identity', 30, 'Y', 'Shown in the company switcher', 'Y', 3, 'Y', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_PLACEHOLDER_EN, FLD_CR_UID)
VALUES ('company', 'compNameInAr', 'COMP_NAME_IN_AR', 'Name (Arabic)', 'الاسم بالعربية', 'text', 'identity', 40, 'اسم الشركة', 'CLAUDE');
-- COMP_HEADER is NOT NULL but not on the form: it mirrors the short name, as MasterRegistry's
-- DefaultFromProp does today. (Note: the column is 10 chars, the short name 15.)
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_HIDDEN, FLD_MIRROR_FROM, FLD_CR_UID)
VALUES ('company', 'compHeader', 'COMP_HEADER', 'Header', 'text', 'identity', 50, 'Y', 'compShortName', 'CLAUDE');

-- Contact & Tax
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_PLACEHOLDER_EN, FLD_CR_UID)
VALUES ('company', 'compAdd1', 'COMP_ADD_1', 'Address', 'العنوان', 'text', 'contact', 10, 'Registered address', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_PLACEHOLDER_EN, FLD_CR_UID)
VALUES ('company', 'compAdd2', 'COMP_ADD_2', 'Address line 2', 'العنوان (2)', 'text', 'contact', 20, 'Address line 2', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_PLACEHOLDER_EN, FLD_CR_UID)
VALUES ('company', 'compAdd3', 'COMP_ADD_3', 'Address line 3', 'العنوان (3)', 'text', 'contact', 30, 'Address line 3', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_PLACEHOLDER_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_SECONDARY, FLD_SEARCHABLE, FLD_CR_UID)
VALUES ('company', 'compVatNo', 'COMP_VAT_NO', 'VAT Number', 'الرقم الضريبي', 'text', 'contact', 40, 'Tax registration no.', 'Y', 4, 'Y', 'Y', 'CLAUDE');

-- Branding
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_PLACEHOLDER_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_KIND, FLD_SECONDARY, FLD_CR_UID)
VALUES ('company', 'compBackgndColor', 'COMP_BACKGND_COLOR', 'Accent Colour', 'لون التمييز', 'color', 'branding', 10, '#2a54c0', 'Y', 5, 'color', 'Y', 'CLAUDE');
INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_LABEL_AR, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_DEFAULT, FLD_FLAG_VALUES, FLD_HELP_EN, FLD_IN_LIST, FLD_LIST_SEQ, FLD_LIST_KIND, FLD_CR_UID)
VALUES ('company', 'compFrzFlag', 'COMP_FRZ_FLAG', 'Freeze company', 'تجميد الشركة', 'toggle', 'branding', 20, '{"const":"N"}', 'Y,N',
        'A frozen company is hidden from the company switcher.', 'Y', 6, 'flag', 'CLAUDE');

-- List-column headers that differ from the form labels (same as registry.ts's columns).
UPDATE UI_FIELD SET FLD_LIST_LABEL_EN = 'Code'    WHERE FLD_SCR_ID = 'company' AND FLD_ID = 'compCode';
UPDATE UI_FIELD SET FLD_LIST_LABEL_EN = 'VAT No.' WHERE FLD_SCR_ID = 'company' AND FLD_ID = 'compVatNo';
UPDATE UI_FIELD SET FLD_LIST_LABEL_EN = 'Accent'  WHERE FLD_SCR_ID = 'company' AND FLD_ID = 'compBackgndColor';
UPDATE UI_FIELD SET FLD_LIST_LABEL_EN = 'Status'  WHERE FLD_SCR_ID = 'company' AND FLD_ID = 'compFrzFlag';

-- The legacy "Company" menu opens this screen. Nothing reads this link until Phase 1's
-- frontend switch-over; set MS_ACTIVE = 'N' to keep the menu on the old screen then.
INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_CR_UID) VALUES ('ERPFNM001', 'company', 'CLAUDE');

COMMIT;
