<div dir="rtl">

## ملخص سريع لمروة (بالعربي)

> **تحديث (2026-12-08):** ملفات مروة اتدمجت في فولدر `database/` واتجرّبت على MySQL 8.4، والـ 107 check بتوع الـ backend عدّوا عليها. اتشال منها `skills.risk_level` وجدول `skill_review_alerts`، لأن تبويب "بانتظار المراجعة" في لوحة الأدمن بيعمل نفس الشغل. الملف ده دلوقتي مرجع للي اتبنى.

**الملف ده إيه؟** وصف كامل لقاعدة بيانات موقع Skill Swap: كل جدول، وكل عمود، والبيانات التجريبية المطلوبة. الجزء الإنجليزي اللي تحت مكتوب للـ AI بتاعك.

**ليه مهم أوي؟** الباك اند **اتكتب فعلاً**، وبيقرأ من الجداول بالأسماء دي بالظبط. لو اسم جدول أو عمود أو قيمة اختلف ولو بحرف، الموقع هيقع وقت الربط.

**المطلوب منك ملفين بس:**
- `schema.sql`: إنشاء الـ 8 جداول.
- `seed.sql`: بيانات تجريبية (تصنيفات، مهارات، مستخدمين، طلبات، رسايل، تقييمات، بلاغات)، عشان الموقع يبان شغال في العرض.

**إزاي؟**
1. ارفعي الملف ده للـ AI بتاعك، ومعاه أي ملفات SQL عملتيها.
2. قوليله: "ابدأ بالخطوة 1 في القسم الأخير". هيطلعلك جدول بالمطابق والمختلف والناقص.
3. بعدها يطلعلك الملفين النهائيين.

**أهم 3 قواعد:**
- **MySQL 8** مش XAMPP، لأن XAMPP فيه MariaDB.
- SQL عادي من غير ORM.
- من غير triggers أو procedures، لأن الاستضافة المجانية (TiDB) مبتدعمهاش.

لو حابة تغيّري أي اسم أو تضيفي جدول، اكتبيه كاقتراح وابعتيه لعماد الأول.

</div>

# Skill Swap — Database Handoff (for Marwa and her AI assistant)

**Read this whole file before writing or changing any SQL.** It is the single source of truth for the database part of the project. It was written from the backend code that already exists and runs, so the names, types and values below are not suggestions: the backend queries them exactly as written.

---

## 1. Project context

**Skill Swap** is a university project (Web Applications 2321304, Dr. Hayam Al-Nsour, Aqaba University of Technology). It is a free skill-exchange platform:

1. Each user lists skills they **offer** (can teach, with a level) and skills they **want** (to learn).
2. The site finds **mutual matches**: they teach something I want **and** I teach something they want.
3. A user sends a **swap request**. The receiver can accept or reject it, and the sender can cancel it while it is pending.
4. Once a request is accepted, the two users get a **real-time chat**.
5. When both confirm the swap is done, each one **rates** the other (1–5 stars + comment).
6. Users can **report** abusive users or messages.
7. A user-typed custom skill is **moderated** (blocklist → AI → admin review) so illegal or unethical skills can't be added.
8. An **admin** manages categories and skills, reviews pending skills and reports, and can suspend users.

| Person | Role |
|---|---|
| Heda'a | Frontend (HTML/CSS/JS) |
| Emad | Backend (Node.js 22 + Express 5), integration and deployment |
| **Marwa** | **Database (MySQL 8) + matching/search queries** |

**How integration works (done 2026-12-08):** Marwa delivered `database/schema.sql`, `seed_reference.sql` (catalog) and `seed_demo.sql` (demo data) instead of one `seed.sql`. `npm run db:setup` runs them in that order (`--no-demo` skips the demo). The backend works with no code changes. See `database/README.md`.

### Out of scope: do NOT add tables or columns for these

- Email verification or password reset tokens, social login.
- Payments, points or credits.
- Group swaps, scheduling or calendars, sessions or bookings.
- Chat attachments, message edits or deletes, conversations separate from swaps (a chat **is** a swap's messages).
- Followers or friends, posts, profile comments, notifications table (live notifications are not stored).
- Login sessions table (auth is a stateless JWT cookie), audit logs, multi-language translation tables.

---

## 2. Non-negotiable technical rules

| Rule | Why |
|---|---|
| **MySQL 8** locally (MySQL Community Server). **Not XAMPP**: XAMPP ships MariaDB, which behaves differently | Production runs on **TiDB Cloud Starter** (free, MySQL 8 compatible) |
| **Plain SQL files**. No ORM, no migrations framework, no GUI-only changes | The backend uses raw SQL with `mysql2` |
| `snake_case` names exactly as in section 3 | The backend reads these column names |
| `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` on every table | Arabic text + emoji, case-insensitive comparisons |
| **Do not** put `CREATE DATABASE` or `USE ...` in the files | The setup script creates and selects the DB from `.env` |
| `schema.sql` must be **re-runnable**: start with `SET FOREIGN_KEY_CHECKS = 0;`, then `DROP TABLE IF EXISTS ...` for every table, then the `CREATE TABLE`s, then `SET FOREIGN_KEY_CHECKS = 1;` | Running setup twice must not fail |
| **No** triggers, stored procedures, functions, events, or `DELIMITER` | TiDB Cloud doesn't support them, and the setup script can't run `DELIMITER` |
| **No** `FULLTEXT` or spatial indexes | Not available on TiDB's free tier |
| `CHECK` constraints are allowed but **not relied on** | TiDB may ignore them; the backend validates everything anyway |
| Store times as `DATETIME` in **UTC** (`CURRENT_TIMESTAMP`) | The backend connection uses UTC (`timezone: 'Z'`) |

---

## 3. Required schema (exact)

Every `id` is `BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY`, and every foreign key column is `BIGINT UNSIGNED`.

### 3.1 `users`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| name | VARCHAR(80) | NOT NULL |
| email | VARCHAR(255) | NOT NULL, **UNIQUE** (stored lowercase by the backend) |
| password_hash | VARCHAR(255) | NOT NULL (bcrypt) |
| role | ENUM('user','admin') | NOT NULL DEFAULT 'user' |
| status | ENUM('active','suspended') | NOT NULL DEFAULT 'active' |
| bio | VARCHAR(500) | NULL |
| city | VARCHAR(80) | NULL |
| learning_mode | ENUM('online','in_person','both') | NOT NULL DEFAULT 'both' |
| avatar_url | VARCHAR(500) | NULL |
| avatar_public_id | VARCHAR(255) | NULL |
| rating_avg | DECIMAL(3,2) | NOT NULL DEFAULT 0 |
| rating_count | INT UNSIGNED | NOT NULL DEFAULT 0 |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |
| updated_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP **ON UPDATE CURRENT_TIMESTAMP** |

Index: `INDEX (city)`.

### 3.2 `categories`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| name | VARCHAR(60) | NOT NULL, **UNIQUE** |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |

### 3.3 `skills`

This table is the catalog **and** the moderation cache: one row per distinct normalized name.

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| name | VARCHAR(80) | NOT NULL (display name) |
| name_normalized | VARCHAR(80) | NOT NULL, **UNIQUE** (see 3.10) |
| category_id | FK → categories(id) **ON DELETE RESTRICT** | NULL |
| status | ENUM('approved','pending','rejected') | NOT NULL DEFAULT 'pending' |
| moderation_source | ENUM('seed','blocklist','ai','admin') | **NULL allowed** (pending rows nobody has decided yet) |
| rejection_reason | VARCHAR(255) | NULL |
| created_by | FK → users(id) **ON DELETE SET NULL** | NULL (NULL for seed skills) |
| reviewed_by | FK → users(id) **ON DELETE SET NULL** | NULL |
| reviewed_at | DATETIME | NULL |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |

Index: `INDEX (status, category_id)`.

### 3.4 `user_skills`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| user_id | FK → users(id) **ON DELETE CASCADE** | NOT NULL |
| skill_id | FK → skills(id) **ON DELETE RESTRICT** | NOT NULL |
| type | ENUM('offer','want') | NOT NULL |
| level | ENUM('beginner','intermediate','expert') | NULL (set for offers, NULL for wants) |
| description | VARCHAR(300) | NULL |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |

Constraints: **`UNIQUE (user_id, skill_id, type)`**, `INDEX (skill_id, type)`, `INDEX (user_id, type)`.

### 3.5 `swap_requests`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| sender_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| receiver_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| offered_skill_id | FK → skills(id) ON DELETE RESTRICT | NOT NULL (the **sender** teaches this) |
| requested_skill_id | FK → skills(id) ON DELETE RESTRICT | NOT NULL (the **receiver** teaches this) |
| message | VARCHAR(500) | NULL |
| status | ENUM('pending','accepted','rejected','cancelled','completed') | NOT NULL DEFAULT 'pending' |
| sender_completed | BOOLEAN | NOT NULL DEFAULT FALSE |
| receiver_completed | BOOLEAN | NOT NULL DEFAULT FALSE |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |
| responded_at | DATETIME | NULL |
| completed_at | DATETIME | NULL |

Indexes: `INDEX (sender_id, status)`, `INDEX (receiver_id, status)`.

"Only one pending request per pair" is enforced by the backend, **not** by a constraint. Don't add one.

### 3.6 `messages`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | (also the chat cursor) |
| swap_id | FK → swap_requests(id) ON DELETE CASCADE | NOT NULL |
| sender_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| body | VARCHAR(2000) | NOT NULL |
| read_at | DATETIME | NULL |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |

Index: **`INDEX (swap_id, id)`**.

### 3.7 `ratings`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| swap_id | FK → swap_requests(id) ON DELETE CASCADE | NOT NULL |
| rater_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| ratee_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| stars | TINYINT UNSIGNED | NOT NULL (1–5, checked by the backend) |
| comment | VARCHAR(500) | NULL |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |

Constraints: **`UNIQUE (swap_id, rater_id)`** (one rating per side), `INDEX (ratee_id, created_at)`.

### 3.8 `reports`

| Column | Type | Null / Default |
|---|---|---|
| id | BIGINT UNSIGNED AI PK | |
| reporter_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| reported_user_id | FK → users(id) ON DELETE CASCADE | NOT NULL |
| message_id | FK → messages(id) **ON DELETE SET NULL** | NULL |
| reason | VARCHAR(500) | NOT NULL |
| status | ENUM('open','resolved','dismissed') | NOT NULL DEFAULT 'open' |
| resolved_by | FK → users(id) ON DELETE SET NULL | NULL |
| resolved_at | DATETIME | NULL |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP |

Indexes: `INDEX (status, created_at)`, `INDEX (reporter_id, reported_user_id, status)`.

### 3.9 Relationships (for the ER diagram in the report)

```mermaid
erDiagram
    users ||--o{ user_skills : has
    skills ||--o{ user_skills : "listed in"
    categories |o--o{ skills : groups
    users |o--o{ skills : "created (custom)"
    users ||--o{ swap_requests : "sends / receives"
    skills ||--o{ swap_requests : "offered / requested"
    swap_requests ||--o{ messages : contains
    swap_requests ||--o{ ratings : "rated in"
    users ||--o{ ratings : "gives / gets"
    users ||--o{ reports : "files / is reported"
    messages |o--o{ reports : "may reference"
```

### 3.10 `name_normalized`: must match the backend exactly

The backend computes `normalize(name)` in JavaScript and searches `skills.name_normalized` with it. If a seed row has a different value, that skill can't be found and gets duplicated. The rule:

1. Lowercase.
2. Remove Arabic diacritics (tashkeel) and tatweel `ـ`.
3. `أ إ آ ٱ` → `ا`, `ى` → `ي`, `ة` → `ه`.
4. Remove every character that isn't a letter, digit, space, `+` or `#` (so `.` `-` `/` disappear).
5. Collapse repeated spaces and trim.

| name | name_normalized |
|---|---|
| `Node.js` | `nodejs` |
| `C++` | `c++` |
| `C#` | `c#` |
| `Public Speaking` | `public speaking` |
| `الخط العربي` | `الخط العربي` |
| `اللغة الإنجليزية` | `اللغه الانجليزيه` |

Check any value with the real function (from the `backend/` folder):

```
node -e "console.log(require('./src/moderation/normalize').normalize('Node.js'))"
```

Seed skill names may only use letters, digits, spaces and `+ # . -` (no `/`, `&` or parentheses), the same rule users get.

---

## 4. Seed data (`database/seed.sql`)

Purpose: the site must look alive in the demo, and every feature must be testable right after `npm run db:setup`.

1. **Categories (~10):** Programming, Languages, Design, Music, Business, Academic, Sports and Fitness, Cooking, Crafts, Personal Development.
2. **Skills (~60):** `status = 'approved'`, `moderation_source = 'seed'`, `created_by = NULL`, with a correct `name_normalized`. Mostly English names plus some Arabic-specific ones (e.g. `الخط العربي`, `تجويد القرآن`, `اللغة العربية`). **No duplicate `name_normalized`.**
3. **Demo users (6–10):**
   - Emails like `sara@demo.test`, all `role = 'user'`, `status = 'active'`, real-looking Jordanian cities (Amman, Irbid, Aqaba, Zarqa...) and different `learning_mode`s.
   - All use the demo password **`Demo1234`** (a seed fixture for this app only). Its bcrypt hash, which the backend's login verifies:

     ```
     $2b$10$bgL4sieBNOWGpO.yYjLcsO/tw529Fd4CwfmRFdYYz0fIgsnMWyv8m
     ```
4. **user_skills that create matches:** at least 3 mutual pairs. Example: Sara offers Python and wants Guitar; Omar offers Guitar and wants Python. Offers must have a `level`; wants have `level = NULL`.
5. **A few swaps in every status** (`pending`, `accepted`, `completed`, `rejected`, `cancelled`):
   - `responded_at` set for anything not pending.
   - Both `*_completed` flags TRUE and `completed_at` set for completed ones.
   - The skills must be real offers of the right person.
6. **Some messages** inside the accepted and completed swaps.
7. **Ratings** only on completed swaps, then **end the file with** a statement that recomputes the cached averages:

   ```sql
   UPDATE users u SET
     rating_avg   = (SELECT COALESCE(ROUND(AVG(stars), 2), 0) FROM ratings r WHERE r.ratee_id = u.id),
     rating_count = (SELECT COUNT(*) FROM ratings r WHERE r.ratee_id = u.id);
   ```
8. **Data for the admin dashboard demo**, so it isn't empty:
   - **2–3 pending custom skills:**
     - `status = 'pending'`, `moderation_source = NULL`, `created_by` = a demo user, a category set.
     - Each one also attached to its creator in `user_skills`.
     - Use borderline names such as `Lock picking` or `Ethical hacking`.
   - **1 rejected custom skill:** `status = 'rejected'`, `moderation_source = 'blocklist'`, with a short Arabic `rejection_reason`, e.g. `هذه المهارة مخالفة لسياسة المنصة`. Not attached to anyone.
   - **Reports:** 2 `open` (one about a user, one with `message_id` pointing to a real message **sent by the reported user**) and 1 `resolved` (with `resolved_at` set and `resolved_by = NULL`, since the admin is created later).
   - **1 suspended demo user** (`status = 'suspended'`), to show the suspend feature.
9. **Do not create the admin in `seed.sql`.** It is created by `npm run seed:admin` from private `.env` values, so no real password is committed.
10. Insert with explicit ids **or** in a fixed order, so foreign keys always point to the right rows when the file is re-run on an empty database.

---

## 5. Queries the backend already runs

These already exist in `backend/src/repositories/`. Your indexes must support them; you may propose faster versions.

| File | What it does |
|---|---|
| `match.repository.js` (**yours to review**) | Mutual matches: my `want` = their `offer` **and** their `want` = my `offer`. Approved skills only, active users only, not myself. Ordered by number of exchanged skills, then `rating_avg` |
| `search.repository.js` (**yours to review**) | Users who `offer` an approved skill whose `name_normalized LIKE %q%`, with filters on category, city, learning mode (`online` also matches `both`) and level. Sort by rating or newest, with `LIMIT`/`OFFSET` and a `COUNT(*)` |
| `skill.repository.js` | Autocomplete on `name_normalized LIKE`, lookup by `name_normalized`, insert custom skill |
| `swap.repository.js` | Swaps by sender/receiver + status; `SELECT ... FOR UPDATE` on `users` rows; conditional `UPDATE ... WHERE status = 'pending'` |
| `message.repository.js` | Chat pages by `swap_id` with `id > ?` / `id < ?` cursors |
| `rating.repository.js` | Insert rating + recompute `users.rating_avg` / `rating_count` |
| `report.repository.js` | Insert report, check for an open duplicate |

If you rewrite the match or search SQL, **keep the same function names, parameters and returned object shapes** (documented in comments at the top of each function). Send the new file to Emad.

---

## 6. Deployment database (TiDB Cloud Starter, free)

1. Sign up at tidbcloud.com (free Starter plan, no card) and create a cluster.
2. Connect info: host, **port 4000**, user (it has a prefix like `xxxx.root`), password. TLS is required.
3. Send these to **Emad privately** (never in GitHub or the group chat). He puts them in the Render environment and in a git-ignored `backend/.env.production`, then runs `npm run db:setup:prod` to load `schema.sql` + `seed.sql` into TiDB.

---

## 7. Deliverables checklist

- [ ] `database/schema.sql`: 8 tables exactly as in section 3, re-runnable, no `CREATE DATABASE`/`USE`.
- [ ] `database/seed.sql`: categories, ~60 skills, demo users, matching user_skills, swaps in all statuses, messages, ratings, recompute statement, admin demo data (pending/rejected skills, reports, one suspended user).
- [ ] Both run cleanly on a **fresh** local MySQL 8 database, **twice in a row**.
- [ ] `database/README.md`: how to run, the demo accounts and password, short ER explanation.
- [ ] ER diagram image for the report (Stage 2 "Tables / Collections" table: name, main fields, relations).
- [ ] Optional: review/optimize the match and search queries (section 5).

---

## 8. Instructions for the AI assistant

1. **First, produce a gap report.** Compare Marwa's existing SQL (schema, seed, queries) with sections 2–4. For every table and column, give one line: ✅ matches / ⚠️ differs (what and how) / ❌ missing. Also list anything she has that isn't in this spec. **Don't change anything yet.**
2. Then produce corrected `schema.sql` and `seed.sql` that satisfy section 7, keeping her work where it already matches.
3. **Never rename a table, column or enum value, or change a type, on your own.** If you think something should be different (an extra table or column, a better type), add it to a **"Proposals for Emad"** list at the end with the reason. The backend breaks otherwise.
4. Verify by running both files on an empty MySQL 8 database (twice), and by checking a few `name_normalized` values with the command in 3.10.
5. Keep explanations short and simple; Marwa will present this part in the oral defense.

