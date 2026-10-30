-- How a lookup's options read, and the column with their Arabic name. Additive: existing
-- lookups keep today's "CODE - NAME" text (CODE_NAME, which shows just the code when the
-- name is blank or equal to it).
--   LKP_DISPLAY       CODE_NAME | NAME | NAME_CODE | CODE
--   LKP_LABEL_AR_COL  optional; options carry it as labelAr, shown when the UI is in Arabic

ALTER TABLE UI_LOOKUP ADD (
  LKP_LABEL_AR_COL  VARCHAR2(128 BYTE),
  LKP_DISPLAY       VARCHAR2(10 BYTE) DEFAULT 'CODE_NAME' NOT NULL
);

ALTER TABLE UI_LOOKUP ADD CONSTRAINT CK_UI_LOOKUP_DISPLAY CHECK (LKP_DISPLAY IN ('CODE_NAME', 'NAME', 'NAME_CODE', 'CODE'));
