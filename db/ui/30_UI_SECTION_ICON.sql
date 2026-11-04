-- A section's icon: a lucide-react icon name (e.g. Wallet), shown on the side-rail button a
-- CHILD grid opens from (Customer → Payment Details). Additive and optional: sections without
-- one keep today's look, and a name the browser doesn't know falls back to a default icon.

ALTER TABLE UI_SECTION ADD (SEC_ICON VARCHAR2(40 BYTE));

ALTER TABLE UI_SECTION ADD CONSTRAINT CK_UI_SECTION_ICON CHECK (SEC_ICON IS NULL OR REGEXP_LIKE(SEC_ICON, '^[A-Z][A-Za-z0-9]*$'));
