-- Sales Invoice (screen 'inv'): the Sales Order's lines come over through the Item Pull window, as on the
-- old SalesInvoice page, instead of all at once the moment the order is picked.
--
--   Picking the Sales Order still fills the header (customer, addresses, location, currency, salesman …).
--   "Item Pull" (beside Items, and in the Items window) lists the order's lines with quantity left to invoice:
--   tick lines, change a quantity (never above what is left), Pull. A line already pulled from the same order
--   line adds to that row instead of repeating it. Lines typed by hand stay as they are.
--
-- It changes only this field's FLD_PULL, adding the window settings; the column mapping is kept as it is,
-- so changes made in the Screen Designer survive. db/ui/seed/inv.sql carries the same for a fresh install.
--
-- ORDER: the API and frontend that know "window" must be live first (an older API ignores the keys and
-- keeps pulling on pick). Then run this, and publish 'inv' (Screen Designer → inv → Publish, or
-- POST /api/ui/admin/screens/inv/publish). Re-runnable.
SET DEFINE OFF;

UPDATE UI_FIELD
   SET FLD_PULL = JSON_MERGEPATCH(FLD_PULL,
         '{"window":true,"qty":"inviQty","match":"inviSoiSysId","button":{"en":"Item Pull","ar":"سحب الأصناف"},"title":{"en":"Item Pull","ar":"سحب الأصناف"}}'
         RETURNING VARCHAR2(4000)),
       FLD_HELP_EN = 'Sales orders with quantity left to invoice. Picking one fills the header; Item Pull picks its lines and quantities.',
       FLD_UPD_UID = 'CLAUDE', FLD_UPD_DT = SYSDATE
 WHERE FLD_SCR_ID = 'inv' AND FLD_SRC = 'main' AND FLD_ID = 'invhRefSysId' AND FLD_PULL IS NOT NULL;

COMMIT;
