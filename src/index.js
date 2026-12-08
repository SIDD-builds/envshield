'use strict';

const { inspect } = require('node:util');
const { EnvShieldError } = require('./errors');
const validators = require('./validators');

const { isValidator } = validators;

/** Names envshield adds to the returned object, so they cannot be schema keys. */
const RESERVED_KEYS = new Set(['isProduction', 'isDevelopment', 'isTest', 'toJSON']);

/** Property names that tools probe for; reading them must not throw. */
const PROBED_KEYS = new Set(['then', 'toJSON', 'inspect', 'asymmetricMatch', '$$typeof', 'nodeType']);

const MASK = '[secret]';
const MAX_SHOWN_LENGTH = 40;

/**
 * @typedef {Object} EnvShieldOptions
 * @property {Record<string, string | undefined>} [env]  Where to read variables from. Default: `process.env`.
 * @property {boolean} [exitOnError]  Print the report to stderr and exit with code 1 instead of throwing.
 * @property {boolean} [strict]  Throw when reading a key that is not in the schema. Default: true.
 */

/**
 * Validates environment variables against a schema and returns them converted
 * to the right types. Every problem is collected and reported together.
 *
 * @template {Record<string, import('./validators').Validator<any>>} S
 * @param {S} schema  One validator per variable, e.g. `{ PORT: port({ default: 3000 }) }`.
 * @param {EnvShieldOptions} [options]
 * @returns {Readonly<Record<keyof S, any>> & { isProduction: boolean, isDevelopment: boolean, isTest: boolean }}
 * @throws {EnvShieldError} When a variable is missing or invalid (unless `exitOnError` is set).
 *
 * @example
 * const env = envshield({
 *   PORT: port({ default: 3000 }),
 *   DATABASE_URL: url({ secret: true }),
 * });
 * env.PORT; // 3000 (a number)
 */
function envshield(schema, options = {}) {
  assertSchema(schema);
  const { env: source = process.env, exitOnError = false, strict = true } = options;
  if (source === null || typeof source !== 'object') {
    throw new TypeError('envshield: options.env must be an object');
  }

  const rawNodeEnv = typeof source.NODE_ENV === 'string' ? source.NODE_ENV.trim() : undefined;
  const isProductionRaw = rawNodeEnv === 'production';

  /** @type {import('./errors').EnvIssue[]} */
  const issues = [];
  /** @type {Record<string, unknown>} */
  const result = {};

  for (const key of Object.keys(schema)) {
    const spec = schema[key];
    const raw = source[key];
    const value = raw === undefined || raw === null ? '' : String(raw).trim();

    if (value === '') {
      if (spec.default !== undefined) {
        result[key] = spec.default;
      } else if (spec.devDefault !== undefined && !isProductionRaw) {
        result[key] = spec.devDefault;
      } else if (spec.optional) {
        result[key] = undefined;
      } else {
        issues.push({ key, message: missingMessage(spec, isProductionRaw) });
      }
      continue;
    }

    try {
      result[key] = spec.parse(value);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const shown = spec.secret ? '' : ` (got ${JSON.stringify(truncate(value))})`;
      issues.push({ key, message: `${reason}${shown}` });
    }
  }

  if (issues.length > 0) {
    const error = new EnvShieldError(issues);
    if (exitOnError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const nodeEnv = typeof result.NODE_ENV === 'string' ? result.NODE_ENV : rawNodeEnv;
  const secretKeys = Object.keys(schema).filter((key) => schema[key].secret);
  const masked = () => {
    const copy = { ...result };
    for (const key of secretKeys) {
      if (copy[key] !== undefined) copy[key] = MASK;
    }
    return copy;
  };

  Object.defineProperties(result, {
    isProduction: { value: nodeEnv === 'production' },
    isDevelopment: { value: nodeEnv === 'development' },
    isTest: { value: nodeEnv === 'test' },
    toJSON: { value: masked },
    [inspect.custom]: { value: (depth, inspectOptions) => inspect(masked(), inspectOptions) },
  });
  Object.freeze(result);

  return strict ? guard(result, Object.keys(schema)) : result;
}

/**
 * Wraps the result so typos such as `env.DATABSE_URL` throw instead of returning undefined.
 * @param {Record<string, unknown>} target
 * @param {string[]} keys
 */
function guard(target, keys) {
  const readOnly = () => {
    throw new TypeError('envshield: the env object is read-only');
  };
  return new Proxy(target, {
    get(obj, prop, receiver) {
      if (typeof prop === 'symbol' || prop in obj || PROBED_KEYS.has(prop)) {
        return Reflect.get(obj, prop, receiver);
      }
      const suggestion = closest(prop, keys);
      const hint = suggestion ? ` Did you mean "${suggestion}"?` : '';
      throw new ReferenceError(`envshield: "${prop}" is not in your env schema.${hint}`);
    },
    set: readOnly,
    defineProperty: readOnly,
    deleteProperty: readOnly,
  });
}

/** @param {unknown} schema */
function assertSchema(schema) {
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) {
    throw new TypeError('envshield: schema must be an object such as { PORT: port() }');
  }
  for (const [key, spec] of Object.entries(schema)) {
    if (RESERVED_KEYS.has(key)) {
      throw new TypeError(`envshield: "${key}" is reserved and cannot be used as a schema key`);
    }
    if (!isValidator(spec)) {
      throw new TypeError(
        `envshield: "${key}" must be a validator such as str(), num() or port() — did you forget the ()?`,
      );
    }
  }
}

/**
 * @param {import('./validators').Validator<unknown>} spec
 * @param {boolean} isProduction
 */
function missingMessage(spec, isProduction) {
  let message = 'is required but missing';
  if (spec.desc) message += ` — ${spec.desc}`;
  if (isProduction && spec.devDefault !== undefined) {
    message += ' (devDefault is not used in production)';
  }
  return message;
}

/** @param {string} value */
function truncate(value) {
  return value.length > MAX_SHOWN_LENGTH ? `${value.slice(0, MAX_SHOWN_LENGTH)}…` : value;
}

/**
 * Returns the schema key closest to `name`, if it is close enough to be a likely typo.
 * @param {string} name
 * @param {string[]} keys
 */
function closest(name, keys) {
  let best;
  let bestDistance = Infinity;
  for (const key of keys) {
    const distance = levenshtein(name.toUpperCase(), key.toUpperCase());
    if (distance < bestDistance) {
      best = key;
      bestDistance = distance;
    }
  }
  return bestDistance <= Math.max(2, Math.floor(name.length / 4)) ? best : undefined;
}

/** @param {string} a @param {string} b */
function levenshtein(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Generates the contents of a `.env.example` file from a schema.
 * Secret values are always left blank unless you set an `example`.
 *
 * @param {Record<string, import('./validators').Validator<any>>} schema
 * @returns {string}
 *
 * @example
 * fs.writeFileSync('.env.example', generateExample(schema));
 */
function generateExample(schema) {
  assertSchema(schema);
  const blocks = Object.entries(schema).map(([key, spec]) => {
    const tags = [spec.type];
    const hasDefault = spec.default !== undefined;
    if (!hasDefault && !spec.optional) tags.push(spec.devDefault !== undefined ? 'required in production' : 'required');
    if (spec.optional) tags.push('optional');
    if (spec.secret) tags.push('secret');
    if (spec.choices) tags.push(`one of: ${spec.choices.join(' | ')}`);

    let comment = `# ${key} (${tags.join(', ')})`;
    if (spec.desc) comment += ` — ${spec.desc}`;
    if (hasDefault && !spec.secret) comment += `. Default: ${formatValue(spec.default)}`;

    let value = '';
    if (spec.example !== undefined) value = spec.example;
    else if (!spec.secret && hasDefault) value = formatValue(spec.default);
    else if (!spec.secret && spec.devDefault !== undefined) value = formatValue(spec.devDefault);

    return `${comment}\n${key}=${value}`;
  });
  return `${blocks.join('\n\n')}\n`;
}

/** @param {unknown} value */
function formatValue(value) {
  if (Array.isArray(value)) return value.join(',');
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

module.exports = {
  envshield,
  generateExample,
  EnvShieldError,
  ...validators,
};
module.exports.default = envshield;
