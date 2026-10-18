-- One row per field of a screen, per source (main form fields, child-grid columns,
-- document-line columns). FLD_ID is the camelCase name the API and browser use;
-- FLD_COLUMN is the real Oracle column and never leaves the server.
--
-- JSON columns:
--   FLD_DEFAULT       {"const":"M"} | {"ctx":"compCode"} | {"field":"custCode"} | {"today":true}
--   FLD_OPTIONS       [{"value":"C","en":"Cash","ar":"نقدي"}, …]          static select options
--   FLD_LOOKUP_DEPS   [{"param":"mainAcnt","field":"custMainAcntCode"}]  feeds UI_LOOKUP params
--   FLD_*_RULE / CALC JSON-Logic, e.g. {"==":[{"var":"custType"},"C"]}
-- A field with no FLD_COLUMN is virtual (display/calculated only) and needs FLD_CALC.

CREATE TABLE UI_FIELD
(
  FLD_SCR_ID          VARCHAR2(40 BYTE)    NOT NULL,
  FLD_SRC             VARCHAR2(30 BYTE)    DEFAULT 'main' NOT NULL,
  FLD_ID              VARCHAR2(40 BYTE)    NOT NULL,
  FLD_COLUMN          VARCHAR2(128 BYTE),
  FLD_LABEL_EN        VARCHAR2(100 CHAR),
  FLD_LABEL_AR        VARCHAR2(100 CHAR),
  FLD_WIDGET          VARCHAR2(20 BYTE)    DEFAULT 'text' NOT NULL,
  FLD_SEC             VARCHAR2(30 BYTE),
  FLD_SEQ             NUMBER(4)            DEFAULT 0 NOT NULL,
  FLD_SPAN            NUMBER(1)            DEFAULT 1 NOT NULL,
  FLD_REQUIRED        CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  FLD_READONLY        VARCHAR2(8 BYTE)     DEFAULT 'N' NOT NULL,   -- Y | N | NEW_ONLY (editable on create only)
  FLD_HIDDEN          CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  FLD_UPPER           CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  FLD_MAX_LEN         NUMBER(5),                                   -- NULL = column length from the dictionary
  FLD_MIN             NUMBER,
  FLD_MAX             NUMBER,
  FLD_PATTERN         VARCHAR2(200 BYTE),
  FLD_FORMAT          VARCHAR2(40 BYTE),
  FLD_PLACEHOLDER_EN  VARCHAR2(100 CHAR),
  FLD_PLACEHOLDER_AR  VARCHAR2(100 CHAR),
  FLD_HELP_EN         VARCHAR2(250 CHAR),
  FLD_HELP_AR         VARCHAR2(250 CHAR),
  FLD_DEFAULT         VARCHAR2(1000 BYTE),
  FLD_MIRROR_FROM     VARCHAR2(40 BYTE),
  FLD_LOOKUP          VARCHAR2(40 BYTE),
  FLD_LOOKUP_DEPS     VARCHAR2(1000 BYTE),
  FLD_OPTIONS         VARCHAR2(4000 CHAR),
  FLD_VISIBLE_RULE    VARCHAR2(4000 BYTE),
  FLD_READONLY_RULE   VARCHAR2(4000 BYTE),
  FLD_REQUIRED_RULE   VARCHAR2(4000 BYTE),
  FLD_CALC            VARCHAR2(4000 BYTE),
  FLD_FLAG_VALUES     VARCHAR2(20 BYTE),                           -- toggle on/off values, default 'Y,N'
  FLD_IN_LIST         CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  FLD_LIST_SEQ        NUMBER(4),
  FLD_LIST_WIDTH      NUMBER(4),
  FLD_LIST_KIND       VARCHAR2(10 BYTE),                           -- text | flag | color | money | date
  FLD_SECONDARY       CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,   -- list column hidden on small screens
  FLD_SEARCHABLE      CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  FLD_TOTAL           VARCHAR2(10 BYTE),                           -- grid footer: SUM
  FLD_FRZ_FLAG        CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,   -- switch a field off without deleting it
  FLD_CR_UID          VARCHAR2(10 BYTE),
  FLD_CR_DT           DATE                 DEFAULT SYSDATE,
  FLD_UPD_UID         VARCHAR2(10 BYTE),
  FLD_UPD_DT          DATE,
  CONSTRAINT PK_UI_FIELD PRIMARY KEY (FLD_SCR_ID, FLD_SRC, FLD_ID),
  CONSTRAINT FK_UI_FIELD_SCREEN  FOREIGN KEY (FLD_SCR_ID) REFERENCES UI_SCREEN (SCR_ID) ON DELETE CASCADE,
  CONSTRAINT FK_UI_FIELD_SRC     FOREIGN KEY (FLD_SCR_ID, FLD_SRC) REFERENCES UI_SOURCE (SRC_SCR_ID, SRC_ID),
  CONSTRAINT FK_UI_FIELD_SEC     FOREIGN KEY (FLD_SCR_ID, FLD_SEC) REFERENCES UI_SECTION (SEC_SCR_ID, SEC_ID),
  CONSTRAINT FK_UI_FIELD_LOOKUP  FOREIGN KEY (FLD_LOOKUP) REFERENCES UI_LOOKUP (LKP_ID),
  CONSTRAINT CK_UI_FIELD_ID      CHECK (REGEXP_LIKE(FLD_ID, '^[a-z][A-Za-z0-9]*$')),
  CONSTRAINT CK_UI_FIELD_WIDGET  CHECK (FLD_WIDGET IN ('text', 'number', 'money', 'qty', 'date', 'datetime', 'toggle',
                                                       'select', 'lookup', 'textarea', 'color', 'item', 'uom', 'display')),
  CONSTRAINT CK_UI_FIELD_RO      CHECK (FLD_READONLY IN ('Y', 'N', 'NEW_ONLY')),
  CONSTRAINT CK_UI_FIELD_FLAGS   CHECK (FLD_REQUIRED IN ('Y', 'N') AND FLD_HIDDEN IN ('Y', 'N') AND FLD_UPPER IN ('Y', 'N')
                                    AND FLD_IN_LIST IN ('Y', 'N') AND FLD_SECONDARY IN ('Y', 'N')
                                    AND FLD_SEARCHABLE IN ('Y', 'N') AND FLD_FRZ_FLAG IN ('Y', 'N')),
  CONSTRAINT CK_UI_FIELD_SPAN    CHECK (FLD_SPAN BETWEEN 1 AND 4),
  CONSTRAINT CK_UI_FIELD_KIND    CHECK (FLD_LIST_KIND IS NULL OR FLD_LIST_KIND IN ('text', 'flag', 'color', 'money', 'date')),
  CONSTRAINT CK_UI_FIELD_TOTAL   CHECK (FLD_TOTAL IS NULL OR FLD_TOTAL IN ('SUM')),
  CONSTRAINT CK_UI_FIELD_JSON    CHECK (FLD_DEFAULT IS JSON AND FLD_OPTIONS IS JSON AND FLD_LOOKUP_DEPS IS JSON
                                    AND FLD_VISIBLE_RULE IS JSON AND FLD_READONLY_RULE IS JSON
                                    AND FLD_REQUIRED_RULE IS JSON AND FLD_CALC IS JSON),
  CONSTRAINT CK_UI_FIELD_BODY    CHECK (FLD_COLUMN IS NOT NULL OR FLD_CALC IS NOT NULL OR FLD_WIDGET = 'display')
);

-- Index the lookup FK so changing UI_LOOKUP never needs a full scan / table lock here.
-- (Per-screen reads use the primary key's leading FLD_SCR_ID.)
CREATE INDEX IX_UI_FIELD_LOOKUP ON UI_FIELD (FLD_LOOKUP);
