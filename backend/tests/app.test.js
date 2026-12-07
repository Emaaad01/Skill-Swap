// P0 smoke tests: health check, error envelope, static frontend. The DB is mocked.
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({
  ping: jest.fn(),
  pool: { end: jest.fn() },
}));

const request = require('supertest');
const db = require('../src/config/db');
const app = require('../src/app');

describe('GET /api/health', () => {
  test('200 when the database answers', async () => {
    db.ping.mockResolvedValueOnce(true);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok', db: 'ok' } });
  });

  test('503 SERVICE_UNAVAILABLE when the database is down', async () => {
    db.ping.mockRejectedValueOnce(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});

describe('error envelope', () => {
  test('unknown /api route → 404 NOT_FOUND', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/does-not-exist not found' },
    });
  });

  test('malformed JSON → 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('static frontend', () => {
  test('GET / serves frontend/index.html with security headers', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['content-security-policy']).toContain('https://res.cloudinary.com');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
