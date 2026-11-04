-- Field actions (docs/SALES_PARITY.md H10): "+ Attach …" at the foot of a dropdown adds what its list is missing without
-- leaving the document — a customer to the picked division, a term / currency / salesman to the picked customer — as
-- the old Sales pages did. ACT_PLACE = 'FIELD', ACT_TYPE = 'HOOK', ACT_TARGET = a handler in code (UiFieldActions:
-- sales.attachCustomer | sales.attachTerm | sales.attachCurrency | sales.attachSalesman), ACT_PARAMS:
--   {"field":"invhCustCode","inputs":["attCustCode","attSmCode","attCreditLimit"],"pick":"attCustCode",
--    "args":{"cust":{"field":"attCustCode"},"divn":{"field":"invhDivnCode"},"sm":{"field":"attSmCode"},"credit":{"field":"attCreditLimit"}}}
-- checked at Publish. Additive.
ALTER TABLE UI_ACTION DROP CONSTRAINT CK_UI_ACTION_PLACE;
ALTER TABLE UI_ACTION ADD CONSTRAINT CK_UI_ACTION_PLACE CHECK (ACT_PLACE IN ('TOOLBAR', 'ROW', 'FORM', 'LINE', 'FIELD'));
