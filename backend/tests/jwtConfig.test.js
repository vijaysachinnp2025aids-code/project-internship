const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const getJwtSecrets = require('../src/config/jwt');
const verifyAccessToken = require('../src/utils/accessToken');

test('JWT configuration rejects missing secrets', () => {
  assert.throws(() => getJwtSecrets({}), /JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set/);
});

test('JWT configuration rejects short secrets', () => {
  assert.throws(() => getJwtSecrets({
    JWT_ACCESS_SECRET: 'short',
    JWT_REFRESH_SECRET: 'also-short',
  }), /at least 32 characters/);
});

test('JWT configuration requires distinct secrets', () => {
  const secret = 'a'.repeat(48);
  assert.throws(() => getJwtSecrets({
    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
  }), /must be different/);
});

test('JWT configuration accepts strong distinct secrets', () => {
  const result = getJwtSecrets({
    JWT_ACCESS_SECRET: 'a'.repeat(48),
    JWT_REFRESH_SECRET: 'b'.repeat(48),
  });
  assert.equal(result.access.length, 48);
  assert.equal(result.refresh.length, 48);
});

test('access-token verification does not use a built-in secret', () => {
  const previousAccess = process.env.JWT_ACCESS_SECRET;
  const previousRefresh = process.env.JWT_REFRESH_SECRET;
  process.env.JWT_ACCESS_SECRET = '';
  process.env.JWT_REFRESH_SECRET = '';

  try {
    const token = jwt.sign({ sub: 'user-id' }, 'development-access-secret');
    assert.throws(() => verifyAccessToken(token), /JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set/);
  } finally {
    if (previousAccess === undefined) delete process.env.JWT_ACCESS_SECRET;
    else process.env.JWT_ACCESS_SECRET = previousAccess;
    if (previousRefresh === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = previousRefresh;
  }
});
