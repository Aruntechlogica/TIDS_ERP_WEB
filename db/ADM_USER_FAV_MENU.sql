-- Per-user favourite (pinned) menus for the web ERP.
-- Separate from the legacy ADM_USER_MENU so nothing existing is touched.
-- Un-pinning sets UF_DELETE_YN = 'Y'; rows are never deleted.

CREATE TABLE ERPTIDS.ADM_USER_FAV_MENU
(
  UF_USER_ID    VARCHAR2(10 BYTE)  NOT NULL,
  UF_MENU_ID    VARCHAR2(10 BYTE)  NOT NULL,
  UF_SEQ_NO     NUMBER             DEFAULT 0,
  UF_DELETE_YN  CHAR(1 BYTE)       DEFAULT 'N',
  UF_CR_UID     VARCHAR2(10 BYTE),
  UF_CR_DT      DATE               DEFAULT SYSDATE,
  UF_UPD_UID    VARCHAR2(10 BYTE),
  UF_UPD_DT     DATE,
  CONSTRAINT PK_ADM_USER_FAV_MENU PRIMARY KEY (UF_USER_ID, UF_MENU_ID)
);

-- Fast lookup of one user's active favourites, in pin order.
CREATE INDEX ERPTIDS.IX_USER_FAV_MENU_USER
  ON ERPTIDS.ADM_USER_FAV_MENU (UF_USER_ID, UF_DELETE_YN, UF_SEQ_NO);

COMMIT;
