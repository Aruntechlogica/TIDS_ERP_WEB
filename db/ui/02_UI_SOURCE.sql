-- The tables/views a screen reads and writes. Exactly one MAIN source per screen;
-- LINE (document lines) and CHILD (master child grids) hang off a parent source.
--
-- Every column name here is checked against USER_TAB_COLUMNS at Publish, so a typo
-- can never reach the runtime SQL. SRC_FILTER is structured JSON, never free SQL:
--   [{"col":"CUST_FRZ_FLAG","op":"=","value":"N"}, {"col":"CUST_COMP_CODE","op":"=","ctx":"compCode"}]

CREATE TABLE UI_SOURCE
(
  SRC_SCR_ID       VARCHAR2(40 BYTE)    NOT NULL,
  SRC_ID           VARCHAR2(30 BYTE)    NOT NULL,      -- 'main', 'lines', 'uoms', …
  SRC_ROLE         VARCHAR2(5 BYTE)     DEFAULT 'MAIN' NOT NULL,
  SRC_SEQ          NUMBER(3)            DEFAULT 0 NOT NULL,
  SRC_TABLE        VARCHAR2(128 BYTE)   NOT NULL,
  SRC_KEY_COLS     VARCHAR2(400 BYTE)   NOT NULL,      -- comma list, in the PK's order
  SRC_PARENT_SRC   VARCHAR2(30 BYTE),                  -- LINE/CHILD only
  SRC_LINK_COLS    VARCHAR2(400 BYTE),                 -- 'CHILD_COL=PARENT_COL,…'
  SRC_KEY_GEN      VARCHAR2(60 BYTE)    DEFAULT 'NONE' NOT NULL,  -- NONE | MAX+1 | SEQ:<name> | DOCNO
  SRC_COMP_COL     VARCHAR2(128 BYTE),                 -- company scoping, enforced server-side
  SRC_FILTER       VARCHAR2(4000 BYTE),
  SRC_ORDER_BY     VARCHAR2(400 BYTE),                 -- field ids: 'compName' or 'docDate desc,docNo'
  SRC_READONLY     CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  SRC_CR_UID_COL   VARCHAR2(128 BYTE),                 -- audit columns stamped by the engine; NULL = auto-detect
                                                       -- the table's single *_CR_UID / *_CR_DT / *_UPD_UID / *_UPD_DT
  SRC_CR_DT_COL    VARCHAR2(128 BYTE),
  SRC_UPD_UID_COL  VARCHAR2(128 BYTE),
  SRC_UPD_DT_COL   VARCHAR2(128 BYTE),                 -- also the optimistic-concurrency token
  SRC_CR_UID       VARCHAR2(10 BYTE),
  SRC_CR_DT        DATE                 DEFAULT SYSDATE,
  SRC_UPD_UID      VARCHAR2(10 BYTE),
  SRC_UPD_DT       DATE,
  CONSTRAINT PK_UI_SOURCE PRIMARY KEY (SRC_SCR_ID, SRC_ID),
  CONSTRAINT FK_UI_SOURCE_SCREEN FOREIGN KEY (SRC_SCR_ID) REFERENCES UI_SCREEN (SCR_ID) ON DELETE CASCADE,
  CONSTRAINT FK_UI_SOURCE_PARENT FOREIGN KEY (SRC_SCR_ID, SRC_PARENT_SRC) REFERENCES UI_SOURCE (SRC_SCR_ID, SRC_ID),
  CONSTRAINT CK_UI_SOURCE_ID     CHECK (REGEXP_LIKE(SRC_ID, '^[a-z][A-Za-z0-9]*$')),
  CONSTRAINT CK_UI_SOURCE_ROLE   CHECK (SRC_ROLE IN ('MAIN', 'LINE', 'CHILD')),
  CONSTRAINT CK_UI_SOURCE_RO     CHECK (SRC_READONLY IN ('Y', 'N')),
  CONSTRAINT CK_UI_SOURCE_FILTER CHECK (SRC_FILTER IS JSON),
  CONSTRAINT CK_UI_SOURCE_LINK   CHECK ((SRC_ROLE = 'MAIN' AND SRC_PARENT_SRC IS NULL)
                                     OR (SRC_ROLE <> 'MAIN' AND SRC_PARENT_SRC IS NOT NULL AND SRC_LINK_COLS IS NOT NULL))
);
