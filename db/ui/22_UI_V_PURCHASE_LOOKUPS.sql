-- Migration (after 21): read-only views behind the purchase-order lookups.

-- Payment terms that are not frozen (OM_TERM) — the PO's "Term" and "Ship Term" (OT_PO_TERM_FK_TERM).
CREATE OR REPLACE VIEW UI_V_ACTIVE_TERM AS
SELECT TERM_CODE, TERM_NAME FROM OM_TERM WHERE NVL(TERM_FRZ_FLAG, 'N') = 'N';

-- Every currency with today's BUYING rate (a purchase converts at it), 1 when none is set.
CREATE OR REPLACE VIEW UI_V_CURRENCY_BUY_RATE AS
SELECT f.CURR_CODE, f.CURR_NAME,
       NVL((SELECT r.CER_BUY_EXGE_RATE FROM FM_EXCHANGE_RATE r
             WHERE r.CER_CURR_CODE = f.CURR_CODE
               AND TRUNC(SYSDATE) BETWEEN TRUNC(r.CER_EFF_FRM_DT) AND TRUNC(r.CER_EFF_TO_DT)
             ORDER BY r.CER_EFF_FRM_DT DESC FETCH FIRST 1 ROWS ONLY), 1) AS EXGE_RATE
  FROM FM_CURRENCY f
 WHERE NVL(f.CURR_FRZ_FLAG, 'N') = 'N';
