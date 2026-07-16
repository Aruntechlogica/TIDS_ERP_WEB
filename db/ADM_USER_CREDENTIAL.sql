-- Passwordless sign-in credentials (WebAuthn / Windows Hello face + fingerprint).
--
-- PRIVACY: no biometric data is stored here. The user's face/fingerprint never
-- leaves their device — it is matched locally by Windows Hello, which returns a
-- signature. We store only the PUBLIC key, which is useless to an attacker.
--
-- A user may enrol several devices (laptop, phone), hence one row per credential.
-- Removing a device sets UC_DELETE_YN = 'Y'; rows are never deleted.

CREATE TABLE ERPTIDS.ADM_USER_CREDENTIAL
(
  UC_CRED_ID       VARCHAR2(500 BYTE)  NOT NULL,   -- base64 credential id from the authenticator
  UC_USER_ID       VARCHAR2(10 BYTE)   NOT NULL,   -- ADM_USER.USER_ID
  UC_COMP_CODE     VARCHAR2(3 BYTE),               -- company context at enrolment
  UC_PUBLIC_KEY    CLOB                NOT NULL,   -- base64 public key (NOT a biometric)
  UC_SIGN_COUNT    NUMBER              DEFAULT 0,  -- replay/clone protection
  UC_AAGUID        VARCHAR2(50 BYTE),              -- authenticator model id
  UC_DEVICE_NAME   VARCHAR2(100 BYTE),             -- e.g. "Arun's Laptop (Windows Hello)"
  UC_CRED_TYPE     VARCHAR2(20 BYTE)   DEFAULT 'Platform',  -- Platform / SecurityKey
  UC_DELETE_YN     CHAR(1 BYTE)        DEFAULT 'N',
  UC_CR_UID        VARCHAR2(10 BYTE),
  UC_CR_DT         DATE                DEFAULT SYSDATE,
  UC_LAST_USED_DT  DATE,
  CONSTRAINT PK_ADM_USER_CREDENTIAL PRIMARY KEY (UC_CRED_ID)
);

-- Fast lookup of a user's active credentials.
CREATE INDEX ERPTIDS.IX_USER_CRED_USER
  ON ERPTIDS.ADM_USER_CREDENTIAL (UC_USER_ID, UC_DELETE_YN);

COMMIT;
