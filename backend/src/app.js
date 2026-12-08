// Builds the Express app (no listen() here, so tests can import it with Supertest).
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const config = require('./config/env');
const apiRouter = require('./routes');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { apiLimiter } = require('./middlewares/rateLimit');
const requireJson = require('./middlewares/requireJson');

const FRONTEND_DIR = path.join(__dirname, '../../frontend');

const app = express();

// Render sits behind a proxy: needed for secure cookies and for rate limiting by real client IP.
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // Avatars are served from Cloudinary; blob: is the local preview before an avatar upload.
        'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
      },
    },
  }),
);

if (!config.isTest) {
  app.use(morgan(config.isProduction ? 'combined' : 'dev'));
}

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// REST API
app.use('/api', apiLimiter, requireJson, apiRouter);
app.use('/api', notFound);

// Frontend (Heda'a's static files), same origin as the API → no CORS needed.
app.use(express.static(FRONTEND_DIR));

app.use(errorHandler);

module.exports = app;
