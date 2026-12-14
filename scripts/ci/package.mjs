import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { root } from './slices.mjs';

const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
const commit = git.stdout?.trim();
if (git.status !== 0 || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('No release commit was found.');
const status = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
if (status.status !== 0 || status.stdout.trim()) throw new Error('Package from a clean release checkout.');
if (process.env.SHELTER_OS_MODE !== 'demo') throw new Error('This artifact is only for the public demo.');
if (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error('The public demo release must use an environment without workspace configuration.');
}

const directory = resolve(root, '.delivery');
mkdirSync(directory, { recursive: true });
const name = `shelter-os-demo-${commit}.tar.gz`;
const archive = resolve(directory, name);
const result = spawnSync('tar', ['--exclude=.next/cache', '-czf', archive,
  '.next', 'public', 'package.json', 'package-lock.json', 'next.config.mjs'], {
  cwd: resolve(root, 'frontend'), stdio: 'inherit',
});
if (result.status !== 0) throw new Error('The release archive was not created.');

const hasher = createHash('sha256');
for await (const chunk of createReadStream(archive)) hasher.update(chunk);
const sha256 = hasher.digest('hex');
writeFileSync(resolve(directory, 'SHA256SUMS'), `${sha256}  ${name}\n`);
writeFileSync(resolve(directory, 'release.json'), JSON.stringify({
  commit, artifact: name, sha256, node: process.version, mode: 'demo',
}, null, 2) + '\n');
console.log(`Packaged ${name}`);
