// ESM entry point. The implementation lives in index.js (CommonJS) so that
// `require` and `import` always share one copy of the code.
import envshieldPackage from './index.js';

export const {
  envshield,
  generateExample,
  EnvShieldError,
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
} = envshieldPackage;

export default envshieldPackage.envshield;
