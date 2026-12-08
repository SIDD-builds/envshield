'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { str, num, port, bool, url, email, json, list, oneOf, makeValidator, isValidator } = require('../src');

describe('str()', () => {
  it('returns the string', () => {
    assert.equal(str().parse('hello'), 'hello');
  });

  it('enforces minLength and maxLength', () => {
    assert.throws(() => str({ minLength: 5 }).parse('abc'), /at least 5 characters/);
    assert.throws(() => str({ maxLength: 2 }).parse('abc'), /at most 2 characters/);
  });

  it('enforces pattern and choices', () => {
    assert.throws(() => str({ pattern: /^sk_/ }).parse('pk_123'), /must match/);
    assert.throws(() => str({ choices: ['a', 'b'] }).parse('c'), /one of: a, b/);
    assert.equal(str({ choices: ['a', 'b'] }).parse('b'), 'b');
  });
});

describe('num()', () => {
  it('converts to a number', () => {
    assert.equal(num().parse('3.5'), 3.5);
    assert.equal(num().parse('-2'), -2);
  });

  it('rejects non-numbers', () => {
    assert.throws(() => num().parse('abc'), /must be a number/);
  });

  it('enforces integer, min and max', () => {
    assert.throws(() => num({ integer: true }).parse('1.5'), /integer/);
    assert.throws(() => num({ min: 10 }).parse('5'), />= 10/);
    assert.throws(() => num({ max: 10 }).parse('11'), /<= 10/);
  });
});

describe('port()', () => {
  it('accepts valid ports', () => {
    assert.equal(port().parse('8080'), 8080);
    assert.equal(port().parse('1'), 1);
    assert.equal(port().parse('65535'), 65535);
  });

  it('rejects invalid ports', () => {
    for (const bad of ['0', '65536', '80.5', '-1', 'http', '1e3']) {
      assert.throws(() => port().parse(bad), /between 1 and 65535/, bad);
    }
  });
});

describe('bool()', () => {
  it('understands common spellings', () => {
    for (const yes of ['true', 'TRUE', '1', 'yes', 'y', 'on']) assert.equal(bool().parse(yes), true, yes);
    for (const no of ['false', 'False', '0', 'no', 'n', 'off']) assert.equal(bool().parse(no), false, no);
  });

  it('rejects anything else', () => {
    assert.throws(() => bool().parse('maybe'), /must be a boolean/);
  });
});

describe('url()', () => {
  it('accepts absolute URLs and returns the string', () => {
    assert.equal(url().parse('https://example.com/a'), 'https://example.com/a');
  });

  it('rejects relative or broken URLs', () => {
    assert.throws(() => url().parse('/just/a/path'), /valid absolute URL/);
  });

  it('enforces protocols', () => {
    const db = url({ protocols: ['postgres', 'postgresql'] });
    assert.equal(db.parse('postgres://u:p@localhost/db'), 'postgres://u:p@localhost/db');
    assert.throws(() => db.parse('mysql://localhost/db'), /postgres, postgresql/);
  });
});

describe('email()', () => {
  it('checks the format', () => {
    assert.equal(email().parse('dev@example.com'), 'dev@example.com');
    assert.throws(() => email().parse('not-an-email'), /valid email/);
  });
});

describe('json()', () => {
  it('parses JSON', () => {
    assert.deepEqual(json().parse('{"a":[1,2]}'), { a: [1, 2] });
  });

  it('rejects invalid JSON', () => {
    assert.throws(() => json().parse('{a:1}'), /valid JSON/);
  });
});

describe('list()', () => {
  it('splits, trims and drops empty items', () => {
    assert.deepEqual(list().parse(' a, b ,,c '), ['a', 'b', 'c']);
  });

  it('supports a custom separator', () => {
    assert.deepEqual(list({ separator: ';' }).parse('a;b'), ['a', 'b']);
  });

  it('validates each item with "of"', () => {
    assert.deepEqual(list({ of: port() }).parse('80, 443'), [80, 443]);
    assert.throws(() => list({ of: port() }).parse('80,nope'), /item 2 must be a port/);
  });

  it('rejects a non-validator "of"', () => {
    assert.throws(() => list({ of: 'port' }).parse('80'), /"of" must be a validator/);
  });
});

describe('oneOf()', () => {
  it('accepts only the listed choices', () => {
    const level = oneOf(['debug', 'info']);
    assert.equal(level.parse('info'), 'info');
    assert.throws(() => level.parse('trace'), /one of: debug, info/);
  });

  it('requires a non-empty array', () => {
    assert.throws(() => oneOf([]), TypeError);
    assert.throws(() => oneOf('a,b'), TypeError);
  });
});

describe('makeValidator()', () => {
  it('creates custom validators that get their options', () => {
    const multiple = makeValidator('multiple', (raw, { of = 1 }) => {
      const value = Number(raw);
      if (value % of !== 0) throw new Error(`must be a multiple of ${of}`);
      return value;
    });
    const spec = multiple({ of: 5, default: 10 });
    assert.equal(isValidator(spec), true);
    assert.equal(spec.default, 10);
    assert.equal(spec.parse('15'), 15);
    assert.throws(() => spec.parse('7'), /multiple of 5/);
  });

  it('validates its own arguments', () => {
    assert.throws(() => makeValidator('', () => 1), TypeError);
    assert.throws(() => makeValidator('x', null), TypeError);
    assert.throws(() => str('oops'), /options must be an object/);
  });

  it('returns frozen specs', () => {
    assert.equal(Object.isFrozen(str()), true);
  });
});
