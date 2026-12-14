import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { root } from './slices.mjs';

export function localDatabaseEnvironment() {
  const status = spawnSync('supabase', ['status', '-o', 'json'], { cwd: root, encoding: 'utf8' });
  if (status.status !== 0) throw new Error('The local Supabase instance is unavailable.');

  const values = JSON.parse(status.stdout);
  const url = new URL(values.API_URL);
  const key = values.PUBLISHABLE_KEY || values.ANON_KEY;
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) ||
      url.protocol !== 'http:' || !/^[\w.-]+$/.test(key || '')) {
    throw new Error('Expected local Supabase URL and a public test key.');
  }
  return {
    NEXT_PUBLIC_SUPABASE_URL: url.origin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.env.GITHUB_ENV) throw new Error('This helper writes the CI environment file.');
  const values = Object.entries(localDatabaseEnvironment()).map(([key, value]) => `${key}=${value}`);
  appendFileSync(process.env.GITHUB_ENV, values.join('\n') + '\n');
}
