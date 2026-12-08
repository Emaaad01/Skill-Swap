-- =====================================================================
-- verify_schema.sql — STRUCTURAL audit (run after `npm run db:setup`)
--
-- Answers three questions:
--   1) Do column names match the contract Emad's backend reads?
--   2) Is every UNIQUE constraint present?
--   3) Is every FOREIGN KEY present with the correct ON DELETE rule?
--
-- Every "issue" query returns 0 rows when the schema is correct.
-- The INFO queries print the real schema so you can diff it manually
-- and send the output to Emad.
--
-- Run:
--   mysql -u root -p --default-character-set=utf8mb4 skill_swap < database/verify_schema.sql
-- =====================================================================

-- The fingerprint query at the end is ~1800 chars; MySQL's default
-- group_concat_max_len is 1024 and TRUNCATES silently. Raise it first.
SET SESSION group_concat_max_len = 1000000;


-- ---------------------------------------------------------------------
-- 0) Tables actually created (INFO)
-- Expected: 8 rows, InnoDB, utf8mb4_unicode_ci
-- ---------------------------------------------------------------------
SELECT table_name, engine, table_collation
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN ('users','categories','skills','user_skills',
                     'swap_requests','messages','ratings','reports')
ORDER BY table_name;


-- ---------------------------------------------------------------------
-- 1) Full column inventory (INFO) — this is the "contract fingerprint".
--    Send this output to Emad to confirm the names his SQL uses.
-- ---------------------------------------------------------------------
SELECT table_name, ordinal_position, column_name, column_type,
       is_nullable, column_default, extra
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('users','categories','skills','user_skills',
                     'swap_requests','messages','ratings','reports')
ORDER BY table_name, ordinal_position;


-- ---------------------------------------------------------------------
-- 2) Column contract check — core 8 tables.
--    Must be empty. Any row = fix before delivery.
-- ---------------------------------------------------------------------
WITH core_tables(table_name) AS (
  SELECT 'users' UNION ALL SELECT 'categories' UNION ALL SELECT 'skills'
  UNION ALL SELECT 'user_skills' UNION ALL SELECT 'swap_requests'
  UNION ALL SELECT 'messages' UNION ALL SELECT 'ratings' UNION ALL SELECT 'reports'
),
expected_columns(table_name, column_name) AS (
  SELECT 'users', 'id' UNION ALL
  SELECT 'users', 'name' UNION ALL
  SELECT 'users', 'email' UNION ALL
  SELECT 'users', 'password_hash' UNION ALL
  SELECT 'users', 'role' UNION ALL
  SELECT 'users', 'status' UNION ALL
  SELECT 'users', 'bio' UNION ALL
  SELECT 'users', 'city' UNION ALL
  SELECT 'users', 'learning_mode' UNION ALL
  SELECT 'users', 'avatar_url' UNION ALL
  SELECT 'users', 'avatar_public_id' UNION ALL
  SELECT 'users', 'rating_avg' UNION ALL
  SELECT 'users', 'rating_count' UNION ALL
  SELECT 'users', 'created_at' UNION ALL
  SELECT 'users', 'updated_at' UNION ALL
  SELECT 'categories', 'id' UNION ALL
  SELECT 'categories', 'name' UNION ALL
  SELECT 'categories', 'created_at' UNION ALL
  SELECT 'skills', 'id' UNION ALL
  SELECT 'skills', 'name' UNION ALL
  SELECT 'skills', 'name_normalized' UNION ALL
  SELECT 'skills', 'category_id' UNION ALL
  SELECT 'skills', 'status' UNION ALL
  SELECT 'skills', 'moderation_source' UNION ALL
  SELECT 'skills', 'rejection_reason' UNION ALL
  SELECT 'skills', 'created_by' UNION ALL
  SELECT 'skills', 'reviewed_by' UNION ALL
  SELECT 'skills', 'reviewed_at' UNION ALL
  SELECT 'skills', 'created_at' UNION ALL
  SELECT 'user_skills', 'id' UNION ALL
  SELECT 'user_skills', 'user_id' UNION ALL
  SELECT 'user_skills', 'skill_id' UNION ALL
  SELECT 'user_skills', 'type' UNION ALL
  SELECT 'user_skills', 'level' UNION ALL
  SELECT 'user_skills', 'description' UNION ALL
  SELECT 'user_skills', 'created_at' UNION ALL
  SELECT 'swap_requests', 'id' UNION ALL
  SELECT 'swap_requests', 'sender_id' UNION ALL
  SELECT 'swap_requests', 'receiver_id' UNION ALL
  SELECT 'swap_requests', 'offered_skill_id' UNION ALL
  SELECT 'swap_requests', 'requested_skill_id' UNION ALL
  SELECT 'swap_requests', 'message' UNION ALL
  SELECT 'swap_requests', 'status' UNION ALL
  SELECT 'swap_requests', 'sender_completed' UNION ALL
  SELECT 'swap_requests', 'receiver_completed' UNION ALL
  SELECT 'swap_requests', 'created_at' UNION ALL
  SELECT 'swap_requests', 'responded_at' UNION ALL
  SELECT 'swap_requests', 'completed_at' UNION ALL
  SELECT 'messages', 'id' UNION ALL
  SELECT 'messages', 'swap_id' UNION ALL
  SELECT 'messages', 'sender_id' UNION ALL
  SELECT 'messages', 'body' UNION ALL
  SELECT 'messages', 'read_at' UNION ALL
  SELECT 'messages', 'created_at' UNION ALL
  SELECT 'ratings', 'id' UNION ALL
  SELECT 'ratings', 'swap_id' UNION ALL
  SELECT 'ratings', 'rater_id' UNION ALL
  SELECT 'ratings', 'ratee_id' UNION ALL
  SELECT 'ratings', 'stars' UNION ALL
  SELECT 'ratings', 'comment' UNION ALL
  SELECT 'ratings', 'created_at' UNION ALL
  SELECT 'reports', 'id' UNION ALL
  SELECT 'reports', 'reporter_id' UNION ALL
  SELECT 'reports', 'reported_user_id' UNION ALL
  SELECT 'reports', 'message_id' UNION ALL
  SELECT 'reports', 'reason' UNION ALL
  SELECT 'reports', 'status' UNION ALL
  SELECT 'reports', 'resolved_by' UNION ALL
  SELECT 'reports', 'resolved_at' UNION ALL
  SELECT 'reports', 'created_at'
),
actual_columns AS (
  SELECT c.table_name, c.column_name
  FROM information_schema.columns c
  JOIN core_tables t ON t.table_name = c.table_name
  WHERE c.table_schema = DATABASE()
)
SELECT e.table_name, e.column_name, 'MISSING column' AS issue
FROM expected_columns e
LEFT JOIN actual_columns a
  ON a.table_name = e.table_name AND a.column_name = e.column_name
WHERE a.column_name IS NULL
UNION ALL
SELECT a.table_name, a.column_name, 'EXTRA column' AS issue
FROM actual_columns a
LEFT JOIN expected_columns e
  ON e.table_name = a.table_name AND e.column_name = a.column_name
WHERE e.column_name IS NULL;


-- ---------------------------------------------------------------------
-- 3) UNIQUE constraints actually present (INFO)
-- ---------------------------------------------------------------------
SELECT table_name, index_name,
       GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_list
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND non_unique = 0
  AND index_name <> 'PRIMARY'
GROUP BY table_name, index_name
ORDER BY table_name, index_name;


-- ---------------------------------------------------------------------
-- 4) Missing UNIQUE constraints (must be empty)
-- Expected:
--   users(email)
--   categories(name)
--   skills(name_normalized)
--   user_skills(user_id, skill_id, type)
--   ratings(swap_id, rater_id)
-- ---------------------------------------------------------------------
WITH actual_unique AS (
  SELECT table_name,
         GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND non_unique = 0
    AND index_name <> 'PRIMARY'
  GROUP BY table_name, index_name
),
expected_unique(table_name, cols) AS (
  SELECT 'users',       'email' UNION ALL
  SELECT 'categories',  'name' UNION ALL
  SELECT 'skills',      'name_normalized' UNION ALL
  SELECT 'user_skills', 'user_id,skill_id,type' UNION ALL
  SELECT 'ratings',     'swap_id,rater_id'
)
SELECT e.table_name, e.cols AS missing_unique
FROM expected_unique e
WHERE NOT EXISTS (
  SELECT 1 FROM actual_unique a
  WHERE a.table_name = e.table_name AND a.cols = e.cols
);


-- ---------------------------------------------------------------------
-- 5) FOREIGN KEY inventory (INFO)
-- ---------------------------------------------------------------------
SELECT kcu.table_name,
       kcu.constraint_name,
       kcu.column_name,
       kcu.referenced_table_name,
       kcu.referenced_column_name,
       rc.delete_rule,
       rc.update_rule
FROM information_schema.key_column_usage kcu
JOIN information_schema.referential_constraints rc
  ON rc.constraint_schema = kcu.constraint_schema
 AND rc.constraint_name   = kcu.constraint_name
 AND rc.table_name        = kcu.table_name
WHERE kcu.table_schema = DATABASE()
  AND kcu.referenced_table_name IS NOT NULL
ORDER BY kcu.table_name, kcu.column_name;


-- ---------------------------------------------------------------------
-- 6) Missing FOREIGN KEYs (must be empty) + wrong ON DELETE rule
-- Expected 20 FKs. Rules: CASCADE for content owned by a user/swap,
-- RESTRICT for catalog skills, SET NULL for optional references.
-- ---------------------------------------------------------------------
WITH actual_fk AS (
  SELECT kcu.table_name, kcu.column_name,
         kcu.referenced_table_name AS ref_table,
         kcu.referenced_column_name AS ref_column,
         rc.delete_rule
  FROM information_schema.key_column_usage kcu
  JOIN information_schema.referential_constraints rc
    ON rc.constraint_schema = kcu.constraint_schema
   AND rc.constraint_name   = kcu.constraint_name
   AND rc.table_name        = kcu.table_name
  WHERE kcu.table_schema = DATABASE()
    AND kcu.referenced_table_name IS NOT NULL
),
expected_fk(table_name, column_name, ref_table, ref_column, delete_rule) AS (
  SELECT 'skills', 'category_id', 'categories', 'id', 'RESTRICT' UNION ALL
  SELECT 'skills', 'created_by', 'users', 'id', 'SET NULL' UNION ALL
  SELECT 'skills', 'reviewed_by', 'users', 'id', 'SET NULL' UNION ALL
  SELECT 'user_skills', 'user_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'user_skills', 'skill_id', 'skills', 'id', 'RESTRICT' UNION ALL
  SELECT 'swap_requests', 'sender_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'swap_requests', 'receiver_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'swap_requests', 'offered_skill_id', 'skills', 'id', 'RESTRICT' UNION ALL
  SELECT 'swap_requests', 'requested_skill_id', 'skills', 'id', 'RESTRICT' UNION ALL
  SELECT 'messages', 'swap_id', 'swap_requests', 'id', 'CASCADE' UNION ALL
  SELECT 'messages', 'sender_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'ratings', 'swap_id', 'swap_requests', 'id', 'CASCADE' UNION ALL
  SELECT 'ratings', 'rater_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'ratings', 'ratee_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'reports', 'reporter_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'reports', 'reported_user_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'reports', 'message_id', 'messages', 'id', 'SET NULL' UNION ALL
  SELECT 'reports', 'resolved_by', 'users', 'id', 'SET NULL'
)
SELECT e.table_name, e.column_name, e.ref_table, 'MISSING FK' AS issue
FROM expected_fk e
WHERE NOT EXISTS (
  SELECT 1 FROM actual_fk a
  WHERE a.table_name = e.table_name
    AND a.column_name = e.column_name
    AND a.ref_table = e.ref_table
    AND a.ref_column = e.ref_column
);


-- ---------------------------------------------------------------------
-- 7) Wrong ON DELETE rule (must be empty)
-- ---------------------------------------------------------------------
WITH actual_fk AS (
  SELECT kcu.table_name, kcu.column_name,
         kcu.referenced_table_name AS ref_table,
         kcu.referenced_column_name AS ref_column,
         rc.delete_rule
  FROM information_schema.key_column_usage kcu
  JOIN information_schema.referential_constraints rc
    ON rc.constraint_schema = kcu.constraint_schema
   AND rc.constraint_name   = kcu.constraint_name
   AND rc.table_name        = kcu.table_name
  WHERE kcu.table_schema = DATABASE()
    AND kcu.referenced_table_name IS NOT NULL
),
expected_fk(table_name, column_name, ref_table, ref_column, delete_rule) AS (
  SELECT 'skills', 'category_id', 'categories', 'id', 'RESTRICT' UNION ALL
  SELECT 'skills', 'created_by', 'users', 'id', 'SET NULL' UNION ALL
  SELECT 'skills', 'reviewed_by', 'users', 'id', 'SET NULL' UNION ALL
  SELECT 'user_skills', 'user_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'user_skills', 'skill_id', 'skills', 'id', 'RESTRICT' UNION ALL
  SELECT 'swap_requests', 'sender_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'swap_requests', 'receiver_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'swap_requests', 'offered_skill_id', 'skills', 'id', 'RESTRICT' UNION ALL
  SELECT 'swap_requests', 'requested_skill_id', 'skills', 'id', 'RESTRICT' UNION ALL
  SELECT 'messages', 'swap_id', 'swap_requests', 'id', 'CASCADE' UNION ALL
  SELECT 'messages', 'sender_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'ratings', 'swap_id', 'swap_requests', 'id', 'CASCADE' UNION ALL
  SELECT 'ratings', 'rater_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'ratings', 'ratee_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'reports', 'reporter_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'reports', 'reported_user_id', 'users', 'id', 'CASCADE' UNION ALL
  SELECT 'reports', 'message_id', 'messages', 'id', 'SET NULL' UNION ALL
  SELECT 'reports', 'resolved_by', 'users', 'id', 'SET NULL'
)
SELECT a.table_name, a.column_name, a.ref_table,
       a.delete_rule AS actual_rule,
       e.delete_rule AS expected_rule
FROM actual_fk a
JOIN expected_fk e
  ON e.table_name = a.table_name
 AND e.column_name = a.column_name
 AND e.ref_table = a.ref_table
 AND e.ref_column = a.ref_column
WHERE a.delete_rule <> e.delete_rule;


-- ---------------------------------------------------------------------
-- 8) Every table must have a PRIMARY KEY (must be empty)
-- ---------------------------------------------------------------------
WITH expected_tables(table_name) AS (
  SELECT 'users' UNION ALL SELECT 'categories' UNION ALL SELECT 'skills'
  UNION ALL SELECT 'user_skills' UNION ALL SELECT 'swap_requests'
  UNION ALL SELECT 'messages' UNION ALL SELECT 'ratings' UNION ALL SELECT 'reports'
)
SELECT t.table_name, 'MISSING PRIMARY KEY' AS issue
FROM expected_tables t
WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.statistics s
  WHERE s.table_schema = DATABASE()
    AND s.table_name = t.table_name
    AND s.index_name = 'PRIMARY'
);


-- ---------------------------------------------------------------------
-- 9) Compact one-line fingerprint (INFO) — easy to paste in a message
--    to Emad so he can confirm his backend expects exactly these names.
-- ---------------------------------------------------------------------
SELECT GROUP_CONCAT(
         CONCAT(table_name, '.', column_name)
         ORDER BY table_name, ordinal_position
         SEPARATOR ', '
       ) AS contract_fingerprint
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('users','categories','skills','user_skills',
                     'swap_requests','messages','ratings','reports');
