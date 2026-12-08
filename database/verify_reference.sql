-- =====================================================================
-- verify_reference.sql — checks the PERMANENT catalog only
--
-- Safe to run whether demo data is loaded or cleared.
-- All "must be empty" queries return 0 rows when the catalog is fine.
-- =====================================================================

-- The fingerprint at the end is long; raise group_concat_max_len first
-- (MySQL's default 1024 truncates it silently).
SET SESSION group_concat_max_len = 1000000;

-- ---------------------------------------------------------------------
-- 1) Catalog counts (INFO)
-- Expected: categories 10, approved_skills 64
-- ---------------------------------------------------------------------
SELECT 'categories'      AS item, COUNT(*) AS rows_count FROM categories
UNION ALL SELECT 'approved_skills', COUNT(*) FROM skills WHERE status = 'approved';

-- ---------------------------------------------------------------------
-- 2) Count mismatches (must be empty)
-- ---------------------------------------------------------------------
SELECT * FROM (
  SELECT 'categories'      AS check_name, (SELECT COUNT(*) FROM categories) AS actual, 10 AS expected
  UNION ALL
  SELECT 'approved_skills', (SELECT COUNT(*) FROM skills WHERE status = 'approved'), 64
) t
WHERE actual <> expected;

-- ---------------------------------------------------------------------
-- 3) Duplicate name_normalized (must be empty)
-- ---------------------------------------------------------------------
SELECT name_normalized, COUNT(*) AS dup_count
FROM skills
GROUP BY name_normalized
HAVING COUNT(*) > 1;

-- ---------------------------------------------------------------------
-- 4) Every catalog (seed) skill is approved (must be empty)
-- ---------------------------------------------------------------------
SELECT id, name, status
FROM skills
WHERE moderation_source = 'seed' AND status <> 'approved';

-- ---------------------------------------------------------------------
-- 5) Forbidden characters in skill names (must be empty)
-- ---------------------------------------------------------------------
SELECT id, name
FROM skills
WHERE name REGEXP '[/&()]';

-- ---------------------------------------------------------------------
-- 6) Compact catalog fingerprint (INFO)
-- ---------------------------------------------------------------------
SELECT GROUP_CONCAT(
         CONCAT(id, ':', name_normalized)
         ORDER BY id
         SEPARATOR ', '
       ) AS catalog_fingerprint
FROM skills
WHERE status = 'approved';
