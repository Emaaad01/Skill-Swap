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

## Folder layout

```
src/
  server.js        HTTP server + listen + graceful shutdown
  app.js           Express app: helmet, logging, JSON, cookies, /api, static frontend, errors
  config/          env.js (validated env vars), db.js (mysql2 pool)
  routes/          URL → middlewares + controller (no logic)
  controllers/     read req, call a service, send response
  middlewares/     errorHandler (+ auth, validate, upload later)
  utils/           AppError
scripts/           db-setup.js
tests/             Jest + Supertest
```

## Errors

Throw `AppError` anywhere; the error handler sends:

```json
{ "error": { "code": "NOT_FOUND", "message": "...", "details": [] } }
```
