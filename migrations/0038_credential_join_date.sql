-- Better Auth also stores historical creation times as ISO text in SQLite.
-- Repair the backfill while keeping assigned numbers and first approvals.
UPDATE member_credentials AS credential
SET joined=unixepoch(u.createdAt)
FROM user AS u
WHERE u.id=credential.member
  AND typeof(u.createdAt)='text'
  AND credential.joined=u.createdAt / 1000
  AND unixepoch(u.createdAt) IS NOT NULL;
