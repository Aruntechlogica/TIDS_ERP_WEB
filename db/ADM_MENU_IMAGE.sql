-- Sidebar icons for ADM_MENU.
--
-- MENU_IMAGE holds a Lucide icon NAME (e.g. 'Package'); the web sidebar resolves it
-- against a curated icon map (frontend/src/lib/menuIcons.ts) and falls back to its
-- name-based rules whenever the value is empty or unrecognised. Nothing breaks if a
-- value is wrong -- the menu just gets the default grid icon.
--
-- Safe to re-run: the ALTER is skipped when the column already exists, and the
-- UPDATE only fills rows that are still NULL, so manual icon choices are preserved.

-- 1. Add the column if it isn't there yet.
DECLARE
  n INTEGER;
BEGIN
  SELECT COUNT(*) INTO n FROM user_tab_columns
   WHERE table_name = 'ADM_MENU' AND column_name = 'MENU_IMAGE';
  IF n = 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE ADM_MENU ADD (MENU_IMAGE VARCHAR2(40 BYTE))';
  END IF;
END;
/

COMMENT ON COLUMN ADM_MENU.MENU_IMAGE IS
  'Lucide icon name for the web sidebar (e.g. Package). NULL = fall back to name rules.';

-- 2. Seed icons from the screen name. First matching pattern wins, so the specific
--    rules sit above the general ones (transfer before stock, customer before sales).
--    Only navigable menus are seeded: 'R' (report), 'N' and 'P' never render in the tree.
UPDATE ADM_MENU
   SET MENU_IMAGE = CASE
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'transfer|movement', 'i') THEN 'ArrowLeftRight'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'approval|authoriz|authoris', 'i') THEN 'ShieldCheck'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'receivable|collection', 'i') THEN 'HandCoins'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'payable|payment|expense', 'i') THEN 'Banknote'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'cheque|check|pdc', 'i') THEN 'CreditCard'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'dashboard|home', 'i') THEN 'Home'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'barcode|label|shelf', 'i') THEN 'Barcode'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'print', 'i') THEN 'Printer'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'customer|client|debtor', 'i') THEN 'Contact'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'supplier|vendor|creditor', 'i') THEN 'Truck'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'location|warehouse|store|branch|site', 'i') THEN 'MapPin'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'country|region|nation', 'i') THEN 'Globe'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'item|product|material|sku', 'i') THEN 'Package'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'currency|exchange', 'i') THEN 'Coins'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'price|rate|tariff', 'i') THEN 'Tag'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'unit|uom|measure|size', 'i') THEN 'Ruler'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'categor|group|class|brand', 'i') THEN 'Tag'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'attribute|propert|paramet', 'i') THEN 'SlidersHorizontal'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'period|calendar|calander|year|season', 'i') THEN 'CalendarDays'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'division|department|segment', 'i') THEN 'Network'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'device|palm|hht|terminal|handheld', 'i') THEN 'Smartphone'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'migration|upload|import|export', 'i') THEN 'Upload'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'agreement|contract|rental|lease', 'i') THEN 'FileSignature'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'reason|remark|comment', 'i') THEN 'MessageSquare'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'cost cent|profit cent', 'i') THEN 'PieChart'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'terms|condition', 'i') THEN 'FileText'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'match', 'i') THEN 'Link2'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'statistic', 'i') THEN 'Activity'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'menu', 'i') THEN 'List'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'master|setup|configuration', 'i') THEN 'Database'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'account|ledger|journal|finance|financial', 'i') THEN 'Landmark'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'purchase|procure', 'i') THEN 'ShoppingCart'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'sale|selling', 'i') THEN 'ShoppingBag'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'invoice|billing|bill', 'i') THEN 'Receipt'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'receipt|grn', 'i') THEN 'Truck'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'inventory|stock', 'i') THEN 'Boxes'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'transaction|entry|posting|voucher|generation', 'i') THEN 'FileSpreadsheet'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'process|production|manufactur|operation', 'i') THEN 'Cog'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'report|analysis|statement|quer', 'i') THEN 'BarChart3'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'administration|admin|security|permission', 'i') THEN 'Settings'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'user|employee|staff|hr|payroll', 'i') THEN 'Users'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'delivery|dispatch|shipment|logistic', 'i') THEN 'Truck'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'maintenance|service|repair|tuning', 'i') THEN 'Wrench'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'tax|vat|duty|customs', 'i') THEN 'Percent'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'company|organisation|organization', 'i') THEN 'Building2'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'cash|bank|fund', 'i') THEN 'Wallet'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'order|request|requisition', 'i') THEN 'ClipboardList'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'document|note|letter|file', 'i') THEN 'FileText'
    WHEN REGEXP_LIKE(MENU_SCR_NAME, 'return', 'i') THEN 'Undo2'
   END
 WHERE MENU_IMAGE IS NULL
   AND MENU_ACTION_TYPE IN ('M', 'C');

COMMIT;

-- 3. Check what landed (unmatched rows stay NULL and use the frontend fallback).
--    SELECT NVL(MENU_IMAGE,'(none)') icon, COUNT(*) FROM ADM_MENU
--     WHERE MENU_ACTION_TYPE IN ('M','C') GROUP BY MENU_IMAGE ORDER BY 2 DESC;
