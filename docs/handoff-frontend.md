<div dir="rtl">

## ملخص سريع لهداء (بالعربي)

> **تحديث (2026-12-08):** شغل هداء اتدمج في `frontend/`. الصفحات الناقصة اتبنت بنفس التصميم: التطابقات، والبروفايل العام، والأدمن، والتقييم، والبلاغات، وفلاتر البحث. الجدول في القسم 6 فيه الملفات الحقيقية.

**الملف ده إيه؟** وصف كامل لواجهة موقع Skill Swap: كل صفحة لازم تتعمل، وفيها إيه، وبتكلم الباك اند إزاي. الجزء الإنجليزي اللي تحت مكتوب للـ AI بتاعك.

**الموقع بيعمل إيه؟**
- كل مستخدم يكتب المهارات اللي **بيعلّمها** واللي **عايز يتعلمها**.
- الموقع يطلعله **مطابقات**: ناس بيعلّموا اللي هو عايزه، وعايزين اللي هو بيعلّمه.
- يقدر **يدوّر** على ناس بالمهارة، ويبعت **طلب تبادل**.
- لو الطلب اتقبل، يتفتح بينهم **شات مباشر**.
- لما يخلصوا، كل واحد **يقيّم** التاني.
- فيه زرار **إبلاغ** عن أي حد مسيء، و**لوحة أدمن** للإدارة.
- المهارات الجديدة اللي المستخدم يكتبها بنفسه **بتتفحص**، عشان محدش يضيف حاجة ممنوعة.

**المطلوب منك:**
1. ارفعي الملف ده للـ AI بتاعك، ومعاه كل ملفات الفرونت اللي عملتيها.
2. قوليله: "ابدأ بالخطوة 1 في القسم الأخير". هيطلعلك جدول بالموجود والمختلف والناقص في شغلك.
3. بعدها يكمّل الناقص ويصلّح المختلف، **من غير ما يغيّر التصميم** اللي عاملاه.

**أهم 4 قواعد:**
- HTML وCSS وJavaScript عادي، من غير React أو أي framework.
- الروابط تبدأ بـ `/api/...`، مش `http://localhost:3000`.
- ممنوع تخزين الـ token في `localStorage`، تسجيل الدخول شغال بالكوكيز لوحده.
- أي نص كتبه المستخدم يتعرض بـ `textContent` مش `innerHTML`.

**كل الـ endpoints في الملف ده شغالة ✅.** تقدري تجرّبي أي واحد منهم قبل ما تكتبي الصفحة بـ Postman: الملفات في `docs/postman/`.

لو احتجتي أي بيانات مش موجودة في الملف، متخترعيش حاجة. اكتبيها في قايمة وابعتيها لعماد.

</div>

# Skill Swap — Frontend Handoff (for Heda'a and her AI assistant)

**Read this whole file before changing any page.** It describes every page and feature the site must have and the exact backend API to call. The backend already exists and runs, so the URLs, field names and response shapes below are the real contract. Don't invent other endpoints or field names.

---

## 1. Project context

**Skill Swap** is a university project (Web Applications 2321304, Dr. Hayam Al-Nsour, Aqaba University of Technology). It is a free skill-exchange platform:

1. Each user lists skills they **offer** (can teach, with a level) and skills they **want** (to learn).
2. The site finds **mutual matches**: they teach something I want **and** I teach something they want.
3. Users can also **search** for people by skill.
4. A user sends a **swap request**. The receiver accepts or rejects it, and the sender can cancel it while it is pending.
5. Once a request is accepted, the two users get a **real-time chat**.
6. When both confirm the swap is done, each one **rates** the other (1–5 stars + comment), and ratings show on profiles.
7. Users can **report** abusive users or chat messages.
8. Custom skills typed by users are **moderated**: rejected, approved, or "pending admin review".
9. An **admin** has a dashboard to manage categories/skills, review pending skills and reports, and suspend users.

| Person | Role |
|---|---|
| **Heda'a** | **Frontend (HTML/CSS/JS)** |
| Emad | Backend (Node.js + Express), integration and deployment |
| Marwa | Database (MySQL) |

**How integration works:** all frontend files go in the repo's `frontend/` folder. The Express backend **serves that folder itself**, on the same address as the API (`http://localhost:3000` locally, and the Render URL online). There is no separate frontend server and no CORS.

### Out of scope: do NOT build these

The backend has no support for them, so building them creates work that can't connect:

- Email verification, "forgot password" / password reset, social login (Google, Facebook).
- Payments, points or credits of any kind (the platform is free by design).
- Group swaps (more than 2 people), calendars or scheduling sessions, video calls.
- File, image or voice messages in chat (text only), message editing or deleting.
- Push or email notifications (in-site live notifications via Socket.IO only).
- Following users, friend lists, posts or feeds, comments on profiles (ratings only).

---

## 2. Non-negotiable technical rules

| Rule | Why |
|---|---|
| Plain **HTML5 + CSS + JavaScript**. No framework, no build step (no React/Vite/npm for the frontend). ES modules (`<script type="module">`) are fine | Express serves the files as they are; it's the stack in the course proposal |
| Call the API with **relative URLs**: `fetch('/api/...')`. **Never** `http://localhost:3000/api/...` | Same origin locally and online |
| **Never** store a token in `localStorage`/`sessionStorage`. Login sets an **httpOnly cookie** the browser sends automatically | Security; JS can't and doesn't need to read it |
| Send request bodies as **JSON** (`Content-Type: application/json`), except the avatar upload (`FormData`) | The API rejects other body types with `400` |
| Show user-written text with **`textContent`**, never `innerHTML` | Prevents XSS |
| Socket.IO client from **`/socket.io/socket.io.js`** (served by the backend). Don't use a CDN copy | Version always matches the server |
| Responsive layout (phone + desktop) | Required by the course template |
| Semantic HTML5: `header`, `nav`, `main`, `section`, `article`, `footer`; `alt` on every image; at least one `<audio controls>` (e.g. a short intro on the home page) | Course rubric: structure, links, CTA buttons, images, audio |

**UI language:** every page has an **English / العربية** switcher (Heda'a's design). The choice is saved in `localStorage` under `skillSwapLanguage` (only the language, never a token) and applied by `js/session.js` → `applyLanguage()`, which fills every element that has `data-en` and `data-ar`.

- Arabic sets `<html lang="ar" dir="rtl">` and the layout mirrors.
- Backend error messages are in **English**, except moderation reasons, which are in **Arabic**. For an Arabic UI, show your own Arabic text for the common cases: map by `error.code` and `details[].field`, and fall back to the server message.
- Skill names are shown as stored (most are English, some are Arabic).

Course rubric reminders: clear **CTA buttons** ("Join now", "Find a match"), internal links between pages, at least one external link (`target="_blank" rel="noopener"`), consistent colors, fonts and spacing. **Client-side validation** must mirror the server rules in section 5.

---

## 3. Running it locally

1. Put the files in `frontend/` (the home page must be `frontend/index.html`).
2. From `backend/`: `npm install`, copy `.env.example` → `.env`, `npm run db:setup` (needs MySQL 8 and Marwa's SQL), `npm run dev`.
3. Open `http://localhost:3000`. HTML/CSS/JS changes need only a browser refresh.

Demo accounts come from Marwa's seed data. All of them use the password `Demo1234` (e.g. `sara@demo.test`).

If the backend isn't running on your machine yet, put a temporary mock behind the same `api()` helper (section 4) with a `USE_MOCK` flag, returning the shapes from this file. Then switch it off.

---

## 4. API basics

### 4.1 Response envelope (every endpoint)

```jsonc
{ "data": { ... } }                                                   // single object
{ "data": [ ... ], "meta": { "page": 1, "limit": 12, "total": 57 } } // paginated list
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid input",  // error
             "details": [ { "field": "email", "message": "Must be a valid email" } ] } }
```

`204` responses have no body. Lists take `?page=1&limit=12` (limit max 50).

### 4.2 One shared helper (`frontend/js/api.js`)

```js
export class ApiError extends Error {
  constructor(status, error) {
    super(error?.message || 'Something went wrong');
    this.status = status;
    this.code = error?.code;
    this.details = error?.details || [];
  }
}

export async function api(path, { method = 'GET', body, formData } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: formData || (body ? JSON.stringify(body) : undefined),
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.error);
  return json; // { data } or { data, meta }
}
```

### 4.3 Error handling (do this the same way on every page)

| Status / code | What to do |
|---|---|
| `401 UNAUTHENTICATED` | Redirect to `login.html?next=<current page>` (on the login form itself, show the message) |
| `403 ACCOUNT_SUSPENDED` | Show "Your account is suspended" and log out |
| `403 FORBIDDEN` | Show the message |
| `404 NOT_FOUND` | Show "not found" |
| `409 CONFLICT` | Show `error.message`, then reload the item (its state changed) |
| `413 FILE_TOO_LARGE` | "Image must be ≤ 2 MB" |
| `422 VALIDATION_ERROR` | Put each `details[i].message` under the input named `details[i].field` |
| `422 SKILL_REJECTED` / `CONTENT_REJECTED` | Show `details[0].message` (the moderation reason, in Arabic) |
| `429 RATE_LIMITED` | "Too many attempts, try again later" |
| `5xx` / `503` | Generic error toast |

### 4.4 Main object shapes

```jsonc
// user (GET /api/me: includes email and role)
{ "id": 3, "name": "Sara", "email": "sara@demo.test", "role": "user", "status": "active",
  "bio": "...", "city": "Amman", "learningMode": "both", "avatarUrl": null,
  "ratingAvg": 4.5, "ratingCount": 2, "createdAt": "2026-12-01T10:00:00.000Z" }

// user-skill (GET /api/me/skills → { offers: [...], wants: [...] })
{ "id": 7, "type": "offer", "level": "expert", "description": null,
  "skill": { "id": 3, "name": "Python", "status": "approved", "rejectionReason": null,
             "category": { "id": 1, "name": "Programming" } } }

// search row (one per matching skill, so the same person can appear twice)
{ "id": 4, "name": "Omar", "avatarUrl": null, "city": "Irbid", "learningMode": "both",
  "ratingAvg": 4.2, "ratingCount": 5,
  "skill": { "id": 9, "name": "Guitar", "level": "expert", "category": { "id": 4, "name": "Music" } },
  "wants": [ { "id": 2, "name": "Python" } ],    // what this person wants to learn (approved skills)
  "isMine": false }   // true on your own listings: show them, but don't offer "Request" 

// match row
{ "id": 4, "name": "Omar", "avatarUrl": null, "city": "Irbid", "learningMode": "both",
  "ratingAvg": 4.2, "ratingCount": 5, "score": 3,
  "theyTeachMe": [{ "skillId": 9, "name": "Guitar", "level": "expert" }],
  "iTeachThem":  [{ "skillId": 2, "name": "Python" }] }

// swap
{ "id": 12, "status": "accepted", "message": "Hi!", "myRole": "receiver",
  "sender":   { "id": 3, "name": "Sara", "avatarUrl": null },
  "receiver": { "id": 4, "name": "Omar", "avatarUrl": null },
  "offeredSkill":   { "id": 2, "name": "Python" },   // the SENDER teaches this
  "requestedSkill": { "id": 9, "name": "Guitar" },   // the RECEIVER teaches this
  "senderCompleted": true, "receiverCompleted": false,
  "iRated": false,                                   // true once I rated this swap
  "createdAt": "...", "respondedAt": "...", "completedAt": null }

// chat message
{ "id": 41, "swapId": 12, "senderId": 3, "body": "Hi!", "readAt": null, "createdAt": "..." }

// rating
{ "id": 5, "swapId": 12, "stars": 5, "comment": "Great teacher", "createdAt": "...",
  "rater": { "id": 3, "name": "Sara", "avatarUrl": null } }

// public profile (GET /api/users/:id): no email, only APPROVED skills
{ "id": 4, "name": "Omar", "bio": "...", "city": "Irbid", "learningMode": "both",
  "avatarUrl": null, "ratingAvg": 4.2, "ratingCount": 5, "createdAt": "...",
  "offers": [ /* user-skill objects, type "offer" */ ],
  "wants":  [ /* user-skill objects, type "want" */ ] }

// report
{ "id": 8, "reportedUserId": 4, "messageId": 41, "reason": "Spam", "status": "open", "createdAt": "..." }
```

Enum values (display labels are up to you, but send these exact values):

| Field | Values |
|---|---|
| `learningMode` | `online`, `in_person`, `both` |
| skill `type` | `offer`, `want` |
| `level` | `beginner`, `intermediate`, `expert` |
| skill `status` | `approved`, `pending`, `rejected` |
| swap `status` | `pending`, `accepted`, `rejected`, `cancelled`, `completed` |

Dates are UTC ISO strings: show them with `new Date(x).toLocaleString()`.

---

## 5. Endpoints

**Status:** ✅ = live now. Every endpoint below is live, and the shapes in this file are exactly what the backend returns. To try any request without writing code, import `docs/postman/SkillSwap.postman_collection.json` and an environment from the same folder into Postman, then run **Auth → Login** first.

### Auth ✅

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/api/auth/register` | `{ name, email, password }` | `201` user + cookie (logged in) |
| POST | `/api/auth/login` | `{ email, password }` | `200` user + cookie |
| POST | `/api/auth/logout` | – | `204` |
| GET | `/api/me` | – | current user, or `401` if not logged in |

Validation: `name` 2–80 characters. `email` valid. `password` 8–72 characters with at least one letter and one digit. Login and register allow 10 tries per 15 minutes.

### My profile ✅

| Method | Path | Body | Result |
|---|---|---|---|
| PATCH | `/api/me` | any of `{ name, bio (≤500), city (≤80), learningMode }` | updated user; `""` clears bio/city; bad bio → `422 CONTENT_REJECTED` |
| PATCH | `/api/me/password` | `{ currentPassword, newPassword }` | `204`; wrong current → `422` on `currentPassword` |
| PUT | `/api/me/avatar` | `FormData` field `avatar` (JPEG/PNG/WebP ≤ 2 MB) | `{ data: { avatarUrl } }`. **Don't set Content-Type** yourself |
| DELETE | `/api/me/avatar` | – | `204` |

### Skills catalog + my skills ✅

| Method | Path | Body / Query | Result |
|---|---|---|---|
| GET | `/api/categories` | – | `[{ id, name }]` (no login needed) |
| GET | `/api/skills` | `?q=&categoryId=` | ≤ 20 approved skills, for autocomplete (no login needed) |
| GET | `/api/me/skills` | – | `{ offers, wants }`, including pending ones |
| POST | `/api/me/skills` | `{ type, skillId }` **or** `{ type, skillName, categoryId? }`, plus `level` (**required when type = offer**), `description?` (≤300) | `201` user-skill |
| PATCH | `/api/me/skills/:id` | `{ level?, description? }` | updated |
| DELETE | `/api/me/skills/:id` | – | `204` |

A typed `skillName` is 2–80 characters (letters, digits, spaces, `+ # . -`) and is **moderated**:

- `skill.status = "approved"` → normal.
- `"pending"` → show a **"Waiting for admin review"** badge. Others can't see it yet.
- `422 SKILL_REJECTED` → show the reason (`details[0].message`, Arabic).
- Adding the same skill twice with the same type → `409`.

### Discovery ✅ (login required)

| Method | Path | Query | Result |
|---|---|---|---|
| GET | `/api/search/users` | `q, categoryId, city, mode (online\|in_person\|both), level, sort (rating\|newest), page, limit` | list of **search rows**. `q` is split into words (up to 5); every word must appear in the skill name, its category or the person's name |
| GET | `/api/matches` | `page, limit` | list of **match rows**, best first |

### Swaps ✅ (login required)

| Method | Path | Who | Body / Query |
|---|---|---|---|
| POST | `/api/swaps` | anyone | `{ receiverId, offeredSkillId, requestedSkillId, message? (≤500) }` |
| GET | `/api/swaps` | | `box=incoming\|outgoing\|all, status?, page, limit` |
| GET | `/api/swaps/:id` | either party | |
| POST | `/api/swaps/:id/accept` | receiver | pending → accepted |
| POST | `/api/swaps/:id/reject` | receiver | pending → rejected |
| POST | `/api/swaps/:id/cancel` | sender | pending → cancelled |
| POST | `/api/swaps/:id/complete` | either party | sets my "done" flag; when both are set → completed |

- Both are **catalog skill ids** (`skill.id` in a user-skill object, `skill.id` in a search row, `skillId` in a match row), **not** the user-skill row `id`.
- `offeredSkillId` must be one of **my** approved offers; `requestedSkillId` one of **the receiver's** approved offers. Otherwise `422`.
- Only one pending request between two people at a time → `409`.

Which buttons to show (use `myRole` + `status`):

| status | receiver sees | sender sees |
|---|---|---|
| pending | **Accept**, **Reject** | **Cancel**, "Waiting for reply" |
| accepted | **Open chat**, **We're done** (or "Waiting for the other person to confirm" if my flag is already true) | same |
| completed | **Open chat**, **Rate** (only while `iRated` is false; then show "Rated ✓") | same |
| rejected / cancelled | label only | label only |

### Chat ✅ (accepted or completed swaps only)

| Method | Path | Query / Body | Result |
|---|---|---|---|
| GET | `/api/swaps/:id/messages` | `limit` (≤50, default 30) + `before=<id>` (older) **or** `after=<id>` (newer) | `{ data: [oldest first], meta: { hasMore } }` |
| POST | `/api/swaps/:id/messages` | `{ body }` (1–2000) | fallback when the socket is down |

Pending/rejected/cancelled swap → `409`; not my swap → `404`.

**Socket.IO** (`frontend/js/socket.js`):

```html
<script src="/socket.io/socket.io.js"></script>
```

```js
const socket = io(); // same origin: the login cookie is sent automatically

socket.on('connect_error', (err) => {/* err.data?.code: UNAUTHENTICATED / ACCOUNT_SUSPENDED */});

socket.emit('chat:join',  { swapId }, (ack) => {/* ack.error?.message */});
socket.emit('chat:send',  { swapId, body }, (ack) => {/* ack.message or ack.error */});
socket.emit('chat:typing', { swapId });
socket.emit('chat:read',  { swapId, lastMessageId });
socket.emit('chat:leave', { swapId });

socket.on('chat:message', ({ message }) => {/* append; ignore ids already shown */});
socket.on('chat:typing',  ({ swapId, userId }) => {/* "… is typing" for ~3 s */});
socket.on('chat:read',    ({ swapId, userId, lastMessageId }) => {/* ✓✓ */});
socket.on('swap:new',     ({ swap }) => {/* toast + badge: new incoming request */});
socket.on('swap:updated', ({ swap }) => {/* refresh that swap's card/buttons */});
socket.on('connect', () => {/* re-join open chat, then GET ?after=<last id> to catch up */});
```

- The sender also receives its own `chat:message`, so **de-duplicate by `id`**.
- Limit: 10 messages per 10 seconds per connection (`RATE_LIMITED`).
- Open one socket on every logged-in page, so request notifications work everywhere. The online server sleeps when idle; Socket.IO reconnects by itself.

### Public profile + ratings ✅ (login required)

| Method | Path | Body / Query | Result |
|---|---|---|---|
| GET | `/api/users/:id` | – | **public profile** object (4.4). Unknown or suspended user → `404` |
| GET | `/api/users/:id/ratings` | `page, limit` | list of **rating** objects, newest first |
| POST | `/api/swaps/:id/rating` | `{ stars (int 1–5), comment? (≤500) }` | `201` **rating**. Not completed → `409`; already rated → `409`; not my swap → `404` |

After rating, the other user's `ratingAvg`/`ratingCount` update immediately, and the swap's `iRated` becomes `true`.

### Reports ✅ (login required)

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/api/reports` | `{ reportedUserId, messageId?, reason (5–500) }` | `201` **report** |

- Reporting yourself → `422`.
- `messageId` must be a message **sent by `reportedUserId`** in a swap you're part of → else `422`.
- Same open report again → `409`.
- Show a "Thanks, an admin will review it" toast.

### Admin ✅ (all need `role: "admin"`, otherwise `403`)

| Method | Path | Body / Query | Result |
|---|---|---|---|
| GET | `/api/admin/stats` | – | `{ "users": 42, "suspendedUsers": 1, "activeSwaps": 5, "completedSwaps": 12, "pendingSkills": 3, "openReports": 2 }` |
| GET | `/api/admin/categories` | – | `[{ id, name, skillCount }]` |
| POST | `/api/admin/categories` | `{ name (2–60) }` | `201 { id, name, skillCount: 0 }`; duplicate → `409` |
| PATCH | `/api/admin/categories/:id` | `{ name }` | updated category |
| DELETE | `/api/admin/categories/:id` | – | `204`; used by skills → `409` |
| GET | `/api/admin/skills` | `?status=pending\|approved\|rejected&q=&categoryId=&page=&limit=` | list of **admin skill** rows, pending ones oldest first |
| POST | `/api/admin/skills` | `{ name, categoryId? }` | `201` admin skill (approved); duplicate name → `409` |
| PATCH | `/api/admin/skills/:id` | `{ name?, categoryId?, status?: "approved"\|"rejected", rejectionReason? }` | updated admin skill. `rejectionReason` (5–255) is **required** when `status = "rejected"` |
| DELETE | `/api/admin/skills/:id` | – | `204`; used by anyone → `409` (reject it instead) |
| GET | `/api/admin/users` | `?q=` (name or email) `&status=active\|suspended&page=&limit=` | list of **admin user** rows |
| PATCH | `/api/admin/users/:id` | `{ status: "active"\|"suspended" }` | updated admin user; yourself or another admin → `403` |
| GET | `/api/admin/reports` | `?status=open\|resolved\|dismissed&page=&limit=` | list of **admin report** rows, newest first |
| PATCH | `/api/admin/reports/:id` | `{ status: "resolved"\|"dismissed" }` | updated admin report; already closed → `409` |

Admin row shapes:

```jsonc
// admin skill
{ "id": 61, "name": "Lock picking", "status": "pending", "moderationSource": null,
  "rejectionReason": null, "category": { "id": 9, "name": "Crafts" },
  "createdBy": { "id": 5, "name": "Ali" }, "usageCount": 1, "createdAt": "..." }

// admin user
{ "id": 5, "name": "Ali", "email": "ali@demo.test", "role": "user", "status": "active",
  "city": "Zarqa", "ratingAvg": 0, "ratingCount": 0, "createdAt": "..." }

// admin report
{ "id": 8, "status": "open", "reason": "Spam", "createdAt": "...", "resolvedAt": null,
  "reporter":     { "id": 3, "name": "Sara" },
  "reportedUser": { "id": 4, "name": "Omar", "status": "active" },
  "message": { "id": 41, "swapId": 12, "body": "..." } }   // null when reporting a user
```

A suspended user is logged out on their next request (`403 ACCOUNT_SUSPENDED`) and disappears from search, matches and public profiles.

---

## 6. Pages (as integrated)

Heda'a's pages keep their names and design. The pages marked **new** were added during integration in the same style.

| File | What it does | API |
|---|---|---|
| `index.html` + `index.js` | Hero + CTA, about + `<audio controls>` intro, **category chips** (→ Explore filtered), how it works, "Share your skills" form (adds skills through the API, needs login), external link in the footer | `GET /categories`, `GET /me`, `POST /me/skills` |
| `auth.html` | Login and sign-up in one page (`?mode=signup` opens sign-up). After login goes to `?next=` (pages of this site only) or the dashboard. Shows field errors from `details` | auth |
| `dashboard.html` | Counts (offers, wants, incoming pending, completed), top 3 matches, recent requests, quick actions | `/me`, `/me/skills`, `/matches?limit=3`, `/swaps` |
| `explore.html` | Search + filters (category, city, mode, level, sort), 12 per page, **View profile**, **Request exchange** (pop-up) | `/search/users`, `/categories` |
| `matches.html` **new** | Mutual matches: "They can teach you / You can teach them", score, Request swap | `/matches` |
| `user.html?id=` **new** | Public profile: avatar, bio, city, mode, ★ average, offers (with level) / wants, ratings list, **Request swap**, **Report** | `/users/:id`, `/users/:id/ratings`, `POST /swaps`, `POST /reports` |
| `profile.html` | My profile, avatar, password, my skills with autocomplete from the catalog, pending/rejected badges | `/me…`, `/skills`, `/categories` |
| `requests.html` | Tabs Incoming / Sent / All, status filter, pagination, buttons per role + status, **Open chat**, **Rate** (pop-up) / "Rated ✓", live refresh | `/swaps…`, `POST /swaps/:id/rating`, socket `swap:*` |
| `chat.html?swapId=` | Conversations, history, **Load older**, live send, typing, **✓✓ read**, **⚑ report message**, reconnect catch-up, ⋯ → other person's profile | messages REST + socket |
| `terms.html` **new** | Platform rules (free, legal and ethical skills, respect, safety), linked from the sign-up and home forms | – |
| `admin.html` **new** | Tabs: Overview, Skills (review queue: approve / reject with reason, rename, add, delete unused), Categories (CRUD), Users (search, suspend/activate), Reports (resolve / dismiss / suspend user) | admin endpoints |

Shared files:

```
frontend/
  js/api.js       fetch helper (section 4.2); on an Arabic page it shows API errors in Arabic
  js/errors-ar.js Arabic versions of the API's English messages (add new ones here)
  js/session.js   language, current user, Admin link, Log out, requests badge, one Socket.IO connection + notifications
  js/dialogs.js   pop-ups: swap request, rating, report, one-line text (admin)
  js/ui.js        toast, avatar, stars, pager, labels
  css/shared.css  the one site header (logo, links, language), fonts, toast, dialogs, badge, pager, filters, cards
  css/pages.css   public profile + admin layout
  audio/intro.wav short spoken intro for the home page
```

Every page with a top bar uses the same `<header class="site-header">` (dashboard and chat keep their side menus). Every logged-in page loads `/socket.io/socket.io.js`, so a new request shows a toast and updates the **Requests** badge on any page.

---

## 7. Deliverables checklist (also used for the report screenshots)

- [ ] All pages in section 6, linked from the header, responsive.
- [ ] Every form validates on the client **and** shows the server's field errors.
- [ ] Auth flow: register → logged in; protected pages redirect to login; logout.
- [ ] My skills with moderation states (approved / pending badge / rejected reason).
- [ ] Search with filters, sort, pagination; mutual matches.
- [ ] Full swap lifecycle with correct buttons per role/status.
- [ ] Live chat (history, load older, typing, read, reconnect) + live request notifications.
- [ ] Ratings (give + show on profile) and reports.
- [ ] Admin dashboard.
- [ ] Course rubric items: semantic tags, CTA buttons, internal + external links, images with `alt`, `<audio controls>`, consistent styling.
- [ ] Screenshots for the report: Home, Listing (search/matches), Form (profile/skills), Dashboard (user + admin).

---

## 8. Instructions for the AI assistant

1. **First, produce a gap report.** Compare Heda'a's existing frontend with sections 2, 5 and 6. Make a table of every feature/page: ✅ done and matching the API / ⚠️ exists but differs (wrong URL, field name, token handling, `innerHTML`, absolute URL...) / ❌ missing. **Don't change anything yet.**
2. Then fix the ⚠️ items and build the ❌ items, **reusing her existing design** (colors, fonts, layout). Don't redesign what works.
3. **Use only the endpoints and field names in this file.** If a page needs data the API doesn't give, don't invent an endpoint. Add it to a **"Requests for Emad"** list at the end.
4. Every endpoint is live. Check unclear behaviour against the running backend (`npm run dev`) or the Postman collection in `docs/postman/` instead of guessing.
5. Keep code simple and commented in plain English; Heda'a will present it in the oral defense.

