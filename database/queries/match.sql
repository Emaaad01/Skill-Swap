-- =====================================================================
-- Mutual-match queries (reference implementation for match.repository.js)
--
-- Contract preserved:
--   * mutual match = my `want` is the other's `offer`
--                    AND the other's `want` is my `offer`
--   * approved skills only, active users only, never myself
--   * ordered by number of exchanged skill pairs, then rating_avg
--
-- IMPORTANT: match.repository.js already exists. Copy the SQL body into it
-- (same function name / params / returned shape). The placeholders `?` are
-- positional, in the order documented above each query.
-- =====================================================================


-- ---------------------------------------------------------------------
-- Q1) Users who mutually match me, with exchange_count.
-- Params: me, me, me, limit, offset
-- ---------------------------------------------------------------------
SELECT
  u.id,
  u.name,
  u.city,
  u.learning_mode,
  u.avatar_url,
  u.rating_avg,
  u.rating_count,
  COUNT(DISTINCT CONCAT(their_offer.skill_id, ':', their_want.skill_id)) AS exchange_count
FROM users u
JOIN user_skills their_offer
  ON their_offer.user_id = u.id
 AND their_offer.type = 'offer'
JOIN skills sk_offer
  ON sk_offer.id = their_offer.skill_id
 AND sk_offer.status = 'approved'
JOIN user_skills my_want
  ON my_want.user_id = ?
 AND my_want.type = 'want'
 AND my_want.skill_id = their_offer.skill_id          -- I learn what they offer
JOIN user_skills their_want
  ON their_want.user_id = u.id
 AND their_want.type = 'want'
JOIN skills sk_want
  ON sk_want.id = their_want.skill_id
 AND sk_want.status = 'approved'
JOIN user_skills my_offer
  ON my_offer.user_id = ?
 AND my_offer.type = 'offer'
 AND my_offer.skill_id = their_want.skill_id          -- they learn what I offer
WHERE u.id <> ?
  AND u.status = 'active'
GROUP BY u.id, u.name, u.city, u.learning_mode, u.avatar_url, u.rating_avg, u.rating_count
ORDER BY exchange_count DESC, u.rating_avg DESC, u.id ASC
LIMIT ? OFFSET ?;


-- ---------------------------------------------------------------------
-- Q2) Same match, expanded into concrete skill pairs.
--     Useful for the UI ("you teach X, they teach Y").
-- Params: me, me, me, limit, offset
-- ---------------------------------------------------------------------
SELECT
  u.id                                  AS user_id,
  u.name                                AS user_name,
  u.rating_avg,
  sk_offer.id                           AS skill_i_learn_id,
  sk_offer.name                         AS skill_i_learn,
  sk_want.id                            AS skill_they_learn_id,
  sk_want.name                          AS skill_they_learn
FROM users u
JOIN user_skills their_offer
  ON their_offer.user_id = u.id
 AND their_offer.type = 'offer'
JOIN skills sk_offer
  ON sk_offer.id = their_offer.skill_id
 AND sk_offer.status = 'approved'
JOIN user_skills my_want
  ON my_want.user_id = ?
 AND my_want.type = 'want'
 AND my_want.skill_id = their_offer.skill_id
JOIN user_skills their_want
  ON their_want.user_id = u.id
 AND their_want.type = 'want'
JOIN skills sk_want
  ON sk_want.id = their_want.skill_id
 AND sk_want.status = 'approved'
JOIN user_skills my_offer
  ON my_offer.user_id = ?
 AND my_offer.type = 'offer'
 AND my_offer.skill_id = their_want.skill_id
WHERE u.id <> ?
  AND u.status = 'active'
ORDER BY u.rating_avg DESC, u.id ASC, sk_offer.id ASC
LIMIT ? OFFSET ?;


-- ---------------------------------------------------------------------
-- Q3) COUNT for pagination.
-- Params: me, me, me
-- ---------------------------------------------------------------------
SELECT COUNT(*) AS total
FROM (
  SELECT u.id
  FROM users u
  JOIN user_skills their_offer
    ON their_offer.user_id = u.id
   AND their_offer.type = 'offer'
  JOIN skills sk_offer
    ON sk_offer.id = their_offer.skill_id
   AND sk_offer.status = 'approved'
  JOIN user_skills my_want
    ON my_want.user_id = ?
   AND my_want.type = 'want'
   AND my_want.skill_id = their_offer.skill_id
  JOIN user_skills their_want
    ON their_want.user_id = u.id
   AND their_want.type = 'want'
  JOIN skills sk_want
    ON sk_want.id = their_want.skill_id
   AND sk_want.status = 'approved'
  JOIN user_skills my_offer
    ON my_offer.user_id = ?
   AND my_offer.type = 'offer'
   AND my_offer.skill_id = their_want.skill_id
  WHERE u.id <> ?
    AND u.status = 'active'
  GROUP BY u.id
) matched_users;

-- ---------------------------------------------------------------------
-- Expected on the seed data:
--   Q1 with me = 1 (Sara) -> Omar, exchange_count = 2 (Python/Guitar + JS/Guitar)
--   Q1 with me = 5 (Nour) -> Tareq (Piano/Marketing) and Rana (Piano/Cooking)
-- ---------------------------------------------------------------------
