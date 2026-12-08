-- =====================================================================
-- seed_reference.sql — PERMANENT catalog data (safe to keep forever)
--
-- Contains: categories + approved skills.
-- Re-runnable: uses upserts, so running it twice does NOT duplicate rows
-- and does NOT delete anything.
--
-- On TiDB / production run this INSTEAD of the demo seed:
--   schema.sql -> seed_reference.sql -> npm run seed:admin
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- Categories (10) — upsert by id / unique name
-- ---------------------------------------------------------------------
INSERT INTO categories (id, name, created_at) VALUES
(1,  'Programming',          '2026-11-15 08:00:00'),
(2,  'Languages',            '2026-11-15 08:00:00'),
(3,  'Design',               '2026-11-15 08:00:00'),
(4,  'Music',                '2026-11-15 08:00:00'),
(5,  'Business',             '2026-11-15 08:00:00'),
(6,  'Academic',             '2026-11-15 08:00:00'),
(7,  'Sports and Fitness',   '2026-11-15 08:00:00'),
(8,  'Cooking',              '2026-11-15 08:00:00'),
(9,  'Crafts',               '2026-11-15 08:00:00'),
(10, 'Personal Development', '2026-11-15 08:00:00')
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

-- ---------------------------------------------------------------------
-- Approved skills (64) — upsert by id / unique name_normalized
-- name_normalized follows backend normalize():
--   lowercase; drop tashkeel/tatweel; أإآٱ->ا, ى->ي, ة->ه;
--   keep letters/digits/space/+/# only; collapse spaces.
-- ---------------------------------------------------------------------
INSERT INTO skills (id, name, name_normalized, category_id, status, moderation_source, rejection_reason, created_by, reviewed_by, reviewed_at, created_at) VALUES
-- Programming
(1,  'Python',             'python',            1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(2,  'JavaScript',         'javascript',        1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(3,  'Node.js',            'nodejs',            1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(4,  'React',              'react',             1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(5,  'HTML',               'html',              1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(6,  'CSS',                'css',               1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(7,  'C++',                'c++',               1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(8,  'C#',                 'c#',                1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(9,  'Java',               'java',              1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(10, 'SQL',                'sql',               1,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Languages
(11, 'English',            'english',           2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(12, 'Spanish',            'spanish',           2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(13, 'French',             'french',            2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(14, 'German',             'german',            2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(15, 'Turkish',            'turkish',           2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(16, 'اللغة الإنجليزية',   'اللغه الانجليزيه',  2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(17, 'اللغة العربية',      'اللغه العربيه',     2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(18, 'Japanese',           'japanese',          2,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Design
(19, 'Graphic Design',     'graphic design',    3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(20, 'UI UX Design',       'ui ux design',      3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(21, 'Photoshop',          'photoshop',         3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(22, 'Illustrator',        'illustrator',       3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(23, 'Figma',              'figma',             3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(24, 'Photography',        'photography',       3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(25, 'Video Editing',      'video editing',     3,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Music
(26, 'Guitar',             'guitar',            4,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(27, 'Piano',              'piano',             4,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(28, 'Oud',                'oud',               4,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(29, 'Violin',             'violin',            4,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(30, 'Singing',            'singing',           4,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(31, 'Music Theory',       'music theory',      4,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Business
(32, 'Marketing',          'marketing',         5,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(33, 'Digital Marketing',  'digital marketing', 5,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(34, 'Accounting',         'accounting',        5,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(35, 'Entrepreneurship',   'entrepreneurship',  5,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(36, 'Excel',              'excel',             5,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(37, 'Public Speaking',    'public speaking',   5,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Academic
(38, 'Mathematics',        'mathematics',       6,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(39, 'Physics',            'physics',           6,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(40, 'Chemistry',          'chemistry',         6,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(41, 'Biology',            'biology',           6,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(42, 'Statistics',         'statistics',        6,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(43, 'Academic Writing',   'academic writing',  6,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Sports and Fitness
(44, 'Football',           'football',          7,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(45, 'Basketball',         'basketball',        7,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(46, 'Swimming',           'swimming',          7,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(47, 'Yoga',               'yoga',              7,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(48, 'Fitness Training',   'fitness training',  7,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(49, 'Chess',              'chess',             7,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Cooking
(50, 'Cooking',            'cooking',           8,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(51, 'Baking',             'baking',            8,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(52, 'Arabic Cooking',     'arabic cooking',    8,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(53, 'Pastry Making',      'pastry making',     8,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(54, 'Coffee Brewing',     'coffee brewing',    8,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Crafts
(55, 'الخط العربي',        'الخط العربي',       9,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(56, 'Drawing',            'drawing',           9,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(57, 'Painting',           'painting',          9,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(58, 'Knitting',           'knitting',          9,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(59, 'Handmade Jewelry',   'handmade jewelry',  9,  'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
-- Personal Development
(60, 'Time Management',    'time management',   10, 'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(61, 'Leadership',         'leadership',        10, 'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(62, 'CV Writing',         'cv writing',        10, 'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(63, 'Meditation',         'meditation',        10, 'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00'),
(64, 'تجويد القرآن',       'تجويد القران',      10, 'approved', 'seed', NULL, NULL, NULL, NULL, '2026-11-16 08:00:00')
ON DUPLICATE KEY UPDATE
  name            = VALUES(name),
  name_normalized = VALUES(name_normalized),
  category_id     = VALUES(category_id),
  status          = VALUES(status),
  moderation_source = VALUES(moderation_source),
  rejection_reason  = VALUES(rejection_reason);
