# Skill Swap — Backend

Express 5 app that serves the REST API under `/api` **and** the `frontend/` folder as static files (same origin, no CORS). Full design: [docs/backend-design.md](../docs/backend-design.md).

## Requirements

- Node.js 22 LTS
- MySQL 8 Community Server (not XAMPP/MariaDB) running locally

## Run locally

```bash
cd backend
npm install
cp .env.example .env        # then edit DB_PASSWORD etc.
npm run db:setup            # creates the DB and runs database/schema.sql + seed.sql
npm run seed:admin          # creates the first admin from ADMIN_* in .env
npm run dev                 # http://localhost:3000, restarts on file changes
```

Check: open http://localhost:3000/api/health → `{"data":{"status":"ok","db":"ok"}}`.
If MySQL is not reachable it returns `503 SERVICE_UNAVAILABLE`; the frontend still loads.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | start with `node --watch` |
| `npm start` | start (production / Render) |
| `npm test` | Jest + Supertest |
| `npm run db:setup` | create DB + run `database/schema.sql` and `database/seed.sql` |
| `npm run seed:admin` | create/promote the admin from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` in `.env` |

## Auth (for the frontend)

The login token is an **httpOnly cookie** named `token`: page JavaScript can't read it and doesn't
need to. The browser sends it automatically with every `fetch('/api/...')` on the same origin.

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/api/auth/register` | `{ name, email, password }` | `201 { data: user }` + cookie |
| POST | `/api/auth/login` | `{ email, password }` | `200 { data: user }` + cookie |
| POST | `/api/auth/logout` | – | `204`, cookie cleared |
| GET | `/api/me` | – | `200 { data: user }`, or `401` if not logged in |

- Send bodies as JSON (`Content-Type: application/json`); other body types get `400`.
- Wrong email and wrong password both return the same `401` message.
- Suspended accounts get `403 ACCOUNT_SUSPENDED`.
- Login and register allow 10 attempts per 15 minutes per IP (`429 RATE_LIMITED`).
- On page load, call `GET /api/me` to know if the user is logged in.

## My profile (logged in)

| Method | Path | Body | Result |
|---|---|---|---|
| PATCH | `/api/me` | any of `{ name, bio, city, learningMode }` | `200 { data: user }` |
| PATCH | `/api/me/password` | `{ currentPassword, newPassword }` | `204`; wrong current password → `422` on `currentPassword` |
| PUT | `/api/me/avatar` | `FormData` with field `avatar` (JPEG/PNG/WebP, ≤ 2 MB) | `200 { data: { avatarUrl } }` |
| DELETE | `/api/me/avatar` | – | `204` |

- `learningMode` is one of `online`, `in_person`, `both`. Send `bio: ""` or `city: ""` to clear them.
- Avatar upload from the browser: `fetch('/api/me/avatar', { method: 'PUT', body: formData })`
  (don't set `Content-Type` yourself; the browser adds the multipart boundary).
- Too big → `413 FILE_TOO_LARGE`; wrong type → `422`; Cloudinary not configured → `503`.

## Skills

| Method | Path | Auth | Body / Query | Result |
|---|---|---|---|---|
| GET | `/api/categories` | – | | `[{ id, name }]` |
| GET | `/api/skills` | – | `?q=&categoryId=` | up to 20 **approved** skills (autocomplete) |
| GET | `/api/me/skills` | user | | `{ offers: [...], wants: [...] }` incl. pending |
| POST | `/api/me/skills` | user | see below | `201` user-skill |
| PATCH | `/api/me/skills/:id` | user | `{ level?, description? }` | updated user-skill |
| DELETE | `/api/me/skills/:id` | user | | `204` |

`POST /api/me/skills` body:

- `type`: `"offer"` (I can teach) or `"want"` (I want to learn)
- **either** `skillId` (picked from the autocomplete) **or** `skillName` (typed by the user) + optional `categoryId`
- `level`: `beginner` / `intermediate` / `expert`, **required for offers**, ignored for wants
- `description` (optional, ≤ 300)

A user-skill looks like:

```json
{ "id": 7, "type": "offer", "level": "expert", "description": null,
  "skill": { "id": 3, "name": "Python", "status": "approved", "rejectionReason": null,
             "category": { "id": 1, "name": "Programming" } } }
```

A typed `skillName` is moderated (blocklist → Gemini → admin):

- allowed → `skill.status: "approved"`
- unsure / AI unavailable → `201` with `skill.status: "pending"`: show a "waiting for review" badge;
  it is only visible to its owner until an admin approves it
- not allowed → `422 SKILL_REJECTED`, reason (Arabic) in `error.details[0].message`

A bio that breaks the rules → `422 CONTENT_REJECTED` on `PATCH /api/me`, nothing saved.

## Discovery (logged in)

| Method | Path | Query | Result |
|---|---|---|---|
| GET | `/api/search/users` | `q, categoryId, city, mode, level, sort=rating\|newest, page, limit` | users who **offer** a matching approved skill |
| GET | `/api/matches` | `page, limit` | mutual matches, best first |

Both return the list envelope: `{ "data": [...], "meta": { "page": 1, "limit": 12, "total": 57 } }`
(`limit` defaults to 12, max 50). You never appear in your own results.

Search row (one per matching skill, so the same person can appear twice):

```json
{ "id": 4, "name": "Omar", "avatarUrl": null, "city": "Irbid", "learningMode": "both",
  "ratingAvg": 4.2, "ratingCount": 5, "skill": { "id": 9, "name": "Guitar", "level": "expert" } }
```

- `mode=online` also finds people who chose `both` (same for `in_person`).
- `sort=rating` (default): best rated first; `sort=newest`: most recently listed skills first.

Match row:

```json
{ "id": 4, "name": "Omar", "avatarUrl": null, "city": "Irbid", "learningMode": "both",
  "ratingAvg": 4.2, "ratingCount": 5, "score": 3,
  "theyTeachMe": [{ "skillId": 9, "name": "Guitar", "level": "expert" }],
  "iTeachThem": [{ "skillId": 2, "name": "Python" }] }
```

A match = they offer something I want **and** want something I offer (approved skills,
active users only). `score` = number of skills exchanged both ways.

### Gemini (free) for moderation

1. Create a key at aistudio.google.com → **Get API key** (free tier, no card).
2. Put it in `backend/.env` as `GEMINI_API_KEY=...`.
3. Without a key the blocklist still works, and every other new skill waits for admin review.

### Database expectations (for `database/schema.sql`)

- `skills.name_normalized` must equal `normalize(name)` from `src/moderation/normalize.js`,
  also for seed rows. Check a value: `node -e "console.log(require('./src/moderation/normalize').normalize('Node.js'))"` → `nodejs`
- `skills.moderation_source` must allow `NULL` (pending skills nobody has decided yet).
- `users.updated_at` should be `ON UPDATE CURRENT_TIMESTAMP` (the backend doesn't set it).

### Cloudinary (free) for avatars

1. Sign up at cloudinary.com (free plan, no card).
2. Dashboard → copy the **API environment variable** (`cloudinary://<key>:<secret>@<cloud_name>`).
3. Put it in `backend/.env` as `CLOUDINARY_URL=...` and restart the server.

## Folder layout

```
src/
  server.js        HTTP server + listen + graceful shutdown
  app.js           Express app: helmet, logging, JSON, cookies, /api, static frontend, errors
  config/          env.js (validated env vars), db.js (mysql2 pool), cloudinary.js
  routes/          URL → middlewares + controller (no logic)
  controllers/     read req, call a service, send response
  services/        business rules (auth, profile, catalog, mySkills) + imageStorage (Cloudinary)
  repositories/    SQL only (user, category, skill, userSkill, match*, search*)
                   * first versions; Marwa may replace the SQL, keeping the function contracts
  moderation/      normalize, blocklist, gemini, index (moderate())
  validators/      express-validator rules
  middlewares/     auth (requireAuth/requireAdmin), validate, upload, rateLimit, requireJson, errorHandler
  utils/           AppError, authToken (JWT + cookie)
scripts/           db-setup.js, seed-admin.js
tests/             Jest + Supertest
```

## Errors

Throw `AppError` anywhere; the error handler sends:

```json
{ "error": { "code": "NOT_FOUND", "message": "...", "details": [] } }
```
