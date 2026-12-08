-- =====================================================================
-- clear_demo.sql — remove demo data, KEEP the permanent catalog
--
-- Keeps: categories, approved skills 1..64, and any real users
--        (including the admin created by `npm run seed:admin`).
-- Removes: demo users (@demo.test) + their skills/swaps/messages/
--          ratings/reports, and the 4 moderation-demo skills.
--
-- After this, the site still has its skills catalog.
-- Reload the demo anytime with: seed_demo.sql (or `npm run db:setup`).
-- =====================================================================

-- Safety note: reserve the @demo.test email domain exclusively for demo accounts.
SET NAMES utf8mb4;

-- Users first: cascades user_skills, swap_requests, messages,
-- ratings and reports that belong to the demo users.
DELETE FROM users WHERE email LIKE '%@demo.test';

-- The 4 demo moderation skills are now unreferenced.
DELETE FROM skills WHERE id IN (65, 66, 67, 68);

-- INFO: what remains
SELECT 'categories_kept'      AS item, COUNT(*) AS rows_count FROM categories
UNION ALL SELECT 'approved_skills_kept', COUNT(*) FROM skills WHERE status = 'approved'
UNION ALL SELECT 'users_remaining',      COUNT(*) FROM users;
