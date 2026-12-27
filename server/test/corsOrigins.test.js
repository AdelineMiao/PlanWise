const { test } = require('node:test');
const assert = require('node:assert/strict');
const { allowedOrigins } = require('../corsOrigins');
test('native origin is opt-in, preserving exact web origin', () => {
  assert.deepEqual(allowedOrigins('https://example.test', 'false'), ['https://example.test']);
  assert.deepEqual(allowedOrigins('https://example.test', 'true'), ['https://example.test','capacitor://localhost']);
});
