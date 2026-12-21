const { test } = require('node:test');
const assert = require('node:assert/strict');
const { frontendOrigin } = require('../../signal/origin');
const production = {
  VERCEL: '1',
  VERCEL_ENV: 'production',
  VERCEL_PROJECT_PRODUCTION_URL: 'astro-meet.vercel.app',
  VERCEL_URL: 'astro-meet-build.vercel.app',
  FRONTEND_URL: 'http://localhost:4200',
};

test('local development keeps the local frontend', () => {
  assert.equal(frontendOrigin({ FRONTEND_URL: production.FRONTEND_URL }), production.FRONTEND_URL);
});

test('production ignores a copied localhost setting, preview uses its own URL', () => {
  assert.equal(frontendOrigin(production), 'https://astro-meet.vercel.app');
  assert.equal(
    frontendOrigin({ ...production, VERCEL_ENV: 'preview' }),
    'https://astro-meet-build.vercel.app',
  );
  assert.equal(frontendOrigin({ ...production, FRONTEND_URL: '' }), 'https://astro-meet.vercel.app');
});

test('explicit public origin wins and invalid origins fail closed', () => {
  assert.equal(
    frontendOrigin({ ...production, FRONTEND_URL: 'https://meet.example.org/' }),
    'https://meet.example.org',
  );
  assert.throws(() => frontendOrigin({ ...production, VERCEL_PROJECT_PRODUCTION_URL: '' }));
  assert.throws(() => frontendOrigin({ ...production, FRONTEND_URL: 'https://example.org/login' }));
});

test('deployed API permits production sign-in and refuses other origins', async () => {
  Object.assign(process.env, production, {
    NODE_ENV: 'production',
    GOOGLE_CLIENT_ID: 'mock',
    DATABASE_URL: 'postgres://localhost/unused',
    SIGNALING_SECRET: require('node:crypto').randomBytes(32).toString('hex'),
  });
  const { createApp } = require('../dist/main.js');
  const { app } = await createApp();
  try {
    await app.listen(0, '127.0.0.1');
    const url = (await app.getUrl()) + '/api/auth/google';
    for (const origin of [
      'https://astro-meet.vercel.app',
      'https://unrelated.vercel.app',
      production.FRONTEND_URL,
      null,
    ]) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
        body: '{}',
      });
      // Missing token means the request reached AuthService. No real account or DB needed.
      const valid = origin === 'https://astro-meet.vercel.app';
      assert.equal(response.status, valid ? 400 : 403);
      assert.equal((await response.json()).message, valid ? 'idToken is required' : 'Forbidden origin');
      assert.equal(response.headers.get('access-control-allow-origin'), 'https://astro-meet.vercel.app');
    }
  } finally {
    await app.close();
  }
});
