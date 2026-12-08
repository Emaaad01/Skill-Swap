// src/config/env.js decides whether the app may start on Render, so its production rules get tests.
const SAVED = { ...process.env };

const PROD = {
  NODE_ENV: 'production',
  DB_HOST: 'gateway01.eu-central-1.prod.aws.tidbcloud.com',
  DB_USER: 'abc.root',
  DB_NAME: 'skill_swap',
  DB_SSL: 'true',
  JWT_SECRET: 'x'.repeat(44),
  CLOUDINARY_URL: 'cloudinary://key:secret@demo',
  GEMINI_API_KEY: 'test-key',
};

/** Loads a fresh copy of env.js with exactly these variables (backend/.env is ignored). */
function loadEnv(vars) {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, { PATH: SAVED.PATH }, vars);
  let config;
  jest.isolateModules(() => {
    jest.doMock('dotenv', () => ({ config: () => ({}) }));
    config = require('../src/config/env');
  });
  return config;
}

let warn;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, SAVED);
});

describe('production config', () => {
  test('valid Render settings load, with no warnings', () => {
    const config = loadEnv(PROD);
    expect(config.isProduction).toBe(true);
    expect(config.db).toMatchObject({ host: PROD.DB_HOST, port: 3306, ssl: true });
    expect(warn).not.toHaveBeenCalled();
  });

  test('missing DB_HOST → refuses to start', () => {
    const { DB_HOST, ...rest } = PROD;
    expect(() => loadEnv(rest)).toThrow(/DB_HOST/);
  });

  test('placeholder or short JWT_SECRET → refuses to start', () => {
    expect(() => loadEnv({ ...PROD, JWT_SECRET: 'change-me-to-a-long-random-string' })).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ ...PROD, JWT_SECRET: 'short-secret' })).toThrow(/JWT_SECRET/);
  });

  test('missing optional services → starts but warns', () => {
    const { CLOUDINARY_URL, GEMINI_API_KEY, ...rest } = PROD;
    loadEnv({ ...rest, DB_SSL: 'false' });
    const messages = warn.mock.calls.map(([msg]) => msg).join('\n');
    expect(messages).toMatch(/DB_SSL/);
    expect(messages).toMatch(/CLOUDINARY_URL/);
    expect(messages).toMatch(/GEMINI_API_KEY/);
  });

  test('bad numbers and booleans are rejected', () => {
    expect(() => loadEnv({ ...PROD, DB_PORT: 'abc' })).toThrow(/DB_PORT/);
    expect(() => loadEnv({ ...PROD, DB_SSL: 'yes' })).toThrow(/DB_SSL/);
  });
});
