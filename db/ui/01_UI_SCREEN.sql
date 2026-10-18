-- Metadata-driven UI (docs/METADATA_UI_PLAN.md) — authoring table.
-- One row per screen definition. Draft rows are edited freely (Designer or SQL);
-- users only ever see what has been compiled into UI_PUBLISHED by Publish.
--
-- All UI_* objects are new and additive: no existing table, trigger or ADM_MENU row
-- is touched, so the desktop app sharing this schema is unaffected.
-- Run as the schema owner (ERPTIDS, ERPTRAIN, …) — names are unqualified on purpose.
-- Label columns use CHAR semantics: the database is AL32UTF8 with BYTE length
-- semantics, and Arabic characters take 2 bytes each.

CREATE TABLE UI_SCREEN
(
  SCR_ID           VARCHAR2(40 BYTE)   NOT NULL,
  SCR_KIND         VARCHAR2(10 BYTE)   DEFAULT 'MASTER' NOT NULL,
  SCR_TITLE_EN     VARCHAR2(100 CHAR)  NOT NULL,
  SCR_TITLE_AR     VARCHAR2(100 CHAR),
  SCR_SUBTITLE_EN  VARCHAR2(250 CHAR),
  SCR_SUBTITLE_AR  VARCHAR2(250 CHAR),
  SCR_ICON         VARCHAR2(40 BYTE),            -- lucide icon name, e.g. Building2
  SCR_COMPONENT    VARCHAR2(60 BYTE),            -- registered React screen; NULL = generic renderer
  SCR_HOOK         VARCHAR2(60 BYTE),            -- registered C# IScreenHook; NULL = none
  SCR_DISPLAY_FLD  VARCHAR2(40 BYTE),            -- field id used as the row's headline label
  SCR_PAGE_SIZE    NUMBER(4)           DEFAULT 30 NOT NULL,
  SCR_FRZ_FLAG     CHAR(1 BYTE)        DEFAULT 'N' NOT NULL,
  SCR_REMARKS      VARCHAR2(250 CHAR),
  SCR_CR_UID       VARCHAR2(10 BYTE),
  SCR_CR_DT        DATE                DEFAULT SYSDATE,
  SCR_UPD_UID      VARCHAR2(10 BYTE),
  SCR_UPD_DT       DATE,
  CONSTRAINT PK_UI_SCREEN PRIMARY KEY (SCR_ID),
  CONSTRAINT CK_UI_SCREEN_ID   CHECK (REGEXP_LIKE(SCR_ID, '^[a-z][a-z0-9_]*$')),
  CONSTRAINT CK_UI_SCREEN_KIND CHECK (SCR_KIND IN ('MASTER', 'DOCUMENT', 'VIEW', 'CUSTOM')),
  CONSTRAINT CK_UI_SCREEN_FRZ  CHECK (SCR_FRZ_FLAG IN ('Y', 'N')),
  CONSTRAINT CK_UI_SCREEN_PAGE CHECK (SCR_PAGE_SIZE BETWEEN 1 AND 500)
);
