-- Buttons on a screen. ACT_TYPE decides what ACT_TARGET means:
--   BUILTIN   new | save | delete | print | export | refresh
--   PROC      an existing PL/SQL procedure (checked against USER_PROCEDURES at Publish);
--             ACT_PARAMS maps field ids / context to its parameters:
--             {"P_COMP_CODE":{"ctx":"compCode"},"P_DOC_NO":{"field":"docNo"}}
--   HOOK      a code-registered C# hook action
--   NAVIGATE  another screen id (ACT_PARAMS carries the filter to pass)
--   REPORT    a report id from the existing FastReport pipeline
-- ACT_PERM ties the button to an ADM_GROUP_MENU permission flag; the server re-checks it.

CREATE TABLE UI_ACTION
(
  ACT_SCR_ID        VARCHAR2(40 BYTE)    NOT NULL,
  ACT_ID            VARCHAR2(30 BYTE)    NOT NULL,
  ACT_LABEL_EN      VARCHAR2(60 CHAR),
  ACT_LABEL_AR      VARCHAR2(60 CHAR),
  ACT_ICON          VARCHAR2(40 BYTE),
  ACT_PLACE         VARCHAR2(10 BYTE)    DEFAULT 'TOOLBAR' NOT NULL,
  ACT_TYPE          VARCHAR2(10 BYTE)    DEFAULT 'BUILTIN' NOT NULL,
  ACT_TARGET        VARCHAR2(128 BYTE)   NOT NULL,
  ACT_PARAMS        VARCHAR2(4000 BYTE),
  ACT_CONFIRM_EN    VARCHAR2(250 CHAR),
  ACT_CONFIRM_AR    VARCHAR2(250 CHAR),
  ACT_ENABLE_RULE   VARCHAR2(4000 BYTE),
  ACT_PERM          VARCHAR2(10 BYTE)    DEFAULT 'VIEW' NOT NULL,
  ACT_SEQ           NUMBER(4)            DEFAULT 0 NOT NULL,
  ACT_FRZ_FLAG      CHAR(1 BYTE)         DEFAULT 'N' NOT NULL,
  ACT_CR_UID        VARCHAR2(10 BYTE),
  ACT_CR_DT         DATE                 DEFAULT SYSDATE,
  ACT_UPD_UID       VARCHAR2(10 BYTE),
  ACT_UPD_DT        DATE,
  CONSTRAINT PK_UI_ACTION PRIMARY KEY (ACT_SCR_ID, ACT_ID),
  CONSTRAINT FK_UI_ACTION_SCREEN FOREIGN KEY (ACT_SCR_ID) REFERENCES UI_SCREEN (SCR_ID) ON DELETE CASCADE,
  CONSTRAINT CK_UI_ACTION_ID     CHECK (REGEXP_LIKE(ACT_ID, '^[a-z][A-Za-z0-9]*$')),
  CONSTRAINT CK_UI_ACTION_PLACE  CHECK (ACT_PLACE IN ('TOOLBAR', 'ROW', 'FORM', 'LINE')),
  CONSTRAINT CK_UI_ACTION_TYPE   CHECK (ACT_TYPE IN ('BUILTIN', 'PROC', 'HOOK', 'NAVIGATE', 'REPORT')),
  CONSTRAINT CK_UI_ACTION_PERM   CHECK (ACT_PERM IN ('VIEW', 'INSERT', 'UPDATE', 'DELETE', 'PRINT', 'MAIL', 'EXPORT')),
  CONSTRAINT CK_UI_ACTION_FRZ    CHECK (ACT_FRZ_FLAG IN ('Y', 'N')),
  CONSTRAINT CK_UI_ACTION_JSON   CHECK (ACT_PARAMS IS JSON AND ACT_ENABLE_RULE IS JSON)
);
