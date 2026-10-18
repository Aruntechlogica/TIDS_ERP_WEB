-- Migration (after 13): what document screens (header + lines) need on a source.
--   SRC_LOCK_RULE    JSON-Logic on the STORED row; when true the row can't be changed or
--                    deleted (e.g. {"!!":[{"var":"ghStatus"}]} — confirmed documents).
--   SRC_LOCK_MSG_*   what the user is told when it is locked.
--   SRC_MIN_ROWS     for a LINE source: how many lines a save needs (e.g. 1).

ALTER TABLE UI_SOURCE ADD (
  SRC_LOCK_RULE    VARCHAR2(4000 BYTE),
  SRC_LOCK_MSG_EN  VARCHAR2(250 CHAR),
  SRC_LOCK_MSG_AR  VARCHAR2(250 CHAR),
  SRC_MIN_ROWS     NUMBER(4),
  CONSTRAINT CK_UI_SOURCE_LOCK CHECK (SRC_LOCK_RULE IS JSON)
);
