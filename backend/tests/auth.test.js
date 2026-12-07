// P1 auth tests. Cases 1–4 and 14 match the Stage 3 table in docs/backend-design.md section 16.
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({ ping: jest.fn(), pool: { end: jest.fn() } }));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));

const express = require('express');
const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const { requireAuth, requireAdmin } = require('../src/middlewares/auth');
const { errorHandler } = require('../src/middlewares/errorHandler');
const cookieParser = require('cookie-parser');

const valid = { name: 'Sara Ahmad', email: 'Sara@Example.com', password: 'secret123' };

function register(body = valid) {
  return request(app).post('/api/auth/register').send(body);
}

function tokenCookie(res) {
  return (res.headers['set-cookie'] || []).find((c) => c.startsWith('token='));
}

beforeEach(() => users._reset());

describe('POST /api/auth/register', () => {
  test('#1 valid data → 201, user returned, httpOnly cookie set', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ id: 1, name: 'Sara Ahmad', email: 'sara@example.com', role: 'user' });
    expect(res.body.data.passwordHash).toBeUndefined();

    const cookie = tokenCookie(res);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
  });

  test('#2 existing email (any letter case) → 409 CONFLICT', async () => {
    await register();
    const res = await register({ ...valid, email: 'SARA@example.COM' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  test('invalid input → 422 with one message per field', async () => {
    const res = await register({ name: 'S', email: 'not-an-email', password: 'onlyletters' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      { field: 'name', message: 'Name must be 2–80 characters' },
      { field: 'email', message: 'Must be a valid email' },
      { field: 'password', message: 'Password must contain at least one digit' },
    ]);
  });

  test('password longer than 72 bytes → 422 (Arabic letters count as 2 bytes)', async () => {
    const res = await register({ ...valid, password: `${'ب'.repeat(36)}1` }); // 37 chars, 73 bytes
    expect(res.status).toBe(422);
    expect(res.body.error.details[0]).toEqual({ field: 'password', message: 'Password is too long' });
  });

  test('form-encoded body → 400 (JSON only, CSRF guard)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .type('form')
      .send('name=Sara&email=sara@example.com&password=secret123');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(() => register());

  test('correct credentials → 200 + cookie (email is case-insensitive)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'SARA@example.com', password: 'secret123' });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('sara@example.com');
    expect(tokenCookie(res)).toBeDefined();
  });

  test('#3 wrong password → 401 with the same message as an unknown email', async () => {
    const wrongPassword = await request(app).post('/api/auth/login').send({ email: valid.email, password: 'wrong1234' });
    const unknownEmail = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error).toEqual({ code: 'UNAUTHENTICATED', message: 'Invalid email or password' });
    expect(tokenCookie(wrongPassword)).toBeUndefined();
  });

  test('#14 suspended user → 403 ACCOUNT_SUSPENDED', async () => {
    users._update('sara@example.com', { status: 'suspended' });
    const res = await request(app).post('/api/auth/login').send({ email: valid.email, password: 'secret123' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });
});

describe('GET /api/me', () => {
  test('#4 without cookie → 401 UNAUTHENTICATED', async () => {
    const res = await request(app).get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('with the cookie from register → 200 current user incl. email', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(valid);
    const res = await agent.get('/api/me');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: 1, email: 'sara@example.com' });
  });

  test('tampered token → 401', async () => {
    const res = await request(app).get('/api/me').set('Cookie', 'token=abc.def.ghi');
    expect(res.status).toBe(401);
  });

  test('suspended after login → next request is 403 (user is re-loaded from DB)', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(valid);
    users._update('sara@example.com', { status: 'suspended' });
    const res = await agent.get('/api/me');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  test('after logout → 204, cookie cleared, /me is 401 again', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(valid);

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(204);
    expect(tokenCookie(out)).toMatch(/Expires=Thu, 01 Jan 1970/);

    const res = await agent.get('/api/me');
    expect(res.status).toBe(401);
  });
});

describe('requireAdmin', () => {
  // Admin routes arrive in P8; test the middleware on a tiny app meanwhile.
  const adminApp = express();
  adminApp.use(cookieParser());
  adminApp.get('/admin-only', requireAuth, requireAdmin, (req, res) => res.json({ data: 'ok' }));
  adminApp.use(errorHandler);

  async function cookieFor(role) {
    const res = await register();
    users._update('sara@example.com', { role });
    return tokenCookie(res).split(';')[0];
  }

  test('normal user → 403 FORBIDDEN', async () => {
    const res = await request(adminApp).get('/admin-only').set('Cookie', await cookieFor('user'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('admin → 200', async () => {
    const res = await request(adminApp).get('/admin-only').set('Cookie', await cookieFor('admin'));
    expect(res.status).toBe(200);
  });
});
