-- Device Related > Masters: five menus that run the same legacy forms as menus already on metadata,
-- so they open the same screens. The importer matched menus by name and missed these "… Master" ones.
--
--   PHHT2 Customer Group Master  ERPOPM011.FormCustomerGroup     → customergroup (as ERPOPM011)
--   PHHT3 Customer Master        ERPOPM013.formCustomer          → customer      (as ERPOPM013)
--   PHHT4 Item Type Master       ERPOPM002.FormItemTypeListing   → itemtype      (as ERPOPM002)
--   PHHT5 Item Group Master      ERPOPM007.formItemGroupListing  → itemgroup     (as ERPOPM007)
--   PHHT7 Item UOM Master        ERPOPM004.FormUomListing        → uom           (as ERPOPM004)
--
-- Re-runnable, and it only ADDS links: a menu already linked (e.g. in the Screen Designer) is left as it is.
-- Then publish the five screens (Screen Designer → Publish, or POST /api/ui/admin/screens/{id}/publish):
-- a screen's menu links are part of its published version.
SET DEFINE OFF;

MERGE INTO UI_MENU_SCREEN t
USING (SELECT 'PHHT2' AS MENU_ID, 'customergroup' AS SCR_ID FROM DUAL UNION ALL
       SELECT 'PHHT3', 'customer' FROM DUAL UNION ALL
       SELECT 'PHHT4', 'itemtype' FROM DUAL UNION ALL
       SELECT 'PHHT5', 'itemgroup' FROM DUAL UNION ALL
       SELECT 'PHHT7', 'uom' FROM DUAL) s
ON (t.MS_MENU_ID = s.MENU_ID)
WHEN NOT MATCHED THEN INSERT (MS_MENU_ID, MS_SCR_ID, MS_ACTIVE, MS_CR_UID) VALUES (s.MENU_ID, s.SCR_ID, 'Y', 'CLAUDE');

COMMIT;
