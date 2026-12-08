'use strict';

/**
 * @typedef {Object} EnvIssue
 * @property {string} key      The environment variable name.
 * @property {string} message  What is wrong with it (never contains secret values).
 */

/**
 * Thrown when one or more environment variables are missing or invalid.
 * `message` is a ready-to-print report; `issues` is the structured list.
 */
class EnvShieldError extends Error {
  /**
   * @param {EnvIssue[]} issues
   */
  constructor(issues) {
    super(formatReport(issues));
    this.name = 'EnvShieldError';
    /** @type {ReadonlyArray<EnvIssue>} */
    this.issues = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
  }
}

/**
 * Builds a human-readable report listing every problem at once.
 * @param {EnvIssue[]} issues
 * @returns {string}
 */
function formatReport(issues) {
  const width = Math.max(...issues.map((issue) => issue.key.length));
  const noun = issues.length === 1 ? 'variable is' : 'variables are';
  const lines = issues.map((issue) => `  ✖ ${issue.key.padEnd(width)}  ${issue.message}`);
  return [
    `envshield: ${issues.length} environment ${noun} missing or invalid:`,
    '',
    ...lines,
    '',
    'Fix these in your environment (or .env file) and restart the app.',
  ].join('\n');
}

module.exports = { EnvShieldError, formatReport };
