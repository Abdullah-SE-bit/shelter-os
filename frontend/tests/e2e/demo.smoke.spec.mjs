import { readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const roles = [
  ['super-admin', '/dashboard', 'Super Dashboard', 'Users'],
  ['shelter-admin', '/shelter/dashboard', 'Happy Paws Shelter', 'Employees'],
  ['employee', '/employees/assignments', 'My assignments', 'Assignments'],
  ['customer', '/pets', 'All animals', 'My Pets'],
];

test.beforeEach(async ({ context, baseURL }) => {
  const local = new URL(baseURL).origin;
  await context.route(url => ['http:', 'https:'].includes(url.protocol) && url.origin !== local,
    route => route.abort());
});

for (const [role, destination, heading, menuItem] of roles) {
  test(`${role} signs in and reloads the role home`, async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Email address').fill(role);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${destination}$`));
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.getByRole('dialog').getByRole('link', { name: menuItem, exact: true })).toBeVisible();
  });
}

test('sign-in requires consent and can be completed with the keyboard', async ({ page }) => {
  await page.goto('/login');
  const email = page.getByLabel('Email address');
  const submit = page.getByRole('button', { name: 'Sign in', exact: true });
  await email.fill('employee');
  await expect(submit).toBeDisabled();
  await email.press('Enter');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('checkbox').press('Space');
  await expect(submit).toBeEnabled();
  await submit.press('Enter');
  await expect(page).toHaveURL(/\/employees\/assignments$/);
});

test('all demo pages serve an HTTP response', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'demo-chromium', 'The pages are checked once over HTTP.');
  const app = fileURLToPath(new URL('../../src/app/', import.meta.url));
  const example = {
    '[petId]': 'pet-1',
    '[foundId]': 'found-1',
    '[alertId]': 'lost-1',
    'employees/[id]': 'emp-1',
    'inventory/[id]/history': 'inv-1',
    'rescue/[id]': 'rescue-1',
    'shelter/[id]': 'shelter-1',
  };
  const pages = readdirSync(app, { recursive: true }).filter(path => /(?:^|[\\/])page\.jsx$/.test(path));
  expect(pages.length).toBeGreaterThanOrEqual(61);
  for (const file of pages) {
    const route = relative(app, resolve(app, file)).replaceAll('\\', '/').replace(/\/?page\.jsx$/, '');
    const path = '/' + route.replace(/\[[^\]]+\]/g, key => {
      const explicit = example[route] || example[key];
      if (explicit) return explicit;
      if (route.startsWith('pets/') && key === '[id]') return 'pet-1';
      throw new Error(`Add a demo fixture for the route ${route}.`);
    });
    const response = await request.get(path, { maxRedirects: 0 });
    expect([200, 307, 308], path).toContain(response.status());
    await response.dispose();
  }
});
