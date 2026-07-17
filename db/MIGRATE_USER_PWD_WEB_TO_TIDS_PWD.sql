-- Move existing web password hashes from USER_PWD_WEB to USER_TIDS_PWD.
--
-- The web app now stores the BCrypt hash in USER_TIDS_PWD. Users created before
-- that change still have theirs in USER_PWD_WEB. The API reads USER_TIDS_PWD and
-- falls back to USER_PWD_WEB, so logins keep working either way — but running
-- this copies everyone over so the fallback is no longer needed.
--
-- Non-destructive: it only fills USER_TIDS_PWD where it is empty. USER_PWD_WEB
-- is left untouched, so this can be re-run safely and nothing is lost.

-- 1. How many users still need copying?
SELECT COUNT(*) AS TO_MIGRATE
  FROM ERPTIDS.ADM_USER
 WHERE USER_PWD_WEB IS NOT NULL
   AND USER_TIDS_PWD IS NULL;

-- 2. Copy the hash across.
UPDATE ERPTIDS.ADM_USER
   SET USER_TIDS_PWD = USER_PWD_WEB
 WHERE USER_PWD_WEB IS NOT NULL
   AND USER_TIDS_PWD IS NULL;

COMMIT;

-- 3. Verify: this should return 0.
SELECT COUNT(*) AS STILL_MISSING
  FROM ERPTIDS.ADM_USER
 WHERE USER_PWD_WEB IS NOT NULL
   AND USER_TIDS_PWD IS NULL;
