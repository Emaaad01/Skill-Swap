// Reads environment variables once, validates them, and exports a frozen config object.
// Locally the values come from backend/.env; on Render they come from the dashboard.
const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '../../.env'), quiet: true });

const PLACEHOLDER_SECRET = 'change-me-to-a-long-random-string';
const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

function str(name, fallback = '') {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? fallback : value.trim();
}

function int(name, fallback) {
  const raw = str(name);
  if (raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Env var ${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

function bool(name, fallback) {
  const raw = str(name).toLowerCase();
  if (raw === '') return fallback;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw new Error(`Env var ${name} must be true or false, got "${raw}"`);
}

const config = {
  nodeEnv,
  isProduction,
  isTest,
  port: int('PORT', 3000),
  db: {
    host: str('DB_HOST', '127.0.0.1'),
    port: int('DB_PORT', 3306),
    user: str('DB_USER', 'root'),
    password: str('DB_PASSWORD'),
    database: str('DB_NAME', 'skill_swap'),
    ssl: bool('DB_SSL', false),
  },
  jwt: {
    secret: str('JWT_SECRET', PLACEHOLDER_SECRET),
    expiresIn: str('JWT_EXPIRES_IN', '7d'),
  },
  cloudinaryUrl: str('CLOUDINARY_URL'),
  gemini: {
    apiKey: str('GEMINI_API_KEY'),
    model: str('GEMINI_MODEL', 'gemini-3.5-flash-lite'),
  },
};

// In production a missing or weak secret is a security hole, so refuse to start.
if (isProduction) {
  const missing = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET'].filter((name) => !str(name));
  if (missing.length) {
    throw new Error(`Missing required env vars in production: ${missing.join(', ')}`);
  }
  if (config.jwt.secret === PLACEHOLDER_SECRET || config.jwt.secret.length < 32) {
    throw new Error('JWT_SECRET must be a random string of at least 32 characters in production');
  }
  if (!config.db.ssl) {
    console.warn('[env] DB_SSL is false in production; TiDB Cloud refuses connections without TLS.');
  }
  // Optional services: the app still runs without them, but say so loudly in the Render logs.
  if (!config.cloudinaryUrl) {
    console.warn('[env] CLOUDINARY_URL is empty: avatar uploads will answer 503.');
  }
  if (!config.gemini.apiKey) {
    console.warn('[env] GEMINI_API_KEY is empty: new custom skills will wait for admin review.');
  }
} else if (!isTest && config.jwt.secret === PLACEHOLDER_SECRET) {
  console.warn('[env] JWT_SECRET is the placeholder value; fine locally, never in production.');
}

module.exports = Object.freeze(config);
