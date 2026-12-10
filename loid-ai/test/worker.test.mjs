import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const env = {
  APP_ACCESS_PASSWORD: 'test-password-strong',
  SESSION_SECRET: 'session-secret-for-tests-at-least-32-chars',
  PROVIDERS_JSON: JSON.stringify([{
    id: 'nabees-test', name: 'NabeesTech test', model: 'uncensored',
    endpoint: 'https://api.example.test/v1/chat/completions', apiKey: 'test-api-key', enabled: true,
  }]),
};

function request(path, options = {}) {
  return new Request(`https://loid-ai.test${path}`, options);
}

test('health reports configured when secrets and a provider exist', async () => {
  const response = await worker.fetch(request('/api/health'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: 'loid-ai', configured: true });
});

test('session starts unauthenticated', async () => {
  const response = await worker.fetch(request('/api/session'), env);
  const data = await response.json();
  assert.equal(data.configured, true);
  assert.equal(data.authenticated, false);
  assert.deepEqual(data.models, []);
});

test('login issues HttpOnly session and session endpoint accepts it', async () => {
  const login = await worker.fetch(request('/api/login', {
    method: 'POST', headers: { origin: 'https://loid-ai.test', 'content-type': 'application/json' },
    body: JSON.stringify({ password: env.APP_ACCESS_PASSWORD }),
  }), env);
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  const token = cookie.split(';')[0];
  const session = await worker.fetch(request('/api/session', { headers: { cookie: token } }), env);
  assert.equal((await session.json()).authenticated, true);
});

test('wrong password is rejected', async () => {
  const response = await worker.fetch(request('/api/login', {
    method: 'POST', headers: { origin: 'https://loid-ai.test', 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wrong-password' }),
  }), env);
  assert.equal(response.status, 401);
});

test('models route requires an authenticated session', async () => {
  const response = await worker.fetch(request('/api/models'), env);
  assert.equal(response.status, 401);
});

test('chat route requires an authenticated session', async () => {
  const response = await worker.fetch(request('/api/chat', {
    method: 'POST', headers: { origin: 'https://loid-ai.test', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nabees-test', messages: [{ role: 'user', content: 'Oi' }] }),
  }), env);
  assert.equal(response.status, 401);
});

test('invalid provider JSON does not mark the environment configured', async () => {
  const badEnv = { ...env, PROVIDERS_JSON: '{not-json' };
  const response = await worker.fetch(request('/api/health'), badEnv);
  assert.equal((await response.json()).configured, false);
});

test('chat proxies the prompt and returns final content without exposing provider credentials', async () => {
  const login = await worker.fetch(request('/api/login', {
    method: 'POST', headers: { origin: 'https://loid-ai.test', 'content-type': 'application/json' },
    body: JSON.stringify({ password: env.APP_ACCESS_PASSWORD }),
  }), env);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const originalFetch = globalThis.fetch;
  let receivedAuthorization = '';
  globalThis.fetch = async (_url, options) => {
    receivedAuthorization = new Headers(options.headers).get('authorization');
    const sent = JSON.parse(options.body);
    assert.equal(sent.model, 'uncensored');
    assert.equal(sent.messages.at(-1).content, 'Oi LOID');
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Olá! Como posso ajudar?' } }] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const response = await worker.fetch(request('/api/chat', {
      method: 'POST', headers: { cookie, origin: 'https://loid-ai.test', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'nabees-test', messages: [{ role: 'user', content: 'Oi LOID' }] }),
    }), env);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.content, 'Olá! Como posso ajudar?');
    assert.equal(receivedAuthorization, 'Bearer test-api-key');
    assert.equal(JSON.stringify(data).includes('test-api-key'), false);
  } finally { globalThis.fetch = originalFetch; }
});

test('chat does not expose a reasoning-only provider field as the answer', async () => {
  const login = await worker.fetch(request('/api/login', {
    method: 'POST', headers: { origin: 'https://loid-ai.test', 'content-type': 'application/json' },
    body: JSON.stringify({ password: env.APP_ACCESS_PASSWORD }),
  }), env);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '', reasoning: 'private chain of thought' } }] }), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
  try {
    const response = await worker.fetch(request('/api/chat', {
      method: 'POST', headers: { cookie, origin: 'https://loid-ai.test', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'nabees-test', messages: [{ role: 'user', content: 'Pergunta' }] }),
    }), env);
    assert.equal(response.status, 502);
    const data = await response.json();
    assert.equal(data.error.includes('private chain of thought'), false);
  } finally { globalThis.fetch = originalFetch; }
});
