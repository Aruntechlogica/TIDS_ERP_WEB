-- Screen Builder, Phase 4: template versions (run after 23_UI_TEMPLATE.sql, before seed/templates.sql).
--
-- Every body a template has had is kept here, so a template can be rolled back, and a screen
-- built from version N can be shown exactly what changed between N and the latest version
-- ("review and republish"). UI_TEMPLATE.TPL_BODY stays the current one.
-- TPL_FROM_SCR_ID: the screen a user template was saved from (NULL for the built-in ones).
--
-- Statements end with a "/" line so the file runs as-is in SQL*Plus / SQL Developer.
CREATE TABLE UI_TEMPLATE_VERSION
(
  TV_TPL_ID     VARCHAR2(40 BYTE)    NOT NULL,
  TV_VERSION    NUMBER(6)            NOT NULL,
  TV_BODY       CLOB                 NOT NULL,
  TV_NOTE       VARCHAR2(250 CHAR),
  TV_CR_UID     VARCHAR2(10 BYTE),
  TV_CR_DT      DATE                 DEFAULT SYSDATE,
  CONSTRAINT PK_UI_TEMPLATE_VERSION PRIMARY KEY (TV_TPL_ID, TV_VERSION),
  CONSTRAINT FK_UI_TEMPLATE_VERSION FOREIGN KEY (TV_TPL_ID) REFERENCES UI_TEMPLATE (TPL_ID) ON DELETE CASCADE,
  CONSTRAINT CK_UI_TEMPLATE_VERSION_BODY CHECK (TV_BODY IS JSON)
)
/

ALTER TABLE UI_TEMPLATE ADD (TPL_FROM_SCR_ID VARCHAR2(40 BYTE))
/

-- The templates that already exist: their current body is their first recorded version.
INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID)
SELECT TPL_ID, TPL_VERSION, TPL_BODY, 'Recorded when versions were introduced', 'SYSTEM' FROM UI_TEMPLATE t
 WHERE NOT EXISTS (SELECT 1 FROM UI_TEMPLATE_VERSION v WHERE v.TV_TPL_ID = t.TPL_ID AND v.TV_VERSION = t.TPL_VERSION)
/

COMMIT
/
