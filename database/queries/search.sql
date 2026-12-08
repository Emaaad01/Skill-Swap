-- =====================================================================
-- Search queries (reference implementation for search.repository.js)
--
-- Contract preserved:
--   * users who OFFER an approved skill whose name_normalized LIKE %q%
--   * filters: category, city, learning mode, level
--   * learning_mode filter: 'online' also matches 'both', and
--     'in_person' also matches 'both'
--   * sort by rating OR newest, with LIMIT/OFFSET + COUNT(*)
--
-- `?` placeholders are positional. The `(? IS NULL OR col = ?)` pattern
-- lets the backend pass NULL for "no filter" without building SQL strings.
-- =====================================================================


-- ---------------------------------------------------------------------
-- Q1) Results page.
-- Params (in order):
--   q, categoryId, categoryId, city, city,
--   learningMode, learningMode, level, level,
--   limit, offset
-- ---------------------------------------------------------------------
SELECT DISTINCT
  u.id,
  u.name,
  u.city,
  u.learning_mode,
  u.avatar_url,
  u.rating_avg,
  u.rating_count,
  u.created_at
FROM users u
JOIN user_skills us
  ON us.user_id = u.id
 AND us.type = 'offer'
JOIN skills s
  ON s.id = us.skill_id
 AND s.status = 'approved'
WHERE u.status = 'active'
  AND s.name_normalized LIKE CONCAT('%', ?, '%')
  AND (? IS NULL OR s.category_id = ?)
  AND (? IS NULL OR u.city = ?)
  AND (? IS NULL OR u.learning_mode = ? OR u.learning_mode = 'both')
  AND (? IS NULL OR us.level = ?)
ORDER BY u.rating_avg DESC, u.rating_count DESC, u.id ASC
LIMIT ? OFFSET ?;

-- Alternative sort "newest": replace the ORDER BY with
--   ORDER BY u.created_at DESC, u.id DESC


-- ---------------------------------------------------------------------
-- Q2) COUNT for pagination.
-- Params: q, categoryId, categoryId, city, city,
--         learningMode, learningMode, level, level
-- ---------------------------------------------------------------------
SELECT COUNT(DISTINCT u.id) AS total
FROM users u
JOIN user_skills us
  ON us.user_id = u.id
 AND us.type = 'offer'
JOIN skills s
  ON s.id = us.skill_id
 AND s.status = 'approved'
WHERE u.status = 'active'
  AND s.name_normalized LIKE CONCAT('%', ?, '%')
  AND (? IS NULL OR s.category_id = ?)
  AND (? IS NULL OR u.city = ?)
  AND (? IS NULL OR u.learning_mode = ? OR u.learning_mode = 'both')
  AND (? IS NULL OR us.level = ?);

-- ---------------------------------------------------------------------
-- Expected on the seed data:
--   q = 'guitar'  -> Omar (2)
--   q = 'python'  -> Sara (1)
--   q = 'cook'    -> Rana (7)
--   q = 'english' -> Ahmad (10)
--   q = 'excel'   -> none visible: the only offer is Maha (9), who is suspended
-- ---------------------------------------------------------------------
