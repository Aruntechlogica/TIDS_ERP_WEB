-- Locations a user may pick (ADM_USER_LOCATION grants), not frozen — the same set
-- InvoiceController's /locations endpoint returns, as a view a UI_LOOKUP can read. The lookup
-- filters it on USER_ID = the signed-in user ({"ctx":"userId"}) and on the active company.

CREATE OR REPLACE VIEW UI_V_USER_LOCATION AS
SELECT ul.UL_USER_ID   AS USER_ID,
       l.LOCN_CODE,
       l.LOCN_NAME,
       l.LOCN_COMP_CODE
  FROM OM_LOCATION l
  JOIN ADM_USER_LOCATION ul ON ul.UL_LOCN_CODE = l.LOCN_CODE
 WHERE NVL(l.LOCN_FRZ_FLAG, 'N') <> 'Y';
