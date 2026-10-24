-- Migration (after 16): read-only views behind the sales documents' dependent lookups — the
-- queries SalesMastersController and the Sales Order / Invoice screens ran by hand. Additive:
-- they only read existing tables.

-- Divisions a sales transaction may use: its OM_TXN_DIVISION mapping when the txn has one for the
-- company, otherwise every active division of that company (SalesMastersController.DivisionsForTxn).
CREATE OR REPLACE VIEW UI_V_TXN_DIVISION AS
SELECT t.TXND_TXN_CODE AS TXN_CODE, d.DIVN_COMP_CODE AS COMP_CODE, d.DIVN_CODE, d.DIVN_NAME
  FROM OM_TXN_DIVISION t
  JOIN FM_DIVISION d ON d.DIVN_COMP_CODE = t.TXND_DIVN_COMP_CODE AND d.DIVN_CODE = t.TXND_DIVN_CODE
 WHERE t.TXND_FRZ_FLAG = 'N' AND d.DIVN_FRZ_FLAG = 'N'
UNION ALL
SELECT x.TXN_CODE, d.DIVN_COMP_CODE, d.DIVN_CODE, d.DIVN_NAME
  FROM OM_TXN x
 CROSS JOIN FM_DIVISION d
 WHERE d.DIVN_FRZ_FLAG = 'N'
   AND NOT EXISTS (SELECT 1
                     FROM OM_TXN_DIVISION m
                     JOIN FM_DIVISION md ON md.DIVN_COMP_CODE = m.TXND_DIVN_COMP_CODE AND md.DIVN_CODE = m.TXND_DIVN_CODE
                    WHERE m.TXND_TXN_CODE = x.TXN_CODE AND m.TXND_FRZ_FLAG = 'N'
                      AND md.DIVN_FRZ_FLAG = 'N' AND md.DIVN_COMP_CODE = d.DIVN_COMP_CODE);

-- Customers attached to a company division (OM_CUST_COMP_DIVN), with the snapshot a sales document
-- copies onto its header when one is picked (SalesOrder.tsx onCustomer) — the delivery country too,
-- which the tax engine reads for VAT (FUNC_WP_GINVCOU). The phone also comes as a
-- number for headers that store it in a NUMBER column (SOH_CUST_PHON_NO).
CREATE OR REPLACE VIEW UI_V_DIVN_CUSTOMER AS
SELECT d.CCDO_COMP_CODE AS COMP_CODE, d.CCDO_DIVN_CODE AS DIVN_CODE, d.CCDO_PAY_TYPE AS PAY_TYPE,
       c.CUST_CODE, c.CUST_NAME, c.CUST_PHONE,
       CASE WHEN REGEXP_LIKE(TRIM(c.CUST_PHONE), '^[0-9]{1,15}$') THEN TO_NUMBER(TRIM(c.CUST_PHONE)) END AS CUST_PHONE_NO,
       c.CUST_INV_ADD_1, c.CUST_INV_ADD_2, c.CUST_INV_ADD_3,
       c.CUST_COU_CODE, c.CUST_CIT_CODE, c.CUST_ARE_CODE,
       c.CUST_DEL_ADD_1, c.CUST_DEL_ADD_2, c.CUST_DEL_ADD_3,
       c.CUST_DEL_COU_CODE, c.CUST_DEL_CIT_CODE, c.CUST_DEL_ARE_CODE
  FROM OM_CUST_COMP_DIVN d
  JOIN OM_CUSTOMER c ON c.CUST_CODE = d.CCDO_CUST_CODE
 WHERE d.CCDO_FRZ_FLAG = 'N' AND c.CUST_FRZ_FLAG = 'N';

-- Payment terms attached to a customer (OM_CUST_PAYMENT_TERM).
CREATE OR REPLACE VIEW UI_V_CUST_TERM AS
SELECT DISTINCT p.CPT_CUST_CODE AS CUST_CODE, t.TERM_CODE, t.TERM_NAME
  FROM OM_CUST_PAYMENT_TERM p
  JOIN OM_TERM t ON t.TERM_CODE = p.CPT_TERM_CODE
 WHERE NVL(p.CPT_FRZ_FLAG, 'N') = 'N' AND NVL(t.TERM_FRZ_FLAG, 'N') = 'N';

-- Currencies a customer may be billed in: those on its sub account (FM_SUB_CURR), else AED
-- (SalesMastersController.SubCurrency), each with today's selling rate — 1 when none is set
-- (SalesMastersController.ExchangeRate).
CREATE OR REPLACE VIEW UI_V_CUST_CURRENCY AS
WITH cc AS (
  SELECT c.CUST_CODE, s.SCURR_CURR_CODE AS CURR_CODE
    FROM OM_CUSTOMER c
    JOIN FM_SUB_CURR s ON s.SCURR_SUB_ACNT_CODE = NVL(c.CUST_SUB_ACNT_CODE, c.CUST_CODE)
   WHERE NVL(s.SCURR_FRZ_FLAG, 'N') <> 'Y'
  UNION
  SELECT c.CUST_CODE, 'AED'
    FROM OM_CUSTOMER c
   WHERE NOT EXISTS (SELECT 1 FROM FM_SUB_CURR s
                      WHERE s.SCURR_SUB_ACNT_CODE = NVL(c.CUST_SUB_ACNT_CODE, c.CUST_CODE)
                        AND NVL(s.SCURR_FRZ_FLAG, 'N') <> 'Y'))
SELECT cc.CUST_CODE, cc.CURR_CODE, f.CURR_NAME,
       NVL((SELECT r.CER_SELL_EXGE_RATE FROM FM_EXCHANGE_RATE r
             WHERE r.CER_CURR_CODE = cc.CURR_CODE
               AND TRUNC(SYSDATE) BETWEEN TRUNC(r.CER_EFF_FRM_DT) AND TRUNC(r.CER_EFF_TO_DT)
             ORDER BY r.CER_EFF_FRM_DT DESC FETCH FIRST 1 ROWS ONLY), 1) AS EXGE_RATE
  FROM cc
  LEFT JOIN FM_CURRENCY f ON f.CURR_CODE = cc.CURR_CODE;

-- The salesman a customer has in a company division (OM_CUST_COMP_DIVN.CCDO_SM_CODE).
CREATE OR REPLACE VIEW UI_V_CUST_SALESMAN AS
SELECT d.CCDO_COMP_CODE AS COMP_CODE, d.CCDO_CUST_CODE AS CUST_CODE, d.CCDO_DIVN_CODE AS DIVN_CODE, s.SM_CODE, s.SM_NAME
  FROM OM_CUST_COMP_DIVN d
  JOIN OM_SALESMAN s ON s.SM_CODE = d.CCDO_SM_CODE
 WHERE d.CCDO_FRZ_FLAG = 'N' AND NVL(s.SM_FRZ_FLAG, 'N') = 'N';
