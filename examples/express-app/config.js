'use strict';

// All configuration lives here. Import `env` anywhere else in the app.
const { envshield, generateExample, oneOf, port, url, str, bool, list, num } = require('@siddd18/envshield');

const schema = {
  NODE_ENV: oneOf(['development', 'production', 'test'], { default: 'development' }),
  PORT: port({ default: 3000, desc: 'HTTP port' }),
  DATABASE_URL: url({
    protocols: ['postgres', 'postgresql'],
    secret: true,
    devDefault: 'postgres://localhost:5432/app_dev',
    desc: 'Postgres connection string',
  }),
  JWT_SECRET: str({ secret: true, minLength: 32, devDefault: 'dev-only-secret-change-me-0123456789', desc: 'Signs auth tokens' }),
  CORS_ORIGINS: list({ default: ['http://localhost:5173'], desc: 'Allowed browser origins' }),
  RATE_LIMIT_PER_MIN: num({ integer: true, min: 1, default: 100 }),
  LOG_REQUESTS: bool({ default: true }),
};

// Running `node config.js --write-example` regenerates .env.example from the schema.
if (require.main === module && process.argv.includes('--write-example')) {
  require('node:fs').writeFileSync(`${__dirname}/.env.example`, generateExample(schema));
  console.log('Wrote .env.example');
} else {
  // Stops the app with a clear report if anything is missing or invalid.
  module.exports = envshield(schema, { exitOnError: true });
}
