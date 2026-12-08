# envshield

[![npm version](https://img.shields.io/npm/v/@siddd18/envshield.svg)](https://www.npmjs.com/package/@siddd18/envshield)
[![CI](https://github.com/SIDD-builds/envshield/actions/workflows/ci.yml/badge.svg)](https://github.com/SIDD-builds/envshield/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![types: included](https://img.shields.io/badge/types-included-blue.svg)

**Validate, type and protect your environment variables at startup.** Your app either starts with
correct config or refuses to start and tells you exactly what's wrong.

- **Typed values**: `PORT` comes back as a number, `DEBUG` as a boolean, `CORS_ORIGINS` as an array
- **One report, every problem**: no more fix-one-restart-find-the-next
- **Typos throw**: `env.DATABSE_URL` throws *Did you mean "DATABASE_URL"?* instead of returning `undefined`
- **Secrets stay secret**: never shown in error messages, `console.log(env)` or `JSON.stringify(env)`
- **Dev defaults**: `devDefault` gives a fallback that is ignored in production
- **`.env.example` generator** built from your schema, so the docs can't go stale
- **Zero dependencies**, CommonJS + ESM, TypeScript types included, Node 18+

## Before / after

```js
// ❌ Before: strings everywhere, silent undefined, crashes at 3am
const port = process.env.PORT || 3000;            // "3000" (a string!)
const debug = process.env.DEBUG === 'true';       // "1"? "yes"? → false
db.connect(process.env.DATABSE_URL);              // typo → undefined → runtime crash later
```

```js
// ✅ After: checked once at startup, typed everywhere
const env = envshield({
  PORT: port({ default: 3000 }),
  DEBUG: bool({ default: false }),
  DATABASE_URL: url({ secret: true }),
});

env.PORT;          // 3000 (number)
env.DEBUG;         // true for "true", "1", "yes", "on"
env.DATABSE_URL;   // ReferenceError: "DATABSE_URL" is not in your env schema. Did you mean "DATABASE_URL"?
```

## Installation

```bash
npm install @siddd18/envshield
```

Requires Node.js 18 or newer. envshield only validates; it doesn't read `.env` files. Load them with
Node's built-in `node --env-file=.env app.js` (Node 20.6+) or with [`dotenv`](https://www.npmjs.com/package/dotenv).

## Quick start

```js
// config.js
const { envshield, port, url, str, bool, list, oneOf } = require('@siddd18/envshield');
// or: import { envshield, port, url, str, bool, list, oneOf } from '@siddd18/envshield';

module.exports = envshield({
  NODE_ENV: oneOf(['development', 'production', 'test'], { default: 'development' }),
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ secret: true, desc: 'Postgres connection string' }),
  JWT_SECRET: str({ secret: true, minLength: 32, devDefault: 'dev-only-secret-change-me-0123456789' }),
  DEBUG: bool({ default: false }),
  CORS_ORIGINS: list({ default: [] }),
});
```

```js
// anywhere else
const env = require('./config');
app.listen(env.PORT);
```

If something is wrong, you get **one** report with every problem:

```text
envshield: 3 environment variables are missing or invalid:

  ✖ PORT          must be a port number between 1 and 65535 (got "abc")
  ✖ DATABASE_URL  is required but missing — Postgres connection string
  ✖ JWT_SECRET    must be at least 32 characters

Fix these in your environment (or .env file) and restart the app.
```

Notice that `JWT_SECRET`'s value is not printed, because it's marked `secret`.

## Express example

```js
const express = require('express');
const { envshield, port, url, list, bool } = require('@siddd18/envshield');

const env = envshield(
  {
    PORT: port({ default: 3000 }),
    DATABASE_URL: url({ protocols: ['postgres', 'postgresql'], secret: true }),
    CORS_ORIGINS: list({ default: ['http://localhost:5173'] }),
    LOG_REQUESTS: bool({ default: true }),
  },
  { exitOnError: true }, // print the report and exit(1) instead of throwing
);

const app = express();
app.get('/health', (req, res) => res.json({ ok: true }));
app.listen(env.PORT, () => console.log('Config:', env)); // secrets print as [secret]
```

A complete runnable app is in [`examples/express-app`](examples/express-app).

## API

### `envshield(schema, options?)`

Validates the variables described by `schema` and returns a frozen object with the converted values.

| Option        | Type      | Default       | Description                                                        |
| ------------- | --------- | ------------- | ------------------------------------------------------------------ |
| `env`         | `object`  | `process.env` | Where to read the variables from (handy in tests).                 |
| `exitOnError` | `boolean` | `false`       | Print the report to stderr and `process.exit(1)` instead of throwing. |
| `strict`      | `boolean` | `true`        | Throw when reading a key that isn't in the schema (catches typos).  |

**Returns** the env object, which has:

- one property per schema key, with the converted value
- `isProduction`, `isDevelopment`, `isTest`: booleans based on `NODE_ENV`
- secrets masked as `[secret]` in `console.log` / `util.inspect` / `JSON.stringify`, while reading `env.KEY` directly still gives the real value

**Throws** `EnvShieldError` if any variable is missing or invalid. `error.message` is the printable report;
`error.issues` is an array of `{ key, message }`.

Empty strings count as missing, and every value is trimmed before validation.

### Common options (every validator)

| Option       | Description                                                                          |
| ------------ | ------------------------------------------------------------------------------------ |
| `default`    | Value used when the variable is missing.                                             |
| `devDefault` | Value used when missing **and** `NODE_ENV` isn't `production`. Perfect for local dev. |
| `optional`   | Missing becomes `undefined` instead of an error.                                     |
| `secret`     | Never show the value in errors, logs or JSON.                                        |
| `desc`       | Description shown in error messages and in `.env.example`.                           |
| `example`    | Example value written to `.env.example`.                                             |

### Validators

| Validator               | Returns    | Extra options                                    | Example input → output              |
| ----------------------- | ---------- | ------------------------------------------------ | ----------------------------------- |
| `str()`                 | `string`   | `minLength`, `maxLength`, `pattern`, `choices`   | `"api"` → `"api"`                   |
| `num()`                 | `number`   | `min`, `max`, `integer`                          | `"0.5"` → `0.5`                     |
| `port()`                | `number`   | (none)                                           | `"8080"` → `8080`                   |
| `bool()`                | `boolean`  | (none)                                           | `"yes"` / `"1"` / `"on"` → `true`   |
| `url()`                 | `string`   | `protocols` (e.g. `['https']`)                   | `"https://x.com"` → `"https://x.com"` |
| `email()`               | `string`   | (none)                                           | `"a@b.co"` → `"a@b.co"`             |
| `json()`                | `any`      | (none)                                           | `'{"a":1}'` → `{ a: 1 }`            |
| `list()`                | `array`    | `separator` (default `,`), `of` (item validator) | `"a, b"` → `['a', 'b']`             |
| `oneOf(choices)`        | union      | (none)                                           | `oneOf(['info','debug'])`           |

```js
list({ of: port() })                                   // "80,443" → [80, 443]
url({ protocols: ['postgres', 'postgresql'] })         // rejects mysql://...
str({ pattern: /^sk_(test|live)_/, secret: true })     // Stripe-style keys
num({ integer: true, min: 1, max: 10 })
```

### `makeValidator(type, parse)`

Create your own validator. `parse` receives the trimmed string (and the options object) and either
returns the converted value or throws an `Error` whose message says what's wrong.

```js
const { makeValidator } = require('@siddd18/envshield');

const duration = makeValidator('duration', (raw) => {
  const match = /^(\d+)(ms|s|m|h)$/.exec(raw);
  if (!match) throw new Error('must be a duration like 500ms, 30s, 15m or 2h');
  const unit = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[match[2]];
  return Number(match[1]) * unit;
});

const env = envshield({ SESSION_TTL: duration({ default: 900_000 }) });
```

### `generateExample(schema)`

Returns the text of a `.env.example` file generated from your schema. Secrets are left blank.

```js
const fs = require('node:fs');
fs.writeFileSync('.env.example', generateExample(schema));
```

```bash
# PORT (port) — HTTP port. Default: 3000
PORT=3000

# DATABASE_URL (url, required, secret) — Postgres connection string
DATABASE_URL=
```

### `EnvShieldError`

```js
const { envshield, EnvShieldError } = require('@siddd18/envshield');

try {
  envshield(schema);
} catch (error) {
  if (error instanceof EnvShieldError) {
    console.error(error.issues); // [{ key: 'PORT', message: 'must be a port number ...' }]
  }
}
```

## TypeScript

Types are included and inferred from the schema, so there's nothing to declare twice:

```ts
import { envshield, port, url, oneOf } from '@siddd18/envshield';

const env = envshield({
  NODE_ENV: oneOf(['development', 'production'], { default: 'development' }),
  PORT: port({ default: 3000 }),
  SENTRY_DSN: url({ optional: true }),
});

env.PORT;        // number
env.NODE_ENV;    // 'development' | 'production'
env.SENTRY_DSN;  // string | undefined
env.PROT;        // ❌ compile error
```

## Testing your app

Pass `env` to validate a plain object instead of `process.env`:

```js
const env = envshield(schema, { env: { PORT: '4000', DATABASE_URL: 'postgres://localhost/test' } });
```

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). In short:

```bash
git clone https://github.com/SIDD-builds/envshield.git
cd envshield
npm install
npm run check   # lint + tests + type tests
```

## Versioning

envshield follows [Semantic Versioning](https://semver.org). See [CHANGELOG.md](CHANGELOG.md) for releases.

## License

[MIT](LICENSE) © Siddhanth Shiraguppi
