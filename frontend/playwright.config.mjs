import { defineConfig, devices } from '@playwright/test';
import { loadDelivery } from '../scripts/ci/slices.mjs';

const demoURL = 'http://127.0.0.1:3100';
const workspaceURL = 'http://127.0.0.1:3101';
const invalidWorkspacePort = 3102;
const demoOnly = process.env.SHELTER_OS_TEST_DEMO_ONLY === '1';
const { implemented } = loadDelivery();
const workspaceTests = !demoOnly && implemented.size > 0;
const workspaceAI = [...implemented.values()].some(slice => slice.checks.includes('ai'));

function productionServer(port, mode, invalid = false) {
  return {
    command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
    ...(invalid ? { port } : { url: `http://127.0.0.1:${port}/api/health` }),
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      SHELTER_OS_MODE: mode,
      SHELTER_OS_AI_ENABLED: mode === 'workspace' && workspaceAI ? 'true' : 'false',
      SHELTER_OS_AI_PROVIDER: 'test',
      SHELTER_OS_TEST_RUN: '1',
      NEXT_TELEMETRY_DISABLED: '1',
      ...(invalid && { NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' }),
    },
  };
}

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: true,
  retries: 0,
  workers: 2,
  timeout: 30_000,
  reporter: [
    ...(process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']]),
    ['./tests/e2e/slice-reporter.mjs'],
  ],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: [
    productionServer(3100, 'demo'),
    ...(workspaceTests ? [
      productionServer(3101, 'workspace'),
      productionServer(invalidWorkspacePort, 'workspace', true),
    ] : []),
  ],
  projects: [
    { name: 'demo-chromium', testMatch: '**/*.smoke.spec.mjs', use: { ...devices['Desktop Chrome'], baseURL: demoURL } },
    { name: 'demo-firefox', testMatch: '**/*.smoke.spec.mjs', use: { ...devices['Desktop Firefox'], baseURL: demoURL } },
    { name: 'demo-mobile', testMatch: '**/*.smoke.spec.mjs', use: { ...devices['Pixel 7'], baseURL: demoURL } },
    ...(workspaceTests ? [
      { name: 'workspace-chromium', testMatch: '**/slices/*.spec.mjs', use: { ...devices['Desktop Chrome'], baseURL: workspaceURL } },
    ] : []),
  ],
});
