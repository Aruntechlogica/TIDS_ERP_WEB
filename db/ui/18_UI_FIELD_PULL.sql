-- Migration (after 17): a header field that, when picked, loads a line grid from a reference —
-- a return's invoice fills the grid with that invoice's still-returnable lines, an invoice's
-- sales order with its open lines. JSON object:
--   {"into": "<line source id>", "lookup": "<UI_LOOKUP id>", "param": "<that lookup's param>",
--    "map": {"<line field id>": "<lookup column>"}}
-- The picked value is passed as the param; every mapped column must be one of the lookup's
-- LKP_EXTRA_COLS, and the lookup must not be cached (UiCompiler checks). NULL = no pull.
-- Optional (no DDL change): "window": true picks the lines in a pull window instead of on pick, "qty" is
-- its editable, capped quantity field, "match" merges repeat pulls of a line, "button" / "title" label it
-- (docs/METADATA_UI_PLAN.md §17).

ALTER TABLE UI_FIELD ADD (
  FLD_PULL  VARCHAR2(4000 BYTE),
  CONSTRAINT UI_FIELD_CK_PULL CHECK (FLD_PULL IS JSON)
);
