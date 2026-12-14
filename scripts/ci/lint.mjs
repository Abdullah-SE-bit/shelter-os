import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { root } from './slices.mjs';

const frontend = resolve(root, 'frontend');
const baselinePath = 'delivery/eslint-baseline.json';
const baselineFile = resolve(root, baselinePath);
const options = process.argv.slice(2);

function loadFindings() {
  const result = spawnSync(process.execPath, ['node_modules/eslint/bin/eslint.js', '.', '--format=json'], {
    cwd: frontend,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (![0, 1].includes(result.status) || !result.stdout) {
    throw new Error(result.stderr || result.error?.message || 'ESLint did not return findings.');
  }
  const counts = new Map();
  for (const file of JSON.parse(result.stdout)) {
    for (const message of file.messages) {
      if (message.fatal) throw new Error(`${file.filePath}: ${message.message}`);
      const path = relative(frontend, file.filePath).replaceAll('\\', '/');
      const key = [path, message.severity, message.ruleId || 'directive',
        message.message.split('\n', 1)[0]].join(' | ');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return Object.fromEntries([...counts].sort(([left], [right]) => left.localeCompare(right, 'en')));
}

function assertNoGrowth(current, baseline, label) {
  const newFindings = Object.entries(current).filter(([key, count]) => count > (baseline[key] ?? 0));
  if (!newFindings.length) return;
  for (const [key, count] of newFindings) console.error(`${count} > ${baseline[key] ?? 0}  ${key}`);
  throw new Error(label);
}

try {
  if (options.length === 2 && options[0] === '--verify-base') {
    const revision = options[1];
    if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Supply a 40-character base commit.');
    const show = spawnSync('git', ['show', `${revision}:${baselinePath}`], { cwd: root, encoding: 'utf8' });
    if (show.status === 0) {
      assertNoGrowth(JSON.parse(readFileSync(baselineFile, 'utf8')), JSON.parse(show.stdout),
        'The checked-in lint baseline may only shrink.');
    } else {
      const listing = spawnSync('git', ['ls-tree', revision, '--', baselinePath], { cwd: root, encoding: 'utf8' });
      if (listing.status !== 0 || listing.stdout.trim()) throw new Error('Cannot verify the base lint baseline.');
      console.log('Installing the initial lint baseline.');
    }
  } else {
    const current = loadFindings();
    if (options.length === 1 && options[0] === '--record-initial') {
      writeFileSync(baselineFile, JSON.stringify(current, null, 2) + '\n', { flag: 'wx' });
    } else if (!options.length) {
      const baseline = JSON.parse(readFileSync(baselineFile, 'utf8'));
      assertNoGrowth(current, baseline, 'New lint findings are blocked.');
      const total = Object.values(current).reduce((sum, count) => sum + count, 0);
      console.log(`Lint passed with ${total} existing findings and no new findings.`);
    } else throw new Error('Unknown lint gate arguments.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
