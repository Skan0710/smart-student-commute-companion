/**
 * Import zod from here. Validation messages reach students through rejected forms, so keep them short
 * and plain. A message given on a schema still takes priority over these.
 */

const { z } = require('zod');

const kind = (value) =>
  value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isNaN(value) ? 'nan' : typeof value;
const quoted = (values) => values.map((v) => `'${v}'`).join(' | ');

function sizeMessage(issue, small) {
  const limit = small ? issue.minimum : issue.maximum;
  const atLeast = small ? 'at least' : 'at most';
  if (issue.origin === 'string') return `String must contain ${atLeast} ${limit} character(s)`;
  if (issue.origin === 'array') return `Array must contain ${atLeast} ${limit} element(s)`;
  const than = small ? 'greater than' : 'less than';
  return `Number must be ${than}${issue.inclusive ? ' or equal to' : ''} ${limit}`;
}

z.config({
  customError: (issue) => {
    switch (issue.code) {
      case 'invalid_type':
        if (issue.input === undefined) return 'Required';
        return `Expected ${issue.expected === 'int' ? 'integer' : issue.expected}, received ${kind(issue.input)}`;
      case 'invalid_value':
        if (issue.input === undefined) return 'Required';
        if (typeof issue.input !== 'string') return `Expected ${quoted(issue.values)}, received ${kind(issue.input)}`;
        return `Invalid enum value. Expected ${quoted(issue.values)}, received '${issue.input}'`;
      case 'too_small':
        return sizeMessage(issue, true);
      case 'too_big':
        return sizeMessage(issue, false);
      case 'invalid_format':
        if (issue.format === 'regex') return 'Invalid';
        return `Invalid ${issue.format}`;
      default:
        return undefined;
    }
  }
});

module.exports = { z };
