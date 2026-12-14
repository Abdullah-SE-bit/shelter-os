import { expect, test } from '@playwright/test';

test('the same build serves separately configured demo and workspace environments', async ({ request }) => {
  const demo = await request.get('http://127.0.0.1:3100/api/health');
  expect(demo.status()).toBe(200);
  expect(await demo.json()).toEqual({ mode: 'demo', configured: true });

  const workspace = await request.get('/api/health');
  expect(workspace.status()).toBe(200);
  expect(await workspace.json()).toEqual({ mode: 'workspace', configured: true });
  expect(workspace.headers()['cache-control']).toBe('no-store');
});

test('a workspace request cannot reach the demo sign-in or pet fixtures', async ({ request }) => {
  for (const path of ['/login', '/pets/pet-1']) {
    const response = await request.get(path, { headers: { RSC: '1' } });
    expect(response.status(), path).toBe(503);
    expect(await response.text()).toBe('Workspace access is unavailable.');
  }
});

test('missing workspace configuration fails closed before rendering a page', async ({ request }) => {
  const invalidWorkspace = 'http://127.0.0.1:3102';
  const health = await request.get(`${invalidWorkspace}/api/health`);
  expect(health.status()).toBe(503);
  expect(await health.json()).toEqual({ mode: 'workspace', configured: false });

  const login = await request.get(`${invalidWorkspace}/login`);
  expect(login.status()).toBe(503);
  expect(await login.text()).toBe('Workspace access is unavailable.');
});
