-- Screen Builder, Phase 1: templates a new screen starts from (docs/SCREEN_DESIGNER_GUIDE.md).
--
-- A template is a page skeleton plus the standard fields it expects, each with a ROLE
-- ("docNo", "currency", "qty") and a column-name pattern the builder uses to find that role's
-- column in the table the admin picks. TPL_BODY holds it as JSON (layout in db/ui/seed/templates.sql).
--
--   TPL_LAYOUT  MASTER       list + form (Customer, Bank…)            → SCR_KIND MASTER
--               TRANSACTION  header tabs, totals card, items popup     → SCR_KIND DOCUMENT
--               GRID         an items grid added to an existing screen
--
-- Templates are read only when a screen is created; the runtime never touches them, so they
-- cost nothing at run time. A screen remembers the template (and version) it was built from.
--
-- Statements end with a "/" line so the file runs as-is in SQL*Plus / SQL Developer.
CREATE TABLE UI_TEMPLATE
(
  TPL_ID        VARCHAR2(40 BYTE)    NOT NULL,
  TPL_LAYOUT    VARCHAR2(12 BYTE)    NOT NULL,
  TPL_NAME_EN   VARCHAR2(100 CHAR)   NOT NULL,
  TPL_NAME_AR   VARCHAR2(100 CHAR),
  TPL_DESC_EN   VARCHAR2(400 CHAR),
  TPL_DESC_AR   VARCHAR2(400 CHAR),
  TPL_ICON      VARCHAR2(40 BYTE),
  TPL_SEQ       NUMBER(4)            DEFAULT 0 NOT NULL,
  TPL_VERSION   NUMBER(6)            DEFAULT 1 NOT NULL,
  TPL_SYSTEM    CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,   -- built in: shipped with the app
  TPL_BODY      CLOB                 NOT NULL,
  TPL_FRZ_FLAG  CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  TPL_CR_UID    VARCHAR2(10 BYTE),
  TPL_CR_DT     DATE                 DEFAULT SYSDATE,
  TPL_UPD_UID   VARCHAR2(10 BYTE),
  TPL_UPD_DT    DATE,
  CONSTRAINT PK_UI_TEMPLATE PRIMARY KEY (TPL_ID),
  CONSTRAINT CK_UI_TEMPLATE_ID     CHECK (REGEXP_LIKE(TPL_ID, '^[a-z][a-z0-9_]*$')),
  CONSTRAINT CK_UI_TEMPLATE_LAYOUT CHECK (TPL_LAYOUT IN ('MASTER', 'TRANSACTION', 'GRID')),
  CONSTRAINT CK_UI_TEMPLATE_FLAGS  CHECK (TPL_SYSTEM IN ('Y', 'N') AND TPL_FRZ_FLAG IN ('Y', 'N')),
  CONSTRAINT CK_UI_TEMPLATE_BODY   CHECK (TPL_BODY IS JSON)
)
/

ALTER TABLE UI_SCREEN ADD (
  SCR_TEMPLATE_ID   VARCHAR2(40 BYTE),
  SCR_TEMPLATE_VER  NUMBER(6),
  CONSTRAINT FK_UI_SCREEN_TEMPLATE FOREIGN KEY (SCR_TEMPLATE_ID) REFERENCES UI_TEMPLATE (TPL_ID) ON DELETE SET NULL
)
/
