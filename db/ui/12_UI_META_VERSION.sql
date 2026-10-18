-- Single-row change counter. Publish and rollback bump MV_VERSION in the same
-- transaction as their UI_PUBLISHED change. Every API node polls this one row
-- (Metadata:PollSeconds, default 15) and reloads only the screens whose active
-- version changed. ERPTIDS has no CHANGE NOTIFICATION privilege, so polling a tiny
-- row is the push-free way to keep every node in sync.
-- Publish also locks this row (SELECT … FOR UPDATE) so concurrent publishes serialise.

CREATE TABLE UI_META_VERSION
(
  MV_ID        NUMBER(1)  DEFAULT 1 NOT NULL,
  MV_VERSION   NUMBER     DEFAULT 0 NOT NULL,
  MV_UPD_DT    DATE       DEFAULT SYSDATE,
  CONSTRAINT PK_UI_META_VERSION PRIMARY KEY (MV_ID),
  CONSTRAINT CK_UI_META_VERSION_ONE CHECK (MV_ID = 1)
);

INSERT INTO UI_META_VERSION (MV_ID, MV_VERSION) VALUES (1, 0);

COMMIT;
