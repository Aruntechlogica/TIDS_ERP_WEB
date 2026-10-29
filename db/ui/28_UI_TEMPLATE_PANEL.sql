-- Screen Builder: a fourth kind of template — PANEL, a piece added to a screen that already exists.
--
-- MASTER, TRANSACTION and GRID templates each bring their own tables: the wizard asks which table a
-- slot is, matches the roles to its columns and writes a whole screen (or a whole grid). A PANEL
-- brings no table at all. It is a small block of the page described once and dropped onto a screen
-- that is already built — today the totals card: the section that sits on no tab, with a row per
-- amount totalled from a grid column.
--
-- Its body is read by the designer, not by the wizard, so a PANEL stays out of the New screen list:
--
--   {"section": {"id": "summary", "title": "Net Amount", "seq": 5},
--    "rows": [{"key": "net", "label": "Net Amount",
--              "grid": "<regex: which grid column this row totals>",
--              "column": "<regex: the header column that stores it, if the table has one>"}]}
--
-- The regexes are tried against the grid field's id and its column name (and, for "column", against
-- the header table's unused columns); whatever they find is only a suggestion the admin can change.
--
-- Safe to re-run.

DECLARE
  l_n NUMBER;
BEGIN
  SELECT COUNT(*) INTO l_n FROM USER_CONSTRAINTS
   WHERE TABLE_NAME = 'UI_TEMPLATE' AND CONSTRAINT_NAME = 'CK_UI_TEMPLATE_LAYOUT'
     AND SEARCH_CONDITION_VC LIKE '%PANEL%';
  IF l_n = 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE UI_TEMPLATE DROP CONSTRAINT CK_UI_TEMPLATE_LAYOUT';
    EXECUTE IMMEDIATE q'~ALTER TABLE UI_TEMPLATE ADD CONSTRAINT CK_UI_TEMPLATE_LAYOUT
                         CHECK (TPL_LAYOUT IN ('MASTER', 'TRANSACTION', 'GRID', 'PANEL'))~';
  END IF;
END;
/
