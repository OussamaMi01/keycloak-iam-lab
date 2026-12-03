import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware, requireRealmRole } from '../src/auth.js';

const demoTokens = {
  reader: { sub: 'user-alice', preferred_username: 'alice', realm_access: { roles: ['api-reader'] } },
  admin: { sub: 'user-bob', preferred_username: 'bob', realm_access: { roles: ['api-reader', 'api-admin'] } },
  unknown: { sub: 'user-charlie', preferred_username: 'charlie', realm_access: { roles: [] } },
};

const authMiddleware = createAuthMiddleware({
  verifyAccessToken: async (token) => {
    const payload = demoTokens[token];
    if (!payload) throw new Error('synthetic invalid token');
    return { payload };
  },
});

const app = createApp({ authMiddleware });

test('health endpoint is public', async () => {
  const response = await request(app).get('/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
});

test('reader can access protected resources', async () => {
  const response = await request(app)
    .get('/api/v1/resources')
    .set('Authorization', 'Bearer reader');
  assert.equal(response.status, 200);
  assert.equal(response.body.user, 'alice');
});

test('reader is denied access to admin policy route', async () => {
  const response = await request(app)
    .get('/api/v1/admin/policies')
    .set('Authorization', 'Bearer reader');
  assert.equal(response.status, 403);
});

test('admin can access admin policy route', async () => {
  const response = await request(app)
    .get('/api/v1/admin/policies')
    .set('Authorization', 'Bearer admin');
  assert.equal(response.status, 200);
  assert.equal(response.body.user, 'bob');
});

test('missing token returns 401', async () => {
  const response = await request(app).get('/api/v1/resources');
  assert.equal(response.status, 401);
  assert.match(response.headers['www-authenticate'], /^Bearer/);
});

test('malformed bearer header returns 401', async () => {
  const response = await request(app)
    .get('/api/v1/resources')
    .set('Authorization', 'Basic abc');
  assert.equal(response.status, 401);
});

test('invalid bearer token returns 401', async () => {
  const response = await request(app)
    .get('/api/v1/resources')
    .set('Authorization', 'Bearer not-a-valid-token');
  assert.equal(response.status, 401);
});

test('unknown user with no roles is denied', async () => {
  const response = await request(app)
    .get('/api/v1/resources')
    .set('Authorization', 'Bearer unknown');
  assert.equal(response.status, 403);
});

test('role middleware rejects empty required-role configuration', () => {
  assert.throws(() => requireRealmRole(), /at least one/);
});
