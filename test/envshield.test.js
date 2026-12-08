'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { inspect } = require('node:util');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const {
  envshield,
  generateExample,
  EnvShieldError,
  str,
  num,
  port,
  bool,
  url,
  list,
  oneOf,
} = require('../src');

describe('envshield()', () => {
  it('returns converted values', () => {
    const env = envshield(
      {
        PORT: port(),
        DEBUG: bool(),
        RATE: num(),
        ORIGINS: list(),
        NAME: str(),
      },
      { env: { PORT: '8080', DEBUG: 'yes', RATE: '0.5', ORIGINS: 'a.com, b.com', NAME: ' api ' } },
    );
    assert.equal(env.PORT, 8080);
    assert.equal(env.DEBUG, true);
    assert.equal(env.RATE, 0.5);
    assert.deepEqual(env.ORIGINS, ['a.com', 'b.com']);
    assert.equal(env.NAME, 'api', 'values are trimmed');
  });

  it('uses defaults for missing or empty values', () => {
    const env = envshield(
      { PORT: port({ default: 3000 }), DEBUG: bool({ default: false }) },
      { env: { DEBUG: '' } },
    );
    assert.equal(env.PORT, 3000);
    assert.equal(env.DEBUG, false);
  });

  it('uses devDefault outside production only', () => {
    const schema = { SECRET: str({ devDefault: 'dev-secret' }) };
    assert.equal(envshield(schema, { env: {} }).SECRET, 'dev-secret');
    assert.equal(envshield(schema, { env: { NODE_ENV: 'test' } }).SECRET, 'dev-secret');
    assert.throws(
      () => envshield(schema, { env: { NODE_ENV: 'production' } }),
      /devDefault is not used in production/,
    );
  });

  it('returns undefined for missing optional values', () => {
    const env = envshield({ SENTRY_DSN: url({ optional: true }) }, { env: {} });
    assert.equal(env.SENTRY_DSN, undefined);
    assert.equal('SENTRY_DSN' in env, true);
  });

  it('reports every problem at once', () => {
    let caught;
    try {
      envshield(
        {
          DATABASE_URL: url({ desc: 'Postgres connection string' }),
          PORT: port(),
          DEBUG: bool(),
        },
        { env: { PORT: 'abc', DEBUG: 'maybe' } },
      );
    } catch (error) {
      caught = error;
    }
    assert.ok(caught instanceof EnvShieldError);
    assert.equal(caught.name, 'EnvShieldError');
    assert.deepEqual(
      caught.issues.map((issue) => issue.key),
      ['DATABASE_URL', 'PORT', 'DEBUG'],
    );
    assert.match(caught.message, /3 environment variables are missing or invalid/);
    assert.match(caught.message, /DATABASE_URL\s+is required but missing — Postgres connection string/);
    assert.match(caught.message, /PORT\s+must be a port number between 1 and 65535 \(got "abc"\)/);
  });

  it('never prints secret values in errors', () => {
    assert.throws(
      () =>
        envshield({ JWT_SECRET: str({ secret: true, minLength: 32 }) }, { env: { JWT_SECRET: 'hunter2' } }),
      (error) => {
        assert.match(error.message, /at least 32 characters/);
        assert.doesNotMatch(error.message, /hunter2/);
        return true;
      },
    );
  });

  it('truncates long values in errors', () => {
    assert.throws(
      () => envshield({ PORT: port() }, { env: { PORT: 'x'.repeat(100) } }),
      (error) => error.message.includes('…') && !error.message.includes('x'.repeat(41)),
    );
  });

  it('masks secrets when logged or serialised', () => {
    const env = envshield(
      { API_KEY: str({ secret: true }), PORT: port() },
      { env: { API_KEY: 'sk_live_123', PORT: '80' } },
    );
    assert.equal(env.API_KEY, 'sk_live_123', 'the real value is still readable');
    assert.doesNotMatch(inspect(env), /sk_live_123/);
    assert.match(inspect(env), /\[secret\]/);
    assert.deepEqual(JSON.parse(JSON.stringify(env)), { API_KEY: '[secret]', PORT: 80 });
  });

  it('throws on typos and suggests the right key', () => {
    const env = envshield({ DATABASE_URL: url() }, { env: { DATABASE_URL: 'postgres://localhost/db' } });
    assert.throws(() => env.DATABSE_URL, /"DATABSE_URL" is not in your env schema\. Did you mean "DATABASE_URL"\?/);
    assert.throws(() => env.SOMETHING_ELSE, (error) => error instanceof ReferenceError && !/Did you mean/.test(error.message));
  });

  it('allows unknown keys when strict is false', () => {
    const env = envshield({ PORT: port({ default: 1 }) }, { env: {}, strict: false });
    assert.equal(env.NOPE, undefined);
  });

  it('is read-only', () => {
    const env = envshield({ PORT: port({ default: 1 }) }, { env: {} });
    assert.throws(() => {
      env.PORT = 2;
    }, /read-only/);
    assert.throws(() => {
      delete env.PORT;
    }, /read-only/);
  });

  it('works with spread, Object.keys and await', async () => {
    const env = envshield({ A: str({ default: 'a' }), B: num({ default: 2 }) }, { env: {} });
    assert.deepEqual(Object.keys(env), ['A', 'B']);
    assert.deepEqual({ ...env }, { A: 'a', B: 2 });
    const awaited = await Promise.resolve(env);
    assert.equal(awaited.A, 'a');
  });

  it('adds isProduction / isDevelopment / isTest helpers', () => {
    const schema = { NODE_ENV: oneOf(['development', 'production', 'test'], { default: 'development' }) };
    const dev = envshield(schema, { env: {} });
    assert.equal(dev.isDevelopment, true);
    assert.equal(dev.isProduction, false);
    const prod = envshield(schema, { env: { NODE_ENV: 'production' } });
    assert.equal(prod.isProduction, true);
    assert.equal(envshield({}, { env: { NODE_ENV: 'test' } }).isTest, true);
  });

  it('reads process.env by default', () => {
    process.env.ENVSHIELD_TEST_VALUE = '42';
    try {
      assert.equal(envshield({ ENVSHIELD_TEST_VALUE: num() }).ENVSHIELD_TEST_VALUE, 42);
    } finally {
      delete process.env.ENVSHIELD_TEST_VALUE;
    }
  });

  it('rejects bad schemas with a helpful message', () => {
    assert.throws(() => envshield(null), /schema must be an object/);
    assert.throws(() => envshield({ PORT: port }), /did you forget the \(\)\?/);
    assert.throws(() => envshield({ PORT: 3000 }), /must be a validator/);
    assert.throws(() => envshield({ isProduction: bool() }), /reserved/);
  });

  it('prints the report and exits with code 1 when exitOnError is set', () => {
    const entry = path.join(__dirname, '..', 'src', 'index.js');
    const script = `require(${JSON.stringify(entry)}).envshield({ PORT: require(${JSON.stringify(entry)}).port() }, { env: { PORT: 'abc' }, exitOnError: true }); console.log('unreachable');`;
    assert.throws(
      () => execFileSync(process.execPath, ['-e', script], { stdio: 'pipe' }),
      (error) => {
        assert.equal(error.status, 1);
        assert.match(error.stderr.toString(), /PORT\s+must be a port number/);
        assert.doesNotMatch(error.stdout.toString(), /unreachable/);
        return true;
      },
    );
  });
});

describe('generateExample()', () => {
  it('builds a .env.example file from the schema', () => {
    const output = generateExample({
      NODE_ENV: oneOf(['development', 'production'], { default: 'development' }),
      PORT: port({ default: 3000, desc: 'HTTP port' }),
      DATABASE_URL: url({ secret: true, desc: 'Postgres connection string' }),
      JWT_SECRET: str({ secret: true, devDefault: 'dev-only' }),
      CORS_ORIGINS: list({ default: ['http://localhost:5173'] }),
      SENTRY_DSN: url({ optional: true, example: 'https://key@sentry.io/1' }),
    });

    assert.equal(
      output,
      [
        '# NODE_ENV (oneOf, one of: development | production). Default: development',
        'NODE_ENV=development',
        '',
        '# PORT (port) — HTTP port. Default: 3000',
        'PORT=3000',
        '',
        '# DATABASE_URL (url, required, secret) — Postgres connection string',
        'DATABASE_URL=',
        '',
        '# JWT_SECRET (string, required in production, secret)',
        'JWT_SECRET=',
        '',
        '# CORS_ORIGINS (list). Default: http://localhost:5173',
        'CORS_ORIGINS=http://localhost:5173',
        '',
        '# SENTRY_DSN (url, optional)',
        'SENTRY_DSN=https://key@sentry.io/1',
        '',
      ].join('\n'),
    );
  });
});
