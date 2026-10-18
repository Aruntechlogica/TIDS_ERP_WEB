-- Migration (after 15): what picking a lookup option copies into other fields of the same row,
-- e.g. a sales document's customer fills the header's name / address snapshot, a currency fills
-- the exchange rate. JSON object {"<target field id>": "<lookup column>"}; every column must be
-- one of the lookup's LKP_EXTRA_COLS (UiCompiler checks). NULL = no fill.

ALTER TABLE UI_FIELD ADD (
  FLD_LOOKUP_FILL  VARCHAR2(2000 BYTE),
  CONSTRAINT UI_FIELD_CK_LKP_FILL CHECK (FLD_LOOKUP_FILL IS JSON)
);
