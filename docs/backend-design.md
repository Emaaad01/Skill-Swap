# Skill Swap — Backend Design

| | |
|---|---|
| **Project** | Skill Swap – Skill Exchange Platform (Web Applications 2321304, Dr. Hayam Al-Nsour) |
| **Backend owner** | Emadeldin Ahmed Aboelmaged |
| **Database & matching owner** | Marwa Ahmed Al-Shami |
| **Frontend owner** | Heda'a Khaled Amro |
| **Status** | Draft v1 — agreed decisions, open to change by team discussion |
| **Arabic summary** | [backend-design.ar.md](backend-design.ar.md) |
| **Team handoffs** | [handoff-database.md](handoff-database.md) (Marwa), [handoff-frontend.md](handoff-frontend.md) (Heda'a): self-contained briefs that match the implemented backend |

---

## 1. Goals and scope

Skill Swap lets people exchange skills for free: each user lists the skills they **offer** (can teach) and the skills they **want** (to learn). The platform finds **mutual matches** (I teach you X, you teach me Y), lets users send swap requests, chat after a request is accepted, and rate each other once the swap is done.

### In scope (MVP)

1. Register, login, logout (JWT in httpOnly cookie).
2. Profile: name, bio, city, learning mode, avatar image.
3. Skills catalog (categories + popular skills) and adding custom skills, with **moderation** (blocklist → AI → admin review).
4. My skills: add / edit / delete offered and wanted skills.
5. Search users by skill with filters, sort, and pagination.
6. Mutual matching.
7. Swap requests: send, accept, reject, cancel, complete.
8. Real-time chat (Socket.IO) between the two users of an accepted swap.
9. Ratings (1–5 stars + comment) after a completed swap.
10. Reports (user / message) for abuse.
11. Admin: categories & skills CRUD, pending skills review, reports, suspend users, stats.

### Out of scope (for now)

- Email verification and password reset (needs an email service; "forgot password" is the first candidate if time allows).
- Group swaps, calendar/scheduling, payments, push notifications, AI moderation of chat messages (reports cover chat abuse).

### Hard constraint

**Everything must be free ($0, no credit card).** Every service in this document was checked against that on 2026-12-06.

---

## 2. Decision log

| # | Topic | Decision |
|---|---|---|
| D1 | Features | Core + avatar + ratings + real-time chat; email flows out of scope |
| D2 | Serving | One Express server serves the frontend (static files) **and** the API on the same origin → no CORS, one deploy |
| D3 | Skills model | Shared catalog (categories + popular skills) + users may add custom skills, which go through moderation |
| D4 | Matching | **Mutual** only: they offer something I want **and** I offer something they want. Skills need not be similar |
| D5 | Roles | `user` and `admin` |
| D6 | DB access | MySQL 8 (not MariaDB); raw SQL with `mysql2` (promise pool, parameterized queries). No ORM; `snake_case` names; `utf8mb4` |
| D7 | Language | Plain JavaScript, Node.js 22 LTS, CommonJS (`require`) |
| D8 | Deployment | Local first, then live on free hosting: Render (app) + TiDB Cloud Starter (MySQL-compatible) + Cloudinary (images) |
| D9 | Docs | English design doc + Arabic summary |
| D10 | Hosting | Render free web service; backup: Railway Free |
| D11 | Chat | Socket.IO; message saved to DB **before** it is emitted; chat only inside an accepted/completed swap |
| D12 | Moderation | Blocklist → Gemini classifier → admin review; applied to custom skill names and bios; chat handled by reports |
| D13 | Auth | JWT in httpOnly cookie (7 days), passwords hashed with `bcryptjs` |
| D14 | Swap lifecycle | `pending → accepted / rejected / cancelled`, `accepted → completed` when **both** confirm; one pending request per pair |
| D15 | Ratings | One rating per user per completed swap, 1–5 stars + optional comment; average shown on profile |
| D16 | Profile | name, email, password, bio, avatar, city (optional), learning mode; offered skills have a level |
| D17 | Search | by skill name; filter by category, city, mode, level; sort by rating / newest; 12 per page |
| D18 | Admin | categories/skills CRUD, pending skills review, reports, suspend users, stats; first admin created by seed script |
| D19 | Email flows | Postponed |
| D20 | API style | REST under `/api`, uniform JSON envelope, `express-validator` |
| D21 | Repo | Monorepo `frontend/ backend/ database/ docs/`; feature branches + pull requests |
| D22 | Testing | Postman collection + Jest/Supertest for the critical flows |

---

## 3. Architecture

```mermaid
flowchart LR
    B["Browser<br/>HTML / CSS / JS<br/>+ socket.io client"]

    subgraph Render["Render (free web service)"]
        direction TB
        S["Express 5 app"]
        ST["Static files<br/>frontend/"]
        API["REST API<br/>/api/*"]
        IO["Socket.IO<br/>/socket.io"]
        S --- ST
        S --- API
        S --- IO
    end

    DB[("TiDB Cloud Starter<br/>MySQL-compatible")]
    CL["Cloudinary<br/>avatars"]
    GM["Gemini API<br/>skill / bio moderation"]

    B -- "HTTPS (pages, fetch)" --> S
    B <-- "WebSocket" --> IO
    API -- "mysql2 + TLS" --> DB
    IO -- "mysql2 + TLS" --> DB
    API -- "upload_stream" --> CL
    API -- "classify text" --> GM
```

**Local development:** the same app runs on `http://localhost:3000` against a local **MySQL 8** (MySQL Community Server). Not XAMPP: it ships MariaDB, which differs from the MySQL 8 / TiDB used in production. Cloudinary and Gemini keys are optional locally: without them, avatar upload returns `503` and moderation falls back to *blocklist + pending for admin review*.

### Backend layers

```
request → route → middlewares (auth, validate, upload) → controller → service → repository → mysql2 pool
```

| Layer | Responsibility | Rule |
|---|---|---|
| **routes/** | URL + HTTP method → middlewares + controller | No logic |
| **middlewares/** | `requireAuth`, `requireAdmin`, `validate`, `upload`, `errorHandler`, rate limits | Reusable |
| **validators/** | `express-validator` chains per endpoint | Shape/format only |
| **controllers/** | Read `req`, call a service, send the response | No SQL, no business rules |
| **services/** | Business rules (who may accept a swap, moderation, rating math), transactions | No `req`/`res` |
| **repositories/** | SQL only, parameterized, returns plain objects | One file per table/feature |
| **socket/** | Socket.IO auth + event handlers, reusing services | Same rules as REST |

**Ownership boundary:** Marwa owns `database/` (schema, seed, indexes) and the SQL in `match.repository.js` and `search.repository.js`. Emad owns everything else in `backend/`. Repository function signatures (section 7) are the contract between the two; either can help the other.

---

## 4. Tech stack

| Concern | Package | Why |
|---|---|---|
| HTTP server | `express@5` | Async errors reach the error handler automatically |
| MySQL driver | `mysql2` | Promise pool, prepared statements, works with TiDB |
| Auth | `jsonwebtoken`, `bcryptjs`, `cookie-parser` | `bcryptjs` is pure JS → no native build issues on Windows |
| Validation | `express-validator` | Standard for Express |
| Uploads | `multer` (memory storage) + `cloudinary` | Render's disk is wiped on restart |
| Real-time | `socket.io` | Rooms, acks, auto-reconnect |
| Moderation | `@google/genai` | Gemini free tier, JSON output |
| Security | `helmet`, `express-rate-limit` | Headers, brute-force protection |
| Logging | `morgan` | Request log |
| Config | `dotenv` | `.env` locally, Render env vars in production |
| Dev | `node --watch` (built in) | No nodemon needed |
| Tests | `jest`, `supertest` | API tests |

---

## 5. Repository layout

```
Skill-Swap/
├── frontend/                 # Heda'a — served as static files by Express
│   ├── index.html
│   ├── css/ js/ assets/
│   └── admin/
├── backend/                  # Emad
│   ├── package.json
│   ├── .env.example
│   ├── src/
│   │   ├── server.js         # creates http server, attaches Socket.IO, listens
│   │   ├── app.js            # express app: middlewares, static, routes, error handler
│   │   ├── config/
│   │   │   ├── env.js        # reads + validates env vars
│   │   │   ├── db.js         # mysql2 pool
│   │   │   └── cloudinary.js
│   │   ├── routes/           # auth, me, users, catalog, search, matches, swaps, reports, admin
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── validators/
│   │   ├── middlewares/
│   │   ├── moderation/       # normalize.js, blocklist.js, gemini.js, index.js
│   │   ├── socket/           # index.js (auth), chat.handlers.js
│   │   └── utils/            # AppError, asyncPaginate, sanitize helpers
│   └── tests/
├── database/                 # Marwa
│   ├── schema.sql            # the 8 tables (drops them first)
│   ├── seed_reference.sql    # 10 categories + 64 approved skills (permanent)
│   ├── seed_demo.sql         # demo users, swaps, chats, ratings, reports (@demo.test)
│   ├── clear_demo.sql        # removes the demo, keeps the catalog and real accounts
│   ├── verify*.sql           # checks to run after setup
│   ├── queries/, diagrams/   # reference SQL and the ER diagram
│   └── README.md
└── docs/
    ├── backend-design.md
    ├── backend-design.ar.md
    └── postman/SkillSwap.postman_collection.json
```

`app.js` serves the frontend with `express.static(path.join(__dirname, '../../frontend'))`, so integrating the three parts is just merging the folders.

**Git workflow:** `main` is always runnable. Each person works on `feature/<name>-<topic>` and opens a pull request; another team member reviews before merge. Never commit `.env`.

---

## 6. Data model

> **Initial proposal.** The database is Marwa's: she may change any table, column, or the matching approach. Only three things are fixed so the backend can connect: **MySQL 8**, **raw SQL (no ORM)**, **`snake_case` names + `utf8mb4`**. Schema changes go through a pull request on `database/schema.sql` so the backend can follow.

```mermaid
erDiagram
    users ||--o{ user_skills : has
    skills ||--o{ user_skills : "listed in"
    categories ||--o{ skills : groups
    users ||--o{ skills : "created (custom)"
    users ||--o{ swap_requests : sends
    users ||--o{ swap_requests : receives
    swap_requests ||--o{ messages : contains
    swap_requests ||--o{ ratings : "rated in"
    users ||--o{ ratings : "gives / gets"
    users ||--o{ reports : "files / is reported"
    messages |o--o{ reports : "may reference"
```

All tables: `InnoDB`, `utf8mb4` / `utf8mb4_unicode_ci` (Arabic + emoji), `id BIGINT UNSIGNED AUTO_INCREMENT`, `created_at DATETIME DEFAULT CURRENT_TIMESTAMP`. TiDB may not enforce `CHECK` constraints, so **every rule is also enforced in the service layer**.

### users

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| name | VARCHAR(80) NOT NULL | |
| email | VARCHAR(255) NOT NULL UNIQUE | stored lowercase |
| password_hash | VARCHAR(255) NOT NULL | bcrypt, cost 10 |
| role | ENUM('user','admin') DEFAULT 'user' | |
| status | ENUM('active','suspended') DEFAULT 'active' | |
| bio | VARCHAR(500) NULL | moderated |
| city | VARCHAR(80) NULL | |
| learning_mode | ENUM('online','in_person','both') DEFAULT 'both' | |
| avatar_url | VARCHAR(500) NULL | Cloudinary `secure_url` |
| avatar_public_id | VARCHAR(255) NULL | to delete the old image |
| rating_avg | DECIMAL(3,2) DEFAULT 0 | updated in the rating transaction |
| rating_count | INT UNSIGNED DEFAULT 0 | |
| created_at, updated_at | DATETIME | |

### categories

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| name | VARCHAR(60) NOT NULL UNIQUE | e.g. Programming, Languages, Music |

### skills

The catalog **and** the moderation cache: the same normalized name is checked only once.

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| name | VARCHAR(80) NOT NULL | display name |
| name_normalized | VARCHAR(80) NOT NULL UNIQUE | see 9.1 |
| category_id | BIGINT NULL FK → categories | |
| status | ENUM('approved','pending','rejected') | seed skills are `approved` |
| moderation_source | ENUM('seed','blocklist','ai','admin') | who decided |
| rejection_reason | VARCHAR(255) NULL | shown to the user |
| created_by | BIGINT NULL FK → users | NULL for seed skills |
| reviewed_by | BIGINT NULL FK → users | admin |
| reviewed_at | DATETIME NULL | |

### user_skills

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| user_id | FK → users ON DELETE CASCADE | |
| skill_id | FK → skills | |
| type | ENUM('offer','want') | |
| level | ENUM('beginner','intermediate','expert') NULL | required when `type='offer'` |
| description | VARCHAR(300) NULL | |
| | UNIQUE(user_id, skill_id, type) | |
| | INDEX(skill_id, type) | for matching/search |

A user may attach a `pending` skill; it stays visible only on their own profile until approved.

### swap_requests

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| sender_id | FK → users | |
| receiver_id | FK → users | |
| offered_skill_id | FK → skills | sender teaches this to receiver |
| requested_skill_id | FK → skills | receiver teaches this to sender |
| message | VARCHAR(500) NULL | |
| status | ENUM('pending','accepted','rejected','cancelled','completed') DEFAULT 'pending' | |
| sender_completed | BOOLEAN DEFAULT FALSE | |
| receiver_completed | BOOLEAN DEFAULT FALSE | |
| responded_at | DATETIME NULL | |
| completed_at | DATETIME NULL | |
| | INDEX(receiver_id, status), INDEX(sender_id, status) | |

### messages

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | used as cursor |
| swap_id | FK → swap_requests ON DELETE CASCADE | |
| sender_id | FK → users | |
| body | VARCHAR(2000) NOT NULL | |
| read_at | DATETIME NULL | |
| | INDEX(swap_id, id) | |

### ratings

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| swap_id | FK → swap_requests | |
| rater_id | FK → users | |
| ratee_id | FK → users | |
| stars | TINYINT NOT NULL | 1–5 |
| comment | VARCHAR(500) NULL | |
| | UNIQUE(swap_id, rater_id) | one rating per side |

### reports

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| reporter_id | FK → users | |
| reported_user_id | FK → users | |
| message_id | FK → messages NULL | when reporting a chat message |
| reason | VARCHAR(500) NOT NULL | |
| status | ENUM('open','resolved','dismissed') DEFAULT 'open' | |
| resolved_by | FK → users NULL | |
| resolved_at | DATETIME NULL | |

### Seed data (`database/seed_reference.sql` + `database/seed_demo.sql`)

- ~10 categories and ~60 popular approved skills (English + Arabic names).
- One admin user (password hash generated by `npm run seed:admin` in `backend/` so no plaintext password is committed).
- 6–10 demo users with skills that produce matches, for the presentation.

---

## 7. Repository contracts (Emad ⇄ Marwa)

> Proposal to agree on together; the query below is a reference only, Marwa writes the final version.

```js
// match.repository.js  (Marwa)
findMutualMatches(userId, { limit, offset })
// → [{ id, name, avatarUrl, city, learningMode, ratingAvg, ratingCount,
//      theyTeachMe: [{ skillId, name, level }], iTeachThem: [{ skillId, name }], score }]
countMutualMatches(userId)

// search.repository.js  (Marwa)
searchUsersBySkill({ q, categoryId, city, mode, level, sort, limit, offset, excludeUserId })
// → { rows: [{ id, name, avatarUrl, city, learningMode, ratingAvg, skill: { id, name, level } }], total }
```

Everything else (`user.repository`, `skill.repository`, `swap.repository`, `message.repository`, `rating.repository`, `report.repository`) is Emad's.

### Mutual matching query (reference)

```sql
SELECT u.id, u.name, u.avatar_url, u.city, u.learning_mode, u.rating_avg, u.rating_count,
       COUNT(DISTINCT they_teach.skill_id) AS they_teach_count,
       COUNT(DISTINCT i_teach.skill_id)    AS i_teach_count
FROM user_skills my_want
JOIN user_skills they_teach ON they_teach.skill_id = my_want.skill_id AND they_teach.type = 'offer'
JOIN users u               ON u.id = they_teach.user_id
JOIN user_skills their_want ON their_want.user_id = u.id AND their_want.type = 'want'
JOIN user_skills i_teach    ON i_teach.user_id = my_want.user_id AND i_teach.type = 'offer'
                           AND i_teach.skill_id = their_want.skill_id
JOIN skills s1 ON s1.id = they_teach.skill_id AND s1.status = 'approved'
JOIN skills s2 ON s2.id = i_teach.skill_id    AND s2.status = 'approved'
WHERE my_want.user_id = ? AND my_want.type = 'want'
  AND u.id <> ? AND u.status = 'active'
GROUP BY u.id
ORDER BY (they_teach_count + i_teach_count) DESC, u.rating_avg DESC, u.id
LIMIT ? OFFSET ?;
```

A second query loads the skill names for the returned user ids (`WHERE user_id IN (...)`) to build `theyTeachMe` / `iTeachThem`.

---

## 8. Authentication and authorization

### Flow

1. **Register** `POST /api/auth/register` → validate → reject duplicate email (`409`) → `bcrypt.hash(password, 10)` → insert → issue cookie → `201`.
2. **Login** `POST /api/auth/login` → find by email → `bcrypt.compare` → reject suspended (`403 ACCOUNT_SUSPENDED`) → issue cookie. Wrong email and wrong password return the **same** `401` message.
3. **Logout** `POST /api/auth/logout` → clear cookie → `204`.

### Token

- JWT payload: `{ sub: userId, role }`, signed with `JWT_SECRET` (HS256), expires in 7 days.
- Cookie `token`: `httpOnly`, `sameSite: 'lax'`, `secure: true` in production, `maxAge: 7d`, `path: '/'`.
- `app.set('trust proxy', 1)` on Render so secure cookies and rate limiting see the real client.

### Middlewares

- `requireAuth`: verify JWT → **load the user from DB** (so suspension and role changes apply immediately) → `req.user`. Missing/invalid → `401`; suspended → `403`.
- `requireAdmin`: `req.user.role === 'admin'` else `403`.
- Ownership checks live in services (e.g. only the receiver can accept a swap).

### Password rules

8–72 characters (bcrypt limit), at least one letter and one digit.

### CSRF

Same-origin app + `sameSite=lax` cookie + API accepts **JSON only** for state-changing routes (except the avatar multipart route), so cross-site forms can't act as the user.

---

## 9. Content moderation

Applies to **custom skill names** and **user bios**. Seed skills are pre-approved. Chat is not AI-moderated; users report abuse.

```mermaid
flowchart TD
    A["User submits skill name"] --> N["Normalize"]
    N --> E{"Exists in skills table?"}
    E -- approved --> OK["Attach to user"]
    E -- rejected --> R["422 SKILL_REJECTED + reason"]
    E -- pending --> P["Attach as pending (visible to owner only)"]
    E -- no --> BL{"Blocklist hit?"}
    BL -- yes --> SR["Save as rejected (source=blocklist)"] --> R
    BL -- no --> AI{"Gemini verdict"}
    AI -- allow --> SA["Save as approved (source=ai)"] --> OK
    AI -- block --> SB["Save as rejected (source=ai)"] --> R
    AI -- "review / error / timeout" --> SP["Save as pending"] --> P
    P -. admin approves/rejects .-> ADM["status updated (source=admin)"]
```

### 9.1 Normalization

trim → collapse spaces → lowercase → strip Arabic diacritics (tashkeel) and tatweel → unify `أ إ آ` → `ا`, `ى` → `ي`, `ة` → `ه` → remove punctuation. The result is `name_normalized`.

### 9.2 Blocklist

`backend/src/moderation/blocklist.js`: an array of normalized Arabic and English terms (drugs, weapons, forgery, fraud, account hacking, gambling, explicit content…). Match by whole word or substring of the normalized text. Free, instant, works offline.

### 9.3 Gemini classifier

- SDK `@google/genai`, model from `GEMINI_MODEL` (default a free-tier Flash-Lite model), JSON output, 5-second timeout.
- **Only the text is sent**: never user ids, emails, or names (the free tier may use prompts to improve Google's products).
- Prompt (system):

  > You moderate a free skill-exchange platform for university students in Jordan. Decide whether teaching the given skill is legal and ethical, considering Jordanian law and Islamic values. Reply with JSON: `{"verdict":"allow"|"block"|"review","reason":"<short English reason>","reason_ar":"<short Arabic reason>"}`. Use "review" when unsure (e.g. lock picking, ethical hacking).

- `allow` → approved; `block` → rejected with `reason_ar`/`reason`; `review`, invalid JSON, rate limit, or timeout → pending.
- If `GEMINI_API_KEY` is missing, step 2 is skipped (everything not blocked becomes pending).

### 9.4 Bios

Same blocklist + Gemini check on profile update. `block` → `422` with reason, profile not saved. `review` or API failure → saved (fail-open); abuse is handled by reports.

---

## 10. REST API

Base path `/api`. JSON in/out. Authentication via the `token` cookie (sent automatically by the browser on the same origin).

### 10.1 Response envelope

```jsonc
// success (single)
{ "data": { ... } }
// success (list)
{ "data": [ ... ], "meta": { "page": 1, "limit": 12, "total": 57 } }
// error
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid input", "details": [ { "field": "email", "message": "Must be a valid email" } ] } }
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `BAD_REQUEST` | malformed JSON, invalid action |
| 401 | `UNAUTHENTICATED` | no/invalid token, wrong credentials |
| 403 | `FORBIDDEN` / `ACCOUNT_SUSPENDED` | not owner / not admin / suspended |
| 404 | `NOT_FOUND` | |
| 409 | `CONFLICT` | duplicate email, duplicate pending request, already rated, wrong state transition |
| 413 | `FILE_TOO_LARGE` | avatar > 2 MB |
| 422 | `VALIDATION_ERROR` / `SKILL_REJECTED` / `CONTENT_REJECTED` | |
| 429 | `RATE_LIMITED` | |
| 500 | `INTERNAL` | never leaks stack traces in production |
| 503 | `SERVICE_UNAVAILABLE` | Cloudinary not configured / down |

Pagination: `?page=1&limit=12` (limit max 50). JSON fields are **camelCase**; DB columns are snake_case; repositories map between them.

### 10.2 Endpoints

> The exact response shapes for P7/P8 (public profile, ratings, reports, admin, and the swap's `iRated` field) are fixed in [handoff-frontend.md](handoff-frontend.md) §4.4–5. Implement them as written there.

**Auth**

| Method | Path | Auth | Body / Query | Result |
|---|---|---|---|---|
| POST | `/auth/register` | – | `name, email, password` | 201 user + cookie |
| POST | `/auth/login` | – | `email, password` | 200 user + cookie (rate limit 10 / 15 min / IP) |
| POST | `/auth/logout` | – | | 204 |

**Me (current user)**

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/me` | | current user (private fields incl. email) |
| PATCH | `/me` | `name?, bio?, city?, learningMode?` | updated user (bio moderated) |
| PATCH | `/me/password` | `currentPassword, newPassword` | 204 |
| PUT | `/me/avatar` | multipart `avatar` (jpeg/png/webp, ≤ 2 MB) | `{ avatarUrl }` |
| DELETE | `/me/avatar` | | 204 |
| GET | `/me/skills` | | `{ offers: [...], wants: [...] }` incl. pending ones |
| POST | `/me/skills` | `type, skillId` **or** `skillName (+ categoryId?)`, `level?` (required for offer), `description?` | 201 user-skill (`skill.status` may be `pending`) or 422 `SKILL_REJECTED` |
| PATCH | `/me/skills/:id` | `level?, description?` | updated |
| DELETE | `/me/skills/:id` | | 204 |

**Public**

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | – | `{ status: "ok", db: "ok" }` for Render health check |
| GET | `/categories` | – | all categories |
| GET | `/skills` | – | `?q=&categoryId=` approved skills (autocomplete), max 20 |
| GET | `/users/:id` | user | public profile: no email; approved skills only; rating |
| GET | `/users/:id/ratings` | user | paginated ratings with rater name/avatar |

**Discovery**

| Method | Path | Query | Result |
|---|---|---|---|
| GET | `/search/users` | `q, categoryId, city, mode, level, sort=rating\|newest, page, limit` | users who **offer** a matching approved skill |
| GET | `/matches` | `page, limit` | mutual matches, sorted by score |

**Swaps**

| Method | Path | Who | Body / Query | Rule |
|---|---|---|---|---|
| POST | `/swaps` | any user | `receiverId, offeredSkillId, requestedSkillId, message?` | see 10.3 |
| GET | `/swaps` | party | `box=incoming\|outgoing\|all, status?, page` | |
| GET | `/swaps/:id` | party | | 404 for non-parties |
| POST | `/swaps/:id/accept` | receiver | | `pending → accepted` |
| POST | `/swaps/:id/reject` | receiver | | `pending → rejected` |
| POST | `/swaps/:id/cancel` | sender | | `pending → cancelled` |
| POST | `/swaps/:id/complete` | party | | sets own flag; both → `completed` |
| GET | `/swaps/:id/messages` | party | `after?` or `before?`, `limit` (≤ 50) | accepted/completed only |
| POST | `/swaps/:id/messages` | party | `body` | REST fallback for Socket.IO |
| POST | `/swaps/:id/rating` | party | `stars (1–5), comment?` | completed only, once per party |

**Reports**

| Method | Path | Body |
|---|---|---|
| POST | `/reports` | `reportedUserId, messageId?, reason` |

**Admin** (all `requireAdmin`)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/stats` | users, active swaps, completed swaps, pending skills, open reports |
| GET / POST | `/admin/categories` | |
| PATCH / DELETE | `/admin/categories/:id` | DELETE → 409 if skills use it |
| GET | `/admin/skills` | `?status=pending&q=&page=` |
| POST | `/admin/skills` | creates approved skill |
| PATCH | `/admin/skills/:id` | `name?, categoryId?, status?, rejectionReason?` (approve/reject) |
| DELETE | `/admin/skills/:id` | 409 if used — reject instead |
| GET | `/admin/users` | `?q=&status=&page=` |
| PATCH | `/admin/users/:id` | `status` (cannot suspend self or another admin) |
| GET | `/admin/reports` | `?status=open&page=` incl. message body |
| PATCH | `/admin/reports/:id` | `status=resolved\|dismissed` |

### 10.3 Swap rules (service layer)

**Create**

- `receiverId ≠ me`, receiver exists and is active.
- `offeredSkillId` is in **my** offers and approved; `requestedSkillId` is in the **receiver's** offers and approved.
- No other `pending` request between the same two users (either direction) → else `409`.

**Transitions** (anything else → `409 CONFLICT`):

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> accepted: receiver accepts
    pending --> rejected: receiver rejects
    pending --> cancelled: sender cancels
    accepted --> completed: both parties confirm
    rejected --> [*]
    cancelled --> [*]
    completed --> [*]
```

- Each transition runs in a transaction and is followed by a `swap:updated` socket event to both users.
- **Rating:** in one transaction, insert the rating, then recompute `rating_avg` / `rating_count` for the ratee.

### 10.4 Validation (express-validator)

| Field | Rule |
|---|---|
| name | trim, 2–80 chars |
| email | trim, valid email, normalize lowercase, ≤ 255 |
| password | 8–72, letter + digit |
| bio | trim, ≤ 500 |
| city | trim, ≤ 80 |
| learningMode | in `online, in_person, both` |
| skillName | trim, 2–80, letters/digits/spaces/`+#.-` (allows "C++", "C#", "Node.js") |
| type / level | enums |
| stars | int 1–5 |
| message body | trim, 1–2000 |
| ids | int ≥ 1 |
| page / limit | int, limit ≤ 50 |

Frontend validates the same rules for UX; **the server is the source of truth**.

---

## 11. Real-time (Socket.IO)

- Attached to the same HTTP server; client script served at `/socket.io/socket.io.js`.
- **Handshake auth:** parse the `token` cookie from `socket.request.headers.cookie`, verify JWT, load the user, reject suspended. Each socket joins `user:<id>`.
- **Persist-then-emit:** a message is inserted in the DB first, then broadcast. If a socket drops (Render spin-down/restart), nothing is lost; the client reloads with `GET /swaps/:id/messages?after=<lastId>` on `connect`.

| Direction | Event | Payload | Behaviour |
|---|---|---|---|
| C → S | `chat:join` | `{ swapId }` + ack | verify party + accepted/completed → join `swap:<id>`; ack `{ ok }` or `{ error }` |
| C → S | `chat:leave` | `{ swapId }` | leave room |
| C → S | `chat:send` | `{ swapId, body }` + ack | validate → insert → emit `chat:message` to room → ack `{ message }` |
| C → S | `chat:typing` | `{ swapId }` | broadcast to others in room (not stored) |
| C → S | `chat:read` | `{ swapId, lastMessageId }` | set `read_at` → emit `chat:read` |
| S → C | `chat:message` | `{ message }` | |
| S → C | `chat:typing` | `{ swapId, userId }` | |
| S → C | `chat:read` | `{ swapId, userId, lastMessageId }` | |
| S → C | `swap:new` | `{ swap }` | to `user:<receiverId>` on new request |
| S → C | `swap:updated` | `{ swap }` | to both users on any transition |

Rate limit `chat:send` to ~10 messages / 10 s per socket.

---

## 12. Uploads (avatar)

`multer.memoryStorage()`, limit 2 MB, MIME allow-list `image/jpeg, image/png, image/webp` → `cloudinary.uploader.upload_stream` into folder `skill-swap/avatars` with transformation `c_fill, w_256, h_256` → save `secure_url` + `public_id` → delete the previous `public_id` (best effort).

---

## 13. Security checklist

- Parameterized SQL everywhere (`?` placeholders), never string concatenation.
- `helmet()` (CSP allows Cloudinary images and same-origin scripts).
- Rate limits: login/register 10 / 15 min per IP; API 300 / 15 min per IP.
- Passwords: bcrypt; never logged or returned. `password_hash` never leaves the repository layer.
- Cookies: httpOnly, secure (prod), sameSite lax.
- Public profiles never expose email.
- Upload size and type limits.
- Error handler hides internals in production.
- **Frontend contract:** render user text with `textContent`, never `innerHTML` (XSS).
- `.env` git-ignored; `.env.example` committed.

---

## 14. Configuration

`backend/.env.example`:

```dotenv
NODE_ENV=development
PORT=3000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=skill_swap
DB_SSL=false            # true on TiDB Cloud (port 4000)

JWT_SECRET=change-me-to-a-long-random-string
JWT_EXPIRES_IN=7d

CLOUDINARY_URL=          # cloudinary://<key>:<secret>@<cloud_name>

GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

`config/db.js` adds `ssl: { minVersion: 'TLSv1.2' }` when `DB_SSL=true` (required by TiDB Cloud) and `charset: 'utf8mb4'`.

`package.json` scripts: `start` (`node src/server.js`), `dev` (`node --watch src/server.js`), `test` (`jest --runInBand`), `db:setup` (runs `schema.sql` + `seed_reference.sql` + `seed_demo.sql`; `--no-demo`, and `--reset` required on a production DB that has users), `seed:admin`.

---

## 15. Deployment ($0)

| Piece | Service | Free limits / caveats (checked 2026-12-06) |
|---|---|---|
| App | **Render** free web service | 750 h/month; sleeps after 15 min idle (~1 min cold start); ephemeral disk; WebSockets OK |
| DB | **TiDB Cloud Starter** | MySQL-compatible, 5 GiB, no card, TLS required, port 4000 |
| Images | **Cloudinary** free | 25 credits/month, no card |
| Moderation | **Gemini API** free tier | rate-limited; prompts may be used by Google → send text only |
| Code | **GitHub** | public or private repo shared with the instructor |

Avoid: Aiven MySQL (free tier retired Nov 2026), PlanetScale (no free tier), Perspective API (shuts down 31 Dec 2026), Render Postgres free (expires after 30 days).

**Render settings** are in `render.yaml` (a Render Blueprint): root directory `backend`, build `npm ci`, start `npm start`, health check `/api/health`, Node 22, region Frankfurt, env vars from section 14 with `NODE_ENV=production`, `DB_SSL=true`, and a build filter so changes to `frontend/` and `database/` also redeploy. Step-by-step: `backend/README.md` → "Deploy".

**Before a demo:** open the site 1–2 minutes early to wake it up.

---

## 16. Testing

- **Postman collection** (`docs/postman/`) covering every endpoint, with an environment for local and production. It doubles as API documentation for the frontend.
- **Jest + Supertest** against in-memory fake repositories (`backend/tests/helpers/`), so the suite runs anywhere with no database. Gemini and Cloudinary are mocked. The real SQL is exercised by `npm run smoke` and the Postman collection against MySQL/TiDB.

Test cases for the Stage 3 table:

| # | Case | Expected |
|---|---|---|
| 1 | Register with valid data | 201, cookie set |
| 2 | Register with existing email | 409 |
| 3 | Login with wrong password | 401, generic message |
| 4 | Access `/api/me` without cookie | 401 |
| 5 | Add custom skill on the blocklist | 422 `SKILL_REJECTED` |
| 6 | Add custom skill when Gemini says "review" | 201, skill `pending`, hidden from search |
| 7 | Send swap request with a skill I don't offer | 422 / 409 |
| 8 | Second pending request to the same user | 409 |
| 9 | Sender tries to accept own request | 403 |
| 10 | Complete swap by one party only | status stays `accepted` |
| 11 | Rate before completion / rate twice | 409 |
| 12 | Non-party joins chat room | ack `{ error }` |
| 13 | Normal user calls `/api/admin/stats` | 403 |
| 14 | Suspended user logs in | 403 `ACCOUNT_SUSPENDED` |
| 15 | Upload 5 MB avatar | 413 |

---

## 17. Implementation plan

Dates to be filled once the Stage 2 / Stage 3 deadlines are known.

| Phase | Work | Owner | Done when |
|---|---|---|---|
| P0 | Repo layout, `package.json`, `app.js`, `server.js`, env, DB pool, error handler, `/api/health` | Emad | `npm run dev` serves frontend + health OK |
| P0 | `schema.sql`, `seed_reference.sql`, `seed_demo.sql` (categories, skills, demo users) | Marwa | `npm run db:setup` creates a working DB ✅ (integrated 2026-12-08: 107 end-to-end checks pass on MySQL 8.4) |
| P1 | Auth (register/login/logout/me), `requireAuth`, `requireAdmin`, rate limits | Emad | tests 1–4 pass |
| P2 | Profile update, password change, avatar upload | Emad | avatar shows from Cloudinary |
| P3 | Catalog endpoints, my skills CRUD, moderation pipeline | Emad | tests 5–6 pass |
| P4 | Search + mutual matching queries | Marwa (+ Emad routes) | demo users see each other in `/matches` |
| P5 | Swap requests + state machine | Emad | tests 7–10 pass |
| P6 | Socket.IO chat + notifications | Emad | two browsers chat live; history survives reload |
| P7 | Ratings, reports | Emad | test 11 passes; rating average updates |
| P8 | Admin endpoints | Emad | admin dashboard works end to end |
| P9 | Deploy to Render + TiDB, Postman collection, remaining tests, README | All | public URL works; Stage 3 table filled. Backend side ready: `render.yaml`, `docs/postman/`, `npm run smoke`, README "Deploy" |

**Frontend integration:** Heda'a can start immediately against this contract. Pages call `fetch('/api/...')` (same origin, cookies automatic) and show `error.message` / `error.details` from the envelope.

---

## 18. Open items

- Stage 2 and Stage 3 deadlines → fill section 17.
- Confirm the Gemini free tier works from Jordan when creating the API key; if not, swap to Groq's free tier behind the same `moderation/index.js` interface.
- Confirm Render does not ask for a card at signup; fallback: Railway Free.
