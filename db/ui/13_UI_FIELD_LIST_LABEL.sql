-- Migration (after 05): a list-column header that differs from the form label, e.g. the
-- form says "Company Code" / "Freeze currency" while the list column says "Code" / "Status".
-- NULL = use FLD_LABEL_*.

ALTER TABLE UI_FIELD ADD (
  FLD_LIST_LABEL_EN  VARCHAR2(60 CHAR),
  FLD_LIST_LABEL_AR  VARCHAR2(60 CHAR)
);
