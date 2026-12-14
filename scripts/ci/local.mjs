import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { localDatabaseEnvironment } from './database-env.mjs';
import { loadDelivery, root } from './slices.mjs';

const frontend = resolve(root, 'frontend');
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', SHELTER_OS_AI_ENABLED: 'false',
  SHELTER_OS_MODE: 'demo' };
delete env.SHELTER_OS_TEST_DEMO_ONLY;

function run(file, args, cwd = root, capture = false) {
  const result = spawnSync(file, args, { cwd, env, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  if (result.status !== 0) throw new Error(result.stderr?.trim() || result.error?.message ||
    `${file} ${args[0]} failed with status ${result.status}.`);
  return result.stdout?.trim();
}

const node = (...args) => run(process.execPath, args);
const npm = (...args) => process.platform === 'win32'
  ? run('cmd.exe', ['/d', '/c', 'npm.cmd', ...args], frontend)
  : run('npm', args, frontend);

try {
  const [level = 'fast', base] = process.argv.slice(2);
  if (!['fast', 'strict'].includes(level) || process.argv.length > 4 ||
      (level === 'fast' && base) || (level === 'strict' && !/^[a-f0-9]{40}$/.test(base || ''))) {
    throw new Error('Usage: node scripts/ci/local.mjs fast | strict <base-sha>');
  }
  const tests = readdirSync(resolve(root, 'scripts/ci')).filter(file => file.endsWith('.test.mjs'));
  node('--test', ...tests.map(file => `scripts/ci/${file}`));
  node('scripts/ci/lint.mjs');
  node('scripts/ci/slices.mjs', 'run-node');

  if (level === 'strict') {
    if (run('git', ['status', '--porcelain'], root, true)) {
      throw new Error('Commit the slice locally before verifying its exact PR diff.');
    }
    const head = run('git', ['rev-parse', 'HEAD'], root, true);
    node('scripts/ci/slices.mjs', 'verify-diff', base, head);
    node('scripts/ci/lint.mjs', '--verify-base', base);
    run('git', ['diff', '--check', base, head]);
    run('actionlint', ['-color']);
    run('gitleaks', ['git', '--redact=100', '--no-banner', `--log-opts=${base}..${head}`]);
    npm('audit', '--audit-level=high');
    const { implemented } = loadDelivery();
    if ([...implemented.values()].some(slice => slice.checks.includes('database'))) {
      Object.assign(env, localDatabaseEnvironment());
      run('supabase', ['test', 'db']);
    }
    npm('run', 'build');
    npm('run', 'test:e2e');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
