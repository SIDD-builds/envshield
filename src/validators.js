'use strict';

/** Marks objects created by envshield validators. */
const VALIDATOR = Symbol.for('envshield.validator');

/**
 * Options shared by every validator.
 * @template T
 * @typedef {Object} BaseOptions
 * @property {T} [default]       Used when the variable is missing, in every environment.
 * @property {T} [devDefault]    Used when the variable is missing and NODE_ENV is not "production".
 * @property {boolean} [optional] If true, a missing variable becomes `undefined` instead of an error.
 * @property {boolean} [secret]   If true, the value is never printed in errors, logs or JSON.
 * @property {string} [desc]      Description, shown in error messages and in `.env.example`.
 * @property {string} [example]   Example value written to `.env.example`.
 */

/**
 * A compiled validator: the spec for one environment variable.
 * @template T
 * @typedef {Object} Validator
 * @property {string} type
 * @property {(raw: string) => T} parse  Converts the raw string or throws an Error explaining why.
 * @property {T} [default]
 * @property {T} [devDefault]
 * @property {boolean} optional
 * @property {boolean} secret
 * @property {string} [desc]
 * @property {string} [example]
 * @property {ReadonlyArray<string>} [choices]
 */

/**
 * Creates a validator factory. Use it to add your own types.
 *
 * @template T
 * @param {string} type  Short name shown in `.env.example`, e.g. "duration".
 * @param {(raw: string, options: Record<string, any>) => T} parse
 *   Converts the trimmed raw string. Throw an Error with a message such as
 *   "must be a duration like 15m" when the value is invalid.
 * @returns {(options?: BaseOptions<T> & Record<string, any>) => Validator<T>}
 *
 * @example
 * const hex = makeValidator('hex', (raw) => {
 *   if (!/^[0-9a-f]+$/i.test(raw)) throw new Error('must be a hex string');
 *   return raw.toLowerCase();
 * });
 */
function makeValidator(type, parse) {
  if (typeof type !== 'string' || type.length === 0) {
    throw new TypeError('makeValidator: "type" must be a non-empty string');
  }
  if (typeof parse !== 'function') {
    throw new TypeError('makeValidator: "parse" must be a function');
  }

  return function validator(options = {}) {
    if (options === null || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError(`${type}(): options must be an object`);
    }
    return Object.freeze({
      [VALIDATOR]: true,
      type,
      parse: (raw) => parse(raw, options),
      default: options.default,
      devDefault: options.devDefault,
      optional: options.optional === true,
      secret: options.secret === true,
      desc: options.desc,
      example: options.example,
      choices: options.choices ? Object.freeze([...options.choices]) : undefined,
    });
  };
}

/**
 * @param {unknown} value
 * @returns {value is Validator<unknown>}
 */
function isValidator(value) {
  return Boolean(value && typeof value === 'object' && value[VALIDATOR] === true);
}

/** @param {string} raw @param {ReadonlyArray<string> | undefined} choices */
function checkChoices(raw, choices) {
  if (choices && !choices.includes(raw)) {
    throw new Error(`must be one of: ${choices.join(', ')}`);
  }
}

/**
 * A string.
 * Extra options: `minLength`, `maxLength`, `pattern` (RegExp), `choices` (string[]).
 */
const str = makeValidator('string', (raw, { minLength, maxLength, pattern, choices }) => {
  if (minLength !== undefined && raw.length < minLength) {
    throw new Error(`must be at least ${minLength} characters`);
  }
  if (maxLength !== undefined && raw.length > maxLength) {
    throw new Error(`must be at most ${maxLength} characters`);
  }
  if (pattern !== undefined && !pattern.test(raw)) {
    throw new Error(`must match ${pattern}`);
  }
  checkChoices(raw, choices);
  return raw;
});

/**
 * A number. Extra options: `min`, `max`, `integer` (boolean).
 */
const num = makeValidator('number', (raw, { min, max, integer }) => {
  const value = Number(raw);
  if (raw === '' || Number.isNaN(value)) throw new Error('must be a number');
  if (integer && !Number.isInteger(value)) throw new Error('must be an integer');
  if (min !== undefined && value < min) throw new Error(`must be >= ${min}`);
  if (max !== undefined && value > max) throw new Error(`must be <= ${max}`);
  return value;
});

/** A TCP port: an integer from 1 to 65535. */
const port = makeValidator('port', (raw) => {
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < 1 || value > 65535) {
    throw new Error('must be a port number between 1 and 65535');
  }
  return value;
});

const TRUE_WORDS = new Set(['true', '1', 'yes', 'y', 'on']);
const FALSE_WORDS = new Set(['false', '0', 'no', 'n', 'off']);

/** A boolean. Accepts true/false, 1/0, yes/no, y/n, on/off (any case). */
const bool = makeValidator('boolean', (raw) => {
  const word = raw.toLowerCase();
  if (TRUE_WORDS.has(word)) return true;
  if (FALSE_WORDS.has(word)) return false;
  throw new Error('must be a boolean (true/false, 1/0, yes/no, on/off)');
});

/**
 * An absolute URL, returned as a string.
 * Extra option: `protocols`, e.g. `['https']` or `['postgres', 'postgresql']`.
 */
const url = makeValidator('url', (raw, { protocols }) => {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('must be a valid absolute URL');
  }
  const protocol = parsed.protocol.slice(0, -1);
  if (protocols && !protocols.includes(protocol)) {
    throw new Error(`must use one of these protocols: ${protocols.join(', ')}`);
  }
  return raw;
});

/** An email address (format check only). */
const email = makeValidator('email', (raw) => {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) throw new Error('must be a valid email address');
  return raw;
});

/** A JSON value, parsed with `JSON.parse`. */
const json = makeValidator('json', (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('must be valid JSON');
  }
});

/**
 * A separated list, returned as an array. Items are trimmed; empty items are dropped.
 * Extra options: `separator` (default ","), `of` (a validator applied to each item).
 *
 * @example
 * list()                  // "a, b,c"  -> ['a', 'b', 'c']
 * list({ of: port() })    // "80,443"  -> [80, 443]
 */
const list = makeValidator('list', (raw, { separator = ',', of }) => {
  if (of !== undefined && !isValidator(of)) {
    throw new TypeError('list(): "of" must be a validator such as num() or url()');
  }
  const items = raw
    .split(separator)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (!of) return items;
  return items.map((item, index) => {
    try {
      return of.parse(item);
    } catch (error) {
      throw new Error(`item ${index + 1} ${error.message}`);
    }
  });
});

const oneOfValidator = makeValidator('oneOf', (raw, { choices }) => {
  checkChoices(raw, choices);
  return raw;
});

/**
 * One of a fixed set of strings.
 * @param {ReadonlyArray<string>} choices
 * @param {BaseOptions<string>} [options]
 *
 * @example
 * oneOf(['development', 'production', 'test'], { default: 'development' })
 */
function oneOf(choices, options = {}) {
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new TypeError('oneOf(): choices must be a non-empty array of strings');
  }
  return oneOfValidator({ ...options, choices });
}

module.exports = {
  makeValidator,
  isValidator,
  str,
  num,
  port,
  bool,
  url,
  email,
  json,
  list,
  oneOf,
};
