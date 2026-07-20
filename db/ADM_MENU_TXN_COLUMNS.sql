-- Transaction linkage for Form (MENU_ACTION_TYPE = 'C') menus.
--
-- A form menu can be tied to a transaction so the screen knows which document
-- it posts. The module decides which legacy pair of tables the values come from:
--   'O' Operation -> OM_TXN_TYPE.TT_CODE   + OM_TXN.TXN_CODE
--   'F' Finance   -> FM_TRANS_TYPE.FTT_CODE + FM_TRANSACTION.TRAN_CODE
--
-- All three are nullable: existing menus, and every non-Form menu, leave them NULL.
-- MENU_TXN_TYPE is 10 to fit the wider Finance FTT_CODE (Operation TT_CODE is 5).

ALTER TABLE ERPTIDS.ADM_MENU ADD (
  MENU_TXN_MODULE  VARCHAR2(1  BYTE),
  MENU_TXN_TYPE    VARCHAR2(10 BYTE),
  MENU_TXN_CODE    VARCHAR2(3  BYTE)
);

ALTER TABLE ERPTIDS.ADM_MENU ADD CONSTRAINT CK_ADM_MENU_TXN_MODULE
  CHECK (MENU_TXN_MODULE IN ('F', 'O'));

COMMENT ON COLUMN ERPTIDS.ADM_MENU.MENU_TXN_MODULE IS 'F = Finance, O = Operation. NULL for non-Form menus.';
COMMENT ON COLUMN ERPTIDS.ADM_MENU.MENU_TXN_TYPE   IS 'OM_TXN_TYPE.TT_CODE (Operation) or FM_TRANS_TYPE.FTT_CODE (Finance).';
COMMENT ON COLUMN ERPTIDS.ADM_MENU.MENU_TXN_CODE   IS 'OM_TXN.TXN_CODE (Operation) or FM_TRANSACTION.TRAN_CODE (Finance).';
