-- Built-in Screen Builder templates (run after db/ui/23_UI_TEMPLATE.sql and 24_UI_TEMPLATE_VERSION.sql; safe to re-run).
-- A changed body becomes the next version, and every version is kept in UI_TEMPLATE_VERSION.
--
-- TPL_BODY layout:
--   kind      SCR_KIND of the screen it creates (MASTER / DOCUMENT; absent for a GRID template)
--   behaviours  what the screen does on save / load (UI_SCREEN.SCR_BEHAVIOURS, db/ui/25): lineValues, tax
--             ("auto": the tax table by the house naming, OT_PO_ITEM → OT_PO_TAX), reference; written with
--             the same @role / #slot references, and left out when a role they need isn't there
--   virtual   (field) no column and no formula: kept only when a behaviour fills it (a line's tax)
--   slots     the tables the admin picks: [{id, label, hint}] — "main" is the screen's MAIN source
--   grids     {slotId: gridTemplateId} — a TRANSACTION reuses a GRID template for its items
--   sections  tabs and sections, as UI_SECTION rows ("grid": "#items" = the grid of slot items)
--   fields    the standard fields, each with a ROLE. "match" is a regex on the column names of
--             the slot's table ("$pk" = its first key column); a field with no match is calculated.
--             Inside default / calc / deps / fill, "@role" means that role's field id in the same
--             slot, "@slot.role" one in another slot, "#slot" the slot's source id. A field whose
--             references don't resolve is left out ("calc" may list alternatives: first that resolves).
--   rest      what happens to the table's other columns: {slotId: {section, mode: show | skip}}
--             (NOT NULL columns without a default are always offered).
--   group     roles that stand in for each other (supplier / customer): one found is enough.
--
-- A PANEL template (db/ui/28) is different: it brings no table, only a block added to a screen that
-- already exists — {"section": …, "rows": [{key, label, grid, column}]} for the totals card, where
-- "grid" and "column" are patterns that suggest which grid column each row totals ("gridNot"
-- rules one out; "pick" is the order in which the rows claim a column, so the vaguest asks last).
-- Statements end with a "/" line so the file runs as-is in SQL*Plus / SQL Developer.

DECLARE
  b CLOB := q'~{
  "kind": "MASTER",
  "icon": "Database",
  "slots": [{"id": "main", "label": "Table", "hint": "e.g. OM_BANK"}],
  "sections": [{"id": "details", "title": "Details", "titleAr": "التفاصيل", "seq": 10, "cols": 3}],
  "fields": [
    {"slot": "main", "role": "code", "match": "$pk", "label": "Code", "labelAr": "الرمز", "section": "details", "list": true, "search": true},
    {"slot": "main", "role": "name", "match": "^[A-Z0-9]+_NAME$", "label": "Name", "labelAr": "الاسم", "widget": "text", "section": "details", "list": true, "search": true, "headline": true},
    {"slot": "main", "role": "shortName", "match": "_SHORT_NAME$", "label": "Short Name", "labelAr": "الاسم المختصر", "widget": "text", "section": "details", "list": true},
    {"slot": "main", "role": "frozen", "match": "_FRZ_FLAG$", "label": "Frozen", "labelAr": "مجمد", "widget": "toggle", "section": "details", "seq": 990, "list": true, "listKind": "flag"}
  ],
  "rest": {"main": {"section": "details", "mode": "show"}}
}~';
BEGIN
  MERGE INTO UI_TEMPLATE t USING DUAL ON (t.TPL_ID = 'master')
   WHEN MATCHED THEN UPDATE SET t.TPL_BODY = b, t.TPL_VERSION = t.TPL_VERSION + 1, t.TPL_UPD_UID = 'SYSTEM', t.TPL_UPD_DT = SYSDATE
     WHERE DBMS_LOB.COMPARE(t.TPL_BODY, b) <> 0
   WHEN NOT MATCHED THEN INSERT (TPL_ID, TPL_LAYOUT, TPL_NAME_EN, TPL_NAME_AR, TPL_DESC_EN, TPL_ICON, TPL_SEQ, TPL_SYSTEM, TPL_BODY, TPL_CR_UID)
     VALUES ('master', 'MASTER', 'Master', 'بيانات رئيسية',
             'A list with search and a form: codes and names such as Bank, Customer, Item Group.', 'Database', 10, 'Y', b, 'SYSTEM');
  INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID)
  SELECT TPL_ID, TPL_VERSION, TPL_BODY, 'Built-in template', 'SYSTEM' FROM UI_TEMPLATE t
   WHERE TPL_ID = 'master' AND NOT EXISTS (SELECT 1 FROM UI_TEMPLATE_VERSION v WHERE v.TV_TPL_ID = t.TPL_ID AND v.TV_VERSION = t.TPL_VERSION);
END;
/

DECLARE
  b CLOB := q'~{
  "role": "LINE",
  "slots": [{"id": "items", "label": "Items table", "hint": "e.g. OT_SO_ITEM"}],
  "sections": [{"id": "lines", "title": "Items", "titleAr": "الأصناف", "seq": 40, "cols": 1, "grid": "#items"}],
  "fields": [
    {"slot": "items", "role": "itemCode", "match": "_ITEM_CODE$", "label": "Item", "labelAr": "الصنف", "widget": "item", "required": true,
     "deps": [{"param": "locn", "field": "$parent.@main.location"}], "width": 200},
    {"slot": "items", "role": "uom", "match": "_UOM_CODE$", "label": "UOM", "labelAr": "الوحدة", "widget": "uom", "required": true,
     "deps": [{"param": "itemCode", "field": "@itemCode"}], "width": 120},
    {"slot": "items", "role": "qty", "match": "^[A-Z0-9]+_QTY$", "label": "Quantity", "labelAr": "الكمية", "widget": "qty", "required": true, "min": 0, "width": 100},
    {"slot": "items", "role": "qtyLs", "match": "_QTY_LS$", "label": "Loose Quantity", "labelAr": "الكمية السائبة", "widget": "qty", "default": {"const": 0}, "min": 0, "width": 110},
    {"slot": "items", "role": "rate", "match": "^[A-Z0-9]+_RATE$", "label": "Rate", "labelAr": "السعر", "widget": "money", "default": {"const": 0}, "min": 0, "width": 100},
    {"slot": "items", "role": "amount", "label": "Amount", "labelAr": "المبلغ", "widget": "money", "readonly": "Y", "total": true, "width": 100,
     "calc": {"round": [{"*": [{"var": "@qty"}, {"var": "@rate"}]}, 3]}},
    {"slot": "items", "role": "discPerc", "match": "_DISC_PERC?$", "label": "Discount %", "labelAr": "نسبة الخصم", "widget": "number", "default": {"const": 0}, "min": 0, "max": 100, "width": 100},
    {"slot": "items", "role": "discAmt", "match": "_(FC_)?DISC_(VAL|AMT)$", "label": "Discount Amount", "labelAr": "مبلغ الخصم", "widget": "money", "default": {"const": 0}, "min": 0, "width": 120},
    {"slot": "items", "role": "discTotal", "label": "Total Discount", "labelAr": "إجمالي الخصم", "widget": "money", "readonly": "Y", "total": true, "width": 120,
     "calc": [
       {"round": [{"if": [{">": [{"var": "@discAmt"}, 0]}, {"var": "@discAmt"}, {"/": [{"*": [{"var": "@qty"}, {"var": "@rate"}, {"var": "@discPerc"}]}, 100]}]}, 3]},
       {"round": [{"/": [{"*": [{"var": "@qty"}, {"var": "@rate"}, {"var": "@discPerc"}]}, 100]}, 3]},
       {"var": "@discAmt"}]},
    {"slot": "items", "role": "netValue", "match": "_FC_VAL$|_NET_(VAL|AMT)$", "label": "Net Value", "labelAr": "صافي القيمة", "widget": "money", "readonly": "Y", "total": true, "width": 110,
     "calc": [
       {"round": [{"-": [{"*": [{"var": "@qty"}, {"var": "@rate"}]}, {"if": [{">": [{"var": "@discAmt"}, 0]}, {"var": "@discAmt"}, {"/": [{"*": [{"var": "@qty"}, {"var": "@rate"}, {"var": "@discPerc"}]}, 100]}]}]}, 3]},
       {"round": [{"-": [{"*": [{"var": "@qty"}, {"var": "@rate"}]}, {"/": [{"*": [{"var": "@qty"}, {"var": "@rate"}, {"var": "@discPerc"}]}, 100]}]}, 3]},
       {"round": [{"-": [{"*": [{"var": "@qty"}, {"var": "@rate"}]}, {"var": "@discAmt"}]}, 3]},
       {"round": [{"*": [{"var": "@qty"}, {"var": "@rate"}]}, 3]}]},
    {"slot": "items", "role": "taxValue", "label": "Tax Value", "labelAr": "قيمة الضريبة", "widget": "money", "readonly": "Y", "virtual": true, "total": true, "width": 100,
     "help": "Worked out by the ERP tax engine when the document is saved."},
    {"slot": "items", "role": "taxCode", "label": "Tax", "labelAr": "الضريبة", "widget": "text", "readonly": "Y", "virtual": true, "width": 90},
    {"slot": "items", "role": "remarks", "match": "^[A-Z0-9]+_REMARKS?(_1)?$", "label": "Remarks", "labelAr": "ملاحظات", "widget": "text", "width": 180},
    {"slot": "items", "role": "qtyBu", "match": "_QTY_BU$", "label": "Qty (base unit)", "widget": "number", "readonly": "Y", "hidden": true}
  ],
  "behaviours": [
    {"type": "lineValues", "source": "#items", "item": "@itemCode", "uom": "@uom", "qty": "@qty", "qtyLs": "@qtyLs", "rate": "@rate",
     "discPerc": "@discPerc", "discVal": "@discAmt", "value": "@netValue", "qtyBu": "@qtyBu"},
    {"type": "tax", "source": "#items", "auto": true, "value": "@taxValue", "code": "@taxCode"}
  ],
  "rest": {"items": {"mode": "skip"}}
}~';
BEGIN
  MERGE INTO UI_TEMPLATE t USING DUAL ON (t.TPL_ID = 'item_grid')
   WHEN MATCHED THEN UPDATE SET t.TPL_BODY = b, t.TPL_VERSION = t.TPL_VERSION + 1, t.TPL_UPD_UID = 'SYSTEM', t.TPL_UPD_DT = SYSDATE
     WHERE DBMS_LOB.COMPARE(t.TPL_BODY, b) <> 0
   WHEN NOT MATCHED THEN INSERT (TPL_ID, TPL_LAYOUT, TPL_NAME_EN, TPL_NAME_AR, TPL_DESC_EN, TPL_ICON, TPL_SEQ, TPL_SYSTEM, TPL_BODY, TPL_CR_UID)
     VALUES ('item_grid', 'GRID', 'Item grid popup', 'نافذة الأصناف',
             'An Items window (item, UOM, quantity, rate, discount, totals) added to an existing transaction screen.', 'Table2', 30, 'Y', b, 'SYSTEM');
  INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID)
  SELECT TPL_ID, TPL_VERSION, TPL_BODY, 'Built-in template', 'SYSTEM' FROM UI_TEMPLATE t
   WHERE TPL_ID = 'item_grid' AND NOT EXISTS (SELECT 1 FROM UI_TEMPLATE_VERSION v WHERE v.TV_TPL_ID = t.TPL_ID AND v.TV_VERSION = t.TPL_VERSION);
END;
/

DECLARE
  b CLOB := q'~{
  "kind": "DOCUMENT",
  "icon": "FileText",
  "slots": [{"id": "main", "label": "Header table", "hint": "e.g. OT_SO_HEAD"}],
  "grids": {"items": "item_grid"},
  "sections": [
    {"id": "tabInfo", "kind": "TAB", "title": "Document Info", "titleAr": "معلومات المستند", "seq": 10, "cols": 3},
    {"id": "tabMore", "kind": "TAB", "title": "More Info", "titleAr": "معلومات إضافية", "seq": 20, "cols": 3},
    {"id": "tabRecord", "kind": "TAB", "title": "Record Info", "titleAr": "معلومات السجل", "seq": 30, "cols": 3},
    {"id": "info", "parent": "tabInfo", "seq": 11, "cols": 3},
    {"id": "more", "parent": "tabMore", "seq": 21, "cols": 3},
    {"id": "record", "parent": "tabRecord", "seq": 31, "cols": 3},
    {"id": "summary", "title": "Net Amount", "titleAr": "صافي المبلغ", "seq": 5, "cols": 1, "collapsed": true}
  ],
  "fields": [
    {"slot": "main", "role": "txnCode", "match": "_TXN_CODE$", "label": "Code", "labelAr": "الرمز", "widget": "text", "section": "info", "readonly": "Y",
     "default": {"menu": "txnCode"}, "filterMenu": "txnCode"},
    {"slot": "main", "role": "docNo", "match": "^[A-Z0-9]+_(DOC_)?NO$", "label": "Document No.", "labelAr": "رقم المستند", "widget": "number", "section": "info", "readonly": "Y",
     "default": {"docNoOrMax": "@txnCode"}, "list": true, "listLabel": "No.", "headline": true},
    {"slot": "main", "role": "docDate", "match": "^[A-Z0-9]+_(DOC_)?DT$", "label": "Document Date", "labelAr": "تاريخ المستند", "widget": "date", "section": "info", "required": true,
     "default": {"today": true}, "list": true, "listLabel": "Date", "listKind": "date"},
    {"slot": "main", "role": "supplier", "group": "party", "match": "_SUPP_CODE$", "label": "Supplier", "labelAr": "المورد", "widget": "select", "lookup": "doc_supplier", "section": "info",
     "required": true, "readonly": "NEW_ONLY", "list": true, "search": true},
    {"slot": "main", "role": "customer", "group": "party", "match": "_CUST_CODE$", "label": "Customer", "labelAr": "العميل", "widget": "select", "lookup": "doc_customer", "section": "info",
     "required": true, "readonly": "NEW_ONLY", "list": true, "search": true},
    {"slot": "main", "role": "location", "match": "_LOCN_CODE$", "label": "Location", "labelAr": "الموقع", "widget": "select", "lookup": "doc_user_location", "section": "info"},
    {"slot": "main", "role": "currency", "match": "_CURR_CODE$", "label": "Currency", "labelAr": "العملة", "widget": "select", "lookup": "doc_currency_buy", "section": "info",
     "required": true, "fill": {"@exRate": "EXGE_RATE"}},
    {"slot": "main", "role": "division", "match": "_DIVN_CODE$", "label": "Division", "labelAr": "القسم", "widget": "select", "lookup": "doc_division", "section": "info"},
    {"slot": "main", "role": "exRate", "match": "_EXGE_RATE$", "label": "Exchange Rate", "labelAr": "سعر الصرف", "widget": "number", "section": "more", "required": true,
     "default": {"const": 1}, "min": 0.00000001},
    {"slot": "main", "role": "refNo", "match": "_REF(ERENCE)?_NO$", "label": "Reference No.", "labelAr": "رقم المرجع", "widget": "text", "section": "more",
     "list": true, "listSecondary": true, "search": true},
    {"slot": "main", "role": "remarks", "match": "^[A-Z0-9]+_REMARKS?(_1)?$", "label": "Remarks", "labelAr": "ملاحظات", "widget": "textarea", "section": "more"},
    {"slot": "main", "role": "crUid", "match": "_CR_UID$", "label": "Created By", "labelAr": "أنشئ بواسطة", "widget": "text", "section": "record", "readonly": "Y"},
    {"slot": "main", "role": "crDt", "match": "_CR_DT$", "label": "Created On", "labelAr": "تاريخ الإنشاء", "widget": "datetime", "section": "record", "readonly": "Y"},
    {"slot": "main", "role": "updUid", "match": "_UPD_UID$", "label": "Updated By", "labelAr": "عدّل بواسطة", "widget": "text", "section": "record", "readonly": "Y"},
    {"slot": "main", "role": "updDt", "match": "_UPD_DT$", "label": "Updated On", "labelAr": "تاريخ التعديل", "widget": "datetime", "section": "record", "readonly": "Y"},
    {"slot": "main", "role": "netAmount", "label": "Net Amount", "labelAr": "صافي المبلغ", "widget": "money", "section": "summary", "readonly": "Y",
     "calc": [{"+": [{"sumOf": ["#items", "@items.netValue"]}, {"sumOf": ["#items", "@items.taxValue"]}]},
              {"sumOf": ["#items", "@items.netValue"]}, {"sumOf": ["#items", "@items.amount"]}]},
    {"slot": "main", "role": "grossAmount", "label": "Amount", "labelAr": "المبلغ", "widget": "money", "section": "summary", "readonly": "Y",
     "calc": {"sumOf": ["#items", "@items.amount"]}},
    {"slot": "main", "role": "discount", "label": "Discount", "labelAr": "الخصم", "widget": "money", "section": "summary", "readonly": "Y",
     "calc": {"sumOf": ["#items", "@items.discTotal"]}},
    {"slot": "main", "role": "tax", "label": "Tax", "labelAr": "الضريبة", "widget": "money", "section": "summary", "readonly": "Y",
     "calc": {"sumOf": ["#items", "@items.taxValue"]}},
    {"slot": "main", "role": "docTotal", "match": "_DOC_TOTAL$", "label": "Net Value", "labelAr": "صافي القيمة", "widget": "money", "section": "summary", "readonly": "Y",
     "calc": [{"sumOf": ["#items", "@items.netValue"]}, {"sumOf": ["#items", "@items.amount"]}], "list": true, "listLabel": "Total", "listKind": "money"}
  ],
  "rest": {"main": {"section": "more", "mode": "skip"}}
}~';
BEGIN
  MERGE INTO UI_TEMPLATE t USING DUAL ON (t.TPL_ID = 'transaction')
   WHEN MATCHED THEN UPDATE SET t.TPL_BODY = b, t.TPL_VERSION = t.TPL_VERSION + 1, t.TPL_UPD_UID = 'SYSTEM', t.TPL_UPD_DT = SYSDATE
     WHERE DBMS_LOB.COMPARE(t.TPL_BODY, b) <> 0
   WHEN NOT MATCHED THEN INSERT (TPL_ID, TPL_LAYOUT, TPL_NAME_EN, TPL_NAME_AR, TPL_DESC_EN, TPL_ICON, TPL_SEQ, TPL_SYSTEM, TPL_BODY, TPL_CR_UID)
     VALUES ('transaction', 'TRANSACTION', 'Transaction', 'معاملة',
             'A document like Sales Order or MRV: header tabs, a Net Amount card, an Items window and Save / Cancel / Close.', 'FileText', 20, 'Y', b, 'SYSTEM');
  INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID)
  SELECT TPL_ID, TPL_VERSION, TPL_BODY, 'Built-in template', 'SYSTEM' FROM UI_TEMPLATE t
   WHERE TPL_ID = 'transaction' AND NOT EXISTS (SELECT 1 FROM UI_TEMPLATE_VERSION v WHERE v.TV_TPL_ID = t.TPL_ID AND v.TV_VERSION = t.TPL_VERSION);
END;
/

DECLARE
  b CLOB := q'~{
  "section": {"id": "summary", "title": "Net Amount", "titleAr": "صافي المبلغ", "seq": 5},
  "rows": [
    {"key": "net", "label": "Net Amount", "labelAr": "صافي المبلغ", "pick": 1,
     "grid": "net(value|total|amount|amt)?$|fcval$|_fc_val$|_net_(val|amt)$",
     "column": "_DOC_TOTAL$|_NET_(VAL|AMT|TOTAL)$|_TOT_INC_TAX$", "columnNot": "_LC_"},
    {"key": "gross", "label": "Gross Amount", "labelAr": "إجمالي المبلغ", "pick": 4,
     "grid": "amount$|gross", "gridNot": "disc|tax|qty"},
    {"key": "discount", "label": "Discount", "labelAr": "الخصم", "pick": 2,
     "grid": "disc", "gridNot": "perc"},
    {"key": "tax", "label": "Tax", "labelAr": "الضريبة", "pick": 3,
     "grid": "tax"}
  ]
}~';
BEGIN
  MERGE INTO UI_TEMPLATE t USING DUAL ON (t.TPL_ID = 'totals_card')
   WHEN MATCHED THEN UPDATE SET t.TPL_BODY = b, t.TPL_VERSION = t.TPL_VERSION + 1, t.TPL_UPD_UID = 'SYSTEM', t.TPL_UPD_DT = SYSDATE
     WHERE DBMS_LOB.COMPARE(t.TPL_BODY, b) <> 0
   WHEN NOT MATCHED THEN INSERT (TPL_ID, TPL_LAYOUT, TPL_NAME_EN, TPL_NAME_AR, TPL_DESC_EN, TPL_ICON, TPL_SEQ, TPL_SYSTEM, TPL_BODY, TPL_CR_UID)
     VALUES ('totals_card', 'PANEL', 'Totals card', 'بطاقة الإجماليات',
             'The card at the top right of a document: Gross Amount, Discount, Tax and the amount payable, each totalled from an items column.', 'Calculator', 40, 'Y', b, 'SYSTEM');
  INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID)
  SELECT TPL_ID, TPL_VERSION, TPL_BODY, 'Built-in template', 'SYSTEM' FROM UI_TEMPLATE t
   WHERE TPL_ID = 'totals_card' AND NOT EXISTS (SELECT 1 FROM UI_TEMPLATE_VERSION v WHERE v.TV_TPL_ID = t.TPL_ID AND v.TV_VERSION = t.TPL_VERSION);
END;
/

COMMIT
/
