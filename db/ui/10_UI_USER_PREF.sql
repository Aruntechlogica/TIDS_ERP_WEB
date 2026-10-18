-- A user's personal view settings per screen (grid column order / widths / hidden
-- columns, saved filters). Kept apart from UI_OVERRIDE on purpose: per-user changes
-- would otherwise fragment the shared resolved-definition cache.
--   UP_KEY 'grid' → {"order":["compCode","compName"],"widths":{"compName":240},"hidden":["compVatNo"]}

CREATE TABLE UI_USER_PREF
(
  UP_USER_ID   VARCHAR2(10 BYTE)    NOT NULL,
  UP_SCR_ID    VARCHAR2(40 BYTE)    NOT NULL,
  UP_KEY       VARCHAR2(30 BYTE)    NOT NULL,
  UP_VALUE     VARCHAR2(4000 BYTE)  NOT NULL,
  UP_CR_DT     DATE                 DEFAULT SYSDATE,
  UP_UPD_DT    DATE,
  CONSTRAINT PK_UI_USER_PREF PRIMARY KEY (UP_USER_ID, UP_SCR_ID, UP_KEY),
  CONSTRAINT FK_UI_USER_PREF_SCR FOREIGN KEY (UP_SCR_ID) REFERENCES UI_SCREEN (SCR_ID) ON DELETE CASCADE,
  CONSTRAINT CK_UI_USER_PREF_JSON CHECK (UP_VALUE IS JSON)
);

CREATE INDEX IX_UI_USER_PREF_SCR ON UI_USER_PREF (UP_SCR_ID);
