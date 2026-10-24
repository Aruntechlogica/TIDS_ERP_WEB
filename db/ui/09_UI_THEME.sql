-- Per-company theme tokens for the web UI. THM_COMP_CODE '*' is the default for
-- companies with no row of their own. When no accent is set, the UI falls back to
-- FM_COMPANY.COMP_BACKGND_COLOR.
--   {"accent":"#2a54c0","radius":"md","density":"comfortable","font":"Inter","logoUrl":null}

CREATE TABLE UI_THEME
(
  THM_COMP_CODE  VARCHAR2(10 BYTE)    NOT NULL,
  THM_TOKENS     VARCHAR2(4000 BYTE)  NOT NULL,
  THM_CR_UID     VARCHAR2(10 BYTE),
  THM_CR_DT      DATE                 DEFAULT SYSDATE,
  THM_UPD_UID    VARCHAR2(10 BYTE),
  THM_UPD_DT     DATE,
  CONSTRAINT PK_UI_THEME PRIMARY KEY (THM_COMP_CODE),
  CONSTRAINT CK_UI_THEME_JSON CHECK (THM_TOKENS IS JSON)
);
