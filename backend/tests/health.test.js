const test = require('node:test');
const assert = require('node:assert/strict');
const supertest = require('supertest');
const app = require('../src/app');

test('health endpoint reports a healthy API', async () => {
  const response = await supertest(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.status, 'ok');
});

test('unknown routes return the standard error shape', async () => {
  const response = await supertest(app).get('/api/v1/missing');
  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(typeof response.body.message, 'string');
});
