# Skill Swap — Database (MySQL 8 / TiDB)

Owner: **Marwa** · Integrated and tested with the backend on 2026-12-08.

<div dir="rtl">

## بالعربي باختصار

- **8 جداول:** المستخدمين، والتصنيفات، والمهارات، ومهارات كل مستخدم، وطلبات التبادل، والرسائل، والتقييمات، والبلاغات.
- **الشغل على أي جهاز:** من فولدر `backend/` شغّل `npm run db:setup` وبعده `npm run seed:admin`. ده بيعمل الجداول، وبيحط 10 تصنيفات و64 مهارة، وكمان 10 مستخدمين تجريبيين باسورد كلهم `Demo1234`، زي `sara@demo.test`.
- **تنبيه:** `schema.sql` بيمسح كل الجداول الأول. على الموقع المرفوع `db:setup:prod` بيرفض يشتغل لو فيه مستخدمين، إلا لو كتبت `--reset` بنفسك.
- **مسح البيانات التجريبية:** شغّل `clear_demo.sql`. التصنيفات والمهارات والحسابات الحقيقية بتفضل زي ما هي.

</div>

## Files

| File | What it is |
|---|---|
| `schema.sql` | Creates the 8 tables (drops them first). No triggers, procedures or FULLTEXT, so it runs on TiDB Cloud Starter |
| `seed_reference.sql` | Permanent catalog: 10 categories + 64 approved skills (English and Arabic). Re-runnable (upserts) |
| `seed_demo.sql` | Demo data for the presentation: 10 users on `@demo.test` (one suspended), skills that produce matches, swaps in every status, chats, ratings, reports, 3 skills waiting for review and 1 rejected |
| `clear_demo.sql` | Deletes the demo users and demo skills; keeps the catalog and real accounts |
| `verify_schema.sql` | Checks tables, columns, unique keys and foreign keys (issue queries must return 0 rows) |
| `verify.sql` / `verify_reference.sql` | Data checks after the full seed / after the catalog only |
| `queries/` | Reference SQL for matching, search and the skill moderation workflow (the backend's repositories hold the code that runs) |
| `diagrams/` | ER diagram source: `er-diagram.mmd` (Mermaid, shown below) and `er-diagram.dbml` (import at dbdiagram.io to export a PNG) |

## Setup

From `backend/` (reads the database settings from `backend/.env`):

```bash
npm run db:setup              # schema.sql → seed_reference.sql → seed_demo.sql
npm run db:setup -- --no-demo # catalog only
npm run seed:admin            # the admin, from ADMIN_* in .env (run it after the demo: demo users use ids 1–10)
```

Production (TiDB, settings in `backend/.env.production`): `npm run db:setup:prod`, then `npm run seed:admin:prod`.
It refuses to run again once the database has users, unless you add `-- --reset` (that deletes everything).

## Rules the data follows

- `skills.name_normalized` is exactly what the backend's `normalize()` returns (lowercase, Arabic letter forms unified, diacritics and punctuation removed). All 68 seeded names were checked against it.
- A custom skill is stored as `pending` until moderation or an admin decides; the admin dashboard's
  "waiting for review" tab is the review queue (no separate alerts table).
- Dates are stored in UTC.
- Demo passwords are a bcrypt hash of `Demo1234`; the admin is never in the SQL files.

## Tested

- Loaded on MySQL 8.4 with no errors; every `verify*.sql` issue query returns 0 rows.
- The backend's 107 end-to-end checks (every repository function, parallel requests) pass on this schema.
- The API was exercised on the demo data: login (and the suspended account refused), matches, search in Arabic, chat, ratings, admin queue and reports.

## ER diagram

```mermaid
%%{init: {"er": {"layoutDirection": "LR"}}}%%
erDiagram
    messages o|--o{ reports : message_id_optional
    users o|--o{ reports : resolved_by_optional
    users ||--o{ reports : reported_user_id
    users ||--o{ reports : reporter_id
    users ||--o{ ratings : ratee_id
    users ||--o{ ratings : rater_id
    swap_requests ||--o{ ratings : swap_id
    users ||--o{ messages : sender_id
    swap_requests ||--o{ messages : swap_id
    skills ||--o{ swap_requests : requested_skill_id
    skills ||--o{ swap_requests : offered_skill_id
    users ||--o{ swap_requests : receiver_id
    users ||--o{ swap_requests : sender_id
    skills ||--o{ user_skills : skill_id
    users ||--o{ user_skills : user_id
    users o|--o{ skills : reviewed_by_optional
    users o|--o{ skills : created_by_optional
    categories o|--o{ skills : category_id_optional

    users {
        bigint_unsigned id PK
        varchar name
        varchar email UK
        varchar password_hash
        enum role
        enum status
        varchar bio
        varchar city
        enum learning_mode
        varchar avatar_url
        varchar avatar_public_id
        decimal rating_avg
        int_unsigned rating_count
        datetime created_at
        datetime updated_at
    }
    categories {
        bigint_unsigned id PK
        varchar name UK
        datetime created_at
    }
    skills {
        bigint_unsigned id PK
        varchar name
        varchar name_normalized UK
        bigint_unsigned category_id FK "nullable"
        enum status "approved|pending|rejected"
        enum moderation_source "seed|blocklist|ai|admin"
        varchar rejection_reason
        bigint_unsigned created_by FK "nullable"
        bigint_unsigned reviewed_by FK "nullable"
        datetime reviewed_at
        datetime created_at
    }
    user_skills {
        bigint_unsigned id PK
        bigint_unsigned user_id FK
        bigint_unsigned skill_id FK
        enum type "offer|want; UQ(user_id,skill_id,type)"
        enum level
        varchar description
        datetime created_at
    }
    swap_requests {
        bigint_unsigned id PK
        bigint_unsigned sender_id FK
        bigint_unsigned receiver_id FK
        bigint_unsigned offered_skill_id FK
        bigint_unsigned requested_skill_id FK
        varchar message
        enum status
        boolean sender_completed
        boolean receiver_completed
        datetime created_at
        datetime responded_at
        datetime completed_at
    }
    messages {
        bigint_unsigned id PK
        bigint_unsigned swap_id FK
        bigint_unsigned sender_id FK
        varchar body
        datetime read_at
        datetime created_at
    }
    ratings {
        bigint_unsigned id PK
        bigint_unsigned swap_id FK "part of UQ(swap_id,rater_id)"
        bigint_unsigned rater_id FK "part of UQ(swap_id,rater_id)"
        bigint_unsigned ratee_id FK
        tinyint_unsigned stars
        varchar comment
        datetime created_at
    }
    reports {
        bigint_unsigned id PK
        bigint_unsigned reporter_id FK
        bigint_unsigned reported_user_id FK
        bigint_unsigned message_id FK "nullable"
        varchar reason
        enum status
        bigint_unsigned resolved_by FK "nullable"
        datetime resolved_at
        datetime created_at
    }
```
