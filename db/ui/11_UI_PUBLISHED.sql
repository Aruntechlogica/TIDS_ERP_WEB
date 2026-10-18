-- The runtime side: one compiled, validated JSON document per published version of a
-- screen. The API loads the ACTIVE row of every screen into memory at startup and
-- never reads the authoring tables on the hot path.
-- Publish inserts a new version and makes it active; rollback re-activates an older one.
-- PUB_JSON is the full server-side definition (incl. table/column names); the browser
-- only ever receives a projection of it without those.

CREATE TABLE UI_PUBLISHED
(
  PUB_SCR_ID    VARCHAR2(40 BYTE)    NOT NULL,
  PUB_VERSION   NUMBER(6)            NOT NULL,
  PUB_JSON      CLOB                 NOT NULL,
  PUB_HASH      VARCHAR2(64 BYTE)    NOT NULL,          -- SHA-256 of PUB_JSON → ETag
  PUB_ACTIVE    CHAR(1 BYTE)         DEFAULT 'Y' NOT NULL,
  PUB_NOTE      VARCHAR2(250 CHAR),
  PUB_CR_UID    VARCHAR2(10 BYTE),
  PUB_CR_DT     DATE                 DEFAULT SYSDATE,
  PUB_UPD_UID   VARCHAR2(10 BYTE),                      -- who last (de)activated it
  PUB_UPD_DT    DATE,
  CONSTRAINT PK_UI_PUBLISHED PRIMARY KEY (PUB_SCR_ID, PUB_VERSION),
  CONSTRAINT CK_UI_PUBLISHED_JSON   CHECK (PUB_JSON IS JSON),
  CONSTRAINT CK_UI_PUBLISHED_ACTIVE CHECK (PUB_ACTIVE IN ('Y', 'N'))
);

-- At most one active version per screen; also the index the startup load uses.
CREATE UNIQUE INDEX UX_UI_PUBLISHED_ACTIVE
  ON UI_PUBLISHED (CASE WHEN PUB_ACTIVE = 'Y' THEN PUB_SCR_ID END);
