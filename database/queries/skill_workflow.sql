-- =====================================================================
-- User-submitted skill workflow (backend integration reference)
--
-- Important: normalization, duplicate handling, blocklist/AI detection,
-- authorization and admin delivery are backend responsibilities. The DB
-- stores the state; it does NOT classify skills. The admin review queue is
-- simply the skills whose status is 'pending' (query 5).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1) Search before creating. Backend computes name_normalized consistently
--    (lowercase, normalize Arabic letters, remove diacritics/tatweel,
--    collapse spaces) and passes it here.
-- Params: nameNormalized
-- ---------------------------------------------------------------------
SELECT id, name, status
FROM skills
WHERE name_normalized = ?;

-- Backend behavior:
-- * approved  -> reuse the existing catalog skill; do not create a duplicate.
-- * pending   -> tell the user it is already under review.
-- * rejected  -> do not silently create another duplicate; show the policy
--                result or provide an admin appeal path.
-- * no row    -> create a new pending skill (step 2).


-- ---------------------------------------------------------------------
-- 2) Create a new skill suggestion, then link the user's offer/want.
-- Backend should use a transaction and catch duplicate-key races on
-- uq_skills_name_normalized, then re-fetch the existing row.
-- Params for INSERT: name, nameNormalized, categoryId (NULL allowed), userId
-- ---------------------------------------------------------------------
INSERT INTO skills
  (name, name_normalized, category_id, status, moderation_source, created_by)
VALUES
  (?, ?, ?, 'pending', NULL, ?);

-- Use LAST_INSERT_ID() on the same DB connection to get skill_id.
SELECT LAST_INSERT_ID() AS skill_id;

-- Associate the requester's desired offer or want. A pending skill may be
-- stored here, but must stay hidden from public search/matching until approved.
-- Params: userId, skillId, type ('offer'|'want'), level, description
INSERT INTO user_skills (user_id, skill_id, type, level, description)
VALUES (?, ?, ?, ?, ?);


-- ---------------------------------------------------------------------
-- 3) Store the moderation result (blocklist → Gemini → admin).
-- Params: status ('approved'|'rejected'|'pending'), source ('blocklist'|'ai'),
--         rejectionReason (Arabic text shown to the member, or NULL), skillId
-- A blocked name never stays in the catalog as usable: it is 'rejected'.
-- 'pending' = the AI was unsure (or unavailable) → waits for an admin.
-- ---------------------------------------------------------------------
UPDATE skills
SET status = ?,
    moderation_source = ?,
    rejection_reason = ?
WHERE id = ?
  AND status = 'pending';


-- ---------------------------------------------------------------------
-- 4) Admin review (authorized admin only).
-- Params: newStatus ('approved'|'rejected'), rejectionReason (required when
--         rejected), adminId, skillId
-- ---------------------------------------------------------------------
UPDATE skills
SET status = ?,
    rejection_reason = ?,
    moderation_source = 'admin',
    reviewed_by = ?,
    reviewed_at = UTC_TIMESTAMP()
WHERE id = ?;


-- ---------------------------------------------------------------------
-- 5) Admin review queue: pending skills, oldest first, with who suggested
--    them and how many members use them. Admins only.
-- ---------------------------------------------------------------------
SELECT s.id, s.name, s.created_at, c.name AS category_name,
       u.id AS created_by_id, u.name AS created_by_name,
       (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.id) AS usage_count
FROM skills s
LEFT JOIN categories c ON c.id = s.category_id
LEFT JOIN users u ON u.id = s.created_by
WHERE s.status = 'pending'
ORDER BY s.created_at ASC;
