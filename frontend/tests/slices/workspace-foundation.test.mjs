import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveRuntimeConfig } from '../../src/lib/server/runtime-config.mjs';

const workspace = {
  SHELTER_OS_MODE: 'workspace',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
};

function legacyKey(role) {
  return ['e30', Buffer.from(JSON.stringify({ role })).toString('base64url'), 'example'].join('.');
}

test('a missing mode defaults to the existing demo', () => {
  assert.deepEqual(resolveRuntimeConfig({}), { mode: 'demo', configured: true });
});

test('an explicit invalid mode does not fall back to the demo', () => {
  for (const mode of ['', 'workspce']) {
    assert.deepEqual(resolveRuntimeConfig({ SHELTER_OS_MODE: mode }), { mode: 'invalid', configured: false });
  }
});

test('workspace requires a local HTTP or remote HTTPS origin and a public key', () => {
  assert.deepEqual(resolveRuntimeConfig(workspace), { mode: 'workspace', configured: true });
  assert.equal(resolveRuntimeConfig({ SHELTER_OS_MODE: 'workspace' }).configured, false);
  for (const value of ['', 'http://database.example.com', 'https://database.example.com/path',
    'https://user:pass@database.example.com', 'https://database.example.com/?extra=1']) {
    assert.equal(resolveRuntimeConfig({ ...workspace, NEXT_PUBLIC_SUPABASE_URL: value }).configured, false);
  }
  assert.equal(resolveRuntimeConfig({
    ...workspace, NEXT_PUBLIC_SUPABASE_URL: 'https://database.example.com',
  }).configured, true);
});

test('workspace accepts an anon JWT and rejects secret and service-role keys', () => {
  assert.equal(resolveRuntimeConfig({ ...workspace, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: legacyKey('anon') })
    .configured, true);
  for (const value of ['sb_secret_fixture', legacyKey('service_role'), 'header.invalid.signature']) {
    assert.equal(resolveRuntimeConfig({ ...workspace, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: value })
      .configured, false);
  }
});
