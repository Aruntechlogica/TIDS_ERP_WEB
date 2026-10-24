-- Which screen a menu opens, and with what parameters. One screen serves many menus:
-- the 21 invoice menus all map to 'invoice' with a different {"txnCode":"…"}.
-- Replaces the hard-coded MENU_ROUTES map / name-slug guessing in menuRoutes.ts.
-- MS_ACTIVE = 'N' sends the menu back to its old hand-coded screen (per-screen switch-over).
--
-- No foreign key to ADM_MENU on purpose: one would stop the desktop app's menu
-- maintenance from deleting a mapped menu (ORA-02292). Publish validates MENU_ID instead.

CREATE TABLE UI_MENU_SCREEN
(
  MS_MENU_ID   VARCHAR2(10 BYTE)    NOT NULL,
  MS_SCR_ID    VARCHAR2(40 BYTE)    NOT NULL,
  MS_PARAMS    VARCHAR2(1000 BYTE),
  MS_ACTIVE    CHAR(1 BYTE)         DEFAULT 'Y' NOT NULL,
  MS_CR_UID    VARCHAR2(10 BYTE),
  MS_CR_DT     DATE                 DEFAULT SYSDATE,
  MS_UPD_UID   VARCHAR2(10 BYTE),
  MS_UPD_DT    DATE,
  CONSTRAINT PK_UI_MENU_SCREEN PRIMARY KEY (MS_MENU_ID),
  CONSTRAINT FK_UI_MENU_SCREEN_SCR FOREIGN KEY (MS_SCR_ID) REFERENCES UI_SCREEN (SCR_ID) ON DELETE CASCADE,
  CONSTRAINT CK_UI_MENU_SCREEN_ACT CHECK (MS_ACTIVE IN ('Y', 'N')),
  CONSTRAINT CK_UI_MENU_SCREEN_PRM CHECK (MS_PARAMS IS JSON)
);

CREATE INDEX IX_UI_MENU_SCREEN_SCR ON UI_MENU_SCREEN (MS_SCR_ID);
