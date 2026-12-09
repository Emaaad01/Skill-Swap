# Skill Swap — Backend

Express 5 app that serves the REST API under `/api` **and** the `frontend/` folder as static files (same origin, no CORS). Full design: [docs/backend-design.md](../docs/backend-design.md).

**Live site:** https://skill-swap-z5z6.onrender.com (Render free plan + TiDB Cloud Starter; the first request after ~15 idle minutes takes about a minute while the server wakes up).

## Requirements

- Node.js 22 LTS (Render uses the same version, pinned in `render.yaml`)
- MySQL 8 Community Server (not XAMPP/MariaDB) running locally

## Run locally

```bash
cd backend
npm install
cp .env.example .env        # then edit DB_PASSWORD etc.
npm run db:setup            # creates the DB: schema + skills catalog + demo users (Marwa's database/ files)
npm run seed:admin          # creates the first admin from ADMIN_* in .env (after db:setup)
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
| `npm run db:setup` | create the DB and run `database/schema.sql` → `seed_reference.sql` (catalog) → `seed_demo.sql` (demo users, password `Demo1234`). Add `-- --no-demo` to skip the demo. **Deletes all tables first** |
| `npm run seed:admin` | create/promote the admin from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` in `.env` |
| `npm run db:setup:prod` / `seed:admin:prod` | the same two, against the database in `backend/.env.production` (TiDB). `db:setup:prod` refuses to run on a database that already has users unless you add `-- --reset` |
| `npm run smoke -- <url>` | read-only checks of a running site (health, DB, frontend, auth guard, Socket.IO) |

## Demo accounts (for the presentation)

Marwa's demo data has 10 members on `@demo.test`, all with the password `Demo1234`
(e.g. `sara@demo.test`, `omar@demo.test`, `lina@demo.test`). They are ordinary accounts:
**nobody answers for them automatically.** To show the whole swap flow:

1. Browser A (normal window): log in as `sara@demo.test` and send Omar a swap request.
2. Browser B (a private/incognito window, so it has its own cookie): log in as `omar@demo.test`,
   open **Requests**, accept it. Browser A updates live.
3. Chat between the two windows, then press **We're done** on both sides and rate each other.

`maha@demo.test` is suspended on purpose (login shows "This account has been suspended").

## Try the API in Postman

Import `docs/postman/SkillSwap.postman_collection.json` plus one environment from the same folder
(`local` or `production`). Run **Auth → Login (user)** first: Postman keeps the cookie, so every
other request is logged in. Requests save the ids they create (swapId, skillId, ...) for the next
ones. For the admin folder, fill `adminEmail` / `adminPassword` in your environment (never commit
them) and run **Auth → Login (admin)**.

## Tests

`npm test` runs 184 Jest + Supertest tests, including every case in the design doc's testing table
(section 16, cases #1–#15, named `#n` in the test titles). They use in-memory fake repositories
(`tests/helpers/`), so they need no MySQL; Gemini and Cloudinary are mocked. The SQL itself is
checked by running the app against MySQL/TiDB (`npm run smoke`, Postman).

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

## Swap requests (logged in)

| Method | Path | Who | Body / Query | Result |
|---|---|---|---|---|
| POST | `/api/swaps` | anyone | `{ receiverId, offeredSkillId, requestedSkillId, message? }` | `201` swap |
| GET | `/api/swaps` | | `box=incoming\|outgoing\|all, status?, page, limit` | list envelope |
| GET | `/api/swaps/:id` | either party | | swap |
| POST | `/api/swaps/:id/accept` | receiver | | `pending → accepted` |
| POST | `/api/swaps/:id/reject` | receiver | | `pending → rejected` |
| POST | `/api/swaps/:id/cancel` | sender | | `pending → cancelled` |
| POST | `/api/swaps/:id/complete` | either party | | sets my confirmation; both → `completed` |

```
pending ──accept──▶ accepted ──both confirm──▶ completed
   ├────reject──▶ rejected
   └────cancel──▶ cancelled
```

A swap looks like:

```json
{ "id": 12, "status": "accepted", "message": "Hi!", "myRole": "receiver",
  "sender":   { "id": 3, "name": "Sara", "avatarUrl": null },
  "receiver": { "id": 4, "name": "Omar", "avatarUrl": null },
  "offeredSkill":   { "id": 2, "name": "Python" },
  "requestedSkill": { "id": 9, "name": "Guitar" },
  "senderCompleted": true, "receiverCompleted": false, "iRated": false,
  "createdAt": "...", "respondedAt": "...", "completedAt": null }
```

- `offeredSkill` = what the **sender** teaches; `requestedSkill` = what the **receiver** teaches.
- `myRole` tells the page which buttons to show: receiver of a pending swap → Accept / Reject;
  sender of a pending swap → Cancel; either party of an accepted swap → "We're done" (complete).
- Errors: wrong person → `403`; not your swap → `404`; wrong state (e.g. accepting a cancelled
  request, confirming twice) → `409`; skill you don't offer / they don't offer → `422`.
- Only one **pending** request between two people at a time (either direction) → else `409`.

## Ratings, profiles, reports (logged in)

| Method | Path | Body / Query | Result |
|---|---|---|---|
| POST | `/api/swaps/:id/rating` | `{ stars: 1–5, comment? (≤ 500) }` | `201` rating; the other person's average updates |
| GET | `/api/users/:id` | | public profile |
| GET | `/api/users/:id/ratings` | `page, limit` | ratings they received, newest first |
| POST | `/api/reports` | `{ reportedUserId, messageId?, reason (5–500) }` | `201` report (status `open`) |

- Rating: only for **completed** swaps, once per person → otherwise `409`. You always rate the
  **other** party. Every swap has `iRated` (did **I** rate it?): show "Rate" while it is `false`,
  then "Rated ✓".
- Public profile: `{ id, name, bio, city, learningMode, avatarUrl, ratingAvg, ratingCount, createdAt,
  offers: [...], wants: [...] }` (same user-skill objects as `/api/me/skills`). Never the email;
  only approved skills; suspended users → `404`.
- Rating row: `{ id, swapId, stars, comment, createdAt, rater: { id, name, avatarUrl } }`.
- Report: `{ id, reportedUserId, messageId, reason, status, createdAt }`. A "Report" button on
  profiles (`reportedUserId`) and on chat messages from the other person (`reportedUserId` +
  `messageId`). A message that isn't theirs or isn't in your chat → `422`; same open report twice → `409`.

## Admin (role `admin` only, otherwise `403`)

Create the first admin with `npm run seed:admin` (see Scripts). Full shapes: `docs/handoff-frontend.md`.

| Method | Path | Body / Query | Result |
|---|---|---|---|
| GET | `/api/admin/stats` | | `{ users, suspendedUsers, activeSwaps, completedSwaps, pendingSkills, openReports }` |
| GET / POST | `/api/admin/categories` | POST `{ name (2–60) }` | `[{ id, name, skillCount }]` / `201`; duplicate → `409` |
| PATCH / DELETE | `/api/admin/categories/:id` | PATCH `{ name }` | DELETE with skills in it → `409` |
| GET | `/api/admin/skills` | `status, q, categoryId, page, limit` | admin skill rows; `status=pending` is oldest first (review queue) |
| POST | `/api/admin/skills` | `{ name, categoryId? }` | `201` approved skill; same normalized name → `409` |
| PATCH | `/api/admin/skills/:id` | `{ name?, categoryId? (null clears), status?: approved\|rejected, rejectionReason? }` | reason (5–255) required when rejecting |
| DELETE | `/api/admin/skills/:id` | | used by anyone → `409` (reject it instead) |
| GET | `/api/admin/users` | `q (name or email), status, page, limit` | admin user rows (with email), newest first |
| PATCH | `/api/admin/users/:id` | `{ status: active\|suspended }` | yourself or another admin → `403` |
| GET | `/api/admin/reports` | `status, page, limit` | admin report rows, newest first |
| PATCH | `/api/admin/reports/:id` | `{ status: resolved\|dismissed }` | already closed → `409` |

- `activeSwaps` = accepted swaps (in progress); pending requests are not counted.
- Suspending a user closes their open sockets at once; their next REST request gets `403 ACCOUNT_SUSPENDED`.
- Approving a pending skill makes it appear in the catalog, search and matches; rejecting it shows
  the reason to its owner in `/api/me/skills`.

## Chat (accepted or completed swaps only)

### REST

| Method | Path | Query / Body | Result |
|---|---|---|---|
| GET | `/api/swaps/:id/messages` | `limit` (≤ 50, default 30) + either `before=<id>` or `after=<id>` | `{ data: [...oldest first], meta: { hasMore } }` |
| POST | `/api/swaps/:id/messages` | `{ body }` (1–2000 chars) | `201 { data: message }`, fallback when the socket is down |

A message: `{ "id": 41, "swapId": 12, "senderId": 3, "body": "Hi!", "readAt": null, "createdAt": "..." }`

- Open a chat: `GET .../messages` → latest 30. "Load older": `?before=<first id on screen>`.
- After a reconnect: `?after=<last id on screen>` to get what you missed.
- Pending/rejected/cancelled swap → `409` (chat not open); not your swap → `404`.

### Socket.IO (live)

```html
<script src="/socket.io/socket.io.js"></script>
<script>
  const socket = io(); // same origin: the login cookie is sent automatically

  socket.on('connect_error', (err) => { /* err.data.code: UNAUTHENTICATED / ACCOUNT_SUSPENDED */ });

  socket.emit('chat:join', { swapId: 12 }, (ack) => { if (ack.error) showError(ack.error.message); });
  socket.emit('chat:send', { swapId: 12, body: 'Hi!' }, (ack) => { /* ack.message or ack.error */ });
  socket.emit('chat:typing', { swapId: 12 });
  socket.emit('chat:read', { swapId: 12, lastMessageId: 41 });
  socket.emit('chat:leave', { swapId: 12 });

  socket.on('chat:message', ({ message }) => { /* add it, ignore ids you already show */ });
  socket.on('chat:typing', ({ swapId, userId }) => { /* "... is typing" */ });
  socket.on('chat:read', ({ swapId, userId, lastMessageId }) => { /* ✓✓ */ });
  socket.on('swap:new', ({ swap }) => { /* new incoming request */ });
  socket.on('swap:updated', ({ swap }) => { /* accepted / rejected / cancelled / completed */ });

  socket.on('connect', () => { /* re-join open chats and GET ?after=<lastId> to catch up */ });
</script>
```

- Every ack is either the result or `{ error: { code, message } }`.
- The sender also receives its own `chat:message` (and so do their other tabs): de-duplicate by `id`.
- Messages are saved **before** they are broadcast, so nothing is lost if a socket drops.
- Limit: 10 messages per 10 seconds per connection (`RATE_LIMITED`).
- On Render's free plan the server sleeps when idle; Socket.IO reconnects by itself.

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

## Deploy (Render + TiDB Cloud, $0)

One Render web service runs everything: the API, Socket.IO and the `frontend/` files, on one URL.
Settings live in [`render.yaml`](../render.yaml) at the repository root, so Render reads them
from git instead of you typing them.

**1. Database (TiDB Cloud Starter, free, no card)**

1. Sign up at tidbcloud.com → create a **Starter** cluster in **Frankfurt** (`eu-central-1`, the
   same region as the Render service).
2. Cluster → **Connect** → note host, port `4000`, user (`xxxx.root`) and generate a password.
3. Create `backend/.env.production` (git-ignored) with only these lines
   (`NODE_ENV=production` turns on the "don't wipe a database that has users" guard; the
   `JWT_SECRET` here only lets the scripts start, the live site uses the one Render generates):
   ```dotenv
   NODE_ENV=production
   JWT_SECRET=<any random string of 32+ characters>
   DB_HOST=gateway01.eu-central-1.prod.aws.tidbcloud.com
   DB_PORT=4000
   DB_USER=xxxx.root
   DB_PASSWORD=...
   DB_NAME=skill_swap
   DB_SSL=true
   ADMIN_NAME=Admin
   ADMIN_EMAIL=...
   ADMIN_PASSWORD=...
   ```
4. From `backend/`: `npm run db:setup:prod` (tables + catalog + demo users), then `npm run seed:admin:prod`.
   The demo users make the live site look alive for the presentation; remove them later by running
   `database/clear_demo.sql` (keeps the catalog and real accounts). Once the database has users,
   `db:setup:prod` refuses to run again (it would delete everything) unless you add `-- --reset`.

**2. Images and moderation (optional but recommended)**: get `CLOUDINARY_URL` and
`GEMINI_API_KEY` as described in the Cloudinary and Gemini sections above.

**3. Web service (Render free plan)**

1. Push the branch you want live to GitHub and merge it into `main`.
2. render.com → sign in with GitHub → **New → Blueprint** → pick the `Skill-Swap` repo, branch `main`.
3. Render shows the `skill-swap` service from `render.yaml` and asks for the secret values:
   `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `CLOUDINARY_URL`, `GEMINI_API_KEY` (same values as above).
   `JWT_SECRET` is generated by Render; the other settings come from the file.
4. **Apply**. The first build takes a few minutes. Render then calls `/api/health`; the deploy
   only goes live when the database answers.
5. Check it: `npm run smoke -- https://skill-swap-z5z6.onrender.com` (use the URL Render shows; it can
   differ if the name is taken). All checks must say `ok`.

After that, every push to `main` that touches `backend/`, `frontend/` or `database/` redeploys
automatically. Logs: Render dashboard → service → **Logs** (startup warnings say if
Cloudinary or Gemini is missing).

**Free-plan limits to know before the demo**

- The service sleeps after 15 minutes without visitors; the next visit waits about a minute.
  Open the site 1–2 minutes before presenting.
- Render's disk is wiped on every deploy, which is why avatars go to Cloudinary.
- Secrets live only in Render and in your local `.env` files, never in git.

## Folder layout

```
src/
  server.js        HTTP server + Socket.IO + listen + graceful shutdown
  app.js           Express app: helmet, logging, JSON, cookies, /api, static frontend, errors
  config/          env.js (validated env vars), db.js (mysql2 pool), cloudinary.js
  routes/          URL → middlewares + controller (no logic)
  controllers/     read req, call a service, send response
  services/        business rules (auth, profile, catalog, mySkills, discovery, swap, chat,
                   rating, report, user, admin) + imageStorage (Cloudinary) + notifier (Socket.IO)
                   + swapView (how a swap looks to each of its two users)
  repositories/    SQL only (user, category, skill, userSkill, swap, message, rating, report,
                   admin, match*, search*)
  socket/          index.js (handshake auth, rooms), chat.handlers.js (chat events)
                   * first versions; Marwa may replace the SQL, keeping the function contracts
  moderation/      normalize, blocklist, gemini, index (moderate())
  validators/      express-validator rules
  middlewares/     auth (requireAuth/requireAdmin), validate, upload, rateLimit, requireJson, errorHandler
  utils/           AppError, authToken (JWT + cookie)
scripts/           db-setup.js (+ dbSetupPlan.js), seed-admin.js, smoke.js
tests/             Jest + Supertest
```

## Errors

Throw `AppError` anywhere; the error handler sends:

```json
{ "error": { "code": "NOT_FOUND", "message": "...", "details": [] } }
```
