-- =====================================================================
-- seed_demo.sql — TEMPORARY demo data (safe to delete / reload)
--
-- Requires: schema.sql + seed_reference.sql already applied
--           (categories, approved skills 1..64).
--
-- Re-runnable: first removes ONLY demo data (users @demo.test and the
-- 4 moderation-demo skills 65..68), then re-inserts it. Permanent
-- catalog rows and the admin account are NOT touched.
--
-- To remove the demo without reloading it, use clear_demo.sql.
-- =====================================================================

-- Safety note: reserve the @demo.test email domain exclusively for demo accounts.
SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- 0) Remove previous demo rows only
--    Users first: their user_skills / swaps / messages / ratings /
--    reports are removed by ON DELETE CASCADE.
-- ---------------------------------------------------------------------
DELETE FROM users WHERE email LIKE '%@demo.test';

-- Now the 4 demo moderation skills can be deleted.
DELETE FROM skills WHERE id IN (65, 66, 67, 68);

-- ---------------------------------------------------------------------
-- 1) Demo users (10; one suspended)
-- bcrypt hash of Demo1234 (verified by the backend login)
-- ---------------------------------------------------------------------
INSERT INTO users (id, name, email, password_hash, role, status, bio, city, learning_mode, created_at) VALUES
(1,  'Sara Khalil',   'sara@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'مهندسة برمجيات مبتدئة، أعلّم بايثون وأتعلم الجيتار.', 'Amman', 'both',      '2026-11-18 09:00:00'),
(2,  'Omar Haddad',   'omar@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'عازف جيتار وطالب علم حاسوب.',                        'Irbid', 'online',    '2026-11-18 10:30:00'),
(3,  'Lina Nasser',   'lina@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'مصممة جرافيك، أحب تعلم اللغات.',                     'Aqaba', 'in_person', '2026-11-19 08:15:00'),
(4,  'Yousef Mansour','yousef@demo.test', '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'أتقن الإسبانية وأريد تعلم التصميم.',                 'Zarqa', 'both',      '2026-11-19 12:00:00'),
(5,  'Nour Saleh',    'nour@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'عازفة بيانو ومعلمة موسيقى.',                         'Amman', 'online',    '2026-11-20 14:00:00'),
(6,  'Tareq Zaid',    'tareq@demo.test',  '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'مسوق رقمي وأتعلم البيانو.',                          'Irbid', 'both',      '2026-11-20 15:30:00'),
(7,  'Rana Odeh',     'rana@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'طاهية منزلية وأتعلم اليوغا.',                         'Aqaba', 'both',      '2026-11-21 09:45:00'),
(8,  'Hadi Fares',    'hadi@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'مدرب لياقة ويحب الطبخ.',                              'Amman', 'in_person', '2026-11-21 17:20:00'),
(9,  'Maha Qasem',    'maha@demo.test',   '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'suspended', 'خبيرة إكسل.',                                          'Zarqa', 'online',    '2026-11-22 11:00:00'),
(10, 'Ahmad Obeid',   'ahmad@demo.test',  '$2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m', 'user', 'active',    'مدرس لغة إنجليزية.',                                  'Amman', 'both',      '2026-11-23 10:10:00');

-- ---------------------------------------------------------------------
-- 2) Demo moderation skills (pending / rejected)
-- ---------------------------------------------------------------------
INSERT INTO skills (id, name, name_normalized, category_id, status, moderation_source, rejection_reason, created_by, reviewed_by, reviewed_at, created_at) VALUES
(65, 'Lock picking',        'lock picking',        10, 'pending',  'ai',        NULL, 7,  NULL, NULL, '2026-12-05 20:00:00'),
(66, 'Ethical hacking',     'ethical hacking',      1, 'pending',  'ai',        NULL, 5,  NULL, NULL, '2026-12-05 20:10:00'),
(67, 'Penetration Testing', 'penetration testing',  1, 'pending',  'ai',        NULL, 8,  NULL, NULL, '2026-12-05 20:20:00'),
(68, 'Account intrusion',   'account intrusion',     1, 'rejected', 'blocklist', 'هذه المهارة مخالفة لسياسة المنصة', 10, NULL, NULL, '2026-12-02 08:15:00');


-- ---------------------------------------------------------------------
-- 3) user_skills — mutual matches for the demo
-- Pair 1: Sara (Python/JS)  <-> Omar  (Guitar)
-- Pair 2: Lina (Graphic Design) <-> Yousef (Spanish)
-- Pair 3: Nour (Piano)      <-> Tareq (Marketing)
-- Pair 4: Rana (Cooking)    <-> Hadi   (Yoga)
-- Pair 5: Nour (Piano)      <-> Rana   (Cooking)
-- ---------------------------------------------------------------------
INSERT INTO user_skills (id, user_id, skill_id, type, level, description, created_at) VALUES
(1,  1, 1,  'offer', 'expert',       'أعلّم بايثون من الصفر حتى المشاريع.',        '2026-11-24 10:00:00'),
(2,  1, 2,  'offer', 'intermediate', 'جافاسكربت للمبتدئين.',                         '2026-11-24 10:00:00'),
(3,  1, 26, 'want',  NULL,           NULL,                                           '2026-11-24 10:00:00'),
(4,  1, 23, 'want',  NULL,           NULL,                                           '2026-11-24 10:00:00'),
(5,  2, 26, 'offer', 'intermediate', 'جيتار للمبتدئين والأغاني البسيطة.',            '2026-11-24 10:10:00'),
(6,  2, 3,  'offer', 'intermediate', 'Node.js وبناء REST APIs.',                     '2026-11-24 10:10:00'),
(7,  2, 1,  'want',  NULL,           NULL,                                           '2026-11-24 10:10:00'),
(8,  2, 2,  'want',  NULL,           NULL,                                           '2026-11-24 10:10:00'),
(9,  3, 19, 'offer', 'expert',       'هوية بصرية ومنشورات سوشيال ميديا.',            '2026-11-24 10:20:00'),
(10, 3, 24, 'offer', 'intermediate', 'تصوير منتجات وموبايل.',                        '2026-11-24 10:20:00'),
(11, 3, 12, 'want',  NULL,           NULL,                                           '2026-11-24 10:20:00'),
(12, 4, 12, 'offer', 'intermediate', 'إسبانية للمحادثة.',                            '2026-11-24 10:30:00'),
(13, 4, 19, 'want',  NULL,           NULL,                                           '2026-11-24 10:30:00'),
(14, 5, 27, 'offer', 'expert',       'بيانو كلاسيكي وتدريب الأذن.',                  '2026-11-24 10:40:00'),
(15, 5, 32, 'want',  NULL,           NULL,                                           '2026-11-24 10:40:00'),
(16, 5, 50, 'want',  NULL,           NULL,                                           '2026-11-24 10:40:00'),
(17, 6, 32, 'offer', 'expert',       'تسويق رقمي وحملات إعلانية.',                   '2026-11-24 10:50:00'),
(18, 6, 27, 'want',  NULL,           NULL,                                           '2026-11-24 10:50:00'),
(19, 7, 50, 'offer', 'expert',       'طبخ منزلي وأطباق شامية.',                      '2026-11-24 11:00:00'),
(20, 7, 47, 'want',  NULL,           NULL,                                           '2026-11-24 11:00:00'),
(21, 7, 27, 'want',  NULL,           NULL,                                           '2026-11-24 11:00:00'),
(22, 8, 47, 'offer', 'beginner',     'يوغا للمبتدئين وتنفس.',                        '2026-11-24 11:10:00'),
(23, 8, 50, 'want',  NULL,           NULL,                                           '2026-11-24 11:10:00'),
(24, 9, 36, 'offer', 'expert',       'إكسل وتحليل بيانات.',                          '2026-11-24 11:20:00'),
(25, 9, 11, 'want',  NULL,           NULL,                                           '2026-11-24 11:20:00'),
(26, 10, 11,'offer', 'expert',       'إنجليزية محادثة وقواعد.',                       '2026-11-24 11:30:00'),
(27, 10, 36,'want',  NULL,           NULL,                                           '2026-11-24 11:30:00'),
-- creators of the pending custom skills (required: attached to creator)
(28, 5, 66, 'offer', 'intermediate', 'أدرس الأمن السيبراني نظرياً.',                 '2026-12-05 20:10:00'),
(29, 7, 65, 'offer', 'intermediate', 'هواية تعلم فتح الأقفال.',                      '2026-12-05 20:00:00'),
(30, 8, 67, 'offer', 'beginner',     'مبتدئ في اختبار الاختراق.',                    '2026-12-05 20:20:00');

-- ---------------------------------------------------------------------
-- 4) swap_requests — one row in every status
-- 6 accepted (Nour matched with Rana)
-- ---------------------------------------------------------------------
INSERT INTO swap_requests (id, sender_id, receiver_id, offered_skill_id, requested_skill_id, message, status, sender_completed, receiver_completed, created_at, responded_at, completed_at) VALUES
(1, 1,  2, 1,  26, 'مرحباً عمر، أحب أتعلم جيتار وأقدر أعلمك بايثون. مناسبك؟', 'pending',   FALSE, FALSE, '2026-12-05 18:00:00', NULL,                  NULL),
(2, 3,  4, 19, 12, 'هلا يوسف، بدك نتبادل تصميم مقابل إسبانية؟',                'accepted',  FALSE, FALSE, '2026-12-04 09:00:00', '2026-12-04 10:00:00', NULL),
(3, 5,  6, 27, 32, 'أهلاً طارق، بيانو مقابل تسويق. متحمس!',                    'completed', TRUE,  TRUE,  '2026-12-02 09:00:00', '2026-12-02 10:00:00', '2026-12-03 18:00:00'),
(4, 7,  8, 50, 47, 'هادي، طبخ مقابل يوغا؟',                                    'rejected',  FALSE, FALSE, '2026-12-02 15:00:00', '2026-12-02 16:00:00', NULL),
(5, 10, 9, 11, 36, 'مها، إنجليزي مقابل إكسل؟',                                 'cancelled', FALSE, FALSE, '2026-12-01 11:00:00', '2026-12-01 11:30:00', NULL),
(6, 5,  7, 27, 50, 'رنا، بعد أول تبادل ناجح، بدك بيانو مقابل طبخ؟',             'accepted',  FALSE, FALSE, '2026-12-04 20:00:00', '2026-12-05 08:00:00', NULL);

-- ---------------------------------------------------------------------
-- 5) messages — chats exist only for accepted/completed swaps
-- ---------------------------------------------------------------------
INSERT INTO messages (id, swap_id, sender_id, body, read_at, created_at) VALUES
(1, 2, 3, 'أهلاً يوسف! أنا جاهزة نبدأ بالتصميم، بعتلك أول تمرين.',        '2026-12-04 11:02:00', '2026-12-04 11:00:00'),
(2, 2, 4, 'تمام لينا، وأنا رح أجهزلك مقدمة بالإسبانية.',                    '2026-12-04 11:06:00', '2026-12-04 11:05:00'),
(3, 2, 3, 'ممتاز، نلتقي أونلاين الخميس الساعة 7.',                          NULL,                  '2026-12-04 11:08:00'),
(4, 3, 5, 'طارق، جلسة البيانو الأولى يوم الأحد. حضّر دفتر نوتة.',            '2026-12-03 10:05:00', '2026-12-03 10:00:00'),
(5, 3, 6, 'تم! وجهزت لك خطة تسويق أولية للمشروع.',                           '2026-12-03 10:12:00', '2026-12-03 10:10:00'),
(6, 3, 5, 'خلصنا التبادل، شكراً كتير. رح أقيمك 5 نجوم.',                      '2026-12-03 10:21:00', '2026-12-03 10:20:00'),
(7, 6, 5, 'رنا، جاهزة نبدأ جلسات البيانو والطبخ؟',                    '2026-12-05 10:02:00', '2026-12-05 10:00:00'),
(8, 6, 7, 'هذه ثالث مرة تراسلني خارج وقت التبادل. توقف عن الرسائل.',         NULL,                  '2026-12-05 10:05:00');

-- ---------------------------------------------------------------------
-- 6) ratings — only on the completed swap (3)
-- ---------------------------------------------------------------------
INSERT INTO ratings (id, swap_id, rater_id, ratee_id, stars, comment, created_at) VALUES
(1, 3, 5, 6, 5, 'شرح ممتاز ومنظم، واستفدت كثير من خطة التسويق.', '2026-12-04 09:00:00'),
(2, 3, 6, 5, 4, 'معلمة بيانو صبورة ومتمكنة، أنصح بها.',           '2026-12-04 09:10:00');

-- ---------------------------------------------------------------------
-- 7) reports — 2 open + 1 resolved (resolved_by NULL: admin created later)
-- ---------------------------------------------------------------------
INSERT INTO reports (id, reporter_id, reported_user_id, message_id, reason, status, resolved_by, resolved_at, created_at) VALUES
(1, 1, 9,  NULL, 'الحساب ينشر محتوى مخالفاً ويحاول تقديم خدمات غير قانونية.', 'open',     NULL, NULL,                  '2026-12-05 12:00:00'),
(2, 5, 7,  8,    'رسالة غير لائقة داخل المحادثة.',                            'open',     NULL, NULL,                  '2026-12-05 12:30:00'),
(3, 8, 2,  NULL, 'إلغاء طلب دون سبب واضح بعد الاتفاق.',                        'resolved', NULL, '2026-12-06 09:00:00', '2026-12-04 19:00:00');

-- ---------------------------------------------------------------------
-- 8) Recompute the cached rating aggregates
-- ---------------------------------------------------------------------
UPDATE users u SET
  rating_avg   = (SELECT COALESCE(ROUND(AVG(stars), 2), 0) FROM ratings r WHERE r.ratee_id = u.id),
  rating_count = (SELECT COUNT(*) FROM ratings r WHERE r.ratee_id = u.id);
