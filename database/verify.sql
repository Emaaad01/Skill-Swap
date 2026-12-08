-- =====================================================================
-- verify.sql — run AFTER `npm run db:setup` (FULL seed: reference + demo)
--
-- If you cleared the demo with clear_demo.sql, use verify_reference.sql
-- instead: this file expects the 10 demo users and their swaps.
--
-- Every "check" query returns 0 rows when the data is healthy
-- (except the informational checks marked INFO).
-- Run:  mysql -u root -p --default-character-set=utf8mb4 skill_swap < database/verify.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Row counts (INFO)
-- Expected: users 10, categories 10, skills 68, user_skills 30,
--           swap_requests 6, messages 8, ratings 2, reports 3
-- ---------------------------------------------------------------------
SELECT 'users'         AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'categories',    COUNT(*) FROM categories
UNION ALL SELECT 'skills',        COUNT(*) FROM skills
UNION ALL SELECT 'user_skills',   COUNT(*) FROM user_skills
UNION ALL SELECT 'swap_requests', COUNT(*) FROM swap_requests
UNION ALL SELECT 'messages',      COUNT(*) FROM messages
UNION ALL SELECT 'ratings',       COUNT(*) FROM ratings
UNION ALL SELECT 'reports',       COUNT(*) FROM reports;

-- ---------------------------------------------------------------------
-- 1) Duplicate name_normalized (must be empty)
-- ---------------------------------------------------------------------
SELECT name_normalized, COUNT(*) AS dup_count
FROM skills
GROUP BY name_normalized
HAVING COUNT(*) > 1;

-- ---------------------------------------------------------------------
-- 2) name_normalized spot check (INFO)
-- Expected:
--   3  Node.js             -> nodejs
--   7  C++                 -> c++
--   8  C#                  -> c#
--   16 اللغة الإنجليزية    -> اللغه الانجليزيه
--   17 اللغة العربية       -> اللغه العربيه
--   55 الخط العربي         -> الخط العربي
--   64 تجويد القرآن        -> تجويد القران
-- ---------------------------------------------------------------------
SELECT id, name, name_normalized
FROM skills
WHERE id IN (3, 7, 8, 16, 17, 55, 64)
ORDER BY id;

-- ---------------------------------------------------------------------
-- 3) Cached rating_avg / rating_count must equal the real values
-- ---------------------------------------------------------------------
SELECT
  u.id,
  u.rating_avg,
  u.rating_count,
  COALESCE(ROUND(AVG(r.stars), 2), 0) AS real_avg,
  COUNT(r.id)                         AS real_count
FROM users u
LEFT JOIN ratings r ON r.ratee_id = u.id
GROUP BY u.id, u.rating_avg, u.rating_count
HAVING u.rating_avg   <> COALESCE(ROUND(AVG(r.stars), 2), 0)
    OR u.rating_count <> COUNT(r.id);

-- ---------------------------------------------------------------------
-- 4) Every pending custom skill must be attached to its creator
-- ---------------------------------------------------------------------
SELECT s.id, s.name
FROM skills s
WHERE s.status = 'pending'
  AND s.created_by IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM user_skills us
    WHERE us.user_id = s.created_by AND us.skill_id = s.id
  );

-- ---------------------------------------------------------------------
-- 5) Sender must offer offered_skill; receiver must offer requested_skill;
--    both must be approved skills.
-- ---------------------------------------------------------------------
SELECT sr.id
FROM swap_requests sr
WHERE NOT EXISTS (
        SELECT 1
        FROM user_skills us
        JOIN skills s ON s.id = us.skill_id AND s.status = 'approved'
        WHERE us.user_id = sr.sender_id
          AND us.skill_id = sr.offered_skill_id
          AND us.type = 'offer'
      )
   OR NOT EXISTS (
        SELECT 1
        FROM user_skills us
        JOIN skills s ON s.id = us.skill_id AND s.status = 'approved'
        WHERE us.user_id = sr.receiver_id
          AND us.skill_id = sr.requested_skill_id
          AND us.type = 'offer'
      );

-- ---------------------------------------------------------------------
-- 6) Completed swaps: both flags TRUE + completed_at set
-- ---------------------------------------------------------------------
SELECT id
FROM swap_requests
WHERE status = 'completed'
  AND (sender_completed = 0 OR receiver_completed = 0 OR completed_at IS NULL);

-- ---------------------------------------------------------------------
-- 7) Anything not pending must have responded_at
-- ---------------------------------------------------------------------
SELECT id
FROM swap_requests
WHERE status <> 'pending'
  AND responded_at IS NULL;

-- ---------------------------------------------------------------------
-- 8) Ratings only on completed swaps
-- ---------------------------------------------------------------------
SELECT r.id
FROM ratings r
JOIN swap_requests sr ON sr.id = r.swap_id
WHERE sr.status <> 'completed';

-- ---------------------------------------------------------------------
-- 9) A report that references a message must reference a message sent
--    by the reported user
-- ---------------------------------------------------------------------
SELECT rp.id
FROM reports rp
JOIN messages m ON m.id = rp.message_id
WHERE m.sender_id <> rp.reported_user_id;

-- ---------------------------------------------------------------------
-- 10) No demo admin must be seeded (a separately-created real admin is OK)
-- ---------------------------------------------------------------------
SELECT id, email
FROM users
WHERE role = 'admin'
  AND email LIKE '%@demo.test';

-- ---------------------------------------------------------------------
-- 11) Suspended demo user (INFO): expect 1
-- ---------------------------------------------------------------------
SELECT COUNT(*) AS suspended_users
FROM users
WHERE status = 'suspended';

-- ---------------------------------------------------------------------
-- 12) Every rejected skill has a reason the member can read (expect 0 rows)
-- ---------------------------------------------------------------------
SELECT id, name
FROM skills
WHERE status = 'rejected'
  AND (rejection_reason IS NULL OR rejection_reason = '');

-- ---------------------------------------------------------------------
-- 13) Every pending custom skill is attached to the member who suggested it
--     (it shows in their profile with a "waiting for review" badge) (expect 0 rows)
-- ---------------------------------------------------------------------
SELECT s.id, s.name, s.status
FROM skills s
WHERE s.status = 'pending'
  AND NOT EXISTS (
    SELECT 1 FROM user_skills us
    WHERE us.skill_id = s.id AND us.user_id = s.created_by
  );

-- ---------------------------------------------------------------------
-- 14) Skill names may only use letters/digits/space/+/#/./-
--     (expect 0 rows)
-- ---------------------------------------------------------------------
SELECT id, name
FROM skills
WHERE name REGEXP '[/&()]';

-- ---------------------------------------------------------------------
-- 15) Emails must be lowercase (expect 0 rows)
-- ---------------------------------------------------------------------
SELECT id, email
FROM users
WHERE email <> LOWER(email);

-- ---------------------------------------------------------------------
-- 16) Match sanity (INFO): Sara (1) <-> Omar (2) exchange_count = 2
-- ---------------------------------------------------------------------
SELECT COUNT(DISTINCT CONCAT(their_offer.skill_id, ':', their_want.skill_id)) AS sara_omar_exchange_count
FROM users u
JOIN user_skills their_offer
  ON their_offer.user_id = u.id AND their_offer.type = 'offer'
JOIN skills sk_offer
  ON sk_offer.id = their_offer.skill_id AND sk_offer.status = 'approved'
JOIN user_skills my_want
  ON my_want.user_id = 1 AND my_want.type = 'want'
 AND my_want.skill_id = their_offer.skill_id
JOIN user_skills their_want
  ON their_want.user_id = u.id AND their_want.type = 'want'
JOIN skills sk_want
  ON sk_want.id = their_want.skill_id AND sk_want.status = 'approved'
JOIN user_skills my_offer
  ON my_offer.user_id = 1 AND my_offer.type = 'offer'
 AND my_offer.skill_id = their_want.skill_id
WHERE u.id = 2
  AND u.status = 'active';
