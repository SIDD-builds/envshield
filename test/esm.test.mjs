import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import envshieldDefault, { envshield, port, EnvShieldError } from '../src/index.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

describe('ESM entry point', () => {
  it('exposes named and default exports', () => {
    assert.equal(envshieldDefault, envshield);
    assert.equal(envshield({ PORT: port() }, { env: { PORT: '80' } }).PORT, 80);
  });

  it('shares one implementation with require()', () => {
    assert.equal(require('../src/index.js').EnvShieldError, EnvShieldError);
  });
});
