-- Migration (after 20): a field may be a virtual INPUT — no column, no formula — when its screen has
-- a hook that stores the value elsewhere (it reads it from the save body; e.g. the purchase order's
-- payment and ship terms, kept as OT_PO_TERM rows). Whether the screen has a hook isn't visible to a
-- row constraint, so UiCompiler enforces the rule at publish instead of CK_UI_FIELD_BODY.
ALTER TABLE UI_FIELD DROP CONSTRAINT CK_UI_FIELD_BODY;
