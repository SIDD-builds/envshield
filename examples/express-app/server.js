'use strict';

const express = require('express');
const env = require('./config');

const app = express();

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && env.CORS_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  next();
});

if (env.LOG_REQUESTS) {
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
  });
}

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    environment: env.NODE_ENV,
    rateLimitPerMinute: env.RATE_LIMIT_PER_MIN,
  });
});

// Logging the whole env is safe: DATABASE_URL and JWT_SECRET show as [secret].
app.get('/debug/config', (req, res) => {
  if (env.isProduction) return res.status(404).end();
  res.json(env);
});

app.listen(env.PORT, () => {
  console.log(`Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  console.log('Config:', env);
});
