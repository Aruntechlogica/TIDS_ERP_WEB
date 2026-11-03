-- Reusable lists of values (dropdowns / searchable pickers), shared across screens.
-- LKP_FILTER is structured JSON; a "param" entry is filled from another field on the
-- form (see UI_FIELD.FLD_LOOKUP_DEPS), a "ctx" entry from the signed JWT:
--   [{"col":"MS_MAIN_ACNT_CODE","op":"=","param":"mainAcnt"}, {"col":"MS_FRZ_FLAG","op":"=","value":"N"}]
-- LKP_CACHE: STATIC  = same for everyone (per filter value), cached in memory for 5 minutes or until the next publish
--            COMPANY = cached per company
--            NONE    = always queried (large lists: customers, items) — paged, min chars

CREATE TABLE UI_LOOKUP
(
  LKP_ID          VARCHAR2(40 BYTE)    NOT NULL,
  LKP_SOURCE      VARCHAR2(128 BYTE)   NOT NULL,       -- table or view
  LKP_VALUE_COL   VARCHAR2(128 BYTE)   NOT NULL,
  LKP_LABEL_COL   VARCHAR2(128 BYTE)   NOT NULL,
  LKP_EXTRA_COLS  VARCHAR2(1000 BYTE),                 -- comma list shown as secondary text
  LKP_COMP_COL    VARCHAR2(128 BYTE),
  LKP_FILTER      VARCHAR2(4000 BYTE),
  LKP_ORDER_COL   VARCHAR2(128 BYTE),
  LKP_CACHE       VARCHAR2(10 BYTE)    DEFAULT 'COMPANY' NOT NULL,
  LKP_MIN_CHARS   NUMBER(2)            DEFAULT 0 NOT NULL,
  LKP_MAX_ROWS    NUMBER(4)            DEFAULT 50 NOT NULL,
  LKP_FRZ_FLAG    CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  LKP_CR_UID      VARCHAR2(10 BYTE),
  LKP_CR_DT       DATE                 DEFAULT SYSDATE,
  LKP_UPD_UID     VARCHAR2(10 BYTE),
  LKP_UPD_DT      DATE,
  CONSTRAINT PK_UI_LOOKUP PRIMARY KEY (LKP_ID),
  CONSTRAINT CK_UI_LOOKUP_ID     CHECK (REGEXP_LIKE(LKP_ID, '^[a-z][a-zA-Z0-9_]*$')),
  CONSTRAINT CK_UI_LOOKUP_CACHE  CHECK (LKP_CACHE IN ('STATIC', 'COMPANY', 'NONE')),
  CONSTRAINT CK_UI_LOOKUP_FRZ    CHECK (LKP_FRZ_FLAG IN ('Y', 'N')),
  CONSTRAINT CK_UI_LOOKUP_FILTER CHECK (LKP_FILTER IS JSON),
  CONSTRAINT CK_UI_LOOKUP_ROWS   CHECK (LKP_MAX_ROWS BETWEEN 1 AND 500)
);
